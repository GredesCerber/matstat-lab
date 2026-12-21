// The lab is bilingual (English and Russian). Besides the dictionaries checked in i18n.test.mjs and companion.test.mjs,
// the interface writes most of its text inline as t('English', 'Русский'), and the distribution scenarios have a
// Russian file keyed by scenario id. This test checks that every such key has both languages.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => JSON.parse(readFileSync(join(web, p), 'utf8'));

function sources(dir) {
  const out = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...sources(p));
    else if (/\.(tsx?|mjs)$/.test(f) && !/\.d\.mts$/.test(f)) out.push(p);
  }
  return out;
}

const literal = String.raw`(?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\`(?:[^\`\\]|\\.)*\`)`;
const call = new RegExp(String.raw`\bt\(\s*(${literal})\s*,\s*(${literal})\s*\)`, 'g');
/** The words of a string literal, without `${…}` insertions and `$…$` formulas. */
const words = (s) => s.slice(1, -1).replace(/\$\{[^}]*\}/g, ' ').replace(/\$[^$]*\$/g, ' ');
const CYRILLIC = /[А-Яа-яЁё]/;
/** Names and abbreviations that stay in Latin letters in the Russian lab. */
const LATIN = new Set(['STATUM', 'LAB', 'ASCII', 'CSV', 'JSON', 'PNG', 'SVG', 'Esc', 'Enter', 'Shift', 'Tab', 'Space', 'Home', 'End', 'PageUp', 'PageDown']);

test('every inline t(English, Russian) pair has both languages, each in its own language', () => {
  const bad = [];
  let pairs = 0;
  for (const file of sources(join(web, 'src'))) {
    const where = file.slice(web.length).replace(/\\/g, '/');
    for (const m of readFileSync(file, 'utf8').matchAll(call)) {
      pairs++;
      const [en, ru] = [words(m[1]), words(m[2])];
      if (!en.length !== !ru.length) bad.push(`${where}: one side is empty: ${m[0]}`);
      if (CYRILLIC.test(en)) bad.push(`${where}: Cyrillic in the English text: ${m[0]}`);
      const latin = (ru.match(/[A-Za-z]{3,}/g) ?? []).filter((w) => !LATIN.has(w));
      if (latin.length && !CYRILLIC.test(ru)) bad.push(`${where}: the Russian text is not translated (${latin.join(', ')}): ${m[0]}`);
    }
  }
  assert.ok(pairs > 500, `found only ${pairs} t() pairs: has the helper been renamed?`);
  assert.deepEqual(bad, []);
});

test('every distribution scenario has a Russian title, question, prediction and conclusion, and nothing extra', () => {
  const en = read('src/app/content/scenarios/distribution.json');
  const ru = read('src/app/content/i18n/ru/scenarios/distribution.json');
  const bad = [];
  for (const s of en) {
    const r = ru[s.id];
    if (!r) { bad.push(`${s.id}: no Russian text`); continue; }
    for (const key of ['title', 'question', 'after']) if (s[key] && !CYRILLIC.test(r[key] ?? '')) bad.push(`${s.id}.${key}: no Russian text`);
    if (s.prediction) {
      if (!CYRILLIC.test(r.prediction?.question ?? '')) bad.push(`${s.id}.prediction.question: no Russian text`);
      if (r.prediction?.answers?.length !== s.prediction.answers.length) bad.push(`${s.id}.prediction.answers: ${r.prediction?.answers?.length} in Russian, ${s.prediction.answers.length} in English`);
    }
  }
  for (const id of Object.keys(ru)) if (!en.some((s) => s.id === id)) bad.push(`${id}: Russian text for a scenario that does not exist`);
  assert.deepEqual(bad, []);
});
