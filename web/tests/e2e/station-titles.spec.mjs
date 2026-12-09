import { expect, test } from '@playwright/test';

// #400: the LLN and CLT station titles spell out their names in both languages; the abbreviation stays as a tag.
// The default project storage is English (playwright.config.ts); the Russian case clears it.

test('English: the LLN and CLT station titles spell out their names', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/lln?seed=400');
  const dock = page.getByTestId('station-dock');
  await expect(dock.getByRole('heading', { name: 'Law of large numbers (LLN)', exact: true })).toBeVisible();
  await page.goto('/#station/clt?seed=400');
  await expect(dock.getByRole('heading', { name: 'Central limit theorem (CLT)', exact: true })).toBeVisible();
});

test('Russian: the LLN and CLT station titles spell out their names', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/lln?seed=400');
  await page.evaluate(() => localStorage.setItem('statum-lab:lang', 'ru'));
  await page.reload();
  const dock = page.getByTestId('station-dock');
  await expect(dock.getByRole('heading', { name: 'Закон больших чисел (ЗБЧ)', exact: true })).toBeVisible();
  await page.goto('/#station/clt?seed=400');
  await expect(dock.getByRole('heading', { name: 'Центральная предельная теорема (ЦПТ)', exact: true })).toBeVisible();
});

test('Lecture 9 step 5 callout shows the CLT station title, the same as the station', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#lecture/9/5');
  // Lecture 9 is a story lecture (#397): its experiment link is the section's story-link, which names the station.
  const callout = page.locator('.story-step[data-step="5"] a.story-link');
  await callout.scrollIntoViewIfNeeded();
  await expect(callout).toBeVisible();
  await expect(callout.locator('span')).toHaveText('Central limit theorem (CLT)');
  await expect(callout).toHaveAttribute('href', /seed=125/);
});
