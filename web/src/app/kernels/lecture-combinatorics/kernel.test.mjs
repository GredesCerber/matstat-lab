// Discovery-only checks for #38. Run from this folder: node --test kernel.test.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  BAND_Z, LECTURE_N5, binom, emptyBoxes, enumerateEmptyBoxes, fraction, hypergeometric, identicalBallsInBoxes, meta, polynomialCoefficient,
  run, stations, urnCount, urnOutcomeProbability, urnOutcomes,
} from './kernel.mjs';
import { fixtureUint32 } from '../simulation-engine/engine.mjs';

const SEEDS = [1, 2, 3, 20261125, 4294967295];

/** Independent brute force: every ordered tuple of k numbers from n, then filtered or sorted per scheme. */
function bruteSamples(scheme, n, k) {
  const tuples = [];
  const cur = [];
  const rec = () => {
    if (cur.length === k) { tuples.push([...cur]); return; }
    for (let b = 0; b < n; b++) { cur.push(b); rec(); cur.pop(); }
  };
  rec();
  const distinct = (t) => new Set(t).size === t.length;
  const pool = scheme === 1 || scheme === 2 ? tuples.filter(distinct) : tuples;
  if (scheme === 0 || scheme === 1) return pool.map((t) => t.join(','));
  return [...new Set(pool.map((t) => [...t].sort((a, b) => a - b).join(',')))];
}

test('contract: meta, the urn station and run output shape', () => {
  assert.equal(meta.id, 'lecture-combinatorics');
  assert.deepEqual(meta.lectures, ['L1']);
  assert.ok(stations.urn);
  for (const view of [1, 2, 3]) {
    const out = run({ view }, { seed: 1 });
    assert.ok(Array.isArray(out.readouts) && out.readouts.length > 0);
    for (const r of out.readouts) assert.ok(r.key && r.label && r.convention, `view ${view} readout ${r.key}`);
    for (const s of out.series) assert.ok(['pmf', 'points', 'band'].includes(s.kind) && s.x.length === s.y.length);
    assert.ok(out.axes && Array.isArray(out.notes));
  }
});

test('AC1: every scheme count equals full enumeration for n ≤ 6, k ≤ 4', () => {
  let cases = 0;
  for (let scheme = 0; scheme < 4; scheme++) {
    for (let n = 1; n <= 6; n++) {
      for (let k = 0; k <= 4; k++) {
        const brute = bruteSamples(scheme, n, k);
        assert.equal(urnCount(scheme, n, k), BigInt(brute.length), `scheme ${scheme} n=${n} k=${k}`);
        if (brute.length > 0) {
          const listed = urnOutcomes(scheme, n, k).map((s) => s.join(','));
          assert.deepEqual([...listed].sort(), [...brute].sort(), `outcomes scheme ${scheme} n=${n} k=${k}`);
        }
        cases++;
      }
    }
  }
  assert.equal(cases, 120);
  // The kernel's own readout reports the enumerated count next to the exact one.
  const out = run({ view: 1, scheme: 2, n: 6, k: 3 });
  const c = out.readouts.find((r) => r.key === 'count');
  assert.deepEqual([c.observed, c.theory], [20, '20']);
});

test('AC2: combinations with repetition are C(n+k−1, k); the lecture C(n+k−1, k−1) is n identical balls in k boxes', () => {
  for (let n = 1; n <= 6; n++) for (let k = 1; k <= 4; k++) {
    assert.equal(urnCount(3, n, k), binom(n + k - 1, k));
    // Brute force of the other problem: k boxes, occupancies summing to n.
    let placements = 0;
    const rec = (box, left) => { if (box === k - 1) { placements++; return; } for (let c = 0; c <= left; c++) rec(box + 1, left - c); };
    rec(0, n);
    assert.equal(identicalBallsInBoxes(n, k), BigInt(placements), `n=${n} k=${k}`);
  }
  // They differ unless n = k: 3 draws from 2 numbers give 4 multisets; 2 identical balls in 3 boxes give 6.
  const out = run({ view: 1, scheme: 3, n: 2, k: 3 });
  const get = (key) => out.readouts.find((r) => r.key === key);
  assert.equal(get('count').theory, '4');
  assert.equal(get('cbar').theory, '4');
  assert.equal(get('lectureBoxes').theory, '6');
  assert.match(get('lectureBoxes').label, /identical balls in \$k\$ boxes/);
  // Multisets are not equally likely when drawn one at a time: their exact probabilities still sum to 1.
  for (let n = 1; n <= 6; n++) for (let k = 0; k <= 4; k++) {
    let p = 0n; const q = BigInt(n) ** BigInt(k);
    for (const s of urnOutcomes(3, n, k)) { const e = urnOutcomeProbability(3, n, k, s); assert.equal(e.q, q); p += e.p; }
    assert.equal(p, q, `n=${n} k=${k}`);
  }
});

test('unordered draws with replacement warn about unequal weights only when the weights differ', () => {
  for (const [n, k, weights, same] of [
    [3, 0, ['1'], null],
    [3, 1, ['1/3', '1/3', '1/3'], 1],
    [1, 4, ['1'], 1],
  ]) {
    const result = run({ view: 1, scheme: 3, n, k, R: 100 }, { seed: 7 });
    assert.deepEqual(result.urnSamples.map((item) => item.exact), weights);
    assert.equal(result.readouts.find((item) => item.key === 'same').theory, same);
    assert.ok(!result.readouts.some((item) => item.key === 'sameNaive'));
    assert.ok(result.notes.some((note) => note.includes('all possible multisets are equally likely')));
  }
  const nonuniform = run({ view: 1, scheme: 3, n: 3, k: 2, R: 100 }, { seed: 7 });
  assert.deepEqual([...new Set(nonuniform.urnSamples.map((item) => item.exact))], ['1/9', '2/9']);
  assert.equal(nonuniform.readouts.find((item) => item.key === 'same').theory, 0.333333);
  assert.equal(nonuniform.readouts.find((item) => item.key === 'sameNaive').theory, 0.5);
  assert.ok(nonuniform.notes.some((note) => note.includes('not equally likely')));
});

test('AC3: the hypergeometric PMF (L1 ex. 8) sums to 1 and matches exact rationals from enumeration', () => {
  for (const [n, k, r] of [[10, 4, 4], [8, 3, 5], [12, 7, 6], [6, 6, 3], [9, 0, 4], [7, 2, 7]]) {
    const { p, q } = hypergeometric(n, k, r);
    assert.equal(p.reduce((a, b) => a + b, 0n), q, `sum n=${n} k=${k} r=${r}`);
    // Enumerate every r-subset of n numbered balls; balls 0 … k−1 are red.
    const counts = new Array(r + 1).fill(0n);
    const rec = (start, left, red) => { if (left === 0) { counts[red]++; return; } for (let b = start; b <= n - left; b++) rec(b + 1, left - 1, red + (b < k ? 1 : 0)); };
    rec(0, r, 0);
    assert.deepEqual(p, counts, `pmf n=${n} k=${k} r=${r}`);
  }
  const out = run({ view: 2, N: 10, K: 4, r: 4, s: 2 });
  assert.deepEqual(out.pmf, ['1/14', '8/21', '3/7', '4/35', '1/210']);
  assert.equal(out.readouts.find((x) => x.key === 'ps').exact, '3/7');
  assert.equal(out.readouts.find((x) => x.key === 'sum').theory, '1');
});

test('AC4: n = 5 balls in 5 boxes, empty boxes equal the lecture values and 5^5 enumeration', () => {
  const { p, q } = emptyBoxes(5, 5);
  assert.equal(q, 3125n);
  assert.deepEqual(p.map((v) => fraction(v, q)), LECTURE_N5);
  assert.deepEqual(LECTURE_N5, ['24/625', '48/125', '12/25', '12/125', '1/625']);
  assert.deepEqual(enumerateEmptyBoxes(5, 5).map(BigInt), p);
  // The general formula against enumeration for other small n, m.
  for (let n = 1; n <= 6; n++) for (let m = 1; m <= 6; m++) {
    const e = emptyBoxes(n, m);
    assert.deepEqual(enumerateEmptyBoxes(n, m).map(BigInt), e.p, `n=${n} m=${m}`);
  }
  // Polynomial coefficients over all occupancy vectors of 5 balls in 5 boxes add up to 5^5 (formula 4).
  let total = 0n;
  const occ = [];
  const rec = (box, left) => { if (box === 4) { total += polynomialCoefficient([...occ, left]); return; } for (let c = 0; c <= left; c++) { occ.push(c); rec(box + 1, left - c); occ.pop(); } };
  rec(0, 5);
  assert.equal(total, 3125n);
  const out = run({ view: 3, balls: 5, boxes: 5 });
  assert.deepEqual(out.readouts.filter((r) => r.lecture).map((r) => [r.exact, r.lecture]), LECTURE_N5.map((v) => [v, v]));
});

test('AC3/AC4: seeded frequencies stay inside the predeclared bands', () => {
  let checked = 0;
  for (const seed of SEEDS) {
    for (const params of [{ view: 2, N: 10, K: 4, r: 4, R: 5000 }, { view: 3, balls: 5, boxes: 5, R: 5000 }, { view: 1, scheme: 3, n: 3, k: 2, R: 5000 }]) {
      const out = run(params, { seed });
      const freq = out.series.find((s) => s.id === 'freq');
      const b = out.series.find((s) => s.id === 'band');
      if (b) b.x.forEach((x, j) => { const f = freq.y[freq.x.indexOf(x)]; assert.ok(f >= b.y[j] && f <= b.y2[j], `seed ${seed} ${JSON.stringify(params)} x=${x}: ${f}`); checked++; });
      for (const r of out.readouts) if (r.band) { assert.ok(r.observed >= r.band[0] && r.observed <= r.band[1], `seed ${seed} ${r.key}`); checked++; }
    }
  }
  assert.ok(checked > 50);
  assert.equal(BAND_Z, 4);
});

test('AC5: same params and seed give byte-identical JSON; no Math.random, no DOM', () => {
  for (const params of [{ view: 1 }, { view: 1, scheme: 1, n: 5, k: 3 }, { view: 2 }, { view: 3, balls: 7, boxes: 4 }]) {
    assert.equal(JSON.stringify(run(params, { seed: 42 })), JSON.stringify(run(params, { seed: 42 })));
  }
  assert.notEqual(JSON.stringify(run({ view: 3 }, { seed: 1 })), JSON.stringify(run({ view: 3 }, { seed: 2 })));
  const src = readFileSync(new URL('./kernel.mjs', import.meta.url), 'utf8');
  assert.ok(!/Math\.random|document\.|window\./.test(src));
});

// ---------- the recorded trial (#356) ----------
const TRIAL_CASES = [
  { view: 1, scheme: 0, n: 3, k: 2 }, { view: 1, scheme: 1, n: 4, k: 2 }, { view: 1, scheme: 2, n: 5, k: 3 }, { view: 1, scheme: 3, n: 3, k: 2 },
  { view: 1, scheme: 3, n: 3, k: 1 }, { view: 1, scheme: 1, n: 1, k: 1 }, { view: 1, scheme: 3, n: 3, k: 0 }, { view: 1, scheme: 1, n: 2, k: 3 }, { view: 1, scheme: 0, n: 12, k: 8 },
  { view: 2, N: 10, K: 4, r: 4, s: 2 }, { view: 2, N: 10, K: 4, r: 4, s: 0 }, { view: 2, N: 5, K: 5, r: 3, s: 3 },
  { view: 3, balls: 5, boxes: 5 }, { view: 3, balls: 2, boxes: 4 }, { view: 3, balls: 6, boxes: 2 },
];
const u01 = (seed, stream, idx) => (fixtureUint32(seed, stream, idx, 0x0c38) + 0.5) / 2 ** 32;

test('trial: same params and seed give an identical trial; it has the documented shape for every view', () => {
  for (const params of TRIAL_CASES) {
    for (const seed of SEEDS) {
      const a = run(params, { seed }).trial;
      assert.deepEqual(a, run(params, { seed }).trial);
      assert.equal(a.view, params.view);
      assert.equal(typeof a.matched, 'boolean');
      assert.ok('sample' in a && 'target' in a && typeof a.label === 'string');
    }
  }
});

test('trial view 1: the sample is repetition 0, the target is "all k numbers equal" (event of the `same` counter)', () => {
  for (const params of TRIAL_CASES.filter((c) => c.view === 1)) {
    for (const seed of SEEDS) {
      const out = run(params, { seed });
      const { sample, matched, target } = out.trial;
      assert.equal(target.event, 'all-equal');
      const { scheme, n, k } = params;
      if (urnCount(scheme, n, k) === 0n) { assert.equal(sample, null); assert.equal(matched, false); continue; }
      assert.equal(sample.length, k);
      // Independent replay of repetition 0 (stream 1, indices t).
      let expected;
      if (scheme === 0 || scheme === 3) expected = Array.from({ length: k }, (_, t) => Math.min(n - 1, Math.floor(u01(seed, 1, t) * n)));
      else {
        const a = Array.from({ length: n }, (_, j) => j);
        for (let t = 0; t < k; t++) { const r = t + Math.min(n - t - 1, Math.floor(u01(seed, 1, t) * (n - t))); [a[t], a[r]] = [a[r], a[t]]; }
        expected = a.slice(0, k);
      }
      if (scheme >= 2) expected.sort((x, y) => x - y);
      assert.deepEqual(sample, expected, `${JSON.stringify(params)} seed ${seed}`);
      assert.equal(matched, k > 0 && sample.every((b) => b === sample[0]));
      // Agreement with the counters: repetition 0 was counted, so its sample has at least one observed hit.
      if (out.urnSamples.length) assert.ok(out.urnSamples.find((u) => u.sample.join(',') === sample.join(',')).observed >= 1);
    }
  }
  assert.equal(run({ view: 1, scheme: 3, n: 3, k: 1 }, { seed: 1 }).trial.matched, true);
  assert.equal(run({ view: 1, scheme: 3, n: 3, k: 0 }, { seed: 1 }).trial.matched, false);
  // Both outcomes occur across seeds, so the flag is not a constant.
  const flags = new Set([...SEEDS, 4, 5, 6, 7, 8, 9].map((seed) => run({ view: 1, scheme: 0, n: 2, k: 2 }, { seed }).trial.matched));
  assert.deepEqual([...flags].sort(), [false, true]);
});

test('trial view 2: red count of repetition 0, target s (the event A_s), matched iff red === s', () => {
  for (const params of TRIAL_CASES.filter((c) => c.view === 2)) {
    for (const seed of SEEDS) {
      const out = run(params, { seed });
      const { N, K, r, s } = params;
      const a = Array.from({ length: N }, (_, j) => j);
      let red = 0;
      for (let t = 0; t < r; t++) { const j = t + Math.min(N - t - 1, Math.floor(u01(seed, 2, t) * (N - t))); [a[t], a[j]] = [a[j], a[t]]; if (a[t] < K) red++; }
      assert.equal(out.trial.sample, red);
      assert.equal(out.trial.target, s);
      assert.equal(out.trial.matched, red === s);
      // Counter agreement: that red count was observed at least once in the frequencies.
      assert.ok(out.series.find((x) => x.id === 'freq').y[red] > 0);
    }
  }
});

test('trial view 3: placement of repetition 0, target "no empty box" (e = 0, the `empty0` counter)', () => {
  for (const params of TRIAL_CASES.filter((c) => c.view === 3)) {
    for (const seed of SEEDS) {
      const out = run(params, { seed });
      const { balls, boxes } = params;
      const placed = Array.from({ length: balls }, (_, b) => Math.min(boxes - 1, Math.floor(u01(seed, 3, b) * boxes)));
      const empty = boxes - new Set(placed).size;
      assert.deepEqual(out.trial.sample, { boxes: placed, empty });
      assert.equal(out.trial.target, 0);
      assert.equal(out.trial.matched, empty === 0);
      assert.ok(out.series.find((x) => x.id === 'freq').y[empty] > 0);
    }
  }
  // Fewer balls than boxes: some box is always empty, so the target can never match.
  assert.equal(run({ view: 3, balls: 2, boxes: 4 }, { seed: 1 }).trial.matched, false);
});

test('trial: every existing output is byte-identical to the pre-change kernel (sha256 of JSON minus `trial` and the #551 `urnTrial`)', () => {
  // Recorded by running the unmodified kernel before #356 was implemented: [params, seed, first 16 hex of sha256].
  const SNAPSHOT = [
    ['{"view":1,"scheme":0,"n":3,"k":2}', 1, '1dfb5773d0fe20af'],
    ['{"view":1,"scheme":1,"n":4,"k":2}', 1, '889232093fb4ffac'],
    ['{"view":1,"scheme":2,"n":5,"k":3}', 1, '43c8c166ce65d3dd'],
    ['{"view":1,"scheme":3,"n":3,"k":2}', 1, '2af94289df52c1a9'],
    ['{"view":1,"scheme":1,"n":2,"k":3}', 1, 'bd2bc70f4bdb8fb7'],
    ['{"view":1,"scheme":3,"n":3,"k":0}', 1, 'ecc2edbd27f50ca1'],
    ['{"view":1,"scheme":0,"n":12,"k":8}', 1, '5fbd548eeeecfce7'],
    ['{"view":2,"N":10,"K":4,"r":4,"s":2}', 1, '7b7c56c612ed56be'],
    ['{"view":2,"N":10,"K":4,"r":4,"s":0}', 1, '06a6478ed30278f9'],
    ['{"view":2,"N":5,"K":5,"r":3,"s":3}', 1, '8b42ef47d45e3019'],
    ['{"view":3,"balls":5,"boxes":5}', 1, '70a1eb0e4875a9d1'],
    ['{"view":3,"balls":2,"boxes":4}', 1, '54dedbd04fa49c34'],
    ['{"view":1,"scheme":0,"n":3,"k":2}', 20261125, 'a0bf4eb3ec92f1d7'],
    ['{"view":1,"scheme":1,"n":4,"k":2}', 20261125, '689adeeaf310051f'],
    ['{"view":1,"scheme":2,"n":5,"k":3}', 20261125, 'a26368915ac66a38'],
    ['{"view":1,"scheme":3,"n":3,"k":2}', 20261125, '184425daea2f90e3'],
    ['{"view":1,"scheme":1,"n":2,"k":3}', 20261125, 'bd2bc70f4bdb8fb7'],
    ['{"view":1,"scheme":3,"n":3,"k":0}', 20261125, 'ecc2edbd27f50ca1'],
    ['{"view":1,"scheme":0,"n":12,"k":8}', 20261125, '5fbd548eeeecfce7'],
    ['{"view":2,"N":10,"K":4,"r":4,"s":2}', 20261125, '571202684c397b25'],
    ['{"view":2,"N":10,"K":4,"r":4,"s":0}', 20261125, '6d2b157b12447619'],
    ['{"view":2,"N":5,"K":5,"r":3,"s":3}', 20261125, '8b42ef47d45e3019'],
    ['{"view":3,"balls":5,"boxes":5}', 20261125, '42e667c5baf3d1e4'],
    ['{"view":3,"balls":2,"boxes":4}', 20261125, '3d0d8d78b5ecbe82'],
  ];
  for (const [params, seed, hash] of SNAPSHOT) {
    const { trial, urnTrial, ...rest } = run(JSON.parse(params), { seed });
    assert.ok(trial);
    assert.equal(createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 16), hash, `${params} seed ${seed}`);
  }
});

// ---------- #89: your own urn, up to six colours, with or without replacement ----------
import { URN_SAMPLES, binomialPmf } from './kernel.mjs';
const close = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);
const own = (q, seed = 1) => run({ view: 4, c1: 5, c2: 3, c3: 2, c4: 0, c5: 0, c6: 0, replace: 0, draws: 5, focus: 1, R: 4000, ...q }, { seed });

/** Independent check: every ordered sequence of r balls, weighted, counting balls of colour f. */
function bruteColourLaw(counts, r, replace, f) {
  const balls = counts.flatMap((c, i) => Array(c).fill(i));
  const N = balls.length, law = new Array(r + 1).fill(0);
  let total = 0;
  const rec = (depth, used, hits) => {
    if (depth === r) { law[hits]++; total++; return; }
    for (let b = 0; b < N; b++) {
      if (!replace && used.has(b)) continue;
      used.add(b); rec(depth + 1, used, hits + (balls[b] === f ? 1 : 0)); if (!replace) used.delete(b); else used.delete(b);
    }
  };
  rec(0, new Set(), 0);
  return law.map((v) => v / total);
}

test('#89 the default urn station opens on your own urn; the view chips list it', () => {
  const view = stations.urn.params.find((p) => p.key === 'view');
  assert.equal(view.default, 4);
  assert.equal(view.max, 4);
  assert.ok(/4 your own urn/.test(view.label));
  for (const key of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'replace', 'draws', 'focus']) {
    const p = stations.urn.params.find((q) => q.key === key);
    assert.ok(p, key);
    assert.deepEqual(p.when, { view: [4] }, key);
  }
  const out = run({}, { seed: 1 });
  assert.ok(out.urn, 'default run is the own urn');
});

test('#89 AC1: the exact law of a colour count is hypergeometric without and binomial with replacement', () => {
  for (const counts of [[5, 3, 2, 0, 0, 0], [1, 1, 1, 1, 1, 1], [4, 0, 2, 0, 0, 1]]) {
    for (const replace of [0, 1]) {
      for (const focus of [1, 3, 6]) {
        const r = 4;
        const q = Object.fromEntries(counts.map((c, i) => [`c${i + 1}`, c]));
        const out = own({ ...q, replace, draws: r, focus, R: 100 });
        const exact = out.series.find((s) => s.id === 'pmf');
        const brute = bruteColourLaw(counts, r, replace, focus - 1);
        exact.y.forEach((y, s) => close(y, brute[s], 1e-6));
        assert.equal(out.urn.law.length, r + 1);
        // The exact fractions themselves, compared with the brute force to 1e-12.
        out.urn.law.forEach((frac, s) => { const [p, d = '1'] = frac.split('/'); close(Number(p) / Number(d), brute[s], 1e-12); });
      }
    }
  }
  // The closed forms: C(m,s)C(N−m,r−s)/C(N,r) and C(r,s)(m/N)^s(1−m/N)^(r−s).
  const h = hypergeometric(10, 5, 5);
  assert.deepEqual(own({}).urn.law, h.p.map((v) => fraction(v, h.q)));
  const b = binomialPmf(10, 5, 5);
  assert.deepEqual(own({ replace: 1 }).urn.law, b.p.map((v) => fraction(v, b.q)));
});

test('#89 AC1: simulated frequencies converge to the exact values and stay inside the band', () => {
  let checked = 0;
  for (const seed of SEEDS) {
    for (const replace of [0, 1]) {
      const out = own({ replace, R: 20000 }, seed);
      const exact = out.series.find((s) => s.id === 'pmf'), freq = out.series.find((s) => s.id === 'freq'), b = out.series.find((s) => s.id === 'band');
      assert.ok(b, 'a band is drawn at R = 20000');
      b.x.forEach((x, j) => { const f = freq.y[freq.x.indexOf(x)]; assert.ok(f >= b.y[j] && f <= b.y2[j], `seed ${seed} s=${x}: ${f}`); checked++; });
      for (const r of out.readouts) if (r.band) { assert.ok(r.observed >= r.band[0] && r.observed <= r.band[1], `seed ${seed} ${r.key}`); checked++; }
      // Convergence: the largest gap shrinks as R grows (summed over seeds below).
      assert.equal(freq.y.reduce((m, v) => m + v, 0).toFixed(6), '1.000000');
      assert.equal(exact.y.length, freq.y.length);
    }
  }
  assert.ok(checked > 40);
  const gap = (R) => SEEDS.reduce((m, seed) => {
    const out = own({ R }, seed), e = out.series.find((s) => s.id === 'pmf').y, f = out.series.find((s) => s.id === 'freq').y;
    return m + Math.max(...e.map((v, j) => Math.abs(v - f[j])));
  }, 0);
  assert.ok(gap(20000) < gap(200), 'frequencies approach the exact law as R grows');
});

test('#89 AC1: the drawn samples are real draws: colours exist, no ball twice without replacement', () => {
  for (const seed of SEEDS) {
    const out = own({ c4: 1, replace: 0, draws: 11 }, seed);
    const u = out.urn;
    assert.deepEqual(u.counts, [5, 3, 2, 1, 0, 0]);
    assert.equal(u.samples.length, URN_SAMPLES);
    for (const s of u.samples) {
      assert.equal(s.balls.length, 11);
      assert.equal(new Set(s.balls).size, 11, 'without replacement every ball leaves once');
      s.balls.forEach((b, t) => assert.equal(s.colours[t], b < 5 ? 0 : b < 8 ? 1 : b < 10 ? 2 : 3));
    }
    const w = own({ replace: 1, draws: 12 }, seed).urn;
    assert.ok(w.samples.some((s) => new Set(s.balls).size < s.balls.length), 'with replacement a ball can come back');
  }
});

test('#89 AC1: up to six colours; an empty urn and too many draws are handled', () => {
  const six = own({ c1: 2, c2: 2, c3: 2, c4: 2, c5: 2, c6: 2, focus: 6, draws: 3 });
  assert.equal(six.urn.counts.length, 6);
  close(six.readouts.find((r) => r.key === 'mean6').theory, 3 * 2 / 12, 1e-12);
  assert.throws(() => own({ c1: 0, c2: 0, c3: 0 }), /empty/);
  // Without replacement no more than N balls can be drawn: r is clamped and the note says so.
  const few = own({ c1: 2, c2: 1, c3: 0, draws: 9 });
  assert.equal(few.urn.r, 3);
  assert.ok(few.notes.some((n) => n.includes('only 3 balls')));
  // With replacement the same urn allows 9 draws.
  assert.equal(own({ c1: 2, c2: 1, c3: 0, draws: 9, replace: 1 }).urn.r, 9);
});

test('#89 AC1: the formula panel substitutes the typed numbers', () => {
  const out = own({});
  assert.ok(out.formula.some((l) => l.includes('C_{5}^{s}') && l.includes('C_{5}^{5 - s}') && l.includes('C_{10}^{5}')), out.formula.join('\n'));
  const w = own({ replace: 1 });
  assert.ok(w.formula.some((l) => l.includes('C_{5}^{s}') && l.includes('\\tfrac{5}{10}')), w.formula.join('\n'));
});

test('#89 AC4: the same inputs and seed give the same draw sequence', () => {
  for (const replace of [0, 1]) {
    const a = own({ replace }, 77), b = own({ replace }, 77);
    assert.equal(JSON.stringify(a), JSON.stringify(b));
    assert.notDeepEqual(own({ replace }, 78).urn.samples, a.urn.samples);
  }
});

test('trial view 4 (#89 urn): repetition 0, target colour = focus, hits = X of that sample, matched iff hits > 0', () => {
  for (const replace of [0, 1]) {
    for (const seed of SEEDS) {
      const out = own({ replace, R: 400 }, seed);
      const { sample, target, matched } = out.trial;
      assert.equal(out.trial.view, 4);
      assert.deepEqual({ balls: sample.balls, colours: sample.colours }, out.urn.samples[0]);
      assert.deepEqual(target, { colour: out.urn.focus + 1 });
      assert.equal(sample.hits, sample.colours.filter((c) => c === out.urn.focus).length);
      assert.equal(matched, sample.hits > 0);
      assert.deepEqual(out.trial, own({ replace, R: 400 }, seed).trial);
      // Counter agreement: X of repetition 0 was observed in the frequencies.
      assert.ok(out.series.find((x) => x.id === 'freq').y[sample.hits] > 0);
    }
  }
});
