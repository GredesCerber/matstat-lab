/**
 * #333: the outcome of the latest trial on a board. It only reads the simulation's recorded hits; it makes no draws,
 * so a replay with the same seed reports the same outcome.
 */
export function latestOutcome(darts, hits) {
  const i = Math.min(darts.length, hits.length) - 1;
  if (i < 0) return null;
  return { index: i, hit: Boolean(hits[i]) };
}
