import { expect, test } from '@playwright/test';
import { stations } from '../../src/app/stations/catalog.ts';
import { advance, advanceUntil, installClock, shown } from './frame-clock.mjs';
import { autoplayTicks } from './support/autoplay-draws.mjs';
import { sampleFrames } from './support/frame-sampler.mjs';
import { installLeakProbe, leftOver } from './support/leak-probe.mjs';
import { installRendererProbe } from './support/renderer-probe.mjs';
import { frameReport } from './support/renderer-report.mjs';

// #293: scientific motion stays explanatory and cheap.
// 1. The scene with an autoplaying station under CPU 4x for 10 s: median and p95 frame gaps and long tasks, against the
//    #94 budgets (tests/e2e/support/perf-budget.mjs, never weakened), with the renderer responsible for the slow
//    frames and long tasks (support/renderer-probe.mjs, support/renderer-report.mjs).
// 2. A hidden tab, a figure scrolled off screen and a stopped experiment stop their animation-frame chains and
//    intervals, and repeated open/close cycles come back to the baseline, counted by the #199 leak probe
//    (support/leak-probe.mjs).
// 3. Reduced motion: no station runs a loop, the readouts are the same as in full motion, a step responds at once.
// 4. A chart glide re-renders the chart, never the whole station, frame by frame; a draw step of the single-draw model
//    re-renders the model only (#579); legends, axis titles and number formatters are reused.
// Owner preference (#94): the Earth always turns and experiments autoplay, so the turning globe is part of every
// baseline below.

const station = 'distribution'; // the station of the #94 frame budget (see performance-budget.spec.mjs)
const dockOf = (page) => page.getByTestId('station-dock');
const readouts = (dock) => dock.getByRole('table', { name: /Readouts|Показания/ });
const observed = (dock) => readouts(dock).locator('tbody tr td:nth-child(2)');
const stopButton = (dock) => dock.getByRole('button', { name: 'Stop the experiment', exact: true });
const playButton = (dock) => dock.getByRole('button', { name: 'Play the experiment', exact: true });
const evidence = (testInfo, name, data) =>
  testInfo.attach(name, { body: JSON.stringify(data, null, 2), contentType: 'application/json' });
/** Moves the address without a reload, so the probes keep their state. */
const go = (page, hash) => page.evaluate((h) => { window.location.hash = h; }, hash);
const counts = (page) => page.evaluate(() => window.__leakProbe.measure());
/** An idle worker that is still open with its station (the kernel worker) is not a running loop. */
const loopsLeft = (now, base) => leftOver({ ...now, workers: base.workers, workerUrls: base.workerUrls }, base);
/** Hides or shows the page the way the app sees it (document.hidden and a visibilitychange event). */
const setHidden = (page, hidden) => page.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);
/** Endless animations (CSS or Web Animations) that are running now, by their target. */
const endlessAnimations = (page) => page.evaluate(() => document.getAnimations()
  .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity)
  .map((a) => {
    const target = a.effect?.target;
    const cls = target?.className?.baseVal ?? target?.className ?? '';
    return `${target?.tagName?.toLowerCase() ?? '?'}.${String(cls).trim().replace(/\s+/g, '.')} ${a.animationName ?? a.id ?? ''}`.trim();
  }));

/** Figures with a loop of their own: an interval (the trials machine) or an animation-frame chain. */
const figures = [
  { name: 'the trials machine', hash: '#station/bernoulli?seed=6&n=40&p=0.3&k=12&lo=8&hi=16', figure: 'section.trials-machine', loop: 'interval', source: 'trials-machine' },
  { name: 'the 3D surface', hash: '#station/bernoulli?seed=3&view=2&pf=0.3&N=24&approx=1', figure: 'svg.surface-svg', loop: 'raf' },
  { name: 'the cube', hash: '#station/darts?seed=3&view=4&dim=3&N=8000', figure: 'figure.board--cube', loop: 'raf' },
  { name: 'the phasor sweep', hash: '#station/charfn?seed=4&law=4&motion=1&t=1&n=2000', figure: 'section.phasor', loop: 'raf', sweep: true },
];

/** Opens a figure's station and waits until its figure and its loop are running. */
async function openFigure(page, fig) {
  await go(page, fig.hash);
  const dock = dockOf(page);
  await expect(dock, `${fig.name} did not open`).toBeVisible();
  await expect(dock.locator(fig.figure).first(), `${fig.name} is not shown`).toBeVisible({ timeout: 30_000 });
  if (fig.sweep) {
    await dock.getByRole('radio', { name: /sweeps by itself/ }).click();
    await expect(page.locator('section.phasor')).toHaveAttribute('data-sweep', 'true');
  }
  // A loop that is not the figure's own (a chart glide after a draw) would blur the counts: stop the experiment,
  // except for the trials machine, whose rows arrive with the draws.
  if (fig.loop === 'raf' && await stopButton(dock).count()) await stopButton(dock).click();
  await page.waitForTimeout(1200);
  return dock;
}

async function sceneAtRest(page, orbit = 'limits') {
  await go(page, `#orbit/${orbit}`);
  await expect(page.getByRole('img', { name: /Earth point cloud|облако точек/i })).toBeVisible();
  await expect(dockOf(page)).toHaveCount(0);
  await page.waitForTimeout(1500);
  return counts(page);
}

/** Ticks autoplay must make in the 10 s sample under CPU 4x. */
const MIN_TICKS = 2; // measured 3-4 on a quiet machine under CPU 4x with the 3 s hold cap

test.describe('#293 frame report', () => {
  test('#293 frame report: the scene and the Distribution Explorer under CPU 4x against the #94 budgets', async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    await page.addInitScript(installRendererProbe);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(`/#station/${station}?seed=94`);
    const dock = dockOf(page);
    await expect(readouts(dock)).toBeVisible();
    const autoplay = dock.locator('.autoplay[data-playing]').first();
    await expect(autoplay).toHaveAttribute('data-playing', 'true');
    expect(await page.evaluate(() => window.__rendererProbe.reactConnected()), 'the renderer probe reaches React').toBe(true);

    const cdp = await page.context().newCDPSession(page);
    let sample;
    let recorded;
    let ticksBefore = 0;
    let ticksMade = 0;
    try {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.waitForTimeout(1000); // warm-up under the throttle, never part of the sample
      await page.evaluate(() => window.__rendererProbe.start());
      ticksBefore = await autoplayTicks(page);
      sample = await sampleFrames(page, 10_000);
      ticksMade = (await autoplayTicks(page)) - ticksBefore;
      recorded = await page.evaluate(() => window.__rendererProbe.stop());
    } finally {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await cdp.detach();
    }
    const report = frameReport({ timestamps: sample.timestamps, longTasks: sample.longTasks, recorded });
    console.log(`#293 frame report (${station}, CPU 4x): ${report.summary}`);
    await evidence(testInfo, 'frame-report', {
      station, cpuRate: 4, elapsedMs: sample.elapsedMs, summary: report.summary,
      frames: report.frames, frameMedianMs: report.frameMedianMs, frameP95Ms: report.frameP95Ms, frameMaxMs: report.frameMaxMs,
      longTasks: report.longTasks, longestTaskMs: report.longestTaskMs, attributedLongTasks: report.attributedLongTasks,
      slowFrames: report.slowFrames, responsible: report.responsible, renderers: report.renderers.slice(0, 15),
      failures: report.failures.map((f) => f.message),
    });
    expect(sample.hidden, 'frame report: the page must stay visible while it is measured').toBe(false);
    expect(sample.elapsedMs, 'frame report: the sample must cover 10 s').toBeGreaterThanOrEqual(10_000);
    console.log(`#293 autoplay ticks (growth steps and draws) in the 10 s sample: ${ticksMade}`);
    expect(ticksMade, 'frame report: autoplay must keep ticking (a budget met by not drawing is no budget)').toBeGreaterThanOrEqual(MIN_TICKS);
    expect(report.renderers.length, 'frame report: the probe must attribute the work it saw').toBeGreaterThan(0);
    await expect(autoplay, 'frame report: the station must still autoplay').toHaveAttribute('data-playing', 'true');
    expect(report.failures.map((f) => f.message), report.message).toEqual([]);
  });
});

test.describe('#293 loops stop when nobody can see them', () => {
  test.describe.configure({ timeout: 240_000 });
  test.beforeEach(async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'the counts are read the way the #199 leak check reads them, in Chrome');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(installLeakProbe);
  });

  test('#293 a hidden tab stops every animation-frame chain and interval of the scene and of an open figure', async ({ page }) => {
    await page.goto('/#orbit/limits');
    const visibleBase = await sceneAtRest(page);
    expect(visibleBase.rafChains, 'the turning globe runs a loop while the scene is visible').toBeGreaterThan(0);
    await setHidden(page, true);
    let hiddenBase;
    await expect.poll(async () => (hiddenBase = await counts(page)).rafChains, { message: 'the hidden scene still runs a loop' }).toBe(0);
    await setHidden(page, false);
    for (const fig of figures) {
      await openFigure(page, fig);
      const shownCounts = await counts(page);
      expect(shownCounts.rafChains, `${fig.name}: something runs while it is visible`).toBeGreaterThan(0);
      await setHidden(page, true);
      let now;
      await expect.poll(async () => {
        now = await counts(page);
        return [now.rafChains, ...loopsLeft(now, hiddenBase)];
      }, { message: `${fig.name} keeps running in a hidden tab`, timeout: 15_000 }).toEqual([0]);
      await setHidden(page, false);
      await expect.poll(async () => (await counts(page)).rafChains, { message: `${fig.name} does not run again when the tab is back` }).toBeGreaterThan(0);
    }
  });

  test('#293 a figure scrolled off screen stops its own loop and starts it again when it is back', async ({ page }) => {
    await page.goto('/#orbit/limits');
    await sceneAtRest(page);
    for (const fig of figures) {
      const dock = await openFigure(page, fig);
      const el = dock.locator(fig.figure).first();
      const on = await counts(page);
      const ownInterval = (c) => c.intervalSources.some((s) => s.includes(fig.source));
      if (fig.loop === 'interval') expect(ownInterval(on), `${fig.name}: its interval runs while it is on screen`).toBe(true);
      await el.evaluate((node) => { node.style.transform = 'translateY(-6000px)'; });
      let off;
      if (fig.loop === 'interval') {
        await expect.poll(async () => ownInterval(off = await counts(page)), { message: `${fig.name} keeps its interval off screen` }).toBe(false);
      } else {
        await expect.poll(async () => (off = await counts(page)).rafChains, { message: `${fig.name} keeps its animation-frame loop off screen` })
          .toBeLessThan(on.rafChains);
      }
      expect(off.workers, `${fig.name}: off screen starts no worker`).toBeLessThanOrEqual(on.workers);
      await el.evaluate((node) => { node.style.transform = ''; });
      if (fig.loop === 'interval') {
        await expect.poll(async () => ownInterval(await counts(page)), { message: `${fig.name} does not run again on screen`, timeout: 15_000 }).toBe(true);
      } else {
        await expect.poll(async () => (await counts(page)).rafChains, { message: `${fig.name} does not run again on screen` }).toBe(on.rafChains);
      }
    }
  });

  test('#293 a stopped experiment leaves no interval and no glide running', async ({ page }) => {
    await page.goto('/#orbit/limits');
    const base = await sceneAtRest(page);
    // The trials machine shows the rows it has already received, then its interval stops until the next draw.
    const machine = figures[0];
    let dock = await openFigure(page, machine);
    await stopButton(dock).click();
    await expect(playButton(dock)).toHaveAttribute('aria-pressed', 'true');
    let now;
    await expect.poll(async () => (now = await counts(page)).intervalSources.some((s) => s.includes(machine.source)),
      { message: 'the trials machine keeps its interval after the experiment stopped', timeout: 30_000 }).toBe(false);
    // The Distribution Explorer: once its last glide has ended, only the globe behind the dock is left.
    await go(page, `#station/${station}?seed=94`);
    dock = dockOf(page);
    await expect(readouts(dock)).toBeVisible();
    await stopButton(dock).click();
    await expect(playButton(dock)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => {
      now = await counts(page);
      return [now.rafChains <= base.rafChains, ...loopsLeft(now, base)];
    }, { message: 'the stopped Distribution Explorer keeps a loop running', timeout: 15_000 }).toEqual([true]);
  });

  test('#293 three open/close cycles of the figures come back to the baseline every time', async ({ page }) => {
    await page.goto('/#orbit/limits');
    const base = await sceneAtRest(page);
    for (let round = 1; round <= 3; round += 1) {
      for (const fig of figures) {
        const dock = await openFigure(page, fig);
        await dock.locator('.scene-dock-close').click();
        await expect(dock).toHaveCount(0);
        let last = [];
        await expect.poll(async () => (last = leftOver(await counts(page), base)), {
          message: `round ${round}: ${fig.name} left something running after it closed`, timeout: 15_000, intervals: [250, 500, 1000],
        }).toEqual([]);
      }
    }
  });
});

test.describe('#293 reduced motion', () => {
  test.describe.configure({ timeout: 300_000 });

  test('#293 reduced motion: every station opens still, with no animation-frame loop, interval or endless animation', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'the counts are read the way the #199 leak check reads them, in Chrome');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(installLeakProbe);
    await page.goto('/#orbit/probability');
    const base = await sceneAtRest(page, 'probability');
    const offenders = [];
    if (base.rafChains) offenders.push(`the scene at rest: ${base.rafChains} animation-frame chain(s)`);
    const sceneLoops = await endlessAnimations(page);
    if (sceneLoops.length) offenders.push(`the scene at rest: endless animations ${sceneLoops.join(', ')}`);
    for (const s of stations.filter((x) => !x.hidden)) {
      await go(page, `#station/${s.id}`);
      const dock = dockOf(page);
      await expect(dock, `station ${s.id} did not open`).toBeVisible();
      // #258: the convergence laboratory ('lab') shows a readouts table, not a main value.
      if (s.kind === 'kernel' || s.kind === 'lab') await expect(readouts(dock).locator('tbody tr').first(), `station ${s.id} shows no readout`).toBeVisible({ timeout: 30_000 });
      else await expect(dock.locator('.method-value strong'), `station ${s.id} shows no main value`).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(800);
      const now = await counts(page);
      if (now.rafChains) offenders.push(`station ${s.id}: ${now.rafChains} animation-frame chain(s)`);
      const extra = loopsLeft(now, base).filter((line) => !/requestAnimationFrame/.test(line));
      if (extra.length) offenders.push(`station ${s.id}: ${extra.join('; ')}`);
      const endless = await endlessAnimations(page);
      if (endless.length) offenders.push(`station ${s.id}: endless animations ${endless.join(', ')}`);
    }
    expect(offenders, `under reduced motion these still move:\n${offenders.join('\n')}`).toEqual([]);
  });

  test('#293 reduced motion keeps the readouts of full motion, and Stop and a step respond at once', async ({ browser }) => {
    const query = 'law=2&n=512';
    // Full motion: let the experiment grow and run, then stop it; the address holds the draw on screen.
    const full = await browser.newContext({ reducedMotion: 'no-preference', viewport: { width: 1440, height: 900 } });
    const fullPage = await full.newPage();
    await fullPage.goto(`/#station/${station}?seed=17&${query}`);
    let dock = dockOf(fullPage);
    await expect(observed(dock).first()).toHaveText(/\d/);
    await expect(dock.locator('.autoplay[data-playing]').first()).toHaveAttribute('data-playing', 'true');
    await expect(dock.locator('.autoplay-progress'), 'the fresh sample finishes growing').toHaveCount(0, { timeout: 30_000 });
    const stopAt = Date.now();
    await stopButton(dock).click();
    await expect(dock.locator('.autoplay[data-playing]').first(), 'Stop responds at once').toHaveAttribute('data-playing', 'false', { timeout: 1000 });
    expect(Date.now() - stopAt).toBeLessThan(2000);
    const seedOf = (page) => new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('seed');
    let state;
    await expect.poll(async () => {
      const before = { hash: new URL(fullPage.url()).hash, seed: seedOf(fullPage), values: await observed(dock).allTextContents() };
      await fullPage.waitForTimeout(700);
      const after = { hash: new URL(fullPage.url()).hash, seed: seedOf(fullPage), values: await observed(dock).allTextContents() };
      state = after;
      return JSON.stringify(before) === JSON.stringify(after);
    }, { message: 'the stopped experiment settles' }).toBe(true);
    await full.close();

    // Reduced motion, the same draw: the same readouts, and the experiment opens stopped.
    const reduced = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
    const page = await reduced.newPage();
    await page.goto(`/${state.hash}`); // the very address of the stopped draw
    dock = dockOf(page);
    await expect(observed(dock).first()).toHaveText(/\d/);
    await expect(playButton(dock)).toHaveAttribute('aria-pressed', 'true');
    expect(await observed(dock).allTextContents(), 'reduced motion shows the readouts of full motion for the same draw').toEqual(state.values);

    // A step (N) draws at once and the figure snaps: nothing glides afterwards.
    const chart = dock.locator('figure.chart svg').first();
    await page.locator('body').press('n');
    await expect.poll(async () => JSON.stringify(await observed(dock).allTextContents()), { message: 'a step changes the readouts', timeout: 5000 })
      .not.toBe(JSON.stringify(state.values));
    // The address follows the draw after a short delay (kernel-station.tsx, the replaceState effect).
    await expect.poll(() => seedOf(page), { message: 'a step changes the seed in the address', timeout: 5000 }).not.toBe(state.seed);
    const drawn = await chart.innerHTML();
    await page.waitForTimeout(600); // longer than a glide (280 ms)
    expect(await chart.innerHTML(), 'under reduced motion the chart snaps to the new draw').toBe(drawn);
    await reduced.close();
  });
});

test.describe('#293 React and formatters', () => {
  test.describe.configure({ timeout: 180_000 });

  test('#293 a chart glide re-renders the chart, not the whole station, and reuses its legend, axis titles and formatters', async ({ page }) => {
    await page.addInitScript(installRendererProbe);
    await installClock(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(`/#station/${station}?seed=94`);
    const dock = dockOf(page);
    await shown(page, readouts(dock));
    expect(await page.evaluate(() => window.__rendererProbe.reactConnected()), 'the renderer probe reaches React').toBe(true);
    const chart = dock.locator('figure.chart').first();
    await advanceUntil(page, async () => (await chart.locator('figcaption').count()) > 0 && (await chart.locator('.chart-axis text').count()) > 0);
    // Measure the steady run (a draw about every 1.1 s, each with a glide), not the fresh sample growing.
    await advanceUntil(page, async () => (await dock.locator('.autoplay-progress').count()) === 0, { timeout: 60_000 });
    await advance(page, 1000, 16);
    await chart.evaluate((figure) => {
      const legend = figure.querySelector('figcaption');
      const kept = { figure, legend, titles: [...figure.querySelectorAll('.chart-axis .chart-title')], legendChanges: 0 };
      kept.observer = new MutationObserver((list) => { kept.legendChanges += list.length; });
      kept.observer.observe(legend, { subtree: true, childList: true, characterData: true, attributes: true });
      window.__kept = kept;
    });
    await page.evaluate(() => window.__rendererProbe.start());
    const frames = 180;
    await advance(page, frames * 16, 16); // one animation frame at a time, so every glide step can commit
    const recorded = await page.evaluate(() => window.__rendererProbe.stop());
    const kept = await chart.evaluate((figure) => {
      const k = window.__kept;
      k.observer.disconnect();
      const titles = [...figure.querySelectorAll('.chart-axis .chart-title')];
      return {
        sameFigure: k.figure === figure,
        sameLegend: figure.querySelector('figcaption') === k.legend,
        sameTitles: titles.length === k.titles.length && titles.every((t, i) => t === k.titles[i]),
        legendChanges: k.legendChanges,
      };
    });
    const renders = (name) => recorded.commits.filter((c) => c.rendered.includes(name)).length;
    const stationRenders = renders('ReadyStation');
    const glides = recorded.commits.filter((c) => c.triggers.includes('Chart') && !c.rendered.includes('ReadyStation')).length;
    const summary = `${frames} frames: ${recorded.commits.length} commits, ${stationRenders} of the station, ${glides} chart glide steps on their own`;
    console.log(`#293 React renders during autoplay: ${summary}`);
    expect(glides, `the chart glides by re-rendering itself (${summary})`).toBeGreaterThan(0);
    expect(stationRenders, `the station is not re-rendered frame by frame (${summary})`).toBeLessThanOrEqual(frames / 4);
    expect(kept, 'the legend and the axis titles are kept, not rebuilt').toEqual({ sameFigure: true, sameLegend: true, sameTitles: true, legendChanges: 0 });
    expect(recorded.formats.toLocaleString, 'the app formats numbers with reused formatters, not toLocaleString').toEqual([]);
    expect(recorded.formats.numberFormat.length, `few new formatters while it runs: ${recorded.formats.numberFormat.join(', ')}`).toBeLessThanOrEqual(4);
  });

  test('#579 a draw step of the single-draw model re-renders the model, not the whole station', async ({ page }) => {
    await page.addInitScript(installRendererProbe);
    await installClock(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(`/#station/${station}?seed=94`);
    const dock = dockOf(page);
    await shown(page, readouts(dock));
    expect(await page.evaluate(() => window.__rendererProbe.reactConnected()), 'the renderer probe reaches React').toBe(true);
    const model = dock.getByTestId('sample-draws');
    await shown(page, model);
    // The steady run, not the fresh sample growing: every draw shows its first values one by one (#555).
    await advanceUntil(page, async () => (await dock.locator('.autoplay-progress').count()) === 0, { timeout: 60_000 });
    await advance(page, 1000, 16);
    await page.evaluate(() => window.__rendererProbe.start());
    const frames = 240;
    await advance(page, frames * 16, 16); // one animation frame at a time, so every step can commit
    const recorded = await page.evaluate(() => window.__rendererProbe.stop());
    const stationRenders = recorded.commits.filter((c) => c.rendered.includes('ReadyStation')).length;
    const steps = recorded.commits.filter((c) => c.triggers.includes('SampleDraws') && !c.rendered.includes('ReadyStation')).length;
    const summary = `${frames} frames: ${recorded.commits.length} commits, ${stationRenders} of the station, ${steps} draw steps on their own`;
    console.log(`#579 React renders during autoplay: ${summary}`);
    expect(steps, `the draw model steps by re-rendering itself (${summary})`).toBeGreaterThan(0);
    // A draw is a few station renders (the draw, its result); the steps between them are the model's own.
    expect(stationRenders, `the station is not re-rendered at every step (${summary})`).toBeLessThan(steps);
  });

  test('#293 the turning scene renders nothing through React frame by frame', async ({ page }) => {
    await page.addInitScript(installRendererProbe);
    await installClock(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/#orbit/variables');
    await shown(page, page.getByRole('img', { name: /Earth point cloud|облако точек/i }));
    expect(await page.evaluate(() => window.__rendererProbe.reactConnected()), 'the renderer probe reaches React').toBe(true);
    await advance(page, 1500, 16);
    const globe = page.locator('.orbital-disc canvas');
    const drawn = await globe.evaluate((el) => el.__frames ?? 0);
    await page.evaluate(() => window.__rendererProbe.start());
    const frames = 180;
    await advance(page, frames * 16, 16);
    const recorded = await page.evaluate(() => window.__rendererProbe.stop());
    expect(await globe.evaluate((el) => el.__frames ?? 0), 'the Earth turned').toBeGreaterThan(drawn);
    const who = [...new Set(recorded.commits.flatMap((c) => c.triggers))].join(', ');
    expect(recorded.commits.length, `React commits while the scene turns (${who})`).toBeLessThanOrEqual(frames / 4);
  });
});
