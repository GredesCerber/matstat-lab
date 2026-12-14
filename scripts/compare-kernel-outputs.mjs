// #584: compares the raw (unhashed) kernel outputs behind every hash-fixture test (551-559 and kernel-version-268)
// between two Node versions, and re-records those hashes after the comparison passes.
//
//   node scripts/compare-kernel-outputs.mjs dump <out.json>      raw outputs of every fixture case, as JSON
//   node scripts/compare-kernel-outputs.mjs compare <a.json> <b.json>
//        recursive diff: numbers that are integers (in both files), strings, booleans, nulls and array/object shapes must be
//        identical; other numbers may differ by a relative 1e-9. Exits 1 when a discrete value differs.
//   node scripts/compare-kernel-outputs.mjs rerecord             rewrite the hashes in the 551-559 fixtures and tests
//        (kernel-fingerprints-268.json is refreshed with UPDATE_KERNEL_FINGERPRINTS=1 after deleting it).
//
// Run from the repository root. The case lists are read from the same fixtures and test sources the tests use.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const web = path.resolve(import.meta.dirname, '../web');
const unit = `${web}/tests/unit`;
const kdir = `${web}/src/app/kernels`;
const read = (f) => readFileSync(f, 'utf8');
const json = (f) => JSON.parse(read(f));
const load = async (dir) => { const m = await import(pathToFileURL(`${kdir}/${dir}/kernel.mjs`).href); return m.default?.run ? m.default : m; };
const sha = (o, n) => createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, n);

/** Every fixture case as { id, file, old, raw, hash(raw) }: `raw` is exactly what the test hashes. */
async function cases() {
  const out = [];
  const add = (test, id, old, raw, n) => out.push({ test, id, old, raw, hash: sha(raw, n) });

  // 551: the BEFORE list inside the test source.
  {
    const { run } = await load('lecture-combinatorics');
    const src = read(`${unit}/urn-trial-551.test.mjs`);
    for (const [, params, seed, hash] of src.matchAll(/\["((?:[^"\\]|\\.)*)", (\d+), '([0-9a-f]{16})'\]/g)) {
      const p = JSON.parse(`"${params}"`);
      const { readouts, series } = run(JSON.parse(p), { seed: Number(seed) });
      add('551', `${p} ${seed}`, hash, { readouts, series }, 16);
    }
  }
  // 552
  {
    const geo = await load('lecture-geometric-probability'), ber = await load('lecture-bernoulli-approximations');
    for (const [name, old] of Object.entries(json(`${unit}/fixtures/bernoulli-series-552-baseline.json`))) {
      let o;
      if (name.startsWith('frequency')) {
        const [, p, N, seed] = /^frequency p=([\d.]+) N=(\d+) seed=(\d+)$/.exec(name).map(Number);
        o = geo.run({ p, N }, { seed, station: 'frequency' });
      } else {
        const [, params, seed] = /^bernoulli (\{.*\}) seed=(\d+)$/.exec(name);
        o = ber.run(JSON.parse(params), { seed: Number(seed), station: 'bernoulli' });
      }
      const { bernoulliSeries, ...rest } = o;
      add('552', name, old, rest, 16);
    }
  }
  // 553
  {
    const geo = await load('lecture-geometric-probability');
    for (const [name, old] of Object.entries(json(`${unit}/fixtures/darts-presets-553-baseline.json`))) {
      const [, view, N, seed] = /^darts view=(\d) N=(\d+) seed=(\d+)$/.exec(name).map(Number);
      const { board, ...rest } = geo.run({ view, N }, { seed, station: 'darts' });
      add('553', name, old, rest, 16);
    }
  }
  // 554
  {
    const { run } = await load('lecture-conditional-bayes');
    const list = [];
    for (const seed of [1, 7, 12345]) for (const [station, p] of [['bayes', { view: 1 }], ['bayes', { view: 1, n: 1 }], ['bayes', { view: 2, model: 1 }], ['bayes', { view: 2, model: 2 }], ['bayes', { view: 2, model: 2, n: 300 }], ['bayes', { view: 3 }], ['bayes', { view: 4 }], ['bayes', { view: 4, skill: 0.2, m: 3, n: 700 }], ['bayes-events', {}], ['bayes-independence', { model: 2 }], ['bayes-guessing', {}], ['conditional', {}], ['bayes-tree', {}]]) {
      const { bayesOutcome, ...rest } = run(p, { seed, station });
      list.push([station, p, seed, rest]);
    }
    const old = /createHash\('sha256'\)\.update\(JSON\.stringify\(cases\)\)\.digest\('hex'\), '([0-9a-f]{64})'/.exec(read(`${unit}/bayes-outcome-554.test.mjs`))[1];
    add('554', 'all', old, list, 64);
  }
  // 555 and 556: the stored entries (kernel, station, params, seed, hash, readouts).
  for (const [n, file, kernels] of [['555', 'draw-models-555.json', { 'lecture-distribution-explorer': 0, 'lecture-random-vectors': 0 }], ['556', 'draw-models-556.json', { 'lecture-random-vectors': 0 }]]) {
    for (const k of Object.keys(kernels)) kernels[k] = await load(k);
    for (const c of json(`${unit}/fixtures/${file}`)) {
      const r = kernels[c.kernel ?? 'lecture-random-vectors'].run(c.params, { seed: c.seed, station: c.station });
      const { sampleDraws, pairedValues, ...rest } = r;
      add(n, `${c.station} ${JSON.stringify(c.params)} ${c.seed}`, c.hash, rest, 20);
    }
  }
  // 557
  {
    const { run } = await load('lecture-limit-theorems');
    const list = [];
    for (const seed of [1, 12345]) {
      for (const m of [1, 3, 6]) list.push(['convolution', { m, R: 2000 }, seed]);
      for (let law = 0; law <= 5; law++) for (const view of [0, 1, 2]) list.push(['lln', { law, N: 500, k: 3, view, M: 60, eps: 0.2 }, seed]);
      for (let law = 0; law <= 4; law++) for (const view of [0, 1, 2]) for (const n of [1, 7, 20]) list.push(['clt', { law, n, R: 1000, view, source: 1, p: 0.3, nmax: 10 }, seed]);
      for (let source = 0; source <= 5; source++) list.push(['clt', { law: 0, n: 5, R: 1000, view: 3, source, p: 0.3, nmax: 8 }, seed]);
    }
    const before = json(`${unit}/fixtures/terms-model-557-readouts.json`);
    for (const [station, params, seed] of list) {
      const { terms, ...rest } = run(params, { seed, station });
      const key = JSON.stringify([station, params, seed]);
      add('557', key, before[key], rest, 16);
    }
  }
  // 558
  {
    const K = await load('lecture-sampling-goodness-of-fit');
    for (const c of json(`${unit}/fixtures/sample-fit-558-before.json`)) {
      const { sampleFit, ...rest } = K.run(c.params, { seed: c.seed, station: c.station });
      add('558', `${c.station} ${c.seed} ${JSON.stringify(c.params)}`, c.hash, rest, 20);
    }
  }
  // 559
  {
    const { run } = await load('lecture-estimation-intervals');
    for (const { station, params, seed, hash } of json(`${unit}/fixtures/inference-replicate-559.json`)) {
      const r = run(params, { seed, station });
      add('559', `${station} ${JSON.stringify(params)} ${seed}`, hash, { readouts: r.readouts, series: r.series, notes: r.notes, linked: r.linked ?? null, domain: r.domain ?? null }, 20);
    }
  }
  // 268: the runs behind every kernel fingerprint (the test hashes this array).
  {
    const { readdirSync, existsSync } = await import('node:fs');
    const { summarize } = await import(pathToFileURL(`${web}/src/functional/research-data/run-file.mjs`).href);
    const { choicesOf } = await import(pathToFileURL(`${web}/src/app/stations/autoplay-math.mjs`).href);
    const known = json(`${unit}/fixtures/kernel-fingerprints-268.json`);
    for (const dir of readdirSync(kdir).sort()) {
      if (!existsSync(`${kdir}/${dir}/kernel.mjs`)) continue;
      const kernel = await load(dir);
      if (typeof kernel?.run !== 'function' || !kernel.meta) continue;
      const runs = [];
      for (const station of kernel.stations ? Object.keys(kernel.stations) : [undefined]) {
        const declared = (station && kernel.stations[station].params) || kernel.meta.params;
        const defaults = Object.fromEntries(declared.map((p) => [p.key, p.default]));
        const texts = Object.fromEntries(((station && kernel.stations[station].texts) || []).map((p) => [p.key, p.default]));
        const variants = [defaults];
        for (const p of declared) for (const o of choicesOf(p)?.options ?? []) if (o.value !== p.default) variants.push({ ...defaults, [p.key]: o.value });
        for (const params of variants) {
          let summary;
          try { summary = summarize(kernel.run({ ...params, ...texts }, { seed: 12345, station })); } catch (e) { summary = { error: String(e?.message ?? e) }; }
          const values = Object.fromEntries(Object.entries(summary).map(([k, v]) => [k, v && typeof v === 'object' ? [v.observed, v.theory] : v]));
          runs.push([station ?? '', params, values]);
        }
      }
      add('268', kernel.meta.id, known[kernel.meta.id]?.fingerprint, runs, 16);
    }
  }
  return out;
}

/** Recursive diff. Returns { discrete: [...], floats: n, maxRel }. */
function diff(a, b, where, acc) {
  if (typeof a === 'number' && typeof b === 'number') {
    if (Object.is(a, b) || a === b) return;
    if (Number.isInteger(a) && Number.isInteger(b)) { acc.discrete.push(`${where}: ${a} vs ${b}`); return; }
    const rel = Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), Number.MIN_VALUE);
    const abs = Math.abs(a - b);
    acc.floats += 1;
    if (abs > acc.maxAbs) acc.maxAbs = abs;
    if (rel > acc.maxRel) acc.maxRel = rel;
    // A float above the relative tolerance is cancellation noise only when it is absolutely tiny (<= 1e-12); anything else is a real difference.
    if (rel > 1e-9) { if (abs <= 1e-12) { acc.noise += 1; if (rel > acc.maxNoiseRel) acc.maxNoiseRel = rel; } else acc.discrete.push(`${where}: float ${a} vs ${b} (rel ${rel}, abs ${abs})`); }
    else if (rel > acc.maxRelOk) acc.maxRelOk = rel;
    return;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) { acc.discrete.push(`${where}: array shape/length ${JSON.stringify(a)?.slice(0, 60)} vs ${JSON.stringify(b)?.slice(0, 60)}`); return; }
    a.forEach((x, i) => diff(x, b[i], `${where}[${i}]`, acc));
    return;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a), kb = Object.keys(b);
    if (ka.join('\0') !== kb.join('\0')) { acc.discrete.push(`${where}: keys ${ka} vs ${kb}`); return; }
    for (const k of ka) diff(a[k], b[k], `${where}.${k}`, acc);
    return;
  }
  if (a !== b) acc.discrete.push(`${where}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
}

const [mode, ...args] = process.argv.slice(2);
if (mode === 'dump') {
  const list = await cases();
  // NaN/Infinity are not JSON: keep them as tagged strings so both sides serialise the same way.
  const text = JSON.stringify(list.map(({ test, id, old, raw, hash }) => ({ test, id, old, hash, raw })), (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? `#${v}` : v));
  writeFileSync(args[0], text);
  console.log(`node ${process.version}: ${list.length} cases, ${list.filter((c) => c.hash === c.old).length} hashes equal to the recorded ones`);
} else if (mode === 'compare') {
  const a = JSON.parse(read(args[0])), b = JSON.parse(read(args[1]));
  if (a.length !== b.length) throw new Error(`case counts differ: ${a.length} vs ${b.length}`);
  const acc = { discrete: [], floats: 0, maxRel: 0, maxAbs: 0, maxRelOk: 0, noise: 0, maxNoiseRel: 0 };
  const per = {};
  a.forEach((x, i) => {
    const y = b[i];
    if (x.test !== y.test || x.id !== y.id) { acc.discrete.push(`case ${i}: ${x.test}/${x.id} vs ${y.test}/${y.id}`); return; }
    const before = acc.discrete.length;
    diff(x.raw, y.raw, `${x.test}/${x.id}`, acc);
    per[x.test] ??= { cases: 0, differ: 0 };
    per[x.test].cases += 1;
    if (x.hash !== y.hash) per[x.test].differ += 1;
    if (acc.discrete.length > before) per[x.test].bad = (per[x.test].bad ?? 0) + 1;
  });
  console.log(`cases: ${a.length}`);
  console.log(`cases whose hash differs between the two runs: ${Object.values(per).reduce((s, v) => s + v.differ, 0)}`);
  console.log(`non-integer numbers that differ: ${acc.floats}; max relative difference: ${acc.maxRel}; max absolute difference: ${acc.maxAbs}`);
  console.log(`  within 1e-9 relative: ${acc.floats - acc.noise} (max ${acc.maxRelOk}); above it but absolutely <= 1e-12 (cancellation noise on values below 1e-6): ${acc.noise} (max relative ${acc.maxNoiseRel})`);
  console.log('per test:', JSON.stringify(per));
  console.log(`discrete differences (or floats above 1e-9): ${acc.discrete.length}`);
  for (const d of acc.discrete.slice(0, 30)) console.log('  ', d);
  process.exit(acc.discrete.length ? 1 : 0);
} else if (mode === 'rerecord') {
  const list = await cases();
  const files = {
    551: 'urn-trial-551.test.mjs', 552: 'fixtures/bernoulli-series-552-baseline.json', 553: 'fixtures/darts-presets-553-baseline.json',
    554: 'bayes-outcome-554.test.mjs', 555: 'fixtures/draw-models-555.json', 556: 'fixtures/draw-models-556.json',
    557: 'fixtures/terms-model-557-readouts.json', 558: 'fixtures/sample-fit-558-before.json', 559: 'fixtures/inference-replicate-559.json',
  };
  const map = {};
  for (const c of list) {
    if (c.test === '268') continue;
    (map[c.test] ??= new Map());
    if (map[c.test].has(c.old) && map[c.test].get(c.old) !== c.hash) throw new Error(`${c.test}: one old hash ${c.old} maps to two new ones`);
    map[c.test].set(c.old, c.hash);
  }
  for (const [t, m] of Object.entries(map)) {
    const file = `${unit}/${files[t]}`;
    let text = read(file), changed = 0;
    for (const [old, now] of m) {
      if (old === now) continue;
      const n = text.split(old).length - 1;
      if (n === 0) throw new Error(`${t}: ${old} not found in ${files[t]}`);
      text = text.split(old).join(now);
      changed += 1;
    }
    writeFileSync(file, text);
    console.log(`${t}: ${changed} of ${m.size} distinct hashes changed in ${files[t]}`);
  }
} else {
  console.error('usage: dump <out.json> | compare <a.json> <b.json> | rerecord');
  process.exit(2);
}
