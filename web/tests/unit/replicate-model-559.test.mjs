// #559: one replicate behind the Estimation, Confidence and Homogeneity stations. The outcome the model shows is
// reconstructed from the result payload alone (replicate-model-math.mjs) and must agree with the readouts and the chart;
// the kernel's readouts, series and notes stay exactly what they were before this task.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { run, sampleOf, sumSquares, METHODS, LADDER } from '../../src/app/kernels/lecture-estimation-intervals/kernel.mjs';
import { normalCdf } from '../../src/app/kernels/lecture-estimation-intervals/special.mjs';
import { estimationTrace, homogeneityTrace, intervalTrace, replicateSeries, stagesOf } from '../../src/app/stations/replicate-model-math.mjs';

const labels = { varN: 'n', varN1: 'n-1', trace: 'trace', coverage: 'coverage' };
const observed = (out, key) => out.readouts.find((r) => r.key === key)?.observed;

test('estimation: both estimates come from the same shown squared deviations and equal the plotted dots', () => {
  for (const [params, seed] of [[{ n: 5, sigma: 1, law: 0, R: 2000, view: 0 }, 1111], [{ n: 23, sigma: 2.5, law: 1, R: 500, view: 0 }, 42], [{ n: 2, sigma: 0.5, law: 0, R: 500, view: 0 }, 9]]) {
    const out = run(params, { seed, station: 'estimation' });
    const rep = out.replicate;
    assert.equal(rep.kind, 'estimation');
    assert.equal(rep.index, 1);
    assert.equal(rep.total, params.R);
    // The very sample the kernel counted first: stream 1000 + n, replicate 0.
    assert.deepEqual(rep.sample, sampleOf({ law: params.law, mu: 0, sigma: params.sigma, n: params.n, seed, stream: 1000 + params.n, r: 0 }));
    const tr = estimationTrace(rep);
    assert.equal(tr.squares.length, params.n);
    assert.equal(tr.sum, tr.squares.reduce((s, v) => s + v, 0));
    assert.equal(tr.sum, sumSquares(rep.sample));
    assert.equal(tr.varN, tr.sum / params.n);
    assert.equal(tr.varN1, tr.sum / (params.n - 1));
    assert.equal(tr.varN, rep.varN);
    assert.equal(tr.varN1, rep.varN1);
    assert.equal(tr.truth, params.sigma ** 2);
    const marks = replicateSeries(rep, out.series, labels);
    assert.deepEqual(marks.map((s) => [s.id, s.kind, s.tone]), [['replicate-n1', 'points', 'divisor-n1'], ['replicate-n', 'points', 'divisor-n']]);
    assert.deepEqual(marks[0].x, [tr.varN1]);
    assert.deepEqual(marks[1].x, [tr.varN]);
    const top = Math.max(...out.series.filter((s) => s.kind === 'hist').flatMap((s) => s.y));
    assert.ok(marks[0].y[0] > top, 'the dots float above the histograms');
  }
});

test('estimation: the other views show the same replicate but add no marks to the chart', () => {
  const a = run({ n: 6, sigma: 1, law: 0, R: 500, view: 0 }, { seed: 3, station: 'estimation' }).replicate;
  const b = run({ n: 6, sigma: 1, law: 0, R: 500, view: 1 }, { seed: 3, station: 'estimation' });
  assert.deepEqual(b.replicate.sample, a.sample);
  assert.deepEqual(replicateSeries(b.replicate, b.series, labels), []);
});

test('confidence: the method formula gives the drawn endpoints and the covers mark agrees with the ladder', () => {
  let misses = 0;
  for (const target of [0, 1]) for (const method of [0, 1]) for (const law of [0, 1]) for (const [n, seed] of [[8, 262], [3, 1], [40, 77]]) {
    const params = { n, gamma: 0.9, target, law, R: 400, view: 1, method };
    const out = run(params, { seed, station: 'confidence' });
    const rep = out.replicate;
    const m = METHODS[target ? 'variance' : 'mean'][method];
    assert.equal(rep.kind, 'interval');
    assert.equal(rep.method, m.id);
    assert.equal(rep.traces[0].index, 1);
    const hit = out.series.find((s) => s.id === 'hits'), miss = out.series.find((s) => s.id === 'missed');
    for (const tr of rep.traces) {
      const c = intervalTrace(rep, tr);
      // The method's own formula, applied to that replicate's sample, gives the same interval.
      const ci = m.build(sampleOf({ law, mu: 0, sigma: 1, n, seed, stream: 100 + n, r: tr.index - 1 }), 0.9);
      assert.equal(c.lower, ci.lower);
      assert.equal(c.upper, ci.upper);
      assert.equal(c.lower, tr.lower);
      assert.equal(c.upper, tr.upper);
      assert.equal(c.covers, tr.covers);
      if (rep.method !== 'chi2-variance') {
        assert.equal(c.estimate, ci.estimate);
        assert.ok(Math.abs(c.lower - (c.estimate - rep.critical[0] * c.se)) < 1e-12);
        assert.equal(rep.critical.length, 1);
      } else {
        assert.ok(Math.abs(c.lower - (n - 1) * tr.s2 / rep.critical[1]) < 1e-12);
        assert.equal(rep.critical.length, 2);
      }
      // The ladder draws it in the matching series, at its row.
      const row = c.covers ? hit : miss;
      const i = row.y.indexOf(tr.index);
      assert.ok(i >= 0, `interval ${tr.index} is drawn in the ${c.covers ? 'covering' : 'missing'} series`);
      assert.equal(row.x[i], c.lower);
      assert.equal(row.x2[i], c.upper);
      assert.ok(tr.index <= Math.min(LADDER, params.R));
    }
    if (rep.traces.length > 1) {
      misses++;
      assert.equal(rep.traces[0].covers, true);
      assert.equal(rep.traces[1].covers, false);
      // The first miss: every interval before it on the ladder covers.
      assert.ok(!miss.y.some((y) => y < rep.traces[1].index));
    }
    // The observed share is hits/R from the readouts; γ stays the nominal level.
    assert.equal(rep.hits / rep.total, observed(out, 'coverage-ladder'));
    assert.equal(rep.gamma, 0.9);
    const marks = replicateSeries(rep, out.series, labels);
    assert.deepEqual(marks[0].x, rep.traces.flatMap((tr) => [tr.lower, tr.upper]));
    assert.deepEqual(marks[0].y, rep.traces.flatMap((tr) => [tr.index, tr.index]));
  }
  assert.ok(misses > 0, 'some settings trace a first miss');
});

test('confidence: in the coverage view the traced method is the one whose coverage is marked at the chosen n', () => {
  for (const method of [0, 1]) {
    const out = run({ n: 10, gamma: 0.95, target: 0, law: 0, R: 1000, view: 0, method }, { seed: 559, station: 'confidence' });
    const rep = out.replicate;
    const id = METHODS.mean[method].id;
    assert.equal(rep.method, id);
    assert.equal(rep.hits / rep.total, observed(out, `coverage-${id}`));
    const [mark] = replicateSeries(rep, out.series, labels);
    assert.deepEqual([mark.x, mark.y], [[10], [rep.hits / rep.total]]);
    const curve = out.series.find((s) => s.id === id);
    assert.equal(curve.y[curve.x.indexOf(10)], mark.y[0]);
  }
});

test('homogeneity: the first trial reproduces the statistic, p-value and decision; the batch rate is apart', () => {
  for (const [params, seed] of [[{ n1: 1000, p1: 0.485, n2: 1000, p2: 0.485, alpha: 0.05, R: 1000 }, 5], [{ n1: 200, p1: 0.3, n2: 400, p2: 0.4, alpha: 0.1, R: 400 }, 9], [{ n1: 50, p1: 0.5, n2: 1950, p2: 0.55, alpha: 0.01, R: 200 }, 2]]) {
    const out = run(params, { seed, station: 'homogeneity' });
    const rep = out.replicate;
    assert.equal(rep.kind, 'homogeneity');
    assert.equal(rep.index, 1);
    const h = homogeneityTrace(rep);
    assert.equal(h.z, observed(out, 'z-first'));
    assert.equal(h.z, rep.z);
    assert.equal(Math.min(1, 2 * normalCdf(-Math.abs(h.z))), observed(out, 'p-first'));
    assert.equal(rep.pValue, observed(out, 'p-first'));
    assert.equal(h.reject, rep.reject);
    assert.equal(observed(out, 'decision-first'), h.reject ? 'reject $H_0\\colon p_1 = p_2$' : 'do not reject $H_0$');
    assert.match(out.readouts.find((r) => r.key === 'z-first').convention, new RegExp(`m_1 = ${rep.m1}\\$ of ${rep.n1}, \\$m_2 = ${rep.m2}\\$ of ${rep.n2}`));
    assert.equal(h.rate, observed(out, 'rejection-rate'));
    assert.equal(out.series.find((s) => s.id === 'first').x[0], h.z);
    assert.deepEqual(replicateSeries(rep, out.series, labels), []);
  }
});

test('a seed replay shows the same replicate; nothing in the model draws a new result', () => {
  for (const [station, params] of [['estimation', { n: 7, sigma: 1, law: 1, R: 500, view: 0 }], ['confidence', { n: 12, gamma: 0.95, target: 1, law: 0, R: 400, view: 1, method: 0 }], ['homogeneity', { n1: 300, p1: 0.4, n2: 300, p2: 0.45, alpha: 0.05, R: 200 }]]) {
    const a = run(params, { seed: 31, station }), b = run(params, { seed: 31, station });
    assert.deepEqual(a.replicate, b.replicate);
    assert.notDeepEqual(run(params, { seed: 32, station }).replicate, a.replicate);
    assert.ok(stagesOf(a.replicate) >= 3);
  }
});

test('readouts, series and notes are exactly those of the kernel before #559', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/inference-replicate-559.json', import.meta.url), 'utf8'));
  assert.ok(fixture.length >= 9);
  for (const { station, params, seed, hash } of fixture) {
    const r = run(params, { seed, station });
    const now = createHash('sha256').update(JSON.stringify({ readouts: r.readouts, series: r.series, notes: r.notes, linked: r.linked ?? null, domain: r.domain ?? null })).digest('hex').slice(0, 20);
    assert.equal(now, hash, `${station} ${JSON.stringify(params)} seed ${seed}`);
  }
});
