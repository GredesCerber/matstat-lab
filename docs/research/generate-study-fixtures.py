"""Offline independent numerical references for #274; never import application code."""

import argparse
import hashlib
import json
import math
from pathlib import Path
import platform

import numpy as np
import scipy
from scipy import special, stats

VERSIONS = {"scipy": "1.17.0", "numpy": "2.5.5"}
SEED = 9
LEVELS = (0.9, 0.95, 0.99)
METHODS = ("z-known", "z-estimated", "student-t", "chebyshev-known")
BAND_LEVEL = 0.999  # Fixed before any simulation, per-case (not simultaneous).
HERE = Path(__file__).resolve().parent
OUTPUT = HERE / "study-reference-fixtures.json"


def distribution_cases():
    cases = []

    def add(name, family, parameters, rv, points, discrete=False):
        mean, variance = rv.stats(moments="mv")
        cases.append({
            "id": name, "family": family, "parameters": parameters,
            "kind": "mass" if discrete else "density",
            "mean": float(mean), "variance": float(variance),
            "points": [{"x": x, "densityOrMass": float((rv.pmf if discrete else rv.pdf)(x)),
                        "cdf": float(rv.cdf(x))} for x in points],
        })

    add("normal-shifted", "normal", {"mu": 3, "sigma": 2}, stats.norm(loc=3, scale=2), [-5, -1, 1, 3, 5, 7, 11])
    add("uniform-both-edges", "uniform", {"a": -2, "b": 4}, stats.uniform(loc=-2, scale=6), [-3, -2, -1, 1, 4, 5])
    add("exponential-rate-2", "exponential", {"rate": 2}, stats.expon(scale=0.5), [-1, 0, 0.5, 1, 2, 5])
    for p in (0, 0.3, 1):
        add(f"bernoulli-p-{p}", "bernoulli", {"p": p}, stats.bernoulli(p), [-1, 0, 0.5, 1, 2, 3], True)
    for n, p in ((10, 0.25), (0, 0.7), (4, 0), (4, 1)):
        add(f"binomial-n-{n}-p-{p}", "binomial", {"trials": n, "p": p}, stats.binom(n, p), [-1, 0, 1, 2.5, 4, 10, 11], True)
    for rate in (0, 3):
        add(f"poisson-rate-{rate}", "poisson", {"rate": rate}, stats.poisson(rate), [-1, 0, 1, 3, 3.5, 7, 15], True)
    return cases


def variance_cases():
    rows = []
    for n in (5, 10, 20, 50, 100, 500):
        pivot_mean, pivot_variance = stats.chi2.stats(n - 1, moments="mv")
        for name, denominator in (("n-1", n - 1), ("n", n), ("n+1", n + 1)):
            bias = float(4 * pivot_mean / denominator - 4)
            variance = float(16 * pivot_variance / denominator**2)
            rows.append({"n": n, "divisor": name, "populationVariance": 4,
                         "bias": bias, "variance": variance, "mse": variance + bias**2})
    return rows


def critical(method, confidence, n):
    if method == "chebyshev-known":
        return 1 / math.sqrt(1 - confidence)
    rv = stats.t(n - 1) if method == "student-t" else stats.norm()
    return float(rv.isf((1 - confidence) / 2))


def exact_case(n, confidence, method):
    value = critical(method, confidence, n)
    rv = stats.t(n - 1) if method in ("student-t", "z-estimated") else stats.norm()
    tail = float(2 * rv.sf(value))
    sigma = 2
    expected_s = sigma * math.sqrt(2 / (n - 1)) * math.exp(
        float(special.gammaln(n / 2) - special.gammaln((n - 1) / 2)))
    scale = expected_s if method in ("student-t", "z-estimated") else sigma
    return {"n": n, "confidence": confidence, "method": method,
            "critical": value, "coverage": 1 - tail, "tailProbability": tail,
            "populationSigma": sigma, "expectedWidth": 2 * value * scale / math.sqrt(n)}


def simulation_cases():
    rows = []
    for family, repetitions in (("normal", 10000), ("exponential", 100000)):
        rng = np.random.Generator(np.random.PCG64(SEED))
        n = 5
        mu, sigma = (3, 2) if family == "normal" else (1, 1)
        samples = rng.normal(mu, sigma, size=(repetitions, n)) if family == "normal" else rng.exponential(scale=1, size=(repetitions, n))
        means = samples.mean(axis=1)
        sd = samples.std(axis=1, ddof=1)
        sample_hash = hashlib.sha256(samples.astype("<f8").tobytes()).hexdigest()
        for confidence in LEVELS:
            for method in METHODS:
                value = critical(method, confidence, n)
                estimated = method in ("z-estimated", "student-t")
                half = value * (sd if estimated else np.full(repetitions, sigma)) / math.sqrt(n)
                lower, upper = means - half, means + half
                hit = (lower <= mu) & (mu <= upper)
                hits = int(hit.sum())
                observed = hits / repetitions
                interval = stats.binomtest(hits, repetitions).proportion_ci(confidence_level=BAND_LEVEL, method="exact")
                prediction = None
                if family == "normal":
                    expected = exact_case(n, confidence, method)["coverage"]
                    lo, hi = stats.binom.interval(BAND_LEVEL, repetitions, expected)
                    prediction = {"level": BAND_LEVEL, "expectedCoverage": expected,
                                  "lowerHits": int(lo), "upperHits": int(hi)}
                guarantee = "finite-variance-bound" if method == "chebyshev-known" else "normal-exact" if family == "normal" and method != "z-estimated" else "none"
                rows.append({
                    "id": f"{family}-n5-{confidence}-{method}", "family": family,
                    "populationMean": mu, "populationSigma": sigma, "n": n,
                    "repetitions": repetitions, "seed": SEED, "sampleSha256": sample_hash,
                    "confidence": confidence, "method": method, "critical": value,
                    "hits": hits, "coverage": observed,
                    "mcse": math.sqrt(observed * (1 - observed) / repetitions),
                    "meanWidth": float(np.mean(2 * half)),
                    "meanWidthMcse": float(np.std(2 * half, ddof=1) / math.sqrt(repetitions)) if estimated else 0,
                    "confidenceInterval": {"method": "Clopper-Pearson", "level": BAND_LEVEL,
                                           "lower": float(interval.low), "upper": float(interval.high)},
                    "predictionBand": prediction, "normalitySatisfied": family == "normal",
                    "guarantee": guarantee,
                    "preview": [{"index": i, "sample": samples[i].tolist(), "lower": float(lower[i]),
                                 "upper": float(upper[i]), "hit": bool(hit[i])} for i in range(3)],
                })
    return rows


def generate():
    actual = {"scipy": scipy.__version__, "numpy": np.__version__}
    if actual != VERSIONS:
        raise SystemExit(f"Pinned versions required: {VERSIONS}; found {actual}")
    return {
        "schema": "statum-study-reference/v1",
        "provenance": {"versions": actual, "python": platform.python_version(),
                       "rng": "numpy.random.Generator(PCG64)", "seed": SEED,
                       "generatorSha256": hashlib.sha256(Path(__file__).read_text(encoding="utf-8").encode()).hexdigest(),
                       "networkDuringGeneration": False},
        "tolerance": {"absolute": 1e-12, "relative": 1e-12},
        "sources": [f"https://docs.scipy.org/doc/scipy-1.17.0/reference/generated/scipy.stats.{name}.html" for name in ("norm", "uniform", "expon", "bernoulli", "binom", "poisson", "chi2", "t", "binomtest")]
                   + ["https://numpy.org/doc/stable/reference/random/bit_generators/pcg64.html"],
        "distributions": distribution_cases(), "varianceRisk": variance_cases(),
        "exactNormalCoverage": [exact_case(n, confidence, method) for n in (5, 20, 100) for confidence in LEVELS for method in METHODS],
        "monteCarloCoverage": simulation_cases(),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify the committed JSON without writing it")
    args = parser.parse_args()
    data = generate()
    rendered = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    if args.check:
        if OUTPUT.read_text(encoding="utf-8") != rendered:
            raise SystemExit("Reference JSON differs from independent regeneration")
        print("Independent offline regeneration matches the committed reference JSON")
    else:
        OUTPUT.write_text(rendered, encoding="utf-8", newline="\n")
        print(f"Wrote {OUTPUT.name}: {len(data['distributions'])} laws, {len(data['varianceRisk'])} risks, "
              f"{len(data['exactNormalCoverage'])} exact coverage and {len(data['monteCarloCoverage'])} simulation cases")
