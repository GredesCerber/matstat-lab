// #559: one replicate behind the Estimation, Confidence and Homogeneity stations. The numerical cases live in the unit
// test (the model's outcome reconstructed from the payload, the readouts unchanged against a fixture from before #559).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import '../../web/tests/unit/replicate-model-559.test.mjs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('the station mounts the replicate model and the contract documents its payload', () => {
  const station = read('web/src/app/stations/kernel-station.tsx');
  assert.match(station, /<ReplicateModel rep=\{view\.replicate\} drawKey=\{outcome\.job\.seed\} playing=\{playing\} \/>/);
  const contract = read('contracts/kernel.md');
  assert.match(contract, /\| `Replicate` \|[^\n]*`kind:'estimation'`[^\n]*`kind:'interval'`[^\n]*`kind:'homogeneity'`/);
  assert.match(contract, /\| `IntervalTrace` \|/);
});

test('the model cancels stale steps and shows the final state without motion', () => {
  const model = read('web/src/app/stations/replicate-model.tsx');
  assert.match(model, /return \(\) => window\.clearInterval\(timer\)/);
  assert.match(model, /if \(!animate\) \{ setStage\(last\); return; \}/);
  assert.match(model, /const animate = playing && !reduced/);
});
