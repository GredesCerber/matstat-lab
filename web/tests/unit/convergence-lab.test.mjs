// #258: the Convergence Laboratory's pure logic: the model, the spread ratio, the path summaries and the presets.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runLLN } from '../../src/functional/simulation/lln.mjs';
import { simulateClt } from '../../src/functional/simulation/clt.mjs';
import {
  CONVERGENCE_PRESETS, LAB_DEFAULTS, LAB_LAWS, findPreset, formatRatio, labParams, meanHistogram, meansDomain, normalCurve,
  observedSpreadRatio, pathSpread, pathSummaries, revealedIndex, spreadComparison, spreadOf, stepSampleSize, theoreticalSpread, theoreticalSpreadRatio,
} from '../../src/app/stations/convergence-lab-math.mjs';

const close = (a, b, tol = 1e-12) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test('the theoretical spread ratio is √(n₂/n₁): four times more data halves the spread', () => {
  assert.equal(theoreticalSpreadRatio(25, 100), 2);
  assert.equal(theoreticalSpreadRatio(4, 36), 3);
  close(theoreticalSpreadRatio(2, 50), 5);
  close(theoreticalSpreadRatio(10, 20), Math.SQRT2);
  close(theoreticalSpread(1 / 12, 25) / theoreticalSpread(1 / 12, 100), 2);
  assert.throws(() => theoreticalSpreadRatio(0, 4), RangeError);
});

test('the observed ratio needs two spreads and a positive second one', () => {
  assert.equal(observedSpreadRatio(0.06, 0.03), 2);
  assert.equal(observedSpreadRatio(0.06, 0), null);
  assert.equal(observedSpreadRatio(null, 0.03), null);
  assert.equal(observedSpreadRatio(0.06, Number.NaN), null);
});

test('spreadOf is the sample SD with divisor R − 1, of a prefix when asked', () => {
  close(spreadOf([1, 2, 3, 4]), Math.sqrt(5 / 3));
  close(spreadOf([1, 3, 100], 2), Math.SQRT2);
  assert.equal(spreadOf([5]), null);
  assert.equal(spreadOf(Float64Array.from([2, 2, 2])), 0);
});

test('the comparison holds the observed ratio back until both runs end', () => {
  const running = spreadComparison({ n1: 25, n2: 100, variance: 1 / 12, sd1: 0.058, sd2: 0.029, ended: false });
  assert.equal(running.observedRatio, null);
  assert.equal(running.theoryRatio, 2);
  const done = spreadComparison({ n1: 25, n2: 100, variance: 1 / 12, sd1: 0.058, sd2: 0.029 });
  close(done.observedRatio, 2);
  close(done.theorySd[0], Math.sqrt(1 / 12 / 25));
  close(done.theorySd[1], Math.sqrt(1 / 12 / 100));
});

test('ratios read as a whole number when they are one, otherwise with three decimals', () => {
  assert.equal(formatRatio(2), '2');
  assert.equal(formatRatio(Math.sqrt(4)), '2');
  assert.equal(formatRatio(1.98765), '1.988');
  assert.equal(formatRatio(null), '…');
});

test('the model from the address is clamped to its bounds and keeps n · R within the CLT limit', () => {
  assert.deepEqual(labParams({}), { ...LAB_DEFAULTS });
  const p = labParams({ law: 1, n1: 25, n2: 100, R: 2000, M: 12 });
  assert.deepEqual(p, { law: 1, n1: 25, n2: 100, R: 2000, M: 12 });
  const wild = labParams({ law: 9, n1: 0, n2: 1e9, R: 123456, M: 99 });
  assert.deepEqual(wild, { law: LAB_DEFAULTS.law, n1: 1, n2: 400, R: 5000, M: 20 });
  assert.ok(wild.n2 * wild.R <= 2_000_000);
  assert.equal(labParams({ R: 1234 }).R, 1200);
});

test('path summaries read each path where the screen shows it, and its final mean at the end', () => {
  const lln = runLLN({ paths: 5, maxK: 100, seed: 3, law: LAB_LAWS[1].law });
  const end = pathSummaries(lln, 0.5);
  assert.equal(end.length, 5);
  end.forEach((s, i) => {
    assert.equal(s.label, i + 1);
    assert.equal(s.k, 100);
    assert.equal(s.final, true);
    assert.equal(s.mean, lln.series[i].means.at(-1));
    close(s.error, Math.abs(s.mean - 0.5));
  });
  const start = pathSummaries(lln, 0.5, 0);
  assert.ok(start.every((s) => s.k === 1 && !s.final));
  assert.equal(revealedIndex(10, 0.5), 5);
  assert.equal(revealedIndex(10, 2), 9);
  assert.equal(revealedIndex(0, 1), -1);
  close(pathSpread(lln), spreadOf(lln.series.map((s) => s.means.at(-1))));
});

test('the histogram is a density over the shared range, and the normal curve integrates to about one', () => {
  const h = meanHistogram([0.1, 0.3, 0.4, 0.9, 1.5], 0, 1, 4);
  assert.deepEqual(h.counts, [1, 2, 0, 1]);
  close(h.density.reduce((a, d) => a + d * h.width, 0), 4 / 5);
  assert.deepEqual(meanHistogram([0.1, 0.9], 0, 1, 2, 1).counts, [1, 0]);
  const c = normalCurve(0.5, 0.1, 0, 1, 401);
  const area = c.y.reduce((a, y, i) => (i ? a + ((y + c.y[i - 1]) / 2) * (c.x[i] - c.x[i - 1]) : a), 0);
  close(area, 1, 1e-4);
  assert.deepEqual(meansDomain(0.5, [0.05, 0.2], [0, 1]), [0, 1]);
  assert.deepEqual(meansDomain(1, [0.1, 0.05], [0, Infinity]), [0.6, 1.4]);
});

test('one model drives both panels: the first M means of each CLT run are the LLN paths at k = n₁ and k = n₂', async () => {
  const law = LAB_LAWS[2].law;
  const seed = 2048, n1 = 4, n2 = 36, M = 6;
  const [a, b] = await Promise.all([simulateClt({ law, n: n1, repetitions: 200, seed }), simulateClt({ law, n: n2, repetitions: 200, seed })]);
  const at1 = runLLN({ paths: M, maxK: n1, seed, law });
  const at2 = runLLN({ paths: M, maxK: n2, seed, law });
  for (let i = 0; i < M; i++) {
    assert.equal(a.means[i], at1.series[i].means.at(-1));
    assert.equal(b.means[i], at2.series[i].means.at(-1));
  }
});

test('the preset "four times more data" (Uniform, n 25 and n 100) observes a spread ratio close to 2', async () => {
  const preset = findPreset('four-times-more-data');
  assert.ok(preset);
  assert.equal(LAB_LAWS[preset.law].id, 'uniform');
  assert.equal(preset.n1, 25);
  assert.equal(preset.n2, 100);
  const law = LAB_LAWS[preset.law].law;
  const [a, b] = await Promise.all([
    simulateClt({ law, n: preset.n1, repetitions: preset.R, seed: preset.seed }),
    simulateClt({ law, n: preset.n2, repetitions: preset.R, seed: preset.seed }),
  ]);
  const cmp = spreadComparison({ n1: preset.n1, n2: preset.n2, variance: law.variance, sd1: a.statistics.standardDeviation, sd2: b.statistics.standardDeviation });
  assert.equal(formatRatio(cmp.theoryRatio), '2');
  assert.ok(Math.abs(cmp.observedRatio - 2) < 0.15, `observed ratio ${cmp.observedRatio}`);
  // Each run's spread is near σ/√n.
  assert.ok(Math.abs(a.statistics.standardDeviation / cmp.theorySd[0] - 1) < 0.08);
  assert.ok(Math.abs(b.statistics.standardDeviation / cmp.theorySd[1] - 1) < 0.08);
});

test('every preset is a valid model with texts in both languages', () => {
  const ids = new Set();
  for (const p of CONVERGENCE_PRESETS) {
    assert.match(p.id, /^[a-z0-9-]{1,80}$/);
    assert.ok(!ids.has(p.id));
    ids.add(p.id);
    const { law, n1, n2, R, M } = p;
    assert.deepEqual(labParams({ law, n1, n2, R, M }), { law, n1, n2, R, M });
    for (const key of ['title', 'question', 'after']) {
      assert.ok(p[key].en && p[key].ru, `${p.id} ${key}`);
      assert.match(p[key].ru, /[а-яё]/i);
    }
  }
  assert.equal(findPreset('nope'), null);
  assert.equal(findPreset(null), null);
});

test('#271: ↑ and ↓ move n₂ one step on the 1-2-5 scale of 1…400; n₁ and the rest of the model stay', () => {
  const m = labParams(LAB_DEFAULTS); // n₁ 4, n₂ 36
  assert.deepEqual(stepSampleSize(m, 1), { ...m, n2: 50 });
  assert.deepEqual(stepSampleSize(m, -1), { ...m, n2: 20 });
  let up = m;
  const seen = [];
  for (let i = 0; i < 6; i++) { up = stepSampleSize(up, 1); seen.push(up.n2); }
  assert.deepEqual(seen, [50, 100, 200, 400, 400, 400]);
  let down = m;
  seen.length = 0;
  for (let i = 0; i < 7; i++) { down = stepSampleSize(down, -1); seen.push(down.n2); }
  assert.deepEqual(seen, [20, 10, 5, 2, 1, 1, 1]);
  // At an end the model itself comes back, so the screen knows nothing changed.
  const top = labParams({ ...m, n2: 400 });
  assert.equal(stepSampleSize(top, 1), top);
  assert.equal(stepSampleSize(top, -1).n1, 4);
});

test('#271: the lab passes the projector keys and its key list (no B: it has no journal of saved runs)', () => {
  const src = readFileSync(new URL('../../src/app/stations/convergence-lab.tsx', import.meta.url), 'utf8');
  for (const k of ['onReset:', 'onSize:', 'onHelp:', '<KeysHelp', 'stepSampleSize(']) assert.ok(src.includes(k), k);
  assert.ok(!src.includes('onCompare:'));
  // R, ↑ ↓ act only while focus is inside the lab: the shared hook checks the lab's root (#271).
  assert.match(src, /useAutoplayKeys\([\s\S]*?\{\s*root,/);
  assert.match(src, /ref=\{root\}/);
});
