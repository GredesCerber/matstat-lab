export type LatestOutcome = { index: number; hit: boolean };
export function latestOutcome(darts: readonly unknown[], hits: readonly boolean[]): LatestOutcome | null;
