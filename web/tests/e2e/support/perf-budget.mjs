// #94: the performance budgets and the arithmetic that judges a measurement against them. Pure functions, no DOM and
// no Node APIs, so the unit test (tests/unit/perf-budget.test.mjs), the bundle test and the e2e budget spec
// (tests/e2e/performance-budget.spec.mjs) all judge with the same code and name a failed budget the same way.

/**
 * The budgets of #94, as the issue states them. Never raise a limit to make a run pass: a failed budget is a finding
 * for the station or bundle that exceeds it (file a follow-up task), not for this table.
 */
export const BUDGETS = Object.freeze({
  frameMedian: Object.freeze({ name: 'frame-time median budget (CPU 4x, 10 s)', limit: 16.7, unit: 'ms' }),
  frameP95: Object.freeze({ name: 'frame-time p95 budget (CPU 4x, 10 s)', limit: 33, unit: 'ms' }),
  longTask: Object.freeze({ name: 'main-thread long-task budget (10^6-draw kernel run)', limit: 50, unit: 'ms' }),
  // 400 kB read as 400 000 bytes (decimal kB), the stricter of the two readings.
  initialJs: Object.freeze({ name: 'initial JS budget (gzip)', limit: 400_000, unit: 'B' }),
  interactive: Object.freeze({ name: 'scene-interactive budget (local production server)', limit: 2000, unit: 'ms' }),
});

/** Which measured field each budget reads. */
export const MEASURED = Object.freeze({
  frameMedian: 'frameMedianMs',
  frameP95: 'frameP95Ms',
  longTask: 'longestTaskMs',
  initialJs: 'initialJsGzipBytes',
  interactive: 'interactiveMs',
});

const finite = (values) => values.filter((v) => Number.isFinite(v));
const sorted = (values) => finite(values).sort((a, b) => a - b);

/** The median: the middle value, or the mean of the two middle values of an even count. NaN for no values. */
export function median(values) {
  const s = sorted(values);
  if (!s.length) return NaN;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * The nearest-rank percentile: the smallest value with at least `p` (0…1] of the values at or below it. NaN for no
 * values. The p95 of 20 frames is therefore the 19th smallest, and one slow frame in 20 does not set it.
 */
export function percentile(values, p) {
  if (!(p > 0 && p <= 1)) throw new RangeError(`percentile: p must be in (0, 1], got ${p}`);
  const s = sorted(values);
  if (!s.length) return NaN;
  return s[Math.max(0, Math.ceil(s.length * p) - 1)];
}

/** Frame gaps (ms between two animation frames) → the numbers the frame budgets read. */
export function frameStats(gaps) {
  const g = finite(gaps);
  return {
    frames: g.length,
    frameMedianMs: median(g),
    frameP95Ms: percentile(g, 0.95),
    frameMaxMs: g.length ? Math.max(...g) : NaN,
  };
}

/**
 * Turns timestamps of consecutive animation frames into the gaps between them. Timestamps that do not move forward
 * (two callbacks in one frame) are dropped, so a gap is always a real frame interval.
 */
export function frameGaps(timestamps) {
  const gaps = [];
  for (let i = 1; i < timestamps.length; i++) {
    const gap = timestamps[i] - timestamps[i - 1];
    if (gap > 0) gaps.push(gap);
  }
  return gaps;
}

/** Long-task entries ({ startTime, duration }) → their count and the longest one (0 when there were none). */
export function longTaskStats(tasks) {
  const durations = finite(tasks.map((t) => t.duration));
  return { longTasks: durations.length, longestTaskMs: durations.length ? Math.max(...durations) : 0 };
}

const show = (value, unit) => (unit === 'B' ? `${Math.round(value)} B (${(value / 1000).toFixed(1)} kB)` : `${Number(value).toFixed(1)} ms`);

/**
 * Judges a measurement against the budgets. Only the budgets whose field is present in `measured` are judged; a
 * present field that is not a finite number fails its budget as "not measured", so a broken probe cannot pass.
 * Returns one failure per exceeded budget, each naming the budget: `{ budget, name, limit, unit, actual, message }`.
 */
export function evaluateBudgets(measured, budgets = BUDGETS) {
  const failures = [];
  for (const [key, budget] of Object.entries(budgets)) {
    const field = MEASURED[key];
    if (!field || !(field in measured)) continue;
    const actual = measured[field];
    const limitText = show(budget.limit, budget.unit);
    if (!Number.isFinite(actual)) {
      failures.push({ budget: key, ...budget, actual, message: `${budget.name}: not measured (got ${actual}), limit ${limitText}` });
    } else if (actual > budget.limit) {
      failures.push({ budget: key, ...budget, actual, message: `${budget.name} exceeded: ${show(actual, budget.unit)} > ${limitText}` });
    }
  }
  return failures;
}

/** A failure list as one message that names every exceeded budget, or '' when there are none. */
export function formatFailures(failures) {
  if (!failures.length) return '';
  return `Performance budget exceeded (#94):\n${failures.map((f) => `  - ${f.message}`).join('\n')}`;
}

/** Throws an Error naming every exceeded budget; returns the (empty) failure list otherwise. */
export function assertWithinBudgets(measured, budgets = BUDGETS) {
  const failures = evaluateBudgets(measured, budgets);
  if (failures.length) throw new Error(formatFailures(failures));
  return failures;
}

/**
 * The JS a production page loads before anything else: the entry module script and the modulepreload links of the
 * built index.html, as root-relative paths, each once, in document order.
 */
export function initialScripts(html) {
  const found = [];
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    const attr = (name) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)?.slice(1).find((v) => v !== undefined);
    let src = null;
    if (/^<script/i.test(tag) && attr('type') === 'module') src = attr('src');
    if (/^<link/i.test(tag) && (attr('rel') ?? '').split(/\s+/).includes('modulepreload')) src = attr('href');
    if (src && !/^(?:[a-z]+:)?\/\//i.test(src) && !found.includes(src)) found.push(src);
  }
  return found;
}
