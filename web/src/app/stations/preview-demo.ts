/**
 * #290: the queue of home-card demos. A card without a saved snapshot asks once for its station's demo; the demos run
 * one at a time in a single worker (at most one in flight for the whole page), start only after the page has loaded
 * and the main thread is idle, wait while a station is open, and each station's demo is computed once and kept in the
 * preview cache. The worker ends when the queue is empty.
 */
import { checkSnapshot, type PreviewSnapshot } from './preview-snapshot.mjs';
import { savePreview } from './preview-store';
import type { DemoReply, DemoRequest } from './preview-worker';

const asked = new Set<string>();
/** How long one demo may take in the worker before it is given up (demos are small: R and reps are capped). */
const DEMO_TIMEOUT_MS = 20_000;
const queue: { station: string; kernel: string }[] = [];
let busy = false;
let paused = false;
let worker: Worker | null = null;
let workerFailed = false;
let seq = 0;
let idleTimer: number | undefined;

/** Resolves once the page has loaded and a moment has passed, so demos never compete with the first paint. */
const settled = new Promise<void>((resolve) => {
  const go = () => window.setTimeout(resolve, 1200);
  if (document.readyState === 'complete') go();
  else window.addEventListener('load', go, { once: true });
});
const whenIdle = (fn: () => void) =>
  typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 2000 }) : window.setTimeout(fn, 50);

/** Asks for a station's demo snapshot; repeated asks for the same station do nothing. */
export function requestDemo(station: string, kernel: string) {
  if (asked.has(station)) return;
  asked.add(station);
  queue.push({ station, kernel });
  void settled.then(pump);
}

/** Holds the queue while a station is open (its own kernel has the CPU), and resumes it on close. */
export function pauseDemos(value: boolean) {
  paused = value;
  if (!paused) void settled.then(pump);
}

function pump() {
  if (busy || paused || !queue.length) return;
  busy = true;
  whenIdle(() => {
    const job = queue.shift();
    if (!job) {
      busy = false;
      return;
    }
    run(job).then(
      (snap) => {
        if (snap && checkSnapshot(snap)) savePreview(snap);
        else asked.delete(job.station); // no usable demo: a later visit to the card may ask again
      },
      () => { asked.delete(job.station); /* no demo now: the card keeps its empty frame; a later visit may ask again */ },
    ).finally(() => {
      busy = false;
      if (queue.length) pump();
      else retire();
    });
  });
}

function retire() {
  window.clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    if (busy || queue.length) return;
    worker?.terminate();
    worker = null;
  }, 5000);
}

function run(job: { station: string; kernel: string }): Promise<PreviewSnapshot | null> {
  window.clearTimeout(idleTimer);
  if (!worker && !workerFailed) {
    try {
      worker = new Worker(new URL('./preview-worker.ts', import.meta.url), { type: 'module' });
    } catch {
      workerFailed = true;
    }
  }
  const w = worker;
  if (!w) return import('./preview-demo-run').then((m) => m.computeDemo(job.station, job.kernel));
  return new Promise((resolve, reject) => {
    const id = ++seq;
    // A kernel that never answers must not hold the queue: give up on it, drop the worker and let the next demo run.
    const timer = window.setTimeout(() => {
      done();
      w.terminate();
      if (worker === w) worker = null;
      reject(new Error('demo timed out'));
    }, DEMO_TIMEOUT_MS);
    const done = () => {
      window.clearTimeout(timer);
      w.removeEventListener('message', onMessage);
      w.removeEventListener('error', onError);
    };
    const onMessage = (e: MessageEvent<DemoReply>) => {
      if (e.data.id !== id) return;
      done();
      if (e.data.error) reject(new Error(e.data.error));
      else resolve(e.data.snapshot as PreviewSnapshot | null);
    };
    const onError = () => {
      // The worker could not start (old browser, blocked module workers): compute here instead, still one at a time.
      done();
      workerFailed = true;
      w.terminate();
      worker = null;
      import('./preview-demo-run').then((m) => m.computeDemo(job.station, job.kernel)).then(resolve, reject);
    };
    w.addEventListener('message', onMessage);
    w.addEventListener('error', onError);
    w.postMessage({ id, station: job.station, kernel: job.kernel } satisfies DemoRequest);
  });
}
