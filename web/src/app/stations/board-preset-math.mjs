/**
 * #553: what the hit/miss board of a Darts preset shows, read only from the kernel's `board` of kind `preset`. Nothing
 * here draws a random number: the darts and their hits are the kernel's own, and `m` of `n` are the counts that the
 * share readout (m/n) and, for the quarter disc, the estimate of π (4 · m/n) are made of.
 */
export function presetTally(board) {
  if (!board || board.kind !== 'preset' || !Array.isArray(board.darts) || !Array.isArray(board.hits)) return null;
  const shown = Math.min(board.darts.length, board.hits.length);
  let shownHits = 0;
  for (let i = 0; i < shown; i++) if (board.hits[i]) shownHits++;
  const m = Number(board.m), n = Number(board.n);
  const share = n > 0 ? m / n : null;
  return {
    shown, shownHits, m, n, share,
    // The same order of operations as the kernel's readout, 4 · (m / n), so the two agree to the last bit.
    pi: board.preset === 'disc' && share != null ? 4 * share : null,
    last: shown ? { index: shown - 1, outcome: board.hits[shown - 1] ? 'hit' : 'miss' } : null,
  };
}

/** The x where √(0.5 − sin²x) exists on [0, π]: [0, π/4] and [3π/4, π]. */
export const SINE_HIT_BANDS = Object.freeze([[0, Math.PI / 4], [(3 * Math.PI) / 4, Math.PI]]);
/** The y range the sin² board draws: 0.5 − sin²x lies in [−0.5, 0.5], the drawing jitter adds ±0.04. */
export const SINE_Y = Object.freeze([-0.56, 0.56]);
