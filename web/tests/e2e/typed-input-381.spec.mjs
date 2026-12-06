import { test, expect } from '@playwright/test';

// #381: the typed boxes take the exact values the hint lists, say when a value is outside the slider range,
// and show the interval count in automatic mode as "auto" rather than 0.

test('#381: exact typed values stay exact; an out-of-range value is kept at the limit with a message', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/distribution?seed=12&law=0&a=0&n=500');
  const dock = page.getByTestId('station-dock');
  const mean = dock.getByLabel(/^Mean a, typed value/);
  await mean.fill('1/3');
  await mean.press('Enter');
  await expect(mean).toHaveValue(/^0[.,]33333/);
  await expect(page).toHaveURL(/a=0\.33333/);

  await mean.fill('π/4');
  await mean.press('Enter');
  await expect(mean).toHaveValue(/^0[.,]7854/);

  await mean.fill('20 000');
  await mean.press('Enter');
  await expect(dock.getByText(/Kept within \S10 … 10, step/)).toBeVisible();
  await expect(mean).toHaveValue('10');
});

test('#381: the interval count in automatic mode reads auto, not 0', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/distribution?seed=12&law=0&n=500');
  const dock = page.getByTestId('station-dock');
  await expect(dock.getByRole('textbox', { name: /^Intervals/ })).toHaveValue('auto');
});
