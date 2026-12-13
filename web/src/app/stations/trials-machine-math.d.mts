export function machineTick<T>(queue: T[], landing: T[], landingRows: number): { row: T | undefined; landed: T | undefined; idle: boolean };
export function machineRuns(state: { reduced: boolean; onScreen: boolean; busy: boolean }): boolean;
