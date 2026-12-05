import { expect, test } from '@playwright/test';
import { advance, click, advanceUntil, installClock, settled } from './frame-clock.mjs';

// The clock waits for the page's work, not for a wall-clock limit: under the parallel run the page needs more real
// time to do the same work, so a test gets a roomy limit and the budgets below stay as they were.
test.describe.configure({ timeout: 120_000 });

// #196: the rotating 3D surface, the cube, the phasor sweep and the beam animate without a React render per frame
// and stop their loops when there is nothing to animate. The surface counts its paints and React commits in plain
// properties (`svg.__paints`, `svg.__commits`), the beam its frames (`svg.__frames`). #340: the specs run on a
// controlled clock (frame-clock.mjs): every duration below is page time that the spec advances, frame by frame.
const prop = (loc, key) => loc.evaluate((el, k) => el[k] ?? 0, key);
const hide = (page, hidden) => page.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);
const growing = (page) => page.getByText(/Growing the sample|Выборка растёт/);
/** Loads the Bernoulli field on the stopped clock and runs it until it has grown to N (about 6 s of page time). */
async function grownField(page) {
  await installClock(page);
  await page.goto('/#station/bernoulli?seed=3&view=2&pf=0.3&N=24&approx=1');
  const svg = page.locator('svg.surface-svg');
  await advanceUntil(page, async () => (await svg.count()) > 0, { timeout: 90_000 });
  await expect(svg).toBeVisible();
  await expect(growing(page)).toBeVisible();
  await advanceUntil(page, async () => (await growing(page).count()) === 0);
  await advanceUntil(page, async () => (await prop(svg, '__paints')) > 10);
  return svg;
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
});

test('the 3D surface (exact Bernoulli field) turns for 5 s without a single React commit', async ({ page }) => {
  const svg = await grownField(page);
  // after the growth the surface data stays the same
  const [c0, p0, yaw0] = [await prop(svg, '__commits'), await prop(svg, '__paints'), Number(await svg.getAttribute('data-yaw'))];
  await advance(page, 5000);
  expect(await prop(svg, '__commits')).toBe(c0);
  expect(await prop(svg, '__paints') - p0).toBeGreaterThan(30);
  expect(Number(await svg.getAttribute('data-yaw'))).toBeGreaterThan(yaw0 + 0.5);
  // the painted geometry is complete: the bars of the field and the axis ticks
  expect(await svg.locator('.surface-bar3d path, path.surface-quad').count()).toBeGreaterThan(100);
  expect(await svg.locator('.surface-axis text').count()).toBeGreaterThan(4);
});

test('the 3D surface stops in a hidden tab and off screen, and turns again when back', async ({ page }) => {
  const svg = await grownField(page); // the field has finished growing
  const paints = () => prop(svg, '__paints');
  await hide(page, true);
  await settled(page, paints);
  let p = await paints();
  await advance(page, 2000);
  expect(await paints()).toBe(p);
  await hide(page, false);
  await advanceUntil(page, async () => (await paints()) > p + 5);

  await svg.evaluate((el) => { el.style.transform = 'translateY(-5000px)'; });
  await settled(page, paints);
  p = await paints();
  await advance(page, 2000);
  expect(await paints()).toBe(p);
  await svg.evaluate((el) => { el.style.transform = ''; });
  await advanceUntil(page, async () => (await paints()) > p + 5);
});

test('the cube stops turning in a hidden tab and off screen', async ({ page }) => {
  await installClock(page);
  await page.goto('/#station/darts?seed=3&view=4&dim=3&N=8000');
  const svg = page.getByTestId('station-dock').locator('figure.board--cube svg');
  await advanceUntil(page, async () => (await svg.locator('.cube-dot').count()) === 1200, { timeout: 30_000 });
  const yaw = () => svg.getAttribute('data-yaw');
  const turned = async () => Number(await yaw());
  const y0 = await yaw();
  await advanceUntil(page, async () => (await yaw()) !== y0); // it turns while it is on screen
  await hide(page, true);
  await settled(page, turned);
  let y = await yaw();
  await advance(page, 2000);
  expect(await yaw()).toBe(y);
  await hide(page, false);
  await advanceUntil(page, async () => (await yaw()) !== y);

  await svg.evaluate((el) => { el.style.transform = 'translateY(-5000px)'; });
  await settled(page, turned);
  y = await yaw();
  await advance(page, 2000);
  expect(await yaw()).toBe(y);
});

test('the phasor sweep renders at most 30 times a second', async ({ page }) => {
  await installClock(page);
  await page.goto('/#station/charfn?seed=4&law=4&motion=1&t=1&n=2000');
  const t = page.locator('.phasor .ph-t');
  await expect(t).toBeVisible();
  await click(page, page.getByTestId('station-dock').getByRole('radio', { name: /sweeps by itself/ }));
  await expect(page.locator('section.phasor')).toHaveAttribute('data-sweep', 'true');
  await advance(page, 500);
  // count the renders of t over 2 s of page time, one animation frame at a time so each render can commit
  await t.evaluate((el) => {
    el.__renders = 0;
    el.__mo = new MutationObserver((list) => { el.__renders += list.filter((m) => m.attributeName === 'data-t').length; });
    el.__mo.observe(el, { attributes: true });
  });
  await advance(page, 2000, 16);
  const renders = await t.evaluate((el) => { el.__mo.disconnect(); return el.__renders; });
  expect(renders).toBeGreaterThan(20);
  expect(renders).toBeLessThanOrEqual(62);
});

test('the beam stops its loop once it has settled, and a new mean starts it again', async ({ page }) => {
  await installClock(page);
  await page.goto('/#station/balance?seed=4&x1=-3&p1=0.2&x2=-1&p2=0.3&x3=1.5&p3=0.4&x4=4&p4=0.1');
  const svg = page.locator('section.beam svg');
  await expect(svg).toBeVisible();
  const frames = () => prop(svg, '__frames');
  await settled(page, frames);
  const f = await frames();
  await advance(page, 1000);
  expect(await frames()).toBe(f);

  await svg.locator('[data-weight="4"] circle').focus();
  await page.keyboard.press('ArrowLeft');
  await advanceUntil(page, async () => (await frames()) > f + 5);
  await settled(page, frames);
  const g = await frames();
  await advance(page, 1000);
  expect(await frames()).toBe(g);
  await expect(svg.locator('polygon.beam-fulcrum')).toHaveAttribute('data-mean', /.+/);
});
