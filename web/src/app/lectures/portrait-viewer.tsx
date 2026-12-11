import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ZoomIn, Minimize2 } from 'lucide-react';
import { useStationReducedMotion } from '../motion-preference';
import { MathText } from '../math';
import { scientistText, t } from '../i18n';
import { PortraitAttribution } from './portrait';
import type { Scientist } from './script';

const EXIT_MS = 180;
const KIND: Record<string, [string, string]> = {
  photograph: ['Photograph', 'Фотография'],
  painting: ['Painting', 'Картина'],
  engraving: ['Engraving', 'Гравюра'],
  drawing: ['Drawing', 'Рисунок'],
  lithograph: ['Lithograph', 'Литография'],
  portrait: ['Portrait', 'Портрет'],
  etching: ['Etching', 'Офорт'],
};

/**
 * The enlarged archival portrait: a native modal <dialog> (top layer, inert page, focus kept inside), opened and
 * closed with a short fade and a slight settle. Escape, the close button and the backdrop close it; focus goes back
 * to the portrait that opened it. While open it keeps its keystrokes away from the lecture and dock shortcuts.
 */
export function PortraitViewer({ person, src, onClose }: { person: Scientist; src: string; onClose: () => void }) {
  const reduced = useStationReducedMotion();
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const imageEl = useRef<HTMLImageElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);
  const downOnBackdrop = useRef(false);
  const timer = useRef(0);
  const [phase, setPhase] = useState<'enter' | 'open' | 'closing'>('enter');
  const [zoomed, setZoomed] = useState(false);
  const titleId = useId();
  const portrait = person.portrait!;
  const name = scientistText(person.slug, 'name', person.name);
  const more = person.more ? scientistText(person.slug, 'more', person.more) : null;
  const kindNames = KIND[portrait.kind];
  const kind = kindNames ? t(kindNames[0], kindNames[1]) : portrait.kind;

  const requestClose = useRef(() => {});
  requestClose.current = () => {
    if (closing.current) return;
    closing.current = true;
    setPhase('closing');
    timer.current = window.setTimeout(onClose, reduced ? 0 : EXIT_MS);
  };

  useEffect(() => {
    const el = dialog.current!;
    if (!el.open) el.showModal();
    closeButton.current?.focus({ preventScroll: true });
    const frame = requestAnimationFrame(() => setPhase((p) => (p === 'enter' ? 'open' : p)));
    // Lecture, dock and presenter shortcuts listen on window/document: keep every key here.
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        requestClose.current();
      } else if (e.key === 'Tab') {
        // Wrap inside the viewer (the page behind is inert), instead of leaving for the browser chrome.
        const items = [...el.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]')];
        const first = items[0], last = items[items.length - 1];
        const active = document.activeElement;
        if (!items.length) e.preventDefault();
        else if (e.shiftKey && (active === first || !el.contains(active))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (active === last || !el.contains(active))) { e.preventDefault(); first.focus(); }
      }
    };
    const onNavigate = () => {
      clearTimeout(timer.current);
      closing.current = true;
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('hashchange', onNavigate);
    window.addEventListener('popstate', onNavigate);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer.current);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('hashchange', onNavigate);
      window.removeEventListener('popstate', onNavigate);
      if (el.open) el.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const imageLeft = useRef<number | null>(null);
  // The stage re-aligns from centre to start when zoomed; slide the picture there instead of jumping.
  useLayoutEffect(() => {
    const img = imageEl.current;
    const from = imageLeft.current;
    imageLeft.current = null;
    if (!img || from == null || reduced) return;
    const dx = from - img.getBoundingClientRect().left;
    if (!dx) return;
    img.style.transition = 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)';
    img.style.translate = `${dx}px 0`;
    void img.offsetWidth;
    img.style.transition = '';
    img.style.translate = '';
  }, [zoomed, reduced]);
  const setZoom = (on: boolean) => {
    if (on !== zoomed) imageLeft.current = imageEl.current?.getBoundingClientRect().left ?? null;
    setZoomed(on);
    if (!on && stage.current) stage.current.scrollTo(0, 0);
  };

  return createPortal(
    <dialog
      ref={dialog}
      className="portrait-viewer"
      data-phase={phase}
      data-motion={reduced ? 'reduced' : 'full'}
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); requestClose.current(); }}
      onPointerDown={(e) => { downOnBackdrop.current = e.target === e.currentTarget; }}
      onClick={(e) => {
        const direct = downOnBackdrop.current && e.target === e.currentTarget;
        downOnBackdrop.current = false;
        if (direct) requestClose.current();
      }}
    >
      <div className="portrait-viewer-panel">
        <header className="portrait-viewer-head">
          <div className="portrait-viewer-title">
            <h2 id={titleId}>{name}</h2>
            <span className="portrait-viewer-years">{person.years}</span>
          </div>
          <div className="portrait-viewer-tools">
            <button type="button" aria-pressed={zoomed} aria-label={t('Enlarge portrait', 'Увеличить портрет')} onClick={() => setZoom(true)}><ZoomIn size={16} aria-hidden="true" /></button>
            <button type="button" aria-pressed={!zoomed} aria-label={t('Fit portrait', 'Показать целиком')} onClick={() => setZoom(false)}><Minimize2 size={16} aria-hidden="true" /></button>
            <button type="button" ref={closeButton} aria-label={t('Close portrait', 'Закрыть портрет')} onClick={() => requestClose.current()}><X size={16} aria-hidden="true" /></button>
          </div>
        </header>
        <div ref={stage} className="portrait-viewer-stage" data-zoomed={zoomed} tabIndex={0} role="group" aria-label={t(`Portrait of ${name}`, `Портрет: ${name}`)}>
          <img ref={imageEl} className="portrait-viewer-image" src={src} width={480} height={600} alt={`${kind}: ${name}`} draggable={false} />
        </div>
        <div className="portrait-viewer-caption">
          <p className="portrait-viewer-kind">{kind}</p>
          <p><MathText text={scientistText(person.slug, 'contribution', person.contribution)} /></p>
          {more && <p className="portrait-viewer-more"><MathText text={more} /></p>}
          {portrait.note === 'identity-disputed' && (
            <p className="portrait-viewer-note">{t('Identity disputed: this widely reproduced likeness is only traditionally attributed to Bayes and may depict someone else.', 'Личность спорна: этот широко тиражируемый портрет лишь традиционно приписывают Байесу, на нём может быть другой человек.')}</p>
          )}
          <PortraitAttribution person={person} />
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
