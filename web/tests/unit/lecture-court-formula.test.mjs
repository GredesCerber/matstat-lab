// #409: lecture 12 step 4 ("A thousand verdicts"): the formula strip must not chain "≈" across values that differ at the
// displayed N, and its numbers must be the Testing station's own at the default settings.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import katex from 'katex';
import { expandLiveTex, formatLive, LIVE_KATEX } from '../../src/app/lectures/live-tex.mjs';
import { FIGURES } from '../../src/app/lectures/figures/specs.mjs';
import { courtCases, errorsOf, rejects } from '../../src/app/lectures/figures/test-model.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const script = JSON.parse(readFileSync(root + 'src/app/content/lectures/L12.json', 'utf8'));
const step = script.steps.find((s) => s.title === 'A thousand verdicts');

// the Testing station's defaults for this figure (specs.mjs: n 16, a 0.5, alpha 0.05, tail 1, seed 1212)
const figure = FIGURES['test-court'];
const defaults = Object.fromEntries(Object.entries(figure.params).map(([k, p]) => [k, p.default]));
const { n, a, alpha, tail } = defaults;
const err = errorsOf({ n, d: a, alpha, tail });
const cases = courtCases({ n, d: a, alpha, tail, seed: figure.seed, R: 1000 }).h1;
const shareAt = (N) => cases.slice(0, N).filter((u) => rejects(u, err.region)).length / N;

const strip = (results) => step.live.map((tex) => expandLiveTex(tex, { values: defaults, results, digits: { count: 0 } }));

test('step 4 has a formula strip, and no line of it chains values with "≈"', () => {
  assert.ok(step.live?.length >= 1, 'the step has a live formula');
  for (const line of step.live) assert.doesNotMatch(line, /\\approx/, line);
  for (const N of [2, 10, 1000]) {
    const results = { rej: shareAt(N), count: N, power: err.power };
    for (const tex of strip(results)) {
      assert.doesNotMatch(tex, /\\approx/, `N = ${N}`);
      assert.doesNotThrow(() => katex.renderToString(tex, { ...LIVE_KATEX, throwOnError: true, displayMode: true }), `N = ${N}`);
    }
  }
});

test('at N = 2 the strip reads p̂ = 1 with N = 2, and the power limit is shown as a limit, not as an equal value', () => {
  assert.equal(shareAt(2), 1, 'both of the first two verdicts reject H0 at the default seed');
  const [tex] = strip({ rej: shareAt(2), count: 2, power: err.power });
  assert.match(tex, /v=count, role=res\}\{2\}/);
  assert.match(tex, /v=rej, role=res\}\{1\}/);
  assert.match(tex, /\\to/, 'the power is reached as N grows, by a limit arrow');
  assert.match(tex, /v=power, role=res\}\{0\.639\}/);
});

test('the power and the share at the default settings are the station numbers', () => {
  assert.equal(formatLive(err.power, 3), '0.639', 'power 1 - beta at n = 16, a = 0.5, alpha = 0.05, one-sided');
  assert.equal(shareAt(1000), 0.66, 'the share after 1000 verdicts (the e2e reads 66.0%)');
});
