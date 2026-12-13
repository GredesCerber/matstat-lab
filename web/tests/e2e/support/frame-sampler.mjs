// #94: samples the page's own animation frames and long tasks in real time (no controlled clock: this is the budget
// measurement itself). The arithmetic on the samples is in perf-budget.mjs.

/**
 * Runs in the page for `durationMs` of real time: records the timestamp of every animation frame and every main-thread
 * long task (Long Tasks API, tasks over 50 ms). Returns `{ timestamps, longTasks, elapsedMs, hidden }`; `hidden` is
 * true if the page was hidden at any point, which would make the sample meaningless.
 */
export function sampleFrames(page, durationMs) {
  return page.evaluate((duration) => new Promise((resolve, reject) => {
    if (!PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
      reject(new Error('the Long Tasks API is not available: the long-task part of the budget cannot be measured'));
      return;
    }
    const longTasks = [];
    const keep = (entries) => {
      for (const e of entries) longTasks.push({ startTime: e.startTime, duration: e.duration, name: e.name });
    };
    const observer = new PerformanceObserver((list) => keep(list.getEntries()));
    observer.observe({ type: 'longtask' });
    const timestamps = [];
    let hidden = document.hidden;
    const onVisibility = () => { hidden ||= document.hidden; };
    document.addEventListener('visibilitychange', onVisibility);
    let first;
    function frame(now) {
      first ??= now;
      timestamps.push(now);
      if (now - first < duration) {
        requestAnimationFrame(frame);
        return;
      }
      // One more task turn so the observer delivers the last entries.
      setTimeout(() => {
        keep(observer.takeRecords());
        observer.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
        resolve({ timestamps, longTasks: longTasks.filter((t) => t.startTime >= first), elapsedMs: now - first, hidden });
      }, 0);
    }
    requestAnimationFrame(frame);
  }), durationMs);
}
