<!-- crew:prd status: draft by: - at: - -->
# STATUM LAB: build phase

STATUM LAB is a browser-only Monte Carlo laboratory for the probability and statistics course. Students and instructors follow the 12 lectures as a story, open each idea as a live station, set a seed and parameters, and compare what they see with theory.

Discovery produced a working prototype in `spikes/visual-foundation` with 12 lecture scripts, more than 20 stations and 13 seeded kernels in sibling `spikes/*/kernel.mjs` folders. The build phase turns that prototype into the product in `web/`, puts it under `crew check` and CI, and finishes the demo path. After the move, `spikes/` stays frozen as the discovery record.

## How this plan was started

On 2026-12-02 the repository owner and deputy captain `GredesCerber` started the build phase while the captain `punyzxc` was unreachable (last GitHub activity 2026-11-29). The deputy acts as captain through `captain_handover.fallback_hours` and ran `crew kickoff --apply --skip_discovery` on their own decision. Discovery items still open at that moment continue as normal work and do not block the build: research #55, #52 and #33, the human questions #144 and #105, and an other-vendor review of this PRD. The captain can revise this plan when back.

## Demo path

1. Open the globe, pick the Statistics orbit and start Lecture 10. The scene follows the script step by step (R7).
2. Open the Distribution Explorer from a step with a preset seed and n. Compare a small and a large sample with the histogram, the ECDF and theory (R1, R2, R3).
3. Open the LLN corridor and the CLT ridge and replay the same seed to the same picture (R3, R5).
4. Compare the n and n−1 variance divisors and the coverage of an interval (R6, R10).
5. Reload the page and see the last result per station. Export it with its seed and parameters (R4).
6. The same path works with a keyboard, reduced motion, on a phone and in presentation mode (R8).

## Scenarios

- A student follows a lecture, opens its stations and reruns them with their own parameters.
- An instructor projects a lecture in presentation mode and replays a fixed seed during class.

## NOT doing

- A server, accounts or cloud sync (R12: browser only).
- New lecture topics beyond the 12 course lectures.
- Visual redesign. Visual direction stays with the captain (decisions.md, 2026-11-23).

## Stakeholder criteria

| Criterion | How we satisfy it |
|---|---|
| Correct mathematics (R9) | Kernel contract (T2), unit tests per kernel, reference fixtures (T6) |
| Reproducible runs (R3) | Seeded routes and replay, demo-path E2E (T4) |
| Accessibility and projector mode (R8) | Open tasks #93, #95, plus the phone and tablet layout work in epic #200 |
| Team process (R11) | crew tasks, independent review, protected main, CI green (T1) |
| Browser-only release (R12) | Static build and preview deploy (T1, T7) |

## Stack

`web-node` preset, browser only: React 19, Vite, TypeScript, KaTeX, Web Worker kernels, localStorage for last results. Node `--test` for unit tests and Playwright for E2E. There is no `api/`.

## Work already in flight

These issues stay as they are and continue after T1 in `web/` instead of `spikes/visual-foundation`: #87 lecture player, #89 urn and Bayes stations, #123 through-experiment, #93 accessibility, #94 performance budget, #95 fullscreen checks, #197 quality profile, #199 leak check, and the rest of epic #200. Their executors rebase onto the moved paths.

## Team

Proposed roster. The captain confirms it before approval. The work goes to the team, so the captain owns no area and only drives the plan. The second stage (T8–T35) adds the four functional areas from `docs/functional-areas.md`: the pure statistics and simulation code is split from the screens, so four people can work in parallel without touching each other's files.

```crew-team
punyzxc: design, inference, research-data, review
pluxha: web
adekin06: e2e, infra, simulation
Jumalinova: research, contracts, statistics
```

`GredesCerber` (captain since #237, `punyzxc` is the deputy) has no area on purpose: they approve and launch the plan, and their agent takes free tasks only when the team is short.

## Epics and tasks

```crew-epic
id: E1
title: Product home in web/
scenario: The prototype becomes the product under crew check and CI.
demo: A clean clone builds, tests and opens the globe from web/.
```

```crew-epic
id: E2
title: Demo path from lecture to saved result
scenario: A student goes from a lecture step to a station, replays a seed and finds the result after reload.
demo: Steps 1–6 of the demo path in one E2E run.
```

```crew-task
id: T1
title: Move the prototype and its kernels into web/ and run them in crew check
epic: E1
area: infra
tier: high
risk: high
skeleton: true
paths: [web/**, tests/e2e/**, infra/**, .github/**]
goal: The app that lives in spikes/visual-foundation, together with the kernels it imports from spikes/*/kernel.mjs and spikes/simulation-engine, builds, tests and runs from web/ with no import that reaches into spikes/. The application code (scene, lectures, stations, kernels) lives in web/src/app/; web/src/main.tsx only mounts it.
acceptance:
  - Given a clean clone When I run npm --prefix web ci and crew check Then web-types, web-test and acceptance are green
  - Given the built app When I run npm --prefix web run build Then the build succeeds and no module under web/ imports a path under spikes/
  - Given the dev server When a Playwright smoke test opens the home page and the Statistics orbit Then the globe and the station list render without console errors
  - Given a pull request When CI runs Then the check job runs the same steps as crew check
tests: [e2e]
req: [R11, R12]
```

```crew-task
id: T2
title: Publish the kernel and result contract
epic: E1
area: contracts
tier: high
risk: med
paths: [contracts/**]
goal: contracts/kernel.md describes the kernel interface (seed, parameters, progress, cancel, result), the route format and the stored last-result record, taken from kernel-contract.ts, route.ts and last-results.ts.
acceptance:
  - Given contracts/kernel.md When a reviewer compares it with web/src/stations/kernel-contract.ts Then every exported type and field is described with units and allowed ranges
  - Given a stored last-result record When it is read by the contract's version rule Then an older version either migrates or is rejected with a named reason
req: [R3, R4, R9]
```

```crew-task
id: T3
title: Write independent acceptance tests for T4
area: e2e
tier: mid
risk: med
tests_for: T4
```

```crew-task
id: T4
title: Demo path end to end from lecture step to exported result
epic: E2
area: web
tier: high
risk: high
after: [T2]
paths: [web/src/app/**]
goal: Every demo-path step works in one session: lecture 10 opens a preset station, the same seed replays the same values, the last result survives reload and exports with its seed and parameters.
acceptance:
  - Given Lecture 10 step 1 When I follow its station link Then the Distribution Explorer opens with the step's seed and n
  - Given seed 7 and n 20 When I run the station twice Then both runs show identical summary values
  - Given a finished run When I reload the page Then the station shows the same last result
  - Given a finished run When I export it Then the file contains the station id, the kernel version, the seed, the parameters and the summary values
tests: [e2e]
req: [R1, R2, R3, R4, R7]
```

```crew-task
id: T5
title: Variance divisor and interval coverage readouts on the demo path
epic: E2
area: web
tier: mid
risk: med
paths: [web/src/app/**]
goal: The estimation and interval stations show the bias and MSE of the n and n−1 divisors and the observed coverage of an interval next to its nominal level.
acceptance:
  - Given the estimation station with a fixed seed When I compare the n and n−1 divisors Then bias, variance and MSE are shown for both and match the kernel output
  - Given the interval station with a fixed seed and 1000 replicates When the run ends Then observed coverage and its nominal level are shown with the method's assumptions
req: [R6, R10]
```

```crew-task
id: T6
title: Reference fixtures for the demo-path kernels
epic: E2
area: research
tier: mid
risk: med
paths: [docs/research/**]
goal: Offline reference values for the kernels on the demo path, with the tolerances they must meet, so tests can check the kernels against an independent source.
acceptance:
  - Given each demo-path kernel When its fixture is generated offline Then docs/research holds the inputs, the reference values, the tool and version used and the tolerance
  - Given the fixtures When the kernel tests read them Then every value is within its stated tolerance
req: [R9]
```

```crew-task
id: T7
title: Static preview build for every merge to main
epic: E1
area: infra
tier: mid
risk: med
after: [T1]
paths: [.github/**, infra/**]
goal: Every merge to main produces a downloadable static build of web/, so anyone can open the current demo without a dev server. Publishing it publicly is a separate human decision.
acceptance:
  - Given a merge to main When CI finishes Then a static build artifact of web/ is attached to the run
  - Given the artifact When it is served from a plain static server Then the demo path smoke test passes
req: [R12]
```

## Second stage: the four labs match the brief

T1–T7 move the prototype and finish one demo path. The second stage closes the gaps between the prototype and the brief that the product vision lists: three of six distributions, standard error instead of bias and MSE, one interval instead of coverage, no journal and no import. Each task is small (one area, one or two days of agent work) so that the four owners can work in parallel.

The rule for the split: math lives in `web/src/functional/<area>/` as plain TypeScript with no React, the screen lives in `web/src/app/` and only calls it. A screen task therefore waits for its math task, and the math tasks do not wait for each other unless a line in `after` says so.

| Lab | Math (who) | Screen (pluxha) |
|---|---|---|
| Distribution Explorer | T8, T9, T10 (Jumalinova) | T11, T12 |
| Convergence Laboratory | T13, T14, T15, T30 (adekin06) | T16 |
| Estimation Laboratory | T17 (punyzxc) | T18 |
| Confidence Interval Laboratory | T19 (punyzxc) | T20 |
| Preset scenarios | T21, T22, T32 (Jumalinova) | T23 |
| Journal, export and import | T24, T25, T28 (punyzxc), T26 tests (adekin06) | T27 |
| Classroom and quality | T31, T33 (adekin06), T34 (punyzxc) | T29, T35 |

Hypothesis testing (R13) and Bertrand's paradox stay for the release after this one.

```crew-epic
id: E3
title: Four labs that match the brief
scenario: A student opens any of the four core labs, sets a model, n, R and seed, and sees theory and experiment side by side with the numbers the brief asks for.
demo: Exp(1) at n 20 and 2000 in the Explorer, LLN and CLT on one model, n−1 against n and n+1, and an interval ladder with observed coverage.
```

```crew-epic
id: E4
title: Journal, export and handing out an assignment
scenario: A student saves runs with notes and compares two of them; an instructor exports a scenario and a student opens it and gets the same result.
demo: Save two runs, compare them on the same axes, export one, open it in a fresh browser profile and replay it to the same numbers.
```

```crew-epic
id: E5
title: Classroom readiness and quality gates
scenario: An instructor runs a lab from the keyboard on a projector, and the team trusts that every station still opens and every kernel still replays.
demo: Run the convergence lab with hotkeys in projector mode while CI shows the station smoke test and the replay test green.
```

```crew-task
id: T8
title: Six distributions with full parameters in the statistics module
epic: E3
area: statistics
tier: mid
risk: med
paths: [web/src/functional/statistics/**, web/tests/unit/statistics/**]
goal: The Explorer and every lab can use Normal(μ, σ), Uniform(a, b), Exponential(λ as a rate), Bernoulli(p), Binomial(n, p) and Poisson(λ) with density or mass, CDF, mean, variance and a seeded sampler, where the prototype has only three of them.
acceptance:
  - Given each of the six distributions with valid parameters When I call its density or mass, CDF, mean and variance Then the values match the closed-form formulas within 1e-12 for at least five points per distribution including the support edges
  - Given invalid parameters such as σ ≤ 0, a ≥ b or p outside [0, 1] When I create the distribution Then it throws an error that names the parameter and the allowed range
  - Given seed 42 and 100000 draws per distribution When I compare the sample mean and variance with theory Then both are within 4 standard errors
tests: [unit]
req: [R1, R2, R9]
```

```crew-task
id: T9
title: Descriptive summary with both variance divisors and edge cases
epic: E3
area: statistics
tier: low
risk: med
paths: [web/src/functional/statistics/**, web/tests/unit/statistics/**]
goal: One tested function gives every lab the same sample summary: n, mean, variance with divisors n and n−1, standard deviation, median, quartiles, min and max.
acceptance:
  - Given the sample [2, 4, 4, 4, 5, 5, 7, 9] When I summarize it Then the mean is 5, the variance is 4 with divisor n and 32/7 with divisor n−1, and the median is 4.5
  - Given a sample of size 1 When I summarize it Then the n−1 variance is reported as undefined with a reason and nothing is NaN
  - Given an empty sample When I summarize it Then the function returns an empty-sample result instead of throwing
tests: [unit]
req: [R1, R6, R9]
```

```crew-task
id: T10
title: Kolmogorov distance between the ECDF and the theoretical CDF
epic: E3
area: statistics
tier: mid
risk: med
after: [T8]
paths: [web/src/functional/statistics/**, web/tests/unit/statistics/**]
goal: The Explorer turns "the sample looks like the curve" into one number D = sup|Fn(x) − F(x)| and the point where it is reached.
acceptance:
  - Given a continuous distribution and a sample When I compute D Then it checks both sides of every jump of the ECDF and returns D and the x where it is reached
  - Given a discrete distribution When I compute D Then it compares the step functions only at the support points and the result matches a brute-force check on a fine grid
  - Given Exp(1), seed 7 and n 20 and then n 2000 When I compute D for both Then D for n 2000 is smaller and both values are stored in the run summary
tests: [unit]
req: [R1, R9]
```

```crew-task
id: T11
title: Distribution Explorer with all six distributions and their parameters
epic: E3
area: web
tier: mid
risk: med
after: [T8, T9]
paths: [web/src/app/**]
goal: The Explorer screen lets the user pick any of the six distributions, set every parameter and n, and labels the chart as a density for continuous models and as P(X = k) for discrete ones.
acceptance:
  - Given the Explorer When I pick each of the six distributions in turn Then the parameter controls change to that distribution's parameters with their allowed ranges
  - Given Poisson(3) When the run ends Then the chart shows bars of observed frequency next to P(X = k) and its caption says probability, not density
  - Given any finished run When I look at the moments table Then every number is marked as theory or sample, and the variance appears with both divisors
tests: [unit, e2e]
req: [R1, R2, R7]
```

```crew-task
id: T12
title: Explorer shows the distance D on the ECDF and a bin count control
epic: E3
area: web
tier: low
risk: low
after: [T10, T11]
paths: [web/src/app/**]
goal: The student sees where the sample is furthest from theory and can change the number of histogram bins by hand.
acceptance:
  - Given a finished Explorer run When I look at the ECDF chart Then a vertical marker shows D at the point where it is reached and the readout gives its value
  - Given a finished run When I change the bin count from 10 to 30 Then the histogram redraws with 30 bins and the sample, the seed and D stay the same
tests: [unit]
req: [R1]
```

```crew-task
id: T13
title: Larger samples continue smaller ones under the same seed
epic: E3
area: simulation
tier: mid
risk: med
paths: [web/src/functional/simulation/**, web/tests/unit/simulation/**]
goal: When the student moves n from 20 to 2000 with the same seed, the first 20 observations stay the same, so the only difference between the two runs is n.
acceptance:
  - Given seed 7 and any of the six distributions When I draw n 20 and then n 2000 Then the first 20 values of the larger sample equal the smaller sample exactly
  - Given the same seed When the sampler produces values in chunks of 1, 64 and 4096 Then the sequences are identical
  - Given a change to the sampler algorithm When the tests run Then a stored sampler version number must change too or the test fails
tests: [unit]
req: [R2, R3]
```

```crew-task
id: T14
title: Law of large numbers kernel with up to 20 running-mean paths
epic: E3
area: simulation
tier: mid
risk: med
paths: [web/src/functional/simulation/**, web/tests/unit/simulation/**]
goal: The Convergence Laboratory gets running means for 1 to 20 independent paths, the band μ ± 2σ/√k marked as an approximation, and the share of paths inside the band.
acceptance:
  - Given Uniform(0, 1), 20 paths, k up to 10000 and seed 3 When the kernel runs Then it returns 20 running-mean series on a log-spaced k grid and |mean − μ| at the last k
  - Given the same input When the kernel runs twice Then both outputs are identical
  - Given the output When I read the band data Then it is labelled as an approximation and the share of paths inside it is reported for every k on the grid
tests: [unit]
req: [R5, R7]
```

```crew-task
id: T15
title: Central limit theorem kernel with R sample means
epic: E3
area: simulation
tier: mid
risk: med
paths: [web/src/functional/simulation/**, web/tests/unit/simulation/**]
goal: The Convergence Laboratory gets R means of samples of size n with the observed spread against σ/√n, the skewness of the means and an optional standardization.
acceptance:
  - Given Exp(1), n 5 and 30, R 10000 and seed 11 When the kernel runs Then it returns the means, their standard deviation next to σ/√n and their skewness, and the skewness for n 30 is closer to 0
  - Given standardize on When the kernel runs Then it returns z = (mean − μ)/(σ/√n) and the N(0, 1) reference curve marked as an approximation
  - Given R 10000 When the kernel runs Then it reports progress at least every 10 percent and stops within one chunk after cancel
tests: [unit]
req: [R5, R7]
```

```crew-task
id: T16
title: Convergence Laboratory screen with LLN and CLT side by side
epic: E3
area: web
tier: mid
risk: med
after: [T14, T15]
paths: [web/src/app/**]
goal: One model drives two panels: the LLN panel answers "where does one mean go" and the CLT panel answers "what shape do many means have".
acceptance:
  - Given the Convergence Laboratory When both panels have run Then each panel has its own question as a caption and every normal curve or band is labelled as an approximation
  - Given the preset "four times more data" with Uniform, n 25 and n 100 When both runs end Then the screen shows the ratio of the observed spreads next to the theoretical ratio of 2
  - Given a path in the LLN panel When I hover or focus it Then the whole path is highlighted and its final mean is read out as text
tests: [unit, e2e]
req: [R2, R5, R7]
```

```crew-task
id: T17
title: Variance estimator study with the n+1 divisor and a consistency series
epic: E3
area: inference
tier: mid
risk: med
after: [T5]
paths: [web/src/functional/inference/**, web/tests/unit/inference/**]
goal: The estimation math covers the three divisors n−1, n and n+1 with theoretical and Monte Carlo bias, variance and MSE, and a series over n that shows the differences vanish.
acceptance:
  - Given Normal with σ² 4, n 5, R 10000 and seed 5 When the study runs Then for each divisor it returns theoretical bias and MSE and Monte Carlo bias, variance and MSE with their Monte Carlo standard errors
  - Given the same study When I compare the MSE values Then the n+1 divisor has the smallest MSE and the n−1 divisor has bias within 3 Monte Carlo standard errors of 0
  - Given n in [5, 10, 20, 50, 100, 500] When the consistency series runs Then it returns bias and MSE per divisor per n and the result is marked as an illustration, not a proof
tests: [unit]
req: [R6, R9]
```

```crew-task
id: T18
title: Estimation screen with the MSE breakdown and the consistency chart
epic: E3
area: web
tier: mid
risk: med
after: [T17]
paths: [web/src/app/**]
goal: The student sees that "unbiased" is not the same as "most accurate": a stacked bar of bias² plus variance per estimator and a log-log chart of MSE against n.
acceptance:
  - Given a finished estimator study When I look at the screen Then each divisor has a stacked bar of bias² and variance that adds up to its MSE, and its formula is written out
  - Given the consistency series When the chart is drawn Then both axes are logarithmic and the caption says the simulation illustrates consistency and does not prove it
  - Given the table When I read it Then each estimator shows theoretical and observed bias, variance and MSE with the Monte Carlo error
tests: [unit, e2e]
req: [R6, R7]
```

```crew-task
id: T19
title: Interval methods z, t and Chebyshev with coverage and assumption flags
epic: E3
area: inference
tier: mid
risk: med
after: [T5]
paths: [web/src/functional/inference/**, web/tests/unit/inference/**]
goal: The interval math covers z with known σ, z with estimated σ, Student's t and Chebyshev at 90, 95 and 99 percent, with observed coverage, its binomial band, mean width and the assumptions each method needs.
acceptance:
  - Given Normal, n 5, R 10000, 95 percent and seed 9 When the study runs for z with estimated σ and for t Then z with estimated σ covers clearly below 95 percent and t covers within the binomial band around 95 percent
  - Given Exp(1), t and n 5 When the study runs Then the result carries a flag that normality is violated and the coverage is not presented as a guarantee
  - Given any method When the study runs Then it returns the first 100 intervals with hit or miss, the running coverage and the mean width
tests: [unit]
req: [R10, R9]
```

```crew-task
id: T20
title: Interval ladder with highlighted misses and running coverage
epic: E3
area: web
tier: mid
risk: med
after: [T19]
paths: [web/src/app/**]
goal: The student sees that 95 percent belongs to the procedure: a ladder of 100 intervals around the true μ with the misses highlighted and the running coverage against its band.
acceptance:
  - Given a finished interval study When I look at the ladder Then 100 intervals are drawn against a vertical line at the true μ and every miss uses the signal colour and is counted
  - Given the running coverage chart When the run ends Then it shows the nominal level and the binomial band, and coverage reads as hits/R with its error
  - Given a method with a violated assumption When the run ends Then the violated assumption is shown next to the result
tests: [unit, e2e]
req: [R10, R7]
```

```crew-task
id: T21
title: Preset scenario format in contracts
epic: E4
area: contracts
tier: mid
risk: med
after: [T2]
paths: [contracts/**]
goal: Presets are data, not code: contracts/scenario.md and its JSON schema describe a scenario as a question, a lab, a model, parameters, n, R, a seed, an optional prediction question with answers and a text after the run.
acceptance:
  - Given contracts/scenario.schema.json When I validate the example scenarios in contracts/ Then all of them pass and a scenario without a lab or a seed fails with a message that names the field
  - Given the scenario format When a reviewer compares it with the kernel contract from T2 Then every model and parameter name in it is the same as in the kernel contract
tests: [contract]
req: [R7, R3]
```

```crew-task
id: T22
title: Two or three checked preset scenarios for each of the four labs
epic: E4
area: research
tier: mid
risk: med
after: [T21]
paths: [docs/research/**]
goal: An instructor gets a ready lab: 8 to 12 scenarios such as "a small sample lies", "four times more data", "why n−1" and "z with estimated σ at n 5", each with a seed and the expected outcome checked offline.
acceptance:
  - Given docs/research/scenarios When I validate every file against the scenario schema Then all files pass and each of the four labs has at least two scenarios
  - Given each scenario When its expected outcome is recomputed offline with the tool and version named in the file Then the stated value or range is confirmed
tests: [contract]
req: [R7, R9]
```

```crew-task
id: T23
title: Scenario picker and the prediction step
epic: E4
area: web
tier: mid
risk: med
after: [T21, T22]
paths: [web/src/app/**]
goal: Every lab opens a preset in one click and asks for a prediction before the run, which the result then compares with what happened.
acceptance:
  - Given a lab When I open its scenario list and pick a scenario Then the model, parameters, n, R and seed are set and the scenario's question is shown at the top
  - Given a scenario with a prediction question When I answer it and run Then the answer is stored with the run and shown next to the result after the run
  - Given the prediction step When I skip it Then the run starts and the result says that no prediction was made
tests: [unit, e2e]
req: [R7]
```

```crew-task
id: T24
title: Local run journal with notes and a versioned schema
epic: E4
area: research-data
tier: mid
risk: med
after: [T2]
paths: [web/src/functional/research-data/**, web/tests/unit/research-data/**]
goal: Runs are saved in the browser with a note, a station id, the kernel version, the seed and the parameters, and survive a schema change.
acceptance:
  - Given a finished run When I save it with a note Then it is stored with an id, a time, the station id, the kernel version, the seed, the parameters, the summary and the note
  - Given saved runs When I rename a note or delete a run Then the list reflects the change after a reload
  - Given a record written with an older schema version When the journal loads Then it is migrated or skipped with a named reason, and storage full or blocked gives a visible error instead of a silent loss
tests: [unit]
req: [R4]
```

```crew-task
id: T25
title: Export a run as JSON and CSV and import it to replay
epic: E4
area: research-data
tier: high
risk: high
after: [T24]
paths: [web/src/functional/research-data/**, web/tests/unit/research-data/**]
goal: An instructor exports a run or a scenario and a student imports the file and replays exactly the same result, which the brief needs for homework and checking.
acceptance:
  - Given a saved run When I export it Then I get a JSON file with the format version, the station id, the kernel version, the seed, the parameters, the prediction, the note and the summary, and a CSV of the summary values
  - Given an exported JSON file When I import it in a fresh browser profile and replay it Then the summary values are identical to the exported ones
  - Given a file that is not valid JSON, has an unknown format version or has parameters outside the allowed ranges When I import it Then nothing is stored or run and the error names the problem
  - Given a file with a kernel version different from the current one When I import it Then the run is marked as recorded on another version and is not presented as a replay
tests: [unit, e2e]
req: [R4, R3]
```

```crew-task
id: T26
title: Independent acceptance tests for export and import
area: e2e
tier: mid
risk: med
tests_for: T25
tests: [e2e]
```

```crew-task
id: T27
title: Journal panel and A/B comparison of two saved runs
epic: E4
area: web
tier: mid
risk: med
after: [T24]
paths: [web/src/app/**]
goal: The student opens the journal, adds a note and compares two saved runs on the same axes and the same bins.
acceptance:
  - Given the journal panel When I open it Then I see saved runs newest first with station, seed, n and note, and I can rename the note and delete a run
  - Given two saved Explorer runs When I choose compare Then both are drawn on the same axes with the same bin edges and the table shows theory, run A, run B and the difference
  - Given two runs of different stations When I try to compare them Then the compare action is disabled with a reason
tests: [unit, e2e]
req: [R2, R4]
```

```crew-task
id: T28
title: Share link that encodes a scenario in the URL
epic: E4
area: research-data
tier: low
risk: med
after: [T21]
paths: [web/src/functional/research-data/**, web/tests/unit/research-data/**]
goal: An instructor can paste one link into a chat and every student opens the same lab with the same model, parameters, n, R and seed.
acceptance:
  - Given a scenario When I encode it as a URL fragment and decode it Then I get the same scenario back for all example scenarios
  - Given a fragment that was edited by hand to an unknown lab or an out-of-range parameter When I decode it Then decoding fails with a named reason and the app can fall back to the lab defaults
  - Given the encoded fragment When I check its length for every example scenario Then it is under 500 characters
tests: [unit]
req: [R3, R4]
```

```crew-task
id: T29
title: Projector hotkeys for every lab
epic: E5
area: web
tier: low
risk: med
paths: [web/src/app/**]
goal: An instructor runs a lab from the keyboard during class: Space starts or pauses, R resets, Up and Down change n, B compares with the previous run and ? shows the list of keys.
acceptance:
  - Given any lab with keyboard focus in the lab When I press Space, R, Up, Down and B Then the run starts or pauses, resets, n moves one step on its scale and the compare view opens
  - Given focus in a text or number field When I press the same keys Then they type into the field and do not control the lab
  - Given any lab When I press ? Then a dialog lists every key and closes with Escape and returns focus
tests: [unit, e2e]
req: [R8]
```

```crew-task
id: T30
title: Pause and resume give the same result as an uninterrupted run
epic: E5
area: simulation
tier: mid
risk: med
after: [T14, T15]
paths: [web/src/functional/simulation/**, web/tests/unit/simulation/**]
goal: A test for every simulation kernel proves that pausing, resuming and reset do not change or contaminate the result, as R3 asks.
acceptance:
  - Given each kernel in the simulation module with a fixed seed When I pause it at three different points and resume Then the final result equals the uninterrupted run exactly
  - Given a run that was reset in the middle When I start a new run with the same seed Then its result equals a fresh run with that seed
  - Given a new kernel added to the module When the test suite runs Then it fails until that kernel is listed in the pause test
tests: [unit]
req: [R3]
```

```crew-task
id: T31
title: Smoke test that opens and runs every station
epic: E5
area: e2e
tier: mid
risk: med
paths: [web/tests/e2e/**, tests/e2e/**]
goal: A Playwright test walks the station catalog, opens each station, runs it with its default seed and fails on a console error or an empty readout, so a move or refactor cannot silently break one station.
acceptance:
  - Given the station catalog When the smoke test runs Then it opens every station listed there, not a hand-written list
  - Given each station When it runs with its default seed Then it finishes without console errors and its main readout is not empty
  - Given a station that throws on open When the smoke test runs Then the failure names the station id
tests: [e2e]
req: [R9, R11]
```

```crew-task
id: T32
title: Reference fixtures for the six distributions and the estimator and interval studies
epic: E3
area: research
tier: mid
risk: med
after: [T6]
paths: [docs/research/**]
goal: Independent SciPy values extend T6 from the demo-path kernels to the six distributions, the three variance divisors and the interval coverage, so T8, T17 and T19 are checked against a source that the team did not write.
acceptance:
  - Given each of the six distributions When fixtures are generated offline Then docs/research holds density or mass, CDF, mean and variance at the chosen points with the SciPy version and tolerance
  - Given the variance divisors and the interval methods When fixtures are generated Then they hold the theoretical bias and MSE and the exact or simulated coverage with its band and the seed used
tests: [contract]
req: [R9]
```

```crew-task
id: T33
title: CI check that the PRD still passes crew task lint
epic: E5
area: infra
tier: low
risk: med
paths: [.github/**]
goal: A pull request that edits docs/prd.md fails early in CI if a task block is broken, instead of breaking the next crew kickoff.
acceptance:
  - Given a pull request that changes docs/prd.md When CI runs Then a job runs crew task lint and fails on any error
  - Given a pull request that does not touch docs/prd.md When CI runs Then that job is skipped
tests: [unit]
req: [R11]
```

```crew-task
id: T34
title: Visual tokens for theory, experiment, approximation and misses
epic: E5
area: design
tier: mid
risk: med
paths: [web/src/styles/**, design/**]
goal: Every lab draws theory dashed, the experiment solid, marks approximations the same way and uses one signal colour for misses, from shared tokens instead of local styles.
acceptance:
  - Given web/src/styles When I look for the tokens Then there are named tokens for theory, empirical, approximation and miss, each with a colour, a line style and a text label
  - Given the tokens When I check text and line contrast on the light and dark backgrounds Then each meets WCAG 2.2 AA for its use
  - Given design/ When a reviewer reads it Then a one-page note shows each token on a sample chart and states that the visual direction is unchanged
tests: [unit]
req: [R7, R8]
```

```crew-task
id: T35
title: Russian as the default language of the lab screens
epic: E5
area: web
tier: mid
risk: med
ready: false
paths: [web/src/app/**]
goal: The course is taught in Russian, so the lab screens default to Russian with English as the second language; waits for the captain's decision on the interface language.
acceptance:
  - Given a browser with no saved language When I open any lab Then all labels, captions and hints are in Russian
  - Given the language switch When I choose English Then the same screen is in English and the choice survives a reload
tests: [unit, e2e]
req: [R7]
```


## Third stage: a readable interface on every screen

A UI review on 2026-12-04 (1920×1080, 1366×768, 820×1180 and 390×844) found that the scene is hard to read: panels let the page behind them show through, two different sample states are visible at once, the station panel does not behave as a dialog, phone and tablet lose orbit names, and about 170 labels on a station are 7–11 px with some below 4.5:1 contrast. The layout of the home and station screens (chart first, progressive controls, compact home) is already covered by #289, #290 and #291; the tasks below cover only what those issues do not.

```crew-epic
id: E6
title: A readable interface on every screen
scenario: A student opens the lab on a laptop or a phone, opens a station or a lecture and reads it without anything bleeding through, without two conflicting sample settings and without squinting.
demo: Open the Distribution Explorer and lecture 1 at 1366×768 and 390×844; nothing shows through the panel, only the station's own n and seed are visible, Tab stays inside the panel, and every label is at least 11 px.
```

```crew-task
id: T36
title: Opaque station and lecture panels with one visible sample state
epic: E6
area: web
tier: low
risk: med
after: [T1]
paths: [web/src/app/**]
goal: An open station or lecture covers the scene completely, and while a station is open the global active-sample bar is hidden so the screen shows only the station's own n and seed.
acceptance:
  - Given a station or a lecture open at 1366×768 and 390×844 When the panel's computed background is read Then it is opaque (alpha 1), and on 390×844 the panel covers the full viewport
  - Given a station open When the page is inspected Then the global active-sample bar (n, model, seed, New sample) is not rendered or is hidden from assistive technology and from view
  - Given the station is closed When the scene is shown again Then the active-sample bar is visible with the same values as before opening
  - Given a station that uses the active sample When it is open Then it shows one line stating which sample it uses with a control to switch it
tests: [e2e]
req: [R8]
```

```crew-task
id: T37
title: Station and lecture panels behave as modal dialogs from the keyboard
epic: E6
area: web
tier: low
risk: med
after: [T1]
paths: [web/src/app/**]
goal: Keyboard and screen-reader users stay inside an open station or lecture, can close it with Escape and land back where they were; scrollable formula blocks are reachable from the keyboard.
acceptance:
  - Given a station or a lecture opened from a home card When it opens Then the panel has role dialog with aria-modal true and an accessible name equal to its title, and the content behind it is inert
  - Given an open panel When Tab or Shift+Tab is pressed 60 times Then focus never leaves the panel
  - Given an open panel When Escape is pressed with focus outside a text field Then the panel closes and focus returns to the card or link that opened it
  - Given the Distribution Explorer, CLT and Darts stations at 1366×768 and 390×844 When axe-core runs Then it reports no serious or critical violations, including scrollable-region-focusable
tests: [e2e]
req: [R8]
```

```crew-task
id: T38
title: Phone and tablet chrome: named orbits, a one-line header and a lecture step picker
epic: E6
area: web
tier: mid
risk: med
after: [T1]
paths: [web/src/app/**]
goal: On narrow screens the user can still tell the four topics apart, the header fits on one line, and a 20-step lecture is navigated without a clipped horizontal strip.
acceptance:
  - Given the home at 820×1180 and 390×844 When the orbit navigation is read Then every orbit shows its name (full or short), not only its numeral
  - Given the header at 390×844 When it is measured Then it is one line high and no item wraps; secondary items (sample journal, language) sit in a labelled overflow menu
  - Given lecture 1 at 390×844 When it opens Then the steps are shown as "Step 1 of 20" with a control that opens the full step list, and no step label is clipped by the viewport edge
  - Given any screen at 390×844 When the document is measured Then there is no horizontal page overflow
tests: [e2e]
req: [R8]
```

```crew-task
id: T39
title: Readable text floor: no label under 11 px and text contrast of at least 4.5:1
epic: E6
area: web
tier: low
risk: med
after: [T1]
paths: [web/src/app/**]
goal: Hints, captions, axis labels and keyboard hints are large and bright enough to read on a laptop and a projector, using the shared tokens from design/chart-tokens.md.
acceptance:
  - Given the home, the Distribution Explorer, the CLT station and lecture 1 at 1366×768 When every visible element that holds text is measured Then none has a computed font size below 11 px, and body text and control labels are at least 12 px
  - Given the same screens When the contrast of every visible text element against the panel background is computed Then it is at least 4.5:1
  - Given a chart When its axis tick labels are measured Then they are at least 11 px
tests: [e2e]
req: [R8]
```
