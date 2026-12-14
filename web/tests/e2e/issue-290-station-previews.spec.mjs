import { expect, test } from '@playwright/test';
import { PREVIEW_STORAGE_KEY } from '../../src/app/stations/preview-snapshot.mjs';

// #290: a station card on the home shows the user's own last completed run of that station (its key value, sample
// size, seed and provenance) or, without one, a preview labelled Demo computed from the station's own seeded kernel.

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const card = (page, id) => page.locator(`a.station-card[data-station-id="${id}"]`);
const dock = (page) => page.getByTestId('station-dock');
const firstNumber = (text) => text.match(/-?\d+(?:[.,]\d+)?(?:e-?\d+)?/i)?.[0];

test('(en) with no saved run the card is labelled Demo and its picture comes from the seeded kernel', async ({ page }) => {
  await page.goto('/#orbit/variables');
  const explorer = card(page, 'distribution');
  await expect(explorer).toBeVisible();
  await expect(explorer.locator('.station-card-status')).toHaveText(/^Demo\b/);
  // The demo snapshot is computed lazily, off the main thread, once the page has loaded.
  await expect(explorer).toHaveAttribute('data-provenance', 'demo', { timeout: 20_000 });
  await expect(explorer).toHaveAttribute('data-seed', '2048');
  await expect(explorer.locator('.station-card-status')).toHaveText('Demo · seed 2048');
  await expect(explorer.getByTestId('station-card-value')).toContainText(/x̄ -?\d/);
  await expect(explorer.getByTestId('station-card-value')).toContainText('n ');
  const picture = explorer.getByRole('img');
  await expect(picture).toHaveAttribute('data-family', 'histogram');
  await expect(picture).toHaveAccessibleName(/^Demo\. Histogram of /);
  expect(await picture.locator('path.station-miniature-mark').count()).toBeGreaterThan(0);
  await expect(explorer).not.toHaveAccessibleName(/Your last run/);
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), PREVIEW_STORAGE_KEY);
  expect(stored.v).toBe(1);
  expect(stored.stations.distribution.provenance).toBe('demo');
});

test('(ru) the demo label and the picture description are in Russian', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('statum-lab:lang', 'ru'));
  await page.goto('/#orbit/variables');
  const explorer = card(page, 'distribution');
  await expect(explorer.locator('.station-card-status')).toHaveText(/^Демо(?![\p{L}\d_])/u);
  await expect(explorer).toHaveAttribute('data-provenance', 'demo', { timeout: 20_000 });
  await expect(explorer.locator('.station-card-status')).toHaveText('Демо · зерно 2048');
  await expect(explorer.getByRole('img')).toHaveAccessibleName(/^Демо\. Гистограмма /);
});

test('a completed run becomes the card: that run’s key value, sample size, seed and provenance', async ({ page }) => {
  await page.goto('/#station/distribution?seed=17&n=256&law=2');
  const readouts = dock(page).getByRole('table', { name: 'Readouts' });
  await expect(readouts).toBeVisible();
  const meanCell = readouts.locator('tbody tr').filter({ hasText: 'Sample mean' }).locator('td').nth(1);
  await expect(meanCell).toHaveText(/\d/);
  const mean = firstNumber(await meanCell.textContent());
  expect(mean).toBeTruthy();
  await page.keyboard.press('Escape');
  await expect(dock(page)).toBeHidden();
  await page.goto('/#orbit/variables');
  const explorer = card(page, 'distribution');
  await expect(explorer).toHaveAttribute('data-provenance', 'run');
  await expect(explorer).toHaveAttribute('data-seed', '17');
  await expect(explorer.locator('.station-card-status')).toHaveText('Your last run · seed 17');
  const value = explorer.getByTestId('station-card-value');
  await expect(value).toContainText(`x̄ ${mean}`);
  await expect(value).toContainText('n 256');
  await expect(explorer).toHaveAccessibleName(new RegExp(`Your last run, seed 17, n 256\\..*: ${mean.replace('.', '\\.')}`));
  await expect(explorer).toHaveAccessibleName(/Model: .*[Ee]xponential/);
  await expect(explorer.getByRole('img')).toHaveAccessibleName(/^Your last run\. Histogram of /);
  // The cache holds that run, not a demo; a reload reads it back.
  await page.reload();
  await expect(card(page, 'distribution')).toHaveAttribute('data-provenance', 'run');
  await expect(card(page, 'distribution').getByTestId('station-card-value')).toContainText(`x̄ ${mean}`);
});

test('a corrupt, stale or unknown-version cache is dropped and the card falls back to Demo', async ({ page }) => {
  await page.addInitScript((key) => {
    const fake = { v: 1, station: 'distribution', kernel: 'lecture-distribution-explorer', kv: 99, provenance: 'run', seed: 5 };
    localStorage.setItem(key, JSON.stringify({ v: 1, stations: { distribution: fake, scatter: 'garbage' } }));
  }, PREVIEW_STORAGE_KEY);
  await page.goto('/#orbit/variables');
  const explorer = card(page, 'distribution');
  await expect(explorer).toHaveAttribute('data-provenance', /pending|demo/);
  await expect(explorer).not.toHaveAccessibleName(/Your last run/);
  await expect(explorer).toHaveAttribute('data-provenance', 'demo', { timeout: 20_000 });
  await expect(explorer).toHaveAttribute('data-seed', '2048');
});
