import { expect, test } from '@playwright/test';

// The lab bench: tangible experiments beside a station's charts, thrown by click, ×N or a typed N, checked by formulas.
const benches = [
  ['darts', 'Throw', 'needles'],
  ['urn', 'Draw', 'draws'],
  ['frequency', 'Throw', 'throws'],
  ['events', 'Roll', 'rolls'],
  ['bayes', 'Draw', 'trials'],
  ['bernoulli', 'Drop', 'balls'],
];

for (const [station, verb, unit] of benches) {
  test(`${station}: the bench throws ×100 and a typed N, and its formulas are typeset`, async ({ page }) => {
    await page.goto(`/#station/${station}?seed=7`);
    const bench = page.getByTestId('station-dock').getByTestId('lab-bench');
    await expect(bench).toBeVisible();
    // pause the bench's own throwing so the count is exact
    await bench.getByRole('button', { name: 'Pause' }).click();
    await bench.getByRole('button', { name: 'Clear' }).click();
    const total = bench.locator('.bench-total');
    await expect(total).toHaveText(`0 ${unit}`);
    await bench.getByRole('button', { name: `${verb} ×100`, exact: true }).click();
    await expect(total).toHaveText(`100 ${unit}`);
    const typed = bench.getByRole('textbox', { name: `${verb} N =` });
    await typed.fill('2 500');
    await typed.press('Enter');
    await expect(total).toHaveText(new RegExp(`^2[\\s\\u2009]600 ${unit}$`));
    await expect(typed).toHaveValue('');
    await typed.fill('abc');
    await expect(typed).toHaveAttribute('aria-invalid', 'true');
    const formulas = bench.getByRole('group', { name: 'Bench formulas' });
    await expect(formulas.locator('.katex').first()).toBeVisible();
    await expect(formulas.locator('.katex-error')).toHaveCount(0);
  });
}

test("darts: a click on the floor throws one needle; Buffon's estimate of π is close after many", async ({ page }) => {
  await page.goto('/#station/darts?seed=7');
  const bench = page.getByTestId('lab-bench');
  await bench.getByRole('button', { name: 'Pause' }).click();
  await bench.getByRole('button', { name: 'Clear' }).click();
  await bench.locator('canvas').click();
  await expect(bench.locator('.bench-total')).toHaveText('1 needles');
  await bench.locator('canvas').press('Enter');
  await expect(bench.locator('.bench-total')).toHaveText('2 needles');
  const typed = bench.getByRole('textbox', { name: 'Throw N =' });
  await typed.fill('100000');
  await typed.press('Enter');
  const line = bench.locator('.bench-line').nth(2);
  await expect(line).toContainText('π');
  const estimate = Number((await line.locator('.katex-mathml annotation').textContent()).match(/=\s*(3[.,]\d+)/)[1].replace(',', '.'));
  expect(Math.abs(estimate - Math.PI)).toBeLessThan(0.05);
  // the darts tab is the same bench with a quarter disc
  await bench.getByRole('radio', { name: 'Darts' }).click();
  await expect(bench.locator('.bench-total')).toHaveText(/darts$/);
  await expect(bench.locator('.bench-line').first()).toContainText('π');
});

test('bayes: clicking a ball repaints it and the posterior follows', async ({ page }) => {
  await page.goto('/#station/bayes?seed=7');
  const bench = page.getByTestId('lab-bench');
  const before = await bench.locator('.bench-line').nth(1).textContent();
  await bench.getByRole('button', { name: /Urn H1, ball 5: white/ }).click();
  await expect(bench.getByRole('button', { name: /Urn H1, ball 5: yellow/ })).toBeVisible();
  await expect.poll(() => bench.locator('.bench-line').nth(1).textContent()).not.toBe(before);
});

test('reduced motion: the bench does not throw on its own, but throws on request', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/bernoulli?seed=7');
  const bench = page.getByTestId('lab-bench');
  await expect(bench.locator('.bench-total')).toHaveText('0 balls');
  await page.waitForTimeout(1200);
  await expect(bench.locator('.bench-total')).toHaveText('0 balls');
  await bench.getByRole('button', { name: 'Drop ×10', exact: true }).click();
  await expect(bench.locator('.bench-total')).toHaveText('10 balls');
});

test('station cards: a live miniature, the law in textbook notation and a value that moves', async ({ page }) => {
  for (const orbit of ['probability', 'variables', 'limits', 'statistics']) {
    await page.goto(`/#orbit/${orbit}`);
    const live = page.locator('a.station-card[data-live]');
    await expect(live.first()).toBeVisible();
    expect(await live.count()).toBeGreaterThanOrEqual(4);
    await expect(page.locator('.station-card .katex-error')).toHaveCount(0);
    await expect(live.first().locator('.station-card-tex .katex')).toBeVisible();
  }
  await page.goto('/#orbit/probability');
  const darts = page.locator('a[data-station-id="darts"]');
  await expect(darts.locator('canvas[data-testid="station-miniature"]')).toBeVisible();
  // the card's sentence is still its accessible name, so the cards read the same to a screen reader
  await expect(darts).toHaveAttribute('aria-label', /Buffon/);
  const value = darts.locator('.station-card-value');
  await expect(value).toHaveText(/^3[.,]\d{4}$/);
  const first = await value.textContent();
  await expect.poll(() => value.textContent(), { timeout: 8000 }).not.toBe(first);
});

test('the station says there is a bench below and takes you to it', async ({ page }) => {
  await page.goto('/#station/bernoulli?seed=7');
  const dock = page.getByTestId('station-dock');
  await dock.getByRole('button', { name: /Lab bench: throw it yourself/ }).click();
  await expect(dock.getByTestId('lab-bench')).toBeInViewport();
  await expect(dock.getByRole('button', { name: 'Drop ×1', exact: true })).toBeFocused();
});
