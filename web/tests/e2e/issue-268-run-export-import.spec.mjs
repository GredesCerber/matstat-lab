import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

// #268 (acceptance of #267): save a run to the journal, export it as JSON and CSV, import the JSON in a fresh browser
// profile and replay it with identical summary values; invalid files store nothing and name the problem; a file from
// another kernel version is marked as such and never called a replay.
const RUN = '/#station/distribution?seed=4&law=2&lambda=1&n=200';

async function openTools(dock) {
  const fold = dock.locator('details.instrument-disclosure').filter({ hasText: /Reproducibility & tools|Воспроизводимость и инструменты/ });
  await expect(async () => {
    await fold.evaluate((d) => { d.open = true; });
    await expect(fold.locator('.instrument-disclosure-body')).toBeVisible({ timeout: 1000 });
  }).toPass();
}

async function openStation(page, url = RUN) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url);
  const dock = page.getByTestId('station-dock');
  await expect(dock.getByRole('table', { name: 'Readouts' })).toBeVisible();
  await openTools(dock);
  return dock;
}

async function openJournal(page, dock) {
  await dock.getByRole('button', { name: 'Open the journal' }).click();
  const journal = page.getByTestId('run-journal');
  await expect(journal.getByRole('heading', { name: 'Run journal' })).toBeVisible();
  return journal;
}

/** A context with nothing saved: a fresh browser profile (English UI, as the config's default profile). */
async function freshPage(browser, baseURL) {
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [{ origin: baseURL, localStorage: [{ name: 'statum-lab:lang', value: 'en' }] }] },
  });
  return { context, page: await context.newPage() };
}

async function exportedRun(page) {
  const dock = await openStation(page);
  await dock.getByRole('button', { name: 'Save to journal' }).click();
  await expect(dock.getByRole('status').filter({ hasText: 'Saved to the journal: seed 4.' })).toBeVisible();
  const journal = await openJournal(page, dock);
  const row = journal.getByTestId('journal-run').first();
  const [json] = await Promise.all([page.waitForEvent('download'), row.getByRole('button', { name: 'Export JSON' }).click()]);
  const [csv] = await Promise.all([page.waitForEvent('download'), row.getByRole('button', { name: 'Export CSV' }).click()]);
  return { json: await readFile(await json.path(), 'utf8'), jsonName: json.suggestedFilename(), csv: await readFile(await csv.path(), 'utf8'), csvName: csv.suggestedFilename() };
}

async function importFile(journal, name, text) {
  await journal.getByLabel('Import a run file (JSON)').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
}

test('#268 AC1: exporting a saved run gives a JSON file with every field and a CSV of the summary values', async ({ page }) => {
  const { json, jsonName, csv, csvName } = await exportedRun(page);
  expect(jsonName).toBe('statum-lab-distribution-seed4.json');
  expect(csvName).toBe('statum-lab-distribution-seed4.csv');
  const file = JSON.parse(json);
  expect(file).toMatchObject({ format: 'statum-lab/run', formatVersion: 1, station: 'distribution', kernelVersion: 'lecture-distribution-explorer@1', seed: 4, note: '', prediction: null });
  expect(file.params).toMatchObject({ law: 2, lambda: 1, n: 200 });
  expect(Object.keys(file.summary)).toEqual(expect.arrayContaining(['mean', 'var', 'sd', 'ks']));
  const rows = csv.trim().split(/\r?\n/);
  expect(rows[0]).toBe('key,label,observed,theory,unit');
  expect(rows).toHaveLength(Object.keys(file.summary).length + 1);
  expect(rows.find((r) => r.startsWith('mean,'))).toContain(String(file.summary.mean.observed));
});

test('#268 AC1: a run saved after a scenario prediction carries the prediction and the note into the file', async ({ page }) => {
  const dock = await openStation(page, '/#station/distribution');
  await dock.getByText('Preset scenarios', { exact: true }).click();
  await dock.getByRole('button', { name: 'A small sample lies', exact: true }).click();
  await dock.getByRole('group', { name: 'How close will the sample mean and variance be to 1?' }).getByRole('radio', { name: 'Both within about 0.2 of 1' }).check();
  await dock.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(dock.getByRole('table', { name: 'Readouts' })).toBeVisible();
  await openTools(dock);
  await dock.getByRole('button', { name: 'Save to journal' }).click();
  const journal = await openJournal(page, dock);
  const row = journal.getByTestId('journal-run').first();
  await expect(row).toContainText('Prediction: answer 2 (Both within about 0.2 of 1)');
  await row.getByLabel('Note').fill('homework 3');
  await row.getByRole('button', { name: 'Save note' }).click();
  const [json] = await Promise.all([page.waitForEvent('download'), row.getByRole('button', { name: 'Export JSON' }).click()]);
  const file = JSON.parse(await readFile(await json.path(), 'utf8'));
  expect(file.note).toBe('homework 3');
  expect(file.prediction).toMatchObject({ scenario: 'distribution-small-sample-lies', answer: 1, choice: 'Both within about 0.2 of 1' });
});

test('#268 AC2: the JSON imported in a fresh profile replays with identical summary values', async ({ page, browser, baseURL }) => {
  const { json } = await exportedRun(page);
  const fresh = await freshPage(browser, baseURL);
  try {
    const dock = await openStation(fresh.page, '/#station/distribution');
    const journal = await openJournal(fresh.page, dock);
    await expect(journal.getByTestId('journal-run')).toHaveCount(0);
    await importFile(journal, 'run.json', json);
    await expect(journal.getByRole('status').filter({ hasText: 'Imported a run of Distribution Explorer, seed 4.' })).toBeVisible();
    const row = journal.getByTestId('journal-run').first();
    await expect(row).toContainText('imported');
    await expect(row).not.toContainText('recorded on another version');
    await row.getByRole('button', { name: 'Replay' }).click();
    await expect(row.getByRole('status')).toHaveText(/^Replayed: all \d+ summary values are identical to the recorded ones\.$/);
    // The stored summary is the exported one, value for value.
    const [again] = await Promise.all([fresh.page.waitForEvent('download'), row.getByRole('button', { name: 'Export JSON' }).click()]);
    expect(JSON.parse(await readFile(await again.path(), 'utf8')).summary).toEqual(JSON.parse(json).summary);
  } finally {
    await fresh.context.close();
  }
});

test('#268 AC3: invalid JSON, an unknown format version or a parameter out of range stores nothing and names the problem', async ({ page, browser, baseURL }) => {
  const good = JSON.parse((await exportedRun(page)).json);
  const fresh = await freshPage(browser, baseURL);
  try {
    const dock = await openStation(fresh.page, '/#station/distribution');
    const journal = await openJournal(fresh.page, dock);
    const cases = [
      ['{"format": "statum-lab/run", ', 'Not imported: The file is not valid JSON.'],
      [JSON.stringify({ ...good, formatVersion: 9 }), 'Not imported: Unknown format version 9: this lab reads version 1.'],
      [JSON.stringify({ ...good, params: { ...good.params, n: 999999 } }), 'Not imported: The parameter "n" = 999999 is outside its allowed range 10 to 20000.'],
    ];
    for (const [text, error] of cases) {
      await importFile(journal, 'bad.json', text);
      await expect(journal.getByRole('alert')).toHaveText(error);
      await expect(journal.getByTestId('journal-run')).toHaveCount(0);
    }
    expect(await fresh.page.evaluate(() => localStorage.getItem('statum-lab:journal'))).toBeNull();
  } finally {
    await fresh.context.close();
  }
});

test('#268 AC4: a file from another kernel version is marked as such and is not presented as a replay', async ({ page, browser, baseURL }) => {
  const good = JSON.parse((await exportedRun(page)).json);
  const fresh = await freshPage(browser, baseURL);
  try {
    const dock = await openStation(fresh.page, '/#station/distribution');
    const journal = await openJournal(fresh.page, dock);
    await importFile(journal, 'old.json', JSON.stringify({ ...good, kernelVersion: 'lecture-distribution-explorer@0' }));
    await expect(journal.getByRole('status').first()).toContainText('recorded on another version (lecture-distribution-explorer@0; this lab runs lecture-distribution-explorer@1). It is not a replay');
    const row = journal.getByTestId('journal-run').first();
    await expect(row).toContainText('recorded on another version');
    await expect(row.getByRole('button', { name: 'Replay' })).toHaveCount(0);
    await row.getByRole('button', { name: 'Run on this version' }).click();
    await expect(row.getByRole('status')).toContainText('this run is not a replay');
    await expect(row.getByRole('status')).not.toContainText('Replayed');
  } finally {
    await fresh.context.close();
  }
});
