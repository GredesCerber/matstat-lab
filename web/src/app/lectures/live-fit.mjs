/** The smallest font scale a formula strip takes to fit its box (#398). Below it the strip scrolls instead. */
export const FORMULA_MIN_SCALE = 0.6;

/**
 * The font scale that fits `needed` px of formula into `available` px. 1 when it already fits or when either
 * measure is missing (a hidden box); rounded down, so the scaled formula never overflows by rounding.
 */
export function fitScale(needed, available, min = FORMULA_MIN_SCALE) {
  if (!(needed > 0) || !(available > 0) || needed <= available) return 1;
  return Math.max(min, Math.floor((available / needed) * 1000) / 1000);
}
