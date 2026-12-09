export type ScenarioError = { path: string; field: string; message: string };
export type ScenarioValidation = { valid: boolean; errors: ScenarioError[] };
export const schemaUrl: URL;
export function loadScenarioSchema(): Record<string, unknown>;
export function validateScenario(scenario: unknown, schema?: Record<string, unknown>): ScenarioValidation;
