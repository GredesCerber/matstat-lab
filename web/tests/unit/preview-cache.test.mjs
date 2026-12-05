import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PREVIEW_INDEX,
  PREVIEW_LIMIT,
  PREVIEW_PREFIX,
  PREVIEW_VERSION,
  putPreview,
  readPreview,
  touchPreview,
  validPreview,
  writePreview,
} from '../../src/app/stations/preview-cache.mjs';

// #290: completed-result previews are versioned, bounded and validated; no kernel runs for a preview.
const record = (station = 'bernoulli', overrides = {}) => ({
  version: PREVIEW_VERSION,
  station,
  key: { label: 'p̂', value: 0.31 },
  size: 500,
  seed: 42,
  marks: [{ d: 'M0,30L60,10L120,30', tone: 'signal' }],
  ...overrides,
});

/** A minimal Storage-like object. */
function memoryStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('#290: a valid current-version record is accepted', () => {
  assert.deepEqual(validPreview(record()), record());
  assert.deepEqual(validPreview(record('clt', { marks: [] })), record('clt', { marks: [] }));
});

test('#290: a record of another version is rejected', () => {
  assert.equal(validPreview(record('bernoulli', { version: PREVIEW_VERSION + 1 })), null);
  assert.equal(validPreview({ ...record(), version: undefined }), null);
});

test('#290: failed validation rejects the record (values, sizes, seeds, marks)', () => {
  assert.equal(validPreview(record('')), null);
  assert.equal(validPreview(record('x', { key: { label: 'p', value: Number.NaN } })), null);
  assert.equal(validPreview(record('x', { size: 0 })), null);
  assert.equal(validPreview(record('x', { size: 1.5 })), null);
  assert.equal(validPreview(record('x', { size: 100001 })), null);
  assert.equal(validPreview(record('x', { seed: -1 })), null);
  assert.equal(validPreview(record('x', { seed: 0x100000000 })), null);
  assert.equal(validPreview(record('x', { marks: [{ tone: 'signal' }] })), null);
  assert.equal(validPreview(record('x', { marks: Array.from({ length: 201 }, () => ({ d: 'M0,0' })) })), null);
  assert.equal(validPreview(record('x', { marks: [{ d: 'M0,0', tone: 'loud' }] })), null);
  assert.equal(validPreview(null), null);
  assert.equal(validPreview([]), null);
});

test('#290: a mark path longer than 4000 characters is rejected, 4000 is accepted', () => {
  assert.equal(validPreview(record('x', { marks: [{ d: 'M0,0'.padEnd(4000, '0') }] })) !== null, true);
  assert.equal(validPreview(record('x', { marks: [{ d: 'M0,0'.padEnd(4001, '0') }] })), null);
});

test('#290: validPreview returns a copy with only the declared fields', () => {
  const source = record('bernoulli', { params: { n: 500, p: 0.3 }, extra: 1, marks: [{ d: 'M0,0', tone: 'quiet', junk: true }] });
  const clean = validPreview(source);
  assert.deepEqual(clean, record('bernoulli', { marks: [{ d: 'M0,0', tone: 'quiet' }] }));
  assert.notEqual(clean, source);
  assert.notEqual(clean.marks, source.marks);
  assert.equal('params' in clean, false);
  assert.equal('junk' in clean.marks[0], false);
});

test('#290: corrupt JSON in storage is rejected, not thrown', () => {
  const storage = memoryStorage();
  storage.setItem(PREVIEW_PREFIX + 'bernoulli', '{"version":1,');
  assert.equal(readPreview(storage, 'bernoulli'), null);
  storage.setItem(PREVIEW_PREFIX + 'bernoulli', JSON.stringify(record('bernoulli', { seed: 'x' })));
  assert.equal(readPreview(storage, 'bernoulli'), null);
  assert.equal(readPreview(null, 'bernoulli'), null);
});

test('#290: a stored record for another station is not served', () => {
  const storage = memoryStorage();
  storage.setItem(PREVIEW_PREFIX + 'clt', JSON.stringify(record('bernoulli')));
  assert.equal(readPreview(storage, 'clt'), null);
});

test('#290: the cache evicts the oldest entry beyond PREVIEW_LIMIT', () => {
  const cache = new Map();
  for (let i = 0; i < PREVIEW_LIMIT + 1; i++) putPreview(cache, `s${i}`, record(`s${i}`));
  assert.equal(cache.size, PREVIEW_LIMIT);
  assert.equal(cache.has('s0'), false);
  assert.equal(cache.has(`s${PREVIEW_LIMIT}`), true);
});

test('#290: touching an entry keeps it from eviction (LRU)', () => {
  const cache = new Map();
  for (let i = 0; i < PREVIEW_LIMIT; i++) putPreview(cache, `s${i}`, record(`s${i}`));
  assert.equal(touchPreview(cache, 's0')?.station, 's0');
  putPreview(cache, 'extra', record('extra'));
  assert.equal(cache.has('s0'), true);
  assert.equal(cache.has('s1'), false);
  assert.equal(touchPreview(cache, 'missing'), undefined);
});

test('#290: an invalid record is not put in the cache', () => {
  const cache = new Map();
  putPreview(cache, 'bad', record('bad', { version: 0 }));
  assert.equal(cache.size, 0);
});

test('#290: writePreview keeps at most PREVIEW_LIMIT stations in storage', () => {
  const storage = memoryStorage();
  for (let i = 0; i < PREVIEW_LIMIT + 3; i++) assert.equal(writePreview(storage, record(`s${i}`)), true);
  const keys = [...storage.map.keys()].filter((k) => k.startsWith(PREVIEW_PREFIX));
  assert.equal(keys.length, PREVIEW_LIMIT);
  assert.equal(readPreview(storage, 's0'), null);
  assert.equal(readPreview(storage, `s${PREVIEW_LIMIT + 2}`)?.station, `s${PREVIEW_LIMIT + 2}`);
  assert.equal(JSON.parse(storage.getItem(PREVIEW_INDEX)).length, PREVIEW_LIMIT);
});

test('#290: a valid record is accepted and read back from storage', () => {
  const storage = memoryStorage();
  assert.equal(writePreview(storage, record()), true);
  assert.deepEqual(readPreview(storage, 'bernoulli'), record());
  assert.equal(writePreview(storage, record('x', { size: 0 })), false);
});

test('#290: a rerun replaces the saved record that the card reads back', () => {
  const storage = memoryStorage();
  assert.equal(writePreview(storage, record('bernoulli')), true);
  assert.equal(readPreview(storage, 'bernoulli').seed, 42);
  assert.equal(writePreview(storage, record('bernoulli', { seed: 7, size: 900, key: { label: 'p̂', value: 0.5 } })), true);
  const after = readPreview(storage, 'bernoulli');
  assert.equal(after.seed, 7);
  assert.equal(after.size, 900);
  assert.equal(after.key.value, 0.5);
  assert.equal(JSON.parse(storage.getItem(PREVIEW_INDEX)).filter((id) => id === 'bernoulli').length, 1);
});

test('#290: writePreview stores no undeclared field', () => {
  const storage = memoryStorage();
  assert.equal(writePreview(storage, record('bernoulli', { params: { n: 500 } })), true);
  assert.equal(JSON.parse(storage.getItem(PREVIEW_PREFIX + 'bernoulli')).params, undefined);
});

test('#290: a failed index write stores no record and leaves the index unchanged', () => {
  const storage = memoryStorage();
  assert.equal(writePreview(storage, record('clt')), true);
  const indexBefore = storage.getItem(PREVIEW_INDEX);
  const failing = { ...storage, setItem: (k, v) => { if (k === PREVIEW_INDEX) throw new Error('quota'); storage.setItem(k, v); } };
  assert.equal(writePreview(failing, record('bernoulli')), false);
  assert.equal(storage.getItem(PREVIEW_PREFIX + 'bernoulli'), null);
  assert.equal(storage.getItem(PREVIEW_INDEX), indexBefore);
});

test('#290: a failed record write rolls the index back, so nothing is orphaned', () => {
  const storage = memoryStorage();
  assert.equal(writePreview(storage, record('clt')), true);
  const indexBefore = storage.getItem(PREVIEW_INDEX);
  const failing = { ...storage, setItem: (k, v) => { if (k === PREVIEW_PREFIX + 'bernoulli') throw new Error('quota'); storage.setItem(k, v); } };
  assert.equal(writePreview(failing, record('bernoulli')), false);
  assert.equal(storage.getItem(PREVIEW_PREFIX + 'bernoulli'), null);
  assert.equal(storage.getItem(PREVIEW_INDEX), indexBefore);
  assert.equal(readPreview(storage, 'clt')?.station, 'clt');
});
