import { useId, useMemo, useState } from 'react';
import { createJournal } from '../../functional/research-data/journal.mjs';
import { kernelText, t } from '../i18n';
import { MathText } from '../math';
import { stations } from './catalog';
import { compareRuns, newestFirst, type Comparison, type SavedRun } from './journal-compare.mjs';

type CurrentRun = Pick<SavedRun, 'seed' | 'params' | 'summary'>;
type Props = { station: string; current: CurrentRun | null };

const journal = () => createJournal(window.localStorage);
const message = (error: unknown) => error instanceof Error ? error.message : String(error);

function compareReason(runs: SavedRun[]) {
  if (runs.length !== 2) return '';
  if (runs[0].station !== runs[1].station) {
    return t('Runs from different stations cannot be compared.', 'Нельзя сравнивать прогоны разных станций.');
  }
  if (runs[0].station !== 'distribution') {
    return t('Comparison is available for Distribution Explorer.', 'Сравнение доступно для исследования распределения.');
  }
  if (runs.some(run => run.kernelVersion !== 'distribution-v1')) {
    return t('A saved run uses an unknown version of the model.', 'У сохранённого прогона неизвестная версия модели.');
  }
  return '';
}

export function RunJournal({ station, current }: Props) {
  const reasonId = useId();
  const [runs, setRuns] = useState<SavedRun[]>([]);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [opened, setOpened] = useState(false);
  const [comparing, setComparing] = useState(false);

  const update = (edit?: (store: ReturnType<typeof journal>) => void) => {
    try {
      const store = journal();
      if (edit && store.load().skipped.length) {
        setError(t('Changes are unavailable because some saved records are incompatible.', 'Изменения недоступны: некоторые записи несовместимы.'));
        return;
      }
      edit?.(store);
      const data = store.load();
      setRuns(newestFirst(data.runs));
      setError(data.skipped.length
        ? t('Some incompatible saved records were skipped.', 'Некоторые несовместимые записи пропущены.')
        : '');
    } catch (failure) {
      setError(message(failure));
    }
  };

  const picked = useMemo(() => selected
    .map(id => runs.find(run => run.id === id))
    .filter((run): run is SavedRun => run !== undefined), [selected, runs]);
  const reason = compareReason(picked);
  const comparison = useMemo(() => {
    if (!comparing || picked.length !== 2 || reason) return null;
    try {
      return { data: compareRuns(picked[0], picked[1]), error: '' };
    } catch (failure) {
      return { data: null, error: message(failure) };
    }
  }, [comparing, picked, reason]);

  function toggle(id: string) {
    setComparing(false);
    setSelected(ids => ids.includes(id) ? ids.filter(value => value !== id) : [...ids.slice(-1), id]);
  }

  return (
    <details className="instrument-disclosure run-journal" onToggle={event => {
      const open = event.currentTarget.open;
      setOpened(open);
      if (open) update();
    }}>
      <summary>{t('Saved runs', 'Сохранённые прогоны')}</summary>
      {opened && <div className="instrument-disclosure-body" data-testid="run-journal">
        {current && <>
          <label>
            {t('Note for this run', 'Заметка к прогону')}
            <input value={note} maxLength={2000} onChange={event => setNote(event.currentTarget.value)} />
          </label>
          <button type="button" onClick={() => update(store => {
            store.save({ ...current, station, kernelVersion: station === 'distribution' ? 'distribution-v1' : 'station-v1', note });
            setNote('');
          })}>{t('Save run', 'Сохранить прогон')}</button>
        </>}
        {error && <p role="alert">{error}</p>}
        {runs.length === 0 && <p>{t('No saved runs yet.', 'Пока нет сохранённых прогонов.')}</p>}
        <ul className="run-journal-list">
          {runs.map(run => (
            <li key={run.id}>
              <label>
                <input type="checkbox" checked={selected.includes(run.id)} onChange={() => toggle(run.id)} />
                {stations.find(item => item.id === run.station)?.name ?? run.station}
                {' · '}{t('seed', 'зерно')} {run.seed} · n = {String(run.params.n ?? '—')} · {run.note || '—'}
              </label>
              <time dateTime={run.savedAt}>{new Date(run.savedAt).toLocaleString()}</time>
              <button type="button" onClick={() => {
                const next = window.prompt(t('Edit note', 'Изменить заметку'), run.note);
                if (next !== null) update(store => store.rename(run.id, next));
              }}>{t('Rename', 'Переименовать')}</button>
              <button type="button" onClick={() => update(store => {
                store.remove(run.id);
                setSelected(ids => ids.filter(id => id !== run.id));
                setComparing(false);
              })}>{t('Delete', 'Удалить')}</button>
            </li>
          ))}
        </ul>
        <button type="button" aria-describedby={reason ? reasonId : undefined}
          disabled={picked.length !== 2 || Boolean(reason)} onClick={() => setComparing(true)}>
          {t('Compare selected runs', 'Сравнить выбранные прогоны')}
        </button>
        {reason && <p id={reasonId} role="status">{reason}</p>}
        {comparison?.error && <p role="alert">{comparison.error}</p>}
        {comparison?.data && <RunComparison data={comparison.data} a={picked[0]} b={picked[1]} />}
      </div>}
    </details>
  );
}

const format = (value: unknown) => typeof value === 'number'
  ? Number(value.toPrecision(5)).toString()
  : String(value ?? '—');

const theoryText = (value: unknown) => typeof value === 'string'
  ? kernelText('lecture-distribution-explorer', value)
  : format(value);

function RunComparison({ data, a, b }: { data: Comparison; a: SavedRun; b: SavedRun }) {
  const ceiling = Math.max(...data.a.heights, ...data.b.heights, 1e-12);
  const left = 60, right = 560, top = 20, bottom = 190;
  const binWidth = (right - left) / data.a.heights.length;
  const line = (heights: number[]) => heights.map((value, index) => {
    const x = left + (index + 1) * binWidth;
    const y = bottom - value / ceiling * (bottom - top);
    return (index === 0 ? 'M ' + left + ' ' + y : 'V ' + y) + ' H ' + x;
  }).join(' ');
  const metrics: Record<string, string> = {
    mean: t('Mean', 'Среднее'), var: t('Variance', 'Дисперсия'),
    sd: t('Standard deviation', 'Стандартное отклонение'), ks: t('Kolmogorov distance', 'Расстояние Колмогорова'),
  };

  return (
    <section aria-label={t('Run comparison', 'Сравнение прогонов')} data-testid="run-comparison">
      <p>{t('A and B use the same bin edges on shared axes.', 'Гистограммы A и B используют одни оси и одинаковые границы интервалов.')}</p>
      <svg viewBox="0 0 600 222" role="img" aria-label={t('Histogram comparison, A and B', 'Сравнение гистограмм A и B')}>
        <text x="3" y="13" fill="currentColor">{t('Density', 'Плотность')}</text>
        <text x="3" y="33" fill="currentColor">{format(ceiling)}</text>
        <path d={'M '+left+' '+top+' V '+bottom+' H '+right} fill="none" stroke="currentColor" />
        <path d={line(data.a.heights)} fill="none" stroke="#ffb84d" strokeWidth="3" />
        <path d={line(data.b.heights)} fill="none" stroke="#62cfff" strokeWidth="3" strokeDasharray="8 5" />
        <text x={left} y={bottom + 20} fill="currentColor">{format(data.a.edges[0])}</text>
        <text x={right} y={bottom + 20} textAnchor="end" fill="currentColor">{format(data.a.edges.at(-1))}</text>
      </svg>
      <p>A ━━ {t('seed', 'зерно')} {a.seed}{a.note && ' · '+a.note} / B ┄┄ {t('seed', 'зерно')} {b.seed}{b.note && ' · '+b.note}</p>
      <div className="run-journal-table">
        <table>
          <thead><tr><th scope="col">{t('Measure', 'Показатель')}</th><th scope="col">{t('Theory', 'Теория')}</th><th scope="col">A</th><th scope="col">B</th><th scope="col">B − A</th></tr></thead>
          <tbody>{data.rows.map(row => (
            <tr key={row.key}>
              <th scope="row">{metrics[row.key]}</th>
              <td><MathText text={row.theory !== null ? theoryText(row.theory) : theoryText(row.theoryA) + ' / ' + theoryText(row.theoryB)} /></td>
              <td>{format(row.a)}</td><td>{format(row.b)}</td><td>{format(row.difference)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}
