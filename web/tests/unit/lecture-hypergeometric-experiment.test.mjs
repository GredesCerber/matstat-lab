// #392: lecture 1, step 12 (hypergeometric law): the experiment button opens the urn with the worked example's values,
// its readout gives the example's answer, and its labels and notes (en and ru) name the same numbers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run } from '../../src/app/kernels/lecture-combinatorics/kernel.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => JSON.parse(readFileSync(root + p, 'utf8'));
const script = read('src/app/content/lectures/L01.json');
const ru = read('src/app/content/i18n/ru/lectures/L01.json');
const step = script.steps[11];
const exp = step.experiment;

// The worked example states its urn: "By the condition $n = 12$, $k = 5$, $r = 3$, $s = 3$."
const given = Object.fromEntries([...step.example.matchAll(/\$([nkrs]) = (\d+)\$/g)].map((m) => [m[1], Number(m[2])]));

test('step 12 is the hypergeometric step and its experiment opens the Urn station', () => {
  assert.equal(step.title, 'Hypergeometric distribution');
  assert.equal(exp.station, 'urn');
  assert.equal(exp.params.view, 2, 'the hypergeometric view of the urn');
});

test('the experiment opens the urn with the same N, K and r as the worked example', () => {
  assert.deepEqual(
    { N: given.n, K: given.k, r: given.r, s: given.s },
    { N: exp.params.N, K: exp.params.K, r: exp.params.r, s: exp.params.s },
  );
});

test('the experiment readout for the highlighted outcome equals the example answer, 1/22', () => {
  assert.match(step.example, /Answer: \$1\/22\$/);
  const result = run({ ...exp.params }, { seed: exp.seed });
  const ps = result.readouts.find((r) => r.key === 'ps');
  assert.equal(ps.exact, '1/22');
  assert.ok(Math.abs(ps.theory - 1 / 22) < 1e-6, `theory ${ps.theory}`);
  assert.ok(Math.abs(ps.theory - 0.045) < 1e-3, 'the example rounds it to 0.045');
  assert.equal(result.readouts.find((r) => r.key === 'sum').theory, '1');
});

test('the English label names the example numbers', () => {
  const n = given.n, r = given.r, k = given.k;
  assert.equal(exp.label, `Draw ${r} balls from an urn of ${n}, ${k} of them red`);
});

test('the Russian label is updated to the same numbers', () => {
  const label = ru[exp.label];
  assert.ok(label, 'ru translation of the label exists');
  assert.deepEqual(label.match(/\d+/g), [String(given.r), String(given.n), String(given.k)]);
  assert.match(label, /^Вынимайте 3 шара/);
  assert.match(label, /урны с 12 шарами/);
});

test('the step notes (seed and frequency) are recomputed for the new parameters', () => {
  const observed = run({ ...exp.params }, { seed: exp.seed }).readouts.find((r) => r.key === 'ps').observed;
  assert.equal(observed.toFixed(4), '0.0435', 'the seeded frequency of the highlighted outcome');
  assert.match(step.notes, /seed 8, 4000 draws, \$n = 12\$, \$k = 5\$, \$r = 3\$\)/);
  assert.match(step.notes, /exact \$P\(A_3\) = 1\/22 = 0\.0455\$, frequency 0\.0435\./);
  assert.match(ru[step.notes], /зерно 8, 4000 извлечений, \$n = 12\$, \$k = 5\$, \$r = 3\$\)/);
  assert.match(ru[step.notes], /точно \$P\(A_3\) = 1\/22 = 0\{,\}0455\$, частота \$0\{,\}0435\$/);
  assert.doesNotMatch(step.notes, /n = 10|k = 4|r = 4|A_2|3\/7|0\.4348/, 'no old numbers in the English notes');
  assert.doesNotMatch(ru[step.notes], /n = 10|k = 4|r = 4|3\/7|0,4348/, 'no old numbers in the Russian notes');
});
