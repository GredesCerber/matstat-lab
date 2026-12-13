import { useCallback, useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { JournalRecord, NewRun, Summary } from '../../functional/research-data/journal.mjs';
import { compareSummaries, MAX_RUN_FILE_BYTES, parseRunFile, runFileJson, runFileName, summaryCsv, type RunFileError } from '../../functional/research-data/run-file.mjs';
import { findStation } from './catalog';
import { Chart } from './chart';
import { compareBlock, compareChart, compareRows } from './compare-math.mjs';
import type { Kernel, KernelResult } from './kernel-contract';
import { kernelVersion } from './kernel-version.mjs';
import { LabDialog } from './lab-dialog';
import { stationHash } from './route';
import { describeStation, replayRun } from './run-replay.mjs';
import { download, journalChanged, journalErrorText, onJournalChange, peekStation, runFileErrorText, runJournal, stationKernel } from './run-journal';
import { MathText } from '../math';
import { kernelText, locale, t, useLang } from '../i18n';
import presetRu from '../content/i18n/ru/scenarios/distribution.json';
import './journal.css';
import { formatNumber } from '../number-format.mjs';

/** A run the comparison can show: a saved one, or the run on screen (B: "compare with the previous run"). */
type RunLike = Pick<JournalRecord, 'station' | 'seed' | 'params' | 'kernelVersion' | 'summary'> & { texts?: Record<string, string>; id?: string };
/**
 * What the panel tells the reader, kept as a code and its values and worded at render (`messageText`, `replayText`), so
 * a switch of language rewords a message already on screen.
 */
type Message =
  | { kind: 'status'; code: 'nothing-on-screen' | 'no-previous' | 'note-saved' | 'run-deleted' }
  | { kind: 'status'; code: 'imported'; station: string; seed: number; recorded: string; lab: string | null; same: boolean }
  | { kind: 'error'; code: 'journal'; error: unknown }
  | { kind: 'error'; code: 'too-large' | 'unreadable' }
  | { kind: 'error'; code: 'refused'; file: RunFileError }
  | null;
type Replay =
  | { kind: 'same'; count: number }
  | { kind: 'differs'; keys: string[] }
  | { kind: 'other'; recorded: string; lab: string }
  | { kind: 'error'; code: 'no-kernel' }
  | { kind: 'error'; code: 'rejected'; detail: string };
type LoadProblem = { skipped: number } | { error: unknown } | null;

const stationName = (id: string) => findStation(id)?.name ?? id;
const notImported = (why: string) => t(`Not imported: ${why}`, `Не импортировано: ${why}`);
function messageText(m: NonNullable<Message>): string {
  switch (m.code) {
    case 'nothing-on-screen': return t('There is no finished run on screen to compare yet.', 'На экране пока нет завершённого прогона для сравнения.');
    case 'no-previous': return t('No saved run of this station yet: save one, then B compares the run on screen with it.', 'Сохранённых прогонов этой станции пока нет: сохраните прогон, и B сравнит с ним текущий.');
    case 'note-saved': return t('Note saved.', 'Заметка сохранена.');
    case 'run-deleted': return t('Run deleted.', 'Прогон удалён.');
    case 'journal': return journalErrorText(m.error);
    case 'too-large': return notImported(t('the file is too large to be a run file.', 'файл слишком велик для файла прогона.'));
    case 'unreadable': return notImported(t('the file cannot be read.', 'файл не читается.'));
    case 'refused': return notImported(runFileErrorText(m.file));
    case 'imported': {
      const name = stationName(m.station);
      return m.same
        ? t(`Imported a run of ${name}, seed ${m.seed}. Replay it to check its summary values.`, `Импортирован прогон станции «${name}», зерно ${m.seed}. Воспроизведите его, чтобы проверить итоговые значения.`)
        : t(`Imported a run of ${name} recorded on another version (${m.recorded}; this lab runs ${m.lab ?? '?'}). It is not a replay: running it here may give other values.`,
          `Импортирован прогон станции «${name}», записанный на другой версии (${m.recorded}; в лаборатории ${m.lab ?? '?'}). Это не воспроизведение: здесь значения могут получиться другими.`);
    }
  }
}
function replayText(r: Replay): string {
  switch (r.kind) {
    case 'same': return t(`Replayed: all ${r.count} summary values are identical to the recorded ones.`, `Воспроизведено: все итоговые значения (${r.count}) совпадают с записанными.`);
    case 'differs': return t(`Replayed, but these values differ from the recording: ${r.keys.join(', ')}.`, `Воспроизведено, но эти значения отличаются от записанных: ${r.keys.join(', ')}.`);
    case 'other': return t(`Recorded on another version (${r.recorded}; this lab runs ${r.lab}): this run is not a replay, and its values may differ from the recording.`, `Записан на другой версии (${r.recorded}; в лаборатории ${r.lab}): это не воспроизведение, значения могут отличаться от записанных.`);
    case 'error': return r.code === 'no-kernel'
      ? t('This lab has no kernel for this station.', 'Для этой станции в лаборатории нет ядра.')
      : t(`The kernel rejected this run: ${r.detail}`, `Ядро отклонило этот прогон: ${r.detail}`);
  }
}
const loadProblemText = (p: NonNullable<LoadProblem>) => 'skipped' in p
  ? t(`${p.skipped} saved run(s) could not be read and are not shown.`, `Сохранённых прогонов, которые не удалось прочитать: ${p.skipped}; они не показаны.`)
  : journalErrorText(p.error);
const PRESET_RU = presetRu as unknown as Record<string, { prediction?: { answers?: string[] } }>;
/** The answer a prediction chose, in the reader's language (the run keeps the scenario's English text). */
const choiceText = (p: NonNullable<JournalRecord['prediction']>) =>
  p.answer === 'skip' ? undefined : t(p.choice ?? '', PRESET_RU[p.scenario]?.prediction?.answers?.[p.answer] ?? p.choice ?? '') || undefined;
const kernelOf = (id: string) => {
  const s = findStation(id);
  return s && s.kind === 'kernel' ? s.kernel : '';
};
const num = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return '—';
  return formatNumber(v, locale(), { maximumSignificantDigits: 6 }).replace(/ /g, ' ').replace('-', '−');
};
const dateFormats = new Map<string, Intl.DateTimeFormat>();
/** The journal's date and time, one formatter per locale (same text as Date#toLocaleString with these options). */
const dateFormat = (loc: string) => {
  let f = dateFormats.get(loc);
  if (!f) dateFormats.set(loc, (f = new Intl.DateTimeFormat(loc, { dateStyle: 'medium', timeStyle: 'short' })));
  return f;
};
const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : dateFormat(locale()).format(d);
};
/** The size of a run as the journal lists it: n, else the first of N, R and reps it has. */
function sizeOf(params: Record<string, number>): [string, number] | null {
  for (const key of ['n', 'N', 'R', 'reps']) if (Number.isFinite(params[key])) return [key, params[key]];
  return null;
}
/** The size as `n = 100`; the name `reps` is a word, so it is translated (#581). */
const sizeText = (size: [string, number]) => `${size[0] === 'reps' ? t('reps', 'повторов') : size[0]} = ${size[1]}`;
const runLabel = (slot: 'A' | 'B', r: RunLike, current = false) => {
  const size = sizeOf(r.params);
  const parts = [slot, current ? t('this run', 'этот прогон') : null, t(`seed ${r.seed}`, `зерно ${r.seed}`), size ? sizeText(size) : null];
  return parts.filter(Boolean).join(' · ');
};
/** Newest first: by save time, and among runs saved at the same moment, the later one first. */
const newestFirst = (runs: JournalRecord[]) => runs.map((r, i) => [r, i] as const)
  .sort((a, b) => (Date.parse(b[0].savedAt) - Date.parse(a[0].savedAt)) || b[1] - a[1]).map(([r]) => r);

/**
 * The run journal (#269): saved runs newest first with their station, seed, n and note; rename the note, delete a run,
 * export it as JSON and CSV, import a run file and replay it (#268), and compare two runs of one station (A/B).
 */
export function JournalPanel({ station, current = null, compareCurrent = false, onClose }: {
  /** The station the panel was opened from. */
  station: string;
  /** The run on screen, for "compare with the previous run" (B). */
  current?: NewRun | null;
  compareCurrent?: boolean;
  onClose: () => void;
}) {
  useLang();
  const [runs, setRuns] = useState<JournalRecord[]>([]);
  const [message, setMessage] = useState<Message>(null);
  const [loadError, setLoadError] = useState<LoadProblem>(null);
  const [versions, setVersions] = useState<Record<string, string | null>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [compare, setCompare] = useState<{ a: RunLike; b: RunLike; currentB: boolean } | null>(null);
  const [replays, setReplays] = useState<Record<string, Replay>>({});
  const reasonId = useId();
  const fileId = useId();

  const reload = useCallback(() => {
    try {
      const { runs: list, skipped } = runJournal().load();
      setRuns(newestFirst(list));
      setLoadError(skipped.length ? { skipped: skipped.length } : null);
    } catch (e) {
      setRuns([]);
      setLoadError({ error: e });
    }
  }, []);
  useEffect(() => {
    reload();
    return onJournalChange(reload);
  }, [reload]);

  // The current kernel version of every station in the list: a run from another version is not a replay (#268).
  const stationIds = useMemo(() => [...new Set([station, ...runs.map((r) => r.station)])].join('|'), [station, runs]);
  useEffect(() => {
    let live = true;
    for (const id of stationIds.split('|')) {
      stationKernel(id).then((k) => { if (live) setVersions((v) => (v[id] !== undefined ? v : { ...v, [id]: k ? kernelVersion(k) : null })); });
    }
    return () => { live = false; };
  }, [stationIds]);
  const otherVersion = (r: { station: string; kernelVersion: string }) => versions[r.station] != null && versions[r.station] !== r.kernelVersion;

  // B: the run on screen against the last saved run of this station.
  const opened = useRef(false);
  useEffect(() => {
    if (!compareCurrent || opened.current) return;
    opened.current = true;
    if (!current) {
      setMessage({ kind: 'status', code: 'nothing-on-screen' });
      return;
    }
    let list: JournalRecord[] = [];
    try { list = newestFirst(runJournal().load().runs); } catch { /* the load error is shown by reload */ }
    const previous = list.find((r) => r.station === current.station);
    if (previous) setCompare({ a: previous, b: current, currentB: true });
    else setMessage({ kind: 'status', code: 'no-previous' });
  }, [compareCurrent, current]);

  const act = (f: () => void, done?: 'note-saved' | 'run-deleted') => {
    try {
      f();
      if (done) setMessage({ kind: 'status', code: done });
    } catch (e) {
      setMessage({ kind: 'error', code: 'journal', error: e });
    }
    reload();
    journalChanged();
  };

  const onImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_RUN_FILE_BYTES) return setMessage({ kind: 'error', code: 'too-large' });
    let text: string;
    try {
      text = await file.text();
    } catch {
      return setMessage({ kind: 'error', code: 'unreadable' });
    }
    const id = peekStation(text);
    const kernel = id ? await stationKernel(id) : null;
    const out = parseRunFile(text, { describe: (s) => (kernel && s === id ? describeStation(kernel, s) : null) });
    if (!out.ok) return setMessage({ kind: 'error', code: 'refused', file: out });
    let saved: JournalRecord;
    try {
      saved = runJournal().save({ ...out.run, origin: 'imported' });
    } catch (err) {
      return setMessage({ kind: 'error', code: 'journal', error: err });
    }
    reload();
    journalChanged();
    setMessage({ kind: 'status', code: 'imported', station: saved.station, seed: saved.seed, recorded: saved.kernelVersion, lab: kernel ? kernelVersion(kernel) : null, same: out.sameVersion });
  };

  const replay = async (r: JournalRecord) => {
    const kernel = await stationKernel(r.station);
    const set = (x: Replay) => setReplays((all) => ({ ...all, [r.id]: x }));
    if (!kernel) return set({ kind: 'error', code: 'no-kernel' });
    let summary: Summary;
    try {
      summary = replayRun(kernel, r).summary;
    } catch (e) {
      return set({ kind: 'error', code: 'rejected', detail: String(e) });
    }
    const now = kernelVersion(kernel);
    if (r.kernelVersion !== now) {
      return set({ kind: 'other', recorded: r.kernelVersion, lab: now });
    }
    const diff = compareSummaries(r.summary, summary);
    set(diff.same ? { kind: 'same', count: Object.keys(summary).length } : { kind: 'differs', keys: diff.differences.map((d) => d.key) });
  };

  const chosen = selected.map((id) => runs.find((r) => r.id === id)).filter((r): r is JournalRecord => Boolean(r));
  const block = compareBlock(chosen);
  const reason = block?.code === 'different_stations'
    ? t(`Runs of different stations cannot be compared: ${stationName(block.stations[0])} and ${stationName(block.stations[1])}.`, `Прогоны разных станций сравнить нельзя: «${stationName(block.stations[0])}» и «${stationName(block.stations[1])}».`)
    : block ? t(`Choose two runs of one station to compare (${block.count} chosen).`, `Выберите два прогона одной станции (выбрано: ${block.count}).`) : null;
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <LabDialog title={t('Run journal', 'Журнал прогонов')} onClose={onClose} testId="run-journal" wide>
      <div className="journal-import">
        <label htmlFor={fileId}>{t('Import a run file (JSON)', 'Импортировать файл прогона (JSON)')}</label>
        <input id={fileId} type="file" accept=".json,application/json" onChange={onImport} />
      </div>
      {message && <p className={`journal-message journal-message--${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>{messageText(message)}</p>}
      {loadError && <p className="journal-message journal-message--error" role="alert">{loadProblemText(loadError)}</p>}
      {compare && <CompareView {...compare} otherA={otherVersion(compare.a)} otherB={otherVersion(compare.b)} onBack={() => setCompare(null)} />}
      {runs.length === 0 ? (
        <p className="journal-empty">{t('No saved runs yet. Save the run on screen with “Save to journal”.', 'Сохранённых прогонов пока нет. Сохраните текущий прогон кнопкой «Сохранить в журнал».')}</p>
      ) : (
        <>
          <div className="journal-compare-bar">
            <button type="button" disabled={Boolean(block)} aria-describedby={reason ? reasonId : undefined}
              onClick={() => { if (!block) setCompare({ a: chosen[0], b: chosen[1], currentB: false }); }}>
              {t('Compare A/B', 'Сравнить A и B')}
            </button>
            {reason && <span id={reasonId} className="journal-reason">{reason}</span>}
          </div>
          <ol className="journal-list" aria-label={t('Saved runs, newest first', 'Сохранённые прогоны, сначала новые')}>
            {runs.map((r) => (
              <JournalRow key={r.id} run={r} other={otherVersion(r)} picked={selected.indexOf(r.id)} replay={replays[r.id]}
                onPick={() => toggle(r.id)} onReplay={() => replay(r)} onClose={onClose}
                onRename={(note) => act(() => runJournal().rename(r.id, note), 'note-saved')}
                onDelete={() => { setSelected((s) => s.filter((x) => x !== r.id)); act(() => runJournal().remove(r.id), 'run-deleted'); }} />
            ))}
          </ol>
        </>
      )}
    </LabDialog>
  );
}

function JournalRow({ run: r, other, picked, replay, onPick, onReplay, onRename, onDelete, onClose }: {
  run: JournalRecord; other: boolean; picked: number; replay?: Replay;
  onPick: () => void; onReplay: () => void; onRename: (note: string) => void; onDelete: () => void; onClose: () => void;
}) {
  const [note, setNote] = useState(r.note);
  useEffect(() => setNote(r.note), [r.note]);
  const noteId = useId();
  const size = sizeOf(r.params);
  const name = stationName(r.station);
  const what = t(`${name}, seed ${r.seed}`, `${name}, зерно ${r.seed}`);
  const prediction = r.prediction
    ? r.prediction.answer === 'skip' ? t('Prediction skipped', 'Прогноз пропущен')
      : t(`Prediction: answer ${r.prediction.answer + 1}`, `Прогноз: ответ ${r.prediction.answer + 1}`) + (choiceText(r.prediction) ? ` (${choiceText(r.prediction)})` : '')
    : null;
  return (
    <li className="journal-run" data-testid="journal-run" aria-label={what}>
      <div className="journal-run-head">
        <label className="journal-pick">
          <input type="checkbox" checked={picked >= 0} onChange={onPick} aria-label={t(`Choose for comparison: ${what}`, `Выбрать для сравнения: ${what}`)} />
          {picked >= 0 && picked < 2 && <b aria-hidden>{picked === 0 ? 'A' : 'B'}</b>}
        </label>
        <span className="journal-station">{name}</span>
        <span className="journal-seed">{t(`seed ${r.seed}`, `зерно ${r.seed}`)}</span>
        {size && <span className="journal-n">{sizeText(size)}</span>}
        <time dateTime={r.savedAt}>{when(r.savedAt)}</time>
        {r.origin === 'imported' && <span className="journal-badge">{t('imported', 'импортирован')}</span>}
        {other && <span className="journal-badge journal-badge--other">{t('recorded on another version', 'записан на другой версии')}</span>}
      </div>
      {prediction && <p className="journal-prediction">{prediction}</p>}
      <form className="journal-note" onSubmit={(e) => { e.preventDefault(); onRename(note); }}>
        <label htmlFor={noteId}>{t('Note', 'Заметка')}</label>
        <input id={noteId} type="text" value={note} maxLength={2000} onChange={(e) => setNote(e.currentTarget.value)} />
        <button type="submit" disabled={note === r.note}>{t('Save note', 'Сохранить заметку')}</button>
      </form>
      <div className="journal-actions">
        <button type="button" onClick={onReplay}>{other ? t('Run on this version', 'Запустить на этой версии') : t('Replay', 'Воспроизвести')}</button>
        <a href={stationHash(r.station, r.seed, r.params, null, r.texts ?? {})} onClick={onClose}>{t('Open in the station', 'Открыть на станции')}</a>
        <button type="button" onClick={() => download(runFileName(r, 'json'), runFileJson(r), 'application/json')}>{t('Export JSON', 'Экспорт JSON')}</button>
        <button type="button" onClick={() => download(runFileName(r, 'csv'), summaryCsv(r.summary), 'text/csv')}>{t('Export CSV', 'Экспорт CSV')}</button>
        <button type="button" className="journal-delete" onClick={onDelete} aria-label={t(`Delete the run: ${what}`, `Удалить прогон: ${what}`)}>{t('Delete', 'Удалить')}</button>
      </div>
      {replay && <p className={`journal-replay journal-replay--${replay.kind}`} role="status">{replayText(replay)}</p>}
    </li>
  );
}

/** A and B replayed on the same axes with the same bin edges, and their summary values against theory (#269). */
function CompareView({ a, b, currentB, otherA, otherB, onBack }: {
  a: RunLike; b: RunLike; currentB: boolean; otherA: boolean; otherB: boolean; onBack: () => void;
}) {
  const lang = useLang();
  const [kernel, setKernel] = useState<Kernel | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    stationKernel(a.station).then((k) => { if (live) setKernel(k); });
    return () => { live = false; };
  }, [a.station]);
  const k = kernelOf(a.station);
  const labelA = runLabel('A', a), labelB = runLabel('B', b, currentB);
  type Out = { ra: KernelResult; rb: KernelResult; chart: ReturnType<typeof compareChart>; rows: ReturnType<typeof compareRows> } | { error: string } | null;
  const out = useMemo<Out>(() => {
    if (!kernel) return null;
    try {
      const ra = replayRun(kernel, a), rb = replayRun(kernel, b);
      return { ra: ra.result as KernelResult, rb: rb.result as KernelResult, chart: compareChart(ra.result, rb.result, labelA, labelB), rows: compareRows(ra.summary, rb.summary) };
    } catch (e) {
      return { error: String(e) };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kernel, a, b, lang]);
  const series = useMemo(() => out && 'chart' in out ? out.chart.series.map((s) => (s.label ? { ...s, label: kernelText(k, s.label) } : s)) : [], [out, k]);
  return (
    <section className="journal-compare" aria-label={t('A/B comparison', 'Сравнение A и B')} data-testid="journal-compare">
      <div className="journal-compare-head">
        <h3>{t(`A/B comparison · ${stationName(a.station)}`, `Сравнение A и B · ${stationName(a.station)}`)}</h3>
        <button type="button" onClick={onBack}>{t('Close the comparison', 'Закрыть сравнение')}</button>
      </div>
      {(otherA || otherB) && (
        <p className="journal-message journal-message--error">
          {t(`${[otherA && 'A', otherB && 'B'].filter(Boolean).join(' and ')} was recorded on another version: it is drawn as this lab runs it now, not replayed.`,
            `${[otherA && 'A', otherB && 'B'].filter(Boolean).join(' и ')} записан на другой версии: показан так, как его считает лаборатория сейчас, это не воспроизведение.`)}
        </p>
      )}
      {kernel === undefined || !out ? (
        <p role="status">{kernel === null ? t('This lab has no kernel for this station.', 'Для этой станции в лаборатории нет ядра.') : t('Replaying both runs…', 'Воспроизводим оба прогона…')}</p>
      ) : 'error' in out ? (
        <p role="alert">{t(`The kernel rejected a run: ${out.error}`, `Ядро отклонило прогон: ${out.error}`)}</p>
      ) : (
        <>
          {out.chart.drawn ? (
            <div className="journal-compare-chart" data-bins={out.chart.bins?.edges.length ?? 0}>
              <Chart series={series} xLabel={kernelText(k, out.ra.axes?.x)} yLabel={kernelText(k, out.ra.axes?.y)} domain={out.chart.domain} height={240} />
              {out.chart.bins && out.chart.bins.kind === 'hist' && (
                <p className="journal-bins">{t(`Both histograms on the same ${out.chart.bins.x.length} bins, from ${num(out.chart.bins.edges[0])} to ${num(out.chart.bins.edges.at(-1))}.`,
                  `Обе гистограммы на одних и тех же ${out.chart.bins.x.length} интервалах, от ${num(out.chart.bins.edges[0])} до ${num(out.chart.bins.edges.at(-1))}.`)}</p>
              )}
            </div>
          ) : (
            <p className="journal-message">{t('The two runs show different views (other axes), so they are compared in the table only.', 'Прогоны показывают разные виды (другие оси), поэтому сравниваются только в таблице.')}</p>
          )}
          <table className="readouts journal-compare-table" aria-label={t('A/B readouts', 'Показания A и B')}>
            <thead>
              <tr>
                <th scope="col">{t('Quantity', 'Величина')}</th>
                <th scope="col">{t('Theory', 'Теория')}</th>
                <th scope="col">{t('Run A', 'Прогон A')}</th>
                <th scope="col">{t('Run B', 'Прогон B')}</th>
                <th scope="col">{t('Difference B − A', 'Разность B − A')}</th>
              </tr>
            </thead>
            <tbody>
              {out.rows.map((row) => (
                <tr key={row.key} data-key={row.key}>
                  <th scope="row"><MathText text={kernelText(k, row.label)} /></th>
                  <td>{row.theory != null || (row.theoryA == null && row.theoryB == null) ? num(row.theory) : `A ${num(row.theoryA)} · B ${num(row.theoryB)}`}</td>
                  <td>{num(row.a)}</td>
                  <td>{num(row.b)}</td>
                  <td>{num(row.diff)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
