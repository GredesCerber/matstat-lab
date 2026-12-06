// #407: lectures 2 and 3 (step-player lectures) may carry a live figure per step; the figure must be a real one.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FIGURES } from '../../src/app/lectures/figures/specs.mjs';
import { validateLecture } from '../../src/app/lectures/script.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => JSON.parse(readFileSync(root + p, 'utf8'));
const stations = [...readFileSync(root + 'src/app/stations/catalog.ts', 'utf8').matchAll(/id: '([a-z-]+)', name:/g)].map((m) => m[1]);
const known = { stations, figures: FIGURES };

test('lectures 2 and 3 are step lectures without a story, and every figure they carry is a known figure and beat', () => {
  for (const n of ['02', '03']) {
    const script = read(`src/app/content/lectures/L${n}.json`);
    assert.ok(!script.story, `L${n} stays a step lecture`);
    assert.deepEqual(validateLecture(script, known), [], `L${n} is valid`);
    for (const s of script.steps) {
      if (!s.illustration) continue;
      assert.ok(FIGURES[s.illustration.id], `L${n}: figure ${s.illustration.id}`);
      assert.ok(FIGURES[s.illustration.id].beats.includes(s.illustration.beat), `L${n}: beat ${s.illustration.beat}`);
    }
  }
});

test('lecture 3 step 6 (local de Moivre-Laplace) shows the Gauss curve figure', () => {
  const step = read('src/app/content/lectures/L03.json').steps[5];
  assert.equal(step.title, 'Local de Moivre–Laplace theorem');
  assert.equal(step.illustration.id, 'clt-factory');
  assert.equal(step.illustration.beat, 'normal');
  assert.equal(step.figure, undefined, 'a step lecture has no story figure');
});

test('an illustration on a step lecture is checked like a figure; story-only fields still need a story', () => {
  const ok = { lecture: 3, title: 'T', steps: [{ title: 'S', idea: 'I', illustration: { id: 'clt-factory', beat: 'normal', params: { n: 100 } } }] };
  assert.deepEqual(validateLecture(ok, known), []);
  const withIll = (illustration) => validateLecture({ ...ok, steps: [{ title: 'S', idea: 'I', illustration }] }, known);
  assert.ok(withIll({ id: 'nope', beat: 'normal' }).length, 'unknown figure');
  assert.ok(withIll({ id: 'clt-factory', beat: 'nope' }).length, 'unknown beat');
  assert.ok(withIll({ id: 'clt-factory', beat: 'normal', params: { n: 1000 } }).length, 'param out of range');
  assert.ok(withIll({ id: 'clt-factory', beat: 'normal', params: { zz: 1 } }).length, 'unknown param');
  assert.ok(validateLecture({ ...ok, steps: [{ title: 'S', idea: 'I', figure: { id: 'clt-factory', beat: 'normal' } }] }, known).length, 'figure still needs a story');
  assert.ok(validateLecture({ ...ok, steps: [{ title: 'S', idea: 'I', whatIf: [{ label: 'x', params: { n: 2 } }] }] }, known).length, 'whatIf needs story');
});
