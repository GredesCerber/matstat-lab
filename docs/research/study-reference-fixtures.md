# Independent distribution and study references — #274

**Fact:** [study-reference-fixtures.json](study-reference-fixtures.json) extends the independent [demo-path references](demo-path-fixtures.md) with 12 distribution cases across six families, 18 normal variance-risk cases, 36 exact normal-coverage cases and 24 seeded Monte Carlo coverage cases. It is a numerical reference dataset for T8 #250, T17 #259 and T19 #261, not a new application API. No application kernel, project random generator or product output is imported during generation.

## Protocol and reproduction

**Fact:** the generator uses SciPy **1.17.0**, NumPy **2.5.5** and CPython **3.12.15**. Inputs, numeric tolerances, `seed=9`, simulation sizes and the per-case 99.9% bands were fixed before running the generator. Node acceptance tests were written and observed failing before the reference existed. No package is added to the application.

Prepare the external scientific environment once, then regenerate without network access:

```powershell
uv run --no-project --python 3.12.15 --with scipy==1.17.0 --with numpy==2.5.5 python -c "import scipy, numpy; print(scipy.__version__, numpy.__version__)"
uv run --offline --no-project --python 3.12.15 --with scipy==1.17.0 --with numpy==2.5.5 python docs/research/generate-study-fixtures.py
uv run --offline --no-project --python 3.12.15 --with scipy==1.17.0 --with numpy==2.5.5 python docs/research/generate-study-fixtures.py --check
node --test tests/acceptance/test_274_reference_fixtures.test.mjs
```

The first command may download the interpreter/packages. The two generation commands use `--offline`; the Python generator performs no network calls. `--check` compares the independent regeneration with the committed JSON without writing. A source SHA-256, normalized to LF, records the generator revision. Byte reproduction was verified on Windows with the versions above; other architectures may differ by a few floating-point ulps. Consumers compare finite numeric values using `abs(actual − expected) <= 1e-12 + 1e-12 * abs(expected)`, not rounded display strings. A changed dependency or generator requires explicit regeneration and review.

## Distribution conventions

**Fact:** every case records parameters, density or mass, CDF, mean and variance. Base cases have at least six finite evaluation points including values outside finite support. Boundary cases cover Bernoulli p=0/1, Binomial n=0 and p=0/1, and Poisson rate=0. Discrete cases include noninteger points: mass is zero there, while the CDF includes all integers at or below the point.

| Family | Parameters and interpretation | Independent source |
| --- | --- | --- |
| Normal | μ=3, σ=2; variance is 4 | [SciPy norm](https://docs.scipy.org/doc/scipy-1.17.0/reference/generated/scipy.stats.norm.html) |
| Uniform | a=−2, b=4; SciPy loc=a, scale=b−a | [SciPy uniform](https://docs.scipy.org/doc/scipy-1.17.0/reference/generated/scipy.stats.uniform.html) |
| Exponential | rate λ=2; SciPy scale=1/λ=0.5 | [SciPy expon](https://docs.scipy.org/doc/scipy-1.17.0/reference/generated/scipy.stats.expon.html) |
| Bernoulli | success probability p | [SciPy bernoulli](https://docs.scipy.org/doc/scipy-1.17.0/reference/generated/scipy.stats.bernoulli.html) |
| Binomial | integer trial count, success probability p | [SciPy binom](https://docs.scipy.org/doc/scipy-1.17.0/reference/generated/scipy.stats.binom.html) |
| Poisson | nonnegative rate λ | [SciPy poisson](https://docs.scipy.org/doc/scipy-1.17.0/reference/generated/scipy.stats.poisson.html) |

**Conventions:** these are dimensionless examples. SciPy's uniform density takes the value 1/(b−a) at both endpoints, and exponential density at zero is λ; isolated density endpoint values do not change a continuous distribution's probabilities. Infinite support is exercised through finite tail points, not JSON infinities. Invalid-parameter rejection is the product module's separate responsibility: SciPy's NaN policy is not a proposed application validation policy.

## Variance estimation

**Assumption:** independent normal observations with unknown mean and population variance σ²=4. Write Q=Σ(Xᵢ−X̄)²/σ². This is the [normal variance pivot documented by NIST](https://www.itl.nist.gov/div898/handbook/eda/section3/eda358.htm), with χ²(n−1) distribution. For divisor d∈{n−1,n,n+1}, the estimate is σ²Q/d. The generator takes the pivot mean/variance from [SciPy chi2](https://docs.scipy.org/doc/scipy-1.17.0/reference/generated/scipy.stats.chi2.html) and computes:

`bias = σ²((n−1)/d − 1)`, `variance = 2σ⁴(n−1)/d²`, `MSE = variance + bias²`.

**Fact:** for n=5 the bias/MSE pairs are `(0, 8)`, `(−0.8, 5.76)` and `(−4/3, 16/3)`. All three divisors are supplied for n∈{5,10,20,50,100,500}. These values apply to the normal population; using them for arbitrary skewed laws would ignore the fourth central moment. The consistency series is an illustration; the finite table is not a proof of consistency. Distribution-level Binomial `trials` and study-level sample size `n` are distinct parameters.

## Interval coverage and Monte Carlo uncertainty

**Assumptions:** iid observations; S uses divisor n−1. `z-known` uses known population σ; `z-estimated` substitutes S into a normal critical value; `student-t` uses S and t(n−1), as in [NIST's normal-mean interval](https://www.itl.nist.gov/div898/handbook/eda/section3/eda352.htm); `chebyshev-known` uses known population σ and critical value 1/√(1−confidence). Chebyshev's finite-variance bound remains valid under the sampled exponential population. Substituting S into this bound would not preserve that guarantee and is not done here.

**Fact:** exact normal coverage is computed for n∈{5,20,100} at 90%, 95% and 99%. The first two estimated-scale methods have a [Student pivot](https://docs.scipy.org/doc/scipy-1.17.0/reference/generated/scipy.stats.t.html); `z-estimated` therefore has actual coverage `2 F_t(zcrit)−1`, not its nominal level. Normal known-scale and Chebyshev-known coverage use the normal CDF. Expected widths use E[S]=σ√(2/(n−1))Γ(n/2)/Γ((n−1)/2). `tailProbability` retains small excluded probabilities even when `1−tailProbability` rounds to 1 in binary64.

For n=5 and nominal 95%:

| Method | Exact normal coverage | Normal observed (R=10000) | Exp(1) observed (R=100000) |
| --- | ---: | ---: | ---: |
| z, known σ | 0.95 | 0.9515 | 0.95645 |
| z, estimated σ | 0.8784403402128016 | 0.8721 | 0.81030 |
| Student t | 0.95 | 0.9499 | 0.88146 |
| Chebyshev, known σ | 0.999992255783569 | 1.0000 | 0.99917 |

**Fact:** each population uses `Generator(PCG64(9))`, with one fixed `(R,5)` sample matrix shared by all methods and confidence levels. Each record includes its matrix SHA-256, first three sample/interval witnesses, hit count, mean width and Monte Carlo standard errors. [PCG64](https://numpy.org/doc/stable/reference/random/bit_generators/pcg64.html) is independent of the application's counter-based random mapping. **The same seed number does not promise the same application observations or hit count.** Numerical consumer tests may inject the recorded sample witnesses; statistical tests using a different random source must use their own predeclared bands.

Two different uncertainty objects are deliberately named:

- `confidenceInterval`: 99.9% Clopper–Pearson interval for unknown true coverage, using [SciPy binomtest](https://docs.scipy.org/doc/scipy-1.17.0/reference/generated/scipy.stats.binomtest.html). It is present for both populations.
- `predictionBand`: 99.9% equal-tail **count** band from Binomial(R, exact normal coverage), present only for normal populations. It tests the actual analytic coverage, including the lower plug-in-z coverage. It is not a band around 0.95 for every method.

The bands are per case, not simultaneous over all 24 cases. Records for methods on the same sample matrix are correlated. Exponential results carry `normalitySatisfied:false`; normal z/t nominal confidence is not a guarantee there. Monte Carlo estimated standard errors are sampling summaries, not deterministic error bounds. A zero estimated MCSE after all hits does not establish perfect true coverage; the Clopper–Pearson lower endpoint remains below 1.

## Contract checks and use

**Fact:** the six Node tests run without Python, SciPy, network or an application package. They check all distribution points against independent elementary formulas (normal CDF by Simpson integration), variance risk against exact arithmetic, df=4 Student coverage against its elementary CDF, sample-level interval witnesses and all-hit Clopper–Pearson endpoints. A corrupted expected CDF is deliberately rejected. This checks the reference contract, not application modules that have not yet landed.

**Position:** use these references in T8/T17/T19 alongside the earlier demo fixtures. Compare exact quantities with the stated numeric tolerance; use recorded observations for deterministic interval tests and independent predeclared count bands for fresh Monte Carlo runs. Keep product RNG replay tests separate. Further distributions or non-normal exact coverage need their own references rather than extrapolation from this finite grid.
