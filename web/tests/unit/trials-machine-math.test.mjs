// #293: the trials machine's timer stops when there is nothing to show (src/app/stations/trials-machine-math.mjs).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { machineRuns, machineTick } from '../../src/app/stations/trials-machine-math.mjs';

test('rows enter one per tick and land four rows later; the machine is idle once the last ball has landed', () => {
  const queue = [1, 2, 3, 4, 5, 6];
  const landing = [];
  const entered = [];
  const landed = [];
  let ticks = 0;
  for (;;) {
    ticks += 1;
    const step = machineTick(queue, landing, 4);
    if (step.row !== undefined) entered.push(step.row);
    if (step.landed !== undefined) landed.push(step.landed);
    if (step.idle) break;
    assert.ok(ticks < 100, 'the machine settles');
  }
  assert.deepEqual(entered, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(landed, [1, 2, 3, 4, 5, 6], 'every row lands, in order');
  assert.equal(ticks, 10, 'six rows enter, then the four in flight land one per tick');
  assert.deepEqual([queue, landing], [[], []]);
  // With five rows in flight the first lands on the tick the fifth enters.
  const q = [1, 2, 3, 4, 5];
  const l = [];
  const landings = Array.from({ length: 5 }, () => machineTick(q, l, 4).landed);
  const firstLanding = landings.findIndex((x) => x !== undefined);
  assert.equal(firstLanding, 4);
});

test('an empty machine is idle at once', () => {
  assert.deepEqual(machineTick([], [], 4), { row: undefined, landed: undefined, idle: true });
});

test('the timer runs only with work, motion allowed, the figure on screen and the tab visible', () => {
  assert.equal(machineRuns({ reduced: false, onScreen: true, busy: true }), true);
  assert.equal(machineRuns({ reduced: true, onScreen: true, busy: true }), false, 'reduced motion');
  assert.equal(machineRuns({ reduced: false, onScreen: false, busy: true }), false, 'off screen or a hidden tab');
  assert.equal(machineRuns({ reduced: false, onScreen: true, busy: false }), false, 'nothing queued: a stopped experiment');
});
