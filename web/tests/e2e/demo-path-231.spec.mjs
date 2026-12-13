import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

// #231 (acceptance of T4, tests task #230): the demo path in one session, from a lecture step to an exported result.
// Lecture 10 step 1 opens the Distribution Explorer with its seed and n; the same seed and n replay the same summary
// values; the last result survives a reload (the station reopens stopped on it); the exported run file holds the
// station id, the kernel version, the seed, the parameters and the summary values.
// The same criteria are checked without a browser in tests/acceptance/test_231_demo_path.test.mjs.

const RUN = '/#station/distribution?seed=7&law=0&n=20';
const dockOf = (page) => page.getByTestId('station-dock');
const readouts = (dock) => dock.getByRole('table', { name: 'Readouts' });
const observed = (dock) => readouts(dock).locator('tbody tr td:nth-child(2)');
const status = (dock) => dock.locator('.autoplay-status');
const sampleSize = (dock) => dock.getByRole('textbox', { name: /Sample size.*typed value/i });

async function openTools(dock) {
  const fold = dock.locator('details.instrument-disclosure').filter({ hasText: /Reproducibility & tools|Воспроизводимость и инструменты/ });
  // Retry: a station that is still being swapped in can mount a fresh, closed fold right after the first open.
  await expect(async () => {
    await fold.evaluate((d) => { d.open = true; });
    await expect(fold.locator('.instrument-disclosure-body')).toBeVisible({ timeout: 1000 });
  }).toPass();
}

/** The readout table once it shows the run of `seed`: its text, the summary values as the reader sees them. */
async function settledReadouts(dock, seed) {
  await expect(status(dock)).toContainText(`seed ${seed}`);
  await expect(observed(dock).first()).toHaveText(/\d/);
  return readouts(dock).innerText();
}

async function openRun(page, url = RUN) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url);
  const dock = dockOf(page);
  await expect(dock.getByRole('heading', { name: 'Distribution Explorer', exact: true })).toBeVisible();
  return dock;
}

test('#231 AC1: Lecture 10 step 1 opens the Distribution Explorer with the step\'s seed and n', async ({ page }) => {
  // The story lecture renders every step with its live figure; a cold dev server needs more than the default 30 s.
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#lecture/10/1', { waitUntil: 'domcontentloaded' });
  const link = page.locator('.story-step[data-step="1"] a.story-link');
  await link.waitFor({ state: 'attached', timeout: 60_000 });
  await link.scrollIntoViewIfNeeded();
  await expect(link).toBeVisible();
  // The link names the station after its label (a typeset formula sits in the label, so read the whole link).
  await expect(link).toContainText('Distribution Explorer');
  await expect(link).toContainText('Draw a sample of');
  await expect(link).toHaveAttribute('href', /^#station\/distribution\?seed=7&/);
  await expect(link).toHaveAttribute('href', /[?&]n=20(?:&|$)/);
  await link.click();

  await expect(page).toHaveURL(/#station\/distribution\?seed=7&/);
  await expect(page).toHaveURL(/[?&]n=20(?:&|$)/);
  const dock = dockOf(page);
  await expect(dock.getByRole('heading', { name: 'Distribution Explorer', exact: true })).toBeVisible();
  await expect(sampleSize(dock)).toHaveValue('20');
  await expect(status(dock)).toContainText('seed 7');
  await openTools(dock);
  await expect(dock.getByLabel('Random seed')).toHaveValue('7');
  // The station knows the step it came from.
  await expect(page).toHaveURL(/[?&]lecture=10&step=1(?:&|$)/);
});

test('#231 AC2: seed 7 and n 20 run twice show identical summary values', async ({ page }) => {
  const dock = await openRun(page);
  await expect(sampleSize(dock)).toHaveValue('20');
  const first = await settledReadouts(dock, 7);

  // Another draw changes the values, so what follows is a replay, not a constant table.
  await dock.getByRole('button', { name: 'Next draw', exact: true }).click();
  await expect(status(dock)).toContainText('seed 8');
  await expect.poll(() => readouts(dock).innerText()).not.toBe(first);

  // The second run: seed 7 again, typed into the seed field.
  await openTools(dock);
  await dock.getByLabel('Random seed').fill('7');
  await dock.getByLabel('Random seed').press('Enter');
  await expect(page).toHaveURL(/seed=7&/);
  await expect.poll(() => readouts(dock).innerText()).toBe(first);
  expect(await settledReadouts(dock, 7)).toBe(first);
});

test('#231 AC3: after a reload the station shows the same last result (reduced motion)', async ({ page }) => {
  const dock = await openRun(page);
  const before = await settledReadouts(dock, 7);
  await expect(page).toHaveURL(/seed=7&/);
  await page.reload();
  await expect(dockOf(page).getByRole('heading', { name: 'Distribution Explorer', exact: true })).toBeVisible();
  expect(await settledReadouts(dockOf(page), 7)).toBe(before);
  await expect(sampleSize(dockOf(page))).toHaveValue('20');
});

test('#231 AC3: with autoplay on, a stopped run survives a reload and the station reopens stopped on it', async ({ page }) => {
  // Full motion: the station plays when it opens; the reader stops it on a draw and reloads.
  await page.goto(RUN);
  const dock = dockOf(page);
  await expect(dock.getByRole('heading', { name: 'Distribution Explorer', exact: true })).toBeVisible();
  await expect(status(dock)).toContainText(/Live/, { timeout: 20_000 });
  await dock.getByRole('button', { name: 'Stop the experiment', exact: true }).click();
  await expect(status(dock)).toContainText('Stopped');
  await expect(observed(dock).first()).toHaveText(/\d/);
  const seed = Number(/seed (\d+)/.exec(await status(dock).innerText())[1]);
  // The address holds the run on screen (it is synced a moment after the last change).
  await expect(page).toHaveURL(new RegExp(`seed=${seed}&`));
  await expect(page).toHaveURL(/[?&]n=20(?:&|$)/);
  // A job sent just before the stop may still be on its way: read the table once it has stopped changing.
  let before = '';
  await expect.poll(async () => {
    const now = await readouts(dock).innerText();
    const same = now === before;
    before = now;
    return same;
  }, { intervals: [300] }).toBe(true);

  await page.reload();
  const after = dockOf(page);
  await expect(after.getByRole('heading', { name: 'Distribution Explorer', exact: true })).toBeVisible();
  await expect(status(after)).toContainText('Stopped');
  expect(await settledReadouts(after, seed)).toBe(before);
  // It stays on that result: no autoplay draws after the reload.
  await page.waitForTimeout(1500);
  await expect(status(after)).toContainText(`seed ${seed}`);
  expect(await readouts(after).innerText()).toBe(before);
  await expect(after.getByRole('button', { name: 'Play the experiment', exact: true })).toBeVisible();
});

test('#231 AC4: exporting a finished run gives a file with the station id, kernel version, seed, parameters and summary', async ({ page }) => {
  const dock = await openRun(page);
  await settledReadouts(dock, 7);
  await openTools(dock);
  const [download] = await Promise.all([page.waitForEvent('download'), dock.getByRole('button', { name: 'Export this run (JSON)' }).click()]);
  expect(download.suggestedFilename()).toBe('statum-lab-distribution-seed7.json');
  const file = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(file).toMatchObject({ format: 'statum-lab/run', formatVersion: 1, station: 'distribution', seed: 7 });
  expect(file.kernelVersion).toMatch(/^lecture-distribution-explorer@\d+$/);
  expect(file.params).toMatchObject({ law: 0, n: 20 });
  expect(Object.keys(file.summary)).toEqual(expect.arrayContaining(['mean', 'var', 'sd', 'ks']));
  for (const key of ['mean', 'var', 'sd', 'ks']) expect(typeof file.summary[key].observed).toBe('number');
  // The file's values are the ones on screen: the sample mean in the table is the exported one, as the table rounds it.
  const meanRow = readouts(dock).getByRole('row', { name: /Sample mean/ });
  const shown = Number((await meanRow.locator('td').first().innerText()).replace(/[\u2009,]/g, '').replace('\u2212', '-'));
  expect(shown).toBeCloseTo(file.summary.mean.observed, 3);

  // The same file comes out of the journal after saving the run.
  await dock.getByRole('button', { name: 'Save to journal' }).click();
  await expect(dock.getByRole('status').filter({ hasText: 'Saved to the journal: seed 7.' })).toBeVisible();
  await dock.getByRole('button', { name: 'Open the journal' }).click();
  const row = page.getByTestId('run-journal').getByTestId('journal-run').first();
  const [saved] = await Promise.all([page.waitForEvent('download'), row.getByRole('button', { name: 'Export JSON' }).click()]);
  const savedFile = JSON.parse(await readFile(await saved.path(), 'utf8'));
  expect(savedFile).toMatchObject({ station: file.station, kernelVersion: file.kernelVersion, seed: file.seed, params: file.params });
  expect(savedFile.summary).toEqual(file.summary);
});
