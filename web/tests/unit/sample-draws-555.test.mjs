// #555: single draws in the Distribution, Distribution function and Moments stations. The model is rebuilt from the
// kernel's `sampleDraws` record alone (sample-draw-math.mjs), its draws are the first draws of the very sample the
// readouts use, and the readouts and streams are the same as before the model existed (fixture recorded before).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as EX from '../../src/app/kernels/lecture-distribution-explorer/kernel.mjs';
import * as RV from '../../src/app/kernels/lecture-random-vectors/kernel.mjs';
import { binIndex, cutoffShare, deviationTotals, placeDraws } from '../../src/app/stations/sample-draw-math.mjs';
import { shownStep, stepDelay } from '../../src/app/stations/draw-model-math.mjs';

const r6 = (v) => (v == null || !Number.isFinite(v) ? null : Number(v.toPrecision(6)));
const mods = { 'lecture-distribution-explorer': EX, 'lecture-random-vectors': RV };
const before = JSON.parse(readFileSync(new URL('./fixtures/draw-models-555.json', import.meta.url), 'utf8'));
const hash = (r) => {
  const { sampleDraws, pairedValues, ...rest } = r;
  return createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 20);
};
const defaults = (st) => Object.fromEntries(st.params.map((p) => [p.key, p.default]));
const explorer = (law, seed, extra = {}) => EX.run({ ...defaults(EX.stations.distribution), law, ...(law === 5 ? { custom: EX.stations.distribution.texts[0].default } : {}), ...extra }, { seed });
const readout = (r, key) => r.readouts.find((x) => x.key === key);

test('readouts, series and random streams are those recorded before the model was added', () => {
  assert.ok(before.length >= 30);
  for (const c of before) {
    const r = mods[c.kernel].run(c.params, { seed: c.seed, station: c.station });
    assert.deepEqual(r.readouts.map((x) => [x.key, x.observed, x.theory]), c.readouts, `${c.station} ${JSON.stringify(c.params)} seed ${c.seed}`);
    assert.equal(hash(r), c.hash, `everything but the model is unchanged: ${c.station} ${JSON.stringify(c.params)} seed ${c.seed}`);
  }
});

test('distribution, continuous laws: each shown draw is a first draw of the sample and lands in the bin whose bar it adds to', () => {
  const typed = { custom: '2x on [0, 1]' };
  for (const law of [0, 1, 2, 5]) for (const seed of [7, 99, 12345]) {
    const extra = law === 5 ? typed : {};
    const r = explorer(law, seed, extra), m = r.sampleDraws, L = EX.lawFor({ ...defaults(EX.stations.distribution), law, ...extra });
    assert.equal(m.kind, 'bins');
    assert.equal(m.values.length, EX.SHOWN_DRAWS);
    m.values.forEach((v, i) => assert.equal(v, L.draw(seed, i), `draw ${i + 1} is the sample's own`));
    const hist = r.series.find((s) => s.id === 'hist');
    assert.equal(m.counts.length, hist.x.length);
    assert.equal(m.counts.reduce((a, b) => a + b, 0), m.n);
    for (const row of placeDraws(m)) {
      assert.ok(row.value >= row.from - 1e-12 && (row.value < row.to || row.bin === m.counts.length - 1), `draw ${row.draw} inside its bin`);
      assert.ok(row.count >= 1, 'the bar the draw lands in counts it');
      assert.equal(r6(row.density), hist.y[row.bin], 'the model\'s bar is the histogram bar (density)');
      assert.equal(r6(row.from), hist.x[row.bin], 'and starts where the histogram bar starts');
    }
    assert.equal(r.axes.y, 'density');
  }
});

test('distribution, discrete laws (binomial, Poisson, typed, Bernoulli): each draw lands on the bar of its value, a point probability', () => {
  for (const law of [3, 4, 5, EX.BERNOULLI]) for (const seed of [7, 12345]) {
    const r = explorer(law, seed), m = r.sampleDraws;
    assert.equal(m.kind, 'cells', `law ${law}`);
    const hist = r.series.find((s) => s.id === 'hist'), pts = r.series.find((s) => s.id === 'pdf');
    assert.equal(m.counts.reduce((a, b) => a + b, 0), m.n);
    for (const row of placeDraws(m)) {
      assert.ok(row.cell >= 0, 'every drawn value has its own bar');
      assert.equal(m.cells[row.cell], row.value);
      assert.ok(row.count >= 1);
      assert.equal(r6(row.share), hist.y[row.cell], 'the model\'s bar is the frequency bar m_k/n');
      assert.equal(r6(row.prob), pts.y[row.cell], 'and its tick is P(X = x_k)');
    }
    assert.equal(r.axes.y, 'probability', 'a point probability, labelled apart from a density');
    assert.match(pts.label, /probability/);
  }
});

test('the bin rule of the model is the histogram\'s: the right end of the last bin belongs to it', () => {
  assert.equal(binIndex(0, 0, 0.5, 4), 0);
  assert.equal(binIndex(0.49, 0, 0.5, 4), 0);
  assert.equal(binIndex(0.5, 0, 0.5, 4), 1);
  assert.equal(binIndex(2, 0, 0.5, 4), 3);
});

test('distribution function, continuous sources: each draw is below or not below x; the empirical share is the count over n, apart from F(x)', () => {
  for (const source of [1, 2, 3]) for (const x of [-0.5, 0.25, 0.4, 1.2, 5]) for (const seed of [5, 12345]) {
    const r = RV.run({ ...defaults(RV.stations.cdf), source, x }, { seed, station: 'cdf' }), m = r.sampleDraws;
    assert.equal(m.kind, 'cutoff');
    m.values.forEach((v, i) => assert.equal(v, RV.CDF_LAWS[source].sample(seed, i)));
    const rows = placeDraws(m);
    for (const row of rows) assert.equal(row.below, row.value < x);
    const s = cutoffShare(m);
    assert.equal(s.shownBelow, rows.filter((row) => row.below).length);
    assert.equal(r6(s.share), readout(r, 'F').observed, 'below / n is the observed F(x) readout');
    assert.equal(r6(s.theory), readout(r, 'F').theory, 'the theoretical F(x) is the readout\'s theory, kept apart');
  }
  const dice = RV.run({ ...defaults(RV.stations.cdf), source: 0 }, { seed: 1, station: 'cdf' });
  assert.equal(dice.sampleDraws, undefined, 'the two-dice map keeps its own outcome flight');
  assert.ok(dice.outcomes);
});

test('moments, every law: the shown squared distances and the rest of the sample over n − 1 reproduce the variance readout', () => {
  for (let law = 0; law <= 7; law++) for (const seed of [3, 12345]) {
    const params = { ...defaults(RV.stations.moments), law };
    const r = RV.run(params, { seed, station: 'moments' }), m = r.sampleDraws;
    assert.equal(m.kind, 'deviations');
    assert.equal(m.divisor, m.n - 1, 'the station\'s divisor n − 1');
    const L = RV.makeLaw(law, params);
    const xs = Array.from({ length: m.n }, (_, i) => L.sample(seed, i));
    m.values.forEach((v, i) => assert.equal(v, xs[i]));
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    assert.ok(Math.abs(m.mean - mean) <= 1e-12 * Math.max(1, Math.abs(mean)));
    const ss = xs.reduce((a, v) => a + (v - m.mean) ** 2, 0);
    assert.ok(Math.abs(m.sumSq - ss) <= 1e-9 * Math.max(1, ss), 'sumSq is the whole sample\'s Σ (xᵢ − x̄)²');
    for (const row of placeDraws(m)) assert.equal(row.d2, (row.value - m.mean) ** 2);
    const tot = deviationTotals(m);
    assert.ok(Math.abs(tot.shownSum + tot.restSum - tot.total) <= 1e-9 * Math.max(1, tot.total));
    assert.equal(r6(tot.variance), readout(r, 'variance').observed, 'Σ d² / (n − 1) is the variance readout');
  }
});

test('the same seed shows the same draws; another seed shows others', () => {
  assert.deepEqual(explorer(0, 41).sampleDraws, explorer(0, 41).sampleDraws);
  assert.notDeepEqual(explorer(0, 41).sampleDraws.values, explorer(0, 42).sampleDraws.values);
  const mo = (seed) => RV.run(defaults(RV.stations.moments), { seed, station: 'moments' }).sampleDraws;
  assert.deepEqual(mo(8), mo(8));
});

test('a model shows the current result only: paused or reduced at once, a stale animation step never', () => {
  assert.equal(shownStep(null, 'a', 12, false), 12, 'not animating: the final state at once');
  assert.equal(shownStep({ identity: 'a', step: 3 }, 'a', 12, false), 12);
  assert.equal(shownStep({ identity: 'a', step: 3 }, 'a', 12, true), 3);
  assert.equal(shownStep({ identity: 'a', step: 9 }, 'b', 12, true), 0, 'a step of the previous result is dropped');
  assert.equal(shownStep({ identity: 'a', step: 40 }, 'a', 12, true), 12);
  assert.ok(stepDelay(12) * 12 <= 1000);
});
