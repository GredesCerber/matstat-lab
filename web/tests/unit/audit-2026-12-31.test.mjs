// Regression tests for the defects found in the review of 31 December 2026 that #600-#604 do not cover.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileDictionary, englishLeft, translateText } from '../../src/app/i18n/translate.mjs';

const app = new URL('../../src/app/', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, app), 'utf8'));
const kernel = (id) => import(new URL(`kernels/${id}/kernel.mjs`, app).href);
const russian = (id) => {
  const dict = compileDictionary(json('content/i18n/ru/kernels/_common.json'), json(`content/i18n/ru/kernels/${id}.json`));
  return (text) => translateText(text, dict);
};
const defaults = (k, station) => Object.fromEntries(k.stations[station].params.map((p) => [p.key, p.default]));

test('a message for settings the sliders can reach is shown in Russian', async () => {
  const thrown = [
    ['lecture-conditional-bayes', 'bayes-tree', { q1: 0, q2: 0, q3: 0 }],
    ['lecture-distribution-explorer', 'distribution', { law: 1, lo: 2, hi: 2 }],
  ];
  for (const [id, station, set] of thrown) {
    const k = await kernel(id);
    let message = null;
    try { k.run({ ...defaults(k, station), ...set }, { seed: 7, station }); } catch (error) { message = error.message; }
    assert.ok(message, `${station} accepts ${JSON.stringify(set)}`);
    // The station prints this message as plain text: an untranslated one keeps its words, a formula would show its dollar signs.
    assert.match(russian(id)(message), /[А-Яа-я]/, message);
    assert.doesNotMatch(russian(id)(message), /\$/, message);
  }
  const k = await kernel('lecture-estimation-intervals');
  const params = { ...defaults(k, 'homogeneity'), n1: 50, n2: 50, p1: 0.01, p2: 0.01, R: 500 };
  const note = k.run(params, { seed: 7, station: 'homogeneity' }).notes.find((n) => n.includes('left out'));
  assert.ok(note, 'no degenerate replicate in this run');
  assert.deepEqual(englishLeft(russian('lecture-estimation-intervals')(note)), [], note);
});

test('lecture 4: the overlap of the strips is written as max(0, a + b - 1), true for disjoint strips too', () => {
  const step = json('content/lectures/L04.json').steps.find((s) => s.figure?.beat === 'additive' && s.live?.some((l) => l.includes('exAB')));
  // The chip "disjoint again" sets a = 0.3, b = 0.5: the overlap is 0, but a + b - 1 = -0.2.
  assert.ok(step.whatIf.some((w) => step.figure.params.a + w.params.b < 1), 'the step offers disjoint strips');
  assert.match(step.live.find((l) => l.includes('exAB')), /\\lv\{exAB\}\{\\max\(0,\\; a \+ b - 1\)\} = \\lres\{exAB\}/);
});

test('the t-test power never exceeds 1, so the type II error is never shown as -0.000', async () => {
  const k = await kernel('lecture-hypothesis-tests');
  for (const n of [2, 10, 17, 78, 200])
    for (const d of [0, 0.5, 2, 40, 200])
      for (const tail of k.TAILS) {
        const power = k.tPower(d, n, 0.05, tail);
        assert.ok(power >= 0 && power <= 1, `n = ${n}, d = ${d}, ${tail}: ${power}`);
      }
  const params = { ...defaults(k, 'testing'), sigmaKnown: 0, a0: -9.75, mu: 9, sigma: 0.1, n: 78, alpha: 0.001, tail: 0 };
  const { formula } = k.run(params, { seed: 7, station: 'testing' });
  assert.ok(!formula.some((f) => f.includes('-0.000')), formula.join('\n'));
});

test('a formula with the CDF from minus infinity says so where the lectures count Laplace\'s function from 0', async () => {
  const bernoulli = await kernel('lecture-bernoulli-approximations');
  const design = bernoulli.run({ ...defaults(bernoulli, 'bernoulli'), view: 1 }, { seed: 7, station: 'bernoulli' });
  const l3 = design.notes.find((n) => n.startsWith('L3:'));
  assert.match(l3, /2\\Phi\(.*\) - 1\$.*CDF from \$-\\infty\$/);
  const moments = await kernel('lecture-random-vectors');
  const rule = moments.run(defaults(moments, 'moments'), { seed: 7, station: 'moments' }).notes.find((n) => n.startsWith('The $3\\sigma$ rule (formula'));
  assert.match(rule, /CDF from \$-\\infty\$/);
  assert.doesNotMatch(rule, /L6 writes "/); // lecture 6 of the app writes 2Φ(3) = 0.9973
  for (const [id, text] of [['lecture-bernoulli-approximations', l3], ['lecture-random-vectors', rule]])
    assert.deepEqual(englishLeft(russian(id)(text)), [], text);
});

const readout = (out, key) => out.readouts.find((r) => r.key === key);
/** Every text of a station that the Russian page would show partly in English. */
const leftInEnglish = (id, out) => [...out.notes, ...out.readouts.flatMap((r) => [r.label, r.convention])]
  .filter((t) => typeof t === 'string' && englishLeft(russian(id)(t)).length);

test('arrangements with k > n answer at once: there are none, so nothing is enumerated', async () => {
  const k = await kernel('lecture-outcome-space');
  const station = Object.keys(k.stations).find((s) => k.stations[s].params.some((p) => p.key === 'scheme'));
  // Before the fix this walked about e·11! ≈ 10⁸ branches here (7 s) and never ended from n = 13 on; the sliders go to 25.
  const start = performance.now();
  const out = k.run({ ...defaults(k, station), scheme: 1, n: 11, k: 12 }, { seed: 7, station });
  assert.ok(performance.now() - start < 1000, `${performance.now() - start} ms`);
  assert.ok(out.readouts.length > 0);
});

test('a one-sided H1 is false on the other side of H0: no power and no type II error there', async () => {
  const k = await kernel('lecture-hypothesis-tests');
  const wrong = [['testing', { tail: 1, mu: -0.5 }], ['testing', { tail: 2, mu: 0.5 }], ['mean', { tail: 1, mu: -0.5 }],
    ['proportion', { tail: 1, p0: 0.3, p: 0.2 }], ['variances', { tail: 1, rho: 0.5 }]];
  for (const [station, set] of wrong) {
    const out = k.run({ ...defaults(k, station), ...set }, { seed: 7, station });
    for (const key of ['power', 'beta']) assert.deepEqual([readout(out, key).observed, readout(out, key).theory], [null, null], `${station} ${key}`);
    assert.match(readout(out, 'power').convention, /outside both/);
    assert.deepEqual(leftInEnglish('lecture-hypothesis-tests', out), []);
    // Nothing else in the view speaks of a true H1 either: the shaded beta and power areas are empty.
    for (const s of out.series.filter((b) => /^(beta|power-(left|right))$/.test(b.id))) assert.ok(s.y2.every((v) => v === 0), `${station} ${s.id}`);
    assert.equal(readout(out, 'z-vs-t'), undefined);
    if (station !== 'testing') continue;
    assert.equal(out.decisions.truth, 0, 'the decision table must not count H1 as true');
    assert.match(out.formula[1], /H_1 \\text\{ is false/);
    assert.match(russian('lecture-hypothesis-tests')(out.formula[1]), /H_1 \\text\{ неверна/);
  }
  const atNull = k.run({ ...defaults(k, 'testing'), mu: 0, a0: 0 }, { seed: 7, station: 'testing' });
  assert.equal(readout(atNull, 'z-vs-t'), undefined, 'no power of any test at a = a0');
  // On its own side, and with a two-sided H1 on either side, the power stays.
  for (const set of [{ tail: 1, mu: 0.5 }, { tail: 2, mu: -0.5 }, { tail: 0, mu: -0.5 }])
    assert.ok(readout(k.run({ ...defaults(k, 'testing'), ...set }, { seed: 7, station: 'testing' }), 'power').theory > 0.05);
  const { errorsOf } = await import(new URL('lectures/figures/test-model.mjs', app).href);
  assert.equal(errorsOf({ n: 16, d: -0.5, alpha: 0.05, tail: 1 }).beta, null, 'the figure of lecture 12');
  assert.ok(errorsOf({ n: 16, d: -0.5, alpha: 0.05, tail: 0 }).beta > 0);
  assert.ok(errorsOf({ n: 16, d: -0.5, alpha: 0.05, tail: 1 }).reject < 0.001, 'the marker stays on the power curve');
});

test('the note on the power of the proportion test allows the drop that a discrete m causes', async () => {
  const k = await kernel('lecture-hypothesis-tests');
  assert.ok(k.proportionPower(51, 0.1, 0.12, 0.01, 'right') < k.proportionPower(50, 0.1, 0.12, 0.01, 'right'), 'one more trial, less power');
  const note = k.run(defaults(k, 'proportion'), { seed: 7, station: 'proportion' }).notes.find((n) => n.startsWith('Power'));
  assert.doesNotMatch(note, /grows with \$\|p - p_0\|\$ and with \$n\$/);
  assert.match(note, /can also lower it/);
});

test('a region balanced about a gives a biased sample without a bias of the mean', async () => {
  const k = await kernel('lecture-sampling-goodness-of-fit');
  const out = k.run({ ...defaults(k, 'sample'), law: 0, view: 2, lo: 0, hi: 2, n: 200 }, { seed: 1, station: 'sample' });
  // N(1, 1) cut to [0, 2]: M = 1, D = 1 − 2φ(1)/(2Φ(1) − 1) = 0.291125, so the mean error at n = 1000 is σ√(2/(πn)).
  assert.ok(Math.abs(readout(out, 'errB').theory - Math.sqrt((2 * 0.291125) / (Math.PI * 1000))) < 1e-7, String(readout(out, 'errB').theory));
  assert.ok(Math.abs(readout(out, 'errB').observed / readout(out, 'errB').theory - 1) < 0.35);
  assert.ok(!out.notes.some((n) => /not at \$a = |stops at the bias/.test(n)), out.notes.join('\n'));
  assert.deepEqual(leftInEnglish('lecture-sampling-goodness-of-fit', out), []);
  // A nearly balanced region: the mean of |N(b, D/n)|, not the bias alone (0.0012 against a simulated 0.024).
  const near = k.run({ ...defaults(k, 'sample'), law: 0, view: 2, lo: -2, hi: 4.1, n: 200 }, { seed: 1, station: 'sample' });
  assert.ok(Math.abs(readout(near, 'errB').theory - 0.025) < 5e-4, String(readout(near, 'errB').theory));
  // The whole population: the second sample is as good as the first.
  const whole = k.run({ ...defaults(k, 'sample'), law: 1, view: 2, lo: -1, hi: 3, n: 200 }, { seed: 1, station: 'sample' });
  assert.ok(!whole.notes.some((n) => /not at|not representative/.test(n)), whole.notes.join('\n'));
  assert.doesNotMatch(readout(whole, 's2B').convention, /instead/);
  for (const custom of ['2x on [0, 1]', '1/sqrt(x) on [0, 1]']) {
    const typed = k.run({ ...defaults(k, 'sample'), law: 3, custom, view: 2, lo: -3, hi: 7, n: 200 }, { seed: 1, station: 'sample' });
    assert.ok(Number.isFinite(readout(typed, 'errB').theory) && !typed.formula.join().includes('NaN'), custom);
    assert.match(readout(typed, 'errB').convention, /falls with/, custom);
  }
  assert.deepEqual([...leftInEnglish('lecture-sampling-goodness-of-fit', near), ...leftInEnglish('lecture-sampling-goodness-of-fit', whole)], []);
  const shifted = k.run({ ...defaults(k, 'sample'), law: 0, view: 2, lo: 0, hi: 3, n: 200 }, { seed: 1, station: 'sample' });
  assert.ok(shifted.notes.some((n) => n.includes('stops at the bias')));
});

test('the 99 % band of r at rho = 0 holds for the parabola and the disc, not only for a normal pair', async () => {
  const k = await kernel('lecture-random-vectors');
  // Limit of n·D(r): M(ξ²(η − Mη)²)/(DξDη). For each law, taken from its moments.
  const spread = { 1: 2 / 3, 3: 1.555797 };
  for (const mode of [1, 3]) {
    const out = k.run({ ...defaults(k, 'scatter'), mode, n: 1000 }, { seed: 7, station: 'scatter' });
    const { convention } = readout(out, 'r');
    const high = Number(convention.match(/… ([\d.]+)/)[1]);
    assert.ok(Math.abs(high - Math.tanh(2.575829 * Math.sqrt(spread[mode] / 997))) < 2e-5, `mode ${mode}: ${convention}`);
    assert.doesNotMatch(convention, /Fisher/);
  }
  // The parabola was the wrong side of the error: 3.9 % of samples lay outside its "99 %" band.
  let outside = 0;
  const runs = 1500;
  for (let seed = 1; seed <= runs; seed++) {
    const r = readout(k.run({ ...defaults(k, 'scatter'), mode: 3, n: 200 }, { seed, station: 'scatter' }), 'r');
    if (Math.abs(r.observed) > Number(r.convention.match(/… ([\d.]+)/)[1])) outside++;
  }
  assert.ok(outside / runs < 0.02, `${outside} of ${runs} outside`);
});

test('events of zero area are independent, and four zero weights are not divided by their sum', async () => {
  const bayes = await kernel('lecture-conditional-bayes');
  for (const set of [{ a: 0 }, { b: 0 }, { h: 0 }]) {
    const out = bayes.run({ ...defaults(bayes, 'conditional'), ...set }, { seed: 7, station: 'conditional' });
    assert.match(readout(out, 'indep').convention, /are independent/, JSON.stringify(set)); // P(AB) = 0 = P(A)P(B)
  }
  const vectors = await kernel('lecture-random-vectors');
  const out = vectors.run({ ...defaults(vectors, 'balance'), p1: 0, p2: 0, p3: 0, p4: 0 }, { seed: 7, station: 'balance' });
  assert.match(readout(out, 'total').convention, /tfrac14/);
  assert.ok(!out.notes.some((n) => n.includes('sum p_j')));
  assert.deepEqual(leftInEnglish('lecture-random-vectors', out), []);
});

test('a typed formula is shown as it was read', async () => {
  const law = await import(new URL('kernels/custom-distributions/law.mjs', app).href);
  const tex = (src) => law.parseLaw(src).tex;
  assert.match(tex('2*3^x on [0, 1]'), /2 \\cdot 3\^\{x\}/); // was 23^{x}
  assert.match(tex('x*2^x on [0, 1]'), /x \\cdot 2\^\{x\}/); // was x2^{x}
  assert.match(tex('-ln(x) on [0, 1]'), /\\left\(-\\ln x\\right\)|\} -\\ln x,/); // was c −ln x, a subtraction
  assert.match(tex('2x e^(-x) on [0, 9]'), /2x\\,e\^\{-x\}/);
  const region = await import(new URL('kernels/lecture-geometric-probability/region.mjs', app).href);
  assert.equal(region.regionTex(region.parseRegion('sin(x)^2 < 0.5')), '\\left(\\sin x\\right)^{2} < 0.5'); // was sin x², the sine of a square
  assert.equal(region.regionTex(region.parseRegion('sqrt(x)^2 < 0.5')), '\\sqrt{x}^{2} < 0.5');
});

test('the stated accuracy of a volume covers its real error', async () => {
  const region = await import(new URL('kernels/lecture-geometric-probability/region.mjs', app).href);
  for (const [text, exact] of [['z < 1/8', 1 / 8], ['z < 0.505', 0.505], ['x < 0.355', 0.355], ['z < 0.004', 0.004], ['z < 0.997', 0.997], ['|z - 0.5| < 0.0049', 0.0098], ['x^2 + y^2 + z^2 < 1', Math.PI / 6]]) {
    const { area, error } = region.regionVolume(region.compileRegion(region.parseRegion(text)));
    assert.ok(Math.abs(area - exact) <= error + 1e-12, `${text}: ${area} ± ${error}, exact ${exact}`);
  }
  // A small ball keeps the accuracy of its own boundary.
  assert.ok(region.regionVolume(region.compileRegion(region.parseRegion('(x-0.5)^2 + (y-0.5)^2 + (z-0.5)^2 < 0.0025'))).error < 0.001);
  // Points land in a slab thinner than the grid, so it is not called empty.
  const k = await kernel('lecture-geometric-probability');
  const slab = k.run({ ...defaults(k, 'darts'), view: 4, dim: 3, region3: 'z < 0.004', N: 20000 }, { seed: 7, station: 'darts' });
  assert.ok(readout(slab, 'hits').observed > 0 && !slab.notes.some((n) => n.includes('it is empty')), slab.notes.join('\n'));
  for (const [region3, N] of [['z < 0.004', 20000], ['z < 0.004', 100], ['z > 0.004', 100], ['z > 2', 100]]) {
    const out = k.run({ ...defaults(k, 'darts'), view: 4, dim: 3, region3, N }, { seed: 7, station: 'darts' });
    assert.ok(!out.notes.some((n) => /it is empty, so|everything lands/.test(n)), `${region3}, ${N} throws`);
    assert.deepEqual(leftInEnglish('lecture-geometric-probability', out), []);
  }
});

test('Russian: a factor below 1 is not called "that many times smaller"', () => {
  for (const id of ['lecture-combinatorics', 'lecture-distribution-explorer'])
    for (const text of Object.values(json(`content/i18n/ru/kernels/${id}.json`)))
      assert.doesNotMatch(text, /меньше в \$(\\frac\{N-r\}\{N-1\}|\(n - 1\)\/n)\$ раз/);
});

test('the live line of a lecture step stays true for every "what if" chip', () => {
  const step = (lecture, beat, chip) => json(`content/lectures/${lecture}.json`).steps
    .find((s) => s.figure?.beat === beat && s.whatIf?.some((w) => chip in w.params));
  // Lecture 12: the two-sided chip rejects at |U| > u_cr; the region is named by the figure, which follows the chip.
  assert.ok(!step('L12', 'laws', 'tail').live.some((l) => l.includes('> \\lv{ucr}')));
  // Lecture 8: the chips replace the exponential term by a uniform one and by a coin.
  for (const s of json('content/lectures/L08.json').steps)
    if (s.whatIf?.some((w) => 'source' in w.params || 'src' in w.params)) assert.ok(!(s.live ?? []).some((l) => l.includes('Exp}(1)')), s.id);
  // Lecture 10: the chips set k by hand, so k does not follow from 5 lg n.
  assert.ok(!json('content/lectures/L10.json').steps.some((s) => s.live?.some((l) => /Rightarrow\\; k/.test(l))));
  // Lecture 7: the infinite integral is that of the Cauchy law, whatever law the figure shows.
  assert.ok(json('content/lectures/L07.json').steps.flatMap((s) => s.live ?? []).filter((l) => l.includes('M|X|')).every((l) => l.startsWith('f(x) = \\dfrac{1}{\\pi(1 + x^2)}')));
});

test('a finished confidence interval is not given a probability, and the duality with tests names its case', () => {
  const both = (lecture) => [readFileSync(new URL(`content/lectures/${lecture}.json`, app), 'utf8'), Object.values(json(`content/i18n/ru/lectures/${lecture}.json`)).join('\n')];
  for (const text of both('L11')) assert.doesNotMatch(text, /Answer: with probability 0\.95|with probability 0\.95\.\\n|Ответ: с вероятностью|98\{,\}34\$ с вероятностью/);
  const [en, ru] = both('L12');
  assert.match(en, /rejected against the two-sided \$H_1\$/); // U = 1.736 is rejected on the right, yet the 95 % interval holds a₀
  assert.match(ru, /отвергается при двусторонней \$H_1\$/);
});
