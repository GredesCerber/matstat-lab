import { test, expect } from '@playwright/test';
import { build, preview } from 'vite';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { resolve, relative, isAbsolute } from 'node:path';

// #94: real gates, with unchanged project budgets. Run alone with --workers=1
// for comparable measurements; the normal e2e discovery includes these gates.
const appRoot = fileURLToPath(new URL('..', import.meta.url));
const limits = { medianMs: 16.7, p95Ms: 33, longTaskMs: 50, initialJsGzip: 400_000, interactiveMs: 2000 };
const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * p) - 1)];
const evidence = async (info, name, data) => info.attach(name, { body: JSON.stringify(data, null, 2), contentType: 'application/json' });

test('budget: 10 s live scene under CPU 4x has median <=16.7 ms and p95 <=33 ms', async ({ page }, info) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const cdp = await page.context().newCDPSession(page);
  try {
    await page.goto('/#station/scatter?seed=94');
    await expect(page.getByTestId('station-dock').locator('.readouts')).toBeVisible();
    await expect(page.locator('.orbital-disc canvas')).toBeVisible();
    await expect(page.locator('.autoplay')).toHaveAttribute('data-playing', 'true');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.waitForTimeout(1000); // fixed warmup, never part of the sample
    const frames = await page.evaluate(() => new Promise(resolve => {
      const intervals = [];
      let first, previous;
      function sample(now) {
        first ??= now;
        if (previous !== undefined) intervals.push(now - previous);
        previous = now;
        if (now - first < 10_000) requestAnimationFrame(sample);
        else resolve({ intervals, elapsedMs: now - first, hidden: document.hidden });
      }
      requestAnimationFrame(sample);
    }));
    const result = { ...frames, medianMs: percentile(frames.intervals, 0.5), p95Ms: percentile(frames.intervals, 0.95), cpuRate: 4, limits };
    await evidence(info, 'frame-budget', result);
    expect(frames.hidden, 'frame-budget: measurement must remain in the foreground').toBe(false);
    expect(frames.intervals.length, 'frame-budget: must collect real frames').toBeGreaterThan(0);
    expect.soft(result.medianMs, 'frame-budget median <=16.7 ms (CPU 4x)').toBeLessThanOrEqual(limits.medianMs);
    expect.soft(result.p95Ms, 'frame-budget p95 <=33 ms (CPU 4x)').toBeLessThanOrEqual(limits.p95Ms);
    await expect(page.locator('.autoplay')).toHaveAttribute('data-playing', 'true');
  } finally {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await cdp.detach();
  }
});

test('budget: a million-draw kernel in the shared worker produces no main-thread task >50 ms', async ({ page }, info) => {
  test.setTimeout(60_000);
  await page.goto('/#orbit/probability');
  await expect(page.locator('.orbital-disc canvas')).toBeVisible();
  const result = await page.evaluate(async () => {
    if (!PerformanceObserver.supportedEntryTypes.includes('longtask')) throw new Error('Long Tasks API unavailable; budget cannot be verified');
    // Use the application's actual #55 worker and a real kernel, not a synthetic
    // empty worker. The fixture accepts n directly and executes exactly n draws.
    const worker = new Worker('/src/stations/kernel-worker.ts', { type: 'module' });
    let nextId = 0;
    const run = n => new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => reject(new Error('million-draw worker timed out')), 30_000);
      worker.onerror = e => { clearTimeout(timer); reject(new Error(e.message)); };
      worker.onmessage = ({ data }) => {
        if (data.id !== id) return;
        clearTimeout(timer);
        data.ok ? resolve(data) : reject(new Error(data.error));
      };
      worker.postMessage({ id, kernel: 'scene-module-host', station: 'contract-fixture', params: { n, p: 0.3 }, seed: 94 });
    });
    const tasks = [];
    const observer = new PerformanceObserver(list => tasks.push(...list.getEntries().map(e => ({ startTime: e.startTime, duration: e.duration }))));
    try {
      await run(100); // exclude module loading; measure the simulation and reply
      observer.observe({ type: 'longtask' });
      const start = performance.now();
      const reply = await run(1_000_000);
      await new Promise(resolve => setTimeout(resolve, 100)); // deliver observer records
      tasks.push(...observer.takeRecords().map(e => ({ startTime: e.startTime, duration: e.duration })));
      const hits = reply.result.readouts.find(r => r.key === 'hits');
      return { tasks: tasks.filter(t => t.startTime >= start), workerMs: reply.ms, theoreticalHits: hits.theory, draws: 1_000_000 };
    } finally { observer.disconnect(); worker.terminate(); }
  });
  await evidence(info, 'worker-budget', { ...result, limits });
  expect(result.theoreticalHits, 'worker-budget: verify the requested million draws actually ran').toBe(300_000);
  expect(result.tasks.filter(t => t.duration > limits.longTaskMs), 'worker-budget: main-thread tasks >50 ms').toEqual([]);
});

test('budget: production initial JS <=400 kB gzip and scene interaction <=2 s', async ({ browser }, info) => {
  test.setTimeout(90_000);
  // Build and serve the actual production graph. A dev-server byte count is not
  // a production budget. No package/config changes or pre-existing dist needed.
  await build({ root: appRoot, logLevel: 'error' });
  const server = await preview({ root: appRoot, logLevel: 'error', preview: { host: '127.0.0.1', port: 0 } });
  const port = server.httpServer.address().port;
  const origin = `http://127.0.0.1:${port}`;
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  const scripts = new Set();
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin === origin && url.pathname.endsWith('.js')) scripts.add(decodeURIComponent(url.pathname));
  });
  try {
    await page.goto(origin + '/#orbit/probability');
    const nextOrbit = page.locator('.orbit-switch a[href="#orbit/statistics"]');
    await nextOrbit.click();
    await expect(page).toHaveURL(/#orbit\/statistics$/);
    await expect(page.locator('.orbit-node a').first()).toBeVisible();
    const interactiveMs = await page.evaluate(() => performance.now());
    const resources = [];
    for (const pathname of scripts) {
      const file = resolve(appRoot, 'dist', '.' + pathname);
      const within = relative(resolve(appRoot, 'dist'), file);
      if (within.startsWith('..') || isAbsolute(within)) throw new Error('Asset outside dist');
      const data = await readFile(file);
      resources.push({ pathname, rawBytes: data.length, gzipBytes: gzipSync(data).length });
    }
    const gzipBytes = resources.reduce((sum, r) => sum + r.gzipBytes, 0);
    await evidence(info, 'production-budget', { resources, gzipBytes, interactiveMs, limits });
    expect(resources.length, 'production-budget: must measure delivered JS assets').toBeGreaterThan(0);
    expect.soft(gzipBytes, 'production-budget: initial JS <=400000 bytes gzip').toBeLessThanOrEqual(limits.initialJsGzip);
    expect.soft(interactiveMs, 'production-budget: scene interaction <=2000 ms').toBeLessThanOrEqual(limits.interactiveMs);
  } finally {
    await context.close();
    await new Promise((resolve, reject) => server.httpServer.close(e => e ? reject(e) : resolve()));
  }
});
