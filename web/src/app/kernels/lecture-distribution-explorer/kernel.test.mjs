import test from 'node:test';
import assert from 'node:assert/strict';
import { run, lawFor, kolmogorovDistance, kolmogorovArgmax, binCount, checkText, stations, TYPED, BERNOULLI } from './kernel.mjs';
import { choicesOf } from '../../stations/autoplay-math.mjs';

const mean = (xs) => xs.reduce((s, v) => s + v, 0) / xs.length;
const readout = (r, key) => r.readouts.find((x) => x.key === key);

test('the same params and seed give the same sample; another seed gives another', () => {
  const a = run({ law: 0, n: 400 }, { seed: 7 });
  const b = run({ law: 0, n: 400 }, { seed: 7 });
  const c = run({ law: 0, n: 400 }, { seed: 8 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(readout(a, 'mean').observed, readout(c, 'mean').observed);
});

test('built-in laws: x̄ and s² land within a few standard errors of MX and DX', () => {
  const cases = [
    { law: 0, a: 2, sigma: 3 }, { law: 1, lo: -1, hi: 4 }, { law: 2, lambda: 0.5 },
    { law: 3, m: 20, p: 0.3 }, { law: 4, lambda: 4 },
  ];
  for (const q of cases) {
    const n = 20000, r = run({ ...q, n }, { seed: 11 }), L = lawFor({ a: 0, sigma: 1, lo: 0, hi: 1, lambda: 1, m: 10, p: 0.3, ...q });
    const m = readout(r, 'mean'), v = readout(r, 'var');
    assert.equal(m.theory, Number(L.mean.toPrecision(6)));
    assert.ok(Math.abs(m.observed - L.mean) < 4 * Math.sqrt(L.variance / n), `mean of law ${q.law}`);
    assert.ok(Math.abs(v.observed / L.variance - 1) < 0.08, `variance of law ${q.law}`);
  }
});

test('continuous laws: histogram heights are a density (area 1); the pdf and CDF come with the ECDF', () => {
  const r = run({ law: 2, lambda: 1, n: 3000 }, { seed: 3 });
  const hist = r.series.find((s) => s.id === 'hist');
  const h = hist.x[1] - hist.x[0];
  assert.ok(Math.abs(hist.y.reduce((s, y) => s + y * h, 0) - 1) < 1e-3);
  assert.equal(hist.x.length, binCount(3000));
  assert.ok(r.series.some((s) => s.id === 'pdf'));
  assert.deepEqual(r.linked.series.map((s) => s.id).sort(), ['cdf', 'ecdf', 'ks']);
  assert.equal(run({ law: 2, n: 3000, bins: 12 }, { seed: 3 }).series.find((s) => s.id === 'hist').x.length, 12);
});

test('discrete laws: relative frequencies sum to 1 and the masses sit on the same values', () => {
  const r = run({ law: 3, m: 8, p: 0.4, n: 2000 }, { seed: 5 });
  const hist = r.series.find((s) => s.id === 'hist'), pmf = r.series.find((s) => s.id === 'pdf');
  assert.ok(Math.abs(hist.y.reduce((s, y) => s + y, 0) - 1) < 1e-4);
  assert.deepEqual(pmf.x, hist.x.map((x) => x + 0.5));
});

test('a typed law is a source: discrete and continuous', () => {
  const d = run({ law: TYPED, n: 5000, custom: '0 1 2 | 0.2 0.5 0.3' }, { seed: 2 });
  assert.equal(readout(d, 'mean').theory, 1.1);
  assert.ok(Math.abs(readout(d, 'mean').observed - 1.1) < 0.05);
  const c = run({ law: TYPED, n: 5000, custom: '2x on [0, 1]' }, { seed: 2 });
  assert.ok(Math.abs(readout(c, 'mean').theory - 2 / 3) < 1e-4);
  assert.ok(c.series.some((s) => s.kind === 'pdf'));
  assert.match(checkText('distribution', 'custom', '0 1 | 0.5 0.4').message, /add up to 0.9/);
  assert.equal(checkText('distribution', 'custom', '0 1 | 0.5 0.5'), null);
  assert.equal(stations.distribution.texts[0].when.law[0], TYPED);
});

test('the Kolmogorov distance: below its 99.9% band for the true law, far above it for a wrong one', () => {
  const r = run({ law: 0, n: 2000 }, { seed: 9 });
  const ks = readout(r, 'ks');
  assert.ok(ks.observed < 1.95 / Math.sqrt(2000));
  const sorted = Float64Array.from({ length: 1000 }, (_, i) => (i + 0.5) / 1000);
  assert.ok(Math.abs(kolmogorovDistance(sorted, (x) => Math.min(1, Math.max(0, x)))) < 1e-3);
  assert.ok(kolmogorovDistance(sorted, (x) => Math.min(1, Math.max(0, x * x))) > 0.2);
  // A discrete law uses F(x−) on the lower side: a perfect sample of a fair coin has distance 0.
  const coin = lawFor({ law: TYPED, custom: '0 1 | 0.5 0.5' });
  assert.equal(kolmogorovDistance(Float64Array.from([0, 0, 1, 1]), coin.cdf), 0);
});

test('the Kolmogorov marker sits where D is reached, on the ECDF chart, and its value is the readout', () => {
  // A continuous law: the sup is reached at a sample point, and the marker is a vertical rule there
  const r = run({ law: 2, lambda: 1, n: 300 }, { seed: 4 });
  const marker = r.linked.series.find((s) => s.id === 'ks');
  assert.equal(marker.kind, 'rule');
  assert.equal(marker.x.length, 1);
  assert.equal(marker.y[0], 0);
  assert.match(readout(r, 'ks').convention, /^reached at \$x = /);
  // The marker is the argmax of |F_n − F| on the sample, and its D is the readout
  const L = lawFor({ law: 2, lambda: 1 });
  const sorted = Float64Array.from(Array.from({ length: 300 }, (_, i) => L.draw(4, i)).sort((a, b) => a - b));
  const at = kolmogorovArgmax(sorted, L.cdf);
  assert.equal(marker.x[0], Number(at.at.toPrecision(6)));
  assert.equal(readout(r, 'ks').observed, Number(at.d.toPrecision(6)));
  // A discrete law: the marker sits on a support point (a jump of F_n or F)
  const d = run({ law: 4, lambda: 3, n: 500 }, { seed: 6 });
  const dm = d.linked.series.find((s) => s.id === 'ks');
  assert.ok(Number.isInteger(dm.x[0]));
});

test('kolmogorovArgmax: the point and the side where the sup is reached', () => {
  const uniform = { cdf: (x) => Math.min(1, Math.max(0, x)) };
  // Sample 0.1, 0.4, 0.7 against U(0, 1): the largest gap is 0.3 just after 0.7, on the right of the jump at 0.7
  const up = kolmogorovArgmax([0.1, 0.4, 0.7], uniform.cdf);
  assert.ok(Math.abs(up.d - 0.3) < 1e-12);
  assert.equal(up.at, 0.7);
  assert.equal(up.limit, 'right');
  // Sample 0.9, 0.95, 0.99: the gap 0.9 is F(0.9−) = 0.9 at the first point, on the left of the jump
  const low = kolmogorovArgmax([0.9, 0.95, 0.99], uniform.cdf);
  assert.ok(Math.abs(low.d - 0.9) < 1e-12);
  assert.equal(low.at, 0.9);
  assert.equal(low.limit, 'left');
  assert.equal(kolmogorovDistance([0.9, 0.95, 0.99], uniform.cdf), low.d);
});

test('the formula shows x̄ next to MX and s² next to DX; a bad n is refused', () => {
  const r = run({ law: 1, lo: 0, hi: 2, n: 100 }, { seed: 1 });
  assert.match(r.formula[1], /\\bar\{x\}.*MX = 1/);
  assert.match(r.formula[2], /s\^2.*DX = 0\.3333/);
  assert.throws(() => run({ n: 1 }), /n must be/);
  assert.throws(() => run({ law: 1, lo: 1, hi: 1 }), /right end/);
  assert.ok(mean([1, 2, 3]) === 2);
});

// ---------------------------------------------------------------- #253: the six laws, P(X = k), both variance divisors
/** Whether a parameter shows under the current parameters (the host's `applies`, kernel-contract.ts). */
const holds = (when, q) => !when || (Array.isArray(when) ? when.some((w) => holds(w, q)) : Object.entries(when).every(([k, vs]) => vs.includes(q[k])));
const controlsFor = (law) => stations.distribution.params.filter((p) => p.key !== 'law' && holds(p.when, { law }))
  .map((p) => `${p.key}:${p.min}..${p.max}`);

test('#253 AC1: the picker offers the six laws (and the typed law) without moving the saved indices', () => {
  const choice = choicesOf(stations.distribution.params.find((p) => p.key === 'law'));
  assert.deepEqual(choice.options.map((o) => `${o.value} ${o.label}`),
    ['0 normal', '1 uniform', '2 exponential', '3 binomial', '4 Poisson', '5 typed', '6 Bernoulli']);
  assert.equal(TYPED, 5);
  assert.equal(BERNOULLI, 6);
});

test('#253 AC1: each law shows exactly its own parameters, with their allowed ranges', () => {
  const common = ['n:10..20000'];
  assert.deepEqual(controlsFor(0), ['a:-10..10', 'sigma:0.1..10', ...common, 'bins:0..60']);
  assert.deepEqual(controlsFor(1), ['lo:-10..10', 'hi:-10..10', ...common, 'bins:0..60']);
  assert.deepEqual(controlsFor(2), ['lambda:0.1..20', ...common, 'bins:0..60']);
  assert.deepEqual(controlsFor(3), ['m:1..100', 'p:0.01..0.99', ...common]);
  assert.deepEqual(controlsFor(4), ['lambda:0.1..20', ...common]);
  assert.deepEqual(controlsFor(BERNOULLI), ['p:0.01..0.99', ...common]);
  // The typed law takes its text instead of numeric parameters
  assert.deepEqual(controlsFor(TYPED), [...common, 'bins:0..60']);
  assert.ok(holds(stations.distribution.texts[0].when, { law: TYPED }) && !holds(stations.distribution.texts[0].when, { law: BERNOULLI }));
});

test('#253 AC1: Bernoulli(p) is a law of its own: values 0 and 1, MX = p, DX = p(1 − p)', () => {
  const L = lawFor({ law: BERNOULLI, p: 0.3 });
  assert.equal(L.kind, 'discrete');
  assert.deepEqual(L.values, [0, 1]);
  assert.deepEqual(L.probs.map((v) => Number(v.toFixed(12))), [0.7, 0.3]);
  assert.equal(L.mean, 0.3);
  assert.ok(Math.abs(L.variance - 0.21) < 1e-15);
  const r = run({ law: BERNOULLI, p: 0.3, n: 20000 }, { seed: 4 });
  const freq = r.series.find((s) => s.id === 'hist');
  assert.equal(freq.y.length, 2);
  assert.ok(Math.abs(readout(r, 'mean').observed - 0.3) < 4 * Math.sqrt(0.21 / 20000));
  assert.match(r.formula[0], /P\(X = 1\) = p/);
});

test('#253 AC2: Poisson(3): observed frequencies next to P(X = k), labelled as a probability, not a density', () => {
  const r = run({ law: 4, lambda: 3, n: 2000 }, { seed: 12 });
  const freq = r.series.find((s) => s.id === 'hist'), theory = r.series.find((s) => s.id === 'pdf');
  assert.equal(freq.kind, 'hist');
  assert.match(freq.label, /frequencies/);
  assert.match(theory.label, /^probability \$P\(X = k\)\$ of the Poisson law/);
  assert.doesNotMatch(theory.label, /density|mass/);
  // The bars sit on the same k as P(X = k), and P(X = k) is e^{-3} 3^k / k!
  assert.deepEqual(theory.x, freq.x.map((x) => x + 0.5));
  theory.x.forEach((k, j) => {
    let f = 1; for (let i = 2; i <= k; i++) f *= i;
    assert.ok(Math.abs(theory.y[j] - Math.exp(-3) * 3 ** k / f) < 1e-6, `P(X = ${k})`);
  });
  assert.equal(r.axes.y, 'probability');
  const caption = r.notes[0];
  assert.match(caption, /probability/);
  assert.match(caption, /not a density/);
  // Every discrete law says probability; a continuous one says density
  for (const law of [3, BERNOULLI]) assert.match(run({ law, n: 300 }, { seed: 1 }).series.find((s) => s.id === 'pdf').label, /^probability \$P\(X = k\)\$/);
  assert.match(run({ law: TYPED, n: 300, custom: '0.5 1.5 | 0.4 0.6' }, { seed: 1 }).series.find((s) => s.id === 'pdf').label, /^probability \$P\(X = x_k\)\$/);
  const c = run({ law: 0, n: 300 }, { seed: 1 });
  assert.equal(c.axes.y, 'density');
  assert.match(c.series.find((s) => s.id === 'pdf').label, /^density/);
});

test('#253 AC3: every row of the moments table is marked sample or theory; the variance appears with both divisors', () => {
  for (const q of [{ law: 0, a: 1, sigma: 2 }, { law: 4, lambda: 3 }, { law: BERNOULLI, p: 0.4 }]) {
    const n = 50, r = run({ ...q, n }, { seed: 3 });
    for (const row of r.readouts) {
      assert.match(row.label, /\(sample\)/, `${row.key} marks its sample value`);
      if (row.theory != null) assert.match(row.label, /\(theory\)/, `${row.key} marks its theory value`);
    }
    // The two divisors, recomputed from the same draws
    const L = lawFor({ a: 0, sigma: 1, lambda: 1, p: 0.3, ...q });
    const x = Array.from({ length: n }, (_, i) => L.draw(3, i)), m = mean(x), ss = x.reduce((s, v) => s + (v - m) ** 2, 0);
    const v1 = readout(r, 'var'), vn = readout(r, 'var-n');
    assert.match(v1.label, /divisor \$n - 1\$/);
    assert.match(vn.label, /divisor \$n\$/);
    assert.equal(v1.observed, Number((ss / (n - 1)).toPrecision(6)));
    assert.equal(vn.observed, Number((ss / n).toPrecision(6)));
    assert.equal(v1.theory, Number(L.variance.toPrecision(6)));
    assert.equal(vn.theory, v1.theory);
    assert.match(v1.convention, /unbiased/);
    assert.match(vn.convention, /biased.*\\frac\{n - 1\}\{n\} DX/);
    // Both divisors are written out in the live formula
    assert.ok(r.formula.some((l) => l.startsWith('s^2 = \\dfrac{1}{n - 1}')));
    assert.ok(r.formula.some((l) => l.startsWith('s_n^2 = \\dfrac{1}{n}')));
  }
});
