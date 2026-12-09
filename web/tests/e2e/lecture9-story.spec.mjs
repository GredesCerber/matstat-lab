import { expect, test } from '@playwright/test';

// #397: lecture 9 is a story like lectures 4 to 8: a live figure beside every step at 1440x900, the callouts still
// open their stations, and the Russian page has the same layout.
const PORT = Number(process.env.PORT ?? 4175);

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('Lecture 9 reads as a story: a live figure beside every step, never an empty column', async ({ page }) => {
  await page.goto('/#lecture/9/1');
  const player = page.getByTestId('lecture-player');
  await expect(page.getByTestId('lecture-dock')).toHaveClass(/scene-dock--story/);
  await expect(page.getByTestId('story-beat')).toHaveText('Unit arrows, each turned by its angle');
  for (let step = 1; step <= 7; step++) {
    await page.goto(`/#lecture/9/${step}`);
    await expect(player.locator('.story-step.is-active')).toHaveAttribute('data-step', String(step));
    const figure = player.locator('.story-figure');
    await expect(figure.locator('canvas.figure-canvas')).toBeVisible();
    const box = await figure.locator('canvas.figure-canvas').boundingBox();
    expect(box.width, `step ${step}: figure width`).toBeGreaterThan(300);
    expect(box.height, `step ${step}: figure height`).toBeGreaterThan(200);
  }
  // step 5 shows the binomial sums against the normal curve
  await page.goto('/#lecture/9/5');
  await expect(page.getByTestId('story-beat')).toHaveText('The normal law appears');
  await expect(page.locator('.story-stage-eyebrow')).toHaveText('The normal distribution factory');
});

test('Lecture 9 callouts open their stations: step 1 charfn, step 5 clt', async ({ page }) => {
  await page.goto('/#lecture/9/1');
  await page.getByRole('link', { name: /Spin the unit vectors/ }).first().click();
  await expect(page).toHaveURL(/#station\/charfn\?seed=121&/);
  await expect(page.getByTestId('station-dock').getByRole('heading', { name: 'Characteristic function', exact: true })).toBeVisible();

  await page.goto('/#lecture/9/5');
  await page.getByRole('link', { name: /Watch binomial laws turn into the bell/ }).first().click();
  await expect(page).toHaveURL(/#station\/clt\?seed=125&/);
});

test.describe('Russian', () => {
  test.use({
    storageState: { cookies: [], origins: [{ origin: `http://127.0.0.1:${PORT}`, localStorage: [{ name: 'statum-lab:lang', value: 'ru' }] }] },
  });

  test('Lecture 9 in Russian: the same story layout, a figure beside every step', async ({ page }) => {
    await page.goto('/#lecture/9/1');
    const player = page.getByTestId('lecture-player');
    await expect(page.getByTestId('lecture-dock')).toHaveClass(/scene-dock--story/);
    await expect(page.locator('.story-stage-eyebrow')).toHaveText('Характеристическая функция как стрелки');
    for (const step of [1, 5, 7]) {
      await page.goto(`/#lecture/9/${step}`);
      await expect(player.locator('.story-step.is-active')).toHaveAttribute('data-step', String(step));
      const box = await player.locator('.story-figure canvas.figure-canvas').boundingBox();
      expect(box.width, `step ${step}: figure width`).toBeGreaterThan(300);
    }
  });
});
