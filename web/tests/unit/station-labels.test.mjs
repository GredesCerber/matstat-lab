// #410: station labels name what they control (a function button, a law, a lecture), never a bare list index,
// and a mode with four meanings is a set of named choices, not a number field. Checked in English and Russian.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { choicesOf } from '../../src/app/stations/autoplay-math.mjs';
import * as randomVectors from '../../src/app/kernels/lecture-random-vectors/kernel.mjs';
import * as bayes from '../../src/app/kernels/lecture-conditional-bayes/kernel.mjs';
import * as intervals from '../../src/app/kernels/lecture-estimation-intervals/kernel.mjs';

const root = fileURLToPath(new URL('../../src/app/', import.meta.url));
const ru = (kernel) => JSON.parse(readFileSync(`${root}content/i18n/ru/kernels/${kernel}.json`, 'utf8'));
const ruRandom = ru('lecture-random-vectors');
const ruBayes = ru('lecture-conditional-bayes');
const ruIntervals = ru('lecture-estimation-intervals');

/** A reference to a numbered item that the student cannot see: "function 0", "laws 2, 4", "formula (44)", "(139)". */
const NUMBERED = /\b(functions?|laws?|formulas?)\s*\(?\d|\((functions?|laws?|formulas?)\s[\d, ]+\)|\(\d{2,3}\)|\bформул\w*\s*\(?\d|\((функци\w*|закон\w*|формул\w*)\s[\d, ]+\)|\b(функци\w*|закон\w*)\s*\(?\d|\(\d{2,3}\)/iu;
const defaults = (params) => Object.fromEntries(params.map((p) => [p.key, p.default]));
const byKey = (params, key) => params.find((p) => p.key === key);

test('Transform parameters name the function button they control, in English and Russian', () => {
  const params = randomVectors.stations.transform.params;
  const expected = {
    alpha: ['\\alpha x + b'], b: ['\\alpha x + b'], beta: ['e^{-\\beta x}'],
    lambda: ['e^{-\\beta x}', 'x^2'], sigma: ['\\alpha x + b', 'e^{x}'],
  };
  // The function buttons are the chips of the `phi` parameter; the labels must quote the same TeX.
  const buttons = choicesOf(byKey(params, 'phi')).options.map((o) => o.label).join(' ');
  for (const [key, tex] of Object.entries(expected)) {
    const label = byKey(params, key).label;
    assert.doesNotMatch(label, NUMBERED, `${key}: "${label}"`);
    for (const t of tex) {
      assert.ok(buttons.includes(t), `${key}: the button ${t} exists`);
      assert.ok(label.includes(t), `${key}: "${label}" names ${t}`);
      assert.ok(ruRandom[label]?.includes(t), `${key}: the Russian label names ${t}`);
    }
    assert.doesNotMatch(ruRandom[label] ?? '', NUMBERED, `${key}: Russian "${ruRandom[label]}"`);
  }
});

test('Transform figure legend and notes give the change-of-variables formula by name, not by number', () => {
  const out = randomVectors.run(defaults(randomVectors.stations.transform.params), { seed: 1, station: 'transform' });
  const texts = [...out.series.map((s) => s.label), ...out.notes, ...out.readouts.map((r) => r.label)];
  for (const s of texts) {
    assert.doesNotMatch(s, NUMBERED, `en: ${s}`);
    if (ruRandom[s] !== undefined) assert.doesNotMatch(ruRandom[s], NUMBERED, `ru: ${ruRandom[s]}`);
  }
  assert.ok(out.series.some((s) => /change of variables/i.test(s.label)), 'the curve is named by the formula');
});

test('Moments parameters name their laws, not list indices, in English and Russian', () => {
  const params = randomVectors.stations.moments.params;
  for (const p of params) {
    if (p.key === 'law' || p.key === 'n') continue;
    assert.doesNotMatch(p.label, NUMBERED, `en: ${p.label}`);
    assert.ok(ruRandom[p.label] !== undefined, `ru translation for ${p.label}`);
    assert.doesNotMatch(ruRandom[p.label], NUMBERED, `ru: ${ruRandom[p.label]}`);
  }
  // Each named law exists in the law chips.
  const laws = choicesOf(byKey(params, 'law')).options.map((o) => o.label.toLowerCase());
  for (const name of ['binomial', 'poisson', 'uniform', 'exponential', 'normal', 'gamma', 'beta'])
    assert.ok(laws.some((l) => l.includes(name)), `${name} is a law chip`);
  assert.match(byKey(params, 'm').label, /binomial/i);
  assert.match(byKey(params, 'lambda').label, /Poisson/);
  assert.match(byKey(params, 'a').label, /gamma/);
  assert.match(byKey(params, 'b').label, /beta/);
});

test('Bayes mode is a set of four named choices, not a bare number field', () => {
  const view = byKey(bayes.meta.params, 'view');
  const chips = choicesOf(view);
  assert.ok(chips, 'the mode has named options');
  assert.deepEqual(chips.options.map((o) => o.value), [1, 2, 3, 4]);
  assert.deepEqual(chips.options.map((o) => o.label), ['events', 'independence', 'Bayes formula', 'guessing student']);
  // The Russian label is also read as choices, with the same four modes.
  const ruView = { ...view, label: ruBayes[view.label] };
  const ruChips = choicesOf(ruView);
  assert.ok(ruChips, `ru mode "${ruView.label}" reads as choices`);
  assert.deepEqual(ruChips.options.map((o) => o.value), [1, 2, 3, 4]);
  assert.equal(ruChips.options[2].label, 'формула Байеса');
  // The same pattern holds for the independence switch.
  const model = byKey(bayes.meta.params, 'model');
  assert.ok(choicesOf(model), 'independence reads as named choices');
  assert.ok(choicesOf({ ...model, label: ruBayes[model.label] }), 'Russian independence reads as named choices');
});

test('Homogeneity readouts and notes give no formula number without the formula on screen', () => {
  const params = intervals.stations.homogeneity.params;
  const out = intervals.run(defaults(params), { seed: 1, station: 'homogeneity' });
  const texts = [...out.readouts.map((r) => r.label), ...out.readouts.map((r) => r.convention ?? ''), ...out.notes, ...out.series.map((s) => s.label)];
  for (const s of texts) {
    assert.doesNotMatch(s, NUMBERED, `en: ${s}`);
    if (ruIntervals[s] !== undefined) assert.doesNotMatch(ruIntervals[s], NUMBERED, `ru: ${ruIntervals[s]}`);
  }
  assert.ok(out.readouts.some((r) => r.label === 'Your experiment: $z$'), 'the z readout keeps its label without a number');
});

test('the station catalogue cites no formula number for Homogeneity', () => {
  const catalog = readFileSync(`${root}stations/catalog.ts`, 'utf8');
  assert.doesNotMatch(catalog, /formula 139|формула 139/);
});
