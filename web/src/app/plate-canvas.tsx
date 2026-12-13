import { useEffect, useRef } from 'react';
import { t } from './i18n';
import { touchDragDirection } from './touch-drag';
import { onQualityChange, qualityProfile, reportFrame } from './quality';

export type Frame = {
  width: number;
  height: number;
  dpr: number;
  time: number;
  yaw: number;
  mesh: boolean;
  cue: number;
};
export type Renderer = { draw: (frame: Frame) => void; dispose?: () => void };
export type RendererFactory = (canvas: HTMLCanvasElement) => Renderer | null;

/** #195: at most about 2.5 megapixels of backing store for one plate (1920×1080 at DPR 1.75 would be 6.4). */
export const MAX_PIXELS = 2_500_000;

/**
 * #545: the adaptive frame rate of a plate. A frame is slow when its draw takes more than FRAME_BUDGET ms or when
 * the gap before it is between SLOW_GAP and STALL_GAP ms. Slow frames are counted over a sliding window, not over
 * the session: SLOW_IN_WINDOW of them within WINDOW ms lower the rate to LOW_INTERVAL. After `hold` ms at the low
 * rate the normal rate is tried again and kept if frames are fast; a failed try doubles the hold (up to MAX_HOLD),
 * so a device that stays slow settles at the low rate and switches no more than once every few seconds.
 * A gap of STALL_GAP ms or more is a pause (a hidden or occluded window, a drag or resize, a lazy chunk), not a slow
 * frame, and so is anything in the first SETTLE ms after mount or QUIET ms after a pause or `rest()`.
 */
const FRAME_BUDGET = 24,
  SLOW_GAP = 80,
  STALL_GAP = 250,
  WINDOW = 2000,
  SLOW_IN_WINDOW = 6,
  LOW_INTERVAL = 64,
  HOLD = 3000,
  MAX_HOLD = 12_000,
  SETTLE = 1000,
  QUIET = 500;

export function frameGovernor(base: number) {
  let normal = base,
    interval = base,
    slow: number[] = [],
    quietUntil = -1,
    settle = SETTLE,
    lowSince = -1,
    probeSince = -1,
    hold = HOLD;
  return {
    get interval() {
      return interval;
    },
    /** The scene's own interval changed (a CPU fallback after a lost WebGL context). */
    setBase(ms: number) {
      normal = ms;
      if (lowSince < 0) interval = ms;
    },
    /** The loop stopped (hidden, scrolled away, resized, restarted): the next frames are not judged for a while. */
    rest() {
      slow = [];
      quietUntil = -1;
    },
    /** One frame drawn by the loop at rAF time `now`, `gap` ms after the previous one (0 for the first), `cost` ms to draw. */
    sample(now: number, gap: number, cost: number) {
      if (quietUntil < 0) {
        quietUntil = now + settle;
        settle = QUIET;
      }
      if (gap >= STALL_GAP) {
        slow = [];
        quietUntil = Math.max(quietUntil, now + QUIET);
      }
      if (lowSince >= 0) {
        if (now - lowSince >= hold) {
          interval = normal;
          lowSince = -1;
          probeSince = now;
          slow = [];
        }
        return;
      }
      if (now < quietUntil) return;
      if (probeSince >= 0 && now - probeSince > WINDOW) {
        probeSince = -1;
        hold = HOLD;
      }
      if (cost <= FRAME_BUDGET && !(gap > SLOW_GAP && gap < STALL_GAP)) return;
      slow.push(now);
      while (now - slow[0] > WINDOW) slow.shift();
      if (slow.length < SLOW_IN_WINDOW) return;
      interval = Math.max(LOW_INTERVAL, normal);
      lowSince = now;
      slow = [];
      if (probeSince >= 0) hold = Math.min(hold * 2, MAX_HOLD);
      probeSince = -1;
    },
  };
}

export function PlateCanvas({
  create,
  fallback,
  label,
  playing,
  mesh,
  cue,
  maxFps,
}: {
  create: RendererFactory;
  fallback?: RendererFactory;
  label: string;
  playing: boolean;
  mesh: boolean;
  cue: number;
  /** #193: a cap on the frame rate, for a scene covered by a station or a lecture; the globe still turns. */
  maxFps?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef({ playing, mesh, cue, maxFps });
  const restart = useRef<() => void>(() => {});
  useEffect(() => {
    state.current = { playing, mesh, cue, maxFps };
    restart.current();
  }, [playing, mesh, cue, maxFps]);
  useEffect(() => {
    const box = host.current!;
    let canvas = document.createElement('canvas');
    let renderer = create(canvas);
    if (!renderer && fallback) {
      canvas = document.createElement('canvas');
      renderer = fallback(canvas);
    }
    if (!renderer) {
      box.textContent = label;
      return () => {
        box.textContent = '';
      };
    }
    let engine = renderer;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    box.append(canvas);
    // #197: the frame gap and the DPR cap come from the device quality profile (quality.ts), not from a core count here.
    let profile = qualityProfile(),
      onCpu = false;
    // The CPU fallback after a lost WebGL context draws at most every 55 ms whatever the level.
    const baseInterval = () => Math.max(profile.frameMs, onCpu ? 55 : 0);
    const frame: Frame = { width: 0, height: 0, dpr: 1, time: 0, yaw: 0, mesh: false, cue };
    let raf = 0,
      last = 0,
      visible = true;
    const rate = frameGovernor(baseInterval());
    let pointer: { id: number; start: number; startY: number; yaw: number; x: number; t: number; active: boolean } | null = null;
    // A released drag keeps a little spin that eases out, so a nudge feels physical.
    let spin = 0;
    /** Draws a frame and returns how long the draw took, in ms. */
    function draw() {
      if (!frame.width || !frame.height) return 0;
      frame.mesh = state.current.mesh;
      frame.cue = state.current.cue;
      const start = performance.now();
      engine.draw(frame);
      // Frames drawn, read by the e2e specs (a plain property, no DOM write).
      (canvas as HTMLCanvasElement & { __frames?: number }).__frames = ((canvas as HTMLCanvasElement & { __frames?: number }).__frames ?? 0) + 1;
      return performance.now() - start;
    }
    function loop(now: number) {
      reportFrame(now);
      const cap = state.current.maxFps ? 1000 / state.current.maxFps : 0;
      // A few ms of slack: rAF ticks land on display frames, so a 100 ms cap must accept a 99.8 ms gap.
      if (now - last >= Math.max(rate.interval, cap - 4) || !last) {
        const delta = last ? now - last : 0;
        if (last) {
          const step = Math.min(delta / 1000, cap ? cap / 1000 + 0.02 : 0.12);
          frame.time += step;
          if (spin && !pointer?.active) {
            frame.yaw += spin * step;
            spin *= Math.exp(-step * 2.6);
            if (Math.abs(spin) < 0.01) spin = 0;
          }
        }
        last = now;
        const cost = draw();
        // #193: a capped (covered) globe is not a slow device; frames are judged only at the scene's own rate.
        if (!cap) rate.sample(now, delta, cost);
      }
      raf = requestAnimationFrame(loop);
    }
    function refresh() {
      cancelAnimationFrame(raf);
      last = 0;
      rate.rest();
      if (!visible || document.hidden) return;
      draw();
      if (state.current.playing) raf = requestAnimationFrame(loop);
    }
    function resize() {
      const rect = box.getBoundingClientRect();
      frame.width = rect.width;
      frame.height = rect.height;
      // #195: the backing store is capped at MAX_PIXELS whatever the viewport; the DPR gives way first.
      const wanted = Math.min(devicePixelRatio || 1, profile.dprCap);
      frame.dpr = Math.max(0.5, Math.min(wanted, Math.sqrt(MAX_PIXELS / Math.max(1, rect.width * rect.height)) * 0.999));
      canvas.width = Math.max(1, Math.round(rect.width * frame.dpr));
      canvas.height = Math.max(1, Math.round(rect.height * frame.dpr));
      refresh();
    }
    function down(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0) return;
      const active = e.pointerType !== 'touch';
      pointer = { id: e.pointerId, start: e.clientX, startY: e.clientY, yaw: frame.yaw, x: e.clientX, t: e.timeStamp, active };
      if (active) {
        spin = 0;
        box.setPointerCapture(e.pointerId);
      }
    }
    function move(e: PointerEvent) {
      if (pointer?.id !== e.pointerId) return;
      if (!pointer.active) {
        const direction = touchDragDirection(e.clientX - pointer.start, e.clientY - pointer.startY);
        if (direction === 'pending') return;
        if (direction === 'vertical') {
          pointer = null;
          return;
        }
        pointer.active = true;
        pointer.yaw = frame.yaw;
        box.setPointerCapture(e.pointerId);
      }
      frame.yaw = pointer.yaw + (e.clientX - pointer.start) * 0.006;
      const dt = Math.max(8, e.timeStamp - pointer.t);
      spin = Math.max(-2.4, Math.min(2.4, ((e.clientX - pointer.x) * 0.006 * 1000) / dt));
      pointer.x = e.clientX;
      pointer.t = e.timeStamp;
      if (!state.current.playing) draw();
    }
    function up(e: PointerEvent) {
      if (pointer?.id !== e.pointerId) return;
      if (e.type === 'lostpointercapture' && e.target !== box) return;
      // A drag that stopped before release leaves no spin.
      if (pointer.active && (!state.current.playing || e.type === 'pointercancel' || e.timeStamp - pointer.t > 90)) spin = 0;
      pointer = null;
    }
    function key(e: KeyboardEvent) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      frame.yaw += e.key === 'ArrowLeft' ? -0.16 : 0.16;
      draw();
    }
    function contextLost(e: Event) {
      e.preventDefault();
      if (!fallback) return;
      const replacement = document.createElement('canvas'),
        cpu = fallback(replacement);
      if (!cpu) return;
      replacement.setAttribute('role', 'img');
      replacement.setAttribute('aria-label', label);
      canvas.removeEventListener('webglcontextlost', contextLost);
      canvas.replaceWith(replacement);
      engine.dispose?.();
      engine = cpu;
      canvas = replacement;
      onCpu = true;
      rate.setBase(baseInterval());
      resize();
    }
    canvas.addEventListener('webglcontextlost', contextLost);
    const resizeObserver = new ResizeObserver(resize);
    const viewObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    resizeObserver.observe(box);
    viewObserver.observe(box);
    document.addEventListener('visibilitychange', refresh);
    box.addEventListener('pointerdown', down);
    box.addEventListener('pointermove', move);
    box.addEventListener('pointerup', up);
    box.addEventListener('pointercancel', up);
    box.addEventListener('lostpointercapture', up);
    box.addEventListener('keydown', key);
    const unquality = onQualityChange(() => {
      profile = qualityProfile();
      rate.setBase(baseInterval());
      resize();
    });
    restart.current = refresh;
    resize();
    return () => {
      unquality();
      restart.current = () => {};
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      viewObserver.disconnect();
      document.removeEventListener('visibilitychange', refresh);
      box.removeEventListener('pointerdown', down);
      box.removeEventListener('pointermove', move);
      box.removeEventListener('pointerup', up);
      box.removeEventListener('pointercancel', up);
      box.removeEventListener('lostpointercapture', up);
      box.removeEventListener('keydown', key);
      canvas.removeEventListener('webglcontextlost', contextLost);
      engine.dispose?.();
      canvas.remove();
    };
    // The label only names the canvas; a language switch relabels it below instead of rebuilding the scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [create, fallback]);
  useEffect(() => {
    host.current?.querySelector('canvas')?.setAttribute('aria-label', label);
  }, [label]);
  return (
    <div
      className="plate-canvas"
      ref={host}
      tabIndex={0}
      role="group"
      aria-label={t('Rotate specimen with left and right arrow keys or by dragging horizontally', 'Поворачивайте фигуру стрелками влево и вправо или перетаскиванием по горизонтали')}
    />
  );
}
