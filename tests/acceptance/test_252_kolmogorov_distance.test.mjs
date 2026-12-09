import assert from 'node:assert/strict';
import test from 'node:test';
import { create } from '../../web/src/functional/statistics/distributions.mjs';
import { kolmogorovDistance, kolmogorovRun } from '../../web/src/functional/statistics/kolmogorov/index.mjs';
// The application's unit-test glob is not recursive; keep these edge cases in the crew acceptance run too.
import '../../web/tests/unit/statistics/kolmogorov.test.mjs';

test('#252 continuous: D checks both sides of every ECDF jump and reports where it is reached', () => {
  // Given a continuous distribution and a sample
  const uniform = create('uniform', { a: 0, b: 1 });
  // When I compute D
  const upper = kolmogorovDistance([0.1, 0.4, 0.7], uniform);
  const lower = kolmogorovDistance([0.9, 0.95, 0.99], uniform);
  // Then both the value and the left limit of a jump are considered and x is returned
  assert.ok(Math.abs(upper.d - 0.3) < 1e-12);
  assert.equal(upper.at, 0.7);
  assert.equal(upper.limit, 'right');
  assert.ok(Math.abs(lower.d - 0.9) < 1e-12);
  assert.equal(lower.at, 0.9);
  assert.equal(lower.limit, 'left');
});

test('#252 discrete: step functions are compared at support points and match a fine-grid brute force', () => {
  // Given a discrete distribution and a sample
  const dist = create('poisson', { rate: 4 });
  const sample = Array.from(dist.sampleMany(5, 60));
  // When I compute D
  const result = kolmogorovDistance(sample, dist);
  // Then it matches the brute-force sup on a fine grid and is reached at a support point
  let brute = 0;
  for (let x = -1; x <= Math.max(...sample) + 2; x += 1e-3) {
    const ecdf = sample.filter((v) => v <= x).length / sample.length;
    brute = Math.max(brute, Math.abs(ecdf - dist.cdf(x)));
  }
  assert.ok(Math.abs(result.d - brute) < 1e-12);
  assert.ok(Number.isInteger(result.at));
});

test('#252 Exp(1) seed 7: D shrinks from n 20 to n 2000 and both are stored in the run summary', () => {
  // Given Exp(1), seed 7
  // When I compute D for n 20 and n 2000
  const run = kolmogorovRun({ family: 'exponential', params: { rate: 1 }, seed: 7, sizes: [20, 2000] });
  // Then D for n 2000 is smaller and both values are in the summary
  assert.equal(run.runs.length, 2);
  assert.equal(run.runs[0].n, 20);
  assert.equal(run.runs[1].n, 2000);
  assert.ok(run.runs[1].d < run.runs[0].d);
  assert.equal(typeof run.runs[0].d, 'number');
  assert.equal(typeof run.runs[1].d, 'number');
});
