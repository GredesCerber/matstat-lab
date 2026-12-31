# Lectures 4–12 checked against their PDFs

2026-12-31. Each lecture script (English and Russian) was compared with every page of its PDF: definitions, theorems and their conditions, formulas, worked examples and numbers. The numbers were recomputed. The PDFs are the teacher's material and stay out of `main`; only page numbers are given here.

`"status": "ready"` means that the script states the main results of the PDF without contradicting it. Side examples, proofs and exercises of the PDF may be absent.

## Result

| Lecture | Status | What the comparison changed |
| --- | --- | --- |
| L04 | ready | σ-algebra and probability space (pp. 3–4); probability is the area, the share of darts only approaches it; the circle of Bertrand's chord has radius 1; the notes take 1/2 as the answer (p. 3) |
| L05 | ready | measurable function (p. 1); $P(X = a)$ and $P(X \le a)$ through $F$ (p. 6); which functions are distribution functions (p. 3); indicator, binomial, Poisson, uniform and normal laws (pp. 3, 6–10) |
| L06 | **draft** | condition of existence of $M(X)$, which $\Phi$ is meant, the link to the central limit theorem. Not covered: see below |
| L07 | ready | the general inequality with $M\lvert X\rvert^k$ (p. 2); Markov's theorem (pp. 6–7); $\ge$ in Markov's inequality; independence in Poisson's theorem |
| L08 | ready | which $\Phi$ is meant; the problem with the Poisson sum (pp. 3–5); the noise level of the Kolmogorov distance on the figure (not from the PDF) |
| L09 | ready | which $\Phi$ is meant (p. 3); $\varphi$ is real only for symmetry about zero; the limit theorem holds where $F$ is continuous |
| L10 | ready | Kolmogorov's theorem, his function and the decision rule (pp. 7–8); the letter $r$ and the form of $\chi^2$ (p. 11) |
| L11 | ready | the exact and the approximate interval for a variance (pp. 4–10); the meaning of $s^2$ (pp. 2–3); when $z$ is used (p. 4); operands that give the printed 9.72 and 2.31 |
| L12 | ready | the test for a mean with unknown variance (p. 5); left-sided region (pp. 4–5); goodness of fit for three laws, skewness and excess (pp. 6–10); operands that give the printed 1.01 |

## What lecture 6 still lacks

The script has six steps; the PDF has 43 pages. Nothing in the script contradicts the PDF, but these parts are absent:

- mode, median, moments, skewness and excess (pp. 4–9);
- expectation and variance of the binomial, Poisson, exponential and normal laws (pp. 9–12);
- the law of a function of a random variable (pp. 14–18);
- joint, marginal and conditional laws, independence (pp. 19–25);
- covariance and correlation (pp. 34–39);
- conditional expectation and regression (pp. 40–43).

The stations `moments`, `transform` and `scatter` already show most of this. Steps should be added after step 5: other lectures and stations link to steps 1–5 by number.

## Where the script differs from the PDF on purpose

Errors of the PDFs with numerical consequences are listed in [lecture-worked-examples-audit.md](lecture-worked-examples-audit.md). Found in addition:

- L07 p. 4: the bound after (114) lacks $\varepsilon^2$ in the denominator.
- L08 p. 2: the ratio (117) and the corollary have misplaced powers and roots; p. 5 equates $P(S < n)$ with a sum that includes $k = n$. The limit is the same.
- L10 p. 8: the rule takes $\alpha_0 = k(z_0)$, but large $\alpha_0$ supports $H_0$ only for $\alpha_0 = 1 - k(z_0)$. The script uses the second form.
- L10 p. 11: the degrees of freedom of $\chi^2$ are counted from the sample size; they come from the number of intervals.
- L11 p. 5: the error of the corrected variance is printed as $\sqrt{2\hat s/(n - 1)}$; p. 6 uses the right $\hat s^2\sqrt{2/(n - 1)}$.
- L12 p. 3: the integral for $\Phi$ lacks the factor $1/\sqrt{2\pi}$; p. 9: the expected frequency is $n p_i$, not $n_i p_i$.
