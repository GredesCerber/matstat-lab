# Fullscreen and visual regression gates (#95)

From `spikes/visual-foundation`, after `npm ci`:

```powershell
$env:PW_CHROMIUM='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$env:PORT='4195'
npm.cmd run e2e -- fullscreen-visual.spec.mjs --project=desktop --workers=1
```

The existing desktop project discovers the spec during ordinary `npm run e2e`.
Mobile projects retain their existing mobile-only spec. No application,
dependency, shared harness or Playwright configuration is changed.

## Coverage and semantics

- At **1366x768, 1920x1080 and 3840x2160**, dynamically traverse every catalog
  station (including the two hidden URL stations) and all four orbits. Wait for
  first results or an explicit pending station; alerts/loading are not accepted
  as a passing layout. Seed is 95, with each station's default parameters.
- Require exact document/viewport dimensions, a scene at `(0,0,width,height)`,
  and no framing border on the scene or its ancestors. Normal station/card
  borders are internal UI, not a window around the viewport scene.
- Measure real HTML and SVG text-node Range rectangles against non-scrollable hidden/clip
  ancestors, including line-clamped descriptions. Internal scrollports are
  recoverable content, and their off-screen text is not treated as lost text.
  Ignore CSS-hidden/screen-reader-only text, inert background controls, MathML
  duplicates and the unfocused skip link. A synthetic regression case proves
  that actually clipped text fails while scrollable content does not.
  This text-node check does not exhaust every parameter combination or language;
  the configured English desktop
  UI is the measured surface. Existing i18n/browser tests remain separate.
- Record **21 PNG baselines**: four orbits plus Distribution Explorer, Sample
  and Scatter at all three sizes. Use reduced motion, a fixed browser clock,
  deterministic routes/seed, loaded fonts and a completed intro. Keep the Earth
  and charts in the image: no broad mask can conceal a scene/layout regression.
  Pixel threshold is 0.15 with zero allowed differing pixels beyond it.
  A test-only HTML bootstrap loads bundled IBM Plex Mono 400 and 500 before
  mounting the unchanged app: satellite glyph widths are cached at first draw,
  and a cold font cache otherwise makes those widths nondeterministic.
- Separately observe the **actual camera angle**, at normal motion and real
  time, over three seconds without input at each viewport. The current 2D
  renderer calls `cos(camera)` immediately after clearing its Earth canvas; a
  test-local wrapper observes that argument and returns the native value
  unchanged. It does not advance the camera itself. A renderer rewrite must
  update this observation contract; it must not silently become a generic
  screenshot-change check of unrelated animated stars.

These are current-main candidate screenshots for review, not approval of any
existing clipping. The geometry/text gate remains red if captured UI violates
the issue's criteria. PNG names include the Playwright project and platform;
these captures are Windows/installed Edge 158.0.4370.33, bundled local fonts,
DPR 1. Other platform/browser baselines need their own reviewed captures rather
than silently sharing different rasterization or skipping the test.

## Demonstrated negative control

```powershell
$env:STATUM_VISUAL_MUTATION='1'
npm.cmd run e2e -- fullscreen-visual.spec.mjs --project=desktop --workers=1 --grep baselines
Remove-Item Env:STATUM_VISUAL_MUTATION
```

The flag only injects a red heading, never changes the application files or
goldens, and can only turn a gate red. This was executed: all three viewport
cases failed with expected/actual/diff PNG attachments. Ordinary runs must not
set the flag. An initial recording uses `--update-snapshots`; never use that
flag to accept a changed image without reviewing it. The normal replay and
the full suite run without updating goldens.

## Current limitations and handoff

Current main `65b5dd2` has visibly cut station descriptions, including Darts and
Moments. The clipping assertions intentionally report these rather than adding
exceptions. Their removal needs application code changes outside #95's
`tests/**` scope, or an explicit owner decision changing the criterion; see
crew question #218. This work is a draft and is not a completed green visual
acceptance pass. Full raw per-route/angle reports are attached by Playwright.

Local `npm test` passed all 76 cases and `npm run build` passed. Full `crew check`
reports `verified:false` with every configured step skipped; it provides no
application-test evidence. Full E2E results are reported in the PR independently.

Final focused run: **7 passed, 3 failed**. All 32 routes per size passed scene,
document and framing checks; four orbit views per size contained clipped card
text. The 21 screenshot comparisons and all three camera observations passed.
Two more complete screenshot replays passed (**6 cases**, no updates); the
negative control then failed all three cases with diff attachments. A compact
machine-readable record is in `fullscreen-baseline-audit.json`, with one diff
example in `evidence/fullscreen-negative-control-1366x768-diff.png`.
