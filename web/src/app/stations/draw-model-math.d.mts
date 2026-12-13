export type StepState = { identity: string; step: number } | null | undefined;
export function shownStep(state: StepState, identity: string, total: number, animate: boolean): number;
export function stepDelay(total: number): number;
