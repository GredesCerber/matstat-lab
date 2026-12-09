import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeScenario, encodeScenario, MAX_FRAGMENT_LENGTH, SHARE_PREFIX } from '../../../src/functional/research-data/share-link.mjs';

// Verbatim copies of contracts/scenarios/*.json (web/ may not import outside web/).
// The real schema and these examples are checked against each other by tests/acceptance/test_263.
const dir = new URL('./fixtures/scenarios/', import.meta.url);
const examples = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
const labs = new Set(examples.map((s) => s.lab));
// Stand-in for the contract validator: same result shape ({ valid, errors: [{ path, field, message }] }).
function validateScenario(s) {
  const errors = [];
  const bad = (field, message) => errors.push({ path: `/${field}`, field, message });
  if (!labs.has(s.lab)) bad('lab', `unknown lab ${JSON.stringify(s.lab)}`);
  if (!Number.isInteger(s.seed) || s.seed < 0 || s.seed > 0xffffffff) bad('seed', 'seed must be an integer 0..4294967295');
  for (const [k, v] of Object.entries(s.params ?? {})) if (!Number.isFinite(v) || Math.abs(v) > 1e6) bad(k, `parameter ${k} is out of range`);
  return { valid: errors.length === 0, errors };
}
const opts = { validate: validateScenario, presets: examples };
const b64 = (obj) => SHARE_PREFIX + Buffer.from(JSON.stringify(obj)).toString('base64url');

test('there are example scenarios to check', () => {
  assert.ok(examples.length >= 4);
});

test('every example scenario survives encode -> decode unchanged', () => {
  for (const s of examples) {
    const out = decodeScenario(`#${encodeScenario(s)}`, opts);
    assert.equal(out.ok, true, `${s.id}: ${out.message}`);
    assert.deepEqual(out.scenario, s, s.id);
  }
});

test('every example fragment is shorter than 500 characters', () => {
  for (const s of examples) {
    const f = encodeScenario(s);
    assert.ok(f.length < MAX_FRAGMENT_LENGTH, `${s.id}: ${f.length}`);
  }
});

test('a scenario without a preset id keeps its question and run, and drops texts that do not affect the run', () => {
  const { id, title, after, prediction, ...rest } = examples[0];
  const out = decodeScenario(encodeScenario(rest), opts);
  assert.equal(out.ok, true);
  assert.equal(out.scenario.question, rest.question);
  assert.deepEqual([out.scenario.lab, out.scenario.params, out.scenario.seed], [rest.lab, rest.params, rest.seed]);
  assert.equal(out.scenario.after, undefined);
});

test('a hand-edited unknown lab fails with a named reason that names the field', () => {
  const s = examples[0];
  const bad = b64({ l: 'nope', m: s.model, p: s.params, n: s.n, R: s.R, s: s.seed, i: s.id });
  const out = decodeScenario(bad, opts);
  assert.equal(out.ok, false);
  assert.equal(out.reason, 'invalid_scenario');
  assert.match(out.message, /lab/);
  assert.equal(out.lab, 'nope');
});

test('a hand-edited out-of-range parameter fails and still offers the lab for the default fallback', () => {
  const s = examples[0];
  const key = Object.keys(s.params)[0];
  const bad = b64({ l: s.lab, m: s.model, p: { ...s.params, [key]: 1e9 }, n: s.n, R: s.R, s: s.seed, i: s.id });
  const out = decodeScenario(bad, opts);
  assert.equal(out.ok, false);
  assert.equal(out.reason, 'invalid_scenario');
  assert.ok(out.message.includes(key) || out.errors.some((e) => e.path.includes(key)), out.message);
  assert.equal(out.lab, s.lab);
});

test('a missing or negative seed is rejected naming the seed', () => {
  const s = examples[0];
  for (const seed of [undefined, -1]) {
    const out = decodeScenario(b64({ l: s.lab, m: s.model, p: s.params, n: s.n, R: s.R, s: seed, i: s.id }), opts);
    assert.equal(out.ok, false);
    assert.match(out.message, /seed/);
  }
});

test('garbage fragments give named reasons, never throw', () => {
  const reasons = (f) => decodeScenario(f, opts).reason;
  assert.equal(reasons(''), 'empty');
  assert.equal(reasons('#'), 'empty');
  assert.equal(reasons(undefined), 'empty');
  assert.equal(reasons('#station/clt'), 'bad_prefix');
  assert.equal(reasons(`${SHARE_PREFIX}***`), 'bad_encoding');
  assert.equal(reasons(SHARE_PREFIX + Buffer.from('{oops').toString('base64url')), 'bad_json');
  assert.equal(reasons(SHARE_PREFIX + Buffer.from('[1]').toString('base64url')), 'bad_shape');
  assert.equal(reasons(SHARE_PREFIX + 'A'.repeat(MAX_FRAGMENT_LENGTH * 4 + 1)), 'too_long');
});

test('decoding needs a validator', () => {
  assert.throws(() => decodeScenario(encodeScenario(examples[0])), TypeError);
});
