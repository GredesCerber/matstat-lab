import { memo } from 'react';
import { BookOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MathText, Tex } from '../math';
import { lectureText, loadLectureTexts, t, useLang } from '../i18n';
import ruCompanion from '../content/i18n/ru/companion.json';
import { companionExamples, companionFor, formulaApplies } from './companion-lookup';
import { INTERPRETATION_LABELS } from './interpretation-labels';

/** A live readout as the table on screen shows it: the same formatted text, so the companion cannot disagree with it. */
export type LiveReadout = { key: string; label: string; observed: string; theory?: string };

/** The Russian text of the companion, keyed by the English sentence (content/i18n/ru/companion.json). */
const RU: Record<string, string> = ruCompanion;

const RELATION: Record<string, [string, string]> = {
  experiment: ['experiment', 'опыт'],
  context: ['topic', 'тема'],
  prerequisite: ['prerequisite', 'предпосылка'],
};

/** A fixed input as typeset maths: `$n=4,\; \mathrm{minimumSum}=9$`. */
const inputsTex = (inputs: Record<string, number | number[]>) =>
  `$${Object.entries(inputs).map(([k, v]) => `${k.length > 1 ? `\\mathrm{${k}}` : k}=${Array.isArray(v) ? v.join(', ') : v}`).join(',\\; ')}$`;

/**
 * The theory beside a kernel station's live experiment: a short idea, the primary formula with its view and its
 * assumptions and limits next to it, and a fold with details, sources and fixed-input examples. It reads the
 * same parameters, seed, draw and readouts as the result on screen; it grades nothing and gates nothing.
 */
export function TheoryCompanion({ station, params, seed, draw, live, liveFormula }: {
  station: string;
  /** The parameters of the result on screen (the job that produced it). */
  params: Record<string, number>;
  seed: number;
  /** The number of the draw on screen, counted from 1. */
  draw: number;
  live: LiveReadout[];
  /** Whether the station shows a live formula of its own for the result on screen. */
  liveFormula: boolean;
}) {
  useLang(); // the live strings are formatted in the current language: re-render on a switch
  const entry = companionFor(station);
  if (!entry) return null;
  return (
    <section className="theory-companion" aria-label={t('Theory beside the experiment', 'Теория рядом с опытом')}>
      <CompanionText station={station} onView={formulaApplies(entry.formulaWhen, params)} liveFormula={liveFormula} />
      <dl className="companion-live" aria-label={t('This experiment', 'Этот опыт')}>
        <div><dt>{t('seed', 'зерно')}</dt><dd>{seed}</dd></div>
        <div><dt>{t('draw', 'прогон')}</dt><dd>{draw}</dd></div>
        {live.map((r) => <div key={r.key}><dt><MathText text={r.label} /></dt><dd><MathText text={r.observed} />{r.theory != null && <> · {t('theory', 'теория')} <MathText text={r.theory} /></>}</dd></div>)}
      </dl>
      <CompanionFold station={station} />
    </section>
  );
}

/**
 * Loads the Russian lecture dictionaries when the language is Russian and re-renders the caller once they are in.
 * Each memoized part that shows lecture text calls it itself: a memoized sibling would not draw again otherwise.
 */
function useLecturesReady(lang: string) {
  const [, setLoaded] = useState(false);
  useEffect(() => {
    if (lang === 'ru') void loadLectureTexts().then(() => setLoaded(true), () => undefined);
  }, [lang]);
}

/**
 * The companion's own text: the same on every draw of an experiment, so a draw does not rebuild it (it is the larger
 * part of the companion; only the live readouts between the two folds change per draw).
 */
const CompanionText = memo(function CompanionText({ station, onView, liveFormula }: { station: string; onView: boolean; liveFormula: boolean }) {
  const lang = useLang();
  // The source titles below are lecture step titles: their Russian dictionaries are a lazy chunk that a station screen
  // does not otherwise load, so fetch it here and draw again once it is in (#581).
  useLecturesReady(lang);
  const entry = companionFor(station);
  if (!entry) return null;
  const tx = companionTranslate(lang);
  return (
    <>
      <p className="companion-idea"><MathText text={tx(entry.brief)} /></p>
      <div className="companion-formula" data-off={onView ? undefined : true}>
        <Tex tex={entry.primaryFormula} display scrollLabel={t('Formula of the station', 'Формула станции')} />
        <p className="companion-qualifier">
          {!onView && <b>{liveFormula
            ? t('This view uses its own formula; the live formula above applies. ', 'Этот режим использует свою формулу; действует живая формула выше. ')
            : t('This formula belongs to another view of the station. ', 'Эта формула относится к другому режиму станции. ')}</b>}
          <MathText text={tx(entry.formulaApplicability)} />
        </p>
      </div>
      <div className="companion-qualifiers">
        <div>
          <h3>{t('Assumptions', 'Допущения')}</h3>
          <ul>{entry.assumptions.map((a, i) => <li key={i}><MathText text={tx(a)} /></li>)}</ul>
        </div>
        <div>
          <h3>{t('Limits', 'Границы')}</h3>
          <ul>{entry.limitations.map((l, i) => <li key={i}><MathText text={tx(l)} /></li>)}</ul>
        </div>
      </div>
    </>
  );
});

/** The fold with details, sources and fixed-input examples: it depends on the station and the language only. */
const CompanionFold = memo(function CompanionFold({ station }: { station: string }) {
  const lang = useLang();
  useLecturesReady(lang); // the source titles come from the lecture dictionaries: draw again when they arrive
  const entry = companionFor(station);
  if (!entry) return null;
  const tx = companionTranslate(lang);
  const examples = companionExamples(station);
  const interpretation: Record<string, string> = Object.fromEntries(
    Object.entries(INTERPRETATION_LABELS).map(([key, [en, ru]]) => [key, t(en, ru)]),
  );
  return (
    <details className="instrument-disclosure companion-fold">
      <summary>{t('Details, sources and examples', 'Подробности, источники и примеры')}</summary>
      <div className="instrument-disclosure-body">
        <p><MathText text={tx(entry.details)} /></p>
        {Object.entries(entry.interpretation).map(([key, text]) => (
          <p key={key}><b>{interpretation[key] ?? key}.</b> <MathText text={tx(text)} /></p>
        ))}
        {entry.provenanceCaveat && <p className="companion-caveat"><MathText text={tx(entry.provenanceCaveat)} /></p>}
        {entry.sources.length > 0 && (
          <div>
            <h3>{t('Lecture sources', 'Источники в лекциях')}</h3>
            <ul className="companion-sources">
              {entry.sources.map((s) => (
                <li key={`${s.lecture}.${s.step}`}>
                  <a href={s.href}><BookOpen size={12} aria-hidden /> L{s.lecture}.{s.step} · {lectureText(s.lecture, s.title)}</a>{' '}
                  <small>({RELATION[s.relation] ? t(RELATION[s.relation][0], RELATION[s.relation][1]) : s.relation})</small>
                </li>
              ))}
            </ul>
          </div>
        )}
        {examples.map((e) => (
          <p key={e.id} className="companion-example">
            <b>{t('Fixed-input example (not this run)', 'Пример с фиксированными данными (не этот прогон)')}:</b>{' '}
            <MathText text={inputsTex(e.inputs)} />. <MathText text={tx(e.method)} />
          </p>
        ))}
      </div>
    </details>
  );
});

/**
 * A companion sentence in the current language: the source is English, the Russian is a translation of it.
 * The fallback to the English sentence is kept on purpose; the guard against a missing translation is the unit test
 * "every companion sentence has a Russian translation" (web/tests/unit/companion.test.mjs), not a runtime warning.
 */
const companionTranslate = (lang: string) => (s: string) => (lang === 'en' ? s : RU[s] ?? s);
