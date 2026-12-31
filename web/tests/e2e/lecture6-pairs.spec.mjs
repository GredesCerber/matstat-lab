import { expect, test } from '@playwright/test';

// Lecture 6, steps 4-8 and 11-13 (added from the PDF): the formula beside the figure shows its numbers, a chip changes
// them, and "Open the full station" leads to the station that shows the topic.
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});
const result = (page, step, key) => page.locator(`[data-step="${step}"] [data-v="${key}"][data-role="res"]`).first();

const steps = [
  [4, 'skew', '2', 'moments'], [5, 'lawVar', '2.1', 'moments'], [6, 'ymap', '0.607', 'transform'], [7, 'Fxy', '0.562', 'scatter'],
  [8, 'condM', '0.8', 'scatter'], [11, 'dsum', '3.2', 'scatter'], [12, 'r', '0.9', 'scatter'], [13, 'slope', '0.6', 'scatter'],
];
for (const [step, key, value, station] of steps) {
  test(`L6 step ${step} shows ${key} = ${value} and opens ${station}`, async ({ page }) => {
    await page.goto(`/?lang=en#lecture/6/${step}`);
    await expect(result(page, step, key)).toHaveText(value);
    await expect(page.getByTestId('story-open-station')).toHaveAttribute('href', new RegExp(`#station/${station}\\?.*lecture=6&step=${step}$`));
  });
}

test('L6 step 12: the parabola has zero correlation', async ({ page }) => {
  await page.goto('/?lang=en#lecture/6/12');
  await page.locator('[data-step="12"]').getByRole('button', { name: 'parabola' }).click();
  await expect(result(page, 12, 'r')).toHaveText('0');
});

test('L6 step 11 opens the lottery of the Scatter station', async ({ page }) => {
  await page.goto('/?lang=en#lecture/6/11');
  await page.locator('[data-step="11"]').getByRole('link', { name: /Play the lottery/ }).click();
  await expect(page).toHaveURL(/#station\/scatter\?seed=660&mode=2&players=6&reps=4000/);
});
