import { expect, test } from '@playwright/test';
import { run, shuffleMatches } from '../../src/app/kernels/lecture-random-vectors/kernel.mjs';

// #556: paired values in the Transform and Scatter stations: inputs carried through φ into their output bins (a point
// mass for slope 0), one highlighted pair with its signed share of the covariance, and one lottery permutation with its
// fixed points counted on their bar. Every outcome is written out as well as drawn.
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const scatterDefaults = { mode: 0, rho: 0.6, sigma1: 1, sigma2: 1, n: 2000, players: 6, reps: 4000 };

for (const width of [1440, 390]) {
  test(`transform: each pair satisfies y = φ(x) and lands in its bin; slope 0 keeps the point mass (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#station/transform?seed=7&phi=0&alpha=2&b=1');
    const dock = page.getByTestId('station-dock');
    const model = dock.getByTestId('paired-values');
    await expect(model).toHaveAttribute('data-kind', 'map');
    await expect(model).toHaveAttribute('data-reduced', 'true');
    await expect(model.locator('.draw-model-head')).toContainText('y = 2·x + 1');
    const items = model.locator('.dm-list li');
    await expect(items).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      const item = items.nth(i);
      const x = Number(await item.getAttribute('data-x')), y = Number(await item.getAttribute('data-y'));
      expect(Math.abs(y - (2 * x + 1))).toBeLessThan(1e-9);
      const bin = await item.getAttribute('data-bin');
      if (bin !== 'outside') {
        await expect(model.locator(`rect.dm-bar[data-bar="${bin}"]`)).toHaveAttribute('data-hit', 'true');
        await expect(item).toContainText(`bin ${Number(bin) + 1}`);
      }
    }
    expect(await noOverflow(page)).toBe(true);

    await page.goto('/#station/transform?seed=7&phi=0&alpha=0&b=1');
    await expect(model).toHaveAttribute('data-kind', 'atom');
    await expect(model.getByTestId('point-mass')).toBeVisible();
    await expect(model.getByTestId('point-mass-text')).toContainText('P(η = 1) = 1');
    await expect(model.locator('.dm-list li')).toHaveCount(8);
    for (const y of await model.locator('.dm-list li').evaluateAll((lis) => lis.map((li) => li.getAttribute('data-y')))) expect(Number(y)).toBe(1);
    expect(await noOverflow(page)).toBe(true);
  });
}

test('scatter: a pair chosen by keyboard shows the sign and size of its product with the cloud\'s own means', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const mode of [0, 4]) {
    await page.goto(`/#station/scatter?seed=7&mode=${mode}`);
    const dock = page.getByTestId('station-dock');
    const model = dock.getByTestId('paired-values');
    await expect(model).toHaveAttribute('data-kind', 'pairs');
    const pick = model.getByRole('button', { name: 'Pair 3' });
    await pick.focus();
    await page.keyboard.press('Enter');
    await expect(pick).toHaveAttribute('aria-pressed', 'true');
    const m = run({ ...scatterDefaults, mode }, { seed: 7, station: 'scatter' }).pairedValues;
    const product = (m.xs[2] - m.mx) * (m.ys[2] - m.my);
    const text = model.getByTestId('pair-contribution');
    await expect(text).toHaveAttribute('data-pair', '3');
    await expect(text).toHaveAttribute('data-sign', String(Math.sign(product)));
    expect(Math.abs(Number(await text.getAttribute('data-product')) - product)).toBeLessThan(1e-9);
    await expect(text).toContainText(product > 0 ? 'positive' : 'negative');
    await expect(model.locator('rect.dm-area')).toHaveAttribute('data-sign', product > 0 ? 'plus' : 'minus');
    await expect(model.getByTestId('pair-covariance')).toContainText('n − 1');
    await page.goto('about:blank');
  }
});

test('matching: the permutation\'s fixed points are counted and that count\'s bar is highlighted', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/scatter?seed=7&mode=2&players=12');
  const model = page.getByTestId('station-dock').getByTestId('paired-values');
  await expect(model).toHaveAttribute('data-kind', 'matching');
  await expect(model.locator('.dm-cards li')).toHaveCount(12);
  const count = shuffleMatches(7, 0, 12);
  await expect(model.locator('.dm-cards li[data-fixed]')).toHaveCount(count);
  await expect(model.getByTestId('matching-count')).toHaveAttribute('data-count', String(count));
  await expect(model.locator('rect.dm-bar[data-active="true"]')).toHaveCount(1);
  await expect(model.locator('rect.dm-bar[data-active="true"]')).toHaveAttribute('data-k', String(count));
  await expect(model.getByTestId('matching-count')).toContainText(`bar k = ${count}`);
  expect(await noOverflow(page)).toBe(true);
});

test('a replay shows the same pairs; stopping ends the animation at the current result; closing removes it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/transform?seed=12&phi=3');
  const dock = page.getByTestId('station-dock');
  const model = dock.getByTestId('paired-values');
  await expect(model.locator('.dm-list li')).toHaveCount(8);
  const first = await model.locator('.dm-list').innerText();
  await page.reload();
  await expect(model.locator('.dm-list li')).toHaveCount(8);
  expect(await model.locator('.dm-list').innerText()).toBe(first);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('about:blank');
  await page.goto('/#station/scatter?seed=12&mode=2&players=30');
  await expect(model).toBeVisible();
  await dock.getByRole('button', { name: 'Stop the experiment' }).click();
  await expect(model).toHaveAttribute('data-animating', 'false');
  await expect(model).toHaveAttribute('data-step', '30');
  await expect(model.locator('.dm-cards li')).toHaveCount(30);
  await expect(model.locator('.dm-cards li').first()).toHaveCSS('animation-name', 'none');
  await expect.poll(async () => {
    const seed = Number(await dock.locator('#station-seed').inputValue());
    return Number(await model.getByTestId('matching-count').getAttribute('data-count')) === shuffleMatches(seed, 0, 30);
  }).toBe(true);
  await page.keyboard.press('Escape');
  await expect(model).toHaveCount(0);
});
