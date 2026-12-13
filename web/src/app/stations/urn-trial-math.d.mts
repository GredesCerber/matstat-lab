import type { Series, UrnTrial } from './kernel-contract';

export function trialSteps(trial: UrnTrial): number;
export function drawState(trial: Extract<UrnTrial, { kind: 'numbers' | 'red' }>, step?: number): {
  step: number; done: boolean; drawn: number[]; out: number[]; left: number; sample: number[]; marked: number | null; allEqual: boolean | null;
};
export function boxState(trial: Extract<UrnTrial, { kind: 'boxes' }>, step?: number): { step: number; done: boolean; fill: number[][]; empty: number[] };
export function trialMark(trial: UrnTrial, series: readonly Series[], label: string): Series | null;
