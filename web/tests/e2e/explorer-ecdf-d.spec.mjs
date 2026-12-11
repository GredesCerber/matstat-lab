import { test, expect } from '@playwright/test';

// #254: the Explorer marks D on the ECDF chart where it is reached, and the student can set the bin count by hand;
// changing the bins redraws the histogram and keeps the sample, the seed and D.
const settled = async (dock) => expect(dock.locator('.autoplay-status')).toContainText(/Live · draw/, { timeout: 15000 });

test('a finished run marks D on the ECDF chart and gives its value in the readouts', async ({ page }) => {
  await page.goto('/#station/distribution?seed=12&law=0&a=2&sigma=1.5&n=800&bins=10');
  const dock = page.getByTestId('station-dock');
  await settled(dock);
  const ecdfChart = dock.locator('figure.chart').filter({ has: page.locator('.chart-series--ecdf') });
  await expect(ecdfChart.locator('.chart-series--rule')).toHaveCount(1);
  const row = dock.getByRole('table', { name: 'Readouts' }).getByRole('row', { name: /^Kolmogorov distance/ });
  await expect(row).toBeVisible();
  await expect(row).not.toContainText('—');
  await expect(row).toContainText('reached at');
});

test('changing the bins from 10 to 30 redraws the histogram and keeps the sample, the seed and D', async ({ page }) => {
  await page.goto('/#station/distribution?seed=12&law=0&a=2&sigma=1.5&n=800&bins=10');
  const dock = page.getByTestId('station-dock');
  await settled(dock);
  const hist = dock.locator('.chart-series--hist').first();
  await expect(hist.locator('rect')).toHaveCount(10);
  const readouts = dock.getByRole('table', { name: 'Readouts' });
  const mean = await readouts.getByRole('row', { name: /^Sample mean/ }).textContent();
  const D = await readouts.getByRole('row', { name: /^Kolmogorov distance/ }).textContent();
  const seed = await dock.locator('#station-seed').inputValue();

  const bins = dock.getByRole('textbox', { name: /^Intervals/ });
  await bins.click();
  await bins.fill('30');
  await bins.press('Enter');

  await expect(hist.locator('rect')).toHaveCount(30);
  await expect(readouts.getByRole('row', { name: /^Sample mean/ })).toHaveText(mean);
  await expect(readouts.getByRole('row', { name: /^Kolmogorov distance/ })).toHaveText(D);
  await expect(dock.locator('#station-seed')).toHaveValue(seed);
  await expect(page).toHaveURL(new RegExp(`seed=${seed}`));
});
