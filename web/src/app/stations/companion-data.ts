/* Generated from docs/research/scientific-companion-map.json (schema statum-scientific-companion/v1, sourceCommit 4e1ca14a3aa20155bd303cd3185af12ec308c3bc).
 * Do not edit by hand: the unit test tests/unit/companion.test.mjs compares this file with the JSON.
 * Every lecture link of the map is kept; a link the map repeats for the same station and step is shown once
 * (20 repeats in the map). */
export type CompanionSource = { lecture: number; step: number; title: string; href: string; relation: string };
export type CompanionWhen = Record<string, number[]> | Record<string, number[]>[];
export type CompanionEntry = {
  id: string;
  title: string;
  brief: string;
  primaryFormula: string;
  formulaWhen?: CompanionWhen;
  formulaApplicability: string;
  assumptions: string[];
  limitations: string[];
  details: string;
  interpretation: Record<string, string>;
  sources: CompanionSource[];
  provenanceCaveat?: string;
};
export type CompanionExample = { id: string; stations: string[]; inputs: Record<string, number | number[]>; method: string };

export const COMPANION: Record<string, CompanionEntry> = {
  "urn": {
    "id": "urn",
    "title": "Urn",
    "brief": "Compare exact counts and probabilities for urn draws, sampling without replacement, and occupancy with repeated simulations.",
    "primaryFormula": "P(S=s)=\\dfrac{\\binom{K}{s}\\binom{N-K}{r-s}}{\\binom{N}{r}}",
    "formulaWhen": {
      "view": [
        2
      ]
    },
    "formulaApplicability": "Apply this formula only in view=2 (hypergeometric sampling), not in the counting or occupancy views.",
    "assumptions": [
      "For this formula, select the hypergeometric view: r items are sampled uniformly without replacement from N items, K marked.",
      "N, K, r and s are feasible integer counts; the selected sampling mechanism matters."
    ],
    "limitations": [
      "Unordered multisets obtained by sequential sampling with replacement are generally not equally probable."
    ],
    "details": "Other views count constructions or place balls into boxes. Ordered draws, unordered subsets and multisets have different counts; selecting one mechanism does not justify using another mechanism's probability.",
    "interpretation": {
      "singleRun": "One draw produces one marked-item count S; its probability is a theoretical model value.",
      "repeatedSampling": "R independently constructed draws produce empirical frequencies that vary across repeated experiments."
    },
    "sources": [
      {
        "lecture": 1,
        "step": 7,
        "title": "The urn scheme: four formulas",
        "href": "#lecture/1/7",
        "relation": "experiment"
      }
    ]
  },
  "events": {
    "id": "events",
    "title": "Outcomes and events",
    "brief": "Form events as sets of outcomes and compare their exact probabilities with frequencies from repeated trials.",
    "primaryFormula": "P(A\\cup B)=P(A)+P(B)-P(A\\cap B)",
    "formulaWhen": {
      "op": [
        2
      ]
    },
    "formulaApplicability": "This is the union identity, corresponding to op=2. Other event operations require their own displayed formula.",
    "assumptions": [
      "The selected finite model defines outcomes and event membership.",
      "Counting favorable outcomes over all outcomes requires equiprobability."
    ],
    "limitations": [
      "Classical counting is invalid when outcomes have unequal probabilities unless their weights are included."
    ],
    "details": "Union includes outcomes in either event and counts their overlap once. Intersection, difference and complement are distinct operations. Keep the exact count separate from its simulated frequency.",
    "interpretation": {
      "singleRun": "One outcome either belongs to an event or does not; its membership is not an estimate of the event probability.",
      "repeatedSampling": "The relative frequency over n trials estimates probability under the chosen sampling model."
    },
    "sources": [
      {
        "lecture": 1,
        "step": 3,
        "title": "Kinds of events. A complete group",
        "href": "#lecture/1/3",
        "relation": "experiment"
      }
    ]
  },
  "combinatorics": {
    "id": "combinatorics",
    "title": "Combinatorics",
    "brief": "Count ordered or unordered selections, with or without repetition, and inspect their constructions.",
    "primaryFormula": "\\binom{n}{k}=\\dfrac{n!}{k!(n-k)!}",
    "formulaWhen": {
      "scheme": [
        2
      ]
    },
    "formulaApplicability": "The displayed binomial-coefficient formula applies to scheme=2. The preserved L1.8 preset currently uses scheme=1.",
    "assumptions": [
      "For this formula, n objects are distinguishable, order is ignored, and repetition is forbidden.",
      "n and k are integers with 0 <= k <= n."
    ],
    "limitations": [
      "A count alone does not specify the probability mechanism used to generate selections."
    ],
    "details": "The kernel also supports permutations, arrangements and repeated selections. The current L1 step titled Combinations links to scheme=1, which the kernel treats as arrangements; preserve that existing link and disclose the mismatch rather than silently changing its meaning.",
    "interpretation": {
      "singleRun": "A construction is one possible selection; its count is an exact combinatorial value.",
      "repeatedSampling": "Repeated random selections need not make every displayed construction equally likely."
    },
    "sources": [
      {
        "lecture": 1,
        "step": 5,
        "title": "Combinatorics. Arrangements and permutations",
        "href": "#lecture/1/5",
        "relation": "experiment"
      }
    ],
    "provenanceCaveat": "L1.8 is titled Combinations but its source preset selects scheme=1 (arrangements), while the combination formula applies to scheme=2. The source preset is preserved and flagged rather than silently repaired."
  },
  "conditional": {
    "id": "conditional",
    "title": "Conditional probability",
    "brief": "Restrict attention to event B and measure the proportion of its probability that also belongs to A.",
    "primaryFormula": "P(A\\mid B)=\\dfrac{P(A\\cap B)}{P(B)}",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "P(B) must be positive.",
      "The rectangle experiment samples uniformly in the unit square."
    ],
    "limitations": [
      "An empirical conditional ratio is undefined if the finite run contains no B hits."
    ],
    "details": "Conditioning changes the reference population. It is not equivalent to moving A, assuming independence, or dividing by the original number of all sampled points.",
    "interpretation": {
      "singleRun": "One point is classified by its membership in A and B; it does not provide a conditional probability by itself.",
      "repeatedSampling": "Among repeated points that enter B, the proportion also entering A estimates P(A|B)."
    },
    "sources": [
      {
        "lecture": 2,
        "step": 1,
        "title": "Conditional probability",
        "href": "#lecture/2/1",
        "relation": "experiment"
      }
    ]
  },
  "bayes-tree": {
    "id": "bayes-tree",
    "title": "Bayes tree",
    "brief": "Combine prior branch probabilities and likelihoods to obtain an outcome probability and updated branch probabilities.",
    "primaryFormula": "P(H_i\\mid A)=\\dfrac{q_i\\ell_i}{\\sum_j q_j\\ell_j}",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "Hypotheses form a mutually exclusive exhaustive partition, with normalized nonnegative priors q_i.",
      "Likelihoods are probabilities and the evidence probability is positive."
    ],
    "limitations": [
      "A posterior is undefined when the model assigns zero probability to the evidence."
    ],
    "details": "Prior, likelihood and posterior answer different questions. A posterior depends on the chosen model and prior; it is not merely the likelihood written in reverse.",
    "interpretation": {
      "singleRun": "One particle follows one hypothesis branch and may or may not produce the evidence.",
      "repeatedSampling": "The branch proportions among repeated evidence-producing particles estimate the model posterior."
    },
    "sources": [
      {
        "lecture": 2,
        "step": 4,
        "title": "Total probability formula",
        "href": "#lecture/2/4",
        "relation": "experiment"
      }
    ]
  },
  "frequency": {
    "id": "frequency",
    "title": "Frequency",
    "brief": "Follow relative frequency across repeated binary trials and compare it with the fixed success probability.",
    "primaryFormula": "\\hat p_N=\\dfrac{1}{N}\\sum_{i=1}^{N}X_i",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "Trials are independent with a common success probability p for the Bernoulli model.",
      "Each observation is coded 0 or 1."
    ],
    "limitations": [
      "A finite frequency need not equal p, and a pointwise error band is not a guarantee for every time on a path."
    ],
    "details": "The law of large numbers concerns a limiting sampling procedure. It does not require the path to move monotonically toward p after every observation.",
    "interpretation": {
      "singleRun": "One observation is a success or failure; a completed sequence gives one relative frequency.",
      "repeatedSampling": "Separate repeated sequences give different frequencies around p; their standard error decreases as N grows."
    },
    "sources": [
      {
        "lecture": 1,
        "step": 15,
        "title": "Statistical definition of probability",
        "href": "#lecture/1/15",
        "relation": "experiment"
      }
    ]
  },
  "darts": {
    "id": "darts",
    "title": "Darts",
    "brief": "Estimate geometric probability by uniform sampling and compare hit frequency with the region's measure.",
    "primaryFormula": "P(A)=\\dfrac{\\operatorname{mes}(A)}{\\operatorname{mes}(D)}",
    "formulaWhen": {
      "view": [
        0,
        1,
        4
      ]
    },
    "formulaApplicability": "Use this length/area/volume ratio only for uniform-point views 0, 1 and 4. Bertrand view=2 and Buffon view=3 define other sampling spaces/measures and need their own mode-specific formulas.",
    "assumptions": [
      "Points are sampled uniformly and independently in the declared domain D.",
      "The target is measurable and D has finite positive measure."
    ],
    "limitations": [
      "Different random-chord mechanisms in Bertrand's problem define different probability models and answers."
    ],
    "details": "Area, length or volume is selected by the experiment dimension. Buffon's needle additionally needs its declared angle and position mechanism; a geometrically attractive picture does not establish uniform sampling.",
    "interpretation": {
      "singleRun": "A single throw either hits or misses the target; its location is one observation.",
      "repeatedSampling": "A sequence of throws gives an empirical hit rate with sampling error."
    },
    "sources": [
      {
        "lecture": 1,
        "step": 16,
        "title": "Geometric definition of probability",
        "href": "#lecture/1/16",
        "relation": "experiment"
      }
    ]
  },
  "bayes": {
    "id": "bayes",
    "title": "Bayes",
    "brief": "Compare conditional, total and posterior probabilities with simulated event frequencies.",
    "primaryFormula": "P(B_i\\mid A)=\\dfrac{P(B_i)P(A\\mid B_i)}{\\sum_j P(B_j)P(A\\mid B_j)}",
    "formulaWhen": {
      "view": [
        3,
        4
      ]
    },
    "formulaApplicability": "The posterior formula applies directly to views 3 and 4. Event views 0/1 and independence view 2 need their own displayed identity, even though they share this kernel.",
    "assumptions": [
      "The B_i form a partition with specified priors and likelihoods.",
      "The evidence event has positive probability."
    ],
    "limitations": [
      "Pairwise independence does not imply mutual independence, and no observed evidence gives no empirical posterior."
    ],
    "details": "For the guessing-student example, the numerator for guessed given correct is (1-skill)/m. The source audit corrects the printed numerator; it must not be replaced by skill/m.",
    "interpretation": {
      "singleRun": "One simulated trial produces an outcome; its latent branch and observed event are distinct.",
      "repeatedSampling": "Repeated event counts estimate total and posterior probabilities under the same model."
    },
    "sources": [
      {
        "lecture": 2,
        "step": 3,
        "title": "Independence: pairwise and mutual",
        "href": "#lecture/2/3",
        "relation": "experiment"
      }
    ]
  },
  "bernoulli": {
    "id": "bernoulli",
    "title": "Bernoulli",
    "brief": "Compare the exact success-count distribution with normal and Poisson approximations and repeated Bernoulli series.",
    "primaryFormula": "P(K=k)=\\binom{n}{k}p^k(1-p)^{n-k}",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "n is fixed and trials are independent with the same probability p.",
      "The count k is an integer between 0 and n."
    ],
    "limitations": [
      "Poisson and normal approximations can be inaccurate in small-sample or tail regimes; continuity correction changes interval approximations."
    ],
    "details": "Keep an exact finite binomial probability distinct from its approximation and from a simulated frequency. A normal density value by itself is not a discrete point probability without the appropriate scaling.",
    "interpretation": {
      "singleRun": "One series of n trials gives one count K, not its entire sampling distribution.",
      "repeatedSampling": "R repeated series produce count frequencies that can be compared with the exact mass function."
    },
    "sources": [
      {
        "lecture": 3,
        "step": 1,
        "title": "Bernoulli formula",
        "href": "#lecture/3/1",
        "relation": "experiment"
      },
      {
        "lecture": 9,
        "step": 6,
        "title": "Exact versus approximate",
        "href": "#lecture/9/6",
        "relation": "experiment"
      }
    ]
  },
  "distribution": {
    "id": "distribution",
    "title": "Distribution Explorer",
    "brief": "Draw a sample from the selected model and compare its empirical summaries and curves with the model's distribution.",
    "primaryFormula": "F(x)=P(X\\le x),\\qquad \\operatorname{Var}(X)=E[(X-E[X])^2]",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "The chosen parameters define the probability model and its support.",
      "Population mean and variance require the corresponding moments to exist."
    ],
    "limitations": [
      "A continuous density is not a point probability; bin width and finite sample size affect the histogram."
    ],
    "details": "Discrete bars show mass, while continuous histogram density integrates to one. The preserved L5.3 route uses legacy dist/n/scale aliases; current kernel controls use law and its named parameters. This map records both without rewriting the source route.",
    "interpretation": {
      "singleRun": "The histogram, empirical CDF and sample summaries describe one realized sample.",
      "repeatedSampling": "Repeated samples fluctuate around model summaries; a matching seed replays a computation rather than creating independent new evidence."
    },
    "sources": [
      {
        "lecture": 5,
        "step": 3,
        "title": "Density: probability as area",
        "href": "#lecture/5/3",
        "relation": "experiment"
      }
    ]
  },
  "cdf": {
    "id": "cdf",
    "title": "Distribution function",
    "brief": "Read cumulative probability as a right-continuous staircase or as the area under a continuous density.",
    "primaryFormula": "F(x)=P(X\\le x)",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "X is the declared random variable, including its mapping from outcomes.",
      "For a continuous density, probabilities are obtained by integration."
    ],
    "limitations": [
      "The course also uses P(X<x); the two conventions differ at atoms and must not be interchanged there."
    ],
    "details": "At a mass point the jump height is P(X=x). For continuous models a single point has probability zero even when its density is positive.",
    "interpretation": {
      "singleRun": "One observation has one value; the theoretical CDF describes model probability, not that individual outcome.",
      "repeatedSampling": "An empirical CDF from repeated observations estimates cumulative model probability."
    },
    "sources": [
      {
        "lecture": 5,
        "step": 2,
        "title": "The distribution function",
        "href": "#lecture/5/2",
        "relation": "context"
      }
    ]
  },
  "moments": {
    "id": "moments",
    "title": "Moments",
    "brief": "Compare numerical characteristics of the chosen model with summaries estimated from one sample.",
    "primaryFormula": "\\operatorname{Var}(X)=E[(X-\\mu)^2],\\qquad \\mu=E[X]",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "Variance requires a finite second moment; higher shape measures require higher moments.",
      "Independence is needed for the usual variance-addition identity without covariance terms."
    ],
    "limitations": [
      "The familiar three-sigma percentage is a normal-model statement, not a universal finite-variance law."
    ],
    "details": "Chebyshev bounds apply more broadly but are often loose. A symmetric appearance does not by itself establish normality, and a finite plotted sample cannot establish that an infinite-population moment exists.",
    "interpretation": {
      "singleRun": "A sample mean, median, mode or variance is a descriptive statistic of the observed data.",
      "repeatedSampling": "The statistic changes across repeated samples; unbiasedness concerns its expectation over repetitions."
    },
    "sources": [
      {
        "lecture": 6,
        "step": 1,
        "title": "Expectation is a centre of mass",
        "href": "#lecture/6/1",
        "relation": "context"
      },
      {
        "lecture": 6,
        "step": 2,
        "title": "Variance is the spread",
        "href": "#lecture/6/2",
        "relation": "context"
      },
      {
        "lecture": 6,
        "step": 3,
        "title": "The three sigma rule",
        "href": "#lecture/6/3",
        "relation": "context"
      },
      {
        "lecture": 6,
        "step": 4,
        "title": "The shape of a law: mode, median, moments",
        "href": "#lecture/6/4",
        "relation": "context"
      },
      {
        "lecture": 6,
        "step": 5,
        "title": "Expectation and variance of the main laws",
        "href": "#lecture/6/5",
        "relation": "context"
      }
    ]
  },
  "balance": {
    "id": "balance",
    "title": "Centre of mass",
    "brief": "Place probability masses on a line and compare their weighted centre with a sample average.",
    "primaryFormula": "\\mu=\\sum_i x_i p_i",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "The effective probabilities are nonnegative and normalized to sum to one.",
      "Positions are finite and the selected masses define the discrete model."
    ],
    "limitations": [
      "The unweighted average of support positions generally differs from the probability-weighted mean."
    ],
    "details": "If the interface treats editable entries as weights, use their normalized probabilities in this formula. Negative positions are valid; negative probabilities are not.",
    "interpretation": {
      "singleRun": "One observation lands at one support point; the weighted centre is a population property.",
      "repeatedSampling": "Averages of repeated samples vary around the weighted centre."
    },
    "sources": [
      {
        "lecture": 6,
        "step": 1,
        "title": "Expectation is a centre of mass",
        "href": "#lecture/6/1",
        "relation": "context"
      }
    ]
  },
  "transform": {
    "id": "transform",
    "title": "Transform",
    "brief": "Map observations through a function and compare the transformed sample with the corresponding transformed law.",
    "primaryFormula": "f_Y(y)=\\sum_{x:g(x)=y}\\dfrac{f_X(x)}{|g^{\\prime}(x)|}",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "This density formula needs differentiable invertible branches with nonzero derivative at the contributing interior points.",
      "Include every inverse branch on the original support."
    ],
    "limitations": [
      "A many-to-one transformation needs multiple branches; endpoint singularities require separate care."
    ],
    "details": "For Y=X squared with X uniform on [-1,1], P(Y<=y)=sqrt(y) for y in [0,1].",
    "interpretation": {
      "singleRun": "Each observed x is mapped to a value g(x); the transformed sample retains that dependence.",
      "repeatedSampling": "Repeated transformed samples follow the push-forward law induced by the original sampling model."
    },
    "sources": [
      {
        "lecture": 6,
        "step": 6,
        "title": "A function of a random variable",
        "href": "#lecture/6/6",
        "relation": "context"
      }
    ]
  },
  "scatter": {
    "id": "scatter",
    "title": "Scatter",
    "brief": "Compare a sample correlation with model correlation and inspect relationships that correlation can miss.",
    "primaryFormula": "\\rho=\\dfrac{\\operatorname{Cov}(X,Y)}{\\sigma_X\\sigma_Y}",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "The correlation formula needs finite positive marginal variances.",
      "Observations are paired; population rho and the sample correlation r are different quantities."
    ],
    "limitations": [
      "Zero correlation does not imply independence in general, including deterministic nonlinear relationships."
    ],
    "details": "Joint normality is a special case where zero covariance implies independence. A parabola or ring can have zero linear correlation with strong dependence.",
    "interpretation": {
      "singleRun": "A single point has no sample correlation; one paired sample produces one r.",
      "repeatedSampling": "Repeated paired samples produce a sampling distribution of r around the model relationship."
    },
    "sources": [
      {
        "lecture": 6,
        "step": 7,
        "title": "A random vector: the joint law",
        "href": "#lecture/6/7",
        "relation": "context"
      },
      {
        "lecture": 6,
        "step": 8,
        "title": "Conditional laws and independence",
        "href": "#lecture/6/8",
        "relation": "context"
      },
      {
        "lecture": 6,
        "step": 11,
        "title": "Covariance",
        "href": "#lecture/6/11",
        "relation": "experiment"
      },
      {
        "lecture": 6,
        "step": 12,
        "title": "The correlation coefficient",
        "href": "#lecture/6/12",
        "relation": "context"
      },
      {
        "lecture": 6,
        "step": 13,
        "title": "Regression",
        "href": "#lecture/6/13",
        "relation": "context"
      }
    ]
  },
  "convolution": {
    "id": "convolution",
    "title": "Convolution",
    "brief": "Add independent uniform draws and compare their simulated sum distribution with its exact density.",
    "primaryFormula": "f_{X+Y}(x)=\\int_{-\\infty}^{\\infty}f_X(u)f_Y(x-u)\\,du",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "The summands are independent and have the densities used in the integral.",
      "The uniform-sum view uses the stated number of independent U(0,1) terms."
    ],
    "limitations": [
      "Convolution of marginal densities is generally wrong for dependent summands."
    ],
    "details": "A density histogram uses count divided by both the number of sums and bin width. The source audit corrects two middle polynomial branches for four uniforms; do not reuse the printed branches as a numerical oracle.",
    "interpretation": {
      "singleRun": "One sum is one observation of the sum variable.",
      "repeatedSampling": "R repeated sums produce a histogram approximating the sum density."
    },
    "sources": [
      {
        "lecture": 6,
        "step": 9,
        "title": "Convolution: the box slides",
        "href": "#lecture/6/9",
        "relation": "context"
      },
      {
        "lecture": 6,
        "step": 10,
        "title": "Sums pile into a bell",
        "href": "#lecture/6/10",
        "relation": "context"
      }
    ]
  },
  "convergence": {
    "id": "convergence",
    "title": "Convergence",
    "brief": "Follow the running average of one growing sample and compare it with the model mean.",
    "primaryFormula": "\\bar X_n=\\dfrac{1}{n}\\sum_{i=1}^{n}X_i",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "The usual i.i.d. law of large numbers needs an integrable observation with a finite absolute first moment.",
      "The selected finite-mean prototype models satisfy this condition."
    ],
    "limitations": [
      "One well-behaved trajectory is not a guarantee about all paths, and its error need not decrease monotonically."
    ],
    "details": "Changing n along a prefix-consistent path adds observations instead of replacing all previous draws. Do not confuse this with a CLT histogram of independently replicated means.",
    "interpretation": {
      "singleRun": "The plotted curve uses successive prefixes of one trajectory, not independent sample means at each point.",
      "repeatedSampling": "Separate trajectories show how running averages differ before they settle toward the mean."
    },
    "sources": [
      {
        "lecture": 7,
        "step": 2,
        "title": "Running means settle",
        "href": "#lecture/7/2",
        "relation": "experiment"
      }
    ]
  },
  "lln": {
    "id": "lln",
    "title": "Chebyshev and LLN",
    "brief": "Compare Chebyshev's bound with actual tails and inspect sample averages across one or many paths.",
    "primaryFormula": "P(|\\bar X_n-\\mu|\\ge\\varepsilon)\\le\\dfrac{\\sigma^2}{n\\varepsilon^2}",
    "formulaWhen": {
      "view": [
        2
      ]
    },
    "formulaApplicability": "Primary formula: the running-mean corridor. In the raw-tail view use the corresponding single-variable Chebyshev inequality.",
    "assumptions": [
      "This bound uses independent identically distributed observations with finite variance and epsilon>0.",
      "The weaker finite-first-moment i.i.d. LLN and this finite-variance inequality have different assumptions."
    ],
    "limitations": [
      "Cauchy has no finite mean or variance; neither the displayed mean target nor this Chebyshev argument applies to it."
    ],
    "details": "The raw-variable view uses P(|X-mu|>=k*sigma)<=1/k squared; the mean-corridor view uses the n-dependent bound above. A bound is not an equality or a confidence band simultaneously covering every point of a path.",
    "interpretation": {
      "singleRun": "One path provides one running mean; a tail indicator describes one outcome of a repeated experiment.",
      "repeatedSampling": "Many independent paths estimate the probability of leaving a corridor, which can be compared with a theoretical upper bound."
    },
    "sources": [
      {
        "lecture": 7,
        "step": 1,
        "title": "Markov and Chebyshev inequalities",
        "href": "#lecture/7/1",
        "relation": "context"
      },
      {
        "lecture": 7,
        "step": 3,
        "title": "Chebyshev's theorem: a corridor of many paths",
        "href": "#lecture/7/3",
        "relation": "context"
      },
      {
        "lecture": 7,
        "step": 4,
        "title": "Bernoulli's theorem. The bound against reality",
        "href": "#lecture/7/4",
        "relation": "context"
      },
      {
        "lecture": 7,
        "step": 5,
        "title": "When the law fails",
        "href": "#lecture/7/5",
        "relation": "context"
      }
    ]
  },
  "clt": {
    "id": "clt",
    "title": "Central limit theorem",
    "brief": "Compare repeated standardized sums with a normal distribution as the number of terms grows.",
    "primaryFormula": "Z_n=\\dfrac{\\sum_{i=1}^{n}X_i-n\\mu}{\\sigma\\sqrt n}\\;\\Rightarrow\\;N(0,1)",
    "formulaWhen": [
      {
        "view": [
          0,
          1
        ]
      },
      {
        "view": [
          3
        ],
        "source": [
          0,
          1,
          2,
          3,
          5
        ]
      }
    ],
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "The i.i.d. version shown here needs finite positive variance.",
      "R denotes independent replicates of an n-term sum, not the number of terms."
    ],
    "limitations": [
      "Normality is a limit statement, with potentially slow or non-monotone finite-sample approximation; Cauchy is a counterexample."
    ],
    "details": "Discrete laws retain lattice jumps at finite n. The Cauchy ridge uses a comparison scaling because its population mean and variance do not exist; it is not a valid application of this standardization theorem.",
    "interpretation": {
      "singleRun": "One replicate gives one standardized sum; it does not form a normal histogram by itself.",
      "repeatedSampling": "The distribution across repeated standardized sums approaches the normal limit as n grows under the assumptions."
    },
    "sources": [
      {
        "lecture": 8,
        "step": 8,
        "title": "Lyapunov condition",
        "href": "#lecture/8/8",
        "relation": "experiment"
      }
    ]
  },
  "charfn": {
    "id": "charfn",
    "title": "Characteristic function",
    "brief": "Average rotating unit vectors from observations and compare their complex average with the model characteristic function.",
    "primaryFormula": "\\varphi_X(t)=E[e^{itX}]",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "The characteristic function exists for every real-valued random variable because the complex integrand is bounded.",
      "The product identity for a sum requires independent summands."
    ],
    "limitations": [
      "An empirical vector average is not the exact population function, and derivative-to-moment identities need moment conditions."
    ],
    "details": "For independent X and Y, phi(X+Y)=phi(X)*phi(Y). At t=0 every characteristic function equals one; away from zero its real and imaginary parts can be negative or positive.",
    "interpretation": {
      "singleRun": "One observation contributes one unit vector; a sample contributes one empirical complex average.",
      "repeatedSampling": "Repeated sample averages fluctuate around the characteristic function at the chosen t."
    },
    "sources": [
      {
        "lecture": 9,
        "step": 1,
        "title": "Characteristic function",
        "href": "#lecture/9/1",
        "relation": "experiment"
      }
    ]
  },
  "convergence-lab": {
    "id": "convergence-lab",
    "title": "Convergence Laboratory",
    "brief": "One model, two questions: where does one running mean go as data accumulate (LLN), and how are many sample means spread at a fixed n (CLT)? Four times more data halves the spread of the means.",
    "primaryFormula": "\\bar X_n\\to\\mu,\\qquad \\dfrac{\\sqrt n\\,(\\bar X_n-\\mu)}{\\sigma}\\;\\Rightarrow\\;N(0,1),\\qquad \\dfrac{\\sigma/\\sqrt{n_1}}{\\sigma/\\sqrt{n_2}}=\\sqrt{\\dfrac{n_2}{n_1}}",
    "formulaApplicability": "The first part is the LLN panel: each running mean tends to mu, with probability one. The second is the CLT panel at a fixed n. The ratio is exact for the theoretical spreads and is compared with the observed ratio in the readouts.",
    "assumptions": [
      "Observations are independent and identically distributed with finite positive variance; the four laws of the lab satisfy this.",
      "The law of large numbers alone needs only a finite mean; the normal limit and the sigma over root n spread also need the finite variance.",
      "Path i and mean number i of both runs reuse the same draws, so the run at n2 extends the run at n1 and the two runs are not independent."
    ],
    "limitations": [
      "The normal curves and the band mu plus or minus two sigma over root k are approximations: at small n a skewed or discrete law keeps its skew or its lattice steps, and the band covers about 95% of paths at each k, not every path at once.",
      "The observed ratio of spreads is an estimate from R means and varies from run to run; it is not the exact theoretical value."
    ],
    "details": "The standard deviation of a mean of n independent observations is exactly sigma over root n for any law with finite variance, so the theoretical ratio of the two spreads, the square root of n2 over n1, does not depend on the law; only the bell shape is a limit statement. Four times more data therefore halves the spread, a ratio of 2, not 4.",
    "interpretation": {
      "singleRun": "One path shows one running mean settling toward mu; one run gives R means at one n, and their sample standard deviation is one estimate of sigma over root n.",
      "repeatedSampling": "Over new seeds the observed ratio of spreads scatters around the square root of n2 over n1, which is 2 when n2 is four times n1; as n grows the standardized means approach the standard normal law."
    },
    "sources": [
      {
        "lecture": 7,
        "step": 2,
        "title": "Running means settle",
        "href": "#lecture/7/2",
        "relation": "context"
      },
      {
        "lecture": 7,
        "step": 3,
        "title": "Chebyshev's theorem: a corridor of many paths",
        "href": "#lecture/7/3",
        "relation": "context"
      },
      {
        "lecture": 8,
        "step": 4,
        "title": "Centre and scale",
        "href": "#lecture/8/4",
        "relation": "context"
      },
      {
        "lecture": 8,
        "step": 5,
        "title": "Thousands of sums",
        "href": "#lecture/8/5",
        "relation": "context"
      },
      {
        "lecture": 8,
        "step": 6,
        "title": "The central limit theorem",
        "href": "#lecture/8/6",
        "relation": "context"
      }
    ]
  },
  "sample": {
    "id": "sample",
    "title": "Sample",
    "brief": "Describe observations with a variation series, frequency table, histogram and empirical distribution function.",
    "primaryFormula": "F_n(x)=\\dfrac{1}{n}\\sum_{i=1}^{n}\\mathbf{1}\\{X_i\\le x\\}",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "A finite nonempty real sample is enough for these descriptive quantities.",
      "Interpreting it as evidence about a population requires the stated sampling assumptions."
    ],
    "limitations": [
      "Rounding raw observations changes the dataset; changing bin width changes histogram height."
    ],
    "details": "The right-continuous ECDF includes ties at x. Histogram bars represent density only when normalized by bin width; discrete probability mass has a different interpretation.",
    "interpretation": {
      "singleRun": "A table and empirical CDF are deterministic summaries of one observed sample.",
      "repeatedSampling": "Repeated random samples change those summaries and reveal sampling variability."
    },
    "sources": [
      {
        "lecture": 10,
        "step": 1,
        "title": "Population and sample",
        "href": "#lecture/10/1",
        "relation": "context"
      },
      {
        "lecture": 10,
        "step": 2,
        "title": "The variation series",
        "href": "#lecture/10/2",
        "relation": "context"
      },
      {
        "lecture": 10,
        "step": 3,
        "title": "Frequencies and relative frequencies",
        "href": "#lecture/10/3",
        "relation": "context"
      },
      {
        "lecture": 10,
        "step": 4,
        "title": "The histogram",
        "href": "#lecture/10/4",
        "relation": "context"
      },
      {
        "lecture": 10,
        "step": 5,
        "title": "The empirical distribution function",
        "href": "#lecture/10/5",
        "relation": "context"
      },
      {
        "lecture": 10,
        "step": 6,
        "title": "Sample mean and variance",
        "href": "#lecture/10/6",
        "relation": "context"
      }
    ]
  },
  "fit": {
    "id": "fit",
    "title": "Goodness of fit",
    "brief": "Compare an observed sample with a hypothesized distribution using Kolmogorov distance or a grouped Pearson statistic.",
    "primaryFormula": "D_n=\\sup_x|F_n(x)-F_0(x)|",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "The ordinary distribution-free continuous KS calibration needs a fully specified continuous null CDF.",
      "Pearson calibration needs suitable expected counts and degrees of freedom adjusted for the fitting procedure."
    ],
    "limitations": [
      "Fitting parameters on the same data invalidates ordinary KS tables; discrete nulls and Pearson grouping/fitting need appropriate calibration."
    ],
    "details": "The Pearson statistic sums (observed-expected) squared over expected cell counts. The invalid printed L10 tables are not numerical oracles. A computed statistic alone does not establish a valid p-value or prove the model true.",
    "interpretation": {
      "singleRun": "One test gives a statistic and, only with valid calibration, a p-value and decision.",
      "repeatedSampling": "Repeated tests under a valid null model assess false-rejection frequency; a p-value is not the probability that the null is true."
    },
    "sources": [
      {
        "lecture": 10,
        "step": 7,
        "title": "Kolmogorov test",
        "href": "#lecture/10/7",
        "relation": "experiment"
      }
    ]
  },
  "estimation": {
    "id": "estimation",
    "title": "Estimation",
    "brief": "Compare variance estimates across repeated samples, including their bias, variance and mean squared error.",
    "primaryFormula": "E\\!\\left[\\dfrac{1}{n}\\sum_i(X_i-\\bar X)^2\\right]=\\dfrac{n-1}{n}\\sigma^2",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "Observations are i.i.d. with finite variance for the unbiasedness comparison.",
      "Variance-of-estimator and MSE identities additionally need a finite fourth moment."
    ],
    "limitations": [
      "Unbiasedness does not imply smallest MSE, and n-1 variance is undefined for n=1."
    ],
    "details": "Compare repeated estimates against the same population variance and keep the divisor explicit. The printed L11 summary and variance recomputed from its observations are different input cases.",
    "interpretation": {
      "singleRun": "Dividing the same sample sum of squares by n or n-1 gives two different realized estimates.",
      "repeatedSampling": "Bias is the expectation of an estimator minus truth over repeated samples; MSE combines variance and squared bias."
    },
    "sources": [
      {
        "lecture": 11,
        "step": 3,
        "title": "Unbiased variance",
        "href": "#lecture/11/3",
        "relation": "experiment"
      }
    ]
  },
  "confidence": {
    "id": "confidence",
    "title": "Confidence intervals",
    "brief": "Build intervals for a mean or variance and examine how frequently the procedure covers the true parameter.",
    "primaryFormula": "\\bar x\\pm t_{(1+\\gamma)/2,n-1}\\,\\dfrac{s}{\\sqrt n}",
    "formulaWhen": {
      "target": [
        0
      ]
    },
    "formulaApplicability": "Representative formula for the mean target with Student t under normal sampling; do not label it as the variance or normal-approximation method.",
    "assumptions": [
      "This Student interval uses independent normal observations and the n-1 sample variance.",
      "The exact chi-square variance interval also requires normality; normal approximations have additional sample-size and moment limits."
    ],
    "limitations": [
      "Skewness can damage normal-based coverage, and an approximate variance interval can even have a negative lower endpoint."
    ],
    "details": "Keep nominal confidence, observed hit fraction, target and method assumptions together. A 95% confidence procedure is not a posterior claim assigning 95% probability to a fixed parameter after observing this interval.",
    "interpretation": {
      "singleRun": "A computed interval either covers the fixed true parameter or does not; the parameter is not randomized by a frequentist confidence level.",
      "repeatedSampling": "Coverage gamma describes the procedure across repeated samples; observed coverage is a finite-run estimate."
    },
    "sources": [
      {
        "lecture": 11,
        "step": 4,
        "title": "Confidence interval for the mean",
        "href": "#lecture/11/4",
        "relation": "context"
      },
      {
        "lecture": 11,
        "step": 5,
        "title": "A wall of intervals",
        "href": "#lecture/11/5",
        "relation": "context"
      },
      {
        "lecture": 11,
        "step": 6,
        "title": "When the promise breaks",
        "href": "#lecture/11/6",
        "relation": "context"
      }
    ]
  },
  "testing": {
    "id": "testing",
    "title": "Hypothesis testing",
    "brief": "Test a population mean and compare repeated rejection frequencies under the null and an alternative.",
    "primaryFormula": "T=\\dfrac{\\bar X-a_0}{S/\\sqrt n}",
    "formulaWhen": {
      "sigmaKnown": [
        0
      ]
    },
    "formulaApplicability": "Primary T formula applies to sigmaKnown=0. With sigmaKnown=1 use the known-sigma Z statistic.",
    "assumptions": [
      "The exact Student null distribution needs i.i.d. normal observations with unknown variance.",
      "With known sigma the corresponding standardized statistic uses sigma and the normal calibration."
    ],
    "limitations": [
      "Failure to reject is not proof of the null, and power is not one minus the observed p-value."
    ],
    "details": "State the alternative direction, true simulation parameter and whether sigma is known. A changed rejection rule changes both size and power.",
    "interpretation": {
      "singleRun": "A realized statistic is compared with the chosen tail-specific critical region at alpha.",
      "repeatedSampling": "Null rejection frequency estimates type I error; rejection frequency under an alternative estimates power."
    },
    "sources": [
      {
        "lecture": 12,
        "step": 3,
        "title": "Errors of two kinds",
        "href": "#lecture/12/3",
        "relation": "experiment"
      }
    ]
  },
  "homogeneity": {
    "id": "homogeneity",
    "title": "Homogeneity",
    "brief": "Compare two independent Bernoulli series to test whether their success probabilities are equal.",
    "primaryFormula": "Z=\\dfrac{\\hat p_1-\\hat p_2}{\\sqrt{\\tilde p(1-\\tilde p)(1/n_1+1/n_2)}}",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "Trials and the two series are independent.",
      "The pooled normal approximation requires sufficiently populated expected successes and failures."
    ],
    "limitations": [
      "The statistic is undefined when the pooled variance is zero; sparse counts can make the approximation unreliable."
    ],
    "details": "The pooled estimate under the equality null is total successes divided by total trials. Do not replace it by the unweighted average of two proportions with different sample sizes.",
    "interpretation": {
      "singleRun": "Two observed success counts give one pooled statistic and one calibrated decision when its assumptions hold.",
      "repeatedSampling": "Repeated pairs of series reveal type I error under equality or power under different probabilities."
    },
    "sources": [
      {
        "lecture": 11,
        "step": 7,
        "title": "Homogeneity of two series",
        "href": "#lecture/11/7",
        "relation": "experiment"
      }
    ]
  },
  "randomness": {
    "id": "randomness",
    "title": "Randomness (legacy extra)",
    "brief": "Count consecutive runs above or below the model median in the original order of observations.",
    "primaryFormula": "R=1+\\sum_{i=2}^{m}\\mathbf{1}\\{s_i\\ne s_{i-1}\\},\\quad m>0",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "Exact ties to the model median are removed before signs and runs are counted.",
      "A random-order reference is conditional on the two sign counts; the formula needs at least one remaining sign."
    ],
    "limitations": [
      "A runs diagnostic does not establish all forms of randomness or independence."
    ],
    "details": "This hidden legacy instrument is explicitly outside the lecture curriculum. Its independence prerequisite is linked for context, not presented as a missing lecture lesson; small and degenerate sign counts need special treatment.",
    "interpretation": {
      "singleRun": "One ordered sample gives one run count; all tied observations leave no sign sequence to interpret.",
      "repeatedSampling": "Repeated random permutations of fixed signs give a reference distribution for this particular order pattern."
    },
    "sources": [
      {
        "lecture": 2,
        "step": 3,
        "title": "Independence: pairwise and mutual",
        "href": "#lecture/2/3",
        "relation": "prerequisite"
      }
    ],
    "provenanceCaveat": "The catalogue explicitly marks this hidden instrument extra, outside the lectures. Its source anchor is a conceptual prerequisite and not a claim of curriculum coverage."
  },
  "contract-fixture": {
    "id": "contract-fixture",
    "title": "Contract fixture (technical)",
    "brief": "Exercise the host contract with a small Bernoulli-frequency kernel; this hidden route is for technical tests.",
    "primaryFormula": "\\hat p_n=\\dfrac{m}{n}",
    "formulaApplicability": "Read this representative identity with its assumptions; it does not replace a mode-specific formula.",
    "assumptions": [
      "The toy model consists of Bernoulli trials with declared success probability p.",
      "It is a host integration fixture, not a completed lecture station or evidence of RNG quality."
    ],
    "limitations": [
      "The normal band is especially questionable near p=0 or p=1 and at small sample sizes."
    ],
    "details": "Keep this route hidden from normal lesson navigation. Its link to the frequency lesson explains the toy mathematics only and must not imply that the script contains a technical-fixture exercise.",
    "interpretation": {
      "singleRun": "A test invocation yields a realized hit count and frequency for its declared seed.",
      "repeatedSampling": "The pointwise two-standard-error band is illustrative and does not guarantee simultaneous coverage of the entire path."
    },
    "sources": [
      {
        "lecture": 1,
        "step": 15,
        "title": "Statistical definition of probability",
        "href": "#lecture/1/15",
        "relation": "prerequisite"
      }
    ],
    "provenanceCaveat": "The kernel identifies itself as a hidden host test. Its catalogue lecture label does not establish lecture provenance; the linked step is a mathematical prerequisite only."
  }
};

export const COMPANION_EXAMPLES: CompanionExample[] = [
  {
    "id": "choose-four-two",
    "stations": [
      "combinatorics"
    ],
    "inputs": {
      "n": 4,
      "k": 2
    },
    "method": "Enumerate the six unordered pairs; n!/(k!(n-k)!)."
  },
  {
    "id": "urn-two-marked",
    "stations": [
      "urn"
    ],
    "inputs": {
      "N": 10,
      "K": 4,
      "r": 4,
      "s": 2
    },
    "method": "6*15/210 from counting marked and unmarked subsets."
  },
  {
    "id": "dice-union",
    "stations": [
      "events"
    ],
    "inputs": {
      "minimumSum": 9,
      "firstDie": 6
    },
    "method": "Independent enumeration of all 36 ordered fair-die outcomes."
  },
  {
    "id": "conditional-ratio",
    "stations": [
      "conditional"
    ],
    "inputs": {
      "joint": 0.2,
      "given": 0.5
    },
    "method": "Divide intersection probability by positive conditioning probability."
  },
  {
    "id": "three-branch-bayes",
    "stations": [
      "bayes-tree",
      "bayes"
    ],
    "inputs": {
      "priors": [
        0.5,
        0.3,
        0.2
      ],
      "likelihoods": [
        0.2,
        0.5,
        0.9
      ]
    },
    "method": "Multiply priors by likelihoods, sum weights, normalize by 43/100."
  },
  {
    "id": "five-in-ten",
    "stations": [
      "bernoulli"
    ],
    "inputs": {
      "n": 10,
      "p": 0.5,
      "k": 5
    },
    "method": "252 equally weighted success arrangements out of 1024 binary sequences."
  },
  {
    "id": "frequency-standard-error",
    "stations": [
      "frequency"
    ],
    "inputs": {
      "p": 0.5,
      "n": 10000
    },
    "method": "Bernoulli average variance p(1-p)/n; this is not a simulated hit rate."
  },
  {
    "id": "uniform-moments",
    "stations": [
      "distribution"
    ],
    "inputs": {
      "a": -2,
      "b": 4
    },
    "method": "Integrate the uniform density on [-2,4]."
  },
  {
    "id": "cdf-with-ties",
    "stations": [
      "cdf"
    ],
    "inputs": {
      "sample": [
        1,
        2,
        2,
        3
      ],
      "x": 2
    },
    "method": "Count three observations <=2 out of four; an empirical jump example, not an exact population CDF."
  },
  {
    "id": "variance-divisors",
    "stations": [
      "moments",
      "balance"
    ],
    "inputs": {
      "sample": [
        2,
        4,
        4,
        4,
        5,
        5,
        7,
        9
      ]
    },
    "method": "Centred squared deviations sum to 32; use n=8 or n-1=7."
  },
  {
    "id": "uncorrelated-dependent",
    "stations": [
      "scatter"
    ],
    "inputs": {
      "x": [
        -1,
        0,
        1
      ],
      "y": [
        1,
        0,
        1
      ]
    },
    "method": "Give the three pairs equal mass. E[X]=E[XY]=0, but Y=X squared is nonconstant, hence dependent."
  },
  {
    "id": "squared-uniform",
    "stations": [
      "transform"
    ],
    "inputs": {
      "y": 0.25
    },
    "method": "For X uniform on [-1,1], the preimage of X squared<=1/4 is [-1/2,1/2], half the total length."
  },
  {
    "id": "mean-chebyshev",
    "stations": [
      "lln",
      "convergence"
    ],
    "inputs": {
      "variance": 1,
      "n": 100,
      "epsilon": 0.5
    },
    "method": "Use variance of the independent average 1/100; divide by epsilon squared."
  },
  {
    "id": "standardized-bernoulli-sum",
    "stations": [
      "clt"
    ],
    "inputs": {
      "sum": 2,
      "n": 3,
      "mean": 0.5,
      "variance": 0.25
    },
    "method": "For this fixed count only: (2-1.5)/sqrt(3/4). No normal approximation claim at n=3."
  },
  {
    "id": "four-uniform-density",
    "stations": [
      "convolution"
    ],
    "inputs": {
      "m": 4,
      "x": 1.5
    },
    "method": "Exact m=4 uniform-sum cross-section at x=3/2: ((3/2)^3-4*(1/2)^3)/6 = 23/48; independently checked #233 anchor."
  },
  {
    "id": "bernoulli-characteristic",
    "stations": [
      "charfn"
    ],
    "inputs": {
      "p": 0.5,
      "t": 3.141592653589793
    },
    "method": "Average the two equally weighted vectors 1 and exp(i*pi)=-1; tiny sine roundoff is allowed."
  },
  {
    "id": "sample-empirical-cdf",
    "stations": [
      "sample"
    ],
    "inputs": {
      "sample": [
        0,
        0,
        1,
        2
      ],
      "x": 1
    },
    "method": "Three observations <=1 out of four; the upper step includes ties."
  },
  {
    "id": "uniform-ks-gap",
    "stations": [
      "fit"
    ],
    "inputs": {
      "sample": [
        0.2,
        0.5,
        0.8
      ]
    },
    "method": "Check the left and right ECDF limits at each ordered observation against Uniform(0,1). No p-value is asserted."
  },
  {
    "id": "normal-variance-risk",
    "stations": [
      "estimation"
    ],
    "inputs": {
      "n": 5,
      "sigma2": 1
    },
    "method": "For i.i.d. normal observations, Var(s squared)=2*sigma^4/(n-1); combine bias squared with estimator variance."
  },
  {
    "id": "student-three-observations",
    "stations": [
      "confidence"
    ],
    "inputs": {
      "sample": [
        1,
        2,
        3
      ],
      "gamma": 0.95
    },
    "method": "Independently invert the df=2 Student CDF: F(t)=1/2+t/(2*sqrt(t squared+2)); sample mean=2, corrected variance=1. Exact coverage needs normal sampling."
  },
  {
    "id": "known-sigma-statistic",
    "stations": [
      "testing"
    ],
    "inputs": {
      "sampleMean": 1,
      "nullMean": 0,
      "sigma": 2,
      "n": 16
    },
    "method": "Substitute the stated summary into the known-sigma Z statistic; no invented raw sample or p-value."
  },
  {
    "id": "equal-bernoulli-proportions",
    "stations": [
      "homogeneity"
    ],
    "inputs": {
      "m1": 50,
      "n1": 100,
      "m2": 50,
      "n2": 100
    },
    "method": "Equal observed proportions give a zero numerator and a positive pooled standard error."
  },
  {
    "id": "three-runs",
    "stations": [
      "randomness"
    ],
    "inputs": {
      "signs": [
        1,
        1,
        -1,
        1
      ]
    },
    "method": "Count the consecutive blocks ++, -, + after ties have been removed."
  }
];
