# Mobile layout performance check (#198)

Run the baseline and candidate prototypes on separate local ports. Keep other browser tests stopped during the measurement. From the candidate's `spikes/visual-foundation` directory:

```powershell
node tests/mobile-performance.mjs http://127.0.0.1:4286/ http://127.0.0.1:4287/
```

Use Chrome with the baseline on `d5aa2e4`. The script opens the Sample station with seed 193 and autoplay in a 390×844 touch viewport. It applies CDP CPU throttling at 4×, waits for readouts, warms the page for 1.5 s and samples frame gaps and renderer metrics for 4 s. It outputs separate baseline, candidate, candidate and baseline runs. Use the raw run values to see variation.

This is a local comparison for one route and emulated viewport. The dedicated scene and bundle budgets remain covered by #94.

## Recorded runs

The original comparison recorded baseline frame medians of 32.9 and 33.3 ms and candidate medians of 32.9 and 33.0 ms. A repeat using the script on Chrome 158.0.8127.37 showed more local variation:

| Run | Frame gaps | Median frame gap (ms) | Script (ms) | Layout (ms) |
| --- | ---: | ---: | ---: | ---: |
| Baseline 1 | 99 | 13.9 | 2818 | 95 |
| Candidate 1 | 51 | 62.5 | 2633 | 77 |
| Candidate 2 | 29 | 125.1 | 2456 | 74 |
| Baseline 2 | 29 | 131.9 | 2556 | 81 |

The two comparisons do not establish a repeatable frame-time improvement or regression.
