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
export declare function runLLN(input: {
  paths: number;
  maxK: number;
  seed: number;
  law?: LLNLaw;
}): LLNResult;
