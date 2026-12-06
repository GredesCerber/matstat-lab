import { useEffect, useState } from 'react';

/**
 * #333: a compact outcome icon for one trial. A target disc with the dart inside (hit, a filled mark) or outside
 * (miss, a cross), and a text label, so the outcome reads without colour. The dart lands with a CSS transition;
 * reduced motion shows it already landed. Remount it with a new `key` for each trial: a new trial replaces the
 * previous one, so fast runs never queue an animation backlog.
 */
export function OutcomeIcon({ outcome, label, reduced }: { outcome: 'hit' | 'miss'; label: string; reduced: boolean }) {
  const [landed, setLanded] = useState(reduced);
  useEffect(() => {
    if (reduced) { setLanded(true); return; }
    // One frame after mount, so the start position is painted before the transition to the landed position.
    const id = requestAnimationFrame(() => setLanded(true));
    return () => cancelAnimationFrame(id);
  }, [reduced]);
  const hit = outcome === 'hit';
  return (
    <span className="outcome-icon" role="img" aria-label={label} data-outcome={outcome}
      data-reduced={reduced || undefined} data-landed={landed || undefined}>
      <svg viewBox="0 0 44 44" aria-hidden focusable="false">
        <circle className="oi-target" cx={22} cy={22} r={17} />
        <g className="oi-dart">
          {hit
            ? <circle className="oi-hit" cx={22} cy={22} r={3.6} />
            : <path className="oi-miss" d="M32 4L40 12M40 4L32 12" />}
        </g>
      </svg>
      <span className="outcome-icon-label">{label}</span>
    </span>
  );
}
