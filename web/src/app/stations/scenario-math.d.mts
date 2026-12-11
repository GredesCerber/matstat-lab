export type ScenarioSettings = { params: Record<string, number>; seed: number };
export declare function scenarioSettings(s: {
  params: Record<string, number>;
  n: number | null;
  R: number | null;
  seed: number;
}): ScenarioSettings;

export type PredictionState = { state: 'open' } | { state: 'answered'; index: number } | { state: 'skipped' };
export declare function findScenario<T extends { id: string }>(scenarios: readonly T[], id: string | null): T | null;
export declare function restorePrediction(
  s: { prediction?: { answers: string[] } } | null,
  answer: string | null,
): PredictionState | null;
