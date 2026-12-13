/**
 * #289: a small mathematical picture of what each lecture station shows, for its card on the orbit.
 * Every miniature is drawn from closed-form laws or a fixed seed, so it is a demonstration, not a user's run,
 * and the card says so. Nothing here runs a kernel: the home stays cheap.
 */
const W = 120, H = 36, B = 33;

/** @typedef {{ d: string, tone?: 'signal' | 'quiet', fill?: boolean }} Mark */

/** Deterministic pseudo-random numbers (mulberry32), so a miniature looks the same on every visit. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const pdf = (x, m = 0, s = 1) => Math.exp(-((x - m) ** 2) / (2 * s * s));
const f1 = (v) => v.toFixed(1);

/** A polyline through y = f(x) for x in [lo, hi], scaled so that `top` reaches the top. */
function curve(f, lo, hi, top = 1, count = 48) {
  const pts = Array.from({ length: count + 1 }, (_, i) => lo + ((hi - lo) * i) / count);
  return 'M' + pts.map((x, i) => `${f1((i / count) * W)},${f1(B - (f(x) / top) * (B - 4))}`).join('L');
}
/** Bars of heights v, scaled so that `top` reaches the top. */
function bars(v, top = Math.max(...v)) {
  const w = W / v.length;
  return v.map((h, i) => `M${f1(i * w + 0.8)},${B}V${f1(B - (h / top) * (B - 4))}H${f1((i + 1) * w - 0.8)}V${B}`).join('');
}
/** A staircase through the cumulative values ys (0…1), one step per value. */
function staircase(ys) {
  const w = W / ys.length;
  return `M0,${B}` + ys.map((y, i) => `H${f1(i * w)}V${f1(B - y * (B - 4))}`).join('') + `H${W}`;
}
/** The empirical CDF of points in [0, 1]. */
function ecdf(xs) {
  return `M0,${B}` + xs.map((x, i) => `H${f1(x * W)}V${f1(B - ((i + 1) / xs.length) * (B - 4))}`).join('') + `H${W}`;
}
const binom = (n, p) => {
  const out = [];
  let c = 1;
  for (let k = 0; k <= n; k++) {
    out.push(c * p ** k * (1 - p) ** (n - k));
    c = (c * (n - k)) / (k + 1);
  }
  return out;
};
/** Running means of `count` seeded sequences, centred on `centre`. */
function runningMeans(count, seed, draw, centre, spread) {
  const r = rng(seed);
  return Array.from({ length: count }, () => {
    let sum = 0;
    const pts = [];
    for (let i = 1; i <= 60; i++) {
      sum += draw(r);
      const y = 18 - ((sum / i - centre) / spread) * 30;
      pts.push(`${f1(((i - 1) / 59) * W)},${f1(Math.max(2, Math.min(B, y)))}`);
    }
    return 'M' + pts.join('L');
  });
}
const ring = (cx, cy, r) => `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`;
const dot = (x, y) => `M${f1(x)},${f1(y)}h.01`;

/** @type {Record<string, () => Mark[]>} */
const designs = {
  distribution: () => {
    const k = 14, lo = -3, hi = 3, r = rng(7);
    const v = Array.from({ length: k }, (_, i) => pdf(lo + ((i + 0.5) * (hi - lo)) / k) * (0.85 + 0.3 * r()));
    return [{ d: bars(v, 1.15), fill: true, tone: 'quiet' }, { d: curve((x) => pdf(x), lo, hi, 1.15), tone: 'signal' }];
  },
  cdf: () => {
    let acc = 0;
    return [{ d: staircase([1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1].map((x) => (acc += x / 36))) }];
  },
  moments: () => [
    { d: curve((x) => (x > 0 ? x * Math.exp(-x) : 0), 0, 9, 0.4) },
    { d: `M${f1((2 / 9) * W)},${B}V4`, tone: 'signal' },
  ],
  balance: () => {
    const xs = [12, 34, 58, 80, 104], ps = [0.1, 0.3, 0.25, 0.2, 0.15];
    const m = xs.reduce((s, x, i) => s + x * ps[i], 0);
    return [
      { d: 'M4,26H116' },
      { d: xs.map((x, i) => `M${x},26V${f1(26 - ps[i] * 60)}`).join(''), tone: 'quiet' },
      { d: `M${f1(m - 5)},33L${f1(m)},26L${f1(m + 5)},33Z`, tone: 'signal', fill: true },
    ];
  },
  transform: () => [
    { d: curve(() => 1, 0, 1, 3.6), tone: 'quiet' },
    { d: curve((y) => 0.5 / Math.sqrt(Math.max(y, 0.02)), 0, 1, 3.6), tone: 'signal' },
  ],
  scatter: () => {
    const r = rng(11);
    return [{ d: Array.from({ length: 46 }, () => { const x = gauss(r); return dot(60 + x * 17, 18 - (0.75 * x + 0.66 * gauss(r)) * 6.5); }).join('') }];
  },
  urn: () => [
    { d: 'M34,3V30Q34,34 38,34H82Q86,34 86,30V3', tone: 'quiet' },
    { d: [[46, 27], [60, 27], [74, 27], [53, 17]].map(([x, y]) => ring(x, y, 5)).join('') },
    { d: ring(67, 17, 5), tone: 'signal', fill: true },
  ],
  events: () => {
    const rest = [], a = [];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) (i + j < 5 ? a : rest).push(dot(30 + i * 12, 4 + j * 5.6));
    return [{ d: rest.join(''), tone: 'quiet' }, { d: a.join(''), tone: 'signal' }];
  },
  frequency: () => [
    { d: 'M0,18H120', tone: 'quiet' },
    { d: runningMeans(1, 5, (r) => (r() < 0.5 ? 1 : 0), 0.5, 1)[0], tone: 'signal' },
  ],
  darts: () => {
    const r = rng(3), inside = [], outside = [];
    for (let i = 0; i < 70; i++) {
      const x = r() * 2 - 1, y = r() * 2 - 1;
      (x * x + y * y <= 1 ? inside : outside).push(dot(60 + x * 15, 18 + y * 15));
    }
    return [{ d: 'M45,3H75V33H45Z', tone: 'quiet' }, { d: ring(60, 18, 15) }, { d: inside.join(''), tone: 'signal' }, { d: outside.join(''), tone: 'quiet' }];
  },
  bayes: () => [
    { d: 'M60,4L30,18M60,4L90,18', tone: 'signal' },
    { d: 'M30,18L16,32M30,18L44,32M90,18L76,32M90,18L104,32', tone: 'quiet' },
  ],
  bernoulli: () => {
    const v = binom(20, 0.3).slice(0, 15);
    const top = Math.max(...v) * 1.1, s = Math.sqrt(4.2);
    return [{ d: bars(v, top), fill: true, tone: 'quiet' }, { d: curve((x) => pdf(x, 6, s) / (s * Math.sqrt(2 * Math.PI)), -0.5, 14.5, top), tone: 'signal' }];
  },
  convolution: () => {
    const ih = (x) => (x < 0 || x > 3 ? 0 : x < 1 ? (x * x) / 2 : x < 2 ? (-2 * x * x + 6 * x - 3) / 2 : (3 - x) ** 2 / 2);
    const r = rng(20);
    const v = Array.from({ length: 12 }, (_, i) => ih((i + 0.5) / 4) * (0.9 + 0.2 * r()));
    return [{ d: bars(v, 0.85), fill: true, tone: 'quiet' }, { d: curve(ih, 0, 3, 0.85), tone: 'signal' }];
  },
  lln: () => [
    { d: 'M0,18H120', tone: 'signal' },
    ...runningMeans(4, 9, (r) => r(), 0.5, 0.6).map((d) => ({ d, tone: 'quiet' })),
  ],
  clt: () => {
    const r = rng(13), k = 13, v = new Array(k).fill(0);
    for (let i = 0; i < 600; i++) {
      const z = (r() + r() + r() + r() - 2) / Math.sqrt(4 / 12);
      const b = Math.floor((z + 3) / (6 / k));
      if (b >= 0 && b < k) v[b]++;
    }
    return [{ d: bars(v, Math.max(...v) * 1.1), fill: true, tone: 'quiet' }, { d: curve((x) => pdf(x), -3, 3, 1.1), tone: 'signal' }];
  },
  // #258: running means settling on the left, the bell of many means on the right.
  'convergence-lab': () => {
    const half = (d) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `${f1(+x / 2)},${y}`);
    const r = rng(258), k = 9, v = new Array(k).fill(0);
    for (let i = 0; i < 400; i++) {
      const z = (r() + r() + r() + r() - 2) / Math.sqrt(4 / 12);
      const b = Math.floor((z + 3) / (6 / k));
      if (b >= 0 && b < k) v[b]++;
    }
    const shift = (d) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `${f1(64 + (+x * 56) / W)},${y}`).replace(/H(-?[\d.]+)/g, (_, x) => `H${f1(64 + (+x * 56) / W)}`);
    return [
      { d: 'M0,18H56', tone: 'signal' },
      ...runningMeans(3, 9, (r) => r(), 0.5, 0.6).map((d) => ({ d: half(d), tone: 'quiet' })),
      { d: shift(bars(v, Math.max(...v) * 1.1)), fill: true, tone: 'quiet' },
      { d: shift(curve((x) => pdf(x), -3, 3, 1.1)), tone: 'signal' },
    ];
  },
  charfn: () => {
    const pts = Array.from({ length: 60 }, (_, i) => {
      const t = i / 6, rho = Math.exp(-(t * t) / 18);
      return `${f1(60 + 15 * rho * Math.cos(t))},${f1(18 - 15 * rho * Math.sin(t))}`;
    });
    return [{ d: ring(60, 18, 15), tone: 'quiet' }, { d: 'M' + pts.join('L'), tone: 'signal' }];
  },
  sample: () => {
    const r = rng(17);
    return [{ d: ecdf(Array.from({ length: 12 }, () => r()).sort((a, b) => a - b)) }];
  },
  fit: () => {
    const r = rng(19);
    return [{ d: curve((x) => x, 0, 1), tone: 'signal' }, { d: ecdf(Array.from({ length: 14 }, () => r()).sort((a, b) => a - b)), tone: 'quiet' }];
  },
  estimation: () => {
    const r = rng(23);
    const strip = (y, bias) => Array.from({ length: 18 }, () => dot(60 + (gauss(r) * 0.25 + bias) * 40, y)).join('');
    return [{ d: 'M60,2V34', tone: 'signal' }, { d: strip(11, -0.3), tone: 'quiet' }, { d: strip(25, 0) }];
  },
  confidence: () => {
    const r = rng(29), hit = [], miss = [];
    for (let i = 0; i < 9; i++) {
      const c = i === 6 ? 84 : 60 + gauss(r) * 6, w = 12 + r() * 5;
      (Math.abs(c - 60) <= w ? hit : miss).push(`M${f1(c - w)},${f1(3 + i * 3.6)}H${f1(c + w)}`);
    }
    return [{ d: 'M60,1V35', tone: 'quiet' }, { d: hit.join('') }, { d: miss.join(''), tone: 'signal' }];
  },
  testing: () => [
    { d: curve((x) => pdf(x), -3, 5), tone: 'quiet' },
    { d: curve((x) => pdf(x, 2), -3, 5) },
    { d: `M${f1(((1.64 + 3) / 8) * W)},${B}V3`, tone: 'signal' },
  ],
  homogeneity: () => [
    { d: bars([0.62, 0, 0.55, 0, 0.38, 0, 0.71]), fill: true, tone: 'quiet' },
    { d: 'M0,13H120', tone: 'signal' },
  ],
};


/** The marks of a station's miniature, or null for a station without one. */
export function miniatureMarks(id) { const d = designs[id]; return d ? d() : null; }
export const MINIATURE_IDS = Object.keys(designs);
export const MINIATURE_BOX = { width: W, height: H, base: B };
