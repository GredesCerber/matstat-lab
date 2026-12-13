/**
 * #555 #556: the step a draw model shows. A model shows the outcome of one result; while that result animates its
 * draws appear one by one, otherwise (paused, reduced motion) all of them at once. A step recorded for an older result
 * is never shown: when a new result arrives, the old animation is dropped and the model starts on the new one.
 * Nothing here draws a random number.
 */
export function shownStep(state, identity, total, animate) {
  if (!animate) return total;
  if (!state || state.identity !== identity) return 0;
  return Math.max(0, Math.min(total, state.step));
}

/** The delay between two shown draws: the whole sequence stays within about 0.7 s, one autoplay tick. */
export const stepDelay = (total) => Math.max(40, Math.min(140, 700 / Math.max(1, total)));
