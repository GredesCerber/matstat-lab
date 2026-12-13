// Local run journal: saved runs with a note, versioned schema, visible storage errors.
export const JOURNAL_KEY = 'statum-lab:journal';
export const SCHEMA_VERSION = 3;
export const MAX_NOTE_LENGTH = 2000;

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isUint32 = (v) => Number.isInteger(v) && v >= 0 && v <= 0xffffffff;

export class JournalError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'JournalError';
    this.code = code; // 'storage_blocked' | 'storage_full' | 'invalid_run' | 'not_found' | 'corrupt'
  }
}

/**
 * Schema migrations: version N -> N+1. v1 had no `note`. v2 had no typed parameters (`texts`), no `prediction` (#265)
 * and no `origin`: a v2 run was saved here, typed nothing and made no prediction.
 */
const MIGRATIONS = {
  1: (r) => ({ ...r, note: typeof r.note === 'string' ? r.note : '', schema: 2 }),
  2: (r) => ({ ...r, texts: isObject(r.texts) ? r.texts : {}, prediction: isObject(r.prediction) ? r.prediction : null, origin: 'saved', schema: 3 }),
};
const ORIGINS = ['saved', 'imported'];

function validRecord(r) {
  return (
    isObject(r) &&
    typeof r.id === 'string' && r.id &&
    typeof r.savedAt === 'string' && !Number.isNaN(Date.parse(r.savedAt)) &&
    typeof r.station === 'string' && r.station &&
    typeof r.kernelVersion === 'string' && r.kernelVersion &&
    isUint32(r.seed) &&
    isObject(r.params) &&
    isObject(r.summary) &&
    typeof r.note === 'string' &&
    isObject(r.texts) && Object.values(r.texts).every((v) => typeof v === 'string') &&
    (r.prediction === null || isObject(r.prediction)) &&
    ORIGINS.includes(r.origin)
  );
}

/** Returns { record } or { skipped: reason }. */
export function migrateRecord(raw) {
  if (!isObject(raw)) return { skipped: 'not_an_object' };
  let r = raw;
  let v = r.schema;
  if (!Number.isInteger(v)) return { skipped: 'missing_schema_version' };
  if (v > SCHEMA_VERSION) return { skipped: `newer_schema_v${v}` };
  if (v < 1) return { skipped: `unsupported_schema_v${v}` };
  while (v < SCHEMA_VERSION) {
    r = MIGRATIONS[v](r);
    v = r.schema;
  }
  return validRecord(r) ? { record: r } : { skipped: 'invalid_fields' };
}

function storageError(e) {
  const name = e && e.name;
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return new JournalError('storage_full', 'Browser storage is full: the run was not saved.');
  }
  return new JournalError('storage_blocked', 'Browser storage is blocked or unavailable: the change was not saved.');
}

let idCounter = 0; // module-wide so two journal instances over one storage never collide

export function createJournal(storage, { now = () => new Date(), makeId } = {}) {
  const newId = makeId ?? (() => `run-${now().getTime().toString(36)}-${(idCounter++).toString(36)}-${Math.random().toString(36).slice(2, 7)}`);

  /**
   * The stored list read and migrated: the runs this version reads, why the others were skipped, and those others as
   * stored (a newer version's runs or damaged entries), so a later write keeps them unchanged instead of dropping them.
   */
  function read() {
    let text;
    try {
      text = storage.getItem(JOURNAL_KEY);
    } catch {
      throw new JournalError('storage_blocked', 'Browser storage is blocked: the journal cannot be read.');
    }
    if (text == null) return { runs: [], skipped: [], unreadable: [] };
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new JournalError('corrupt', 'The journal data is not valid JSON.');
    }
    const list = Array.isArray(data) ? data : data && Array.isArray(data.runs) ? data.runs : null;
    if (!list) throw new JournalError('corrupt', 'The journal data has an unexpected shape.');
    const runs = [];
    const skipped = [];
    const unreadable = [];
    for (const raw of list) {
      const out = migrateRecord(raw);
      if (out.record) runs.push(out.record);
      else {
        skipped.push({ id: isObject(raw) && typeof raw.id === 'string' ? raw.id : null, reason: out.skipped });
        unreadable.push(raw);
      }
    }
    return { runs, skipped, unreadable };
  }

  function load() {
    const { runs, skipped } = read();
    return { runs, skipped };
  }

  /** Writes the runs back, followed by the entries this version could not read, exactly as they were stored. */
  function persist(runs, unreadable) {
    try {
      storage.setItem(JOURNAL_KEY, JSON.stringify({ schema: SCHEMA_VERSION, runs: [...runs, ...unreadable] }));
    } catch (e) {
      throw storageError(e);
    }
  }

  /**
   * Saves a run. `texts` are its typed parameters, `prediction` the answer given before it ran (#265), and `origin`
   * says whether it was saved here or imported from a run file (#268), whose own save time is `recordedAt`.
   */
  function save({ station, kernelVersion, seed, params, summary, note = '', texts = {}, prediction = null, origin = 'saved', recordedAt }) {
    const record = {
      id: newId(),
      schema: SCHEMA_VERSION,
      savedAt: now().toISOString(),
      station,
      kernelVersion,
      seed,
      params: { ...params },
      texts: isObject(texts) ? { ...texts } : texts,
      prediction: isObject(prediction) ? { ...prediction } : prediction,
      summary: { ...summary },
      note: String(note).slice(0, MAX_NOTE_LENGTH),
      origin,
      ...(typeof recordedAt === 'string' && !Number.isNaN(Date.parse(recordedAt)) ? { recordedAt } : {}),
    };
    if (!validRecord(record)) throw new JournalError('invalid_run', 'The run is missing required fields.');
    const { runs, unreadable } = read();
    persist([...runs, record], unreadable);
    return record;
  }

  function rename(id, note) {
    const { runs, unreadable } = read();
    const i = runs.findIndex((r) => r.id === id);
    if (i < 0) throw new JournalError('not_found', `No saved run with id ${id}.`);
    runs[i] = { ...runs[i], note: String(note).slice(0, MAX_NOTE_LENGTH) };
    persist(runs, unreadable);
    return runs[i];
  }

  function remove(id) {
    const { runs, unreadable } = read();
    const next = runs.filter((r) => r.id !== id);
    if (next.length === runs.length) throw new JournalError('not_found', `No saved run with id ${id}.`);
    persist(next, unreadable);
  }

  return { load, save, rename, remove };
}
