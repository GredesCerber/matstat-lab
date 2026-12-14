import { useLayoutEffect, useRef, useState } from 'react';
import { useStationReducedMotion } from '../motion-preference';
import { easeOutCubic } from './surface-math.mjs';
import { frameHealth } from './frame-health';

/** The shortest gap between two rendered steps of a glide (about 30 a second); the 3D surface paints at the same cadence. */
export const FRAME_MS = 33;
/** How long a glide takes. */
export const TWEEN_MS = 280;

/**
 * Returns `target`, but when it changes, glides from the value currently shown to the new one over
 * `duration` ms with an ease-out. `mix(from, to, t)` returns the blend, or null when the two are not
 * comparable (then the value snaps). Reduced motion snaps. The frame loop is cancelled on unmount.
 */
export function useTween<T>(target: T, mix: (from: T, to: T, t: number) => T | null, duration = TWEEN_MS): T {
  const reduced = useStationReducedMotion();
  const [value, setValue] = useState(target);
  const shown = useRef(target);
  const frame = useRef(0);
  const mixRef = useRef(mix);
  mixRef.current = mix;
  // A page that is already slow shows the new value at once, in this very render: every step of a glide is a render
  // it cannot afford, and setting the value in the layout effect below would render the chart a second time (#579).
  const snap = !reduced && frameHealth().janky();
  const snapped = useRef(snap);
  snapped.current = snap;
  useLayoutEffect(() => {
    cancelAnimationFrame(frame.current);
    const commit = (v: T) => {
      shown.current = v;
      setValue(v);
    };
    const from = shown.current;
    if (snapped.current && from !== target) {
      // Keep the returned value in step with `shown`, or a later recovery could show the stale pre-snap value for a frame.
      commit(target);
      return;
    }
    if (reduced || from === target || !mixRef.current(from, target, 0)) {
      commit(target);
      return;
    }
    const t0 = performance.now();
    let last = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / duration);
      if (k >= 1) return commit(target);
      // Each step is a React render of the whole chart: about 30 a second reads as smooth for a 280 ms glide.
      if (now - last >= FRAME_MS) {
        last = now;
        commit(mixRef.current(from, target, easeOutCubic(k)) ?? target);
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [target, reduced, duration]);
  // `shown` is what the glide last put on screen; once it has caught up with `target` (a snap), so has the page.
  return snap || shown.current === target ? target : value;
}
