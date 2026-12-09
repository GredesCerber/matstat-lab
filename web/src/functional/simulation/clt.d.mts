export const CLT_VERSION: 'clt-public-sampler-v1';
export const MAX_CLT_DRAWS: 2000000;
export const MAX_CLT_REPETITIONS: 100000;
export class CltError extends Error { code: string; constructor(code: string, message: string); }
export type Law = {
  /** Deterministic draw; replicate r receives `(seed + imul(r, 0x9e3779b9)) >>> 0`, with index reset to zero. */
  sample(seed: number, index: number): number;
  mean: number;
  variance: number;
};
export type CltProgress = { processed: number; total: number; completedMeans: number; repetitions: number; fraction: number };
export type CltResult = {
  version: typeof CLT_VERSION;
  seed: number;
  n: number;
  repetitions: number;
  means: Float64Array;
  theory: { mean: number; standardDeviation: number };
  /** `standardDeviation` is the sample SD; variance uses divisor R−1, skewness is adjusted Fisher–Pearson. */
  statistics: { mean: number; standardDeviation: number; variance: number; skewness: number | null };
  standardizedMeans: Float64Array | null;
  referenceCurve: { kind: 'pdf'; distribution: 'N(0, 1)'; approximation: true; x: Float64Array; y: Float64Array } | null;
  progress: CltProgress;
};
export type CltOptions = {
  chunkSize?: number;
  signal?: AbortSignal;
  onProgress?: (progress: CltProgress) => void;
  shouldCancel?: () => boolean;
  /** Return a promise to hold the current checkpoint until it settles. Use the signal to reset a paused run. */
  waitWhilePaused?: (progress: CltProgress) => void | PromiseLike<void>;
};
/** Rate-parameterized Exponential law backed by the public distributions sampler. */
export function exponentialLaw(rate?: number): Law & { family: 'exponential'; rate: number };
/** Async CLT simulation; cancellation rejects with AbortError carrying a deterministic completed prefix. */
export function simulateClt(input: { law: Law; n: number; repetitions: number; seed: number; standardize?: boolean }, options?: CltOptions): Promise<CltResult>;
