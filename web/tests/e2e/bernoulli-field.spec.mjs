import { test, expect } from '@playwright/test';
import { advanceUntil, installClock } from './frame-clock.mjs';

// The clock waits for the page's work, not for a wall-clock limit: under the parallel run the page needs more real
// time to do the same work, so a test gets a roomy limit and the budgets below stay as they were.
test.describe.configure({ timeout: 120_000 });

// #340: the sample grows on a controlled clock (frame-clock.mjs): the spec advances page time until the caption
// has gone, so the wait does not depend on how busy the machine is.
const GROWING = /Growing the sample|Выборка растёт/;
// #85: the Bernoulli field: exact P_n(k) as 3D bars over (k, n), n growing live, an approximation sheet and its error strip.
test('the field grows n live up to N, with bars, the approximation sheet and the formulas', async ({ page }) => {
  await installClock(page);
  await page.goto('/#station/bernoulli?seed=3&view=2&pf=0.3&N=24&approx=1');
  const dock = page.getByTestId('station-dock');
  await expect(dock).toBeVisible();
  // Growth runs over N (the hidden R of the other views does not grow here).
  await expect(dock.getByText(GROWING)).toBeVisible();
  await advanceUntil(page, async () => (await dock.getByText(GROWING).count()) === 0, { timeout: 90_000 });
  const surface = dock.locator('svg.surface-svg');
  await expect(surface).toBeVisible();
  // The bars and the sheet are painted on the surface's canvas; the SVG counts what the last frame drew (`svg.__items`).
  const items = await surface.evaluate((el) => el.__items);
  expect(items.bar).toBeGreaterThan(100);
  expect(items.overlay).toBeGreaterThan(100);
  await expect(dock.locator('.surface-key-overlay')).toBeVisible();
  // The error strip: one point per n.
  expect(await dock.locator('.chart-series--points').first().locator('circle').count()).toBe(24);
  // Formulas in textbook notation.
  const formula = dock.locator('.live-formula');
  await expect(formula.locator('.katex').first()).toBeVisible();
  await expect(formula).toContainText(/φ|C/);
});

test('switching to Poisson changes the sheet and the formula; the heights repeat after a reload', async ({ page }) => {
  const url = '/#station/bernoulli?seed=3&view=2&pf=0.05&N=20&approx=0';
  await installClock(page);
  await page.goto(url);
  const dock = page.getByTestId('station-dock');
  const grown = async () => {
    await expect(dock).toBeVisible();
    await expect(dock.getByText(GROWING)).toBeVisible();
    await advanceUntil(page, async () => (await dock.getByText(GROWING).count()) === 0, { timeout: 90_000 });
  };
  await grown();
  await expect(dock.locator('.surface-key-overlay')).toContainText(/λ|Poisson|Пуассон/);
  const first = await dock.locator('table.readouts tbody').innerText();
  await page.goto('about:blank');
  await page.goto(url);
  await grown();
  expect(await dock.locator('table.readouts tbody').innerText()).toBe(first);
});
