import { expect, test } from '@playwright/test';

// #269: the run journal lists saved runs newest first with station, seed, n and note, renames notes and deletes runs;
// two Explorer runs compare on the same axes and bin edges with theory / A / B / difference; runs of different
// stations cannot be compared, and the compare action says why.
async function openTools(dock) {
  const fold = dock.locator('details.instrument-disclosure').filter({ hasText: /Reproducibility & tools|Воспроизводимость и инструменты/ });
  await expect(async () => {
    await fold.evaluate((d) => { d.open = true; });
    await expect(fold.locator('.instrument-disclosure-body')).toBeVisible({ timeout: 1000 });
  }).toPass();
}

/** Opens a station at `url` (a fresh load, stopped) and saves its run to the journal. */
async function saveRun(page, url, seed) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url);
  await page.reload();
  const dock = page.getByTestId('station-dock');
  await expect(dock.getByRole('table', { name: 'Readouts' })).toBeVisible();
  await openTools(dock);
  await expect(dock.locator('#station-seed')).toHaveValue(String(seed));
  await dock.getByRole('button', { name: 'Save to journal' }).click();
  await expect(dock.getByRole('status').filter({ hasText: `Saved to the journal: seed ${seed}.` })).toBeVisible();
  return dock;
}

async function openJournal(page, dock) {
  await dock.getByRole('button', { name: 'Open the journal' }).click();
  const journal = page.getByTestId('run-journal');
  await expect(journal.getByRole('heading', { name: 'Run journal' })).toBeVisible();
  return journal;
}

test('#269 AC1: the journal lists saved runs newest first with station, seed, n and note; notes rename and runs delete', async ({ page }) => {
  await saveRun(page, '/#station/distribution?seed=4&law=0&n=100', 4);
  const dock = await saveRun(page, '/#station/distribution?seed=9&law=0&n=500', 9);
  let journal = await openJournal(page, dock);
  const rows = journal.getByTestId('journal-run');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Distribution Explorer');
  await expect(rows.nth(0)).toContainText('seed 9');
  await expect(rows.nth(0)).toContainText('n = 500');
  await expect(rows.nth(1)).toContainText('seed 4');
  await expect(rows.nth(1)).toContainText('n = 100');

  await rows.nth(1).getByLabel('Note').fill('small sample');
  await rows.nth(1).getByRole('button', { name: 'Save note' }).click();
  await expect(journal.getByRole('status').filter({ hasText: 'Note saved.' })).toBeVisible();
  // The note is kept: after a reload it is still there.
  await page.reload();
  const again = page.getByTestId('station-dock');
  await expect(again.getByRole('table', { name: 'Readouts' })).toBeVisible();
  await openTools(again);
  journal = await openJournal(page, again);
  await expect(journal.getByTestId('journal-run').nth(1).getByLabel('Note')).toHaveValue('small sample');

  await journal.getByRole('button', { name: 'Delete the run: Distribution Explorer, seed 9' }).click();
  await expect(journal.getByTestId('journal-run')).toHaveCount(1);
  await expect(journal.getByTestId('journal-run').first()).toContainText('seed 4');
});

test('#269 AC2: two Explorer runs are drawn on the same axes and bin edges, with theory, run A, run B and the difference', async ({ page }) => {
  await saveRun(page, '/#station/distribution?seed=4&law=0&n=100', 4);
  const dock = await saveRun(page, '/#station/distribution?seed=9&law=0&n=2000', 9);
  const journal = await openJournal(page, dock);
  await journal.getByRole('checkbox', { name: 'Choose for comparison: Distribution Explorer, seed 4' }).check();
  await journal.getByRole('checkbox', { name: 'Choose for comparison: Distribution Explorer, seed 9' }).check();
  const compare = journal.getByRole('button', { name: 'Compare A/B' });
  await expect(compare).toBeEnabled();
  await compare.click();
  const view = journal.getByTestId('journal-compare');
  await expect(view.getByRole('heading', { name: 'A/B comparison · Distribution Explorer' })).toBeVisible();

  // One chart: A and B as bars on the same bins (the same x and width of every bar), with the law's density.
  const chart = view.locator('.chart');
  await expect(chart).toHaveCount(1);
  const bars = async (slot) => chart.locator(`.chart-series.tone-ghost-${slot} rect`).evaluateAll((rs) => rs.map((r) => `${r.getAttribute('x')}/${r.getAttribute('width')}`));
  const a = await bars('a'), b = await bars('b');
  expect(a.length).toBeGreaterThan(4);
  expect(b).toEqual(a);
  await expect(chart.locator('.chart-series.tone-signal')).not.toHaveCount(0);
  await expect(view).toContainText(`Both histograms on the same ${a.length} bins`);

  const table = view.getByRole('table', { name: 'A/B readouts' });
  await expect(table.getByRole('columnheader')).toHaveText(['Quantity', 'Theory', 'Run A', 'Run B', 'Difference B − A']);
  const mean = table.locator('tr[data-key="mean"] td');
  await expect(mean.nth(0)).toHaveText('0');
  const [ta, tb, td] = await Promise.all([2, 3, 4].map(async (i) => Number((await mean.nth(i - 1).innerText()).replace('−', '-').replace(/,/g, ''))));
  expect(Math.abs(tb - ta - td)).toBeLessThan(1e-4);
});

test('#269 AC3: runs of different stations cannot be compared, and the compare action says why', async ({ page }) => {
  await saveRun(page, '/#station/distribution?seed=4&law=0&n=100', 4);
  const dock = await saveRun(page, '/#station/moments?seed=5', 5);
  const journal = await openJournal(page, dock);
  const compare = journal.getByRole('button', { name: 'Compare A/B' });
  await expect(compare).toBeDisabled();
  await expect(compare).toHaveAccessibleDescription('Choose two runs of one station to compare (0 chosen).');
  await journal.getByRole('checkbox', { name: 'Choose for comparison: Distribution Explorer, seed 4' }).check();
  await journal.getByRole('checkbox', { name: 'Choose for comparison: Moments, seed 5' }).check();
  await expect(compare).toBeDisabled();
  await expect(compare).toHaveAccessibleDescription('Runs of different stations cannot be compared: Distribution Explorer and Moments.');
  await expect(journal.getByTestId('journal-compare')).toHaveCount(0);
});
