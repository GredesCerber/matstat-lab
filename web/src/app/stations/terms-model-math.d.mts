export const SHOWN_TERMS: number;
export function shownTerms(values: number[]): (number | null)[];
export function foldSum(values: number[]): number;
export function standardize(mean: number, mu: number, sigma: number, n: number): number;
export function stepMean(step: { n: number; x: number; prev: number | null }): number;
export function inBar(value: number, edges: [number, number] | null): boolean;
export function shouldReveal(state: { playing: boolean; reduced: boolean }): boolean;
