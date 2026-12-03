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

Proposed roster. The captain confirms it before approval. The work goes to the team, so the deputy captain owns no area and only drives the plan.

```crew-team
punyzxc: design, review
pluxha: web
adekin06: e2e, infra
Jumalinova: research, contracts
```

`GredesCerber` (deputy captain) has no area on purpose: they approve and launch the plan while acting as captain, and their agent takes free tasks only when the team is short.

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
