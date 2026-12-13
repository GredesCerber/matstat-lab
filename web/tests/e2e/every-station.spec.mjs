import { expect, test } from '@playwright/test';
import { stations } from '../../src/app/stations/catalog.ts';

// #273: every station in the catalog opens from its own URL (#station/<id>, default seed, no seed in the URL),
// shows its main readout and logs no console or page error. The ids come from the catalog, hidden stations included:
// route.ts opens any id that findStation knows, hidden or not.
// Kernel stations (kernel-station.tsx) and the Convergence Laboratory (#258, convergence-lab.tsx) show the "Readouts"
// table. Legacy prototype stations (method-preview.tsx) have no table; their main output is the value of the result
// section (.method-value strong).
test.describe('every station', () => {
  for (const station of stations) {
    test(`station ${station.id} opens and shows a readout`, async ({ page }) => {
      const problems = [];
      page.on('console', (msg) => { if (msg.type() === 'error') problems.push(`console error: ${msg.text()}`); });
      page.on('pageerror', (err) => problems.push(`page error: ${err.message}`));
      await page.emulateMedia({ reducedMotion: 'reduce' });

      await page.goto(`/#station/${station.id}`);
      const dock = page.getByTestId('station-dock');
      await expect(dock, `station ${station.id} did not open its dock`).toBeVisible();
      // StationBoundary renders role="alert" when the station throws while rendering.
      await expect(dock.getByRole('alert'), `station ${station.id} threw on open`).toHaveCount(0);

      if (station.kind !== 'legacy') {
        const readouts = dock.getByRole('table', { name: /Readouts|Показания/ });
        await expect(readouts, `station ${station.id} shows no readouts table`).toBeVisible({ timeout: 15_000 });
        await expect(readouts.locator('tbody tr').first(), `station ${station.id} has no readout rows`).toBeVisible({ timeout: 15_000 });
      } else {
        const value = dock.locator('.method-value strong');
        await expect(value, `station ${station.id} shows no main value`).toBeVisible({ timeout: 15_000 });
        await expect(value, `station ${station.id} main value is empty`).not.toHaveText('');
      }
      await expect(dock.getByRole('alert'), `station ${station.id} threw after its first readout`).toHaveCount(0);

      await page.waitForTimeout(500);
      expect(problems, `station ${station.id} logged errors`).toEqual([]);
    });
  }
});
