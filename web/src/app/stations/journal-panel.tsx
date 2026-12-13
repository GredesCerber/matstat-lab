import { useCallback, useEffect, useId, useMemo, useState, type ChangeEvent } from 'react';
import type { JournalRecord, Summary } from '../../functional/research-data/journal.mjs';
import { compareSummaries, MAX_RUN_FILE_BYTES, parseRunFile, runFileJson, runFileName, summaryCsv } from '../../functional/research-data/run-file.mjs';
import { findStation } from './catalog';
import { kernelVersion } from './kernel-version.mjs';
import { LabDialog } from './lab-dialog';
import { stationHash } from './route';
import { describeStation, replayRun } from './run-replay.mjs';
import { download, journalChanged, journalErrorText, onJournalChange, peekStation, runFileErrorText, runJournal, stationKernel } from './run-journal';
import { locale, t, useLang } from '../i18n';
import presetRu from '../content/i18n/ru/scenarios/distribution.json';
import './journal.css';

type Message = { kind: 'status' | 'error'; text: string } | null;
type Replay = { kind: 'same' | 'differs' | 'other' | 'error'; text: string };

const stationName = (id: string) => findStation(id)?.name ?? id;
const PRESET_RU = presetRu as unknown as Record<string, { prediction?: { answers?: string[] } }>;
/** The answer a prediction chose, in the reader's language (the run keeps the scenario's English text). */
const choiceText = (p: NonNullable<JournalRecord['prediction']>) =>
  p.answer === 'skip' ? undefined : t(p.choice ?? '', PRESET_RU[p.scenario]?.prediction?.answers?.[p.answer] ?? p.choice ?? '') || undefined;
const numberFormats = new Map<string, Intl.NumberFormat>();
const num = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return '—';
  let f = numberFormats.get(locale());
  if (!f) numberFormats.set(locale(), (f = new Intl.NumberFormat(locale(), { maximumSignificantDigits: 6 })));
  return f.format(v).replace(/ /g, ' ').replace('-', '−');
};
const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' });
};
/** The size of a run as the journal lists it: n, else the first of N, R and reps it has. */
function sizeOf(params: Record<string, number>): [string, number] | null {
  for (const key of ['n', 'N', 'R', 'reps']) if (Number.isFinite(params[key])) return [key, params[key]];
  return null;
}
/** Newest first: by save time, and among runs saved at the same moment, the later one first. */
const newestFirst = (runs: JournalRecord[]) => runs.map((r, i) => [r, i] as const)
  .sort((a, b) => (Date.parse(b[0].savedAt) - Date.parse(a[0].savedAt)) || b[1] - a[1]).map(([r]) => r);

/**
 * The run journal (#269): saved runs newest first with their station, seed, n and note; rename the note, delete a run,
 * export it as JSON and CSV, import a run file and replay it (#268).
 */
export function JournalPanel({ station, onClose }: {
  /** The station the panel was opened from. */
  station: string;
  onClose: () => void;
}) {
  useLang();
  const [runs, setRuns] = useState<JournalRecord[]>([]);
  const [message, setMessage] = useState<Message>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [versions, setVersions] = useState<Record<string, string | null>>({});
  const [replays, setReplays] = useState<Record<string, Replay>>({});
  const fileId = useId();

  const reload = useCallback(() => {
    try {
      const { runs: list, skipped } = runJournal().load();
      setRuns(newestFirst(list));
      setLoadError(skipped.length ? t(`${skipped.length} saved run(s) could not be read and are not shown.`, `Сохранённых прогонов, которые не удалось прочитать: ${skipped.length}; они не показаны.`) : null);
    } catch (e) {
      setRuns([]);
      setLoadError(journalErrorText(e));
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

  const act = (f: () => void, done?: string) => {
    try {
      f();
      if (done) setMessage({ kind: 'status', text: done });
    } catch (e) {
      setMessage({ kind: 'error', text: journalErrorText(e) });
    }
    reload();
    journalChanged();
  };

  const onImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const fail = (text: string) => setMessage({ kind: 'error', text: t(`Not imported: ${text}`, `Не импортировано: ${text}`) });
    if (file.size > MAX_RUN_FILE_BYTES) return fail(t('the file is too large to be a run file.', 'файл слишком велик для файла прогона.'));
    let text: string;
    try {
      text = await file.text();
    } catch {
      return fail(t('the file cannot be read.', 'файл не читается.'));
    }
    const id = peekStation(text);
    const kernel = id ? await stationKernel(id) : null;
    const out = parseRunFile(text, { describe: (s) => (kernel && s === id ? describeStation(kernel, s) : null) });
    if (!out.ok) return fail(runFileErrorText(out));
    let saved: JournalRecord;
    try {
      saved = runJournal().save({ ...out.run, origin: 'imported' });
    } catch (err) {
      return setMessage({ kind: 'error', text: journalErrorText(err) });
    }
    reload();
    journalChanged();
    setMessage({
      kind: 'status',
      text: out.sameVersion
        ? t(`Imported a run of ${stationName(saved.station)}, seed ${saved.seed}. Replay it to check its summary values.`, `Импортирован прогон станции «${stationName(saved.station)}», зерно ${saved.seed}. Воспроизведите его, чтобы проверить итоговые значения.`)
        : t(`Imported a run of ${stationName(saved.station)} recorded on another version (${saved.kernelVersion}; this lab runs ${kernel ? kernelVersion(kernel) : '?'}). It is not a replay: running it here may give other values.`,
          `Импортирован прогон станции «${stationName(saved.station)}», записанный на другой версии (${saved.kernelVersion}; в лаборатории ${kernel ? kernelVersion(kernel) : '?'}). Это не воспроизведение: здесь значения могут получиться другими.`),
    });
  };

  const replay = async (r: JournalRecord) => {
    const kernel = await stationKernel(r.station);
    const set = (x: Replay) => setReplays((all) => ({ ...all, [r.id]: x }));
    if (!kernel) return set({ kind: 'error', text: t('This lab has no kernel for this station.', 'Для этой станции в лаборатории нет ядра.') });
    let summary: Summary;
    try {
      summary = replayRun(kernel, r).summary;
    } catch (e) {
      return set({ kind: 'error', text: t(`The kernel rejected this run: ${String(e)}`, `Ядро отклонило этот прогон: ${String(e)}`) });
    }
    const now = kernelVersion(kernel);
    if (r.kernelVersion !== now) {
      return set({ kind: 'other', text: t(`Recorded on another version (${r.kernelVersion}; this lab runs ${now}): this run is not a replay, and its values may differ from the recording.`, `Записан на другой версии (${r.kernelVersion}; в лаборатории ${now}): это не воспроизведение, значения могут отличаться от записанных.`) });
    }
    const diff = compareSummaries(r.summary, summary);
    set(diff.same
      ? { kind: 'same', text: t(`Replayed: all ${Object.keys(summary).length} summary values are identical to the recorded ones.`, `Воспроизведено: все итоговые значения (${Object.keys(summary).length}) совпадают с записанными.`) }
      : { kind: 'differs', text: t(`Replayed, but these values differ from the recording: ${diff.differences.map((d) => d.key).join(', ')}.`, `Воспроизведено, но эти значения отличаются от записанных: ${diff.differences.map((d) => d.key).join(', ')}.`) });
  };


  return (
    <LabDialog title={t('Run journal', 'Журнал прогонов')} onClose={onClose} testId="run-journal" wide>
      <div className="journal-import">
        <label htmlFor={fileId}>{t('Import a run file (JSON)', 'Импортировать файл прогона (JSON)')}</label>
        <input id={fileId} type="file" accept=".json,application/json" onChange={onImport} />
      </div>
      {message && <p className={`journal-message journal-message--${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      {loadError && <p className="journal-message journal-message--error" role="alert">{loadError}</p>}
      {runs.length === 0 ? (
        <p className="journal-empty">{t('No saved runs yet. Save the run on screen with “Save to journal”.', 'Сохранённых прогонов пока нет. Сохраните текущий прогон кнопкой «Сохранить в журнал».')}</p>
      ) : (
        <>
          <ol className="journal-list" aria-label={t('Saved runs, newest first', 'Сохранённые прогоны, сначала новые')}>
            {runs.map((r) => (
              <JournalRow key={r.id} run={r} other={otherVersion(r)} replay={replays[r.id]}
                onReplay={() => replay(r)} onClose={onClose}
                onRename={(note) => act(() => runJournal().rename(r.id, note), t('Note saved.', 'Заметка сохранена.'))}
                onDelete={() => { act(() => runJournal().remove(r.id), t('Run deleted.', 'Прогон удалён.')); }} />
            ))}
          </ol>
        </>
      )}
    </LabDialog>
  );
}

function JournalRow({ run: r, other, replay, onReplay, onRename, onDelete, onClose }: {
  run: JournalRecord; other: boolean; replay?: Replay;
  onReplay: () => void; onRename: (note: string) => void; onDelete: () => void; onClose: () => void;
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
        <span className="journal-station">{name}</span>
        <span className="journal-seed">{t(`seed ${r.seed}`, `зерно ${r.seed}`)}</span>
        {size && <span className="journal-n">{size[0]} = {size[1]}</span>}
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
      {replay && <p className={`journal-replay journal-replay--${replay.kind}`} role="status">{replay.text}</p>}
    </li>
  );
}
