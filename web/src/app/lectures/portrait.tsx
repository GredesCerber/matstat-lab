import { useEffect, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { PORTRAIT, type Scientist } from './script';
import roster from '../content/lectures/scientists.json';
import { MathText } from '../math';
import { scientistText, t } from '../i18n';
import { PortraitViewer } from './portrait-viewer';
import './lectures.css';

const scientists = (roster as { scientists: Scientist[] }).scientists;
export const findScientist = (slug: string) => scientists.find((s) => s.slug === slug);
export const portraitUrl = (file: string) => `${import.meta.env.BASE_URL}portraits/${file}`;

/**
 * An archival likeness in a fixed slot: a button that opens the enlarged viewer. People without a verified,
 * reusable image get a named placeholder; nothing is generated and no text art is fetched.
 */
export function Portrait({ slug }: { slug: string }) {
  const person = findScientist(slug);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const [readySlug, setReadySlug] = useState<string | null>(null);
  const [viewing, setViewing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  // Once the viewer has left the DOM (the page is inert until then), focus returns to the portrait that opened it.
  useEffect(() => {
    if (viewing) opened.current = true;
    else if (opened.current) {
      opened.current = false;
      trigger.current?.focus({ preventScroll: true });
    }
  }, [viewing]);
  const name = person ? scientistText(slug, 'name', person.name) : slug;
  const image = person?.portrait && failedImage !== slug ? person.portrait : null;
  const src = image ? portraitUrl(image.file) : '';
  return (
    <figure className="portrait" data-slug={slug} data-state={image ? 'image' : 'placeholder'} style={{ ['--cols' as string]: PORTRAIT.columns, ['--lines' as string]: PORTRAIT.lines }}>
      {image ? (
        <button
          ref={trigger}
          type="button"
          className="portrait-art portrait-image-slot portrait-trigger"
          data-ready={readySlug === slug}
          aria-haspopup="dialog"
          aria-label={t(`View portrait: ${name}`, `Открыть портрет: ${name}`)}
          onClick={() => setViewing(true)}
        >
          <img
            key={slug}
            className="portrait-image"
            src={src}
            width={480}
            height={600}
            alt=""
            ref={(el) => { if (el?.complete && el.naturalWidth) setReadySlug(slug); }}
            onLoad={() => setReadySlug(slug)}
            onError={() => { setViewing(false); setFailedImage(slug); }}
          />
          <span className="portrait-slice portrait-slice--a" aria-hidden="true" style={{ backgroundImage: `url(${src})` }} />
          <span className="portrait-slice portrait-slice--b" aria-hidden="true" style={{ backgroundImage: `url(${src})` }} />
          <span className="portrait-zoom-hint" aria-hidden="true"><Maximize2 size={10} /></span>
        </button>
      ) : (
        <div className="portrait-art portrait-placeholder" aria-hidden="true">
          <span>{initials(name)}</span>
          <small>{t('portrait', 'портрет')}</small>
        </div>
      )}
      <figcaption>
        <b>{name}</b> {person && <span className="portrait-years">{person.years}</span>}
        {person && <span className="portrait-line"><MathText text={scientistText(slug, 'contribution', person.contribution)} /></span>}
        {image && person && <PortraitAttribution person={person} />}
      </figcaption>
      {viewing && person && image && (
        <PortraitViewer
          person={person}
          src={src}
          onClose={() => setViewing(false)}
        />
      )}
    </figure>
  );
}
export function PortraitAttribution({ person }: { person: Scientist }) {
  const portrait = person.portrait;
  if (!portrait) return null;
  return <span className="portrait-attribution" translate="no">{portrait.author}, {portrait.date} · <a href={portrait.source} target="_blank" rel="noreferrer">{portrait.sourceLabel ?? 'Wikimedia Commons'}</a> · {portrait.licenseUrl ? <a href={portrait.licenseUrl} target="_blank" rel="noreferrer">{portrait.license}</a> : portrait.license}{portrait.changes && <> · {portrait.changes}</>}</span>;
}
const initials = (name: string) =>
  name
    .replace(/\(.*?\)/g, '')
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w) && !/^(de|von|van|le|la)$/.test(w))
    .map((w) => w[0])
    .slice(0, 3)
    .join('');
