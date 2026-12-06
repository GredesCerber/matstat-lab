export type LatestOutcome = { index: number; hit: boolean };
export function latestOutcome(darts: readonly unknown[], hits: readonly boolean[]): LatestOutcome | null;
export type UrnOutcome = 'hit' | 'miss';
export function urnOutcome(trial: { matched: boolean } | null | undefined): UrnOutcome | null;
