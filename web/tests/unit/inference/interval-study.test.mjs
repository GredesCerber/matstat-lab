import assert from 'node:assert/strict';
import test from 'node:test';
import { runIntervalStudy } from '../../../src/functional/inference/interval-study.mjs';
import { create } from '../../../src/functional/statistics/distributions.mjs';

const normalInput = {
  distribution: { family: 'normal', params: { mu: 0, sigma: 1 } },
  n: 5,
  repetitions: 10_000,
  seed: 9,
};

const byId = (study, id) => study.methods.find((method) => method.id === id);
const atLevel = (method, level) => method.levels.find((result) => result.level === level);

test('Normal n=5 indexed study distinguishes z-estimated from exact Student t coverage', () => {
  const study = runIntervalStudy(normalInput);
  const zEstimated = atLevel(byId(study, 'z-estimated-sigma'), 0.95);
  const student = atLevel(byId(study, 'student-t'), 0.95);

  assert.equal(zEstimated.hitCount, 8_826);
  assert.equal(student.hitCount, 9_508);
  assert.ok(zEstimated.observedCoverage < 0.90, 'estimated-sigma z interval undercovers clearly');
  assert.equal(student.nominalBinomialBand.lowerHits, 9_457);
  assert.equal(student.nominalBinomialBand.upperHits, 9_542);
  assert.equal(student.nominalBinomialBand.appliesUnderMethodAssumptions, true);
  assert.equal(student.withinNominalBinomialBand, true);
  assert.equal(zEstimated.nominalBinomialBand.appliesUnderMethodAssumptions, false);
  assert.equal(zEstimated.withinNominalBinomialBand, false);
  assert.ok(Math.abs(student.criticalValue - 2.7764451051977987) < 1e-11);
});

test('every method and confidence level returns the first intervals, all running coverages, and mean width', () => {
  const study = runIntervalStudy(normalInput);
  assert.deepEqual(study.levels, [0.9, 0.95, 0.99]);
  assert.deepEqual(study.methods.map((method) => method.id), [
    'z-known-sigma', 'z-estimated-sigma', 'student-t', 'chebyshev',
  ]);
  for (const method of study.methods) {
    assert.equal(method.levels.length, 3);
    for (const result of method.levels) {
      assert.equal(result.firstIntervals.length, 100);
      assert.deepEqual(result.firstIntervals.map((interval) => interval.repetition), Array.from({ length: 100 }, (_, i) => i));
      assert.ok(result.firstIntervals.every((interval) => typeof interval.coversMean === 'boolean'));
      assert.equal(result.runningCoverage.length, normalInput.repetitions);
      assert.equal(result.runningCoverage.at(-1), result.observedCoverage);
      assert.equal(result.observedCoverage, result.hitCount / normalInput.repetitions);
      assert.ok(result.runningCoverage.every((coverage) => coverage >= 0 && coverage <= 1));
      assert.ok(Number.isFinite(result.meanWidth) && result.meanWidth > 0);
      assert.equal(result.nominalBinomialBand.confidenceLevel, 0.95);
      assert.equal(result.nominalBinomialBand.referenceProbability, result.level);
    }
  }
  const knownZ = atLevel(byId(study, 'z-known-sigma'), 0.95);
  const chebyshev = atLevel(byId(study, 'chebyshev'), 0.95);
  assert.ok(Math.abs(knownZ.criticalValue - 1.959963984540054) < 1e-12);
  assert.equal(knownZ.nominalBinomialBand.appliesUnderMethodAssumptions, true);
  assert.equal(chebyshev.nominalBinomialBand.appliesUnderMethodAssumptions, false);
  assert.ok(Math.abs(knownZ.meanWidth - 2 * knownZ.criticalValue / Math.sqrt(normalInput.n)) < 1e-12);
  assert.ok(Math.abs(chebyshev.meanWidth - 2 / Math.sqrt(normalInput.n * 0.05)) < 1e-12);
});

test('assumption flags distinguish exact, approximate, and lower-bound coverage claims', () => {
  const normal = runIntervalStudy(normalInput);
  assert.equal(byId(normal, 'z-known-sigma').assumptions.coverageGuarantee, 'exact-under-specified-normal-model');
  assert.equal(byId(normal, 'z-estimated-sigma').assumptions.coverageGuarantee, 'approximate-not-guaranteed');
  assert.equal(byId(normal, 'student-t').assumptions.coverageGuarantee, 'exact-under-specified-normal-model');
  assert.equal(byId(normal, 'chebyshev').assumptions.coverageGuarantee, 'at-least-nominal-under-iid-finite-variance');
  assert.equal(byId(normal, 'chebyshev').assumptions.normality, 'not-required');

  const exponential = runIntervalStudy({
    distribution: { family: 'exponential', params: { rate: 1 } },
    n: 5,
    repetitions: 1_000,
    seed: 9,
  });
  const studentT = byId(exponential, 'student-t');
  assert.equal(studentT.assumptions.normality, 'violated-by-specified-model');
  assert.equal(studentT.assumptions.coverageGuarantee, 'not-guaranteed');
  assert.equal(atLevel(studentT, 0.95).nominalBinomialBand.appliesUnderMethodAssumptions, false);
});

test('positive theoretical half-widths collapsed at a huge location are rejected', () => {
  assert.throws(() => runIntervalStudy({
    distribution: { family: 'normal', params: { mu: 1e308, sigma: 1 } },
    n: 5,
    repetitions: 100,
    seed: 7,
  }), { name: 'IntervalStudyError', code: 'NUMERIC_RESOLUTION' });
});

test('nonconstant sample deviations whose centered sum of squares underflows are rejected', () => {
  assert.throws(() => runIntervalStudy({
    distribution: { family: 'normal', params: { mu: 0, sigma: 1e-161 } },
    n: 2,
    repetitions: 100,
    seed: 7,
  }), { name: 'IntervalStudyError', code: 'NUMERIC_RESOLUTION' });
});

test('positive m2 that underflows to zero after division by n minus one is rejected', () => {
  assert.throws(() => runIntervalStudy({
    distribution: { family: 'normal', params: { mu: 0, sigma: 1e-161 } },
    n: 3,
    repetitions: 100,
    seed: 665,
  }), { name: 'IntervalStudyError', code: 'NUMERIC_RESOLUTION' });
});

test('observed coverage returns a separate Wilson score interval from the nominal binomial reference', () => {
  const study = runIntervalStudy(normalInput);
  const result = atLevel(byId(study, 'z-estimated-sigma'), 0.95);
  assert.equal(result.observedCoverageWilsonInterval.method, 'wilson-score');
  assert.equal(result.observedCoverageWilsonInterval.methodId, 'z-estimated-sigma');
  assert.equal(result.observedCoverageWilsonInterval.nominalLevel, 0.95);
  assert.equal(result.observedCoverageWilsonInterval.confidenceLevel, 0.95);
  assert.equal(result.observedCoverageWilsonInterval.successes, 8_826);
  assert.equal(result.observedCoverageWilsonInterval.trials, 10_000);
  assert.ok(Math.abs(result.observedCoverageWilsonInterval.lower - 0.8761435310375107) < 1e-14);
  assert.ok(Math.abs(result.observedCoverageWilsonInterval.upper - 0.8887626334092475) < 1e-14);
  assert.notDeepEqual(result.observedCoverageWilsonInterval, result.nominalBinomialBand);
});

test('indexed Student intervals replay and match raw public samples with two-pass moments', () => {
  const input = { distribution: { family: 'normal', params: { mu: 0, sigma: 1 } }, n: 5, repetitions: 100, seed: 9 };
  const study = runIntervalStudy(input);
  assert.deepEqual(runIntervalStudy(input), study);
  const actual = atLevel(byId(study, 'student-t'), 0.95);
  const model = create('normal', input.distribution.params);
  const critical = 2.7764451051977987;
  let hits = 0;
  let widthTotal = 0;
  const running = [];
  const records = [];
  for (let repetition = 0; repetition < input.repetitions; repetition++) {
    const sample = Array.from({ length: input.n }, (_, j) => model.sample(input.seed, repetition * input.n + j));
    const mean = sample.reduce((sum, value) => sum + value, 0) / input.n;
    const sampleVariance = sample.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (input.n - 1);
    const halfWidth = critical * Math.sqrt(sampleVariance / input.n);
    const lower = mean - halfWidth;
    const upper = mean + halfWidth;
    const coversMean = lower <= 0 && 0 <= upper;
    if (coversMean) hits++;
    running.push(hits / (repetition + 1));
    widthTotal += upper - lower;
    records.push({ repetition, lower, upper, coversMean });
  }
  actual.firstIntervals.forEach((interval, index) => {
    const expected = records[index];
    assert.equal(interval.repetition, expected.repetition);
    assert.equal(interval.coversMean, expected.coversMean);
    assert.ok(Math.abs(interval.lower - expected.lower) < 1e-12);
    assert.ok(Math.abs(interval.upper - expected.upper) < 1e-12);
  });
  assert.deepEqual(actual.runningCoverage, running);
  assert.equal(actual.hitCount, hits);
  assert.equal(actual.observedCoverage, hits / input.repetitions);
  assert.ok(Math.abs(actual.meanWidth - widthTotal / input.repetitions) < 1e-12);
});

test('Wilson score interval handles all-hit coverage without exceeding one', () => {
  const study = runIntervalStudy({
    distribution: { family: 'normal', params: { mu: 0, sigma: 1 } },
    n: 2,
    repetitions: 100,
    seed: 7,
  });
  const result = atLevel(byId(study, 'chebyshev'), 0.99);
  assert.equal(result.hitCount, 100);
  assert.equal(result.observedCoverageWilsonInterval.lower, 100 / (100 + 1.959963984540054 ** 2));
  assert.equal(result.observedCoverageWilsonInterval.upper, 1);
});

test('Student t critical values match independent df=1 and df=9 references', () => {
  const input = { distribution: { family: 'normal', params: { mu: 0, sigma: 1 } }, n: 2, repetitions: 100, seed: 9 };
  const study = runIntervalStudy(input);
  const student = byId(study, 'student-t');
  const tabulated = [6.313751514800932, 12.706204736432095, 63.65674116287399];
  const means = Array.from({ length: input.repetitions }, (_, repetition) => {
    const x0 = create('normal', { mu: 0, sigma: 1 }).sample(input.seed, repetition * input.n);
    const x1 = create('normal', { mu: 0, sigma: 1 }).sample(input.seed, repetition * input.n + 1);
    return Math.abs(x1 - x0) / Math.sqrt(2);
  });
  student.levels.forEach((result, index) => {
    assert.ok(Math.abs(result.criticalValue - tabulated[index]) < 1e-9);
    const expectedMeanWidth = means.reduce((sum, sampleSd) => sum + 2 * result.criticalValue * sampleSd / Math.sqrt(input.n), 0) / input.repetitions;
    assert.ok(Math.abs(result.meanWidth - expectedMeanWidth) < 1e-12);
  });

  const df9 = byId(runIntervalStudy({ ...input, n: 10 }), 'student-t');
  const nistRoundedDf9 = [1.833, 2.262, 3.250];
  df9.levels.forEach((result, index) => assert.ok(Math.abs(result.criticalValue - nistRoundedDf9[index]) < 0.0005));
});

test('validates the explicit distribution descriptor, work cap, and seed', () => {
  assert.throws(() => runIntervalStudy(null), { name: 'IntervalStudyError', code: 'INVALID_INPUT' });
  for (const input of [
    { ...normalInput, n: 1 },
    { ...normalInput, repetitions: 99 },
    { ...normalInput, n: 20_001, repetitions: 100 },
    { ...normalInput, seed: -1 },
    { ...normalInput, distribution: { family: 'uniform', params: { a: 0, b: 1 } } },
    { ...normalInput, distribution: { family: 'normal', params: { mu: 0, sigma: 0 } } },
  ]) assert.throws(() => runIntervalStudy(input));
});
