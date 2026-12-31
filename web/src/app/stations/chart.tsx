import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { MathText, SvgMathText, mathToPlain } from '../math';
import type { ChartAxes, Series } from './kernel-contract';
import { lerp, lerpArray } from './surface-math.mjs';
import { formatNumber } from '../number-format.mjs';
import { useTween } from './use-tween';
import { locale, t, useLang } from '../i18n-core';

/** Plain-text forms of labels, each worked out once (a glide renders the chart ~30 times a second with the same labels). */
const plains = new Map<string, string>();
const plain = (text: string) => {
  let out = plains.get(text);
  if (out === undefined) {
    if (plains.size > 500) plains.clear();
    out = mathToPlain(text);
    plains.set(text, out);
  }
  return out;
};

/** "Nice" tick values (1, 2, 2.5, 5 × 10ᵏ) covering [lo, hi]. */
export function ticks(lo: number, hi: number, target = 5) {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const out: number[] = [];
  const first = Math.ceil(lo / step - 1e-9), last = Math.floor(hi / step + 1e-9);
  for (let i = first; i <= last; i++) out.push(Number((i * step).toPrecision(12)) || 0);
  return out;
}
/** Tick labels: each formatted once per language and precision (a glide repeats them), with a reused formatter (#293). */
const tickTexts = new Map<string, string>();
const tickText = (v: number, step: number) => {
  const digits = Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9)));
  const key = `${locale()}|${digits}|${v}`;
  let out = tickTexts.get(key);
  if (out === undefined) {
    if (tickTexts.size > 2000) tickTexts.clear();
    out = formatNumber(v, locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: locale() === 'en-US' }).replace('-', '−');
    tickTexts.set(key, out);
  }
  return out;
};
/** #260: a tick on a log₁₀ axis reads as the value 10^v itself, to two significant digits (lg n = 1.5 reads 32). */
const logTickText = (v: number) => {
  const value = 10 ** v;
  return formatNumber(Number(value.toPrecision(2)), locale(), { maximumSignificantDigits: 2, useGrouping: locale() === 'en-US' }).replace('-', '−');
};

/**
 * One honest chart for contract series: nice ticks, labelled axes, light grid, no smoothing.
 * Kinds: hist (bars on bin starts), pmf (stems), pdf/cdf/line (polylines), ecdf (steps),
 * points, band (area between y and y2), rule (vertical marker at x[0]). `tone` picks the colour.
 */
type Frame = { series: Series[]; ext: [number, number, number, number] | null };
/** Above this many points (without a marker) a points series is drawn as one path; below it, one circle per point. */
const DENSE_POINTS = 150;
const CLOUD_PATHS = 12;
/** A cap below this would leave no room between the axis title and the ticks. */
const MIN_DRAWING_HEIGHT = 140;

/** Axis extents [x0, x1, y0, y1] for a series list, honouring fixed domains; null when there is nothing to plot. */
function extents(series: Series[], dx?: [number, number], dy?: [number, number]): Frame['ext'] {
  const finite = (v: number) => Number.isFinite(v);
  const xs = series.flatMap((s) => (s.x2 ? [...s.x, ...s.x2] : s.x)).filter(finite);
  const ys = series.filter((s) => s.kind !== 'rule').flatMap((s) => [...s.y, ...(s.y2 ?? [])]).filter(finite);
  if (!xs.length) return null;
  const min = (a: number[], d: number) => a.reduce((m, v) => (v < m ? v : m), a.length ? a[0] : d);
  const max = (a: number[], d: number) => a.reduce((m, v) => (v > m ? v : m), a.length ? a[0] : d);
  let [x0, x1] = dx ?? [min(xs, 0), max(xs, 1)];
  let [y0, y1] = dy ?? [Math.min(0, min(ys, 0)), max(ys, 1)];
  if (x0 === x1) [x0, x1] = [x0 - 1, x1 + 1];
  if (y0 === y1) y1 = y0 + 1;
  if (!dy) y1 += (y1 - y0) * 0.06;
  return [x0, x1, y0, y1];
}

/** Glide an array; one that does not move (the bins of a histogram) is the target itself: lerp(a, a, t) is a. */
const glide = (a: number[], b: number[], t: number) => {
  let same = a.length === b.length;
  for (let i = 0; same && i < b.length; i++) same = a[i] === b[i];
  return same ? b : lerpArray(a, b, t);
};

const sameShape = (a: Series, b: Series) =>
  a.id === b.id && a.kind === b.kind && (a.x?.length ?? 0) === (b.x?.length ?? 0) && (a.y?.length ?? 0) === (b.y?.length ?? 0) && (a.y2?.length ?? -1) === (b.y2?.length ?? -1)
  && (a.x2?.length ?? -1) === (b.x2?.length ?? -1);

/** Series whose id and array lengths match the previous frame glide; the rest snap. Null when nothing can glide. */
function mixFrame(from: Frame, to: Frame, t: number): Frame | null {
  if (!from.ext || !to.ext) return null;
  let any = false;
  const series = to.series.map((s, i) => {
    const prev = from.series[i];
    if (!prev || !sameShape(prev, s)) return s;
    any = true;
    return { ...s, x: glide(prev.x, s.x, t), y: glide(prev.y, s.y, t), ...(s.y2 && prev.y2 ? { y2: glide(prev.y2, s.y2, t) } : {}), ...(s.x2 && prev.x2 ? { x2: glide(prev.x2, s.x2, t) } : {}) };
  });
  if (!any) return null;
  const f = from.ext, g = to.ext;
  return { series, ext: [lerp(f[0], g[0], t), lerp(f[1], g[1], t), lerp(f[2], g[2], t), lerp(f[3], g[3], t)] };
}

type Box = { x0: number; x1: number; y0: number; y1: number; W: number; H: number; L: number; R: number; T: number; B: number };
const sameBox = (a: Box, b: Box) =>
  a.x0 === b.x0 && a.x1 === b.x1 && a.y0 === b.y0 && a.y1 === b.y1 && a.W === b.W && a.H === b.H && a.L === b.L && a.R === b.R && a.T === b.T && a.B === b.B;

/** The grid depends on the axes only: while a glide leaves them where they are, its lines are not rebuilt. */
const Grid = memo(function Grid({ x0, x1, y0, y1, W, H, L, R, T, B }: Box) {
  const xt = ticks(x0, x1, 6), yt = ticks(y0, y1, 4);
  const sx = (x: number) => L + ((x - x0) / (x1 - x0)) * (W - L - R);
  const sy = (y: number) => H - B - ((y - y0) / (y1 - y0)) * (H - T - B);
  return (
    <g className="chart-grid" aria-hidden="true">
      {yt.map((v) => <line key={'y' + v} x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} />)}
      {xt.map((v) => <line key={'x' + v} x1={sx(v)} x2={sx(v)} y1={T} y2={H - B} />)}
    </g>
  );
}, sameBox);

type AxesExtra = { xLabel?: string; yLabel?: string; logX?: boolean; logY?: boolean; xTicks?: ChartAxes['xTicks'] };
const Axes = memo(function Axes({ x0, x1, y0, y1, W, H, L, R, T, B, xLabel, yLabel, logX, logY, xTicks }: Box & AxesExtra) {
  useLang(); // tick numbers use the current locale: re-render on a switch
  const xt = ticks(x0, x1, 6), yt = ticks(y0, y1, 4);
  const xs_ = xt.length > 1 ? xt[1] - xt[0] : 1, ys_ = yt.length > 1 ? yt[1] - yt[0] : 1;
  const sx = (x: number) => L + ((x - x0) / (x1 - x0)) * (W - L - R);
  const sy = (y: number) => H - B - ((y - y0) / (y1 - y0)) * (H - T - B);
  return (
    <g className="chart-axis" aria-hidden="true">
      <path d={`M${L},${T}V${H - B}H${W - R}`} />
      {yt.map((v) => <text key={'ty' + v} x={L - 7} y={sy(v) + 3.5} textAnchor="end">{logY ? logTickText(v) : tickText(v, ys_)}</text>)}
      {xTicks
        ? xTicks.filter((tk) => tk.at >= x0 && tk.at <= x1).map((tk) => <text key={'tx' + tk.at} x={sx(tk.at)} y={H - B + 15} textAnchor="middle">{plain(tk.label)}</text>)
        : xt.map((v) => <text key={'tx' + v} x={sx(v)} y={H - B + 15} textAnchor="middle">{logX ? logTickText(v) : tickText(v, xs_)}</text>)}
      {xLabel && <SvgMathText className="chart-title" x={(L + W - R) / 2} y={H - 11} anchor="middle" text={xLabel} />}
      {yLabel && <SvgMathText className="chart-title" x={L - 44} y={16} anchor="start" text={yLabel} />}
    </g>
  );
}, (a, b) => sameBox(a, b) && a.xLabel === b.xLabel && a.yLabel === b.yLabel && a.logX === b.logX && a.logY === b.logY
  && (a.xTicks === b.xTicks || JSON.stringify(a.xTicks) === JSON.stringify(b.xTicks)));

/** The legend names the series, not their numbers: a glide step or a new draw of the same series keeps it as it is. */
const Legend = memo(function Legend({ series }: { series: Series[] }) {
  return (
    <figcaption>
      {series.filter((s, i) => s.label && series.findIndex((t) => t.label === s.label && t.kind === s.kind && t.tone === s.tone) === i).map((s, si) => (
        <span key={s.id + si} className={`chart-key chart-key--${s.kind} tone-${s.tone ?? 'default'}${s.marker ? ` chart-marker--${s.marker}` : ''}`}><i /><MathText text={s.label} /></span>
      ))}
    </figcaption>
  );
}, (a, b) => a.series === b.series || (a.series.length === b.series.length
  && a.series.every((s, i) => { const o = b.series[i]; return s.id === o.id && s.label === o.label && s.kind === o.kind && s.tone === o.tone && s.marker === o.marker; })));

export function Chart({
  series,
  xLabel,
  yLabel,
  height = 260,
  width = 680,
  domain,
  focus,
  log,
  xTicks,
  caption,
}: {
  series: Series[];
  xLabel?: string;
  yLabel?: string;
  /** #260: the kernel plots log₁₀ values on these axes; their ticks read as 10^v. */
  log?: ChartAxes['log'];
  /** #260: names for the ticks of a categorical x axis (one bar per category). */
  xTicks?: ChartAxes['xTicks'];
  /** #260: a sentence under the legend, such as what a simulation does and does not show. */
  caption?: string;
  height?: number;
  /** Maximum drawing width in SVG units; a chart uses the available width up to this limit so labels keep their size. */
  width?: number;
  domain?: { x?: [number, number]; y?: [number, number] };
  /** A series id to light; the others dim while it is set (#128). */
  focus?: string | null;
}) {
  const clip = useId();
  const figureRef = useRef<HTMLElement>(null);
  const [drawingWidth, setDrawingWidth] = useState(width);
  const [drawingHeight, setDrawingHeight] = useState(height);
  const dx0 = domain?.x?.[0], dx1 = domain?.x?.[1], dy0 = domain?.y?.[0], dy1 = domain?.y?.[1];
  const target = useMemo<Frame>(
    () => ({ series, ext: extents(series, dx0 == null || dx1 == null ? undefined : [dx0, dx1], dy0 == null || dy1 == null ? undefined : [dy0, dy1]) }),
    [series, dx0, dx1, dy0, dy1],
  );
  const shown = useTween(target, mixFrame);
  const hasData = Boolean(shown.ext);
  useEffect(() => {
    const figure = figureRef.current;
    if (!hasData || !figure || typeof ResizeObserver === 'undefined') return;

    const updateWidth = (availableWidth: number) => {
      if (!(availableWidth > 0)) return;
      const nextWidth = Math.min(width, Math.floor(availableWidth));
      setDrawingWidth((currentWidth) => currentWidth === nextWidth ? currentWidth : nextWidth);
      // A short screen caps the height of the drawing (scene.css). Draw to that height instead of shrinking the whole
      // picture: the axis labels keep their size, so a projector or a small laptop shows them at 11px and not at 7px.
      const svg = figure.querySelector(':scope > svg');
      const cap = svg ? Number.parseFloat(getComputedStyle(svg).maxHeight) : NaN;
      const nextHeight = Number.isFinite(cap) ? Math.max(MIN_DRAWING_HEIGHT, Math.min(height, Math.floor(cap))) : height;
      setDrawingHeight((currentHeight) => currentHeight === nextHeight ? currentHeight : nextHeight);
    };
    updateWidth(figure.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) updateWidth(entry.contentRect.width);
    });
    observer.observe(figure);
    // The cap follows the window's height, which can change while the figure keeps its size.
    const onResize = () => updateWidth(figure.getBoundingClientRect().width);
    window.addEventListener('resize', onResize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [hasData, width, height]);
  const W = drawingWidth, H = Math.min(height, drawingHeight), L = 52, R = 14, T = yLabel ? 24 : 12, B = xLabel ? 48 : 34;
  const finite = (v: number) => Number.isFinite(v);
  if (!shown.ext) return <p className="chart-empty">{t('No data to plot yet.', 'Данных для графика пока нет.')}</p>;
  const [x0, x1, y0, y1] = shown.ext;
  series = shown.series;
  const sx = (x: number) => L + ((x - x0) / (x1 - x0)) * (W - L - R);
  const sy = (y: number) => H - B - ((y - y0) / (y1 - y0)) * (H - T - B);
  const pts = (s: Series, ys2: number[] = s.y) =>
    s.x.map((x, i) => [x, ys2[i]] as const).filter(([x, y]) => finite(x) && finite(y));
  const poly = (s: Series) => {
    let d = '';
    for (let i = 0; i < s.x.length; i++) {
      const px = s.x[i], py = s.y[i];
      if (finite(px) && finite(py)) d += `${d ? 'L' : 'M'}${sx(px).toFixed(1)},${sy(py).toFixed(1)}`;
    }
    return d;
  };
  const steps = (s: Series) => {
    const p = pts(s);
    if (!p.length) return '';
    let d = `M${sx(x0).toFixed(1)},${sy(0).toFixed(1)}`;
    for (const [x, y] of p) d += `H${sx(x).toFixed(1)}V${sy(y).toFixed(1)}`;
    return d + `H${sx(x1).toFixed(1)}`;
  };
  const base = sy(Math.max(y0, Math.min(0, y1)));
  const label = series.map((s) => plain(s.label ?? s.id)).join(', ');
  return (
    <figure className="chart" ref={figureRef}>
      <svg viewBox={`0 0 ${W} ${H}`} data-focus={focus && series.some((s) => s.id === focus) ? focus : undefined} role="img" aria-label={`${label}${xLabel ? t(` against ${plain(xLabel)}`, ` по оси ${plain(xLabel)}`) : ''}`}>
        <defs>
          <clipPath id={clip}>
            <rect x={L} y={T} width={W - L - R} height={H - T - B} />
          </clipPath>
        </defs>
        <Grid x0={x0} x1={x1} y0={y0} y1={y1} W={W} H={H} L={L} R={R} T={T} B={B} />
        <g clipPath={`url(#${clip})`}>
          {series.map((s, si) => {
            const cls = `chart-series chart-series--${s.kind} tone-${s.tone ?? 'default'}${s.thin ? ' chart-series--thin' : ''}${focus && s.id === focus ? ' chart-series--lit' : ''}`;
            if (s.kind === 'band' && s.y2) {
              const up = pts(s, s.y2), lo = pts(s);
              if (!up.length) return null;
              const d = up.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x)},${sy(y)}`).join('') +
                [...lo].reverse().map(([x, y]) => `L${sx(x)},${sy(y)}`).join('') + 'Z';
              return <path key={s.id + si} className={cls} d={d} />;
            }
            if (s.kind === 'hist') {
              const p = pts(s);
              const w = p.length > 1 ? sx(p[1][0]) - sx(p[0][0]) : 6;
              return <g key={s.id + si} className={cls}>{p.map(([x, y], i) => {
                const top = sy(y);
                return <rect key={i} x={sx(x) + 0.5} y={Math.min(base, top)} width={Math.max(0.5, w - 1)} height={Math.abs(base - top)} />;
              })}</g>;
            }
            if (s.kind === 'pmf') {
              const p = pts(s).filter(([x]) => x >= x0 && x <= x1);
              const r = p.length > 80 ? 0 : 2.2;
              return <g key={s.id + si} className={cls}>{p.map(([x, y], i) => (
                <g key={i}><line x1={sx(x)} x2={sx(x)} y1={base} y2={sy(y)} />{r > 0 && <circle cx={sx(x)} cy={sy(y)} r={r} />}</g>
              ))}</g>;
            }
            if (s.kind === 'points') {
              const p = pts(s);
              // A dense cloud is drawn as round dots (a zero-length segment each) in CLOUD_PATHS paths, point i in path
              // i mod CLOUD_PATHS: a few elements to update per glide step instead of hundreds of circles, which made every
              // frame of a glide a full style and paint pass. Dots in different paths still add up where the cloud is dense.
              if (!s.marker && p.length > DENSE_POINTS) {
                const d = Array.from({ length: CLOUD_PATHS }, () => '');
                p.forEach(([x, y], i) => (d[i % CLOUD_PATHS] += `M${sx(x).toFixed(1)},${sy(y).toFixed(1)}h0`));
                return <g key={s.id + si} className={`${cls} chart-series--cloud`}>{d.map((path, i) => <path key={i} d={path} />)}</g>;
              }
              return <g key={s.id + si} className={`${cls}${s.marker ? ` chart-marker--${s.marker}` : ''}`}>{p.map(([x, y], i) => <circle key={i} cx={sx(x)} cy={sy(y)} r={s.marker ? 3.6 : 1.8} />)}</g>;
            }
            if (s.kind === 'bar') {
              // #260: one bar per x, from y to y2 (or from 0 to y); bars of several series on the same x stack.
              const xs = s.x.filter(finite);
              let gap = Infinity;
              for (let i = 1; i < xs.length; i++) gap = Math.min(gap, Math.abs(sx(xs[i]) - sx(xs[i - 1])));
              const w = Math.min(64, Number.isFinite(gap) ? gap * 0.55 : (W - L - R) * 0.2);
              return <g key={s.id + si} className={cls}>{s.x.map((x, i) => {
                const lo = s.y2 ? s.y[i] : 0, hi = s.y2 ? s.y2[i] : s.y[i];
                if (!finite(x) || !finite(lo) || !finite(hi)) return null;
                const top = sy(Math.max(lo, hi)), bottom = sy(Math.min(lo, hi));
                return <rect key={i} x={sx(x) - w / 2} y={top} width={w} height={Math.max(0.5, bottom - top)} />;
              })}</g>;
            }
            if (s.kind === 'segment') {
              // #262: one line per i, from (x, y) to (x2, y2), as the intervals of a confidence ladder.
              return <g key={s.id + si} className={cls}>{s.x.map((x, i) => {
                const xb = s.x2?.[i] ?? x, ya = s.y[i], yb = s.y2?.[i] ?? ya;
                if (!finite(x) || !finite(xb) || !finite(ya) || !finite(yb)) return null;
                return <line key={i} x1={sx(x)} x2={sx(xb)} y1={sy(ya)} y2={sy(yb)} />;
              })}</g>;
            }
            if (s.kind === 'rule') return <g key={s.id + si} className={cls}>{s.x.filter(finite).map((x, i) => <line key={i} x1={sx(x)} x2={sx(x)} y1={T} y2={H - B} />)}</g>;
            return <path key={s.id + si} className={cls} d={s.kind === 'ecdf' ? steps(s) : poly(s)} />;
          })}
        </g>
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} W={W} H={H} L={L} R={R} T={T} B={B} xLabel={xLabel} yLabel={yLabel} logX={log?.x} logY={log?.y} xTicks={xTicks} />
      </svg>
      <Legend series={series} />
      {caption && <p className="chart-caption"><MathText text={caption} /></p>}
    </figure>
  );
}
