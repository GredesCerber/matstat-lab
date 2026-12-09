// Share link: a scenario (contracts/scenario.md) encoded into a URL fragment and back.
// The link carries only what determines the run (lab, model, params, n, R, seed) plus the preset `id`.
// Texts (question, prediction, after, title) come back from the preset catalog by `id`; a link without
// a known preset carries the question inline and drops prediction/after/title (they do not affect the run).
// Decoding never trusts the fragment: it is validated with an injected `validate` (the contract validator
// reads a file and cannot be bundled), and every failure has a named reason so the app can fall back to
// the lab defaults.
export const SHARE_PREFIX = 'scn1.';
export const MAX_FRAGMENT_LENGTH = 500;
const FALLBACK_QUESTION = 'Shared scenario';

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error('alphabet');
  const padded = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  const bin = atob(padded);
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

const findPreset = (presets, id) => {
  if (!id || !presets) return null;
  const list = presets instanceof Map ? [...presets.values()] : Array.isArray(presets) ? presets : Object.values(presets);
  return list.find((p) => isObject(p) && p.id === id) ?? null;
};

/** Encodes a scenario as a fragment string (without the leading '#'). */
export function encodeScenario(scenario) {
  const { lab, model, params, n, R, seed, id, question } = scenario;
  const payload = { l: lab, m: model, p: params, n, R, s: seed };
  if (id) payload.i = id;
  else payload.q = question; // no preset to restore the text from
  return SHARE_PREFIX + toBase64Url(JSON.stringify(payload));
}

const fail = (reason, message, extra = {}) => ({ ok: false, reason, message, ...extra });

/**
 * Decodes a fragment (a leading '#' is allowed).
 * Returns { ok: true, scenario } or { ok: false, reason, message, errors?, lab? }.
 * reason: empty | bad_prefix | too_long | bad_encoding | bad_json | bad_shape | invalid_scenario.
 * `lab` is present on a failure only when the fragment names a string lab (a hint for the fallback).
 * Options: validate(scenario) -> { valid, errors } (required), presets (array | Map | object of scenarios).
 */
export function decodeScenario(fragment, { validate, presets } = {}) {
  if (typeof validate !== 'function') throw new TypeError('decodeScenario needs a validate function');
  const text = typeof fragment === 'string' ? fragment.replace(/^#/, '') : '';
  if (!text) return fail('empty', 'The link has no scenario.');
  if (!text.startsWith(SHARE_PREFIX)) return fail('bad_prefix', 'The link is not a STATUM LAB scenario link.');
  if (text.length > MAX_FRAGMENT_LENGTH * 4) return fail('too_long', 'The link is too long to be a scenario.');
  let payload;
  try {
    payload = JSON.parse(fromBase64Url(text.slice(SHARE_PREFIX.length)));
  } catch (e) {
    return e instanceof SyntaxError
      ? fail('bad_json', 'The link content is not valid JSON.')
      : fail('bad_encoding', 'The link content is not valid base64url text.');
  }
  if (!isObject(payload) || !isObject(payload.p)) return fail('bad_shape', 'The link content has an unexpected shape.');
  const lab = typeof payload.l === 'string' ? payload.l : undefined;
  const preset = findPreset(presets, typeof payload.i === 'string' ? payload.i : null);
  const scenario = {
    ...(preset ?? {}),
    question: preset?.question ?? (typeof payload.q === 'string' && payload.q ? payload.q : FALLBACK_QUESTION),
    lab: payload.l,
    model: payload.m,
    params: payload.p,
    n: payload.n,
    R: payload.R,
    seed: payload.s,
  };
  if (!preset && typeof payload.i === 'string') scenario.id = payload.i;
  const result = validate(scenario);
  if (!result.valid) {
    const first = result.errors[0];
    return fail('invalid_scenario', first ? `${first.field}: ${first.message}` : 'The scenario is not valid.', {
      errors: result.errors,
      ...(lab ? { lab } : {}),
    });
  }
  return { ok: true, scenario };
}
