import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { KernelStation } from './catalog';
import { kernelAvailable } from './kernel-station';
import { stationHash } from './route';
import { MathText, Tex, mathToPlain, texToPlain } from '../math';
import { StationMiniature } from './miniature';
import { LiveMiniature, MINIS } from './live-miniature';
import { t } from '../i18n';

/**
 * The orbit card for a lecture station; same frame as the prototype's instrument previews. A card with a live
 * miniature shows the experiment running, the law it checks and the value it measures instead of a sentence: the
 * sentence stays in the card's accessible name and tooltip.
 */
export function StationCard({ station, active, animate = true }: { station: KernelStation; active: boolean; animate?: boolean }) {
  const ready = kernelAvailable(station.kernel);
  const mini = MINIS[station.id];
  const [value, setValue] = useState('—');
  const tex = mini ? (typeof mini.tex === 'string' ? mini.tex : t(mini.tex[0], mini.tex[1])) : '';
  const caption = mini ? t(mini.caption[0], mini.caption[1]) : '';
  return (
    <a
      href={stationHash(station.id)}
      data-station-id={station.id}
      className="orbit-preview station-card"
      data-active={active}
      data-ready={ready}
      data-live={mini ? true : undefined}
      title={mathToPlain(station.summary)}
      aria-label={t(`${station.name}. Lecture ${station.lectures}. ${ready ? 'Ready.' : `Kernel in progress, issue ${station.issue}.`} ${mathToPlain(station.summary)}`, `${station.name}. ${station.lectures}. ${ready ? 'Готова.' : `Ядро в работе, задача ${station.issue}.`} ${mathToPlain(station.summary)}`)}
    >
      <span className="orbit-preview-head">
        <span className="orbit-preview-label">{station.name}</span>
        <ArrowUpRight className="orbit-preview-arrow" size={14} aria-hidden="true" />
      </span>
      {mini ? (
        <>
          <LiveMiniature id={station.id} animate={animate} onValue={setValue}
            label={t(`Live demonstration: ${mathToPlain(caption)}`, `Живая демонстрация: ${mathToPlain(caption)}`)} />
          <span className="station-card-law">
            <span className="station-card-tex" title={texToPlain(tex)}><Tex tex={`\\displaystyle ${tex}`} /></span>
            <span className="station-card-value" title={mathToPlain(caption)}>{value}</span>
          </span>
          <span className="station-card-caption"><MathText text={caption} /></span>
        </>
      ) : (
        <>
          <StationMiniature id={station.id} label={t(`Demonstration of ${station.name}`, `Демонстрация: ${station.name}`)} />
          <span className="station-card-summary"><MathText text={station.summary} /></span>
        </>
      )}
      <span className="orbit-preview-provenance">
        <span>{ready ? t('Demonstration', 'Демонстрация') : t(`Kernel · #${station.issue}`, `Ядро · #${station.issue}`)}</span>
        <span>{t(`Lecture ${station.lectures}`, station.lectures)}</span>
      </span>
    </a>
  );
}
