import { useSyncExternalStore } from 'react';

/**
 * #197: one device quality profile for every scene, so a weak laptop, a tablet and a phone get a smooth lab.
 *
 * The level is picked once at start from what the browser tells about the device (cores, `deviceMemory`, a coarse
 * pointer, the viewport's device pixels, Save-Data or `prefers-reduced-data`), may step down once in a session when
 * frames are measured slow, and can be forced with `?quality=low|medium|high` (kept in localStorage; `?quality=auto`
 * clears it). Renderers read `dprCap`, `frameMs`, `particleScale` and `blur` from here instead of their own constants.
 *
 * Owner preference from #94 stays binding: a lower level may lower the frame rate or the resolution, never remove
 * motion. The Earth keeps turning and experiments keep autoplaying at every level.
 *
 * Everything below the profiles is plain logic over an injected environment (`createQuality`), so the decision table,
 * the URL override and the step-down are unit-tested in node (web/tests/unit/quality.test.mjs).
 */
export type QualityLevel = 'high' | 'medium' | 'low';
export type QualityProfile = Readonly<{
  level: QualityLevel;
  /** The highest device pixel ratio a canvas backing store uses. */
  dprCap: number;
  /** The shortest gap between two drawn frames of a continuous animation, in ms. */
  frameMs: number;
  /** The share of particles/points a lecture figure draws (the simulation itself is unchanged). */
  particleScale: number;
  /** Whether `backdrop-filter` blurs are allowed (low sets `data-quality="low"` on <html>; CSS turns them off). */
  blur: boolean;
}>;

/**
 * high: what the renderers used before (#195: DPR up to 2, a 60 fps loop).
 * medium: what PlateCanvas gave a "small" (≤ 4 core) machine before, a little sharper: DPR 1.5 and a 22 ms frame gap
 *   (30 fps on a 60 Hz display, 40 on 120 Hz), 60 % of the particles.
 * low: DPR 1, 30 fps at most, about a third of the particles and no live blurs.
 */
export const QUALITY_PROFILES: Readonly<Record<QualityLevel, QualityProfile>> = {
  high: { level: 'high', dprCap: 2, frameMs: 16, particleScale: 1, blur: true },
  medium: { level: 'medium', dprCap: 1.5, frameMs: 22, particleScale: 0.6, blur: true },
  low: { level: 'low', dprCap: 1, frameMs: 33, particleScale: 0.35, blur: false },
};

export const QUALITY_LEVELS: readonly QualityLevel[] = ['high', 'medium', 'low'];
export const isQualityLevel = (v: unknown): v is QualityLevel => v === 'high' || v === 'medium' || v === 'low';

/** What the browser tells about the device. `null` where it does not say (Safari and Firefox have no deviceMemory). */
export type DeviceSignals = {
  cores: number | null;
  /** `navigator.deviceMemory` in GB (Chrome rounds it and caps it at 8). */
  memory: number | null;
  /** `(pointer: coarse)`: a touch screen is the main input. */
  coarse: boolean;
  /** The viewport in CSS pixels and the device pixel ratio. */
  width: number;
  height: number;
  dpr: number;
  /** Save-Data (`navigator.connection.saveData`) or `(prefers-reduced-data: reduce)`. */
  saveData: boolean;
};

/**
 * The thresholds of the decision table.
 * - 2 cores or 2 GB or less is a low-end phone or an old netbook: low.
 * - A touch device with more than 4 MP of device pixels (a large tablet: 1024×1366 at DPR 2 is 5.6 MP) fills a
 *   full-viewport canvas with a mobile GPU: low. A phone stays below it (430×932 at DPR 3 is 3.6 MP).
 * - 4 cores or 4 GB or less, or any other touch device: medium (PlateCanvas used 4 cores as its "small" line).
 */
export const QUALITY_LIMITS = { lowCores: 2, lowMemory: 2, coarseLowPixels: 4_000_000, mediumCores: 4, mediumMemory: 4 } as const;

/** The decision table: the level for a device. Unknown values never lower the level on their own. */
export function decideQuality(s: DeviceSignals): QualityLevel {
  const L = QUALITY_LIMITS;
  const known = (v: number | null): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
  const devicePixels = Math.max(0, s.width) * Math.max(0, s.height) * Math.max(1, s.dpr || 1) ** 2;
  if (s.saveData) return 'low';
  if (known(s.memory) && s.memory <= L.lowMemory) return 'low';
  if (known(s.cores) && s.cores <= L.lowCores) return 'low';
  if (s.coarse && devicePixels > L.coarseLowPixels) return 'low';
  if ((known(s.cores) && s.cores <= L.mediumCores) || (known(s.memory) && s.memory <= L.mediumMemory) || s.coarse) return 'medium';
  return 'high';
}

/**
 * How many of `n` particles to draw at `scale` (a profile's particleScale): never more than n, never fewer than `min`
 * (unless n is smaller). Only drawing thins out: the simulation and its readouts keep all n.
 */
export function scaledCount(n: number, scale: number, min = 1): number {
  const total = Math.max(0, Math.floor(n));
  return Math.min(total, Math.max(min, Math.round(total * Math.min(1, Math.max(0, scale)))));
}

/** One level lower; low stays low. */
export const lowerQuality = (level: QualityLevel): QualityLevel => (level === 'high' ? 'medium' : 'low');

/**
 * `quality=…` from the address: the hash query (`#station/x?seed=1&quality=low`, the app routes by hash) wins over
 * the search part (`/?quality=low#orbit/…`). Returns a level, `'auto'` (forget a forced level) or null.
 */
export function qualityParam(search: string, hash: string): QualityLevel | 'auto' | null {
  const read = (query: string) => {
    const v = new URLSearchParams(query.replace(/\?/g, '&')).get('quality');
    const value = v?.trim().toLowerCase();
    return isQualityLevel(value) || value === 'auto' ? value : null;
  };
  const cut = hash.indexOf('?');
  return (cut < 0 ? null : read(hash.slice(cut + 1))) ?? read(search.replace(/^\?/, ''));
}

/**
 * The frame-time monitor: fed the rAF timestamps of the loops that already run (PlateCanvas, the figure loop), it
 * says once when the median frame time over 3 s of running exceeds 33 ms. It has no loop of its own and stops for
 * good after it fired. Frames of one rAF turn share a timestamp, so a second loop in the same turn is not counted
 * twice. A gap of 250 ms or more is a pause (a hidden tab, a stopped loop, a lazy chunk), not a slow frame, and the
 * first second after start is not judged (fonts, chunks and the first compile land there).
 */
export const MONITOR = { windowMs: 3000, limitMs: 33, stallMs: 250, settleMs: 1000, minFrames: 10 } as const;

export function frameMonitor(options: Partial<typeof MONITOR> = {}) {
  const o = { ...MONITOR, ...options };
  let last = -1,
    settled = 0,
    span = 0,
    gaps: number[] = [],
    done = false;
  return {
    get done() {
      return done;
    },
    stop() {
      done = true;
      gaps = [];
    },
    /** One rAF turn at time `now`; true when this turn closes a 3 s window whose median frame time is too long. */
    sample(now: number): boolean {
      if (done || now === last) return false;
      const gap = last < 0 ? -1 : now - last;
      last = now;
      if (gap <= 0 || gap >= o.stallMs) return false;
      if (settled < o.settleMs) {
        settled += gap;
        return false;
      }
      gaps.push(gap);
      span += gap;
      if (span < o.windowMs) return false;
      const sorted = gaps.sort((a, b) => a - b);
      const mid = sorted.length >> 1;
      const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      const enough = sorted.length >= o.minFrames;
      gaps = [];
      span = 0;
      if (!enough || median <= o.limitMs) return false;
      done = true;
      return true;
    },
  };
}

/** The bits of `Storage` used here. */
type KeyStore = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };

/** Where the quality state reads from and writes to: the browser in the app, plain objects in the tests. */
export type QualityEnv = {
  signals: () => DeviceSignals;
  search: () => string;
  hash: () => string;
  /** localStorage: a forced level survives visits. */
  local?: KeyStore | null;
  /** sessionStorage: a step-down holds for the rest of the tab's session, a reload included. */
  session?: KeyStore | null;
  /** Called with the new level whenever it changes, and once at start (sets `data-quality` on <html>). */
  apply?: (level: QualityLevel) => void;
  /** Dev builds only: a console line for a step-down. */
  log?: ((message: string) => void) | null;
};

export const QUALITY_KEY = 'statum-lab:quality';
export const QUALITY_STEP_KEY = 'statum-lab:quality-stepped';

const safe = <T>(read: () => T, fallback: T): T => {
  try {
    return read();
  } catch {
    return fallback;
  }
};

/** The quality state of one page: the level, how it was chosen, and the step-down monitor. */
export function createQuality(env: QualityEnv) {
  const listeners = new Set<() => void>();
  const monitor = frameMonitor();
  let level: QualityLevel = 'high',
    forced = false,
    detected: QualityLevel = 'high',
    stepped = false;

  /** Reads the address, the stored force and the device; returns true when the level changed. */
  function resolve(): boolean {
    const before = level;
    const param = qualityParam(safe(env.search, ''), safe(env.hash, ''));
    if (param === 'auto') safe(() => env.local?.removeItem(QUALITY_KEY), undefined);
    else if (param) safe(() => env.local?.setItem(QUALITY_KEY, param), undefined);
    const stored = param === 'auto' ? null : (param ?? safe(() => env.local?.getItem(QUALITY_KEY) ?? null, null));
    detected = decideQuality(env.signals());
    if (isQualityLevel(stored)) {
      level = stored;
      forced = true;
      monitor.stop();
    } else {
      forced = false;
      const held = safe(() => env.session?.getItem(QUALITY_STEP_KEY) ?? null, null);
      const rank = (l: QualityLevel) => QUALITY_LEVELS.indexOf(l);
      // A step-down earlier in this tab's session holds (never up), and it happens only once; without
      // sessionStorage the step taken in this page still holds.
      const floor = isQualityLevel(held) ? held : stepped ? before : null;
      if (floor && rank(floor) > rank(detected)) {
        level = floor;
        stepped = true;
      } else level = detected;
      if (stepped || isQualityLevel(held) || level === 'low') monitor.stop();
    }
    return level !== before;
  }

  const notify = () => {
    env.apply?.(level);
    for (const fn of [...listeners]) fn();
  };

  resolve();
  env.apply?.(level);

  return {
    get level() {
      return level;
    },
    get profile(): QualityProfile {
      return QUALITY_PROFILES[level];
    },
    /** True when the level came from `?quality=` or a stored force (then it never steps down by itself). */
    get forced() {
      return forced;
    },
    get detected() {
      return detected;
    },
    get stepped() {
      return stepped;
    },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    /** Read the address again (a hash change may carry `?quality=`). */
    refresh() {
      if (resolve()) notify();
    },
    /** One rAF turn of a running loop at time `now`; may step the level down once. */
    frame(now: number) {
      if (forced || stepped || !monitor.sample(now)) return;
      const from = level;
      level = lowerQuality(level);
      stepped = true;
      safe(() => env.session?.setItem(QUALITY_STEP_KEY, level), undefined);
      env.log?.(`[quality] median frame time over ${MONITOR.windowMs / 1000} s above ${MONITOR.limitMs} ms: ${from} → ${level} for this session`);
      if (level !== from) notify();
    },
  };
}

export type Quality = ReturnType<typeof createQuality>;

/** The browser's side of the environment. */
function browserEnv(): QualityEnv {
  const media = (query: string) => safe(() => window.matchMedia(query).matches, false);
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const dev = safe(() => Boolean(import.meta.env?.DEV), false);
  return {
    signals: () => ({
      cores: nav.hardwareConcurrency || null,
      memory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
      coarse: media('(pointer: coarse)'),
      width: window.innerWidth,
      height: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
      saveData: Boolean(nav.connection?.saveData) || media('(prefers-reduced-data: reduce)'),
    }),
    search: () => window.location.search,
    hash: () => window.location.hash,
    local: safe(() => window.localStorage, null),
    session: safe(() => window.sessionStorage, null),
    apply: (level) => {
      document.documentElement.dataset.quality = level;
    },
    log: dev ? (message) => console.info(message) : null,
  };
}

let page: Quality | null = null;
const fixed = { subscribe: () => () => {}, profile: QUALITY_PROFILES.high, frame: () => {}, refresh: () => {} };

/** The page's quality state, made on first use; outside a browser (node, SSR) a fixed high profile. */
export function pageQuality(): Pick<Quality, 'subscribe' | 'profile' | 'frame' | 'refresh'> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return fixed;
  if (!page) {
    page = createQuality(browserEnv());
    window.addEventListener('hashchange', () => page?.refresh());
  }
  return page;
}

/** The current profile (for loops that read it at their own pace). */
export const qualityProfile = (): QualityProfile => pageQuality().profile;
/** Called on every rAF turn of a running animation loop: feeds the step-down monitor. */
export const reportFrame = (now: number) => pageQuality().frame(now);
/** Runs `fn` whenever the level changes; returns the unsubscribe. */
export const onQualityChange = (fn: () => void) => pageQuality().subscribe(fn);

/** The current profile as React state: a component re-renders when the level changes. */
export function useQuality(): QualityProfile {
  return useSyncExternalStore(onQualityChange, qualityProfile, () => QUALITY_PROFILES.high);
}
