// #551: the urn trial model of views 1–3, rebuilt from the kernel's `urnTrial` payload alone (no randomness here).

/** Balls the replay moves: one step each. */
export const trialSteps = (trial) => (trial.kind === 'boxes' ? trial.placed.length : trial.order.length);

/**
 * Views 1–2 after `step` balls have left the urn (all of them by default): the balls drawn in order, the balls missing
 * from the urn (none with replacement), the balls left in it, the sample as the scheme counts it (sorted when order is
 * ignored), the marked (red) count of view 2 and whether all drawn numbers are equal in view 1.
 */
export function drawState(trial, step = Infinity) {
  const total = trial.order.length;
  const k = Math.max(0, Math.min(total, step));
  const drawn = trial.order.slice(0, k);
  const replace = trial.kind === 'numbers' && trial.replace;
  const out = replace ? [] : drawn;
  return {
    step: k,
    done: k >= total,
    drawn,
    out,
    left: trial.n - out.length,
    sample: trial.kind === 'numbers' && !trial.ordered ? [...drawn].sort((a, b) => a - b) : drawn,
    marked: trial.kind === 'red' ? drawn.filter((b) => b < trial.red).length : null,
    allEqual: trial.kind === 'numbers' ? drawn.length > 0 && drawn.every((b) => b === drawn[0]) : null,
  };
}

/** View 3 after `step` balls are placed: the balls in each box and, once all are placed, the boxes left empty. */
export function boxState(trial, step = Infinity) {
  const total = trial.placed.length;
  const k = Math.max(0, Math.min(total, step));
  const fill = Array.from({ length: trial.m }, () => []);
  trial.placed.slice(0, k).forEach((box, ball) => fill[box].push(ball));
  const done = k >= total;
  const empty = done ? fill.flatMap((balls, box) => (balls.length ? [] : [box])) : [];
  return { step: k, done, fill, empty };
}

/**
 * The chart series that marks the trial's bar: the exact law's stem at x = bar, drawn again in ink on top of it.
 * Null when there is no bar (samples not listed) or the law has no value there.
 */
export function trialMark(trial, series, label) {
  if (trial.bar == null) return null;
  const law = series.find((s) => s.kind === 'pmf');
  const i = law ? law.x.indexOf(trial.bar) : -1;
  if (i < 0 || !Number.isFinite(law.y[i])) return null;
  return { id: 'trial', kind: 'pmf', tone: 'default', label, x: [trial.bar], y: [law.y[i]] };
}
