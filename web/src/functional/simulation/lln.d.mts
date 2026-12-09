export interface LLNLaw {
  mean: number;
  variance: number;
  sample(seed: number, index: number): number;
}

export interface LLNPathSeries {
  path: number;
  means: number[];
}

export interface LLNApproximationBand {
  status: 'approximation';
  label: string;
  lower: number[];
  upper: number[];
  insideShare: number[];
}

export interface LLNResult {
  seed: number;
  paths: number;
  maxK: number;
  /** Strictly increasing, log-spaced positive integers including 1 and maxK. */
  grid: number[];
  series: LLNPathSeries[];
  band: LLNApproximationBand;
  /** One absolute deviation from the law mean per path, measured at maxK. */
  finalAbsoluteErrors: number[];
}

export declare const LLN_LIMITS: Readonly<{
  minPaths: 1;
  maxPaths: 20;
  minK: 1;
  maxK: 10_000;
  gridPoints: 101;
}>;
export declare const uniform01Law: Readonly<LLNLaw>;
export interface LLNInput {
  paths: number;
  maxK: number;
  seed: number;
  law?: LLNLaw;
}
export declare function runLLN(input: LLNInput): LLNResult;
export declare function simulateLLN(input: LLNInput, options?: {
  chunkSize?: number;
  signal?: AbortSignal;
  /** Return a promise to hold the current checkpoint until it settles. Use the signal to reset a paused run. */
  waitWhilePaused?: (progress: { processed: number; total: number }) => void | PromiseLike<void>;
}): Promise<LLNResult>;
