// Preset scenarios (#265): the run a scenario sets in its lab. Pure data mapping, shared by the station and the acceptance test.

/** The parameters, sample size and replicates a scenario sets. `n` and `R` are present only where the scenario gives them. */
export function scenarioSettings(s) {
  const params = { ...s.params };
  if (s.n !== null) params.n = s.n;
  if (s.R !== null) params.R = s.R;
  return { params, seed: s.seed };
}

/** The scenario with this id, or null. */
export function findScenario(scenarios, id) {
  return id ? scenarios.find((s) => s.id === id) ?? null : null;
}

/**
 * The prediction step as the address says it (#265): `skip` skipped it, an option's index answered it, and a scenario
 * with a question and no answer yet is still open, holding the run back. Null when the scenario has no question.
 */
export function restorePrediction(s, answer) {
  if (!s?.prediction) return null;
  if (answer === 'skip') return { state: 'skipped' };
  const index = answer == null ? NaN : Number(answer);
  if (Number.isInteger(index) && index >= 0 && index < s.prediction.answers.length) return { state: 'answered', index };
  return { state: 'open' };
}
