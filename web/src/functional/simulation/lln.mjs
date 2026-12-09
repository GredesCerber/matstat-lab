import { create } from '../statistics/distributions.mjs';
import { waitForResume } from './_wait-for-resume.mjs';

export const LLN_LIMITS = Object.freeze({ minPaths: 1, maxPaths: 20, minK: 1, maxK: 10_000, gridPoints: 101 });
const PATH_SEED_STRIDE = 0x9e3779b9;

/** The public deterministic Uniform(0, 1) distribution used by the convergence lab. */
export const uniform01Law = create('uniform', { a: 0, b: 1 });

function integerInRange(value, min, max, field) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError(`${field} must be an integer in [${min}, ${max}]`);
  }
}

function logGrid(maxK) {
  if (maxK === 1) return [1];
  const points = Math.min(LLN_LIMITS.gridPoints, maxK);
  const grid = [];
  for (let i = 0; i < points; i++) {
    const k = Math.round(Math.exp((Math.log(maxK) * i) / (points - 1)));
    if (grid.at(-1) !== k) grid.push(k);
  }
  if (grid[0] !== 1) grid.unshift(1);
  if (grid.at(-1) !== maxK) grid.push(maxK);
  return grid;
}

/**
 * Simulate independent running-mean paths for a law with finite mean and variance.
 * The root seed derives each zero-based path seed as
 * `(seed + Math.imul(pathIndex, 0x9e3779b9)) >>> 0`; the odd stride gives each
 * uint32 path index a distinct seed modulo 2^32. The law receives that path seed
 * and each zero-based observation index (0..maxK-1). The built-in uniform law
 * delegates to the public versioned distribution sampler, so each path's prefix
 * is invariant when more paths or observations are requested.
 */
export function runLLN({ paths, maxK, seed, law = uniform01Law }) {
  return calculateLLN({ paths, maxK, seed, law }, Infinity).next().value;
}

function* calculateLLN({ paths, maxK, seed, law = uniform01Law }, chunkSize) {
  integerInRange(paths, LLN_LIMITS.minPaths, LLN_LIMITS.maxPaths, 'paths');
  integerInRange(maxK, LLN_LIMITS.minK, LLN_LIMITS.maxK, 'maxK');
  integerInRange(seed, 0, 0xffffffff, 'seed');
  if (!law || typeof law !== 'object' || typeof law.sample !== 'function' ||
      !Number.isFinite(law.mean) || !Number.isFinite(law.variance) || law.variance < 0) {
    throw new TypeError('law must provide sample(seed, index), a finite mean, and a nonnegative finite variance');
  }

  const grid = logGrid(maxK);
  const targetIndices = new Map(grid.map((k, i) => [k, i]));
  const series = [];
  const total = paths * maxK;
  let checkpoint = chunkSize;
  for (let path = 0; path < paths; path++) {
    const pathSeed = (seed + Math.imul(path, PATH_SEED_STRIDE)) >>> 0;
    const means = new Array(grid.length);
    let runningMean = 0;
    for (let index = 0; index < maxK; index++) {
      const value = law.sample(pathSeed, index);
      if (!Number.isFinite(value)) throw new TypeError(`law.sample returned a non-finite value at path ${path}, index ${index}`);
      const count = index + 1;
      // A weighted mean avoids overflowing `value - runningMean` for opposite,
      // finite values near Number.MAX_VALUE.
      runningMean = runningMean * ((count - 1) / count) + value / count;
      if (!Number.isFinite(runningMean)) throw new RangeError(`running mean overflow at path ${path}, k ${count}`);
      const gridIndex = targetIndices.get(index + 1);
      if (gridIndex !== undefined) means[gridIndex] = runningMean;
      const processed = path * maxK + count;
      if (processed === checkpoint && processed < total) {
        yield { processed, total };
        checkpoint += chunkSize;
      }
    }
    series.push({ path, means });
  }

  const sigma = Math.sqrt(law.variance);
  const lower = grid.map((k) => law.mean - (2 * sigma) / Math.sqrt(k));
  const upper = grid.map((k) => law.mean + (2 * sigma) / Math.sqrt(k));
  if (!lower.every(Number.isFinite) || !upper.every(Number.isFinite)) throw new RangeError('approximation band overflowed');
  const insideShare = grid.map((_, i) => series.filter((path) => path.means[i] >= lower[i] && path.means[i] <= upper[i]).length / paths);
  const finalAbsoluteErrors = series.map((path) => Math.abs(path.means.at(-1) - law.mean));
  if (!finalAbsoluteErrors.every(Number.isFinite)) throw new RangeError('final absolute error overflowed');

  return {
    seed,
    paths,
    maxK,
    grid,
    series,
    band: {
      status: 'approximation',
      label: 'Approximation: μ ± 2σ/√k',
      lower,
      upper,
      insideShare,
    },
    finalAbsoluteErrors,
  };
}

/** Run the same LLN calculation in chunks, with optional pause and reset. */
export async function simulateLLN(input, { chunkSize = 1024, signal, waitWhilePaused } = {}) {
  integerInRange(chunkSize, 1, 65_536, 'chunkSize');
  if (waitWhilePaused !== undefined && typeof waitWhilePaused !== 'function') {
    throw new TypeError('waitWhilePaused must be a function');
  }
  const run = calculateLLN(input, chunkSize);
  const checkReset = () => {
    if (signal?.aborted) throw new DOMException('LLN simulation aborted', 'AbortError');
  };
  try {
    checkReset();
    for (let step = run.next(); ; step = run.next()) {
      if (step.done) return step.value;
      await new Promise(resolve => setTimeout(resolve, 0));
      checkReset();
      if (waitWhilePaused) await waitForResume(waitWhilePaused(step.value), signal);
      checkReset();
    }
  } finally {
    run.return();
  }
}
