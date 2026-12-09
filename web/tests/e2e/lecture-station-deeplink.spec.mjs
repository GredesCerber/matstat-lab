import { expect, test } from '@playwright/test';

// #87: a lecture step's experiment opens its station on the scene with the step's seed and params, and starts playing;
// Space pauses it again, as in presenter mode.
test('a lecture step opens its station with the preset params, plays, and Space pauses it', async ({ page }) => {
  // The story lecture renders every step with its live figure; a cold dev server needs more than the default 30 s.
  test.setTimeout(90000);
  await page.goto('/#lecture/5/3?present=1', { waitUntil: 'domcontentloaded' });
  // L05 is a story lecture: its step 3 experiment is a story link to the distribution station.
  const link = page.locator('a.story-link[href*="seed=506"]').first();
  await link.waitFor({ state: 'attached', timeout: 60000 });
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^#station\/distribution\?seed=506&/);
  await page.evaluate((h) => { window.location.hash = h; }, href);
  await expect(page).toHaveURL(/#station\/distribution\?seed=506&/);
  await expect(page).toHaveURL(/dist=2/);
  await expect(page).toHaveURL(/n=1024/);
  await expect(page).toHaveURL(/scale=1/);
  const dock = page.getByTestId('station-dock');
  await expect(dock.getByRole('heading', { name: 'Distribution Explorer', exact: true })).toBeVisible();
  const status = dock.locator('.autoplay-status');
  await expect(status).toContainText(/Live/, { timeout: 20000 });
  await page.keyboard.press('Space');
  await expect(status).toContainText(/Stopped/, { timeout: 10000 });
});
