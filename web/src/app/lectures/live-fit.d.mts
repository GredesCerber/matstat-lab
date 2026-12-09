/** The smallest font scale a formula strip takes to fit its box (#398). */
export const FORMULA_MIN_SCALE: number;

/** The font scale that fits `needed` px of formula into `available` px; 1 when it fits or a measure is missing. */
export function fitScale(needed: number, available: number, min?: number): number;
