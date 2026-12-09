import { test, expect } from '@playwright/test';
import { run } from '../../src/app/kernels/lecture-estimation-intervals/kernel.mjs';

// #232: the Estimation station shows bias, variance and MSE of both variance divisors, and the Confidence station shows the
// observed coverage beside its nominal level and the assumptions of each method; the numbers are the kernel's, for the seed on show.
test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: 'reduce' }); });

/** The number a readout cell shows: thin spaces and the typographic minus removed. */
const num = (text) => Number(text.replace(/[\s  ]/g, '').replace(/−/g, '-'));
const sameAs = (shown, v) => expect(Math.abs(shown - v)).toBeLessThanOrEqual(Math.abs(v) * 1e-4 + 1e-12);
const table = (dock) => dock.getByRole('table', { name: 'Readouts' });
/** The row whose "Follow … across draws" button has this exact name (a row's own name drops the typeset formulas). */
const rowFollowing = (dock, what) => table(dock).getByRole('row').filter({ has: dock.page().getByRole('button', { name: `Follow ${what} across draws`, exact: true }) });
/** A row by the plain words of its name (formulas are not part of it). */
const rowNamed = (dock, pattern) => table(dock).getByRole('row', { name: pattern });

test('estimation: bias, variance and MSE for the n and n-1 divisors equal the kernel output for the seed', async ({ page }) => {
  const seed = 232, params = { n: 6, sigma: 1.5, law: 0, R: 1000, view: 0 };
  await page.goto(`/#station/estimation?seed=${seed}&n=${params.n}&sigma=${params.sigma}&law=${params.law}&R=${params.R}&view=${params.view}`);
  const dock = page.getByTestId('station-dock');
  await expect(dock.locator('#station-seed')).toHaveValue(String(seed));
  const out = run(params, { seed, station: 'estimation' });
  const byKey = Object.fromEntries(out.readouts.map((r) => [r.key, r]));
  const rows = [
    ['bias-n', 'Bias of s² with divisor n (124)'], ['bias-n1', 'Bias of s² with divisor n - 1 (126)'],
    ['var-n', 'Variance of s², divisor n'], ['var-n1', 'Variance of s², divisor n - 1'],
    ['mse-n', 'MSE of s², divisor n'], ['mse-n1', 'MSE of s², divisor n - 1'],
  ];
  for (const [key, what] of rows) {
    const cells = rowFollowing(dock, what).locator('td');
    await expect(cells.first()).toBeVisible({ timeout: 15000 });
    sameAs(num(await cells.nth(0).innerText()), byKey[key].observed);
    sameAs(num(await cells.nth(1).innerText()), byKey[key].theory);
  }
});

test('confidence: coverage after 1000 replicates beside its nominal level, with the assumptions of each method', async ({ page }) => {
  const seed = 232, params = { n: 10, gamma: 0.95, target: 0, law: 0, R: 1000, view: 0 };
  await page.goto(`/#station/confidence?seed=${seed}&n=${params.n}&gamma=${params.gamma}&target=${params.target}&law=${params.law}&R=${params.R}&view=${params.view}`);
  const dock = page.getByTestId('station-dock');
  await expect(dock.locator('#station-seed')).toHaveValue(String(seed));
  const out = run(params, { seed, station: 'confidence' });
  const byKey = Object.fromEntries(out.readouts.map((r) => [r.key, r]));
  for (const [id, what, assumption] of [
    ['approx-mean', 'Coverage at n = 10: Normal approximation (129)', /nearly normal/],
    ['t-mean', 'Coverage at n = 10: Student t (136)', /independent normal data/],
  ]) {
    const row = rowFollowing(dock, what);
    await expect(row).toBeVisible({ timeout: 15000 });
    await expect(row).toContainText(/nominal\D*0\.95/);
    await expect(row).toContainText(`${byKey[`coverage-${id}`].convention.match(/(\d+)\/1000 hits/)[1]}/1000 hits`);
    const cells = row.locator('td');
    sameAs(num(await cells.nth(0).innerText()), byKey[`coverage-${id}`].observed);
    sameAs(num(await cells.nth(1).innerText()), 0.95);
    await expect(rowNamed(dock, new RegExp(`^Assumptions: .*${what.match(/\((\d+)\)/)[1]}`)).locator('td').first()).toContainText(assumption);
  }
});

test('confidence: the variance intervals state their assumptions too', async ({ page }) => {
  await page.goto('/#station/confidence?seed=232&n=10&gamma=0.95&target=1&law=0&R=1000&view=0');
  const dock = page.getByTestId('station-dock');
  await expect(rowNamed(dock, /^Assumptions: .*\(130\)/).locator('td').first()).toContainText('nearly normal', { timeout: 15000 });
  await expect(rowNamed(dock, /^Assumptions: .*\(138\)/).locator('td').first()).toContainText('independent normal data');
});
