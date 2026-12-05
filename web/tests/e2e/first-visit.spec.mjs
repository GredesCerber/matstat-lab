import { expect, test } from '@playwright/test';

// #349: on a first visit a compact strip on the scene says what the lab is and offers two ways in: lecture 1, step 1,
// and the orbit's primary experiment (the Distribution Explorer on orbit II). No modal, no tour, no extra page. Once
// used or dismissed it never comes back.

const flag = 'statum-lab:first-visit-done';
const copy = {
  en: { region: 'Start here', lecture: 'Start with lecture 1', experiment: 'Open an experiment', hide: 'Hide this hint' },
  ru: { region: 'С чего начать', lecture: 'Начать с лекции 1', experiment: 'Открыть эксперимент', hide: 'Скрыть подсказку' },
};
const strip = (page, lang = 'en') => page.getByRole('region', { name: copy[lang].region });

const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const sizes = [
  { name: 'laptop', use: { viewport: { width: 1366, height: 768 } } },
  { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  // a small laptop window: the strip must still fit beside or instead of the title
  { name: 'small window', use: { viewport: { width: 1024, height: 768 } } },
  { name: 'tablet', use: { viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true } },
];

for (const size of sizes) {
  test.describe(`first visit at ${size.name} size`, () => {
    test.use(size.use);
    for (const lang of ['ru', 'en']) {
      test(`(${lang}) a compact strip offers lecture 1 and the primary experiment without covering the scene`, async ({ page }) => {
        await page.addInitScript((value) => localStorage.setItem('statum-lab:lang', value), lang);
        await page.goto('/#orbit/variables');
        const region = strip(page, lang);
        await expect(region).toBeVisible();
        // One sentence says what the lab is.
        expect((await region.locator('p').innerText()).trim().length).toBeGreaterThan(30);
        await expect(region.getByRole('link', { name: copy[lang].lecture })).toHaveAttribute('href', '#lecture/1/1');
        await expect(region.getByRole('link', { name: copy[lang].experiment })).toHaveAttribute('href', '#station/distribution');
        await expect(region.getByRole('button', { name: copy[lang].hide })).toBeVisible();
        // It sits on the scene: it covers neither a station card nor the globe, and the page does not scroll sideways.
        const box = await region.boundingBox();
        for (const card of await page.locator('.orbit-node').all()) {
          const other = await card.boundingBox();
          if (other) expect(overlaps(box, other), 'strip over a station card').toBe(false);
        }
        expect(overlaps(box, await page.locator('.orbital-disc').boundingBox()), 'strip over the globe').toBe(false);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.use.viewport.width);
        // The scene clips overflow, so scrollWidth alone cannot catch a strip cut off at the edge: every control lies
        // inside the window.
        for (const control of await region.locator('a, button').all()) {
          const c = await control.boundingBox();
          expect(c.x, 'control inside the window').toBeGreaterThanOrEqual(0);
          expect(c.x + c.width, 'control inside the window').toBeLessThanOrEqual(size.use.viewport.width);
        }
      });
    }
  });
}

test('"Start with lecture 1" opens lecture 1, step 1, and the strip does not come back', async ({ page }) => {
  await page.goto('/#orbit/variables');
  await strip(page).getByRole('link', { name: 'Start with lecture 1' }).click();
  await expect(page).toHaveURL(/#lecture\/1\/1/);
  await expect(page.getByTestId('lecture-dock')).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), flag)).toBe('1');
  await page.goto('/#orbit/variables');
  await expect(page.locator('.orbit-node').first()).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.orbit-node').first()).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
});

test('"Open an experiment" opens the Distribution Explorer, and the strip does not come back', async ({ page }) => {
  await page.goto('/#orbit/probability');
  await strip(page).getByRole('link', { name: 'Open an experiment' }).click();
  await expect(page).toHaveURL(/#station\/distribution/);
  await expect(page.getByTestId('station-dock')).toBeVisible();
  await expect(page.getByTestId('station-dock').getByRole('heading', { name: 'Distribution Explorer', exact: true })).toBeVisible();
  await page.goto('/#orbit/variables');
  await expect(page.locator('.orbit-node').first()).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
});

test('the strip is reachable by keyboard; dismissing it moves focus to the first station and it stays hidden', async ({ page }) => {
  await page.goto('/#orbit/variables');
  const region = strip(page);
  await expect(region).toBeVisible();
  // Tab from the top of the page reaches the strip's first action within a few presses.
  const first = region.getByRole('link', { name: 'Start with lecture 1' });
  let reached = false;
  for (let i = 0; i < 25 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await first.evaluate((el) => el === document.activeElement);
  }
  expect(reached, 'Tab reaches "Start with lecture 1"').toBe(true);
  await page.keyboard.press('Tab');
  await expect(region.getByRole('link', { name: 'Open an experiment' })).toBeFocused();
  await page.keyboard.press('Tab');
  const hide = region.getByRole('button', { name: 'Hide this hint' });
  await expect(hide).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(region).toHaveCount(0);
  await expect(page.locator('.orbital-nodes a').first()).toBeFocused();
  await page.reload();
  await expect(page.locator('.orbit-node').first()).toBeVisible();
  await expect(strip(page)).toHaveCount(0);
});

test('under reduced motion the strip appears without animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#orbit/variables');
  const region = strip(page);
  await expect(region).toBeVisible();
  expect(await region.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
});

test('while a station is open the hidden strip cannot take focus', async ({ page }) => {
  await page.goto('/#station/urn');
  const dock = page.getByTestId('station-dock');
  await expect(dock).toBeVisible();
  await expect(strip(page)).toHaveCount(1);
  // The heading fades out under an open station; its strip is inert, so keyboard focus never lands on it.
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.first-visit'))).toBe(false);
  }
});

test('opening an action in a new tab keeps the strip in this one', async ({ page, context }) => {
  await page.goto('/#orbit/variables');
  const link = strip(page).getByRole('link', { name: 'Open an experiment' });
  const opened = context.waitForEvent('page');
  await link.click({ modifiers: ['Control'] });
  await (await opened).close();
  await expect(strip(page)).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), flag)).toBeNull();
});

// The strip and the sample-bar note (#348) share the home with the station cards: on a small laptop and a tablet the
// bar keeps to one row below the lowest card.
for (const size of [{ viewport: { width: 1024, height: 768 } }, { viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true }]) {
  test.describe(`sample bar at ${size.viewport.width}×${size.viewport.height}`, () => {
    test.use(size);
    for (const lang of ['ru', 'en']) {
      test(`(${lang}) the sample bar stays below the station cards`, async ({ page }) => {
        await page.addInitScript((value) => localStorage.setItem('statum-lab:lang', value), lang);
        await page.goto('/#orbit/variables');
        await expect(page.locator('.orbit-console-note')).toBeVisible();
        const bar = await page.locator('.orbit-console').boundingBox();
        for (const card of await page.locator('.orbit-node').all()) {
          const box = await card.boundingBox();
          expect(box.y + box.height, 'card above the sample bar').toBeLessThanOrEqual(bar.y);
        }
      });
    }
  });
}
