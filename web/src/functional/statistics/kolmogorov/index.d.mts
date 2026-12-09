import type { Distribution, Family } from '../distributions.mjs';

export type KolmogorovResult =
  | {
      status: 'ok';
      n: number;
      /** sup |Fn(x) - F(x)|. */
      d: number;
      /** Breakpoint x where the supremum is reached (earliest on ties). */
      at: number;
      /** 'above': Fn > F at the maximum; 'below': Fn < F. */
      side: 'above' | 'below';
      /** Whether the maximum is the left limit or the value at `at`. */
      limit: 'left' | 'right';
      /** sup (Fn - F), at least 0. */
      dPlus: number;
      /** sup (F - Fn), at least 0. */
      dMinus: number;
      undefinedReasons: Record<string, never>;
    }
  | {
      status: 'empty';
      n: 0;
      d: null;
      at: null;
      side: null;
      limit: null;
      dPlus: null;
      dMinus: null;
      undefinedReasons: Record<'d' | 'at' | 'side' | 'limit' | 'dPlus' | 'dMinus', string>;
    };

export type KolmogorovRunEntry = {
  n: number;
  d: number | null;
  at: number | null;
  side: 'above' | 'below' | null;
  limit: 'left' | 'right' | null;
  status: 'ok' | 'empty';
};

export type KolmogorovRun = {
  family: Family | string;
  params: Readonly<Record<string, number>>;
  seed: number;
  runs: readonly KolmogorovRunEntry[];
};

/** Kolmogorov distance between the ECDF of a finite sample and the CDF of a distribution. Throws RangeError for non-finite values. */
export function kolmogorovDistance(sample: readonly number[], distribution: Distribution): KolmogorovResult;

/** Draw seeded samples of each size from `create(family, params)` and store D for each. */
export function kolmogorovRun(options: {
  family: Family | string;
  params: Record<string, number>;
  seed: number;
  sizes: readonly number[];
}): KolmogorovRun;
