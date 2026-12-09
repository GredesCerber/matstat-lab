import { expect, test } from '@playwright/test';

for (const width of [1440, 390]) {
  test(`lecture 2 opens the seeded tetrahedron at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#lecture/2/3');
    const link = page.locator('a[href*="#station/bayes"][href*="view=2"][href*="model=1"]').first();
    await expect(link).toBeAttached();
    await link.click();
    const visual = page.getByTestId('bernstein-tetrahedron');
    await expect(visual).toBeVisible();
    await expect(visual.locator('[data-face]')).toHaveCount(4);
    await expect(visual).toContainText('ABC');
    await expect(visual.locator('[data-active="true"]')).toHaveCount(1);
    await expect(visual).toHaveAttribute('data-reduced', 'true');
    const box = await visual.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole('button', { name: /Play the experiment|Запустить эксперимент|Stop the experiment|Остановить эксперимент/ })).toBeAttached();
    const readouts = page.getByRole('table', { name: /Readouts|Показания/ });
    await readouts.scrollIntoViewIfNeeded();
    await expect(readouts).toBeVisible();
  });
}

test('replay preserves the last trial; product-only model hides the visual', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/bayes?seed=6&view=2&model=1&n=100');
  const visual = page.getByTestId('bernstein-tetrahedron');
  await expect(visual).toBeVisible();
  await expect(visual).toHaveAttribute('data-result', 'A');
  await expect(visual).toHaveAttribute('data-trial', '100');
  await expect(visual.locator('.sr-only')).toHaveText(/Events that occurred: A|Произошли события: A/);
  const face = 'A', trial = '100';
  await page.reload();
  await expect(visual).toHaveAttribute('data-result', face);
  await expect(visual).toHaveAttribute('data-trial', trial);
  await page.goto('/#station/bayes?seed=6&view=2&model=2&n=100');
  await expect(visual).toHaveCount(0);
});

test('pausing cancels the current roll, and closing removes it', async ({ page }) => {
  await page.goto('/#station/bayes?seed=6&view=2&model=1&n=100');
  const visual = page.getByTestId('bernstein-tetrahedron');
  await expect(visual).toBeVisible();
  const stop = page.getByRole('button', { name: /Stop the experiment|Остановить эксперимент/ });
  await stop.click();
  await expect(visual.locator('.tetra-object')).toHaveAttribute('data-playing', 'false');
  await expect(visual.locator('.tetra-roll')).toHaveCSS('animation-name', 'none');
  await page.keyboard.press('Escape');
  await expect(visual).toHaveCount(0);
});

test('the lecture link and readouts remain reachable on a touch phone', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: `http://127.0.0.1:${process.env.PORT ?? 4175}`, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  try {
    await page.goto('/#lecture/2/3');
    await page.locator('a[href*="#station/bayes"][href*="view=2"][href*="model=1"]').first().click();
    await expect(page.getByTestId('bernstein-tetrahedron')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const readouts = page.getByRole('table', { name: /Readouts|Показания/ });
    await readouts.scrollIntoViewIfNeeded();
    await expect(readouts).toBeVisible();
  } finally {
    await context.close();
  }
});
