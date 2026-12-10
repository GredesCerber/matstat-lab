declare module '*functional/research-data/journal.mjs' {
  export function createJournal(storage: Storage): {
    load(): { runs: import('./journal-compare.mjs').SavedRun[]; skipped: unknown[] };
    save(run: Omit<import('./journal-compare.mjs').SavedRun, 'id' | 'savedAt'>): unknown;
    rename(id: string, note: string): unknown;
    remove(id: string): void;
  };
}
