import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { run } from '../../web/src/app/kernels/lecture-combinatorics/kernel.mjs';

// #551: urn views 1–3 carry one seeded trial, the very repetition the counters and the recorded trial (#356) use.
test('the urn trial of views 1–3 is the recorded trial, and its bar is the outcome the chart marks', () => {
  for (const seed of [1, 8, 42]) {
    const v1 = run({ view: 1, scheme: 2, n: 5, k: 3 }, { seed });
    const sorted = [...v1.urnTrial.order].sort((a, b) => a - b);
    assert.deepEqual(sorted, v1.trial.sample);
    assert.deepEqual(v1.urnSamples[v1.urnTrial.bar].sample, sorted);

    const v2 = run({ view: 2, N: 12, K: 5, r: 3, s: 3, R: 4000 }, { seed });
    assert.equal(v2.urnTrial.order.filter((b) => b < v2.urnTrial.red).length, v2.trial.sample);
    assert.equal(v2.urnTrial.bar, v2.trial.sample);

    const v3 = run({ view: 3, balls: 5, boxes: 5 }, { seed });
    assert.deepEqual(v3.urnTrial.placed, v3.trial.sample.boxes);
    assert.equal(v3.urnTrial.bar, v3.trial.sample.empty);
  }
  assert.equal(run({ view: 4 }, { seed: 1 }).urnTrial, undefined);
});

test('the contract documents the urn trial payload', async () => {
  const contract = await readFile(new URL('../../contracts/kernel.md', import.meta.url), 'utf8');
  assert.match(contract, /\| `UrnTrial` \|/);
  assert.match(contract, /\| `KernelResult` \|[^\n]*`urnTrial`/);
});
