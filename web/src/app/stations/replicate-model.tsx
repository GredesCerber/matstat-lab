import { useLayoutEffect, useState } from 'react';
import { locale, t, useLang } from '../i18n';
import { useStationReducedMotion } from '../motion-preference';
import type { Replicate } from './kernel-contract';
import { estimationTrace, homogeneityTrace, intervalTrace, stagesOf } from './replicate-model-math.mjs';
import './replicate-model.css';

/**
 * #559: one replicate behind an inference station, shown step by step: how the Estimation station's first sample gives
 * both variance estimates, how one interval of the Confidence station is built and whether it covers, and how the
 * Homogeneity station's first trial becomes its statistic and decision. Every number is reconstructed from the kernel's
 * payload (replicate-model-math.mjs); nothing here draws a random number. While the station plays the steps appear one
 * by one; a new result, a pause or reduced motion cancels that and shows the final state at once.
 */
const STEP_MS = 190;
type Of<K extends Replicate['kind']> = Extract<Replicate, { kind: K }>;

const formats = new Map<string, Intl.NumberFormat>();
/** Numbers as the readouts show them (five significant digits), so the two can be read against each other. */
const num = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return '—';
  let f = formats.get(locale());
  if (!f) formats.set(locale(), (f = new Intl.NumberFormat(locale(), { maximumSignificantDigits: 5 })));
  return f.format(v).replace(/ /g, ' ');
};
const int = (v: number) => new Intl.NumberFormat(locale()).format(v).replace(/ /g, ' ');

export function ReplicateModel({ rep, drawKey, playing }: { rep: Replicate; drawKey: number; playing: boolean }) {
  useLang();
  const reduced = useStationReducedMotion();
  const last = stagesOf(rep) - 1;
  const [pick, setPick] = useState(0);
  const identity = `${drawKey}|${JSON.stringify(rep)}`;
  const animate = playing && !reduced;
  const [stage, setStage] = useState(last);
  // A new result, a pause or reduced motion cancels the running steps: the cleanup clears the timer, and without
  // animation the final state is shown at once.
  useLayoutEffect(() => {
    if (!animate) { setStage(last); return; }
    setStage(0);
    let k = 0;
    const timer = window.setInterval(() => {
      k++;
      setStage(k);
      if (k >= last) window.clearInterval(timer);
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [identity, animate, last]);
  const shown = Math.min(stage, last);
  return (
    <section className="replicate-model" data-testid="replicate-model" data-kind={rep.kind} data-stage={shown} data-final={String(shown === last)}
      data-animating={String(animate && shown < last)} data-reduced={String(reduced)} aria-label={t('One replicate, step by step', 'Один повтор по шагам')}>
      {rep.kind === 'estimation' && <EstimationModel rep={rep} stage={shown} />}
      {rep.kind === 'interval' && <IntervalModel rep={rep} stage={shown} pick={Math.min(pick, rep.traces.length - 1)} onPick={setPick} />}
      {rep.kind === 'homogeneity' && <HomogeneityModel rep={rep} stage={shown} />}
    </section>
  );
}

/** A number line from lo to hi over the drawing width. */
const scale = (lo: number, hi: number, x0: number, x1: number) => (v: number) => x0 + ((v - lo) / (hi - lo || 1)) * (x1 - x0);

function EstimationModel({ rep, stage }: { rep: Of<'estimation'>; stage: number }) {
  const tr = estimationTrace(rep);
  const lo = Math.min(...rep.sample, tr.mean), hi = Math.max(...rep.sample, tr.mean), pad = (hi - lo) * 0.08 || 1;
  const sx = scale(lo - pad, hi + pad, 14, 306);
  const outcome = t(
    `Replicate ${rep.index} of ${int(rep.total)}: Σ(xᵢ − x̄)² = ${num(tr.sum)}; divided by n = ${tr.n} it gives ${num(tr.varN)}, divided by n − 1 = ${tr.n - 1} it gives ${num(tr.varN1)}; the true σ² = ${num(tr.truth)}.`,
    `Повтор ${rep.index} из ${int(rep.total)}: Σ(xᵢ − x̄)² = ${num(tr.sum)}; деление на n = ${tr.n} даёт ${num(tr.varN)}, деление на n − 1 = ${tr.n - 1} даёт ${num(tr.varN1)}; истинная σ² = ${num(tr.truth)}.`,
  );
  return (
    <>
      <p className="rep-head"><b>{t(`Replicate ${rep.index} of ${int(rep.total)}`, `Повтор ${rep.index} из ${int(rep.total)}`)}</b> · {t(`a sample of n = ${tr.n}`, `выборка из n = ${tr.n}`)}</p>
      <svg className="rep-strip" viewBox="0 0 320 64" role="img" aria-label={t(`The ${tr.n} values of the sample and their mean x̄ = ${num(tr.mean)}`, `${tr.n} значений выборки и их среднее x̄ = ${num(tr.mean)}`)}>
        <line className="rep-axis" x1={8} x2={312} y1={44} y2={44} />
        {rep.sample.map((v, i) => (
          <g key={i}>
            {stage >= 1 && <line className="rep-dev" x1={sx(v)} x2={sx(tr.mean)} y1={36 - (i % 4) * 6} y2={36 - (i % 4) * 6} />}
            <circle className="rep-value" cx={sx(v)} cy={44} r={3.4} />
          </g>
        ))}
        <line className="rep-mean" x1={sx(tr.mean)} x2={sx(tr.mean)} y1={8} y2={52} />
        <text className="rep-label" x={sx(tr.mean)} y={62} textAnchor="middle">x̄</text>
      </svg>
      <ol className="rep-steps">
        <li data-on="true">{t(`Mean: x̄ = ${num(tr.mean)}`, `Среднее: x̄ = ${num(tr.mean)}`)}</li>
        {stage >= 1 && (
          <li data-on="true">
            {t('Squared deviations (xᵢ − x̄)², shared by both estimates:', 'Квадраты отклонений (xᵢ − x̄)², общие для обеих оценок:')}
            <span className="rep-squares" data-testid="replicate-squares">{tr.squares.map((v, i) => <span key={i}>{num(v)}</span>)}</span>
            {t(`Their sum: Σ(xᵢ − x̄)² = ${num(tr.sum)}`, `Их сумма: Σ(xᵢ − x̄)² = ${num(tr.sum)}`)}
          </li>
        )}
        {stage >= 2 && (
          <li data-on="true" className="rep-estimates">
            <span className="rep-chip rep-chip--n1" data-testid="replicate-var-n1">{t(`divisor n − 1 (126): ${num(tr.sum)} / ${tr.n - 1} = ${num(tr.varN1)}`, `делитель n − 1 (126): ${num(tr.sum)} / ${tr.n - 1} = ${num(tr.varN1)}`)}</span>
            <span className="rep-chip rep-chip--n" data-testid="replicate-var-n">{t(`divisor n (124): ${num(tr.sum)} / ${tr.n} = ${num(tr.varN)}`, `делитель n (124): ${num(tr.sum)} / ${tr.n} = ${num(tr.varN)}`)}</span>
            <span>{t(`true σ² = ${num(tr.truth)}`, `истинная σ² = ${num(tr.truth)}`)}</span>
          </li>
        )}
      </ol>
      <p className="rep-outcome" data-testid="replicate-outcome">{stage >= 2 ? outcome : t('Building the estimates…', 'Оценки строятся…')}</p>
      <p className="rep-note">{rep.view === 0
        ? t('The two dots above the histograms in the chart are these two estimates. The histograms collect the same two estimates from every replicate.', 'Две точки над гистограммами на графике — эти две оценки. Гистограммы собирают те же две оценки по всем повторам.')
        : t('One replicate at the chosen n; the chart summarizes all replicates at each n.', 'Один повтор при выбранном n; график сводит все повторы при каждом n.')}</p>
    </>
  );
}

const METHOD_NAMES: Record<string, [string, string]> = {
  'approx-mean': ['normal approximation (129)', 'нормальное приближение (129)'],
  't-mean': ['Student t (136)', 'Стьюдент t (136)'],
  'approx-variance': ['normal approximation (130)', 'нормальное приближение (130)'],
  'chi2-variance': ['χ² (138)', 'χ² (138)'],
};

function IntervalModel({ rep, stage, pick, onPick }: { rep: Of<'interval'>; stage: number; pick: number; onPick: (i: number) => void }) {
  const trace = rep.traces[pick];
  const c = intervalTrace(rep, trace);
  const [en, ru] = METHOD_NAMES[rep.method] ?? [rep.method, rep.method];
  const method = t(en, ru);
  const sym = rep.target === 'mean' ? 'M' : 'D';
  const est = rep.target === 'mean' ? 'x̄' : 's²';
  const span = [c.lower, c.upper, c.truth, c.estimate];
  const lo = Math.min(...span), hi = Math.max(...span), pad = (hi - lo) * 0.12 || 1;
  const sx = scale(lo - pad, hi + pad, 12, 308);
  const verdict = c.covers ? t(`covers the true ${sym} = ${num(c.truth)}`, `накрывает истинное ${sym} = ${num(c.truth)}`) : t(`misses the true ${sym} = ${num(c.truth)}`, `не накрывает истинное ${sym} = ${num(c.truth)}`);
  const share = rep.hits / rep.total;
  const critical = rep.method === 'chi2-variance'
    ? t(`χ² quantiles ${num(rep.critical[0])} and ${num(rep.critical[1])} (df = ${rep.df})`, `квантили χ² ${num(rep.critical[0])} и ${num(rep.critical[1])} (df = ${rep.df})`)
    : `${rep.method === 't-mean' ? 't' : 'z'} = ${num(rep.critical[0])}${rep.df != null ? ` (df = ${rep.df})` : ''} · SE = ${rep.target === 'mean' ? '√(s²/n)' : '√(2/(n − 1))·s²'} = ${num(c.se)} · ${t('half-width', 'полуширина')} ${num(c.half)}`;
  const ends = rep.method === 'chi2-variance'
    ? `(n − 1)s²/χ² : ${num(c.lower)} < D < ${num(c.upper)}`
    : `${est} ± ${rep.method === 't-mean' ? 't' : 'z'}·SE : ${num(c.lower)} < ${sym} < ${num(c.upper)}`;
  return (
    <>
      <p className="rep-head"><b>{t(`Interval ${trace.index} of ${int(rep.total)}`, `Интервал ${trace.index} из ${int(rep.total)}`)}</b> · {method} · n = {rep.n} · γ = {num(rep.gamma)}</p>
      {rep.traces.length > 1 && (
        <div className="rep-pick" role="group" aria-label={t('Interval to trace', 'Какой интервал проследить')}>
          {rep.traces.map((tr, i) => (
            <button key={tr.index} type="button" aria-pressed={i === pick} onClick={() => onPick(i)}>
              {i === 0 ? t(`Interval ${tr.index}`, `Интервал ${tr.index}`) : t(`First miss: interval ${tr.index}`, `Первый промах: интервал ${tr.index}`)}
            </button>
          ))}
        </div>
      )}
      <svg className="rep-line" viewBox="0 0 320 70" role="img" data-covers={String(c.covers)}
        aria-label={t(`Interval from ${num(c.lower)} to ${num(c.upper)} around the estimate ${num(c.estimate)}; it ${verdict}`, `Интервал от ${num(c.lower)} до ${num(c.upper)} вокруг оценки ${num(c.estimate)}; он ${verdict}`)}>
        <line className="rep-axis" x1={6} x2={314} y1={40} y2={40} />
        <line className="rep-truth" x1={sx(c.truth)} x2={sx(c.truth)} y1={6} y2={56} />
        <text className="rep-label" x={sx(c.truth)} y={67} textAnchor="middle">{t(`true ${sym}`, `истинное ${sym}`)}</text>
        {stage >= 1 && <line className="rep-half" x1={sx(c.lower)} x2={sx(c.upper)} y1={30} y2={30} />}
        {stage >= 2 && <g className="rep-ends" data-covers={stage >= 3 ? String(c.covers) : undefined}>
          <line x1={sx(c.lower)} x2={sx(c.upper)} y1={40} y2={40} />
          <line x1={sx(c.lower)} x2={sx(c.lower)} y1={33} y2={47} />
          <line x1={sx(c.upper)} x2={sx(c.upper)} y1={33} y2={47} />
        </g>}
        <circle className="rep-estimate" cx={sx(c.estimate)} cy={40} r={4} />
        <text className="rep-label" x={sx(c.estimate)} y={22} textAnchor="middle">{est}</text>
      </svg>
      <ol className="rep-steps">
        <li data-on="true">{t(`Estimate from this sample: ${est} = ${num(c.estimate)}`, `Оценка по этой выборке: ${est} = ${num(c.estimate)}`)}</li>
        {stage >= 1 && <li data-on="true">{t('Critical value: ', 'Критическое значение: ')}{critical}</li>}
        {stage >= 2 && <li data-on="true" data-testid="replicate-endpoints">{t('Endpoints: ', 'Концы: ')}{ends}</li>}
        {stage >= 3 && <li data-on="true" className="rep-verdict" data-covers={String(c.covers)}>{c.covers ? t('Covers', 'Накрывает') : t('Misses', 'Промах')}: {verdict}</li>}
      </ol>
      <p className="rep-outcome" data-testid="replicate-outcome">{stage >= 3
        ? t(`Interval ${trace.index}: ${num(c.lower)} < ${sym} < ${num(c.upper)} ${verdict}.`, `Интервал ${trace.index}: ${num(c.lower)} < ${sym} < ${num(c.upper)} ${verdict}.`)
        : t('Building the interval…', 'Интервал строится…')}</p>
      <p className="rep-note" data-testid="replicate-share">{t(
        `γ = ${num(rep.gamma)} is the nominal level of the procedure, not an observed share. Observed: ${int(rep.hits)} of ${int(rep.total)} intervals of this method covered, ${num(share)}.`,
        `γ = ${num(rep.gamma)} — номинальный уровень процедуры, а не наблюдённая доля. Наблюдено: ${int(rep.hits)} из ${int(rep.total)} интервалов этого метода накрыли, ${num(share)}.`,
      )} {rep.view === 1
        ? t('Its ends are marked on the ladder.', 'Его концы отмечены на лестнице.')
        : t('This coverage is the marked point at the chosen n.', 'Это покрытие — отмеченная точка при выбранном n.')}</p>
    </>
  );
}

function HomogeneityModel({ rep, stage }: { rep: Of<'homogeneity'>; stage: number }) {
  const h = homogeneityTrace(rep);
  const px = scale(0, 1, 70, 310), zx = scale(-4, 4, 12, 308);
  const zShown = h.z == null ? null : Math.max(-4, Math.min(4, h.z));
  const decision = h.z == null
    ? t('z is undefined (every trial gave the same outcome)', 'z не определён (все испытания дали один исход)')
    : h.reject
      ? t(`|z| = ${num(Math.abs(h.z))} > ${num(h.critical)}: reject H₀: p₁ = p₂`, `|z| = ${num(Math.abs(h.z))} > ${num(h.critical)}: отвергаем H₀: p₁ = p₂`)
      : t(`|z| = ${num(Math.abs(h.z))} ≤ ${num(h.critical)}: do not reject H₀: p₁ = p₂`, `|z| = ${num(Math.abs(h.z))} ≤ ${num(h.critical)}: не отвергаем H₀: p₁ = p₂`);
  return (
    <>
      <p className="rep-head"><b>{t(`Trial ${rep.index} of ${int(rep.total)}`, `Испытание ${rep.index} из ${int(rep.total)}`)}</b> · α = {num(rep.alpha)}</p>
      <svg className="rep-bars" viewBox="0 0 320 64" role="img"
        aria-label={t(`Series 1: ${rep.m1} of ${rep.n1}; series 2: ${rep.m2} of ${rep.n2}; pooled ${num(h.pooled)}`, `Серия 1: ${rep.m1} из ${rep.n1}; серия 2: ${rep.m2} из ${rep.n2}; объединённая доля ${num(h.pooled)}`)}>
        <text className="rep-label" x={4} y={19}>p̂₁</text>
        <rect className="rep-bar rep-bar--1" x={px(0)} y={10} width={px(h.p1) - px(0)} height={12} />
        <text className="rep-label" x={4} y={43}>p̂₂</text>
        <rect className="rep-bar rep-bar--2" x={px(0)} y={34} width={px(h.p2) - px(0)} height={12} />
        {stage >= 1 && <line className="rep-pooled" x1={px(h.pooled)} x2={px(h.pooled)} y1={4} y2={52} />}
        {stage >= 1 && <text className="rep-label" x={px(h.pooled)} y={62} textAnchor="middle">p̃</text>}
      </svg>
      {stage >= 2 && (
        <svg className="rep-z" viewBox="0 0 320 50" role="img" data-reject={h.reject == null ? undefined : String(h.reject)}
          aria-label={h.z == null ? decision : t(`z = ${num(h.z)} against the cutoffs ±${num(h.critical)}`, `z = ${num(h.z)} против границ ±${num(h.critical)}`)}>
          <rect className="rep-region" x={zx(-4)} y={10} width={zx(-h.critical) - zx(-4)} height={20} />
          <rect className="rep-region" x={zx(h.critical)} y={10} width={zx(4) - zx(h.critical)} height={20} />
          <line className="rep-axis" x1={6} x2={314} y1={30} y2={30} />
          <text className="rep-label" x={zx(-h.critical)} y={44} textAnchor="middle">−{num(h.critical)}</text>
          <text className="rep-label" x={zx(h.critical)} y={44} textAnchor="middle">{num(h.critical)}</text>
          {zShown != null && <circle className="rep-zdot" cx={zx(zShown)} cy={20} r={4.5} />}
        </svg>
      )}
      <ol className="rep-steps">
        <li data-on="true" data-testid="replicate-totals">{t(
          `Series 1: p̂₁ = m₁/n₁ = ${rep.m1}/${rep.n1} = ${num(h.p1)}; series 2: p̂₂ = m₂/n₂ = ${rep.m2}/${rep.n2} = ${num(h.p2)}`,
          `Серия 1: p̂₁ = m₁/n₁ = ${rep.m1}/${rep.n1} = ${num(h.p1)}; серия 2: p̂₂ = m₂/n₂ = ${rep.m2}/${rep.n2} = ${num(h.p2)}`,
        )}</li>
        {stage >= 1 && <li data-on="true">{t('Pooled', 'Объединённая доля')}: p̃ = (m₁ + m₂)/(n₁ + n₂) = {rep.m1 + rep.m2}/{rep.n1 + rep.n2} = {num(h.pooled)}</li>}
        {stage >= 2 && <li data-on="true" data-testid="replicate-z">z = (p̂₁ − p̂₂)/√(p̃(1 − p̃)(1/n₁ + 1/n₂)) = {num(h.z)} · {t('p-value', 'p-значение')} 2Φ(−|z|) = {num(rep.pValue)}</li>}
        {stage >= 3 && <li data-on="true" className="rep-verdict" data-testid="replicate-decision" data-reject={h.reject == null ? undefined : String(h.reject)}>{t('This trial: ', 'Это испытание: ')}{decision}</li>}
      </ol>
      <p className="rep-outcome" data-testid="replicate-outcome">{stage >= 3 ? t(`One trial: ${decision}.`, `Одно испытание: ${decision}.`) : t('Building the statistic…', 'Статистика строится…')}</p>
      <p className="rep-note rep-batch" data-testid="replicate-batch">{t(
        `The batch, a different quantity: ${int(rep.rejected)} of ${int(rep.valid)} trials rejected H₀, a rejection rate of ${num(h.rate)}. One trial's decision is not this rate.`,
        `Серия испытаний, другая величина: ${int(rep.rejected)} из ${int(rep.valid)} испытаний отвергли H₀, доля отклонений ${num(h.rate)}. Решение одного испытания — не эта доля.`,
      )}</p>
    </>
  );
}
