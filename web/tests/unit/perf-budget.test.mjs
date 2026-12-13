// #94: the budget arithmetic that the e2e budget spec and the bundle test share (tests/e2e/support/perf-budget.mjs).
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import {
  BUDGETS, assertWithinBudgets, evaluateBudgets, formatFailures, frameGaps, frameStats, initialScripts, longTaskStats, median, percentile,
} from '../e2e/support/perf-budget.mjs';
import { distFile, measureInitialJs } from '../e2e/support/initial-js.mjs';

test('the budgets are the ones #94 states, unweakened', () => {
  assert.equal(BUDGETS.frameMedian.limit, 16.7);
  assert.equal(BUDGETS.frameP95.limit, 33);
  assert.equal(BUDGETS.longTask.limit, 50);
  assert.equal(BUDGETS.initialJs.limit, 400_000);
  assert.equal(BUDGETS.interactive.limit, 2000);
  assert.ok(Object.isFrozen(BUDGETS) && Object.values(BUDGETS).every(Object.isFrozen));
});

test('median: the middle value, the mean of the two middle values of an even count, NaN for none', () => {
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([16.7]), 16.7);
  assert.ok(Number.isNaN(median([])));
  assert.equal(median([1, NaN, 3, Infinity, 2]), 2, 'non-finite values are ignored');
});

test('percentile: nearest rank, so one slow frame in 20 does not set the p95 but two do', () => {
  const twenty = Array.from({ length: 20 }, () => 16);
  assert.equal(percentile(twenty, 0.95), 16);
  assert.equal(percentile([...twenty.slice(1), 200], 0.95), 16);
  assert.equal(percentile([...twenty.slice(2), 200, 200], 0.95), 200);
  assert.equal(percentile([1, 2, 3, 4], 0.5), 2);
  assert.equal(percentile([7], 0.95), 7);
  assert.ok(Number.isNaN(percentile([], 0.95)));
  assert.throws(() => percentile([1], 0), RangeError);
  assert.throws(() => percentile([1], 1.5), RangeError);
});

test('frame gaps come from consecutive timestamps; a repeated timestamp is not a frame', () => {
  assert.deepEqual(frameGaps([0, 16, 16, 40, 50]), [16, 24, 10]);
  assert.deepEqual(frameGaps([5]), []);
  const stats = frameStats([16, 17, 16, 50]);
  assert.deepEqual(stats, { frames: 4, frameMedianMs: 16.5, frameP95Ms: 50, frameMaxMs: 50 });
});

test('long tasks: count and the longest, 0 when the observer saw none', () => {
  assert.deepEqual(longTaskStats([]), { longTasks: 0, longestTaskMs: 0 });
  assert.deepEqual(longTaskStats([{ startTime: 1, duration: 51 }, { startTime: 9, duration: 120 }]), { longTasks: 2, longestTaskMs: 120 });
});

test('a measurement within every budget passes, including values exactly at the limit', () => {
  const measured = { frameMedianMs: 16.7, frameP95Ms: 33, longestTaskMs: 50, initialJsGzipBytes: 400_000, interactiveMs: 2000 };
  assert.deepEqual(evaluateBudgets(measured), []);
  assert.equal(formatFailures([]), '');
  assert.deepEqual(assertWithinBudgets(measured), []);
});

test('each exceeded budget fails on its own and the failure names it', () => {
  const cases = [
    ['frameMedian', { frameMedianMs: 16.8 }, /frame-time median budget/],
    ['frameP95', { frameP95Ms: 33.1 }, /frame-time p95 budget/],
    ['longTask', { longestTaskMs: 51 }, /long-task budget/],
    ['initialJs', { initialJsGzipBytes: 400_001 }, /initial JS budget \(gzip\)/],
    ['interactive', { interactiveMs: 2001 }, /scene-interactive budget/],
  ];
  for (const [budget, measured, name] of cases) {
    const failures = evaluateBudgets(measured);
    assert.equal(failures.length, 1, budget);
    assert.equal(failures[0].budget, budget);
    assert.match(failures[0].message, name);
    assert.match(failures[0].message, /exceeded/);
    assert.throws(() => assertWithinBudgets(measured), (e) => name.test(e.message) && /Performance budget exceeded \(#94\)/.test(e.message));
  }
});

test('only the measured budgets are judged; a probe that measured nothing fails its budget', () => {
  assert.deepEqual(evaluateBudgets({ frameMedianMs: 10 }), []);
  const failures = evaluateBudgets({ frameMedianMs: NaN, frameP95Ms: undefined });
  assert.deepEqual(failures.map((f) => f.budget), ['frameMedian', 'frameP95']);
  assert.ok(failures.every((f) => /not measured/.test(f.message)));
});

test('several failures are listed together, every budget by name', () => {
  const message = formatFailures(evaluateBudgets({ frameMedianMs: 40, frameP95Ms: 90, initialJsGzipBytes: 512_000 }));
  assert.match(message, /frame-time median budget \(CPU 4x, 10 s\) exceeded: 40\.0 ms > 16\.7 ms/);
  assert.match(message, /frame-time p95 budget \(CPU 4x, 10 s\) exceeded: 90\.0 ms > 33\.0 ms/);
  assert.match(message, /initial JS budget \(gzip\) exceeded: 512000 B \(512\.0 kB\) > 400000 B \(400\.0 kB\)/);
});

test('initial scripts: the entry module and the modulepreload links, in order, once each, local only', () => {
  const html = `<!doctype html><html><head>
    <script type="module" crossorigin src="/assets/index-a1.js"></script>
    <link rel="modulepreload" crossorigin href="/assets/vendor-b2.js">
    <link href='/assets/react-c3.js' rel='modulepreload'>
    <link rel="stylesheet" href="/assets/index.css">
    <link rel="preload" as="font" href="/assets/font.woff2">
    <script src="/legacy.js"></script>
    <script type="module" src="https://cdn.example.com/x.js"></script>
    <link rel="modulepreload" href="/assets/vendor-b2.js">
  </head></html>`;
  assert.deepEqual(initialScripts(html), ['/assets/index-a1.js', '/assets/vendor-b2.js', '/assets/react-c3.js']);
  assert.deepEqual(initialScripts('<html></html>'), []);
});

test('the initial JS of a build is the gzip size of every initial script, and a path outside the build is refused', () => {
  const dist = mkdtempSync(join(tmpdir(), 'statum-initial-js-'));
  try {
    mkdirSync(join(dist, 'assets'));
    const entry = 'export const a = 1;\n'.repeat(500);
    const chunk = 'export const b = 2;\n'.repeat(300);
    writeFileSync(join(dist, 'assets', 'index-a1.js'), entry);
    writeFileSync(join(dist, 'assets', 'vendor-b2.js'), chunk);
    writeFileSync(join(dist, 'assets', 'lazy-c3.js'), 'export const lazy = 3;'.repeat(9000));
    writeFileSync(join(dist, 'index.html'),
      '<script type="module" src="/assets/index-a1.js"></script><link rel="modulepreload" href="/assets/vendor-b2.js">');
    const measured = measureInitialJs(dist);
    assert.deepEqual(measured.files.map((f) => f.src), ['/assets/index-a1.js', '/assets/vendor-b2.js']);
    assert.equal(measured.initialJsGzipBytes, gzipSync(entry).length + gzipSync(chunk).length, 'the lazy chunk is not initial');
    assert.equal(measured.files[0].rawBytes, entry.length);
    assert.throws(() => distFile(dist, '/..%2Foutside.js'), /outside the build/);
    writeFileSync(join(dist, 'index.html'), '<p>no scripts</p>');
    assert.throws(() => measureInitialJs(dist), /loads no module script/);
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});
