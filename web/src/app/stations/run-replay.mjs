// Saving and replaying a station run (#268): what the journal stores for a run on screen, what an imported run file is
// checked against, and the replay itself. A kernel run is a pure function of its parameters, typed texts and seed, so
// running it again with the same kernel version gives the same summary.
import { runFileJson, runFileName, summarize } from '../../functional/research-data/run-file.mjs';
import { kernelVersion } from './kernel-version.mjs';

const declaredParams = (kernel, station) => kernel.stations?.[station]?.params ?? kernel.meta.params;
const declaredTexts = (kernel, station) => kernel.stations?.[station]?.texts ?? [];

/** What the lab runs for a station now: its kernel version, parameters with their ranges, and typed parameters. */
export function describeStation(kernel, station) {
  return {
    kernelVersion: kernelVersion(kernel),
    params: declaredParams(kernel, station),
    texts: declaredTexts(kernel, station),
    checkText: (key, value) => kernel.checkText?.(station, key, value) ?? null,
  };
}

/**
 * The journal entry for a finished run: the job it ran (parameters, typed texts, seed) and the summary of its result.
 * Only the declared parameters are kept, so the entry reads back through parseRunFile.
 */
export function runRecord(kernel, station, job, result, { prediction = null, note = '' } = {}) {
  const params = {};
  for (const p of declaredParams(kernel, station)) if (Number.isFinite(job.params[p.key])) params[p.key] = job.params[p.key];
  const texts = {};
  for (const p of declaredTexts(kernel, station)) if (typeof job.texts?.[p.key] === 'string') texts[p.key] = job.texts[p.key];
  return { station, kernelVersion: kernelVersion(kernel), seed: job.seed >>> 0, params, texts, prediction, note, summary: summarize(result) };
}

/** Runs a saved run again with this kernel: its result and summary. Throws what the kernel throws. */
export function replayRun(kernel, run) {
  const result = kernel.run({ ...run.params, ...(run.texts ?? {}) }, { seed: run.seed, station: run.station });
  return { result, summary: summarize(result) };
}

/**
 * The run file of a run on screen, exported straight from the station (#231) without a journal entry: the JSON the
 * journal exports (station, kernel version, seed, parameters, summary), stamped with the export time, and its file name.
 */
export function runExportFile(run, now = new Date()) {
  const record = { ...run, savedAt: now.toISOString() };
  return { name: runFileName(record, 'json'), json: runFileJson(record) };
}
