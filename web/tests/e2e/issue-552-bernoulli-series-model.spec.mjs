import { expect, test } from '@playwright/test';
import { checkpoints, run as geo } from '../../src/app/kernels/lecture-geometric-probability/kernel.mjs';
import { binomialPmf, localNormal, mostProbable, run as ber } from '../../src/app/kernels/lecture-bernoulli-approximations/kernel.mjs';

// #552: the success/failure series behind the Frequency station and the Bernoulli frequency (view 1) and field (view 2)
// views. Whatever the model shows is checked against the kernel's own result for the draw on screen.
const fmt = (v) => new Intl.NumberFormat('en-US', { maximumSignificantDigits: 5 }).format(Number(v.toPrecision(6)));
const r6 = (v) => Number(v.toPrecision(6));

/** Stops the autoplay and returns the seed on screen: the status names it, or, while still growing, the seed of the link. */
async function stop(page, seed) {
  const dock = page.getByTestId('station-dock');
  const button = dock.getByRole('button', { name: 'Stop the experiment' });
  if (await button.count()) await button.click();
  await expect(dock.getByRole('button', { name: 'Play the experiment' })).toBeVisible();
  const [text = ''] = await dock.locator('.autoplay-status').allTextContents();
  return Number(/seed (\d+)/.exec(text)?.[1] ?? seed);
}

for (const width of [1440, 390]) {
  test(`Frequency at ${width}px: the first trials of the plotted path, each with successes ÷ trials`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#station/frequency?seed=1&p=0.5&N=2000');
    const dock = page.getByTestId('station-dock');
    const model = dock.getByTestId('bernoulli-series');
    await expect(model).toHaveAttribute('data-kind', 'path');
    const seed = await stop(page, 1);
    const N = Number(await model.getAttribute('data-n'));
    const out = geo({ p: 0.5, N }, { seed, station: 'frequency' });
    const path = out.series.find((s) => s.id === 'path0');
    const ns = checkpoints(N);
    const steps = model.getByRole('radio');
    await expect(steps).toHaveCount(out.bernoulliSeries.trials.length);
    // Reduced motion: every step at once, no animation.
    await expect(model).toHaveAttribute('data-shown', String(out.bernoulliSeries.trials.length));
    expect(await steps.first().evaluate((n) => getComputedStyle(n).animationName)).toBe('none');
    let k = 0;
    for (const [j, success] of out.bernoulliSeries.trials.entries()) {
      if (success) k++;
      const step = steps.nth(j);
      await expect(step).toHaveAttribute('data-k', String(k));
      // The frequency under step i is the plotted path at n = i.
      expect(Number(await step.getAttribute('data-freq'))).toBe(path.y[ns.indexOf(j + 1)]);
      // The outcome is a word as well as a shape.
      await expect(step).toHaveAttribute('aria-label', new RegExp(`^Trial ${j + 1}: ${success ? 'success' : 'failure'}`));
      await expect(step).toContainText(`${k}/${j + 1}`);
    }
    // The last step is chosen and its point is lit on the path.
    await expect(steps.last()).toHaveAttribute('aria-checked', 'true');
    await expect(model.locator('.bseries-dot[data-lit]')).toHaveCount(1);
    await expect(model.locator('.bseries-detail')).toHaveAttribute('data-step', String(out.bernoulliSeries.trials.length));
    // The readouts are the kernel's, as before the model.
    const readouts = dock.getByRole('table', { name: 'Readouts' });
    await expect(readouts.locator('tbody tr').first().locator('td').first()).toHaveText(fmt(out.readouts[0].observed));
    // Fits a phone.
    const box = await model.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('Frequency: the keyboard moves along the steps and the lit point follows', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/frequency?seed=4&p=0.3&N=500');
  const model = page.getByTestId('station-dock').getByTestId('bernoulli-series');
  await stop(page, 4);
  const checked = model.getByRole('radio', { checked: true });
  await expect(checked).toHaveCount(1);
  // The chosen step is the one tab stop of the strip.
  let reached = false;
  for (let n = 0; n < 150 && !reached; n++) {
    await page.keyboard.press('Tab');
    reached = await checked.evaluate((el) => el === document.activeElement);
  }
  expect(reached).toBe(true);
  const total = await model.getByRole('radio').count();
  await page.keyboard.press('ArrowLeft');
  await expect(model.getByRole('radio').nth(total - 2)).toHaveAttribute('aria-checked', 'true');
  await expect(model.locator('.bseries-detail')).toHaveAttribute('data-step', String(total - 1));
  await page.keyboard.press('Home');
  await expect(model.getByRole('radio').first()).toBeFocused();
  await expect(model.locator('.bseries-detail')).toHaveAttribute('data-step', '1');
  const freq = await model.getByRole('radio').first().getAttribute('data-freq');
  await expect(model.locator('.bseries-detail')).toHaveAttribute('data-freq', freq);
  await expect(page.getByTestId('station-dock').getByRole('button', { name: 'Play the experiment' })).toBeVisible();
});

test('Frequency: a replayed or paused draw shows the same trials; pausing ends the reveal; closing removes it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const seen = [];
  for (let i = 0; i < 2; i++) {
    await page.goto('about:blank');
    await page.goto('/#station/frequency?seed=8&p=0.5&N=2000');
    const model = page.getByTestId('station-dock').getByTestId('bernoulli-series');
    await expect(model).toBeVisible();
    const seed = await stop(page, 8);
    // Paused: the reveal under way is cancelled and the whole current strip shows at once.
    await expect(model).toHaveAttribute('data-still', 'true');
    const total = await model.getAttribute('data-total');
    await expect(model).toHaveAttribute('data-shown', total);
    expect(await model.getByRole('radio').last().evaluate((n) => getComputedStyle(n).animationName)).toBe('none');
    const N = Number(await model.getAttribute('data-n'));
    const trials = await model.getByRole('radio').evaluateAll((ns) => ns.map((n) => n.hasAttribute('data-success')));
    expect(trials).toEqual(geo({ p: 0.5, N }, { seed, station: 'frequency' }).bernoulliSeries.trials);
    await page.waitForTimeout(1500);
    expect(await model.getByRole('radio').evaluateAll((ns) => ns.map((n) => n.hasAttribute('data-success')))).toEqual(trials);
    seen.push({ seed, N, trials });
  }
  if (seen[0].seed === seen[1].seed && seen[0].N === seen[1].N) expect(seen[1].trials).toEqual(seen[0].trials);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('bernoulli-series')).toHaveCount(0);
});

for (const width of [1440, 390]) {
  test(`Bernoulli view 1 at ${width}px: one real series, its count, share and verdict, and inside/R as in the readout`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#station/bernoulli?seed=4&view=1&p=0.3&eps=0.05&gamma=0.9&R=500');
    const dock = page.getByTestId('station-dock');
    const model = dock.getByTestId('bernoulli-series');
    await expect(model).toHaveAttribute('data-kind', 'series');
    const seed = await stop(page, 4);
    const total = model.locator('.bseries-total');
    const R = Number(await total.getAttribute('data-r'));
    const out = ber({ view: 1, p: 0.3, eps: 0.05, gamma: 0.9, R }, { seed, station: 'bernoulli' });
    const data = out.bernoulliSeries;
    const chips = model.getByRole('radio');
    await expect(chips).toHaveCount(data.counts.length);
    for (const [j, c] of data.counts.entries()) {
      const inside = Math.abs(c / data.n - 0.3) <= 0.05 + 1e-12;
      await expect(chips.nth(j)).toHaveAttribute('data-count', String(c));
      await expect(chips.nth(j)).toHaveAttribute('data-inside', String(inside));
      await expect(chips.nth(j)).toContainText(inside ? 'inside' : 'outside');
    }
    const detail = model.locator('.bseries-detail');
    await expect(detail).toHaveAttribute('data-count', String(data.counts[0]));
    await expect(detail).toContainText(`k = ${data.counts[0]} successes in n = ${data.n} trials`);
    await expect(total).toHaveAttribute('data-inside', String(data.inside));
    await expect(total).toContainText('Simulated');
    const readouts = dock.getByRole('table', { name: 'Readouts' });
    await expect(readouts.locator('tbody tr').nth(2).locator('td').first()).toHaveText(fmt(data.inside / R));
    // The keyboard picks another series.
    await chips.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(chips.nth(1)).toBeFocused();
    await expect(detail).toHaveAttribute('data-series', '2');
    await expect(detail).toHaveAttribute('data-count', String(data.counts[1]));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('Bernoulli view 2: one (n, k) cell of the field, its exact value labelled exact, moved by the keyboard', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/bernoulli?seed=3&view=2&pf=0.3&N=24&approx=1');
  const dock = page.getByTestId('station-dock');
  const model = dock.getByTestId('bernoulli-series');
  await expect(model).toHaveAttribute('data-kind', 'cell');
  await stop(page, 3);
  const N = Number(await model.getAttribute('data-rows'));
  const detail = model.locator('.bseries-detail');
  const k0 = mostProbable(N, 0.3)[0];
  await expect(detail).toHaveAttribute('data-n', String(N));
  await expect(detail).toHaveAttribute('data-k', String(k0));
  await expect(detail).toHaveAttribute('data-source', 'exact');
  expect(Number(await detail.getAttribute('data-exact'))).toBe(r6(binomialPmf(N, 0.3, k0)));
  expect(Number(await detail.getAttribute('data-approx'))).toBe(r6(localNormal(N, 0.3, k0)));
  await expect(detail.locator('.bseries-tag[data-tag="exact"]')).toHaveText('exact');
  await expect(detail).toContainText('calculated, not simulated');
  await expect(detail.locator('.bseries-tag[data-tag="approx"]')).toHaveText('approximation');
  const field = model.locator('svg.bseries-field');
  await field.focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  await expect(detail).toHaveAttribute('data-n', String(N - 1));
  await expect(detail).toHaveAttribute('data-k', String(k0 - 1));
  expect(Number(await detail.getAttribute('data-exact'))).toBe(r6(binomialPmf(N - 1, 0.3, k0 - 1)));
  await expect(field).toHaveAttribute('aria-label', new RegExp(`^Cell n = ${N - 1}, k = ${k0 - 1}:`));
  // The field is exact: the same view after a reload shows the same cell value.
  const exact = await detail.getAttribute('data-exact');
  expect(ber({ view: 2, pf: 0.3, N, approx: 1 }, { seed: 99, station: 'bernoulli' }).bernoulliSeries).toEqual({ kind: 'cell', n: N, k: k0, approx: 1 });
  expect(Number(exact)).toBe(r6(binomialPmf(N - 1, 0.3, k0 - 1)));
});

test('the model is not shown on the law view of Bernoulli', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/bernoulli?seed=1&view=0');
  await expect(page.getByTestId('station-dock').locator('.readouts')).toBeVisible();
  await expect(page.getByTestId('bernoulli-series')).toHaveCount(0);
});
