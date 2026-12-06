import { expect, test } from '@playwright/test';

// #411: on a 390 or 360 px screen the orbit home must fit the viewport: every station card name and every
// status-bar item visible, and the orbit container no wider than the screen. The phone projects run this spec
// with touch emulation (pointer: coarse); the describe below also runs it with a fine pointer, where the
// header row used to push the grid 130 px past the screen and cut the right column off.

const orbits = ['/', '#orbit/probability', '#orbit/variables', '#orbit/limits', '#orbit/statistics'];

async function openHome(page, route, lang) {
  await page.addInitScript((value) => localStorage.setItem('statum-lab:lang', value), lang);
  await page.goto(`/${route.startsWith('#') ? route : ''}`);
  await page.waitForSelector('.orbital-lab .orbit-node', { timeout: 30_000 });
  await page.waitForLoadState('load');
}

async function expectOrbitFitsScreen(page) {
  const viewport = page.viewportSize();
  const lab = page.locator('.orbital-lab');
  const { labWidth, scrollWidth } = await lab.evaluate((el) => ({
    labWidth: el.getBoundingClientRect().width,
    scrollWidth: el.scrollWidth,
  }));
  expect(labWidth).toBeLessThanOrEqual(viewport.width);
  expect(scrollWidth).toBeLessThanOrEqual(viewport.width);
  expect(await page.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);

  // Every station card on the orbit: its full name is inside the screen and not cut mid-word.
  const names = page.locator('.orbital-lab .orbit-node .orbit-preview-label');
  expect(await names.count()).toBeGreaterThan(0);
  for (const name of await names.all()) {
    const box = await name.boundingBox();
    expect(box).not.toBeNull();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(await name.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
  for (const node of await page.locator('.orbital-lab .orbit-node').all()) {
    const box = await node.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  }

  // The status bar: every item is inside the screen.
  const items = page.locator('.orbital-lab .orbit-console > *:visible');
  expect(await items.count()).toBeGreaterThan(0);
  for (const item of await items.all()) {
    const box = await item.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  }
}

for (const lang of ['en', 'ru']) {
  test.describe(`orbit home grid at phone width, ${lang}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
    });

    test('touch phone: every station card and the status bar fit the screen', async ({ page }) => {
      test.skip((page.viewportSize()?.width ?? 0) > 420, 'Phone widths only.');
      for (const route of orbits) {
        await openHome(page, route, lang);
        await expectOrbitFitsScreen(page);
      }
    });

    test.describe('fine pointer at phone width', () => {
      test.use({ isMobile: false, hasTouch: false });

      test('a narrow window with a mouse: every station card and the status bar fit the screen', async ({ page }) => {
        test.skip((page.viewportSize()?.width ?? 0) > 420, 'Phone widths only.');
        for (const route of orbits) {
          await openHome(page, route, lang);
          await expectOrbitFitsScreen(page);
        }
      });
    });
  });
}
