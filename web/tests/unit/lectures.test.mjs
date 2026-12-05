// #50: every lecture script and the scientist roster follow the documented format.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import katex from 'katex';
import { splitMath } from '../../src/app/math-text.mjs';
import { archiveCode, PORTRAIT_KINDS, validateLecture, validateRoster } from '../../src/app/lectures/script.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => JSON.parse(readFileSync(root + p, 'utf8'));
const roster = read('src/app/content/lectures/scientists.json');
const slugs = roster.scientists.map((s) => s.slug);
const stations = [...readFileSync(root + 'src/app/stations/catalog.ts', 'utf8').matchAll(/id: '([a-z-]+)', name:/g)].map((m) => m[1]);
const files = readdirSync(root + 'src/app/content/lectures').filter((f) => /^L\d\d\.json$/.test(f)).sort();

test('there is one script per lecture, L01 to L12', () => {
  assert.deepEqual(files, Array.from({ length: 12 }, (_, i) => `L${String(i + 1).padStart(2, '0')}.json`));
});

test('every script is valid and references known stations and scientists', () => {
  assert.ok(stations.includes('urn') && stations.includes('distribution'), 'station ids were read from the catalog');
  for (const f of files) {
    const script = read('src/app/content/lectures/' + f);
    assert.deepEqual(validateLecture(script, { stations, scientists: slugs }), [], f);
    assert.equal(`L${String(script.lecture).padStart(2, '0')}.json`, f, `${f}: lecture number matches the file name`);
  }
});

test('every formula line and every $…$ in the text is valid TeX that KaTeX typesets', () => {
  let formulas = 0;
  for (const f of files) {
    const script = read('src/app/content/lectures/' + f);
    const check = (tex, where) => {
      formulas++;
      assert.doesNotThrow(() => katex.renderToString(tex, { throwOnError: true, strict: 'error', displayMode: true }), `${f} ${where}: ${tex}`);
      assert.doesNotMatch(tex, /[ₙᵢᵏⁿ₀₁₂²√Σ∫]/u, `${f} ${where}: write TeX (x_i, x^2, \\sqrt, \\sum), not Unicode look-alikes`);
    };
    script.steps.forEach((s, i) => {
      for (const line of s.formula ?? []) check(line, `step ${i + 1} formula`);
      for (const key of ['title', 'idea', 'example', 'notes'])
        for (const part of splitMath(s[key] ?? '')) if (part.math) check(part.value, `step ${i + 1} ${key}`);
    });
  }
  assert.ok(formulas >= 44, 'the lectures carry their formulas');
});

test('the validator reports broken scripts', () => {
  const ok = { lecture: 3, title: 'T', steps: [{ title: 'S', idea: 'I' }] };
  assert.deepEqual(validateLecture(ok), []);
  assert.ok(validateLecture({ ...ok, lecture: 13 }).length);
  assert.ok(validateLecture({ ...ok, steps: [] }).length);
  assert.ok(validateLecture({ ...ok, steps: [{ title: 'S' }] }).length);
  const exp = (experiment) => validateLecture({ ...ok, steps: [{ title: 'S', idea: 'I', experiment }] }, { stations });
  assert.deepEqual(exp({ station: 'urn', seed: 7, params: { n: 5 } }), []);
  assert.ok(exp({ station: 'nowhere' }).length, 'unknown station');
  assert.ok(exp({ station: 'urn', seed: -1 }).length, 'negative seed');
  assert.ok(exp({ station: 'urn', seed: 4294967296 }).length, 'seed out of range');
  assert.ok(exp({ station: 'urn', params: { n: 'five' } }).length, 'text parameter');
  assert.ok(exp({ station: 'urn', params: { lecture: 1 } }).length, 'reserved parameter');
  assert.ok(validateLecture({ ...ok, steps: [{ title: 'S', idea: 'I', scientists: ['nobody'] }] }, { scientists: slugs }).length);
});

test('the roster lists every scientist the lectures name, with name, years, lectures and contribution', () => {
  assert.deepEqual(validateRoster(roster), []);
  for (const f of files) {
    const script = read('src/app/content/lectures/' + f);
    const named = new Set([...(script.scientists ?? []), ...script.steps.flatMap((s) => s.scientists ?? [])]);
    for (const slug of named) {
      const entry = roster.scientists.find((s) => s.slug === slug);
      assert.ok(entry, `${f}: ${slug} is in the roster`);
      assert.ok(entry.lectures.includes(script.lecture), `${slug} lists lecture ${script.lecture}`);
    }
  }
});

// Scientific Archive portraits: real historical images replace the ASCII slots (#98).
test('every portrait in the roster has its print and dithered twin; no ASCII slot files are left', () => {
  const dir = root + 'public/portraits/';
  const withPortrait = roster.scientists.filter((s) => s.portrait);
  for (const s of withPortrait) {
    assert.ok(existsSync(dir + s.portrait.file), `${s.slug}: ${s.portrait.file}`);
    assert.ok(existsSync(dir + s.portrait.file.replace(/\.webp$/, '.dither.png')), `${s.slug}: dithered twin`);
    const webp = readFileSync(dir + s.portrait.file);
    assert.equal(webp.subarray(8, 12).toString(), 'WEBP', `${s.slug} is a WebP file`);
    assert.ok(webp.length < 120_000, `${s.slug} is light enough for a weak laptop (${webp.length} bytes)`);
  }
  // Khinchin and Lindeberg have no free image in open archives yet. The eight slots added by the teacher-style rewrite (#343)
  // are text-only until their archive portraits are sourced (owner's decision, 2026-12-05).
  assert.deepEqual(roster.scientists.filter((s) => !s.portrait).map((s) => s.slug).sort(),
    ['cardano', 'galton', 'gnedenko', 'kerrich', 'khinchin', 'lindeberg', 'neyman', 'quetelet', 'smirnov', 'venn']);
  assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith('.txt')), []);
  const readme = readFileSync(dir + 'README.md', 'utf8');
  assert.match(readme, /source/i);
  assert.match(readme, /licen[cs]e/i);
});

test('portrait records name a known kind, a free licence, the author an attribution licence needs, and the source page', () => {
  const ok = { slug: 'x', name: 'X', years: '1–2', lectures: [1], contribution: 'c' };
  const portrait = { file: 'x.webp', kind: 'painting', author: 'Jane Doe', date: '', license: 'Public domain', source: 'https://commons.wikimedia.org/wiki/File:X.jpg' };
  assert.deepEqual(validateRoster({ scientists: [{ ...ok, portrait }] }), []);
  const bad = (p) => validateRoster({ scientists: [{ ...ok, portrait: { ...portrait, ...p } }] });
  assert.ok(bad({ author: '' }).length, 'public domain still names its author');
  assert.ok(bad({ author: '  ' }).length, 'a blank author is no author');
  assert.ok(bad({ file: 'y.webp' }).length, 'file is named after the slug');
  assert.ok(bad({ kind: 'selfie' }).length, 'unknown kind');
  assert.ok(bad({ license: 'All rights reserved' }).length, 'not a free licence');
  assert.ok(bad({ license: 'CC BY-SA 4.0', author: '' }).length, 'CC BY-SA needs the author');
  assert.deepEqual(bad({ license: 'CC BY-SA 2.0 DE', author: 'Konrad Jacobs' }), []);
  assert.ok(bad({ source: 'commons.wikimedia.org/x' }).length, 'source is an https page');
  for (const s of roster.scientists.filter((s) => s.portrait)) assert.ok(s.portrait.kind in PORTRAIT_KINDS, s.slug);
});

test('the catalogue code carries the roster number and the year of the image', () => {
  assert.equal(archiveCode(0, '1686'), 'SL·A 01 / 1686');
  assert.equal(archiveCode(9, 'c. 1840'), 'SL·A 10 / 1840');
  assert.equal(archiveCode(1, '17th c.'), 'SL·A 02 / 17··');
  assert.equal(archiveCode(25, ''), 'SL·A 26 / ····');
});
