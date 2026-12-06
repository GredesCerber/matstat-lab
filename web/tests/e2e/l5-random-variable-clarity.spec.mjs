// #383 lecture 5, step 1: the formula line has no approximate sign, the chart names its two series in words,
// and the "what if" row has a line that says what a chip changes.
import { expect, test } from '@playwright/test';

test('#383 L5 step 1: no ≈ in the formula, the chart names frequency and probability, the chips explain themselves', async ({ page }) => {
  await page.goto('/#lecture/5/1');
  await expect(page.getByTestId('story-beat')).toHaveText('Outcomes carry values');
  const step = page.locator('[data-step="1"]');

  const formulas = step.getByTestId('live-formula');
  await expect(formulas.nth(1).locator('[data-v="xbar"][data-role="res"]')).toBeVisible();
  await expect(formulas.nth(1).locator('[data-v="MX"][data-role="res"]')).toHaveText('7');
  await expect(formulas.nth(2).locator('[data-v="gap"][data-role="res"]')).toBeVisible();
  for (let i = 0; i < 2; i++) await expect(formulas.nth(i)).not.toContainText('≈');

  // the figure sits beside the text, not inside the step's column
  await expect(page.locator('.figure-label').filter({ hasText: 'frequency' }).first()).toBeVisible();
  await expect(page.locator('.figure-label').filter({ hasText: 'probability' }).first()).toBeVisible();
  await expect(page.locator('.figure-label').filter({ hasText: 'one experiment' }).first()).toBeVisible();

  await expect(step.locator('.story-whatif')).toContainText(/Each chip/);
});
