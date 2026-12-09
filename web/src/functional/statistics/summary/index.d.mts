export type SummaryField =
  | 'mean'
  | 'varianceN'
  | 'varianceNMinus1'
  | 'standardDeviationN'
  | 'standardDeviationNMinus1'
  | 'median'
  | 'q1'
  | 'q3'
  | 'min'
  | 'max';

type SummaryValues = {
  mean: number | null;
  /** Variance with divisor n. */
  varianceN: number | null;
  /** Variance with divisor n - 1; null when fewer than two observations are present. */
  varianceNMinus1: number | null;
  standardDeviationN: number | null;
  standardDeviationNMinus1: number | null;
  median: number | null;
  /** First quartile using Hyndman-Fan R-7 linear interpolation. */
  q1: number | null;
  /** Third quartile using Hyndman-Fan R-7 linear interpolation. */
  q3: number | null;
  min: number | null;
  max: number | null;
};

export type NonEmptySummary = SummaryValues & {
  status: 'ok';
  n: number;
  /** Present for each null summary field and omitted for defined fields. */
  undefinedReasons: Partial<Record<SummaryField, string>>;
};

export type EmptySummary = {
  status: 'empty';
  n: 0;
  mean: null;
  varianceN: null;
  varianceNMinus1: null;
  standardDeviationN: null;
  standardDeviationNMinus1: null;
  median: null;
  q1: null;
  q3: null;
  min: null;
  max: null;
  undefinedReasons: Record<SummaryField, string>;
};

export type Summary = NonEmptySummary | EmptySummary;

/** Summarize a finite sample without mutating it. Throws RangeError for a non-finite sample value. */
export function summarize(sample: readonly number[]): Summary;
