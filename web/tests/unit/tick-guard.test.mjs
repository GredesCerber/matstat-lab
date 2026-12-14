import test from 'node:test';
import assert from 'node:assert/strict';
import { createTickGuard } from '../../src/app/stations/tick-guard.mjs';

// The updaters of a transition may run more than once (rebase) and after the person acted; model React's queue.
const applyQueue = (state, queue) => queue.reduce((s, u) => u(s), state);

test('a live tick advances once; a person-driven change before it renders makes it a no-op (no skipped or extra draw)', () => {
  const guard = createTickGuard();
  const gen = guard.begin({ seed: 11 });
  const tickUpdater = (s) => (guard.live(gen) ? 11 : s);
  const stepUpdater = (s) => s + 1;
  // The tick is pending; the person presses N: cancel first, then the urgent update.
  guard.cancel();
  // Urgent render: only the step. Transition render re-applies the queue in order: tick (no-op now), step.
  assert.equal(applyQueue(10, [stepUpdater]), 11);
  assert.equal(applyQueue(10, [tickUpdater, stepUpdater]), 11, 'one press = one draw, not two');
  assert.equal(guard.job, null, 'the person draw is never soft');
});

test('a tick that nobody superseded applies, and can be applied again on a rebase', () => {
  const guard = createTickGuard();
  const gen = guard.begin({ seed: 5 });
  const tickUpdater = (s) => (guard.live(gen) ? 5 : s);
  assert.equal(applyQueue(4, [tickUpdater]), 5);
  assert.equal(applyQueue(4, [tickUpdater]), 5);
  assert.deepEqual(guard.job, { seed: 5 });
});

test('pausing cancels a pending tick; a later tick gets a fresh generation', () => {
  const guard = createTickGuard();
  const g1 = guard.begin({ seed: 1 });
  guard.cancel();
  assert.equal(guard.live(g1), false);
  const g2 = guard.begin({ seed: 2 });
  assert.equal(guard.live(g2), true);
  assert.equal(guard.live(g1), false);
});
