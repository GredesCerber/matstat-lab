import { expect, test } from '@playwright/test';

// #334: an open station or lecture covers the scene; only the station's own sample is shown.
const SCREENS = [
  ['1366x768', { width: 1366, height: 768 }],
  ['390x844', { width: 390, height: 844 }],
];
const alphaOf = (color) => {
  const m = color.match(/rgba?\(([^)]+)\)/);
  const parts = m ? m[1].split(/[\s,/]+/).filter(Boolean) : [];
  return parts.length > 3 ? Number(parts[3]) : 1;
};

for (const [name, viewport] of SCREENS) {
  for (const [what, hash, testId] of [
    ['kernel station', '#station/sample?seed=42&n=10&law=1&digits=2&view=0', 'station-dock'],
    ['lecture', '#lecture/1/1', 'lecture-dock'],
  ]) {
    test(`${what} panel is opaque at ${name}${viewport.width < 500 ? ' and covers the viewport' : ''}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize(viewport);
      await page.goto(`/${hash}`);
      const dock = page.getByTestId(testId);
      await expect(dock).toBeVisible();
      expect(alphaOf(await dock.evaluate((el) => getComputedStyle(el).backgroundColor))).toBe(1);
      if (viewport.width < 500) {
        const box = await dock.boundingBox();
        expect(box).toMatchObject({ x: 0, y: 0, width: viewport.width, height: viewport.height });
      }
    });
  }
}

test('the active-sample bar is hidden while a station is open and returns with the same values', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByLabel('Model', { exact: true }).selectOption('uniform');
  await page.getByRole('button', { name: 'Resample' }).click();
  const bar = page.locator('.orbit-console');
  await expect(bar).toBeVisible();
  const before = await bar.innerText();
  expect(before).toContain('2049');
  await page.getByRole('link', { name: 'III Limit theorems' }).click();
  await page.locator('[data-module="convergence"]').click();
  await expect(page.getByTestId('station-dock')).toBeVisible();
  await expect(bar).toBeHidden();
  await page.getByTestId('station-dock').getByRole('button', { name: /^Close/ }).click();
  await expect(page.getByTestId('station-dock')).toHaveCount(0);
  await expect(bar).toBeVisible();
  expect(await bar.innerText()).toBe(before);
});

test('a station on the active sample says which sample it uses and offers a switch', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByLabel('Model', { exact: true }).selectOption('uniform');
  await page.getByRole('button', { name: 'Resample' }).click();
  await page.getByRole('link', { name: 'III Limit theorems' }).click();
  await page.locator('[data-module="convergence"]').click();
  const line = page.getByTestId('station-sample-line');
  await expect(line).toContainText('Sample in use');
  await expect(line).toContainText('seed 2049');
  await expect(page.getByTestId('station-sample-switch')).toBeVisible();
});
