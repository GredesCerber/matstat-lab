import type { SampleDraws } from './kernel-contract';
export type DrawRow = {
  draw: number; value: number;
  bin?: number; from?: number; to?: number; density?: number;
  cell?: number; share?: number; prob?: number; count?: number;
  below?: boolean; d?: number; d2?: number;
};
export function binIndex(v: number, lo: number, width: number, bins: number): number;
export function placeDraws(model: SampleDraws): DrawRow[];
export function cutoffShare(model: Extract<SampleDraws, { kind: 'cutoff' }>): { shownBelow: number; shown: number; below: number; n: number; share: number; theory: number };
export function deviationTotals(model: Extract<SampleDraws, { kind: 'deviations' }>): { shownSum: number; restSum: number; rest: number; total: number; divisor: number; variance: number };
