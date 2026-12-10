import { expect, test } from '@playwright/test';

// #407: lectures 2 and 3 at 1440x900. A step shows its live figure on the right, or its text uses the full width;
// the right column never holds portraits alone.
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

for (const n of [2, 3]) {
  test(`lecture ${n}: every step has a figure on the right or a full-width text column, never portraits alone`, async ({ page }) => {
    await page.goto(`/#lecture/${n}/1`);
    const player = page.getByTestId('lecture-player');
    await expect(player).toBeVisible();
    const total = Number((await page.getByTestId('step-counter').innerText()).split('/')[1].trim());
    for (let step = 1; step <= total; step++) {
      await page.goto(`/#lecture/${n}/${step}`);
      await expect(page.getByTestId('step-counter')).toHaveText(new RegExp(`Step ${step} / ${total}`));
      const article = page.locator('.lecture-step');
      const side = article.locator('.lecture-side');
      if (await side.count()) {
        // A right column exists only to hold a live figure.
        await expect(side.getByTestId('lecture-figure')).toBeVisible();
        await expect(side.getByTestId('lecture-figure').locator('canvas').first()).toBeVisible();
      } else {
        const text = await article.locator('.lecture-text').boundingBox();
        const box = await article.boundingBox();
        const grid = article.locator('.lecture-portraits--grid');
        if (await grid.count()) {
          // Scientists sit beside the text in a grid, never alone in the right column and never under a figure-less text.
          const gridBox = await grid.boundingBox();
          expect(gridBox.x, `lecture ${n} step ${step}: scientists sit beside the text`).toBeGreaterThanOrEqual(text.x + text.width - 1);
          expect(gridBox.y + gridBox.height, `lecture ${n} step ${step}: scientists fit the screen`).toBeLessThanOrEqual(900);
        } else {
          expect(text.width, `lecture ${n} step ${step}: text column uses the full width`).toBeGreaterThan(box.width * 0.9);
        }
      }
    }
  });
}

test('lecture 3 step 6 shows the Gauss-curve figure beside the text', async ({ page }) => {
  await page.goto('/#lecture/3/6');
  await expect(page.getByRole('heading', { level: 3 })).toHaveText('Local de Moivre–Laplace theorem');
  const figure = page.getByTestId('lecture-figure');
  await expect(figure).toBeVisible();
  await expect(figure.locator('canvas').first()).toBeVisible();
  await expect(figure.locator('[data-beat="normal"]')).toHaveCount(1);
  const text = await page.locator('.lecture-text').boundingBox();
  const side = await page.locator('.lecture-side').boundingBox();
  expect(side.x).toBeGreaterThan(text.x + text.width - 1);
});
