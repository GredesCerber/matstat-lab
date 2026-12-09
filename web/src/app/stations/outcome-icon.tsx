import { useEffect, useState } from 'react';
import { t, useLang } from '../i18n';
import { useStationReducedMotion } from '../motion-preference';
import { dartLabel, lastThrow, shouldAnimate } from './outcome-icon-math.mjs';

/**
 * #333: a compact icon for the outcome of one trial. It is purely presentational: it shows the outcome the kernel
 * recorded for the draw on screen and never draws a random number. A hit is a ring with a tick, a miss a square with
 * a cross, and the word is written beside it, so the two differ by shape and text and not only by colour.
 * The motion is one short pop per new `drawKey` (a fast run only ever shows the latest draw, nothing queues) and it
 * is off under reduced motion, while paused and while the page is hidden.
 */
export function OutcomeIcon({ outcome, label, drawKey, playing, className }: {
  outcome: 'hit' | 'miss'; label: string; drawKey: number; playing?: boolean; className?: string;
}) {
  useLang();
  const reduced = useStationReducedMotion();
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  const animate = shouldAnimate({ reduced, hidden, playing });
  return (
    <span className={`outcome-icon${className ? ` ${className}` : ''}`} role="img" aria-label={label} data-outcome={outcome}
      data-motion={animate ? 'on' : 'off'} data-draw={drawKey}>
      <svg key={drawKey} viewBox="0 0 24 24" width={22} height={22} aria-hidden focusable="false">
        {outcome === 'hit' ? (
          <>
            <circle className="oi-shape" cx={12} cy={12} r={10} />
            <path className="oi-mark" d="M7 12.5l3.5 3.5L17 8.5" />
          </>
        ) : (
          <>
            <rect className="oi-shape" x={2.5} y={2.5} width={19} height={19} rx={3} />
            <path className="oi-mark" d="M8 8l8 8M16 8l-8 8" />
          </>
        )}
      </svg>
      <span className="oi-word" aria-hidden>{outcome === 'hit' ? t('hit', 'попадание') : t('miss', 'промах')}</span>
    </span>
  );
}

/** The last dart of the draw on screen, read from the kernel's board; null when the board has no throws. */
export function BoardOutcome({ board, drawKey, playing }: { board: { darts?: unknown[]; hits?: boolean[] }; drawKey: number; playing?: boolean }) {
  useLang();
  const last = lastThrow(board);
  if (!last) return null;
  return <OutcomeIcon outcome={last.outcome} drawKey={drawKey} playing={playing}
    label={t(dartLabel(last.outcome, false), dartLabel(last.outcome, true))} />;
}
