import { binCount, lawFor, run, stations } from '../kernels/lecture-distribution-explorer/kernel.mjs';

export const newestFirst = runs => [...runs].reverse().sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));

function replay(saved) {
  const defaults = Object.fromEntries(stations.distribution.params.map(p => [p.key, p.default]));
  const params = { ...defaults, ...saved.params };
  if (!Number.isInteger(params.n) || params.n < 2 || params.n > 20000) {
    throw new Error('Saved sample size is invalid.');
  }
  const law = lawFor(params);
  const seed = saved.seed >>> 0;
  const sample = Array.from({ length: params.n }, (_, index) => law.draw(seed, index));
  if (sample.some(value => !Number.isFinite(value))) throw new Error('Saved sample cannot be replayed.');
  return { sample, readouts: run(params, { seed }).readouts };
}

function histogram(sample, edges, width) {
  const count = edges.length - 1;
  const counts = Array(count).fill(0);
  for (const value of sample) {
    const index = Math.floor((value - edges[0]) / width);
    counts[Math.min(count - 1, Math.max(0, index))]++;
  }
  return { edges, counts, heights: counts.map(frequency => frequency / sample.length / width) };
}

const numeric = value => typeof value === 'number' && Number.isFinite(value);
const metricKeys = ['mean', 'var', 'sd', 'ks'];

export function compareRuns(a, b) {
  if (a.station !== b.station) throw new Error('Runs from different stations cannot be compared.');
  if (a.station !== 'distribution') throw new Error('Comparison is available for Distribution Explorer runs.');
  if ([a, b].some(saved => saved.kernelVersion !== 'distribution-v1')) {
    throw new Error('This historical run cannot be replayed: its kernel version is unknown.');
  }

  const runA = replay(a);
  const runB = replay(b);
  const pooled = [...runA.sample, ...runB.sample];
  let min = Math.min(...pooled);
  let max = Math.max(...pooled);
  if (min === max) {
    const halfRange = Math.max(0.5, Math.abs(min) * Number.EPSILON * 100);
    min -= halfRange;
    max += halfRange;
  }
  const bins = binCount(Math.max(runA.sample.length, runB.sample.length));
  const width = (max - min) / bins;
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(1 / width)) {
    throw new Error('The combined samples cannot be binned on a finite shared scale.');
  }
  const edges = Array.from({ length: bins + 1 }, (_, index) => index === bins ? max : min + width * index);
  if (edges.some((edge, index) => index > 0 && !(edge > edges[index - 1]))) {
    throw new Error('The combined samples are too close to separate on the shared scale.');
  }

  const rows = metricKeys.map(key => {
    const first = runA.readouts.find(readout => readout.key === key);
    const second = runB.readouts.find(readout => readout.key === key);
    return {
      key,
      label: first.label,
      theory: first.theory === second.theory ? first.theory : null,
      theoryA: first.theory,
      theoryB: second.theory,
      a: first.observed,
      b: second.observed,
      difference: numeric(first.observed) && numeric(second.observed) ? second.observed - first.observed : null,
    };
  });
  return { a: histogram(runA.sample, edges, width), b: histogram(runB.sample, edges, width), rows };
}
