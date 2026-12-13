import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { locale, t, useLang } from '../i18n';
import { useStationReducedMotion } from '../motion-preference';
import type { BernoulliSeries as Data, Surface } from './kernel-contract';
import { clampCell, fieldCell, insideShare, pathSteps, seriesVerdict } from './bernoulli-series-math.mjs';
import './bernoulli-series.css';
import { formatNumber } from '../number-format.mjs';

/**
 * #552: the success/failure series behind a frequency. On the Frequency station the first trials of the first plotted
 * path appear one by one, each with successes ÷ trials under it and its point lit on a small copy of the path; in the
 * Bernoulli frequency view one real series is checked against the tolerance ε; in the field view one (n, k) cell is lit
 * with its exact and approximate values. Everything is read from the kernel's result: nothing here draws at random.
 * Each outcome is a shape and a word, not only a colour; under reduced motion or while stopped the final state shows
 * at once, and a new result, a pause or closing the station cancels the reveal under way.
 */
const num = (v: number, digits = 4) => formatNumber(v, locale(), { maximumSignificantDigits: digits }).replace(/ /g, ' ');

export function BernoulliSeries({ data, surface, drawKey, playing }: { data: Data; surface?: Surface; drawKey: number; playing: boolean }) {
  useLang();
  const reduced = useStationReducedMotion();
  if (data.kind === 'path') return <PathStrip data={data} drawKey={drawKey} playing={playing} reduced={reduced} />;
  if (data.kind === 'series') return <SeriesCheck data={data} drawKey={drawKey} playing={playing} reduced={reduced} />;
  return surface ? <FieldCellView data={data} surface={surface} /> : null;
}

/** Arrow keys, Home and End move a roving choice over `count` items; returns the new index or null for other keys. */
function rove(e: KeyboardEvent, at: number, count: number) {
  const next = { ArrowLeft: at - 1, ArrowUp: at - 1, ArrowRight: at + 1, ArrowDown: at + 1, Home: 0, End: count - 1 }[e.key];
  if (next === undefined) return null;
  e.preventDefault();
  return Math.max(0, Math.min(count - 1, next));
}

/** A success is a filled dot with a tick, a failure an open square with a cross. */
function Mark({ success, size = 18 }: { success: boolean; size?: number }) {
  return (
    <svg className="bseries-mark" data-success={success || undefined} viewBox="0 0 20 20" width={size} height={size} aria-hidden focusable="false">
      {success ? <><circle cx={10} cy={10} r={8} /><path d="M6 10.5l3 3 5-6.5" /></> : <><rect x={2.5} y={2.5} width={15} height={15} rx={2} /><path d="M6.5 6.5l7 7M13.5 6.5l-7 7" /></>}
    </svg>
  );
}

type Path = Extract<Data, { kind: 'path' }>;
const SPARK = { w: 300, h: 80, pad: 8 };
function PathStrip({ data, drawKey, playing, reduced }: { data: Path; drawKey: number; playing: boolean; reduced: boolean }) {
  const steps = pathSteps(data);
  const total = steps.length;
  const identity = `${drawKey}|${data.p}|${data.N}|${data.trials.map(Number).join('')}`;
  const still = reduced || !playing;
  const [shown, setShown] = useState(() => (still ? total : 0));
  const [pick, setPick] = useState<number | null>(null);
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const box = useRef<HTMLElement>(null);
  // A new path replays its trials one by one within about 0.7 s; reduced motion, a pause or a new result ends the
  // reveal under way at once (the cleanup clears the timer), so what is on screen is always the current result.
  // While the keyboard is in the strip the steps stay put (no reveal, the chosen step kept), so focus is never lost.
  useEffect(() => {
    const focused = Boolean(box.current?.contains(document.activeElement));
    if (!focused) setPick(null);
    if (still || focused || !total) return setShown(total);
    setShown(0);
    const every = Math.min(60, 700 / total);
    let k = 0;
    const timer = window.setInterval(() => {
      k++;
      setShown(k);
      if (k >= total) window.clearInterval(timer);
    }, every);
    return () => window.clearInterval(timer);
  }, [identity, still, total]);
  const visible = steps.slice(0, shown);
  const sel = visible.length ? Math.min(pick ?? visible.length - 1, visible.length - 1) : -1;
  const step = sel >= 0 ? visible[sel] : null;
  const X = (i: number) => SPARK.pad + ((i - 1) / Math.max(1, total - 1)) * (SPARK.w - 2 * SPARK.pad);
  const Y = (f: number) => SPARK.pad + (1 - f) * (SPARK.h - 2 * SPARK.pad);
  const choose = (j: number) => { setPick(j); radios.current[j]?.focus(); };
  const word = (s: boolean) => (s ? t('success', 'успех') : t('failure', 'неудача'));
  return (
    <section ref={box} className="bseries" data-testid="bernoulli-series" data-kind="path" data-reduced={reduced || undefined} data-still={still || undefined} data-shown={shown} data-total={total} data-n={data.N}
      aria-label={t('The trials behind the frequency', 'Опыты, из которых складывается частота')}>
      <p className="bseries-head"><b>{t(`The first ${total} trials of the first path`, `Первые ${total} опытов первой траектории`)}</b> · {t(`p = ${num(data.p)}, N = ${data.N}`, `p = ${num(data.p)}, N = ${data.N}`)}</p>
      <div className="bseries-strip" role="radiogroup" aria-label={t('Trials of the first path: pick a step', 'Опыты первой траектории: выберите шаг')}>
        {visible.map((s, j) => (
          <button key={s.i} ref={(el) => { radios.current[j] = el; }} type="button" role="radio" aria-checked={j === sel} tabIndex={j === sel ? 0 : -1}
            className="bseries-step" data-step={s.i} data-success={s.success || undefined} data-k={s.k} data-freq={s.freq}
            aria-label={t(`Trial ${s.i}: ${word(s.success)}; ${s.k} successes in ${s.i} trials, m/n = ${num(s.freq)}`, `Опыт ${s.i}: ${word(s.success)}; успехов ${s.k} из ${s.i}, m/n = ${num(s.freq)}`)}
            onClick={() => setPick(j)} onKeyDown={(e) => { const n = rove(e, j, visible.length); if (n !== null) choose(n); }}>
            <span className="bseries-i" aria-hidden>{s.i}</span>
            <Mark success={s.success} />
            <span className="bseries-word" aria-hidden>{s.success ? t('S', 'У') : t('F', 'Н')}</span>
            <span className="bseries-frac" aria-hidden>{s.k}/{s.i}</span>
            <span className="bseries-freq" aria-hidden>{num(s.freq, 3)}</span>
          </button>
        ))}
      </div>
      <svg className="bseries-spark" viewBox={`0 0 ${SPARK.w} ${SPARK.h}`} aria-hidden focusable="false">
        <line className="bseries-p" x1={SPARK.pad} x2={SPARK.w - SPARK.pad} y1={Y(data.p)} y2={Y(data.p)} />
        {visible.length > 1 && <polyline className="bseries-path" points={visible.map((s) => `${X(s.i).toFixed(1)},${Y(s.freq).toFixed(1)}`).join(' ')} />}
        {visible.map((s, j) => <circle key={s.i} className="bseries-dot" data-lit={j === sel || undefined} cx={X(s.i)} cy={Y(s.freq)} r={j === sel ? 5 : 2.4} />)}
      </svg>
      <p className="bseries-detail" aria-live="polite" data-step={step?.i} data-freq={step?.freq}>
        {step ? t(`Step ${step.i}: ${word(step.success)}. ${step.k} successes in ${step.i} trials: m/n = ${step.k}/${step.i} = ${num(step.freq)}, the lit point at n = ${step.i} of the first path on the chart.`,
          `Шаг ${step.i}: ${word(step.success)}. Успехов ${step.k} из ${step.i}: m/n = ${step.k}/${step.i} = ${num(step.freq)} — подсвеченная точка n = ${step.i} первой траектории на графике.`) : t('The trials appear one by one…', 'Опыты появляются по одному…')}
      </p>
    </section>
  );
}

type Series = Extract<Data, { kind: 'series' }>;
const LINE = { w: 300, h: 46, pad: 14 };
function SeriesCheck({ data, drawKey, playing, reduced }: { data: Series; drawKey: number; playing: boolean; reduced: boolean }) {
  const [pick, setPick] = useState(0);
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const verdicts = data.counts.map((_, j) => seriesVerdict(data, j)!);
  const sel = Math.min(pick, verdicts.length - 1);
  const v = sel >= 0 ? verdicts[sel] : null;
  const share = insideShare(data);
  const still = reduced || !playing;
  const half = Math.max(2 * data.eps, ...verdicts.map((x) => x.gap * 1.15), 1e-6);
  const X = (f: number) => LINE.pad + ((f - (data.p - half)) / (2 * half)) * (LINE.w - 2 * LINE.pad);
  const choose = (j: number) => { setPick(j); radios.current[j]?.focus(); };
  const verdictWord = (inside: boolean) => (inside ? t('inside', 'внутри') : t('outside', 'снаружи'));
  return (
    <section className="bseries" data-testid="bernoulli-series" data-kind="series" data-reduced={reduced || undefined} data-still={still || undefined}
      aria-label={t('One series against the tolerance', 'Одна серия и допуск ε')}>
      <p className="bseries-head"><b>{t(`Series of n = ${data.n} trials against |k/n − p| ≤ ε`, `Серии по n = ${data.n} опытов и условие |k/n − p| ≤ ε`)}</b> · {t(`p = ${num(data.p)}, ε = ${num(data.eps)}`, `p = ${num(data.p)}, ε = ${num(data.eps)}`)}</p>
      <div className="bseries-strip" role="radiogroup" aria-label={t(`The first ${verdicts.length} of the ${data.R} series: pick one`, `Первые ${verdicts.length} из ${data.R} серий: выберите одну`)}>
        {verdicts.map((x, j) => (
          <button key={j} ref={(el) => { radios.current[j] = el; }} type="button" role="radio" aria-checked={j === sel} tabIndex={j === sel ? 0 : -1}
            className="bseries-step bseries-chip" data-series={j + 1} data-success={x.inside || undefined} data-count={x.count} data-inside={String(x.inside)}
            aria-label={t(`Series ${j + 1}: k = ${x.count}, share ${num(x.share)}, ${verdictWord(x.inside)} the tolerance`, `Серия ${j + 1}: k = ${x.count}, доля ${num(x.share)}, ${verdictWord(x.inside)} допуска`)}
            onClick={() => setPick(j)} onKeyDown={(e) => { const n = rove(e, j, verdicts.length); if (n !== null) choose(n); }}>
            <span className="bseries-i" aria-hidden>#{j + 1}</span>
            <span key={drawKey} className="bseries-pop" style={{ animationDelay: `${j * 50}ms` }}><Mark success={x.inside} /></span>
            <span className="bseries-frac" aria-hidden>k = {x.count}</span>
            <span className="bseries-word" aria-hidden>{verdictWord(x.inside)}</span>
          </button>
        ))}
      </div>
      {v && (
        <svg className="bseries-line" viewBox={`0 0 ${LINE.w} ${LINE.h}`} aria-hidden focusable="false">
          <rect className="bseries-band" x={X(data.p - data.eps)} y={8} width={X(data.p + data.eps) - X(data.p - data.eps)} height={20} />
          <line className="bseries-axis" x1={LINE.pad} x2={LINE.w - LINE.pad} y1={18} y2={18} />
          <line className="bseries-p" x1={X(data.p)} x2={X(data.p)} y1={4} y2={32} />
          <text className="bseries-tick" x={X(data.p)} y={44} textAnchor="middle">p</text>
          <text className="bseries-tick" x={X(data.p - data.eps)} y={44} textAnchor="middle">p − ε</text>
          <text className="bseries-tick" x={X(data.p + data.eps)} y={44} textAnchor="middle">p + ε</text>
          <g transform={`translate(${X(v.share).toFixed(1)} 18)`}>
            {v.inside ? <circle className="bseries-pin" data-success r={5.5} /> : <path className="bseries-pin" d="M-5 -5l10 10M5 -5l-10 10" />}
          </g>
        </svg>
      )}
      {v && (
        <p className="bseries-detail" aria-live="polite" data-series={sel + 1} data-count={v.count} data-share={v.share} data-inside={String(v.inside)}>
          {t(`Series ${sel + 1} of ${data.R}: k = ${v.count} successes in n = ${data.n} trials, share k/n = ${num(v.share)}; |k/n − p| = ${num(v.gap)} ${v.inside ? '≤' : '>'} ε = ${num(data.eps)}: ${verdictWord(v.inside)}.`,
            `Серия ${sel + 1} из ${data.R}: k = ${v.count} успехов из n = ${data.n}, доля k/n = ${num(v.share)}; |k/n − p| = ${num(v.gap)} ${v.inside ? '≤' : '>'} ε = ${num(data.eps)}: ${verdictWord(v.inside)}.`)}
        </p>
      )}
      <p className="bseries-total" data-inside={data.inside} data-r={data.R} data-share={share ?? undefined}>
        {t(`All ${data.R} series of this draw: ${data.inside} inside, ${data.inside}/${data.R} = ${num(share ?? 0, 5)} — the observed share in the readouts. Simulated.`,
          `Все ${data.R} серий этого прогона: внутри ${data.inside}, ${data.inside}/${data.R} = ${num(share ?? 0, 5)} — опытная доля в показаниях. Моделирование.`)}
      </p>
    </section>
  );
}

type Cell = Extract<Data, { kind: 'cell' }>;
function FieldCellView({ data, surface }: { data: Cell; surface: Surface }) {
  const rows = surface.y.length, cols = surface.x.length;
  const identity = `${data.n}|${data.k}|${data.approx}|${rows}|${cols}`;
  const [pick, setPick] = useState<{ n: number; k: number } | null>(null);
  useEffect(() => setPick(null), [identity]);
  const at = clampCell(surface, pick?.n ?? data.n, pick?.k ?? data.k);
  const cell = at && fieldCell(surface, at.n, at.k);
  if (!at || !cell) return null;
  const W = 300, cw = W / cols, ch = Math.max(4, Math.min(12, 220 / rows)), H = rows * ch;
  let top = 0;
  for (const r of surface.z) for (const v of r) if (v > top) top = v;
  const move = (dn: number, dk: number) => {
    const row = Math.max(0, Math.min(rows - 1, cell.row + dn)), col = Math.max(0, Math.min(cols - 1, cell.col + dk));
    setPick({ n: surface.y[row], k: surface.x[col] });
  };
  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    const m: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    if (!m[e.key]) return;
    e.preventDefault();
    move(...m[e.key]);
  };
  const approxName = data.approx === 0 ? t('Poisson', 'Пуассон') : t('local de Moivre–Laplace', 'локальная Муавра — Лапласа');
  const label = t(`Cell n = ${cell.n}, k = ${cell.k}: ${cell.k} successes and ${cell.n - cell.k} failures in ${cell.n} trials. Exact P = ${num(cell.exact)}, calculated, not simulated${cell.approx != null ? `; ${approxName} approximation ${num(cell.approx)}` : ''}. Arrow keys move the cell.`,
    `Клетка n = ${cell.n}, k = ${cell.k}: ${cell.k} успехов и ${cell.n - cell.k} неудач из ${cell.n} опытов. Точное P = ${num(cell.exact)}, вычислено, а не смоделировано${cell.approx != null ? `; приближение (${approxName}) ${num(cell.approx)}` : ''}. Стрелки перемещают клетку.`);
  return (
    <section className="bseries" data-testid="bernoulli-series" data-kind="cell" data-rows={rows} data-cols={cols} aria-label={t('One cell of the field', 'Одна клетка поля')}>
      <p className="bseries-head"><b>{t('One cell of the field P_n(k)', 'Одна клетка поля P_n(k)')}</b> · {t('rows n, columns k; click a cell or use the arrow keys', 'строки — n, столбцы — k; щёлкните клетку или используйте стрелки')}</p>
      <svg className="bseries-field" viewBox={`-1 -1 ${W + 2} ${H + 2}`} role="img" tabIndex={0} aria-label={label} onKeyDown={onKeyDown}>
        {surface.z.map((r, i) => r.map((v, j) => (
          <rect key={`${i}-${j}`} className="bseries-cell" x={j * cw} y={i * ch} width={cw} height={ch} style={{ fillOpacity: top > 0 ? 0.08 + 0.92 * (v / top) : 0.08 }}
            onClick={() => setPick({ n: surface.y[i], k: surface.x[j] })} />
        )))}
        <rect className="bseries-cell-lit" x={cell.col * cw} y={cell.row * ch} width={cw} height={ch} />
      </svg>
      <p className="bseries-detail" aria-live="polite" data-n={cell.n} data-k={cell.k} data-exact={cell.exact} data-approx={cell.approx ?? undefined} data-source="exact">
        <span className="bseries-cell-head">{t(`n = ${cell.n}, k = ${cell.k}: ${cell.k} successes, ${cell.n - cell.k} failures`, `n = ${cell.n}, k = ${cell.k}: успехов ${cell.k}, неудач ${cell.n - cell.k}`)}</span>
        <span><span className="bseries-tag" data-tag="exact">{t('exact', 'точно')}</span> P<sub>{cell.n}</sub>({cell.k}) = {num(cell.exact)} {t('(calculated, not simulated)', '(вычислено, а не смоделировано)')}</span>
        {cell.approx != null && <span><span className="bseries-tag" data-tag="approx">{t('approximation', 'приближение')}</span> {approxName} ≈ {num(cell.approx)}</span>}
      </p>
    </section>
  );
}
