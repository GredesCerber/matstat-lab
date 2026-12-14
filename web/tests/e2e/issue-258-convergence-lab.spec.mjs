import { expect, test } from '@playwright/test';

// #258: the Convergence Laboratory. One model drives two panels: the LLN panel ("where does one mean go") and the
// CLT panel ("what shape do many means have"). Reduced motion opens a run at its end, so the specs need no clock.

test('AC1: each panel asks its own question and every normal curve or band is labelled as an approximation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/convergence-lab');
  const dock = page.getByTestId('station-dock');
  await expect(dock.getByRole('heading', { name: 'Convergence Laboratory', exact: true })).toBeVisible();
  const lab = dock.locator('.convergence-lab');
  await expect(lab).toHaveAttribute('data-state', 'done');

  const lln = dock.getByTestId('lln-panel');
  const clt = dock.getByTestId('clt-panel');
  await expect(lln.getByTestId('lln-question')).toContainText('Where does one mean go?');
  await expect(clt.getByTestId('clt-question')).toContainText('What shape do many means have?');
  // The questions are the panels' captions, and they differ.
  await expect(lln.locator('figcaption')).toHaveCount(1);
  await expect(clt.locator('figcaption')).toHaveCount(1);

  // Every drawn approximation (the LLN band, the two normal curves) has a legend key that calls it one.
  const drawn = dock.locator('svg [data-approximation]');
  await expect(drawn).toHaveCount(3);
  for (const el of await drawn.all()) await expect(el.locator('title')).toHaveText(/approximation/i);
  const keys = dock.locator('.cl-legend [data-approximation]');
  await expect(keys).toHaveCount(3);
  for (const key of await keys.all()) await expect(key).toContainText(/approximation/i);
  await expect(lln.locator('.cl-legend [data-approximation]')).toHaveCount(1);
  await expect(clt.locator('.cl-legend [data-approximation]')).toHaveCount(2);
  // Both runs drew their histograms.
  await expect(clt.locator('.cl-hist--n1 rect').first()).toBeVisible();
  await expect(clt.locator('.cl-hist--n2 rect').first()).toBeVisible();
});

test('AC2: the preset "four times more data" shows the observed ratio of spreads next to the theoretical 2', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/convergence-lab');
  const dock = page.getByTestId('station-dock');
  await dock.getByText('Preset scenarios').click();
  await dock.getByRole('button', { name: 'Four times more data' }).click();
  await expect(page).toHaveURL(/scenario=four-times-more-data/);
  await expect(page).toHaveURL(/law=1/); // Uniform
  await expect(page).toHaveURL(/n1=25/);
  await expect(page).toHaveURL(/n2=100/);
  await expect(dock.getByLabel('Sample size n₁', { exact: true })).toHaveValue('25');
  await expect(dock.getByLabel('Sample size n₂', { exact: true })).toHaveValue('100');
  await expect(dock.getByRole('radio', { name: 'U(0, 1)', exact: true })).toHaveAttribute('aria-checked', 'true');

  // When both runs end, the ratio row has an observed value beside the theoretical 2.
  await expect(dock.locator('.convergence-lab')).toHaveAttribute('data-state', 'done');
  const row = dock.getByTestId('spread-ratio');
  await expect(row).toHaveAttribute('data-ended', 'true');
  await expect(row.getByTestId('spread-ratio-theory')).toHaveText('2');
  const observed = Number(await row.getByTestId('spread-ratio-observed').textContent());
  expect(observed).toBeGreaterThan(1.8);
  expect(observed).toBeLessThan(2.2);
  await expect(dock.getByTestId('preset-after')).toContainText('√(100/25) = 2');

  // The address keeps the preset: a reload shows the same ratio.
  const before = await row.getByTestId('spread-ratio-observed').textContent();
  await page.reload();
  await expect(page.getByTestId('station-dock').getByTestId('spread-ratio-observed')).toHaveText(before);
});

test('AC2: the ratio waits for both runs, then appears while the lab plays', async ({ page }) => {
  await page.goto('/#station/convergence-lab?scenario=four-times-more-data');
  const dock = page.getByTestId('station-dock');
  const row = dock.getByTestId('spread-ratio');
  await expect(row.getByTestId('spread-ratio-theory')).toHaveText('2');
  await expect(dock.locator('.convergence-lab')).toHaveAttribute('data-state', 'done', { timeout: 30_000 });
  await expect(row.getByTestId('spread-ratio-observed')).toHaveText(/^\d\.\d{3}$/);
});

test('AC3: hovering or focusing an LLN path highlights the whole path and reads its final mean', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/convergence-lab?seed=11&law=1&n1=25&n2=100&R=1000&M=6');
  const dock = page.getByTestId('station-dock');
  const lln = dock.getByTestId('lln-panel');
  const paths = lln.locator('g.cl-path');
  await expect(paths).toHaveCount(6);
  const readout = lln.getByTestId('lln-path-readout');
  await expect(readout).not.toHaveAttribute('data-path');

  // Hover (a pointer entering the path; a thin curve has no stable point to aim a real mouse at): the path is lit,
  // the others dim, and the whole path is drawn again on top.
  await paths.nth(2).locator('.cl-path-hit').dispatchEvent('pointerover', { pointerType: 'mouse' });
  await expect(paths.nth(2)).toHaveAttribute('data-lit', 'true');
  await expect(lln.locator('svg.cl-svg')).toHaveAttribute('data-lit', 'true');
  const lit = lln.locator('.cl-path-lit');
  await expect(lit).toHaveCount(1);
  expect(await lit.getAttribute('d')).toBe(await paths.nth(2).locator('.cl-path-line').getAttribute('d'));
  await expect(readout).toHaveAttribute('data-path', '3');
  await expect(readout).toContainText(/Path 3: final mean \d\.\d{4} at k = 100/);

  // Keyboard: Tab reaches the paths, the arrows move between them, each focus reads that path's final mean.
  await paths.nth(2).locator('.cl-path-hit').dispatchEvent('pointerout', { pointerType: 'mouse' });
  await expect(lit).toHaveCount(0);
  await expect(readout).not.toHaveAttribute('data-path');
  await paths.first().focus();
  await expect(readout).toContainText(/Path 1: final mean \d\.\d{4} at k = 100/);
  await expect(paths.first()).toHaveAttribute('aria-label', /Path 1: final mean/);
  await page.keyboard.press('ArrowRight');
  await expect(paths.nth(1)).toBeFocused();
  await expect(paths.nth(1)).toHaveAttribute('data-lit', 'true');
  await expect(readout).toContainText(/Path 2: final mean/);
  // The path is also one of the means of each CLT run: it is marked under the histograms.
  await expect(dock.getByTestId('clt-panel').locator('.cl-mark')).toHaveCount(2);
  // Only one path is a tab stop.
  expect(await paths.evaluateAll((els) => els.filter((e) => e.getAttribute('tabindex') === '0').length)).toBe(1);
});

test('the lab is on orbit III, speaks Russian by default and fits the screen', async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/#orbit/limits');
  const card = page.locator('.orbital-nodes a[data-station-id="convergence-lab"]');
  await expect(card).toBeVisible();
  await card.click();
  const dock = page.getByTestId('station-dock');
  await expect(dock.getByRole('heading', { name: 'Лаборатория сходимости', exact: true })).toBeVisible();
  await expect(dock.getByTestId('lln-question')).toContainText('Куда идёт одно среднее?');
  await expect(dock.getByTestId('clt-question')).toContainText('Какую форму имеют многие средние?');
  for (const key of await dock.locator('.cl-legend [data-approximation]').all()) await expect(key).toContainText(/риближение/);
  await expect(dock.getByRole('table', { name: 'Показания' })).toBeVisible();
  const english = await page.evaluate(() => {
    const skip = '.katex, code, pre, kbd, [translate="no"], script, style, .sr-only';
    const words = new Set();
    const walker = document.createTreeWalker(document.querySelector('[data-testid="station-dock"]'), NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode())
      if (!n.parentElement?.closest(skip)) for (const w of n.textContent.match(/[A-Za-z]{3,}/g) ?? []) words.add(w);
    // The same allowances as i18n.spec.mjs: orbit numerals and names that stay in Latin letters.
    return [...words].filter((w) => !/^[IVX]+$/.test(w) && !['STATUM', 'LAB', 'ASCII', 'CSV', 'Esc', 'Enter', 'Shift', 'Tab'].includes(w));
  });
  expect(english).toEqual([]);
  expect(await page.evaluate(() => document.scrollingElement.scrollHeight <= window.innerHeight)).toBe(true);
  await context.close();
});

test('#271: projector keys — ↑ ↓ move n₂ on the 1-2-5 scale only with focus in the lab, R regrows, ? lists the keys', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/convergence-lab?seed=11&law=1&n1=25&n2=100&R=1000&M=6');
  const dock = page.getByTestId('station-dock');
  const lab = dock.locator('.convergence-lab');
  await expect(lab).toHaveAttribute('data-state', 'done');
  const n1 = dock.getByLabel('Sample size n₁', { exact: true });
  const n2 = dock.getByLabel('Sample size n₂', { exact: true });

  // Focus outside the lab: the arrows leave the model alone.
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
  await page.keyboard.press('ArrowUp');
  await expect(n2).toHaveValue('100');

  // Focus on a lab button: ↑ and ↓ move n₂ one step on 1, 2, 5, 10, 20, 50, 100, 200, 400; n₁ stays.
  const play = lab.getByRole('button', { name: 'Play the experiment' });
  await play.focus();
  await page.keyboard.press('ArrowUp');
  await expect(n2).toHaveValue('200');
  await expect(page).toHaveURL(/n2=200/);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(n2).toHaveValue('50');
  await expect(n1).toHaveValue('25');

  // A slider and the LLN paths keep their own arrows.
  await n1.focus();
  await page.keyboard.press('ArrowUp');
  await expect(n1).toHaveValue('26');
  await expect(n2).toHaveValue('50');
  const paths = dock.getByTestId('lln-panel').locator('g.cl-path');
  await paths.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(paths.nth(1)).toBeFocused();
  await expect(n2).toHaveValue('50');

  // Keys typed into the seed field type there and do not control the lab.
  const seed = dock.getByLabel('Random seed', { exact: true });
  await seed.focus();
  await page.keyboard.press('?');
  await page.keyboard.press('r');
  await expect(dock.getByTestId('lab-keys')).toHaveCount(0);
  await expect(lab).toHaveAttribute('data-state', 'done');

  // R grows both panels again from the start.
  await play.focus();
  await page.keyboard.press('r');
  await expect(lab).toHaveAttribute('data-state', 'running');
  await expect(lab).toHaveAttribute('data-state', 'done', { timeout: 30_000 });

  // ? opens the list of keys (no B: the lab keeps no saved runs); Escape closes it and focus goes back.
  await play.focus();
  await page.keyboard.press('?');
  const keys = dock.getByTestId('lab-keys');
  await expect(keys).toBeVisible();
  for (const k of ['Space', 'N', '↑', '↓', 'R', '?', 'Esc']) await expect(keys.locator('kbd', { hasText: k }).first()).toBeVisible();
  await expect(keys.locator('kbd', { hasText: /^B$/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(keys).toHaveCount(0);
  await expect(play).toBeFocused();
  await expect(dock).toBeVisible();
});
