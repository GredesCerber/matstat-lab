import { expect, test } from '@playwright/test';

// #410: on the desktop screen (1440x900) no station parameter names a numbered item the student cannot see.
const numbered = /functions?\s*\d|laws?\s*\d|formulas?\s*\(?\d|функци\w*\s*\d|закон\w*\s*\d|формул\w*\s*\(?\d/i;

test.use({ viewport: { width: 1440, height: 900 } });

test('Transform labels name the function button they control', async ({ page }) => {
  await page.goto('/#station/transform?seed=3');
  for (const id of ['p-alpha', 'p-b', 'p-beta', 'p-lambda', 'p-sigma']) {
    const label = page.locator(`label[for="${id}"]`);
    await expect(label).toBeVisible();
    await expect(label).not.toHaveText(numbered);
  }
  // The function buttons are chips, and the labels above quote their names.
  await expect(page.getByRole('radiogroup').filter({ hasText: /αx|ax/ }).first()).toBeVisible();
});

test('Moments parameters name their laws', async ({ page }) => {
  await page.goto('/#station/moments?seed=3');
  for (const id of ['p-p', 'p-m', 'p-lambda', 'p-sigma', 'p-a', 'p-b']) {
    const label = page.locator(`label[for="${id}"]`);
    if (await label.count()) await expect(label).not.toHaveText(numbered);
  }
});

test('Bayes mode is four named choices, with no number field', async ({ page }) => {
  await page.goto('/#station/bayes?seed=3');
  const modes = page.getByRole('radiogroup', { name: /View|Вид/ });
  await expect(modes).toBeVisible();
  await expect(modes.getByRole('radio')).toHaveCount(4);
  await expect(modes.getByRole('radio', { name: /events|события/ })).toBeVisible();
  await expect(modes.getByRole('radio', { name: /independence|независимость/ })).toBeVisible();
  await expect(modes.getByRole('radio', { name: /Bayes|Байеса/ })).toBeVisible();
  await expect(modes.getByRole('radio', { name: /guessing|угадывает/ })).toBeVisible();
  await expect(page.locator('input#p-view')).toHaveCount(0);
  await modes.getByRole('radio', { name: /guessing|угадывает/ }).click();
  await expect(page).toHaveURL(/view=4/);
});
