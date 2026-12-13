import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SLOW_FRAME_MS, SMOOTH_MS, createFrameHealth } from '../../src/app/stations/frame-health.ts';

// #579: the frame meter that lets autoplay be polite on a slow device. A fake page: time and animation frames move
// only when the test moves them.
function fakePage() {
  const page = { time: 0, hidden: false, callbacks: new Map(), next: 1 };
  const env = {
    now: () => page.time,
    raf: (cb) => { const id = page.next++; page.callbacks.set(id, cb); return id; },
    caf: (id) => { page.callbacks.delete(id); },
    hidden: () => page.hidden,
  };
  /** One animation frame `gap` ms after the last. */
  page.frame = (gap) => {
    page.time += gap;
    const due = [...page.callbacks.entries()];
    page.callbacks.clear();
    for (const [, cb] of due) cb(page.time);
  };
  return { page, env };
}

test('#579 a page with no slow frame is smooth: sinceSlow is infinite and janky is false', () => {
  const { page, env } = fakePage();
  const health = createFrameHealth(env);
  assert.equal(health.sinceSlow(), Infinity);
  for (let i = 0; i < 20; i++) page.frame(16.7);
  assert.equal(health.janky(), false);
  assert.equal(health.sinceSlow(), Infinity);
});

test('#579 a frame later than the slow limit makes the page janky until the smooth stretch has passed', () => {
  const { page, env } = fakePage();
  const health = createFrameHealth(env);
  health.sinceSlow(); // starts the loop
  page.frame(16.7);
  page.frame(16.7);
  page.frame(SLOW_FRAME_MS + 60); // one long frame
  assert.equal(health.janky(), true);
  assert.ok(health.sinceSlow() < SMOOTH_MS);
  // Smooth frames after it: the page is smooth again once SMOOTH_MS have passed since the slow one.
  while (page.time < 1000 + SMOOTH_MS) page.frame(16.7);
  health.sinceSlow(); // keep the loop asked for
  assert.equal(health.janky(), false);
});

test('#579 a frame gap across a hidden page is not a slow frame', () => {
  const { page, env } = fakePage();
  const health = createFrameHealth(env);
  health.sinceSlow();
  page.frame(16.7);
  page.hidden = true;
  page.frame(10_000); // the tab was in the background
  page.hidden = false;
  page.frame(16.7);
  assert.equal(health.janky(), false);
});

test('#579 the frame loop stops by itself when nobody asks', () => {
  const { page, env } = fakePage();
  const health = createFrameHealth(env);
  health.sinceSlow();
  for (let i = 0; i < 400; i++) page.frame(16.7); // 6.7 s of frames and no question
  assert.equal(page.callbacks.size, 0, 'no animation frame is left requested');
  health.sinceSlow(); // asking again restarts it
  assert.equal(page.callbacks.size, 1);
});
