import type { KernelResult, Series } from './kernel-contract';
import type { Summary } from '../../functional/research-data/journal.mjs';

export type Bins = { kind: 'hist' | 'pmf'; edges: number[]; x: number[]; a: number[]; b: number[] };
export function commonBins(a: KernelResult, b: KernelResult): Bins | null;
export function compareChart(a: KernelResult, b: KernelResult, labelA: string, labelB: string):
  { drawn: boolean; series: Series[]; bins: Bins | null; domain?: { x: [number, number] } };
export type CompareRow = { key: string; label: string; theory: number | null; theoryA: number | null; theoryB: number | null; a: number | null; b: number | null; diff: number | null };
export function compareRows(a: Summary, b: Summary): CompareRow[];
export type CompareBlock = { code: 'choose_two'; count: number } | { code: 'different_stations'; stations: [string, string] } | null;
export function compareBlock(runs: readonly { station: string }[]): CompareBlock;
