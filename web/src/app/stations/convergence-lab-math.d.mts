import type { LLNResult } from '../../functional/simulation/lln.mjs';
import type { Distribution } from '../../functional/statistics/distributions.mjs';

export type LabLaw = { id: 'normal' | 'uniform' | 'exponential' | 'bernoulli'; tex: string; law: Distribution; support: [number, number] };
export declare const LAB_LAWS: readonly LabLaw[];
export declare const LAB_LIMITS: Readonly<{ n: [number, number]; R: [number, number]; RStep: number; M: [number, number] }>;
export type LabParams = { law: number; n1: number; n2: number; R: number; M: number };
export declare const LAB_DEFAULTS: Readonly<LabParams>;
export declare function labParams(raw?: Record<string, number>): LabParams;
export declare const N_SCALE: Readonly<{ min: number; max: number; step: number }>;
export declare function stepSampleSize(model: LabParams, dir: number): LabParams;
export declare function theoreticalSpread(variance: number, n: number): number;
export declare function theoreticalSpreadRatio(n1: number, n2: number): number;
export declare function observedSpreadRatio(sd1: number | null | undefined, sd2: number | null | undefined): number | null;
export declare function spreadOf(values: ArrayLike<number>, count?: number): number | null;
export declare function spreadComparison(input: { n1: number; n2: number; variance: number; sd1: number | null; sd2: number | null; ended?: boolean }): {
  theorySd: [number, number];
  observedSd: [number | null, number | null];
  theoryRatio: number;
  observedRatio: number | null;
};
export declare function formatRatio(r: number | null | undefined): string;
export declare function revealedIndex(gridLength: number, reveal: number): number;
export type PathSummary = { path: number; label: number; k: number; mean: number; error: number; final: boolean };
export declare function pathSummaries(lln: LLNResult, mu: number, reveal?: number): PathSummary[];
export declare function pathSpread(lln: LLNResult): number | null;
export declare function meanHistogram(values: ArrayLike<number>, lo: number, hi: number, bins: number, count?: number): {
  edges: number[]; width: number; counts: number[]; density: number[];
};
export declare function normalCurve(mu: number, sd: number, lo: number, hi: number, points?: number): { x: number[]; y: number[] };
export declare function meansDomain(mu: number, sds: number[], support?: [number, number]): [number, number];
type Texts = { en: string; ru: string };
export type ConvergencePreset = LabParams & { id: string; seed: number; title: Texts; question: Texts; after: Texts };
export declare const CONVERGENCE_PRESETS: readonly ConvergencePreset[];
export declare function findPreset(id: string | null | undefined): ConvergencePreset | null;
