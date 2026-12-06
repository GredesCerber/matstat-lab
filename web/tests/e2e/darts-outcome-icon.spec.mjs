import { expect, test } from '@playwright/test';

// #333: the Darts outcome icon shows the latest trial's recorded hit or miss, beside the board's count.
const URL = '/#station/darts?seed=9&view=4&N=4000';

async function lastTrial(board) {
  const dart = board.locator('.board-dart').last();
  const hit = (await dart.getAttribute('data-hit')) !== null;
  return hit ? 'hit' : 'miss';
}

test('Darts outcome icon: the latest dart is shown as hit or miss, with the same text label, and replays with the same seed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(URL);
  const dock = page.getByTestId('station-dock');
  const board = dock.locator('figure.board--region');
  await expect(board.locator('.board-dart')).toHaveCount(400);
  const icon = board.locator('.outcome-icon');
  await expect(icon).toHaveCount(1);
  const outcome = await lastTrial(board);
  await expect(icon).toHaveAttribute('data-outcome', outcome);
  await expect(icon.locator('.outcome-icon-label')).toHaveText(outcome);
  await expect(icon).toHaveAccessibleName(outcome);

  // Replay with the same seed and parameters: the same outcome.
  await page.goto('about:blank');
  await page.goto(URL);
  await expect(board.locator('.board-dart')).toHaveCount(400);
  await expect(board.locator('.outcome-icon')).toHaveAttribute('data-outcome', outcome);
});

test('Darts outcome icon: reduced motion shows the static icon with its text label and no transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(URL);
  const board = page.getByTestId('station-dock').locator('figure.board--region');
  const icon = board.locator('.outcome-icon');
  await expect(icon).toHaveAttribute('data-reduced', 'true');
  await expect(icon).toHaveAttribute('data-landed', 'true');
  const duration = await icon.locator('.oi-dart').evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(duration.split(',').every((d) => parseFloat(d) === 0)).toBe(true);
  await expect(icon.locator('.outcome-icon-label')).toHaveText(await lastTrial(board));
});

test('Darts outcome icon: without reduced motion the dart lands, and the outcome is the same', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(URL);
  const board = page.getByTestId('station-dock').locator('figure.board--region');
  const icon = board.locator('.outcome-icon');
  await expect(icon).not.toHaveAttribute('data-reduced', /.*/);
  await expect(icon).toHaveAttribute('data-landed', 'true');
  await expect(icon).toHaveAttribute('data-outcome', await lastTrial(board));
});

test('Darts outcome icon: Russian label', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('statum-lab:lang', 'ru'));
  await page.goto(URL);
  const board = page.getByTestId('station-dock').locator('figure.board--region');
  const outcome = await lastTrial(board);
  await expect(board.locator('.outcome-icon-label')).toHaveText(outcome === 'hit' ? 'попадание' : 'промах');
});

test('Darts outcome icon: at 390 px it sits beside the count without covering it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL);
  const board = page.getByTestId('station-dock').locator('figure.board--region');
  const icon = board.locator('.outcome-icon');
  const count = board.locator('.board-count');
  await expect(icon).toBeVisible();
  const a = await icon.boundingBox();
  const b = await count.boundingBox();
  const viewport = page.viewportSize();
  expect(a.x + a.width).toBeLessThanOrEqual(viewport.width);
  const overlaps = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  expect(overlaps).toBe(false);
});
