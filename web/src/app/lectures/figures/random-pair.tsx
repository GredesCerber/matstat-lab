import { useMemo, useRef } from 'react';
import { PALETTE } from './specs.mjs';
import { dec, int, t, texDec } from '../../i18n-core';
import {
  conditional, jointCdf, mapDraws, mapLaw, mapPoint, meanSd, pairLaw, pairs, regressionAngle, strip, stripHalf, vectorStats,
  type MapLaw, type PairLaw, type PairParams,
} from './pair-model.mjs';
import { Label, lerp, rgba, shownCount, useCanvasLoop, useThrottledReport, useSteadyState, type FigureProps, type Frame } from './kit';

/**
 * A random pair (L6). One layout for every beat: the pairs in the middle, the law of X below, the law of Y at the right.
 * Beat "map": Y = φ(X), every point lies on the curve; a lit strip of X carries its probability to a strip of Y.
 * Beat "joint": the cloud and its two shadows; the lit quadrant is the event {X < x, Y < y}.
 * Beat "slice": the points over a narrow strip of X; their heights are the conditional law of Y.
 * Beat "signs": the lines of the means cut the cloud into quadrants; the sign of the product of the deviations.
 * Beat "lines": the two regression lines, from the law and from the points.
 * The points are those of the Scatter and Transform stations (same seed and streams).
 */
const BINS = 30;
type Data = { xs: ArrayLike<number>; ys: ArrayLike<number> };
type Sim = { key: string; clock: number; count: number; acc: number };
type Opts = { x: number; y: number; n: number; pair: PairParams };
type Live = { beat: string; hot: string | null; reduced: boolean; data: Data; law: PairLaw; map: MapLaw; opts: Opts };

export function RandomPair({ beat, params, seed, hot, playing, reduced, runKey, onResults }: FigureProps) {
  const n = Math.round(params.n), phi = Math.round(params.phi);
  // the matching problem (mode 2 of the station) has no cloud of its own
  const mode = Math.round(params.mode) === 2 ? 0 : Math.round(params.mode);
  const { rho, s1, s2, alpha, beta, lambda, x, y } = params, isMap = beat === 'map';
  const pair = useMemo<PairParams>(() => ({ mode, rho, s1, s2 }), [mode, rho, s1, s2]);
  const law = useMemo(() => pairLaw(pair), [pair]);
  const map = useMemo(() => mapLaw({ phi, alpha, beta, lambda }), [phi, alpha, beta, lambda]);
  const data = useMemo<Data>(() => (isMap ? mapDraws(map, seed, n) : pairs({ ...pair, n }, seed)), [isMap, map, pair, seed, n]);
  const Fxy = useMemo(() => (mode === 0 ? jointCdf(x, y, pair) : null), [mode, x, y, pair]);
  const key = `${isMap}|${seed}|${n}|${isMap ? [phi, alpha, beta, lambda] : [mode, rho, s1, s2]}|${runKey}`;
  const sim = useRef<Sim | null>(null);
  if (!sim.current || sim.current.key !== key) sim.current = { key, clock: 0, count: 0, acc: 0 };
  const live = useRef<Live>(null!);
  live.current = { beat, hot, reduced, data, law, map, opts: { x, y, n, pair } };
  const [shown, setShown] = useSteadyState({ count: 0 });

  useThrottledReport((): Record<string, number | null> => {
    const c = sim.current!.count, { xs, ys } = data;
    setShown({ count: c });
    if (isMap) {
      const p = mapPoint(map, x);
      let below = 0;
      if (p.y != null) for (let i = 0; i < c; i++) if (ys[i] < p.y) below++;
      return { ymap: p.y, fx: p.fx, dphi: p.d, fy: p.fy, FY: p.y == null ? null : map.cdfY(p.y), FYn: c && p.y != null ? below / c : null, count: c };
    }
    const st = c > 2 ? vectorStats(Array.prototype.slice.call(xs, 0, c), Array.prototype.slice.call(ys, 0, c)) : null;
    let q = 0;
    for (let i = 0; i < c; i++) if (xs[i] < x && ys[i] < y) q++;
    const cond = conditional(x, pair), seen = meanSd(strip(xs, ys, x, stripHalf(law.sx), c));
    return {
      Fxy, Fn: c ? q / c : null, condM: cond?.mean ?? null, condS: cond?.sd ?? null, condMn: seen.mean, condSn: seen.sd,
      cov: law.cov, covn: st?.cov ?? null, dsum: law.sumVar, r: law.r, rn: st?.r ?? null, slope: law.slope, slopen: st?.slopeYonX ?? null,
      slopexy: law.slopeXY, angle: law.angle, anglen: st ? regressionAngle(st.r, st.sx, st.sy) : null, count: c,
    };
  }, onResults, 120, playing);

  const canvas = useCanvasLoop((f) => frame(sim.current!, live.current, f), playing);
  const curve = [`Y = ${alpha === 1 ? '' : texDec(String(alpha))}X + 1`, 'Y = e^{X}', `Y = e^{-${beta === 1 ? '' : texDec(String(beta))}X}`, 'Y = X^2'][phi];
  const caption = isMap ? t(`${int(shown.count)} values, $${curve}$`, `${int(shown.count)} значений, $${curve}$`)
    : t(`${int(shown.count)} pairs $(X, Y)$`, `${int(shown.count)} пар $(X, Y)$`);
  return (
    <div className="figure figure--pair" data-beat={beat}>
      <canvas ref={canvas} className="figure-canvas" role="img" aria-label={isMap
        ? t('A function of a random variable: the law of X below, the law of Y at the right.', 'Функция случайной величины: закон X снизу, закон Y справа.')
        : t(`Pairs of random values, correlation ${law.r.toFixed(2)}.`, `Пары случайных значений, коэффициент корреляции ${dec(law.r.toFixed(2))}.`)} />
      <Label x={PX0} y={0.03}>{caption}</Label>
      <Label x={0.98} y={0.03} align="end" className="est-violet">{beat === 'slice' ? t('law of $Y$ in the strip', 'закон $Y$ в полосе') : t('law of $Y$', 'закон $Y$')}</Label>
      <Label x={0.98} y={0.86} align="end" className="est-violet">{t('law of $X$', 'закон $X$')}</Label>
    </div>
  );
}

// ---------------------------------------------------------------- coordinates
const PX0 = 0.1, PX1 = 0.72, PY0 = 0.12, PY1 = 0.74, RX0 = 0.76, RX1 = 0.97, BY0 = 0.79, BY1 = 0.94;

function windowOf(o: Live): [number, number, number, number] {
  if (o.beat === 'map') {
    const [a, b] = o.map.domain, ends = [o.map.map(a), o.map.map(b)];
    const hi = Math.min(Math.max(...ends), o.map.range[1]), lo = Math.min(...ends, 0);
    return [a, b, lo, hi + (hi - lo) * 0.04];
  }
  const { mode, s1, s2 } = o.opts.pair;
  // one scale for both axes, so that a wider spread looks wider
  if (mode === 0) { const v = 3.4 * Math.max(1, s1, s2); return [-v, v, -v, v]; }
  if (mode === 3) return [-2.3, 2.3, -0.8, 4.8];
  return [-1.4, 1.4, -1.4, 1.4];
}

function frame(s: Sim, o: Live, f: Frame) {
  const { ctx, w, h, dt } = f, { data, law, beat, hot } = o, { x, y, n, pair } = o.opts;
  s.clock += dt;
  if (o.reduced) s.count = n;
  else if (s.count < n) {
    s.acc += dt * Math.min(n / 1.2, 6 * 2.2 ** (s.clock * 2));
    const add = Math.floor(s.acc);
    s.acc -= add;
    s.count = Math.min(n, s.count + add);
  }
  const [x0, x1, y0, y1] = windowOf(o), c = s.count, { xs, ys } = data;
  const X = (v: number) => w * lerp(PX0, PX1, (v - x0) / (x1 - x0)), Y = (v: number) => h * lerp(PY1, PY0, (v - y0) / (y1 - y0));
  const left = w * PX0, right = w * PX1, top = h * PY0, base = h * PY1;
  const clip = (draw: () => void) => { ctx.save(); ctx.beginPath(); ctx.rect(left, top, right - left, base - top); ctx.clip(); draw(); ctx.restore(); };
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(left + 0.5, top + 0.5, right - left, base - top);

  // ---- the lit part of the plane
  const isMap = beat === 'map', half = isMap ? (x1 - x0) * 0.03 : stripHalf(law.sx);
  const point = isMap ? mapPoint(o.map, x) : null;
  const band: [number, number] | null = isMap && point?.y != null
    ? [o.map.map(Math.max(x - half, o.map.normal ? -Infinity : 0)), o.map.map(x + half)].sort((a, b) => a - b) as [number, number] : null;
  clip(() => {
    if (beat === 'joint') {
      ctx.fillStyle = rgba(PALETTE.signal, hot === 'Fxy' || hot === 'Fn' ? 0.24 : 0.12);
      ctx.fillRect(left, Y(y), X(x) - left, base - Y(y));
      line(ctx, X(x), top, X(x), base, PALETTE.signal, 1.4);
      line(ctx, left, Y(y), right, Y(y), PALETTE.signal, 1.4);
    }
    if (beat === 'slice' || band) {
      ctx.fillStyle = rgba(PALETTE.signal, 0.16);
      ctx.fillRect(X(x - half), top, X(x + half) - X(x - half), base - top);
    }
    if (band) {
      ctx.fillStyle = rgba(PALETTE.violet, 0.2);
      ctx.fillRect(left, Y(band[1]), right - left, Y(band[0]) - Y(band[1]));
    }
    if (beat === 'signs') {
      line(ctx, X(law.mx), top, X(law.mx), base, rgba(PALETTE.ink, 0.6), 1, [4, 4]);
      line(ctx, left, Y(law.my), right, Y(law.my), rgba(PALETTE.ink, 0.6), 1, [4, 4]);
    }
    // ---- the points
    const drawn = Math.min(c, shownCount(n, 300));
    for (let i = 0; i < drawn; i++) {
      const lit = beat === 'joint' ? xs[i] < x && ys[i] < y : beat === 'slice' ? Math.abs(xs[i] - x) < half : false;
      const plus = beat === 'signs' && (xs[i] - law.mx) * (ys[i] - law.my) > 0;
      ctx.fillStyle = beat === 'signs' ? (plus ? rgba(PALETTE.mint, 0.75) : rgba(PALETTE.coral, 0.75)) : lit ? PALETTE.signal : 'rgba(244,244,242,0.42)';
      const r = lit ? 3 : 2.2;
      ctx.fillRect(X(xs[i]) - r / 2, Y(ys[i]) - r / 2, r, r);
    }
    if (isMap) {
      ctx.strokeStyle = PALETTE.cyan;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i <= 200; i++) { const v = lerp(x0, x1, i / 200); i ? ctx.lineTo(X(v), Y(o.map.map(v))) : ctx.moveTo(X(v), Y(o.map.map(v))); }
      ctx.stroke();
      if (point?.y != null) dot(ctx, X(x), Y(point.y));
    }
    if (beat === 'slice') { const m = conditional(x, pair); if (m) dot(ctx, X(x), Y(m.mean)); }
    if (beat === 'lines') {
      // Y on X from the law and from the points; X on Y is drawn as x(y)
      const on = (k: number, mx: number, my: number, colour: string, wide: number, dash: number[] = []) => line(ctx, X(x0), Y(my + k * (x0 - mx)), X(x1), Y(my + k * (x1 - mx)), colour, wide, dash);
      const by = (k: number, mx: number, my: number, colour: string, wide: number, dash: number[] = []) => line(ctx, X(mx + k * (y0 - my)), Y(y0), X(mx + k * (y1 - my)), Y(y1), colour, wide, dash);
      if (c > 2) {
        const st = vectorStats(Array.prototype.slice.call(xs, 0, c), Array.prototype.slice.call(ys, 0, c));
        on(st.slopeYonX, st.mx, st.my, rgba(PALETTE.ink, 0.8), 1.2, [5, 4]);
        by(st.slopeXonY, st.mx, st.my, rgba(PALETTE.ink, 0.8), 1.2, [5, 4]);
      }
      on(law.slope, law.mx, law.my, PALETTE.signal, hot === 'slope' ? 3.2 : 2.2);
      by(law.slopeXY, law.mx, law.my, PALETTE.cyan, hot === 'slopexy' ? 3.2 : 2.2);
    }
  });
  if (beat === 'signs') {
    for (const [sx, sy, sign] of [[1, 1, '+'], [0, 0, '+'], [0, 1, '−'], [1, 0, '−']] as const)
      small(ctx, sign, sx ? right - 14 : left + 14, sy ? top + 22 : base - 10, 'center', sign === '+' ? PALETTE.mint : PALETTE.coral, 20);
  }
  if (beat === 'lines') {
    // in the corner that the cloud leaves free
    const at = law.r < 0 ? base - 26 : top + 18;
    small(ctx, t('Y on X', 'Y на X'), left + 8, at, 'left', PALETTE.signal, 12);
    small(ctx, t('X on Y', 'X на Y'), left + 8, at + 16, 'left', PALETTE.cyan, 12);
  }
  ticks(x0, x1).forEach((v) => small(ctx, num(v), X(v), base + 13, 'center'));
  ticks(y0, y1).forEach((v) => small(ctx, num(v), left - 5, Y(v) + 4, 'right'));

  // ---- the law of X below, the law of Y at the right
  const cx = bins(xs, c, x0, x1), sliceY = beat === 'slice' ? strip(xs, ys, x, half, c) : null;
  const cy = sliceY ? bins(sliceY, sliceY.length, y0, y1) : bins(ys, c, y0, y1);
  const wx = (x1 - x0) / BINS, wy = (y1 - y0) / BINS;
  const pdfX = density(o, 'x'), pdfY = density(o, 'y'), b1 = h * BY1, r0 = w * RX0;
  const inX = (v: number) => (beat === 'joint' ? v < x : beat === 'slice' || band ? Math.abs(v - x) < Math.max(half, wx / 2) : false);
  const inY = (v: number) => (beat === 'joint' ? v < y : beat === 'slice' ? true : band ? v > Math.min(band[0], (band[0] + band[1] - wy) / 2) && v < Math.max(band[1], (band[0] + band[1] + wy) / 2) : false);
  const peak = (hist: number[], pdf: ((v: number) => number) | null, a: number, step: number) => {
    let m = 1e-9;
    for (let i = 0; i < BINS; i++) m = Math.max(m, pdf ? Math.min(pdf(a + (i + 0.5) * step), 1e3) : hist[i]);
    // a narrow conditional density may stand between two bin centres
    if (pdf && !isMap) for (let i = 0; i <= 400; i++) m = Math.max(m, pdf(a + (i / 400) * BINS * step));
    return m * 1.15;
  };
  const ux = (b1 - h * BY0) / peak(cx, pdfX, x0, wx), uy = (w * RX1 - r0) / peak(cy, pdfY, y0, wy);
  for (let i = 0; i < BINS; i++) {
    const vx = x0 + (i + 0.5) * wx, vy = y0 + (i + 0.5) * wy;
    ctx.fillStyle = inX(vx) ? rgba(PALETTE.signal, 0.75) : rgba(PALETTE.violet, 0.45);
    const hx = Math.min(cx[i] * ux, b1 - h * BY0);
    ctx.fillRect(X(vx - wx / 2) + 0.5, b1 - hx, X(vx + wx / 2) - X(vx - wx / 2) - 1, hx);
    ctx.fillStyle = inY(vy) ? rgba(PALETTE.signal, 0.75) : rgba(PALETTE.violet, 0.45);
    ctx.fillRect(r0, Y(vy + wy / 2) + 0.5, Math.min(cy[i] * uy, w * RX1 - r0), Y(vy - wy / 2) - Y(vy + wy / 2) - 1);
  }
  ctx.strokeStyle = PALETTE.cyan;
  ctx.lineWidth = 1.6;
  if (pdfX) {
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) { const v = lerp(x0, x1, i / 200), q = Math.max(h * BY0, b1 - pdfX(v) * ux); i ? ctx.lineTo(X(v), q) : ctx.moveTo(X(v), q); }
    ctx.stroke();
  }
  if (pdfY) {
    ctx.beginPath();
    for (let i = 1; i < 200; i++) { const v = lerp(y0, y1, i / 200), q = Math.min(w * RX1, r0 + pdfY(v) * uy); i > 1 ? ctx.lineTo(q, Y(v)) : ctx.moveTo(q, Y(v)); }
    ctx.stroke();
  }
  line(ctx, left, b1 + 0.5, right, b1 + 0.5, 'rgba(255,255,255,0.22)', 1);
  line(ctx, r0 - 0.5, top, r0 - 0.5, base, 'rgba(255,255,255,0.22)', 1);
}

/** The exact density of a coordinate where the figure has one: the normal pair, the disc and the maps. */
function density(o: Live, axis: 'x' | 'y'): ((v: number) => number) | null {
  if (o.beat === 'map') return axis === 'x' ? o.map.pdfX : o.map.pdfY;
  const { pair, x } = o.opts, normal = (m: number, sd: number) => (v: number) => Math.exp(-0.5 * ((v - m) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));
  if (o.beat === 'slice' && axis === 'y') { const q = conditional(x, pair); return pair.mode === 0 && q && q.sd > 0 ? normal(q.mean, q.sd) : null; }
  if (pair.mode === 0) return normal(0, axis === 'x' ? pair.s1 : pair.s2);
  if (pair.mode === 1) return (v) => (Math.abs(v) < 1 ? (2 / Math.PI) * Math.sqrt(1 - v * v) : 0);
  return null;
}
/** Histogram heights (densities) of the first `count` values over [a, b]. */
function bins(v: ArrayLike<number>, count: number, a: number, b: number) {
  const out = new Array<number>(BINS).fill(0), step = (b - a) / BINS;
  for (let i = 0; i < count; i++) { const k = Math.floor((v[i] - a) / step); if (k >= 0 && k < BINS) out[k]++; }
  return out.map((q) => (count ? q / (count * step) : 0));
}
function ticks(a: number, b: number) {
  const step = [0.5, 1, 2, 5].find((q) => (b - a) / q <= 7) ?? 10, out: number[] = [];
  for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + 1e-9; v += step) out.push(Math.abs(v) < 1e-9 ? 0 : v);
  return out;
}
const num = (v: number) => dec(String(Math.round(v * 100) / 100)).replace('-', '−');
function dot(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = PALETTE.signal;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}
function line(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, colour: string, width: number, dash: number[] = []) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.setLineDash([]);
}
function small(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, align: CanvasTextAlign, colour = 'rgba(200,200,196,0.75)', size = 11) {
  ctx.font = `${size}px "IBM Plex Mono", monospace`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}
