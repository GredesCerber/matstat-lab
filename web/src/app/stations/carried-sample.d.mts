export type Descriptor = { seed: number; n: number; law: number; digits: number; view: number; custom?: string };
export function encodeDescriptor(d: Descriptor): string;
export function decodeDescriptor(raw: string): Descriptor | null;
export function replaySample(d: Descriptor): number[];
export function sampleEstimates(x: number[]): { n: number; mean: number; median: number; varianceN: number; varianceN1: number };
export function sampleInterval(x: number[], gamma: number, target?: string): { lower: number; upper: number };
export function sampleTest(x: number[], options: { a0: number; alpha: number; tail: string; sigma: number | null }): { stat: number; pValue: number; reject: boolean } | null;
