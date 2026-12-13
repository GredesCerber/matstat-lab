// #271: projector keys. ↑ and ↓ move the size along a 1-2-5 scale inside its range; keys typed into a text or number
// field, or arrows on a slider, belong to that field and never control the lab.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ownsKey, sizeScale, stepOnScale } from '../../src/app/stations/hotkeys-math.mjs';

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
});
