import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { build, preview } from 'vite';

// #197: on the production build (`vite preview`), with the CPU slowed 6× and the scene with one autoplaying station
// open, 10 s at level low must be no worse than 10 s at level high: the p90 gap between animation frames and the total
// time of long tasks (over 50 ms) are each no higher. The numbers are printed and attached to the test, for the PR.
// The absolute 33 ms target stays with #94. This test throttles the CPU, so playwright.config.ts lists its title in
// cpuThrottledTests and it runs alone in the timing-sensitive project.
//
// The spec builds the app into a temporary folder and serves it with Vite's preview server on a free port; the dev
// server that playwright.config.ts starts is not used here (it is not the production build).
test.describe.configure({ timeout: 600_000 });

const web = fileURLToPath(new URL('../../', import.meta.url));
let outDir = '';
let server = null;
let base = '';

/** A port nobody listens on (the dev server of playwright.config.ts has its own). */
const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

test.beforeAll(async () => {
  outDir = mkdtempSync(join(tmpdir(), 'statum-quality-'));
  await build({ root: web, logLevel: 'warn', build: { outDir, emptyOutDir: true } });
  const port = await freePort();
  server = await preview({ root: web, logLevel: 'warn', build: { outDir }, preview: { host: '127.0.0.1', port, strictPort: true, open: false } });
  base = `http://127.0.0.1:${port}`;
});

test.afterAll(async () => {
  await server?.close();
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

test('#197 production build at 6x CPU: low has no worse p90 frame gap and long-task time than high', async ({ browser }, testInfo) => {
  const MEASURE_MS = 10_000;

  /** Opens the autoplaying Sample station over the scene at `level`, waits for the run, then measures 10 s. */
  async function measure(level) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
    try {
      const page = await context.newPage();
      await page.addInitScript(() => {
        localStorage.setItem('statum-lab:lang', 'en');
        window.__long = [];
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) window.__long.push([entry.startTime, entry.duration]);
        }).observe({ type: 'longtask', buffered: true });
      });
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
      await page.goto(`${base}/?quality=${level}#station/sample?seed=193`);
      const dock = page.getByTestId('station-dock');
      await expect(dock.getByRole('button', { name: /Stop the experiment/ })).toBeVisible({ timeout: 120_000 });
      await expect(page.locator('html')).toHaveAttribute('data-quality', level);
      await page.waitForTimeout(1500);
      return await page.evaluate(
        (duration) =>
          new Promise((resolve) => {
            const gaps = [];
            let start, previous;
            function frame(now) {
              start ??= now;
              if (previous !== undefined) gaps.push(now - previous);
              previous = now;
              if (now - start < duration) requestAnimationFrame(frame);
              else {
                gaps.sort((a, b) => a - b);
                const p90 = gaps[Math.min(gaps.length - 1, Math.ceil(gaps.length * 0.9) - 1)] ?? 0;
                const longTasks = window.__long
                  .filter(([at, length]) => at >= start && at < now && length > 50)
                  .reduce((sum, [, length]) => sum + length, 0);
                resolve({ frames: gaps.length, p90, longTasks });
              }
            }
            requestAnimationFrame(frame);
          }),
        MEASURE_MS,
      );
    } finally {
      await context.close();
    }
  }

  const high = await measure('high');
  const low = await measure('low');
  const line = (name, r) => `${name}: p90 frame gap ${r.p90.toFixed(1)} ms, long tasks ${r.longTasks.toFixed(0)} ms over ${r.frames} frames`;
  const summary = `#197 at 6x CPU, 10 s, production build — ${line('high', high)}; ${line('low', low)}`;
  console.log(summary);
  testInfo.annotations.push({ type: 'quality-comparison', description: summary });

  expect(high.frames).toBeGreaterThan(0);
  expect(low.frames).toBeGreaterThan(0);
  expect(low.p90).toBeLessThanOrEqual(high.p90);
  expect(low.longTasks).toBeLessThanOrEqual(high.longTasks);
});
