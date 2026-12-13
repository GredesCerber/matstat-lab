// node --test spikes/lecture-estimation-intervals/kernel.test.mjs
// Issue #46 acceptance criteria, checked against independent references
// (closed forms, Simpson integration of the densities, exact sums) and predeclared Monte Carlo bands.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as k from './kernel.mjs';
import { normalQuantile, studentTQuantile, chiSquareQuantile, chiSquareCdf, normalCdf, logGamma } from './special.mjs';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b} (tol ${tol})`);
const defaults = (station) => Object.fromEntries(k.stations[station].params.map((p) => [p.key, p.default]));

// Independent references: composite Simpson integration of the densities (no incomplete beta or gamma).
function simpson(f, a, b, m = 20000) {
  const h = (b - a) / m;
  let s = f(a) + f(b);
  for (let i = 1; i < m; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
  return (s * h) / 3;
}
const tDensity = (nu) => (t) => Math.exp(logGamma((nu + 1) / 2) - logGamma(nu / 2) - 0.5 * Math.log(nu * Math.PI) - ((nu + 1) / 2) * Math.log1p((t * t) / nu));
const chiDensity = (nu) => (x) => (x <= 0 ? 0 : Math.exp((nu / 2 - 1) * Math.log(x) - x / 2 - (nu / 2) * Math.LN2 - logGamma(nu / 2)));

// ---------------------------------------------------------------- AC 1: bias of s²
test('AC1: divisor n has bias −σ²/n and divisor n − 1 is unbiased (R = 20 000, 4 SE band)', () => {
  for (const [law, sigma, n, seed] of [[0, 1, 5, 20261124], [0, 2, 10, 46], [1, 1, 5, 7]]) {
    const R = 20000, s2 = sigma ** 2, vn = [], vn1 = [];
    for (let r = 0; r < R; r++) {
      const x = k.sampleOf({ law, mu: 0, sigma, n, seed, stream: 1000 + n, r });
      vn.push(k.variance(x, 'n')); vn1.push(k.variance(x, 'n-1'));
    }
    const th = k.oracles(n, s2, k.LAWS[law].kurtosis);
    for (const [vals, bias, key] of [[vn, -s2 / n, 'var-n'], [vn1, 0, 'var-n-1']]) {
      const m = vals.reduce((a, b) => a + b, 0) / R;
      const se = Math.sqrt(th[key].variance / R);
      close(m - s2, bias, 4 * se, `law ${law} n ${n} ${key} bias`);
    }
  }
});

test('AC1: the Estimation station reports both biases next to their theory', () => {
  const out = k.run({ ...defaults('estimation'), R: 5000 }, { seed: 11, station: 'estimation' });
  const byKey = Object.fromEntries(out.readouts.map((r) => [r.key, r]));
  close(byKey['bias-n'].theory, -1 / 5, 1e-15);
  assert.equal(byKey['bias-n1'].theory, 0);
  const band = (r) => Number(/± ([\d.]+)/.exec(r.convention)[1]);
  close(byKey['bias-n'].observed, byKey['bias-n'].theory, band(byKey['bias-n']), 'station bias n');
  close(byKey['bias-n1'].observed, 0, band(byKey['bias-n1']), 'station bias n-1');
  // For normal data the biased estimator has the smaller MSE: (2n − 1)σ⁴/n² < 2σ⁴/(n − 1).
  close(byKey['mse-n'].theory, 9 / 25, 1e-12);
  close(byKey['mse-n1'].theory, 2 / 4, 1e-12);
});

// ---------------------------------------------------------------- AC 2: quantiles and the L11 example
test('AC2: quantiles are computed and agree with Simpson integration of the densities', () => {
  close(normalQuantile(0.975), 1.959963984540054, 1e-12, 'z 0.975');
  for (const [p, nu] of [[0.975, 21], [0.995, 9], [0.95, 4]]) {
    const q = studentTQuantile(p, nu);
    close(0.5 + simpson(tDensity(nu), 0, q), p, 1e-10, `t ${p} ${nu}`);
  }
  for (const [p, nu] of [[0.975, 21], [0.025, 21], [0.95, 4], [0.05, 1.5 * 2]]) {
    const q = chiSquareQuantile(p, nu);
    // Integrate from a small x₀ to avoid the singular density at 0 for small df; add the head in closed form.
    const x0 = 1e-6, head = Math.exp((nu / 2) * Math.log(x0 / 2) - logGamma(nu / 2 + 1));
    close(head + simpson(chiDensity(nu), x0, q), p, 1e-8, `chi2 ${p} ${nu}`);
    close(chiSquareCdf(q, nu), p, 1e-12);
  }
  // Even df has a closed form: P(χ²₄ ≤ x) = 1 − e^(−x/2)(1 + x/2).
  const q4 = chiSquareQuantile(0.95, 4);
  close(1 - Math.exp(-q4 / 2) * (1 + q4 / 2), 0.95, 1e-12, 'chi2 df 4 closed form');
});

test('AC2: L11 example (22 values, γ = 0.95) gives s² = 0.02799, 2.9576 < M < 3.1060, 0.0166 < D < 0.0572', () => {
  const ex = k.lectureExample(0.95);
  assert.equal(ex.n, 22);
  close(ex.sum, 66.7, 1e-12, 'Σx');
  close(ex.sumSquares, 202.81, 1e-10, 'Σx²');
  // Exact, in tenths: Σ(10x) = 667 and Σ(10x)² = 20281.
  const exact = (20281 - 667 ** 2 / 22) / 21 / 100;
  close(ex.s2, exact, 1e-14, 's² exact');
  assert.equal(ex.s2.toFixed(5), '0.02799');
  assert.notEqual(ex.s2.toFixed(4), String(k.L11_PRINTED.s2), 'the lecture value 0.0303 does not match its data');
  assert.equal(ex.tMean.lower.toFixed(4), '2.9576');
  assert.equal(ex.tMean.upper.toFixed(4), '3.1060');
  assert.equal(ex.chi2Variance.lower.toFixed(4), '0.0166');
  assert.equal(ex.chi2Variance.upper.toFixed(4), '0.0572');
  close(ex.tMean.critical, 2.0796, 5e-5);
  close(ex.chi2Variance.critical[0], 10.283, 5e-4);
  close(ex.chi2Variance.critical[1], 35.479, 5e-4);
});

// ---------------------------------------------------------------- AC 3: coverage
test('AC3: exact methods stay in the band; the approximate method under-covers at small n', () => {
  const R = 4000, gamma = 0.95, { lo, hi } = k.acceptanceBand(R, gamma, 0.001);
  for (const target of ['mean', 'variance']) {
    for (const n of [3, 5, 30]) {
      const [approx, exact] = k.coverageAt({ n, R, gamma, law: 0, mu: 0, sigma: 1, target, seed: 20261124 });
      assert.equal(exact.R, R);
      assert.ok(exact.hits >= lo && exact.hits <= hi, `${target} exact n=${n}: ${exact.hits} not in [${lo}, ${hi}]`);
      if (n <= 5) assert.ok(approx.hits < lo, `${target} approx n=${n}: ${approx.hits} should be below ${lo}`);
    }
  }
});

test('AC3: the station reports hits/R and its Monte Carlo band per method', () => {
  const out = k.run({ ...defaults('confidence'), n: 5, R: 2000 }, { seed: 3, station: 'confidence' });
  const cov = out.readouts.filter((r) => r.key.startsWith('coverage-'));
  assert.equal(cov.length, 2);
  for (const r of cov) {
    assert.equal(r.theory, 0.95);
    assert.match(r.convention, /^nominal \$\\gamma = 0\.95\$; \d+\/2000 hits; 99\.9% Monte Carlo band 0\.\d{3}–0\.\d{3}/);
  }
  assert.match(cov[0].convention, /below the band/);
  const band = out.series.find((s) => s.kind === 'band');
  const { lo, hi } = k.acceptanceBand(2000, 0.95, 0.001);
  assert.deepEqual([band.y[0], band.y2[0]], [lo / 2000, hi / 2000]);
});

test('AC3: the acceptance band is the exact binomial region', () => {
  const R = 1000, p = 0.95, { lo, hi } = k.acceptanceBand(R, p, 0.001);
  // Independent: the binomial pmf by the recurrence pmf(k − 1) = pmf(k)·k/(R − k + 1)·(1 − p)/p from pmf(R) = p^R.
  const pmf = new Array(R + 1);
  pmf[R] = Math.pow(p, R);
  for (let i = R; i > 0; i--) pmf[i - 1] = pmf[i] * (i / (R - i + 1)) * ((1 - p) / p);
  const below = pmf.slice(0, lo).reduce((a, b) => a + b, 0), above = pmf.slice(hi + 1).reduce((a, b) => a + b, 0);
  assert.ok(below <= 0.0005 && below + pmf[lo] > 0.0005, `lower tail ${below}`);
  assert.ok(above <= 0.0005 && above + pmf[hi] > 0.0005, `upper tail ${above}`);
});

// ---------------------------------------------------------------- AC 4: homogeneity
test('AC4: formula 139 on the lecture example gives z ≈ −0.447, its p-value and decision', () => {
  const t = k.homogeneityTest(480, 1000, 490, 1000, 0.05);
  const z = -0.01 / Math.sqrt(0.485 * 0.515 * 0.002);
  close(t.z, z, 1e-12);
  assert.equal(t.z.toFixed(3), '-0.447');
  close(t.pValue, 2 * normalCdf(-Math.abs(z)), 1e-15);
  close(t.pValue, 0.6546, 1e-4);
  assert.equal(t.reject, false);
  assert.equal(k.homogeneityTest(300, 1000, 360, 1000, 0.05).reject, true);
  assert.equal(k.homogeneityTest(0, 100, 0, 100).ok, false);
  // Formula 140: the lecture's −1.26 is (0.480 − 0.5)/√(0.25/1000).
  close(k.proportionTest(480, 1000, 0.5).z, -1.2649110640673518, 1e-12);
});

test('AC4: under H₀ the simulated rejection rate stays in the band around α', () => {
  const out = k.run({ ...defaults('homogeneity'), n1: 200, n2: 300, p1: 0.3, p2: 0.3, R: 2000 }, { seed: 99, station: 'homogeneity' });
  const r = out.readouts.find((x) => x.key === 'rejection-rate');
  assert.equal(r.theory, 0.05);
  const { lo, hi } = k.acceptanceBand(2000, 0.05, 0.001);
  const hits = Number(/^(\d+)\//.exec(r.convention)[1]);
  assert.ok(hits >= lo && hits <= hi, `${hits} not in [${lo}, ${hi}]`);
  for (const key of ['z-first', 'p-first', 'decision-first', 'l11-z']) assert.ok(out.readouts.some((x) => x.key === key), key);
});

// ---------------------------------------------------------------- contract
test('contract: every station runs at its defaults and its extremes, deterministically, with finite series', () => {
  for (const station of Object.keys(k.stations)) {
    const params = k.stations[station].params;
    const variants = [defaults(station),
      Object.fromEntries(params.map((p) => [p.key, p.key === 'R' ? p.min : p.min])),
      Object.fromEntries(params.map((p) => [p.key, p.key === 'R' ? p.min : p.max]))];
    for (const v of variants) for (const view of [0, 1, 2]) {
      const pv = 'view' in v ? { ...v, view: Math.min(view, params.find((p) => p.key === 'view').max) } : v;
      const a = k.run(pv, { seed: 5, station }), b = k.run(pv, { seed: 5, station });
      assert.equal(JSON.stringify(a), JSON.stringify(b), `${station} deterministic`);
      assert.ok(a.readouts.length > 0 && a.series.length > 0 && a.notes.length > 0 && a.axes.x && a.axes.y);
      for (const s of [...a.series, ...(a.linked?.series ?? [])]) {
        assert.ok(['pmf', 'pdf', 'cdf', 'hist', 'ecdf', 'line', 'points', 'band', 'rule', 'bar', 'segment'].includes(s.kind));
        if (s.y2) assert.ok(s.y2.length === s.y.length && s.y2.every(Number.isFinite), `${station}/${s.id} y2`);
        if (s.x2) assert.ok(s.x2.length === s.x.length && s.x2.every(Number.isFinite), `${station}/${s.id} x2`);
        assert.equal(s.x.length, s.y.length, `${station}/${s.id}`);
        assert.ok(s.x.every(Number.isFinite) && s.y.every(Number.isFinite), `${station}/${s.id} finite`);
      }
    }
    assert.notEqual(JSON.stringify(k.run(defaults(station), { seed: 5, station })), JSON.stringify(k.run(defaults(station), { seed: 6, station })));
  }
  assert.deepEqual(k.meta.lectures, ['L11']);
});

test('contract: randomness only from fixtureUint32', () => {
  for (const f of ['kernel.mjs', 'special.mjs']) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /Math\.random/);
  }
});

test('AC4: small expected counts are flagged, and the band uses the non-degenerate replicates', () => {
  const out = k.run({ n1: 50, p1: 0.05, n2: 50, p2: 0.05, alpha: 0.05, R: 2000 }, { seed: 20261124, station: 'homogeneity' });
  const r = out.readouts.find((x) => x.key === 'rejection-rate');
  const [, hits, valid] = /^(\d+)\/(\d+) rejections/.exec(r.convention).map(Number);
  assert.ok(valid < 2000, 'some replicates are degenerate at n·p = 2.5');
  close(r.observed, hits / valid, 1e-15);
  assert.match(r.convention, /roughly normal/);
  assert.ok(out.notes.some((n) => n.includes('limit of the normal approximation')));
  const big = k.run({ n1: 1000, p1: 0.485, n2: 1000, p2: 0.485, alpha: 0.05, R: 200 }, { seed: 1, station: 'homogeneity' });
  assert.doesNotMatch(big.readouts.find((x) => x.key === 'rejection-rate').convention, /roughly normal/);
});

// ---------------------------------------------------------------- #232: variance of both divisors, nominal level and assumptions
test('#232: Estimation shows bias, variance and MSE for both divisors, equal to an independent computation from the same draws', () => {
  const seed = 232, n = 6, sigma = 1.5, R = 1500, s2 = sigma ** 2;
  const out = k.run({ ...defaults('estimation'), n, sigma, law: 0, R, view: 0 }, { seed, station: 'estimation' });
  const byKey = Object.fromEntries(out.readouts.map((r) => [r.key, r]));
  for (const [suffix, divisor] of [['n', 'n'], ['n1', 'n-1']]) {
    const vals = [];
    for (let r = 0; r < R; r++) vals.push(k.variance(k.sampleOf({ law: 0, mu: 0, sigma, n, seed, stream: 1000 + n, r }), divisor));
    const m = vals.reduce((a, b) => a + b, 0) / R;
    const variance = vals.reduce((a, v) => a + (v - m) ** 2, 0) / (R - 1);
    const mse = vals.reduce((a, v) => a + (v - s2) ** 2, 0) / R;
    close(byKey[`bias-${suffix}`].observed, m - s2, 1e-9, `bias ${divisor}`);
    close(byKey[`var-${suffix}`].observed, variance, 1e-9, `variance ${divisor}`);
    close(byKey[`mse-${suffix}`].observed, mse, 1e-9, `mse ${divisor}`);
    // The decomposition MSE = bias² + variance (variance with the 1/R factor) ties the three rows together.
    close(byKey[`mse-${suffix}`].observed, byKey[`bias-${suffix}`].observed ** 2 + byKey[`var-${suffix}`].observed * (R - 1) / R, 1e-9, `decomposition ${divisor}`);
  }
  const th = k.oracles(n, s2, 0);
  close(byKey['var-n'].theory, th['var-n'].variance, 1e-12);
  close(byKey['var-n1'].theory, th['var-n-1'].variance, 1e-12);
  close(byKey['var-n1'].theory, 2 * s2 ** 2 / (n - 1), 1e-12);
});

test('#232: Confidence shows the nominal level and the assumptions of every method beside its observed coverage', () => {
  for (const target of [0, 1]) {
    const seed = 232, R = 1000, gamma = 0.95, n = 10;
    const out = k.run({ ...defaults('confidence'), n, gamma, target, R, law: 0, view: 0 }, { seed, station: 'confidence' });
    const byKey = Object.fromEntries(out.readouts.map((r) => [r.key, r]));
    const truth = target === 1 ? 1 : 0;
    for (const m of k.METHODS[target === 1 ? 'variance' : 'mean']) {
      let hits = 0;
      for (let r = 0; r < R; r++) {
        const ci = m.build(k.sampleOf({ law: 0, mu: 0, sigma: 1, n, seed, stream: 100 + n, r }), gamma);
        if (ci.lower <= truth && truth <= ci.upper) hits++;
      }
      const cov = byKey[`coverage-${m.id}`];
      assert.equal(cov.observed, hits / R);
      assert.equal(cov.theory, gamma);
      assert.ok(cov.convention.startsWith(`nominal $\\gamma = 0.95$; ${hits}/1000 hits`), cov.convention);
      assert.equal(byKey[`assumptions-${m.id}`].observed, k.ASSUMPTIONS[m.id]);
      assert.match(byKey[`assumptions-${m.id}`].observed, /^Needs /);
    }
  }
});

// ---------------------------------------------------------------- #260: the MSE breakdown and the consistency chart
import { studyNormalVarianceEstimators } from '../../../functional/inference/variance-estimators.mjs';

test('#260: the divisor n + 1 joins n − 1 and n; its theory agrees with the inference module for normal data', () => {
  assert.deepEqual(k.DIVISORS.map((d) => d.tex), ['n - 1', 'n', 'n + 1']);
  for (const [n, s2] of [[5, 1], [12, 2.25]]) {
    const ref = studyNormalVarianceEstimators({ n, R: 4, seed: 1, variance: s2 }).estimators;
    const th = k.oracles(n, s2, 0);
    for (const [key, divisor] of [['var-n-1', 'n-1'], ['var-n', 'n'], ['var-n+1', 'n+1']]) {
      const t = ref.find((e) => e.divisor === divisor).theoretical;
      close(th[key].bias, t.bias, 1e-12, `bias ${divisor}`);
      close(th[key].variance, t.variance, 1e-12, `variance ${divisor}`);
      close(th[key].mse, t.mse, 1e-12, `mse ${divisor}`);
    }
    // For normal data the MSE falls with the divisor: 2σ⁴/(n − 1) > (2n − 1)σ⁴/n² > 2σ⁴/(n + 1)
    assert.ok(th['var-n-1'].mse > th['var-n'].mse && th['var-n'].mse > th['var-n+1'].mse);
    close(th['var-n+1'].mse, 2 * s2 ** 2 / (n + 1), 1e-12);
  }
});

test('#260 AC1: each divisor has a stacked bar of bias² and variance that adds up to its observed MSE, and its formula is written out', () => {
  for (const view of [0, 1, 2]) {
    const out = k.run({ n: 6, sigma: 1.5, law: 0, R: 1000, view }, { seed: 260, station: 'estimation' });
    const by = Object.fromEntries(out.readouts.map((r) => [r.key, r]));
    const [bias2, variance, theory] = ['mse-bias2', 'mse-variance', 'mse-theory'].map((id) => out.linked.series.find((s) => s.id === id));
    assert.equal(bias2.kind, 'bar');
    assert.equal(variance.kind, 'bar');
    assert.deepEqual(bias2.x, [1, 2, 3]);
    assert.deepEqual(out.linked.axes.xTicks.map((t) => t.label), ['$n - 1$', '$n$', '$n + 1$']);
    ['n1', 'n', 'np1'].forEach((suffix, i) => {
      const b = by[`bias-${suffix}`].observed, mse = by[`mse-${suffix}`].observed;
      assert.equal(bias2.y[i], 0);
      close(bias2.y2[i], b * b, 1e-15, `bias² ${suffix}`);
      assert.equal(variance.y[i], bias2.y2[i], 'the variance sits on top of the bias²');
      close(variance.y2[i], mse, 1e-12 * mse, `bar ${suffix} ends at its MSE`);
      // The variance part is the readout's variance with divisor R instead of R − 1
      close(variance.y2[i] - variance.y[i], by[`var-${suffix}`].observed * (1000 - 1) / 1000, 1e-12, `variance ${suffix}`);
      close(theory.y[i], by[`mse-${suffix}`].theory, 1e-15, `theory MSE ${suffix}`);
    });
    // The formula block writes MSE = b² + D out for every divisor, with its theory numbers
    assert.match(out.formula[0], /b\^2 \+ D/);
    const th = k.oracles(6, 2.25, 0);
    for (const [i, d, key] of [[1, 'n - 1', 'var-n-1'], [2, 'n', 'var-n'], [3, 'n + 1', 'var-n+1']]) {
      assert.ok(out.formula[i].startsWith(`d = ${d}:`), out.formula[i]);
      assert.ok(out.formula[i].endsWith(`= ${Number(th[key].mse.toPrecision(4))}`), out.formula[i]);
    }
  }
});

test('#260 AC2: the consistency chart has logarithmic axes and a caption that it illustrates and does not prove', () => {
  const out = k.run({ n: 5, sigma: 1, law: 0, R: 1000, view: 2 }, { seed: 260, station: 'estimation' });
  assert.deepEqual(out.axes.log, { x: true, y: true });
  assert.match(out.axes.caption, /illustrates consistency/);
  assert.match(out.axes.caption, /does not prove it/);
  assert.match(out.notes[0], /illustrates consistency; it does not prove it/);
  for (const suffix of ['n', 'n1', 'np1']) {
    const pts = out.series.find((s) => s.id === `obs-mse-${suffix}`);
    assert.deepEqual(pts.x, k.CONSISTENCY_GRID.map((n) => Number(Math.log10(n).toPrecision(10))));
    // Points are lg of the observed MSE at each n, recomputed independently from the same streams
    const n = 20, j = k.CONSISTENCY_GRID.indexOf(n), d = suffix === 'n' ? n : suffix === 'n1' ? n - 1 : n + 1;
    let mse = 0;
    for (let r = 0; r < 1000; r++) mse += (k.sumSquares(k.sampleOf({ law: 0, mu: 0, sigma: 1, n, seed: 260, stream: 1000 + n, r })) / d - 1) ** 2;
    close(pts.y[j], Math.log10(mse / 1000), 1e-9, `lg MSE at n = 20, ${suffix}`);
    // The MSE falls as n grows: consistent
    assert.ok(pts.y.at(-1) < pts.y[0] - 1.5);
  }
  // On log-log axes the theory line for n − 1 has slope −1 at large n: MSE = 2σ⁴/(n − 1)
  const line = out.series.find((s) => s.id === 'theory-mse-n1');
  const slope = (line.y.at(-1) - line.y.at(-6)) / (line.x.at(-1) - line.x.at(-6));
  close(slope, -1, 0.02, 'slope');
});

test('#260 AC3: the table gives each estimator observed and theoretical bias, variance and MSE with its Monte Carlo error', () => {
  const R = 5000, out = k.run({ n: 8, sigma: 1, law: 0, R, view: 0 }, { seed: 2601, station: 'estimation' });
  const by = Object.fromEntries(out.readouts.map((r) => [r.key, r]));
  const err = (r) => Number(/± ([\d.]+)/.exec(r.convention)[1]);
  for (const suffix of ['n1', 'n', 'np1']) {
    for (const what of ['bias', 'var', 'mse']) {
      const r = by[`${what}-${suffix}`];
      assert.ok(r, `${what}-${suffix}`);
      assert.equal(typeof r.observed, 'number');
      assert.equal(typeof r.theory, 'number');
      assert.match(r.convention, /± [\d.]+ \(4 (Monte Carlo )?SE/, `${what}-${suffix} has its Monte Carlo error`);
      assert.ok(err(r) > 0);
      // The observed value is within its 4-SE Monte Carlo error of the theory
      close(r.observed, r.theory, err(r), `${what}-${suffix}`);
    }
  }
  // The variance's Monte Carlo SE agrees with the inference module's plug-in formula on the same values
  const vals = Float64Array.from({ length: R }, (_, r) => k.sumSquares(k.sampleOf({ law: 0, mu: 0, sigma: 1, n: 8, seed: 2601, stream: 1008, r })) / 9);
  const s = k.summary(vals, 1);
  close(Number((4 * s.varSE).toPrecision(2)), err(by['var-np1']), 1e-12);
});

// ---------------------------------------------------------------- #262: the interval ladder and the running coverage
import { runIntervalStudy } from '../../../functional/inference/interval-study.mjs';

const ladder = (q, seed) => k.run({ ...defaults('confidence'), view: 1, ...q }, { seed, station: 'confidence' });

test('#262 AC1: 100 intervals against a vertical line at the true value; every miss in the signal colour, and counted', () => {
  for (const [target, method] of [[0, 1], [0, 0], [1, 1]]) {
    const seed = 262, q = { n: 8, gamma: 0.9, target, law: 0, R: 1000, method };
    const out = ladder(q, seed);
    const hits = out.series.find((s) => s.id === 'hits'), missed = out.series.find((s) => s.id === 'missed'), truth = out.series.find((s) => s.id === 'truth');
    const value = target === 1 ? 1 : 0;
    assert.equal(truth.kind, 'rule', 'the true value is a vertical line');
    assert.deepEqual(truth.x, [value]);
    for (const s of [hits, missed]) { assert.equal(s.kind, 'segment'); assert.equal(s.x2.length, s.x.length); }
    assert.equal(hits.x.length + missed.x.length, k.LADDER);
    assert.equal(k.LADDER, 100);
    assert.equal(missed.tone, 'accent');
    assert.notEqual(hits.tone, 'accent');
    assert.equal(missed.label, `misses (${missed.x.length} of 100)`);
    // The same 100 intervals, recomputed independently: replicate r is row r + 1; misses are exactly those that leave out the truth
    const m = k.METHODS[target === 1 ? 'variance' : 'mean'][method];
    const rows = new Map();
    for (const s of [hits, missed]) s.y.forEach((y, i) => rows.set(y, { lower: s.x[i], upper: s.x2[i], miss: s === missed }));
    assert.deepEqual([...rows.keys()].sort((a, b) => a - b), Array.from({ length: 100 }, (_, i) => i + 1));
    for (let r = 0; r < 100; r++) {
      const ci = m.build(k.sampleOf({ law: 0, mu: 0, sigma: 1, n: 8, seed, stream: 108, r }), 0.9), row = rows.get(r + 1);
      assert.equal(row.lower, ci.lower);
      assert.equal(row.upper, ci.upper);
      assert.equal(row.miss, !(ci.lower <= value && value <= ci.upper), `replicate ${r + 1}`);
    }
    assert.match(out.readouts[0].convention, new RegExp(`; ${missed.x.length} of the first 100 missed`));
    // The picture is horizontal intervals: the x axis is the value, the y axis the replicate
    assert.equal(out.axes.y, 'replicate');
    assert.deepEqual(out.domain.y, [0, 101]);
  }
});

test('#262 AC2: running coverage against the nominal level and its binomial band; coverage reads hits/R with its error', () => {
  const seed = 2620, R = 2000, gamma = 0.95, q = { n: 10, gamma, target: 0, law: 0, R, method: 1 };
  const out = ladder(q, seed);
  const [band, nominal, running] = ['run-band', 'run-nominal', 'running'].map((id) => out.linked.series.find((s) => s.id === id));
  assert.deepEqual(nominal.y, [gamma, gamma]);
  assert.equal(band.kind, 'band');
  band.x.forEach((r, i) => {
    const b = k.acceptanceBand(r, gamma, 0.001);
    assert.equal(band.y[i], b.lo / r);
    assert.equal(band.y2[i], b.hi / r);
  });
  assert.equal(band.x.at(-1), R);
  // The running coverage ends at hits/R, the same count the coverage study gives for this method
  const [, exact] = k.coverageAt({ n: 10, R, gamma, law: 0, mu: 0, sigma: 1, target: 'mean', seed });
  assert.equal(running.x.at(-1), R);
  assert.equal(running.y.at(-1), exact.hits / R);
  assert.ok(running.x.every((r, i) => i === 0 || r > running.x[i - 1]));
  const lad = out.readouts.find((r) => r.key === 'coverage-ladder');
  assert.equal(lad.observed, exact.hits / R);
  assert.equal(lad.theory, gamma);
  const se = Math.sqrt(exact.coverage * (1 - exact.coverage) / R);
  assert.ok(lad.convention.startsWith(`${exact.hits}/${R} hits ± ${se.toFixed(3)} (Monte Carlo SE)`), lad.convention);
  const w = k.wilsonInterval(exact.hits, R);
  assert.match(lad.convention, new RegExp(`Wilson 95% interval ${w.lower.toFixed(3)}–${w.upper.toFixed(3)}`));
  assert.ok(w.lower < lad.observed && lad.observed < w.upper);
  // The coverage rows of both methods carry their Monte Carlo error too
  for (const r of out.readouts.filter((x) => x.key.startsWith('coverage-') && x.key !== 'coverage-ladder')) assert.match(r.convention, /Monte Carlo error ± 0\.\d{3}/);
});

test('#262 AC2: the Wilson interval agrees with the one the interval-study module reports', () => {
  const study = runIntervalStudy({ distribution: { family: 'normal', params: { mu: 0, sigma: 1 } }, n: 6, repetitions: 400, seed: 7 });
  for (const method of study.methods) for (const level of method.levels) {
    const ref = level.observedCoverageWilsonInterval, w = k.wilsonInterval(ref.successes, ref.trials);
    close(w.lower, ref.lower, 1e-12, `${method.id} ${level.level} lower`);
    close(w.upper, ref.upper, 1e-12, `${method.id} ${level.level} upper`);
  }
});

test('#262 AC3: a method with a violated assumption says so next to its result', () => {
  // The skewed law breaks normality for every method
  const skew = ladder({ n: 30, gamma: 0.95, target: 1, law: 1, R: 1000, method: 1 }, 262);
  assert.match(skew.readouts.find((r) => r.key === 'coverage-ladder').convention, /assumption violated: normality \(the law is skewed\)$/);
  for (const r of skew.readouts.filter((x) => x.key.startsWith('coverage-'))) assert.match(r.convention, /assumption violated: normality/);
  assert.match(skew.notes[0], /assumption is violated here: normality/);
  // A small sample breaks the n > 20 of the normal approximation, not the exact method's
  const small = k.run({ ...defaults('confidence'), n: 8, law: 0, view: 0 }, { seed: 262, station: 'confidence' });
  assert.match(small.readouts.find((r) => r.key === 'coverage-approx-mean').convention, /assumption violated: a large sample/);
  assert.doesNotMatch(small.readouts.find((r) => r.key === 'coverage-t-mean').convention, /assumption violated/);
  // Normal data and n > 20: nothing to flag
  const fine = ladder({ n: 30, gamma: 0.95, target: 0, law: 0, R: 1000, method: 0 }, 262);
  for (const r of fine.readouts.filter((x) => x.key.startsWith('coverage-'))) assert.doesNotMatch(r.convention, /assumption violated/);
  assert.deepEqual(k.violatedAssumptions('chi2-variance', { law: 1, n: 50 }), ['normality (the law is skewed)']);
  assert.deepEqual(k.violatedAssumptions('approx-variance', { law: 1, n: 10 }), ['normality (the law is skewed)', 'a large sample ($n > 20$)']);
  assert.deepEqual(k.violatedAssumptions('t-mean', { law: 0, n: 3 }), []);
});
