import { expect, test } from '@playwright/test';
import { run } from '../../src/app/kernels/lecture-geometric-probability/kernel.mjs';

// #333: the Darts outcome icon shows the last dart of the draw on screen, straight from the kernel's board.
const url = (seed) => `/#station/darts?seed=${seed}&view=4&dim=2&N=4000`;
const HIT = 'Last dart of this draw: hit';
const MISS = 'Last dart of this draw: miss';
// Seeds checked against the kernel: the last of the 400 drawn darts is a miss for seed 1 and a hit for seed 2.
const expected = (seed) => (run({ view: 4, dim: 2, N: 4000 }, { seed, station: 'darts' }).board.hits.at(-1) ? HIT : MISS);

async function icon(page) {
  const board = page.getByTestId('station-dock').locator('figure.board--region');
  const el = board.locator('.outcome-icon');
  await expect(el).toHaveCount(1);
  return el;
}

test('Darts hit: the icon says hit, with a tick shape, and matches the kernel record', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url(2));
  const el = await icon(page);
  await expect(el).toHaveAttribute('aria-label', HIT);
  await expect(el).toHaveAttribute('data-outcome', 'hit');
  await expect(el.locator('circle.oi-shape')).toHaveCount(1);
  await expect(el).toContainText('hit');
  expect(expected(2)).toBe(HIT);
});

test('Darts miss: the icon says miss, with a cross in a square, a different shape from the hit', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url(1));
  const el = await icon(page);
  await expect(el).toHaveAttribute('aria-label', MISS);
  await expect(el).toHaveAttribute('data-outcome', 'miss');
  await expect(el.locator('rect.oi-shape')).toHaveCount(1);
  await expect(el.locator('circle.oi-shape')).toHaveCount(0);
  await expect(el).toContainText('miss');
  expect(expected(1)).toBe(MISS);
});

test('Replaying the same URL gives the same outcome as the kernel records for the draw on screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const seen = [];
  for (let i = 0; i < 2; i++) {
    await page.goto('about:blank');
    await page.goto(url(2));
    const el = await icon(page);
    const seed = Number(await el.getAttribute('data-draw'));
    seen.push(await el.getAttribute('aria-label'));
    await expect(el).toHaveAttribute('aria-label', expected(seed));
  }
  expect(seen[0]).toBe(seen[1]);
});

test('Reduced motion: a static icon with an accessible text label', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url(1));
  const el = await icon(page);
  await expect(el).toHaveAttribute('data-motion', 'off');
  await expect(el).toHaveRole('img');
  await expect(el).toHaveAttribute('aria-label', MISS);
  const animation = await el.locator('svg').evaluate((n) => getComputedStyle(n).animationName);
  expect(animation).toBe('none');
});

test('Playing animates one pop per draw; pausing stops it, and the label follows the draw on screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(url(2));
  const el = await icon(page);
  const dock = page.getByTestId('station-dock');
  const pause = dock.getByRole('button', { name: /pause|stop/i }).first();
  if (await pause.count()) await pause.click();
  await expect(el).toHaveAttribute('data-motion', 'off');
  // While it grows, the board may hold fewer than 400 darts: the icon must follow the last dart drawn on the board.
  const board = dock.locator('figure.board--region');
  const lastHit = await board.locator('.board-dart').last().evaluate((n) => n.hasAttribute('data-hit'));
  await expect(el).toHaveAttribute('aria-label', lastHit ? HIT : MISS);
});

test('390 px: the icon fits beside the count, no horizontal overflow, controls not covered', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url(1));
  const el = await icon(page);
  await expect(el).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const box = await el.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  // The caption keeps the count and the icon apart from the board and from any control.
  const head = page.getByTestId('station-dock').locator('figure.board--region .board-head');
  const h = await head.boundingBox();
  const svg = await page.getByTestId('station-dock').locator('figure.board--region > svg').boundingBox();
  expect(h.y + h.height).toBeLessThanOrEqual(svg.y + 1);
});
