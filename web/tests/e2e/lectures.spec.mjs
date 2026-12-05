import { expect, test } from '@playwright/test';

// The seed, pace, time machine and snapshots sit in a closed "Reproducibility & tools" fold. Set open directly: a click
// would leave focus on the <summary>, and the autoplay keys ignore a focused summary.
async function openTools(dock) {
  const fold = dock.locator('details.instrument-disclosure').filter({ hasText: /Reproducibility & tools|Воспроизводимость и инструменты/ });
  // Retry: a station that is still being swapped in can mount a fresh, closed fold right after the first open.
  await expect(async () => {
    await fold.evaluate((d) => { d.open = true; });
    await expect(fold.locator('.instrument-disclosure-body')).toBeVisible({ timeout: 1000 });
  }).toPass();
}

// #50: interactive lectures inside the scene — drawer, step player, experiment links, presenter mode, portraits.
const fits = (page) => page.evaluate(() => document.scrollingElement.scrollHeight <= window.innerHeight);

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('"Lectures" in the header opens a quiet drawer with the 12 lectures inside the scene', async ({ page }) => {
  await page.goto('/#orbit/probability');
  await page.getByRole('link', { name: 'Lectures' }).click();
  await expect(page).toHaveURL(/#lectures$/);
  const drawer = page.getByTestId('drawer-lectures');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('list', { name: 'Lectures' }).getByRole('listitem')).toHaveCount(12);
  await expect(page.getByRole('navigation', { name: 'Lecture orbits' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Earth point cloud/ })).toBeVisible();
  expect(await fits(page)).toBe(true);
  await drawer.getByRole('link', { name: /L03/ }).click();
  await expect(page).toHaveURL(/#lecture\/3\/1$/);
  await expect(page.getByTestId('lecture-player')).toBeVisible();
});

test('a lecture shows one step at a time; arrows and buttons move between steps and the hash follows', async ({ page }) => {
  await page.goto('/#lecture/3/1');
  const player = page.getByTestId('lecture-player');
  await expect(player.getByRole('heading', { level: 3 })).toHaveText('Bernoulli formula');
  // Formulas are typeset (KaTeX), with the TeX source kept in MathML for screen readers.
  const formula = player.getByTestId('lecture-formula');
  await expect(formula.locator('.katex-display')).toHaveCount(2);
  await expect(formula.locator('.katex-html .mfrac, .katex-html .msupsub').first()).toBeVisible();
  await expect(formula.locator('annotation').first()).toHaveText(/P_n\(k\) = C_n\^k/);
  const example = player.getByRole('region', { name: 'Worked example' });
  await expect(example).toContainText('0.2461');
  await expect(example.locator('annotation').filter({ hasText: 'C_{10}^5' })).toHaveCount(1);
  await expect(page.getByTestId('step-counter')).toHaveText('Step 1 / 12');
  expect(await fits(page)).toBe(true);

  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#lecture\/3\/2$/);
  await expect(player.getByRole('heading', { level: 3 })).toHaveText('Each term vanishes, the sum stays 1');
  await player.getByRole('button', { name: 'Next step' }).click();
  await expect(page).toHaveURL(/#lecture\/3\/3$/);
  await page.keyboard.press('End');
  await expect(page).toHaveURL(/#lecture\/3\/12$/);
  await expect(player.getByRole('button', { name: 'Next step' })).toBeDisabled();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('step-counter')).toHaveText('Step 11 / 12');

  // The hash alone reopens the step; an out-of-range step lands on the last one.
  await page.goto('/#lecture/3/2');
  await expect(page.getByTestId('step-counter')).toHaveText('Step 2 / 12');
  await page.goto('/#lecture/3/99');
  await expect(page).toHaveURL(/#lecture\/3\/12$/);
  await page.goto('/#lecture/3/abc');
  await expect(page).toHaveURL(/#lecture\/3\/1$/);
  await page.goto('/#lecture/3');
  await expect(page).toHaveURL(/#lecture\/3\/1$/);
});

test('"Open experiment" opens the station with the step\'s seed and parameters; "Back to lecture" returns to the step', async ({ page }) => {
  await page.goto('/#lecture/5/3');
  await page.getByRole('link', { name: /Open experiment/ }).click();
  await expect(page).toHaveURL(/#station\/distribution\?seed=506&dist=2&n=1024&scale=1&lecture=5&step=3$/);
  const dock = page.getByTestId('station-dock');
  // The Explorer is a kernel station since #91: the step's old `dist` and `scale` read as its law and parameters.
  await expect(dock.getByRole('radio', { name: 'exponential' })).toHaveAttribute('aria-checked', 'true');
  await expect(dock.locator('#station-seed')).toHaveValue('506');
  await expect(dock.locator('#p-n')).toHaveValue('1024');
  await dock.getByRole('link', { name: 'Back to lecture 5, step 3' }).click();
  await expect(page).toHaveURL(/#lecture\/5\/3$/);
  await expect(page.getByTestId('step-counter')).toHaveText('Step 3 / 5');

  // Escape from a station opened by a lecture also goes back to that step.
  await page.goto('/#lecture/7/2');
  await page.getByRole('link', { name: /Watch the running mean/ }).click();
  await expect(page).toHaveURL(/#station\/convergence\?seed=707&dist=1&n=2048&scale=1&lecture=7&step=2$/);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#lecture\/7\/2$/);
});

test('a kernel station opened from a lecture keeps the seed, and a rerun keeps the way back', async ({ page }) => {
  await page.goto('/#lecture/1/7');
  await page.getByRole('link', { name: /Open the Urn station/ }).click();
  await expect(page).toHaveURL(/#station\/urn\?seed=101&.*lecture=1&step=7$/);
  const urn = page.getByTestId('station-dock');
  await expect(urn.getByRole('link', { name: 'Back to lecture 1, step 7' })).toBeVisible();
  const count = urn.getByRole('row', { name: /Number of samples/ });
  await expect(count.getByRole('cell').nth(1)).toHaveText('6 samples');

  // A rerun with a new seed rewrites the hash and keeps the reference to the step.
  await page.goto('/#station/contract-fixture?seed=7&n=2000&lecture=2&step=1');
  const dock = page.getByTestId('station-dock');
  await expect(dock.getByRole('link', { name: 'Back to lecture 2, step 1' })).toBeVisible();
  await openTools(dock);
  await dock.getByLabel('Random seed').fill('11');
  await expect(page).toHaveURL(/seed=11.*&lecture=2&step=1$/);
  await dock.getByRole('link', { name: 'Back to lecture 2, step 1' }).click();
  await expect(page).toHaveURL(/#lecture\/2\/1$/);
});

test('presenter mode enlarges type, reduces the scene chrome and keeps the counter and keys visible', async ({ page }) => {
  await page.goto('/#lecture/1/16');
  const idea = page.locator('.lecture-idea');
  const normal = await idea.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  await page.keyboard.press('p');
  await expect(page).toHaveURL(/#lecture\/1\/16\?present=1$/);
  await expect(page.locator('html')).toHaveAttribute('data-present', '');
  const large = await idea.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(large).toBeGreaterThanOrEqual(20);
  expect(large).toBeGreaterThan(normal);
  await expect(page.getByRole('navigation', { name: 'Lecture orbits' })).toBeHidden();
  await expect(page.getByRole('img', { name: /Earth point cloud/ })).toBeHidden();
  await expect(page.getByTestId('step-counter')).toBeVisible();
  await expect(page.locator('.lecture-keys')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Presenter' })).toHaveAttribute('aria-pressed', 'true');
  expect(await fits(page)).toBe(true);

  // Steps keep presenter mode, and so does a trip to a station and back.
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#lecture\/1\/17\?present=1$/);
  await page.getByRole('link', { name: /Throw the three chord schemes/ }).click();
  await expect(page).toHaveURL(/lecture=1&step=17&present=1$/);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#lecture\/1\/17\?present=1$/);
  // The address changes a frame before the lecture dock mounts; wait for it before the next key.
  await expect(page.getByTestId('step-counter')).toHaveText(/Step 17 \//);

  await page.keyboard.press('p');
  await expect(page).toHaveURL(/#lecture\/1\/17$/);
  await expect(page.locator('html')).not.toHaveAttribute('data-present', '');
  await expect(page.getByRole('navigation', { name: 'Lecture orbits' })).toBeVisible();
});

test('a scientist is an archive plate: a real portrait in a fixed 4:5 slot, with name, years, contribution and source', async ({ page }) => {
  await page.goto('/#lecture/2/6');
  const bayes = page.locator('.archive-portrait[data-slug="bayes"]');
  await expect(bayes).toHaveAttribute('data-state', 'still'); // the file's beforeEach reduces motion: no reveal
  await expect(bayes.getByRole('img', { name: 'Engraving of Thomas Bayes' })).toBeVisible();
  await expect(bayes).toContainText('1701–1761');
  await expect(bayes.locator('.ap-code')).toHaveText(/SL·A 10 \/ 19··\s*Engraving/);
  const source = bayes.locator('a.ap-source');
  await expect(source).toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:Thomas_Bayes.gif');
  await expect(source).toContainText('Public domain');
  const photo = bayes.locator('img.ap-photo');
  expect(await photo.evaluate((img) => img.complete && img.naturalWidth)).toBe(480);

  // Three scientists on one step stand side by side, each in the same 4:5 slot.
  await page.goto('/#lecture/3/6');
  const plates = page.locator('.lecture-portraits .ap-plate');
  await expect(plates).toHaveCount(3);
  const boxes = await plates.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  for (const b of boxes) expect(Math.abs(b.height / b.width - 1.25)).toBeLessThan(0.01);
  expect(new Set(boxes.map((b) => Math.round(b.top))).size).toBe(1);
  await expect(page.locator('.lecture-archive-head')).toHaveText(/3 records/);
});

test('the plate keeps its size while the image loads, and a missing image is a labelled empty record', async ({ page }) => {
  let release;
  const gate = new Promise((r) => (release = r));
  await page.route('**/portraits/bayes.webp', async (r) => {
    await gate;
    await r.continue();
  });
  await page.goto('/?fresh=1#lecture/2/6');
  const bayes = page.locator('.archive-portrait[data-slug="bayes"]');
  await expect(bayes).toHaveAttribute('data-state', 'loading');
  await expect(bayes.locator('.ap-code')).toHaveText(/retrieving/);
  const before = await bayes.boundingBox();
  release();
  await expect(bayes).toHaveAttribute('data-state', 'still');
  const after = await bayes.boundingBox();
  expect([after.width, after.height]).toEqual([before.width, before.height]);

  // A file that fails to load falls back to the empty record instead of a broken image.
  await page.route('**/portraits/laplace.webp', (r) => r.fulfill({ status: 404, body: 'Not found' }));
  await page.goto('/?again=1#lecture/3/7');
  await expect(page.locator('.archive-portrait[data-slug="laplace"]')).toHaveAttribute('data-state', 'missing');
  await expect(page.locator('.archive-portrait[data-slug="laplace"]')).toContainText('no image in open archives');
  await expect(page.locator('.archive-portrait[data-slug="laplace"]')).toContainText('Pierre-Simon Laplace');
});

test('lectures load no network fonts or other external resources', async ({ page }) => {
  const external = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1') && !r.url().startsWith('data:')) external.push(r.url());
  });
  for (let n = 1; n <= 12; n++) {
    await page.goto(`/#lecture/${n}/1`);
    await expect(page.getByTestId('lecture-player')).toBeVisible();
    expect(await fits(page), `lecture ${n}`).toBe(true);
  }
  expect(external).toEqual([]);
});

test('a plate develops once: dithered slices, a scan line, then the still portrait; reduced motion skips it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' }); // the file's beforeEach reduces motion
  await page.goto('/#lecture/3/6');
  const gauss = page.locator('.archive-portrait[data-slug="gauss"]');
  await expect(gauss).toHaveAttribute('data-state', 'reveal');
  await expect(gauss.locator('.ap-develop i')).toHaveCount(9);
  await expect(gauss.locator('.ap-scan')).toHaveCount(1);
  // Then it settles: no slices, no scan line, nothing animating forever.
  await expect(gauss).toHaveAttribute('data-state', 'still', { timeout: 5000 });
  await expect(gauss.locator('.ap-develop, .ap-scan')).toHaveCount(0);
  await page.waitForTimeout(800); // the caption's sequence ends
  const running = await gauss.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length);
  expect(running).toBe(0);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?again=1#lecture/3/6');
  await expect(page.locator('.archive-portrait[data-slug="gauss"]')).toHaveAttribute('data-state', 'still');
  await expect(page.locator('.archive-portrait[data-slug="gauss"] .ap-develop')).toHaveCount(0);
});
