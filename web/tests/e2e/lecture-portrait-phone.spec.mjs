import { expect, test } from '@playwright/test';

// #412: on a phone, the scientist card of lecture 6 step 3 covered the figure and its table, its name was cut at the
// right edge, and the figure block was squeezed to about 170 px. The card sits inside the figure on desktop (story.spec.mjs).
// The phone-390 project only matches mobile-layout.spec.mjs, so this file sets the 390x844 touch viewport itself.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const box = async (locator) => {
  const bounds = await locator.boundingBox();
  expect(bounds).not.toBeNull();
  return bounds;
};

const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

for (const lang of ['en', 'ru']) {
  test(`#412 (${lang}): lecture 6 step 3 at 390x844 keeps the portrait card off the figure and the table`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('statum-lab:lang', value), lang);
    await page.goto('/#lecture/6/3');
    const cards = page.getByTestId('scientist-cards');
    await expect(cards.locator('.scientist-card')).toHaveCount(1);
    await expect(page.getByTestId('story-beat')).toBeVisible();

    const figure = page.locator('.story-figure');
    const cardsBox = await box(cards);
    expect(overlaps(await box(figure), cardsBox), 'the card covers the figure').toBe(false);
    for (const inner of await figure.locator('canvas, svg, table').all()) {
      expect(overlaps(await box(inner), cardsBox), 'the card covers the chart or the table').toBe(false);
    }
  });

  test(`#412 (${lang}): the phone portrait card shows its name and dates whole`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('statum-lab:lang', value), lang);
    await page.goto('/#lecture/6/3');
    const card = page.getByTestId('scientist-cards').locator('.scientist-card[data-slug="gauss"]');
    await expect(card).toBeVisible();
    const viewport = page.viewportSize();
    const cardBox = await box(card);
    expect(cardBox.x).toBeGreaterThanOrEqual(0);
    expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(viewport.width);
    for (const selector of ['.scientist-card-name', '.scientist-card-name b', '.scientist-card-name span', '.scientist-card-line']) {
      const el = card.locator(selector);
      const bounds = await box(el);
      expect(bounds.x + bounds.width, selector).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1);
      expect(await el.evaluate((node) => node.scrollWidth - node.clientWidth), selector).toBeLessThanOrEqual(1);
    }
    await expect(card.locator('.scientist-card-name')).toContainText('1777–1855');
  });
}

test('#412: the figure block on a phone is at least 240 px tall while lecture 6 step 3 is read', async ({ page }) => {
  await page.goto('/#lecture/6/3');
  await expect(page.getByTestId('story-beat')).toBeVisible();
  expect((await box(page.locator('.story-figure'))).height).toBeGreaterThanOrEqual(240);
});
