import type { JournalRecord, RunPrediction, Summary } from './journal.mjs';

export const RUN_FILE_FORMAT: string;
export const RUN_FILE_VERSION: number;
export const MAX_RUN_FILE_BYTES: number;
export const MAX_SUMMARY_ENTRIES: number;
export const MAX_LABEL_LENGTH: number;
export const MAX_PREDICTION_TEXT: number;
export function csvCell(v: unknown): string;
export function summarize(result: { readouts?: { key: string; label?: string; observed?: unknown; theory?: unknown; unit?: string }[] } | null | undefined): Summary;
export type SummaryDifference = { key: string; field: 'missing' | 'extra' | 'observed' | 'theory'; expected?: number | null; actual?: number | null };
export function compareSummaries(expected: Summary, actual: Summary): { same: boolean; differences: SummaryDifference[] };
type Exportable = Pick<JournalRecord, 'station' | 'kernelVersion' | 'seed' | 'params' | 'summary' | 'savedAt'> & Partial<Pick<JournalRecord, 'texts' | 'prediction' | 'note'>>;
export function runFileObject(record: Exportable): Record<string, unknown>;
export function runFileJson(record: Exportable): string;
export function summaryCsv(summary: Summary): string;
export function runFileName(record: Pick<JournalRecord, 'station' | 'seed'>, ext: string): string;
export type StationDescription = {
  kernelVersion: string;
  params: { key: string; min: number; max: number; step: number }[];
  texts?: { key: string }[];
  checkText?: (key: string, value: string) => unknown;
};
export type ImportedRun = {
  station: string; kernelVersion: string; seed: number; params: Record<string, number>; texts: Record<string, string>;
  prediction: RunPrediction | null; note: string; summary: Summary; recordedAt?: string;
};
export type RunFileError = {
  ok: false;
  code: 'too_large' | 'not_json' | 'not_a_run_file' | 'missing_format_version' | 'unknown_format_version' | 'unknown_station'
    | 'bad_field' | 'unknown_param' | 'missing_param' | 'param_out_of_range' | 'param_off_step' | 'bad_text';
  message: string; field?: string; value?: unknown; min?: number; max?: number;
};
export function parseRunFile(text: unknown, options: { describe: (station: string) => StationDescription | null }):
  { ok: true; run: ImportedRun; sameVersion: boolean } | RunFileError;
