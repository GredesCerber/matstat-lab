// #265: scenario picker and prediction step. The scenarios the Distribution Explorer offers are valid contract
// scenarios, each has a prediction the student can answer or skip, and the Russian texts cover every one of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateScenario } from '../../contracts/scenario.mjs';
import { scenarioSettings } from '../../web/src/app/stations/scenario-math.mjs';

const root = new URL('../../', import.meta.url);
const scenarios = JSON.parse(readFileSync(new URL('web/src/app/content/scenarios/distribution.json', root), 'utf8'));
const ru = JSON.parse(readFileSync(new URL('web/src/app/content/i18n/ru/scenarios/distribution.json', root), 'utf8'));

test('#265 criterion 1: every scenario the picker offers is a valid contract scenario for its lab', () => {
  assert.ok(scenarios.length >= 2, 'the Distribution Explorer offers at least two scenarios');
  for (const s of scenarios) {
    const result = validateScenario(s);
    assert.equal(result.valid, true, `${s.id}: ${JSON.stringify(result.errors)}`);
    assert.equal(s.lab, 'distribution', `${s.id} belongs to the Distribution Explorer`);
  }
  assert.equal(new Set(scenarios.map((s) => s.id)).size, scenarios.length, 'ids are unique');
});

test('#265 criterion 1: picking a scenario sets the model, parameters, n, R and seed', () => {
  for (const s of scenarios) {
    const { params, seed } = scenarioSettings(s);
    assert.equal(seed, s.seed, `${s.id}: seed`);
    for (const [key, value] of Object.entries(s.params)) assert.equal(params[key], value, `${s.id}: ${key}`);
    if (s.n !== null) assert.equal(params.n, s.n, `${s.id}: n`);
    else assert.ok(!('n' in params), `${s.id}: n is not set when the scenario gives none`);
    if (s.R !== null) assert.equal(params.R, s.R, `${s.id}: R`);
    else assert.ok(!('R' in params), `${s.id}: R is not set when the scenario gives none`);
    assert.ok(s.question.length > 0, `${s.id}: the question is shown at the top`);
  }
});

test('#265 criterion 2: a scenario with a prediction question offers 2 to 6 answers the run can store by index', () => {
  for (const s of scenarios) {
    assert.ok(s.prediction, `${s.id} has a prediction question`);
    assert.ok(s.prediction.answers.length >= 2 && s.prediction.answers.length <= 6, `${s.id}: ${s.prediction.answers.length} answers`);
  }
});

test('#265 criterion 2 and 3: every scenario has Russian texts with the same answers, so the Russian UI shows no English', () => {
  for (const s of scenarios) {
    const r = ru[s.id];
    assert.ok(r, `${s.id} has Russian texts`);
    assert.ok(r.title && r.question && r.after, `${s.id}: Russian title, question and after text`);
    assert.ok(r.prediction?.question, `${s.id}: Russian prediction question`);
    assert.equal(r.prediction.answers.length, s.prediction.answers.length, `${s.id}: one Russian answer per English answer`);
  }
  const known = new Set(scenarios.map((s) => s.id));
  for (const id of Object.keys(ru)) assert.ok(known.has(id), `${id} has no scenario`);
});
