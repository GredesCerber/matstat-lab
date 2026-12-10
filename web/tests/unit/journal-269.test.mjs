import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareRuns } from '../../src/app/stations/journal-compare.mjs';
import { lawFor } from '../../src/app/kernels/lecture-distribution-explorer/kernel.mjs';

const saved = (seed, params) => ({ station: 'distribution', kernelVersion: 'distribution-v1', seed, params });

test('A/B density on shared bins integrates to one for each sample size', () => {
  const comparison = compareRuns(
    saved(17, { n: 37, law: 0 }),
    saved(21, { n: 113, law: 1 }),
  );
  const edges = comparison.a.edges;
  assert.deepEqual(edges, comparison.b.edges);
  for (const histogram of [comparison.a, comparison.b]) {
    const area = histogram.heights.reduce((sum, density, i) => sum + density * (edges[i + 1] - edges[i]), 0);
    assert.ok(Math.abs(area - 1) < 1e-12);
  }
});

test('Explorer replay uses the saved seeds and reports B minus A', () => {
  const params = { n: 32, law: 0, a: 3, sigma: 2 };
  const law = lawFor(params);
  const sampleMean = seed => Array.from({ length: params.n }, (_, i) => law.draw(seed, i))
    .reduce((sum, value) => sum + value, 0) / params.n;
  const a = saved(10, params);
  const b = saved(20, params);
  const row = compareRuns(a, b).rows.find(item => item.key === 'mean');
  assert.equal(row.a, Number(sampleMean(a.seed).toPrecision(6)));
  assert.equal(row.b, Number(sampleMean(b.seed).toPrecision(6)));
  assert.equal(row.difference, row.b - row.a);
  assert.equal(row.theory, 3);
});
