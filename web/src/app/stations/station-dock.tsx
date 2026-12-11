import { Component, useEffect, useRef, useState, type ReactNode } from 'react';

/** A failing station must never take the scene down with it. */
class StationBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  render() {
    return this.state.error ? <p className="station-status" role="alert">{t('This station failed to render: ', 'Станцию не удалось отрисовать: ')}{this.state.error}</p> : this.props.children;
  }
}
import { ChevronDown, X } from 'lucide-react';
import { t } from '../i18n';

/**
 * A station or drawer opened inside the scene. The scene, the header and the orbit switcher stay
 * visible; only this panel scrolls. Escape or the close button returns to the scene; the scene
 * moves focus back to the card or tool that opened the panel.
 */
export function SceneDock({
  title,
  eyebrow,
  lead,
  side = 'center',
  onClose,
  children,
  testId,
  className,
}: {
  title: string;
  eyebrow?: ReactNode;
  lead?: ReactNode;
  side?: 'center' | 'end';
  onClose: () => void;
  children: ReactNode;
  testId?: string;
  className?: string;
}) {
  const panel = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // #414: the panel body scrolls, and with no scrollbar cue the content below the edge looks like the end of the panel.
  const [more, setMore] = useState(false);
  // #335: a scrolling body must be reachable from the keyboard.
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }, []);
  // #335: the panel is modal. Everything outside it is inert while it is open (only what this effect set is undone).
  useEffect(() => {
    const dock = panel.current;
    if (!dock) return;
    const made: HTMLElement[] = [];
    for (let node: HTMLElement = dock; node.parentElement && node !== document.body; node = node.parentElement) {
      for (const sibling of Array.from(node.parentElement.children)) {
        if (sibling === node || !(sibling instanceof HTMLElement) || sibling.inert || sibling.tagName === 'SCRIPT' || sibling.matches('.lab-bar')) continue; // the top bar keeps the language switch usable
        sibling.inert = true;
        made.push(sibling);
      }
    }
    return () => made.forEach((el) => { el.inert = false; });
  }, []);
  // Tab and Shift+Tab wrap inside the panel; focus never reaches the browser chrome or the page behind.
  useEffect(() => {
    const dock = panel.current;
    if (!dock) return;
    // What Tab can reach: visible, enabled, not inert, and not inside a closed <details> (only its <summary> is reachable).
    const focusables = () =>
      Array.from(dock.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex]'))
        .filter((el) => {
          if (el.tabIndex < 0 || el.hasAttribute('disabled') || el.closest('[inert], [hidden]') || el.getClientRects().length === 0) return false;
          const closed = el.closest('details:not([open])');
          return !closed || el.closest('summary')?.parentElement === closed;
        });
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !dock.contains(active)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && (active === first || active.id === 'dock-title')) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
      // A live station re-renders under the keyboard: when the control that had focus was replaced or disabled in the
      // meantime, the browser moves focus to the page or its chrome. Check again once the key has been handled.
      const shift = e.shiftKey;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!dock.isConnected || dock.contains(document.activeElement)) return;
        const again = focusables();
        (shift ? again[again.length - 1] : again[0])?.focus({ preventScroll: true });
      }));
    };
    // The control that had focus can be replaced or disabled by the live station; focus then falls to <body>.
    // Put it back at once (a mutation callback runs before the next keystroke or paint), not on the next frame.
    let hadFocus = false;
    const onIn = () => { hadFocus = true; };
    const onOut = (e: FocusEvent) => { if (e.relatedTarget instanceof Node && !dock.contains(e.relatedTarget)) hadFocus = false; };
    const keep = new MutationObserver(() => {
      const active = document.activeElement;
      if (!hadFocus || (active && active !== document.body)) return;
      const target = dock.querySelector<HTMLElement>('a[href]:not([inert]), button:not([disabled]), input:not([disabled]), select, textarea, [tabindex="0"], #dock-title');
      target?.focus({ preventScroll: true });
    });
    keep.observe(dock, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'hidden'] });
    dock.addEventListener('focusin', onIn);
    dock.addEventListener('focusout', onOut);
    document.addEventListener('keydown', onTab);
    return () => {
      keep.disconnect();
      dock.removeEventListener('focusin', onIn);
      dock.removeEventListener('focusout', onOut);
      document.removeEventListener('keydown', onTab);
    };
  }, []);
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    let frame = 0, later = 0;
    // Measured after the frame has been laid out: reading scrollHeight inside the frame callback forces that layout early.
    const measure = () => {
      setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
      setScrolls(el.scrollHeight > el.clientHeight + 1);
    };
    const check = () => {
      cancelAnimationFrame(frame);
      clearTimeout(later);
      frame = requestAnimationFrame(() => { later = window.setTimeout(measure, 0); });
    };
    check();
    el.addEventListener('scroll', check, { passive: true });
    // The station swaps its content in after mounting, and charts resize: watch both the box and its content.
    const resize = new ResizeObserver(check);
    resize.observe(el);
    // A chart's marks change on every glide step but never the height of the panel (the svg keeps its box): only changes
    // outside an <svg> can move the content, so those alone re-measure (each measure forces a layout).
    const content = new MutationObserver((records) => {
      if (records.some((r) => !(r.target instanceof Element ? r.target : r.target.parentElement)?.closest('svg'))) check();
    });
    content.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'open', 'hidden'] });
    window.addEventListener('resize', check);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(later);
      el.removeEventListener('scroll', check);
      resize.disconnect();
      content.disconnect();
      window.removeEventListener('resize', check);
    };
  }, []);
  // #497: the cue is a footer, so showing it shortens the body by its height. A focused text field that was just
  // scrolled into view at the body's bottom edge would end up under the new edge: bring it back into view.
  useEffect(() => {
    const el = bodyRef.current;
    const control = document.activeElement;
    if (!more || !el || !(control instanceof HTMLElement) || !el.contains(control) || !control.matches('input, textarea, [contenteditable="true"]')) return;
    control.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [more]);
  useEffect(() => {
    const dock = panel.current;
    const viewport = window.visualViewport;
    if (!dock || !viewport) return;
    const phone = window.matchMedia('(max-width: 760px) and (pointer: coarse)');
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      if (!phone.matches || viewport.scale !== 1) {
        dock.style.removeProperty('--dock-visible-height');
        return;
      }
      dock.style.setProperty('--dock-visible-height', `${viewport.height}px`);
      const control = document.activeElement;
      if (control instanceof HTMLElement && dock.contains(control) && control.matches('input, textarea, [contenteditable="true"]')) {
        frame = requestAnimationFrame(() => control.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
      }
    };
    viewport.addEventListener('resize', fit);
    phone.addEventListener('change', fit);
    dock.addEventListener('focusin', fit);
    fit();
    return () => {
      viewport.removeEventListener('resize', fit);
      phone.removeEventListener('change', fit);
      dock.removeEventListener('focusin', fit);
      cancelAnimationFrame(frame);
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <section ref={panel} className={`scene-dock scene-dock--${side}${className ? ` ${className}` : ''}`} role="dialog" aria-modal="true" aria-labelledby="dock-title" data-testid={testId}>
      <header className="scene-dock-head">
        <div>
          {eyebrow && <p className="edition">{eyebrow}</p>}
          <h2 id="dock-title" tabIndex={-1}>{title}</h2>
          {lead && <p className="scene-dock-lead">{lead}</p>}
        </div>
        <button type="button" className="scene-dock-close" onClick={onClose} aria-label={t(`Close ${title}`, `Закрыть: ${title}`)} title={t('Close (Esc)', 'Закрыть (Esc)')}>
          <X size={17} aria-hidden="true" />
        </button>
      </header>
      <div ref={bodyRef} className="scene-dock-body" tabIndex={scrolls ? 0 : undefined} role={scrolls ? 'region' : undefined} aria-label={scrolls ? t('Panel content', 'Содержимое панели') : undefined}><StationBoundary>{children}</StationBoundary></div>
      {more && (
        <div className="scene-dock-cue" data-testid="scene-dock-cue">
          <span>{t('Scroll down for more', 'Прокрутите вниз')}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </div>
      )}
    </section>
  );
}
