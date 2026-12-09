/**
 * #333: the outcome icon only reads the kernel's own record of a draw. For a board of throws the latest throw is the
 * last entry of `darts` with its `hits[i]`; nothing here draws a random number.
 */
export function lastThrow(board) {
  if (!board || !Array.isArray(board.darts) || !Array.isArray(board.hits)) return null;
  const count = Math.min(board.darts.length, board.hits.length);
  if (count === 0) return null;
  const index = count - 1;
  return { outcome: board.hits[index] ? 'hit' : 'miss', index, count };
}

/** Text of the label for the icon: the same outcome gives the same words in each language. */
export function dartLabel(outcome, ru) {
  if (ru) return `Последний дротик прогона: ${outcome === 'hit' ? 'попадание' : 'промах'}`;
  return `Last dart of this draw: ${outcome}`;
}

/** The animation runs only for a new draw, while motion is allowed, the page is visible and the station is shown. */
export function shouldAnimate({ reduced, hidden, playing }) {
  return !reduced && !hidden && playing !== false;
}
