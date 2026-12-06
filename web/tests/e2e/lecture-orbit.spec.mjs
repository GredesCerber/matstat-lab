import { expect, test } from '@playwright/test';

// #390: the orbit in the top bar follows the lecture that is open, on a fresh profile and when a stored orbit differs.
const currentOrbit = (page) => page.getByRole('navigation', { name: 'Lecture orbits' }).locator('[aria-current="true"]');
const storedOrbit = (page) => page.evaluate(() => localStorage.getItem('statum-lab:orbit'));

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('a fresh profile opening lecture 1 directly shows I Probability as the current orbit', async ({ page }) => {
  await page.goto('/#lecture/1/1');
  await expect(page.getByTestId('lecture-player')).toBeVisible();
  await expect(currentOrbit(page)).toHaveText('I Probability');
  expect(await storedOrbit(page)).toBe('probability');
});

test('picking L01 in the Lectures drawer makes I Probability the current orbit', async ({ page }) => {
  await page.goto('/#lectures');
  await page.getByTestId('drawer-lectures').getByRole('link', { name: /L01/ }).click();
  await expect(page).toHaveURL(/#lecture\/1\/1$/);
  await expect(currentOrbit(page)).toHaveText('I Probability');
});

test('a fresh profile opening lecture 11 directly shows IV Statistics as the current orbit', async ({ page }) => {
  await page.goto('/#lecture/11/1');
  await expect(page.getByTestId('lecture-player')).toBeVisible();
  await expect(currentOrbit(page)).toHaveText('IV Statistics');
  expect(await storedOrbit(page)).toBe('statistics');
});

test('a stored orbit of another topic is replaced by the orbit of the lecture that opens, and stored', async ({ page }) => {
  await page.goto('/#orbit/statistics');
  await expect(currentOrbit(page)).toHaveText('IV Statistics');
  await page.goto('/#lecture/1/1');
  await expect(page.getByTestId('lecture-player')).toBeVisible();
  await expect(currentOrbit(page)).toHaveText('I Probability');
  expect(await storedOrbit(page)).toBe('probability');
});

test('lecture 1 in Russian shows the Russian name of I Probability', async ({ page }) => {
  await page.goto('/?lang=ru#lecture/1/1');
  await expect(page.getByTestId('lecture-player')).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Орбиты лекций' });
  await expect(nav.locator('[aria-current="true"]')).toHaveText(/^I\s+Вероятность/);
});
