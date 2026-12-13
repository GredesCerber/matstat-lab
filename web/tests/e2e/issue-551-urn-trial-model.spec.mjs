import { expect, test } from '@playwright/test';

// #551: urn views 1–3 show one seeded trial (repetition 0 of the counted draw) and mark its bar on the chart.
// Expected outcomes come from the kernel: run({ view, … }, { seed }).urnTrial (see tests/unit/urn-trial-551.test.mjs).
const HYPER = '/#station/urn?seed=8&view=2&N=12&K=5&r=3&s=3&R=4000'; // order [1, 3, 8]: red, red, white · 2 red

const model = (page) => page.getByTestId('station-dock').getByTestId('urn-trial');
/** The x pixel of the trial's mark and of the exact law's stem at its bar: equal when the right bar is lit. */
async function markedBar(page) {
  const chart = page.getByTestId('station-dock').locator('.chart-stage .chart').first();
  const mark = chart.locator('.chart-series--pmf.tone-default circle');
  await expect(mark).toHaveCount(1);
  return { chart, cx: await mark.getAttribute('cx') };
}

for (const width of [1440, 390]) {
  test(`view 2 shows the seeded draw, its red count and the lit PMF bar at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(HYPER);
    const trial = model(page);
    await expect(trial).toBeVisible();
    await expect(trial).toHaveAttribute('data-kind', 'red');
    await expect(trial).toHaveAttribute('data-reduced', 'true');
    await expect(trial).toHaveAttribute('data-done', 'true');
    await expect(trial.locator('.urn-ball')).toHaveCount(12);
    // Without replacement the three drawn balls leave three holes.
    await expect(trial.locator('.urn-drawn')).toHaveCount(3);
    await expect(trial.locator('.urn-ball[data-out]')).toHaveCount(3);
    await expect(trial.locator('[data-order]')).toHaveText('red, red, white');
    await expect(trial.locator('.urn-count')).toHaveText('X = 2 red of 3 drawn · bar s = 2');
    await expect(trial).toHaveAttribute('data-bar', '2');
    await expect(trial.locator('svg')).toHaveAttribute('aria-label', /in order: red, red, white; 2 red/);
    // Reduced motion: the final state at once, no fly-in.
    await expect(trial.locator('.urn-drawn').first()).toHaveCSS('animation-name', 'none');

    const { chart, cx } = await markedBar(page);
    await expect(chart.locator('.chart-series--pmf.tone-accent circle').nth(2)).toHaveAttribute('cx', cx);
    // The readouts are the hypergeometric ones: P(A_3) = 1/22.
    await expect(page.getByTestId('station-dock').getByRole('table', { name: 'Readouts' })).toContainText('0.045455');

    const box = await trial.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole('button', { name: /Play the experiment|Stop the experiment/ })).toBeAttached();
  });
}

test('view 1 shows the numbered balls in draw order, with and without replacement, and lights the sample bar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Ordered without replacement, n = 4, k = 2: balls 2 then 1; sample (2, 1) is bar 3 of the 12 listed.
  await page.goto('/#station/urn?seed=5&view=1&scheme=1&n=4&k=2');
  const trial = model(page);
  await expect(trial).toHaveAttribute('data-kind', 'numbers');
  await expect(trial.locator('[data-order]')).toHaveText('2, 1');
  await expect(trial.locator('.urn-ball[data-out]')).toHaveCount(2);
  expect(await trial.getAttribute('data-replace')).toBeNull();
  await expect(trial.locator('.urn-count')).toHaveText('Sample (2, 1) · not all numbers equal · bar 3');
  await expect(trial).toHaveAttribute('data-bar', '3');
  const { chart, cx } = await markedBar(page);
  await expect(chart.locator('.chart-series--pmf.tone-accent circle').nth(3)).toHaveAttribute('cx', cx);

  // Ordered with replacement, n = 3, k = 3: balls 2, 1, 1 and the urn stays whole.
  await page.goto('/#station/urn?seed=5&view=1&scheme=0&n=3&k=3');
  await expect(trial.locator('[data-order]')).toHaveText('2, 1, 1');
  await expect(trial).toHaveAttribute('data-replace', 'true');
  await expect(trial.locator('.urn-drawn')).toHaveCount(3);
  await expect(trial.locator('.urn-ball[data-out]')).toHaveCount(0);
  await expect(trial).toHaveAttribute('data-bar', '9');
});

test('view 3 shows where each ball went, the empty boxes and the lit empty-box count', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/urn?seed=5&view=3&balls=5&boxes=5');
  const trial = model(page);
  await expect(trial).toHaveAttribute('data-kind', 'boxes');
  await expect(trial.locator('.urn-box')).toHaveCount(5);
  await expect(trial.locator('.urn-placed')).toHaveCount(5);
  await expect(trial.locator('[data-order]')).toHaveText('1→1, 2→1, 3→1, 4→4, 5→1');
  await expect(trial.locator('.urn-box[data-empty]')).toHaveCount(3);
  await expect(trial.locator('.urn-count')).toHaveText('3 empty: box 2, 3, 5 · bar e = 3');
  await expect(trial).toHaveAttribute('data-bar', '3');
  const { chart, cx } = await markedBar(page);
  await expect(chart.locator('.chart-series--pmf.tone-accent circle').nth(3)).toHaveAttribute('cx', cx);
});

test('a seed replay shows the same trial; the next draw shows its own, never an extra one', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(HYPER);
  const trial = model(page);
  const order = trial.locator('[data-order]');
  await expect(order).toHaveText('red, red, white');
  await page.reload();
  await expect(order).toHaveText('red, red, white');
  await expect(trial).toHaveAttribute('data-bar', '2');

  await page.getByRole('button', { name: 'Next draw' }).click();
  await expect(page).toHaveURL(/seed=9/, { timeout: 5000 });
  // Whatever seed 9 drew, the model and its bar agree: the bar is the number of red balls drawn.
  await expect(trial.locator('.urn-drawn')).toHaveCount(3);
  const red = await trial.locator('.urn-drawn[data-focus]').count();
  await expect(trial).toHaveAttribute('data-bar', String(red));
  // The time machine lives in the closed "Reproducibility & tools" fold since the Scientific Instrument layout (#289).
  const fold = page.getByTestId('station-dock').locator('details.instrument-disclosure').filter({ hasText: /Reproducibility & tools|Воспроизводимость и инструменты/ });
  await fold.evaluate((d) => { d.open = true; });
  await page.getByRole('button', { name: 'Previous draw' }).click();
  await expect(order).toHaveText('red, red, white');
  await expect(trial).toHaveAttribute('data-bar', '2');
});

test('keyboard: the controls stay reachable, a changed parameter redraws the trial, and its text states the outcome', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(HYPER);
  const trial = model(page);
  await expect(trial.locator('.urn-drawn')).toHaveCount(3);
  const r = page.locator('#p-r');
  await r.focus();
  await page.keyboard.press('ArrowUp');
  await expect(r).toHaveValue('4');
  await expect(trial.locator('.urn-drawn')).toHaveCount(4);
  await expect(trial.locator('.urn-slot')).toHaveCount(4);
  const red = await trial.locator('.urn-drawn[data-focus]').count();
  await expect(trial).toHaveAttribute('data-bar', String(red));
  await expect(trial.locator('.urn-count')).toHaveText(`X = ${red} red of 4 drawn · bar s = ${red}`);
  const play = page.getByRole('button', { name: /Play the experiment|Stop the experiment/ });
  await play.focus();
  await expect(play).toBeFocused();
});

test('a pause cancels the replay and shows the whole current trial; closing removes it', async ({ page }) => {
  await page.goto(HYPER);
  const trial = model(page);
  await expect(trial).toBeVisible();
  await page.getByRole('button', { name: 'Stop the experiment' }).click();
  await expect(trial).toHaveAttribute('data-still', 'true');
  await expect(trial).toHaveAttribute('data-done', 'true');
  await expect(trial.locator('.urn-drawn')).toHaveCount(3);
  await expect(trial.locator('.urn-drawn').first()).toHaveCSS('animation-name', 'none');
  const red = await trial.locator('.urn-drawn[data-focus]').count();
  await expect(trial).toHaveAttribute('data-bar', String(red));
  await page.keyboard.press('Escape');
  await expect(trial).toHaveCount(0);
});

test('the trial reads in Russian', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(HYPER);
  await page.evaluate(() => localStorage.setItem('statum-lab:lang', 'ru'));
  await page.reload();
  const trial = page.getByTestId('station-dock').getByRole('region', { name: 'Один опыт' });
  await expect(trial.locator('[data-order]')).toHaveText('красный, красный, белый');
  await expect(trial.locator('.urn-count')).toHaveText('X = 2 красных из 3 вынутых · столбик s = 2');
});
