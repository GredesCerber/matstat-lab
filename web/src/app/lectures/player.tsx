import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, FlaskConical, Presentation } from 'lucide-react';
import { findStation } from '../stations/catalog';
import { keepCarried, lectureHash, stationHash } from '../stations/route';
import type { Lecture, Step } from './script';
import { MathText, Tex, mathToPlain } from '../math';
import { lectureFormula, lectureText, plural, t } from '../i18n';
import './lectures.css';
import { StoryPlayer } from './story';
import { Portrait } from './portrait';
import { useStationReducedMotion } from '../motion-preference';
import { figureParams, findFigure } from './figures';
export { Portrait };

import { findLecture, lectures } from './catalog';
export { findLecture, lectures };

/** The quiet drawer: the twelve lectures, each opening at its first step. */
export function LectureList({ present }: { present?: boolean }) {
  return (
    <ol className="lecture-list" aria-label={t('Lectures', 'Лекции')}>
      {lectures.map((l) => (
        <li key={l.lecture}>
          <a href={lectureHash({ n: l.lecture, step: 1, present })}>
            <span className="lecture-list-n">{t('L', 'Л')}{String(l.lecture).padStart(2, '0')}</span>
            <span className="lecture-list-title"><MathText text={lectureText(l.lecture, l.title)} /></span>
            <span className="lecture-list-meta">
              {l.steps.length} {t(l.steps.length === 1 ? 'step' : 'steps', plural(l.steps.length, 'шаг', 'шага', 'шагов'))}
              {l.status !== 'ready' && <i> · {t('draft', 'черновик')}</i>}
              {l.status !== 'ready' && <span className="lecture-list-draft-note">{t('Being revised; the text may change.', 'Лекция дорабатывается, текст может измениться.')}</span>}
            </span>
          </a>
        </li>
      ))}
    </ol>
  );
}

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/**
 * One lecture, one step at a time. The hash is the state: `#lecture/<n>/<step>[?present=1]`.
 * ← → (and PageUp/PageDown, which presentation clickers send) move between steps, Home/End jump, P toggles presenter mode.
 */
export function LecturePlayer(props: { lecture: Lecture; step: number; present: boolean }) {
  // keyed by lecture: a portal's "go there" opens another lecture with a fresh player
  return props.lecture.story ? <StoryPlayer key={props.lecture.lecture} {...props} /> : <StepPlayer key={props.lecture.lecture} {...props} />;
}

function StepPlayer({ lecture, step, present }: { lecture: Lecture; step: number; present: boolean }) {
  const total = lecture.steps.length;
  const index = Math.min(Math.max(step, 1), total);
  const current = lecture.steps[index - 1];
  // #336: on a narrow screen the steps are one button ("Step 1 of 20") that opens the full list instead of a clipped strip.
  const [listOpen, setListOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const go = (next: number, presenting = present) => {
    const target = lectureHash({ n: lecture.lecture, step: Math.min(Math.max(next, 1), total), present: presenting });
    if (window.location.hash !== keepCarried(target, window.location.hash)) window.location.hash = target;
  };

  useEffect(() => {
    // A malformed or out-of-range step in a link lands on the nearest real step, and the address shows it.
    const canonical = keepCarried(lectureHash({ n: lecture.lecture, step: index, present }), window.location.hash);
    if (total && window.location.hash !== canonical) window.location.replace(canonical);
  }); // after every render: any hash change re-renders the app, even when it parses to the same step
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || typing(e.target)) return;
      const k = e.key;
      if (k === 'ArrowRight' || k === 'PageDown') go(index + 1);
      else if (k === 'ArrowLeft' || k === 'PageUp') go(index - 1);
      else if (k === 'Home') go(1);
      else if (k === 'End') go(total);
      else if (k === 'p' || k === 'P' || k === 'з' || k === 'З') go(index, !present);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => {
    // Presenter mode reduces the scene chrome around the dock (see lectures.css).
    if (present) document.documentElement.dataset.present = '';
    return () => {
      delete document.documentElement.dataset.present;
    };
  }, [present]);

  if (!current) return <p className="station-status" role="alert">{t('This lecture script has no steps yet.', 'В сценарии этой лекции пока нет шагов.')}</p>;
  return (
    <div className="lecture-player" data-testid="lecture-player">
      <nav
        className="lecture-steps"
        aria-label={t('Steps', 'Шаги')}
        data-open={listOpen || undefined}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || !listOpen) return;
          e.preventDefault(); // closes the list only, not the lecture
          setListOpen(false);
          toggle.current?.focus();
        }}
      >
        <button ref={toggle} type="button" className="lecture-steps-toggle" aria-expanded={listOpen} aria-controls="lecture-step-list" onClick={() => setListOpen((v) => !v)}>
          {t(`Step ${index} of ${total}`, `Шаг ${index} из ${total}`)}
          <ChevronDown size={14} aria-hidden="true" />
        </button>
        <div id="lecture-step-list" className="lecture-step-list">
          {lecture.steps.map((s, i) => (
            <a key={i} data-step-option href={lectureHash({ n: lecture.lecture, step: i + 1, present })} aria-current={i + 1 === index ? 'step' : undefined} title={mathToPlain(lectureText(lecture.lecture, s.title))} onClick={(e) => {
              setListOpen(false);
              // The link of the open step has no `carried=` in it: followed as it is, it would only repeat a history entry.
              if (i + 1 === index && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) e.preventDefault();
            }}>
              <span>{i + 1}</span> <MathText text={lectureText(lecture.lecture, s.title)} />
            </a>
          ))}
        </div>
      </nav>
      <article className={stepClass(current)} aria-labelledby="lecture-step-title" aria-live="polite">
        <StepView key={index} lecture={lecture} step={current} index={index} present={present} />
      </article>
      <footer className="lecture-controls">
        <button type="button" className="lecture-nav" onClick={() => go(index - 1)} disabled={index === 1} aria-label={t('Previous step', 'Предыдущий шаг')}>
          <ArrowLeft size={16} aria-hidden="true" /> <span>{t('Previous', 'Назад')}</span>
        </button>
        <p className="lecture-counter" data-testid="step-counter">
          {t('Step', 'Шаг')} <b>{index}</b> / {total}
        </p>
        <p className="lecture-keys" aria-hidden="true">
          <kbd>←</kbd> <kbd>→</kbd> {t('steps', 'шаги')} · <kbd>P</kbd> {t('presenter', 'показ')} · <kbd>Esc</kbd> {t('close', 'закрыть')}
        </p>
        <button type="button" className="lecture-nav lecture-present" aria-pressed={present} onClick={() => go(index, !present)} title={t('Presenter mode (P)', 'Режим показа (P)')}>
          <Presentation size={16} aria-hidden="true" /> <span>{t('Presenter', 'Показ')}</span>
        </button>
        <button type="button" className="lecture-nav" onClick={() => go(index + 1)} disabled={index === total} aria-label={t('Next step', 'Следующий шаг')}>
          <span>{t('Next', 'Далее')}</span> <ArrowRight size={16} aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}

/** #407 / audit: a step with a figure is two columns; without one, its scientists sit beside the text, never under it. */
const stepClass = (step: Step) => {
  const figured = !!step.illustration && !!findFigure(step.illustration.id);
  if (figured) return 'lecture-step';
  return step.scientists?.length ? 'lecture-step is-solo has-side' : 'lecture-step is-solo';
};

function StepView({ lecture, step, index, present }: { lecture: Lecture; step: Step; index: number; present: boolean }) {
  const e = step.experiment;
  const station = e ? findStation(e.station) : null;
  const tx = (s: string | undefined) => lectureText(lecture.lecture, s);
  // #407: the right column holds the step's live figure. Without one, the portraits sit under the text, never alone beside it.
  const figure = step.illustration ? findFigure(step.illustration.id) : null;
  const reduced = useStationReducedMotion();
  const [hot, setHot] = useState<string | null>(null);
  const portraits = step.scientists?.map((slug) => <Portrait key={slug} slug={slug} />) ?? [];
  const Figure = figure?.Component;
  // Scientists fill a grid: beside the text when there is no figure, under the text when there is one.
  const grid = portraits.length > 0 ? <aside className="lecture-portraits lecture-portraits--grid" aria-label={t('Scientists', 'Учёные')}>{portraits}</aside> : null;
  return (
    <>
      <div className="lecture-text">
        <h3 id="lecture-step-title" tabIndex={-1}><MathText text={tx(step.title)} /></h3>
        <p className="lecture-idea"><MathText text={tx(step.idea)} /></p>
        {step.formula?.length ? (
          <div className="lecture-formula" data-testid="lecture-formula">
            {step.formula.map((line, i) => <Tex key={i} tex={lectureFormula(lecture.lecture, line)} display />)}
          </div>
        ) : null}
        {step.example && (
          <section className="lecture-example" aria-label={t('Worked example', 'Разобранный пример')}>
            <h4>{t('Example', 'Пример')}</h4>
            <p><MathText text={tx(step.example)} /></p>
          </section>
        )}
        {e && station && (
          <a className="lecture-experiment" href={stationHash(e.station, e.seed ?? null, e.params ?? {}, { n: lecture.lecture, step: index, present })}>
            <FlaskConical size={16} aria-hidden="true" /> <b className="lecture-experiment-label">{e.label ? <MathText text={tx(e.label)} /> : t('Open experiment', 'Открыть эксперимент')}</b>
            <span className="lecture-experiment-meta">{station.name}{e.seed != null ? ` · ${t('seed', 'зерно')} ${e.seed}` : ''}</span>
          </a>
        )}
        {figure && grid}
        {present && step.notes && <p className="lecture-notes"><b>{t('Teacher notes.', 'Заметки преподавателя.')}</b> <MathText text={tx(step.notes)} /></p>}
      </div>
      {!figure && grid}
      {figure && step.illustration && Figure && (
        <aside className="lecture-side" aria-label={t('Figure', 'Рисунок')}>
          <div className="lecture-figure" data-testid="lecture-figure">
            <Figure key={step.illustration.id} beat={step.illustration.beat} params={figureParams(step.illustration.id, step.illustration.params ?? {})} seed={figure.spec.seed}
              hot={hot} onHot={setHot} playing reduced={reduced} runKey={0} onResults={() => {}} />
          </div>
        </aside>
      )}
    </>
  );
}
