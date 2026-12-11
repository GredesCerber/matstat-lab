// Preset scenarios (#265): the run a scenario sets in its lab. Pure data mapping, shared by the station and the acceptance test.

/** The parameters, sample size and replicates a scenario sets. `n` and `R` are present only where the scenario gives them. */
export function scenarioSettings(s) {
  const params = { ...s.params };
  if (s.n !== null) params.n = s.n;
  if (s.R !== null) params.R = s.R;
  return { params, seed: s.seed };
}
