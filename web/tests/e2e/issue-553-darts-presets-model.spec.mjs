import { expect, test } from '@playwright/test';
import { run } from '../../src/app/kernels/lecture-geometric-probability/kernel.mjs';

// #553: the sin² (view 0) and quarter-disc (view 1) presets of Darts show each dart's hit or miss on a board. Every
// mark is a point the kernel classified, and the board's m of n are the counts behind the share and the π estimate.
const url = (view, seed, N = 4000) => `/#station/darts?seed=${seed}&view=${view}&N=${N}`;
const fmt = (v) => new Intl.NumberFormat('en-US', { maximumSignificantDigits: 5 }).format(Number(v.toPrecision(6)));

/** Stops the autoplay so that the draw on screen stays, and returns the board. */
async function stoppedBoard(page) {
  const dock = page.getByTestId('station-dock');
  const board = dock.getByTestId('darts-preset-board');
  await expect(board).toBeVisible();
  const stop = dock.getByRole('button', { name: 'Stop the experiment' });
  if (await stop.count()) await stop.click();
  await expect(dock.getByRole('button', { name: 'Play the experiment' })).toBeVisible();
  return board;
}
/** The kernel's own result for the draw on screen: its seed is the icon's draw key, its N the board's n. */
async function kernelFor(board, view) {
  const seed = Number(await board.locator('.outcome-icon').getAttribute('data-draw'));
  const N = Number(await board.locator('.board-preset-ratio').getAttribute('data-darts'));
  return run({ view, N }, { seed, station: 'darts' });
}

for (const width of [1440, 390]) {
  for (const view of [0, 1]) {
    test(`view ${view} at ${width}px: every drawn dart is a classified point and m/n matches the readout`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(url(view, 3));
      const board = await stoppedBoard(page);
      const out = await kernelFor(board, view);
      await expect(board).toHaveAttribute('data-preset', view === 0 ? 'sine' : 'disc');
      const hits = out.board.hits.filter(Boolean).length;
      // A hit is a dot, a miss a cross: shape as well as colour.
      await expect(board.locator('circle.board-dart[data-hit]')).toHaveCount(hits);
      await expect(board.locator('path.board-dart--miss')).toHaveCount(out.board.hits.length - hits);
      await expect(board.locator('.board-count')).toHaveAttribute('data-count', String(hits));
      await expect(board.locator('.board-latest')).toHaveCount(1);
      await expect(board.locator('.board-latest')).toHaveAttribute('data-outcome', out.board.hits.at(-1) ? 'hit' : 'miss');
      // The outcome is written as words too.
      await expect(board.locator('.board-preset-key')).toContainText('hit');
      await expect(board.locator('.board-preset-key')).toContainText('miss');
      await expect(board.locator('.outcome-icon')).toHaveAttribute('aria-label', `Last dart of this draw: ${out.board.hits.at(-1) ? 'hit' : 'miss'}`);
      const ratio = board.locator('.board-preset-ratio');
      await expect(ratio).toHaveAttribute('data-hits', String(out.board.m));
      const share = out.board.m / out.board.n;
      await expect(ratio).toContainText(`${out.board.m} of all ${out.board.n} darts hit`);
      await expect(ratio).toContainText(`= ${fmt(share)}`);
      const readouts = page.getByTestId('station-dock').getByRole('table', { name: 'Readouts' });
      await expect(readouts.locator('tbody tr').first().locator('td').first()).toHaveText(fmt(share));
      if (view === 1) {
        // The quarter disc: 4 × m/n on the board is the π estimate of the readout.
        await expect(board.locator('.board-preset-pi')).toContainText(`4 × m/n = ${fmt(4 * share)}`);
        await expect(readouts.locator('tbody tr').nth(2).locator('td').first()).toHaveText(fmt(4 * share));
      } else {
        await expect(board.locator('.board-preset-pi')).toHaveCount(0);
      }
      // Reduced motion: the final state at once.
      await expect(board).toHaveAttribute('data-reduced', 'true');
      expect(await board.locator('.board-dart').first().evaluate((n) => getComputedStyle(n).animationName)).toBe('none');
      // Fits a phone.
      const box = await board.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  }
}

test('a replayed or paused draw shows the same darts, and the readouts are those of the kernel', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const seen = [];
  for (let i = 0; i < 2; i++) {
    await page.goto('about:blank');
    await page.goto(url(1, 7));
    const board = await stoppedBoard(page);
    const out = await kernelFor(board, 1);
    const marks = await board.locator('.board-dart').evaluateAll((ns) => ns.map((n) => n.getAttribute('cx') ?? n.getAttribute('d')).join('|'));
    const text = await board.locator('.board-preset-ratio').innerText();
    await expect(board.locator('.board-preset-ratio')).toHaveAttribute('data-hits', String(out.board.m));
    // Paused, the same outcome stays on screen.
    await page.waitForTimeout(1500);
    expect(await board.locator('.board-preset-ratio').innerText()).toBe(text);
    seen.push({ seed: await board.locator('.outcome-icon').getAttribute('data-draw'), marks, text });
  }
  if (seen[0].seed === seen[1].seed) expect(seen[1]).toEqual(seen[0]);
});

test('keyboard: the station controls stay reachable and the next draw redraws the board from the kernel', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url(0, 5));
  const board = await stoppedBoard(page);
  const dock = page.getByTestId('station-dock');
  const play = dock.getByRole('button', { name: 'Play the experiment' });
  const next = dock.getByRole('button', { name: 'Next draw' }).first();
  const found = new Set();
  for (let n = 0; n < 150 && found.size < 2; n++) {
    await page.keyboard.press('Tab');
    if (await play.evaluate((el) => el === document.activeElement)) found.add('play');
    if (await next.evaluate((el) => el === document.activeElement)) found.add('next');
  }
  expect(found.size).toBe(2);
  const before = await board.locator('.outcome-icon').getAttribute('data-draw');
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(board.locator('.outcome-icon')).not.toHaveAttribute('data-draw', before);
  const out = await kernelFor(board, 0);
  await expect(board.locator('.board-preset-ratio')).toHaveAttribute('data-hits', String(out.board.m));
  await expect(board.locator('circle.board-dart[data-hit]')).toHaveCount(out.board.hits.filter(Boolean).length);
});

test('pausing cancels the landing animation, and closing the station removes the board', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(url(1, 9));
  const board = await stoppedBoard(page);
  await expect(board).toHaveAttribute('data-still', 'true');
  expect(await board.locator('.board-dart').last().evaluate((n) => getComputedStyle(n).animationName)).toBe('none');
  const out = await kernelFor(board, 1);
  await expect(board.locator('.board-preset-ratio')).toHaveAttribute('data-hits', String(out.board.m));
  await page.keyboard.press('Escape');
  await expect(board).toHaveCount(0);
});
