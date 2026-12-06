/**
 * #333: the outcome of the latest trial on a board. It only reads the simulation's recorded hits; it makes no draws,
 * so a replay with the same seed reports the same outcome.
 */
export function latestOutcome(darts, hits) {
  const i = Math.min(darts.length, hits.length) - 1;
  if (i < 0) return null;
  return { index: i, hit: Boolean(hits[i]) };
}

/**
 * #333: the outcome of the Urn station's recorded trial (#356): 'hit' when the kernel says the trial matched its target,
 * 'miss' when it did not, null without a trial. It reads `matched` only; the kernel's numbers are not touched here.
 */
export function urnOutcome(trial) {
  if (!trial) return null;
  return trial.matched ? 'hit' : 'miss';
}
