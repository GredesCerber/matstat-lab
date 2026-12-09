import { expect, test } from '@playwright/test';

for (const lang of ['ru', 'en']) {
  test.describe(`sample journal (${lang})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem('statum-lab:lang', value), lang);
    });

    test('explains its purpose and defines seed visibly and on hover', async ({ page }) => {
      await page.goto('/#record');
      const drawer = page.getByTestId('drawer-record');
      const purpose = drawer.locator('.record-purpose');
      await expect(purpose).toBeVisible();
      const text = await purpose.innerText();
      expect(text.match(/[.!?](?:\s|$)/g)).toHaveLength(1);
      expect(text).toMatch(lang === 'ru' ? /выборк.*«Новая выборка»/i : /sample.*Resample/i);
      const seed = drawer.locator('.session-source');
      await expect(seed).toHaveAttribute('title', lang === 'ru' ? /то же зерно даёт ту же выборку/ : /same seed gives the same sample/);
      const definition = drawer.locator('.record-seed');
      await expect(definition).toBeVisible();
      await expect(definition).toHaveText(lang === 'ru' ? /^Зерно — число.*\.$/ : /^The seed is the number.*\.$/);
    });

    test('every button has an accessible name in the current language', async ({ page }) => {
      await page.goto('/#record');
      const drawer = page.getByTestId('drawer-record');
      const buttons = drawer.locator('button');
      const count = await buttons.count();
      expect(count).toBeGreaterThan(0);
      // getByRole resolves the actual accessible name, including aria-labelledby.
      await expect(drawer.getByRole('button', { name: lang === 'ru' ? /[А-Яа-яЁё]/ : /\S/ })).toHaveCount(count);
    });

    test('resampling updates the journal seed and plotted sample', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/#record');
      const drawer = page.getByTestId('drawer-record');
      await expect(drawer.locator('.session-source')).toContainText('2048');
      const points = await drawer.locator('.trace-chart polyline').getAttribute('points');
      await page.goto('/#orbit/variables');
      await page.locator('.orbit-console .resample').click();
      await page.locator('a[href="#record"]').first().click();
      await expect(drawer.locator('.session-source')).toContainText('2049');
      await expect(drawer.locator('.record-intro')).toContainText('2049');
      await expect(drawer.locator('.trace-chart polyline')).not.toHaveAttribute('points', points);
    });
  });
}
