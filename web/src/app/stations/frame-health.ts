/**
 * How the page is doing right now, from the gaps between its own animation frames. A frame that came more than
 * SLOW_FRAME_MS after the one before is "slow": something on the main thread (a render, a layout, a long task) held
 * the page. Autoplay uses this to be polite on a slow device (#579): the next draw waits until the page has had a
 * smooth stretch, and the glides and the one-by-one draws that exist only to be looked at are skipped while the page
 * is slow. On a device that keeps up nothing here ever fires, so the pace and the animations are the designed ones.
 *
 * The frame loop runs only while somebody asks (`sinceSlow` or `janky`) and stops by itself after IDLE_STOP_MS
 * without a question.
 */
export const SLOW_FRAME_MS = 40;
/** A page that has had no slow frame for this long is smooth again. */
export const SMOOTH_MS = 1500;
/** The loop stops this long after the last question. */
const IDLE_STOP_MS = 4000;

type Env = {
  now: () => number;
  raf: (cb: (t: number) => void) => number;
  caf: (id: number) => void;
  /** True while the page is hidden: a frame gap across it says nothing about the page's load. */
  hidden: () => boolean;
};

export function createFrameHealth(env: Env) {
  let id = 0;
  let last = -1;
  let lastSlowAt = -Infinity;
  let askedAt = 0;
  const loop = (frameTime: number) => {
    id = 0;
    if (env.hidden()) last = -1;
    else {
      if (last >= 0 && frameTime - last > SLOW_FRAME_MS) lastSlowAt = frameTime;
      last = frameTime;
    }
    if (env.now() - askedAt < IDLE_STOP_MS) id = env.raf(loop);
    else last = -1;
  };
  const ask = () => {
    askedAt = env.now();
    if (!id) {
      last = -1;
      id = env.raf(loop);
    }
  };
  return {
    /** Milliseconds since the last slow frame (Infinity when there was none). */
    sinceSlow(): number {
      ask();
      return env.now() - lastSlowAt;
    },
    /** Whether a slow frame was seen within the last `within` ms. */
    janky(within = SMOOTH_MS): boolean {
      return this.sinceSlow() < within;
    },
    stop() {
      if (id) env.caf(id);
      id = 0;
      last = -1;
    },
  };
}

let shared: ReturnType<typeof createFrameHealth> | null = null;
/** The page's own meter; with no window (a server render, a test in node) the page is never slow. */
export function frameHealth() {
  if (typeof window === 'undefined') return { sinceSlow: () => Infinity, janky: () => false, stop: () => {} };
  return (shared ??= createFrameHealth({
    now: () => performance.now(),
    raf: (cb) => requestAnimationFrame(cb),
    caf: (i) => cancelAnimationFrame(i),
    hidden: () => document.hidden,
  }));
}
