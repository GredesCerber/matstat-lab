// Run files (#268): a saved run exported as JSON (everything needed to replay it) and as CSV (its summary values),
// and an imported file checked field by field before anything is stored or run. A run is deterministic in its
// station, kernel version, seed and parameters, so replaying a file with the same kernel version gives the same
// summary; a file recorded on another kernel version is kept apart and never presented as a replay.
import { MAX_NOTE_LENGTH } from './journal.mjs';

export const RUN_FILE_FORMAT = 'statum-lab/run';
export const RUN_FILE_VERSION = 1;
/** Files larger than this are not run files (a run with its summary is a few kilobytes). */
export const MAX_RUN_FILE_BYTES = 512 * 1024;

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isUint32 = (v) => Number.isInteger(v) && v >= 0 && v <= 0xffffffff;
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const SCENARIO = /^[a-z0-9-]{1,80}$/;
/**
 * Limits on what an imported summary may hold. Kernel readout keys are short words with digits, `-`, `+` and `.`
 * (`mean`, `var-n+1`, `coverage-t-mean`); a label is a line of text (the longest a kernel writes is under 100 characters).
 * The limits are generous so a real run always fits, and keys that name object internals are refused.
 */
export const MAX_SUMMARY_ENTRIES = 500;
export const MAX_LABEL_LENGTH = 1000;
export const MAX_PREDICTION_TEXT = 2000;
const SUMMARY_KEY = /^[\w+.-]{1,80}$/;
const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * The summary of a kernel result: every readout whose observed value is a number, keyed by the readout's key, with its
 * theory value when that is a number too (a theory given as text is display only). Labels and units are kept for
 * reading; only `observed` and `theory` are the summary values a replay must reproduce.
 */
export function summarize(result) {
  const out = {};
  for (const r of result?.readouts ?? []) {
    if (!isObject(r) || typeof r.key !== 'string' || !finite(r.observed) || r.key in out) continue;
    out[r.key] = { label: typeof r.label === 'string' ? r.label : r.key, observed: r.observed, theory: finite(r.theory) ? r.theory : null, ...(typeof r.unit === 'string' && r.unit ? { unit: r.unit } : {}) };
  }
  return out;
}

/** Whether two summaries hold the same values (labels aside): the keys, then observed and theory of each, exactly. */
export function compareSummaries(expected, actual) {
  const differences = [];
  const keys = [...new Set([...Object.keys(expected ?? {}), ...Object.keys(actual ?? {})])];
  for (const key of keys) {
    const a = expected?.[key], b = actual?.[key];
    if (!a || !b) {
      differences.push({ key, field: a ? 'missing' : 'extra' });
      continue;
    }
    for (const field of ['observed', 'theory']) {
      if (!Object.is(a[field] ?? null, b[field] ?? null)) differences.push({ key, field, expected: a[field] ?? null, actual: b[field] ?? null });
    }
  }
  return { same: differences.length === 0, differences };
}

/** The JSON document of a saved run (a journal record): format, station, kernel version, seed, parameters and the rest. */
export function runFileObject(record) {
  return {
    format: RUN_FILE_FORMAT,
    formatVersion: RUN_FILE_VERSION,
    station: record.station,
    kernelVersion: record.kernelVersion,
    seed: record.seed,
    params: { ...record.params },
    texts: { ...(record.texts ?? {}) },
    prediction: record.prediction ?? null,
    note: record.note ?? '',
    savedAt: record.savedAt,
    summary: record.summary,
  };
}

export const runFileJson = (record) => `${JSON.stringify(runFileObject(record), null, 2)}\n`;

/**
 * One CSV cell. A text cell that starts with = + - @, a tab or a carriage return would run as a formula in a spreadsheet
 * (CSV injection), so it gets a leading apostrophe; numbers are written as they are, a negative one included.
 */
export const csvCell = (v) => {
  let s = v == null ? '' : String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The summary values as CSV: one row per readout (key, label, observed, theory, unit), numbers as JSON writes them. */
export function summaryCsv(summary) {
  const rows = [['key', 'label', 'observed', 'theory', 'unit']];
  for (const [key, r] of Object.entries(summary ?? {})) rows.push([key, r.label, r.observed, r.theory, r.unit ?? '']);
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** A file name for a run: `statum-lab-<station>-seed<seed>.<ext>`. */
export const runFileName = (record, ext) => `statum-lab-${String(record.station).replace(/[^\w-]/g, '_')}-seed${record.seed}.${ext}`;

const fail = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
/** A parameter value sits on its step grid from `min` (the ends of the range always count). */
function onGrid(value, p) {
  if (!(p.step > 0) || value === p.min || value === p.max) return true;
  const k = (value - p.min) / p.step;
  return Math.abs(k - Math.round(k)) <= 1e-6;
}

/**
 * Reads a run file. Nothing in it is trusted: every field is checked against the station it names, and the first
 * problem found is returned with a code and an English message that names it.
 *
 * `describe(station)` gives what the lab runs for that station now, or null when it has no such station:
 *   { kernelVersion, params: [{ key, min, max, step }], texts: [{ key }], checkText?(key, value) -> null | problem }.
 * Returns { ok: true, run, sameVersion } or { ok: false, code, message, field?, value?, min?, max? }.
 * Codes: too_large, not_json, not_a_run_file, missing_format_version, unknown_format_version, unknown_station,
 * bad_field, unknown_param, missing_param, param_out_of_range, param_off_step, bad_text.
 */
export function parseRunFile(text, { describe } = {}) {
  if (typeof describe !== 'function') throw new TypeError('parseRunFile needs a describe function');
  if (typeof text !== 'string') return fail('not_json', 'The file is not text.');
  if (text.length > MAX_RUN_FILE_BYTES) return fail('too_large', 'The file is too large to be a run file.');
  let data;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    return fail('not_json', 'The file is not valid JSON.');
  }
  if (!isObject(data) || data.format !== RUN_FILE_FORMAT) return fail('not_a_run_file', 'The file is JSON but not a STATUM LAB run file.');
  if (!('formatVersion' in data)) return fail('missing_format_version', 'The file has no format version.', { field: 'formatVersion' });
  if (data.formatVersion !== RUN_FILE_VERSION) {
    return fail('unknown_format_version', `Unknown format version ${JSON.stringify(data.formatVersion)}: this lab reads version ${RUN_FILE_VERSION}.`, { field: 'formatVersion', value: data.formatVersion });
  }
  if (typeof data.station !== 'string' || !data.station) return fail('bad_field', 'The station is missing.', { field: 'station' });
  const station = describe(data.station);
  if (!station) return fail('unknown_station', `This lab has no station "${data.station}".`, { field: 'station', value: data.station });
  if (typeof data.kernelVersion !== 'string' || !data.kernelVersion) return fail('bad_field', 'The kernel version is missing.', { field: 'kernelVersion' });
  if (!isUint32(data.seed)) return fail('bad_field', 'The seed must be a whole number from 0 to 4294967295.', { field: 'seed', value: data.seed });
  if (!isObject(data.params)) return fail('bad_field', 'The parameters are missing.', { field: 'params' });
  const declared = new Map(station.params.map((p) => [p.key, p]));
  for (const key of Object.keys(data.params)) {
    if (!declared.has(key)) return fail('unknown_param', `The station has no parameter "${key}".`, { field: key });
  }
  const params = {};
  for (const p of station.params) {
    if (!(p.key in data.params)) return fail('missing_param', `The parameter "${p.key}" is missing.`, { field: p.key });
    const v = data.params[p.key];
    const lo = Math.min(p.min, p.max), hi = Math.max(p.min, p.max);
    if (!finite(v) || v < lo || v > hi) {
      return fail('param_out_of_range', `The parameter "${p.key}" = ${JSON.stringify(v)} is outside its allowed range ${lo} to ${hi}.`, { field: p.key, value: v, min: lo, max: hi });
    }
    if (!onGrid(v, { ...p, min: lo, max: hi })) {
      return fail('param_off_step', `The parameter "${p.key}" = ${v} is not on its step of ${p.step} from ${lo}.`, { field: p.key, value: v, min: lo, max: hi });
    }
    params[p.key] = v;
  }
  const rawTexts = data.texts ?? {};
  if (!isObject(rawTexts)) return fail('bad_field', 'The typed parameters must be an object.', { field: 'texts' });
  const textKeys = new Set((station.texts ?? []).map((p) => p.key));
  const texts = {};
  for (const [key, v] of Object.entries(rawTexts)) {
    if (!textKeys.has(key)) return fail('unknown_param', `The station has no parameter "${key}".`, { field: key });
    if (typeof v !== 'string' || v.length > 2000) return fail('bad_text', `The typed parameter "${key}" is not valid text.`, { field: key });
    const problem = station.checkText?.(key, v);
    if (problem) return fail('bad_text', `The typed parameter "${key}" is rejected: ${problem.message ?? problem}`, { field: key, value: v });
    texts[key] = v;
  }
  const rawPrediction = data.prediction ?? null;
  let prediction = null;
  if (rawPrediction !== null) {
    // Only the fields the station writes (scenario, answer, and the question and chosen answer as text), each checked.
    const p = rawPrediction;
    const answerOk = isObject(p) && (p.answer === 'skip' || (Number.isInteger(p.answer) && p.answer >= 0 && p.answer < 100));
    const textOk = (v) => v === undefined || (typeof v === 'string' && v.length <= MAX_PREDICTION_TEXT);
    if (!isObject(p) || typeof p.scenario !== 'string' || !SCENARIO.test(p.scenario) || !answerOk || !textOk(p.question) || !textOk(p.choice)) {
      return fail('bad_field', 'The prediction is not valid.', { field: 'prediction' });
    }
    prediction = { scenario: p.scenario, answer: p.answer };
    if (typeof p.question === 'string') prediction.question = p.question;
    if (typeof p.choice === 'string') prediction.choice = p.choice;
  }
  const note = data.note ?? '';
  if (typeof note !== 'string') return fail('bad_field', 'The note must be text.', { field: 'note' });
  if (!isObject(data.summary)) return fail('bad_field', 'The summary is missing.', { field: 'summary' });
  const entries = Object.entries(data.summary);
  if (entries.length > MAX_SUMMARY_ENTRIES) return fail('bad_field', `The summary has more than ${MAX_SUMMARY_ENTRIES} values.`, { field: 'summary' });
  const summary = {};
  for (const [key, r] of entries) {
    if (!SUMMARY_KEY.test(key) || RESERVED_KEYS.has(key)) return fail('bad_field', `The summary key ${JSON.stringify(key.slice(0, 100))} is not valid.`, { field: 'summary' });
    if (!isObject(r) || !finite(r.observed) || !(r.theory == null || finite(r.theory))) {
      return fail('bad_field', `The summary value "${key}" is not a number.`, { field: 'summary' });
    }
    if ((typeof r.label === 'string' && r.label.length > MAX_LABEL_LENGTH) || (typeof r.unit === 'string' && r.unit.length > MAX_LABEL_LENGTH)) {
      return fail('bad_field', `The label of the summary value "${key}" is not valid.`, { field: 'summary' });
    }
    summary[key] = { label: typeof r.label === 'string' ? r.label : key, observed: r.observed, theory: finite(r.theory) ? r.theory : null, ...(typeof r.unit === 'string' && r.unit ? { unit: r.unit } : {}) };
  }
  const run = {
    station: data.station,
    kernelVersion: data.kernelVersion,
    seed: data.seed,
    params,
    texts,
    prediction,
    note: note.slice(0, MAX_NOTE_LENGTH),
    summary,
    ...(typeof data.savedAt === 'string' && !Number.isNaN(Date.parse(data.savedAt)) ? { recordedAt: data.savedAt } : {}),
  };
  return { ok: true, run, sameVersion: data.kernelVersion === station.kernelVersion };
}
