// #293: the renderer probe and the frame report (tests/e2e/support/renderer-probe.mjs, renderer-report.mjs). A fake
// window stands in for the page; the e2e spec (motion-budget.spec.mjs) runs the probe in the real app.
import assert from 'node:assert/strict';
import test from 'node:test';
import { installRendererProbe } from '../e2e/support/renderer-probe.mjs';
import { commitRenderer, frameReport, rendererReport, workItems } from '../e2e/support/renderer-report.mjs';

function fakeWindow() {
  let clock = 0;
  let nextFrame = 0;
  const frames = new Map();
  const timers = [];
  const win = {
    performance: { now: () => clock },
    requestAnimationFrame: (cb) => { nextFrame += 1; frames.set(nextFrame, cb); return nextFrame; },
    setTimeout: (cb) => { timers.push(cb); return timers.length; },
    setInterval: (cb) => { timers.push(cb); return timers.length; },
    Number: { prototype: { toLocaleString() { return 'n'; } } },
    Intl: { NumberFormat: class NumberFormat { format(v) { return String(v); } } },
  };
  win.advance = (ms) => { clock += ms; };
  win.frame = () => { const due = [...frames.values()]; frames.clear(); for (const cb of due) cb(clock); };
  win.runTimers = () => { for (const cb of timers.splice(0)) cb(); };
  return win;
}

/** A fiber: `rendered` sets the PerformedWork flag. Children are linked to `parent` unless `stale` keeps them on its other copy. */
function fiber(tag, name, { rendered = true, children = [], stale = false } = {}) {
  const f = { tag, type: name ? { name } : null, flags: rendered ? 1 : 0, child: null, sibling: null, return: null, actualDuration: 3 };
  let previous = null;
  for (const c of children) {
    c.return = stale ? { other: true } : f;
    if (previous) previous.sibling = c; else f.child = c;
    previous = c;
  }
  return f;
}

test('#293 animation-frame and timer callbacks are timed while recording, and only then', () => {
  const win = fakeWindow();
  installRendererProbe(win);
  const p = win.__rendererProbe;
  win.requestAnimationFrame(() => win.advance(5));
  win.frame();
  p.start();
  const loop = () => { win.advance(4); win.requestAnimationFrame(loop); };
  win.requestAnimationFrame(loop);
  win.frame();
  win.frame();
  win.setTimeout(() => win.advance(7), 10);
  win.runTimers();
  const { work } = p.stop();
  win.frame();
  assert.deepEqual(work.map((w) => [w.kind, w.duration]), [['frame', 4], ['frame', 4], ['timer', 7]]);
  assert.ok(work.every((w) => typeof w.renderer === 'string'));
});

test('#293 the source of a callback is the first app module or dependency in its stack', () => {
  const win = fakeWindow();
  installRendererProbe(win);
  const { sourceOf } = win.__rendererProbe;
  assert.equal(sourceOf('Error\n    at requestAnimationFrame (<anonymous>:12:3)\n    at loop (http://127.0.0.1:4173/src/app/plate-canvas.tsx?t=1:160:20)'), 'src/app/plate-canvas.tsx');
  assert.equal(sourceOf('Error\n    at tick (http://127.0.0.1:4173/node_modules/.vite/deps/motion.js?v=1:9:9)'), 'deps/motion.js');
  assert.equal(sourceOf('Error\n    at x (http://127.0.0.1:4173/assets/index-a1.js:1:1)'), 'unknown');
  assert.equal(sourceOf(undefined), 'unknown');
});

test('#293 the React hook names the components that rendered in a commit and the ones that started it', () => {
  const win = fakeWindow();
  installRendererProbe(win);
  const hook = win.__REACT_DEVTOOLS_GLOBAL_HOOK__;
  assert.equal(win.__rendererProbe.reactConnected(), false);
  assert.equal(hook.inject({}), 1);
  assert.equal(win.__rendererProbe.reactConnected(), true);

  // App (bailed out) > [ReadyStation (bailed out) > Chart (rendered) > Axes (rendered)], Legend (bailed out),
  // and a skipped subtree (KernelStation, still the previous copy) that rendered in an earlier commit.
  const axes = fiber(15, 'Axes');
  const chart = fiber(0, 'Chart', { children: [fiber(5, null, { rendered: false, children: [axes] })] });
  const skippedInner = fiber(0, 'Readouts');
  const skipped = fiber(0, 'Old', { children: [skippedInner] });
  const station = fiber(0, 'ReadyStation', { rendered: false, children: [chart, fiber(14, null, { rendered: false })] });
  const host = fiber(5, null, { rendered: false, children: [station] });
  const app = fiber(0, 'App', { rendered: false, children: [host] });
  // `skipped` hangs under the app but React did not clone it: its return is the app's other copy.
  host.sibling = skipped;
  skipped.return = { other: true };
  const root = { current: fiber(3, null, { rendered: false, children: [app] }) };

  hook.onCommitFiberRoot(1, root); // not recording: ignored
  win.__rendererProbe.start();
  hook.onCommitFiberRoot(1, root);
  const { commits } = win.__rendererProbe.stop();
  assert.equal(commits.length, 1);
  assert.deepEqual(commits[0].rendered.sort(), ['Axes', 'Chart']);
  assert.deepEqual(commits[0].triggers, ['Chart']);
  assert.equal(commits[0].duration, 3);
  assert.equal(commitRenderer(commits[0]), 'React: Chart');
});

test('#293 a hook that is already there is left alone (React then reports nothing to the probe)', () => {
  const win = fakeWindow();
  const existing = { inject: () => 7 };
  win.__REACT_DEVTOOLS_GLOBAL_HOOK__ = existing;
  installRendererProbe(win);
  assert.equal(win.__REACT_DEVTOOLS_GLOBAL_HOOK__, existing);
  assert.equal(win.__rendererProbe.reactConnected(), false);
});

test('#293 formatting by the app is counted while recording; formatting by a dependency is not', () => {
  const win = fakeWindow();
  installRendererProbe(win);
  win.__rendererProbe.start();
  (5).toLocaleString.call(5); // the real prototype is untouched
  win.Number.prototype.toLocaleString.call(5); // called from this test file: not an app module
  const nf = new win.Intl.NumberFormat('en-US');
  assert.equal(nf.format(2), '2');
  const { formats } = win.__rendererProbe.stop();
  assert.deepEqual(formats, { toLocaleString: [], numberFormat: [] });
});

test('#293 the renderer report blames the renderer with the most work in slow frames', () => {
  const timestamps = [0, 16, 32, 82, 98, 160];
  const recorded = {
    work: [
      { kind: 'frame', renderer: 'src/app/plate-canvas.tsx', start: 1, duration: 3 },
      { kind: 'frame', renderer: 'src/app/plate-canvas.tsx', start: 33, duration: 4 },
      { kind: 'frame', renderer: 'src/app/stations/use-tween.ts', start: 99, duration: 2 },
    ],
    commits: [
      { time: 80, duration: 40, triggers: ['ReadyStation'], rendered: ['ReadyStation', 'Chart'] },
      { time: 150, duration: 30, triggers: ['Chart'], rendered: ['Chart'] },
    ],
  };
  const items = workItems(recorded);
  assert.equal(items.length, 5);
  assert.deepEqual(items.at(-1), { kind: 'react', renderer: 'React: Chart', start: 120, duration: 30 });
  const report = rendererReport({ timestamps, longTasks: [{ startTime: 40, duration: 60 }], recorded });
  assert.equal(report.slowFrames, 2, 'the gaps 32→82 and 98→160');
  assert.deepEqual(report.responsible, { renderer: 'React: ReadyStation', ms: 40, basis: 'slow frames' });
  assert.equal(report.renderers[0].renderer, 'React: ReadyStation');
  assert.equal(report.renderers.find((r) => r.renderer === 'src/app/plate-canvas.tsx').slowFrameMs, 4);
  assert.deepEqual(report.attributedLongTasks, [{ startTime: 40, duration: 60, renderer: 'React: ReadyStation' }]);
});

test('#293 with no slow frame the long tasks, then the busiest renderer, are blamed; nothing recorded blames none', () => {
  const recorded = { work: [{ kind: 'frame', renderer: 'a', start: 1, duration: 2 }, { kind: 'timer', renderer: 'b', start: 5, duration: 6 }] };
  assert.deepEqual(rendererReport({ timestamps: [0, 16, 32], recorded }).responsible, { renderer: 'b', ms: 6, basis: 'total' });
  assert.deepEqual(rendererReport({ timestamps: [0, 16, 32], longTasks: [{ startTime: 0, duration: 3 }], recorded }).responsible,
    { renderer: 'a', ms: 2, basis: 'long tasks' });
  assert.equal(rendererReport({ timestamps: [0, 16], recorded: {} }).responsible, null);
  assert.equal(commitRenderer({ triggers: [] }), 'React: (no component)');
  assert.equal(commitRenderer({ triggers: ['A', 'B', 'A', 'C', 'D', 'E'] }), 'React: A + B + C + 2 more');
});

test('#293 the frame report judges the #94 frame budgets and names the responsible renderer when one fails', () => {
  const smooth = frameReport({ timestamps: Array.from({ length: 61 }, (_, i) => i * 16), recorded: { work: [] } });
  assert.deepEqual(smooth.failures, []);
  assert.equal(smooth.message, '');
  assert.match(smooth.summary, /median 16 ms \(budget 16\.7\), p95 16 ms \(budget 33\)/);

  const timestamps = Array.from({ length: 21 }, (_, i) => i * 40);
  const recorded = { commits: timestamps.slice(1).map((t) => ({ time: t - 1, duration: 30, triggers: ['ReadyStation'] })) };
  const slow = frameReport({ timestamps, longTasks: [{ startTime: 100, duration: 70 }], recorded });
  assert.deepEqual(slow.failures.map((f) => f.budget), ['frameMedian', 'frameP95']);
  assert.match(slow.message, /frame-time median budget \(CPU 4x, 10 s\) exceeded: 40\.0 ms > 16\.7 ms/);
  assert.match(slow.message, /frame-time p95 budget/);
  assert.match(slow.message, /responsible renderer: React: ReadyStation \(600 ms of work in slow frames\)/);
  assert.match(slow.summary, /long tasks 1 \(over 50 ms: 1\), longest 70 ms/);
  assert.equal(slow.longTasks, 1);
  assert.equal(slow.attributedLongTasks[0].renderer, 'React: ReadyStation');
});
