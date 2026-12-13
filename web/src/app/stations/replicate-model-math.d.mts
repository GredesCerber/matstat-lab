import type { IntervalTrace, Replicate, Series } from './kernel-contract';

type Of<K extends Replicate['kind']> = Extract<Replicate, { kind: K }>;
export function estimationTrace(rep: Of<'estimation'>): { n: number; mean: number; squares: number[]; sum: number; varN: number; varN1: number; truth: number };
export function intervalTrace(rep: Of<'interval'>, trace: IntervalTrace): {
  index: number; estimate: number; se: number | null; half: number | null; lower: number; upper: number; covers: boolean; truth: number;
};
export function homogeneityTrace(rep: Of<'homogeneity'>): {
  p1: number; p2: number; pooled: number; se: number; z: number | null; reject: boolean | null; critical: number; rate: number | null;
};
export function stagesOf(rep: Replicate): number;
export function replicateSeries(rep: Replicate | undefined, series: Series[], labels: { varN: string; varN1: string; trace: string; coverage: string }): Series[];
