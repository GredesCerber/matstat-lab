import { expect, test } from '@playwright/test';

// Issue #336: phone and tablet chrome. The header is one line with a labelled overflow menu at 390x844 and at
// 768x1024 (tablet portrait); the orbit names stay readable on touch screens; a 20-step lecture shows
// "Step N of M" with a control that opens the full step list; no screen scrolls sideways.
// Runs in the phone-390 project (390 cases, and the 820 home) and the tablet-portrait project (768 cases).

const WIDTH_BY_PROJECT = { 'phone-390': 390, 'tablet-portrait': 768 };

// Accepted labels per orbit, in the English UI (storageState sets lang=en): full name or the short name.
const ORBIT_NAMES = [
  ['Probability', 'Prob'],
  ['Random variables', 'Vars'],
  ['Limit theorems', 'Limits'],
  ['Statistics', 'Stats'],
];

const PAGE_ROUTES = [
  '/#orbit/probability',
  '/#orbit/variables',
  '/#orbit/limits',
  '/#orbit/statistics',
  '/#station/darts?view=4',
  '/#station/distribution',
  '/#lecture/1/1',
  '/#lecture/8/1',
  '/#lectures',
  '/#record',
  '/#notes',
];

const box = async (locator) => {
  const bounds = await locator.boundingBox();
  expect(bounds).not.toBeNull();
  return bounds;
};

async function expectPageToFit(page) {
  const { viewport, width } = await page.evaluate(() => ({
    viewport: window.innerWidth,
    width: document.scrollingElement.scrollWidth,
  }));
  expect(width, 'no horizontal page overflow').toBeLessThanOrEqual(viewport);
}

async function expectOneLineHeader(page) {
  const viewport = page.viewportSize();
  const bar = await box(page.locator('header.lab-bar'));
  expect(bar.height, 'the header is one line high').toBeLessThanOrEqual(56);
  const items = page.locator('header.lab-bar a:visible, header.lab-bar button:visible');
  const count = await items.count();
  expect(count).toBeGreaterThanOrEqual(5);
  const centres = [];
  for (let i = 0; i < count; i++) {
    const b = await box(items.nth(i));
    expect(b.height, 'no header item wraps onto a second line').toBeLessThanOrEqual(48);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, 'no header item is clipped by the right edge').toBeLessThanOrEqual(viewport.width);
    centres.push(b.y + b.height / 2);
  }
  expect(Math.max(...centres) - Math.min(...centres), 'the items share one row').toBeLessThanOrEqual(2);
}

async function expectOverflowMenu(page) {
  const bar = page.locator('header.lab-bar');
  const more = bar.getByRole('button', { name: 'More', exact: true });
  const sample = bar.getByRole('link', { name: 'Sample record', exact: true });
  const lang = bar.getByRole('button', { name: 'Переключить на русский' });

  // The right-hand links that stay in the bar are whole, not clipped.
  for (const name of ['Lectures', 'Lab notes']) {
    const link = await box(bar.getByRole('link', { name, exact: true }));
    expect(link.x + link.width).toBeLessThanOrEqual(page.viewportSize().width);
  }

  // Secondary items (sample journal, language) sit in the labelled overflow menu.
  await expect(more).toBeVisible();
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(sample).toBeHidden();
  await expect(lang).toBeHidden();

  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(sample).toBeVisible();
  await expect(lang).toBeVisible();
  for (const control of [sample, lang, more]) {
    const b = await box(control);
    expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize().width);
    expect(b.x).toBeGreaterThanOrEqual(0);
  }

  await page.keyboard.press('Escape');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await expect(sample).toBeHidden();
}

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!(testInfo.project.name in WIDTH_BY_PROJECT), 'Runs in the phone-390 and tablet-portrait projects.');
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('at 390x844 and 820x1180 every orbit shows its name, not only its numeral', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390', 'The 390 and 820 sizes run in the phone-390 project.');
  for (const [width, height] of [[820, 1180], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/#orbit/probability');
    const links = page.locator('nav.orbit-switch a');
    await expect(links).toHaveCount(ORBIT_NAMES.length);
    for (let i = 0; i < ORBIT_NAMES.length; i++) {
      const label = links.nth(i).locator('.orbit-name-full:visible, .orbit-name-short:visible');
      await expect(label, `orbit ${i + 1} at ${width}px`).toHaveCount(1);
      expect(ORBIT_NAMES[i]).toContain((await label.innerText()).trim());
    }
  }
});

test('at 390x844 the header is one line, its secondary items sit in a labelled overflow menu', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390', 'The 390 size runs in the phone-390 project.');
  await page.goto('/#orbit/probability');
  await expectOneLineHeader(page);
  await expectOverflowMenu(page);
  await expectPageToFit(page);
});

test('at 768x1024 (tablet portrait) the header is one line and its right-hand links are not clipped', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'tablet-portrait', 'The 768 size runs in the tablet-portrait project.');
  await page.goto('/#orbit/probability');
  await expectOneLineHeader(page);
  await expectOverflowMenu(page);
  await expectPageToFit(page);
});

test('lecture 1 at 390x844 shows "Step N of M" and opens the full step list without clipping', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-390', 'The 390 size runs in the phone-390 project.');
  await page.goto('/#lecture/1/1');
  const player = page.getByTestId('lecture-player');
  const list = player.locator('nav.lecture-steps');
  await expect(list.locator('a').first()).toBeAttached();
  const total = await list.locator('a').count();
  expect(total).toBeGreaterThan(1);

  const toggle = player.getByRole('button', { name: new RegExp(`Step 1 of ${total}\\b`) });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(list).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(list).toBeVisible();
  const links = list.locator('a');
  await expect(links).toHaveCount(total);
  const width = page.viewportSize().width;
  for (const link of await links.all()) {
    const b = await box(link);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(width);
  }
  expect(await list.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expectPageToFit(page);
});

test('no screen scrolls sideways at 390x844 or at 768x1024', async ({ page }) => {
  for (const path of PAGE_ROUTES) {
    await page.goto(path);
    await expect(page.locator('header.lab-bar')).toBeVisible();
    await expectPageToFit(page);
  }
});
