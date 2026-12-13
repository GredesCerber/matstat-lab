import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { runLLN, type LLNResult } from '../../functional/simulation/lln.mjs';
import { simulateClt, type CltResult } from '../../functional/simulation/clt.mjs';
import { MathText, SvgMathText, mathToPlain } from '../math';
import { Panel, PanelHeading, Slider } from '../ui';
import { ReadoutAnnouncement } from '../readout-announcement';
import { KeysHelp, labKeys } from './keys-help';
import { AutoplayBar, useAutoplayKeys, usePlayback, useTicker, type Playback } from './autoplay';
import { TheoryCompanion, type LiveReadout } from './theory-companion';
import { ticks } from './chart';
import { dec, locale, t, texDec, useLang } from '../i18n';
import {
  CONVERGENCE_PRESETS, LAB_LAWS, LAB_LIMITS, findPreset, formatRatio, labParams, meanHistogram, meansDomain, normalCurve,
  pathSummaries, revealedIndex, spreadComparison, stepSampleSize, type ConvergencePreset, type LabParams, type PathSummary,
} from './convergence-lab-math.mjs';
import { createPreviewWriter, labSnapshot } from './preview-snapshot.mjs';
import { savePreview } from './preview-store';
import './convergence-lab.css';
import { formatNumber } from '../number-format.mjs';

/**
 * #258: the Convergence Laboratory. One model (law, n₁, n₂, R, M, seed) drives two panels side by side:
 * the LLN panel asks where one mean goes (M running means, each one growing sample), the CLT panel asks what shape
 * many means have (R sample means at n₁ and at n₂). Repetition i of both CLT runs is path i of the LLN panel
 * (convergence-lab-math.mjs), so a highlighted path is also marked among the means.
 * It plays by itself like the other stations (Space stops, N draws with the next seed); reduced motion opens it at the end.
 * Projector keys (#271): R grows the run again, ↑ ↓ move n₂ on the 1-2-5 scale while focus is in the lab, ? lists the
 * keys. There is no B: the lab keeps no journal of saved runs to compare with.
 */
const DEFAULT_SEED = 2048;
/** Share of the run revealed per tick: the paths grow along k and the histograms fill in about three seconds. */
const REVEAL_STEP = 1 / 36;
const TICK_MS = 85;

type Runs = { key: string; a: CltResult | null; b: CltResult | null; error: string | null };
const lang2 = (s: { en: string; ru: string }) => t(s.en, s.ru);
const fmt = (v: number | null | undefined, digits = 4) => (v == null || !Number.isFinite(v) ? '…' : dec(v.toFixed(digits)));
const num = (v: number) => formatNumber(v, locale(), { maximumFractionDigits: 3 }).replace('-', '−');

export function ConvergenceLab({ seed: seedProp, params, scenario, onState }: {
  seed: number | null;
  params: Record<string, number>;
  scenario: string | null;
  onState: (seed: number, params: Record<string, number>, scenario: string | null) => void;
}) {
  useLang();
  const [presetId, setPresetId] = useState<string | null>(() => findPreset(scenario)?.id ?? null);
  const [model, setModel] = useState<LabParams>(() => {
    const p = findPreset(scenario);
    return labParams(p ? { law: p.law, n1: p.n1, n2: p.n2, R: p.R, M: p.M, ...params } : params);
  });
  const [seed, setSeed] = useState<number>(() => seedProp ?? findPreset(scenario)?.seed ?? DEFAULT_SEED);
  /** Draws taken with "Next seed" since the model or the seed was last set; the theory companion counts from 1 (#292). */
  const [draws, setDraws] = useState(0);
  const preset = findPreset(presetId);
  // A link followed while the lab is open (a lecture step, the back button) sets the model again, as on opening.
  // The lab's own address updates replace the hash without a hashchange, so they do not come back here.
  const propKey = JSON.stringify([seedProp, params, scenario]);
  const seenProps = useRef(propKey);
  useEffect(() => {
    if (seenProps.current === propKey) return;
    seenProps.current = propKey;
    const p = findPreset(scenario);
    setPresetId(p?.id ?? null);
    setModel(labParams(p ? { law: p.law, n1: p.n1, n2: p.n2, R: p.R, M: p.M, ...params } : params));
    setSeed(seedProp ?? p?.seed ?? DEFAULT_SEED);
    setDraws(0);
  }, [propKey]); // eslint-disable-line react-hooks/exhaustive-deps -- propKey names the three props

  const report = useRef(onState);
  report.current = onState;
  useEffect(() => { report.current(seed, { ...model }, presetId); }, [seed, model, presetId]);

  const lab = LAB_LAWS[model.law];
  const law = lab.law;
  const sigma = Math.sqrt(law.variance);
  const kMax = Math.max(model.n1, model.n2);
  const lln = useMemo(() => runLLN({ paths: model.M, maxK: kMax, seed, law }), [model.M, kMax, seed, law]);

  // The two CLT runs: R means at n₁ and R means at n₂, same seed (the run at n₂ has more data of the same samples).
  const runKey = `${model.law}|${model.n1}|${model.n2}|${model.R}|${seed}`;
  const [runs, setRuns] = useState<Runs>({ key: '', a: null, b: null, error: null });
  useEffect(() => {
    const ac = new AbortController();
    setRuns({ key: runKey, a: null, b: null, error: null });
    const run = (n: number, slot: 'a' | 'b') =>
      simulateClt({ law, n, repetitions: model.R, seed }, { signal: ac.signal }).then(
        (result) => { if (!ac.signal.aborted) setRuns((r) => (r.key === runKey ? { ...r, [slot]: result } : r)); },
        (error: unknown) => {
          if (ac.signal.aborted || (error as { name?: string })?.name === 'AbortError') return;
          setRuns((r) => (r.key === runKey ? { ...r, error: String((error as Error)?.message ?? error) } : r));
        },
      );
    run(model.n1, 'a');
    run(model.n2, 'b');
    return () => ac.abort();
  }, [runKey]); // eslint-disable-line react-hooks/exhaustive-deps -- runKey names every input of the runs

  // #290: both CLT runs done is a completed run of the lab; its R means at n₂ become the home card's snapshot. The writer
  // keeps the latest only, builds it when it writes and writes what is pending when the lab closes or the page hides.
  const previewWriter = useMemo(() => createPreviewWriter(savePreview), []);
  useEffect(() => {
    const flush = () => previewWriter.flush();
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      previewWriter.flush();
    };
  }, [previewWriter]);
  useEffect(() => {
    const b = runs.b;
    if (runs.key !== runKey || !runs.a || !b) return;
    const snapModel = { ...model };
    previewWriter.offer(() => labSnapshot({
      seed, params: snapModel, means: b.means, mu: law.mean, sigma: Math.sqrt(law.variance), n: snapModel.n2, provenance: 'run',
    }));
  }, [runs, runKey]); // eslint-disable-line react-hooks/exhaustive-deps -- runKey names the model and the seed of the runs

  // Autoplay: a new model grows from k = 1 and an empty histogram; reduced motion opens it at the end.
  const pace = usePlayback();
  const revealKey = `${runKey}|${model.M}`;
  const [reveal, setReveal] = useState(() => (pace.playing ? 0 : 1));
  const [revealOf, setRevealOf] = useState(revealKey);
  if (revealOf !== revealKey) {
    setRevealOf(revealKey);
    setReveal(pace.playing ? 0 : 1);
  }
  const growing = pace.playing && reveal < 1;
  useTicker(growing, Math.round(TICK_MS / pace.speed), reveal, () => {
    const next = Math.min(1, reveal + REVEAL_STEP);
    setReveal(next);
    if (next >= 1) pace.setPlaying(false);
  });
  const playback: Playback = {
    ...pace,
    playing: growing,
    setPlaying: (v) => {
      const next = typeof v === 'function' ? v(growing) : v;
      if (next && reveal >= 1) setReveal(0);
      pace.setPlaying(next);
    },
  };
  const step = () => {
    pace.setPlaying(false);
    setSeed((s) => (s + 1) >>> 0);
    setDraws((d) => d + 1);
  };
  const restart = () => {
    setReveal(0);
    pace.setPlaying(true);
  };
  // #271: the projector keys. ↑ ↓ act only while focus is inside the lab, so they never scroll-jack the page; a slider,
  // the law's radio chips and the LLN paths keep their own arrows (they own the key or handle it first).
  const root = useRef<HTMLDivElement>(null);
  const [keysOpen, setKeysOpen] = useState(false);
  useAutoplayKeys(() => playback.setPlaying((p) => !p), step, undefined, undefined, {
    root,
    onReset: restart,
    onSize: (d) => {
      const next = stepSampleSize(model, d);
      if (next !== model) update({ n2: next.n2 });
      return true;
    },
    onHelp: () => setKeysOpen(true),
  });

  const current = runs.key === runKey ? runs : { key: runKey, a: null, b: null, error: null };
  const ended = reveal >= 1 && Boolean(current.a && current.b);
  const shownMeans = ended ? model.R : Math.round(Math.min(1, reveal) * model.R);
  const cmp = spreadComparison({
    n1: model.n1, n2: model.n2, variance: law.variance,
    sd1: current.a?.statistics.standardDeviation ?? null, sd2: current.b?.statistics.standardDeviation ?? null, ended,
  });
  const summaries = pathSummaries(lln, law.mean, reveal);
  const [lit, setLit] = useState<number | null>(null);
  const litPath = lit != null && lit < summaries.length ? summaries[lit] : null;

  const update = (patch: Partial<LabParams>) => {
    setModel((m) => labParams({ ...m, ...patch }));
    setPresetId(null);
    setDraws(0);
  };
  const pickPreset = (p: ConvergencePreset) => {
    setModel(labParams({ law: p.law, n1: p.n1, n2: p.n2, R: p.R, M: p.M }));
    setSeed(p.seed);
    setPresetId(p.id);
    setLit(null);
    setDraws(0);
  };

  // The spread readouts as the table writes them; the theory companion repeats the same text (#292).
  const observedSd = [fmt(current.a && reveal >= 1 ? cmp.observedSd[0] : null), fmt(current.b && reveal >= 1 ? cmp.observedSd[1] : null)];
  const observedRatio = cmp.observedRatio == null ? '…' : dec(cmp.observedRatio.toFixed(3));
  const theoryRatio = dec(formatRatio(cmp.theoryRatio));
  const live: LiveReadout[] = [
    { key: 'spread-n1', label: t(`Spread of the means at $n_1 = ${model.n1}$`, `Разброс средних при $n_1 = ${model.n1}$`), observed: observedSd[0], theory: fmt(cmp.theorySd[0]) },
    { key: 'spread-n2', label: t(`Spread of the means at $n_2 = ${model.n2}$`, `Разброс средних при $n_2 = ${model.n2}$`), observed: observedSd[1], theory: fmt(cmp.theorySd[1]) },
    { key: 'spread-ratio', label: t('Ratio of the spreads, $n_1$ to $n_2$', 'Отношение разбросов, $n_1$ к $n_2$'), observed: observedRatio, theory: theoryRatio },
  ].filter((r) => r.observed !== '…');

  const status = current.error
    ? t('The simulation stopped: ', 'Моделирование остановлено: ') + current.error
    : ended
      ? t(`Both runs ended · seed ${seed}`, `Оба прогона завершены · зерно ${seed}`)
      : reveal >= 1
        ? t('Computing the means of both runs…', 'Считаем средние обоих прогонов…')
        : t(`Running · k up to ${summaries[0]?.k ?? 1} of ${kMax} · means ${shownMeans} of ${model.R}`,
            `Идёт прогон · k до ${summaries[0]?.k ?? 1} из ${kMax} · средних ${shownMeans} из ${model.R}`);

  return (
    <div ref={root} className="station-grid convergence-lab" data-state={ended ? 'done' : 'running'}>
      <Panel label={t('Station parameters', 'Параметры станции')} className="parameters">
        <PanelHeading icon={<SlidersHorizontal size={16} aria-hidden />} title={t('One model', 'Одна модель')} />
        <div className="parameter-body">
          <details className="instrument-disclosure">
            <summary>{t('Preset scenarios', 'Готовые сценарии')}</summary>
            <ul className="scenario-list instrument-disclosure-body">
              {CONVERGENCE_PRESETS.map((p) => (
                <li key={p.id}><button type="button" aria-pressed={presetId === p.id} onClick={() => pickPreset(p)}>{lang2(p.title)}</button></li>
              ))}
            </ul>
          </details>
          <LawChoice value={model.law} onChange={(law) => update({ law })} />
          <Slider id="cl-n1" label={t('Sample size $n_1$', 'Объём выборки $n_1$')} value={model.n1} display={String(model.n1)}
            min={LAB_LIMITS.n[0]} max={LAB_LIMITS.n[1]} step={1} onChange={(n1) => update({ n1 })} />
          <Slider id="cl-n2" label={t('Sample size $n_2$', 'Объём выборки $n_2$')} value={model.n2} display={String(model.n2)}
            min={LAB_LIMITS.n[0]} max={LAB_LIMITS.n[1]} step={1} onChange={(n2) => update({ n2 })} />
          <Slider id="cl-R" label={t('Means per run $R$', 'Средних в прогоне $R$')} value={model.R} display={String(model.R)}
            min={LAB_LIMITS.R[0]} max={LAB_LIMITS.R[1]} step={LAB_LIMITS.RStep} onChange={(R) => update({ R })} />
          <Slider id="cl-M" label={t('Running-mean paths $M$', 'Траекторий среднего $M$')} value={model.M} display={String(model.M)}
            min={LAB_LIMITS.M[0]} max={LAB_LIMITS.M[1]} step={1} onChange={(M) => { update({ M }); setLit(null); }} />
          <SeedField seed={seed} onSeed={(v) => { setSeed(v); setDraws(0); }} />
          <p className="cl-model-note">
            <MathText text={t(
              `Path $i$ and mean no. $i$ of both runs use the same draws, so the run at $n_2$ is the run at $n_1$ with more data.`,
              `Траектория $i$ и среднее № $i$ обоих прогонов строятся по одним и тем же значениям: прогон при $n_2$ — это прогон при $n_1$ с большим числом данных.`,
            )} />
          </p>
        </div>
      </Panel>
      <Panel label={t('Station output', 'Результаты станции')} className="outputs">
        {preset && (
          <section className="scenario-card" aria-label={t('Preset scenario', 'Готовый сценарий')}>
            <p className="scenario-question"><b>{lang2(preset.title)}.</b> {lang2(preset.question)}</p>
            {ended && <p className="cl-after" data-testid="preset-after"><b>{t('What happened', 'Что получилось')}</b>: {lang2(preset.after)}</p>}
          </section>
        )}
        <AutoplayBar playback={playback} onStep={step} onRestart={restart} status={status} progress={ended ? null : Math.min(1, reveal)}
          stepLabel={t('Next seed', 'Следующее зерно')} />
        <ReadoutAnnouncement text={ended ? t(
          `Ratio of the spreads: observed ${formatRatio(cmp.observedRatio)}, theory ${formatRatio(cmp.theoryRatio)}`,
          `Отношение разбросов: опыт ${dec(formatRatio(cmp.observedRatio))}, теория ${dec(formatRatio(cmp.theoryRatio))}`) : ''} />
        <div className="cl-panels">
          <LlnPanel lln={lln} mu={law.mean} support={lab.support} n1={model.n1} n2={model.n2} reveal={reveal}
            summaries={summaries} lit={lit} onLit={setLit} />
          <CltPanel a={current.a} b={current.b} n1={model.n1} n2={model.n2} mu={law.mean} sigma={sigma} support={lab.support}
            shown={shownMeans} litPath={litPath ? litPath.path : null} />
        </div>
        <table className="readouts cl-readouts" aria-label={t('Readouts', 'Показания')}>
          <thead><tr><th scope="col">{t('Quantity', 'Величина')}</th><th scope="col">{t('Observed', 'Опыт')}</th><th scope="col">{t('Theory', 'Теория')}</th></tr></thead>
          <tbody>
            <tr data-testid="spread-n1">
              <th scope="row"><MathText text={t(`Spread of the means at $n_1 = ${model.n1}$`, `Разброс средних при $n_1 = ${model.n1}$`)} />
                <small><MathText text={t('sample SD of $R$ means · theory $\\sigma/\\sqrt{n}$', 'выборочное СКО $R$ средних · теория $\\sigma/\\sqrt{n}$')} /></small></th>
              <td>{observedSd[0]}</td><td>{fmt(cmp.theorySd[0])}</td>
            </tr>
            <tr data-testid="spread-n2">
              <th scope="row"><MathText text={t(`Spread of the means at $n_2 = ${model.n2}$`, `Разброс средних при $n_2 = ${model.n2}$`)} /></th>
              <td>{observedSd[1]}</td><td>{fmt(cmp.theorySd[1])}</td>
            </tr>
            <tr data-testid="spread-ratio" data-ended={ended || undefined}>
              <th scope="row"><MathText text={t('Ratio of the spreads, $n_1$ to $n_2$', 'Отношение разбросов, $n_1$ к $n_2$')} />
                <small><MathText text={t(`theory $\\sqrt{n_2/n_1} = \\sqrt{${model.n2}/${model.n1}}$`, `теория $\\sqrt{n_2/n_1} = \\sqrt{${model.n2}/${model.n1}}$`)} /></small></th>
              <td data-testid="spread-ratio-observed">{observedRatio}</td>
              <td data-testid="spread-ratio-theory">{theoryRatio}</td>
            </tr>
            <tr data-testid="paths-inside">
              <th scope="row"><MathText text={t(`Paths inside the approximate band at $k = ${kMax}$`, `Траектории внутри приближённой полосы при $k = ${kMax}$`)} /></th>
              <td>{reveal >= 1 ? t(`${Math.round(lln.band.insideShare.at(-1)! * model.M)} of ${model.M}`, `${Math.round(lln.band.insideShare.at(-1)! * model.M)} из ${model.M}`) : '…'}</td>
              <td>{dec('≈ 0.95')}</td>
            </tr>
          </tbody>
        </table>
        <TheoryCompanion station="convergence-lab" params={{ ...model }} seed={seed} draw={draws + 1} live={live} liveFormula={false} />
        <div className="station-notes cl-notes"><p>
          <MathText text={t(
            'Both theorems speak of the same means. The LLN says each one settles on $\\mu$ as $k$ grows; the CLT says how the many means at one $n$ are spread: about normally, with standard deviation $\\sigma/\\sqrt{n}$. The normal curves and the band are approximations, not exact laws.',
            'Обе теоремы говорят об одних и тех же средних. ЗБЧ: каждое среднее приближается к $\\mu$ с ростом $k$; ЦПТ: многие средние при одном $n$ разбросаны примерно нормально со стандартным отклонением $\\sigma/\\sqrt{n}$. Нормальные кривые и полоса — приближения, а не точные законы.',
          )} />
        </p></div>
      </Panel>
      {keysOpen && (
        <KeysHelp onClose={() => setKeysOpen(false)} rows={[
          labKeys.space(),
          { ...labKeys.step(), what: t('Run again with the next seed', 'Новый прогон со следующим зерном') },
          labKeys.size('n₂'),
          { ...labKeys.reset(), what: t('Grow both panels again from the start', 'Вырастить обе панели заново с начала') },
          labKeys.help(), labKeys.escape(),
        ]} />
      )}
    </div>
  );
}

/** The law as a row of chips; arrow keys move between them (as the kernel stations' named choices). */
function LawChoice({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="choice-field">
      <span className="choice-title" id={`${id}-title`}>{t('Law of one observation', 'Закон одного наблюдения')}</span>
      <div className="choice-chips" role="radiogroup" aria-labelledby={`${id}-title`}>
        {LAB_LAWS.map((l, i) => (
          <button key={l.id} type="button" role="radio" aria-checked={i === value} tabIndex={i === value ? 0 : -1}
            aria-label={mathToPlain(`$${texDec(l.tex)}$`)}
            onClick={() => onChange(i)}
            onKeyDown={(e) => {
              const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
              if (!d) return;
              e.preventDefault();
              const next = (value + d + LAB_LAWS.length) % LAB_LAWS.length;
              onChange(next);
              (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
            }}>
            <MathText text={`$${texDec(l.tex)}$`} />
          </button>
        ))}
      </div>
    </div>
  );
}

function SeedField({ seed, onSeed }: { seed: number; onSeed: (seed: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const value = text ?? String(seed);
  const valid = /^\d{1,10}$/.test(value) && Number(value) <= 4294967295;
  return (
    <div className="seed-field">
      <label htmlFor="cl-seed">{t('Random seed', 'Зерно генератора')}</label>
      <input id="cl-seed" name="seed" inputMode="numeric" autoComplete="off" spellCheck={false} value={value}
        aria-invalid={!valid} aria-describedby={valid ? undefined : 'cl-seed-error'}
        onFocus={() => setText(String(seed))} onBlur={() => setText(null)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        onChange={(e) => {
          const v = e.currentTarget.value.trim();
          setText(v);
          if (/^\d{1,10}$/.test(v) && Number(v) <= 4294967295) onSeed(Number(v));
        }} />
      {!valid && <small id="cl-seed-error">{t('Enter an integer from 0 to 4,294,967,295.', 'Введите целое число от 0 до 4 294 967 295.')}</small>}
    </div>
  );
}

// ---------------------------------------------------------------- drawing
const W = 460, H = 250, L = 50, R = 12, T = 12, B = 40;
type Scale = (v: number) => number;
const yTicks = (y0: number, y1: number, sy: Scale) => ticks(y0, y1, 4).map((v) => (
  <g key={'y' + v}><line className="cl-grid" x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} /><text x={L - 7} y={sy(v) + 3.5} textAnchor="end">{num(v)}</text></g>
));
/** A key in the legend; an approximation says so in its words and carries `data-approximation`. */
function Key({ kind, text, approximation = false }: { kind: string; text: string; approximation?: boolean }) {
  return <span className={`cl-key cl-key--${kind}`} data-approximation={approximation || undefined}><i aria-hidden /><MathText text={text} /></span>;
}

/** LLN: M running means against log k, the approximate band μ ± 2σ/√k and the line μ. Paths are focusable. */
function LlnPanel({ lln, mu, support, n1, n2, reveal, summaries, lit, onLit }: {
  lln: LLNResult; mu: number; support: [number, number]; n1: number; n2: number; reveal: number;
  summaries: PathSummary[]; lit: number | null; onLit: (i: number | null) => void;
}) {
  const clip = useId();
  const [roving, setRoving] = useState(0);
  const refs = useRef<(SVGGElement | null)[]>([]);
  const grid = lln.grid;
  const kMax = grid.at(-1)!;
  const at = revealedIndex(grid.length, reveal);
  const all = lln.series.flatMap((s) => s.means);
  const lowCap = Number.isFinite(support[0]) ? Math.max(support[0], lln.band.lower[0]) : lln.band.lower[0];
  const highCap = Number.isFinite(support[1]) ? Math.min(support[1], lln.band.upper[0]) : lln.band.upper[0];
  let y0 = Math.min(lowCap, ...all), y1 = Math.max(highCap, ...all);
  const pad = (y1 - y0) * 0.04 || 0.5;
  y0 -= pad; y1 += pad;
  const sx: Scale = (k) => L + (kMax > 1 ? Math.log(k) / Math.log(kMax) : 0.5) * (W - L - R);
  const sy: Scale = (y) => H - B - ((y - y0) / (y1 - y0)) * (H - T - B);
  const line = (means: number[], upto: number) => means.slice(0, upto + 1).map((m, i) => `${i ? 'L' : 'M'}${sx(grid[i]).toFixed(1)},${sy(m).toFixed(1)}`).join('');
  const band = grid.map((k, i) => `${i ? 'L' : 'M'}${sx(k).toFixed(1)},${sy(lln.band.upper[i]).toFixed(1)}`).join('')
    + [...grid].reverse().map((k, j) => `L${sx(k).toFixed(1)},${sy(lln.band.lower[grid.length - 1 - j]).toFixed(1)}`).join('') + 'Z';
  const decades = [1, 10, 100, 1000, 10000].filter((k) => k <= kMax);
  const litSummary = lit != null ? summaries[lit] : null;
  const pathLabel = (s: PathSummary) => s.final
    ? t(`Path ${s.label}: final mean ${fmt(s.mean)} at k = ${s.k}, off μ by ${fmt(s.error)}`, `Траектория ${s.label}: итоговое среднее ${fmt(s.mean)} при k = ${s.k}, отклонение от μ ${fmt(s.error)}`)
    : t(`Path ${s.label}: mean ${fmt(s.mean)} at k = ${s.k} so far`, `Траектория ${s.label}: пока среднее ${fmt(s.mean)} при k = ${s.k}`);
  const move = (e: KeyboardEvent<SVGGElement>, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = (i + d + summaries.length) % summaries.length;
    setRoving(next);
    refs.current[next]?.focus();
  };
  const tab = Math.min(roving, summaries.length - 1);
  return (
    <figure className="cl-panel cl-panel--lln" data-testid="lln-panel">
      <figcaption className="cl-question" data-testid="lln-question">
        <span className="cl-theorem">{t('LLN · law of large numbers', 'ЗБЧ · закон больших чисел')}</span>
        {t('Where does one mean go?', 'Куда идёт одно среднее?')}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="cl-svg" data-lit={lit != null || undefined}
        role="group" aria-label={t(`${summaries.length} running means against the number of observations k`, `${summaries.length} скользящих средних в зависимости от числа наблюдений k`)}>
        <defs><clipPath id={clip}><rect x={L} y={T} width={W - L - R} height={H - T - B} /></clipPath></defs>
        <g className="cl-axis" aria-hidden="true">
          {yTicks(y0, y1, sy)}
          {decades.map((k) => <text key={'x' + k} x={sx(k)} y={H - B + 15} textAnchor="middle">{num(k)}</text>)}
          <path d={`M${L},${T}V${H - B}H${W - R}`} />
          <SvgMathText className="cl-title" x={(L + W - R) / 2} y={H - 6} anchor="middle" text={t('observations $k$ (log scale)', 'наблюдений $k$ (лог. шкала)')} />
        </g>
        <g clipPath={`url(#${clip})`}>
          <path className="cl-band" d={band} data-approximation="true"><title>{t('Approximation: μ ± 2σ/√k', 'Приближение: μ ± 2σ/√k')}</title></path>
          <path className="cl-mu" d={`M${L},${sy(mu).toFixed(1)}H${W - R}`} aria-hidden="true" />
          {[n1, n2].filter((k, i, a) => k <= kMax && k > 1 && a.indexOf(k) === i).map((k) => (
            <g key={'n' + k} className="cl-n" aria-hidden="true">
              <line x1={sx(k)} x2={sx(k)} y1={T} y2={H - B} />
              <text x={sx(k) - 3} y={T + 10} textAnchor="end">{k === n1 ? 'n₁' : 'n₂'}</text>
            </g>
          ))}
          {lln.series.map((s, i) => (
            <g key={s.path} ref={(el) => { refs.current[i] = el; }} className="cl-path" data-lit={lit === i || undefined}
              tabIndex={i === tab ? 0 : -1} role="img" aria-label={pathLabel(summaries[i])}
              onPointerEnter={() => onLit(i)} onPointerLeave={() => onLit(null)}
              onFocus={() => { setRoving(i); onLit(i); }} onBlur={() => onLit(null)} onKeyDown={(e) => move(e, i)}>
              <path className="cl-path-hit" d={line(s.means, at)} />
              <path className="cl-path-line" d={line(s.means, at)} />
            </g>
          ))}
          {lit != null && lln.series[lit] && <path className="cl-path-lit" d={line(lln.series[lit].means, at)} aria-hidden="true" />}
        </g>
      </svg>
      <div className="cl-legend">
        <Key kind="path" text={t('running means $\\bar{x}_k$, one per path', 'скользящие средние $\\bar{x}_k$, по одному на траекторию')} />
        <Key kind="mu" text={`$\\mu = ${texDec(String(Number(mu.toFixed(3))))}$`} />
        <Key kind="band" approximation text={t('Approximation: band $\\mu \\pm 2\\sigma/\\sqrt{k}$', 'Приближение: полоса $\\mu \\pm 2\\sigma/\\sqrt{k}$')} />
      </div>
      <p className="cl-path-readout" role="status" aria-live="polite" data-testid="lln-path-readout" data-path={litSummary ? litSummary.label : undefined}>
        {litSummary
          ? pathLabel(litSummary) + t('. It is mean no. ' + litSummary.label + ' of both runs on the right.', `. Это среднее № ${litSummary.label} обоих прогонов справа.`)
          : t('Hover over a path or focus it with Tab (arrows move between paths) to read its final mean.', 'Наведите указатель на траекторию или выберите её клавишей Tab (стрелки — соседние траектории), чтобы прочитать её итоговое среднее.')}
      </p>
    </figure>
  );
}

/** CLT: the R means at n₁ and at n₂ as densities, each with its normal approximation N(μ, σ²/n). */
function CltPanel({ a, b, n1, n2, mu, sigma, support, shown, litPath }: {
  a: CltResult | null; b: CltResult | null; n1: number; n2: number; mu: number; sigma: number; support: [number, number];
  shown: number; litPath: number | null;
}) {
  const clip = useId();
  const sd1 = sigma / Math.sqrt(n1), sd2 = sigma / Math.sqrt(n2);
  const [lo, hi] = meansDomain(mu, [sd1, sd2], support);
  const binsFor = (sd: number) => Math.max(12, Math.min(90, Math.round((hi - lo) / (sd * 0.5))));
  const h1 = a ? meanHistogram(a.means, lo, hi, binsFor(sd1), shown) : null;
  const h2 = b ? meanHistogram(b.means, lo, hi, binsFor(sd2), shown) : null;
  const c1 = normalCurve(mu, sd1, lo, hi), c2 = normalCurve(mu, sd2, lo, hi);
  const top = Math.max(...c1.y, ...c2.y, ...(h1?.density ?? []), ...(h2?.density ?? [])) * 1.06;
  const sx: Scale = (x) => L + ((x - lo) / (hi - lo)) * (W - L - R);
  const sy: Scale = (y) => H - B - (y / top) * (H - T - B);
  const bars = (h: NonNullable<typeof h1>) => h.edges.map((e, i) => h.counts[i] ? (
    <rect key={i} x={sx(e) + 0.3} y={sy(h.density[i])} width={Math.max(0.5, sx(e + h.width) - sx(e) - 0.6)} height={sy(0) - sy(h.density[i])} />
  ) : null);
  const curve = (c: { x: number[]; y: number[] }) => c.x.map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(c.y[i]).toFixed(1)}`).join('');
  const approx1 = t(`Normal approximation $N(\\mu,\\,\\sigma^2/${n1})$`, `Нормальное приближение $N(\\mu,\\,\\sigma^2/${n1})$`);
  const approx2 = t(`Normal approximation $N(\\mu,\\,\\sigma^2/${n2})$`, `Нормальное приближение $N(\\mu,\\,\\sigma^2/${n2})$`);
  const marks = litPath != null ? [a?.means[litPath], b?.means[litPath]].filter((v): v is number => v != null && v >= lo && v <= hi) : [];
  return (
    <figure className="cl-panel cl-panel--clt" data-testid="clt-panel">
      <figcaption className="cl-question" data-testid="clt-question">
        <span className="cl-theorem">{t('CLT · central limit theorem', 'ЦПТ · центральная предельная теорема')}</span>
        {t('What shape do many means have?', 'Какую форму имеют многие средние?')}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="cl-svg" role="img"
        aria-label={t(`Histograms of ${shown} sample means at n = ${n1} and at n = ${n2}, each with its normal approximation`, `Гистограммы ${shown} выборочных средних при n = ${n1} и при n = ${n2}, каждая со своим нормальным приближением`)}>
        <defs><clipPath id={clip}><rect x={L} y={T} width={W - L - R} height={H - T - B} /></clipPath></defs>
        <g className="cl-axis" aria-hidden="true">
          {yTicks(0, top, sy)}
          {ticks(lo, hi, 5).map((v) => <text key={'x' + v} x={sx(v)} y={H - B + 15} textAnchor="middle">{num(v)}</text>)}
          <path d={`M${L},${T}V${H - B}H${W - R}`} />
          <SvgMathText className="cl-title" x={(L + W - R) / 2} y={H - 6} anchor="middle" text={t('sample mean $\\bar{x}$', 'выборочное среднее $\\bar{x}$')} />
        </g>
        <g clipPath={`url(#${clip})`}>
          {h1 && <g className="cl-hist cl-hist--n1">{bars(h1)}</g>}
          {h2 && <g className="cl-hist cl-hist--n2">{bars(h2)}</g>}
          <path className="cl-normal cl-normal--n1" d={curve(c1)} data-approximation="true"><title>{mathToPlain(approx1)}</title></path>
          <path className="cl-normal cl-normal--n2" d={curve(c2)} data-approximation="true"><title>{mathToPlain(approx2)}</title></path>
          <line className="cl-mu" x1={sx(mu)} x2={sx(mu)} y1={T} y2={H - B} aria-hidden="true" />
          {marks.map((v, i) => <path key={i} className="cl-mark" d={`M${sx(v).toFixed(1)},${H - B}l-4,-8h8z`} aria-hidden="true" />)}
        </g>
        {(!a || !b) && <text className="cl-wait" x={(L + W - R) / 2} y={T + 24} textAnchor="middle">{t('Computing the means…', 'Считаем средние…')}</text>}
      </svg>
      <div className="cl-legend">
        <Key kind="n1" text={t(`means at $n_1 = ${n1}$`, `средние при $n_1 = ${n1}$`)} />
        <Key kind="n2" text={t(`means at $n_2 = ${n2}$`, `средние при $n_2 = ${n2}$`)} />
        <Key kind="normal1" approximation text={approx1} />
        <Key kind="normal2" approximation text={approx2} />
      </div>
    </figure>
  );
}
