# Preset scenario contract

A preset scenario is **data, not code**: one JSON object that tells a lab which question to ask, which kernel model and parameters to run, with which `n`, `R` and `seed`, and optionally what to predict first and what to read afterwards. Presets (T22), the scenario picker and prediction step (T23) and share links build on this file; none of them is implemented here.

Machine-readable form: `contracts/scenario.schema.json` (JSON Schema draft 2020-12). Validator: `contracts/scenario.mjs` (`validateScenario(scenario)` returns `{ valid, errors: [{ path, field, message }] }`, with messages such as `missing required field 'lab'`). The validator reads the schema file and supports only the keywords the schema uses (`type`, `enum`, `const`, `required`, `properties`, `additionalProperties`, `minimum`, `maximum`, `minLength`, `maxLength`, `pattern`, `items`, `minItems`, `maxItems`, `allOf`, `if`/`then`); any other keyword makes it throw. Example scenarios live in `contracts/scenarios/`. The acceptance test `tests/acceptance/test_263_scenario_contract.test.mjs` validates them all.

## Relation to the kernel contract

Names are never invented here; they come from `contracts/kernel.md` and the kernels it describes (`web/src/app/kernels/<id>/kernel.mjs`).

| Scenario field | Kernel contract name |
| --- | --- |
| `model` | the kernel id, `meta.id`, also the folder name `web/src/app/kernels/<id>/` |
| `lab` | the station id in `web/src/app/stations/catalog.ts`; it is the `station` passed to `run(params, { seed, station })` and used in `#station/<id>` |
| `params` keys | `KernelParam.key` as declared by that lab: the entry `stations[lab].params` of the kernel when present, otherwise `meta.params` |
| `params`, `n`, `R` values | within the `min`..`max` of that `KernelParam`; they should lie on its `step` grid |
| `seed` | the uint32 seed of `run`: integer 0..4294967295 (the URL parser accepts the same range) |

`kernel.md` itself lists no per-kernel names, so the schema enumerates the real ones. The acceptance test imports the actual kernels and the catalog and fails when an enum value, a parameter key or a bound in the schema or in an example differs from them.

## Fields

| Field | Required | Type | Meaning |
| --- | --- | --- | --- |
| `version` | no | `1` | Format version. Absent means 1. |
| `id` | no | string, `^[a-z0-9]+(-[a-z0-9]+)*$`, at most 60 | Stable slug of a preset. |
| `title` | no | string, 1 to 100 characters | Short heading. |
| `question` | yes | string, 1 to 300 characters | The question the scenario asks the student. |
| `lab` | yes | enum, see the table below | Station to open. |
| `model` | yes | enum of kernel ids | Kernel that serves the lab; it must be the kernel of `lab`. |
| `params` | yes | object of numbers | Values of the lab's `KernelParam`s by key; may be `{}` (kernel defaults apply to omitted keys). Never contains `n` or `R`. Only the keys of the lab are allowed. Text parameters (`TextParam`) are not part of version 1. |
| `n` | yes | integer or `null` | The kernel param `n` (sample size). |
| `R` | yes | integer or `null` | The kernel param `R` (replicates). |
| `seed` | yes | integer 0..4294967295 | Seed for `run`; with the model, `params`, `n` and `R` it replays the run (R3). |
| `prediction` | no | object | `question` (string, 1 to 300) and `answers` (2 to 6 strings, 1 to 120 characters each). The student answers before the run; the answer is stored with the run by index into `answers`. |
| `after` | no | string, 1 to 600 characters | Text shown after the run: what to notice and which assumption it illustrates (R7). |

No other fields are allowed (`additionalProperties: false`).

### `n` and `R`

`n` and `R` are top-level because every lesson names them, and they map **by name** to the kernel params `n` and `R`. Rule: when the lab declares `n` (or `R`), the scenario value is an integer within the declared `min`..`max`; when the lab does not declare it, the value must be `null`. Both fields are always present. A lab whose sample size has another key (for example `N` of `lln`, `frequency`, `darts`, or `n1`, `n2` of `homogeneity`) keeps that value inside `params` and has `n: null`. A consumer builds the run request as `params` plus `n` and `R` where they are not `null`.

### Replay and versioning

`model` + `lab` + `params` + `n` + `R` + `seed` (+ `version`) determine the run on kernels that seed their sampling (R3). A reader must accept `version` 1 or absent and reject any other value: a change that removes or renames a field, or changes what a field means, bumps `version`; new optional fields are added only with a version bump too, because `additionalProperties` is `false`. Adding a lab, a model or a kernel parameter to the enums is not a format change; it is made by editing the schema together with the kernel.

### Labs and parameters

Only visible kernel stations of the catalog are labs. The schema has one `if`/`then` branch per lab that fixes `model`, the allowed `params` keys with their bounds, and `n`/`R`.

| `lab` | `model` | `n` range | `R` range | `params` keys |
| --- | --- | --- | --- | --- |
| `urn` | `lecture-combinatorics` | 1–12 | 100–20000 | `view`, `scheme`, `k`, `N`, `K`, `r`, `s`, `balls`, `boxes`, `c1`, `c2`, `c3`, `c4`, `c5`, `c6`, `replace`, `draws`, `focus` |
| `events` | `lecture-outcome-space` | 36–20000 | null | `experiment`, `relA`, `a`, `relB`, `b`, `op` |
| `frequency` | `lecture-geometric-probability` | null | null | `p`, `N` |
| `darts` | `lecture-geometric-probability` | null | null | `view`, `dim`, `N`, `l`, `d` |
| `bayes` | `lecture-conditional-bayes` | 100–20000 | null | `view`, `a`, `s`, `b`, `h`, `c`, `model`, `q1`, `q2`, `q3`, `l1`, `l2`, `l3`, `truth`, `obs`, `skill`, `m` |
| `bernoulli` | `lecture-bernoulli-approximations` | 1–10000 | 50–20000 | `view`, `p`, `pf`, `N`, `approx`, `k`, `lo`, `hi`, `eps`, `gamma` |
| `distribution` | `lecture-distribution-explorer` | 10–20000 | null | `law`, `a`, `sigma`, `lo`, `hi`, `lambda`, `m`, `p`, `bins` |
| `cdf` | `lecture-random-vectors` | 10–5000 | null | `source`, `map`, `a`, `b`, `x` |
| `moments` | `lecture-random-vectors` | 100–20000 | null | `law`, `p`, `m`, `lambda`, `sigma`, `a`, `b` |
| `balance` | `lecture-random-vectors` | 20–20000 | null | `x1`, `p1`, `x2`, `p2`, `x3`, `p3`, `x4`, `p4` |
| `transform` | `lecture-random-vectors` | 100–20000 | null | `phi`, `alpha`, `b`, `beta`, `lambda`, `sigma` |
| `scatter` | `lecture-random-vectors` | 200–20000 | null | `mode`, `rho`, `sigma1`, `sigma2`, `players`, `reps` |
| `convolution` | `lecture-limit-theorems` | null | 1000–20000 | `m` |
| `lln` | `lecture-limit-theorems` | null | null | `law`, `N`, `k`, `view`, `M`, `eps` |
| `clt` | `lecture-limit-theorems` | 1–100 | 1000–10000 | `law`, `view`, `source`, `p`, `nmax` |
| `charfn` | `lecture-limit-theorems` | 10–5000 | null | `view`, `law`, `motion`, `t`, `p`, `m`, `lambda`, `a`, `s`, `law2`, `p2`, `m2`, `lambda2`, `a2`, `s2` |
| `sample` | `lecture-sampling-goodness-of-fit` | 10–1000 | null | `law`, `bins`, `digits`, `view`, `lo`, `hi`, `reps` |
| `fit` | `lecture-sampling-goodness-of-fit` | 10–1000 | null | `view`, `law`, `h0`, `alpha`, `cells`, `estimate`, `merge`, `reps` |
| `estimation` | `lecture-estimation-intervals` | 2–50 | 500–5000 | `sigma`, `law`, `view` |
| `confidence` | `lecture-estimation-intervals` | 2–100 | 200–4000 | `gamma`, `target`, `law`, `view`, `method` |
| `testing` | `lecture-hypothesis-tests` | 2–200 | 200–4000 | `sigmaKnown`, `a0`, `mu`, `sigma`, `alpha`, `tail`, `view`, `truth` |
| `homogeneity` | `lecture-estimation-intervals` | null | 200–2000 | `n1`, `p1`, `n2`, `p2`, `alpha` |

## Examples

- `contracts/scenarios/distribution-normal-sample.json`: a sample against its law (`distribution`).
- `contracts/scenarios/lln-cauchy-running-mean.json`: the law of large numbers fails for a law without a mean (`lln`; `n` and `R` are `null`, the term count is `N` in `params`).
- `contracts/scenarios/confidence-variance-skewed.json`: coverage of a 95% interval under a broken assumption (`confidence`).
- `contracts/scenarios/testing-mean-power.json`: power of a mean test (`testing`).

```json
{
  "version": 1,
  "id": "confidence-variance-skewed",
  "question": "Build a 95% interval for the variance from 10 observations of a skewed law. In how many of 1000 repeated samples does it contain the true variance?",
  "lab": "confidence",
  "model": "lecture-estimation-intervals",
  "params": { "gamma": 0.95, "target": 1, "law": 1, "view": 0 },
  "n": 10,
  "R": 1000,
  "seed": 12345,
  "prediction": { "question": "What share of the 1000 intervals will contain the true variance?", "answers": ["About 95%", "Clearly below 95%", "Clearly above 95%"] },
  "after": "The coverage falls below 95% because the interval assumes a normal law and the exponential law is skewed."
}
```

## Notes for later tasks

- T22 validates every checked preset with `validateScenario`.
- T23 sets model, parameters, `n`, `R` and `seed` from the scenario and stores the chosen prediction answer index with the run.
- A share link encodes the scenario in the URL fragment; the field names above are the stable keys, and `id`, `title` and `after` may be dropped from a link because they do not affect the run.
