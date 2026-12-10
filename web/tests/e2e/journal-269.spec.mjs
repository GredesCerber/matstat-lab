import { expect, test } from '@playwright/test';

async function openJournal(container) {
  const heading = container.getByText('Saved runs', { exact: true });
  await heading.click();
  const journal = container.getByTestId('run-journal');
  await expect(journal).toBeVisible();
  return journal;
}

test('#269 saves two Explorer runs, compares their densities and keeps journal edits after reload', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  for (const [seed, note] of [[181, 'First seeded run'], [417, 'Second seeded run']]) {
    await page.goto(`/?seed=${seed}#station/distribution?seed=${seed}&n=64&law=0`);
    const dock = page.getByTestId('station-dock');
    await expect(dock.getByRole('table', { name: 'Readouts' })).toBeVisible();
    await dock.locator('details.instrument-disclosure').filter({ hasText: /Reproducibility & tools/ }).first()
      .evaluate(details => { details.open = true; });
    const journal = await openJournal(dock);
    await journal.getByRole('textbox', { name: 'Note for this run' }).fill(note);
    await journal.getByRole('button', { name: 'Save run' }).click();
    await expect(journal.getByRole('listitem').filter({ hasText: note })).toHaveCount(1);
  }

  await page.goto('/#record');
  const drawer = page.getByTestId('drawer-record');
  const journal = await openJournal(drawer);
  const items = journal.getByRole('listitem');
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText('Second seeded run');
  await expect(items.nth(0)).toContainText('417');
  await expect(items.nth(0)).toContainText('64');
  await expect(items.nth(1)).toContainText('First seeded run');
  await expect(items.nth(1)).toContainText('181');
  await items.nth(1).getByRole('checkbox').check();
  await items.nth(0).getByRole('checkbox').check();
  await journal.getByRole('button', { name: 'Compare selected runs' }).click();
  const comparison = journal.getByTestId('run-comparison');
  await expect(comparison.getByRole('img', { name: /Histogram comparison/ })).toBeVisible();
  for (const name of ['Theory', 'A', 'B', 'B − A']) {
    await expect(comparison.getByRole('columnheader', { name, exact: true })).toBeVisible();
  }

  const prompt = page.waitForEvent('dialog').then(dialog => dialog.accept('Revised first note'));
  await items.nth(1).getByRole('button', { name: 'Rename' }).click();
  await prompt;
  await expect(items.nth(1)).toContainText('Revised first note');
  await items.nth(0).getByRole('button', { name: 'Delete' }).click();
  await page.reload();
  const reloaded = await openJournal(drawer);
  await expect(reloaded.getByRole('listitem')).toHaveCount(1);
  await expect(reloaded.getByRole('listitem').first()).toContainText('Revised first note');
});

test('#269 explains why runs from different stations cannot be compared', async ({ page }) => {
  await page.addInitScript(() => {
    const runs = ['distribution', 'urn'].map((station, index) => ({
      id: station, schema: 2, station, seed: index + 1, kernelVersion: 'distribution-v1',
      savedAt: `2026-01-0${index + 1}T00:00:00Z`, params: { n: 64 }, summary: {}, note: station,
    }));
    localStorage.setItem('statum-lab:journal', JSON.stringify({ schema: 2, runs }));
  });
  await page.goto('/#record');
  const journal = await openJournal(page.getByTestId('drawer-record'));
  const items = journal.getByRole('listitem');
  await expect(items).toHaveCount(2);
  await items.nth(0).getByRole('checkbox').check();
  await items.nth(1).getByRole('checkbox').check();
  await expect(journal.getByRole('button', { name: 'Compare selected runs' })).toBeDisabled();
  await expect(journal.getByRole('status')).toContainText('Runs from different stations cannot be compared');
});

test('#269 keeps the Russian comparison in the phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('statum-lab:lang', 'ru');
    const runs = [41, 87].map((seed, index) => ({
      id: String(seed), schema: 2, station: 'distribution', seed, kernelVersion: 'distribution-v1',
      savedAt: `2026-01-0${index + 1}T00:00:00Z`, params: { n: 64, law: 0 }, summary: {}, note: '',
    }));
    localStorage.setItem('statum-lab:journal', JSON.stringify({ schema: 2, runs }));
  });
  await page.goto('/#record');
  const drawer = page.getByTestId('drawer-record');
  await drawer.getByText('Сохранённые прогоны', { exact: true }).click();
  const journal = drawer.getByTestId('run-journal');
  await journal.getByRole('checkbox').nth(0).check();
  await journal.getByRole('checkbox').nth(1).check();
  await journal.getByRole('button', { name: 'Сравнить выбранные прогоны' }).click();
  const chart = journal.getByRole('img', { name: 'Сравнение гистограмм A и B' });
  await expect(chart).toBeVisible();
  await expect(journal.getByTestId('run-comparison')).toContainText(/в 99,9% выборок/);
  const box = await chart.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(391);
});
