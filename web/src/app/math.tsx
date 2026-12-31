import { Fragment, memo, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import './math.css';
import { mathToPlain, splitEmphasis, splitMath, texToPlain } from './math-text.mjs';

export { mathToPlain, splitEmphasis, splitMath, texToPlain };

const cache = new Map<string, string>();
let renderer: ((tex: string, display: boolean) => string) | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const isReady = () => renderer != null;
// KaTeX is a lazy chunk: fetched at startup, in parallel with the scene, but not part of the entry. Until it arrives a
// formula shows its plain-text form; every mounted formula re-renders typeset once it has.
void import('./katex-render').then((m) => {
  renderer = m.renderTex;
  listeners.forEach((l) => l());
}).catch(() => { /* offline: formulas stay as plain text */ });

/** KaTeX HTML (with MathML for screen readers), or null while KaTeX is still loading. */
function render(tex: string, display: boolean) {
  if (!renderer) return null;
  const key = (display ? 'D' : 'I') + tex;
  let html = cache.get(key);
  if (html == null) {
    html = renderer(tex, display);
    if (cache.size > 2000) cache.clear();
    cache.set(key, html);
  }
  return html;
}

/** An inline formula longer than this many plain characters may not fit a lecture column or a phone (see `.tex-long`). */
const LONG_INLINE = 30;
const isLong = (tex: string) => texToPlain(tex).length > LONG_INLINE;

/** One formula typeset as in a textbook. `display` centres it on its own line at a larger size. */
/** `scrollLabel` (display only, #583): a formula that can scroll sideways is a named, keyboard-focusable region. */
export const Tex = memo(function Tex({ tex, display = false, className, scrollLabel }: { tex: string; display?: boolean; className?: string; scrollLabel?: string }) {
  const ready = useSyncExternalStore(subscribe, isReady, isReady);
  const html = useMemo(() => (ready ? render(tex, display) : null), [ready, tex, display]);
  const Tag = display ? 'div' : 'span';
  const cls = `tex${display ? ' tex-display' : ''}${!display && isLong(tex) ? ' tex-long' : ''}${className ? ' ' + className : ''}`;
  const region = display && scrollLabel ? { tabIndex: 0, role: 'group', 'aria-label': scrollLabel } : {};
  if (html == null) return <Tag className={cls} {...region}>{texToPlain(tex)}</Tag>;
  return <Tag className={cls} {...region} dangerouslySetInnerHTML={{ __html: html }} />;
});

/** Plain text with inline formulas between `$…$` (write `\$` for a dollar sign), and `**bold**` / `*italic*` emphasis (#379).
 * Text without `$` or `*` renders unchanged.
 * Memoized: a chart legend re-renders on every glide step with the same labels. */
export const MathText = memo(function MathText({ text }: { text: ReactNode }): ReactNode {
  if (typeof text !== 'string' || !/[$*]/.test(text)) return text;
  const parts = splitMath(text);
  // The full stop after a long formula stays with it when the formula breaks across lines.
  const stop = (i: number) => (parts[i]?.math && isLong(parts[i].value) && !parts[i + 1]?.math && /^[.,;:!?)]+/.exec(parts[i + 1]?.value ?? '')?.[0]) || '';
  return parts.map((part, i) => {
    if (part.math) return stop(i) ? <span key={i} className="tex-keep"><Tex tex={part.value} />{stop(i)}</span> : <Tex key={i} tex={part.value} />;
    return splitEmphasis(part.value.slice(stop(i - 1).length)).map((p, j) => {
      const key = `${i}-${j}`;
      if (p.kind === 'strong') return <strong key={key}>{p.value}</strong>;
      if (p.kind === 'em') return <em key={key}>{p.value}</em>;
      return <Fragment key={key}>{p.value}</Fragment>;
    });
  });
});

/**
 * A text label inside an SVG chart. Labels with `$…$` are typeset in a foreignObject
 * (anchored like SVG text); plain labels stay as SVG text.
 */
export function SvgMathText({ x, y, text, anchor = 'start', className, width = 320 }: {
  x: number; y: number; text: string; anchor?: 'start' | 'middle' | 'end'; className?: string; width?: number;
}) {
  if (!text.includes('$')) return <text className={className} x={x} y={y} textAnchor={anchor}>{text}</text>;
  const left = anchor === 'start' ? x : anchor === 'middle' ? x - width / 2 : x - width;
  return (
    <foreignObject x={left} y={y - 15} width={width} height={22} className={`svg-math ${className ?? ''}`}>
      <div className={`svg-math-box svg-math-${anchor}`}><span><MathText text={text} /></span></div>
    </foreignObject>
  );
}
