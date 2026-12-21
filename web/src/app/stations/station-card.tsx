import { useEffect } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { KernelStation, LabStation } from './catalog';
import { kernelAvailable } from './kernel-sources';
import { stationHash } from './route';
import { MathText, mathToPlain } from '../math';
import { describePreview, previewPaths, PREVIEW_BOX, type PreviewSnapshot } from './preview-snapshot.mjs';
import { usePreview } from './preview-store';
import { requestDemo } from './preview-demo';
import { int, kernelText, kernelTextsReady, locale, t, useLang } from '../i18n';
import { formatNumber as sharedFormat } from '../number-format.mjs';

/** Numbers as the station's readout table prints them (five significant digits, the reader's locale). */
const formatNumber = (v: number) => {
  return sharedFormat(v, locale(), { maximumSignificantDigits: 5 }).replace(/ /g, ' ');
};

/**
 * #290: the picture of one completed run, drawn from the snapshot's stored values only (preview-snapshot.mjs). Without
 * a snapshot the frame keeps its axis and its label says what it is waiting for.
 */
function StationPreview({ snap, label }: { snap: PreviewSnapshot | undefined; label: string }) {
  const { width, height, base } = PREVIEW_BOX;
  return (
    <svg className="station-miniature station-preview" data-testid="station-miniature" data-family={snap?.family} viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none" role="img" aria-label={label}>
      <path d={`M0,${base}H${width}`} className="station-miniature-axis" />
      {snap && previewPaths(snap).map((m, i) => (
        <path key={i} d={m.d} className="station-miniature-mark" data-tone={m.tone === 'default' ? undefined : m.tone} data-fill={m.fill || undefined} />
      ))}
    </svg>
  );
}

/**
 * The orbit card of a lecture station (#289), with its preview (#290): the user's last completed run of this station
 * when there is one, otherwise a demo of the station's own seeded kernel, labelled as such. A lab (#258) is always ready.
 */
export function StationCard({ station, active }: { station: KernelStation | LabStation; active: boolean }) {
  const lang = useLang();
  const ready = station.kind === 'lab' || kernelAvailable(station.kernel);
  const kernel = station.kind === 'kernel' ? station.kernel : 'lab:convergence';
  const snap = usePreview(station.id);
  useEffect(() => {
    if (ready && !snap) requestDemo(station.id, kernel);
  }, [ready, snap, station.id, kernel]);
  // Kernel labels in the reader's language once the dictionaries are in (the home itself never loads them). Until
  // then a Russian card leaves the English kernel text out: `say` gives null, and the card falls back to the short
  // symbol, a generic word or nothing. A lab's (#258) labels are English only, so they are left out in Russian too.
  const say = (s: string): string | null => {
    if (lang === 'en') return s;
    return station.kind === 'kernel' && kernelTextsReady() ? kernelText(station.kernel, s) : null;
  };
  const own = snap?.provenance === 'run';
  const status = !ready ? t('In preparation', 'В подготовке') : own ? t('Your last run', 'Ваш последний прогон') : t('Demo', 'Демо');
  const value = snap?.value ?? null;
  const label = value ? say(value.label) : null;
  const symbol = value ? (value.short ? t(value.short.en, value.short.ru) : label != null ? mathToPlain(label) : null) : null;
  const observed = value && typeof value.observed !== 'number' ? say(value.observed) : null;
  const shown = value ? (typeof value.observed === 'number' ? formatNumber(value.observed) : observed != null ? mathToPlain(observed) : null) : null;
  const theory = value && value.theory !== null ? formatNumber(value.theory) : null;
  const sizes = snap?.sizes.map((z) => `${z.key === 'reps' ? t('reps', 'повторов') : z.key} ${int(z.value)}`).join(' · ') ?? '';
  const modelText = snap?.model ? say(snap.model) : null;
  const model = modelText != null ? mathToPlain(modelText) : null;
  const seed = snap ? `${t('seed', 'зерно')} ${snap.seed}` : '';
  const picture = !ready
    ? t('No preview yet: the kernel is in preparation.', 'Превью пока нет: ядро в подготовке.')
    : snap
      ? `${status}. ${describePreview(snap, lang, say)}`
      : t("Demo: the station's seeded kernel is being run for this preview.", 'Демо: для превью запускается ядро станции с фиксированным зерном.');
  const lecture = t(`Lecture ${station.lectures}`, station.lectures);
  const spoken = !ready
    ? t(`Kernel in progress, issue ${station.issue}. ${lecture}.`, `Ядро в работе, задача ${station.issue}. ${lecture}.`)
    : snap
      ? [
          `${status}, ${seed}${sizes ? `, ${sizes}` : ''}.`,
          value && shown ? `${label != null ? mathToPlain(label) : symbol ?? t('Readout', 'Показание')}: ${shown}${theory ? t(`, theory ${theory}`, `, теория ${theory}`) : ''}.` : '',
          model ? t(`Model: ${model}.`, `Модель: ${model}.`) : '',
          `${lecture}.`,
        ].filter(Boolean).join(' ')
      : `${status}. ${lecture}.`;
  return (
    <a
      href={stationHash(station.id)}
      data-station-id={station.id}
      className="orbit-preview station-card"
      data-active={active}
      data-ready={ready}
      data-provenance={!ready ? 'none' : snap ? snap.provenance : 'pending'}
      data-seed={snap?.seed}
    >
      <span className="orbit-preview-head">
        <span className="orbit-preview-label">{station.name}</span>
        <ArrowUpRight className="orbit-preview-arrow" size={14} aria-hidden="true" />
      </span>
      <StationPreview snap={ready ? snap : undefined} label={picture} />
      <span className="station-card-summary"><MathText text={station.summary} /></span>
      <span className="orbit-preview-provenance" aria-hidden="true" title={model ?? undefined}>
        <span className="station-card-status">{status}{snap && ready ? ` · ${seed}` : ''}</span>
        <span className="station-card-value" data-testid="station-card-value">
          {snap && ready ? [symbol && shown ? `${symbol} ${shown}` : null, sizes || null].filter(Boolean).join(' · ') : lecture}
        </span>
      </span>
      <span className="sr-only">{spoken}</span>
    </a>
  );
}
