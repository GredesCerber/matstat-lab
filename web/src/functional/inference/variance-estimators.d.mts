export const MAX_INFERENCE_DRAWS: number;
export const MAX_INFERENCE_REPLICATIONS: number;
export const MAX_INFERENCE_SAMPLE_SIZE: number;
export const MAX_INFERENCE_SERIES_LENGTH: number;
export const MIN_NORMAL_VARIANCE: number;
export const MAX_NORMAL_VARIANCE: number;

export type VarianceDivisor = 'n-1' | 'n' | 'n+1';
export type VarianceEstimatorMoments = { bias: number; variance: number; mse: number };
export type MonteCarloVarianceEstimatorMoments = {
  bias: number;
  /** Unbiased sample variance of the R replication estimates, using denominator R−1. */
  variance: number;
  /** Mean squared error across replications, using denominator R; equals ((R−1)/R)*variance + bias². */
  mse: number;
  /** MCSEs; the variance MCSE is an empirical fourth-moment plug-in estimate. */
  mcse: { bias: number; variance: number; mse: number };
};
export type VarianceEstimatorResult = {
  divisor: VarianceDivisor;
  denominator: number;
  theoretical: VarianceEstimatorMoments;
  monteCarlo: MonteCarloVarianceEstimatorMoments;
};
export type NormalVarianceStudyInput = { n: number; R: number; seed: number; variance: number };
export type NormalVarianceStudyResult = {
  distribution: 'normal';
  /** Location-invariant zero-mean simulation representative; each variance estimate centers by its sample mean. */
  mean: 0;
  variance: number;
  n: number;
  R: number;
  seed: number;
  estimators: VarianceEstimatorResult[];
};
export type NormalVarianceConsistencySeriesInput = {
  sampleSizes: number[];
  R: number;
  seed: number;
  variance: number;
};
export type NormalVarianceConsistencySeriesResult = {
  distribution: 'normal';
  mean: 0;
  variance: number;
  R: number;
  seed: number;
  sampleSizes: number[];
  interpretation: 'Illustration only; not a proof of consistency.';
  isProof: false;
  /** Independent replication blocks within each n; the n points share an indexed stream and are correlated. */
  samplingNote: 'Replications are disjoint within each n; grid points reuse the same indexed stream and are correlated.';
  points: NormalVarianceStudyResult[];
};
export class InferenceStudyError extends Error {
  code: string;
  constructor(code: string, message: string);
}

/** Compare n−1, n and n+1 variance estimators with indexed Normal Monte Carlo replications. */
export function studyNormalVarianceEstimators(input: NormalVarianceStudyInput): NormalVarianceStudyResult;
/** Run the same study on a strictly increasing grid, marked as an illustration rather than proof. */
export function normalVarianceConsistencySeries(input: NormalVarianceConsistencySeriesInput): NormalVarianceConsistencySeriesResult;
