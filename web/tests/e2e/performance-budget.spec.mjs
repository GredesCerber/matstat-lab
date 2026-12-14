import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { build, preview } from 'vite';
import { autoplayTicks } from './support/autoplay-draws.mjs';
import { sampleFrames } from './support/frame-sampler.mjs';
import { measureInitialJs } from './support/initial-js.mjs';
import { BUDGETS, evaluateBudgets, formatFailures, frameGaps, frameStats, longTaskStats } from './support/perf-budget.mjs';

// #94: the performance budgets, measured in real time (no controlled clock) and judged by tests/e2e/support/perf-budget.mjs.
// A budget that is exceeded fails `npm run e2e` with a message that names it, e.g. "frame-time p95 budget (CPU 4x,
// 10 s) exceeded: 41.2 ms > 33.0 ms". The limits are the issue's own; never raise them to make a run pass: an offender
// gets its own follow-up task. Each test attaches its measurements as JSON evidence.
//
// All three tests are timing-sensitive and run alone in the 'timing-sensitive' project (playwright.config.ts): the
// frame test throttles the CPU (cpuThrottledTests), the other two are in otherTimingSensitiveTests.
//
// The station: the Distribution Explorer (`distribution`). It is the lab's primary experiment (the first-visit strip
// opens it, #349, and the instrument layout of #289 is built on it), it autoplays by default, and every frame of its
// autoplay redraws the heaviest common figure set: a growing histogram, the density curve and the empirical CDF, with
// the readouts table updating beside them.
const station = 'distribution';
const webDir = fileURLToPath(new URL('../../', import.meta.url));
const evidence = (testInfo, name, data) =>
  testInfo.attach(name, { body: JSON.stringify(data, null, 2), contentType: 'application/json' });
const globeFrames = (page) => page.locator('.orbital-disc canvas').evaluate((el) => el.__frames ?? 0);
const freePort = () => new Promise((resolve, reject) => {
  const server = createServer();
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});

/** Ticks autoplay must make in the 10 s sample under CPU 4x. */
const MIN_TICKS = 2; // measured 3-4 on a quiet machine under CPU 4x with the 3 s hold cap

test('#94 budget: Earth turning and the Distribution Explorer autoplaying for 10 s under CPU 4x', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`/#station/${station}?seed=94`);
  const dock = page.getByTestId('station-dock');
  await expect(dock.getByRole('table', { name: 'Readouts' })).toBeVisible();
  const autoplay = dock.locator('.autoplay[data-playing]').first();
  await expect(autoplay).toHaveAttribute('data-playing', 'true');
  await expect(page.locator('.orbital-disc canvas')).toBeAttached();

  const cdp = await page.context().newCDPSession(page);
  let sample;
  let turned;
  let ticksBefore = 0;
  let ticksMade = 0;
  try {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.waitForTimeout(1000); // warm-up under the throttle, never part of the sample
    const globeBefore = await globeFrames(page);
    ticksBefore = await autoplayTicks(page);
    sample = await sampleFrames(page, 10_000);
    turned = (await globeFrames(page)) - globeBefore;
    ticksMade = (await autoplayTicks(page)) - ticksBefore;
  } finally {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await cdp.detach();
  }
  const stats = frameStats(frameGaps(sample.timestamps));
  const tasks = longTaskStats(sample.longTasks);
  const failures = evaluateBudgets({ frameMedianMs: stats.frameMedianMs, frameP95Ms: stats.frameP95Ms });
  await evidence(testInfo, 'frame-budget', {
    station, cpuRate: 4, elapsedMs: sample.elapsedMs, globeFramesDrawn: turned, autoplayTicks: ticksMade, ...stats, ...tasks,
    budgets: { frameMedian: BUDGETS.frameMedian, frameP95: BUDGETS.frameP95 }, failures: failures.map((f) => f.message),
    longTaskEntries: sample.longTasks, gaps: frameGaps(sample.timestamps),
  });

  // The measurement is only valid for a visible page with the Earth turning and the station still playing.
  expect(sample.hidden, 'frame budget: the page must stay visible while it is measured').toBe(false);
  expect(sample.elapsedMs, 'frame budget: the sample must cover 10 s').toBeGreaterThanOrEqual(10_000);
  expect(stats.frames, 'frame budget: the sample must hold real frames').toBeGreaterThan(1);
  expect(turned, 'frame budget: the Earth must turn during the measurement').toBeGreaterThan(0);
  console.log(`#94 autoplay ticks (growth steps and draws) in the 10 s sample: ${ticksMade}`);
  expect(ticksMade, 'frame budget: autoplay must keep ticking (a budget met by not drawing is no budget)').toBeGreaterThanOrEqual(MIN_TICKS);
  await expect(autoplay, 'frame budget: the station must still autoplay after the measurement').toHaveAttribute('data-playing', 'true');
  expect(failures.map((f) => f.message), formatFailures(failures)).toEqual([]);
});

test('#94 budget: a 10^6-draw kernel run leaves no main-thread task over 50 ms', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/#orbit/probability');
  await expect(page.locator('.orbital-disc canvas')).toBeAttached();
  // The app's own kernel worker (#55, src/app/stations/kernel-worker.ts, requested as the dev server serves the app's
  // `new Worker(new URL(...))`) running a real kernel: the contract fixture draws exactly `n` seeded Bernoulli trials.
  const result = await page.evaluate(async (draws) => {
    if (!PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
      throw new Error('the Long Tasks API is not available: the long-task budget cannot be measured');
    }
    const worker = new Worker('/src/app/stations/kernel-worker.ts?worker_file&type=module', { type: 'module' });
    let nextId = 0;
    const run = (n) => new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => reject(new Error(`the ${n}-draw run did not reply within 60 s`)), 60_000);
      worker.onerror = (e) => { clearTimeout(timer); reject(new Error(e.message || 'the kernel worker failed to start')); };
      worker.onmessage = ({ data }) => {
        if (data.id !== id) return;
        clearTimeout(timer);
        if (data.ok) resolve(data);
        else reject(new Error(data.error));
      };
      worker.postMessage({ id, kernel: 'scene-module-host', station: 'contract-fixture', params: { n, p: 0.3 }, seed: 94 });
    });
    const tasks = [];
    const keep = (entries) => {
      for (const e of entries) tasks.push({ startTime: e.startTime, duration: e.duration, name: e.name });
    };
    const observer = new PerformanceObserver((list) => keep(list.getEntries()));
    try {
      await run(100); // loads the worker and the kernel module; not part of the measurement
      observer.observe({ type: 'longtask' });
      const start = performance.now();
      const reply = await run(draws);
      const end = performance.now();
      await new Promise((resolve) => setTimeout(resolve, 100)); // let the observer deliver the last entries
      keep(observer.takeRecords());
      const readout = (key) => reply.result.readouts.find((r) => r.key === key);
      return {
        tasks: tasks.filter((t) => t.startTime >= start), workerMs: reply.ms, wallMs: end - start,
        hitsTheory: readout('hits').theory, frequency: readout('freq').observed,
      };
    } finally {
      observer.disconnect();
      worker.terminate();
    }
  }, 1_000_000);
  const tasks = longTaskStats(result.tasks);
  const failures = evaluateBudgets({ longestTaskMs: tasks.longestTaskMs });
  await evidence(testInfo, 'long-task-budget', { draws: 1_000_000, ...result, ...tasks, budget: BUDGETS.longTask, failures: failures.map((f) => f.message) });

  // The run really drew 10^6 times (p·n = 300 000 expected hits) and its frequency is near p.
  expect(result.hitsTheory, 'long-task budget: the kernel must run 10^6 draws').toBeCloseTo(300_000, 6);
  expect(Math.abs(result.frequency - 0.3), 'long-task budget: the kernel result must be sane').toBeLessThan(0.005);
  expect(failures.map((f) => f.message), formatFailures(failures)).toEqual([]);
});

test('#94 budget: the production build has at most 400 kB of initial JS and is interactive within 2 s', async ({ browser }, testInfo) => {
  test.setTimeout(300_000);
  // A fresh production build into a temporary folder (web/dist is left alone), served by `vite preview`.
  const out = mkdtempSync(join(tmpdir(), 'statum-perf-budget-'));
  let server;
  let context;
  try {
    await build({ root: webDir, logLevel: 'error', build: { outDir: out, emptyOutDir: true, reportCompressedSize: false } });
    const port = await freePort();
    server = await preview({ root: webDir, logLevel: 'error', build: { outDir: out }, preview: { host: '127.0.0.1', port, strictPort: true, open: false } });
    const origin = `http://127.0.0.1:${port}`;
    context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'no-preference',
      storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: 'statum-lab:lang', value: 'en' }] }] },
    });
    const page = await context.newPage();
    const fetched = [];
    page.on('response', (response) => {
      const url = new URL(response.url());
      if (url.origin === origin && url.pathname.endsWith('.js')) fetched.push(url.pathname);
    });
    // Interactive: from navigation start until a click on an orbit has switched the scene and its station links show.
    // Read after the click has taken effect, so Playwright's own round trips count against the budget, never for it.
    await page.goto(`${origin}/`);
    await page.locator('a[href="#orbit/variables"]').first().click();
    await expect(page).toHaveURL(/#orbit\/variables$/);
    await expect(page.locator(`a[data-station-id="${station}"]`).first()).toBeVisible();
    const interactiveMs = await page.evaluate(() => performance.now());

    const initial = measureInitialJs(out);
    const failures = evaluateBudgets({ initialJsGzipBytes: initial.initialJsGzipBytes, interactiveMs });
    await evidence(testInfo, 'production-budget', {
      ...initial, interactiveMs, fetchedBeforeInteractive: [...new Set(fetched)],
      budgets: { initialJs: BUDGETS.initialJs, interactive: BUDGETS.interactive }, failures: failures.map((f) => f.message),
    });
    expect(initial.files.length, 'initial JS budget: the build must load at least one script').toBeGreaterThan(0);
    expect(failures.map((f) => f.message), formatFailures(failures)).toEqual([]);
  } finally {
    await context?.close();
    await server?.close();
    rmSync(out, { recursive: true, force: true });
  }
});
