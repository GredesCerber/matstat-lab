import type { BayesOutcome } from './kernel-contract';
export type OutcomeEvent = { key: string; on: boolean };
export type BayesOutcomeModel = { kind: BayesOutcome['kind']; trial: number; total: number; events: OutcomeEvent[]; lit: string[] } & (
  | { kind: 'point'; x: number; y: number }
  | { kind: 'element'; element: number; size: number; members: string[] }
  | { kind: 'answer'; branch: 'known' | 'guessed-correct' | 'guessed-wrong'; option: number | null; m: number }
);
export function inRegion(rect: number[] | undefined, x: number, y: number): boolean;
export function bayesOutcomeModel(outcome: BayesOutcome | null | undefined): BayesOutcomeModel | null;
