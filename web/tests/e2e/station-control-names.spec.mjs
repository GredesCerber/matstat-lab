import { expect, test } from '@playwright/test';

// #401: every control in a kernel station's dock has an accessible name, the speed buttons sit in a named group,
// and the resample button carries the same wording as the top bar's "Новая выборка" control. Checked at 1440x900.
const KERNEL_STATIONS = ['bayes', 'clt', 'lln', 'fit', 'testing'];
const SPEED_LABELS = ['¼×', '½×', '1×', '2×', '4×', '8×'];
// The orbit whose page holds the resample control for each station (catalog.ts: orbit).
const ORBIT_OF = { bayes: 'probability', clt: 'limits', lln: 'limits', fit: 'statistics', testing: 'statistics' };

async function openStation(page, id) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/#station/${id}`);
  const dock = page.getByTestId('station-dock');
  await expect(dock.locator('.autoplay-main')).toBeVisible();
  // Tools (pace, time machine, snapshots) sit in a closed fold: open every fold so that all controls are visible.
  await expect(async () => {
    await dock.evaluate((d) => d.querySelectorAll('details').forEach((x) => { x.open = true; }));
    await expect(dock.locator('.autoplay-speed')).toBeVisible({ timeout: 1000 });
  }).toPass();
  return dock;
}

// The playwright config opens the lab in English; the Russian pass clears that stored language (the lab's default is Russian).
const LOCALES = [
  { lang: 'ru', group: 'Скорость', resample: 'Новая выборка', storageState: { cookies: [], origins: [] } },
  { lang: 'en', group: 'Speed', resample: 'Resample', storageState: undefined },
];

for (const { lang, group, resample, storageState } of LOCALES) {
  test.describe(`${lang} locale`, () => {
  if (storageState) test.use({ storageState });
  for (const id of KERNEL_STATIONS) {
    test(`${lang}: station ${id} buttons all have an accessible name at 1440x900`, async ({ page }) => {
      const dock = await openStation(page, id);
      await expect(dock.getByRole('radiogroup', { name: group, exact: true })).toBeVisible();

      const buttons = dock.getByRole('button');
      const count = await buttons.count();
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        await expect(buttons.nth(i)).toHaveAccessibleName(/\S/);
      }
    });

    test(`${lang}: station ${id} speed buttons sit in a named group and read "${group} <multiplier>"`, async ({ page }) => {
      const dock = await openStation(page, id);
      const speeds = dock.getByRole('radiogroup', { name: group, exact: true });
      await expect(speeds).toBeVisible();
      for (const s of SPEED_LABELS) {
        await expect(speeds.getByRole('radio', { name: `${group} ${s}`, exact: true })).toBeVisible();
      }
    });

    test(`${lang}: station ${id} resample button is named like the top bar control`, async ({ page }) => {
      // The resample control lives on the station's orbit page; while a station is open that page is hidden (visibility: hidden),
      // so the name is checked on the orbit that holds the station.
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(`/#orbit/${ORBIT_OF[id]}`);
      await expect(page.getByRole('button', { name: resample, exact: true }).first()).toBeVisible();
    });
  }
  });
}
