import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const data = () => JSON.parse(readFileSync(new URL('docs/research/scientific-companion-map.json', root), 'utf8'));
test('#296: parameter conditions are preserved and representative formulas are bound to their actual mode', async () => {
  const d = data();
  for (const s of d.stations) {
    if (!s.numericalSource.endsWith('/kernel.mjs')) continue;
    const k = await import(new URL(s.numericalSource, root));
    const declaration = k.stations?.[s.id];
    const source = [...(declaration?.params ?? k.meta.params), ...(declaration?.texts ?? [])];
    for (const p of [...s.parameters.numeric, ...s.parameters.text]) {
      assert.deepEqual(p.when, source.find(x => x.key === p.key).when, s.id + '/' + p.key);
    }
  }
  const station = id => d.stations.find(s => s.id === id);
  assert.deepEqual(station('darts').formulaWhen, { view: [0, 1, 4] });
  assert.deepEqual(station('bayes').formulaWhen, { view: [3, 4] });
  assert.deepEqual(station('urn').formulaWhen, { view: [2] });
  assert.deepEqual(station('combinatorics').formulaWhen, { scheme: [2] });
  assert.deepEqual(station('events').formulaWhen, { op: [2] });
  assert.deepEqual(station('testing').formulaWhen, { sigmaKnown: [0] });
  assert.ok(d.readingContract.firstLayer.includes('assumptions'));
  assert.ok(d.readingContract.firstLayer.includes('limitations'));
});
test('#296: frequency examples associated with a station stay inside its current selectable sample-size range', () => {
  const d = data();
  for (const e of d.workedExamples.filter(x => x.kind === 'frequency-se')) for (const id of e.stations) {
    const controls = d.stations.find(s => s.id === id).parameters.numeric;
    const n = controls.find(p => p.key === 'n' || p.key === 'N');
    assert.ok(e.inputs.n >= n.min && e.inputs.n <= n.max, id);
  }
});
