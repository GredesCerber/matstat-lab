import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const fixture = () => JSON.parse(readFileSync(new URL('docs/research/study-reference-fixtures.json', root), 'utf8'));
const close = (actual, expected, name) => {
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected), `${name}: nonfinite value`);
  assert.ok(Math.abs(actual - expected) <= 1e-12 + 1e-12 * Math.abs(expected), `${name}: ${actual} != ${expected}`);
};
const factorial = n => { let out = 1; for (let i = 2; i <= n; i++) out *= i; return out; };
// Independent Simpson integration of the elementary normal density, no project or SciPy special functions.
function normalCdf(z) {
  const N = 4000, h = z / N;
  const f = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  let sum = f(0) + f(z);
  for (let i = 1; i < N; i++) sum += (i % 2 ? 4 : 2) * f(i * h);
  return .5 + h * sum / 3;
}
const t4Cdf = x => { const s = x / Math.sqrt(x * x + 4); return .5 + .75 * s - .25 * s ** 3; };

function law(c) {
  const p = c.parameters;
  if (c.family === 'normal') return {
    mean: p.mu, variance: p.sigma ** 2,
    density: x => Math.exp(-.5 * ((x - p.mu) / p.sigma) ** 2) / (p.sigma * Math.sqrt(2 * Math.PI)),
    cdf: x => normalCdf((x - p.mu) / p.sigma),
  };
  if (c.family === 'uniform') return {
    mean: (p.a + p.b) / 2, variance: (p.b - p.a) ** 2 / 12,
    density: x => x >= p.a && x <= p.b ? 1 / (p.b - p.a) : 0,
    cdf: x => Math.max(0, Math.min(1, (x - p.a) / (p.b - p.a))),
  };
  if (c.family === 'exponential') return {
    mean: 1 / p.rate, variance: 1 / p.rate ** 2,
    density: x => x < 0 ? 0 : p.rate * Math.exp(-p.rate * x),
    cdf: x => x <= 0 ? 0 : -Math.expm1(-p.rate * x),
  };
  const mass = k => {
    if (!Number.isInteger(k) || k < 0) return 0;
    if (c.family === 'bernoulli') return k === 0 ? 1 - p.p : k === 1 ? p.p : 0;
    if (c.family === 'binomial') return k > p.trials ? 0 : factorial(p.trials) / (factorial(k) * factorial(p.trials - k)) * p.p ** k * (1 - p.p) ** (p.trials - k);
    return Math.exp(-p.rate) * p.rate ** k / factorial(k);
  };
  return {
    mean: c.family === 'poisson' ? p.rate : (p.trials ?? 1) * p.p,
    variance: c.family === 'poisson' ? p.rate : (p.trials ?? 1) * p.p * (1 - p.p),
    density: mass,
    cdf: x => { let total = 0; for (let k = 0; k <= Math.floor(x); k++) total += mass(k); return total; },
  };
}

function checkLaws(data) {
  for (const c of data.distributions) {
    assert.ok(c.points.length >= 5, c.id);
    const expected = law(c);
    close(c.mean, expected.mean, `${c.id}/mean`);
    close(c.variance, expected.variance, `${c.id}/variance`);
    for (const row of c.points) {
      close(row.densityOrMass, expected.density(row.x), `${c.id}/density(${row.x})`);
      close(row.cdf, expected.cdf(row.x), `${c.id}/cdf(${row.x})`);
    }
  }
}

test('#274: independent provenance, finite data and predeclared tolerances cover all six distribution families', () => {
  const d = fixture();
  assert.equal(d.schema, 'statum-study-reference/v1');
  assert.deepEqual(d.provenance.versions, { scipy: '1.17.0', numpy: '2.5.5' });
  assert.equal(d.provenance.rng, 'numpy.random.Generator(PCG64)');
  assert.equal(d.provenance.seed, 9);
  assert.equal(d.provenance.networkDuringGeneration, false);
  assert.deepEqual(d.tolerance, { absolute: 1e-12, relative: 1e-12 });
  assert.deepEqual([...new Set(d.distributions.map(c => c.family))].sort(), ['bernoulli', 'binomial', 'exponential', 'normal', 'poisson', 'uniform']);
  const source = readFileSync(new URL('docs/research/generate-study-fixtures.py', root), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(d.provenance.generatorSha256, createHash('sha256').update(source).digest('hex'));
  assert.ok(d.sources.length >= 6 && d.sources.every(s => /^https:\/\/(docs.scipy.org|numpy.org)\//.test(s)));
  const finite = value => {
    if (typeof value === 'number') assert.ok(Number.isFinite(value));
    else if (value && typeof value === 'object') Object.values(value).forEach(finite);
  };
  finite(d);
});

test('#274: SciPy density/mass, CDF and moments agree with independent elementary formulas including support edges', () => checkLaws(fixture()));

test('#274: all three normal-variance divisors cover the required consistency sizes with correct risk', () => {
  const rows = fixture().varianceRisk;
  assert.equal(rows.length, 18);
  for (const n of [5, 10, 20, 50, 100, 500]) {
    const group = rows.filter(r => r.n === n);
    assert.deepEqual(group.map(r => r.divisor), ['n-1', 'n', 'n+1']);
    for (const r of group) {
      assert.equal(r.populationVariance, 4);
      const denominator = r.divisor === 'n-1' ? n - 1 : r.divisor === 'n' ? n : n + 1;
      const bias = 4 * ((n - 1) / denominator - 1);
      const variance = 32 * (n - 1) / denominator ** 2;
      close(r.bias, bias, `${n}/${r.divisor}/bias`);
      close(r.variance, variance, `${n}/${r.divisor}/variance`);
      close(r.mse, variance + bias * bias, `${n}/${r.divisor}/mse`);
    }
    assert.ok(group[2].mse < group[1].mse && group[1].mse < group[0].mse, `n=${n}: risk ordering`);
  }
});

test('#274: exact normal coverage distinguishes plug-in z from t, with independent df=4 anchors', () => {
  const rows = fixture().exactNormalCoverage;
  assert.equal(rows.length, 36);
  for (const n of [5, 20, 100]) for (const confidence of [.9, .95, .99]) {
    const group = rows.filter(r => r.n === n && r.confidence === confidence);
    assert.deepEqual(group.map(r => r.method), ['z-known', 'z-estimated', 'student-t', 'chebyshev-known']);
    for (const r of group) {
      assert.ok(r.expectedWidth > 0 && r.coverage > 0 && r.coverage <= 1);
      if (r.method === 'z-known' || r.method === 'student-t') close(r.coverage, confidence, `${n}/${r.method}/coverage`);
      if (r.method === 'z-estimated') assert.ok(r.coverage < confidence);
      if (r.method === 'chebyshev-known') {
        close(r.critical, 1 / Math.sqrt(1 - confidence), 'Chebyshev critical');
        close(r.coverage, 2 * normalCdf(r.critical) - 1, 'Chebyshev normal coverage');
        assert.ok(r.coverage >= confidence);
      }
      if (n === 5 && (r.method === 'z-estimated' || r.method === 'student-t')) close(r.coverage, 2 * t4Cdf(r.critical) - 1, `t4/${r.method}`);
    }
  }
});

test('#274: seeded Monte Carlo coverage has exact binomial confidence intervals, prediction bands and explicit assumptions', () => {
  const d = fixture();
  assert.equal(d.monteCarloCoverage.length, 24);
  for (const r of d.monteCarloCoverage) {
    assert.equal(r.seed, 9);
    assert.equal(r.n, 5);
    assert.equal(r.repetitions, r.family === 'normal' ? 10000 : 100000);
    assert.ok(Number.isInteger(r.hits) && r.hits >= 0 && r.hits <= r.repetitions);
    close(r.coverage, r.hits / r.repetitions, `${r.id}/coverage`);
    close(r.mcse, Math.sqrt(r.coverage * (1 - r.coverage) / r.repetitions), `${r.id}/mcse`);
    assert.equal(r.confidenceInterval.method, 'Clopper-Pearson');
    assert.equal(r.confidenceInterval.level, .999);
    assert.ok(r.confidenceInterval.lower <= r.coverage && r.confidenceInterval.upper >= r.coverage);
    assert.equal(r.normalitySatisfied, r.family === 'normal');
    assert.equal(r.guarantee, r.method === 'chebyshev-known' ? 'finite-variance-bound' : r.family === 'normal' && r.method !== 'z-estimated' ? 'normal-exact' : 'none');
    assert.equal(r.preview.length, 3);
    for (const interval of r.preview) {
      assert.equal(interval.sample.length, r.n);
      const mean = interval.sample.reduce((a, x) => a + x, 0) / r.n;
      const s = Math.sqrt(interval.sample.reduce((a, x) => a + (x - mean) ** 2, 0) / (r.n - 1));
      const half = r.critical * (['z-estimated', 'student-t'].includes(r.method) ? s : r.populationSigma) / Math.sqrt(r.n);
      close(interval.lower, mean - half, `${r.id}/lower`);
      close(interval.upper, mean + half, `${r.id}/upper`);
      assert.equal(interval.hit, interval.lower <= r.populationMean && r.populationMean <= interval.upper);
      assert.ok(interval.lower < interval.upper);
    }
    if (r.hits === r.repetitions) {
      close(r.confidenceInterval.lower, ((1 - .999) / 2) ** (1 / r.repetitions), `${r.id}/all-hit Clopper-Pearson`);
      assert.equal(r.confidenceInterval.upper, 1);
    }
    if (r.family === 'normal') {
      const expected = d.exactNormalCoverage.find(x => x.n === r.n && x.confidence === r.confidence && x.method === r.method);
      close(r.predictionBand.expectedCoverage, expected.coverage, `${r.id}/band target`);
      assert.equal(r.predictionBand.level, .999);
      assert.ok(r.predictionBand.lowerHits <= r.hits && r.hits <= r.predictionBand.upperHits, `${r.id}: outside predeclared binomial band`);
    } else assert.equal(r.predictionBand, null, 'skewed-data coverage is not a nominal-level guarantee');
  }
});

test('#274: a corrupted numeric reference is rejected', () => {
  const d = fixture();
  d.distributions.find(c => c.family === 'exponential').points[0].cdf += .01;
  assert.throws(() => checkLaws(d), /cdf/);
});
