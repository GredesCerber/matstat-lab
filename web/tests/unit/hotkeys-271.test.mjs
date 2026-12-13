// #271: projector keys. ↑ and ↓ move the size along a 1-2-5 scale inside its range; keys typed into a text or number
// field, or arrows on a slider, belong to that field and never control the lab.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inLab, ownsKey, sizeScale, stepOnScale } from '../../src/app/stations/hotkeys-math.mjs';

const n = { min: 10, max: 20000, step: 1 };

test('the scale is 1-2-5 inside the range, with both ends', () => {
  assert.deepEqual(sizeScale(n), [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]);
  assert.deepEqual(sizeScale({ min: 2, max: 300, step: 1 }), [2, 5, 10, 20, 50, 100, 200, 300]);
  assert.deepEqual(sizeScale({ min: 0, max: 100, step: 10 }), [0, 10, 20, 50, 100]);
});

test('↑ and ↓ move one step on the scale, from on or between its marks, and stop at the ends', () => {
  assert.equal(stepOnScale(n, 500, 1), 1000);
  assert.equal(stepOnScale(n, 500, -1), 200);
  assert.equal(stepOnScale(n, 333, 1), 500);
  assert.equal(stepOnScale(n, 333, -1), 200);
  assert.equal(stepOnScale(n, 20000, 1), 20000);
  assert.equal(stepOnScale(n, 10, -1), 10);
});

const el = (tagName, { type, role, editable = false } = {}) => ({
  tagName, type, isContentEditable: editable, getAttribute: (k) => (k === 'role' ? role ?? null : null),
});

test('text and number fields own every key; checkboxes own Space; sliders own the arrows', () => {
  for (const key of [' ', 'r', 'R', 'b', '?', 'ArrowUp', 'ArrowDown']) {
    assert.equal(ownsKey(el('INPUT', { type: 'text' }), key), true, `text field: ${key}`);
    assert.equal(ownsKey(el('INPUT', { type: 'number' }), key), true, `number field: ${key}`);
    assert.equal(ownsKey(el('TEXTAREA'), key), true);
    assert.equal(ownsKey(el('DIV', { editable: true }), key), true);
  }
  assert.equal(ownsKey(el('INPUT', { type: 'checkbox' }), ' '), true);
  assert.equal(ownsKey(el('INPUT', { type: 'checkbox' }), 'r'), false);
  assert.equal(ownsKey(el('INPUT', { type: 'range' }), 'ArrowUp'), true);
  assert.equal(ownsKey(el('INPUT', { type: 'range' }), 'r'), false);
  assert.equal(ownsKey(el('BUTTON', { role: 'radio' }), 'ArrowDown'), true);
});

test('a focused button, the page or the panel do not own the lab keys (Space still presses a button)', () => {
  for (const key of ['r', 'b', '?', 'ArrowUp']) {
    assert.equal(ownsKey(el('BUTTON'), key), false, key);
    assert.equal(ownsKey(el('BODY'), key), false, key);
    assert.equal(ownsKey(el('DIV'), key), false, key);
  }
  assert.equal(ownsKey(el('BUTTON'), ' '), true);
  assert.equal(ownsKey(null, 'r'), false);
});

test('every kernel station and the legacy method station pass the projector keys and the key list', () => {
  const station = readFileSync(new URL('../../src/app/stations/kernel-station.tsx', import.meta.url), 'utf8');
  for (const k of ['onReset:', 'onSize:', 'onCompare:', 'onHelp:', '<KeysHelp']) assert.ok(station.includes(k), `kernel station: ${k}`);
  const legacy = readFileSync(new URL('../../src/app/method-preview.tsx', import.meta.url), 'utf8');
  for (const k of ['onReset:', 'onHelp:', '<KeysHelp']) assert.ok(legacy.includes(k), `method station: ${k}`);
  // R, ↑, ↓ and B answer only with focus in the lab: both stations hand their root element to the keys
  for (const [name, src] of [['kernel station', station], ['method station', legacy]]) {
    assert.ok(/root: labRoot/.test(src) && /ref=\{labRoot\}/.test(src), `${name}: the lab root`);
  }
});

test('the lab keys answer only with focus in the lab: not on the page, nor outside the lab root', () => {
  const node = (parent = null) => ({ parent });
  const root = node();
  root.contains = (x) => { for (let n = x; n; n = n.parent) if (n === root) return true; return false; };
  const button = node(node(root));
  const body = node();
  assert.equal(inLab(button, root), true);
  assert.equal(inLab(root, root), true);
  assert.equal(inLab(body, root), false, 'focus on the page: ↑ and ↓ scroll');
  assert.equal(inLab(null, root), false);
  assert.equal(inLab(button, null), false, 'no lab mounted');
});

test('a focusable chart or 3D view and a focusable scrolling box own the arrows, not the other keys', () => {
  const svg = { ...el('svg'), closest: (sel) => (sel === 'svg[tabindex]' ? {} : null), tabIndex: 0 };
  const inSvg = { ...el('circle'), closest: (sel) => (sel === 'svg[tabindex]' ? svg : null) };
  for (const target of [svg, inSvg]) {
    assert.equal(ownsKey(target, 'ArrowUp'), true);
    assert.equal(ownsKey(target, 'ArrowDown'), true);
    assert.equal(ownsKey(target, 'r'), false);
    assert.equal(ownsKey(target, 'b'), false);
  }
  const box = (over, tabIndex = 0) => ({ ...el('DIV'), closest: () => null, tabIndex, scrollHeight: over ? 900 : 300, clientHeight: 300, scrollWidth: 200, clientWidth: 200 });
  assert.equal(ownsKey(box(true), 'ArrowDown'), true, 'a focusable box that scrolls');
  assert.equal(ownsKey(box(true), 'ArrowLeft'), false, 'nothing to scroll sideways');
  assert.equal(ownsKey(box(true), 'r'), false);
  assert.equal(ownsKey(box(false), 'ArrowDown'), false, 'a box that does not scroll');
  assert.equal(ownsKey(box(true, -1), 'ArrowDown'), false, 'not focusable from the keyboard');
  const tallButton = { ...el('BUTTON'), closest: () => null, tabIndex: 0, scrollHeight: 900, clientHeight: 300 };
  assert.equal(ownsKey(tallButton, 'ArrowUp'), false, 'a button never scrolls');
});
