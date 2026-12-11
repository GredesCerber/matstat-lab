import assert from 'node:assert/strict';
import test from 'node:test';
import { run } from '../../web/src/app/kernels/lecture-distribution-explorer/kernel.mjs';

// #254: the Explorer shows where the sample is furthest from theory (D on the ECDF) and lets the student set the bins.
const readout = (r, key) => r.readouts.find((x) => x.key === key);

test('#254 a finished run: a vertical marker on the ECDF chart at the point where D is reached, and the readout gives D', () => {
  // Given a finished Explorer run
  const r = run({ law: 0, a: 0, sigma: 1, n: 500 }, { seed: 12 });
  // When I look at the ECDF chart
  const marker = r.linked.series.find((s) => s.id === 'ks');
  const ecdf = r.linked.series.find((s) => s.id === 'ecdf');
  // Then a vertical marker shows D at the point where it is reached
  assert.ok(marker, 'a marker series on the ECDF chart');
  assert.equal(marker.kind, 'rule');
  assert.equal(marker.x.length, 1);
  assert.ok(marker.x[0] >= ecdf.x[0] && marker.x[0] <= ecdf.x.at(-1), 'the marker sits inside the sample range');
  // And the readout gives the value of D
  const D = readout(r, 'ks').observed;
  assert.equal(typeof D, 'number');
  assert.ok(D > 0 && D < 1);
  // And the readout says where D is reached, the same x as the marker
  assert.equal(readout(r, 'ks').convention.startsWith(`reached at $x = ${String(Number(marker.x[0].toPrecision(4)))}$`), true);
});

test('#254 changing the bin count from 10 to 30 redraws the histogram and keeps the sample, the seed and D', () => {
  // Given a finished run with 10 bins
  const before = run({ law: 0, a: 2, sigma: 1.5, n: 800, bins: 10 }, { seed: 12 });
  const hist10 = before.series.find((s) => s.id === 'hist');
  assert.equal(hist10.x.length, 10);
  // When I change the bin count to 30
  const after = run({ law: 0, a: 2, sigma: 1.5, n: 800, bins: 30 }, { seed: 12 });
  const hist30 = after.series.find((s) => s.id === 'hist');
  // Then the histogram has 30 bins
  assert.equal(hist30.x.length, 30);
  assert.equal(hist30.y.length, 30);
  // And the sample (its mean and variance), the seed and D are the same
  assert.equal(readout(after, 'mean').observed, readout(before, 'mean').observed);
  assert.equal(readout(after, 'var').observed, readout(before, 'var').observed);
  assert.equal(readout(after, 'ks').observed, readout(before, 'ks').observed);
  assert.deepEqual(after.linked.series.find((s) => s.id === 'ks'), before.linked.series.find((s) => s.id === 'ks'));
  assert.deepEqual(after.linked.series.find((s) => s.id === 'ecdf'), before.linked.series.find((s) => s.id === 'ecdf'));
});
