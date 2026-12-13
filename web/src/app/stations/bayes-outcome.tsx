import { useLayoutEffect, useRef } from 'react';
import { t, useLang } from '../i18n';
import { useStationReducedMotion } from '../motion-preference';
import type { BayesOutcome, Readout } from './kernel-contract';
import { bayesOutcomeModel, type BayesOutcomeModel } from './bayes-outcome-math.mjs';
import './bayes-outcome.css';

/**
 * #554: one outcome behind the Bayes station's aggregate views. The kernel hands over the last trial of the very batch
 * its counters count (a point of the square, an element of the eight-outcome Ω, or one student's answer); this shows
 * it, the events it falls in, and lights the counters that counted it. Nothing here draws a random number.
 */
const SYM: Record<string, string> = { A: 'A', B: 'B', C: 'C', AB: 'A∩B', AC: 'A∩C', BC: 'B∩C', ABC: 'A∩B∩C', AuB: 'A∪B', AuBuC: 'A∪B∪C' };
const counterName = (key: string) => {
  if (key === 'post') return t('P(guessed | correct)', 'P(угадал | верно)');
  if (key === 'pCorrect') return t('P(correct)', 'P(верный ответ)');
  if (key === 'pAgB') return 'P(A | B)';
  return `P(${SYM[key.slice(1)] ?? key.slice(1)})`;
};
const COUNTERS: Record<BayesOutcome['kind'], string[]> = {
  point: ['pA', 'pB', 'pC', 'pAB', 'pAuB', 'pAuBuC', 'pAgB'],
  element: ['pA', 'pB', 'pC', 'pAB', 'pAC', 'pBC', 'pABC'],
  answer: ['pCorrect', 'post'],
};
const list = (xs: string[], none: string) => (xs.length ? xs.join(', ') : none);

function eventsText(m: BayesOutcomeModel) {
  if (m.kind === 'answer') {
    const how = m.branch === 'known' ? t('the student knew the answer', 'студент знал ответ')
      : t(`the student guessed (option ${(m.option ?? 0) + 1} of ${m.m})`, `студент угадывал (вариант ${(m.option ?? 0) + 1} из ${m.m})`);
    return `${how}; ${m.branch === 'guessed-wrong' ? t('the answer is wrong', 'ответ неверный') : t('the answer is correct', 'ответ верный')}`;
  }
  const on = m.events.filter((e) => e.on).map((e) => SYM[e.key] ?? e.key);
  return on.length ? t(`in ${on.join(', ')}`, `входит в ${on.join(', ')}`) : t('in none of the events', 'не входит ни в одно событие');
}

function headline(m: BayesOutcomeModel) {
  const where = m.kind === 'point' ? t(`point (${m.x.toFixed(3)}, ${m.y.toFixed(3)})`, `точка (${m.x.toFixed(3).replace('.', ',')}; ${m.y.toFixed(3).replace('.', ',')})`)
    : m.kind === 'element' ? t(`ω = ${m.element}`, `ω = ${m.element}`) : t('answer', 'ответ');
  return t(`Trial ${m.trial} of ${m.total}: ${where}, ${eventsText(m)}`, `Опыт ${m.trial} из ${m.total}: ${where}, ${eventsText(m)}`);
}

function PointFigure({ m, rects }: { m: Extract<BayesOutcomeModel, { kind: 'point' }>; rects: Extract<BayesOutcome, { kind: 'point' }>['rects'] }) {
  const X = (v: number) => 10 + v * 100, Y = (v: number) => 110 - v * 100;
  const box = (r: number[] | undefined) => r && { x: X(r[0]), y: Y(r[3]), width: Math.max(0, (r[1] - r[0]) * 100), height: Math.max(0, (r[3] - r[2]) * 100) };
  return (
    <svg viewBox="0 0 120 120" role="img" aria-label={headline(m)}>
      <rect x="10" y="10" width="100" height="100" className="bo-omega" />
      {(['C', 'A', 'B'] as const).map((k) => { const b = box(rects[k]); return b && <rect key={k} {...b} className={`bo-rect bo-rect--${k.toLowerCase()}`} data-on={String(!!m.events.find((e) => e.key === k)?.on)} />; })}
      <text x="12" y="20" className="bo-label">A</text>
      {rects.B && <text x={X(rects.B[1]) - 9} y={Y(rects.B[3]) + 10} className="bo-label">B</text>}
      <text x="104" y="106" className="bo-label" textAnchor="end">C</text>
      <g className="bo-drop"><circle cx={X(m.x)} cy={Y(m.y)} r="4.5" className="bo-point" /></g>
    </svg>
  );
}

function ElementFigure({ m, sets }: { m: Extract<BayesOutcomeModel, { kind: 'element' }>; sets: string[][] }) {
  return (
    <ol className="bo-omega-grid" aria-label={t(`Ω = {1, …, ${sets.length}}, equally likely`, `Ω = {1, …, ${sets.length}}, равновероятные`)}>
      {sets.map((own, i) => (
        <li key={i} data-element={i + 1} data-active={String(i + 1 === m.element)} className={i + 1 === m.element ? 'bo-drop' : undefined}>
          <b>{i + 1}</b><span>{own.length ? own.join('') : '∅'}</span>
        </li>
      ))}
    </ol>
  );
}

function AnswerFigure({ m }: { m: Extract<BayesOutcomeModel, { kind: 'answer' }> }) {
  const on = (b: string) => String(m.branch === b);
  const knows = String(m.branch === 'known'), guessed = String(m.branch !== 'known');
  return (
    <svg viewBox="0 0 220 120" role="img" aria-label={headline(m)}>
      <path d="M14 60 L80 24" className="bo-edge" data-on={knows} />
      <path d="M14 60 L80 90" className="bo-edge" data-on={guessed} />
      <path d="M100 24 L150 24" className="bo-edge" data-on={on('known')} />
      <path d="M100 90 L150 70" className="bo-edge" data-on={on('guessed-correct')} />
      <path d="M100 90 L150 108" className="bo-edge" data-on={on('guessed-wrong')} />
      <circle cx="10" cy="60" r="4" className="bo-node" data-on="true" />
      <text x="90" y="27" className="bo-label" textAnchor="middle">{t('knows', 'знает')}</text>
      <text x="90" y="93" className="bo-label" textAnchor="middle">{t('guesses', 'угадывает')}</text>
      <text x="154" y="27" className="bo-label" data-on={on('known')}>{t('correct', 'верно')}</text>
      <text x="154" y="73" className="bo-label" data-on={on('guessed-correct')}>{t('correct', 'верно')}</text>
      <text x="154" y="111" className="bo-label" data-on={on('guessed-wrong')}>{t('wrong', 'неверно')}</text>
      <g className="bo-drop">
        <circle cx="150" cy={m.branch === 'known' ? 24 : m.branch === 'guessed-correct' ? 70 : 108} r="4.5" className="bo-point" />
      </g>
    </svg>
  );
}

export function BayesOutcomeView({ outcome, readouts, drawKey, playing }: { outcome: BayesOutcome; readouts: Readout[]; drawKey: number; playing: boolean }) {
  useLang();
  const reduced = useStationReducedMotion();
  const m = bayesOutcomeModel(outcome);
  const identity = `${drawKey}-${JSON.stringify(outcome)}`;
  // A pause, reduced motion or a new result ends the current animation; it does not come back for the same result.
  const stopped = useRef<string | null>(null);
  useLayoutEffect(() => { if (!playing || reduced) stopped.current = identity; }, [identity, playing, reduced]);
  if (!m) return null;
  const counts = new Map(readouts.map((r) => [r.key, (r as Readout & { count?: unknown }).count]));
  const lit = new Set(m.lit);
  const litNames = m.lit.map(counterName);
  const title = m.kind === 'point' ? t('The last point of the square', 'Последняя точка квадрата')
    : m.kind === 'element' ? t('The last element drawn from Ω', 'Последний выпавший элемент Ω') : t('The last answer', 'Последний ответ');
  const animating = playing && !reduced && stopped.current !== identity;
  return (
    <section className="bayes-outcome" data-testid="bayes-outcome" data-kind={m.kind} data-trial={m.trial} data-reduced={String(reduced)}
      data-playing={String(animating)} data-branch={m.kind === 'answer' ? m.branch : undefined} data-element={m.kind === 'element' ? m.element : undefined}
      aria-label={title}>
      <div className="bo-head"><b>{title}</b> · {t('the same batch the counters count', 'из того же прогона, что и счётчики')}</div>
      <div className="bo-body">
        <div className="bo-figure" key={identity}>
          {m.kind === 'point' && outcome.kind === 'point' && <PointFigure m={m} rects={outcome.rects} />}
          {m.kind === 'element' && outcome.kind === 'element' && <ElementFigure m={m} sets={outcome.sets} />}
          {m.kind === 'answer' && <AnswerFigure m={m} />}
        </div>
        <div className="bo-details">
          <p className="bo-outcome" data-testid="bayes-outcome-text">{headline(m)}.</p>
          <div className="bo-events" role="group" aria-label={t('Events of this outcome', 'События этого исхода')}>
            {m.events.map((e) => (
              <span key={e.key} className="bo-event" data-event={e.key} data-on={String(e.on)}>
                {e.on ? '✓' : '·'} {m.kind === 'answer' ? { known: t('known', 'знал'), guessed: t('guessed', 'угадывал'), correct: t('correct', 'верно'), wrong: t('wrong', 'неверно') }[e.key] : SYM[e.key] ?? e.key}
              </span>
            ))}
          </div>
          <p className="bo-lit-text">{t(`Counted in: ${list(litNames, 'no counter')}.`, `Учтён в: ${list(litNames, 'ни в одном счётчике')}.`)}
            {m.kind === 'answer' && ' ' + (m.branch === 'guessed-correct'
              ? t('This guessed correct answer adds to the posterior P(guessed | correct), numerator and denominator.', 'Этот угаданный верный ответ добавляется к апостериорной P(угадал | верно) — и в числитель, и в знаменатель.')
              : m.branch === 'known'
                ? t('A known answer adds only to the denominator of P(guessed | correct).', 'Известный ответ добавляется только в знаменатель P(угадал | верно).')
                : t('A wrong answer is left out of P(guessed | correct).', 'Неверный ответ не входит в P(угадал | верно).'))}
          </p>
          <ul className="bo-counters" aria-label={t('Counters', 'Счётчики')}>
            {COUNTERS[m.kind].map((key) => (
              <li key={key} data-counter={key} data-lit={String(lit.has(key))}>
                {counterName(key)}{typeof counts.get(key) === 'number' ? <> · {String(counts.get(key))}</> : null}
                {lit.has(key) && <span className="sr-only">{t(' (counts this outcome)', ' (учитывает этот исход)')}</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
