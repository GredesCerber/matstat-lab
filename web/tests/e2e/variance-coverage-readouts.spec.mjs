import { expect, test } from '@playwright/test';

// Issue #232: divisor n and n − 1 readouts on the Estimation station, and coverage with
// nominal level and assumptions on the Confidence Intervals station. Fixed seeds, default R.

test('Estimation shows variance, bias and MSE for both divisors (en)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?lang=en#station/estimation?seed=232&n=6&sigma=1.5&R=1000');
  const readouts = page.getByTestId('station-dock').getByRole('table', { name: 'Readouts' });
  // Accessible names drop the TeX markup, so each quantity is matched by its words: one row per divisor.
  await expect(readouts.getByRole('row', { name: /Bias of.*divisor/ })).toHaveCount(2);
  await expect(readouts.getByRole('row', { name: /Variance of.*divisor/ })).toHaveCount(2);
  await expect(readouts.getByRole('row', { name: /MSE of.*divisor/ })).toHaveCount(2);
});

test('Confidence Intervals shows observed coverage, nominal level and assumptions (en)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?lang=en#station/confidence?seed=232&n=10&gamma=0.95&target=0&R=1000');
  const readouts = page.getByTestId('station-dock').getByRole('table', { name: 'Readouts' });
  await expect(readouts.getByRole('row', { name: /Coverage at/ })).toHaveCount(2);
  await expect(readouts.getByRole('row', { name: /Assumptions: Student/ })).toContainText('normal data');
  await expect(readouts.getByRole('row', { name: /Assumptions: Normal approximation/ })).toContainText('CLT');
});

test('Estimation readouts are translated (ru)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?lang=ru#station/estimation?seed=232&n=6&sigma=1.5&R=1000');
  const readouts = page.getByTestId('station-dock').getByRole('table', { name: 'Показания' });
  await expect(readouts.getByRole('row', { name: /Дисперсия \$?s/ })).toHaveCount(2);
});

test('Confidence Intervals assumptions are translated (ru)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?lang=ru#station/confidence?seed=232&n=10&gamma=0.95&target=1&R=1000');
  const readouts = page.getByTestId('station-dock').getByRole('table', { name: 'Показания' });
  await expect(readouts.getByRole('row', { name: /Допущения/ })).toHaveCount(2);
});
