import { expect, test } from '@playwright/test';

// #535: the lab menu offers the desktop app. Windows, macOS and Linux link to the permanent
// `releases/latest/download/<name>` URLs from docs/release.md, the visitor's OS comes first, a secondary link opens the
// releases page, and inside the desktop app (Tauri) the entry is hidden.

const repo = 'https://github.com/GredesCerber/matstat-lab';
const links = {
  windows: `${repo}/releases/latest/download/StatumLab-windows-x64-setup.exe`,
  macos: `${repo}/releases/latest/download/StatumLab-macos-universal.dmg`,
  linux: `${repo}/releases/latest/download/StatumLab-linux-x86_64.AppImage`,
};
const deb = `${repo}/releases/latest/download/StatumLab-linux-amd64.deb`;
const allReleases = `${repo}/releases/latest`;
const copy = {
  en: { entry: 'Download the app', all: 'All downloads and release notes' },
  ru: { entry: 'Скачать приложение', all: 'Все файлы и описание выпуска' },
};
const agents = {
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  macos: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

/** Opens the "More" menu where the header folds it away (narrow screens); on wide screens the entries are inline. */
async function openMenu(page) {
  const more = page.locator('.lab-more');
  if (await more.isVisible()) await more.click();
}

async function openDownload(page, lang) {
  await openMenu(page);
  const entry = page.getByRole('button', { name: copy[lang].entry });
  await expect(entry).toBeVisible();
  await entry.click();
  const panel = page.getByRole('group', { name: copy[lang].entry });
  await expect(panel).toBeVisible();
  return { entry, panel };
}

for (const [os, userAgent] of Object.entries(agents)) {
  test.describe(`download entry for a ${os} visitor`, () => {
    test.use({ userAgent });
    for (const lang of ['en', 'ru']) {
      test(`(${lang}) offers Windows, macOS and Linux with ${os} first and permanent links`, async ({ page }) => {
        await page.addInitScript((value) => localStorage.setItem('statum-lab:lang', value), lang);
        await page.goto('/#orbit/variables');
        const { entry, panel } = await openDownload(page, lang);
        await expect(entry).toHaveAttribute('aria-expanded', 'true');

        // Three OS links with the fixed URLs, the visitor's OS first and marked as preselected.
        const osLinks = panel.locator('a[data-os]');
        await expect(osLinks).toHaveCount(3);
        const order = await osLinks.evaluateAll((all) => all.map((a) => a.getAttribute('data-os')));
        expect(order[0]).toBe(os);
        expect([...order].sort()).toEqual(['linux', 'macos', 'windows']);
        for (const [name, href] of Object.entries(links)) {
          await expect(panel.locator(`a[data-os="${name}"]`)).toHaveAttribute('href', href);
        }
        await expect(osLinks.first()).toHaveAttribute('aria-current', 'true');
        await expect(panel.locator('a[aria-current]')).toHaveCount(1);

        // Linux also has the Debian package; a secondary link opens the latest release page.
        await expect(panel.locator(`a[href="${deb}"]`)).toHaveCount(1);
        await expect(panel.getByRole('link', { name: copy[lang].all })).toHaveAttribute('href', allReleases);

        // Every link is visible inside the window.
        const width = page.viewportSize().width;
        for (const link of await panel.getByRole('link').all()) {
          await expect(link).toBeVisible();
          const box = await link.boundingBox();
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
        }

        // Escape closes the panel.
        await page.keyboard.press('Escape');
        await expect(panel).toBeHidden();
      });
    }
  });
}

test.describe('download entry for an unknown OS', () => {
  test.use({ userAgent: 'Mozilla/5.0 (PlayStation; PlayStation 5/2.26) AppleWebKit/605.1.15 (KHTML, like Gecko)' });
  test('keeps the default order and preselects nothing', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('statum-lab:lang', 'en'));
    await page.goto('/#orbit/variables');
    const { panel } = await openDownload(page, 'en');
    const order = await panel.locator('a[data-os]').evaluateAll((all) => all.map((a) => a.getAttribute('data-os')));
    expect(order).toEqual(['windows', 'macos', 'linux']);
    await expect(panel.locator('a[aria-current]')).toHaveCount(0);
  });
});

test('the desktop app hides the download entry', async ({ page }) => {
  // Tauri injects __TAURI_INTERNALS__ before any page script; isDesktopApp() reads it. The fake invoke rejects, so
  // the update prompt quietly finds nothing.
  await page.addInitScript(() => {
    localStorage.setItem('statum-lab:lang', 'en');
    window.__TAURI_INTERNALS__ = { invoke: () => Promise.reject(new Error('no backend in the test')), transformCallback: () => 0 };
  });
  await page.goto('/#orbit/variables');
  await openMenu(page);
  await expect(page.locator('#lab-menu').getByRole('link', { name: 'Lectures' })).toBeVisible();
  await expect(page.getByRole('button', { name: copy.en.entry })).toHaveCount(0);
  await expect(page.locator('a[href*="/releases/"]')).toHaveCount(0);
});

// The desktop project runs this spec at a laptop size; on a phone-width window the entry sits in the "More" menu.
test.describe('download entry in the narrow overflow menu', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: agents.windows });
  test('opens inside the More menu with every link on screen', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('statum-lab:lang', 'en'));
    await page.goto('/#orbit/variables');
    await expect(page.locator('.lab-more')).toBeVisible();
    const { panel } = await openDownload(page, 'en');
    await expect(panel.locator('a[data-os]').first()).toHaveAttribute('data-os', 'windows');
    for (const link of await panel.getByRole('link').all()) {
      await expect(link).toBeInViewport();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});
