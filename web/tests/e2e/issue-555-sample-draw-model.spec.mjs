import { expect, test } from '@playwright/test';
import { run as explorer } from '../../src/app/kernels/lecture-distribution-explorer/kernel.mjs';
import { run as vectors } from '../../src/app/kernels/lecture-random-vectors/kernel.mjs';

// #555: single draws of the sample in the Distribution, Distribution function and Moments stations. Each shown draw
// lands in its bin or cell, falls below or above the bound, or stands at its distance from x̄; the text says the same,
// and the numbers it adds up to are the station's own readouts.
const observed = async (dock, index) => Number((await dock.getByRole('table', { name: 'Readouts' }).locator('tbody tr').nth(index).locator('td').first().innerText()).replace(/,/g, '').replace('−', '-'));
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const width of [1440, 390]) {
  test(`distribution: each draw lands in its bin at ${width}px; density and point probability are named apart`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#station/distribution?seed=7&law=0&n=500');
    const dock = page.getByTestId('station-dock');
    const model = dock.getByTestId('sample-draws');
    await expect(model).toBeVisible();
    await expect(model).toHaveAttribute('data-kind', 'bins');
    await expect(model).toHaveAttribute('data-reduced', 'true');
    await expect(model).toHaveAttribute('data-step', '12');
    await expect(model.locator('.draw-model-head')).toHaveAttribute('data-scale', 'density');
    await expect(model.locator('.draw-model-head')).toContainText('densities');
    const items = model.locator('.dm-list li');
    await expect(items).toHaveCount(12);
    const sample = explorer({ law: 0, n: 500 }, { seed: 7 }).sampleDraws;
    for (let i = 0; i < 12; i++) {
      const item = items.nth(i);
      expect(Number(await item.getAttribute('data-value'))).toBe(sample.values[i]);
      const bin = await item.getAttribute('data-bin');
      await expect(model.locator(`rect.dm-bar[data-bar="${bin}"]`)).toHaveAttribute('data-hit', 'true');
      await expect(model.locator(`circle.dm-dot[data-draw="${i + 1}"]`)).toHaveAttribute('data-bar', bin);
      await expect(item).toContainText(`bin ${Number(bin) + 1}`);
    }
    expect(await noOverflow(page)).toBe(true);

    await page.goto('/#station/distribution?seed=7&law=3&n=500');
    await expect(model).toHaveAttribute('data-kind', 'cells');
    await expect(model.locator('.draw-model-head')).toHaveAttribute('data-scale', 'probability');
    await expect(model.locator('.draw-model-head')).toContainText('point probabilities');
    await expect(model.locator('.dm-list li').first()).toContainText('probability P(X =');
    expect(await noOverflow(page)).toBe(true);
  });
}

test('distribution function: draws below or above x, the empirical share counted apart from F(x)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/cdf?seed=5&source=1&x=0.4&n=600');
  const dock = page.getByTestId('station-dock');
  const model = dock.getByTestId('sample-draws');
  await expect(model).toHaveAttribute('data-kind', 'cutoff');
  const items = model.locator('.dm-list li');
  await expect(items).toHaveCount(12);
  for (let i = 0; i < 12; i++) {
    const v = Number(await items.nth(i).getAttribute('data-value'));
    await expect(items.nth(i)).toHaveAttribute('data-side', v < 0.4 ? 'below' : 'above');
    await expect(model.locator(`circle.dm-dot[data-draw="${i + 1}"]`)).toHaveAttribute('data-side', v < 0.4 ? 'below' : 'above');
  }
  const empirical = model.getByTestId('cutoff-empirical'), theory = model.getByTestId('cutoff-theory');
  const r = vectors({ source: 1, map: 0, a: 2, b: -1, x: 0.4, n: 600 }, { seed: 5, station: 'cdf' });
  await expect(empirical).toHaveAttribute('data-below', String(r.sampleDraws.below));
  await expect(empirical).toContainText(`${r.sampleDraws.below} / 600`);
  expect(Math.abs(Number(await empirical.getAttribute('data-share')) - await observed(dock, 0))).toBeLessThan(1e-4);
  await expect(theory).toContainText('F(x) = P(X < x)');
  await expect(theory).toContainText('0.4');
  await page.goto('/#station/cdf?seed=5&source=0');
  await expect(dock.locator('.outcome-flight')).toBeVisible();
  await expect(model).toHaveCount(0);
});

test('moments: the squared distances over n − 1 give the variance readout, for a continuous and a discrete law', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const law of [5, 2]) {
    await page.goto(`/#station/moments?seed=3&law=${law}`);
    const dock = page.getByTestId('station-dock');
    const model = dock.getByTestId('sample-draws');
    await expect(model).toHaveAttribute('data-kind', 'deviations');
    await expect(model.locator('.dm-table tbody tr')).toHaveCount(12);
    const total = model.getByTestId('deviation-total');
    await expect(total).toContainText('n − 1');
    await expect(total).toContainText('the variance readout');
    const variance = Number(await total.getAttribute('data-variance'));
    expect(Math.abs(variance - await observed(dock, 1)) / Math.max(1, variance)).toBeLessThan(1e-4);
    await page.goto('about:blank');
  }
});

test('a replay shows the same draws; keyboard play under reduced motion shows the final state at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/distribution?seed=31&law=2&n=400');
  const dock = page.getByTestId('station-dock');
  const model = dock.getByTestId('sample-draws');
  await expect(model.locator('.dm-list li')).toHaveCount(12);
  const first = await model.locator('.dm-list').innerText();
  await page.reload();
  await expect(model.locator('.dm-list li')).toHaveCount(12);
  expect(await model.locator('.dm-list').innerText()).toBe(first);

  const play = dock.getByRole('button', { name: 'Play the experiment' });
  await play.focus();
  await page.keyboard.press('Enter');
  await expect(dock.getByRole('button', { name: 'Stop the experiment' })).toBeFocused();
  await expect(dock.locator('#station-seed')).not.toHaveValue('31', { timeout: 10000 });
  await expect(model).toHaveAttribute('data-animating', 'false');
  await expect(model).toHaveAttribute('data-step', '12');
  await page.keyboard.press('Enter');
  await expect(dock.getByRole('button', { name: 'Play the experiment' })).toBeFocused();
});

test('stopping a running station ends the drop at the current result, and closing removes the model', async ({ page }) => {
  await page.goto('/#station/moments?seed=4&law=4');
  const dock = page.getByTestId('station-dock');
  const model = dock.getByTestId('sample-draws');
  await expect(model).toBeVisible();
  await dock.getByRole('button', { name: 'Stop the experiment' }).click();
  await expect(model).toHaveAttribute('data-animating', 'false');
  await expect(model).toHaveAttribute('data-step', '12');
  await expect(model.locator('.dm-dot').first()).toHaveCSS('animation-name', 'none');
  // The model is the result on show: its seed and (while the run still grows) its sample size.
  const rows = model.locator('.dm-table tbody tr');
  await expect.poll(async () => {
    const seed = Number(await dock.locator('#station-seed').inputValue()), n = Number(await model.getAttribute('data-n'));
    const r = vectors({ law: 4, p: 0.3, m: 10, lambda: 2, sigma: 1, a: 2, b: 2, n }, { seed, station: 'moments' }).sampleDraws;
    const shown = await rows.evaluateAll((trs) => trs.map((tr) => Number(tr.getAttribute('data-d2'))));
    return shown.length === 12 && shown.every((d2, i) => Math.abs(d2 - (r.values[i] - r.mean) ** 2) <= 1e-9 * Math.max(1, d2));
  }).toBe(true);
  await page.keyboard.press('Escape');
  await expect(model).toHaveCount(0);
});
