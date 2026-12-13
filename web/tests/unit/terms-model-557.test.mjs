// #557: the terms behind a sum or mean. The model on the Convolution, LLN and CLT stations shows one existing
// replicate; everything it shows must be reconstructed from the kernel's `terms` payload, agree with the chart and the
// readouts, repeat exactly on the same seed, and leave the station's existing output unchanged.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run, uniformSums } from '../../src/app/kernels/lecture-limit-theorems/kernel.mjs';
import { foldSum, inBar, shouldReveal, shownTerms, standardize, stepMean, SHOWN_TERMS } from '../../src/app/stations/terms-model-math.mjs';

const r6 = (v) => Number(v.toPrecision(6));
const close = (a, b, tol = 1e-12) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const series = (out, id) => out.series.find((s) => s.id === id);
const readout = (out, key) => out.readouts.find((r) => r.key === key);

/** The same cases as before this task: every view and law, two seeds, small sizes. */
function cases() {
  const out = [];
  for (const seed of [1, 12345]) {
    for (const m of [1, 3, 6]) out.push(['convolution', { m, R: 2000 }, seed]);
    for (let law = 0; law <= 5; law++) for (const view of [0, 1, 2]) out.push(['lln', { law, N: 500, k: 3, view, M: 60, eps: 0.2 }, seed]);
    for (let law = 0; law <= 4; law++) for (const view of [0, 1, 2]) for (const n of [1, 7, 20]) out.push(['clt', { law, n, R: 1000, view, source: 1, p: 0.3, nmax: 10 }, seed]);
    for (let source = 0; source <= 5; source++) out.push(['clt', { law: 0, n: 5, R: 1000, view: 3, source, p: 0.3, nmax: 8 }, seed]);
  }
  return out;
}

test('readouts, series and every other field are what they were before the model (fixture from the previous kernel)', () => {
  const before = JSON.parse(readFileSync(fileURLToPath(new URL('./fixtures/terms-model-557-readouts.json', import.meta.url)), 'utf8'));
  const list = cases();
  assert.equal(Object.keys(before).length, list.length);
  for (const [station, params, seed] of list) {
    const { terms, ...rest } = run(params, { seed, station });
    const hash = createHash('sha256').update(JSON.stringify(rest)).digest('hex').slice(0, 16);
    assert.equal(hash, before[JSON.stringify([station, params, seed])], `${station} ${JSON.stringify(params)} seed ${seed}`);
  }
});

test('the same seed shows the same outcome: a replay repeats the trace exactly', () => {
  for (const [station, params, seed] of cases()) {
    assert.deepEqual(run(params, { seed, station }).terms, run(params, { seed, station }).terms);
  }
});

test('convolution: the m terms of one replicate add up to the value whose bin is highlighted', () => {
  for (const seed of [1, 7, 2024]) {
    for (let m = 1; m <= 6; m++) {
      const R = 3000, out = run({ m, R }, { seed, station: 'convolution' }), tr = out.terms;
      assert.equal(tr.kind, 'sum');
      assert.equal(tr.values.length, m, 'as many terms as the chosen m');
      assert.equal(foldSum(tr.values), tr.value, 'the terms add up exactly to the shown sum');
      assert.equal(tr.value, uniformSums(m, R, seed)[0], 'the very replicate the histogram counts');
      assert.equal(tr.total, R);
      const hist = series(out, tr.series);
      assert.ok(hist && hist.kind === 'hist');
      assert.ok(tr.bin != null && inBar(tr.value, tr.edges));
      assert.ok(close(tr.edges[0], hist.x[tr.bin], 1e-9), 'the highlighted bin is that bar of the chart');
      assert.ok(hist.y[tr.bin] > 0, 'the bar that receives the replicate is not empty');
    }
  }
});

test('clt: (mean − μ)·√n/σ of the traced replicate is the value whose histogram bin is highlighted', () => {
  for (const seed of [1, 99]) {
    for (let law = 0; law <= 4; law++) {
      for (const n of [1, 5, 30]) {
        const out = run({ law, n, R: 2000, view: 0 }, { seed, station: 'clt' }), tr = out.terms;
        assert.equal(tr.kind, 'standardized');
        assert.equal(tr.values.length, n);
        assert.ok(close(foldSum(tr.values) / n, tr.mean));
        assert.ok(Math.abs(standardize(tr.mean, tr.mu, tr.sigma, n) - tr.value) < 1e-9, `law ${law} n ${n}`);
        const hist = series(out, tr.series);
        if (tr.bin == null) {
          assert.ok(tr.value < -4 || tr.value >= 4);
        } else {
          assert.ok(inBar(tr.value, tr.edges));
          assert.ok(close(tr.edges[0], hist.x[tr.bin], 1e-9));
          assert.ok(hist.y[tr.bin] > 0);
        }
      }
    }
  }
});

test('lln: the shown observation and the previous mean give the new plotted mean; no population mean for Cauchy', () => {
  for (const seed of [3, 12345]) {
    for (let law = 0; law <= 5; law++) {
      for (const view of [0, 2]) {
        const N = 1500, out = run({ law, N, view, M: 80, eps: 0.2 }, { seed, station: 'lln' }), tr = out.terms;
        assert.equal(tr.kind, 'mean');
        assert.deepEqual(tr.steps.map((s) => s.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, N]);
        assert.equal(tr.steps[0].prev, null);
        const path = series(out, tr.series);
        for (const [j, s] of tr.steps.entries()) {
          assert.ok(close(stepMean(s), s.mean, 1e-11), `law ${law} view ${view} step ${s.n}`);
          if (j > 0 && j < 10) assert.equal(s.prev, tr.steps[j - 1].mean, 'the previous mean is the mean of the step before');
          const at = path.x.findIndex((x) => close(x, Math.log10(s.n)));
          assert.ok(at >= 0, `step ${s.n} is a plotted point`);
          if (view === 0) assert.equal(path.y[at], s.mean, 'the new mean is the plotted point');
          else {
            const dom = out.domain.y;
            assert.equal(path.y[at], Math.max(dom[0], Math.min(dom[1], s.mean)), 'the corridor view plots it within its window');
          }
        }
        if (view === 0) assert.equal(r6(tr.steps.at(-1).mean), readout(out, 'final').observed, 'the last step is the running-mean readout');
        const cauchy = law === 4;
        assert.equal(tr.mu == null, cauchy);
        if (cauchy && view === 0) assert.equal(series(out, 'mean'), undefined, 'no population mean is drawn for Cauchy');
      }
    }
  }
});

test('lln corridor: the path that leaves the corridor is one of the paths counted in the outside share', () => {
  let seen = 0;
  for (const seed of [1, 2, 3, 4]) {
    for (const [law, eps] of [[0, 0.05], [2, 0.08], [4, 0.2], [1, 0.5]]) {
      const M = 120, N = 800, out = run({ law, N, view: 2, M, eps }, { seed, station: 'lln' }), c = out.terms.corridor;
      assert.ok(c);
      assert.equal(c.paths, M);
      assert.equal(c.share, c.outside / M);
      assert.equal(readout(out, 'outside').observed, r6(c.share), 'the linked share is the readout');
      if (!c.leaver) {
        assert.equal(c.outside, 0);
        continue;
      }
      seen++;
      const l = c.leaver;
      assert.ok(l.path >= 1 && l.path <= M);
      assert.equal(l.final, l.means.at(-1));
      assert.ok(Math.abs(l.final - c.centre) >= eps, 'it ends outside a ± ε');
      assert.equal(l.means.length, l.lgn.length);
      if (l.leftAt != null) {
        const j = l.lgn.findIndex((x) => close(x, Math.log10(l.leftAt)));
        assert.ok(j > 0);
        assert.ok(Math.abs(l.means[j - 1] - c.centre) < eps, 'inside just before it leaves');
        for (const v of l.means.slice(j)) assert.ok(Math.abs(v - c.centre) >= eps, 'and outside from then on');
      }
      if (l.path === 1) assert.deepEqual(out.series.find((s) => s.id === 'path0').y, series(out, 'first').y);
    }
  }
  assert.ok(seen > 4, 'the fixtures include paths that leave the corridor');
});

test('clt distance and ridge: the selected n is tied to its distance point', () => {
  for (const seed of [5, 11]) {
    for (const n of [5, 7, 20, 100]) {
      const out = run({ law: 1, n, R: 1500, view: 1 }, { seed, station: 'clt' }), tr = out.terms;
      assert.equal(tr.kind, 'distance');
      assert.equal(tr.n, n);
      const line = series(out, tr.series), at = line.x.indexOf(n);
      assert.equal(tr.onGrid, at >= 0);
      if (at >= 0) assert.equal(tr.distance, line.y[at]);
      const hist = run({ law: 1, n, R: 1500, view: 0 }, { seed, station: 'clt' });
      assert.equal(r6(tr.distance), readout(hist, 'ks').observed, 'the histogram view at this n reads the same distance');
    }
    const ridge = run({ view: 3, source: 2, p: 0.3, nmax: 12, R: 1500 }, { seed, station: 'clt' });
    assert.deepEqual([ridge.terms.n, ridge.terms.distance], [12, readout(ridge, 'ks-last').observed]);
  }
});

test('views without a trace stay without one', () => {
  assert.equal(run({ law: 0, N: 500, k: 3, view: 1 }, { seed: 1, station: 'lln' }).terms, undefined);
  assert.equal(run({ law: 0, n: 5, R: 1000, view: 2 }, { seed: 1, station: 'clt' }).terms, undefined);
  assert.equal(run({ view: 0, law: 4, t: 1, n: 50 }, { seed: 1, station: 'charfn' }).terms, undefined);
});

test('the chips and the reveal: long sums are shortened, and nothing animates when paused or under reduced motion', () => {
  assert.deepEqual(shownTerms([1, 2, 3]), [1, 2, 3]);
  const long = Array.from({ length: 30 }, (_, i) => i);
  const chips = shownTerms(long);
  assert.equal(chips.length, SHOWN_TERMS);
  assert.deepEqual(chips.slice(-2), [null, 29]);
  assert.equal(shouldReveal({ playing: true, reduced: false }), true);
  assert.equal(shouldReveal({ playing: false, reduced: false }), false);
  assert.equal(shouldReveal({ playing: true, reduced: true }), false);
});
