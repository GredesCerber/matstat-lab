# Live simulation visualizations

The [production catalog] contains **23 visible stations**. Start Vite from the repository root with `npm --prefix web run dev -- --host 127.0.0.1 --port 4175` to use the station links below. The inventory uses the catalog, station renderer and kernel source, with seeded checks of representative result payloads. Status describes what the implementation conveys. A browser smoke check also confirmed that all 23 routes load.

- **Covered** means the existing view exposes how inputs produce the result.
- **Partial** means some modes or visual steps already show that connection.
- **Gap** means the current view primarily shows a result or an aggregate. A compact view of the generating process would add something the chart cannot show on its own.

## Probability

| Station | Status and current evidence | Smallest useful addition |
| --- | --- | --- |
| [`urn`](http://127.0.0.1:4175/#station/urn) | **Partial.** The editable urn (view 4) uses `urn.samples`, `counts`, `replace` and `focus` in [UrnDraw]. The legacy counting, hypergeometric and balls-in-boxes modes (views 1–3) still plot their outputs via [the urn kernel]. Counting covers all four order/replacement schemes. | Reuse the drawn-sequence view for one trial in views 1 and 2. Show the draw changing the urn population when there is no replacement, retain the observed colour count, then point to the corresponding PMF cell. In view 3, reveal one seeded placement sequence and the empty boxes it contributes. Existing `trial` and frequency results identify the statistic. Supply a bounded set of draws or placements from that same trial where only the statistic is available. |
| [`events`](http://127.0.0.1:4175/#station/events) | **Covered.** [OutcomeSpace] consumes `space.parts`, membership flags and `flashes` for two dice, three coins and the deck of 36 cards. The highlighted outcome explains the event counts and the ratio of favourable to possible outcomes. | Exercise the existing visual with a seeded outcome inside and outside the selected event for all three experiments. |
| [`frequency`](http://127.0.0.1:4175/#station/frequency) | **Gap.** [The geometric kernel] returns Bernoulli running-frequency paths, reference probability and bounds as chart series. | Reveal a short success/failure prefix from an existing seeded path. For each displayed step show successes divided by trials and highlight the corresponding point on that path. Use the path's own counts or expose a prefix from its existing trials if needed. |
| [`darts`](http://127.0.0.1:4175/#station/darts) | **Partial.** [Board] shows Bertrand's chord constructions, Buffon's needles and custom regions in a segment, square or cube (views 2–4). The region boards share the [outcome icon] from [#333]. The sine-squared and quarter-disc presets (views 0–1) show classified hit/miss points in [the geometric kernel]. | Apply the same compact hit/miss treatment to the two presets using their existing point classification. Keep the quarter-disc hit ratio linked to the estimate of π. Retain the separate construction methods in the chord view. |
| [`bayes`](http://127.0.0.1:4175/#station/bayes) | **Partial.** [BayesTree] traces prior-to-posterior paths from `tree.particles` and `observe` (view 3). [Tetrahedron] exposes the actual last face, trial and events for Bernstein (view 2/model 1, [#483]). Event geometry (view 1), the product-only counterexample (view 2/model 2) and guessing (view 4) are primarily aggregate views in [the Bayes kernel]. | In view 1, highlight a point's memberships in the existing event regions and tie them to intersections/unions. In the second independence model, show the actual selected element from the eight-outcome Ω and the event set it belongs to. In guessing, follow one known/guessed and correct/incorrect trial through the posterior. If individual classifications are missing, return a bounded outcome from the loops already producing each count. |
| [`bernoulli`](http://127.0.0.1:4175/#station/bernoulli) | **Partial.** [TrialsMachine] uses `machine.rows` to show how success/failure becomes a count in the exact law and approximation view. [The Bernoulli kernel] supplies frequency bounds (view 1) and the probability field/approximation surface (view 2). | For frequency, show a real repeated series' count, share and whether it falls inside the selected tolerance. For the field, highlight one `(n,k)` cell and the contributing success count beside its exact or approximate value. Label exact calculated surfaces and simulated samples. |

## Random variables

| Station | Status and current evidence | Smallest useful addition |
| --- | --- | --- |
| [`distribution`](http://127.0.0.1:4175/#station/distribution) | **Gap.** [The distribution kernel] shows empirical histograms or mass bars against the model and linked views. It supports normal, uniform, exponential, binomial, Poisson and typed discrete laws or densities. | Highlight where one actual draw goes in the histogram bin or discrete support cell. Use a bounded prefix of the same sample, the actual bin edges or support, and the model's stated probability or density. Keep density and point probability distinct. |
| [`cdf`](http://127.0.0.1:4175/#station/cdf) | **Partial.** [OutcomeFlight] renders the two-dice map, frequencies, cutoff and bounded picks from `outcomes`. The five map variants share that view. The uniform, exponential and normal sources in [the random-vector kernel] show shaded area and a linked CDF. | For continuous sources, highlight one seeded draw relative to the cutoff and link the area to the CDF marker. Show separately that the empirical share comes from counted draws and the theoretical value comes from the density integral. |
| [`moments`](http://127.0.0.1:4175/#station/moments) | **Gap.** [The random-vector kernel] returns the histogram or mass plot and readouts for centre, spread and shape across Bernoulli, binomial, Poisson, uniform, exponential, normal, gamma and beta. | Show one real sample's contribution to the sample mean and the squared distance from it. Match the displayed divisor to the station's variance convention, and use the current law and chart reference marks. |
| [`balance`](http://127.0.0.1:4175/#station/balance) | **Covered.** [Beam] uses the weighted positions and balance result from `beam`. Moving a weight shifts the fulcrum and demonstrates signed torque and weighted mean. | Retain the link between the visible fulcrum, the weight movement and the mean readout when testing the existing keyboard interaction. |
| [`transform`](http://127.0.0.1:4175/#station/transform) | **Gap.** [The random-vector kernel] produces the transformed law and histogram for affine, exponential, decreasing exponential and square maps, plus a point mass for zero affine slope. | Follow a bounded set of paired input/output values from the same draws through the selected function to the output bin. For the zero-slope case show all inputs arriving at one value and preserve the point-mass representation. |
| [`scatter`](http://127.0.0.1:4175/#station/scatter) | **Partial.** [The random-vector kernel] returns actual point clouds, regression lines and geometry for normal, disc, parabola and ring experiments. The matching experiment returns a count distribution against its exact/Poisson laws. | In matching mode reveal a single seeded permutation, mark fixed points and link their count to its bar. For the clouds, highlight one actual pair and its signed contribution to covariance, using the sampled coordinates and sample means. Include the nonlinear cases with near-zero correlation. |

## Limit theorems

| Station | Status and current evidence | Smallest useful addition |
| --- | --- | --- |
| [`convolution`](http://127.0.0.1:4175/#station/convolution) | **Gap.** [The limit-theorem kernel] shows the distribution of sums against the exact and normal laws, with moment and distance readouts. | Show the terms from one existing replicate, their sum and its destination bin. Use the selected number of terms and the same term values consumed by the kernel. |
| [`convergence`](http://127.0.0.1:4175/#station/convergence) | **Covered.** [MethodPreview] grows a real sample prefix with `collect(settings)` and recomputes the chart/formula from that prefix. | Keep prefix size, chart and numeric readout synchronized through pause and resume. Coordinate with the LLN laboratory work to reuse the prefix mechanism. |
| [`lln`](http://127.0.0.1:4175/#station/lln) | **Partial.** [The limit-theorem kernel] shows running paths, exact tail vs Chebyshev bound, and a corridor of many paths with an outside-share readout. It includes built-in laws and a typed source. | Show the next actual observation and the running-mean update on one existing path. In tail/corridor views link the selected cutoff or a path that leaves the corridor to the exact/bound or observed-share readout. Treat Cauchy separately where a population mean is undefined. |
| [`clt`](http://127.0.0.1:4175/#station/clt) | **Partial.** [The limit-theorem kernel] exposes histograms and reference overlays, distance vs sample size, the Poisson lemma and a ridge via [Surface3D]. Sources vary by mode, including a typed source and a Cauchy counterexample where available. | Trace one existing replicate from sample mean through standardization into the histogram using its source and scale. For distance/ridge views tie the selected sample size to its actual distance. In the Poisson lemma view show the existing region used in the comparison. |
| [`charfn`](http://127.0.0.1:4175/#station/charfn) | **Covered.** [Phasor] animates a bounded set of unit vectors from `phasor.xs` and shows their empirical mean against the exact value. The single-law and sum modes share it. The sum adds a product comparison and linked chart. | Check the plotted resultant against the numeric real/imaginary readouts in both modes. |

## Statistical inference

| Station | Status and current evidence | Smallest useful addition |
| --- | --- | --- |
| [`sample`](http://127.0.0.1:4175/#station/sample) | **Partial.** [The sampling kernel] shows the histogram, empirical CDF, and representative vs biased sampling. The biased view already links sampled region, estimates and their errors. Built-in normal, uniform and exponential sources plus typed sources share the views. | Use a few existing sample values to show bin membership, sorted ECDF jumps, or inclusion by the biased sampler. Keep the displayed region and the appropriate mean/error readouts tied to the selected sample. |
| [`fit`](http://127.0.0.1:4175/#station/fit) | **Partial.** [The sampling kernel] shows the Kolmogorov largest-gap markers and Pearson cell contributions with linked plots. | Use the ECDF and theoretical values to highlight the marked gap and show its contribution to the decision. For Pearson link a selected existing cell's observed and expected counts to its contribution and the sum. Retain the fitted/fixed-model and merged-cell rules. |
| [`estimation`](http://127.0.0.1:4175/#station/estimation) | **Gap.** [The inference kernel] compares estimator spread, bias vs sample size and MSE vs sample size for normal and skewed exponential data. | From a real replicate show both variance estimates from shared squared deviations using divisors `n` and `n−1`. Highlight the estimates in the spread plot and use the same readouts for bias and MSE decomposition in the other views. |
| [`confidence`](http://127.0.0.1:4175/#station/confidence) | **Partial.** [The inference kernel] has coverage-vs-size and first-40-interval views for a mean or a variance, with exact-method assumptions and normal/skewed laws. The interval chart already marks misses. | Trace one of the displayed intervals from sample estimate and applicable critical value to its endpoints, then classify coverage against the fixed truth. Link the coverage curve to the selected size and method without implying that nominal confidence is the observed fraction. |
| [`testing`](http://127.0.0.1:4175/#station/testing) | **Covered.** [DecisionZones] pairs seeded statistics and rejections with the critical region. [The testing kernel] supplies z/t selection, null/alternative truth, left/right/two-sided settings, achieved rates, and a power surface from the same experiment settings. | Keep the named zones and rejection reason readable when switching between critical-region, power and type-I controls. Verify that the shown statistics come from the relevant truth condition. |
| [`homogeneity`](http://127.0.0.1:4175/#station/homogeneity) | **Gap.** [The inference kernel] shows the first two-proportion test's statistic, p-value and decision plus a histogram and repeated-run rejection rate. | Expose the first trial's two existing success totals and sample sizes. Show their proportions, pooled proportion and standardized difference, then mark the statistic relative to its cutoff. Label the decision as a single trial and the rejection rate as a batch statistic. |

## Lecture figures

The interactive lectures use eleven live figures (`web/src/app/lectures/figures/specs.mjs`). Each one already shows the mechanism behind its outcome, so none needs a new model for #516. Each figure expands into the station named in the last column, which is where the outcome is inspected further.

| Figure | Mechanism shown | Outcome in the model | Station it expands into |
| --- | --- | --- | --- |
| `clt-factory` | Sums of draws stacking into a normal shape | Each draw adds to one sum; the histogram collects the standardised sums | [`clt`](http://127.0.0.1:4175/#station/clt) |
| `ci-wall` | Repeated intervals around a fixed truth | Each interval either covers μ or misses it | [`confidence`](http://127.0.0.1:4175/#station/confidence) |
| `estimate-cloud` | Repeated samples giving a cloud of estimates | Each sample yields one estimate, placed as a point | [`estimation`](http://127.0.0.1:4175/#station/estimation) |
| `lln-corridor` | Running means entering and leaving a corridor | Each path is one sequence of running means; the readout is the share outside the corridor | [`lln`](http://127.0.0.1:4175/#station/lln) |
| `centre-mass` | Weights on a beam balancing at their mean | Each weight is a mass at its point; the fulcrum sits at the mean | [`balance`](http://127.0.0.1:4175/#station/balance), [`moments`](http://127.0.0.1:4175/#station/moments), [`convolution`](http://127.0.0.1:4175/#station/convolution) |
| `geo-darts` | Darts landing on a board, hit or miss | Each dart is a point; hit or miss sets its colour and the ratio gives the estimate | [`darts`](http://127.0.0.1:4175/#station/darts) |
| `rv-function` | A random variable as a function from outcomes to values | Each outcome is carried to its value X(ω) | [`cdf`](http://127.0.0.1:4175/#station/cdf) |
| `sample-life` | A living population being sampled | Each member is either in the sample or not | [`sample`](http://127.0.0.1:4175/#station/sample) |
| `test-court` | A hypothesis judged on a statistic | Each trial gives one statistic that is either inside or outside the critical region | [`testing`](http://127.0.0.1:4175/#station/testing) |
| `charfn-arrows` | Unit vectors e^{itX} averaged to φ(t) | Each value turns into one arrow; their mean is the empirical estimate of φ(t) | [`charfn`](http://127.0.0.1:4175/#station/charfn) |
| `random-pair` | A cloud of pairs with the law of each coordinate beside it; a strip of X carried by a function to a strip of Y | Each point is one pair; its colour says whether it is in the corner or the strip, or the sign of its product of deviations | [`scatter`](http://127.0.0.1:4175/#station/scatter), [`transform`](http://127.0.0.1:4175/#station/transform) |

The figures add no random draws of their own. They read the same seeded runs as their stations, so a replay of a station shows the same outcomes here.

## Coverage map (#516)

Every visible station and lecture figure is mapped to an existing visual model or to one focused delivery task. Each task names its model, the outcome it shows, and Given/When/Then criteria. The tasks were filed as `status:needs-spec` for the captain to review before they move to `ready`.

| Simulation | Visual model |
| --- | --- |
| `urn` view 4 | Existing: [UrnDraw] |
| `urn` views 1–3 | [#551] drawn balls and placements |
| `events` | Existing: [OutcomeSpace] |
| `frequency` | [#552] success/failure series |
| `bernoulli` view 0 | Existing: [TrialsMachine] |
| `bernoulli` views 1–2 | [#552] success/failure series |
| `darts` views 2–4 | Existing: [Board], chord constructions, Buffon needles, [outcome icon] ([#333]) |
| `darts` views 0–1 | [#553] hit/miss board for the presets |
| `bayes` view 2 model 1 | Existing: [Tetrahedron] ([#483]) |
| `bayes` view 3 | Existing: [BayesTree] |
| `bayes` views 1, 2 (model 2), 4 | [#554] outcome and its events |
| `distribution` | [#555] single draws in bins, cutoff, moments |
| `cdf` two-dice map | Existing: [OutcomeFlight] |
| `cdf` continuous sources | [#555] single draws in bins, cutoff, moments |
| `moments` | [#555] single draws in bins, cutoff, moments |
| `balance` | Existing: [Beam] |
| `transform` | [#556] paired values |
| `scatter` | [#556] paired values |
| `convolution` | [#557] terms to a sum or mean |
| `convergence` | Existing: [MethodPreview] |
| `lln` | [#557] terms to a sum or mean |
| `clt` | [#557] terms to a sum or mean |
| `charfn` | Existing: [Phasor] |
| `sample` | [#558] single observations to bins, ECDF and fit |
| `fit` | [#558] single observations to bins, ECDF and fit |
| `estimation` | [#559] one replicate to an estimate, interval or decision |
| `confidence` | [#559] one replicate to an estimate, interval or decision |
| `testing` | Existing: [DecisionZones] |
| `homogeneity` | [#559] one replicate to an estimate, interval or decision |
| The eleven lecture figures | Existing: see [Lecture figures](#lecture-figures) |

Hidden catalogue entries (`combinatorics`, `conditional`, `bayes-tree`, `randomness`, `contract-fixture`) are not public and are not mapped.

Each delivery task should preserve the current random stream and numerical results. With the same model, parameters and seed, the displayed example must replay identically. Label the sample, trial position, and whether the quantity is exact, observed or an approximation. Expose outcome text alongside shape or colour, keep controls keyboard-reachable, and provide an immediate static result in reduced motion. Bound the amount animated per update and cancel stale animation on new results, pause or close. Check a narrow phone and desktop layout. Use [#333] and the [tetrahedron PR][#483] as references.

Coordinate the result/provenance fields with the [home preview task][#290]. A home card can reuse a completed result or a labelled demo snapshot. Use saved results for previews and reserve live runner work for the station itself.

[production catalog]: ../../web/src/app/stations/catalog.ts
[UrnDraw]: ../../web/src/app/stations/urn-draw.tsx
[OutcomeSpace]: ../../web/src/app/stations/outcome-space.tsx
[Board]: ../../web/src/app/stations/board.tsx
[outcome icon]: ../../web/src/app/stations/outcome-icon.tsx
[BayesTree]: ../../web/src/app/stations/bayes-tree.tsx
[Tetrahedron]: ../../web/src/app/stations/tetrahedron.tsx
[TrialsMachine]: ../../web/src/app/stations/trials-machine.tsx
[OutcomeFlight]: ../../web/src/app/stations/outcome-flight.tsx
[Beam]: ../../web/src/app/stations/beam.tsx
[MethodPreview]: ../../web/src/app/method-preview.tsx
[Surface3D]: ../../web/src/app/stations/surface-3d.tsx
[Phasor]: ../../web/src/app/stations/phasor.tsx
[DecisionZones]: ../../web/src/app/stations/decision-zones.tsx
[the urn kernel]: ../../web/src/app/kernels/lecture-combinatorics/kernel.mjs
[the geometric kernel]: ../../web/src/app/kernels/lecture-geometric-probability/kernel.mjs
[the Bayes kernel]: ../../web/src/app/kernels/lecture-conditional-bayes/kernel.mjs
[the Bernoulli kernel]: ../../web/src/app/kernels/lecture-bernoulli-approximations/kernel.mjs
[the distribution kernel]: ../../web/src/app/kernels/lecture-distribution-explorer/kernel.mjs
[the random-vector kernel]: ../../web/src/app/kernels/lecture-random-vectors/kernel.mjs
[the limit-theorem kernel]: ../../web/src/app/kernels/lecture-limit-theorems/kernel.mjs
[the sampling kernel]: ../../web/src/app/kernels/lecture-sampling-goodness-of-fit/kernel.mjs
[the inference kernel]: ../../web/src/app/kernels/lecture-estimation-intervals/kernel.mjs
[the testing kernel]: ../../web/src/app/kernels/lecture-hypothesis-tests/kernel.mjs
[#290]: https://github.com/GredesCerber/matstat-lab/issues/290
[#551]: https://github.com/GredesCerber/matstat-lab/issues/551
[#552]: https://github.com/GredesCerber/matstat-lab/issues/552
[#553]: https://github.com/GredesCerber/matstat-lab/issues/553
[#554]: https://github.com/GredesCerber/matstat-lab/issues/554
[#555]: https://github.com/GredesCerber/matstat-lab/issues/555
[#556]: https://github.com/GredesCerber/matstat-lab/issues/556
[#557]: https://github.com/GredesCerber/matstat-lab/issues/557
[#558]: https://github.com/GredesCerber/matstat-lab/issues/558
[#559]: https://github.com/GredesCerber/matstat-lab/issues/559
[#333]: https://github.com/GredesCerber/matstat-lab/issues/333
[#483]: https://github.com/GredesCerber/matstat-lab/pull/483
