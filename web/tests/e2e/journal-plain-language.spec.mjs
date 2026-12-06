import { expect, test } from '@playwright/test';

// #384: a first-time student understands the sample journal ("Журнал выборки"). One sentence says what the panel shows
// and what to do with it, the word "зерно" (seed) has a definition a student can read, every icon button has a label
// in the current language, and the journal follows "Новая выборка" to the new seed.

async function setLanguage(page, lang) {
  await page.addInitScript((value) => localStorage.setItem('statum-lab:lang', value), lang);
}

const cyrillic = /[А-Яа-яЁё]/;

for (const lang of ['ru', 'en']) {
  test.describe(`(${lang}) sample journal explains itself`, () => {
    test.beforeEach(async ({ page }) => {
      await setLanguage(page, lang);
    });

    test('one sentence says what the panel shows and what the student can do with it', async ({ page }) => {
      await page.goto('/#record');
      const drawer = page.getByTestId('drawer-record');
      await expect(drawer).toBeVisible();
      const purpose = drawer.locator('.record-purpose');
      await expect(purpose).toBeVisible();
      const text = (await purpose.innerText()).trim();
      // One sentence: a single terminating full stop at most.
      expect((text.match(/[.!?](\s|$)/g) ?? []).length, text).toBeLessThanOrEqual(1);
      if (lang === 'ru') {
        expect(text).toMatch(/выборк/i);
        expect(text).toMatch(/«Новая выборка»/);
      } else {
        expect(text).toMatch(/sample/i);
        expect(text).toMatch(/“Resample”/);
      }
    });

    test('the word seed is defined in one sentence a student can read and hover', async ({ page }) => {
      await page.goto('/#record');
      const drawer = page.getByTestId('drawer-record');
      const seed = drawer.locator('.session-source');
      await expect(seed).toHaveAttribute('title', /same seed gives the same sample|то же зерно даёт ту же выборку/);
      const definition = drawer.locator('.record-seed');
      await expect(definition).toBeVisible();
      const text = (await definition.innerText()).trim();
      expect((text.match(/[.!?](\s|$)/g) ?? []).length, text).toBeLessThanOrEqual(1);
      if (lang === 'ru') expect(text).toMatch(/^Зерно — число/);
      else expect(text).toMatch(/^The seed is the number/);
    });

    test('every icon or unlabeled button in the journal has a label in the current language', async ({ page }) => {
      await page.goto('/#record');
      const drawer = page.getByTestId('drawer-record');
      await expect(drawer).toBeVisible();
      const buttons = drawer.locator('button');
      const count = await buttons.count();
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        const button = buttons.nth(i);
        const name = await button.evaluate((el) => (el.getAttribute('aria-label') || el.textContent || '').trim());
        expect(name, `button ${i} has no accessible name`).not.toBe('');
        if (lang === 'ru') expect(name, `button ${i} "${name}" is not Russian`).toMatch(cyrillic);
      }
    });

    test('the journal follows "Новая выборка" to the new seed and values', async ({ page }) => {
      await page.goto('/#orbit/variables');
      const sceneSeed = page.locator('.orbit-console .session-source b');
      await expect(sceneSeed).toHaveText('2048');
      await page.locator('.orbit-console .resample').click();
      await expect(sceneSeed).toHaveText('2049');
      await page.locator('a[href="#record"]').first().click();
      const drawer = page.getByTestId('drawer-record');
      await expect(drawer).toBeVisible();
      await expect(drawer.locator('.session-source')).toContainText('2049');
      await expect(drawer.locator('.record-intro')).toContainText('2049');
    });
  });
}
