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
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = Array.from(dock.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex]'))
        .filter((el) => el.tabIndex >= 0 && !el.hasAttribute('disabled') && !el.closest('[inert], [hidden]') && el.getClientRects().length > 0);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !dock.contains(active)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && (active === first || active.id === 'dock-title')) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onTab);
    return () => document.removeEventListener('keydown', onTab);
  }, []);
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
        setScrolls(el.scrollHeight > el.clientHeight + 1);
      });
    };
    check();
    el.addEventListener('scroll', check, { passive: true });
    // The station swaps its content in after mounting, and charts resize: watch both the box and its content.
    const resize = new ResizeObserver(check);
    resize.observe(el);
    const content = new MutationObserver(check);
    content.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'open', 'hidden'] });
    window.addEventListener('resize', check);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', check);
      resize.disconnect();
      content.disconnect();
      window.removeEventListener('resize', check);
    };
  }, []);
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
