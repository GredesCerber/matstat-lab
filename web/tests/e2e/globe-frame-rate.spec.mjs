import { expect, test } from '@playwright/test';
import { advance, advanceDisplay, installClock } from './frame-clock.mjs';

// #545: the home globe lowers its frame rate while frames are actually slow and recovers on its own when they are
// fast again; a pause (a hidden page, a window that did not paint for a while) is not a slow frame. Before #545 a
// lifetime counter set the low rate (about 15 fps) for the rest of the session after a handful of slow frames.
//
// The rates are read on the controlled clock (frame-clock.mjs): page time moves in 16 ms animation frames, so the
// globe draws 60 frames a second at its normal rate and 15 at the low one. Slow draws are simulated by making the
// page's `performance.now()` jump 40 ms on every call while `__slow` is set (a draw is timed by two calls), and a
// window that does not paint by holding the page's animation-frame callbacks while `__frozen` is set.
test.describe.configure({ timeout: 120_000 });

const globe = (page) => page.locator('.orbital-disc canvas');
const frames = (page) => globe(page).evaluate((el) => el.__frames ?? 0);
async function drawnOver(page, ms) {
  const a = await frames(page);
  await advanceDisplay(page, ms); // `ms` of a 60 Hz display, see frame-clock.mjs
  return (await frames(page)) - a;
}

async function openGlobe(page) {
  // The reported machine has 16 threads; a 4-core machine has a 30 fps normal rate (plate-canvas.tsx).
  await page.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 16 }));
  await installClock(page);
  await page.goto('/');
  await expect(globe(page)).toBeVisible();
  await page.evaluate(() => {
    const now = performance.now.bind(performance);
    let extra = 0;
    window.__slow = false;
    performance.now = () => now() + (window.__slow ? (extra += 40) : extra);

    const raf = window.requestAnimationFrame.bind(window);
    const held = [];
    window.__frozen = false;
    window.requestAnimationFrame = (cb) => (window.__frozen ? (held.push(cb), 0) : raf(cb));
    window.__thaw = () => {
      window.__frozen = false;
      for (const cb of held.splice(0)) raf(cb);
    };

    window.__hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hidden });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (window.__hidden ? 'hidden' : 'visible') });
  });
}

test('slow first frames lower the rate, and the globe is back at the normal rate within 5 s of fast frames', async ({ page }) => {
  await openGlobe(page);
  await page.evaluate(() => (window.__slow = true)); // every draw takes 40 ms from mount on
  await advance(page, 2000);
  const slow = await drawnOver(page, 1000);
  expect(slow).toBeLessThanOrEqual(20); // the low rate took hold (about 15 a second)

  await page.evaluate(() => (window.__slow = false)); // the machine has warmed up
  await advance(page, 4000);
  const back = await drawnOver(page, 1000);
  expect(back).toBeGreaterThanOrEqual(45); // the normal rate, not about 15 a second
});

test('a hidden page or a window that did not paint does not count as slow frames', async ({ page }) => {
  await openGlobe(page);
  await advance(page, 1500);
  expect(await drawnOver(page, 1000)).toBeGreaterThanOrEqual(45);

  // The page is hidden and shown again, many times.
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => {
      window.__hidden = true;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await advance(page, 2000);
    await page.evaluate(() => {
      window.__hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await advance(page, 150);
  }
  expect(await drawnOver(page, 1000)).toBeGreaterThanOrEqual(45);

  // The window stops painting for 400 ms at a time (occluded, dragged, a lazy chunk loading), many times.
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => (window.__frozen = true));
    await advance(page, 400);
    await page.evaluate(() => window.__thaw());
    await advance(page, 150);
  }
  // Right away, not after a recovery: the rate was never lowered.
  expect(await drawnOver(page, 1000)).toBeGreaterThanOrEqual(45);
});

test('frames that stay slow settle at the low rate and switch no more than once every few seconds', async ({ page }) => {
  await openGlobe(page);
  await page.evaluate(() => (window.__slow = true));
  await advance(page, 2000);
  const buckets = [];
  for (let i = 0; i < 40; i++) buckets.push(await drawnOver(page, 500)); // 20 s in half seconds
  const total = buckets.reduce((a, b) => a + b, 0);
  expect(total / 20).toBeLessThanOrEqual(20); // about 15 a second, with short tries of the normal rate
  // A half second at the low rate holds about 8 frames; one with a try of the normal rate holds more.
  // A try that straddles two half seconds marks both; a run of marked half seconds is one try.
  const tries = buckets.flatMap((n, i) => (n > 10 && !(buckets[i - 1] > 10) ? [i] : []));
  expect(tries.length).toBeLessThanOrEqual(5);
  for (let i = 1; i < tries.length; i++) expect(tries[i] - tries[i - 1]).toBeGreaterThanOrEqual(4); // ≥ 2 s apart
});
