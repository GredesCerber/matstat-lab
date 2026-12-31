// node --test spikes/lecture-conditional-bayes/kernel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { meta, stations, run, eventGeometry, independenceCheck, MODELS, totalProbability, posteriors, checkHypotheses, guessingPosterior, BAND_Z } from './kernel.mjs';

const SEEDS = [1, 2, 3, 20261124, 4294967295];
const close = (a, b, eps = 1e-12) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);
const inBand = (r) => {
  assert.ok(r.band, `${r.key} has a band`);
  assert.ok(r.observed >= r.band[0] && r.observed <= r.band[1], `${r.key}: ${r.observed} outside [${r.band}]`);
};
const byKey = (out) => Object.fromEntries(out.readouts.map((r) => [r.key, r]));

test('contract shape: meta, params, stations, series kinds', () => {
  assert.equal(meta.id, 'lecture-conditional-bayes');
  assert.deepEqual(meta.lectures, ['L1', 'L2']);
  for (const p of meta.params) {
    assert.ok(p.min <= p.default && p.default <= p.max, p.key);
    assert.ok(p.step > 0, p.key);
  }
  assert.ok(stations.bayes, 'the catalog station id is bayes');
  const kinds = new Set(['pmf', 'pdf', 'cdf', 'hist', 'ecdf', 'line', 'points', 'band', 'rule']);
  for (const view of [1, 2, 3, 4]) {
    const out = run({ view }, { seed: 7, station: 'bayes' });
    assert.ok(Array.isArray(out.readouts) && Array.isArray(out.series) && Array.isArray(out.notes));
    for (const s of out.series) {
      assert.ok(kinds.has(s.kind), s.kind);
      assert.equal(s.x.length, s.y.length, s.id);
      if (s.y2) assert.equal(s.y2.length, s.x.length);
    }
    assert.ok(out.axes.x && out.axes.y, 'labelled axes');
  }
});

test('determinism: same params and seed give byte-identical output', () => {
  for (const view of [1, 2, 3, 4]) {
    const a = JSON.stringify(run({ view, n: 3000 }, { seed: 99 }));
    const b = JSON.stringify(run({ view, n: 3000 }, { seed: 99 }));
    assert.equal(a, b);
    assert.notEqual(a, JSON.stringify(run({ view, n: 3000 }, { seed: 100 })));
  }
});

test('AC1: exact P(A∪B), P(AB), P(A|B) from the geometry (independent closed form)', () => {
  // A = [0,.5]×[0,1]; B = [.3,.8]×[0,.6]; overlap in x = .2.
  const { P } = eventGeometry({ a: 0.5, s: 0.3, b: 0.5, h: 0.6, c: 0.4 });
  close(P.A, 0.5); close(P.B, 0.3); close(P.AB, 0.12); close(P.AuB, 0.68);
  close(P.AgB, 0.4); close(P.AC, 0.2);
  // B∩C = [.3,.8]×[0,.4] = .2; ABC = .2×.4 = .08
  close(P.BC, 0.2); close(P.ABC, 0.08);
  close(P.AuBuC, 0.5 + 0.3 + 0.4 - 0.12 - 0.2 - 0.2 + 0.08);
  // B sticking out of the square is clipped.
  close(eventGeometry({ a: 0.5, s: 0.9, b: 0.5, h: 1, c: 0 }).P.B, 0.1);
  // Empty B: conditional is undefined, never NaN.
  assert.equal(eventGeometry({ a: 0.5, s: 0.3, b: 0.5, h: 0, c: 0 }).P.AgB, null);
});

test('AC1: simulated counts lie inside the predeclared band', () => {
  assert.equal(BAND_Z, 4);
  for (const seed of SEEDS) {
    const r = byKey(run({ view: 1, n: 8000 }, { seed }));
    for (const k of ['pA', 'pB', 'pC', 'pAB', 'pAuB', 'pAuBuC', 'pAgB']) inBand(r[k]);
  }
  const empty = byKey(run({ view: 1, h: 0 }, { seed: 1 }));
  assert.equal(empty.pAgB.observed, null);
  assert.equal(empty.pAgB.theory, null);
});

test('AC2: Bernstein — pairwise independence holds exactly, mutual fails exactly', () => {
  const b = independenceCheck(MODELS.bernstein);
  assert.equal(b.N, 4);
  assert.deepEqual(b.counts, { A: 2, B: 2, C: 2, AB: 1, AC: 1, BC: 1, ABC: 1 });
  assert.equal(b.pairwise, true);
  assert.equal(b.tripleProduct, false); // 1/4 ≠ 1/8
  assert.equal(b.mutual, false);
  const out = byKey(run({ view: 2, model: 1 }, { seed: 5 }));
  assert.equal(out.pairwise.theory, 'yes');
  assert.equal(out.mutual.theory, 'no');
  for (const seed of SEEDS) {
    const r = byKey(run({ view: 2, model: 1, n: 8000 }, { seed }));
    for (const k of ['pA', 'pB', 'pC', 'pAB', 'pAC', 'pBC', 'pABC']) inBand(r[k]);
  }
});

test('lecture pin: a full-family product alone is not mutual independence', () => {
  const c = independenceCheck(MODELS.productOnly);
  assert.equal(c.N, 8);
  assert.equal(c.tripleProduct, true); // 1/8 = 1/2·1/2·1/2
  assert.equal(c.pairs.AB, false); // 1/2 ≠ 1/4
  assert.equal(c.mutual, false);
});

test('AC3: priors not summing to 1 are rejected, posteriors sum to 1', () => {
  assert.throws(() => checkHypotheses([0.5, 0.3, 0.3], [0.1, 0.1, 0.1]), /sum to 1\.1000/);
  assert.throws(() => totalProbability([0.5, 0.4], [1, 1]), /complete group/);
  assert.throws(() => run({ view: 3, q1: 0.5, q2: 0.5, q3: 0.2 }, { seed: 1 }), /not 1/);
  assert.throws(() => checkHypotheses([1.2, -0.2], [0.5, 0.5]), /\[0, 1\]/);
  checkHypotheses([0.1, 0.2, 0.7], [0, 0, 0]); // float sum within tolerance
  const post = posteriors([0.5, 0.3, 0.2], [0.02, 0.05, 0.1]);
  close(totalProbability([0.5, 0.3, 0.2], [0.02, 0.05, 0.1]), 0.045);
  close(post[0], 0.01 / 0.045); close(post[1], 0.015 / 0.045); close(post[2], 0.02 / 0.045);
  close(post.reduce((m, v) => m + v, 0), 1);
  for (const seed of SEEDS) {
    const r = byKey(run({ view: 3, n: 20000 }, { seed }));
    inBand(r.pA); inBand(r.post1); inBand(r.post2); inBand(r.post3);
  }
});

test('AC3: L2 die example — even face via total probability', () => {
  // Solution 2: B2 = {2}, B4 = {4}, B6 = {1,3,5,6}; P(A|B6) = 1/4.
  close(totalProbability([1 / 6, 1 / 6, 2 / 3], [1, 1, 1 / 4]), 0.5);
  // Solution 1 uses hypotheses {2},{4},{6} (Σ = 1/2); the complete group adds {1,3,5} with P(A|·) = 0.
  assert.throws(() => totalProbability([1 / 6, 1 / 6, 1 / 6], [1, 1, 1]));
  close(totalProbability([1 / 6, 1 / 6, 1 / 6, 1 / 2], [1, 1, 1, 0]), 0.5);
});

test('AC3: guessing student equals (1 − p)/(4p + 1) for m = 5', () => {
  for (const p of [0, 0.01, 0.25, 0.6, 0.99, 1]) close(guessingPosterior(p, 5), (1 - p) / (4 * p + 1), 1e-15);
  assert.equal(guessingPosterior(0, 5), 1);
  assert.equal(guessingPosterior(1, 5), 0);
  for (const seed of SEEDS) {
    const r = byKey(run({ view: 4, skill: 0.6, m: 5, n: 20000 }, { seed }));
    close(r.post.theory, 0.4 / 3.4, 1e-15);
    inBand(r.post); inBand(r.pCorrect);
  }
  const all = byKey(run({ view: 4, skill: 1, m: 5 }, { seed: 3 }));
  assert.equal(all.post.observed, 0);
});

test('per-view stations select their view regardless of the view slider', () => {
  const a = run({ view: 1 }, { seed: 4, station: 'bayes-guessing' });
  assert.equal(JSON.stringify(a), JSON.stringify(run({ view: 4 }, { seed: 4 })));
});

test('band: clipped to [0, 1] and omitted when too few outcomes are expected', () => {
  const tiny = byKey(run({ view: 1, n: 100, h: 0.01, b: 0.01 }, { seed: 1 }));
  assert.equal(tiny.pB.band, null);
  assert.equal(tiny.pAgB.band, null);
  const r = byKey(run({ view: 4, skill: 0.2, m: 10, n: 400 }, { seed: 1 }));
  assert.ok(r.pCorrect.band[0] >= 0 && r.pCorrect.band[1] <= 1);
  for (const view of [1, 2, 3, 4]) for (const x of run({ view, n: 100 }, { seed: 2 }).readouts)
    if (x.band) assert.ok(x.band[0] >= 0 && x.band[1] <= 1, x.key);
});

// #117: conditional probability as shrinking the world to B.
import { SQUARE_POINTS } from './kernel.mjs';
const cond = (q, seed = 1) => run({ a: 0.5, s: 0.3, b: 0.5, h: 0.6, n: 4000, ...q }, { seed, station: 'conditional' });

test('#117 exact P(A), P(B), P(AB), P(A|B) from the rectangles, in the live formula', () => {
  for (const [a, s, b, h] of [[0.5, 0.3, 0.5, 0.6], [0.2, 0, 1, 1], [0.7, 0.6, 0.6, 0.25], [1, 0.1, 0.3, 0.5]]) {
    const out = cond({ a, s, b, h });
    const bw = Math.min(1, s + b) - s, ox = Math.max(0, Math.min(a, s + bw) - s);
    const r = byKey(out);
    close(r.pA.theory, a, 1e-6);
    close(r.pB.theory, Number((bw * h).toPrecision(6)), 1e-9);
    close(r.pAB.theory, Number((ox * h).toPrecision(6)), 1e-9);
    close(r.pAgB.theory, Number((ox / bw).toPrecision(6)), 1e-9);
    assert.ok(out.formula[1].includes('\\dfrac{P(AB)}{P(B)}'), out.formula[1]);
    assert.deepEqual(out.square.B, [s, Math.min(1, s + b), 0, h]);
  }
  const zero = cond({ h: 0 });
  assert.equal(zero.square.P.AgB, null);
  assert.ok(zero.notes[0].includes('zero area'));
});

test('#117 the independence marker: on exactly when P(AB) = P(A)P(B)', () => {
  let on = 0, off = 0;
  for (let a = 0.05; a <= 0.95; a += 0.05) for (let s = 0; s <= 0.8; s += 0.1) for (const b of [0.2, 0.5]) {
    const out = cond({ a: +a.toFixed(2), s: +s.toFixed(2), b, h: 0.5 });
    const P = out.square.P, gap = P.AB - P.A * P.B;
    assert.equal(out.square.independent, Math.abs(gap) < 1e-9, `a ${a} s ${s} b ${b}`);
    out.square.independent ? on++ : off++;
  }
  assert.ok(on > 0 && off > 0, `${on} independent, ${off} dependent layouts`);
  // A = [0, 0.5] and B = [0.25, 0.75]: half of B lies in A, as half of Ω does.
  assert.equal(cond({ a: 0.5, s: 0.25, b: 0.5 }).square.independent, true);
  assert.equal(cond({ a: 0.5, s: 0.3, b: 0.5 }).square.independent, false);
  assert.match(byKey(cond({ a: 0.5, s: 0.25, b: 0.5 })).indep.convention, /independent/);
  // #604: small events that cannot happen together are dependent, although the gap is only -0.001.
  const small = cond({ a: 0.1, s: 0.5, b: 0.1, h: 0.1 });
  assert.equal(small.square.gap, -0.001);
  assert.equal(small.square.independent, false);
  assert.match(byKey(small).indep.convention, /dependent/);
  assert.doesNotMatch(byKey(small).indep.convention, /independent/);
});

test('#117 simulated frequencies converge to the exact values within 4 SE; same seed, same bytes', () => {
  for (const seed of SEEDS) {
    const out = cond({ n: 20000 }, seed), r = byKey(out);
    for (const k of ['pA', 'pB', 'pAB', 'pAgB']) inBand(r[k]);
    assert.equal(out.square.points.length, SQUARE_POINTS);
    out.square.points.forEach(([x, y], i) => {
      const inA = x < 0.5, inB = x >= 0.3 && x < 0.8 && y < 0.6;
      assert.equal(out.square.cls[i], (inA ? 1 : 0) + (inB ? 2 : 0));
    });
    const trace = out.series.find((s) => s.id === 'freqAgB');
    close(trace.y.at(-1), r.pAgB.observed, 1e-5);
    assert.equal(JSON.stringify(out), JSON.stringify(cond({ n: 20000 }, seed)));
  }
});

// #118: the living Bayes tree.
import { TREE_PARTICLES } from './kernel.mjs';
const tree = (q, seed = 1) => run({ q1: 0.5, q2: 0.3, q3: 0.2, l1: 0.2, l2: 0.5, l3: 0.9, n: 4000, ...q }, { seed, station: 'bayes-tree' });

test('#118 branch widths are the exact probabilities; the inverse tree holds the Bayes posteriors', () => {
  const t = tree({}).tree;
  close(t.pA, 0.5 * 0.2 + 0.3 * 0.5 + 0.2 * 0.9, 1e-12);
  t.joint.forEach((j, k) => close(j, t.priors[k] * t.lik[k], 1e-15));
  close(t.post.reduce((m, v) => m + v, 0), 1, 1e-12);
  posteriors(t.priors, t.lik).forEach((q, k) => close(t.post[k], q, 1e-12));
  // Typed priors that do not add up to 1 are scaled, and the note says so.
  const s = tree({ q1: 0.2, q2: 0.2, q3: 0.1 });
  s.tree.priors.forEach((q, k) => close(q, [0.4, 0.4, 0.2][k], 1e-12));
  assert.ok(s.notes[0].includes('scaled'));
  const none = tree({ l1: 0, l2: 0, l3: 0 });
  assert.equal(none.tree.post, null);
  assert.ok(none.formula[1].includes('not defined'));
  assert.throws(() => tree({ q1: 0, q2: 0, q3: 0 }), /positive/);
});

test('#118 particle shares match the exact branches within the fixture band; particles agree with the counts', () => {
  for (const seed of SEEDS) {
    const out = tree({ n: 20000 }, seed), r = byKey(out);
    for (const key of ['pA', 'prior1', 'prior2', 'prior3', 'post1', 'post2', 'post3']) inBand(r[key]);
    const t = out.tree;
    assert.equal(t.H.reduce((m, v) => m + v, 0), t.n);
    assert.equal(t.HA.reduce((m, v) => m + v, 0), t.A);
    assert.equal(t.particles.length, TREE_PARTICLES);
    // The drawn particles are the first ones counted: recount them independently.
    const small = tree({ n: TREE_PARTICLES }, seed).tree;
    assert.deepEqual(small.particles, t.particles);
    small.H.forEach((h, k) => assert.equal(h, t.particles.filter(([i]) => i === k).length));
    small.HA.forEach((h, k) => assert.equal(h, t.particles.filter(([i, a]) => i === k && a).length));
    assert.equal(JSON.stringify(out), JSON.stringify(tree({ n: 20000 }, seed)));
  }
});

// ---------- #89: observations arrive one by one and the tree reweights ----------
import { sequentialBayes, MAX_OBS } from './kernel.mjs';
/** Independent Bayes step: P(H_i | o) = P(H_i) P(o | H_i) / Σ_j P(H_j) P(o | H_j), with P(Ā | H) = 1 − P(A | H). */
const bayesStep = (prior, lik, o) => {
  const w = prior.map((q, i) => q * (o ? lik[i] : 1 - lik[i]));
  const s = w.reduce((m, v) => m + v, 0);
  return w.map((v) => v / s);
};
const view3 = (q, seed = 1) => run({ view: 3, q1: 0.5, q2: 0.3, q3: 0.2, l1: 0.2, l2: 0.5, l3: 0.9, obs: 10, truth: 3, n: 4000, ...q }, { seed });

test('#89 the Bayes view declares typed observations and the true hypothesis', () => {
  for (const st of ['bayes', 'bayes-hypotheses', 'bayes-tree']) {
    const ps = stations[st].params;
    const obs = ps.find((p) => p.key === 'obs'), truth = ps.find((p) => p.key === 'truth');
    assert.ok(obs && truth, st);
    assert.equal(obs.max, MAX_OBS);
    assert.deepEqual([truth.min, truth.max, truth.step], [1, 3, 1]);
  }
});

test('#89 AC2: each arriving observation reweights the tree by the Bayes formula to 1e-12', () => {
  for (const seed of SEEDS) {
    for (const [st, q] of [['bayes', {}], ['bayes-tree', {}], ['bayes', { q1: 0.1, q2: 0.1, q3: 0.8, l1: 0.95, l2: 0.4, l3: 0.03, truth: 1, obs: MAX_OBS }]]) {
      const out = st === 'bayes' ? view3(q, seed) : run({ q1: 0.5, q2: 0.3, q3: 0.2, l1: 0.2, l2: 0.5, l3: 0.9, obs: 10, truth: 3, n: 4000, ...q }, { seed, station: st });
      const { observe, priors, lik } = out.tree;
      assert.equal(observe.seq.length, q.obs ?? 10);
      assert.equal(observe.beliefs.length, observe.seq.length + 1);
      observe.beliefs[0].forEach((b, i) => close(b, priors[i], 1e-15));
      for (let j = 0; j < observe.seq.length; j++) {
        const expected = bayesStep(observe.beliefs[j], lik, observe.seq[j]);
        observe.beliefs[j + 1].forEach((b, i) => close(b, expected[i], 1e-12));
        close(observe.beliefs[j + 1].reduce((m, v) => m + v, 0), 1, 1e-12);
      }
      // The pure helper agrees with what the kernel reports.
      assert.deepEqual(sequentialBayes(priors, lik, observe.seq), observe.beliefs);
    }
  }
});

test('#89 AC2: observations come from the true hypothesis; the posterior of the truth grows over many observations', () => {
  let ones = 0, total = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const o = view3({ obs: MAX_OBS }, seed).tree.observe;
    ones += o.seq.reduce((m, v) => m + v, 0); total += o.seq.length;
  }
  const p = ones / total; // P(A | H_3) = 0.9
  assert.ok(Math.abs(p - 0.9) < BAND_Z * Math.sqrt(0.9 * 0.1 / total), `share of A ${p}`);
  const o = view3({ obs: MAX_OBS }, 5).tree.observe;
  assert.ok(o.beliefs.at(-1)[2] > o.beliefs[0][2]);
});

test('#89 AC2: an impossible observation stops the updates and says so', () => {
  // P(A | H_i) = 1 for all hypotheses but the truth's prior is zero: every observation is A, Ā never happens.
  const out = view3({ l1: 1, l2: 1, l3: 1, obs: 4 });
  assert.ok(out.tree.observe.seq.every((o) => o === 1));
  out.tree.observe.beliefs.forEach((b) => b.forEach((v, i) => close(v, out.tree.priors[i], 1e-15)));
  // A zero prior on the truth: Ā can arrive (l3 = 0.5) although no hypothesis with mass explains it.
  const odd = view3({ q1: 0.5, q2: 0.5, q3: 0, l1: 1, l2: 1, l3: 0.5, truth: 3, obs: 12 }, 2);
  const at = odd.tree.observe.seq.indexOf(0);
  assert.ok(at >= 0, 'the seed gives an Ā');
  assert.equal(odd.tree.observe.beliefs[at + 1], null);
  assert.ok(odd.notes.some((n) => n.includes('impossible')));
});

test('#89 AC3: total probability and Bayes are typeset with the typed numbers', () => {
  const out = view3({ obs: 0 });
  assert.ok(out.formula.some((l) => l.includes('P(A) = \\sum') && l.includes('0.5 \\cdot 0.2 + 0.3 \\cdot 0.5 + 0.2 \\cdot 0.9') && l.includes('0.43')), out.formula.join('\n'));
  assert.ok(out.formula.some((l) => l.includes('P(B_3 \\mid A) = \\dfrac{P(B_3)\\,P(A \\mid B_3)}{P(A)}') && l.includes('\\dfrac{0.18}{0.43}') && l.includes('0.4186')), out.formula.join('\n'));
  // With observations the last line is the update after the last one.
  const seq = view3({}).tree.observe.seq;
  const withObs = view3({});
  assert.ok(withObs.formula.at(-1).includes(`m = ${seq.length}`), withObs.formula.at(-1));
});

test('#89 AC4: the same inputs and seed give the same observations; view 3 numbers still match the earlier counts', () => {
  assert.equal(JSON.stringify(view3({}, 9)), JSON.stringify(view3({}, 9)));
  assert.notDeepEqual(view3({}, 10).tree.observe.seq, view3({}, 9).tree.observe.seq);
  // Observations use their own stream: the particle counts do not depend on how many observations are asked for.
  const a = byKey(view3({ obs: 0 }, 4)), b = byKey(view3({ obs: 20 }, 4));
  for (const k of ['pA', 'post1', 'post2', 'post3']) assert.equal(a[k].observed, b[k].observed);
});
