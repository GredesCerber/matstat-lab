import type { PairedValues } from './kernel-contract';
export type PairRow = {
  pair: number; x: number; y: number;
  bin?: number | null; from?: number | null; to?: number | null; count?: number | null;
  dx?: number; dy?: number; product?: number;
};
export function transformMap(p: { phi: number; alpha: number; b: number; beta: number }): (x: number) => number;
export function outputBin(y: number, lo: number, hi: number, bins: number): number | null;
export function placePairs(model: PairedValues): PairRow[];
export function signOf(v: number): -1 | 0 | 1;
export function fixedPoints(perm: number[]): number[];
export function matchingOutcome(model: Extract<PairedValues, { kind: 'matching' }>): { fixed: number[]; count: number; bar: number; draws: number };
