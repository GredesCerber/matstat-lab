// #397: lecture 9 reads as a story like lectures 4 to 8: a live figure beside the steps that need one, and the
// step-1 figure shows the unit arrows the step text describes (φ = q + p·e^{it}), the step-5 figure the binomial sums.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FIGURES, figureParams, russianSpec } from '../../src/app/lectures/figures/specs.mjs';
import { arrowsAt, arrowsFrom, bernoulliValues } from '../../src/app/lectures/figures/charfn-model.mjs';
import { liveTexKeys } from '../../src/app/lectures/live-tex.mjs';
import { validateLecture } from '../../src/app/lectures/script.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => JSON.parse(readFileSync(root + p, 'utf8'));
const stations = [...readFileSync(root + 'src/app/stations/catalog.ts', 'utf8').matchAll(/id: '([a-z-]+)', name:/g)].map((m) => m[1]);
const l9 = read('src/app/content/lectures/L09.json');
const lectureSteps = { 9: l9.steps.length };

test('lecture 9 is a story lecture, and its script checks against the figure specs', () => {
  assert.equal(l9.story, true, 'L9 has "story": true, like L4 to L8, L10 to L12');
  assert.deepEqual(validateLecture(l9, { stations, figures: FIGURES, liveKeys: liveTexKeys, lectureSteps }), []);
});

test('the step 1 figure is the unit-arrow figure, and the steps after it keep showing a figure', () => {
  const first = l9.steps[0].figure;
  assert.deepEqual({ id: first.id, beat: first.beat }, { id: 'charfn-arrows', beat: 'arrows' });
  // a step without its own figure keeps the previous one (resolveFigures): no step may be left empty
  assert.ok(l9.steps.every((s, i) => i === 0 || !s.figure || s.figure.id), 'every figure names a figure');
  assert.ok(l9.steps[4].figure, 'step 5 has its own figure');
});

test('the step 5 figure shows binomial sums against the normal curve', () => {
  const f = l9.steps[4].figure;
  assert.equal(f.id, 'clt-factory');
  assert.equal(f.beat, 'normal');
  assert.equal(f.params.src, 2, 'Bernoulli terms: their sums are binomial');
  assert.ok(FIGURES['clt-factory'].beats.includes('normal'));
});

test('the callouts still open their stations: step 1 opens charfn, step 5 opens clt', () => {
  assert.equal(l9.steps[0].experiment.station, 'charfn');
  assert.equal(l9.steps[4].experiment.station, 'clt');
  assert.ok(stations.includes('charfn') && stations.includes('clt'));
});

test('the unit arrows turn by t·x and their mean is the characteristic function q + p·e^{it}', () => {
  const p = 0.3, seed = 121, n = 500;
  const xs = bernoulliValues(p, n, seed);
  assert.equal(xs.length, n);
  assert.ok(xs.every((x) => x === 0 || x === 1), 'values are 0 or 1');
  assert.deepEqual(bernoulliValues(p, n, seed), xs, 'the same seed gives the same values');

  const at = arrowsFrom(xs, p, 1.5);
  xs.forEach((x, j) => assert.ok(Math.abs(at.angles[j] - 1.5 * x) < 1e-12, `arrow ${j} is turned by t·x_j`));

  // t = 0: every arrow points along the axis, the mean is 1.
  const zero = arrowsAt(p, 0, n, seed);
  assert.deepEqual(zero.mean.map((v) => Number(v.toFixed(12))), [1, 0]);
  assert.deepEqual(zero.exact.map((v) => Number(v.toFixed(12))), [1, 0]);

  // t = π: the exact value is q - p = 1 - 2p (the worked example of step 1), and the mean arrow lands near it.
  const pi = arrowsAt(p, Math.PI, n, seed);
  assert.ok(Math.abs(pi.exact[0] - (1 - 2 * p)) < 1e-12 && Math.abs(pi.exact[1]) < 1e-12);
  assert.ok(Math.abs(pi.mean[0] - pi.exact[0]) < 0.18 && Math.abs(pi.mean[1]) < 0.18, 'the mean of 500 arrows is near φ(π)');
});

test('the figure spec: its defaults are in range, and it expands into the charfn station', () => {
  const spec = FIGURES['charfn-arrows'];
  const d = figureParams('charfn-arrows');
  assert.deepEqual(Object.keys(d).sort(), ['n', 'p', 't']);
  for (const [k, v] of Object.entries(d)) assert.ok(v >= spec.params[k].min && v <= spec.params[k].max, k);
  const target = spec.station(d, 'arrows');
  assert.equal(target.station, 'charfn');
  assert.ok(stations.includes(target.station));
  assert.equal(target.params.t, d.t);
  assert.equal(target.params.p, d.p);
});

test('Russian: the figures of lecture 9 have Russian titles, labels and hints', () => {
  for (const id of ['charfn-arrows', 'clt-factory']) {
    const en = FIGURES[id], ru = russianSpec(id, en);
    assert.notEqual(ru.title, en.title, id);
    assert.match(ru.title, /[Ѐ-ӿ]/, `${id}: Russian title`);
    for (const k of Object.keys(en.params)) assert.match(ru.params[k].label, /[Ѐ-ӿ]/, `${id}: ${k} label`);
    for (const k of Object.keys(en.vars)) assert.match(ru.vars[k].hint, /[Ѐ-ӿ]/, `${id}: ${k} hint`);
    for (const b of en.beats) assert.match(ru.beatTitles[b], /[Ѐ-ӿ]/, `${id}: ${b} beat title`);
  }
});
