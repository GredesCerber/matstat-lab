export const INTERVAL_STUDY_VERSION: 'interval-study-v1';
export const INTERVAL_LEVELS: readonly [0.9, 0.95, 0.99];
export const MAX_INTERVAL_DRAWS: 2000000;
export const MAX_INTERVAL_REPETITIONS: 100000;
export const FIRST_INTERVALS: 100;

export class IntervalStudyError extends Error {
  code: string;
  constructor(code: string, message: string);
}

export type IntervalStudyDistribution =
  | { family: 'normal'; params: { mu: number; sigma: number } }
  | { family: 'exponential'; params: { rate: number } };

export type IntervalMethodId = 'z-known-sigma' | 'z-estimated-sigma' | 'student-t' | 'chebyshev';

export type IntervalRecord = {
  repetition: number;
  lower: number;
  upper: number;
  coversMean: boolean;
};

export type IntervalNominalBinomialBand = {
  confidenceLevel: 0.95;
  referenceProbability: number;
  lowerHits: number;
  upperHits: number;
  interpretation: string;
  appliesUnderMethodAssumptions: boolean;
};

export type IntervalObservedCoverageWilsonInterval = {
  method: 'wilson-score';
  methodId: IntervalMethodId;
  nominalLevel: number;
  confidenceLevel: 0.95;
  successes: number;
  trials: number;
  lower: number;
  upper: number;
};

export type IntervalLevelResult = {
  level: number;
  criticalValue: number;
  hitCount: number;
  observedCoverage: number;
  observedCoverageWilsonInterval: IntervalObservedCoverageWilsonInterval;
  runningCoverage: number[];
  meanWidth: number;
  firstIntervals: IntervalRecord[];
  nominalBinomialBand: IntervalNominalBinomialBand;
  withinNominalBinomialBand: boolean;
};

export type IntervalMethodResult = {
  id: IntervalMethodId;
  assumptions: {
    normality: 'satisfied-by-specified-model' | 'violated-by-specified-model' | 'not-required';
    sampling: 'iid-from-specified-distribution-model';
    sigma: 'known-from-specified-model' | 'estimated-from-each-sample';
    coverageGuarantee:
      | 'exact-under-specified-normal-model'
      | 'approximate-not-guaranteed'
      | 'at-least-nominal-under-iid-finite-variance'
      | 'not-guaranteed';
  };
  levels: IntervalLevelResult[];
};

export type IntervalStudyResult = {
  version: typeof INTERVAL_STUDY_VERSION;
  distribution: IntervalStudyDistribution;
  n: number;
  repetitions: number;
  seed: number;
  levels: number[];
  methods: IntervalMethodResult[];
};

/** Simulate z-known-σ, z-estimated-σ, Student t, and Chebyshev interval coverage. */
export function runIntervalStudy(input: {
  distribution: IntervalStudyDistribution;
  n: number;
  repetitions: number;
  seed: number;
}): IntervalStudyResult;
