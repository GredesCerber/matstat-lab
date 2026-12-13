import { expect, test } from '@playwright/test';

// #558: single observations behind the Sample and Fit stations. The model reads the kernel's `sampleFit` result: the
// shown values land in their interval or ECDF step, the biased view marks members included or excluded, the
// Kolmogorov gap equals the Dₙ readout and a Pearson cell's term is its share of χ², merged cells shown merged.
// Reduced motion starts a station paused, so the seed in the address is the result on screen.

const KERNEL = '/src/app/kernels/lecture-sampling-goodness-of-fit/kernel.mjs';
const kernel = (page, station, params, seed) => page.evaluate(async ({ url, station, params, seed }) => {
  const K = await import(url);
  return K.run(params, { seed, station });
}, { url: KERNEL, station, params, seed });
const values = async (locator) => (await locator.evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-x')))));
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const width of [1440, 390]) {
  test(`#558 Sample: values land in their interval and ECDF step, and are reachable by keyboard at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#station/sample?seed=7&law=0&n=100&view=0');
    const model = page.getByTestId('sample-fit-model');
    await expect(model).toBeVisible();
    await expect(model).toHaveAttribute('data-kind', 'hist');
    await expect(model).toHaveAttribute('data-reduced', 'true');
    await expect(model).toHaveAttribute('data-reveal', 'false');
    const exact = (await kernel(page, 'sample', { law: 0, n: 100, view: 0 }, 7)).sampleFit;
    const picks = model.locator('.sfm-picks .sfm-pick');
    await expect(picks).toHaveCount(exact.picks.length);
    expect(await values(picks)).toEqual(exact.picks.map((p) => p.x));
    for (const [j, p] of exact.picks.entries()) {
      await expect(picks.nth(j)).toContainText(new RegExp(`(interval|интервал) ${p.bin + 1} .*m = ${exact.counts[p.bin]}`));
    }
    // The highlighted bar is the interval of the selected value; the outcome is also in words.
    await expect(model.locator('.sfm-bin[data-on="true"]')).toHaveCount(1);
    await expect(model.locator('svg[role="img"]')).toHaveAttribute('aria-label', new RegExp(`(interval|интервале) ${exact.picks[0].bin + 1} `));

    // Keyboard: Tab reaches the value buttons, Enter selects one.
    const first = model.getByRole('button').first();
    await first.focus();
    await expect(first).toBeFocused();
    await page.keyboard.press('Tab');
    const second = model.getByRole('button').nth(1);
    await expect(second).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(second).toHaveAttribute('aria-pressed', 'true');
    await expect(first).toHaveAttribute('aria-pressed', 'false');
    await expect(model.locator('svg[role="img"]')).toHaveAttribute('aria-label', new RegExp(`(interval|интервале) ${exact.picks[1].bin + 1} `));

    const box = await model.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(await noOverflow(page)).toBe(true);

    // The empirical CDF view: each value's step is the ECDF series' jump at it.
    await page.goto('/#station/sample?seed=7&law=0&n=100&view=1&digits=1');
    await expect(model).toHaveAttribute('data-kind', 'ecdf');
    const ecdf = (await kernel(page, 'sample', { law: 0, n: 100, view: 1, digits: 1 }, 7)).sampleFit;
    expect(await values(model.locator('.sfm-picks .sfm-pick'))).toEqual(ecdf.picks.map((p) => p.x));
    const tie = ecdf.picks.findIndex((p) => Math.round((p.at - p.below) * 100) > 1);
    if (tie >= 0) await expect(model.locator('.sfm-picks .sfm-pick').nth(tie)).toContainText(/equal values|равн/);
    expect(await noOverflow(page)).toBe(true);
  });

  test(`#558 Fit: the Kolmogorov gap is the readout, a Pearson cell is its share of χ² at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#station/fit?seed=7&view=0&law=0&h0=0&n=200&reps=0');
    const model = page.getByTestId('sample-fit-model');
    await expect(model).toHaveAttribute('data-kind', 'gap');
    const k = await kernel(page, 'fit', { view: 0, law: 0, h0: 0, n: 200, reps: 0 }, 7);
    const dn = k.readouts.find((r) => r.key === 'dn').observed;
    const outcome = model.locator('.sfm-outcome');
    expect(Math.abs(Number(await outcome.getAttribute('data-gap')) - dn)).toBeLessThan(1e-12);
    await expect(outcome).toContainText(new RegExp(String(Number(dn.toFixed(4))).replace('.', '[.,]')));
    await expect(model.locator('.sfm-note')).toContainText(k.sampleFit.reject ? /reject H₀|отвергается/ : /do not reject|не отвергается/);
    expect(await noOverflow(page)).toBe(true);

    // Pearson with merging: few observations, many cells.
    await page.goto('/#station/fit?seed=3&view=1&law=0&h0=0&n=60&cells=12&merge=1&reps=0');
    await expect(model).toHaveAttribute('data-kind', 'pearson');
    const p = (await kernel(page, 'fit', { view: 1, law: 0, h0: 0, n: 60, cells: 12, merge: 1, reps: 0 }, 3)).sampleFit;
    const chi2 = p.chi2;
    const cell = model.locator('.sfm-outcome');
    await expect(cell).toHaveAttribute('data-cell', String(p.worst));
    const select = model.getByRole('combobox');
    await expect(select.locator('option')).toHaveCount(p.cells.length);
    // Keyboard: focus the cell picker and step through every cell; each term over χ² is the share shown.
    await select.focus();
    await expect(select).toBeFocused();
    let total = 0;
    for (let j = 0; j < p.cells.length; j++) {
      await select.selectOption(String(j));
      await expect(cell).toHaveAttribute('data-cell', String(j));
      const term = Number(await cell.getAttribute('data-term'));
      expect(Math.abs(term - p.cells[j].term)).toBeLessThan(1e-12);
      expect(Math.abs(Number(await cell.getAttribute('data-share')) - term / chi2)).toBeLessThan(1e-12);
      await expect(cell).toHaveAttribute('data-parts', String(p.cells[j].parts));
      total += term;
    }
    expect(Math.abs(total - chi2)).toBeLessThan(1e-9);
    // Merged cells are shown merged: one box group per tested cell, holding each original cell it joins.
    const merged = p.cells.findIndex((c) => c.parts > 1);
    expect(merged).toBeGreaterThanOrEqual(0);
    await expect(model.locator('.sfm-cell')).toHaveCount(p.cells.length);
    await expect(model.locator('.sfm-cell').nth(merged).locator('i')).toHaveCount(p.cells[merged].parts);
    await select.selectOption(String(merged));
    await expect(model.locator('.sfm-note')).toContainText(new RegExp(`(Merged|Объединённая).*${p.cells[merged].first}–${p.cells[merged].first + p.cells[merged].parts - 1}`));
    expect(await noOverflow(page)).toBe(true);
  });
}

test('#558 biased view: each member is marked included or excluded by the region, in words as well as shape', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/sample?seed=9&law=0&n=100&view=2&lo=1.5&hi=4&reps=20');
  const model = page.getByTestId('sample-fit-model');
  await expect(model).toHaveAttribute('data-kind', 'biased');
  const k = await kernel(page, 'sample', { law: 0, n: 100, view: 2, lo: 1.5, hi: 4, reps: 20 }, 9);
  const lists = model.locator('.sfm-list');
  await expect(lists).toHaveCount(2);
  const random = lists.nth(0).locator('li');
  expect(await values(random)).toEqual(k.sampleFit.random.map((p) => p.x));
  for (const [j, p] of k.sampleFit.random.entries()) {
    await expect(random.nth(j)).toHaveAttribute('data-included', String(p.included));
    await expect(random.nth(j)).toContainText(p.included ? /includes it|включает/ : /excludes it|исключает/);
  }
  const biased = lists.nth(1).locator('li');
  expect(await values(biased)).toEqual(k.sampleFit.biased.map((p) => p.x));
  await expect(biased.filter({ hasText: /inside the region|внутри области/ })).toHaveCount(k.sampleFit.biased.length);
  // Tied to the mean readouts.
  const meanB = k.readouts.find((r) => r.key === 'meanB').observed;
  await expect(model.locator('.sfm-note')).toContainText(new RegExp(String(Number(meanB.toFixed(4))).replace('.', '[.,]')));
  await expect(model.locator('.sfm-note')).toContainText(`${k.sampleFit.inRegion}`);
});

test('#558 replay: the same seed shows the same values after a reload', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/sample?seed=21&law=2&n=80&view=0');
  const picks = page.getByTestId('sample-fit-model').locator('.sfm-picks .sfm-pick');
  await expect(picks).toHaveCount(6);
  const before = await values(picks);
  await page.reload();
  await expect(picks).toHaveCount(6);
  expect(await values(picks)).toEqual(before);
});

test('#558 motion: a pause stops the reveal, the next draw shows its own values, closing removes the model', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/#station/sample?seed=7&law=0&n=100&view=0');
  const model = page.getByTestId('sample-fit-model');
  await expect(model).toBeVisible();
  await page.getByRole('button', { name: /Stop the experiment|Остановить эксперимент/ }).click();
  await expect(model).toHaveAttribute('data-reveal', 'false');
  await expect(model.locator('.sfm-pick').first()).toHaveCSS('animation-name', 'none');
  // The next draw: a new result, shown at once while paused, equal to the kernel's at the seed in the address (the
  // address follows the station after a short delay, so the comparison is polled until both agree).
  const seedOf = () => Number(new URL(page.url().replace('#station/sample?', '?')).searchParams.get('seed'));
  await page.getByRole('button', { name: /^(Next draw|Следующий прогон)$/ }).first().click();
  await expect.poll(async () => {
    const exact = (await kernel(page, 'sample', { law: 0, n: 100, view: 0 }, seedOf())).sampleFit;
    return JSON.stringify(await values(model.locator('.sfm-picks .sfm-pick'))) === JSON.stringify(exact.picks.map((p) => p.x));
  }, { timeout: 15_000 }).toBe(true);
  expect(seedOf()).not.toBe(7);
  await expect(model).toHaveAttribute('data-reveal', 'false');
  await page.keyboard.press('Escape');
  await expect(model).toHaveCount(0);
});
