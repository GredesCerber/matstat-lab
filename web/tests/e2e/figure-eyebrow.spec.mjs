import { expect, test } from '@playwright/test';

// #408: the figure eyebrow of lecture 6 names the chart shown beside it. Steps 3 and 14 do not say "centre of mass";
// step 1 keeps the station label with the lever.
test.use({ viewport: { width: 1440, height: 900 } });

const eyebrow = (page) => page.locator('.story-stage-eyebrow');

test('L6 step 1 keeps the CENTRE OF MASS eyebrow with the lever chart', async ({ page }) => {
  await page.goto('/#lecture/6/1');
  await expect(page.getByTestId('story-beat')).toHaveText('The beam balances at the mean');
  await expect(eyebrow(page)).toHaveText('The centre of mass');
});

test('L6 step 3 shows the sigma bands under its own eyebrow, not the centre of mass', async ({ page }) => {
  await page.goto('/#lecture/6/3');
  await expect(page.getByTestId('story-beat')).toHaveText('Bands of one, two and three sigma');
  await expect(eyebrow(page)).toHaveText('The three sigma rule');
});

test('L6 step 14 shows the sums of uniforms under its own eyebrow, not the centre of mass', async ({ page }) => {
  await page.goto('/#lecture/6/14');
  await expect(page.getByTestId('story-beat')).toHaveText('Sums of uniforms');
  await expect(eyebrow(page)).toHaveText('Sums of uniforms');
});

test('L6 in Russian: step 3 eyebrow is the three sigma rule', async ({ page }) => {
  await page.goto('/?lang=ru#lecture/6/3');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(eyebrow(page)).toHaveText('Правило трёх сигм');
});

test('L6 in Russian: step 14 eyebrow is the sums of uniforms', async ({ page }) => {
  await page.goto('/?lang=ru#lecture/6/14');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(eyebrow(page)).toHaveText('Суммы равномерных');
});

test('L6 in Russian: step 1 eyebrow is the centre of mass', async ({ page }) => {
  await page.goto('/?lang=ru#lecture/6/1');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(eyebrow(page)).toHaveText('Центр масс');
});
