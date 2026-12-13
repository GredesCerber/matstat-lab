import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { dec, plural, t, useLang } from '../i18n';
import { useStationReducedMotion } from '../motion-preference';
import type { SampleFitModel } from './kernel-contract';
import { binOf, cellShare, defaultSelection, ecdfStep, gapOf, lineRange, modelKey, shouldReveal } from './sample-fit-math.mjs';

/**
 * #558: the single observations behind the Sample and Fit stations. Every value, step, gap and cell shown here is in
 * the kernel's `sampleFit` result, taken from the same sample as the readouts: the model draws nothing of its own.
 * A new result remounts the marks (a stale reveal is dropped); a pause or reduced motion shows the final state at once.
 */
type Of<K extends SampleFitModel['kind']> = Extract<SampleFitModel, { kind: K }>;

const W = 320;
/** A number for the text in the current language: at most `d` decimals, a real minus sign, ∞ for an infinite value. */
const num = (v: number, d = 3) => (Number.isFinite(v) ? dec(String(Number(v.toFixed(d)))).replace(/^-/, '−') : v > 0 ? '∞' : '−∞');
const pct = (v: number) => dec(String(Number((100 * v).toFixed(1))));
const xi = (i: number) => <>x<sub>{i}</sub></>;
const scale = ([lo, hi]: [number, number], from = 12, to = W - 12) => (v: number) => from + ((v - lo) / (hi - lo)) * (to - from);
const stagger = (k: number) => ({ '--k': k } as CSSProperties);
/** The separator inside an interval: a comma in English, a semicolon in Russian (where the comma is decimal). */
const sep = () => t(', ', '; ');

export function SampleFitObservations({ model, drawKey, playing }: { model: SampleFitModel; drawKey: number; playing: boolean }) {
  useLang();
  const reduced = useStationReducedMotion();
  const identity = modelKey(model, drawKey);
  const [selection, setSelection] = useState({ key: identity, index: defaultSelection(model) });
  // A new result starts from its own default selection: an old index never points into another result.
  const index = selection.key === identity ? selection.index : defaultSelection(model);
  const select = (i: number) => setSelection({ key: identity, index: i });
  const stopped = useRef<string | null>(null);
  useLayoutEffect(() => { if (!playing || reduced) stopped.current = identity; }, [identity, playing, reduced]);
  const reveal = shouldReveal({ playing, reduced, stopped: stopped.current === identity });
  const title = {
    hist: t('Single values in their intervals', 'Отдельные значения в своих интервалах'),
    ecdf: t('Single values as steps of the empirical CDF', 'Отдельные значения как ступени эмпирической функции'),
    biased: t('Who each sampler takes', 'Кого берёт каждый способ отбора'),
    gap: t('The largest gap, point by point', 'Наибольший разрыв по точкам'),
    pearson: t('One Pearson cell and its share of χ²', 'Одна ячейка Пирсона и её доля в χ²'),
  }[model.kind];
  return (
    <section className="sfm" data-testid="sample-fit-model" data-kind={model.kind} data-reveal={String(reveal)} data-reduced={String(reduced)} aria-label={title}>
      <div className="sfm-head"><b>{title}</b></div>
      <div key={identity} className="sfm-body">
        {model.kind === 'hist' && <Histogram model={model} index={index} onSelect={select} />}
        {model.kind === 'ecdf' && <Ecdf model={model} index={index} onSelect={select} />}
        {model.kind === 'biased' && <Biased model={model} />}
        {model.kind === 'gap' && <Gap model={model} />}
        {model.kind === 'pearson' && <Pearson model={model} index={index} onSelect={select} />}
      </div>
    </section>
  );
}

function Picks({ count, index, onSelect, label, text, value }: { count: number; index: number; onSelect: (i: number) => void; label: string; text: (k: number) => ReactNode; value: (k: number) => number }) {
  return (
    <ol className="sfm-picks" aria-label={label}>
      {Array.from({ length: count }, (_, k) => (
        <li key={k} className="sfm-pick" style={stagger(k)} data-on={String(k === index)} data-x={value(k)}>
          <button type="button" aria-pressed={k === index} onClick={() => onSelect(k)}>{text(k)}</button>
        </li>
      ))}
    </ol>
  );
}

function Histogram({ model, index, onSelect }: { model: Of<'hist'>; index: number; onSelect: (i: number) => void }) {
  const k = model.counts.length, top = Math.max(1, ...model.counts);
  const x = scale([model.edges[0], model.edges[k]]);
  const chosen = model.picks[index] ?? model.picks[0];
  const on = chosen ? binOf(model, chosen) : null;
  const interval = (b: ReturnType<typeof binOf>) => `[${num(b.lo)}${sep()}${num(b.hi)}${b.closed ? ']' : ')'}`;
  return (
    <>
      <svg className="sfm-figure" viewBox={`0 0 ${W} 96`} role="img"
        aria-label={on ? t(`Value ${chosen.i} lies in interval ${on.index + 1} of ${k}, which counts ${on.count} values`, `Значение ${chosen.i} лежит в интервале ${on.index + 1} из ${k}, где ${on.count} значений`) : ''}>
        {model.counts.map((m, r) => {
          const h = (m / top) * 60;
          return <rect key={r} className="sfm-bin" data-on={String(on?.index === r)} x={x(model.edges[r])} y={74 - h} width={Math.max(0.5, x(model.edges[r + 1]) - x(model.edges[r]) - 1)} height={h} />;
        })}
        <line className="sfm-axis" x1={12} x2={W - 12} y1={74} y2={74} />
        {model.picks.map((p, j) => (
          <g key={j} className="sfm-mark" style={stagger(j)} data-on={String(j === index)}>
            <circle cx={x(p.x)} cy={84} r={j === index ? 5 : 3.5} />
            <text x={x(p.x)} y={95} textAnchor="middle">{p.i}</text>
          </g>
        ))}
      </svg>
      <Picks count={model.picks.length} index={index} onSelect={onSelect} label={t('First values drawn', 'Первые выпавшие значения')} value={(j) => model.picks[j].x} text={(j) => {
        const p = model.picks[j], b = binOf(model, p);
        return <>{xi(p.i)} = {num(p.x)} {t(`→ interval ${b.index + 1} ${interval(b)}, m = ${b.count}`, `→ интервал ${b.index + 1} ${interval(b)}, m = ${b.count}`)}</>;
      }} />
      <p className="sfm-note">{t(
        `These are the first ${model.picks.length} of n = ${model.n} values, each counted once in its interval. x̄ = ${num(model.mean, 4)} is the mean of all ${model.n} (the sample-mean readout).`,
        `Это первые ${model.picks.length} из n = ${model.n} значений; каждое учтено один раз в своём интервале. x̄ = ${num(model.mean, 4)} — среднее всех ${model.n} (показание «выборочное среднее»).`,
      )}</p>
    </>
  );
}

function Ecdf({ model, index, onSelect }: { model: Of<'ecdf'>; index: number; onSelect: (i: number) => void }) {
  const x = scale(lineRange(model.picks.map((p) => p.x)));
  const y = (v: number) => 80 - v * 68;
  return (
    <>
      <svg className="sfm-figure" viewBox={`0 0 ${W} 96`} role="img"
        aria-label={t('Each shown value raises the empirical CDF by its own step', 'Каждое показанное значение поднимает эмпирическую функцию на свою ступень')}>
        <line className="sfm-axis" x1={12} x2={W - 12} y1={80} y2={80} />
        <line className="sfm-axis sfm-axis--top" x1={12} x2={W - 12} y1={12} y2={12} />
        {model.picks.map((p, j) => (
          <g key={j} className="sfm-mark" style={stagger(j)} data-on={String(j === index)}>
            <line className="sfm-step" x1={x(p.x)} x2={x(p.x)} y1={y(p.below)} y2={y(p.at)} />
            <circle className="sfm-open" cx={x(p.x)} cy={y(p.below)} r={2.6} />
            <circle cx={x(p.x)} cy={y(p.at)} r={j === index ? 4.5 : 3} />
            <text x={x(p.x)} y={93} textAnchor="middle">{p.i}</text>
          </g>
        ))}
      </svg>
      <Picks count={model.picks.length} index={index} onSelect={onSelect} label={t('First values drawn', 'Первые выпавшие значения')} value={(j) => model.picks[j].x} text={(j) => {
        const p = model.picks[j], s = ecdfStep(model, p);
        return <>{xi(p.i)} = {num(p.x)} {t(
          `→ rank ${p.rank}: Fₙ jumps from ${num(s.from)} to ${num(s.to)}, by ${s.ties}/${model.n}${s.ties > 1 ? ` (${s.ties} equal values)` : ''}`,
          `→ ранг ${p.rank}: Fₙ прыгает с ${num(s.from)} до ${num(s.to)}, на ${s.ties}/${model.n}${s.ties > 1 ? ` (${s.ties} ${plural(s.ties, 'равное значение', 'равных значения', 'равных значений')})` : ''}`,
        )}</>;
      }} />
      <p className="sfm-note">{t(
        `Sorted, the n = ${model.n} values make the steps of Fₙ; these are the steps of the first ${model.picks.length} drawn. x̄ = ${num(model.mean, 4)} (the sample-mean readout).`,
        `В порядке возрастания n = ${model.n} значений дают ступени Fₙ; здесь ступени первых ${model.picks.length} выпавших. x̄ = ${num(model.mean, 4)} (показание «выборочное среднее»).`,
      )}</p>
    </>
  );
}

function Biased({ model }: { model: Of<'biased'> }) {
  const range = lineRange([...model.random.map((p) => p.x), ...model.biased.map((p) => p.x), model.a], [model.lo, model.hi]);
  const x = scale(range);
  const region = `[${num(model.lo)}${sep()}${num(model.hi)}]`;
  const errR = Math.abs(model.meanRandom - model.a), errB = Math.abs(model.meanBiased - model.a);
  return (
    <>
      <svg className="sfm-figure" viewBox={`0 0 ${W} 96`} role="img"
        aria-label={t(`Region ${region}: ${model.random.filter((p) => p.included).length} of the ${model.random.length} shown random members lie in it`, `Область ${region}: в ней ${model.random.filter((p) => p.included).length} из ${model.random.length} показанных членов случайной выборки`)}>
        <rect className="sfm-region" x={x(Math.max(range[0], model.lo))} y={8} width={Math.max(0, x(Math.min(range[1], model.hi)) - x(Math.max(range[0], model.lo)))} height={74} />
        <line className="sfm-axis" x1={12} x2={W - 12} y1={46} y2={46} />
        <line className="sfm-mean" x1={x(model.a)} x2={x(model.a)} y1={8} y2={82} />
        <text className="sfm-tag" x={10} y={22}>{t('random', 'случайная')}</text>
        <text className="sfm-tag" x={10} y={92}>{t('biased', 'смещённая')}</text>
        {model.random.map((p, j) => (
          <g key={`r${j}`} className="sfm-mark" style={stagger(j)} data-included={String(p.included)}>
            <circle cx={x(p.x)} cy={32} r={4} />
            {!p.included && <path className="sfm-cross" d={`M${x(p.x) - 4} 28 l8 8 M${x(p.x) + 4} 28 l-8 8`} />}
          </g>
        ))}
        {model.biased.map((p, j) => (
          <g key={`b${j}`} className="sfm-mark sfm-mark--biased" style={stagger(j)} data-included="true">
            <circle cx={x(p.x)} cy={60} r={4} />
          </g>
        ))}
      </svg>
      <div className="sfm-columns">
        <ol className="sfm-list" aria-label={t('Random sample: first members', 'Случайная выборка: первые члены')}>
          {model.random.map((p, j) => (
            <li key={j} className="sfm-pick" style={stagger(j)} data-x={p.x} data-included={String(p.included)}>
              {xi(p.i)} = {num(p.x)}: {p.included
                ? t(`inside ${region}, the biased sampler includes it`, `внутри ${region}, смещённый отбор его включает`)
                : t(`outside ${region}, the biased sampler excludes it`, `вне ${region}, смещённый отбор его исключает`)}
            </li>
          ))}
        </ol>
        <ol className="sfm-list" aria-label={t('Biased sample: first members', 'Смещённая выборка: первые члены')}>
          {model.biased.map((p, j) => (
            <li key={j} className="sfm-pick" style={stagger(j)} data-x={p.x} data-included="true">
              {xi(p.i)} = {num(p.x)}: {t('in the biased sample, inside the region', 'в смещённой выборке, внутри области')}
            </li>
          ))}
        </ol>
      </div>
      <p className="sfm-note">{t(
        `Random sampler: x̄ = ${num(model.meanRandom, 4)}, this sample's error |x̄ − a| = ${num(errR, 4)} (a = ${num(model.a, 4)}). Biased sampler: x̄ = ${num(model.meanBiased, 4)}, error ${num(errB, 4)}. ${model.inRegion} of the ${model.n} random members lie in the region; the biased sampler takes only such members.`,
        `Случайный отбор: x̄ = ${num(model.meanRandom, 4)}, ошибка этой выборки |x̄ − a| = ${num(errR, 4)} (a = ${num(model.a, 4)}). Смещённый отбор: x̄ = ${num(model.meanBiased, 4)}, ошибка ${num(errB, 4)}. В области лежат ${model.inRegion} из ${model.n} членов случайной выборки; смещённый отбор берёт только такие.`,
      )}</p>
    </>
  );
}

function Gap({ model }: { model: Of<'gap'> }) {
  const g = gapOf(model);
  const top = Math.max(model.d, model.critical) * 1.1 || 1;
  const bar = (v: number) => 12 + (v / top) * (W - 24);
  const fn = g.upper ? t('Fₙ(x₀)', 'Fₙ(x₀)') : t('Fₙ just below x₀', 'Fₙ чуть левее x₀');
  return (
    <>
      <svg className="sfm-figure" viewBox={`0 0 ${W} 64`} role="img"
        aria-label={t(`Gap ${num(model.d, 4)} against the critical value ${num(model.critical, 4)}`, `Разрыв ${num(model.d, 4)} против критического значения ${num(model.critical, 4)}`)}>
        <rect className="sfm-mark sfm-gapbar" style={stagger(0)} x={12} y={10} width={bar(model.d) - 12} height={16} />
        <text className="sfm-tag" x={14} y={22}>Dₙ</text>
        <rect className="sfm-critbar" x={12} y={36} width={bar(model.critical) - 12} height={16} />
        <text className="sfm-tag" x={14} y={48}>λₙ(α)</text>
      </svg>
      <p className="sfm-outcome" data-reject={String(model.reject)} data-gap={g.gap} data-d={model.d}>{t(
        `At x₀ = ${num(model.at)}: ${fn} = ${g.count}/${model.n} = ${num(model.ecdf, 4)}, model F = ${num(model.model, 4)}. The gap |${num(model.ecdf, 4)} − ${num(model.model, 4)}| = ${num(g.gap, 4)} is Dₙ, the readout.`,
        `В точке x₀ = ${num(model.at)}: ${fn} = ${g.count}/${model.n} = ${num(model.ecdf, 4)}, модель F = ${num(model.model, 4)}. Разрыв |${num(model.ecdf, 4)} − ${num(model.model, 4)}| = ${num(g.gap, 4)} и есть Dₙ, показание.`,
      )}</p>
      <p className="sfm-note">{model.reject
        ? t(`Dₙ ≥ λₙ(α) = ${num(model.critical, 4)}: the gap is too large, reject H₀.`, `Dₙ ≥ λₙ(α) = ${num(model.critical, 4)}: разрыв слишком велик, H₀ отвергается.`)
        : t(`Dₙ < λₙ(α) = ${num(model.critical, 4)}: the gap is within the band, do not reject H₀.`, `Dₙ < λₙ(α) = ${num(model.critical, 4)}: разрыв в пределах полосы, H₀ не отвергается.`)}</p>
    </>
  );
}

function cellRange(c: Of<'pearson'>['cells'][number]) {
  if (c.other) return t('values the law does not have', 'значения, которых нет у закона');
  if (c.values) return `{${c.values.map((v) => num(v)).join('; ')}}`;
  return `(${c.from == null ? '−∞' : num(c.from)}${sep()}${c.to == null ? '∞)' : `${num(c.to)}]`}`;
}

function Pearson({ model, index, onSelect }: { model: Of<'pearson'>; index: number; onSelect: (i: number) => void }) {
  const i = Math.min(index, model.cells.length - 1);
  const s = cellShare(model, i);
  const finite = Number.isFinite(model.chi2) && model.chi2 > 0;
  let at = 12;
  const segments = finite ? model.cells.map((c, j) => { const w = (c.term / model.chi2) * (W - 24), x0 = at; at += w; return { j, x0, w }; }) : [];
  const id = `sfm-cell-${model.cells.length}-${model.n}`;
  return (
    <>
      <div className="sfm-control">
        <label htmlFor={id}>{t('Cell', 'Ячейка')}</label>
        <select id={id} value={i} onChange={(e) => onSelect(Number(e.target.value))}>
          {model.cells.map((c, j) => <option key={j} value={j}>{t(`Cell ${j + 1}`, `Ячейка ${j + 1}`)}{c.parts > 1 ? t(` (${c.parts} merged)`, ` (объединено ${c.parts})`) : ''}{j === model.worst ? t(', largest term', ', наибольший член') : ''}</option>)}
        </select>
      </div>
      <div className="sfm-cells" aria-hidden="true">
        {model.cells.map((c, j) => (
          <span key={j} className="sfm-cell" data-on={String(j === i)} data-parts={c.parts} onClick={() => onSelect(j)}>
            {Array.from({ length: c.parts }, (_, q) => <i key={q}>{c.other ? '∉' : c.first + q}</i>)}
          </span>
        ))}
      </div>
      {finite && (
        <svg className="sfm-figure" viewBox={`0 0 ${W} 34`} role="img"
          aria-label={t(`χ² split into its ${model.cells.length} terms; cell ${i + 1} is ${pct(s.share ?? 0)} %`, `χ² по ${model.cells.length} членам; ячейка ${i + 1} — ${pct(s.share ?? 0)} %`)}>
          {segments.map(({ j, x0, w }) => <rect key={j} className="sfm-mark sfm-term" style={stagger(j % 6)} data-on={String(j === i)} x={x0} y={6} width={Math.max(0, w - 0.6)} height={22} />)}
        </svg>
      )}
      <p className="sfm-outcome" data-merged={String(s.merged)} data-cell={i} data-parts={s.cell.parts} data-term={s.term} data-share={s.share ?? ''}>{t(
        `Cell ${i + 1} of ${model.cells.length}, ${cellRange(s.cell)}: observed m = ${s.cell.observed}, expected np = ${num(s.cell.expected)}. (m − np)²/np = ${num(s.term)}${s.share == null ? '' : `, that is ${pct(s.share)} % of χ² = ${num(model.chi2)}`}.`,
        `Ячейка ${i + 1} из ${model.cells.length}, ${cellRange(s.cell)}: наблюдается m = ${s.cell.observed}, ожидается np = ${num(s.cell.expected)}. (m − np)²/np = ${num(s.term)}${s.share == null ? '' : `, это ${pct(s.share)} % от χ² = ${num(model.chi2)}`}.`,
      )}</p>
      <p className="sfm-note">{s.cell.other
        ? t('The law gives these values no probability, so np = 0 and any observation here makes χ² infinite.', 'Закон не даёт этим значениям вероятности: np = 0, и любое наблюдение здесь делает χ² бесконечным.')
        : s.merged
          ? t(`Merged: it joins original cells ${s.cell.first}–${s.last}, because their expected counts were below 5 apart.`, `Объединённая: она соединяет исходные ячейки ${s.cell.first}–${s.last}, так как по отдельности их ожидаемые частоты были меньше 5.`)
          : t(`Not merged: original cell ${s.cell.first}.`, `Не объединена: исходная ячейка ${s.cell.first}.`)}
        {' '}{t(`The ${model.cells.length} terms add up to χ² = ${num(model.chi2)}, the readout.`, `Сумма ${model.cells.length} членов равна χ² = ${num(model.chi2)}, это показание.`)}</p>
    </>
  );
}
