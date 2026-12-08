// #424: the Estimation station gives the n-1 and n histograms and the two reference lines visibly different
// series tones, and the kernel numbers stay exactly as they were.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run } from '../../src/app/kernels/lecture-estimation-intervals/kernel.mjs';

const settings = { n: 5, sigma: 1, law: 0, R: 2000, view: 0 };
const { series } = run(settings, { seed: 1111, station: 'estimation' });
const byId = Object.fromEntries(series.map((s) => [s.id, s]));

test('the estimation station has the two histograms and the two reference lines', () => {
  assert.deepEqual(series.map((s) => s.id), ['hist-n1', 'hist-n', 'truth', 'mean-n']);
});

test('the n-1 and n histograms carry different tones, neither the reference-line tone', () => {
  assert.notEqual(byId['hist-n1'].tone, byId['hist-n'].tone);
  assert.notEqual(byId['hist-n1'].tone, 'signal');
  assert.notEqual(byId['hist-n'].tone, 'signal');
});

test('the true sigma^2 line and the mean-of-s^2-with-n line differ in tone', () => {
  assert.notEqual(byId.truth.tone, byId['mean-n'].tone);
  // the n-estimator's mean shares the colour of the n histogram, so the reader can match them
  assert.equal(byId['mean-n'].tone, byId['hist-n'].tone);
});

test('the kernel numbers are unchanged by the colour change (baseline from before #424)', () => {
  const sum = (a) => a.reduce((s, v) => s + v, 0);
  assert.equal(byId['hist-n1'].y.length, 30);
  assert.equal(byId['hist-n'].y.length, 30);
  assert.ok(Math.abs(sum(byId['hist-n1'].y) - 9.1026478982) < 1e-9);
  assert.ok(Math.abs(sum(byId['hist-n'].y) - 9.1808414375) < 1e-9);
  assert.ok(Math.abs(byId['hist-n1'].y[0] - 0.23458061789249132) < 1e-12);
  assert.ok(Math.abs(byId['hist-n'].y[0] - 0.2989752973139595) < 1e-12);
  assert.ok(Math.abs(byId['mean-n'].x[0] - 0.7855840357045514) < 1e-12);
  assert.equal(byId.truth.x[0], 1);
});

test('the Russian legend names both histograms and both reference lines', () => {
  const ru = JSON.parse(readFileSync(new URL('../../src/app/content/i18n/ru/kernels/lecture-estimation-intervals.json', import.meta.url), 'utf8'));
  for (const label of ['$s^2$ with $n - 1$', '$s^2$ with $n$', 'true $\\sigma^2$', 'average of $s^2$ with $n$']) {
    assert.ok(typeof ru[label] === 'string' && ru[label].length > 0, `Russian string for ${label}`);
  }
});
