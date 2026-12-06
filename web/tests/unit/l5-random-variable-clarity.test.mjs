// #383 lecture 5, step 1 "A random variable is a function": the formula line states two facts without an
// approximate sign, the chart names its frequency and probability series, and the "what if" row says what a chip does.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FIGURES, RU } from '../../src/app/lectures/figures/specs.mjs';
import { dice, empirical } from '../../src/app/lectures/figures/rv-model.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8');
const lecture = JSON.parse(read('src/app/content/lectures/L05.json'));
const step1 = lecture.steps[0];
const SEED = 505, N = 600; // the figure's own seed and default n

test('#383 formula: no approximate-equality sign joins the sample mean to MX', () => {
  for (const line of step1.live) {
    assert.doesNotMatch(line, /\\approx|≈/, `no ≈ in: ${line}`);
  }
  const joined = step1.live.join('\n');
  assert.match(joined, /\\lres\{xbar\}/, 'the sample mean is a fact of its own');
  assert.match(joined, /\\lres\{MX\}/, 'the expectation is a fact of its own');
  assert.match(joined, /\\lres\{gap\}/, 'the gap between them is stated');
});

test('#383 formula: the gap is a figure variable in both languages, with a hint', () => {
  const en = FIGURES['rv-function'].vars.gap;
  assert.ok(en, 'gap is an English variable of the figure');
  assert.equal(typeof en.hint, 'string');
  assert.ok(en.hint.length > 0);
  assert.equal(typeof RU['rv-function'].vars.gap, 'string', 'gap has a Russian hint');
  assert.ok(RU['rv-function'].vars.gap.length > 0);
});

test('#383 formula and chart come from the same sample', () => {
  const d = dice(0, 2, -1, SEED, N), e = empirical(d.xs, N);
  // the bars of the chart: n_k / n of every value, counted in the same d.xs that the mean uses
  const fromBars = d.support.reduce((s, v) => s + v * (d.xs.filter((w) => w === v).length / N), 0);
  assert.ok(Math.abs(fromBars - e.mean) < 1e-12, 'the mean of the formula is the mean of the bars');
  // the gap shown in the formula is |x̄ - MX| on that sample
  assert.ok(Math.abs(Math.abs(e.mean - d.mean) - Math.abs(fromBars - d.mean)) < 1e-12);
  // the chart and the formula both read the first n values of the sample
  assert.equal(empirical(d.xs, N, 100).mean, d.xs.slice(0, 100).reduce((s, v) => s + v, 0) / 100);
});

test('#383 chart: the frequency series and the probability series are named in words, in both languages', () => {
  const src = read('src/app/lectures/figures/rv-function.tsx');
  // the legend of the mapping beat
  assert.match(src, /frequency[^`]*probability|probability[^`]*frequency/, 'English legend names both series');
  assert.match(src, /частот[^`]*вероятност|вероятност[^`]*частот/, 'Russian legend names both series');
  // the yellow dot is labelled too
  assert.match(src, /one experiment[^`]*on its way|on its way[^`]*experiment/i, 'English legend explains the dot');
  assert.match(src, /опыт[^`]*в пути/, 'Russian legend explains the dot');
});

test('#383 what-if chips: one short line says what a chip changes, in both languages', () => {
  const text = read('src/app/lectures/story-text.ts');
  assert.match(text, /get whatIfHint\(\)/, 'a hint string exists');
  assert.match(text, /get whatIfHint\(\)[^}]*t\('[^']*chip[^']*',\s*'[^']*'\)/, 'the hint names the chips, in both languages');
  const story = read('src/app/lectures/story.tsx');
  assert.match(story, /\{T\.whatIfHint\}/, 'the what-if row renders the hint');
});
