import { useMemo } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { KernelStation } from './catalog';
import { kernelAvailable } from './kernel-sources';
import { stationHash } from './route';
import { MathText, mathToPlain } from '../math';
import { StationMiniature } from './miniature';
import { readPreview } from './preview-cache.mjs';
import { kernelText, t } from '../i18n';

function browserStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** A key value for the card: a short decimal, never a long float. */
function shortValue(value: number) {
  return Number(value.toPrecision(3)).toString();
}

/**
 * The orbit card for a lecture station; same frame as the prototype's instrument previews.
 * #290: a station with a saved completed run shows that run's key value, seed and sample size, with its marks;
 * otherwise the card is labelled "Demo" and draws the static demonstration. The card never runs a kernel.
 */
export function StationCard({ station, active }: { station: KernelStation; active: boolean }) {
  const ready = kernelAvailable(station.kernel);
  // Re-read when the card becomes active or stops being active (a dock opens or closes), so a rerun shows its new saved run.
  const saved = useMemo(() => readPreview(browserStorage(), station.id), [station.id, active]);
  // A saved key label keeps its language of the day it was saved in. Known kernel labels are translated by kernelText;
  // a label it does not translate stays English (known gap: no Russian for the rest of the kernel labels; do not invent translations).
  const keyLabel = (label: string) => kernelText(station.kernel, label).replace(/^Your experiment\b/, t('Your experiment', 'Ваш опыт'));
  const provenance = saved
    ? t(`Saved run · seed ${saved.seed} · n=${saved.size}`, `Сохранённый прогон · зерно ${saved.seed} · n=${saved.size}`)
    : t('Demonstration', 'Демонстрация');
  const figure = saved
    ? t(`Saved run of ${station.name}: ${keyLabel(saved.key.label)} = ${shortValue(saved.key.value)}, seed ${saved.seed}, n=${saved.size}`,
        `Сохранённый прогон: ${station.name}: ${keyLabel(saved.key.label)} = ${shortValue(saved.key.value)}, зерно ${saved.seed}, n=${saved.size}`)
    : t(`Demo of ${station.name}, not a run`, `Демонстрация: ${station.name}, не прогон`);
  return (
    <a
      href={stationHash(station.id)}
      data-station-id={station.id}
      className="orbit-preview station-card"
      data-active={active}
      data-ready={ready}
      data-preview={saved ? 'saved' : 'demo'}
      aria-label={t(`${station.name}. Lecture ${station.lectures}. ${ready ? 'Ready.' : `Kernel in progress, issue ${station.issue}.`} ${mathToPlain(station.summary)}`, `${station.name}. ${station.lectures}. ${ready ? 'Готова.' : `Ядро в работе, задача ${station.issue}.`} ${mathToPlain(station.summary)}`)}
    >
      <span className="orbit-preview-head">
        <span className="orbit-preview-label">{station.name}</span>
        <ArrowUpRight className="orbit-preview-arrow" size={14} aria-hidden="true" />
      </span>
      <StationMiniature id={station.id} label={figure} marks={saved?.marks} />
      {saved && (
        <span className="station-card-key" data-testid="station-card-key">{`${keyLabel(saved.key.label)} = ${shortValue(saved.key.value)}`}</span>
      )}
      <span className="station-card-summary"><MathText text={station.summary} /></span>
      <span className="orbit-preview-provenance">
        <span>{provenance}</span>
        <span>{t(`Lecture ${station.lectures}`, station.lectures)}</span>
      </span>
    </a>
  );
}
