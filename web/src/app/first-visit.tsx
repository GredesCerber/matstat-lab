import { useCallback, useState, type MouseEvent } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { lectureHash, stationHash } from './stations/route';
import { t } from './i18n';

/** #349: set once the first-visit strip has been used or dismissed; it never shows again in this browser. */
const doneKey = 'statum-lab:first-visit-done';
/** The orbit's primary experiment, opened by "Open an experiment" (orbit II, Distribution Explorer). */
const primaryStation = 'distribution';

function readDone() {
  try {
    return localStorage.getItem(doneKey) === '1';
  } catch {
    return false; // private mode: show the strip, it simply comes back next time
  }
}

/** Whether the strip is shown, and a call that hides it for good. */
export function useFirstVisit(): [boolean, () => void] {
  const [shown, setShown] = useState(() => !readDone());
  const finish = useCallback(() => {
    try {
      localStorage.setItem(doneKey, '1');
    } catch {
      /* private mode: hidden for this visit only */
    }
    setShown(false);
  }, []);
  return [shown, finish];
}

/**
 * #349: a compact strip on the scene for a first visit: what the lab is, in one sentence, and two ways in. No modal,
 * no tour: it sits in the heading, and either action or the close button retires it.
 */
export function FirstVisitStrip({ onDone }: { onDone: () => void }) {
  // a plain click or Enter retires the strip; opening the link in a new tab or window (Ctrl, ⌘, Shift) keeps it here
  const use = (e: MouseEvent) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
    onDone();
  };
  const dismiss = () => {
    onDone();
    // focus moves on to the stations, the next thing a student would reach for
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.orbital-nodes a')?.focus());
  };
  return (
    <section className="first-visit" aria-label={t('Start here', 'С чего начать')}>
      <p>
        {t(
          'Live experiments in probability and statistics for the 12 lectures of the course.',
          'Живые опыты по теории вероятностей и статистике к 12 лекциям курса.',
        )}
      </p>
      <div className="first-visit-actions">
        <a className="first-visit-action first-visit-action--main" href={lectureHash({ n: 1, step: 1 })} onClick={use}>
          {t('Start with lecture 1', 'Начать с лекции 1')}
          <ArrowUpRight size={13} aria-hidden="true" />
        </a>
        <a className="first-visit-action" href={stationHash(primaryStation)} onClick={use}>
          {t('Open an experiment', 'Открыть эксперимент')}
          <ArrowUpRight size={13} aria-hidden="true" />
        </a>
        <button type="button" className="first-visit-close" aria-label={t('Hide this hint', 'Скрыть подсказку')} title={t('Hide this hint', 'Скрыть подсказку')} onClick={dismiss}>
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
