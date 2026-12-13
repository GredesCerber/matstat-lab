// #293: turns what the renderer probe (renderer-probe.mjs) and the frame sampler (frame-sampler.mjs) recorded into a
// report: frame gaps and long tasks against the #94 budgets, and the renderer responsible for the slow frames and the
// long tasks. Pure functions, covered by tests/unit/renderer-report.test.mjs.
import { BUDGETS, evaluateBudgets, formatFailures, frameGaps, frameStats, longTaskStats } from './perf-budget.mjs';

/** A React commit's renderer: the components that started it (the outermost ones that rendered). */
export function commitRenderer(commit) {
  const triggers = [...new Set(commit.triggers ?? [])];
  if (!triggers.length) return 'React: (no component)';
  return `React: ${triggers.slice(0, 3).join(' + ')}${triggers.length > 3 ? ` + ${triggers.length - 3} more` : ''}`;
}

/** Work items `{ kind, renderer, start, duration }` from the probe's callbacks and commits (a commit ends at its time). */
export function workItems({ work = [], commits = [] }) {
  return [
    ...work.map((w) => ({ kind: w.kind, renderer: w.renderer, start: w.start, duration: Math.max(0, w.duration) })),
    ...commits.map((c) => ({ kind: 'react', renderer: commitRenderer(c), start: c.time - Math.max(0, c.duration), duration: Math.max(0, c.duration) })),
  ];
}

const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
const round = (v) => Math.round(v * 10) / 10;

/**
 * The report. `timestamps` are the animation frames of the sample, `longTasks` its long tasks, `recorded` what the
 * renderer probe returned. A slow frame is a gap over the frame-median budget (16.7 ms): the work inside it is what
 * made it slow. The responsible renderer is the one with the most work in slow frames; with no slow frame, the one
 * with the most work in long tasks; with neither, the busiest one ('total'). Null when nothing was recorded.
 */
export function rendererReport({ timestamps, longTasks = [], recorded, slowFrameMs = BUDGETS.frameMedian.limit }) {
  const items = workItems(recorded ?? {});
  const slow = [];
  for (let i = 1; i < timestamps.length; i++) {
    if (timestamps[i] - timestamps[i - 1] > slowFrameMs) slow.push([timestamps[i - 1], timestamps[i]]);
  }
  const byRenderer = new Map();
  const entry = (item) => {
    let e = byRenderer.get(item.renderer);
    if (!e) byRenderer.set(item.renderer, (e = { renderer: item.renderer, kind: item.kind, calls: 0, totalMs: 0, maxMs: 0, slowFrameMs: 0, longTaskMs: 0 }));
    return e;
  };
  for (const item of items) {
    const e = entry(item);
    const end = item.start + item.duration;
    e.calls += 1;
    e.totalMs += item.duration;
    e.maxMs = Math.max(e.maxMs, item.duration);
    for (const [a, b] of slow) e.slowFrameMs += overlap(item.start, end, a, b);
    for (const t of longTasks) e.longTaskMs += overlap(item.start, end, t.startTime, t.startTime + t.duration);
  }
  const renderers = [...byRenderer.values()]
    .map((e) => ({ ...e, totalMs: round(e.totalMs), maxMs: round(e.maxMs), slowFrameMs: round(e.slowFrameMs), longTaskMs: round(e.longTaskMs) }))
    .sort((a, b) => b.slowFrameMs - a.slowFrameMs || b.longTaskMs - a.longTaskMs || b.totalMs - a.totalMs || a.renderer.localeCompare(b.renderer));
  const top = (key) => renderers.filter((e) => e[key] > 0).sort((a, b) => b[key] - a[key])[0];
  const pick = (key, basis) => { const e = top(key); return e ? { renderer: e.renderer, ms: e[key], basis } : null; };
  const responsible = pick('slowFrameMs', 'slow frames') ?? pick('longTaskMs', 'long tasks') ?? pick('totalMs', 'total');
  const tasks = longTasks.map((t) => {
    let best = null;
    for (const item of items) {
      const ms = overlap(item.start, item.start + item.duration, t.startTime, t.startTime + t.duration);
      if (ms > 0 && (!best || ms > best.ms)) best = { renderer: item.renderer, ms };
    }
    return { startTime: round(t.startTime), duration: round(t.duration), renderer: best?.renderer ?? null };
  });
  return { slowFrames: slow.length, renderers, responsible, attributedLongTasks: tasks };
}

/**
 * The whole #293 frame report: frame gaps and long tasks against the #94 budgets plus the renderer report. `failures`
 * holds the exceeded frame budgets; `message` names each of them and the responsible renderer. Long tasks are reported
 * against the #94 long-task threshold (50 ms) without failing: #94 sets that budget for a kernel run, not for autoplay.
 */
export function frameReport({ timestamps, longTasks = [], recorded }) {
  const stats = frameStats(frameGaps(timestamps));
  const tasks = longTaskStats(longTasks);
  const renderers = rendererReport({ timestamps, longTasks, recorded });
  const failures = evaluateBudgets({ frameMedianMs: stats.frameMedianMs, frameP95Ms: stats.frameP95Ms });
  const blame = renderers.responsible
    ? `responsible renderer: ${renderers.responsible.renderer} (${renderers.responsible.ms} ms of work in ${renderers.responsible.basis})`
    : 'responsible renderer: none recorded';
  const overLongTask = longTasks.filter((t) => t.duration > BUDGETS.longTask.limit).length;
  const summary = [
    `frames ${stats.frames}, median ${round(stats.frameMedianMs)} ms (budget ${BUDGETS.frameMedian.limit}), p95 ${round(stats.frameP95Ms)} ms (budget ${BUDGETS.frameP95.limit})`,
    `long tasks ${tasks.longTasks} (over ${BUDGETS.longTask.limit} ms: ${overLongTask}), longest ${round(tasks.longestTaskMs)} ms`,
    blame,
  ].join('; ');
  const message = failures.length ? `${formatFailures(failures)}\n  ${blame}` : '';
  return { ...stats, ...tasks, ...renderers, failures, summary, message };
}
