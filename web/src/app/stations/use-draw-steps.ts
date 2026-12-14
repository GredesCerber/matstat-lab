import { useEffect, useState } from 'react';
import { useStationReducedMotion } from '../motion-preference';
import { shownStep, stepDelay } from './draw-model-math.mjs';
import { frameHealth } from './frame-health';

/**
 * #555 #556: how many of a result's `total` shown draws are on screen. While the station plays, a new result (its
 * `identity`) shows them one by one; paused, under reduced motion, or with a new result, the model jumps to the
 * current result's final state: a stale interval is cleared, and a step recorded for another result is never shown.
 */
export function useDrawSteps(total: number, identity: string, playing: boolean) {
  const reduced = useStationReducedMotion();
  const animate = playing && !reduced && total > 0;
  const [state, setState] = useState<{ identity: string; step: number; skipped?: boolean } | null>(null);
  useEffect(() => {
    if (!animate) return;
    let k = 0;
    setState({ identity, step: 0 });
    const timer = window.setInterval(() => {
      // A slow page shows the whole result at once: each step is a render it holds up the frames for (#579).
      const jump = frameHealth().janky();
      // Only a jump over at least one row counts as skipping; the natural last step is not one.
      const skipped = jump && k + 1 < total;
      k = jump ? total : k + 1;
      setState({ identity, step: k, skipped });
      if (k >= total) clearInterval(timer);
    }, stepDelay(total));
    return () => clearInterval(timer);
  }, [identity, total, animate]);
  const step = shownStep(state, identity, total, animate);
  // `skipped`: this result jumped to its final state because the page was slow (#579), not step by step.
  return { step, reduced, animating: animate && step < total, skipped: !!state && state.identity === identity && !!state.skipped };
}
