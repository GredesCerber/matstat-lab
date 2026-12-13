// Projector hotkeys (#271): ↑ and ↓ move the size of a lab (n, N, R…) one step along a 1-2-5 scale, so a class sees
// 10, 20, 50, 100, … rather than 500, 501, 502. Pure functions, shared by the station and its tests.
import { fitToRange } from './autoplay-math.mjs';

/** The 1-2-5 values inside the parameter's range, snapped to its step, with both ends of the range. */
export function sizeScale(param) {
  const lo = Math.min(param.min, param.max), hi = Math.max(param.min, param.max);
  const out = new Set([lo, hi]);
  for (let mag = 10 ** Math.floor(Math.log10(Math.max(Math.abs(lo), 1e-9))); mag <= hi; mag *= 10) {
    for (const m of [1, 2, 5]) {
      const v = m * mag;
      if (v > lo && v < hi) out.add(fitToRange(v, lo, hi, param.step));
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** The next value up (dir 1) or down (dir -1) on the scale from `value`; `value` itself at either end. */
export function stepOnScale(param, value, dir) {
  const scale = sizeScale(param);
  if (dir > 0) return scale.find((v) => v > value) ?? value;
  return [...scale].reverse().find((v) => v < value) ?? value;
}

/** Whether `el` can scroll in the direction of an arrow key: ↑ ↓ vertically, ← → sideways. */
function scrolls(el, key) {
  const vertical = key === 'ArrowUp' || key === 'ArrowDown';
  const [size, box] = vertical ? [el.scrollHeight, el.clientHeight] : [el.scrollWidth, el.clientWidth];
  return Number.isFinite(size) && Number.isFinite(box) && size > box + 1;
}

/**
 * Whether a key press happened in the lab (#271: "with keyboard focus in the lab"): its target is the lab's root or
 * inside it. With focus on the page itself, or anywhere outside the lab, the keys keep their usual meaning (↑ and ↓
 * scroll).
 */
export function inLab(target, root) {
  return Boolean(root && target && typeof root.contains === 'function' && root.contains(target));
}

/** Whether a key press belongs to the element that has focus: typing in a field, or a widget that uses that key. */
export function ownsKey(el, key) {
  if (!el || typeof el !== 'object' || !('tagName' in el)) return false;
  const tag = String(el.tagName).toUpperCase();
  if (el.isContentEditable || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = String(el.type || 'text').toLowerCase();
    // a checkbox or radio takes only Space; a range takes the arrows; every other input is a text field
    if (type === 'checkbox' || type === 'radio') return key === ' ';
    if (type === 'range') return key === ' ' || key.startsWith('Arrow');
    return true;
  }
  const role = typeof el.getAttribute === 'function' ? el.getAttribute('role') : null;
  if (key.startsWith('Arrow')) {
    if (role && /^(slider|radio|radiogroup|tab|tablist|listbox|option|menu|menuitem|spinbutton|grid|tree)$/.test(role)) return true;
    // a focusable chart or 3D view (an <svg> with a tabindex) turns or moves with the arrows
    if (typeof el.closest === 'function' && el.closest('svg[tabindex]')) return true;
    // a focusable box that scrolls scrolls with them
    if (!/^(BUTTON|A|SUMMARY)$/.test(tag) && el.tabIndex >= 0 && scrolls(el, key)) return true;
  }
  // Space and Enter press the focused button, link or summary
  if (key === ' ' && /^(BUTTON|A|SUMMARY)$/.test(tag)) return true;
  return false;
}
