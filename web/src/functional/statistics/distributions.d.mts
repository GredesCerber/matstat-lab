/** Pure, parameterized probability distributions and their inverse-CDF samplers. */
export const DISTRIBUTION_VERSION: 'statum-distributions-v1';
export const SAMPLER_VERSION: 'fixture-mix32-inverse-cdf-v1';
export const MAX_SAMPLES_PER_CALL: 2000000;
/** Largest supported Binomial n or Poisson rate; special-function accuracy is validated through this bound. */
export const MAX_DISCRETE_PARAMETER: 1000000;
export type Family = 'normal' | 'uniform' | 'exponential' | 'bernoulli' | 'binomial' | 'poisson';
export type Moments = { mean: number; variance: number; skewness: number | null; excessKurtosis: number | null; degenerate?: true };
export type Support =
  | { kind: 'real'; lower: number; upper: number }
  | { kind: 'interval'; lower: number; upper: number; closed: boolean }
  | { kind: 'integers'; lower: number; upper: number };
export type Distribution = {
  measure: 'pdf' | 'pmf';
  support: Support;
  moments: Moments;
  mean: number;
  variance: number;
  /**
   * The smallest open-midpoint inverse-CDF draw at this deterministic index.
   * `seed` and `index` are uint32 integers. Each pair maps to one uniform via
   * fixture-mix32-v1 / stream 1 / namespace 0x2570; no mutable state or cached
   * normals are used, so the same pair always returns the same value.
   */
  sample(seed: number, index: number): number;
  /** Stable indexed draws (0…2,000,000 per call); `startIndex` allows exact chunk replay. */
  sampleMany(seed: number, size: number, options?: { startIndex?: number }): Float64Array;
  /** Indexed sequence ending only after the uint32 index space is exhausted. */
  stream(seed: number, options?: { startIndex?: number }): Generator<number, void, unknown>;
  /** Right-continuous CDF P(X ≤ x); discrete laws use floor(x); NaN queries return NaN. */
  cdf(x: number): number;
  sf(x: number): number;
  ppf(u: number): number;
} & (
  | { measure: 'pdf'; pdf(x: number): number; logpdf(x: number): number }
  | { measure: 'pmf'; kind: 'bernoulli' | 'binomial'; pmf(x: number): number; logpmf(x: number): number }
  | { measure: 'pmf'; pmf(x: number): number; logpmf(x: number): number }
);
export class DistributionError extends Error { code: string; constructor(code: string, message: string); }
export function create(family: 'normal', params: { mu: number; sigma: number }): Distribution;
export function create(family: 'uniform', params: { a: number; b: number }): Distribution;
export function create(family: 'exponential', params: { rate: number }): Distribution;
export function create(family: 'bernoulli', params: { p: number }): Distribution;
export function create(family: 'binomial', params: { n: number; p: number }): Distribution;
export function create(family: 'poisson', params: { rate: number }): Distribution;
export function create(family: string, params: Record<string, number>): Distribution;
export function lgamma(x: number): number;
export function stirlerr(n: number): number;
export function bd0(x: number, mean: number): number;
export function logPoissonRaw(k: number, rate: number): number;
export function logBinomialRaw(k: number, n: number, p: number, q: number): number;
export function gammaPQ(a: number, x: number): { P: number; Q: number };
export function betaI(a: number, b: number, x: number, y?: number): number;
export function erfc(x: number): number;
export function standardNormalPpf(u: number): number;
