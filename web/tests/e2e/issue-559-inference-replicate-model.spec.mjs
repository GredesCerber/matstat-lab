import { expect, test } from '@playwright/test';
import { run } from '../../src/app/kernels/lecture-estimation-intervals/kernel.mjs';
import { estimationTrace, homogeneityTrace, intervalTrace } from '../../src/app/stations/replicate-model-math.mjs';

// #559: one replicate behind the Estimation, Confidence and Homogeneity stations, shown step by step: the shared squared
// deviations and both variance estimates, one interval traced from its estimate and critical value to its endpoints and
// marked covering or missing, and the first two-proportion trial placed against its cutoff, apart from the batch rate.
// Desktop and 390 px, keyboard, reduced motion; a pause cancels the steps and shows the current result.

const num = (v) => new Intl.NumberFormat('en-US', { maximumSignificantDigits: 5 }).format(v);
const url = (station, seed, params) => `/#station/${station}?${Object.entries({ seed, ...params }).map(([k, v]) => `${k}=${v}`).join('&')}`;
const english = (page) => page.addInitScript(() => localStorage.setItem('statum-lab:lang', 'en'));

const ESTIMATION = { n: 5, sigma: 1, law: 0, R: 2000, view: 0 };
const CONFIDENCE = { n: 8, gamma: 0.9, target: 1, law: 0, R: 1000, view: 1, method: 1 };
const HOMOGENEITY = { n1: 1000, p1: 0.485, n2: 1000, p2: 0.485, alpha: 0.05, R: 1000 };

async function fitsWidth(page, model, width) {
  const box = await model.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

for (const width of [1440, 390]) {
  test.describe(`at ${width}px with reduced motion`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await english(page);
    });

    test(`estimation: both estimates from the shown squared deviations, marked in the spread chart (${width}px)`, async ({ page }) => {
      const seed = 559;
      await page.goto(url('estimation', seed, ESTIMATION));
      const dock = page.getByTestId('station-dock');
      await expect(dock.locator('#station-seed')).toHaveValue(String(seed));
      const model = dock.getByTestId('replicate-model');
      await expect(model).toBeVisible();
      // Reduced motion: the final state at once, no step animation.
      await expect(model).toHaveAttribute('data-final', 'true');
      await expect(model).toHaveAttribute('data-animating', 'false');
      const tr = estimationTrace(run(ESTIMATION, { seed, station: 'estimation' }).replicate);
      await expect(model.getByTestId('replicate-squares').locator('span')).toHaveText(tr.squares.map(num));
      await expect(model.getByTestId('replicate-var-n')).toContainText(`${num(tr.sum)} / 5 = ${num(tr.varN)}`);
      await expect(model.getByTestId('replicate-var-n1')).toContainText(`${num(tr.sum)} / 4 = ${num(tr.varN1)}`);
      await expect(model.getByTestId('replicate-outcome')).toContainText(`Replicate 1 of 2,000`);
      // The two dots in the spread chart, one per divisor, named in its legend; the reference lines stay two.
      const chart = dock.locator('figure.chart').first();
      await expect(chart.locator('.chart-series--points.tone-divisor-n1 circle')).toHaveCount(1);
      await expect(chart.locator('.chart-series--points.tone-divisor-n circle')).toHaveCount(1);
      await expect(chart.locator('.chart-series--rule')).toHaveCount(2);
      await expect(chart.locator('figcaption')).toContainText('this replicate, divisor');
      await fitsWidth(page, model, width);
    });

    test(`confidence: one interval traced to its endpoints and marked covering or missing (${width}px)`, async ({ page }) => {
      const seed = 262;
      await page.goto(url('confidence', seed, CONFIDENCE));
      const dock = page.getByTestId('station-dock');
      const model = dock.getByTestId('replicate-model');
      await expect(model).toBeVisible({ timeout: 15000 });
      await expect(model).toHaveAttribute('data-final', 'true');
      const rep = run(CONFIDENCE, { seed, station: 'confidence' }).replicate;
      const first = intervalTrace(rep, rep.traces[0]);
      await expect(model.getByTestId('replicate-endpoints')).toContainText(`${num(first.lower)} < D < ${num(first.upper)}`);
      await expect(model.getByTestId('replicate-outcome')).toContainText(first.covers ? 'covers the true D' : 'misses the true D');
      // γ is the nominal level; the observed share is the hits over R.
      await expect(model.getByTestId('replicate-share')).toContainText('nominal level of the procedure, not an observed share');
      await expect(model.getByTestId('replicate-share')).toContainText(`${rep.hits} of 1,000`);
      // Its ends (and the first miss's) are marked on the ladder.
      const ladder = dock.locator('figure.chart').first();
      await expect(ladder.locator('.chart-series--points.chart-marker--open circle')).toHaveCount(2 * rep.traces.length);
      await expect(ladder.locator('.chart-series--segment line')).toHaveCount(100);
      await fitsWidth(page, model, width);
    });

    test(`homogeneity: the first trial's totals give the readouts; its decision is apart from the batch rate (${width}px)`, async ({ page }) => {
      const seed = 5;
      await page.goto(url('homogeneity', seed, HOMOGENEITY));
      const dock = page.getByTestId('station-dock');
      const model = dock.getByTestId('replicate-model');
      await expect(model).toBeVisible({ timeout: 15000 });
      const out = run(HOMOGENEITY, { seed, station: 'homogeneity' });
      const rep = out.replicate, h = homogeneityTrace(rep);
      await expect(model.getByTestId('replicate-totals')).toContainText(`${rep.m1}/${rep.n1}`);
      await expect(model.getByTestId('replicate-totals')).toContainText(`${rep.m2}/${rep.n2}`);
      await expect(model.getByTestId('replicate-z')).toContainText(`= ${num(h.z)}`);
      await expect(model.getByTestId('replicate-z')).toContainText(num(rep.pValue));
      await expect(model.getByTestId('replicate-decision')).toContainText(h.reject ? 'reject H₀' : 'do not reject H₀');
      await expect(model.getByTestId('replicate-batch')).toContainText(`${rep.rejected} of ${new Intl.NumberFormat('en-US').format(rep.valid)} trials rejected`);
      await expect(model.getByTestId('replicate-batch')).toContainText('not this rate');
      // The same numbers in the readouts table.
      const table = dock.getByRole('table', { name: 'Readouts' });
      await expect(table).toContainText(num(h.z));
      await expect(table).toContainText(num(rep.pValue));
      await expect(table).toContainText(h.reject ? 'reject' : 'do not reject');
      await fitsWidth(page, model, width);
    });
  });
}

test('keyboard: the first miss can be traced from the keyboard, and the outcome is stated in text', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await english(page);
  const seed = 262;
  const rep = run(CONFIDENCE, { seed, station: 'confidence' }).replicate;
  expect(rep.traces.length).toBe(2);
  await page.goto(url('confidence', seed, CONFIDENCE));
  const model = page.getByTestId('replicate-model');
  await expect(model).toBeVisible({ timeout: 15000 });
  const missButton = model.getByRole('button', { name: `First miss: interval ${rep.traces[1].index}` });
  let reached = false;
  for (let i = 0; i < 120 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await missButton.evaluate((el) => el === document.activeElement);
  }
  expect(reached).toBe(true);
  await page.keyboard.press('Enter');
  await expect(missButton).toHaveAttribute('aria-pressed', 'true');
  const miss = intervalTrace(rep, rep.traces[1]);
  await expect(model.getByTestId('replicate-outcome')).toContainText(`Interval ${rep.traces[1].index}: ${num(miss.lower)} < D < ${num(miss.upper)} misses the true D`);
  await expect(model.locator('.rep-verdict')).toContainText('Misses');
});

test('a seed replay shows the same replicate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await english(page);
  await page.goto(url('estimation', 31, ESTIMATION));
  const model = page.getByTestId('replicate-model');
  await expect(model).toHaveAttribute('data-final', 'true');
  const text = await model.getByTestId('replicate-outcome').textContent();
  await page.reload();
  await expect(model).toHaveAttribute('data-final', 'true');
  await expect(model.getByTestId('replicate-outcome')).toHaveText(text);
});

test('pausing cancels the running steps and shows the current result; closing removes the model', async ({ page }) => {
  await english(page);
  await page.goto(url('homogeneity', 7, HOMOGENEITY));
  const dock = page.getByTestId('station-dock');
  const model = dock.getByTestId('replicate-model');
  await expect(model).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Stop the experiment' }).click();
  await expect(model).toHaveAttribute('data-animating', 'false');
  await expect(model).toHaveAttribute('data-final', 'true');
  // The model matches the draw the station stopped on.
  const seed = Number(await dock.locator('#station-seed').inputValue());
  const h = homogeneityTrace(run(HOMOGENEITY, { seed, station: 'homogeneity' }).replicate);
  await expect(model.getByTestId('replicate-z')).toContainText(`= ${num(h.z)}`);
  await page.keyboard.press('Escape');
  await expect(model).toHaveCount(0);
});
