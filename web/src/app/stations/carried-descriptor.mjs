import { checkLaw } from '../kernels/custom-distributions/law.mjs';
export function decodeDescriptor(raw) {
  try {
    const d = JSON.parse(raw);
    if (!d || !Number.isInteger(d.seed) || d.seed < 0 || d.seed > 4294967295 || !Number.isInteger(d.n) || d.n < 10 || d.n > 1000 || !Number.isInteger(d.law) || d.law < 0 || d.law > 3 || !Number.isInteger(d.digits) || d.digits < 0 || d.digits > 3 || !Number.isInteger(d.view) || d.view < 0 || d.view > 2) return null;
    if (d.law === 3 && (typeof d.custom !== 'string' || d.custom.length > 200 || checkLaw(d.custom))) return null;
    return { seed: d.seed, n: d.n, law: d.law, digits: d.digits, view: d.view, ...(d.law === 3 ? { custom: d.custom } : {}) };
  } catch { return null; }
}
export function encodeDescriptor(d) { const valid = decodeDescriptor(JSON.stringify(d)); if (!valid) throw new RangeError('Invalid sample descriptor'); return JSON.stringify(valid); }
