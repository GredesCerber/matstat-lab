# Performance gates (#94)

Run from `spikes/visual-foundation`, after `npm ci`:

```powershell
$env:PW_CHROMIUM='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$env:PORT='4194'
npm.cmd run e2e -- performance-budget.spec.mjs --workers=1
```

The existing config discovers this spec in an ordinary `npm run e2e`; no gate
is opt-in, skipped, marked expected-to-fail or given a relaxed threshold.
Use a single worker without other benchmarks for comparable numbers. Chrome
remains the default browser; the example uses the config's installed-browser
override. Chromium CDP and the Long Tasks API are required and fail explicitly
if unavailable. The spec resets CPU throttling, terminates its worker and closes
its temporary production server/context in cleanup.

## What is measured

- Frame gate: the real Earth scene with Scatter autoplaying, at the configured
  desktop viewport, normal motion, one second of warmup under CPU **4x**, then
  at least ten seconds of `requestAnimationFrame` intervals. The page must be
  visible and playback must remain enabled. Nearest-rank median/p95 limits are
  **16.7/33 ms**. Intervals and actual elapsed duration are attached to the test.
  This measures main-thread frame opportunities, not GPU presentation timing.
- Worker gate: the application's actual `kernel-worker.ts` runs the seeded
  contract-fixture kernel with **1,000,000 draws**; the returned theoretical hit
  count verifies the requested workload. Only module-loading warmup is excluded.
  Long Tasks API entries cover simulation, delivery and 100 ms for observer
  delivery. Any main-thread task **over 50 ms** fails. This tests the worker
  protocol/response, not the cost of rendering all returned points in React.
- Production gate: Vite builds the actual production graph and serves it using
  a temporary preview server, with a fresh browser context. Bytes are the sum of
  gzip sizes of local JS assets actually delivered through the first successful
  orbit interaction, not the sum of every lazy chunk on disk. The limit is
  **400,000 bytes**. Interaction latency is navigation-start to a completed
  orbit click with visible station links, **at most 2,000 ms**. It is a local
  interaction proxy, not a standardized network/Lighthouse TTI score.

Each test attaches JSON with its measurements and unchanged budgets. Soft
assertions report both limits of a gate before failing. Failure messages name
the budget; passing helper/worker checks cannot conceal a failing frame/bundle
check. The production build is automatic, so a missing/stale `dist` cannot
silently bypass the gate. Building for this measurement does not replace the
separate TypeScript check in `npm run build`.

## Baseline and unresolved application budgets

`performance-baseline.json` records the independent 2026-11-29 run on
application revision `d5aa2e4`, Windows x64, installed Edge, one worker. It is
evidence, not an expected-value fixture; the tests never read it. These timing
values describe this host/run and must not be generalized to every device.

| Gate | Observed | Required | Result |
| --- | ---: | ---: | --- |
| CPU4x median frame interval | 833.3 ms | <=16.7 ms | FAIL |
| CPU4x p95 frame interval | 1549.9 ms | <=33 ms | FAIL |
| Million-draw worker | no main-thread task >50 ms; worker 24.9 ms | no task >50 ms | PASS |
| Initial JS gzip | 536246 bytes | <=400000 bytes | FAIL |
| Local production interaction | 436.1 ms | <=2000 ms | PASS |

The suite consequently exits nonzero: **one test passes, two fail**. The
production payload is approximately 34% over budget independently of timing
noise. Optimizing application code/bundling is explicitly outside #94's allowed
paths. These limits have not been raised, and a red baseline is not a completed
performance pass. The application owners/captain must resolve the offending
budgets before this gate can pass and this draft can be considered done.
