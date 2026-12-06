import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { create, DistributionError } from '../../../src/functional/statistics/distributions.mjs';

const fixture = JSON.parse(await readFile(new URL('./fixtures/distributions.json', import.meta.url), 'utf8'));
const parameters = (record) => record.family === 'binomial'
  ? { n: record.parameters.trials, p: record.parameters.p }
  : record.parameters;
const close = (actual, expected, label) => {
  assert.ok(Number.isFinite(actual), `${label}: expected finite value, got ${actual}`);
  assert.ok(Math.abs(actual - expected) <= 1e-12, `${label}: ${actual} != ${expected}`);
};

test('six distributions match checked fixture density/mass, CDF and moments including support edges', () => {
  const families = new Set();
  for (const record of fixture.distributions) {
    const distribution = create(record.family, parameters(record));
    families.add(record.family);
    const ordinate = record.kind === 'density' ? distribution.pdf : distribution.pmf;
    assert.equal(typeof ordinate, 'function', `${record.family} exposes the fixture measure`);
    assert.ok(record.points.length >= 5, `${record.id} exercises five points`);
    for (const point of record.points) {
      close(ordinate(point.x), point.densityOrMass, `${record.id} density/mass(${point.x})`);
      close(distribution.cdf(point.x), point.cdf, `${record.id} cdf(${point.x})`);
    }
    close(distribution.moments.mean, record.mean, `${record.id} mean`);
    close(distribution.moments.variance, record.variance, `${record.id} variance`);
  }
  assert.deepEqual([...families].sort(), ['bernoulli', 'binomial', 'exponential', 'normal', 'poisson', 'uniform']);
});

test('invalid named parameters fail with their accepted range', () => {
  const invalid = [
    ['normal', { mu: 0, sigma: 0 }, /sigma.*> 0/i],
    ['uniform', { a: 2, b: 2 }, /a.*< b/i],
    ['exponential', { rate: 0 }, /rate.*> 0/i],
    ['bernoulli', { p: 1.1 }, /p.*\[0, 1\]/i],
    ['binomial', { n: 2.5, p: 0.5 }, /n.*non-negative safe integer/i],
    ['poisson', { rate: -1 }, /rate.*>= 0/i],
  ];
  for (const [family, params, message] of invalid) {
    assert.throws(() => create(family, params), (error) => error instanceof DistributionError && message.test(error.message), family);
  }
});

test('discrete numerical parameter limits are explicit and sampler draws stay defined', () => {
  assert.throws(() => create('binomial', { n: 1_000_001, p: 0.5 }), (error) => error instanceof DistributionError && /n.*1,000,000/i.test(error.message));
  assert.throws(() => create('poisson', { rate: 1_000_001 }), (error) => error instanceof DistributionError && /rate.*1,000,000/i.test(error.message));
  const binomial = create('binomial', { n: 1_000_000, p: 0.5 });
  const poisson = create('poisson', { rate: 1_000_000 });
  for (const value of [binomial.sample(42, 0), poisson.sample(42, 0)]) assert.ok(Number.isFinite(value));
});

test('NaN query points return NaN consistently without entering special-function loops', () => {
  for (const [family, params, ordinate] of [
    ['normal', { mu: 0, sigma: 1 }, 'pdf'],
    ['uniform', { a: 0, b: 1 }, 'pdf'],
    ['binomial', { n: 5, p: 0.5 }, 'pmf'],
    ['poisson', { rate: 4 }, 'pmf'],
  ]) {
    const distribution = create(family, params);
    assert.ok(Number.isNaN(distribution.cdf(NaN)), `${family} cdf`);
    assert.ok(Number.isNaN(distribution.sf(NaN)), `${family} sf`);
    assert.ok(Number.isNaN(distribution[ordinate](NaN)), `${family} density/mass`);
    assert.ok(Number.isNaN(distribution[ordinate === 'pdf' ? 'logpdf' : 'logpmf'](NaN)), `${family} log density/mass`);
  }
});

test('Poisson support endpoints include infinities without incomplete-gamma iteration', () => {
  const poisson = create('poisson', { rate: 4 });
  assert.equal(poisson.cdf(-Infinity), 0);
  assert.equal(poisson.cdf(Infinity), 1);
  assert.equal(poisson.sf(-Infinity), 1);
  assert.equal(poisson.sf(Infinity), 0);
  assert.equal(poisson.pmf(-Infinity), 0);
  assert.equal(poisson.pmf(Infinity), 0);
  assert.equal(poisson.logpmf(-Infinity), -Infinity);
  assert.equal(poisson.logpmf(Infinity), -Infinity);
});

test('seeded draws replay across stream calls and match mean and variance within four standard errors', () => {
  const cases = [
    ['normal', { mu: 2, sigma: 3 }, 2, 9, 3 * 3 ** 4],
    ['uniform', { a: -2, b: 4 }, 1, 3, 6 ** 4 / 80],
    ['exponential', { rate: 0.5 }, 2, 4, 9 / (0.5 ** 4)],
    ['bernoulli', { p: 0.3 }, 0.3, 0.21, 0.3 * 0.7 * (0.7 ** 3 + 0.3 ** 3)],
    ['binomial', { n: 10, p: 0.25 }, 2.5, 1.875, 3 * 1.875 ** 2 + 1.875 * (1 - 6 * 0.25 * 0.75)],
    ['poisson', { rate: 4 }, 4, 4, 4 + 3 * 4 ** 2],
  ];
  const size = 100_000, seed = 42;
  for (const [family, params, mean, variance, fourth] of cases) {
    const distribution = create(family, params);
    const values = distribution.sampleMany(seed, size);
    assert.deepEqual(values.slice(0, 3), distribution.sampleMany(seed, 3), `${family} replay prefix`);
    assert.equal(values[size - 1], distribution.sample(seed, size - 1), `${family} replay at index ${size - 1}`);
    const whole = distribution.sampleMany(seed, 100);
    const split = Float64Array.from([...distribution.sampleMany(seed, 37), ...distribution.sampleMany(seed, 63, { startIndex: 37 })]);
    assert.deepEqual(whole, split, `${family} stream chunks preserve draw indexes`);
    const sampleMean = values.reduce((sum, value) => sum + value, 0) / size;
    const sumSquares = values.reduce((sum, value) => sum + (value - sampleMean) ** 2, 0);
    const sampleVariance = sumSquares / (size - 1);
    const meanSe = Math.sqrt(variance / size);
    const varianceSe = Math.sqrt((fourth - ((size - 3) / (size - 1)) * variance ** 2) / size);
    assert.ok(Math.abs(sampleMean - mean) <= 4 * meanSe, `${family} mean ${sampleMean}, expected ${mean} ± ${4 * meanSe}`);
    assert.ok(Math.abs(sampleVariance - variance) <= 4 * varianceSe, `${family} variance ${sampleVariance}, expected ${variance} ± ${4 * varianceSe}`);
  }
});

test('discrete CDF is right-continuous at integer support and uses floor for fractional x', () => {
  const binomial = create('binomial', { n: 4, p: 0.5 });
  const poisson = create('poisson', { rate: 2 });
  assert.equal(binomial.pmf(1.5), 0);
  assert.equal(binomial.cdf(1.5), binomial.cdf(1));
  assert.equal(poisson.pmf(2.5), 0);
  assert.equal(poisson.cdf(2.5), poisson.cdf(2));
});

test('large Binomial and Poisson tails keep Loader-form accuracy without exp(-rate) underflow', () => {
  const binomial = create('binomial', { n: 1_000_000, p: 0.5 });
  const rareBinomial = create('binomial', { n: 1_000_000, p: 0.000001 });
  const poisson = create('poisson', { rate: 1_000_000 });
  for (const [distribution, points] of [
    [binomial, [[499_000, 0.00010798197801891516, 0.02280414993269104], [500_000, 0.0007978843613317501, 0.5003989421806658], [501_000, 0.00010798197801891516, 0.9773038320453279]]],
    [rareBinomial, [[1, 0.3678796251112702, 0.7357588823429153], [5, 0.0030656451486279906, 0.9994058213137257]]],
    [poisson, [[999_000, 0.000242051415050649, 0.1587762998117256], [1_000_000, 0.00039894224715624404, 0.5002659614862837], [1_001_000, 0.0002418901012017414, 0.8414656709634282]]],
  ]) {
    for (const [x, mass, cdf] of points) {
      close(distribution.pmf(x), mass, `pmf(${x})`);
      close(distribution.cdf(x), cdf, `cdf(${x})`);
    }
  }
  assert.equal(create('poisson', { rate: 1_000 }).pmf(1_000) > 0, true);
});

test('degenerate point masses sample exactly and sampler bounds reject invalid requests', () => {
  for (const [family, params, point] of [
    ['bernoulli', { p: 0 }, 0], ['bernoulli', { p: 1 }, 1],
    ['binomial', { n: 0, p: 0.7 }, 0], ['binomial', { n: 5, p: 0 }, 0],
    ['binomial', { n: 5, p: 1 }, 5], ['poisson', { rate: 0 }, 0],
  ]) {
    const distribution = create(family, params);
    assert.deepEqual(distribution.sampleMany(42, 12), new Float64Array(12).fill(point));
  }
  const model = create('uniform', { a: 0, b: 1 });
  assert.throws(() => model.sample(-1, 0), { code: 'INVALID_SEED' });
  assert.throws(() => model.sample(42, -1), { code: 'INVALID_INDEX' });
  assert.throws(() => model.sampleMany(42, 2_000_001), { code: 'INVALID_SIZE' });
  assert.throws(() => model.sampleMany(42, 2, { startIndex: 0xffff_ffff }), { code: 'INVALID_INDEX' });
});
