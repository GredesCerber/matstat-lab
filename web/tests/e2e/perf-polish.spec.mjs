// #344: what the #328 performance pass and polish promise, checked without timing (the frame budget itself runs apart, #340).
import { test, expect } from '@playwright/test';

test('behind an open dock the rails leave the page after their fade and the ambient loops pause', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const loops = () => page.evaluate(() => document.getAnimations()
    .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity && a.effect.target instanceof Element
      && a.effect.target.closest('.orbital-beacons, .orbital-reticle, .orbit-link-pulse, .orbital-nodes, .orbit-links'))
    .map((a) => `${a.effect.target.className?.baseVal ?? a.effect.target.className} ${a.animationName ?? ''}`));
  // With no dock the scene's ambient loops run (so the check below is not vacuous).
  await page.goto('/#orbit/variables');
  await expect(page.locator('.orbit-links').first()).toBeVisible();
  await expect.poll(async () => (await loops()).length).toBeGreaterThan(0);
  await page.goto('/#station/scatter?seed=94');
  await expect(page.getByTestId('station-dock')).toBeVisible();
  await expect(page.locator('.orbital-lab')).toHaveAttribute('data-dock', 'open');
  for (const layer of ['.orbital-nodes', '.orbit-links']) {
    await expect.poll(() => page.locator(layer).first().evaluate((el) => getComputedStyle(el).visibility)).toBe('hidden');
  }
  // No ambient (endless) loop keeps running in the faded scene layers; the one-off first-light entrance may still finish.
  expect(await loops()).toEqual([]);
});

test('legend keys look like their marks: dots for points and pmf, a ring for open markers, a dashed key for a dashed rule', async ({ page }) => {
  await page.goto('/#station/cdf?seed=7');
  const dock = page.getByTestId('station-dock');
  const style = (sel) => dock.locator(sel).first().evaluate((el) => {
    const s = getComputedStyle(el);
    return { radius: s.borderTopLeftRadius, width: s.width, background: s.backgroundColor, border: s.borderTopWidth, borderStyle: s.borderTopStyle };
  });
  await expect(dock.locator('.chart-key--points.chart-marker--open i').first()).toBeVisible();
  const ring = await style('.chart-key--points.chart-marker--open i');
  expect(ring.radius).toBe('50%');
  expect(ring.background).toBe('rgba(0, 0, 0, 0)');
  expect(parseFloat(ring.border)).toBeGreaterThan(0);
  expect(ring.borderStyle).toBe('solid');
  const dots = dock.locator('.chart-key:is(.chart-key--points, .chart-key--pmf):not(.chart-marker--open) i');
  await expect(dots.first()).toBeVisible();
  const dot = await style('.chart-key:is(.chart-key--points, .chart-key--pmf):not(.chart-marker--open) i');
  expect(dot.radius).toBe('50%');
  expect(dot.width).toBe('6px');
  expect(dot.background).not.toBe('rgba(0, 0, 0, 0)');
  // Open markers in the chart itself are rings too, so the key matches the mark.
  await expect(dock.locator('.chart-marker--open circle').first()).toBeAttached();

  await page.goto('/#station/testing?seed=7');
  const rule = page.getByTestId('station-dock').locator('.chart-key--rule.tone-default i').first();
  await expect(rule).toBeVisible();
  expect(await rule.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('dashed');
});
