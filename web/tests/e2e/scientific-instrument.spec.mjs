import { expect, test } from '@playwright/test';

const station = page => page.getByTestId('station-dock');
async function pause(page) {
  const stop = page.getByRole('button', { name: 'Stop the experiment', exact: true });
  if (await stop.isVisible()) await stop.click();
}

test('home previews identify demonstrations and give direct access to a real experiment', async ({ page }) => {
  await page.goto('/#orbit/variables');
  const preview = page.getByTestId('station-miniature');
  await expect(preview.first()).toBeVisible();
  expect(await preview.count()).toBeGreaterThanOrEqual(6);
  // #290: a card without the user's own run is labelled Demo (with its seed once the demo snapshot is in).
  await expect(page.locator('.station-card-status').filter({ hasText: /^Demo\b/ }).first()).toBeVisible();
  const bounds = await page.locator('.orbital-disc').boundingBox();
  const viewport = page.viewportSize();
  expect(bounds.width * bounds.height).toBeLessThan(viewport.width * viewport.height * .25);
  await page.locator('a[data-station-id="distribution"]').click();
  await expect(station(page)).toBeVisible();
  await expect(station(page).getByRole('table', { name: 'Readouts' })).toBeVisible();
});

test('distribution puts its chart and results before optional tools while keeping them accessible', async ({ page }) => {
  await page.goto('/#station/distribution?seed=17&n=256');
  await expect(station(page).getByRole('table', { name: 'Readouts' })).toBeVisible();
  await pause(page);
  await expect(station(page).getByRole('img', { name: /histogram|density/i }).first()).toBeVisible();
  const advanced = station(page).locator('details').filter({ has: page.getByText('Reproducibility & tools', { exact: true }) });
  await expect(advanced).not.toHaveAttribute('open', '');
  await advanced.locator('summary').click();
  await expect(station(page).getByRole('textbox', { name: 'Random seed', exact: true })).toBeVisible();
  await expect(station(page).getByRole('group', { name: 'Time machine' })).toBeVisible();
  const theory = station(page).locator('details').filter({ has: page.getByText('Why this happens', { exact: true }) });
  await theory.locator('summary').click();
  await expect(theory.locator('.katex').first()).toBeVisible();
});

test('pause, parameter input and URL replay retain the same numerical readouts', async ({ page }) => {
  // Reduced motion keeps autoplay off after the reload, so no extra draw can land before the comparison.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/distribution?seed=17&n=256');
  const table = station(page).getByRole('table', { name: 'Readouts' });
  await expect(table).toBeVisible();
  await pause(page);
  const size = station(page).getByRole('textbox', { name: /Sample size.*typed value/i });
  await size.fill('512');
  await size.press('Enter');
  await expect(size).toHaveValue('512');
  await expect(page).toHaveURL(/n=512/);
  const values = await table.locator('tbody tr td:nth-child(2)').allTextContents();
  await page.reload();
  await expect(table).toBeVisible();
  await pause(page);
  await expect.poll(() => table.locator('tbody tr td:nth-child(2)').allTextContents()).toEqual(values);
});

test('the reference surface reflows on a phone and honours keyboard close and reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#orbit/variables');
  await page.locator('a[data-station-id="distribution"]').press('Enter');
  await expect(station(page)).toBeVisible();
  await expect(station(page).getByRole('table', { name: 'Readouts' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await station(page).getByRole('heading', { name: 'Distribution Explorer', exact: true }).press('Escape');
  await expect(station(page)).not.toBeVisible();
  await expect(page.locator('a[data-station-id="distribution"]')).toBeFocused();
});
