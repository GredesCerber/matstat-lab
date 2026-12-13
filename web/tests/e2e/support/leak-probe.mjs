// #199: a probe injected before the app loads (page.addInitScript(installLeakProbe)). It wraps the browser APIs that
// keep a scene alive after it closes and counts what is still running:
// - rAF chains: the requests that are pending between frames. A loop asks for its next frame inside the current
//   one, so a live loop always has one request waiting; a one-off request fires within a frame. The count is the
//   median of many samples taken between frames, so one-off requests do not show up as chains.
// - intervals: setInterval timers not yet cleared;
// - workers: Workers constructed and not yet terminated;
// - GL contexts: WebGL contexts that are not lost and whose canvas has not been garbage collected (force a GC first).
// Playwright serialises the function into the page, so it must not use anything from this module's scope.
// `win` defaults to the page's window; the unit test passes a fake one.
export function installLeakProbe(win = window) {
  if (win.__leakProbe) return;
  const setTimeoutRaw = win.setTimeout.bind(win);
  const rafRaw = win.requestAnimationFrame.bind(win);
  const cafRaw = win.cancelAnimationFrame.bind(win);
  const pendingFrames = new Set();
  win.requestAnimationFrame = function requestAnimationFrame(callback) {
    const id = rafRaw((time) => {
      pendingFrames.delete(id);
      return callback(time);
    });
    pendingFrames.add(id);
    return id;
  };
  win.cancelAnimationFrame = function cancelAnimationFrame(id) {
    pendingFrames.delete(id);
    return cafRaw(id);
  };

  const setIntervalRaw = win.setInterval.bind(win);
  const clearIntervalRaw = win.clearInterval.bind(win);
  const intervals = new Map();
  const where = () => (new Error().stack ?? '').split('\n').slice(3, 5).map((line) => line.trim()).join(' < ');
  win.setInterval = function setInterval(...args) {
    const id = setIntervalRaw(...args);
    intervals.set(id, where());
    return id;
  };
  win.clearInterval = function clearInterval(id) {
    intervals.delete(id);
    return clearIntervalRaw(id);
  };

  const workers = new Map();
  const WorkerRaw = win.Worker;
  if (WorkerRaw) {
    win.Worker = class Worker extends WorkerRaw {
      constructor(url, options) {
        super(url, options);
        workers.set(this, String(url));
      }
      terminate() {
        workers.delete(this);
        return super.terminate();
      }
    };
  }

  const contexts = [];
  const seen = new WeakSet();
  const glTypes = new Set(['webgl', 'webgl2', 'experimental-webgl']);
  const wrapGetContext = (proto) => {
    if (!proto?.getContext) return;
    const getContextRaw = proto.getContext;
    proto.getContext = function getContext(type, ...rest) {
      const context = getContextRaw.call(this, type, ...rest);
      if (context && glTypes.has(type) && !seen.has(context)) {
        seen.add(context);
        contexts.push(win.WeakRef ? new win.WeakRef(context) : { deref: () => context });
      }
      return context;
    };
  };
  wrapGetContext(win.HTMLCanvasElement?.prototype);
  wrapGetContext(win.OffscreenCanvas?.prototype);
  const liveContexts = () => {
    for (let i = contexts.length - 1; i >= 0; i -= 1) if (!contexts[i].deref()) contexts.splice(i, 1);
    return contexts.filter((ref) => !ref.deref().isContextLost()).length;
  };

  const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : 0;
  };
  win.__leakProbe = {
    /** Counts now: rAF chains from `samples` samples `every` ms apart. */
    async measure({ samples = 24, every = 25 } = {}) {
      const pending = [];
      for (let i = 0; i < samples; i += 1) {
        pending.push(pendingFrames.size);
        await new Promise((resolve) => setTimeoutRaw(resolve, every));
      }
      return {
        rafChains: median(pending),
        intervals: intervals.size,
        workers: workers.size,
        glContexts: liveContexts(),
        intervalSources: [...intervals.values()],
        workerUrls: [...workers.values()],
      };
    },
  };
}

/** What `now` has more of than `base`, in words; empty when nothing is left over. */
export function leftOver(now, base) {
  const out = [];
  if (now.rafChains > base.rafChains) out.push(`${now.rafChains - base.rafChains} extra requestAnimationFrame chain(s)`);
  if (now.intervals > base.intervals) {
    const extra = now.intervalSources.filter((source) => !base.intervalSources.includes(source));
    out.push(`${now.intervals - base.intervals} extra interval(s)${extra.length ? ` set at ${extra.join('; ')}` : ''}`);
  }
  if (now.workers > base.workers) {
    const extra = now.workerUrls.filter((url) => !base.workerUrls.includes(url));
    out.push(`${now.workers - base.workers} extra worker(s)${extra.length ? `: ${extra.join(', ')}` : ''}`);
  }
  if (now.glContexts > base.glContexts) out.push(`${now.glContexts - base.glContexts} extra WebGL context(s)`);
  return out;
}
