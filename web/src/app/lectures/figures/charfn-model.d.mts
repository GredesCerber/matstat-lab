export function bernoulliValues(p: number, n: number, seed: number): Uint8Array;
export function arrowsFrom(xs: Uint8Array, p: number, t: number): { angles: Float64Array; mean: [number, number]; exact: [number, number] };
export function arrowsAt(p: number, t: number, n: number, seed: number): { angles: Float64Array; mean: [number, number]; exact: [number, number] };
