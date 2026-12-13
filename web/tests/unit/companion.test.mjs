// #292: the theory beside each station comes from docs/research/scientific-companion-map.json.
// The lookup must cover every station and all 12 lecture scripts, and the generated data must agree with the map.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import katex from 'katex';
import { COMPANION, COMPANION_EXAMPLES } from '../../src/app/stations/companion-data.ts';
import { companionExamples, companionFor, formulaApplies } from '../../src/app/stations/companion-lookup.ts';
import { INTERPRETATION_LABELS } from '../../src/app/stations/interpretation-labels.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
// A copy of docs/research/scientific-companion-map.json; tests/acceptance checks the copy matches the source.
const map = JSON.parse(readFileSync(fileURLToPath(new URL('../fixtures/scientific-companion-map.json', import.meta.url)), 'utf8'));
const catalog = [...readFileSync(root + 'src/app/stations/catalog.ts', 'utf8').matchAll(/id: '([a-z-]+)', name:/g)].map((m) => m[1]);
const lecture = (n) => JSON.parse(readFileSync(root + `src/app/content/lectures/L${String(n).padStart(2, '0')}.json`, 'utf8'));
const norm = (x) => String(x).toLowerCase().replace(/\$|\\[a-z]+|[^a-z0-9]+/g, '');

test('every station of the catalog has a theory companion, and the map describes the same set', () => {
  assert.ok(catalog.length >= 28, 'station ids were read from the catalog');
  for (const id of catalog) assert.ok(companionFor(id), `${id}: no companion`);
  assert.deepEqual(Object.keys(COMPANION).sort(), map.stations.map((s) => s.id).sort());
  assert.equal(companionFor('no-such-station'), undefined);
});

test('the generated companion data agrees with the map, field by field', () => {
  for (const s of map.stations) {
    const c = COMPANION[s.id];
    assert.ok(c, s.id);
    for (const key of ['brief', 'primaryFormula', 'formulaApplicability', 'details', 'assumptions', 'limitations', 'interpretation']) {
      assert.deepEqual(c[key], s[key], `${s.id}.${key} differs from the map: regenerate companion-data.ts`);
    }
    assert.deepEqual(c.formulaWhen, s.formulaWhen, `${s.id}.formulaWhen`);
  }
  assert.equal(COMPANION_EXAMPLES.length, map.workedExamples.length);
});

test('the companion sources are the map sources, each lecture step once; a repeated map link is an exact copy', () => {
  for (const s of map.stations) {
    const first = new Map();
    for (const x of s.sources) {
      const k = `${x.lecture}.${x.step}`;
      if (first.has(k)) assert.deepEqual(x, first.get(k), `${s.id}: L${k} is given twice with different data`);
      else first.set(k, x);
    }
    assert.deepEqual(COMPANION[s.id].sources, [...first.values()].map(({ lecture, step, title, href, relation }) => ({ lecture, step, title, href, relation })),
      `${s.id}: sources differ from the map: regenerate companion-data.ts`);
    assert.ok(COMPANION[s.id].sources.length > 0, `${s.id}: no lecture link`);
  }
});

test('every interpretation key the map uses has a label, in English and Russian, in the component table', () => {
  const used = new Set();
  for (const s of map.stations) Object.keys(s.interpretation ?? {}).forEach((k) => used.add(k));
  for (const c of Object.values(COMPANION)) Object.keys(c.interpretation).forEach((k) => used.add(k));
  assert.ok(used.size > 0, 'the map has interpretation keys');
  for (const k of used) {
    assert.ok(Object.hasOwn(INTERPRETATION_LABELS, k), `interpretation key "${k}" has no label in interpretation-labels.ts`);
    const [en, ru] = INTERPRETATION_LABELS[k];
    assert.ok(en.trim().length > 0 && ru.trim().length > 0, `interpretation key "${k}": empty label`);
  }
});

test('every idea is at most 45 words and every station has a primary formula, assumptions and limits', () => {
  for (const s of map.stations) {
    const c = companionFor(s.id);
    assert.ok(c.brief.trim().split(/\s+/).length <= 45, `${s.id}: the idea is longer than 45 words`);
    assert.ok(c.primaryFormula.length > 0 && c.assumptions.length > 0 && c.limitations.length > 0, s.id);
  }
});

test('every primary formula is valid TeX that KaTeX typesets', () => {
  for (const s of map.stations) {
    assert.doesNotThrow(() => katex.renderToString(companionFor(s.id).primaryFormula, { displayMode: true, throwOnError: true, strict: 'error' }), s.id);
  }
});

test('the 12 lecture scripts resolve, and every lecture link of a companion is a real step with the same title', () => {
  for (let n = 1; n <= 12; n++) assert.ok(existsSync(root + `src/app/content/lectures/L${String(n).padStart(2, '0')}.json`), `L${n}`);
  let links = 0;
  for (const c of Object.values(COMPANION)) {
    for (const src of c.sources) {
      links++;
      assert.equal(src.href, `#lecture/${src.lecture}/${src.step}`, `${c.id}: href`);
      const step = lecture(src.lecture).steps[src.step - 1];
      assert.ok(step, `${c.id}: L${src.lecture}.${src.step} does not exist`);
      assert.equal(norm(step.title), norm(src.title), `${c.id}: L${src.lecture}.${src.step} is another step`);
    }
  }
  assert.ok(links >= 20, 'the companions link to the lectures');
});

test('a companion links each lecture step at most once', () => {
  for (const [id, c] of Object.entries(COMPANION)) {
    const keys = c.sources.map((src) => `${src.lecture}.${src.step}`);
    assert.deepEqual([...new Set(keys)], keys, `${id}: duplicate lecture link`);
  }
});

test('a formula qualifies only for its view: an OR of conditions, a hidden key does not constrain it', () => {
  assert.equal(formulaApplies(undefined, { view: 0 }), true);
  assert.equal(formulaApplies(companionFor('urn').formulaWhen, { view: 2 }), true);
  assert.equal(formulaApplies(companionFor('urn').formulaWhen, { view: 1 }), false);
  const clt = companionFor('clt').formulaWhen;
  assert.equal(formulaApplies(clt, { view: 0 }), true);
  assert.equal(formulaApplies(clt, { view: 2 }), false);
  assert.equal(formulaApplies({ view: [2], hidden: [9] }, { view: 2 }), true, 'a key the mode does not have is ignored');
});

test('a formula condition names a parameter the web kernel of the station has, with values it can take', async () => {
  const kernelOf = Object.fromEntries([...readFileSync(root + 'src/app/stations/catalog.ts', 'utf8').matchAll(/id: '([a-z-]+)', name:[^\n]*?kernel: '([a-z-]+)'/g)].map((m) => [m[1], m[2]]));
  let checked = 0;
  for (const [id, c] of Object.entries(COMPANION)) {
    if (!c.formulaWhen) continue;
    assert.ok(kernelOf[id], `${id}: a formula condition on a station without a kernel`);
    const k = await import(new URL(`../../src/app/kernels/${kernelOf[id]}/kernel.mjs`, import.meta.url));
    const params = k.stations?.[id]?.params ?? k.meta.params;
    for (const cond of [c.formulaWhen].flat()) {
      for (const [key, values] of Object.entries(cond)) {
        const p = params.find((x) => x.key === key);
        assert.ok(p, `${id}: the formula condition names "${key}", which the kernel does not declare`);
        for (const v of values) assert.ok(v >= p.min && v <= p.max, `${id}: ${key}=${v} is outside ${p.min}..${p.max}`);
        checked++;
      }
    }
  }
  assert.ok(checked >= 9, 'the formula conditions were checked');
});

test('fixed-input worked examples are attached to the stations they name', () => {
  assert.ok(companionExamples('combinatorics').some((e) => e.id === 'choose-four-two'));
  assert.deepEqual(companionExamples('no-such-station'), []);
});

test('every companion sentence has a Russian translation; symbols stay typeset, not English words', () => {
  const ru = JSON.parse(readFileSync(root + 'src/app/content/i18n/ru/companion.json', 'utf8'));
  const sentences = new Set();
  for (const c of Object.values(COMPANION)) {
    sentences.add(c.brief).add(c.formulaApplicability).add(c.details);
    c.assumptions.forEach((s) => sentences.add(s));
    c.limitations.forEach((s) => sentences.add(s));
    Object.values(c.interpretation).forEach((s) => sentences.add(s));
    if (c.provenanceCaveat) sentences.add(c.provenanceCaveat);
  }
  COMPANION_EXAMPLES.forEach((e) => sentences.add(e.method));
  for (const s of sentences) {
    assert.ok(typeof ru[s] === 'string' && ru[s].length > 0, `no Russian text for: ${s.slice(0, 60)}`);
    assert.equal(ru[s].replace(/\$[^$]*\$/g, '').match(/[A-Za-z]{3,}/), null, `Latin word outside math: ${ru[s]}`);
  }
});

test('the lecture titles the companion links show have their Russian text', () => {
  for (const c of Object.values(COMPANION)) {
    for (const src of c.sources) {
      const dict = JSON.parse(readFileSync(root + `src/app/content/i18n/ru/lectures/L${String(src.lecture).padStart(2, '0')}.json`, 'utf8'));
      assert.ok(dict[src.title], `${c.id}: no Russian title for L${src.lecture}.${src.step} "${src.title}"`);
    }
  }
});
