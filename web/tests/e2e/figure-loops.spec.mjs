import { expect, test } from '@playwright/test';
import { advance, click, advanceUntil, installClock, settled } from './frame-clock.mjs';

// The clock waits for the page's work, not for a wall-clock limit: under the parallel run the page needs more real
// time to do the same work, so a test gets a roomy limit and the budgets below stay as they were.
test.describe.configure({ timeout: 120_000 });

// #194: a lecture figure stops its animation loop when paused, behind a portal, in a hidden tab or off screen,
// and draws exactly one fresh frame when something changes while it is still. Every figure canvas counts the
// frames it draws in a plain property, `canvas.__frames`. #340: the specs run on a controlled clock
// (frame-clock.mjs): a duration below is page time that the spec advances, frame by frame, once the loop has settled.
const stage = (page) => page.locator('.story-figure canvas.figure-canvas');
const frames = (canvas) => canvas.evaluate((el) => el.__frames ?? 0);
const pause = (page) => page.locator('.story-stage').getByRole('button', { name: 'Pause' });
const play = (page) => page.locator('.story-stage').getByRole('button', { name: 'Play' });

/** Frames drawn while the page clock moves by `ms`. */
async function drawnOver(page, canvas, ms) {
  const a = await frames(canvas);
  await advance(page, ms);
  return (await frames(canvas)) - a;
}
const framesOf = (canvas) => () => frames(canvas);
/** Loads a lecture on the stopped clock and runs its figure for ten frames. */
async function openLecture(page, path) {
  await installClock(page);
  await page.goto(path);
  const canvas = stage(page);
  await advanceUntil(page, async () => (await canvas.count()) > 0, { timeout: 90_000 });
  await expect(canvas).toBeVisible();
  await advanceUntil(page, async () => (await frames(canvas)) > 10);
  return canvas;
}
const hide = (page, hidden) => page.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
});

test('Pause stops the figure loop; Play starts it again', async ({ page }) => {
  const canvas = await openLecture(page, '/#lecture/8/1');
  await click(page, pause(page));
  await settled(page, framesOf(canvas));
  expect(await drawnOver(page, canvas, 1000)).toBe(0);
  await click(page, play(page));
  expect(await drawnOver(page, canvas, 1000)).toBeGreaterThan(2);
});

test('a portal stops the figure under it, which resumes on close with the same simulation state', async ({ page }) => {
  const canvas = await openLecture(page, '/#lecture/11/4');
  const result = page.locator('[data-step="4"]').getByTestId('live-formula').locator('[data-role="res"]').first();
  await click(page, page.locator('[data-step="4"]').getByTestId('story-portal'));
  await advanceUntil(page, async () => (await page.getByTestId('story-portal-view').count()) > 0);
  // the portal's own figure runs; the one under it does not
  const portalCanvas = page.getByTestId('story-portal-view').locator('canvas');
  await advanceUntil(page, async () => (await frames(portalCanvas)) > 10);
  await settled(page, framesOf(canvas));
  const before = await result.textContent();
  expect(await drawnOver(page, canvas, 1000)).toBe(0);
  expect(await result.textContent()).toBe(before);
  await page.keyboard.press('Escape');
  await advanceUntil(page, async () => (await page.getByTestId('story-portal-view').count()) === 0);
  // no restart: the figure goes on from where it stood
  expect(await drawnOver(page, canvas, 1000)).toBeGreaterThan(2);
  const after = Number((await result.textContent()).replace(/[^\d.]/g, ''));
  expect(after).toBeGreaterThanOrEqual(Number(before.replace(/[^\d.]/g, '')));
});

test('a hidden tab or a figure out of the viewport draws no frames', async ({ page }) => {
  const canvas = await openLecture(page, '/#lecture/7/1');
  await hide(page, true);
  await settled(page, framesOf(canvas));
  expect(await drawnOver(page, canvas, 2000)).toBe(0);
  await hide(page, false);
  expect(await drawnOver(page, canvas, 1000)).toBeGreaterThan(2);

  // out of the viewport (same size, moved away)
  await canvas.evaluate((el) => { el.style.transform = 'translateY(-5000px)'; });
  await settled(page, framesOf(canvas));
  expect(await drawnOver(page, canvas, 2000)).toBe(0);
  await canvas.evaluate((el) => { el.style.transform = ''; });
  await advanceUntil(page, async () => (await drawnOver(page, canvas, 100)) > 0);
  expect(await drawnOver(page, canvas, 1000)).toBeGreaterThan(2);
});

test('while paused, a param change or a resize draws exactly one fresh frame, and no unchanged results are reported', async ({ page }) => {
  const canvas = await openLecture(page, '/#lecture/8/4');
  await click(page, pause(page));
  await settled(page, framesOf(canvas));

  // no results are reported again while nothing moves
  await page.evaluate(() => {
    window.__changes = 0;
    window.__mo = new MutationObserver((list) => { window.__changes += list.length; });
    for (const el of document.querySelectorAll('[data-role="res"]')) window.__mo.observe(el, { childList: true, characterData: true, subtree: true });
  });
  await advance(page, 1000);
  const changes = await page.evaluate(() => { window.__mo.disconnect(); return window.__changes; });
  expect(changes).toBe(0);

  // a value typed into the formula: one fresh frame when it is committed, then still
  const formula = page.locator('[data-step="4"]').getByTestId('live-formula');
  await formula.locator('[data-v="n"][data-role="edit"]').first().focus();
  await page.keyboard.press('Enter');
  const input = formula.getByRole('textbox');
  await input.fill('40');
  await settled(page, framesOf(canvas));
  let a = await frames(canvas);
  await input.press('Enter');
  await expect(formula.locator('[data-v="n"][data-role="edit"]').first()).toHaveText('40');
  await advanceUntil(page, async () => (await frames(canvas)) > a);
  await settled(page, framesOf(canvas));
  expect(await frames(canvas) - a).toBe(1);
  expect(await drawnOver(page, canvas, 1000)).toBe(0);

  // a resize: one fresh frame, then still
  a = await frames(canvas);
  await page.setViewportSize({ width: 1280, height: 800 });
  await advanceUntil(page, async () => (await frames(canvas)) > a);
  await settled(page, framesOf(canvas));
  expect(await frames(canvas) - a).toBe(1);
  expect(await drawnOver(page, canvas, 1000)).toBe(0);
});
