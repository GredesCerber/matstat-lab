export const JOURNAL_KEY: string;
export const SCHEMA_VERSION: number;
export const MAX_NOTE_LENGTH: number;
export type SummaryValue = { label: string; observed: number; theory: number | null; unit?: string };
export type Summary = Record<string, SummaryValue>;
/** The answer given to a preset scenario's prediction before the run (#265): an option's index or `skip`. */
export type RunPrediction = { scenario: string; answer: number | 'skip'; question?: string; choice?: string };
export type JournalRecord = {
  id: string; schema: number; savedAt: string; recordedAt?: string;
  station: string; kernelVersion: string; seed: number;
  params: Record<string, number>; texts: Record<string, string>; prediction: RunPrediction | null;
  summary: Summary; note: string; origin: 'saved' | 'imported';
};
export type NewRun = Omit<JournalRecord, 'id' | 'schema' | 'savedAt' | 'origin' | 'texts' | 'prediction' | 'note'> &
  Partial<Pick<JournalRecord, 'origin' | 'texts' | 'prediction' | 'note' | 'recordedAt'>>;
export class JournalError extends Error {
  code: 'storage_blocked' | 'storage_full' | 'invalid_run' | 'not_found' | 'corrupt';
}
export function migrateRecord(raw: unknown): { record: JournalRecord } | { skipped: string };
export type Journal = {
  load(): { runs: JournalRecord[]; skipped: { id: string | null; reason: string }[] };
  save(run: NewRun): JournalRecord;
  rename(id: string, note: string): JournalRecord;
  remove(id: string): void;
};
export function createJournal(storage: Pick<Storage, 'getItem' | 'setItem'>, options?: { now?: () => Date; makeId?: () => string }): Journal;
