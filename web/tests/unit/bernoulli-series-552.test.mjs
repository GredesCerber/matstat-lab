// #552: the success/failure series behind the Frequency station and the Bernoulli frequency and field views. What the
// model shows is rebuilt only from the kernel's `bernoulliSeries` (and the field's `surface`); it is an additive field,
// so every readout, series and note stays what it was before #552 (hashes recorded before the change).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { STRIP_TRIALS, checkpoints, run as geo } from '../../src/app/kernels/lecture-geometric-probability/kernel.mjs';
import { SERIES_SHOWN, binomialLaw, binomialPmf, drawCounts, frequencySize, localNormal, mostProbable, poissonPmf, run as ber } from '../../src/app/kernels/lecture-bernoulli-approximations/kernel.mjs';
import { clampCell, fieldCell, insideShare, insideTolerance, pathSteps, seriesVerdict } from '../../src/app/stations/bernoulli-series-math.mjs';

const baseline = JSON.parse(readFileSync(new URL('./fixtures/bernoulli-series-552-baseline.json', import.meta.url), 'utf8'));
const hash = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 16);
const r6 = (v) => Number(v.toPrecision(6));
const frequency = (p, N, seed) => geo({ p, N }, { seed, station: 'frequency' });

test('the readouts, series and notes are unchanged by the model (Frequency, Bernoulli views 1 and 2)', () => {
  for (const [name, expected] of Object.entries(baseline)) {
    let out;
    if (name.startsWith('frequency')) {
      const [, p, N, seed] = /^frequency p=([\d.]+) N=(\d+) seed=(\d+)$/.exec(name).map(Number);
      out = frequency(p, N, seed);
    } else {
      const [, params, seed] = /^bernoulli (\{.*\}) seed=(\d+)$/.exec(name);
      out = ber(JSON.parse(params), { seed: Number(seed), station: 'bernoulli' });
    }
    const { bernoulliSeries, ...rest } = out;
    assert.ok(bernoulliSeries, name);
    assert.equal(hash(rest), expected, name);
  }
});

test('the strip holds the first trials of the first plotted path, and successes ÷ trials under step i is the path at n = i', () => {
  for (const [p, N, seed] of [[0.5, 2000, 1], [0.3, 500, 7], [0.05, 100, 12345], [0.95, 20000, 3], [0.5, 10, 4], [0.5, 3, 4]]) {
    const out = frequency(p, N, seed);
    const data = out.bernoulliSeries;
    assert.equal(data.kind, 'path');
    assert.equal(data.p, p);
    assert.equal(data.N, N);
    assert.equal(data.trials.length, Math.min(N, STRIP_TRIALS));
    const path = out.series.find((s) => s.id === 'path0');
    const ns = checkpoints(N);
    for (const step of pathSteps(data)) {
      const at = ns.indexOf(step.i);
      assert.ok(at >= 0, `step ${step.i} is a checkpoint`);
      assert.equal(path.x[at], Math.log10(step.i));
      assert.equal(step.freq, path.y[at], `p ${p} N ${N} seed ${seed} step ${step.i}`);
    }
  }
});

test('the strip is the same for the same seed and follows the seed otherwise', () => {
  assert.deepEqual(frequency(0.5, 2000, 9).bernoulliSeries, frequency(0.5, 2000, 9).bernoulliSeries);
  const differ = [10, 11, 12, 13].some((s) => JSON.stringify(frequency(0.5, 2000, s).bernoulliSeries.trials) !== JSON.stringify(frequency(0.5, 2000, 9).bernoulliSeries.trials));
  assert.ok(differ);
});

test('view 1: each shown series has the count the readout counted, and inside/R is the readout share', () => {
  for (const params of [{ view: 1 }, { view: 1, p: 0.3, eps: 0.05, gamma: 0.9, R: 500 }, { view: 1, p: 0.5, eps: 0.02, gamma: 0.95, R: 200 }]) {
    for (const seed of [1, 2, 12345]) {
      const out = ber(params, { seed, station: 'bernoulli' });
      const data = out.bernoulliSeries;
      assert.equal(data.kind, 'series');
      const q = { n: 5000, p: 0.01, eps: 0.01, gamma: 0.98, R: 4000, ...params };
      const N = Math.min(frequencySize(q.p, q.eps, q.gamma).normal, 200000);
      assert.equal(data.n, N);
      // The very series of the readout: the same seeded draw (stream 2), recounted with the same rule.
      const all = drawCounts(binomialLaw(N, q.p), q.R, seed, 2);
      assert.deepEqual(data.counts, Array.from(all.slice(0, SERIES_SHOWN)));
      let inside = 0;
      for (const c of all) if (insideTolerance(c, N, q.p, q.eps)) inside++;
      assert.equal(data.inside, inside);
      const readout = out.readouts.find((r) => r.key === 'inside');
      assert.equal(r6(insideShare(data)), readout.observed);
      data.counts.forEach((c, j) => {
        const v = seriesVerdict(data, j);
        assert.equal(v.count, c);
        assert.equal(v.share, c / N);
        assert.equal(v.inside, Math.abs(c / N - q.p) <= q.eps + 1e-12);
      });
    }
  }
});

test('view 2: the lit cell is the mode at the largest n, and every cell reads the exact field and the approximation', () => {
  for (const [pf, N, approx] of [[0.3, 30, 1], [0.1, 50, 0], [0.05, 20, 0], [0.9, 12, 1]]) {
    const out = ber({ view: 2, pf, N, approx }, { seed: 1, station: 'bernoulli' });
    const data = out.bernoulliSeries;
    assert.deepEqual(data, { kind: 'cell', n: N, k: mostProbable(N, pf)[0], approx });
    const first = fieldCell(out.surface, data.n, data.k);
    assert.equal(first.exact, r6(binomialPmf(N, pf, data.k)));
    for (const [n, k] of [[1, 0], [1, 1], [Math.ceil(N / 2), 1], [N, 0]]) {
      const cell = fieldCell(out.surface, n, k);
      assert.equal(cell.exact, r6(binomialPmf(n, pf, k)), `n ${n} k ${k}`);
      assert.equal(cell.approx, r6(approx === 0 ? poissonPmf(n * pf, k) : localNormal(n, pf, k)));
    }
    // A cell outside the field is moved onto it.
    assert.deepEqual(clampCell(out.surface, N + 5, 10_000), { n: N, k: out.surface.x.at(-1) });
    assert.equal(fieldCell(out.surface, N + 1, 0), null);
    // The field has no randomness: another seed gives the same cell.
    assert.deepEqual(ber({ view: 2, pf, N, approx }, { seed: 99, station: 'bernoulli' }).bernoulliSeries, data);
  }
});

test('the helpers read nothing but their own kind', () => {
  assert.deepEqual(pathSteps(null), []);
  assert.deepEqual(pathSteps({ kind: 'path', trials: [true, false, true] }).map((s) => [s.i, s.k, s.freq]), [[1, 1, 1], [2, 1, 0.5], [3, 2, 2 / 3]]);
  assert.equal(seriesVerdict({ kind: 'path', trials: [] }, 0), null);
  assert.equal(seriesVerdict({ kind: 'series', p: 0.5, eps: 0.1, n: 10, R: 1, inside: 1, counts: [5] }, 1), null);
  assert.equal(insideShare({ kind: 'cell' }), null);
  assert.equal(fieldCell(null, 1, 0), null);
  assert.equal(ber({ view: 0 }, { seed: 1, station: 'bernoulli' }).bernoulliSeries, undefined);
});
