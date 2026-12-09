# Preset scenarios for the four labs - #264

**Fact:** `docs/research/scenarios/` holds 12 preset scenarios, one JSON file per scenario, each valid against `contracts/scenario.schema.json` (checked with `validateScenario` from `contracts/scenario.mjs`). The folder contains only scenario files, so "every file in the folder passes the schema" is a complete statement. Because the schema forbids extra fields, the expected outcomes live in the sidecar `docs/research/scenario-checks.json`.

## The four labs

| Lab (PRD E3) | Stations | Scenarios |
| --- | --- | --- |
| Distribution Explorer | `distribution` | `distribution-small-sample-lies`, `distribution-large-sample-settles`, `distribution-binomial-moments` |
| Convergence Laboratory | `lln`, `clt` | `lln-chebyshev-bound-is-loose`, `clt-exponential-one-term`, `clt-exponential-thirty-terms` |
| Estimation Laboratory | `estimation` | `estimation-why-n-minus-1`, `estimation-four-times-more-data`, `estimation-median-less-efficient` |
| Confidence Interval Laboratory | `confidence` | `confidence-z-estimated-sigma-n5`, `confidence-z-catches-up-n50`, `confidence-variance-skewed-chi2` |

Each scenario carries a question, a seed, a prediction (3 answers) and an `after` text that quotes the computed numbers (R7). The seed makes the run replayable (R3).

## Checks sidecar

`scenario-checks.json` names, once, the tool (`STATUM LAB kernel ... run()`), the tool version (`git 928d0fe`, main when the scenarios were authored) and the runtime (`Node.js >=22`); each scenario entry names its own kernel and lists checks of one readout field each:

- `range: [lo, hi]` or `value` with `tolerance` (default 1e-6, the kernels round theory values to six digits);
- `lessThan: { readout, field }` compares two readouts of the same run;
- `relativeTo: { n: ... }` with `ratioRange` reruns the same seed with the override and checks baseline value / scenario value (used for "four times more data": the variance of the mean at n = 5 over n = 20 is about 4).

`why` states the teaching claim; the computed value is quoted so a reviewer sees the margin. Ranges are deliberately wider than one run's noise but narrow enough that the claim (for example "z coverage clearly below 0.95") would fail if it stopped being true. The checks are recomputed with the current kernels, not with the recorded commit: a later kernel edit that keeps the outcome keeps the test green; one that breaks a stated claim fails it.

## Independent references

`theory` fields of the kernels are asserted against closed forms (np and npq for the binomial law, -sigma^2/n and sigma^2/n for the estimators, 1/k^2 and e^-4 for Chebyshev, 2 Phi(1) - 1 for the central limit share, 2/pi for the median efficiency, the nominal level gamma). The test also recomputes the exponential share `1 - e^-2` and the normal reference with a series for erf. Validated spot check: `confidence-z-estimated-sigma-n5` (seed 9, n = 5, R = 1000) gives 0.866 for z with estimated sigma and 0.945 for t.

## Reproduce

```powershell
node --test tests/acceptance/test_264_preset_scenarios.test.mjs
```

The test lists nothing by hand: it reads every `*.json` in `docs/research/scenarios/`, requires 8 to 12 scenarios, at least two per lab, ids equal to file names, one check entry per scenario with no orphans, and the same seed twice giving identical readouts. A parameter the lab does not set takes the kernel default.
