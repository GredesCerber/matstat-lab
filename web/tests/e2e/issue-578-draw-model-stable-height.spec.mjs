import { expect, test } from '@playwright/test';

// #578: a draw model that reveals its rows one by one keeps the height of the finished model, so the charts below it
// do not jump on every step or on every new draw; the rows not shown yet are reserved but hidden from sight and from
// assistive technology; the model caption is not covered by the station header.
const MODELS = '[data-testid="sample-draws"], [data-testid="paired-values"]';

/** Records the model's height and the top of the element right below it at every change of its step. */
const recordSteps = (page) => page.addInitScript((selector) => {
  window.__dm = [];
  const take = () => {
    const el = document.querySelector(selector);
    const below = el?.nextElementSibling;
    const dock = document.querySelector('[data-testid="station-dock"]');
    if (!el) return;
    // #583 moved the models to the end of the output: with nothing below, only the model's own height can be checked (what sits above it may legitimately change)
    window.__dm.push({ skipped: el.getAttribute('data-skipped') === 'true', step: Number(el.getAttribute('data-step')), total: Number(el.getAttribute('data-total')), height: el.getBoundingClientRect().height,
      below: below ? below.getBoundingClientRect().top : null, top: el.getBoundingClientRect().top, seed: document.querySelector('#station-seed')?.value ?? null, scroll: window.scrollY, dockTop: dock?.getBoundingClientRect().top ?? 0, dockScroll: dock?.scrollTop ?? 0 });
  };
  new MutationObserver(take).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-step'] });
}, MODELS);

const stations = [
  ['distribution explorer, bins', '/#station/distribution?seed=7&law=0&n=500', 'sample-draws'],
  ['distribution explorer, cells', '/#station/distribution?seed=7&law=3&n=500', 'sample-draws'],
  ['distribution function', '/#station/cdf?seed=5&source=1&x=0.4&n=600', 'sample-draws'],
  ['moments', '/#station/moments?seed=3&law=0', 'sample-draws'],
  ['transform', '/#station/transform?seed=7&phi=0&alpha=2&b=1', 'paired-values'],
  ['scatter pairs', '/#station/scatter?seed=7&mode=0', 'paired-values'],
  ['scatter lottery', '/#station/scatter?seed=7&mode=2&players=12', 'paired-values'],
];

for (const width of [1440, 390]) {
  for (const [name, url, id] of stations) {
    test(`${name}: the height is the same at every step and across new draws (${width}px)`, async ({ page }) => {
      test.setTimeout(170_000); // a loaded machine may need a while before the page paces a run step by step
      await page.setViewportSize({ width, height: width > 600 ? 900 : 844 });
      await recordSteps(page);
      // #579: while the page is slow (a dev server still compiling, a loaded machine) a draw jumps to its last step
      // and the model says so with data-skipped; that run shows no intermediate steps by design, only its height
      // is checked. A run the page paced step by step must show them, and at least one such run has to exist: keep
      // watching the autoplay until a complete run is not skipped, and fail if none appears in time.
      await page.goto(url);
      await expect(page.getByTestId('station-dock').getByTestId(id)).toBeVisible();
      const pacedRun = (dm) => {
        const runs = [];
        for (const s of dm) {
          if (s.step === 0 || !runs.length) runs.push([]);
          runs[runs.length - 1].push(s);
        }
        return runs.find((run) => run.some((s) => s.step === 0) && run.some((s) => s.step === s.total && s.total > 0) && !run.some((s) => s.skipped)) ?? null;
      };
      let paced = null, samples = [];
      try {
        // The first run to reach its last step, a second draw (a new seed), and one run the page paced step by step.
        await page.waitForFunction((src) => {
          const pacedRun = new Function(`return (${src})`)();
          return new Set(window.__dm.map((s) => s.seed)).size >= 2 && pacedRun(window.__dm) !== null;
        }, pacedRun.toString(), { timeout: 120000 });
      } catch {
        // reported below with what was seen
      }
      samples = await page.evaluate(() => window.__dm);
      paced = pacedRun(samples);
      expect(paced, `no complete run was paced step by step (every one was skipped); runs seen: ${samples.map((s) => s.step + (s.skipped ? 's' : '')).join(',')}`).not.toBeNull();
      const runs = [];
      for (const s of samples) {
        if (s.step === 0 || !runs.length) runs.push([]);
        runs[runs.length - 1].push(s);
      }
      const pacedSteps = new Set(paced.map((s) => s.step));
      expect(pacedSteps.size, `steps seen in a paced run: ${[...pacedSteps].join(',')}`).toBeGreaterThan(2);
      const total = samples[0].total;
      const steps = new Set(samples.map((s) => s.step));
      expect(steps.has(0) && steps.has(total), `steps seen: ${[...steps].join(',')}`).toBe(true);
      let compared = 0;
      for (const run of runs) {
        if (!run.some((s) => s.step === 0) || !run.some((s) => s.step === s.total)) continue;
        compared++;
        const skipped = run.some((s) => s.skipped);
        if (!skipped) {
          const seen = new Set(run.map((s) => s.step));
          expect(seen.size, `steps seen in a paced run: ${[...seen].join(',')}`).toBeGreaterThan(2);
        }
        for (const s of run) {
          expect(Math.abs(s.height - run[0].height), `height at step ${s.step}`).toBeLessThanOrEqual(1);
          if (s.below !== null && s.scroll === run[0].scroll) expect(Math.abs((s.below - s.dockTop + s.dockScroll) - (run[0].below - run[0].dockTop + run[0].dockScroll)), `top below at step ${s.step}`).toBeLessThanOrEqual(1);
        }
      }
      expect(compared, 'complete runs compared').toBeGreaterThan(0);
    });
  }
}

test('reserved rows are hidden from sight and from assistive technology; revealed rows read as before', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#station/distribution?seed=7&law=0&n=500');
  const model = page.getByTestId('station-dock').getByTestId('sample-draws');
  await expect(model).toBeVisible();
  const ghost = model.locator('.dm-ghost').first();
  await expect(ghost).toHaveAttribute('aria-hidden', 'true');
  await expect(ghost).toHaveCSS('visibility', 'hidden');
  expect(await ghost.evaluate((el) => el.hasAttribute('inert') || el.inert)).toBe(true);
  // Nothing in the accessibility tree comes from the reserved copy.
  await expect(model.getByRole('listitem')).toHaveCount(await model.locator('.dm-list li').count());
  await expect(model.locator('.dm-ghost [data-testid], .dm-ghost [data-draw]')).toHaveCount(0);
});

test('reduced motion shows the final state at once with the same height as the reserved space', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/distribution?seed=7&law=0&n=500');
  const model = page.getByTestId('station-dock').getByTestId('sample-draws');
  await expect(model).toHaveAttribute('data-step', '12');
  await expect(model).toHaveAttribute('data-reduced', 'true');
  await expect(model.locator('.dm-list li')).toHaveCount(12);
  const live = (await model.locator('.dm-list').boundingBox()).height, reserved = (await model.locator('.dm-ghost-list').boundingBox()).height;
  expect(Math.abs(live - reserved)).toBeLessThanOrEqual(1);
});

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`the model caption is fully visible, not under the station header (${width}x${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#station/distribution?seed=7&law=0&n=500');
    const dock = page.getByTestId('station-dock');
    const model = dock.getByTestId('sample-draws');
    await expect(model).toBeVisible();
    await model.scrollIntoViewIfNeeded();
    const caption = model.locator('.draw-model-head');
    const box = await caption.boundingBox();
    // The topmost element at the middle of the caption's first line is the caption itself, not a header over it.
    const covered = await caption.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + 8, r.top + 6);
      return !!hit && !el.contains(hit);
    });
    expect(covered, 'something covers the caption').toBe(false);
    expect(box.y).toBeGreaterThanOrEqual(0);
    const header = await dock.locator('header').first().boundingBox().catch(() => null);
    if (header) expect(box.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
  });
}
