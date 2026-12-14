import { test, expect } from '@playwright/test';
import { run } from '../../src/app/kernels/lecture-estimation-intervals/kernel.mjs';

// #260: "unbiased" is not "most accurate". The Estimation station stacks bias² and variance into each divisor's MSE
// (n − 1, n, n + 1) with every formula written out, draws MSE against n on log-log axes with a caption that the
// simulation illustrates consistency and does not prove it, and tabulates theory and observation with Monte Carlo errors.
test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: 'reduce' }); });

const table = (dock) => dock.getByRole('table', { name: 'Readouts' });
/** The row whose "Follow … across draws" button has this exact name (a row's own name drops the typeset formulas). */
const rowFollowing = (dock, what) => table(dock).getByRole('row').filter({ has: dock.page().getByRole('button', { name: `Follow ${what} across draws`, exact: true }) });
const num = (text) => Number(text.replace(/[\s  ]/g, '').replace(/−/g, '-'));
const sameAs = (shown, v) => expect(Math.abs(shown - v)).toBeLessThanOrEqual(Math.abs(v) * 1e-4 + 1e-12);

test('each divisor has a stacked bar of bias² and variance, and its formula written out', async ({ page }) => {
  await page.goto('/#station/estimation?seed=260&n=6&sigma=1.5&law=0&R=1000&view=0');
  const dock = page.getByTestId('station-dock');
  await expect(dock.locator('#station-seed')).toHaveValue('260');
  const bars = dock.locator('figure.chart').filter({ has: page.locator('.chart-series--bar') });
  await expect(bars).toHaveCount(1, { timeout: 15000 });
  // Two stacked parts per divisor, three divisors
  await expect(bars.locator('.chart-series--bar')).toHaveCount(2);
  for (const part of await bars.locator('.chart-series--bar').all()) await expect(part.locator('rect')).toHaveCount(3);
  for (const tick of ['n - 1', 'n', 'n + 1']) await expect(bars.locator('svg text', { hasText: new RegExp(`^${tick.replace('+', '\\+')}$`) }).first()).toBeVisible();
  await expect(bars.locator('figcaption')).toContainText('bias');
  await expect(bars.locator('figcaption')).toContainText('variance');
  // The live formula writes MSE = b² + D out for each divisor
  const formula = dock.getByRole('group', { name: 'Live formula' });
  await expect(formula.locator('.live-formula-line')).toHaveCount(4);
});

test('the consistency chart has logarithmic axes and says it illustrates, not proves', async ({ page }) => {
  await page.goto('/#station/estimation?seed=260&n=5&sigma=1&law=0&R=1000&view=2');
  const dock = page.getByTestId('station-dock');
  const chart = dock.locator('figure.chart').first();
  await expect(chart.locator('.chart-caption')).toContainText('illustrates consistency', { timeout: 15000 });
  await expect(chart.locator('.chart-caption')).toContainText('does not prove it');
  await expect(chart).toContainText('(log scale)');
  // Log ticks read as values: the x axis passes n = 10 and n = 100
  const ticks = await chart.locator('.chart-axis text').allTextContents();
  expect(ticks).toContain('10');
  expect(ticks).toContain('100');
});

test('the table gives theory and observation of bias, variance and MSE with the Monte Carlo error', async ({ page }) => {
  const seed = 2601, params = { n: 8, sigma: 1, law: 0, R: 2000, view: 0 };
  await page.goto(`/#station/estimation?seed=${seed}&n=${params.n}&sigma=${params.sigma}&law=${params.law}&R=${params.R}&view=${params.view}`);
  const dock = page.getByTestId('station-dock');
  await expect(dock.locator('#station-seed')).toHaveValue(String(seed));
  const out = run(params, { seed, station: 'estimation' });
  const byKey = Object.fromEntries(out.readouts.map((r) => [r.key, r]));
  const rows = [
    ['bias-np1', 'Bias of s² with divisor n + 1'], ['var-np1', 'Variance of s², divisor n + 1'], ['mse-np1', 'MSE of s², divisor n + 1'],
    ['var-n1', 'Variance of s², divisor n - 1'], ['mse-n', 'MSE of s², divisor n'],
  ];
  for (const [key, what] of rows) {
    const row = rowFollowing(dock, what), cells = row.locator('td');
    await expect(cells.first()).toBeVisible({ timeout: 15000 });
    sameAs(num(await cells.nth(0).innerText()), byKey[key].observed);
    sameAs(num(await cells.nth(1).innerText()), byKey[key].theory);
    await expect(row.locator('th small')).toContainText('±');
  }
});
