import { test, expect } from '@playwright/test';
import { run } from '../../src/app/kernels/lecture-distribution-explorer/kernel.mjs';

// #253: the Explorer picks any of the six laws (normal, uniform, exponential, binomial, Poisson, Bernoulli), shows the
// parameters of the law picked, labels a discrete law's chart as P(X = k) (a probability, not a density), and marks every
// number of the moments table as sample or theory, with the variance for both divisors.
const settled = async (dock) => expect(dock.locator('.autoplay-status')).toContainText(/Live · draw/, { timeout: 15000 });

test('picking each of the six laws shows that law\'s parameters', async ({ page }) => {
  await page.goto('/#station/distribution?seed=3&law=0&n=500');
  const dock = page.getByTestId('station-dock');
  await settled(dock);
  const controls = {
    normal: ['#p-a', '#p-sigma'], uniform: ['#p-lo', '#p-hi'], exponential: ['#p-lambda'],
    binomial: ['#p-m', '#p-p'], Poisson: ['#p-lambda'], Bernoulli: ['#p-p'],
  };
  const all = ['#p-a', '#p-sigma', '#p-lo', '#p-hi', '#p-lambda', '#p-m', '#p-p'];
  for (const [law, ids] of Object.entries(controls)) {
    await dock.getByRole('radio', { name: law, exact: true }).click();
    await expect(dock.getByRole('radio', { name: law, exact: true })).toHaveAttribute('aria-checked', 'true');
    for (const id of all) {
      if (ids.includes(id)) await expect(dock.locator(id).first()).toBeVisible();
      else await expect(dock.locator(id)).toHaveCount(0);
    }
    await expect(dock.locator('#p-n').first()).toBeVisible();
  }
});

test('Poisson(3): bars of observed frequency next to P(X = k), captioned as a probability', async ({ page }) => {
  await page.goto('/#station/distribution?seed=12&law=4&lambda=3&n=2000');
  const dock = page.getByTestId('station-dock');
  await settled(dock);
  const chart = dock.locator('figure.chart').first();
  await expect(chart.locator('.chart-series--hist')).toBeVisible();
  await expect(chart.locator('.chart-series--points')).toBeVisible();
  await expect(chart.locator('figcaption')).toContainText('relative frequencies');
  await expect(chart.locator('figcaption')).toContainText('probability');
  await expect(chart.locator('figcaption')).not.toContainText('density');
  await expect(chart.locator('figcaption')).not.toContainText('masses');
});

test('the moments table marks sample and theory, and shows the variance with both divisors', async ({ page }) => {
  await page.goto('/#station/distribution?seed=21&law=6&p=0.3&n=800');
  const dock = page.getByTestId('station-dock');
  await settled(dock);
  await dock.getByRole('button', { name: 'Stop the experiment' }).click();
  const seed = Number(await dock.locator('#station-seed').inputValue());
  const r = run({ law: 6, p: 0.3, n: 800 }, { seed });
  const table = dock.getByRole('table', { name: 'Readouts' });
  for (const row of r.readouts) await expect(table.locator('tbody tr').nth(r.readouts.indexOf(row)).locator('th')).toContainText('(sample)');
  const v1 = r.readouts.find((x) => x.key === 'var'), vn = r.readouts.find((x) => x.key === 'var-n');
  /** The row whose "Follow … across draws" button has this exact name (a row's own name drops the typeset formulas). */
  const rowFollowing = (what) => table.getByRole('row').filter({ has: page.getByRole('button', { name: `Follow ${what} across draws`, exact: true }) });
  const both = [[v1, 'Sample variance s², divisor n - 1 (sample) against DX (theory)'], [vn, 'Sample variance sₙ², divisor n (sample) against DX (theory)']];
  for (const [row, what] of both) {
    const cells = rowFollowing(what).locator('td');
    await expect(cells.nth(0)).toContainText(String(Number(row.observed.toPrecision(5))));
    await expect(cells.nth(1)).toContainText(String(Number(row.theory.toPrecision(5))));
  }
  await expect(table.locator('thead')).toContainText('Observed');
  await expect(table.locator('thead')).toContainText('Theory');
});
