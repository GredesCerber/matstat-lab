// #408: the figure eyebrow of a lecture step names the station only where the chart is the station's own
// (the lever of lecture 6 step 1); every other step shows the caption of its own chart.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FIGURES, russianSpec } from '../../src/app/lectures/figures/specs.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => JSON.parse(readFileSync(root + p, 'utf8'));
const lecture6 = read('src/app/content/lectures/L06.json');

/** The eyebrow the story shows for a figure at a beat, in English or Russian (mirrors story.tsx). */
const eyebrow = (id, beat, lang) => {
  const spec = lang === 'ru' ? russianSpec(id, FIGURES[id]) : FIGURES[id];
  return spec.eyebrows?.[beat] ?? spec.title;
};

/** The step's figure of lecture 6, with the English and the Russian text of its figure beat. */
const steps6 = lecture6.steps.map((s, i) => ({ n: i + 1, id: s.figure.id, beat: s.figure.beat }));

test('lecture 6 steps 3 and 14 do not name the centre of mass in the eyebrow, in either language', () => {
  for (const n of [3, 14]) {
    const { id, beat } = steps6[n - 1];
    const en = eyebrow(id, beat, 'en');
    const ru = eyebrow(id, beat, 'ru');
    assert.doesNotMatch(en, /centre of mass/i, `step ${n} EN eyebrow "${en}"`);
    assert.doesNotMatch(ru, /центр/i, `step ${n} RU eyebrow "${ru}"`);
  }
});

test('lecture 6 step 1 keeps the station label CENTRE OF MASS with the lever chart', () => {
  const { id, beat } = steps6[0];
  assert.equal(beat, 'beam');
  assert.equal(eyebrow(id, beat, 'en'), 'The centre of mass');
  assert.equal(eyebrow(id, beat, 'ru'), 'Центр масс');
});

test('every centre-mass step names the chart it shows: the eyebrow is that chart\'s caption', () => {
  for (const step of steps6) {
    if (step.id !== 'centre-mass' || step.beat === 'beam') continue;
    const en = eyebrow(step.id, step.beat, 'en');
    const ru = eyebrow(step.id, step.beat, 'ru');
    assert.notEqual(en, FIGURES[step.id].title, `step ${step.n} keeps the station name`);
    assert.equal(en, FIGURES[step.id].eyebrows[step.beat], `step ${step.n} EN eyebrow`);
    assert.ok(ru && ru !== russianSpec(step.id, FIGURES[step.id]).title, `step ${step.n} RU eyebrow "${ru}"`);
    assert.ok(en.length > 0 && ru.length > 0);
  }
});

test('the eyebrow overrides name only beats of their own figure', () => {
  for (const [id, spec] of Object.entries(FIGURES)) {
    for (const beat of Object.keys(spec.eyebrows ?? {})) {
      assert.ok(spec.beats.includes(beat), `${id}: eyebrow for unknown beat ${beat}`);
    }
  }
  for (const beat of Object.keys(FIGURES['centre-mass'].eyebrows ?? {})) {
    assert.ok(Object.keys(russianSpec('centre-mass', FIGURES['centre-mass']).eyebrows ?? {}).includes(beat), `RU eyebrow for ${beat}`);
  }
});
