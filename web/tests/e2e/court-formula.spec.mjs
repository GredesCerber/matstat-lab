// #409: lecture 12 step 4 at 1440x900. The formula strip carries no "≈" and the readout says it is a running share
// from a small sample while N is small.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test('L12 step 4: no ≈ in the formula strip, and the readout names the running share of a small sample', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/#lecture/12/4');
  await expect(page.getByTestId('story-beat')).toHaveText('A thousand verdicts');

  const step = page.locator('[data-step="4"]');
  const strip = step.getByTestId('live-formula');
  await expect(strip).toHaveCount(1);
  await expect(strip).toContainText('0.639');
  await expect(strip).not.toContainText('≈');

  // the readout: the share, the sample size in words, and that it is a running share of a small sample while N is small
  await expect(page.getByTestId('court-running')).toContainText('running share');
  await expect(page.getByTestId('court-running')).toContainText('small sample');
  await expect(page.locator('.court-gauge .ci-gauge-count')).toContainText('of');
  // Pinned state: the first reported sample is N = 2, both verdicts guilty: "2 of 2" and 100.0%.
  await expect(page.locator('.court-gauge .ci-gauge-count')).toContainText('2 of 2');
  await expect(page.locator('.court-gauge')).toContainText('100.0%');
});
