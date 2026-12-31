// #290: the home cards' previews. A preview is a bounded snapshot of one completed run (the user's own, or a demo of the
// station's seeded kernel at seed 2048), drawn and described from its stored values only. The cache under
// `statum-lab:previews:v1` keeps one snapshot per station and rejects what it cannot trust when it reads it back.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  buildSnapshot, checkSnapshot, createPreviewWriter, demoParams, describePreview, DEMO_REPLICATES, DEMO_SEED, labSnapshot,
  parsePreviewCache, PREVIEW_BOX, PREVIEW_KERNEL_VERSIONS, PREVIEW_LIMITS, PREVIEW_SCHEMA, PREVIEW_STORAGE_KEY, previewPaths,
  serializePreviewCache, STATION_PREVIEWS, storeSnapshot,
} from '../../src/app/stations/preview-snapshot.mjs';
import { kernelVersion } from '../../src/app/stations/kernel-version.mjs';
import { LAB_DEFAULTS, LAB_LAWS, labParams } from '../../src/app/stations/convergence-lab-math.mjs';
import { simulateClt } from '../../src/functional/simulation/clt.mjs';

const kernelsDir = fileURLToPath(new URL('../../src/app/kernels/', import.meta.url));
// The stations are read from the catalogue source: its TypeScript imports do not load under node --test.
const catalog = readFileSync(new URL('../../src/app/stations/catalog.ts', import.meta.url), 'utf8');
const kernelStations = [...catalog.matchAll(/\{ kind: 'kernel', id: '([\w-]+)'[^\n]*kernel: '([\w-]+)'[^\n]*/g)]
  .map(([line, id, kernel]) => ({ id, kernel, hidden: /hidden: true/.test(line) }));
const shown = kernelStations.filter((s) => !s.hidden);

const kernels = new Map();
async function kernelOf(id) {
  if (!kernels.has(id)) {
    const mod = await import(pathToFileURL(`${kernelsDir}${id}/kernel.mjs`).href);
    kernels.set(id, mod.default ?? mod);
  }
  return kernels.get(id);
}
async function demoOf({ id, kernel: kid }, at = 1) {
  const kernel = await kernelOf(kid);
  const declared = kernel.stations?.[id]?.params ?? kernel.meta.params;
  const params = demoParams(declared, id);
  const texts = Object.fromEntries((kernel.stations?.[id]?.texts ?? []).map((p) => [p.key, p.default]));
  const result = kernel.run({ ...params, ...texts }, { seed: DEMO_SEED, station: id });
  return { params, result, declared, kernel, snap: buildSnapshot({ station: id, kernel: kid, version: kernel.meta.version, seed: DEMO_SEED, params, texts, declared, result, provenance: 'demo', at }) };
}
async function labDemo(at = 1) {
  const model = labParams({ ...LAB_DEFAULTS, R: Math.min(LAB_DEFAULTS.R, DEMO_REPLICATES) });
  const law = LAB_LAWS[model.law].law;
  const run = await simulateClt({ law, n: model.n2, repetitions: model.R, seed: DEMO_SEED });
  return labSnapshot({ seed: DEMO_SEED, params: { ...model }, means: run.means, mu: law.mean, sigma: Math.sqrt(law.variance), n: model.n2, provenance: 'demo', at });
}
const inBox = (d) => [...d.matchAll(/[MLHV]?(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].every(([, x, y]) => +x >= -1 && +x <= PREVIEW_BOX.width + 1 && +y >= -1 && +y <= PREVIEW_BOX.height + 1);

test('#290: every station of the catalogue has a preview family and readouts to lead with', () => {
  assert.ok(shown.length >= 20, `found ${shown.length} stations`);
  for (const { id } of kernelStations) assert.ok(STATION_PREVIEWS[id], `${id} has no preview spec`);
  assert.ok(STATION_PREVIEWS['convergence-lab'], 'the convergence laboratory has a preview spec');
  const families = new Set(shown.map(({ id }) => STATION_PREVIEWS[id].family));
  for (const f of ['histogram', 'line', 'scatter', 'flow', 'intervals', 'regions']) assert.ok(families.has(f), `no shown station draws ${f}`);
});

test('#290: the static kernel versions match the kernels', async () => {
  for (const kid of new Set(kernelStations.map((s) => s.kernel))) {
    const kernel = await kernelOf(kid);
    assert.equal(`${kid}@${PREVIEW_KERNEL_VERSIONS[kid]}`, kernelVersion(kernel), `${kid}: raise PREVIEW_KERNEL_VERSIONS with meta.version`);
  }
  for (const dir of readdirSync(kernelsDir)) {
    if (!existsSync(`${kernelsDir}${dir}/kernel.mjs`) || !(dir in PREVIEW_KERNEL_VERSIONS)) continue;
    assert.equal(kernelVersion(await kernelOf(dir)), `${dir}@${PREVIEW_KERNEL_VERSIONS[dir]}`);
  }
});

test('#290: each shown station demo comes from its seeded kernel, in its family, bounded, drawn inside the box, described in both languages', async () => {
  for (const station of shown) {
    const { snap, result, params, declared } = await demoOf(station);
    const { id } = station;
    assert.ok(snap, `${id}: no snapshot`);
    assert.equal(snap.family, STATION_PREVIEWS[id].family, `${id}: fell back to ${snap.family}`);
    assert.equal(snap.provenance, 'demo');
    assert.equal(snap.seed, DEMO_SEED);
    assert.deepEqual(snap.params, params);
    assert.ok(checkSnapshot(snap), id);
    assert.ok(JSON.stringify(snap).length <= PREVIEW_LIMITS.recordBytes, `${id}: ${JSON.stringify(snap).length} bytes`);
    // The key value is the run's own readout, not a number made up for the card.
    assert.ok(snap.value, `${id}: no key value`);
    const readout = result.readouts.find((r) => r.key === snap.value.key);
    assert.equal(snap.value.observed, readout.observed, id);
    // Replicate counts stay small in a demo: at most DEMO_REPLICATES, or the parameter's own minimum above it.
    for (const p of declared) {
      if (p.key === 'R' || p.key === 'reps') assert.ok(params[p.key] <= Math.max(DEMO_REPLICATES, Math.min(p.min, p.max)), `${id}: ${p.key} = ${params[p.key]}`);
    }
    // Every array of marks is within the point cap.
    const arrays = Object.values(snap.marks).filter(Array.isArray);
    for (const a of arrays) assert.ok(a.flat().length <= PREVIEW_LIMITS.points * 3, `${id}: ${a.length} values`);
    const paths = previewPaths(snap);
    assert.ok(paths.length > 0, `${id}: no marks`);
    for (const { d } of paths) {
      assert.match(d, /^M/, id);
      assert.ok(d.match(/-?\d+(\.\d+)?/g).map(Number).every(Number.isFinite), id);
      assert.ok(inBox(d), `${id}: a mark leaves the box: ${d.slice(0, 60)}`);
    }
    const en = describePreview(snap, 'en'), ru = describePreview(snap, 'ru');
    assert.ok(en.length > 20 && ru.length > 20, id);
    assert.notEqual(en, ru, id);
    assert.match(ru, /[а-яё]/i, id);
    // The same seed and parameters give the same picture: the demo is reproducible.
    assert.deepEqual((await demoOf(station)).snap, snap, `${id}: demo not reproducible`);
  }
});

test('#290: the families draw domain marks', async () => {
  const by = async (id) => (await demoOf(shown.find((s) => s.id === id))).snap;
  const regions = await by('testing');
  assert.ok(regions.marks.region.includes(1) && regions.marks.region.includes(0), 'testing: a critical region and an acceptance region');
  assert.ok(Number.isFinite(regions.marks.marker), 'testing: the observed statistic');
  const homogeneity = await by('homogeneity');
  assert.equal(homogeneity.marks.region[0], 1, 'two-sided: the left tail is critical');
  assert.equal(homogeneity.marks.region.at(-1), 1, 'two-sided: the right tail is critical');
  assert.ok(homogeneity.marks.bins.length >= 2, 'the simulated z values');
  const intervals = await by('confidence');
  assert.ok(intervals.marks.items.length >= 10, 'confidence: the ladder rows');
  assert.equal(intervals.marks.total, intervals.params.R);
  for (const [lo, hi, covers] of intervals.marks.items) assert.equal(covers, lo <= intervals.marks.truth && intervals.marks.truth <= hi ? 1 : 0);
  const scatter = await by('scatter');
  assert.equal(scatter.marks.pts.length / 3, PREVIEW_LIMITS.points);
  assert.ok(scatter.marks.segments.length >= 1, 'scatter: the regression lines');
  const flow = await by('urn');
  assert.ok(Math.abs(flow.marks.bars.reduce((a, b) => a + b, 0) - 1) < 0.01, 'urn: the bars are a law');
  assert.equal(flow.marks.observed.length, flow.marks.bars.length);
  const histogram = await by('distribution');
  assert.equal(histogram.marks.ref.length, histogram.marks.bins.length, 'the density sampled at the bin centres');
  const line = await by('frequency');
  assert.deepEqual(line.marks.levels, [0.5], 'frequency: the probability p as the reference level');
  assert.equal(line.marks.log, 1);
  assert.match(describePreview(line, 'en'), /from 1 to 2000 \(log scale\)/);
  const lab = await labDemo();
  assert.ok(checkSnapshot(lab));
  assert.equal(lab.family, 'histogram');
  assert.equal(lab.sizes.find((s) => s.key === 'R').value, Math.min(LAB_DEFAULTS.R, DEMO_REPLICATES));
});

test("#290: a user's run keeps that run's station, seed, parameters, sizes, model and key value", async () => {
  const kernel = await kernelOf('lecture-distribution-explorer');
  const declared = kernel.meta.params;
  const params = { ...Object.fromEntries(declared.map((p) => [p.key, p.default])), n: 256, law: 2 };
  const result = kernel.run(params, { seed: 17, station: 'distribution' });
  const snap = buildSnapshot({ station: 'distribution', kernel: 'lecture-distribution-explorer', version: kernel.meta.version, seed: 17, params, declared, result, provenance: 'run', at: 5 });
  assert.equal(snap.provenance, 'run');
  assert.equal(snap.seed, 17);
  assert.equal(snap.params.n, 256);
  assert.deepEqual(snap.sizes, [{ key: 'n', value: 256 }]);
  assert.equal(snap.value.key, 'mean');
  assert.equal(snap.value.observed, result.readouts.find((r) => r.key === 'mean').observed);
  assert.equal(snap.model, result.series.find((s) => s.tone === 'signal' && s.kind === 'pdf').label);
  assert.match(snap.model, /exponential/i);
});

test('#290: the cache reads back only well-formed, current, bounded records', async () => {
  const good = (await demoOf(shown.find((s) => s.id === 'distribution'))).snap;
  const other = (await demoOf(shown.find((s) => s.id === 'scatter'))).snap;
  const text = serializePreviewCache({ distribution: good, scatter: other });
  assert.equal(PREVIEW_STORAGE_KEY, 'statum-lab:previews:v1');
  assert.deepEqual(Object.keys(parsePreviewCache(text)).sort(), ['distribution', 'scatter']);
  // Corrupt, foreign, unknown-version or oversized text reads as empty.
  for (const bad of [null, '', '{', 'null', '[]', '{"v":1}', JSON.stringify({ v: 2, stations: { distribution: good } }), 'x'.repeat(PREVIEW_LIMITS.totalBytes + 1)]) {
    assert.deepEqual(parsePreviewCache(bad), {}, String(bad).slice(0, 20));
  }
  // A bad record is dropped alone.
  const drop = (mutate) => {
    const copy = structuredClone(good);
    mutate(copy);
    return Object.keys(parsePreviewCache(serializePreviewCache({ distribution: copy, scatter: other })));
  };
  assert.deepEqual(drop((s) => { s.kv = 2; }), ['scatter'], 'stale: another kernel version');
  assert.deepEqual(drop((s) => { s.v = 2; }), ['scatter'], 'unknown schema version');
  assert.deepEqual(drop((s) => { s.station = 'scatter'; }), ['scatter'], 'filed under another station');
  assert.deepEqual(drop((s) => { s.marks.bins = new Array(PREVIEW_LIMITS.points + 1).fill(1); s.marks.ref = undefined; }), ['scatter'], 'too many points');
  assert.deepEqual(drop((s) => { s.marks.bins[0] = 'NaN'; }), ['scatter'], 'not a number');
  assert.deepEqual(drop((s) => { s.provenance = 'saved'; }), ['scatter'], 'unknown provenance');
  assert.deepEqual(drop((s) => { s.model = 'x'.repeat(PREVIEW_LIMITS.label + 1); }), ['scatter'], 'label too long');
  assert.deepEqual(drop((s) => { s.family = 'pie'; }), ['scatter'], 'unknown family');
  assert.deepEqual(drop((s) => { s.kernel = 'lecture-made-up'; }), ['scatter'], 'unknown kernel');
  assert.deepEqual(drop((s) => { s.marks.padding = 'x'.repeat(PREVIEW_LIMITS.recordBytes); }), ['scatter'], 'record too large');
  // A stale version table rejects what the current one accepts.
  assert.deepEqual(Object.keys(parsePreviewCache(text, { ...PREVIEW_KERNEL_VERSIONS, 'lecture-random-vectors': other.kv + 1 })), ['distribution']);
  assert.equal(PREVIEW_SCHEMA, 1);
});

test('#290: storing keeps one snapshot per station, a demo never replaces a run, and the cache stays within its caps', async () => {
  const demo = (await demoOf(shown.find((s) => s.id === 'distribution'), 10)).snap;
  const run = { ...demo, provenance: 'run', seed: 7, at: 20 };
  let cache = storeSnapshot({}, demo);
  assert.equal(cache.distribution.provenance, 'demo');
  cache = storeSnapshot(cache, run);
  assert.equal(cache.distribution.seed, 7);
  assert.equal(storeSnapshot(cache, demo), cache, 'a demo does not replace the run');
  cache = storeSnapshot(cache, { ...run, seed: 8, at: 30 });
  assert.equal(cache.distribution.seed, 8, 'a newer run replaces the older one');
  assert.equal(storeSnapshot(cache, { ...run, v: 9 }), cache, 'an invalid snapshot is not stored');
  // Past the station cap the oldest demos drop first, and the text never exceeds the size cap.
  const ids = Object.keys(STATION_PREVIEWS);
  let big = {};
  for (let i = 0; i < 200; i++) {
    const id = ids[i % ids.length];
    big = storeSnapshot(big, { ...demo, station: id, provenance: i % 3 ? 'demo' : 'run', at: 100 + i });
  }
  assert.ok(Object.keys(big).length <= PREVIEW_LIMITS.stations);
  assert.ok(serializePreviewCache(big).length <= PREVIEW_LIMITS.totalBytes);
  assert.deepEqual(Object.keys(parsePreviewCache(serializePreviewCache(big))).sort(), Object.keys(big).sort());
});

test('#290: completed runs are written at most once per gap, the latest only, built only when written', () => {
  let clock = 0;
  const timers = new Map();
  let next = 1;
  const setTimer = (fn, ms) => { const id = next++; timers.set(id, { fn, at: clock + ms }); return id; };
  const clearTimer = (id) => timers.delete(id);
  const advance = (ms) => {
    const end = clock + ms;
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      clock = due[1].at;
      due[1].fn();
    }
    clock = end;
  };
  const written = [];
  let built = 0;
  const writer = createPreviewWriter((s) => written.push(s), { delay: 700, minGap: 4000, now: () => clock, setTimer, clearTimer });
  const offer = (seed) => writer.offer(() => { built++; return { seed }; });
  // Autoplay: a run every 100 ms for 10 s.
  for (let i = 0; i < 100; i++) { offer(i); advance(100); }
  assert.ok(written.length >= 2 && written.length <= 3, `${written.length} writes in 10 s`);
  assert.equal(built, written.length, 'a snapshot is built only for a run that is written');
  for (let i = 1; i < written.length; i++) assert.ok(written[i].seed > written[i - 1].seed);
  // Closing the station writes the run on screen at once.
  offer(500);
  writer.flush();
  assert.equal(written.at(-1).seed, 500);
  writer.flush();
  assert.equal(written.at(-1).seed, 500, 'nothing pending: no second write');
  offer(600);
  writer.cancel();
  advance(10_000);
  assert.notEqual(written.at(-1).seed, 600, 'a cancelled run is not written');
});

test('a Russian description leaves out a kernel text it cannot translate (the home loads no kernel dictionary)', async () => {
  const none = () => null;
  const flow = { family: 'flow', model: 'exact law', marks: { bars: [0.2, 0.5, 0.3], names: ['$A$', '$A \\cup B$', '$B$'], observed: [0.2, 0.5, 0.3] } };
  const ru = describePreview(flow, 'ru', none);
  assert.match(ru, /наибольший, 0,5, — #2\./);
  assert.doesNotMatch(ru, /null|A ∪ B/);
  const lab = await labDemo();
  const text = describePreview(lab, 'ru', none);
  assert.match(text, /на фоне: кривая модели/);
  assert.doesNotMatch(text, /[A-Za-z]{3,}/, text);
});
