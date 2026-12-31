# Scientific companion map — #296

## Result and source boundary

**Fact:** [the machine-readable map](scientific-companion-map.json) covers **28 catalogue entries**: 26 curricular instruments, the hidden legacy randomness extra, and the hidden technical contract fixture. It indexes **all 12 existing lecture scripts and 92 original steps (113 steps after the later lecture edits)**, preserving every title, one-based step route, and the 38 existing experiment presets (now 44) including their seeds and parameter aliases. This is research content for #287/#292, not a runtime import, a new lesson flow, or an edit to the shared plan.

**Fact:** the curriculum/computation baseline is [main 4e1ca14](https://github.com/GredesCerber/matstat-lab/tree/4e1ca14a3aa20155bd303cd3185af12ec308c3bc). The JSON records the full commit, catalogue digest, per-script digests (UTF-8 text normalized to LF, independent of checkout line endings), original titles and source status. Catalogue labels and condensed script titles differ for some L11/L12 topics; source links follow the actual script filename and step rather than silently renumbering anything. A passing map check does not declare draft scripts pedagogically complete.

**Fact:** the task's separate [pinned reference guide](https://github.com/GredesCerber/matstat-lab/blob/79d48dbee1bd152bb014e9ccbf785b827a36dd12/design/scientific-instrument/REFERENCES.md) is read at its supplied commit, which need not be in the checked-out main tree. References 3 and 5 support grouped concise explanations, optional depth and formulas connected to actual computations. They are review material, not runtime dependencies. Seeing Theory's index was consulted as a supplied reference; no live interaction audit or copied site content is claimed here.

## Reading contract for #292

- First layer: brief explanation (at most 45 words), primary formula, mode applicability, assumptions and method limits. Mathematical preconditions must remain visible with the formula they qualify.
- Optional depth: details, source anchors and fixed-input worked examples. No new grades, mandatory questions, completion requirements or curriculum gates are introduced. Original step titles are provenance, not new required activities.
- A primary formula is a representative identity, not an instruction to replace every mode's computed formula. Respect formulaWhen and formulaApplicability. For example, the urn hypergeometric identity belongs to view 2, Darts' uniform-region ratio to views 0/1/4, and the Bayes posterior to views 3/4.
- Parameter names, ranges, defaults and visibility conditions are taken from the current station declarations. Preserve their when semantics: an object's conditions are combined, while an array is an OR of condition objects. This reference metadata does not authorize rebuilding controls.
- Keep the original lecture and station routes unchanged. An analytic example has seed=null with an explicit reason; it is not a selectable seeded replay preset. Do not combine it with a visually plausible invented simulation result.

## Honest source relations

**Fact:** of the 29 entries now in the JSON, 18 have actual step.experiment.station links. 9 further entries have topical context in an existing live figure or explanatory step, without a direct station link. Two entries use prerequisites only, with explicit provenance caveats: randomness is an extra; contract-fixture is technical. (Transform and scatter used prerequisites until lecture 6 got its steps 4–8 and 11–13.) A prerequisite link does not claim that the step teaches the missing topic. Supplemental theory is supplied by the station/kernel and the existing [random-vector research](lecture-random-vectors.md), not an invented lesson number.

**Fact — existing preset mismatch:** L1.8 is titled Combinations but its experiment selects scheme=1, which the current construction kernel treats as arrangements; the binomial-coefficient formula applies to scheme=2. The map flags this and retains the original route. This task neither silently repairs the preset nor represents its existing result as a combinations calculation.

Source relation key: **E** = actual experiment link; **C** = topical context without that station link; **P** = disclosed prerequisite only.

| Station | Short explanation | Source steps |
| --- | --- | --- |
| urn | Compare exact counts and probabilities for urn draws, sampling without replacement, and occupancy with repeated simulations. | [L1.9 E](#lecture/1/9), [L1.10 E](#lecture/1/10), [L1.14 E](#lecture/1/14), [L1.16 E](#lecture/1/16) |
| events | Form events as sets of outcomes and compare their exact probabilities with frequencies from repeated trials. | [L1.3 E](#lecture/1/3), [L1.5 E](#lecture/1/5), [L1.6 E](#lecture/1/6), [L1.12 E](#lecture/1/12) |
| combinatorics | Count ordered or unordered selections, with or without repetition, and inspect their constructions. | [L1.7 E](#lecture/1/7), [L1.8 E](#lecture/1/8) |
| conditional | Restrict attention to event B and measure the proportion of its probability that also belongs to A. | [L2.1 E](#lecture/2/1) |
| bayes-tree | Combine prior branch probabilities and likelihoods to obtain an outcome probability and updated branch probabilities. | [L2.4 E](#lecture/2/4) |
| frequency | Follow relative frequency across repeated binary trials and compare it with the fixed success probability. | [L1.19 E](#lecture/1/19) |
| darts | Estimate geometric probability by uniform sampling and compare hit frequency with the region's measure. | [L1.17 E](#lecture/1/17), [L1.18 E](#lecture/1/18) |
| bayes | Compare conditional, total and posterior probabilities with simulated event frequencies. | [L2.3 E](#lecture/2/3), [L2.6 E](#lecture/2/6), [L2.7 E](#lecture/2/7) |
| bernoulli | Compare the exact success-count distribution with normal and Poisson approximations and repeated Bernoulli series. | [L3.1 E](#lecture/3/1), [L3.3 E](#lecture/3/3), [L3.4 E](#lecture/3/4), [L3.5 E](#lecture/3/5), [L3.6 E](#lecture/3/6), [L3.8 E](#lecture/3/8), [L3.9 E](#lecture/3/9), [L3.10 E](#lecture/3/10), [L3.11 E](#lecture/3/11), [L9.3 E](#lecture/9/3) |
| distribution | Draw a sample from the selected model and compare its empirical summaries and curves with the model's distribution. | [L5.3 E](#lecture/5/3) |
| cdf | Read cumulative probability as a right-continuous staircase or as the area under a continuous density. | [L5.2 C](#lecture/5/2) |
| moments | Compare numerical characteristics of the chosen model with summaries estimated from one sample. | [L6.1 C](#lecture/6/1), [L6.2 C](#lecture/6/2), [L6.3 C](#lecture/6/3), [L6.4 C](#lecture/6/4), [L6.5 C](#lecture/6/5) |
| balance | Place probability masses on a line and compare their weighted centre with a sample average. | [L6.1 C](#lecture/6/1) |
| transform | Map observations through a function and compare the transformed sample with the corresponding transformed law. | [L6.6 C](#lecture/6/6) |
| scatter | Compare a sample correlation with model correlation and inspect relationships that correlation can miss. | [L6.7 C](#lecture/6/7), [L6.8 C](#lecture/6/8), [L6.11 E](#lecture/6/11), [L6.12 C](#lecture/6/12), [L6.13 C](#lecture/6/13) |
| convolution | Add independent uniform draws and compare their simulated sum distribution with its exact density. | [L6.9 C](#lecture/6/9), [L6.10 C](#lecture/6/10) |
| convergence | Follow the running average of one growing sample and compare it with the model mean. | [L7.2 E](#lecture/7/2) |
| lln | Compare Chebyshev's bound with actual tails and inspect sample averages across one or many paths. | [L7.1 C](#lecture/7/1), [L7.3 C](#lecture/7/3), [L7.4 C](#lecture/7/4), [L7.5 C](#lecture/7/5) |
| clt | Compare repeated standardized sums with a normal distribution as the number of terms grows. | [L8.8 E](#lecture/8/8) |
| charfn | Average rotating unit vectors from observations and compare their complex average with the model characteristic function. | [L9.1 E](#lecture/9/1), [L9.2 E](#lecture/9/2) |
| sample | Describe observations with a variation series, frequency table, histogram and empirical distribution function. | [L10.1 C](#lecture/10/1), [L10.2 C](#lecture/10/2), [L10.3 C](#lecture/10/3), [L10.4 C](#lecture/10/4), [L10.5 C](#lecture/10/5), [L10.6 C](#lecture/10/6) |
| fit | Compare an observed sample with a hypothesized distribution using Kolmogorov distance or a grouped Pearson statistic. | [L10.7 E](#lecture/10/7), [L10.8 E](#lecture/10/8) |
| estimation | Compare variance estimates across repeated samples, including their bias, variance and mean squared error. | [L11.3 E](#lecture/11/3) |
| confidence | Build intervals for a mean or variance and examine how frequently the procedure covers the true parameter. | [L11.4 C](#lecture/11/4), [L11.5 C](#lecture/11/5), [L11.6 C](#lecture/11/6) |
| testing | Test a population mean and compare repeated rejection frequencies under the null and an alternative. | [L12.3 E](#lecture/12/3) |
| homogeneity | Compare two independent Bernoulli series to test whether their success probabilities are equal. | [L11.7 E](#lecture/11/7) |
| randomness | Count consecutive runs above or below the model median in the original order of observations. | [L2.3 P](#lecture/2/3) |
| contract-fixture | Exercise the host contract with a small Bernoulli-frequency kernel; this hidden route is for technical tests. | [L1.19 P](#lecture/1/19) |

## Interpretation checks

**Fact — population versus sample:** each entry separates a single realized sample/run from repetition of the sampling procedure. A histogram is not a population density, an empirical CDF is not a theoretical CDF, a single estimate is not its bias, and replaying one seed does not generate new independent evidence.

**Fact — method boundaries:** the map preserves finite-moment and independence conditions; distinguishes LLN prefix paths from CLT replicates; excludes Cauchy from finite-mean/variance arguments; distinguishes a pointwise band from a simultaneous path guarantee; and keeps population correlation separate from sample correlation and from independence. Characteristic functions exist even when moments do not.

**Fact — inference:** confidence level is repeated-procedure coverage, not a posterior probability for the fixed parameter in one realized interval. Exact Student/chi-square intervals need normal sampling; skewed simulations can reveal undercoverage. Null rejection rate, power, p-value and posterior probability are different quantities. The nominal type I level is a procedure property under its assumptions, not the probability that a particular null statement is true.

**Fact — goodness of fit:** ordinary continuous KS calibration requires a fully specified null; fitting parameters to the tested data or using a discrete null needs appropriate calibration. Pearson inference depends on grouping, expected counts and the fitting method, not merely subtracting a parameter count. The invalid printed L10 tables remain excluded from worked numeric evidence. Sources: [NIST KS test](https://www.itl.nist.gov/div898/handbook/eda/section3/eda35g.htm), [NIST Pearson test](https://www.itl.nist.gov/div898/handbook/eda/section3/eda35f.htm), and [the existing worked-example audit](lecture-worked-examples-audit.md). This map describes the limits; it does not claim to fix every kernel calibration issue.

## Fixed-input examples

**Fact:** all **23 worked examples** have explicit inputs, seed=null and an analytic reason. No observed Monte Carlo result is fabricated. Native acceptance tests independently enumerate or calculate their values; 11 additional comparisons exercise existing kernel numerical boundaries as systems under test. The authoritative full-precision values, tolerances and calculation methods are in JSON; the table is a compact index, not a replacement numerical oracle.

| Example | Associated instruments | Independent calculation |
| --- | --- | --- |
| choose-four-two | combinatorics | Enumerate the six unordered pairs; n!/(k!(n-k)!). |
| urn-two-marked | urn | 6*15/210 from counting marked and unmarked subsets. |
| dice-union | events | Independent enumeration of all 36 ordered fair-die outcomes. |
| conditional-ratio | conditional | Divide intersection probability by positive conditioning probability. |
| three-branch-bayes | bayes-tree, bayes | Multiply priors by likelihoods, sum weights, normalize by 43/100. |
| five-in-ten | bernoulli | 252 equally weighted success arrangements out of 1024 binary sequences. |
| frequency-standard-error | frequency | Bernoulli average variance p(1-p)/n; this is not a simulated hit rate. |
| uniform-moments | distribution | Integrate the uniform density on [-2,4]. |
| cdf-with-ties | cdf | Count three observations <=2 out of four; an empirical jump example, not an exact population CDF. |
| variance-divisors | moments, balance | Centred squared deviations sum to 32; use n=8 or n-1=7. |
| uncorrelated-dependent | scatter | Give the three pairs equal mass. E[X]=E[XY]=0, but Y=X squared is nonconstant, hence dependent. |
| squared-uniform | transform | For X uniform on [-1,1], the preimage of X squared<=1/4 is [-1/2,1/2], half the total length. |
| mean-chebyshev | lln, convergence | Use variance of the independent average 1/100; divide by epsilon squared. |
| standardized-bernoulli-sum | clt | For this fixed count only: (2-1.5)/sqrt(3/4). No normal approximation claim at n=3. |
| four-uniform-density | convolution | Exact m=4 uniform-sum cross-section at x=3/2: ((3/2)^3-4*(1/2)^3)/6 = 23/48; independently checked #233 anchor. |
| bernoulli-characteristic | charfn | Average the two equally weighted vectors 1 and exp(i*pi)=-1; tiny sine roundoff is allowed. |
| sample-empirical-cdf | sample | Three observations <=1 out of four; the upper step includes ties. |
| uniform-ks-gap | fit | Check the left and right ECDF limits at each ordered observation against Uniform(0,1). No p-value is asserted. |
| normal-variance-risk | estimation | For i.i.d. normal observations, Var(s squared)=2*sigma^4/(n-1); combine bias squared with estimator variance. |
| student-three-observations | confidence | Independently invert the df=2 Student CDF: F(t)=1/2+t/(2*sqrt(t squared+2)); sample mean=2, corrected variance=1. Exact coverage needs normal sampling. |
| known-sigma-statistic | testing | Substitute the stated summary into the known-sigma Z statistic; no invented raw sample or p-value. |
| equal-bernoulli-proportions | homogeneity | Equal observed proportions give a zero numerator and a positive pooled standard error. |
| three-runs | randomness | Count the consecutive blocks ++, -, + after ties have been removed. |

The Student example independently inverts the elementary df=2 CDF; the convolution example uses the exact rational 23/48; event probabilities enumerate outcomes or normalize declared weights. The sample variance example distinguishes divisors explicitly. None of these mathematical checks is a claim that a future UI has rendered the formula correctly.

## Reproduce and consume

From the task checkout, Node.js 24.15.0 was used without external packages or a browser:

~~~sh
node --test tests/acceptance/test_296_scientific_companion.test.mjs tests/acceptance/test_296_companion_modes.test.mjs
crew check
~~~

**Fact:** the eight task-specific checks pass. They validate exact station coverage, all source titles/step links and presets, short/optional separation, parameter names and conditions, formula modes, all worked values, selected kernel boundaries, and negative controls. Removing a station, inventing a source step, corrupting a numerical value or adding a nonexistent parameter is rejected. Before the map existed, the first five tests failed on its missing document; the two later mode/range regressions also failed before their data fixes.

**Fact:** full crew check passed with green=true, verified=true: all 17 native acceptance tests passed with zero failed or skipped tests. The web lint/types/unit/build/browser steps were skipped because the product web/ package is not yet present in this baseline. Those skipped product steps are not claimed as executed browser or UI verification.

**Fact — limits:** contract tests establish content structure/provenance and numerical witnesses, not automatic proof of every English sentence. Scientific wording also received manual/internal checks. External independent crew review is still required. There was no visual redesign, product/route change, lecture-script change, kernel change, protected configuration change or edit to existing acceptance tests. No claim is made that #292 already consumes the map or that a screen reader has exercised the proposed copy.

**Fact — cross-platform correction:** the initial Linux CI run exposed one checksum test failure because Windows checkout CRLF bytes differ from Git/Linux LF bytes. The new content digests and checks now normalize CRLF to LF; a regression distinguishes line-ending changes from actual text changes. Scientific content and original scripts were not changed for this correction.

## Position

Use the short scientific layer beside the same computation while keeping optional depth available. Preserve original routes and disclose source gaps instead of manufacturing curriculum coverage. Resolve the L1.8 preset mismatch in a separately authorized script/UI change; do not encode it as a correct combinations example. Update this map when its pinned source catalogue or lecture scripts change. The map is ready for content review and UI integration; it does not replace numerical, accessibility or browser acceptance of the product.
