export type LastThrow = { outcome: 'hit' | 'miss'; index: number; count: number };
export function lastThrow(board: { darts?: unknown[]; hits?: boolean[] } | null | undefined): LastThrow | null;
export function dartLabel(outcome: 'hit' | 'miss', ru: boolean): string;
export function shouldAnimate(state: { reduced: boolean; hidden: boolean; playing?: boolean }): boolean;
