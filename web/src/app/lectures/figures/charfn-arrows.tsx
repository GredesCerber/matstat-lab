import { useMemo, useRef } from 'react';
import { PALETTE } from './specs.mjs';
import { t, texDec } from '../../i18n-core';
import { arrowsFrom, bernoulliValues } from './charfn-model.mjs';
import { Label, rgba, useCanvasLoop, useSteadyState, useThrottledReport, type FigureProps, type Frame } from './kit';

/**
 * Lecture 9, step 1 (#397): every value x_j of a Bernoulli sample is a unit arrow e^{itx_j}, turned by the angle tx_j.
 * Their mean (the bold arrow) is the empirical φ̂(t); the ring is the exact φ(t) = q + p·e^{it}. While the figure plays,
 * t swings between −t and t, so the arrows visibly turn; the typed t is where the swing starts and is shown when it stops.
 */
const SWEEP = 12; // seconds for one swing of t
type Shown = { t: number; re: number; im: number; exRe: number; exIm: number };
type Live = { p: number; n: number; seed: number; T: number; playing: boolean; reduced: boolean; key: string };

export function CharfnArrows({ params, seed, playing, reduced, runKey, onResults }: FigureProps) {
  const p = params.p, n = Math.round(params.n), T = params.t;
  const xs = useMemo(() => bernoulliValues(p, n, seed), [p, n, seed]);
  const clock = useRef({ key: '', at: 0 });
  const shown = useRef<Shown>({ t: T, re: 1, im: 0, exRe: 1, exIm: 0 });
  const live = useRef<Live>({ p, n, seed, T, playing, reduced, key: '' });
  live.current = { p, n, seed, T, playing, reduced, key: `${seed}|${p}|${n}|${T}|${runKey}` };
  const [view, setView] = useSteadyState<Shown>(shown.current);

  useThrottledReport(() => {
    setView({ ...shown.current });
    const v = shown.current;
    return { t: v.t, re: v.re, im: v.im, exRe: v.exRe, exIm: v.exIm, n };
  }, onResults, 120, playing);

  const canvas = useCanvasLoop((f) => draw(f, xs, live.current, clock.current, shown.current), playing);
  const c = (re: number, im: number) => `${fmt(re)} ${im < 0 ? '−' : '+'} ${fmt(Math.abs(im))}i`;
  return (
    <div className="figure figure--charfn" data-beat="arrows">
      <canvas ref={canvas} className="figure-canvas" role="img" aria-label={t('Unit arrows e^{itx} of a sample; their mean is the characteristic function.', 'Единичные стрелки e^{itx} выборки; их среднее — характеристическая функция.')} />
      <Label x={0.04} y={0.04}>{t('Each value $x_j$ is a unit arrow $e^{itx_j}$, turned by the angle $tx_j$', 'Каждое значение $x_j$ — единичная стрелка $e^{itx_j}$, повёрнутая на угол $tx_j$')}</Label>
      <Label x={0.62} y={0.3}>{t(`Mean of the arrows: $\\hat\\varphi(t) = ${c(view.re, view.im)}$`, `Среднее стрелок: $\\hat\\varphi(t) = ${c(view.re, view.im)}$`)}</Label>
      <Label x={0.62} y={0.46}>{t(`Exact: $\\varphi(t) = 1 - p + p\\,e^{it}$ $= ${c(view.exRe, view.exIm)}$`, `Точно: $\\varphi(t) = 1 - p + p\\,e^{it}$ $= ${c(view.exRe, view.exIm)}$`)}</Label>
      <Label x={0.62} y={0.62} className="charfn-params">{t(`$t = ${texDec(fmt(view.t))}$, $p = ${texDec(fmt(p))}$, ${n} arrows`, `$t = ${texDec(fmt(view.t))}$, $p = ${texDec(fmt(p))}$, стрелок: ${n}`)}</Label>
    </div>
  );
}

const fmt = (v: number) => (Math.abs(v) < 5e-4 ? '0' : String(Number(v.toFixed(3))));

function draw(f: Frame, xs: Uint8Array, s: Live, clk: { key: string; at: number }, out: Shown) {
  const { ctx, w, h } = f;
  if (clk.key !== s.key) { clk.key = s.key; clk.at = 0; }
  const swing = s.playing && !s.reduced;
  if (swing) clk.at += f.dt;
  const tNow = swing ? s.T * Math.sin((2 * Math.PI * clk.at) / SWEEP) : s.T;
  const { angles, mean, exact } = arrowsFrom(xs, s.p, tNow);
  Object.assign(out, { t: tNow, re: mean[0], im: mean[1], exRe: exact[0], exIm: exact[1] });

  const cx = w * 0.3, cy = h * 0.5, R = Math.min(w * 0.26, h * 0.4);
  // the unit circle and the axes
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.moveTo(cx - R * 1.15, cy); ctx.lineTo(cx + R * 1.15, cy);
  ctx.moveTo(cx, cy - R * 1.15); ctx.lineTo(cx, cy + R * 1.15);
  ctx.stroke();
  // one arrow per value: cyan for 1, coral for 0, its tip a dot
  for (let j = 0; j < xs.length; j++) {
    const colour = xs[j] ? PALETTE.cyan : PALETTE.coral;
    const tx = cx + R * Math.cos(angles[j]), ty = cy - R * Math.sin(angles[j]);
    ctx.strokeStyle = rgba(colour, 0.28);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.fillStyle = rgba(colour, 0.85);
    ctx.beginPath();
    ctx.arc(tx, ty, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // the exact φ(t): a ring; the mean arrow of the sample: a bold line
  const ex = cx + R * exact[0], ey = cy - R * exact[1];
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ex, ey, 7, 0, Math.PI * 2);
  ctx.stroke();
  const mx = cx + R * mean[0], my = cy - R * mean[1];
  ctx.strokeStyle = PALETTE.signal;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(mx, my);
  ctx.stroke();
  ctx.fillStyle = PALETTE.signal;
  ctx.beginPath();
  ctx.arc(mx, my, 4, 0, Math.PI * 2);
  ctx.fill();
}
