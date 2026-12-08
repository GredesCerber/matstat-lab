import assert from 'node:assert/strict';
import test from 'node:test';
import { runLLN } from '../../web/src/functional/simulation/lln.mjs';
import '../../web/tests/unit/simulation/lln.test.mjs';

test('#256: Uniform(0, 1) produces twenty reproducible running-mean paths through k=10000', () => {
  const input = { paths: 20, maxK: 10_000, seed: 3 };
  const first = runLLN(input);
  const replay = runLLN(input);
  assert.deepEqual(replay, first);
  assert.equal(first.series.length, 20);
  assert.deepEqual(first.grid.slice(0, 1), [1]);
  assert.equal(first.grid.at(-1), 10_000);
  assert.ok(first.grid.length >= 50);
  assert.equal(first.finalAbsoluteErrors.length, 20);
  assert.ok(first.finalAbsoluteErrors.every((error) => error < 0.03));
});

test('#256: every theoretical approximation-band point reports the observed share inside it', () => {
  const result = runLLN({ paths: 20, maxK: 10_000, seed: 3 });
  assert.match(result.band.label, /approximation/i);
  assert.equal(result.band.status, 'approximation');
  for (let i = 0; i < result.grid.length; i++) {
    const share = result.series.filter((path) => path.means[i] >= result.band.lower[i] && path.means[i] <= result.band.upper[i]).length / 20;
    assert.equal(result.band.insideShare[i], share, `k=${result.grid[i]}`);
  }
});
