// #604: the "Pearson χ² test" step of lecture 10 opens the Pearson view of the Fit station, not the default Kolmogorov one.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as K from '../../src/app/kernels/lecture-sampling-goodness-of-fit/kernel.mjs';

test('#604: the Pearson step of lecture 10 opens the cell-by-cell view', () => {
  const { steps } = JSON.parse(readFileSync(new URL('../../src/app/content/lectures/L10.json', import.meta.url), 'utf8'));
  const { experiment } = steps.find((s) => s.title.startsWith('Pearson'));
  const { params } = K.stations[experiment.station];
  const run = { ...Object.fromEntries(params.map((p) => [p.key, p.default])), ...experiment.params };
  assert.equal(experiment.station, 'fit');
  assert.ok(params.find((p) => p.key === 'view').max >= run.view);
  const { sampleFit } = K.run(run, { seed: experiment.seed, station: 'fit' });
  assert.equal(sampleFit.kind, 'pearson');
});
