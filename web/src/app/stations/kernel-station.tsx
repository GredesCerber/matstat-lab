import { ReadoutAnnouncement } from '../readout-announcement';
import { CarriedInference } from './carried-inference';
import type { Descriptor } from './carried-sample.mjs';
import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Activity, Box, CircleHelp, ExternalLink, SlidersHorizontal } from 'lucide-react';
import { Panel, PanelHeading, Slider } from '../ui';
import { applies, isKernel, resolveParams, resolveTexts, type Kernel, type KernelParam, type KernelResult, type Series, type ChartAxes } from './kernel-contract';
import { AutoplayBar, AutoplayTools, useAutoplayKeys, usePlayback, useTicker } from './autoplay';
import { choicesOf, grownSize, growFrom, GROWTH, isAutoZero, ridgeOf, sizeParamOf, tickDelay, traceSummary, seedAtDraw, drawOfSeed, timelineAppend } from './autoplay-math.mjs';
import { createTickGuard } from './tick-guard.mjs';
const originSeed = (seed: number, draws: number) => (seed - draws) >>> 0;
import { useKernelRunner, type Job } from './kernel-runner';
import type { KernelStation as KernelStationInfo } from './catalog';
import { Chart } from './chart';
import { Surface3D } from './surface-3d';
import { MathText, Tex, mathToPlain } from '../math';
import { DecisionZones } from './decision-zones';
import { Beam } from './beam';
import { OutcomeFlight } from './outcome-flight';
import { OutcomeSpace } from './outcome-space';
import { Constructions } from './constructions';
import { Board } from './board';
import { EventSquare } from './event-square';
import { BayesTree } from './bayes-tree';
import { UrnDraw } from './urn-draw';
import { UrnTrialModel } from './urn-trial';
import { trialMark } from './urn-trial-math.mjs';
import { Tetrahedron } from './tetrahedron';
import { BayesOutcomeView } from './bayes-outcome';
import { SampleDraws } from './sample-draws';
import { PairedValues } from './paired-values';
import { TermsModel } from './terms-model';
import { SampleFitObservations } from './sample-fit-model';
import { ReplicateModel } from './replicate-model';
import { replicateSeries } from './replicate-model-math.mjs';
import { Phasor } from './phasor';
import { TrialsMachine } from './trials-machine';
import { BernoulliSeries } from './bernoulli-series';
import { MeetStrip } from './meet-strip';
import { TextField } from './text-field';
import { TheoryCompanion, type LiveReadout } from './theory-companion';
import { SnapshotStrip, type SnapView } from './snapshots';
import { decodeSnaps, encodeSnap, freeSlot, ghostSeries, sameAxes, sameSnap, SNAP_SLOTS, type Snap } from './snapshot-math.mjs';
import { kernelText, locale, plural, t, texDec, useLang } from '../i18n';
import { findScenario, restorePrediction, scenarioSettings } from './scenario-math.mjs';
import presetFiles from '../content/scenarios/distribution.json';
import presetRu from '../content/i18n/ru/scenarios/distribution.json';
import { JournalPanel } from './journal-panel';
import { KeysHelp, labKeys } from './keys-help';
import { stepOnScale } from './hotkeys-math.mjs';
import { runExportFile, runRecord } from './run-replay.mjs';
import { markStationOpened, reloadedAt } from './reload-resume.mjs';
import { parseRoute } from './route';
import type { NewRun } from '../../functional/research-data/journal.mjs';
import { download, journalChanged, journalErrorText, runJournal } from './run-journal';
import { buildSnapshot, createPreviewWriter } from './preview-snapshot.mjs';
import { savePreview } from './preview-store';

/** Every kernel spike that exists in the repository, loaded lazily: `spikes/<id>/kernel.mjs`. */
import { kernelAvailable, keyFor, sources } from './kernel-sources';
import { formatNumber } from '../number-format.mjs';

const fiveDigits = { maximumSignificantDigits: 5 } as const;
const format = (v: number) => formatNumber(v, locale(), fiveDigits).replace(/\u00a0/g, '\u2009');
const show = (v: number | string | null | undefined) =>
  v == null ? '—' : typeof v === 'number' ? (Number.isFinite(v) ? format(v) : String(v)) : v;

/** Axes in the current language: titles, tick names and the caption; the log flags pass through (#260). */
const localAxes = (k: (s: string | undefined) => string | undefined, a: ChartAxes): ChartAxes => ({
  ...a, x: k(a.x), y: k(a.y), ...(a.caption ? { caption: k(a.caption) } : {}), ...(a.xTicks ? { xTicks: a.xTicks.map((t) => ({ ...t, label: k(t.label) ?? t.label })) } : {}),
});
/** A kernel's output with every text in the current language (numbers stay numbers). */
function localizeResult(kernel: string, r: KernelResult): KernelResult {
  const k = <T extends string | undefined>(s: T) => kernelText(kernel, s) as T;
  const v = (x: number | string | null | undefined) => (typeof x === 'string' ? k(x) : x);
  return {
    readouts: r.readouts.map((x) => ({ ...x, label: k(x.label), convention: k(x.convention), unit: k(x.unit), observed: v(x.observed), theory: v(x.theory) })),
    series: r.series.map((s) => (s.label ? { ...s, label: k(s.label) } : s)),
    notes: r.notes.map((n) => k(n)),
    axes: r.axes && localAxes(k, r.axes),
    surface: r.surface && { ...r.surface, title: k(r.surface.title), sampleLabel: k(r.surface.sampleLabel), ...(r.surface.wall ? { wall: { ...r.surface.wall, label: k(r.surface.wall.label) } } : {}), ...(r.surface.overlayLabel ? { overlayLabel: k(r.surface.overlayLabel) } : {}), ...(r.surface.keyLabel ? { keyLabel: k(r.surface.keyLabel) } : {}), labels: { x: k(r.surface.labels.x), y: k(r.surface.labels.y), z: k(r.surface.labels.z) } },
    formula: r.formula?.map((line) => texDec(k(line))),
    decisions: r.decisions,
    beam: r.beam,
    domain: r.domain,
    outcomes: r.outcomes,
    space: r.space,
    constructions: r.constructions,
    board: r.board,
    square: r.square,
    tree: r.tree,
    urn: r.urn,
    urnTrial: r.urnTrial,
    tetrahedron: r.tetrahedron,
    bayesOutcome: r.bayesOutcome,
    terms: r.terms,
    sampleFit: r.sampleFit,
    phasor: r.phasor,
    machine: r.machine,
    bernoulliSeries: r.bernoulliSeries,
    sampleDraws: r.sampleDraws,
    pairedValues: r.pairedValues,
    replicate: r.replicate,
    meet: r.meet && {
      label: k(r.meet.label),
      ...(['exact', 'approx', 'sim'] as const).reduce((o, key) => (r.meet![key] ? { ...o, [key]: { ...r.meet![key]!, label: k(r.meet![key]!.label) } } : o), {}),
    },
    linked: r.linked && { ...r.linked, series: r.linked.series.map((s) => (s.label ? { ...s, label: k(s.label) } : s)), axes: r.linked.axes && localAxes(k, r.linked.axes) },
  };
}
/** Text with `$…$` formulas or emphasis is typeset; plain text is the string itself (what MathText would return, without an element). */
const mathy = (s: string | undefined) => (s !== undefined && /[$*]/.test(s) ? <MathText text={s} /> : s);
/** A readout cell: numbers formatted, text with `$…$` formulas typeset. */
const cell = (v: number | string | null | undefined) => mathy(show(v));

type Readout = KernelResult['readouts'][number];
const sameReadout = (a: Readout, b: Readout) =>
  a.key === b.key && a.label === b.label && a.convention === b.convention && a.unit === b.unit && a.observed === b.observed && a.theory === b.theory;
const sameList = (a: readonly unknown[], b: readonly unknown[]) => a === b || (a.length === b.length && a.every((x, i) => x === b[i]));

/** One readout row: a draw changes the numbers of a row, rarely its label, so a row with the same content is not rebuilt. */
const ReadoutRow = memo(function ReadoutRow({ r, trackKey, onTrack }: { r: Readout; trackKey: string | null; onTrack: (key: string) => void }) {
  useLang(); // numbers and the track label are formatted in the current language: re-render on a switch
  return (
    <tr role="row" data-alone={r.theory == null || undefined} data-tracked={r.key === trackKey || undefined}>
      <th scope="row" role="rowheader">{mathy(r.label)}{r.convention && <small>{mathy(r.convention)}</small>}</th>
      <td role="cell">{cell(r.observed)}{r.unit && r.observed != null ? ` ${r.unit}` : ''}</td>
      <td role="cell">{cell(r.theory)}{r.unit && r.theory != null ? ` ${r.unit}` : ''}</td>
      <td role="cell" className="readout-track">
        {numeric(r.observed) && (
          <button type="button" aria-pressed={r.key === trackKey} aria-label={t(`Follow ${mathToPlain(r.label)} across draws`, `Следить за величиной ${mathToPlain(r.label)} по прогонам`)}
            title={t('Follow this quantity across draws', 'Следить за этой величиной по прогонам')} onClick={() => onTrack(r.key)}><Activity size={13} aria-hidden /></button>
        )}
      </td>
    </tr>
  );
}, (a, b) => a.trackKey === b.trackKey && a.onTrack === b.onTrack && sameReadout(a.r, b.r));

/** The notes under a view: the same few paragraphs on every draw. */
const NotesBlock = memo(function NotesBlock({ notes }: { notes: string[] }) {
  useLang(); // the heading is translated: re-render on a switch
  return (
    <div className="station-notes">
      <PanelHeading icon={<CircleHelp size={16} aria-hidden />} title={t('Reading the view', 'Как читать результат')} />
      {notes.map((n, i) => <p key={i}><MathText text={n} /></p>)}
    </div>
  );
}, (a, b) => sameList(a.notes, b.notes));

/** The model controls: they change with the parameters, not with each draw. */
const ParameterControls = memo(function ParameterControls({ labelled, params, setParams, declaredTexts, texts, setTexts, kernel, station, instrument, seedField }: {
  labelled: KernelParam[]; params: Record<string, number>; setParams: (p: Record<string, number>) => void;
  declaredTexts: NonNullable<NonNullable<Kernel['stations']>[string]['texts']>; texts: Record<string, string>;
  setTexts: (f: (x: Record<string, string>) => Record<string, string>) => void; kernel: Kernel; station: KernelStationInfo; instrument: boolean; seedField: ReactNode;
}) {
  return (
    <div className="parameter-body">
      {labelled.filter((p) => applies(p.when, params)).map((p) => {
        const choice = choicesOf(p);
        return choice ? (
          <Choice key={p.key} id={`p-${p.key}`} title={choice.title} options={choice.options} value={params[p.key]}
            onChange={(v) => setParams({ ...params, [p.key]: v })} />
        ) : (
          <Slider key={p.key} id={`p-${p.key}`} label={p.label} value={params[p.key]} display={isAutoZero(p, params[p.key]) ? t('auto', 'авто') : show(params[p.key])}
            min={p.min} max={p.max} step={p.step} onChange={(v) => setParams({ ...params, [p.key]: v })} />
        );
      })}
      {declaredTexts.filter((p) => applies(p.when, params)).map((p) => (
        <TextField key={p.key} id={`p-${p.key}`} label={kernelText(station.kernel, p.label)} value={texts[p.key]} presets={p.presets} hint={p.hint && kernelText(station.kernel, p.hint)}
          check={(v) => kernel.checkText?.(station.id, p.key, v) ?? null} translate={(s) => kernelText(station.kernel, s)}
          onChange={(v) => setTexts((x) => ({ ...x, [p.key]: v }))} />
      ))}
      {!instrument && seedField}
      <p className="parameter-hint">{t('Every change runs at once. Type exact values in the boxes: 0,5 · 1/3 · π/4. A value outside the slider range is kept at its limit, and the box says so.', 'Любое изменение применяется сразу. Точные значения вводятся в полях: 0,5 · 1/3 · π/4. Значение вне диапазона ползунка ограничивается его пределом, и поле сообщает об этом.')}</p>
    </div>
  );
});

type Load = { state: 'loading' } | { state: 'missing' } | { state: 'error'; message: string } | { state: 'ready'; kernel: Kernel };

function useKernel(id: string): Load {
  const [load, setLoad] = useState<Load>(() => (kernelAvailable(id) ? { state: 'loading' } : { state: 'missing' }));
  useEffect(() => {
    const importer = sources[keyFor(id)];
    if (!importer) return setLoad({ state: 'missing' });
    let live = true;
    importer()
      .then((mod) => {
        if (!live) return;
        const kernel = (mod as { default?: unknown }).default ?? mod;
        setLoad(isKernel(kernel) ? { state: 'ready', kernel } : { state: 'error', message: 'The module does not export meta and run().' });
      })
      .catch((e: unknown) => live && setLoad({ state: 'error', message: String(e) }));
    return () => {
      live = false;
    };
  }, [id]);
  return load;
}

export function KernelStation({
  station,
  seed,
  params,
  texts = NO_TEXTS,
  snaps = NO_SNAPS,
  scenario = null, prediction = null,
  onState, carried, onCarry,
}: {
  station: KernelStationInfo;
  carried: Descriptor | null;
  onCarry: (d: Descriptor) => void;
  seed: number;
  params: Record<string, number>;
  texts?: Record<string, string>;
  snaps?: string[];
  scenario?: string | null;
  prediction?: string | null;
  onState: (seed: number, params: Record<string, number>, texts: Record<string, string>, snaps: string[], preset: PresetRoute) => void;
}) {
  const load = useKernel(station.kernel);
  if (load.state === 'missing') return <PendingStation station={station} />;
  if (load.state === 'loading') return <p className="station-status" role="status">{t(`Loading the ${station.name} kernel…`, `Загрузка ядра станции «${station.name}»…`)}</p>;
  if (load.state === 'error') return <p className="station-status" role="alert">{t('The kernel failed to load: ', 'Ядро не загрузилось: ')}{load.message}</p>;
  return <ReadyStation station={station} kernel={load.kernel} seed={seed} params={params} texts={texts} snaps={snaps} scenario={scenario} prediction={prediction} onState={onState} carried={carried} onCarry={onCarry} />;
}

/** Parameters as a stable string, to tell a new experiment from a new draw of the same one. */
const NO_TEXTS: Record<string, string> = {};
const NO_SNAPS: string[] = [];
/** The run a snapshot stands for (slot and visibility aside): its parameters, texts and seed. */
const runKey = (s: Snap) => encodeSnap({ ...s, slot: 'A', hidden: false });
const keyOf = (declared: KernelParam[], p: Record<string, number>, texts: Record<string, string> = NO_TEXTS) =>
  [...declared.map((d) => `${d.key}=${p[d.key]}`), ...Object.entries(texts).map(([k, v]) => `${k}=${v}`)].join('&');
const numeric = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const TRACE = 60, RIDGE = 18;

/** Preset scenarios (#265): the lab's list. The contract holds the English texts; the Russian ones sit beside them. */
type Preset = {
  id: string; title?: string; question: string; lab: string; params: Record<string, number>; n: number | null; R: number | null; seed: number;
  prediction?: { question: string; answers: string[] }; after?: string;
};
type PresetText = { title?: string; question: string; after?: string; prediction?: { question: string; answers: string[] } };
const PRESETS: Record<string, Preset[]> = { distribution: presetFiles as unknown as Preset[] };
const PRESET_RU = presetRu as unknown as Record<string, PresetText>;
/** The scenario in the current language (numbers, parameters and seed are the contract's in both). */
const localPreset = (s: Preset, english: boolean): Preset => {
  const r = english ? undefined : PRESET_RU[s.id];
  return r ? { ...s, title: r.title, question: r.question, after: r.after, prediction: r.prediction } : s;
};
/** The prediction step: `open` holds the run back until the student answers or skips (#265). */
type PredictionState = { state: 'open' } | { state: 'answered'; index: number } | { state: 'skipped' };
/** The scenario and its answer as the address keeps them (`scenario=`, `prediction=`). */
type PresetRoute = { scenario: string | null; prediction: string | null };
const presetFor = (stationId: string, id: string | null): Preset | null => findScenario(PRESETS[stationId] ?? [], id);

/** The prediction step (#265): one answer, or skip; the run waits for it. */
function PredictionForm({ question, answers, onRun, onSkip }: { question: string; answers: string[]; onRun: (index: number) => void; onSkip: () => void }) {
  const [choice, setChoice] = useState<number | null>(null);
  return (
    <form className="scenario-prediction" onSubmit={(e) => { e.preventDefault(); if (choice != null) onRun(choice); }}>
      <fieldset>
        <legend>{question}</legend>
        {answers.map((a, i) => (
          <label key={i}><input type="radio" name="scenario-prediction" value={i} checked={choice === i} onChange={() => setChoice(i)} /> <span>{a}</span></label>
        ))}
      </fieldset>
      <div className="scenario-actions">
        <button type="submit" disabled={choice == null}>{t('Run', 'Запустить')}</button>
        <button type="button" onClick={onSkip}>{t('Skip the prediction', 'Пропустить прогноз')}</button>
      </div>
    </form>
  );
}

type Draw = { draw: number; seed: number; result: KernelResult };

function ReadyStation({ station, kernel, seed: seedProp, params: paramsProp, texts: textsProp, snaps: snapsProp, scenario: scenarioProp, prediction: predictionProp, onState, carried, onCarry }: {
  carried: Descriptor | null; onCarry: (d: Descriptor) => void;
  station: KernelStationInfo; kernel: Kernel; seed: number; params: Record<string, number>; texts: Record<string, string>; snaps: string[];
  scenario: string | null; prediction: string | null;
  onState: (seed: number, params: Record<string, number>, texts: Record<string, string>, snaps: string[], preset: PresetRoute) => void;
}) {
  const lang = useLang();
  const declared = kernel.stations?.[station.id]?.params ?? kernel.meta.params;
  /** Parameter labels in the current language, for display only (keys and ranges are the kernel's). */
  const labelled = useMemo(() => declared.map((p) => ({ ...p, label: kernelText(station.kernel, p.label) })), [declared, station.kernel, lang]);
  const resolved = useMemo(() => resolveParams(declared, paramsProp), [declared, paramsProp]);
  const [params, setParams] = useState(resolved);
  /** The size that grows live: only among the parameters the current view uses (#85: the field grows N, not a hidden R). */
  const size = useMemo(() => sizeParamOf(declared.filter((p) => applies(p.when, params))), [declared, params]);
  const [seed, setSeed] = useState(seedProp);
  // A link opened from outside (a lecture step, the address bar) replaces the experiment.
  useEffect(() => setParams(resolved), [resolved]);
  useEffect(() => setSeed(seedProp), [seedProp]);
  // Typed text parameters (#90): only a text the kernel accepts reaches `texts`; the field keeps the draft.
  const declaredTexts = useMemo(() => kernel.stations?.[station.id]?.texts ?? [], [kernel, station.id]);
  const resolvedTexts = useMemo(() => resolveTexts(kernel, station.id, declaredTexts, textsProp), [kernel, station.id, declaredTexts, textsProp]);
  const [texts, setTexts] = useState(resolvedTexts);
  useEffect(() => setTexts(resolvedTexts), [resolvedTexts]);
  // Snapshots (#114): parameters and seed only; their results are replayed, so the address holds them all.
  const resolvedSnaps = useMemo(() => decodeSnaps(snapsProp).map((s) => ({
    ...s, params: resolveParams(declared, s.params), texts: resolveTexts(kernel, station.id, declaredTexts, s.texts),
  })), [snapsProp, declared, kernel, station.id, declaredTexts]);
  const [snaps, setSnaps] = useState<Snap[]>(resolvedSnaps);
  useEffect(() => setSnaps(resolvedSnaps), [resolvedSnaps]);
  const [ghostRuns, setGhostRuns] = useState<Record<string, KernelResult | { error: string }>>({});
  useEffect(() => {
    const missing = snaps.filter((s) => !(runKey(s) in ghostRuns));
    if (!missing.length) return;
    const timer = window.setTimeout(() => {
      const add: Record<string, KernelResult | { error: string }> = {};
      for (const s of missing) {
        try {
          const r = kernel.run({ ...s.params, ...s.texts }, { seed: s.seed, station: station.id }) as KernelResult;
          add[runKey(s)] = r && Array.isArray(r.series) ? r : { error: 'no series' };
        } catch (e) {
          add[runKey(s)] = { error: String(e) };
        }
      }
      setGhostRuns((g) => ({ ...g, ...add }));
    }, 80);
    return () => clearTimeout(timer);
  }, [snaps, ghostRuns, kernel, station.id]);
  // A reload reopens the station that was on screen stopped on the run its address holds (#231): the same last result,
  // not a fresh sample growing under autoplay. Read once, on the first render; later stations play as usual.
  const [reloaded] = useState(() => reloadedAt(station.id, (hash) => parseRoute(hash).station));
  useEffect(() => markStationOpened(), []);
  const playback = usePlayback(reloaded);
  const { playing, setPlaying, speed } = playback;
  // Growth: a fresh experiment starts small and grows to the chosen size, frame by frame.
  const [grow, setGrow] = useState(() => (playing && size ? growFrom(size, params[size.key], 0) : GROWTH.length));
  const growing = Boolean(size) && grow < GROWTH.length;
  const [draws, setDraws] = useState(0);
  /** The time machine (#113): draw d of this experiment is seed origin + d − 1; `reach` is the furthest draw seen. */
  const origin = originSeed(seed, draws);
  const [reach, setReach] = useState(1);
  // Set while rendering, not in an effect: an effect would commit the whole station a second time for each draw.
  const reachNow = draws === 0 ? 1 : Math.max(reach, draws + 1);
  if (reachNow !== reach) setReach(reachNow);

  // Preset scenarios (#265): a pick sets the parameters, n, R and seed; the kernel does not run until the prediction
  // is answered or skipped. The scenario and its answer are kept in the address, so a reload restores them.
  const presets = PRESETS[station.id];
  const english = lang === 'en';
  const [preset, setPreset] = useState<Preset | null>(() => presetFor(station.id, scenarioProp));
  const [prediction, setPrediction] = useState<PredictionState | null>(() => restorePrediction(presetFor(station.id, scenarioProp), predictionProp));
  // A link opened from outside (or a back step) sets the scenario and its answer, as it sets the parameters.
  useEffect(() => {
    const s = presetFor(station.id, scenarioProp);
    setPreset(s);
    setPrediction(restorePrediction(s, predictionProp));
  }, [station.id, scenarioProp, predictionProp]);
  const pickPreset = (s: Preset) => {
    const { params: p, seed: sd } = scenarioSettings(s);
    cancelTick();
    setPreset(s);
    setParams(resolveParams(declared, p));
    setTexts({});
    setSeed(sd);
    setDraws(0);
    setGrow(GROWTH.length);
    setPlaying(false);
    setPrediction(s.prediction ? { state: 'open' } : null);
  };
  // The preset's review describes its run: once a parameter is edited by hand, that run is no longer shown, so the
  // scenario and its answer are dropped (#265). Autoplay draws change the seed only and keep the scenario.
  const presetSettings = preset ? scenarioSettings(preset).params : null;
  const matchesPreset = !presetSettings || Object.entries(presetSettings).every(([k, v]) => params[k] === v);
  useEffect(() => {
    if (matchesPreset) return;
    setPreset(null);
    setPrediction(null);
  }, [matchesPreset]);
  /** The prediction holds the run back: no kernel job and no autoplay tick until the student answers or skips. */
  const holding = prediction?.state === 'open';
  const shownPreset = preset && localPreset(preset, english);

  /**
   * The experiment the last autoplay tick asked for: its result is drawn in slices that yield to the frames (#579).
   * Generation of the autoplay tick: a tick is applied only while the generation it was made in is still current.
   * Every person-driven change (a step, a jump, a restart, a pause, a parameter) calls `cancelTick`, which also forgets
   * the tick job, so a pending tick transition neither commits an extra draw nor makes the person's own draw soft.
   */
  const guard = useRef(createTickGuard()).current;
  const cancelTick = guard.cancel;
  // Pausing (any control) or editing a parameter supersedes a tick that is still pending.
  useEffect(() => { if (!playing) cancelTick(); }, [playing, cancelTick]);
  useEffect(() => { cancelTick(); }, [params, texts, cancelTick]);
  const job = useMemo<Job | null>(() => {
    if (holding) return null;
    const p = growing && size ? { ...params, [size.key]: grownSize(size, params[size.key], grow) } : params;
    const t = guard.job;
    return { params: p, seed, tag: growing ? 'grow' : 'draw', texts, soft: t != null && t.seed === seed && t.grow === grow && t.params === params && t.texts === texts };
  }, [params, seed, grow, growing, size, texts, holding]);
  const { outcome, done } = useKernelRunner(station.kernel, station.id, kernel, job);

  const result = useMemo<KernelResult | { error: string } | null>(() => {
    if (!outcome) return null;
    if (!outcome.ok) return { error: outcome.error };
    const out = outcome.result as Partial<KernelResult> | null;
    if (!out || !Array.isArray(out.readouts) || !Array.isArray(out.series)) return { error: t('The kernel returned no readouts or series.', 'Ядро не вернуло ни показаний, ни графиков.') };
    return { readouts: out.readouts, series: out.series, notes: Array.isArray(out.notes) ? out.notes : [], axes: out.axes, surface: out.surface,
      formula: Array.isArray(out.formula) ? out.formula.filter((l) => typeof l === 'string') : undefined, decisions: out.decisions, beam: out.beam,
      domain: out.domain, linked: out.linked && Array.isArray(out.linked.series) ? out.linked : undefined, outcomes: out.outcomes, space: out.space, constructions: out.constructions, board: out.board, square: out.square, tree: out.tree, urn: out.urn, urnTrial: out.urnTrial, tetrahedron: out.tetrahedron, phasor: out.phasor, machine: out.machine, meet: out.meet, bernoulliSeries: out.bernoulliSeries, bayesOutcome: out.bayesOutcome, sampleDraws: out.sampleDraws, pairedValues: out.pairedValues, terms: out.terms, sampleFit: out.sampleFit, replicate: out.replicate };
  }, [outcome]);
  /** What is on screen: the same result with its texts in the current language. */
  const view = useMemo(() => (result && !('error' in result) ? localizeResult(station.kernel, result) : result), [result, station.kernel, lang]);
  const failed = Boolean(result && 'error' in result);

  // The URL always reproduces what is on screen (replaceState: no history entry per draw).
  const sync = useRef(onState);
  sync.current = onState;
  const scenarioId = preset?.id ?? null;
  const answerKey = prediction?.state === 'answered' ? String(prediction.index) : prediction?.state === 'skipped' ? 'skip' : null;
  useEffect(() => {
    const t = window.setTimeout(() => sync.current(seed, params, texts, snaps.map(encodeSnap), { scenario: scenarioId, prediction: answerKey }), playing ? 900 : 250);
    return () => clearTimeout(t);
  }, [seed, params, texts, snaps, playing, scenarioId, answerKey]);

  const advance = useCallback(() => {
    const next = growing && size ? { seed, grow: growFrom(size, params[size.key], grow + 1) } : { seed: (seed + 1) >>> 0, grow };
    const gen = guard.begin({ ...next, params, texts });
    const live = () => guard.live(gen);
    // The updaters run when React renders the transition, possibly after the person acted: a superseded tick is a no-op.
    startTransition(() => {
      setGrow((g) => (live() ? next.grow : g));
      if (next.seed !== seed) {
        setSeed((s) => (live() ? next.seed : s));
        setDraws((d) => (live() ? d + 1 : d));
      }
    });
  }, [growing, size, params, texts, seed, grow]);
  const step = useCallback(() => {
    if (holding) return;
    cancelTick();
    setPlaying(false);
    setGrow(GROWTH.length);
    setSeed((s) => (s + 1) >>> 0);
    setDraws((d) => d + 1);
  }, [setPlaying, holding, cancelTick]);
  const restart = useCallback(() => {
    if (holding) return;
    cancelTick();
    setSeed((s) => (s + 1) >>> 0);
    setDraws(0);
    setGrow(size ? growFrom(size, params[size.key], 0) : GROWTH.length);
    setPlaying(true);
  }, [size, params, setPlaying, holding, cancelTick]);
  /** Jump to draw d of this experiment: the same seed a fresh run would use there, already grown. */
  const goTo = useCallback((d: number) => {
    if (holding) return;
    const target = Math.max(1, Math.floor(d));
    cancelTick();
    setPlaying(false);
    setGrow(GROWTH.length);
    setSeed(seedAtDraw(origin, target));
    setDraws(target - 1);
  }, [origin, setPlaying, holding, cancelTick]);
  // Projector keys (#271): R starts over, ↑ ↓ move the size one step on its 1-2-5 scale, B compares, ? lists the keys.
  const [keysOpen, setKeysOpen] = useState(false);
  const labRoot = useRef<HTMLDivElement>(null);
  useAutoplayKeys(() => { cancelTick(); setPlaying((p) => !p); }, step, (d) => { if (!playing) goTo(draws + 1 + d); }, () => takeSnap.current(), {
    root: labRoot,
    onReset: restart,
    onSize: (d) => {
      if (!size || holding) return false;
      const next = stepOnScale(size, params[size.key], d);
      if (next !== params[size.key]) {
        cancelTick();
        setParams({ ...params, [size.key]: next });
      }
      return true;
    },
    onCompare: () => openCompare.current(),
    onHelp: () => setKeysOpen(true),
  });
  useTicker(playing && done && !failed && !holding, tickDelay(speed, outcome?.ms ?? 0, growing), job, advance);

  // History of draws of this exact experiment: the trace of one readout and the 3D ridge.
  const expKey = keyOf(declared, params, texts);
  const lastExp = useRef(expKey);
  useEffect(() => {
    if (lastExp.current !== expKey) setDraws(0);
    lastExp.current = expKey;
  }, [expKey]);
  const [history, setHistory] = useState<{ key: string; draws: Draw[] }>({ key: expKey, draws: [] });
  const originRef = useRef(origin);
  originRef.current = origin;
  useEffect(() => {
    if (!outcome?.ok || !result || 'error' in result || outcome.job.tag === 'grow') return;
    const k = keyOf(declared, outcome.job.params, outcome.job.texts);
    const record = (fn: () => void) => (outcome.job.soft ? startTransition(fn) : fn());
    record(() => setHistory((h) => {
      const base = h.key === k ? h.draws : [];
      if (base.at(-1)?.seed === outcome.job.seed) return h.key === k ? h : { key: k, draws: base };
      // Draw numbers follow the seed, so stepping back drops the draws after it and the trace matches a fresh run.
      const at = drawOfSeed(originRef.current, outcome.job.seed);
      return { key: k, draws: timelineAppend(base, { draw: at, seed: outcome.job.seed, result }, originRef.current, TRACE) };
    }));
  }, [outcome, result, declared]);
  const past = history.key === expKey ? history.draws : [];

  const [tracked, setTracked] = useState<string | null>(null);
  /** A line of the live formula lit by the picture (#124: hovering a circle lights its method's formula). */
  const [lineFocus, setLineFocus] = useState<number | null>(null);
  /** A chart series lit from the exact / approximate / simulated strip (#128). */
  const [seriesFocus, setSeriesFocus] = useState<string | null>(null);
  const [ridgeOn, setRidgeOn] = useState(false);
  const shown = result && !('error' in result) ? result : null;
  const trackable = shown?.readouts.filter((r) => numeric(r.observed)) ?? [];
  const trackKey = tracked && trackable.some((r) => r.key === tracked) ? tracked
    : (trackable.find((r) => numeric(r.theory)) ?? trackable[0])?.key ?? null;

  // ---- the home preview (#290): the completed run on screen becomes this station's card snapshot. The writer keeps only
  // the latest run, builds its snapshot when it writes (at most once every few seconds while autoplay draws), and writes
  // what is pending when the station closes or the page hides; a growing frame or a held run is never offered.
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
    if (holding || !outcome?.ok || outcome.job.tag === 'grow' || !result || 'error' in result) return;
    const { job } = outcome;
    previewWriter.offer(() => buildSnapshot({
      station: station.id, kernel: station.kernel, version: kernel.meta.version, seed: job.seed, params: job.params, texts: job.texts,
      declared, result, provenance: 'run',
    }));
  }, [outcome, result, holding, previewWriter, station.id, station.kernel, kernel, declared]);

  // ---- the run journal (#268, #269): save the run on screen with its prediction; the panel lists, exports and imports
  const [journal, setJournal] = useState<null | { compare: boolean; current: NewRun | null }>(null);
  /** What the last save did, kept as facts and worded at render, so a language switch rewords it. */
  const [journalNote, setJournalNote] = useState<{ kind: 'saved'; seed: number } | { kind: 'error'; error: unknown } | null>(null);
  const journalNoteText = (n: NonNullable<typeof journalNote>) =>
    n.kind === 'saved' ? t(`Saved to the journal: seed ${n.seed}.`, `Сохранено в журнал: зерно ${n.seed}.`) : journalErrorText(n.error);
  const canSave = Boolean(!holding && outcome?.ok && outcome.job.tag !== 'grow' && result && !('error' in result));
  /** The run on screen as the journal keeps it, or null while it is held, growing or failed. */
  const currentRun = (): NewRun | null => {
    if (!canSave || !outcome?.ok || !result || 'error' in result) return null;
    const answer = preset?.prediction && prediction && prediction.state !== 'open'
      ? { scenario: preset.id, answer: prediction.state === 'answered' ? prediction.index : 'skip' as const, question: preset.prediction.question,
          ...(prediction.state === 'answered' ? { choice: preset.prediction.answers[prediction.index] } : {}) }
      : null;
    return runRecord(kernel, station.id, outcome.job, result, { prediction: answer });
  };
  const openCompare = useRef(() => {});
  openCompare.current = () => setJournal({ compare: true, current: currentRun() });
  const saveRun = () => {
    const run = currentRun();
    if (!run) return;
    try {
      const saved = runJournal().save(run);
      setJournalNote({ kind: 'saved', seed: saved.seed });
      journalChanged();
    } catch (e) {
      setJournalNote({ kind: 'error', error: e });
    }
  };
  /** The run on screen as a run file (#231), without saving it to the journal first: the same JSON the journal exports. */
  const exportRun = () => {
    const run = currentRun();
    if (!run) return;
    const file = runExportFile(run);
    download(file.name, file.json, 'application/json');
  };

  // ---- snapshots (#114)
  const canTake = Boolean(outcome?.ok && result && !('error' in result));
  const takeSnap = useRef(() => {});
  takeSnap.current = () => {
    if (!outcome?.ok || !result || 'error' in result) return;
    const slot = freeSlot(snaps);
    if (!slot) return;
    const snap: Snap = { slot, seed: outcome.job.seed, params: { ...outcome.job.params }, texts: { ...(outcome.job.texts ?? {}) }, hidden: false };
    if (snaps.some((x) => sameSnap(x, snap))) return;
    setGhostRuns((g) => ({ ...g, [runKey(snap)]: result }));
    setSnaps([...snaps, snap].sort((a, b) => SNAP_SLOTS.indexOf(a.slot) - SNAP_SLOTS.indexOf(b.slot)));
  };
  const restoreSnap = (slot: string) => {
    const s = snaps.find((x) => x.slot === slot);
    if (!s) return;
    cancelTick();
    setPlaying(false);
    setGrow(GROWTH.length);
    setParams(s.params);
    setTexts(s.texts);
    setSeed(s.seed);
    setDraws(0);
  };
  /** What a snapshot differs in from the live experiment, in the legend's words: `$n$ = 10 · seed 7`. */
  const describe = (s: Snap) => {
    const parts = labelled.filter((p) => applies(p.when, s.params) && s.params[p.key] !== params[p.key]).map((p) => {
      const choice = choicesOf(p);
      if (choice) return `${choice.title}: ${choice.options.find((o) => o.value === s.params[p.key])?.label ?? show(s.params[p.key])}`;
      const sym = /\$([^$]+)\$[^$]*$/.exec(p.label);
      return `${sym ? `$${sym[1]}$` : mathToPlain(p.label).replace(/\s*\(.*\)$/, '')} = ${show(s.params[p.key])}`;
    });
    for (const [k, v] of Object.entries(s.texts)) if (v !== texts[k]) parts.push(v);
    return [...parts, t(`seed ${s.seed}`, `зерно ${s.seed}`)].join(' · ');
  };
  const snapViews: SnapView[] = snaps.map((s) => {
    const r = ghostRuns[runKey(s)];
    const failed = Boolean(r && 'error' in r);
    return { ...s, desc: describe(s), failed, elsewhere: Boolean(r && !('error' in r) && result && !('error' in result) && !sameAxes(r.axes, result.axes)) };
  });
  const ghostKey = snapViews.map((s) => `${s.slot}${s.hidden ? 0 : 1}${s.elsewhere ? 0 : 1}|${s.desc}|${runKey(s) in ghostRuns}`).join('/');
  const ghosts = useMemo(() => snapViews.flatMap((s) => {
    const r = ghostRuns[runKey(s)];
    if (s.hidden || s.elsewhere || !r || 'error' in r) return [];
    return ghostSeries(r, s.slot, `${s.slot} · ${s.desc}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [ghostKey]);
  // #551: the bar of the urn trial on show, drawn again in ink over the exact law.
  const urnMark = useMemo(() => (view && !('error' in view) && view.urnTrial ? trialMark(view.urnTrial, view.series, t('this trial', 'этот опыт')) : null), [view, lang]);
  // #559: the replicate model's marks (both estimates of one replicate, the traced intervals) join the kernel's series.
  const liveSeries = useMemo(() => (view && !('error' in view) ? (view.replicate ? [...view.series, ...replicateSeries(view.replicate, view.series, {
    varN: t('this replicate, divisor $n$', 'этот повтор, делитель $n$'), varN1: t('this replicate, divisor $n - 1$', 'этот повтор, делитель $n - 1$'),
    trace: t('ends of the traced intervals', 'концы прослеженных интервалов'), coverage: t('coverage of the traced method', 'покрытие прослеженного метода') })] : view.series) : null), [view]);
  const chartSeries = useMemo(() => [...(liveSeries && ghosts.length ? [...ghosts, ...liveSeries] : liveSeries ?? []), ...(urnMark ? [urnMark] : [])], [liveSeries, ghosts, urnMark]);

  const sizeName = size ? mathToPlain(kernelText(station.kernel, size.label)).replace(/\s*\(.*\)$/, '') : '';
  const status = holding ? t('Waiting for the prediction', 'Ждём прогноз')
    : failed ? t('Stopped: the kernel rejected these parameters', 'Остановлено: ядро отклонило эти параметры')
    : growing && size && job ? t(`Growing the sample · ${sizeName} ${fmtInt(job.params[size.key])} of ${fmtInt(params[size.key])}`, `Выборка растёт · ${sizeName} ${fmtInt(job.params[size.key])} из ${fmtInt(params[size.key])}`)
    : t(`${playing ? 'Live' : 'Stopped'} · draw ${draws + 1} · seed ${seed}`, `${playing ? 'Идёт' : 'Остановлено'} · прогон ${draws + 1} · зерно ${seed}`);

  // every kernel station uses the instrument layout: results first, model controls in the rail, tools folded
  const instrument = true;
  const wide = useMedia(WIDE);
  const phone = useMedia(PHONE);
  const [parametersHome] = useState(newParametersHome);
  const onView = view && !('error' in view) ? view : null;
  const drawFirst = Boolean(onView?.urn || onView?.tree?.observe?.seq.length);
  // the density and the distribution function side by side (see scene.css): narrower drawings keep their labels legible
  const paired = instrument && wide && !!onView?.linked;
  const seedField = <SeedField seed={seed} onSeed={(v) => { cancelTick(); setSeed(v); setDraws(0); }} />;
  const timeline = { draw: draws + 1, reach, onDraw: goTo };
  const snapshotStrip = (
    <SnapshotStrip snaps={snapViews} canTake={canTake} full={!freeSlot(snaps)} onTake={() => takeSnap.current()}
      onToggle={(slot) => setSnaps((list) => list.map((x) => (x.slot === slot ? { ...x, hidden: !x.hidden } : x)))}
      onRestore={restoreSnap} onRemove={(slot) => setSnaps((list) => list.filter((x) => x.slot !== slot))} />
  );
  const journalTools = (
    <div className="journal-tools" role="group" aria-label={t('Run journal', 'Журнал прогонов')}>
      <button type="button" onClick={saveRun} disabled={!canSave}>{t('Save to journal', 'Сохранить в журнал')}</button>
      <button type="button" onClick={exportRun} disabled={!canSave}>{t('Export this run (JSON)', 'Экспорт прогона (JSON)')}</button>
      <button type="button" onClick={() => setJournal({ compare: false, current: null })}>{t('Open the journal', 'Открыть журнал')}</button>
      <button type="button" onClick={() => openCompare.current()} aria-keyshortcuts="B">{t('Compare with the last saved run', 'Сравнить с последним сохранённым')} <kbd aria-hidden>B</kbd></button>
      <button type="button" onClick={() => setKeysOpen(true)} aria-keyshortcuts="Shift+?" aria-label={t('Keyboard keys', 'Клавиши')}>{t('Keys', 'Клавиши')} <kbd aria-hidden>?</kbd></button>
      {journalNote && <p role={journalNote.kind === 'error' ? 'alert' : 'status'}>{journalNoteText(journalNote)}</p>}
    </div>
  );
    const formula = onView?.formula && onView.formula.length > 0 && (
    <div className="live-formula" aria-label={t('Live formula', 'Живая формула')} role="group" tabIndex={0}>
      {onView.formula.map((line, i) => <div key={i} className="live-formula-line" data-on={lineFocus === i || undefined}><Tex tex={line} display /></div>)}
    </div>
  );
  // The theory beside the live experiment (#292): read from the job that produced the result on screen.
  const companion = onView && outcome?.ok && (
    <TheoryCompanion station={station.id} params={outcome.job.params} seed={outcome.job.seed} draw={drawOfSeed(originRef.current, outcome.job.seed)} liveFormula={!!formula}
      live={onView.readouts.filter((r) => r.observed != null).map((r): LiveReadout => ({
        key: r.key, label: r.label, observed: `${show(r.observed)}${r.unit ? ` ${r.unit}` : ''}`,
        theory: r.theory != null ? `${show(r.theory)}${r.unit ? ` ${r.unit}` : ''}` : undefined,
      }))} />
  );
  const notes = onView && onView.notes.length > 0 && <NotesBlock notes={onView.notes} />;
  const presetCard = shownPreset && (
    <div className="scenario-card" data-testid="scenario-card">
      {shownPreset.title && <p className="scenario-title"><b>{shownPreset.title}</b></p>}
      <p className="scenario-question">{shownPreset.question}</p>
    </div>
  );
  const predictionForm = preset && shownPreset?.prediction && prediction?.state === 'open' && (
    <PredictionForm key={preset.id} question={shownPreset.prediction.question} answers={shownPreset.prediction.answers}
      onRun={(index) => setPrediction({ state: 'answered', index })} onSkip={() => setPrediction({ state: 'skipped' })} />
  );
  const predictionReview = shownPreset && prediction && prediction.state !== 'open' && (
    <section className="scenario-review" aria-label={t('Prediction and result', 'Прогноз и результат')}>
      {prediction.state === 'answered'
        ? <p><b>{t('Your prediction', 'Ваш прогноз')}</b>: {shownPreset.prediction?.answers[prediction.index]}</p>
        : <p>{t('No prediction was made.', 'Прогноз не сделан.')}</p>}
      {shownPreset.after && <p><b>{t('What happened', 'Что получилось')}</b>: {shownPreset.after}</p>}
    </section>
  );
  const toModel = () => {
    const panel = labRoot.current?.querySelector<HTMLElement>('.parameters');
    if (!panel) return;
    panel.scrollIntoView({ block: 'start' });
    // The keyboard and a screen reader go along: the next Tab lands on the first control of the model. The panel takes
    // the focus and not its first field, which would open the phone's keyboard over the sliders.
    panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
  };
  const parameters = (
    <Panel label={t('Station parameters', 'Параметры станции')} className="parameters">
      <PanelHeading icon={<SlidersHorizontal size={16} aria-hidden />} title={instrument ? t('Model', 'Модель') : t('Parameters', 'Параметры')} />
      {presets && (
        <Disclosure title={t('Preset scenarios', 'Готовые сценарии')}>
          <ul className="scenario-list">
            {presets.map((s) => (
              <li key={s.id}><button type="button" aria-pressed={preset?.id === s.id} onClick={() => pickPreset(s)}>{localPreset(s, english).title}</button></li>
            ))}
          </ul>
        </Disclosure>
      )}
      <ParameterControls labelled={labelled} params={params} setParams={setParams} declaredTexts={declaredTexts} texts={texts} setTexts={setTexts} kernel={kernel} station={station} instrument={instrument} seedField={instrument ? null : seedField} />
      {instrument && (
        <>
          <Disclosure title={t('Reproducibility & tools', 'Воспроизводимость и инструменты')}>
            {seedField}
            <AutoplayTools playback={playback} timeline={timeline} />
            {snapshotStrip}
            {journalTools}
          </Disclosure>
          {notes && <Disclosure title={t('Why this happens', 'Почему так происходит')}>{notes}</Disclosure>}
        </>
      )}
    </Panel>
  );
  const outputs = (
    <Panel label={t('Station output', 'Результаты станции')} className="outputs">
      {presetCard}
      <AutoplayBar playback={playback} onStep={step} onRestart={size ? restart : undefined} status={status}
        progress={growing ? (grow + 1) / GROWTH.length : null} timeline={timeline} compact={instrument} onModel={phone ? toModel : undefined} />
      <ReadoutAnnouncement text={onView?.readouts[0] ? `${mathToPlain(onView.readouts[0].label)}: ${mathToPlain(show(onView.readouts[0].observed))}${onView.readouts[0].unit ? ` ${onView.readouts[0].unit}` : ''}` : ''} />
      {!instrument && snapshotStrip}
      {predictionForm || (!view ? (
        <p className="station-status" role="status">{t('Running the first experiment…', 'Идёт первый эксперимент…')}</p>
      ) : 'error' in view ? (
        <p className="station-status" role="alert">{t('The kernel rejected these parameters: ', 'Ядро отклонило эти параметры: ')}{kernelText(station.kernel, view.error)}</p>
      ) : (
        <>
          {!instrument && !drawFirst && formula}
          {view.meet && <MeetStrip meet={view.meet} onFocus={setSeriesFocus} />}
          {view.beam && <Beam beam={view.beam} onParam={(key, v) => setParams((p) => ({ ...p, [key]: v }))} />}
          {view.outcomes && outcome?.ok && <OutcomeFlight outcomes={view.outcomes} drawKey={outcome.job.seed} />}
          {view.space && outcome?.ok && <OutcomeSpace space={view.space} drawKey={outcome.job.seed} />}
          {view.constructions && outcome?.ok && <Constructions data={view.constructions} drawKey={outcome.job.seed} />}
          {view.board && outcome?.ok && <Board board={view.board} drawKey={outcome.job.seed} playing={playing} onFocusLine={setLineFocus} />}
          {view.machine && outcome?.ok && <TrialsMachine machine={view.machine} drawKey={outcome.job.seed} />}
          {view.bernoulliSeries && outcome?.ok && <BernoulliSeries data={view.bernoulliSeries} surface={view.surface} drawKey={outcome.job.seed} playing={playing} />}
          {view.phasor && outcome?.ok && <Phasor phasor={view.phasor} onParam={(key, v) => setParams((p) => ({ ...p, [key]: v }))} />}
          {view.tree && outcome?.ok && <BayesTree tree={view.tree} drawKey={outcome.job.seed} />}
          {view.urn && outcome?.ok && <UrnDraw urn={view.urn} drawKey={outcome.job.seed} />}
          {view.urnTrial && outcome?.ok && <UrnTrialModel trial={view.urnTrial} drawKey={outcome.job.seed} playing={playing} />}
          {view.tetrahedron && outcome?.ok && <Tetrahedron result={view.tetrahedron} drawKey={outcome.job.seed} playing={playing} />}
          {view.bayesOutcome && outcome?.ok && <BayesOutcomeView outcome={view.bayesOutcome} readouts={view.readouts} drawKey={outcome.job.seed} playing={playing} />}
          {!instrument && drawFirst && formula}
          {view.square && outcome?.ok && <EventSquare square={view.square} drawKey={outcome.job.seed} onParam={(key, v) => setParams((p) => ({ ...p, [key]: v }))} />}
          {view.surface && <Surface3D surface={view.surface} />}
          {view.series.length > 0 && (
            <div className="chart-stage">
              <Chart series={chartSeries} xLabel={view.axes?.x} yLabel={view.axes?.y} log={view.axes?.log} xTicks={view.axes?.xTicks} caption={view.axes?.caption} domain={view.domain} focus={seriesFocus} width={paired ? 460 : undefined} />
              {view.linked && <Chart series={view.linked.series} xLabel={view.linked.axes?.x} yLabel={view.linked.axes?.y} log={view.linked.axes?.log} xTicks={view.linked.axes?.xTicks} caption={view.linked.axes?.caption} domain={view.linked.domain} height={paired ? 260 : LINKED_STACKED_HEIGHT} width={paired ? 460 : undefined} focus={seriesFocus} />}
              <RidgeToggle draws={past} on={ridgeOn} onToggle={() => setRidgeOn((v) => !v)} />
            </div>
          )}
          {ridgeOn && <Ridge draws={past} axes={view.axes} />}
          {view.decisions && outcome?.ok && (
            <DecisionZones decisions={view.decisions} drawKey={outcome.job.seed}
              experimentKey={declared.filter((d) => !['truth', 'view', 'R'].includes(d.key)).map((d) => `${d.key}=${outcome.job.params[d.key]}`).join('&')} />
          )}
          {/* Roles: on a phone the rows are laid out as grids (scene.css), and some browsers then drop the table's own roles. */}
          <table role="table" className="readouts readouts--station" aria-label={t('Readouts', 'Показания')}>
            <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">{t('Quantity', 'Величина')}</th><th scope="col" role="columnheader">{t('Observed', 'Опыт')}</th><th scope="col" role="columnheader">{t('Theory', 'Теория')}</th><th scope="col" role="columnheader"><span className="sr-only">{t('Track', 'Следить')}</span></th></tr></thead>
            <tbody role="rowgroup">
              {view.readouts.map((r, i) => <ReadoutRow key={r.key + i} r={r} trackKey={trackKey} onTrack={setTracked} />)}
            </tbody>
          </table>
          {predictionReview}
        </>
      ))}
      {/* Outside the branches above: a rejected value or an open prediction must not take the controls away. */}
      {phone && <ParametersSlot home={parametersHome} />}
      {!predictionForm && view && !('error' in view) && (
        <>
          {instrument && formula}
          {companion}
          {trackKey && <Trace draws={past} readoutKey={trackKey} kernel={station.kernel} />}
          {/* #583: the single-draw models of #555-#559 close the output, after the readouts and the theory, so the chart and the table stay on the first screen of the dock */}
          {view.sampleDraws && outcome?.ok && <SampleDraws model={view.sampleDraws} drawKey={outcome.job.seed} playing={playing} />}
          {view.pairedValues && outcome?.ok && <PairedValues model={view.pairedValues} drawKey={outcome.job.seed} playing={playing} />}
          {view.terms && outcome?.ok && <TermsModel terms={view.terms} source={view.series.find((x) => x.id === view.terms?.series)} drawKey={outcome.job.seed} playing={playing} />}
          {view.sampleFit && outcome?.ok && <SampleFitObservations model={view.sampleFit} drawKey={outcome.job.seed} playing={playing} />}
          {view.replicate && outcome?.ok && <ReplicateModel rep={view.replicate} drawKey={outcome.job.seed} playing={playing} />}
          {!instrument && notes}
        </>
      )}
    </Panel>
  );
  return (
    <div ref={labRoot} className={instrument ? 'station-grid station-grid--instrument' : 'station-grid'}>
      {station.id === 'sample' && <button data-testid="carry-sample" disabled={holding || !outcome?.ok || outcome.job.tag === 'grow'} onClick={() => { if (!outcome?.ok) return; const p = outcome.job.params; onCarry({ seed: outcome.job.seed, n: p.n, law: p.law, digits: p.digits, view: p.view, ...(p.law === 3 ? { custom: outcome.job.texts?.custom } : {}) }); }}>{t('Carry this sample', 'Перенести эту выборку')}</button>}
      {carried && ['estimation', 'confidence', 'testing'].includes(station.id) && <CarriedInference key={JSON.stringify(carried)} descriptor={carried} station={station.id} params={params} />}
      {instrument && outputs}
      {!phone && <ParametersSlot home={parametersHome} />}
      {!instrument && outputs}
      {/* After both places, so the panel is in the page before its own effects run. */}
      {createPortal(parameters, parametersHome.element)}
      {journal && <JournalPanel station={station.id} current={journal.current} compareCurrent={journal.compare} onClose={() => setJournal(null)} />}
      {keysOpen && (
        <KeysHelp onClose={() => setKeysOpen(false)} rows={[
          labKeys.space(), labKeys.step(), labKeys.arrows(), ...(size ? [labKeys.size(sizeName || size.key)] : []),
          labKeys.reset(), labKeys.snap(), labKeys.compare(), labKeys.help(), labKeys.escape(),
        ]} />
      )}
    </div>
  );
}

/** The width at which the instrument layout puts its two charts side by side (scene.css uses the same 1100px). */
const WIDE = '(min-width: 1100px)';
/** #497 (#513, option a): below WIDE the linked chart stacks under the density; a shorter drawing lets the readouts
 *  header reach the first screen on a 390x844 phone now that the scroll cue sits below the panel body. */
const LINKED_STACKED_HEIGHT = 160;
/** On a phone the station is one column: the model follows the chart and its numbers, before the theory and the single-draw
 *  models, so a slider is near the picture it changes and not several screens under it. */
const PHONE = '(max-width: 760px)';
const mediaLists = new Map<string, MediaQueryList>();
const mediaList = (query: string) => {
  let list = mediaLists.get(query);
  if (!list) mediaLists.set(query, (list = window.matchMedia(query)));
  return list;
};
function useMedia(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const media = mediaList(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    () => mediaList(query).matches,
    () => false,
  );
}

/** The parameters panel has two places, by the width of the screen. It lives in one element that moves between them, so a
 *  turned phone keeps a half-typed value, the open folds and the focus: rendering it in either place would start it anew. */
type ParametersHome = { element: HTMLDivElement; focused: HTMLElement | null };
function newParametersHome(): ParametersHome {
  const element = document.createElement('div');
  element.className = 'parameters-home';
  return { element, focused: null };
}
function ParametersSlot({ home }: { home: ParametersHome }) {
  const slot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    slot.current?.append(home.element);
    home.focused?.focus({ preventScroll: true });
    home.focused = null;
    return () => {
      const active = document.activeElement;
      home.focused = active instanceof HTMLElement && home.element.contains(active) ? active : null;
    };
  }, [home]);
  return <div ref={slot} />;
}

/** A labelled fold for what a first look does not need; it stays in the DOM, so the URL state and keys keep working. */
function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="instrument-disclosure">
      <summary>{title}</summary>
      <div className="instrument-disclosure-body">{children}</div>
    </details>
  );
}

const fmtInt = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** The seed field applies a valid seed as soon as it is typed; it follows the draws while playing. */
function SeedField({ seed, onSeed }: { seed: number; onSeed: (seed: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const value = text ?? String(seed);
  const valid = /^\d{1,10}$/.test(value) && Number(value) <= 4294967295;
  return (
    <div className="seed-field">
      <label htmlFor="station-seed">{t('Random seed', 'Зерно генератора')}</label>
      <input id="station-seed" name="seed" inputMode="numeric" autoComplete="off" spellCheck={false} value={value}
        aria-invalid={!valid} aria-describedby={valid ? undefined : 'station-seed-error'}
        onFocus={() => setText((typed) => typed ?? String(seed))}
        onBlur={() => setText(null)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        onChange={(e) => {
          const v = e.currentTarget.value.trim();
          setText(v);
          if (/^\d{1,10}$/.test(v) && Number(v) <= 4294967295) onSeed(Number(v));
        }} />
      {!valid && <small id="station-seed-error">{t('Enter an integer from 0 to 4,294,967,295.', 'Введите целое число от 0 до 4 294 967 295.')}</small>}
    </div>
  );
}

/** A parameter with named values ("Law: normal · uniform · …") as a row of chips; arrow keys move. */
function Choice({ id, title, options, value, onChange }: {
  id: string; title: string; options: { value: number; label: string }[]; value: number; onChange: (v: number) => void;
}) {
  const at = options.findIndex((o) => o.value === value);
  return (
    <div className="choice-field">
      <span className="choice-title" id={`${id}-title`}><MathText text={title} /></span>
      <div className="choice-chips" role="radiogroup" aria-labelledby={`${id}-title`}>
        {options.map((o, i) => (
          <button key={o.value} type="button" role="radio" aria-label={o.label.replace(/\$[^$]*\$/g, '').trim() ? undefined : mathToPlain(o.label)} aria-checked={o.value === value} tabIndex={i === Math.max(0, at) ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
              const digit = /^[0-9]$/.test(e.key) ? options.find((q) => q.value === Number(e.key)) : undefined;
              if (!d && !digit) return;
              e.preventDefault();
              const next = digit ?? options[(Math.max(0, at) + d + options.length) % options.length];
              onChange(next.value);
              (e.currentTarget.parentElement?.children[options.indexOf(next)] as HTMLElement | undefined)?.focus();
            }}>
            <MathText text={o.label} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** One readout followed across draws: each dot is one experiment, the line their running mean. */
function Trace({ draws, readoutKey, kernel }: { draws: Draw[]; readoutKey: string; kernel: string }) {
  const lang = useLang();
  const rows = draws.map((d) => ({ draw: d.draw, r: d.result.readouts.find((r) => r.key === readoutKey) }));
  const values = rows.map((x) => (numeric(x.r?.observed) ? x.r.observed : NaN));
  const label = kernelText(kernel, rows.at(-1)?.r?.label ?? readoutKey);
  const theory = rows.at(-1)?.r?.theory;
  const sum = traceSummary(values, numeric(theory) ? theory : null);
  const series = useMemo<Series[]>(() => {
    const x = rows.map((r) => r.draw);
    let acc = 0, n = 0;
    const mean = values.map((v) => (Number.isFinite(v) ? ((acc += v), ++n, acc / n) : n ? acc / n : NaN));
    const out: Series[] = [{ id: 'draws', kind: 'points', x, y: values, label: t('one draw', 'один прогон') }];
    if (x.length > 1) out.push({ id: 'mean', kind: 'line', x, y: mean, label: t('mean of the draws', 'среднее по прогонам') });
    if (numeric(theory) && x.length) out.push({ id: 'theory', kind: 'line', x: [x[0], x[x.length - 1] + 0.001], y: [theory, theory], tone: 'signal', label: t('theory', 'теория') });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draws, readoutKey, lang]);
  return (
    <section className="trace" aria-label={t(`${mathToPlain(label)} across draws`, `${mathToPlain(label)} по прогонам`)}>
      <p className="trace-head">
        <b>{t('Across draws', 'По прогонам')}</b> · <MathText text={label} />
        {sum.count > 0 && <span> · {t('mean', 'среднее')} {show(sum.mean)}{sum.sd != null && <> ± {show(sum.sd)}</>} {t(`over ${sum.count} draw${sum.count === 1 ? '' : 's'}`, `за ${sum.count} ${plural(sum.count, 'прогон', 'прогона', 'прогонов')}`)}{sum.theory != null && <> · {t('theory', 'теория')} {show(sum.theory)}</>}</span>}
      </p>
      {draws.length < 2 ? (
        <p className="trace-empty">{t('Each new draw adds a dot here.', 'Каждый новый прогон добавляет сюда точку.')} {draws.length ? t('One so far.', 'Пока одна.') : ''}</p>
      ) : (
        <Chart series={series} xLabel={t('draw', 'прогон')} height={150} domain={{ y: traceDomain(values, sum.theory) }} />
      )}
    </section>
  );
}

/** A y range around the draws (and theory), so the scatter of the draws is visible rather than flattened against zero. */
function traceDomain(values: number[], theory: number | null | undefined): [number, number] {
  const all = [...values.filter(Number.isFinite), ...(theory != null ? [theory] : [])];
  if (!all.length) return [0, 1];
  let lo = Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo) * 0.25 || Math.abs(hi) * 0.05 || 0.5;
  lo -= pad;
  hi += pad;
  return [lo, hi];
}

/** The main curve of each draw. Histograms first, then densities, then any long line. */
function mainCurve(r: KernelResult) {
  const pick = r.series.find((s) => s.kind === 'hist') ?? r.series.find((s) => (s.kind === 'ecdf' || s.kind === 'line') && (s.tone ?? 'default') === 'default' && s.x.length >= 10);
  return pick && pick.x.length > 2 ? pick : null;
}
function ridgeRows(draws: Draw[]) {
  return draws.slice(-RIDGE).flatMap((d) => {
    const c = mainCurve(d.result);
    return c ? [{ draw: d.draw, x: c.x, y: c.y }] : [];
  });
}
function RidgeToggle({ draws, on, onToggle }: { draws: Draw[]; on: boolean; onToggle: () => void }) {
  const last = draws.at(-1);
  if (!last || !mainCurve(last.result)) return null;
  return (
    <button type="button" className="ridge-toggle" aria-pressed={on} onClick={onToggle} title={t('Stack the last draws into a rotatable 3D landscape', 'Сложить последние прогоны в поворотный трёхмерный рельеф')}>
      <Box size={13} aria-hidden /> {t('3D draws', '3D-прогоны')}
    </button>
  );
}
function Ridge({ draws, axes }: { draws: Draw[]; axes?: KernelResult['axes'] }) {
  const lang = useLang();
  const surface = useMemo(() => {
    const s = ridgeOf(ridgeRows(draws), { x: axes?.x ?? 'x', y: t('draw', 'прогон'), z: axes?.y ?? t('height', 'высота') });
    return s && { ...s, title: t(s.title ?? '', 'Последние прогоны рядом: каждый гребень — один эксперимент') };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draws, axes, lang]);
  if (!surface) return <p className="trace-empty">{t('The 3D view appears after three draws.', 'Трёхмерный вид появится после трёх прогонов.')} {draws.length ? t(`${draws.length} so far.`, `Пока ${draws.length}.`) : ''}</p>;
  return <Surface3D surface={surface} keyLabel={t(`Each ridge: one draw's ${axes?.y ?? 'curve'}`, `Каждый гребень — ${axes?.y ?? 'кривая'} одного прогона`)} />;
}

/** A station whose kernel has not landed yet: says what it will show and where the work is tracked. */
export function PendingStation({ station }: { station: KernelStationInfo }) {
  return (
    <div className="station-pending">
      <p className="edition"><i /> {t('KERNEL IN PROGRESS', 'ЯДРО В РАБОТЕ')}</p>
      <p><MathText text={station.summary} /></p>
      <p>
        {t('The station appears here as soon as ', 'Станция появится здесь, как только будет готово ')}<code translate="no">spikes/{station.kernel}/kernel.mjs</code>{t(' lands.', '.')}
      </p>
      <a href={`https://github.com/punyzxc/matstat-lab/issues/${station.issue}`} target="_blank" rel="noreferrer">
        {t('Track issue', 'Задача')} #{station.issue} <ExternalLink size={13} aria-hidden />
      </a>
    </div>
  );
}

