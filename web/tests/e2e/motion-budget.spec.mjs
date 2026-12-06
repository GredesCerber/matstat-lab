import { expect, test } from '@playwright/test';

// #293: the motion and rendering budget. A scene with an autoplaying station keeps a 60 fps budget under a 4x CPU
// slowdown; reduced motion stops the positional and decorative loops (the globe, the autoplay); a readout that scrolls
// out of view stops its timer. The frame method is the one in /tmp/motion/measure.mjs: the gaps between rAF ticks.
const pct = (a, p) => [...a].sort((x, y) => x - y)[Math.max(0, Math.ceil(a.length * p) - 1)];
const BUDGET = { median: 16.7, p95: 33 };
const SCATTER = '/#station/scatter?seed=94';

async function frameGaps(page, ms = 10000) {
  return page.evaluate((duration) => new Promise((done) => {
    const gaps = [];
    let first, prev;
    const step = (now) => {
      first ??= now;
      if (prev !== undefined) gaps.push(now - prev);
      prev = now;
      if (now - first < duration) requestAnimationFrame(step);
      else done(gaps);
    };
    requestAnimationFrame(step);
  }), ms);
}

test('a scene with an autoplaying station holds the 60 fps budget under a 4x CPU slowdown', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(SCATTER);
  await expect(page.locator('.autoplay:not(.autoplay--tools)')).toHaveAttribute('data-playing', 'true');
  await page.waitForTimeout(1500);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.waitForTimeout(1000);
  const gaps = await frameGaps(page);
  const median = pct(gaps, 0.5), p95 = pct(gaps, 0.95);
  console.log(`motion-budget: ${gaps.length} frames, median ${median.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms`);
  expect(gaps.length).toBeGreaterThan(10);
  expect(median).toBeLessThanOrEqual(BUDGET.median);
  expect(p95).toBeLessThanOrEqual(BUDGET.p95);
});

test('reduced motion: autoplay opens stopped and the globe stops its frame loop', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(SCATTER);
  await expect(page.locator('.autoplay:not(.autoplay--tools)')).toHaveAttribute('data-playing', 'false');
  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(1000);
  const frames = () => canvas.evaluate((el) => el.__frames ?? 0);
  const f = await frames();
  await page.waitForTimeout(2000);
  expect(await frames()).toBe(f);
  // controls still answer at once: Play starts the experiment
  await page.locator('.autoplay-main').click();
  await expect(page.locator('.autoplay:not(.autoplay--tools)')).toHaveAttribute('data-playing', 'true');
});

test('a readout scrolled out of view stops cycling its samples', async ({ page }) => {
  // the sample record drawer (#record) holds the draw-sequence trace that cycles every 580 ms
  await page.goto('/#record');
  const trace = page.locator('.trace-chart');
  const label = page.locator('.trace-chart + .axis-pair > span').first();
  await trace.scrollIntoViewIfNeeded();
  await expect(trace).toBeVisible();
  await expect.poll(() => label.textContent()).not.toBe(await label.textContent());
  await trace.evaluate((el) => { el.style.transform = 'translateY(-5000px)'; });
  await page.waitForTimeout(300);
  const held = await label.textContent();
  await page.waitForTimeout(2000);
  expect(await label.textContent()).toBe(held);
  await trace.evaluate((el) => { el.style.transform = ''; });
});
