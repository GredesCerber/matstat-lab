// #293: which renderer the page's main-thread work belongs to. A probe injected before the app loads
// (page.addInitScript(installRendererProbe)) records, while it is recording:
// - every animation-frame and timer callback (requestAnimationFrame, setTimeout, setInterval) with its duration and the
//   app module that asked for it, read from the stack at the request (`src/app/plate-canvas.tsx`, …);
// - every React commit, through a minimal React DevTools hook: which components rendered in it, which of them started
//   the render (the outermost ones: the component whose state changed) and, in development builds, how long it took;
// - calls of Number#toLocaleString and constructions of Intl.NumberFormat made by the app's own modules (#293: the
//   app reuses its formatters).
// The summary (which renderer is responsible for slow frames and long tasks) is in renderer-report.mjs.
// Playwright serialises the function into the page, so it must not use anything from this module's scope. `win`
// defaults to the page's window; the unit test passes a fake one.
export function installRendererProbe(win = window) {
  if (win.__rendererProbe) return;
  const now = () => win.performance.now();
  let recording = false;
  let work = [];
  let commits = [];
  let formats = { toLocaleString: [], numberFormat: [] };

  /** The first app module (`src/…`) or dependency (`node_modules/…`) in a stack, or 'unknown'. */
  const sourceOf = (stack) => {
    for (const line of String(stack ?? '').split('\n')) {
      const m = /\/((?:src|node_modules)\/[^?#:)\s]+)/.exec(line);
      if (m) return m[1].replace(/^node_modules\/\.vite\/deps\//, 'deps/');
    }
    return 'unknown';
  };
  const timed = (kind, source, callback) => function timedCallback(...args) {
    if (!recording) return callback.apply(this, args);
    const start = now();
    try {
      return callback.apply(this, args);
    } finally {
      work.push({ kind, renderer: source, start, duration: now() - start });
    }
  };
  // A loop passes the same callback every frame: its source is read once.
  const sources = new WeakMap();
  const sourceOfCallback = (callback) => {
    let source = sources.get(callback);
    if (source === undefined) {
      source = sourceOf(new Error().stack);
      sources.set(callback, source);
    }
    return source;
  };
  const rafRaw = win.requestAnimationFrame?.bind(win);
  if (rafRaw) {
    win.requestAnimationFrame = function requestAnimationFrame(callback) {
      if (typeof callback !== 'function') return rafRaw(callback);
      return rafRaw(timed('frame', sourceOfCallback(callback), callback));
    };
  }
  for (const name of ['setTimeout', 'setInterval']) {
    const raw = win[name]?.bind(win);
    if (!raw) continue;
    win[name] = function timer(callback, ...rest) {
      if (typeof callback !== 'function') return raw(callback, ...rest);
      return raw(timed('timer', sourceOfCallback(callback), callback), ...rest);
    };
  }

  // Formatting calls made by the app's modules while recording.
  const appCaller = () => {
    const source = sourceOf(new Error().stack.split('\n').slice(3).join('\n'));
    return source.startsWith('src/') ? source : null;
  };
  const toLocaleStringRaw = win.Number?.prototype?.toLocaleString;
  if (toLocaleStringRaw) {
    win.Number.prototype.toLocaleString = function toLocaleString(...args) {
      if (recording) {
        const caller = appCaller();
        if (caller) formats.toLocaleString.push(caller);
      }
      return toLocaleStringRaw.apply(this, args);
    };
  }
  const NumberFormatRaw = win.Intl?.NumberFormat;
  if (NumberFormatRaw && typeof Proxy === 'function') {
    const counted = () => {
      if (!recording) return;
      const caller = appCaller();
      if (caller) formats.numberFormat.push(caller);
    };
    win.Intl.NumberFormat = new Proxy(NumberFormatRaw, {
      construct(target, args, newTarget) {
        counted();
        return Reflect.construct(target, args, newTarget === win.Intl.NumberFormat ? target : newTarget);
      },
      apply(target, self, args) {
        counted();
        return Reflect.apply(target, self, args);
      },
    });
  }

  // React: a minimal DevTools hook. A fiber took part in a render when React cloned it for that render: its `return`
  // is the parent that was rendered. A subtree React skipped keeps the fibers of the previous tree, whose `return` is
  // the parent's other copy, so it is not walked. A cloned fiber with the PerformedWork flag (1) rendered.
  const PERFORMED_WORK = 1;
  const RENDERING_TAGS = new Set([0, 1, 11, 15]); // function, class, forwardRef, simple memo (a memo's inner fiber)
  const nameOf = (fiber) => {
    const type = fiber.type;
    if (!type) return 'Anonymous';
    if (fiber.tag === 11) return type.displayName || type.render?.displayName || type.render?.name || 'ForwardRef';
    return type.displayName || type.name || 'Anonymous';
  };
  function renderedIn(rootFiber) {
    const rendered = [];
    const triggers = [];
    const stack = [[rootFiber, false]];
    while (stack.length) {
      const [fiber, inside] = stack.pop();
      let below = inside;
      if (RENDERING_TAGS.has(fiber.tag) && (fiber.flags & PERFORMED_WORK) === PERFORMED_WORK) {
        const name = nameOf(fiber);
        rendered.push(name);
        if (!inside) triggers.push(name);
        below = true;
      }
      for (let child = fiber.child; child; child = child.sibling) {
        if (child.return === fiber) stack.push([child, below]);
      }
    }
    return { rendered, triggers };
  }
  let renderers = 0;
  if (!win.__REACT_DEVTOOLS_GLOBAL_HOOK__) {
    win.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      isDisabled: false,
      renderers: new Map(),
      inject(internals) {
        renderers += 1;
        this.renderers.set(renderers, internals);
        return renderers;
      },
      onCommitFiberRoot(_id, root) {
        if (!recording) return;
        const time = now();
        const { rendered, triggers } = renderedIn(root.current);
        const duration = Number(root.current.actualDuration);
        commits.push({ time, duration: Number.isFinite(duration) ? duration : 0, rendered, triggers });
      },
      onCommitFiberUnmount() {},
      onPostCommitFiberRoot() {},
      onScheduleFiberRoot() {},
      setStrictMode() {},
      checkDCE() {},
    };
  }

  win.__rendererProbe = {
    /** True once React has connected to the hook (false if another hook was there first). */
    reactConnected: () => renderers > 0,
    sourceOf,
    start() {
      work = [];
      commits = [];
      formats = { toLocaleString: [], numberFormat: [] };
      recording = true;
    },
    /** Stops recording and returns what was recorded: `{ work, commits, formats }`. */
    stop() {
      recording = false;
      return { work, commits, formats };
    },
  };
}
