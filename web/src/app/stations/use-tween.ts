import { useLayoutEffect, useRef, useState } from 'react';
import { useStationReducedMotion } from '../motion-preference';
import { easeOutCubic } from './surface-math.mjs';

/**
 * Returns `target`, but when it changes, glides from the value currently shown to the new one over
 * `duration` ms with an ease-out (about 30 steps a second). `mix(from, to, t)` returns the blend, or null when the two are not
 * comparable (then the value snaps). Reduced motion snaps. The frame loop is cancelled on unmount.
 *
 * #293: with `onFrame`, the blends during the glide go to `onFrame` (the caller paints them without React) and React
 * receives only the final value, once, when the glide ends. Without it, every blend is committed to React as before.
 */
export function useTween<T>(target: T, mix: (from: T, to: T, t: number) => T | null, duration = 280, onFrame?: (v: T) => void): T {
  const reduced = useStationReducedMotion();
  const [value, setValue] = useState(target);
  const shown = useRef(target);
  const frame = useRef(0);
  const mixRef = useRef(mix);
  mixRef.current = mix;
  const frameRef = useRef(onFrame);
  frameRef.current = onFrame;
  useLayoutEffect(() => {
    cancelAnimationFrame(frame.current);
    const commit = (v: T) => {
      shown.current = v;
      setValue(v);
    };
    const from = shown.current;
    if (reduced || from === target || !mixRef.current(from, target, 0)) {
      commit(target);
      return;
    }
    const t0 = performance.now();
    // #293: the glide blends about 30 times a second, not every display frame.
    let last = -Infinity;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / duration);
      if (k >= 1) return commit(target);
      if (now - last >= 33) {
        last = now;
        const v = mixRef.current(from, target, easeOutCubic(k)) ?? target;
        if (frameRef.current) {
          shown.current = v;
          frameRef.current(v);
        } else commit(v);
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [target, reduced, duration]);
  return value;
}
