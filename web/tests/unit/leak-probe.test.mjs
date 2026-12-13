import assert from 'node:assert/strict';
import test from 'node:test';
import { installLeakProbe, leftOver } from '../e2e/support/leak-probe.mjs';

// #199: the leak probe counts live rAF chains, intervals, workers and WebGL contexts. A fake window stands in for the
// page so the counting is checked here; the e2e spec (leak-check.spec.mjs) runs it in the real app.
function fakeWindow() {
  let nextFrame = 0;
  const frames = new Map();
  class FakeWorker {
    constructor(url) { this.url = url; this.alive = true; }
    terminate() { this.alive = false; }
  }
  class FakeContext {
    constructor() { this.lost = false; }
    isContextLost() { return this.lost; }
  }
  class FakeCanvas {
    getContext(type) {
      if (type === '2d') return { kind: '2d' };
      this.context ??= new FakeContext();
      return this.context;
    }
  }
  const win = {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    setInterval: (fn, ms) => setInterval(fn, ms),
    clearInterval: (id) => clearInterval(id),
    requestAnimationFrame: (cb) => { nextFrame += 1; frames.set(nextFrame, cb); return nextFrame; },
    cancelAnimationFrame: (id) => { frames.delete(id); },
    Worker: FakeWorker,
    HTMLCanvasElement: FakeCanvas,
    WeakRef,
  };
  /** Runs one animation frame: every callback pending now. */
  win.frame = () => {
    const due = [...frames.entries()];
    frames.clear();
    for (const [, cb] of due) cb(0);
  };
  return win;
}

const probe = (win) => win.__leakProbe.measure({ samples: 5, every: 1 });

test('#199 a loop that asks for its next frame counts as a chain until it stops; one-off frames do not', async () => {
  const win = fakeWindow();
  installLeakProbe(win);
  assert.equal((await probe(win)).rafChains, 0);
  let running = true;
  const loop = () => { if (running) win.requestAnimationFrame(loop); };
  win.requestAnimationFrame(loop);
  win.requestAnimationFrame(loop);
  assert.equal((await probe(win)).rafChains, 2);
  win.frame();
  win.frame();
  assert.equal((await probe(win)).rafChains, 2, 'a chain keeps one request pending between frames');
  running = false;
  win.frame();
  assert.equal((await probe(win)).rafChains, 0);

  const id = win.requestAnimationFrame(() => {});
  win.cancelAnimationFrame(id);
  assert.equal((await probe(win)).rafChains, 0, 'a cancelled request is not pending');
});

test('#199 intervals count until cleared and name where they were set', async () => {
  const win = fakeWindow();
  installLeakProbe(win);
  const a = win.setInterval(() => {}, 1000);
  const b = win.setInterval(() => {}, 1000);
  let now = await probe(win);
  assert.equal(now.intervals, 2);
  assert.match(now.intervalSources[0], /leak-probe\.test\.mjs/);
  win.clearInterval(a);
  win.clearInterval(b);
  now = await probe(win);
  assert.equal(now.intervals, 0);
});

test('#199 workers count until terminated', async () => {
  const win = fakeWindow();
  installLeakProbe(win);
  const worker = new win.Worker('/kernel-worker.ts', { type: 'module' });
  let now = await probe(win);
  assert.equal(now.workers, 1);
  assert.deepEqual(now.workerUrls, ['/kernel-worker.ts']);
  worker.terminate();
  now = await probe(win);
  assert.equal(now.workers, 0);
});

test('#199 WebGL contexts count once per context until lost; 2D contexts are not counted', async () => {
  const win = fakeWindow();
  installLeakProbe(win);
  const canvas = new win.HTMLCanvasElement();
  const gl = canvas.getContext('webgl2');
  canvas.getContext('webgl2');
  new win.HTMLCanvasElement().getContext('2d');
  assert.equal((await probe(win)).glContexts, 1);
  gl.lost = true;
  assert.equal((await probe(win)).glContexts, 0);
});

test('#199 installing twice keeps one probe', async () => {
  const win = fakeWindow();
  installLeakProbe(win);
  const first = win.__leakProbe;
  installLeakProbe(win);
  assert.equal(win.__leakProbe, first);
  const id = win.setInterval(() => {}, 1000);
  const now = await probe(win);
  win.clearInterval(id);
  assert.equal(now.intervals, 1, 'the second install did not wrap setInterval again');
});

test('#199 leftOver names what is above the at-rest baseline and nothing else', () => {
  const base = { rafChains: 1, intervals: 1, workers: 0, glContexts: 1, intervalSources: ['at clock (app.tsx:1)'], workerUrls: [] };
  assert.deepEqual(leftOver(base, base), []);
  assert.deepEqual(leftOver({ ...base, rafChains: 0, glContexts: 0 }, base), []);
  const now = { rafChains: 3, intervals: 2, workers: 1, glContexts: 2, intervalSources: ['at clock (app.tsx:1)', 'at tick (clt.tsx:9)'], workerUrls: ['kernel-worker.ts'] };
  assert.deepEqual(leftOver(now, base), [
    '2 extra requestAnimationFrame chain(s)',
    '1 extra interval(s) set at at tick (clt.tsx:9)',
    '1 extra worker(s): kernel-worker.ts',
    '1 extra WebGL context(s)',
  ]);
});

test('#199 the probe runs from its source alone, the way addInitScript sends it into the page', async () => {
  const win = fakeWindow();
  // eslint-disable-next-line no-new-func
  new Function('win', `(${installLeakProbe.toString()})(win);`)(win);
  const worker = new win.Worker('w.js');
  assert.equal((await probe(win)).workers, 1);
  worker.terminate();
});
