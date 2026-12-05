/**
 * #290: a bounded cache of completed-result snapshots for the orbit cards.
 * A record is the latest completed run of one station: its key value, its sample size and seed, and a few
 * path marks drawn from that run. It holds no per-frame history, and nothing here runs a kernel.
 * Records carry PREVIEW_VERSION; a record of another version, or one that fails validation, is dropped.
 */
export const PREVIEW_VERSION = 1;
export const PREVIEW_LIMIT = 24;
export const PREVIEW_PREFIX = 'statum-lab:v1:preview:';
export const PREVIEW_INDEX = 'statum-lab:v1:preview-index';
const MAX_MARKS = 200;
const MAX_SIZE = 100000;
const TONES = ['signal', 'quiet'];

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function integerIn(value, min, max) {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** The record itself when it is a valid current-version preview, otherwise null. */
export function validPreview(record) {
  if (!isRecord(record) || record.version !== PREVIEW_VERSION) return null;
  if (typeof record.station !== 'string' || record.station === '') return null;
  if (!isRecord(record.key) || typeof record.key.label !== 'string' || !Number.isFinite(record.key.value)) return null;
  if (!integerIn(record.size, 1, MAX_SIZE) || !integerIn(record.seed, 0, 0xffffffff)) return null;
  if (!Array.isArray(record.marks) || record.marks.length > MAX_MARKS) return null;
  for (const mark of record.marks) {
    if (!isRecord(mark) || typeof mark.d !== 'string') return null;
    if (mark.tone !== undefined && !TONES.includes(mark.tone)) return null;
    if (mark.fill !== undefined && typeof mark.fill !== 'boolean') return null;
  }
  return record;
}

/**
 * Stores a valid record under `key` as the most recent entry of `cache` (a Map in insertion order) and evicts the
 * oldest entries beyond PREVIEW_LIMIT. An invalid record leaves the cache as it is. Returns the cache.
 */
export function putPreview(cache, key, record) {
  if (!validPreview(record)) return cache;
  cache.delete(key);
  cache.set(key, record);
  while (cache.size > PREVIEW_LIMIT) cache.delete(cache.keys().next().value);
  return cache;
}

/** The record under `key`, made the most recent entry (LRU), or undefined. */
export function touchPreview(cache, key) {
  const record = cache.get(key);
  if (record === undefined) return undefined;
  cache.delete(key);
  cache.set(key, record);
  return record;
}

function readIndex(storage) {
  try {
    const order = JSON.parse(storage.getItem(PREVIEW_INDEX) ?? '[]');
    return Array.isArray(order) ? order.filter((id) => typeof id === 'string' && id !== '') : [];
  } catch {
    return [];
  }
}

/** The saved preview of a station from `storage` (a Storage-like object), or null if absent, corrupt or stale. */
export function readPreview(storage, station) {
  try {
    const source = storage?.getItem(PREVIEW_PREFIX + station);
    if (!source) return null;
    const record = validPreview(JSON.parse(source));
    return record && record.station === station ? record : null;
  } catch {
    return null;
  }
}

/**
 * Saves the latest run of a station in `storage`, keeping at most PREVIEW_LIMIT stations: the least recently
 * saved one is removed when a new one arrives. Returns whether the record was stored.
 */
export function writePreview(storage, record) {
  if (!validPreview(record)) return false;
  try {
    const order = readIndex(storage).filter((id) => id !== record.station);
    order.push(record.station);
    while (order.length > PREVIEW_LIMIT) storage.removeItem(PREVIEW_PREFIX + order.shift());
    storage.setItem(PREVIEW_PREFIX + record.station, JSON.stringify(record));
    storage.setItem(PREVIEW_INDEX, JSON.stringify(order));
    return true;
  } catch {
    return false;
  }
}
