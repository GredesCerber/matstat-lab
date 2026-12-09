import { expect, test } from '@playwright/test';

test('carried sample survives navigation and a shareable reload until dismissed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/sample?seed=42&n=10&law=1&digits=2&view=0');
  const dock = page.getByTestId('station-dock');
  const chip = page.getByTestId('carried-chip');
  const inference = page.getByTestId('carried-inference');
  const carry = dock.getByTestId('carry-sample');
  await expect(carry).toBeEnabled();
  await carry.click();
  await expect(chip).toContainText('n = 10');
  await expect(chip).toContainText('seed 42');
  await expect(page).toHaveURL(/carried=/);
  await dock.getByRole('button', { name: 'Close Sample' }).click();
  await expect(dock).toHaveCount(0);
  await expect(chip).toBeVisible();
  await page.evaluate(() => { window.location.hash = '#station/estimation'; });
  await expect(inference.getByRole('button', { name: 'Use carried sample' })).toBeVisible();
  await expect(inference).not.toContainText('mean =');
  await inference.getByRole('button', { name: 'Use carried sample' }).click();
  // Seed 42, uniform law, n=10, two decimals gives mean 0.967.
  await expect(inference).toContainText('mean = 0.967');
  await expect(page).toHaveURL(/carried=/);
  await page.reload();
  await expect(chip).toContainText('seed 42');
  await expect(inference.getByRole('button', { name: 'Use carried sample' })).toBeVisible();
  await inference.getByRole('button', { name: 'Use carried sample' }).click();
  await expect(inference).toContainText('mean = 0.967');
  for (const [station, result] of [['confidence', 'Confidence interval'], ['testing', 'Test statistic']]) {
    await page.evaluate((id) => { window.location.hash = `#station/${id}`; }, station);
    await expect(inference.getByRole('button', { name: 'Use carried sample' })).toBeVisible();
    await inference.getByRole('button', { name: 'Use carried sample' }).click();
    await expect(inference).toContainText(result);
  }
  await chip.getByRole('button', { name: 'Dismiss carried sample' }).click();
  await expect(chip).toHaveCount(0);
  await expect(inference).toHaveCount(0);
  await expect(page).not.toHaveURL(/carried=/);
});
