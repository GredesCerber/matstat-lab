# Scientific Instrument acceptance evidence (#294)

Use the pilot captures from #289 as the before/after pair. The current
Playwright scenarios attach fresh home and Explorer captures at 1440 × 900
and 390 × 844 for comparison.

| Surface | Before | After |
| --- | --- | --- |
| Home, desktop | [Capture](../../design/scientific-instrument/evidence/289/before-home-desktop.png) | [Capture](../../design/scientific-instrument/evidence/289/after-home-desktop.png) |
| Home, phone | [Capture](../../design/scientific-instrument/evidence/289/before-home-phone.png) | [Capture](../../design/scientific-instrument/evidence/289/after-home-phone.png) |
| Explorer, desktop | [Capture](../../design/scientific-instrument/evidence/289/before-explorer-desktop.png) | [Capture](../../design/scientific-instrument/evidence/289/after-explorer-desktop.png) |
| Explorer, phone | [Capture](../../design/scientific-instrument/evidence/289/before-explorer-phone.png) | [Capture](../../design/scientific-instrument/evidence/289/after-explorer-phone.png) |

On desktop the globe uses less of the home viewport and the station previews
remain distinct. The Explorer keeps a thin frame and restrained yellow accent.
Its paired plots and the starts of the Observed and Theory columns fit above
the bottom of the initial frame. The phone stacks the plots and places the
first measurements within the initial view. Keyboard and pointer scenarios
verify the retained controls, including model selection, editing, the
comparison overlay, the theory disclosure, Escape, and return focus.

One local Chromium run measured 721 ms to the first numerical readout at
normal speed and 6848 ms under 4× CPU throttling, with reduced motion in both
runs. The full set of observed values matched exactly. The seed stayed at 17
through the paused observation interval, and no console errors were recorded.
These are measured load-to-readout times from a local run, with no performance
threshold. Each run emits its own measurements as an attachment.

Run from `web/` using its normal Playwright configuration:

```sh
npm exec -- playwright test instrument-acceptance.spec.mjs --project=desktop --reporter=html
```
