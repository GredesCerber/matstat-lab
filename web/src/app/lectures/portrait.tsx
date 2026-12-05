import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { useStationReducedMotion } from '../motion-preference';
import { archiveCode, PORTRAIT_KINDS, type Scientist } from './script';
import roster from '../content/lectures/scientists.json';
import { MathText } from '../math';
import { getLang, scientistText, t } from '../i18n';
import './lectures.css';
import './portrait.css';

const scientists = (roster as { scientists: Scientist[] }).scientists;
export const findScientist = (slug: string) => scientists.find((s) => s.slug === slug);

const base = import.meta.env.BASE_URL;
export const portraitUrl = (file: string) => `${base}portraits/${file}`;
/** The dithered twin of a portrait: the same file name with `.dither.png`; the reveal starts from it. */
export const ditherUrl = (file: string) => portraitUrl(file.replace(/\.webp$/, '.dither.png'));

// Each image is decoded once per page; a failed load is retried on the next visit.
const decoded = new Map<string, Promise<boolean>>();
function decode(src: string) {
  let p = decoded.get(src);
  if (!p) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    p = img
      .decode()
      .then(() => true)
      .catch(() => {
        decoded.delete(src);
        return false;
      });
    decoded.set(src, p);
  }
  return p;
}

type Phase = 'loading' | 'reveal' | 'still' | 'missing';
const SLICES = 9;

/**
 * A scientist as a record of the lab's own archive (#98 → Scientific Archive): a black-and-white plate in a fixed
 * 4:5 slot (no layout shift while the image loads), corner marks, a catalogue code and the source line.
 * On entry the dithered twin assembles from horizontal slices, a scan line passes and the clean portrait is
 * developed behind it; then the plate stays still. Name, years and contribution follow in sequence.
 * Reduced motion shows the still plate at once. `card` is the compact plate of the scientist cards.
 */
export function Portrait({ slug, variant = 'plate', caption = variant === 'plate', order = 0 }: { slug: string; variant?: 'plate' | 'card'; caption?: boolean; order?: number }) {
  const person = findScientist(slug);
  const reduced = useStationReducedMotion();
  const photo = person?.portrait;
  const [phase, setPhase] = useState<Phase>(photo ? 'loading' : 'missing');
  const plate = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!photo) return setPhase('missing');
    let live = true;
    setPhase('loading');
    Promise.all([decode(portraitUrl(photo.file)), reduced ? Promise.resolve(true) : decode(ditherUrl(photo.file))]).then(([photoOk, ditherOk]) => {
      if (!live) return;
      // No photo: an empty record. No dithered twin: the still photo is shown without the reveal, so the
      // plate never renders a broken background (the reduced-motion path shows the same still plate).
      setPhase(!photoOk ? 'missing' : reduced || !ditherOk ? 'still' : 'reveal');
    });
    return () => {
      live = false;
    };
  }, [photo, reduced]);

  // Subtle parallax: the print drifts at most 3 px toward the cursor (fine pointers, full motion only).
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== 'mouse' || !plate.current) return;
    const r = plate.current.getBoundingClientRect();
    plate.current.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
    plate.current.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
  };
  const onLeave = () => {
    plate.current?.style.setProperty('--px', '0');
    plate.current?.style.setProperty('--py', '0');
  };

  const name = person ? scientistText(slug, 'name', person.name) : slug;
  const index = Math.max(0, scientists.findIndex((s) => s.slug === slug));
  const kind = photo ? PORTRAIT_KINDS[photo.kind] : null;
  const code = archiveCode(index, photo?.date ?? person?.years.split('–')[0] ?? '');
  const label = photo
    ? t(`${kind!.en} of ${name}`, `${name}: ${kind!.ru}`)
    : t(`${name}: no free image in open archives`, `${name}: изображения нет в открытых архивах`);

  return (
    <figure className={`archive-portrait is-${variant}`} data-slug={slug} data-state={phase} data-testid="archive-portrait" style={{ '--order': order } as CSSProperties}>
      <div className="ap-plate" ref={plate} onPointerMove={onMove} onPointerLeave={onLeave} role="img" aria-label={label}>
        <div className="ap-print">
          {photo && phase !== 'missing' && (
            <img className="ap-photo" src={portraitUrl(photo.file)} alt="" width={480} height={600} decoding="async" draggable={false} />
          )}
          {photo && phase === 'reveal' && (
            <div className="ap-develop" aria-hidden="true" onAnimationEnd={(e) => e.target === e.currentTarget && setPhase('still')}>
              {Array.from({ length: SLICES }, (_, i) => (
                <i key={i} style={{ '--i': i, '--dx': SLICE_SHIFT[i], backgroundImage: `url("${ditherUrl(photo.file)}")`, backgroundPosition: `0 ${(i / (SLICES - 1)) * 100}%` } as CSSProperties} />
              ))}
            </div>
          )}
          {phase === 'missing' && (
            <div className="ap-void" aria-hidden="true">
              <span>{initials(name)}</span>
              <small>{t('no image in open archives', 'нет изображения в открытых архивах')}</small>
            </div>
          )}
          <span className="ap-grain" aria-hidden="true" />
          {phase === 'reveal' && <span className="ap-scan" aria-hidden="true" />}
        </div>
        <span className="ap-corners" aria-hidden="true"><i /><i /><i /><i /></span>
      </div>
      {variant === 'plate' && (
        <p className="ap-code" aria-hidden="true" translate="no">
          <b>{phase === 'loading' ? t('retrieving…', 'запрос архива…') : code}</b>
          {kind && <span>{t(kind.en, kind.ru)}</span>}
        </p>
      )}
      {caption && (
        <figcaption className="ap-caption">
          <b className="ap-name">{name}</b>
          {person && <span className="ap-years">{scientistText(slug, 'years', person.years)}</span>}
          {person && <span className="ap-line"><MathText text={scientistText(slug, 'contribution', person.contribution)} /></span>}
          {photo && <PortraitSource photo={photo} />}
        </figcaption>
      )}
    </figure>
  );
}

/**
 * Author, date and licence of the image, linked to its source page (attribution for CC BY-SA files), then the
 * record's note when it has one (e.g. a doubtful attribution). Both lines share the source style.
 */
export function PortraitSource({ photo }: { photo: NonNullable<Scientist['portrait']> }) {
  const en = getLang() === 'en';
  return (
    <>
      <a className="ap-source" translate="no" href={photo.source} target="_blank" rel="noreferrer noopener">
        {photo.author || t('unknown author', 'автор неизвестен')}{photo.date ? `, ${portraitDate(photo.date)}` : ''} · {en || photo.license !== 'Public domain' ? photo.license : 'общественное достояние'}
      </a>
      {photo.note && <span className="ap-source ap-note" translate="no">{photo.note}</span>}
    </>
  );
}

const ROMAN: Record<string, string> = { '17': 'XVII', '18': 'XVIII', '19': 'XIX' };
/** A source date in the current language: `c. 1840` → `ок. 1840`, `17th c.` → `XVII в.`, `1870s` → `1870-е`. */
export function portraitDate(date: string) {
  if (getLang() === 'en') return date;
  return date
    .replace(/(\d{2})th c\./, (_, c: string) => `${ROMAN[c] ?? c} в.`)
    .replace(/^c\. /, 'ок. ')
    .replace(/^before /, 'до ')
    .replace(/^after /, 'после ')
    .replace(/(\d{4})s\b/, '$1-е');
}

// Fixed, not random: the same plate always assembles the same way, and tests stay deterministic.
const SLICE_SHIFT = ['-14px', '9px', '-5px', '17px', '-10px', '6px', '-18px', '11px', '-7px'];

const initials = (name: string) =>
  name
    .replace(/\(.*?\)/g, '')
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w) && !/^(de|von|van|le|la)$/.test(w))
    .map((w) => w[0])
    .slice(0, 3)
    .join('');
