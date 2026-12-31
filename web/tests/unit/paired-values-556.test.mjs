// #556: paired values in the Transform and Scatter stations. The model is rebuilt from the kernel's `pairedValues`
// record alone (paired-values-math.mjs): each output is φ of its input and lands in the bin it adds to, a pair's
// contribution uses its cloud's own means, and a permutation's fixed points are counted. Readouts, series and streams are
// those recorded before the model existed; the two ring entries (mode 4) were recorded again with the ring's own angle stream (#600), and the lottery entries (mode 2) when
// one note was corrected (only the text of that note differs).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as RV from '../../src/app/kernels/lecture-random-vectors/kernel.mjs';
import { fixedPoints, matchingOutcome, outputBin, placePairs, signOf, transformMap } from '../../src/app/stations/paired-values-math.mjs';

const r6 = (v) => (v == null || !Number.isFinite(v) ? null : Number(v.toPrecision(6)));
const before = JSON.parse(readFileSync(new URL('./fixtures/draw-models-556.json', import.meta.url), 'utf8'));
const hash = (r) => {
  const { sampleDraws, pairedValues, ...rest } = r;
  return createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 20);
};
const defaults = (st) => Object.fromEntries(st.params.map((p) => [p.key, p.default]));
const transform = (extra, seed) => RV.run({ ...defaults(RV.stations.transform), ...extra }, { seed, station: 'transform' });
const scatter = (extra, seed) => RV.run({ ...defaults(RV.stations.scatter), ...extra }, { seed, station: 'scatter' });

test('readouts, series and random streams are those recorded before the model was added', () => {
  assert.ok(before.length >= 20);
  for (const c of before) {
    const r = RV.run(c.params, { seed: c.seed, station: c.station });
    assert.deepEqual(r.readouts.map((x) => [x.key, x.observed, x.theory]), c.readouts, `${c.station} ${JSON.stringify(c.params)} seed ${c.seed}`);
    assert.equal(hash(r), c.hash, `everything but the model is unchanged: ${c.station} ${JSON.stringify(c.params)} seed ${c.seed}`);
  }
});

test('transform: each shown pair satisfies y = φ(x) for the chosen map, and y lands in the bin it adds to', () => {
  const maps = [{ phi: 0, alpha: 2, b: 1 }, { phi: 0, alpha: -1.5, b: -0.5 }, { phi: 1 }, { phi: 2, beta: 0.5 }, { phi: 2, beta: 3 }, { phi: 3, lambda: 0.4 }];
  for (const extra of maps) for (const seed of [7, 12345]) {
    const r = transform(extra, seed), m = r.pairedValues;
    assert.equal(m.kind, 'map');
    assert.equal(m.xs.length, RV.SHOWN_PAIRS);
    const g = transformMap(m);
    const hist = r.series.find((s) => s.id === 'hist');
    assert.equal(m.counts.length, hist.x.length);
    const w = (m.hi - m.lo) / m.counts.length;
    for (const row of placePairs(m)) {
      assert.equal(row.y, g(row.x), `pair ${row.pair}: y = φ(x) exactly`);
      if (row.bin == null) {
        assert.ok(row.y < m.lo || row.y > m.hi, 'only an output outside the shown range has no bin');
        continue;
      }
      assert.ok(row.count >= 1, 'the bar the output lands in counts it');
      assert.ok(row.y >= row.from - 1e-12 && row.y <= row.to + 1e-12);
      assert.equal(hist.x[row.bin], m.lo + row.bin * w, 'the histogram bar starts where the model\'s bin starts');
      assert.equal(hist.y[row.bin], row.count / (m.n * w), 'and its height is the bin\'s count as a density');
    }
  }
});

test('transform inputs are the station\'s own draws: ξ ~ N(0, σ) for φ 0, 1 and ξ ~ Exp(λ) for φ 2, 3', () => {
  const p = defaults(RV.stations.transform);
  const normal = transform({ phi: 1 }, 9).pairedValues, expo = transform({ phi: 3 }, 9).pairedValues;
  // The same index of the same stream: φ = 1 and φ = 0 share their inputs; φ = 2 and φ = 3 share theirs.
  assert.deepEqual(transform({ phi: 0, alpha: 2 }, 9).pairedValues.xs, normal.xs);
  assert.deepEqual(transform({ phi: 2 }, 9).pairedValues.xs, expo.xs);
  assert.ok(expo.xs.every((x) => x > 0));
  assert.equal(normal.ys[0], Math.exp(normal.xs[0]));
  assert.ok(Math.abs(r6(normal.xs.reduce((a, b) => a + b, 0) / normal.xs.length)) < 4 * p.sigma);
});

test('slope 0: every output is b, the point mass is kept, and the inputs are those of the other slopes', () => {
  for (const b of [1, -1.5, 0]) {
    const r = transform({ phi: 0, alpha: 0, b }, 7), m = r.pairedValues;
    assert.equal(m.kind, 'atom');
    assert.deepEqual(r.series.map((s) => s.id), ['atom']);
    assert.deepEqual(r.series[0].x, [b]);
    assert.deepEqual(r.series[0].y, [1]);
    for (const row of placePairs(m)) assert.equal(row.y, b);
    assert.equal(transformMap({ phi: 0, alpha: 0, b, beta: 1 })(m.xs[3]), b);
    assert.deepEqual(m.xs, transform({ phi: 0, alpha: 2, b }, 7).pairedValues.xs);
  }
});

test('scatter clouds: a pair\'s sign and size of (x − x̄)(y − ȳ) use that cloud\'s means, also where r ≈ 0', () => {
  for (const extra of [{ mode: 0, rho: 0.6 }, { mode: 0, rho: -0.8, sigma1: 2 }, { mode: 0, rho: 1 }, { mode: 1 }, { mode: 3 }, { mode: 4 }]) for (const seed of [7, 12345]) {
    const r = scatter(extra, seed), m = r.pairedValues;
    assert.equal(m.kind, 'pairs');
    const pts = r.series.find((s) => s.id === 'points');
    m.xs.forEach((x, i) => { assert.equal(r6(x), pts.x[i]); assert.equal(r6(m.ys[i]), pts.y[i]); });
    const cov = r.readouts.find((x) => x.key === 'cov');
    assert.equal(r6(m.cov), cov.observed, 'the cloud\'s covariance is the readout');
    assert.equal(m.n, defaults(RV.stations.scatter).n);
    for (const row of placePairs(m)) {
      assert.equal(row.product, (row.x - m.mx) * (row.y - m.my));
      assert.equal(signOf(row.product), Math.sign(row.product));
    }
    assert.ok(placePairs(m).some((row) => Math.abs(row.product) > 0));
  }
  // The nonlinear clouds: r ≈ 0, yet each single pair still has a sign and a size.
  const ring = scatter({ mode: 4 }, 3).pairedValues;
  const rows = placePairs(ring);
  assert.ok(Math.abs(ring.cov) < Math.max(...rows.map((row) => Math.abs(row.product))));
});

test('scatter means are the whole cloud\'s sample means, not the shown pairs\'', () => {
  // With n ≤ 1500 the chart's points are the whole cloud (to 6 digits), so its means can be checked from them.
  for (const mode of [0, 1, 3, 4]) {
    const r = scatter({ mode, n: 1000 }, 21), m = r.pairedValues, pts = r.series.find((s) => s.id === 'points');
    assert.equal(pts.x.length, 1000);
    const st = RV.vectorStats(pts.x, pts.y);
    assert.ok(Math.abs(st.mx - m.mx) < 1e-5 && Math.abs(st.my - m.my) < 1e-5, `mode ${mode}`);
    const shownMean = m.xs.reduce((a, b) => a + b, 0) / m.xs.length;
    assert.notEqual(m.mx, shownMean);
  }
});

test('matching: the shown permutation\'s fixed points are counted, and that count\'s bar is the one highlighted', () => {
  for (const players of [2, 6, 13, 40]) for (const seed of [1, 7, 12345]) {
    const r = scatter({ mode: 2, players }, seed), m = r.pairedValues;
    assert.equal(m.kind, 'matching');
    assert.equal(m.trial, 1);
    assert.deepEqual([...m.perm].sort((a, b) => a - b), Array.from({ length: players }, (_, i) => i), 'a permutation');
    assert.deepEqual(m.perm, RV.shufflePerm(seed, 0, players));
    const out = matchingOutcome(m);
    assert.equal(out.count, RV.shuffleMatches(seed, 0, players), 'the count the kernel tallied for draw 1');
    assert.deepEqual(out.fixed, fixedPoints(m.perm));
    assert.ok(out.bar >= 0, 'the count has a bar');
    assert.equal(m.ks[out.bar], out.count);
    assert.ok(out.draws >= 1, 'draw 1 is among the draws its bar counts');
    const freq = r.series.find((s) => s.id === 'freq');
    assert.equal(freq.y[out.bar], m.counts[out.bar] / m.reps, 'the model\'s bar is the chart\'s bar');
  }
});

test('the output bin rule is the histogram\'s and the same seed shows the same pairs', () => {
  assert.equal(outputBin(0, 0, 1, 4), 0);
  assert.equal(outputBin(1, 0, 1, 4), 3);
  assert.equal(outputBin(1.01, 0, 1, 4), null);
  assert.equal(outputBin(-0.01, 0, 1, 4), null);
  assert.deepEqual(transform({ phi: 2 }, 5).pairedValues, transform({ phi: 2 }, 5).pairedValues);
  assert.deepEqual(scatter({ mode: 3 }, 5).pairedValues, scatter({ mode: 3 }, 5).pairedValues);
  assert.notDeepEqual(scatter({ mode: 3 }, 5).pairedValues.xs, scatter({ mode: 3 }, 6).pairedValues.xs);
});
