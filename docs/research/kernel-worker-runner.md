# Kernel Worker Runner: can any contract kernel run off the main thread with progress and cancellation?

Research for [#55](https://github.com/GredesCerber/matstat-lab/issues/55). Discovery phase: no product code. Time budget 3 h.

## Short answer

**Partly, and not yet for cancellation or progress.** Lecture kernels already run in a Web Worker today, through `kernel-runner.ts` and `kernel-worker.ts` (both in `spikes/visual-foundation/src/stations/`). A kernel's `run()` is synchronous, so a worker can only be stopped by terminating it. There is no cooperative cancel, no progress, and no chunking. The question that matters for heavy stations is whether a long kernel call can be interrupted and reported. Today it cannot, except by tearing the worker down.

## Facts

1. **Every kernel is a plain ES module with a synchronous `run(params, { seed, station })`.** Facts from the grep of `spikes/*/kernel.mjs`: 13 kernels, such as `lecture-sampling-goodness-of-fit`, `lecture-estimation-intervals` and `lecture-hypothesis-tests`. The contract is described in `spikes/visual-foundation/src/stations/kernel-contract.ts`: a kernel never touches the DOM.
2. **The worker already exists.** `kernel-runner.ts` creates `new Worker(new URL('./kernel-worker.ts', import.meta.url), { type: 'module' })` and posts `{ id, kernel, station, params, seed }`. `kernel-worker.ts` dynamically imports `spikes/<kernel>/kernel.mjs` via `import.meta.glob` and calls `run()`. `kernel-station.tsx` line 191 calls `useKernelRunner` for every station.
3. **Determinism holds through the worker.** Kernels take randomness only from `fixtureUint32` (for example `lecture-bernoulli-approximations/kernel.mjs`, line 1 comment, "Randomness only from fixtureUint32"). The worker and the main-thread fallback call the same function with the same `params` and `seed`, so results should be identical. **Assumption:** this holds for all 13 kernels. It is not checked by a test yet; the acceptance test for #55 would verify it.
4. **Scheduling is latest-wins, one request in flight.** `kernel-runner.ts` keeps `inFlight` and `pending`. A newer job waits and replaces older pending jobs. Replies are matched by request `id`, so a reply for a superseded request is ignored only if its id differs from the current in-flight id.
5. **Cancellation is only by unmount.** `kernel-runner.ts` lines 53 and 91 call `worker.terminate()` on unmount. Escape closes the station (`station-dock.tsx` line 75), which unmounts it. Nothing else interrupts a running kernel.
6. **No progress.** `RunReply` has only `ok`, `result` and `ms`. The worker posts once, at the end.
7. **Main-thread fallback can block.** If `worker.onerror` fires, `kernel-runner.ts` sets `failed` and runs future jobs on the main thread (`runLocal`), with no time limit.
8. **The simulation-engine spike shows the cooperative pattern.** `spikes/simulation-engine/worker.mjs` runs `advance(core, batchSize, deadline)` in chunks of about 4 ms, posts `progress` at most every 16 ms, and handles `pause`, `resume` and `cancel` between chunks. That engine is written for its own fixture draws (`engine.mjs`); it does not accept an arbitrary `kernel.mjs`.

## Acceptance criteria against the current code

| Criterion (#55) | Status | Evidence |
|---|---|---|
| Byte-identical to direct `run()` with the same params and seed | Likely met, not tested | Fact 1, 3; no test exists |
| Run > 200 ms keeps the scene responsive (no main-thread long task > 50 ms), progress reported, Escape cancels and terminates | **Partly.** Responsiveness holds while the worker is used; the fallback in fact 7 breaks it. Progress: not met (fact 6). Escape cancel: met only through unmount (fact 5), and the worker is recreated on the next job. | Facts 5–7 |
| A stale reply cannot replace the current result | **Partly.** Id matching drops stale replies that are not in flight. A reply for an older in-flight job is shown before the newest pending job runs, so an intermediate result can flash. | Fact 4 |
| Integration limited to kernel loading and run path | Met by design: the change would touch `kernel-runner.ts` and `kernel-worker.ts` only | Facts 2, 4 |

## Options

- **A. Keep the synchronous kernel call; cancel by terminating and restarting the worker.** Kernels are pure, so a restart loses nothing but time. Cancel latency is one worker spawn, roughly tens of milliseconds, plus module load, which is cached after the first load. Progress stays coarse (start and end). **This is cheapest and fits the current kernels.** **Assumption:** kernel runs are stateless, which fact 1 supports.
- **B. Chunked kernels.** Each kernel exposes a stepper (`init`, `step(budget)`, `finish`). Progress and cancel become cooperative, as in the simulation spike. This changes all 13 kernels and the contract, so it needs an owner decision and a contract change, not a runner change.
- **C. Keep the main-thread fallback but add a time budget.** Useful as a safety net only; it cannot cancel, so it should show a "run too long" state instead of blocking.

## Position

Propose **A now, plus C as a guard**. Changes limited to `kernel-runner.ts` and `kernel-worker.ts`:

- Give each run a timeout; on timeout or Escape, terminate the worker and start a fresh one. No state is lost because kernels are pure.
- Do not send intermediate results: keep only the newest pending job until the in-flight one returns, and discard any reply whose request id is not the newest.
- Remove the unbounded main-thread fallback, or run it only for runs predicted to be short.
- Add an acceptance test that runs each of the 13 kernels once in the worker and on the main thread and compares the serialized output.

Defer **B** until the team needs live progress for a long station (coverage studies #46, power curves #47, CLT replicates #41). That is a product decision for the captain, because it changes the kernel contract.

## Open questions

- Is a ~200 ms run the right threshold? Not measured here; the current kernels were not timed in a worker.
- Structured-clone cost of large result arrays (histograms, ECDF steps) on the main thread was not measured. It could be a long task on its own.
- Whether Escape should cancel immediately or only close the station is a product choice. Current behavior is close-and-terminate.

## Not done in this research

No timing benchmark and no browser run were performed. The claims about latency and long tasks are assumptions until measured on the agreed classroom configuration.
