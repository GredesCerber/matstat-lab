import { expect, test } from '@playwright/test';

const examples = [
  ['3/1', 'bernoulli-jacob', 'Bernoulli'],
  ['8/8', 'lyapunov', 'Lyapunov'],
  ['12/7', 'fisher', 'Fisher'],
];

for (const width of [390, 1280]) {
  test(`archival portraits load with source and fit the lecture at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });

    for (const [step, slug, name] of examples) {
      await page.goto(`/#lecture/${step}`);
      const card = page.locator(`.portrait[data-slug="${slug}"]`);
      const image = card.locator('img.portrait-image');
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((el) => el.naturalWidth)).toBeGreaterThan(0);
      await expect(image).toHaveCSS('filter', /grayscale/);
      await expect(card.locator('figcaption')).toContainText(name);
      await expect(card.locator('.portrait-line')).not.toBeEmpty();
      await expect(page.locator('[data-testid="step-counter"]')).toBeVisible();
      const credit = page.locator(`.portrait[data-slug="${slug}"] .portrait-attribution:visible, .scientist-card[data-slug="${slug}"] > .scientist-card-text .portrait-attribution:visible`);
      const more = page.locator(`.scientist-card[data-slug="${slug}"] .scientist-card-toggle`);
      if (!(await credit.isVisible()) && await more.isVisible()) await more.click();
      await expect(credit).toContainText(/public domain|CC BY|PD-/i);
      await expect(credit.locator('a[href^="https://commons.wikimedia.org/"]')).toBeVisible();
      const imageBox = await image.boundingBox();
      const cardBox = await card.boundingBox();
      expect(imageBox.x).toBeGreaterThanOrEqual(cardBox.x - 1);
      expect(imageBox.y).toBeGreaterThanOrEqual(cardBox.y - 1);
      expect(imageBox.y + imageBox.height).toBeLessThanOrEqual(cardBox.y + cardBox.height + 1);
      expect(imageBox.x + imageBox.width).toBeLessThanOrEqual(Math.min(width, cardBox.x + cardBox.width) + 1);
    }
  });
}

test('a failed archival image and an unlisted scientist keep the existing fallback', async ({ page }) => {
  await page.route('**/portraits/bernoulli-jacob.webp', (route) => route.fulfill({ status: 404 }));
  await page.route('**/portraits/bernoulli-jacob.txt', (route) => route.fulfill({ status: 404 }));
  await page.route('**/portraits/kerrich.txt', (route) => route.fulfill({ status: 404 }));
  for (const [step, slug, name] of [examples[0], ['1/15', 'kerrich', 'Kerrich']]) {
    await page.goto(`/#lecture/${step}`);
    const card = page.locator(`.portrait[data-slug="${slug}"]`);
    await expect(card.locator('.portrait-placeholder')).toBeVisible();
    await expect(card.locator('figcaption')).toContainText(name);
  }
});

test('extended archive shows Galton in context and credits the licensed Neyman photograph', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });

  await page.goto('/#lecture/8/7');
  const galton = page.locator('.portrait[data-slug="galton"] img.portrait-image');
  await expect(galton).toBeVisible();
  await expect.poll(() => galton.evaluate((image) => image.naturalWidth)).toBe(480);

  await page.goto('/#lecture/12/3');
  const neyman = page.locator('.scientist-card[data-slug="neyman"]');
  await expect(neyman.locator('img.portrait-image')).toBeVisible();
  await neyman.locator('.scientist-card-toggle').click();
  const credit = neyman.locator('.portrait-attribution:visible');
  await expect(credit).toContainText('Konrad Jacobs');
  await expect(credit).toContainText('converted to grayscale');
  await expect(credit.getByRole('link', { name: 'CC BY-SA 2.0 DE' }))
    .toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/2.0/de/');
});
