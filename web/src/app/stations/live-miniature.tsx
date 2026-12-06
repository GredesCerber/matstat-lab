import { useEffect, useRef } from 'react';
import { rng, binomialPmf } from './bench-math.mjs';
import { useOnScreen } from './use-on-screen';
import { t } from '../i18n';
import { useStationReducedMotion } from '../motion-preference';

/**
 * A station card's live miniature: a tiny running experiment (needles falling, an urn's pile growing, running means
 * settling…) drawn on a canvas, with the law it checks typeset beside the live value it measures. It replaces the
 * card's sentence, which now lives in the card's accessible name and tooltip. One shared clock drives every card at
 * about 30 frames a second and stops when nothing on the orbit is animating.
 */
type Ctx = CanvasRenderingContext2D;
type Sim = { step: () => void; draw: (ctx: Ctx, w: number, h: number) => void; value: () => number | null };
export type Mini = {
  /** The law in textbook notation (KaTeX, inline size); a pair when it holds words: [English, Russian]. */
  tex: string | [string, string];
  /** What the live value measures, a few words; formulas between `$…$`. */
  caption: [string, string];
  /** Samples per frame. */
  speed?: number;
  digits?: number;
  make: (r: () => number) => Sim;
};

const INK = '#d8d8d8', DIM = '#7d7d7d', FAINT = '#3a3a3a', SIGNAL = '#e8e485';
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const phi = (x: number, a = 0, s = 1) => Math.exp(-((x - a) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
const CAP = 700;

function axis(ctx: Ctx, w: number, h: number) {
  ctx.strokeStyle = FAINT;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, h - 0.5); ctx.lineTo(w, h - 0.5); ctx.stroke();
}
function curve(ctx: Ctx, w: number, h: number, f: (x: number) => number, lo: number, hi: number, top: number, color = SIGNAL) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const x = lo + ((hi - lo) * i) / 64, y = h - 1 - (f(x) / top) * (h - 4);
    i ? ctx.lineTo((i / 64) * w, y) : ctx.moveTo(0, y);
  }
  ctx.stroke();
}
function bars(ctx: Ctx, w: number, h: number, v: number[], top: number, lit = -1) {
  const bw = w / v.length;
  v.forEach((x, i) => {
    const bh = (x / top) * (h - 4);
    ctx.fillStyle = i === lit ? '#e8e48555' : '#ffffff26';
    ctx.fillRect(i * bw + 1, h - 1 - bh, bw - 2, bh);
    ctx.fillStyle = i === lit ? SIGNAL : '#cfcfcf';
    ctx.fillRect(i * bw + 1, h - 1 - bh, bw - 2, Math.min(1, bh));
  });
}

/** A histogram that fills with draws and is set against the density it should approach. */
function hist(sample: (r: () => number) => number, lo: number, hi: number, k: number, density: (x: number) => number, value: 'mean' | ((xs: { n: number; sum: number; bins: number[] }) => number | null) = 'mean'): Mini['make'] {
  return (r) => {
    const bins = new Array(k).fill(0);
    let n = 0, sum = 0;
    let peak = 0;
    for (let i = 0; i <= 64; i++) peak = Math.max(peak, density(lo + ((hi - lo) * i) / 64));
    const bw = (hi - lo) / k;
    return {
      step() {
        if (n >= CAP) { bins.fill(0); n = 0; sum = 0; }
        const x = sample(r);
        n++; sum += x;
        const b = Math.floor((x - lo) / bw);
        if (b >= 0 && b < k) bins[b]++;
      },
      draw(ctx, w, h) {
        axis(ctx, w, h);
        const v = bins.map((c) => (n ? c / (n * bw) : 0));
        const top = Math.max(peak, ...v) * 1.08;
        bars(ctx, w, h, v, top);
        curve(ctx, w, h, density, lo, hi, top);
      },
      value: () => (value === 'mean' ? (n ? sum / n : null) : value({ n, sum, bins })),
    };
  };
}

/** Running means of several sequences inside a corridor around the truth. */
function running(count: number, draw: (r: () => number) => number, truth: number, spread: number, len = 220): Mini['make'] {
  return (r) => {
    let paths: number[][] = [], sums: number[] = [];
    const reset = () => { paths = Array.from({ length: count }, () => []); sums = new Array(count).fill(0); };
    reset();
    return {
      step() {
        if (paths[0].length >= len) reset();
        paths.forEach((p, j) => { sums[j] += draw(r); p.push(sums[j] / (p.length + 1)); });
      },
      draw(ctx, w, h) {
        const y = (v: number) => h / 2 - ((v - truth) / spread) * (h / 2 - 2);
        ctx.fillStyle = '#e8e4850d';
        ctx.beginPath();
        for (let i = 1; i <= len; i++) ctx.lineTo((i / len) * w, y(truth + spread / Math.sqrt(i)));
        for (let i = len; i >= 1; i--) ctx.lineTo((i / len) * w, y(truth - spread / Math.sqrt(i)));
        ctx.fill();
        ctx.strokeStyle = SIGNAL;
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(0, y(truth)); ctx.lineTo(w, y(truth)); ctx.stroke();
        ctx.setLineDash([]);
        paths.forEach((p, j) => {
          ctx.strokeStyle = j === 0 ? INK : '#8a8a8a88';
          ctx.lineWidth = j === 0 ? 1.3 : 1;
          ctx.beginPath();
          p.forEach((v, i) => { const py = Math.max(1, Math.min(h - 1, y(v))); i ? ctx.lineTo(((i + 1) / len) * w, py) : ctx.moveTo(0, py); });
          ctx.stroke();
        });
      },
      value: () => { const p = paths[0]; return p.length ? p[p.length - 1] : null; },
    };
  };
}

const ru = (en: string, rus: string): [string, string] => [en, rus];

export const MINIS: Record<string, Mini> = {
  /* ── Orbit I ── */
  urn: {
    tex: 'P(X{=}1) = \\frac{C_4^1\\,C_6^2}{C_{10}^3} = \\frac{1}{2}',
    caption: ru('share of draws with $X = 1$', 'доля выборок с $X = 1$'),
    speed: 2,
    make: (r) => {
      const law = [1 / 6, 1 / 2, 3 / 10, 1 / 30];
      const counts = [0, 0, 0, 0];
      let n = 0, last: number[] = [];
      return {
        step() {
          if (n >= CAP) { counts.fill(0); n = 0; }
          const left = [1, 1, 1, 1, 0, 0, 0, 0, 0, 0];
          last = [];
          for (let i = 0; i < 3; i++) last.push(left.splice(Math.floor(r() * left.length), 1)[0]);
          counts[last.reduce((s, v) => s + v, 0)]++;
          n++;
        },
        draw(ctx, w, h) {
          // the urn with its ten balls, the three drawn ones lifted out
          const uw = Math.min(56, w * 0.26);
          ctx.strokeStyle = '#6a6a6a';
          ctx.beginPath(); ctx.moveTo(2, 8); ctx.lineTo(2, h - 3); ctx.lineTo(uw, h - 3); ctx.lineTo(uw, 8); ctx.stroke();
          for (let b = 0; b < 10; b++) {
            ctx.fillStyle = b < 4 ? SIGNAL : '#cfcfcf';
            ctx.beginPath(); ctx.arc(8 + (b % 5) * ((uw - 12) / 4), h - 9 - Math.floor(b / 5) * 9, 3.4, 0, Math.PI * 2); ctx.fill();
          }
          last.forEach((c, i) => { ctx.fillStyle = c ? SIGNAL : '#cfcfcf'; ctx.beginPath(); ctx.arc(uw + 12 + i * 9, 6, 3.4, 0, Math.PI * 2); ctx.fill(); });
          ctx.save();
          ctx.translate(uw + 46, 0);
          const hw = w - uw - 46, v = counts.map((c) => (n ? c / n : 0)), top = 0.62;
          axis(ctx, hw, h);
          bars(ctx, hw, h, v, top, 1);
          ctx.strokeStyle = SIGNAL;
          law.forEach((p, j) => { const y = h - 1 - (p / top) * (h - 4); ctx.beginPath(); ctx.moveTo((j * hw) / 4 + 2, y); ctx.lineTo(((j + 1) * hw) / 4 - 2, y); ctx.stroke(); });
          ctx.restore();
        },
        value: () => (n ? counts[1] / n : null),
      };
    },
  },
  events: {
    tex: 'P(A) = \\frac{m}{n} = \\frac{6}{36}',
    caption: ru('$A$: two dice sum to $7$', '$A$: сумма двух костей $7$'),
    speed: 1,
    make: (r) => {
      const g = new Array(36).fill(0);
      let n = 0, hits = 0, last = -1;
      return {
        step() {
          if (n >= CAP) { g.fill(0); n = 0; hits = 0; }
          const a = Math.floor(r() * 6), b = Math.floor(r() * 6);
          last = a * 6 + b; g[last]++; n++;
          if (a + b === 5) hits++;
        },
        draw(ctx, w, h) {
          const cs = (h - 2) / 6, ox = (w - cs * 6) / 2;
          const top = Math.max(1, ...g);
          for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) {
            const i = a * 6 + b, lit = a + b === 5, v = g[i] / top;
            ctx.fillStyle = lit ? `rgba(232,228,133,${0.15 + 0.6 * v})` : `rgba(255,255,255,${0.05 + 0.3 * v})`;
            ctx.fillRect(ox + b * cs + 0.75, 1 + a * cs + 0.75, cs - 1.5, cs - 1.5);
            if (i === last) { ctx.strokeStyle = '#fff'; ctx.strokeRect(ox + b * cs + 0.5, 1 + a * cs + 0.5, cs - 1, cs - 1); }
          }
          // a die on either side, showing the last roll
          const die = (x: number, face: number) => {
            ctx.strokeStyle = '#9a9a9a';
            ctx.strokeRect(x + 0.5, h / 2 - 9.5, 19, 19);
            ctx.fillStyle = INK;
            const q = 5, at: Record<number, [number, number][]> = { 1: [[0, 0]], 2: [[-q, -q], [q, q]], 3: [[-q, -q], [0, 0], [q, q]], 4: [[-q, -q], [q, -q], [-q, q], [q, q]], 5: [[-q, -q], [q, -q], [0, 0], [-q, q], [q, q]], 6: [[-q, -q], [q, -q], [-q, 0], [q, 0], [-q, q], [q, q]] };
            for (const [dx, dy] of at[face]) { ctx.beginPath(); ctx.arc(x + 10 + dx, h / 2 + dy, 1.5, 0, Math.PI * 2); ctx.fill(); }
          };
          if (last >= 0 && ox > 30) { die(ox - 30, Math.floor(last / 6) + 1); die(ox + cs * 6 + 10, (last % 6) + 1); }
        },
        value: () => (n ? hits / n : null),
      };
    },
  },
  frequency: {
    tex: 'W(A) = \\frac{m}{n} \\to P(A) = \\tfrac{1}{2}',
    caption: ru('frequency of heads, three series', 'частота герба, три серии'),
    make: running(3, (r) => (r() < 0.5 ? 1 : 0), 0.5, 0.5, 260),
  },
  darts: {
    tex: '\\hat\\pi = \\frac{2\\ell\\, n}{d\\, m}',
    caption: ru("Buffon's needle: estimate of $\\pi$", 'игла Бюффона: оценка $\\pi$'),
    speed: 1,
    digits: 4,
    make: (r) => {
      let needles: { x: number; y: number; th: number; c: boolean }[] = [];
      let n = 0, m = 0;
      const L = 0.8;
      return {
        step() {
          if (needles.length >= 140) needles = needles.slice(-100);
          if (n >= 6000) { n = 0; m = 0; }
          const x = r(), y = r() * 2, th = r() * Math.PI;
          const below = y - Math.floor(y), dist = Math.min(below, 1 - below);
          const c = dist <= (L / 2) * Math.sin(th);
          needles.push({ x, y, th, c });
          n++; if (c) m++;
        },
        draw(ctx, w, h) {
          const d = (h - 6) / 2;
          ctx.strokeStyle = '#4c4c4c';
          for (let j = 0; j <= 2; j++) { ctx.beginPath(); ctx.moveTo(0, 3 + j * d + 0.5); ctx.lineTo(w, 3 + j * d + 0.5); ctx.stroke(); }
          needles.forEach((nd, i) => {
            const age = needles.length - i;
            const cx = nd.x * w, cy = 3 + nd.y * d, dx = Math.cos(nd.th) * (L / 2) * d, dy = Math.sin(nd.th) * (L / 2) * d;
            ctx.globalAlpha = age < 4 ? 1 : Math.max(0.25, 1 - age / 140);
            ctx.strokeStyle = nd.c ? SIGNAL : '#9a9a9a';
            ctx.lineWidth = age === 1 ? 1.8 : 1.1;
            ctx.beginPath(); ctx.moveTo(cx - dx, cy - dy); ctx.lineTo(cx + dx, cy + dy); ctx.stroke();
          });
          ctx.globalAlpha = 1;
        },
        value: () => (m ? (2 * L * n) / m : null),
      };
    },
  },
  bayes: {
    tex: 'P(H_1 | A) = \\frac{P(H_1)\\,P(A | H_1)}{P(A)}',
    caption: ru('urn $H_1$ given a yellow ball', 'урна $H_1$ при жёлтом шаре'),
    speed: 2,
    make: (r) => {
      // three urns, chosen evenly; yellow balls: 1, 3, 5 of five → P(H₁ | A) = 1/9
      const hits = [0, 0, 0];
      let m = 0, drop: { k: number; y: boolean; age: number } | null = null;
      return {
        step() {
          if (m >= CAP) { hits.fill(0); m = 0; }
          const k = Math.floor(r() * 3), y = r() < [0.2, 0.6, 1][k];
          if (y) { hits[k]++; m++; }
          drop = { k, y, age: 0 };
        },
        draw(ctx, w, h) {
          const cw = w / 3, top = Math.max(1, ...hits);
          for (let k = 0; k < 3; k++) {
            const x = k * cw + cw / 2;
            for (let b = 0; b < 5; b++) { ctx.fillStyle = b < [1, 3, 5][k] ? SIGNAL : '#cfcfcf'; ctx.beginPath(); ctx.arc(x - 12 + b * 6, 5, 2.4, 0, Math.PI * 2); ctx.fill(); }
            ctx.strokeStyle = '#555';
            ctx.strokeRect(x - 9.5, 12.5, 19, h - 14);
            const fh = (hits[k] / top) * (h - 16);
            ctx.fillStyle = '#e8e48540';
            ctx.fillRect(x - 9, h - 2 - fh, 18, fh);
            ctx.fillStyle = INK;
            ctx.font = '9px "IBM Plex Mono", monospace';
            ctx.fillText(['I', 'II', 'III'][k], x + 14, h - 3);
          }
          if (drop) {
            drop.age++;
            const x = drop.k * cw + cw / 2, y = 8 + Math.min(1, drop.age / 10) * (h - 14);
            ctx.globalAlpha = Math.max(0, 1 - drop.age / 14);
            ctx.fillStyle = drop.y ? SIGNAL : '#cfcfcf';
            ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = 1;
          }
        },
        value: () => (m ? hits[0] / m : null),
      };
    },
  },
  bernoulli: {
    tex: 'P_n(k) = C_n^k\\, p^k q^{\\,n-k}',
    caption: ru('Galton board: $\\bar k \\to np = 5$', 'доска Гальтона: $\\bar k \\to np = 5$'),
    speed: 1,
    digits: 2,
    make: (r) => {
      const n = 10, law = binomialPmf(n, 0.5), bins = new Array(n + 1).fill(0);
      let total = 0, sum = 0;
      let flying: { path: number[]; age: number }[] = [];
      return {
        step() {
          if (total >= CAP) { bins.fill(0); total = 0; sum = 0; }
          const path = Array.from({ length: n }, () => (r() < 0.5 ? 1 : 0));
          flying.push({ path, age: 0 });
        },
        draw(ctx, w, h) {
          const boardW = Math.min(w * 0.36, 80), gap = boardW / (n + 1), pegH = (h - 4) / n;
          for (let row = 0; row < n; row++) for (let j = 0; j <= row; j++) {
            ctx.fillStyle = '#5a5a5a';
            ctx.fillRect(boardW / 2 + (j - row / 2) * gap - 0.6, 2 + row * pegH, 1.2, 1.2);
          }
          flying = flying.filter((b) => {
            b.age += 0.5;
            if (b.age >= n) { const k = b.path.reduce((s, v) => s + v, 0); bins[k]++; total++; sum += k; return false; }
            const row = Math.floor(b.age), j = b.path.slice(0, row).reduce((s, v) => s + v, 0);
            ctx.fillStyle = INK;
            ctx.beginPath(); ctx.arc(boardW / 2 + (j - row / 2) * gap + (b.age - row - 0.5) * (b.path[row] ? gap : -gap) * 0.5, 2 + b.age * pegH, 1.8, 0, Math.PI * 2); ctx.fill();
            return true;
          });
          ctx.save();
          ctx.translate(boardW + 10, 0);
          const hw = w - boardW - 10, v = bins.map((c) => (total ? c / total : 0)), top = Math.max(...law, ...v) * 1.08;
          axis(ctx, hw, h);
          bars(ctx, hw, h, v, top);
          curve(ctx, hw, h, (x) => phi(x, 5, Math.sqrt(2.5)), -0.5, n + 0.5, top);
          ctx.restore();
        },
        value: () => (total ? sum / total : null),
      };
    },
  },

  /* ── Orbit II ── */
  distribution: {
    tex: 'f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}}\\, e^{-\\frac{(x-a)^2}{2\\sigma^2}}',
    caption: ru('$\\bar x \\to a = 0$', '$\\bar x \\to a = 0$'),
    speed: 3,
    make: hist(gauss, -3.2, 3.2, 18, (x) => phi(x)),
  },
  cdf: {
    tex: 'F(x) = P(X < x)',
    caption: ru('$F^*(7)$, sum of two dice', '$F^*(7)$, сумма двух костей'),
    speed: 2,
    make: (r) => {
      const counts = new Array(13).fill(0);
      let n = 0;
      return {
        step() { if (n >= CAP) { counts.fill(0); n = 0; } counts[2 + Math.floor(r() * 6) + Math.floor(r() * 6)]++; n++; },
        draw(ctx, w, h) {
          axis(ctx, w, h);
          const x = (v: number) => ((v - 1) / 12) * w, y = (p: number) => h - 1 - p * (h - 4);
          // the exact staircase, and the empirical one over it; F is left-continuous: F(x) = P(X < x)
          let acc = 0, emp = 0;
          ctx.lineWidth = 1.3;
          for (let v = 2; v <= 12; v++) {
            const p = (6 - Math.abs(7 - v)) / 36;
            ctx.strokeStyle = SIGNAL;
            ctx.beginPath(); ctx.moveTo(x(v), y(acc)); ctx.lineTo(x(v), y(acc + p)); ctx.moveTo(x(v), y(acc + p)); ctx.lineTo(x(v + 1), y(acc + p)); ctx.stroke();
            acc += p;
            const e = n ? counts[v] / n : 0;
            ctx.strokeStyle = INK;
            ctx.beginPath(); ctx.moveTo(x(v), y(emp + e)); ctx.lineTo(x(v + 1), y(emp + e)); ctx.stroke();
            ctx.fillStyle = INK;
            ctx.beginPath(); ctx.arc(x(v), y(emp + e), 1.6, 0, Math.PI * 2); ctx.fill();
            emp += e;
          }
        },
        value: () => (n ? counts.slice(0, 7).reduce((s, c) => s + c, 0) / n : null),
      };
    },
  },
  moments: {
    tex: 'MX = \\textstyle\\int x f(x)\\,dx,\\;\\; DX = M(X - MX)^2',
    caption: ru('gamma law: $\\bar x \\to MX = 2$', 'гамма-закон: $\\bar x \\to MX = 2$'),
    speed: 3,
    make: hist((r) => -Math.log(1 - r()) - Math.log(1 - r()), 0, 8, 20, (x) => (x > 0 ? x * Math.exp(-x) : 0)),
  },
  balance: {
    tex: 'M\\xi = \\sum x_i\\, p_i',
    caption: ru('fulcrum at $M\\xi$', 'точка опоры в $M\\xi$'),
    speed: 1,
    digits: 2,
    make: (r) => {
      const xs = [1, 2, 3, 4, 5];
      let ps = [0.1, 0.3, 0.25, 0.2, 0.15], target = ps.slice(), tick = 0;
      return {
        step() {
          if (++tick % 70 === 0) { const raw = xs.map(() => 0.15 + r()); const s = raw.reduce((a, b) => a + b, 0); target = raw.map((v) => v / s); }
          ps = ps.map((p, i) => p + (target[i] - p) * 0.06);
        },
        draw(ctx, w, h) {
          const mean = ps.reduce((s, p, i) => s + p * xs[i], 0);
          const X = (v: number) => 8 + ((v - 0.5) / 5) * (w - 16), beamY = h - 10;
          ctx.strokeStyle = '#bdbdbd';
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(4, beamY); ctx.lineTo(w - 4, beamY); ctx.stroke();
          ps.forEach((p, i) => {
            const s = 3 + p * 28;
            ctx.fillStyle = '#ffffff30';
            ctx.strokeStyle = '#cfcfcf';
            ctx.fillRect(X(xs[i]) - s / 2, beamY - s - 1, s, s);
            ctx.strokeRect(X(xs[i]) - s / 2 + 0.5, beamY - s - 0.5, s - 1, s - 1);
          });
          ctx.fillStyle = SIGNAL;
          ctx.beginPath(); ctx.moveTo(X(mean), beamY + 1); ctx.lineTo(X(mean) - 6, h); ctx.lineTo(X(mean) + 6, h); ctx.closePath(); ctx.fill();
        },
        value: () => ps.reduce((s, p, i) => s + p * xs[i], 0),
      };
    },
  },
  transform: {
    tex: 'g(y) = f\\big(\\psi(y)\\big)\\,|\\psi\'(y)|',
    caption: ru('$Y = X^2$: $\\bar y \\to \\tfrac13$', '$Y = X^2$: $\\bar y \\to \\tfrac13$'),
    speed: 3,
    make: hist((r) => r() ** 2, 0, 1, 16, (y) => 0.5 / Math.sqrt(Math.max(y, 0.004))),
  },
  scatter: {
    tex: 'r = \\frac{\\overline{xy} - \\bar x\\,\\bar y}{s_x\\, s_y}',
    caption: ru('$r \\to \\rho = 0.8$', '$r \\to \\rho = 0{,}8$'),
    speed: 2,
    make: (r) => {
      let pts: [number, number][] = [];
      const rho = 0.8;
      return {
        step() { if (pts.length >= 260) pts = []; const x = gauss(r); pts.push([x, rho * x + Math.sqrt(1 - rho * rho) * gauss(r)]); },
        draw(ctx, w, h) {
          ctx.strokeStyle = SIGNAL;
          ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.moveTo(w / 2 - ((h / 2) / (h / 6.4) / rho) * (w / 8), h); ctx.lineTo(w / 2 + ((h / 2) / (h / 6.4) / rho) * (w / 8), 0); ctx.stroke();
          ctx.setLineDash([]);
          pts.forEach(([x, y], i) => {
            ctx.fillStyle = i === pts.length - 1 ? '#fff' : '#cfcfcfaa';
            ctx.fillRect(w / 2 + x * (w / 8) - 1, h / 2 - y * (h / 6.4) - 1, 2, 2);
          });
        },
        value: () => {
          const n = pts.length;
          if (n < 3) return null;
          let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
          for (const [x, y] of pts) { sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
          const cov = sxy / n - (sx / n) * (sy / n);
          return cov / Math.sqrt((sxx / n - (sx / n) ** 2) * (syy / n - (sy / n) ** 2));
        },
      };
    },
  },

  /* ── Orbit III ── */
  convolution: {
    tex: 'f_{X+Y}(z) = \\textstyle\\int f(x)\\, g(z - x)\\, dx',
    caption: ru('three uniforms: $\\bar z \\to 1.5$', 'три равномерных: $\\bar z \\to 1{,}5$'),
    speed: 3,
    make: hist((r) => r() + r() + r(), 0, 3, 18, (x) => (x < 0 || x > 3 ? 0 : x < 1 ? (x * x) / 2 : x < 2 ? (-2 * x * x + 6 * x - 3) / 2 : (3 - x) ** 2 / 2)),
  },
  lln: {
    tex: '\\bar X_n \\xrightarrow{\\;P\\;} a',
    caption: ru('$\\bar X_n \\to a = 0.5$', '$\\bar X_n \\to a = 0{,}5$'),
    make: running(5, (r) => r(), 0.5, 0.42, 240),
  },
  clt: {
    tex: '\\frac{S_n - na}{\\sigma\\sqrt{n}} \\to N(0, 1)',
    caption: ru('share of $|Z| < 1 \\to 0.683$', 'доля $|Z| < 1 \\to 0{,}683$'),
    speed: 3,
    make: hist((r) => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) / Math.sqrt(0.5); }, -3.2, 3.2, 18, (x) => phi(x),
      ({ n, bins }) => (n ? bins.slice(6, 12).reduce((s, c) => s + c, 0) / n : null)),
  },
  charfn: {
    tex: '\\varphi(t) = M e^{itX}',
    caption: ru('$|\\hat\\varphi(1)| \\to e^{-1/2}$', '$|\\hat\\varphi(1)| \\to e^{-1/2}$'),
    speed: 2,
    make: (r) => {
      let xs: number[] = [];
      return {
        step() { if (xs.length >= 300) xs = []; xs.push(gauss(r)); },
        draw(ctx, w, h) {
          const R = h / 2 - 3, cx = w / 2, cy = h / 2;
          ctx.strokeStyle = '#4a4a4a';
          ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
          let re = 0, im = 0;
          xs.forEach((x, i) => {
            re += Math.cos(x); im += Math.sin(x);
            if (i >= xs.length - 24) {
              ctx.strokeStyle = `rgba(207,207,207,${0.15 + ((i - xs.length + 24) / 24) * 0.5})`;
              ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(x) * R, cy - Math.sin(x) * R); ctx.stroke();
            }
          });
          const n = Math.max(1, xs.length);
          ctx.strokeStyle = SIGNAL;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + (re / n) * R, cy - (im / n) * R); ctx.stroke();
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 3]);
          ctx.strokeStyle = '#e8e48588';
          ctx.beginPath(); ctx.arc(cx, cy, Math.exp(-0.5) * R, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
        },
        value: () => {
          if (!xs.length) return null;
          let re = 0, im = 0;
          for (const x of xs) { re += Math.cos(x); im += Math.sin(x); }
          return Math.hypot(re, im) / xs.length;
        },
      };
    },
  },

  /* ── Orbit IV ── */
  sample: {
    tex: 'F_n^*(x) = \\frac{n_x}{n}',
    caption: ru('sample size $n$', 'объём выборки $n$'),
    speed: 1,
    digits: 0,
    make: (r) => {
      let xs: number[] = [];
      return {
        step() { if (xs.length >= 60) xs = []; xs.push(Math.min(0.999, Math.max(0, 0.5 + gauss(r) * 0.18))); },
        draw(ctx, w, h) {
          axis(ctx, w, h);
          const s = xs.slice().sort((a, b) => a - b);
          ctx.strokeStyle = SIGNAL;
          ctx.beginPath();
          for (let i = 0; i <= 64; i++) { const x = i / 64; let c = 0; for (const v of s) if (v < x) c++; const y = h - 1 - (c / Math.max(1, s.length)) * (h - 4); i ? ctx.lineTo(x * w, y) : ctx.moveTo(0, y); }
          ctx.stroke();
          const last = xs[xs.length - 1];
          xs.forEach((v) => { ctx.fillStyle = v === last ? '#fff' : '#bdbdbd'; ctx.fillRect(v * w - 0.5, h - 6, 1.5, 5); });
        },
        value: () => xs.length,
      };
    },
  },
  fit: {
    tex: 'D_n = \\sup_x |F_n^*(x) - F(x)|',
    caption: ru('Kolmogorov distance $D_n$', 'расстояние Колмогорова $D_n$'),
    speed: 1,
    make: (r) => {
      let xs: number[] = [];
      return {
        step() { if (xs.length >= 120) xs = []; xs.push(r()); },
        draw(ctx, w, h) {
          axis(ctx, w, h);
          ctx.strokeStyle = SIGNAL;
          ctx.beginPath(); ctx.moveTo(0, h - 1); ctx.lineTo(w, 3); ctx.stroke();
          const s = xs.slice().sort((a, b) => a - b), n = Math.max(1, s.length);
          ctx.strokeStyle = INK;
          ctx.beginPath(); ctx.moveTo(0, h - 1);
          s.forEach((v, i) => { ctx.lineTo(v * w, h - 1 - (i / n) * (h - 4)); ctx.lineTo(v * w, h - 1 - ((i + 1) / n) * (h - 4)); });
          ctx.lineTo(w, h - 1 - (h - 4) * (s.length ? 1 : 0)); ctx.stroke();
        },
        value: () => { const s = xs.slice().sort((a, b) => a - b), n = s.length; if (!n) return null; let d = 0; s.forEach((v, i) => { d = Math.max(d, Math.abs((i + 1) / n - v), Math.abs(i / n - v)); }); return d; },
      };
    },
  },
  estimation: {
    tex: 's^2 = \\frac{1}{n-1}\\sum (x_i - \\bar x)^2',
    caption: ru('$\\overline{s^2} \\to \\sigma^2 = 1$, $n = 5$', '$\\overline{s^2} \\to \\sigma^2 = 1$, $n = 5$'),
    speed: 2,
    make: (r) => {
      let a: number[] = [], b: number[] = [];
      return {
        step() {
          if (a.length >= 160) { a = []; b = []; }
          const x = Array.from({ length: 5 }, () => gauss(r)), m = x.reduce((s, v) => s + v, 0) / 5, ss = x.reduce((s, v) => s + (v - m) ** 2, 0);
          a.push(ss / 5); b.push(ss / 4);
        },
        draw(ctx, w, h) {
          const X = (v: number) => Math.min(w - 2, (v / 3) * w);
          ctx.strokeStyle = SIGNAL;
          ctx.beginPath(); ctx.moveTo(X(1), 0); ctx.lineTo(X(1), h); ctx.stroke();
          const row = (vs: number[], y: number, c: string) => { ctx.fillStyle = c; vs.forEach((v, i) => ctx.fillRect(X(v) - 1, y + ((i * 7) % 11) - 5, 2, 2)); };
          row(a, h * 0.28, '#8a8a8a');
          row(b, h * 0.72, '#e2e2e2');
          const mean = (vs: number[]) => vs.reduce((s, v) => s + v, 0) / Math.max(1, vs.length);
          ctx.fillStyle = '#8a8a8a'; ctx.fillRect(X(mean(a)) - 0.5, h * 0.28 - 9, 1.5, 18);
          ctx.fillStyle = '#fff'; ctx.fillRect(X(mean(b)) - 0.5, h * 0.72 - 9, 1.5, 18);
        },
        value: () => (b.length ? b.reduce((s, v) => s + v, 0) / b.length : null),
      };
    },
  },
  confidence: {
    tex: '\\bar x \\pm t_\\gamma \\frac{s}{\\sqrt{n}}',
    caption: ru('share covering $a$ $\\to \\gamma = 0.95$', 'доля накрывших $a$ $\\to \\gamma = 0{,}95$'),
    speed: 1,
    make: (r) => {
      let ivs: { c: number; half: number; hit: boolean }[] = [];
      let n = 0, hits = 0;
      return {
        step() {
          if (n >= 2000) { n = 0; hits = 0; }
          const x = Array.from({ length: 10 }, () => gauss(r)), m = x.reduce((s, v) => s + v, 0) / 10;
          const s = Math.sqrt(x.reduce((acc, v) => acc + (v - m) ** 2, 0) / 9), half = (2.262 * s) / Math.sqrt(10);
          const hit = Math.abs(m) <= half;
          ivs.push({ c: m, half, hit }); if (ivs.length > 14) ivs.shift();
          n++; if (hit) hits++;
        },
        draw(ctx, w, h) {
          const X = (v: number) => w / 2 + v * (w / 4.2);
          ctx.strokeStyle = '#9a9a9a';
          ctx.setLineDash([2, 2]);
          ctx.beginPath(); ctx.moveTo(X(0), 0); ctx.lineTo(X(0), h); ctx.stroke();
          ctx.setLineDash([]);
          ivs.forEach((iv, i) => {
            const y = 2 + i * ((h - 4) / 14);
            ctx.strokeStyle = iv.hit ? '#d4d4d4' : SIGNAL;
            ctx.lineWidth = iv.hit ? 1 : 1.6;
            ctx.beginPath(); ctx.moveTo(X(iv.c - iv.half), y); ctx.lineTo(X(iv.c + iv.half), y); ctx.stroke();
          });
          ctx.lineWidth = 1;
        },
        value: () => (n ? hits / n : null),
      };
    },
  },
  testing: {
    tex: ['|Z| > z_{\\alpha/2} \\;\\Rightarrow\\; \\text{reject } H_0', '|Z| > z_{\\alpha/2} \\;\\Rightarrow\\; H_0 \\text{ отвергается}'],
    caption: ru('rejections under $H_0$ $\\to \\alpha = 0.05$', 'отказы при верной $H_0$ $\\to \\alpha = 0{,}05$'),
    speed: 2,
    make: (r) => {
      let zs: number[] = [];
      let n = 0, rej = 0;
      return {
        step() { if (n >= 4000) { n = 0; rej = 0; } const z = gauss(r); zs.push(z); if (zs.length > 90) zs.shift(); n++; if (Math.abs(z) > 1.96) rej++; },
        draw(ctx, w, h) {
          const lo = -3.6, hi = 3.6, X = (v: number) => ((v - lo) / (hi - lo)) * w, top = phi(0) * 1.15;
          axis(ctx, w, h);
          ctx.fillStyle = '#e8e48533';
          for (const [a, b] of [[lo, -1.96], [1.96, hi]]) {
            ctx.beginPath(); ctx.moveTo(X(a), h - 1);
            for (let i = 0; i <= 16; i++) { const x = a + ((b - a) * i) / 16; ctx.lineTo(X(x), h - 1 - (phi(x) / top) * (h - 4)); }
            ctx.lineTo(X(b), h - 1); ctx.fill();
          }
          curve(ctx, w, h, (x) => phi(x), lo, hi, top, '#bdbdbd');
          zs.forEach((z, i) => { ctx.fillStyle = Math.abs(z) > 1.96 ? SIGNAL : '#ffffff66'; ctx.fillRect(X(z) - 0.75, h - 4 - ((i * 5) % 9), 1.5, 2); });
        },
        value: () => (n ? rej / n : null),
      };
    },
  },
  homogeneity: {
    tex: 'Z = \\frac{W_1 - W_2}{\\sqrt{pq\\,(1/n_1 + 1/n_2)}}',
    caption: ru('$W_1 - W_2$ when $p_1 = p_2$', '$W_1 - W_2$ при $p_1 = p_2$'),
    speed: 2,
    make: (r) => {
      let n1 = 0, m1 = 0, n2 = 0, m2 = 0, path: number[] = [];
      return {
        step() {
          if (n1 >= 600) { n1 = m1 = n2 = m2 = 0; path = []; }
          n1++; n2++; if (r() < 0.4) m1++; if (r() < 0.4) m2++;
          path.push(m1 / n1 - m2 / n2);
        },
        draw(ctx, w, h) {
          const bw = 14, y = (v: number) => h / 2 - (v / 0.5) * (h / 2 - 2);
          [m1 / Math.max(1, n1), m2 / Math.max(1, n2)].forEach((v, i) => { const bh = v * (h - 4); ctx.fillStyle = i ? '#ffffff30' : '#ffffff55'; ctx.fillRect(i * (bw + 3), h - 1 - bh, bw, bh); });
          ctx.strokeStyle = SIGNAL;
          ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.moveTo(2 * bw + 12, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = INK;
          ctx.beginPath();
          path.forEach((v, i) => { const x = 2 * bw + 12 + (i / 600) * (w - 2 * bw - 12); i ? ctx.lineTo(x, y(v)) : ctx.moveTo(x, y(v)); });
          ctx.stroke();
        },
        value: () => (n1 ? m1 / n1 - m2 / n2 : null),
      };
    },
  },
};

/* One clock for every card: ~30 frames a second while at least one card animates. */
const subscribers = new Set<() => void>();
let raf = 0, lastTick = 0;
function loop(now: number) {
  raf = subscribers.size ? requestAnimationFrame(loop) : 0;
  if (now - lastTick < 32) return;
  lastTick = now;
  subscribers.forEach((f) => f());
}
function subscribe(f: () => void) {
  subscribers.add(f);
  if (!raf) raf = requestAnimationFrame(loop);
  return () => { subscribers.delete(f); };
}

const fmt = (v: number | null, d: number) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', t('.', ',')).replace('-', '−'));

/** The live canvas and its value; `seed` keeps a card's demonstration the same on every visit. */
export function LiveMiniature({ id, animate, label, onValue }: { id: string; animate: boolean; label: string; onValue: (v: string) => void }) {
  const mini = MINIS[id];
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useStationReducedMotion();
  // a card scrolled out of view (or on a hidden tab) does not keep stepping
  const visible = useOnScreen(canvas);
  const sim = useRef<Sim | null>(null);
  const valueCb = useRef(onValue);
  valueCb.current = onValue;
  useEffect(() => {
    if (!mini) return;
    sim.current = mini.make(rng([...id].reduce((s, c) => s * 31 + c.charCodeAt(0), 7)));
    // a still card under reduced motion shows a settled experiment, not an empty one
    for (let i = 0; i < 400; i++) sim.current.step();
  }, [id, mini]);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !mini) return;
    let frame = 0;
    const paint = () => {
      const s = sim.current;
      if (!s) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
      if (!w || !h) return;
      if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      s.draw(ctx, w, h);
      if (frame++ % 6 === 0) valueCb.current(fmt(s.value(), mini.digits ?? 3));
    };
    paint();
    valueCb.current(fmt(sim.current?.value() ?? null, mini.digits ?? 3));
    const ro = new ResizeObserver(paint);
    ro.observe(c);
    if (reduced || !animate || !visible) return () => ro.disconnect();
    const off = subscribe(() => { for (let i = 0; i < (mini.speed ?? 1); i++) sim.current?.step(); paint(); });
    return () => { off(); ro.disconnect(); };
  }, [mini, animate, reduced, visible]);
  if (!mini) return null;
  return <canvas ref={canvas} className="station-live" data-testid="station-miniature" role="img" aria-label={label} />;
}

