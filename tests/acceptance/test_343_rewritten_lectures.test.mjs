// #343: the web app serves the 12 lectures rewritten in the teacher's style (#327), with the course's
// conventions F(x) = P(X < x) and Φ = the Laplace function from 0, and every lecture text has its Russian entry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const web = join(repo, 'web');
const content = join(web, 'src/app/content');
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const ids = Array.from({ length: 12 }, (_, i) => `L${String(i + 1).padStart(2, '0')}`);
const lecture = (id) => json(join(content, 'lectures', `${id}.json`));
const ru = (id) => json(join(content, 'i18n/ru/lectures', `${id}.json`));

// Step counts of the rewrite merged in #327.
const STEPS = { L01: 21, L02: 8, L03: 12, L04: 6, L05: 5, L06: 14, L07: 6, L08: 9, L09: 7, L10: 9, L11: 8, L12: 8 };

/** Every translatable string of a lecture (the keys the Russian dictionary must hold). */
function strings(node, out = []) {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach((n) => strings(n, out));
  else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) {
    if (['formula', 'live', 'figure', 'experiment', 'station', 'status', 'portals', 'lecture', 'scientists', 'slug', 'id'].includes(k)) continue;
    strings(v, out);
  }
  return out;
}

test('AC1: web/ serves all 12 rewritten lectures with the steps of the teacher-style rewrite', () => {
  for (const id of ids) {
    const l = lecture(id);
    assert.equal(l.steps.length, STEPS[id], `${id}: ${l.steps.length} steps, the rewrite has ${STEPS[id]}`);
  }
  // Teacher style: worked examples are written as "Example. … Solution. … Answer: …".
  const worked = ids.filter((id) => JSON.stringify(lecture(id)).includes('Solution.'));
  assert.ok(worked.length >= 8, `worked examples in the teacher's form in only ${worked.length} lectures`);
});

test('AC2: F(x) = P(X < x) everywhere in the web app: lectures, figure model and outcome station', async () => {
  const l5 = JSON.stringify(lecture('L05'));
  assert.match(l5, /F\(x\) = P\(X < x\)/, 'L05 defines F(x) = P(X < x)');
  const rv = await import(pathToFileURL(join(web, 'src/app/lectures/figures/rv-model.mjs')).href);
  const law = { support: [1, 2, 3], pmf: [0.2, 0.3, 0.5] };
  assert.equal(rv.diceF(law, 2), 0.2, 'F(2) = P(X < 2) leaves out the jump at 2');
  assert.equal(rv.empirical([1, 2, 2, 3], 2).F, 0.25, 'empirical F_n(2) counts values below 2 only');
  const flight = readFileSync(join(web, 'src/app/stations/outcome-flight.tsx'), 'utf8');
  assert.doesNotMatch(flight, /X ≤ /, 'the outcome station lights the event {X < x}');
});

test('AC3: Φ is the Laplace function from 0 in the normal-law lecture', () => {
  const l8 = JSON.stringify(lecture('L08'));
  assert.match(l8, /\\\\Phi\(x\) = \\\\dfrac\{1\}\{\\\\sqrt\{2\\\\pi\}\} \\\\int_\{0\}\^\{x\}/, 'L08 defines Φ(x) with the integral from 0');
});

test('AC4: every lecture text has its Russian entry, every named scientist is on the roster', () => {
  for (const id of ids) {
    const dict = ru(id);
    const missing = strings(lecture(id)).filter((s) => /[A-Za-z]{3}/.test(s.replace(/\$[^$]*\$/g, '')) && !(s in dict));
    assert.deepEqual(missing.slice(0, 3), [], `${id}: ${missing.length} English texts have no Russian entry`);
  }
  const roster = json(join(content, 'lectures/scientists.json')).scientists.map((s) => s.slug);
  const ruRoster = json(join(content, 'i18n/ru/scientists.json'));
  for (const id of ids) {
    const l = lecture(id);
    const named = [...(l.scientists ?? []), ...l.steps.flatMap((s) => s.scientists ?? [])];
    for (const slug of named) {
      assert.ok(roster.includes(slug), `${id} names ${slug}, who is not in scientists.json`);
      assert.ok(existsSync(join(web, 'public/portraits', `${slug}.txt`)) || existsSync(join(web, 'public/portraits', `${slug}.webp`)) || existsSync(join(web, 'public/portraits', `${slug}.jpg`)), `${slug} has no portrait slot`);
    }
  }
  assert.ok(Object.keys(ruRoster).length > 0, 'the Russian roster exists');
});
