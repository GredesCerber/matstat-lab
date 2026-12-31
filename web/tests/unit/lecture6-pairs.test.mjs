// The figures of lecture 6, steps 4-8 and 11-13: the numbers beside the text are the numbers of the stations.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { conditional, jointCdf, mapLaw, mapPoint, pairLaw, pairs, strip, stripHalf, vectorStats } from '../../src/app/lectures/figures/pair-model.mjs';
import { centreOf, drawStats } from '../../src/app/lectures/figures/moment-model.mjs';
import { FIGURES } from '../../src/app/lectures/figures/specs.mjs';
import { run } from '../../src/app/kernels/lecture-random-vectors/kernel.mjs';

const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) < eps, `${what ?? ''} ${a} != ${b}`);
const seed = FIGURES['random-pair'].seed;
const lecture = JSON.parse(readFileSync(new URL('../../src/app/content/lectures/L06.json', import.meta.url), 'utf8'));

test('the joint distribution function agrees with known values', () => {
  const p = (rho) => ({ rho, s1: 1, s2: 1 });
  for (const rho of [-0.9, -0.3, 0, 0.6, 0.95]) near(jointCdf(0, 0, p(rho)), 0.25 + Math.asin(rho) / (2 * Math.PI), 1e-6, `r=${rho}`);
  near(jointCdf(0, 0, p(1)), 0.5, 1e-6);
  near(jointCdf(0, 0, p(-1)), 0, 1e-6);
  near(jointCdf(9, 0.5, p(0.6)), 0.691462, 1e-5, 'the law of Y alone');
});

test('the pairs are the points of the Scatter station, and their statistics approach the law', () => {
  for (const mode of [0, 1, 3, 4]) {
    const params = { mode, rho: 0.6, s1: 1, s2: 1, n: 1500 };
    const { xs, ys } = pairs(params, seed);
    assert.equal(xs.length, 1500);
    const station = run({ mode, rho: 0.6, sigma1: 1, sigma2: 1, n: 1500, players: 6, reps: 200 }, { seed, station: 'scatter' });
    assert.deepEqual(xs, station.series.find((s) => s.id === 'points').x);
    const law = pairLaw(params), stats = vectorStats(xs, ys);
    near(stats.r, law.r, 0.07, `mode ${mode}`);
  }
});

test('the conditional law matches the points of the strip', () => {
  const params = { mode: 0, rho: 0.8, s1: 1, s2: 1, n: 1500 };
  const { xs, ys } = pairs(params, seed);
  const got = strip(xs, ys, 1, stripHalf(1)), law = conditional(1, params);
  near(law.mean, 0.8, 1e-12); near(law.sd, 0.6, 1e-12);
  assert.ok(got.length > 50);
  near(got.reduce((s, y) => s + y, 0) / got.length, law.mean, 0.15);
});

test('a monotone map divides the density by the modulus of the derivative', () => {
  const m = mapPoint(mapLaw({ phi: 2, alpha: 1, beta: 1, lambda: 2 }), 0.5);
  near(m.y, Math.exp(-0.5), 1e-12); near(m.fy, m.fx / m.dphi, 1e-9);
  // Y = exp(-X), X exponential with rate 2: F(y) = y^2, f(y) = 2y
  near(m.fy, 2 * Math.exp(-0.5), 1e-3);
});

test('regression slopes multiply to r squared, and the angle is right when r = 0', () => {
  const law = pairLaw({ mode: 0, rho: 0.6, s1: 2, s2: 1 });
  near(law.slope * law.slopeXY, 0.36, 1e-12);
  near(pairLaw({ mode: 0, rho: 0, s1: 1, s2: 1 }).angle, 90, 1e-9);
  near(pairLaw({ mode: 0, rho: 0.6, s1: 1, s2: 1 }).sumVar, 3.2, 1e-12);
});

test('drawStats is the plain mean and variance of the first draws; centreOf is exported for the shape beat', () => {
  const s = drawStats([1, 2, 3, 100], 3);
  near(s.mean, 2, 1e-12);
  assert.equal(typeof centreOf, 'function');
});

test('every step of lecture 6 uses a known figure, a known beat and known parameters', () => {
  assert.equal(lecture.steps.length, 14);
  lecture.steps.forEach((s, i) => {
    const spec = FIGURES[s.figure.id];
    assert.ok(spec, `step ${i + 1}`);
    assert.ok(s.figure.beat in spec.beatTitles, `step ${i + 1}: beat ${s.figure.beat}`);
    for (const set of [s.figure.params, ...(s.whatIf ?? []).map((w) => w.params)])
      for (const key of Object.keys(set)) assert.ok(key in spec.params, `step ${i + 1}: ${key}`);
  });
});
