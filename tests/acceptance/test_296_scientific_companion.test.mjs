import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const sourceRoot = 'spikes/visual-foundation/'; // station catalogue and kernels stay in the frozen spike
const lectureRoot = 'web/src/app/content/lectures/'; // lecture scripts live only in web/ (#451)
const read = path => readFileSync(new URL(path, root), 'utf8');
const fixture = () => JSON.parse(read('docs/research/scientific-companion-map.json'));
const scripts = Array.from({ length: 12 }, (_, i) => JSON.parse(read(`${lectureRoot}L${String(i + 1).padStart(2, '0')}.json`)));
const catalogue = read(`${sourceRoot}src/stations/catalog.ts`).split('export const stations: readonly Station[] = [')[1]?.split('\n];')[0];
assert.ok(catalogue, 'station catalogue boundary must be recognized');
const stations = [...catalogue.matchAll(/\{ kind: '(\w+)', id: '([^']+)'[^\n]*?(?:kernel: '([^']+)'|module: '([^']+)')/g)]
  .map(m => ({ kind: m[1], id: m[2], kernel: m[3], module: m[4] }));
// Lab stations exist only in the web catalogue (#258 convergence-lab); the map describes them too (#292),
// and their parameters are the keys of the lab's own model, labParams() in its numerical source.
const webCatalogue = read('web/src/app/stations/catalog.ts');
for (const m of webCatalogue.matchAll(/\{ kind: 'lab', id: '([^']+)'/g)) if (!stations.some(s => s.id === m[1])) stations.push({ kind: 'lab', id: m[1] });
const words = text => text.trim().split(/\s+/).length;
const sorted = xs => [...xs].sort();
const hash = text => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
function stationHref(e) {
  const pairs = [...(e.seed == null ? [] : [['seed', e.seed]]), ...Object.entries(e.params ?? {})];
  return `#station/${e.station}${pairs.length ? '?' + pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&') : ''}`;
}
function checkCoverage(data) {
  assert.equal(data.schema, 'statum-scientific-companion/v1');
  assert.match(data.provenance.sourceCommit, /^[a-f0-9]{40}$/);
  assert.equal(data.provenance.catalogueSha256, hash(read(`${sourceRoot}src/stations/catalog.ts`)));
  assert.equal(new Set(data.stations.map(s => s.id)).size, data.stations.length);
  assert.deepEqual(sorted(data.stations.map(s => s.id)), sorted(stations.map(s => s.id)), 'cover every real catalogue station, including hidden entries');
  assert.deepEqual(data.lectures.map(l => l.lecture), Array.from({ length: 12 }, (_, i) => i + 1));
  for (const l of data.lectures) {
    const original = scripts[l.lecture - 1];
    assert.equal(l.title, original.title);
    assert.equal(l.sha256, hash(read(`${lectureRoot}L${String(l.lecture).padStart(2, '0')}.json`)));
    assert.equal(l.steps.length, original.steps.length);
    for (const [index, step] of l.steps.entries()) {
      assert.equal(step.step, index + 1);
      assert.equal(step.title, original.steps[index].title);
      assert.equal(step.href, `#lecture/${l.lecture}/${index + 1}`);
      if (original.steps[index].experiment) {
        assert.deepEqual(step.experiment, original.steps[index].experiment, 'preserve existing seeds and params, including legacy aliases');
        assert.equal(step.stationHref, stationHref(original.steps[index].experiment));
      } else assert.equal(step.experiment, undefined);
    }
  }
  for (const s of data.stations) {
    assert.equal(s.href, `#station/${s.id}`);
    assert.ok(['curricular', 'extra', 'technical'].includes(s.scope));
    assert.ok(s.sources.length, s.id + ': source anchor is required');
    for (const ref of s.sources) {
      const step = scripts[ref.lecture - 1]?.steps[ref.step - 1];
      assert.ok(step, s.id + ': source lecture/step exists');
      assert.equal(ref.title, step.title);
      assert.equal(ref.href, `#lecture/${ref.lecture}/${ref.step}`);
      assert.ok(['experiment', 'context', 'prerequisite'].includes(ref.relation));
      if (ref.relation === 'experiment') assert.equal(step.experiment?.station, s.id, 'never invent a direct station link');
      else assert.ok(ref.reason?.length >= 25, s.id + ': contextual source needs an honest explanation');
    }
    if (s.sources.every(r => r.relation === 'prerequisite') || s.scope !== 'curricular') assert.ok(s.provenanceCaveat?.length >= 40, s.id + ': disclose missing topical/extra source');
  }
}
async function checkContent(data) {
  assert.equal(data.readingContract.gating, false);
  assert.equal(data.readingContract.language, 'en');
  for (const s of data.stations) {
    assert.ok(s.brief.length > 20 && words(s.brief) <= 45, s.id + ': concise first layer');
    assert.ok(s.primaryFormula.length > 5);
    let braces = 0;
    for (const c of s.primaryFormula) { if (c === '{') braces++; if (c === '}') braces--; assert.ok(braces >= 0, s.id + ': formula braces'); }
    assert.equal(braces, 0);
    assert.ok(s.details.length >= 40, s.id + ': separate optional depth');
    assert.ok(s.assumptions.length >= 2 && s.limitations.length >= 1);
    assert.ok(s.interpretation.singleRun.length >= 30 && s.interpretation.repeatedSampling.length >= 30);
    const keys = [...s.parameters.numeric, ...s.parameters.text].map(p => p.key);
    assert.equal(keys.length, new Set(keys).size);
    for (const p of [...s.parameters.numeric, ...s.parameters.text]) assert.ok(p.label.length);
    const catalogueEntry = stations.find(c => c.id === s.id);
    if (catalogueEntry.kernel) {
      const k = await import(new URL(`spikes/${catalogueEntry.kernel}/kernel.mjs`, root));
      const declaration = k.stations?.[s.id];
      assert.deepEqual(sorted(keys), sorted([...(declaration?.params ?? k.meta.params).map(p => p.key), ...(declaration?.texts ?? []).map(p => p.key)]), s.id + ': actual parameter names');
    } else if (catalogueEntry.kind === 'lab') {
      assert.match(s.numericalSource, /^web\/src\/app\/stations\/[a-z-]+-math\.mjs$/, s.id + ': a lab names its model module');
      const lab = await import(new URL(s.numericalSource, root));
      assert.deepEqual(sorted(keys), sorted(Object.keys(lab.labParams())), s.id + ': actual parameter names');
    } else assert.deepEqual(sorted(keys), ['dist', 'n', 'scale']);
  }
}
const choose = (n, k) => { let out = 1; for (let j = 1; j <= k; j++) out = out * (n - j + 1) / j; return out; };
const average = xs => xs.reduce((s, x) => s + x, 0) / xs.length;
const variance = (xs, d) => { const m = average(xs); return xs.reduce((s, x) => s + (x - m) ** 2, 0) / d; };
function independent(e) {
  const p = e.inputs;
  switch (e.kind) {
    case 'combinations': return { value: choose(p.n, p.k) };
    case 'hypergeometric': return { probability: choose(p.K, p.s) * choose(p.N - p.K, p.r - p.s) / choose(p.N, p.r) };
    case 'dice-union': { let favorable = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b >= p.minimumSum || a === p.firstDie) favorable++; return { favorable, total: 36, probability: favorable / 36 }; }
    case 'conditional': return { probability: p.joint / p.given };
    case 'bayes': { const weights = p.priors.map((q, i) => q * p.likelihoods[i]), evidence = weights.reduce((a, b) => a + b, 0); return { evidence, posterior: weights.map(w => w / evidence) }; }
    case 'binomial': return { probability: choose(p.n, p.k) * p.p ** p.k * (1 - p.p) ** (p.n - p.k) };
    case 'frequency-se': return { mean: p.p, standardError: Math.sqrt(p.p * (1 - p.p) / p.n) };
    case 'uniform': return { mean: (p.a + p.b) / 2, variance: (p.b - p.a) ** 2 / 12 };
    case 'ecdf': return { probability: p.sample.filter(x => x <= p.x).length / p.sample.length };
    case 'variance': return { mean: average(p.sample), varianceN: variance(p.sample, p.sample.length), varianceNminus1: variance(p.sample, p.sample.length - 1) };
    case 'covariance': { const mx = average(p.x), my = average(p.y); return { covariance: average(p.x.map((x, i) => (x - mx) * (p.y[i] - my))) }; }
    case 'square-transform': return { probability: Math.sqrt(p.y) };
    case 'clt-scale': return { z: (p.sum - p.n * p.mean) / Math.sqrt(p.n * p.variance) };
    case 'chebyshev': return { bound: Math.min(1, p.variance / (p.n * p.epsilon ** 2)) };
    case 'convolution': return { density: 23 / 48 }; // Exact independently hand-derived m=4, x=3/2 volume.
    case 'characteristic-bernoulli': return { real: 1 - p.p + p.p * Math.cos(p.t), imaginary: p.p * Math.sin(p.t) };
    case 'estimator-risk': { const c = (p.n - 1) / p.n, v = 2 * p.sigma2 ** 2 / (p.n - 1); return { expectedN: c * p.sigma2, expectedNminus1: p.sigma2, biasN: -p.sigma2 / p.n, mseN: c * c * v + (p.sigma2 / p.n) ** 2, mseNminus1: v }; }
    case 'student-df2': { assert.equal(p.sample.length, 3); const q = p.gamma * Math.sqrt(2 / (1 - p.gamma ** 2)), m = average(p.sample), half = q * Math.sqrt(variance(p.sample, 2) / 3); return { lower: m - half, upper: m + half, critical: q }; }
    case 'known-sigma-z': return { z: (p.sampleMean - p.nullMean) / (p.sigma / Math.sqrt(p.n)) };
    case 'ks-uniform': { const xs = [...p.sample].sort((a, b) => a - b); return { d: Math.max(...xs.flatMap((x, i) => [(i + 1) / xs.length - x, x - i / xs.length])) }; }
    case 'homogeneity': { const pooled = (p.m1 + p.m2) / (p.n1 + p.n2); return { z: (p.m1 / p.n1 - p.m2 / p.n2) / Math.sqrt(pooled * (1 - pooled) * (1 / p.n1 + 1 / p.n2)) }; }
    case 'runs': return { runs: 1 + p.signs.slice(1).filter((x, i) => x !== p.signs[i]).length };
    default: assert.fail('no independent oracle for ' + e.kind);
  }
}
function close(actual, expected, tolerance = 1e-12, path = '') {
  if (typeof expected === 'number') {
    assert.ok(Number.isFinite(actual));
    assert.ok(Math.abs(actual - expected) <= tolerance + tolerance * Math.abs(expected), `${path}: ${actual} != ${expected}`);
  } else if (Array.isArray(expected)) { assert.equal(actual.length, expected.length); expected.forEach((x, i) => close(actual[i], x, tolerance, path + '/' + i)); }
  else for (const [key, value] of Object.entries(expected)) close(actual[key], value, tolerance, path + '/' + key);
}
function checkExamples(data) {
  assert.ok(data.workedExamples.length >= 20);
  assert.deepEqual(sorted(new Set(data.workedExamples.map(e => e.family))), ['limits', 'probability', 'statistics', 'variables']);
  for (const e of data.workedExamples) {
    assert.ok(e.id && e.inputs && e.method && e.stations.length);
    assert.equal(e.seed, null, 'these examples are analytic fixed inputs, not invented simulated outputs');
    assert.ok(e.seedReason.length >= 20);
    for (const id of e.stations) assert.ok(stations.some(s => s.id === id));
    if (e.kind === 'convolution') assert.deepEqual(e.inputs, { m: 4, x: 1.5 });
    close(independent(e), e.expected, e.tolerance, e.id);
  }
}

test('#296: all stations and all 12 scripts retain truthful source steps and exact deep links', () => checkCoverage(fixture()));
test('#296: source digests ignore checkout line endings while retaining text changes', () => {
  assert.equal(hash('source\r\ntext\r\n'), hash('source\ntext\n'));
  assert.notEqual(hash('source\r\ntext\r\n'), hash('source\nchanged\n'));
  assert.equal(fixture().provenance.hashEncoding, 'UTF-8 text normalized to LF');
});
test('#296: short and optional layers, formulas, assumptions and actual parameter names', async () => checkContent(fixture()));
test('#296: every worked example has fixed inputs and an independent numerical check', () => checkExamples(fixture()));
test('#296: selected worked references also match existing numerical kernel boundaries', async () => {
  const data = fixture();
  for (const e of data.workedExamples) for (const check of e.kernelChecks ?? []) {
    assert.match(check.kernel, /^[a-z0-9-]+$/);
    const k = await import(new URL(`spikes/${check.kernel}/kernel.mjs`, root));
    const actual = k[check.export](...check.args);
    const pick = (value, path) => path ? path.split('.').reduce((v, key) => v[key], value) : value;
    close(pick(actual, check.actualPath), pick(e.expected, check.expectedPath), e.tolerance, e.id);
  }
});
test('#296: negative controls reject coverage loss, fabricated source links and changed scientific values', async () => {
  const original = fixture();
  const missing = structuredClone(original); missing.stations.pop(); assert.throws(() => checkCoverage(missing));
  const fake = structuredClone(original); fake.stations[0].sources[0].step = 999; assert.throws(() => checkCoverage(fake));
  const changed = structuredClone(original); changed.workedExamples[0].expected.value += 1; assert.throws(() => checkExamples(changed));
  const unknown = structuredClone(original); unknown.stations[0].parameters.numeric.push({ key: 'not-a-real-param', label: 'Fake' }); await assert.rejects(() => checkContent(unknown));
});
