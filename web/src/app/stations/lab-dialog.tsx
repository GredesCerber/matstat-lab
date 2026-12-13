import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { t } from '../i18n';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/**
 * A modal dialog over a station (#269 journal, #271 key list), inside the station's own panel. Escape or the close
 * button closes it and focus returns to what had it before; Tab stays inside; no key reaches the lab behind it, so
 * the projector keys do not run the experiment while the dialog is open.
 */
export function LabDialog({ title, onClose, children, testId, wide = false }: {
  title: string; onClose: () => void; children: ReactNode; testId?: string; wide?: boolean;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    box.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    return () => {
      // Back to the control that opened the dialog, if it is still there; the page itself otherwise.
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close.current();
      return;
    }
    if (e.key === 'Tab' && box.current) {
      const items = Array.from(box.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
      const first = items[0], last = items[items.length - 1];
      const active = document.activeElement;
      if (!items.length) e.preventDefault();
      else if (e.shiftKey && (active === first || !box.current.contains(active) || active === box.current.querySelector('h2'))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (active === last || !box.current.contains(active))) { e.preventDefault(); first.focus(); }
    }
    // The lab behind the dialog never sees its keys (the station's own panel listens on the document and window).
    e.stopPropagation();
  };
  return (
    <div className="lab-dialog-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className={`lab-dialog${wide ? ' lab-dialog--wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id} data-testid={testId} onKeyDown={onKeyDown}>
        <header className="lab-dialog-head">
          <h2 id={id} tabIndex={-1}>{title}</h2>
          <button type="button" className="lab-dialog-close" onClick={onClose} aria-label={t(`Close ${title}`, `Закрыть: ${title}`)} title={t('Close (Esc)', 'Закрыть (Esc)')}>
            <X size={16} aria-hidden />
          </button>
        </header>
        <div className="lab-dialog-body">{children}</div>
      </div>
    </div>
  );
}
