import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

for (const lang of ['en', 'ru']) {
  test(`lecture 5 explains formula, chart and controls (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/?lang=${lang}#lecture/5/1`);
    await expect(page.getByTestId('story-beat')).toHaveText(lang === 'ru' ? 'Исходы несут значения' : 'Outcomes carry values');
    const step = page.locator('[data-step="1"]');
    const formulas = step.getByTestId('live-formula');
    if (lang === 'ru') {
      await expect(page.locator('.figure-label').filter({ hasText: 'Опытов: 600' })).toBeVisible();
    }
    await expect(formulas.nth(1).locator('[data-v="MX"][data-role="res"]')).toHaveText('7');
    await expect(formulas.nth(1).locator('[data-v="xbar"][data-role="res"]')).toBeVisible();
    await expect(formulas.nth(2).locator('[data-v="gap"][data-role="res"]')).toBeVisible();
    for (const formula of await formulas.all()) await expect(formula).not.toContainText('≈');
    await expect(page.locator('.figure-label').filter({ hasText: lang === 'ru' ? 'частота' : 'frequency' }).first()).toBeVisible();
    await expect(page.locator('.figure-label').filter({ hasText: lang === 'ru' ? 'вероятность' : 'probability' }).first()).toBeVisible();
    await expect(page.locator('.figure-label').filter({ hasText: lang === 'ru' ? 'один опыт' : 'one experiment' }).first()).toBeVisible();
    await expect(step.locator('.story-whatif')).toContainText(lang === 'ru' ? 'Каждая кнопка' : 'Each chip');
  });
}
