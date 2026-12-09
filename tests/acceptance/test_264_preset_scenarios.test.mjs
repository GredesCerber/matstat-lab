// #264 (T22): preset scenarios for the four labs, validated against the scenario schema and
// recomputed offline with the kernels named in docs/research/scenario-checks.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { validateScenario } from '../../contracts/scenario.mjs';

const root = new URL('../../', import.meta.url);
const dir = new URL('docs/research/scenarios/', root);
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
const scenarios = files.map((f) => [f, JSON.parse(readFileSync(new URL(f, dir), 'utf8'))]);
const checks = JSON.parse(readFileSync(new URL('docs/research/scenario-checks.json', root), 'utf8'));

const GROUPS = { distribution: ['distribution'], convergence: ['lln', 'clt'], estimation: ['estimation'], confidence: ['confidence'] };
const kernels = new Map();
async function loadKernel(id) {
  if (!kernels.has(id)) {
    const mod = await import(pathToFileURL(new URL(`web/src/app/kernels/${id}/kernel.mjs`, root).pathname.replace(/^\/([A-Za-z]:)/, '$1')).href);
    kernels.set(id, mod.default ?? mod);
  }
  return kernels.get(id);
}
/** Runs a scenario the way a lab would: kernel defaults, then params, then n and R. */
async function runScenario(s, override = {}) {
  const K = await loadKernel(s.model);
  const defs = K.stations?.[s.lab]?.params ?? K.meta.params;
  const p = {};
  for (const d of defs) if (d.default !== undefined) p[d.key] = d.default;
  Object.assign(p, s.params);
  if (s.n !== null) p.n = s.n;
  if (s.R !== null) p.R = s.R;
  Object.assign(p, override);
  const out = K.run(p, { seed: s.seed, station: s.lab });
  return Object.fromEntries(out.readouts.map((r) => [r.key, r]));
}
const pick = (readouts, ref) => {
  const r = readouts[ref.readout];
  assert.ok(r, `readout '${ref.readout}' is missing`);
  const v = r[ref.field ?? 'observed'];
  assert.equal(typeof v, 'number', `${ref.readout}.${ref.field ?? 'observed'} is not a number`);
  return v;
};

test('#264 criterion 1: every scenario file passes the scenario schema', () => {
  assert.ok(scenarios.length >= 8 && scenarios.length <= 12, `found ${scenarios.length} scenarios`);
  for (const [file, s] of scenarios) {
    const result = validateScenario(s);
    assert.equal(result.valid, true, `${file}: ${JSON.stringify(result.errors)}`);
    assert.equal(s.id, file.replace(/\.json$/, ''), `${file}: id must equal the file name`);
  }
  assert.equal(new Set(scenarios.map(([, s]) => s.id)).size, scenarios.length, 'ids are unique');
});

test('#264 criterion 1: each of the four labs has at least two scenarios', () => {
  for (const [group, labs] of Object.entries(GROUPS)) {
    const count = scenarios.filter(([, s]) => labs.includes(s.lab)).length;
    assert.ok(count >= 2, `${group} has ${count} scenarios`);
  }
  assert.ok(scenarios.every(([, s]) => s.prediction && s.after), 'every scenario has a prediction and an after text');
  assert.ok(scenarios.every(([, s]) => s.prediction.answers.length >= 2 && s.prediction.answers.length <= 4));
});

test('#264 checks file names the tool, version and runtime, with one entry per scenario', () => {
  assert.match(checks.tool, /kernel/);
  assert.ok(checks.toolVersion && checks.runtime);
  const ids = scenarios.map(([, s]) => s.id).sort();
  assert.deepEqual(Object.keys(checks.scenarios).sort(), ids, 'every scenario has a check entry and there are no orphans');
});

for (const [file, s] of scenarios) {
  test(`#264 criterion 2: ${s.id} outcome is confirmed by recomputation`, async () => {
    const entry = checks.scenarios[s.id];
    assert.ok(entry, `no check entry for ${file}`);
    assert.ok(entry.tool.includes(s.model), `tool '${entry.tool}' must name the model ${s.model}`);
    assert.ok(entry.checks.length >= 2);
    const readouts = await runScenario(s);
    for (const c of entry.checks) {
      const label = `${s.id} ${c.readout}.${c.field}`;
      const value = pick(readouts, c);
      if (c.range) assert.ok(value >= c.range[0] && value <= c.range[1], `${label} = ${value} outside [${c.range}]`);
      else if (c.value !== undefined) assert.ok(Math.abs(value - c.value) <= (c.tolerance ?? 1e-6), `${label} = ${value}, expected ${c.value}`);
      else if (c.lessThan) {
        const other = pick(readouts, c.lessThan);
        assert.ok(value < other, `${label} = ${value} is not below ${c.lessThan.readout} = ${other}`);
      } else if (c.relativeTo) {
        const baseline = pick(await runScenario(s, c.relativeTo), c);
        const ratio = baseline / value;
        assert.ok(ratio >= c.ratioRange[0] && ratio <= c.ratioRange[1], `${label} ratio ${ratio} outside [${c.ratioRange}]`);
      } else assert.fail(`${label}: check has no range, value, lessThan or relativeTo`);
    }
  });
}

test('#264 independent closed forms agree with the kernels', async () => {
  const by = Object.fromEntries(scenarios.map(([, s]) => [s.id, s]));
  const erf = (x) => { // Maclaurin series, exact enough for |x| < 3
    let sum = x, term = x;
    for (let k = 1; k < 80; k++) { term *= (-x * x) / k; sum += term / (2 * k + 1); }
    return (2 / Math.sqrt(Math.PI)) * sum;
  };
  const est = by['estimation-why-n-minus-1'];
  const r1 = await runScenario(est);
  assert.ok(Math.abs(r1['bias-n'].theory - -(est.params.sigma ** 2) / est.n) < 1e-6);
  assert.ok(Math.abs(r1['var-mean'].theory - est.params.sigma ** 2 / est.n) < 1e-6);
  const four = by['estimation-four-times-more-data'];
  const r4 = await runScenario(four);
  assert.ok(Math.abs(r4['var-mean'].theory - four.params.sigma ** 2 / four.n) < 1e-6);
  assert.equal(four.n, 4 * est.n, 'four times more data');
  const clt = await runScenario(by['clt-exponential-one-term']);
  assert.ok(Math.abs(clt.within1.theory - erf(1 / Math.SQRT2)) < 1e-6, 'normal reference P(|Z| < 1)');
  const exactP = 1 - Math.exp(-2); // Exp(1): P(|X - 1| < 1) = P(0 < X < 2)
  assert.ok(Math.abs(clt.within1.observed - exactP) < 0.05, `exponential P(|X - 1| < 1) = ${exactP}`);
  const lln = await runScenario(by['lln-chebyshev-bound-is-loose']);
  assert.ok(Math.abs(lln.chebyshev.theory - 1 / 9) < 1e-6, 'Chebyshev 1/k^2');
  const conf = await runScenario(by['confidence-z-estimated-sigma-n5']);
  assert.ok(Math.abs(conf['coverage-t-mean'].observed - 0.95) < 0.04, 't interval is nominal for normal data');
  assert.ok(conf['coverage-approx-mean'].observed < conf['coverage-t-mean'].observed - 0.04);
});

test('#264 replay: the same seed gives identical readouts', async () => {
  for (const [, s] of scenarios) {
    const a = await runScenario(s);
    const b = await runScenario(s);
    assert.deepEqual(a, b, s.id);
  }
});
