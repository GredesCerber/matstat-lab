import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rng, choose, binomialPmf, hypergeometricPmf, throwNeedle, buffonP, buffonPi, throwDart, drawFromUrn, urnLaw,
  roll, diceEvent, galton, laplaceDensity, bayesTrial, bayesLaw, parseCount,
} from '../../src/app/stations/bench-math.mjs';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (±${tol})`);
const sum = (v) => v.reduce((s, x) => s + x, 0);

test('the generator is seeded: the same seed replays the same throws', () => {
  const a = rng(42), b = rng(42), c = rng(43);
  const xa = Array.from({ length: 5 }, a), xb = Array.from({ length: 5 }, b), xc = Array.from({ length: 5 }, c);
  assert.deepEqual(xa, xb);
  assert.notDeepEqual(xa, xc);
  assert.ok(xa.every((x) => x >= 0 && x < 1));
});

test('exact laws: binomial and hypergeometric sum to one and match the textbook values', () => {
  assert.equal(choose(10, 3), 120);
  assert.equal(choose(5, 7), 0);
  close(sum(binomialPmf(10, 0.3)), 1, 1e-12, 'binomial total');
  close(binomialPmf(4, 0.5)[2], 6 / 16, 1e-12, 'C_4^2 / 16');
  const h = hypergeometricPmf(10, 4, 3);
  close(sum(h), 1, 1e-12, 'hypergeometric total');
  // 4 yellow of 10, draw 3: P(X = 1) = C_4^1 C_6^2 / C_10^3 = 60/120
  close(h[1], 0.5, 1e-12, 'P(X = 1)');
  assert.deepEqual(urnLaw(6, 4, 3, false), h);
  assert.deepEqual(urnLaw(6, 4, 3, true), binomialPmf(3, 0.4));
});

test("Buffon's needle: the crossing frequency approaches 2l/(πd) and estimates π", () => {
  const r = rng(7);
  const n = 200000;
  let m = 0;
  for (let i = 0; i < n; i++) if (throwNeedle(r, 0.8, 1, 8, 4).cross) m++;
  close(m / n, buffonP(0.8, 1), 0.006, 'crossing frequency');
  close(buffonPi(0.8, 1, n, m), Math.PI, 0.05, 'estimate of π');
  assert.equal(buffonPi(0.8, 1, 10, 0), null);
});

test('darts: the share in the quarter disc approaches π/4', () => {
  const r = rng(9);
  let m = 0;
  for (let i = 0; i < 100000; i++) if (throwDart(r).hit) m++;
  close(m / 100000, Math.PI / 4, 0.008, 'share of hits');
});

test('urn: draws without replacement never repeat a ball, and X follows its law', () => {
  const r = rng(3), counts = [0, 0, 0, 0];
  for (let i = 0; i < 40000; i++) {
    const d = drawFromUrn(r, 6, 4, 3, false);
    assert.equal(new Set(d.picks).size, 3);
    counts[d.yellow]++;
  }
  hypergeometricPmf(10, 4, 3).forEach((p, j) => close(counts[j] / 40000, p, 0.01, `P(X = ${j})`));
  const w = drawFromUrn(rng(1), 0, 2, 5, true);
  assert.equal(w.yellow, 5);
});

test('coins and dice land on every face evenly', () => {
  const r = rng(5), faces = new Array(7).fill(0);
  for (let i = 0; i < 60000; i++) faces[roll(r, 6)]++;
  for (let f = 1; f <= 6; f++) close(faces[f] / 60000, 1 / 6, 0.01, `face ${f}`);
  assert.equal(faces[0], 0);
});

test('events on two dice have the classical counts m of the 36 outcomes', () => {
  assert.equal(diceEvent('sum', 7).length, 6);
  assert.equal(diceEvent('sum', 2).length, 1);
  assert.equal(diceEvent('double').length, 6);
  assert.equal(diceEvent('atLeast', 10).length, 6);
  assert.equal(diceEvent('firstBigger').length, 15);
});

test('Galton board: k is binomial, with mean np, and the Laplace curve integrates to one', () => {
  const r = rng(11), n = 10, p = 0.3, bins = new Array(n + 1).fill(0);
  for (let i = 0; i < 50000; i++) {
    const g = galton(r, n, p);
    assert.equal(g.path.length, n);
    bins[g.k]++;
  }
  binomialPmf(n, p).forEach((q, k) => close(bins[k] / 50000, q, 0.01, `P_10(${k})`));
  let area = 0;
  for (let x = -10; x <= 20; x += 0.01) area += laplaceDensity(n, p, x) * 0.01;
  close(area, 1, 1e-3, 'normal density');
});

test("Bayes: the posterior of the urn given a yellow ball matches Bayes' formula", () => {
  const law = bayesLaw([3, 2, 1], [1, 3, 5], 5);
  close(sum(law.post), 1, 1e-12, 'posteriors');
  // P(A) = 1/2·1/5 + 1/3·3/5 + 1/6·1 = 7/15
  close(law.pa, 7 / 15, 1e-12, 'total probability');
  close(law.post[0], (1 / 10) / (7 / 15), 1e-12, 'P(H_1 | A)');
  const r = rng(13), hits = [0, 0, 0];
  for (let i = 0; i < 60000; i++) { const tr = bayesTrial(r, [3, 2, 1], [1, 3, 5], 5); if (tr.yellow) hits[tr.kind]++; }
  const m = sum(hits);
  law.post.forEach((q, i) => close(hits[i] / m, q, 0.012, `W(H_${i + 1} | A)`));
});

test('a typed throw count: digits with spaces, within limits', () => {
  assert.equal(parseCount('5 000'), 5000);
  assert.equal(parseCount('12'), 12);
  assert.equal(parseCount('0'), null);
  assert.equal(parseCount('1,5'), null);
  assert.equal(parseCount('abc'), null);
  assert.equal(parseCount('2000000'), null);
});
