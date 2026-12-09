import { expect, test } from '@playwright/test';

// #392: lecture 1, step 12 — the experiment button opens the urn with the worked example's N, K, r and s.
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('the step 12 experiment button opens the Urn with the worked example (N = 12, K = 5, r = 3, s = 3)', async ({ page }) => {
  await page.goto('/#lecture/1/12');
  const button = page.getByRole('link', { name: /Draw 3 balls from an urn of 12, 5 of them red/ });
  await expect(button).toBeVisible();
  await button.click();
  await expect(page).toHaveURL(/#station\/urn\?seed=8&view=2&N=12&K=5&r=3&s=3&R=4000&lecture=1&step=12$/);
  const dock = page.getByTestId('station-dock');
  await expect(dock.locator('#p-N')).toHaveValue('12');
  await expect(dock.locator('#p-K')).toHaveValue('5');
  await expect(dock.locator('#p-r')).toHaveValue('3');
  await expect(dock.locator('#p-s')).toHaveValue('3');
  // The highlighted outcome P(A_3) is the example's answer, 1/22 = 0.045455 in the readout table.
  await expect(dock).toContainText('0.045455');
});
