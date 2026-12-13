// #554: the outcome behind the Bayes station's aggregate views, rebuilt from the kernel's `bayesOutcome` payload alone.
// No randomness here: the kernel picks the last trial of the very batch its counters count, and this only reads it.

/** Half-open rectangle [x0, x1) × [y0, y1), the same test the kernel counts with. */
export const inRegion = (rect, x, y) => Array.isArray(rect) && x >= rect[0] && x < rect[1] && y >= rect[2] && y < rect[3];

const PAIRS = ['A', 'B', 'C', 'AB', 'AC', 'BC', 'ABC'];

/**
 * The model of one outcome: the events it is in (`events`, each `{ key, on }`), the readout keys whose counts include
 * it (`lit`), and for the guessing view the branch it took. null when the payload is missing or malformed.
 */
export function bayesOutcomeModel(o) {
  if (!o || typeof o !== 'object' || !Number.isInteger(o.trial) || !Number.isInteger(o.total)) return null;
  const base = { kind: o.kind, trial: o.trial, total: o.total };
  if (o.kind === 'point') {
    if (![o.x, o.y].every(Number.isFinite)) return null;
    const A = !!o.inA, B = !!o.inB, C = !!o.inC;
    const on = { A, B, C, AB: A && B, AuB: A || B, AuBuC: A || B || C };
    const lit = [['pA', on.A], ['pB', on.B], ['pC', on.C], ['pAB', on.AB], ['pAuB', on.AuB], ['pAuBuC', on.AuBuC], ['pAgB', on.AB]].filter(([, v]) => v).map(([k]) => k);
    return { ...base, x: o.x, y: o.y, events: Object.entries(on).map(([key, v]) => ({ key, on: v })), lit };
  }
  if (o.kind === 'element') {
    const sets = Array.isArray(o.sets) ? o.sets : [];
    const own = sets[o.element - 1];
    if (!Number.isInteger(o.element) || !Array.isArray(own)) return null;
    const events = PAIRS.map((key) => ({ key, on: [...key].every((e) => own.includes(e)) }));
    return { ...base, element: o.element, size: sets.length, members: own.slice(), events, lit: events.filter((e) => e.on).map((e) => 'p' + e.key) };
  }
  if (o.kind === 'answer') {
    const knows = !!o.knows, correct = knows || !!o.correct;
    const branch = knows ? 'known' : correct ? 'guessed-correct' : 'guessed-wrong';
    const events = [{ key: 'known', on: knows }, { key: 'guessed', on: !knows }, { key: 'correct', on: correct }, { key: 'wrong', on: !correct }];
    const lit = [...(correct ? ['pCorrect'] : []), ...(branch === 'guessed-correct' ? ['post'] : [])];
    return { ...base, branch, option: knows ? null : o.option, m: o.m, events, lit };
  }
  return null;
}
