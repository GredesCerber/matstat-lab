export type PresetTally = {
  shown: number; shownHits: number; m: number; n: number; share: number | null; pi: number | null;
  last: { index: number; outcome: 'hit' | 'miss' } | null;
};
export function presetTally(board: { kind?: string; preset?: string; darts?: unknown[]; hits?: boolean[]; m?: number; n?: number } | null | undefined): PresetTally | null;
export const SINE_HIT_BANDS: readonly (readonly [number, number])[];
export const SINE_Y: readonly [number, number];
