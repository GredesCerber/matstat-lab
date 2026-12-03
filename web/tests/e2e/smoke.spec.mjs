import { expect, test } from '@playwright/test';

// #228: the app served from web/ opens the home page and the Statistics orbit; the globe and the
// station list render, and nothing is logged to the console as an error.
for (const hash of ['', '#orbit/statistics']) {
  test(`smoke: ${hash || 'home page'} shows the globe and the station list without console errors`, async ({ page }) => {
    const errors = [];
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('pageerror', (err) => errors.push(err.message));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/' + hash);
    await expect(page.getByRole('navigation', { name: 'Lecture orbits' })).toBeVisible();
    await expect(page.getByRole('img', { name: /Earth point cloud/ })).toBeVisible();
    const cards = page.locator('a.station-card');
    await expect(cards.first()).toBeVisible();
    expect(await cards.count()).toBeGreaterThan(0);
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
  });
}
