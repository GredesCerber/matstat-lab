// #290 acceptance: scientific previews, bounded completed-result snapshots for every station. These checks run under
// node --test without a browser; the rendered home card (a completed run shows its value and provenance, no run shows
// Demo) is covered by web/tests/e2e/issue-290-station-previews.spec.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  buildSnapshot, checkSnapshot, createPreviewWriter, demoParams, describePreview, DEMO_SEED, labSnapshot, parsePreviewCache,
  PREVIEW_KERNEL_VERSIONS, PREVIEW_LIMITS, PREVIEW_STORAGE_KEY, previewPaths, serializePreviewCache, STATION_PREVIEWS,
  storeSnapshot,
} from '../../web/src/app/stations/preview-snapshot.mjs';
import { LAB_DEFAULTS, LAB_LAWS, labParams } from '../../web/src/app/stations/convergence-lab-math.mjs';
import { simulateClt } from '../../web/src/functional/simulation/clt.mjs';

const kernelsDir = fileURLToPath(new URL('../../web/src/app/kernels/', import.meta.url));
const source = (path) => readFileSync(new URL(`../../web/src/app/${path}`, import.meta.url), 'utf8');
const stations = [...source('stations/catalog.ts').matchAll(/\{ kind: 'kernel', id: '([\w-]+)'[^\n]*kernel: '([\w-]+)'[^\n]*/g)]
  .map(([line, id, kernel]) => ({ id, kernel, hidden: /hidden: true/.test(line) }));

const loaded = new Map();
async function kernelOf(id) {
  if (!loaded.has(id)) loaded.set(id, await import(pathToFileURL(`${kernelsDir}${id}/kernel.mjs`).href).then((m) => m.default ?? m));
  return loaded.get(id);
}
async function snapshotOf({ id, kernel: kid }, { seed, override = {}, provenance, at = 1 }) {
  const kernel = await kernelOf(kid);
  const declared = kernel.stations?.[id]?.params ?? kernel.meta.params;
  const params = { ...demoParams(declared, id), ...override };
  const texts = Object.fromEntries((kernel.stations?.[id]?.texts ?? []).map((p) => [p.key, p.default]));
  const result = kernel.run({ ...params, ...texts }, { seed, station: id });
  const snap = buildSnapshot({ station: id, kernel: kid, version: kernel.meta.version, seed, params, texts, declared, result, provenance, at });
  return { snap, result, params };
}
const readout = (result, key) => result.readouts.find((r) => r.key === key);

test('AC1: a completed run becomes a snapshot of that exact station and run (value, model, sample size, provenance)', async () => {
  for (const [id, override, seed] of [['distribution', { n: 256, law: 2 }, 17], ['scatter', {}, 91], ['testing', {}, 5]]) {
    const station = stations.find((s) => s.id === id);
    const { snap, result, params } = await snapshotOf(station, { seed, override, provenance: 'run', at: 10 });
    assert.ok(checkSnapshot(snap), `${id}: a valid snapshot`);
    assert.equal(snap.station, id);
    assert.equal(snap.kernel, station.kernel);
    assert.equal(snap.provenance, 'run');
    assert.equal(snap.seed, seed);
    for (const [k, v] of Object.entries(override)) assert.equal(snap.params[k], v, `${id}: parameter ${k}`);
    assert.equal(snap.value.observed, readout(result, snap.value.key).observed, `${id}: the key value is that run's readout`);
    assert.ok(snap.sizes.length > 0, `${id}: the sample size is kept`);
    for (const z of snap.sizes) assert.equal(z.value, params[z.key], `${id}: size ${z.key}`);
    assert.ok(snap.model, `${id}: the model is named`);
    // Stored and read back, the run is what the home card shows.
    const back = parsePreviewCache(serializePreviewCache(storeSnapshot({}, snap)))[id];
    assert.deepEqual(back, snap);
  }
  const explorer = (await snapshotOf(stations.find((s) => s.id === 'distribution'), { seed: 17, override: { n: 256, law: 2 }, provenance: 'run' })).snap;
  assert.match(explorer.model, /exponential/i);
  assert.deepEqual(explorer.sizes, [{ key: 'n', value: 256 }]);
});

test('AC2: without a saved run the preview is a labelled demo of the station\'s own seeded kernel', async () => {
  for (const station of stations.filter((s) => !s.hidden)) {
    const a = await snapshotOf(station, { seed: DEMO_SEED, provenance: 'demo' });
    const b = await snapshotOf(station, { seed: DEMO_SEED, provenance: 'demo' });
    assert.ok(checkSnapshot(a.snap), `${station.id}: a valid demo`);
    assert.equal(a.snap.provenance, 'demo');
    assert.equal(a.snap.seed, DEMO_SEED);
    assert.equal(a.snap.value.observed, readout(a.result, a.snap.value.key).observed, `${station.id}: kernel output, not decoration`);
    assert.deepEqual(a.snap.marks, b.snap.marks, `${station.id}: the same seed gives the same picture`);
  }
  // A demo never replaces the user's own run.
  const station = stations.find((s) => s.id === 'distribution');
  const run = (await snapshotOf(station, { seed: 17, provenance: 'run', at: 5 })).snap;
  const demo = (await snapshotOf(station, { seed: DEMO_SEED, provenance: 'demo', at: 9 })).snap;
  assert.equal(storeSnapshot({ distribution: run }, demo).distribution.provenance, 'run');
  // The home card labels each case (en and ru) and asks for a demo only when no snapshot is stored.
  const card = source('stations/station-card.tsx');
  assert.match(card, /t\('Demo', 'Демо'\)/);
  assert.match(card, /t\('Your last run', 'Ваш последний прогон'\)/);
  assert.match(card, /if \(ready && !snap\) requestDemo\(/);
});

test('AC3: the cache is versioned and bounded, rejects corrupt or stale records, and is not written per frame', async () => {
  assert.equal(PREVIEW_STORAGE_KEY, 'statum-lab:previews:v1');
  const station = stations.find((s) => s.id === 'distribution');
  const good = (await snapshotOf(station, { seed: DEMO_SEED, provenance: 'demo' })).snap;
  for (const bad of [null, '{', '[]', JSON.stringify({ v: 2, stations: { distribution: good } }), 'x'.repeat(PREVIEW_LIMITS.totalBytes + 1)]) {
    assert.deepEqual(parsePreviewCache(bad), {});
  }
  assert.deepEqual(parsePreviewCache(serializePreviewCache({ distribution: { ...good, kv: good.kv + 1 } })), {}, 'stale kernel version');
  assert.deepEqual(parsePreviewCache(serializePreviewCache({ distribution: { ...good, marks: { ...good.marks, bins: new Array(PREVIEW_LIMITS.points + 1).fill(1) } } })), {}, 'oversized');
  assert.deepEqual(Object.keys(parsePreviewCache(serializePreviewCache({ distribution: good }), { ...PREVIEW_KERNEL_VERSIONS, [good.kernel]: good.kv + 1 })), []);
  // One snapshot per station, a fixed number of stations, a fixed text size.
  let cache = {};
  for (let i = 0; i < 500; i++) cache = storeSnapshot(cache, { ...good, station: Object.keys(STATION_PREVIEWS)[i % Object.keys(STATION_PREVIEWS).length], at: i + 2 });
  assert.ok(Object.keys(cache).length <= PREVIEW_LIMITS.stations);
  assert.ok(serializePreviewCache(cache).length <= PREVIEW_LIMITS.totalBytes);
  assert.ok(JSON.stringify(good).length <= PREVIEW_LIMITS.recordBytes);
  // Autoplay offers a run every frame; the writer writes a few times a minute and builds only what it writes.
  let clock = 0;
  const timers = [];
  const writes = [];
  let built = 0;
  const writer = createPreviewWriter((s) => writes.push(s), {
    now: () => clock,
    setTimer: (fn, ms) => timers.push({ fn, at: clock + ms }) - 1,
    clearTimer: (id) => { timers[id] = null; },
  });
  for (let frame = 0; frame < 600; frame++) {
    clock = frame * 16;
    writer.offer(() => { built++; return { frame }; });
    for (const [i, t] of timers.entries()) if (t && t.at <= clock) { timers[i] = null; t.fn(); }
  }
  assert.ok(writes.length >= 1 && writes.length <= 4, `${writes.length} writes over 600 frames`);
  assert.equal(built, writes.length);
  // A demo is computed one at a time, in a worker, at a capped replicate count, never one heavy simulation per card.
  const demo = source('stations/preview-demo.ts');
  assert.match(demo, /new Worker\(/);
  assert.match(demo, /requestIdleCallback/);
});

test('AC4: every catalogue station draws marks of its domain, with an accessible description in English and Russian', async () => {
  const families = new Set();
  for (const station of stations) {
    const { snap } = await snapshotOf(station, { seed: DEMO_SEED, provenance: 'demo' });
    assert.ok(snap, `${station.id}: a snapshot`);
    assert.equal(snap.family, STATION_PREVIEWS[station.id].family, `${station.id}: its declared family`);
    families.add(snap.family);
    const paths = previewPaths(snap);
    assert.ok(paths.length > 0, `${station.id}: marks to draw`);
    for (const p of paths) assert.doesNotMatch(p.d, /NaN|Infinity/);
    const en = describePreview(snap, 'en');
    const ru = describePreview(snap, 'ru');
    assert.ok(en.length > 20 && ru.length > 20, `${station.id}: described`);
    assert.match(ru, /[а-яё]/i, `${station.id}: the Russian text is Russian`);
    assert.notEqual(en, ru);
  }
  for (const f of ['histogram', 'line', 'scatter', 'flow', 'intervals', 'regions']) assert.ok(families.has(f), `${f} is drawn by a station`);
  // The convergence laboratory previews its sampling distribution of means.
  const model = labParams({ ...LAB_DEFAULTS, R: 200 });
  const law = LAB_LAWS[model.law].law;
  const run = await simulateClt({ law, n: model.n2, repetitions: model.R, seed: DEMO_SEED });
  const lab = labSnapshot({ seed: DEMO_SEED, params: { ...model }, means: run.means, mu: law.mean, sigma: Math.sqrt(law.variance), n: model.n2, provenance: 'demo', at: 1 });
  assert.ok(checkSnapshot(lab));
  assert.equal(lab.family, 'histogram');
  assert.match(describePreview(lab, 'en'), /^Histogram/);
  // The card's picture is an image with that description as its name.
  assert.match(source('stations/station-card.tsx'), /role="img" aria-label=\{label\}/);
});
