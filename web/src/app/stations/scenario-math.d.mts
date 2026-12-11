export type ScenarioSettings = { params: Record<string, number>; seed: number };
export declare function scenarioSettings(s: {
  params: Record<string, number>;
  n: number | null;
  R: number | null;
  seed: number;
}): ScenarioSettings;
