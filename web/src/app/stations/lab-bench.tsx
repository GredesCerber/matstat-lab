import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Tex } from '../math';
import { Slider } from '../ui';
import { t, useLang } from '../i18n';
import { useStationReducedMotion } from '../motion-preference';
import * as B from './bench-math.mjs';
import { useOnScreen } from './use-on-screen';
import './bench.css';

/**
 * The lab bench: a tangible experiment beside a station's charts. Needles fall on a ruled floor, balls leave an urn,
 * coins and dice roll, balls bounce down a Galton board. Each click (or a typed N) throws that many; the bench also
 * keeps throwing one by one on its own until it is paused. Every count is checked against its exact law in the
 * formulas beside it. The throws are seeded from the station's seed, so the same seed replays the same bench.
 */
export const BENCH_STATIONS = ['darts', 'urn', 'frequency', 'events', 'bayes', 'bernoulli'] as const;
export const hasBench = (id: string) => (BENCH_STATIONS as readonly string[]).includes(id);

/** A line at the top of a station that says there is a bench below and scrolls to it. */
export function BenchJump() {
  useLang();
  const reduced = useStationReducedMotion();
  return (
    <button type="button" className="bench-jump" onClick={(e) => {
      const bench = e.currentTarget.closest('.scene-dock-body, .outputs')?.querySelector<HTMLElement>('[data-testid="lab-bench"]');
      bench?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      bench?.querySelector<HTMLElement>('.bench-throws button')?.focus({ preventScroll: true });
    }}>
      <i aria-hidden="true" />{t('Lab bench: throw it yourself', 'Лабораторный стол: бросьте сами')}<span aria-hidden="true">↓</span>
    </button>
  );
}

export function LabBench({ station, seed }: { station: string; seed: number }) {
  useLang();
  switch (station) {
    case 'darts': return <DartsBench seed={seed} />;
    case 'urn': return <UrnBench seed={seed} />;
    case 'frequency': return <CoinBench seed={seed} />;
    case 'events': return <DiceBench seed={seed} />;
    case 'bayes': return <BayesBench seed={seed} />;
    case 'bernoulli': return <GaltonBench seed={seed} />;
    default: return null;
  }
}

/* ───────────────────────── shared pieces ───────────────────────── */

const C = { ink: '#e8e8e8', dim: '#8e8e8e', faint: '#4a4a4a', rule: '#2e2e2e', signal: '#e8e485', paper: '#0d0d0d' };
const dec = () => t('.', ',');
/** A number for the screen, with the decimal comma in Russian. */
const num = (v: number | null, d = 3) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d).replace('.', dec()));
/** The same number inside TeX: a comma must be braced, or KaTeX adds a space after it. */
const tn = (v: number | null, d = 3) => (v == null || !Number.isFinite(v) ? '\\text{—}' : num(v, d).replace(',', '{,}'));
/** A whole number inside TeX with thin spaces between thousands. */
const ti = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\\,');
/** `= 38/100 = 0,38` once there is a throw; nothing before the first, so no 0/0 is ever shown. */
const fr = (m: number, n: number, d = 3) => (n ? `= \\dfrac{${ti(m)}}{${ti(n)}} = ${tn(m / n, d)}` : '');
const ease = (e: number) => 1 - (1 - Math.min(1, Math.max(0, e))) ** 3;
const MAX_KEPT = 4000;

/** Calls `fn` every `ms` while `on`. */
function useTrickle(on: boolean, ms: number, fn: () => void) {
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => f.current(), ms);
    return () => clearInterval(id);
  }, [on, ms]);
}

/**
 * A canvas sized to its box at the device pixel ratio. `draw` paints one frame and returns whether it still moves;
 * `kick()` starts the frame loop, which stops by itself once nothing moves.
 */
function useStage(draw: (ctx: CanvasRenderingContext2D, w: number, h: number, now: number) => boolean) {
  const ref = useRef<HTMLCanvasElement>(null);
  const paint = useRef(draw);
  paint.current = draw;
  const frame = useRef(0);
  const box = useRef({ w: 0, h: 0, dpr: 1 });
  const kick = useCallback(() => {
    if (frame.current) return;
    const loop = (now: number) => {
      frame.current = 0;
      const c = ref.current;
      if (!c || !box.current.w) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const { w, h, dpr } = box.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (paint.current(ctx, w, h, now)) frame.current = requestAnimationFrame(loop);
    };
    frame.current = requestAnimationFrame(loop);
  }, []);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = c.clientWidth, h = c.clientHeight;
      if (!w || !h) return;
      box.current = { w, h, dpr };
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      kick();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    fit();
    return () => { ro.disconnect(); cancelAnimationFrame(frame.current); frame.current = 0; };
  }, [kick]);
  return useMemo(() => ({ ref, kick }), [kick]);
}

function BenchFrame({ title, kicker, tabs, stage, side, label }: {
  title: string; kicker?: string; tabs?: ReactNode; stage: ReactNode; side: ReactNode; label: string;
}) {
  return (
    <figure className="bench" aria-label={label} data-testid="lab-bench">
      <figcaption className="bench-head">
        <span className="bench-kicker"><i aria-hidden="true" />{kicker ?? t('Lab bench', 'Лабораторный стол')}</span>
        <b>{title}</b>
        {tabs}
      </figcaption>
      <div className="bench-body">
        <div className="bench-stage">{stage}</div>
        <div className="bench-side">{side}</div>
      </div>
    </figure>
  );
}

function Tabs<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  // roving tabIndex: only the selected radio is in the tab order; the arrows move the selection and the focus
  const stop = options.some(([v]) => v === value) ? value : options[0]?.[0];
  const move = (from: number, step: number) => {
    const next = (from + step + options.length) % options.length;
    onChange(options[next][0]);
    buttons.current[next]?.focus();
  };
  return (
    <span className="bench-tabs" role="radiogroup" aria-label={label}>
      {options.map(([v, name], i) => (
        <button key={v} ref={(el) => { buttons.current[i] = el; }} type="button" role="radio" aria-checked={v === value}
          tabIndex={v === stop ? 0 : -1} onClick={() => onChange(v)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            move(i, e.key === 'ArrowRight' ? 1 : -1);
          }}>{name}</button>
      ))}
    </span>
  );
}

/** The formulas of the bench, typeset; the lines change as the throws land. */
function Readout({ lines, note }: { lines: string[]; note?: ReactNode }) {
  return (
    <div className="bench-readout" role="group" aria-label={t('Bench formulas', 'Формулы опыта')} aria-live="off">
      {lines.map((l, i) => <div key={i} className="bench-line"><Tex tex={l} /></div>)}
      {note && <p className="bench-note">{note}</p>}
    </div>
  );
}

/** ×1 ×10 ×100 ×1000, a typed N, pause and clear. */
function Controls({ verb, onThrow, playing, onPlaying, onClear, total, unit }: {
  verb: string; onThrow: (n: number) => void; playing: boolean; onPlaying: (v: boolean) => void; onClear: () => void; total: number; unit: string;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const typed = B.parseCount(text);
  return (
    <div className="bench-controls">
      <div className="bench-throws" role="group" aria-label={verb}>
        {[1, 10, 100, 1000].map((k) => (
          <button key={k} type="button" onClick={() => onThrow(k)} aria-label={`${verb} ×${k}`}>×{k}</button>
        ))}
      </div>
      <form className="bench-typed" onSubmit={(e) => { e.preventDefault(); if (typed) { onThrow(typed); setText(''); } }}>
        <label htmlFor={id}>{verb} <i>N</i> =</label>
        <input id={id} inputMode="numeric" autoComplete="off" spellCheck={false} placeholder="5 000" value={text}
          aria-invalid={text !== '' && !typed} onChange={(e) => setText(e.currentTarget.value)} />
        <button type="submit" disabled={!typed} aria-label={t('Throw the typed number', 'Бросить введённое число')}>↵</button>
      </form>
      <div className="bench-run">
        <button type="button" aria-pressed={playing} onClick={() => onPlaying(!playing)}>
          {playing ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}
          {playing ? t('Pause', 'Пауза') : t('Go on', 'Дальше')}
        </button>
        <button type="button" onClick={onClear}><RotateCcw size={13} aria-hidden />{t('Clear', 'Очистить')}</button>
        <span className="bench-total" aria-live={playing ? 'off' : 'polite'}><b>{total.toLocaleString('ru-RU').replace(/ /g, ' ')}</b> {unit}</span>
      </div>
    </div>
  );
}

/** Seeded generator for one bench; a new seed or a cleared bench starts it over. */
function useSeeded(seed: number, salt: number) {
  const r = useRef(B.rng(seed * 7919 + salt));
  const restart = useCallback(() => { r.current = B.rng(seed * 7919 + salt); }, [seed, salt]);
  return { r, restart };
}

/** Throw on its own while visible and not paused; never under reduced motion. */
function useAuto(root: React.RefObject<HTMLElement | null>) {
  const reduced = useStationReducedMotion();
  const visible = useOnScreen(root);
  const [playing, setPlaying] = useState(!reduced);
  useEffect(() => { if (reduced) setPlaying(false); }, [reduced]);
  return { reduced, playing, setPlaying, running: playing && visible && !reduced };
}

/** A canvas that throws one when clicked or when Enter is pressed on it. */
function StageCanvas({ stage, onThrow, label, className }: { stage: ReturnType<typeof useStage>; onThrow: () => void; label: string; className?: string }) {
  return (
    <canvas ref={stage.ref} className={`bench-canvas${className ? ' ' + className : ''}`} role="button" tabIndex={0} aria-label={label}
      onClick={onThrow} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onThrow(); } }} />
  );
}

/* ───────────────────────── darts: Buffon's needle and the quarter disc ───────────────────────── */

type Needle = { x: number; y: number; theta: number; cross: boolean; t0: number };
type Dart = { x: number; y: number; hit: boolean; t0: number };
const BW = 8, BH = 4; // the floor, in units of the line spacing d
const FALL = 520;

function DartsBench({ seed }: { seed: number }) {
  const root = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'needle' | 'dart'>('needle');
  const [l, setL] = useState(0.8);
  const { r, restart } = useSeeded(seed, mode === 'needle' ? 11 : 13);
  const items = useRef<(Needle | Dart)[]>([]);
  const layer = useRef<{ canvas: HTMLCanvasElement | null; painted: number; w: number; h: number }>({ canvas: null, painted: 0, w: 0, h: 0 });
  const [count, setCount] = useState({ n: 0, m: 0 });
  const auto = useAuto(root);

  const geometry = (w: number, h: number) => {
    if (mode === 'needle') {
      const s = Math.min((w - 16) / BW, (h - 16) / BH);
      return { s, ox: (w - BW * s) / 2, oy: (h - BH * s) / 2, side: 0 };
    }
    const side = Math.min(w - 24, h - 24);
    return { s: side, ox: (w - side) / 2, oy: (h - side) / 2, side };
  };
  const drawItem = (ctx: CanvasRenderingContext2D, it: Needle | Dart, g: ReturnType<typeof geometry>, e: number) => {
    const k = ease(e);
    if ('theta' in it) {
      const len = (l / 2) * g.s;
      const th = it.theta + (1 - k) * 2.6;
      const cx = g.ox + it.x * g.s, cy = g.oy + (it.y - (1 - k) * 0.7) * g.s;
      const dx = Math.cos(th) * len, dy = Math.sin(th) * len;
      ctx.globalAlpha = Math.min(1, e * 2.2) * (it.cross ? 1 : 0.7);
      ctx.strokeStyle = it.cross && e >= 1 ? C.signal : it.cross ? '#f2f0c8' : C.dim;
      ctx.lineWidth = e < 1 ? 1.8 : 1.25;
      ctx.beginPath();
      ctx.moveTo(cx - dx, cy - dy);
      ctx.lineTo(cx + dx, cy + dy);
      ctx.stroke();
      if (e < 1) {
        ctx.globalAlpha = 0.22 * k;
        ctx.strokeStyle = '#000';
        ctx.beginPath();
        ctx.moveTo(cx - dx + 3, cy - dy + 5);
        ctx.lineTo(cx + dx + 3, cy + dy + 5);
        ctx.stroke();
      }
    } else {
      const px = g.ox + it.x * g.side, py = g.oy + (1 - it.y) * g.side;
      ctx.globalAlpha = Math.min(1, e * 1.6);
      ctx.fillStyle = it.hit ? C.signal : C.dim;
      ctx.beginPath();
      ctx.arc(px, py, e < 1 ? 1.6 + (1 - k) * 3 : 1.7, 0, Math.PI * 2);
      ctx.fill();
      if (e < 1) {
        ctx.globalAlpha = 0.6 * (1 - k);
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, 3 + (1 - k) * 16, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  };
  const drawFloor = (ctx: CanvasRenderingContext2D, w: number, h: number, g: ReturnType<typeof geometry>) => {
    ctx.lineWidth = 1;
    if (mode === 'needle') {
      ctx.fillStyle = '#121212';
      ctx.fillRect(g.ox, g.oy, BW * g.s, BH * g.s);
      for (let j = 0; j <= BH; j++) {
        ctx.strokeStyle = j === 0 || j === BH ? C.faint : '#575757';
        ctx.beginPath();
        ctx.moveTo(g.ox, g.oy + j * g.s + 0.5);
        ctx.lineTo(g.ox + BW * g.s, g.oy + j * g.s + 0.5);
        ctx.stroke();
      }
      // the spacing d and the needle ℓ, as a scale on the left edge
      ctx.fillStyle = C.dim;
      ctx.font = 'italic 12px "Instrument Serif", serif';
      ctx.fillText('d', g.ox - 11, g.oy + g.s * 0.55);
    } else {
      ctx.fillStyle = '#121212';
      ctx.fillRect(g.ox, g.oy, g.side, g.side);
      ctx.strokeStyle = C.faint;
      ctx.strokeRect(g.ox + 0.5, g.oy + 0.5, g.side - 1, g.side - 1);
      ctx.fillStyle = '#e8e48510';
      ctx.beginPath();
      ctx.moveTo(g.ox, g.oy + g.side);
      ctx.arc(g.ox, g.oy + g.side, g.side, -Math.PI / 2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#8f8d5a';
      ctx.beginPath();
      ctx.arc(g.ox, g.oy + g.side, g.side, -Math.PI / 2, 0);
      ctx.stroke();
    }
    void w; void h;
  };
  const stage = useStage((ctx, w, h, now) => {
    const g = geometry(w, h);
    drawFloor(ctx, w, h, g);
    const L = layer.current;
    if (!L.canvas || L.w !== w || L.h !== h) {
      L.canvas = L.canvas ?? document.createElement('canvas');
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      L.canvas.width = Math.round(w * dpr);
      L.canvas.height = Math.round(h * dpr);
      L.canvas.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0);
      L.w = w; L.h = h; L.painted = 0;
    }
    const lc = L.canvas.getContext('2d')!;
    const list = items.current;
    if (L.painted > list.length) { lc.clearRect(0, 0, w, h); L.painted = 0; }
    // settle every throw that has landed onto the layer, in order
    while (L.painted < list.length && now - list[L.painted].t0 >= FALL) drawItem(lc, list[L.painted++], g, 1);
    ctx.save();
    ctx.beginPath();
    if (mode === 'needle') ctx.rect(g.ox, g.oy, BW * g.s, BH * g.s); else ctx.rect(g.ox - 4, g.oy - 4, g.side + 8, g.side + 8);
    ctx.clip();
    ctx.drawImage(L.canvas, 0, 0, w, h);
    let moving = false;
    for (let i = L.painted; i < list.length; i++) {
      const e = (now - list[i].t0) / FALL;
      if (e < 0) { moving = true; continue; }
      drawItem(ctx, list[i], g, e);
      moving = true;
    }
    ctx.restore();
    return moving;
  });

  const clear = useCallback(() => {
    items.current = [];
    const L = layer.current;
    if (L.canvas) L.canvas.getContext('2d')!.clearRect(0, 0, L.w, L.h);
    L.painted = 0;
    restart();
    setCount({ n: 0, m: 0 });
    stage.kick();
  }, [restart, stage]);
  // a new mode, needle or seed starts a clean floor
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { clear(); }, [mode, l, seed]);

  const throwMany = (n: number) => {
    const now = performance.now();
    const shown = auto.reduced ? 0 : Math.min(n, 36);
    let m = 0;
    const fresh: (Needle | Dart)[] = [];
    for (let i = 0; i < n; i++) {
      const animated = i >= n - shown;
      const t0 = animated ? now + (i - (n - shown)) * (520 / Math.max(1, shown)) : -1e9;
      if (mode === 'needle') {
        const nd = B.throwNeedle(r.current, l, 1, BW, BH);
        if (nd.cross) m++;
        if (n - i <= MAX_KEPT) fresh.push({ ...nd, t0 });
      } else {
        const dt = B.throwDart(r.current);
        if (dt.hit) m++;
        if (n - i <= MAX_KEPT) fresh.push({ ...dt, t0 });
      }
    }
    let list = items.current.concat(fresh);
    if (list.length > MAX_KEPT) {
      // forget the oldest marks; the layer is repainted from the ones kept
      list = list.slice(-MAX_KEPT);
      layer.current.painted = Number.MAX_SAFE_INTEGER;
    }
    items.current = list;
    setCount((c) => ({ n: c.n + n, m: c.m + m }));
    stage.kick();
  };
  useTrickle(auto.running && count.n < 20000, mode === 'needle' ? 420 : 260, () => throwMany(1));

  const { n, m } = count;
  const lines = mode === 'needle'
    ? [
        `P = \\dfrac{2\\ell}{\\pi d} = \\dfrac{2\\cdot ${tn(l, 2)}}{\\pi} = ${tn(B.buffonP(l, 1))}`,
        `\\dfrac{m}{n} ${fr(m, n)}`,
        `\\hat\\pi = \\dfrac{2\\ell\\, n}{d\\, m} = ${tn(B.buffonPi(l, 1, n, m), 4)}${n && m ? `,\\quad |\\hat\\pi - \\pi| = ${tn(Math.abs(B.buffonPi(l, 1, n, m)! - Math.PI), 4)}` : ''}`,
      ]
    : [
        `P = \\dfrac{S_{\\text{${t('disc', 'круга')}}}}{S_{\\text{${t('square', 'квадрата')}}}} = \\dfrac{\\pi}{4} = ${tn(Math.PI / 4)}`,
        `\\dfrac{m}{n} ${fr(m, n)}`,
        `\\hat\\pi = \\dfrac{4m}{n} = ${tn(n ? (4 * m) / n : null, 4)}${n ? `,\\quad |\\hat\\pi - \\pi| = ${tn(Math.abs((4 * m) / n - Math.PI), 4)}` : ''}`,
      ];
  return (
    <div ref={root}>
      <BenchFrame
        label={t("Lab bench: Buffon's needle and darts", 'Лабораторный стол: игла Бюффона и дротики')}
        title={mode === 'needle' ? t("Buffon's needle", 'Игла Бюффона') : t('Darts at a quarter disc', 'Дротики в четверть круга')}
        tabs={<Tabs label={t('Experiment', 'Опыт')} value={mode} onChange={setMode}
          options={[['needle', t('Needle', 'Игла')], ['dart', t('Darts', 'Дротики')]]} />}
        stage={<StageCanvas stage={stage} onThrow={() => throwMany(1)} className="bench-canvas--floor"
          label={mode === 'needle'
            ? t(`Floor ruled every d. ${n} needles thrown, ${m} cross a line. Click or press Enter to throw one.`, `Пол расчерчен через d. Брошено игл: ${n}, пересекли линию: ${m}. Щёлкните или нажмите Enter, чтобы бросить одну.`)
            : t(`Unit square with a quarter disc. ${n} darts, ${m} in the disc. Click or press Enter to throw one.`, `Единичный квадрат с четвертью круга. Дротиков: ${n}, в круге: ${m}. Щёлкните или нажмите Enter, чтобы бросить один.`)} />}
        side={<>
          <Readout lines={lines} note={mode === 'needle'
            ? t('Lit needles cross a line. R. Wolf, 1850: 5000 throws gave π ≈ 3.1596.', 'Светятся иглы, пересёкшие линию. Р. Вольф, 1850: 5000 бросков дали π ≈ 3,1596.')
            : t('Lit darts fell in the quarter disc: the share of hits is its area.', 'Светятся дротики в четверти круга: доля попаданий — его площадь.')} />
          {mode === 'needle' && (
            <Slider id="bench-needle" label={t('Needle length $\\ell$, in units of $d$', 'Длина иглы $\\ell$ в долях $d$')} value={l} display={num(l, 2)}
              min={0.1} max={1} step={0.05} onChange={setL} />
          )}
          <Controls verb={t('Throw', 'Бросить')} onThrow={throwMany} playing={auto.playing} onPlaying={auto.setPlaying} onClear={clear}
            total={n} unit={mode === 'needle' ? t('needles', 'игл') : t('darts', 'дротиков')} />
        </>}
      />
    </div>
  );
}

/* ───────────────────────── urn ───────────────────────── */

type UrnDraw = { colours: number[]; picks: number[]; t0: number };
const URN_MS = 150;

function UrnBench({ seed }: { seed: number }) {
  const root = useRef<HTMLDivElement>(null);
  const [white, setWhite] = useState(6);
  const [yellow, setYellow] = useState(4);
  const [k, setK] = useState(3);
  const [replace, setReplace] = useState<'no' | 'yes'>('no');
  const N = white + yellow;
  const kk = Math.min(k, replace === 'no' ? N : 12);
  const { r, restart } = useSeeded(seed, 17);
  const [counts, setCounts] = useState<number[]>([]);
  const last = useRef<UrnDraw | null>(null);
  const [lastJ, setLastJ] = useState<number | null>(null);
  const auto = useAuto(root);
  const law = useMemo(() => B.urnLaw(white, yellow, kk, replace === 'yes'), [white, yellow, kk, replace]);
  const total = counts.reduce((s, c) => s + c, 0);

  const stage = useStage((ctx, w, h, now) => {
    const urnW = Math.min(w * 0.36, 200), ux = 12, base = h - 18;
    const per = Math.max(3, Math.ceil(Math.sqrt(N * 1.1)));
    const rad = Math.min(11, (urnW - 22) / per / 2 - 1);
    // the urn
    ctx.strokeStyle = '#6d6d6d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ux + 6, 26);
    ctx.lineTo(ux + 6, base - 10);
    ctx.quadraticCurveTo(ux + 6, base, ux + 16, base);
    ctx.lineTo(ux + urnW - 16, base);
    ctx.quadraticCurveTo(ux + urnW - 6, base, ux + urnW - 6, base - 10);
    ctx.lineTo(ux + urnW - 6, 26);
    ctx.stroke();
    ctx.fillStyle = C.dim;
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.fillText(`N = ${N}, M = ${yellow}`, ux + 8, 16);
    const d = last.current;
    const age = d ? now - d.t0 : Infinity;
    const out = new Set(d && replace === 'no' && age < d.picks.length * URN_MS + 500 ? d.picks.filter((_, i) => age > i * URN_MS) : []);
    const slot = (b: number) => {
      const row = Math.floor(b / per), col = b % per;
      return [ux + 14 + rad + col * (rad * 2 + 2) + (row % 2) * rad * 0.5, base - 4 - rad - row * (rad * 2 + 1)];
    };
    const ball = (x: number, y: number, yel: boolean, alpha = 1) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = yel ? C.signal : '#d9d9d9';
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff55';
      ctx.beginPath();
      ctx.arc(x - rad * 0.35, y - rad * 0.35, rad * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    };
    const jiggle = (b: number) => (auto.running ? Math.sin(now / 300 + b * 1.7) * 0.6 : 0);
    for (let b = 0; b < N; b++) if (!out.has(b)) { const [x, y] = slot(b); ball(x + jiggle(b), y, b < yellow); }
    // the tray: the balls of the last draw, in the order they came out
    const tx = ux + urnW + 18, trayW = w - tx - 8;
    const histTop = 40, histH = h - histTop - 22;
    ctx.fillStyle = C.dim;
    ctx.fillText(t('last draw', 'последняя выборка'), tx, 16);
    let moving = false;
    if (d) {
      d.picks.forEach((b, i) => {
        const e = (age - i * URN_MS) / 420;
        const [sx, sy] = slot(b);
        const fx = tx + rad + i * (rad * 2 + 4), fy = 28;
        if (e <= 0) return;
        const q = ease(e);
        ball(sx + (fx - sx) * q, sy + (fy - sy) * q - Math.sin(Math.PI * q) * 30, d.colours[i] === 1);
        if (e < 1) moving = true;
      });
    }
    // the histogram of X, the number of yellow balls in a draw, with the exact law
    const hx = tx, hw = trayW, cols = kk + 1, cw = hw / cols;
    const top = Math.max(...law, ...counts.map((c) => (total ? c / total : 0))) * 1.15 || 1;
    ctx.strokeStyle = C.rule;
    ctx.beginPath(); ctx.moveTo(hx, histTop + histH + 0.5); ctx.lineTo(hx + hw, histTop + histH + 0.5); ctx.stroke();
    for (let j = 0; j < cols; j++) {
      const f = total ? (counts[j] ?? 0) / total : 0;
      const bh = (f / top) * histH, x = hx + j * cw;
      ctx.fillStyle = j === lastJ && moving ? '#ffffff40' : '#ffffff22';
      ctx.fillRect(x + 3, histTop + histH - bh, cw - 6, bh);
      ctx.strokeStyle = '#bdbdbd';
      ctx.strokeRect(x + 3.5, histTop + histH - bh + 0.5, cw - 7, bh);
      const ph = (law[j] / top) * histH;
      ctx.strokeStyle = C.signal;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 1, histTop + histH - ph); ctx.lineTo(x + cw - 1, histTop + histH - ph); ctx.stroke();
      ctx.lineWidth = 1;
      ctx.fillStyle = j === lastJ ? C.ink : C.dim;
      ctx.textAlign = 'center';
      ctx.fillText(String(j), x + cw / 2, histTop + histH + 14);
      ctx.textAlign = 'start';
    }
    return moving || auto.running;
  });
  // the urn jiggles while the bench runs
  useEffect(() => { stage.kick(); }, [auto.running, stage]);

  const clear = useCallback(() => {
    restart();
    last.current = null;
    setCounts([]);
    setLastJ(null);
    stage.kick();
  }, [restart, stage]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { clear(); }, [white, yellow, kk, replace, seed]);

  const throwMany = (n: number) => {
    const next = counts.slice();
    let d = null;
    for (let i = 0; i < n; i++) {
      d = B.drawFromUrn(r.current, white, yellow, kk, replace === 'yes');
      next[d.yellow] = (next[d.yellow] ?? 0) + 1;
    }
    if (d) { last.current = { ...d, t0: auto.reduced ? -1e9 : performance.now() }; setLastJ(d.yellow); }
    setCounts(next);
    stage.kick();
  };
  useTrickle(auto.running && total < 20000, 900, () => throwMany(1));

  const j = lastJ ?? Math.round((kk * yellow) / N);
  const mean = total ? counts.reduce((s, c, i) => s + i * (c ?? 0), 0) / total : null;
  const lines = [
    replace === 'no'
      ? `P(X = j) = \\dfrac{C_{${yellow}}^{\\,j}\\, C_{${white}}^{\\,${kk} - j}}{C_{${N}}^{\\,${kk}}}`
      : `P(X = j) = C_{${kk}}^{\\,j}\\, p^{j} q^{${kk} - j},\\quad p = \\dfrac{${yellow}}{${N}}`,
    `X = ${j}{:}\\quad \\dfrac{m}{n} ${fr(counts[j] ?? 0, total)},\\quad P(X = ${j}) = ${tn(law[j] ?? 0)}`,
    `\\bar{X} = ${tn(mean)} \\;\\to\\; MX = k\\,\\dfrac{M}{N} = ${tn((kk * yellow) / N)}`,
  ];
  return (
    <div ref={root}>
      <BenchFrame
        label={t('Lab bench: an urn of white and yellow balls', 'Лабораторный стол: урна с белыми и жёлтыми шарами')}
        title={t('Urn', 'Урна с шарами')}
        tabs={<Tabs label={t('Scheme', 'Схема')} value={replace} onChange={setReplace}
          options={[['no', t('without replacement', 'без возвращения')], ['yes', t('with replacement', 'с возвращением')]]} />}
        stage={<StageCanvas stage={stage} onThrow={() => throwMany(1)}
          label={t(`Urn of ${white} white and ${yellow} yellow balls; draws of ${kk}. ${total} draws so far. Click or press Enter to draw.`, `Урна: ${white} белых и ${yellow} жёлтых шаров, выборки по ${kk}. Сделано выборок: ${total}. Щёлкните или нажмите Enter, чтобы вытянуть.`)} />}
        side={<>
          <Readout lines={lines} note={t('Bars: how often a draw held j yellow balls. Yellow ticks: the exact law.', 'Столбики — как часто в выборке было j жёлтых шаров; жёлтые риски — точный закон.')} />
          <div className="bench-params">
            <Slider id="bench-white" label={t('White balls', 'Белых шаров')} value={white} display={String(white)} min={1} max={15} step={1} onChange={setWhite} />
            <Slider id="bench-yellow" label={t('Yellow balls $M$', 'Жёлтых шаров $M$')} value={yellow} display={String(yellow)} min={1} max={15} step={1} onChange={setYellow} />
            <Slider id="bench-k" label={t('Balls per draw $k$', 'Шаров в выборке $k$')} value={kk} display={String(kk)} min={1} max={Math.min(8, replace === 'no' ? N : 8)} step={1} onChange={setK} />
          </div>
          <Controls verb={t('Draw', 'Вытянуть')} onThrow={throwMany} playing={auto.playing} onPlaying={auto.setPlaying} onClear={clear}
            total={total} unit={t('draws', 'выборок')} />
        </>}
      />
    </div>
  );
}

/* ───────────────────────── frequency: coins and a die ───────────────────────── */

const HISTORY = [
  { n: 4040, w: 2048 / 4040, en: 'Buffon', ru: 'Бюффон' },
  { n: 24000, w: 12012 / 24000, en: 'Pearson', ru: 'Пирсон' },
];

function CoinBench({ seed }: { seed: number }) {
  const root = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'coin' | 'die'>('coin');
  const faces = mode === 'coin' ? 2 : 6;
  const p = 1 / faces;
  const { r, restart } = useSeeded(seed, mode === 'coin' ? 19 : 23);
  const tray = useRef<{ face: number; t0: number }[]>([]);
  const path = useRef<[number, number][]>([]);
  const [count, setCount] = useState({ n: 0, m: 0 });
  const live = useRef(count);
  live.current = count;
  const auto = useAuto(root);
  // the event A: heads, or a six
  const hit = (f: number) => f === faces;

  const stage = useStage((ctx, w, h, now) => {
    const trayW = Math.min(w * 0.36, 190);
    const cols = 6, cell = Math.min(30, (trayW - 8) / cols), rows = 5;
    let moving = false;
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.fillStyle = C.dim;
    ctx.fillText(t('last throws', 'последние броски'), 8, 14);
    tray.current.slice(-cols * rows).forEach((it, i, arr) => {
      const slotI = arr.length - 1 - i;
      const x = 8 + (slotI % cols) * cell + cell / 2, y = 26 + Math.floor(slotI / cols) * cell + cell / 2;
      const e = (now - it.t0) / 480;
      if (e < 1) moving = true;
      const spin = e < 1 ? Math.abs(Math.cos(ease(e) * Math.PI * 3)) : 1;
      const lit = hit(it.face);
      const s = cell * 0.4;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(mode === 'coin' ? Math.max(0.08, spin) : 1, 1);
      if (mode === 'die' && e < 1) ctx.rotate((1 - ease(e)) * 4);
      ctx.strokeStyle = lit ? C.signal : '#8a8a8a';
      ctx.fillStyle = lit ? '#e8e48526' : '#ffffff0a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (mode === 'coin') ctx.arc(0, 0, s, 0, Math.PI * 2);
      else if (typeof ctx.roundRect === 'function') ctx.roundRect(-s, -s, 2 * s, 2 * s, 3);
      else ctx.rect(-s, -s, 2 * s, 2 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = lit ? C.signal : '#bdbdbd';
      if (mode === 'coin') {
        ctx.font = `${Math.round(s * 1.05)}px "Space Grotesk Variable", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.face === 2 ? t('H', 'Г') : t('T', 'Ц'), 0, 1);
        ctx.textAlign = 'start';
        ctx.textBaseline = 'alphabetic';
      } else pips(ctx, it.face, s);
      ctx.restore();
    });
    // the running frequency m/n on a log scale of n, with the 3σ corridor around p
    const gx = trayW + 34, gw = w - gx - 12, gy = 12, gh = h - 40;
    const lx = (n: number) => gx + (Math.log10(Math.max(1, n)) / 5) * gw;
    const span = 0.5;
    const ly = (v: number) => gy + gh / 2 - ((v - p) / span) * gh;
    ctx.save();
    ctx.beginPath(); ctx.rect(gx, gy, gw, gh); ctx.clip();
    ctx.fillStyle = '#e8e4850c';
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) { const n = 10 ** (i / 12); ctx.lineTo(lx(n), ly(p + 3 * Math.sqrt((p * (1 - p)) / n))); }
    for (let i = 60; i >= 0; i--) { const n = 10 ** (i / 12); ctx.lineTo(lx(n), ly(p - 3 * Math.sqrt((p * (1 - p)) / n))); }
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = C.rule;
    ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
    ctx.fillStyle = C.dim;
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    for (let e = 0; e <= 5; e++) {
      ctx.fillText(e === 0 ? '1' : `10${'⁰¹²³⁴⁵'[e]}`, lx(10 ** e), gy + gh + 13);
      ctx.strokeStyle = '#1d1d1d';
      ctx.beginPath(); ctx.moveTo(lx(10 ** e) + 0.5, gy); ctx.lineTo(lx(10 ** e) + 0.5, gy + gh); ctx.stroke();
    }
    ctx.textAlign = 'start';
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = C.signal;
    ctx.beginPath(); ctx.moveTo(gx, ly(p)); ctx.lineTo(gx + gw, ly(p)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = C.signal;
    ctx.fillText(`P(A) = ${mode === 'coin' ? '1/2' : '1/6'}`, gx + gw - 82, ly(p) - 6);
    ctx.save();
    ctx.beginPath(); ctx.rect(gx, gy, gw, gh); ctx.clip();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    path.current.forEach(([n, v], i) => (i ? ctx.lineTo(lx(n), ly(v)) : ctx.moveTo(lx(n), ly(v))));
    ctx.stroke();
    ctx.restore();
    const cur = live.current;
    if (cur.n) {
      ctx.fillStyle = C.ink;
      ctx.beginPath(); ctx.arc(lx(cur.n), ly(cur.m / cur.n), 3, 0, Math.PI * 2); ctx.fill();
    }
    if (mode === 'coin') for (const hp of HISTORY) {
      const x = lx(hp.n), y = ly(hp.w);
      ctx.strokeStyle = '#cfcfcf';
      ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = '#cfcfcf';
      ctx.fillText(t(hp.en, hp.ru), x - 18, y - 22 + (hp.n > 10000 ? 44 : 0));
    }
    ctx.fillStyle = C.dim;
    ctx.fillText('n', gx + gw - 8, gy + gh - 6);
    ctx.fillText('m/n', gx + 4, gy + 12);
    return moving;
  });

  const clear = useCallback(() => {
    restart();
    tray.current = [];
    path.current = [];
    setCount({ n: 0, m: 0 });
    stage.kick();
  }, [restart, stage]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { clear(); }, [mode, seed]);

  const throwMany = (k: number) => {
    let { n, m } = live.current;
    const now = performance.now();
    const fresh: { face: number; t0: number }[] = [];
    for (let i = 0; i < k; i++) {
      const f = B.roll(r.current, faces);
      n++;
      if (hit(f)) m++;
      const prev = path.current[path.current.length - 1];
      if (!prev || n < 300 || n >= prev[0] * 1.004) path.current.push([n, m / n]);
      if (k - i <= 30) fresh.push({ face: f, t0: auto.reduced ? -1e9 : now + (i - Math.max(0, k - 12)) * 40 });
    }
    tray.current = tray.current.concat(fresh).slice(-30);
    live.current = { n, m };
    setCount({ n, m });
    stage.kick();
  };
  useTrickle(auto.running && count.n < 100000, 360, () => throwMany(1));

  const { n, m } = count;
  const w = n ? m / n : null;
  const lines = [
    `W(A) = \\dfrac{m}{n} ${fr(m, n)}`,
    `P(A) = ${mode === 'coin' ? '\\dfrac{1}{2}' : '\\dfrac{1}{6}'} = ${tn(p)}`,
    `|W(A) - P(A)| = ${tn(w == null ? null : Math.abs(w - p))}${n ? `\\;\\le\\; 3\\sqrt{\\dfrac{pq}{n}} = ${tn(3 * Math.sqrt((p * (1 - p)) / n))}` : ''}`,
  ];
  return (
    <div ref={root}>
      <BenchFrame
        label={t('Lab bench: coin and die throws', 'Лабораторный стол: броски монеты и кости')}
        title={mode === 'coin' ? t('Coin: A = heads', 'Монета: A — выпал герб') : t('Die: A = a six', 'Кость: A — выпала шестёрка')}
        tabs={<Tabs label={t('Experiment', 'Опыт')} value={mode} onChange={setMode}
          options={[['coin', t('Coin', 'Монета')], ['die', t('Die', 'Кость')]]} />}
        stage={<StageCanvas stage={stage} onThrow={() => throwMany(1)}
          label={t(`${n} throws, A happened ${m} times. Click or press Enter to throw.`, `Бросков: ${n}, событие A наступило ${m} раз. Щёлкните или нажмите Enter, чтобы бросить.`)} />}
        side={<>
          <Readout lines={lines} note={mode === 'coin'
            ? t('Diamonds: Buffon, 4040 throws, 2048 heads; Pearson, 24000 throws, 12012 heads. The band is p ± 3√(pq/n).', 'Ромбы: Бюффон — 4040 бросков, 2048 гербов; Пирсон — 24 000 бросков, 12 012 гербов. Полоса — p ± 3√(pq/n).')
            : t('The band is p ± 3√(pq/n): the frequency leaves it rarely, and it narrows as n grows.', 'Полоса — p ± 3√(pq/n): частота редко выходит из неё, а сама полоса сужается с ростом n.')} />
          <Controls verb={t('Throw', 'Бросить')} onThrow={throwMany} playing={auto.playing} onPlaying={auto.setPlaying} onClear={clear}
            total={n} unit={t('throws', 'бросков')} />
        </>}
      />
    </div>
  );
}

function pips(ctx: CanvasRenderingContext2D, face: number, s: number) {
  const q = s * 0.5, at: Record<number, [number, number][]> = {
    1: [[0, 0]], 2: [[-q, -q], [q, q]], 3: [[-q, -q], [0, 0], [q, q]], 4: [[-q, -q], [q, -q], [-q, q], [q, q]],
    5: [[-q, -q], [q, -q], [0, 0], [-q, q], [q, q]], 6: [[-q, -q], [q, -q], [-q, 0], [q, 0], [-q, q], [q, q]],
  };
  for (const [x, y] of at[face]) { ctx.beginPath(); ctx.arc(x, y, Math.max(1.2, s * 0.16), 0, Math.PI * 2); ctx.fill(); }
}

/* ───────────────────────── events: two dice and Ω ───────────────────────── */

type DiceId = B.DiceEventId;

function DiceBench({ seed }: { seed: number }) {
  const root = useRef<HTMLDivElement>(null);
  const [event, setEvent] = useState<DiceId>('sum');
  const [s, setS] = useState(7);
  const { r, restart } = useSeeded(seed, 29);
  const grid = useRef<number[]>(new Array(36).fill(0));
  const lastRoll = useRef<{ a: number; b: number; t0: number } | null>(null);
  const [count, setCount] = useState({ n: 0, hits: 0 });
  const auto = useAuto(root);
  const cells = useMemo(() => B.diceEvent(event, s), [event, s]);
  const inA = useMemo(() => new Set(cells.map(([a, b]) => (a - 1) * 6 + (b - 1))), [cells]);
  const inARef = useRef(inA);
  inARef.current = inA;

  const stage = useStage((ctx, w, h, now) => {
    let moving = false;
    // the two dice
    const sideW = Math.min(h - 34, w - 150), leftW = w - sideW - 40;
    const ds = Math.max(30, Math.min(70, leftW / 3.2)), dx = Math.max(12, (leftW - ds * 2 - 14) / 2), dy = h / 2 - ds * 0.95;
    const lr = lastRoll.current;
    const e = lr ? (now - lr.t0) / 620 : 1;
    if (e < 1) moving = true;
    [0, 1].forEach((i) => {
      const face = lr ? (e < 1 ? 1 + Math.floor(((now / 70) + i * 3) % 6) : i ? lr.b : lr.a) : i ? 4 : 3;
      ctx.save();
      ctx.translate(dx + ds / 2 + i * (ds + 14), dy + ds / 2 + i * (ds * 0.9) - (e < 1 ? Math.abs(Math.sin(ease(e) * Math.PI * 2)) * 18 * (1 - e) : 0));
      if (e < 1) ctx.rotate((1 - ease(e)) * (i ? -5 : 5));
      ctx.fillStyle = '#161616';
      ctx.strokeStyle = '#bdbdbd';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(-ds / 2, -ds / 2, ds, ds, 6);
      else ctx.rect(-ds / 2, -ds / 2, ds, ds);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.ink;
      pips(ctx, face, ds / 2.2);
      ctx.restore();
    });
    // Ω = {1…6}², every cell an outcome (a, b); its brightness is how often it came up
    const side = Math.min(h - 34, w - 150), cs = side / 6, ox = w - side - 14, oy = 20;
    const g = grid.current, top = Math.max(1, ...g);
    ctx.font = '10px "IBM Plex Mono", monospace';
    for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) {
      const i = a * 6 + b, x = ox + b * cs, y = oy + a * cs, lit = inARef.current.has(i);
      const v = g[i] / top;
      ctx.fillStyle = lit ? `rgba(232,228,133,${0.08 + 0.5 * v})` : `rgba(255,255,255,${0.03 + 0.28 * v})`;
      ctx.fillRect(x + 1.5, y + 1.5, cs - 3, cs - 3);
      ctx.strokeStyle = lit ? '#a9a66a' : '#2b2b2b';
      ctx.strokeRect(x + 1.5, y + 1.5, cs - 3, cs - 3);
      if (lr && e >= 1 && lr.a === a + 1 && lr.b === b + 1) {
        const f = Math.max(0, 1 - (now - lr.t0 - 620) / 700);
        if (f > 0) { moving = true; ctx.strokeStyle = `rgba(255,255,255,${f})`; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, cs - 2, cs - 2); ctx.lineWidth = 1; }
      }
      if (cs > 26) { ctx.fillStyle = lit ? '#e8e485bb' : '#8a8a8a99'; ctx.fillText(String(g[i] || ''), x + 4, y + 12); }
    }
    ctx.fillStyle = C.dim;
    ctx.textAlign = 'center';
    for (let i = 0; i < 6; i++) {
      ctx.fillText(String(i + 1), ox + i * cs + cs / 2, oy - 6);
      ctx.fillText(String(i + 1), ox - 9, oy + i * cs + cs / 2 + 3);
    }
    ctx.textAlign = 'start';
    ctx.font = 'italic 14px "Instrument Serif", serif';
    ctx.fillText('Ω', ox - 22, oy - 4);
    return moving;
  });

  const clear = useCallback(() => {
    restart();
    grid.current = new Array(36).fill(0);
    lastRoll.current = null;
    setCount({ n: 0, hits: 0 });
    stage.kick();
  }, [restart, stage]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { clear(); }, [seed]);
  // a new event keeps the throws: the same rolls are read against another A
  useEffect(() => {
    setCount((c) => ({ ...c, hits: grid.current.reduce((acc, v, i) => acc + (inA.has(i) ? v : 0), 0) }));
    stage.kick();
  }, [inA, stage]);

  const throwMany = (k: number) => {
    let a = 1, b = 1, hits = 0;
    for (let i = 0; i < k; i++) {
      a = B.roll(r.current, 6);
      b = B.roll(r.current, 6);
      grid.current[(a - 1) * 6 + (b - 1)]++;
      if (inA.has((a - 1) * 6 + (b - 1))) hits++;
    }
    lastRoll.current = { a, b, t0: auto.reduced ? -1e9 : performance.now() };
    setCount((c) => ({ n: c.n + k, hits: c.hits + hits }));
    stage.kick();
  };
  useTrickle(auto.running && count.n < 50000, 1100, () => throwMany(1));

  const m = cells.length;
  const name: Record<DiceId, string> = {
    sum: `a + b = ${s}`, double: 'a = b', atLeast: `a + b \\ge ${s}`, firstBigger: 'a > b',
  };
  const lines = [
    `A = \\{(a, b) : ${name[event]}\\},\\quad P(A) = \\dfrac{m}{n} = \\dfrac{${m}}{36} = ${tn(m / 36)}`,
    `W(A) = \\dfrac{m_A}{N} ${fr(count.hits, count.n)}`,
    `\\bar{A}{:}\\;\\; P(\\bar{A}) = 1 - P(A) = ${tn(1 - m / 36)}`,
  ];
  const needsS = event === 'sum' || event === 'atLeast';
  return (
    <div ref={root}>
      <BenchFrame
        label={t('Lab bench: two dice and the space of outcomes', 'Лабораторный стол: две кости и пространство исходов')}
        title={t('Two dice', 'Две игральные кости')}
        tabs={<Tabs label={t('Event A', 'Событие A')} value={event} onChange={setEvent}
          options={[['sum', t('sum = s', 'сумма = s')], ['atLeast', t('sum ≥ s', 'сумма ≥ s')], ['double', t('double', 'дубль')], ['firstBigger', 'a > b']]} />}
        stage={<StageCanvas stage={stage} onThrow={() => throwMany(1)}
          label={t(`Two dice and the 36 outcomes. ${count.n} rolls, A happened ${count.hits} times. Click or press Enter to roll.`, `Две кости и 36 исходов. Бросков: ${count.n}, A наступило ${count.hits} раз. Щёлкните или нажмите Enter, чтобы бросить.`)} />}
        side={<>
          <Readout lines={lines} note={t('Each cell is one outcome (a, b); lit cells make up A. The brighter a cell, the more often it came up.', 'Каждая клетка — исход (a, b); светлые жёлтые клетки составляют A. Чем ярче клетка, тем чаще он выпадал.')} />
          {needsS && <Slider id="bench-s" label={t('Sum $s$', 'Сумма $s$')} value={s} display={String(s)} min={2} max={12} step={1} onChange={setS} />}
          <Controls verb={t('Roll', 'Бросить')} onThrow={throwMany} playing={auto.playing} onPlaying={auto.setPlaying} onClear={clear}
            total={count.n} unit={t('rolls', 'бросков')} />
        </>}
      />
    </div>
  );
}

/* ───────────────────────── Bayes: urns of three kinds ───────────────────────── */

const SIZE = 5;

function BayesBench({ seed }: { seed: number }) {
  const root = useRef<HTMLDivElement>(null);
  const [urns, setUrns] = useState([3, 2, 1]);
  // a zero urn stays zero; one urn goes down only while another urn still holds balls, so some urn always stays
  const fewerUrns = (u: number[], i: number) => (u[i] === 0 || u.filter(Boolean).length <= 1 ? u : u.map((v, j) => (j === i ? v - 1 : v)));
  const [yellow, setYellow] = useState([1, 3, 5]);
  const { r, restart } = useSeeded(seed, 31);
  const [obs, setObs] = useState({ n: 0, hits: [0, 0, 0], miss: [0, 0, 0] });
  const [last, setLast] = useState<{ kind: number; ball: number; yellow: boolean; id: number } | null>(null);
  const auto = useAuto(root);
  const law = useMemo(() => B.bayesLaw(urns, yellow, SIZE), [urns, yellow]);
  const clear = useCallback(() => { restart(); setObs({ n: 0, hits: [0, 0, 0], miss: [0, 0, 0] }); setLast(null); }, [restart]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { clear(); }, [urns, yellow, seed]);
  const throwMany = (k: number) => {
    const hits = obs.hits.slice(), miss = obs.miss.slice();
    let tr = null;
    for (let i = 0; i < k; i++) {
      tr = B.bayesTrial(r.current, urns, yellow, SIZE);
      (tr.yellow ? hits : miss)[tr.kind]++;
    }
    setObs({ n: obs.n + k, hits, miss });
    if (tr) setLast({ ...tr, id: (last?.id ?? 0) + 1 });
  };
  useTrickle(auto.running && obs.n < 50000, 900, () => throwMany(1));
  const m = obs.hits.reduce((s, v) => s + v, 0);
  const H = ['H_1', 'H_2', 'H_3'];
  const focus = last?.kind ?? 0;
  const lines = [
    `P(A) = \\sum_{i=1}^{3} P(H_i)\\,P(A \\mid H_i) = ${tn(law.pa)}`,
    `P(${H[focus]} \\mid A) = \\dfrac{P(${H[focus]})\\,P(A \\mid ${H[focus]})}{P(A)} = ${tn(law.post[focus])}`,
    `W(${H[focus]} \\mid A) = \\dfrac{m_${focus + 1}}{m} ${fr(obs.hits[focus], m)}`,
  ];
  const VB = { w: 600, h: 250 };
  const col = (i: number) => 40 + i * 190;
  const maxTube = Math.max(1, ...obs.hits);
  return (
    <div ref={root}>
      <BenchFrame
        label={t('Lab bench: Bayes with three kinds of urns', 'Лабораторный стол: формула Байеса и урны трёх составов')}
        title={t('Which urn was it? A = the ball is yellow', 'Из какой урны шар? A — шар жёлтый')}
        stage={
          <svg className="bench-svg" viewBox={`0 0 ${VB.w} ${VB.h}`} role="group"
            aria-label={t(`Three kinds of urns. ${obs.n} trials, ${m} yellow balls.`, `Урны трёх составов. Испытаний: ${obs.n}, жёлтых шаров: ${m}.`)}>
            {urns.map((c, i) => {
              const x = col(i), post = m ? obs.hits[i] / m : 0;
              const th = (obs.hits[i] / maxTube) * 92;
              return (
                <g key={i} data-kind={i}>
                  <text x={x} y={16} className="bench-svg-label">{`H${'₁₂₃'[i]}`} · {c} × {t('urn', 'урна')}</text>
                  <path d={`M${x},26V74Q${x},84 ${x + 10},84H${x + 112}Q${x + 122},84 ${x + 122},74V26`} className="bench-svg-urn" />
                  {Array.from({ length: SIZE }, (_, b) => {
                    const on = b < yellow[i];
                    return (
                      <circle key={b} cx={x + 18 + b * 21.5} cy={64} r={8.5} className="bench-svg-ball" data-yellow={on || undefined}
                        role="button" tabIndex={0} aria-label={t(`Urn H${i + 1}, ball ${b + 1}: ${on ? 'yellow' : 'white'}. Press to change.`, `Урна H${i + 1}, шар ${b + 1}: ${on ? 'жёлтый' : 'белый'}. Нажмите, чтобы сменить.`)}
                        onClick={() => setYellow((y) => y.map((v, j) => (j === i ? (on ? b : b + 1) : v)))}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setYellow((y) => y.map((v, j) => (j === i ? (on ? b : b + 1) : v))); } }} />
                    );
                  })}
                  <text x={x} y={104} className="bench-svg-small">{`P(H${'₁₂₃'[i]}) = ${num(law.prior[i], 2)}  ·  P(A|H${'₁₂₃'[i]}) = ${num(law.like[i], 1)}`}</text>
                  <rect x={x + 36} y={118} width={50} height={96} className="bench-svg-tube" />
                  <rect x={x + 37} y={214 - th} width={48} height={th} className="bench-svg-fill" />
                  <line x1={x + 30} x2={x + 92} y1={214 - (law.post[i] * m / maxTube) * 92} y2={214 - (law.post[i] * m / maxTube) * 92} className="bench-svg-theory" />
                  {last && last.kind === i && !auto.reduced && (
                    <circle key={last.id} cx={x + 61} cy={64} r={7} className="bench-svg-drop" data-yellow={last.yellow || undefined} />
                  )}
                  <text x={x + 61} y={234} textAnchor="middle" className="bench-svg-value">{ti(obs.hits[i]).replace(/\\,/g, ' ')}</text>
                  <text x={x + 61} y={248} textAnchor="middle" className="bench-svg-small">{m ? `${num(post, 3)} ↔ ${num(law.post[i], 3)}` : `→ ${num(law.post[i], 3)}`}</text>
                  <g className="bench-svg-steppers">
                    <text x={x + 98} y={150} className="bench-svg-small">{t('urns', 'урн')}</text>
                    <text role="button" tabIndex={0} x={x + 98} y={170} className="bench-svg-step" aria-label={t(`More urns H${i + 1}`, `Больше урн H${i + 1}`)}
                      onClick={() => setUrns((u) => u.map((v, j) => (j === i ? Math.min(9, v + 1) : v)))}
                      onKeyDown={(e) => { if (e.key === 'Enter') setUrns((u) => u.map((v, j) => (j === i ? Math.min(9, v + 1) : v))); }}>＋</text>
                    <text role="button" tabIndex={0} x={x + 98} y={192} className="bench-svg-step" aria-label={t(`Fewer urns H${i + 1}`, `Меньше урн H${i + 1}`)}
                      onClick={() => setUrns((u) => fewerUrns(u, i))}
                      onKeyDown={(e) => { if (e.key === 'Enter') setUrns((u) => fewerUrns(u, i)); }}>－</text>
                  </g>
                </g>
              );
            })}
          </svg>
        }
        side={<>
          <Readout lines={lines} note={t('Click a ball to repaint it, ＋/－ to change the number of urns. Only yellow draws count: tubes fill with them, ticks mark the posterior.', 'Щёлкните шар, чтобы перекрасить его; ＋/－ меняют число урн. Учитываются только жёлтые шары: ими наполняются колбы, риски — апостериорные вероятности.')} />
          <Controls verb={t('Draw', 'Вытянуть')} onThrow={throwMany} playing={auto.playing} onPlaying={auto.setPlaying} onClear={clear}
            total={obs.n} unit={t('trials', 'испытаний')} />
        </>}
      />
    </div>
  );
}

/* ───────────────────────── Bernoulli: the Galton board ───────────────────────── */

type Ball = { path: number[]; k: number; t0: number; done: boolean };

function GaltonBench({ seed }: { seed: number }) {
  const root = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(10);
  const [p, setP] = useState(0.5);
  const { r, restart } = useSeeded(seed, 37);
  const balls = useRef<Ball[]>([]);
  const bins = useRef<number[]>(new Array(11).fill(0));
  const [stat, setStat] = useState({ total: 0, landed: 0, sum: 0, lastK: null as number | null });
  const statRef = useRef(stat);
  statRef.current = stat;
  const auto = useAuto(root);
  const law = useMemo(() => B.binomialPmf(n, p), [n, p]);
  const step = Math.max(26, 110 - n * 4);

  const stage = useStage((ctx, w, h, now) => {
    const top = 14, boardH = h * 0.5, binsTop = top + boardH + 8, binsH = h - binsTop - 18;
    const gap = Math.min((w - 40) / (n + 1), 44), cx = w / 2;
    const peg = (row: number, j: number) => [cx + (j - row / 2) * gap, top + (row + 0.5) * (boardH / n)];
    ctx.fillStyle = '#6a6a6a';
    for (let row = 0; row < n; row++) for (let j = 0; j <= row; j++) {
      const [x, y] = peg(row, j);
      ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    // bins and the pile, scaled so the taller of the pile and the expected pile fits
    const counts = bins.current, landed = counts.reduce((s, c) => s + c, 0);
    const binX = (k: number) => cx + (k - n / 2) * gap;
    const peak = Math.max(1, ...counts, Math.max(...law) * landed) * 1.08;
    ctx.strokeStyle = C.rule;
    for (let k = 0; k <= n + 1; k++) { const x = binX(k) - gap / 2; ctx.beginPath(); ctx.moveTo(x + 0.5, binsTop); ctx.lineTo(x + 0.5, binsTop + binsH); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(binX(0) - gap / 2, binsTop + binsH + 0.5); ctx.lineTo(binX(n) + gap / 2, binsTop + binsH + 0.5); ctx.stroke();
    for (let k = 0; k <= n; k++) {
      const bh = (counts[k] / peak) * binsH;
      ctx.fillStyle = '#ffffff2e';
      ctx.fillRect(binX(k) - gap / 2 + 2, binsTop + binsH - bh, gap - 4, bh);
      ctx.fillStyle = '#d6d6d6';
      ctx.fillRect(binX(k) - gap / 2 + 2, binsTop + binsH - bh, gap - 4, Math.min(1.5, bh));
      // the binomial law, scaled to the balls landed
      const th = landed ? ((law[k] * landed) / peak) * binsH : 0;
      if (landed) {
        ctx.strokeStyle = '#bdbdbd';
        ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.moveTo(binX(k) - gap / 2 + 2, binsTop + binsH - th); ctx.lineTo(binX(k) + gap / 2 - 2, binsTop + binsH - th); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = C.dim;
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      if (gap > 14 || k % 2 === 0) ctx.fillText(String(k), binX(k), binsTop + binsH + 13);
      ctx.textAlign = 'start';
    }
    // de Moivre–Laplace: the normal curve with mean np and variance npq
    if (landed) {
      ctx.strokeStyle = C.signal;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const x = -0.5 + (i / 120) * (n + 1);
        const y = binsTop + binsH - ((B.laplaceDensity(n, p, x) * landed) / peak) * binsH;
        const px = binX(x);
        i ? ctx.lineTo(px, y) : ctx.moveTo(px, y);
      }
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    // balls in flight
    let moving = false, newly = 0, sum = 0, lastK = null as number | null;
    for (const b of balls.current) {
      if (b.done) continue;
      const e = (now - b.t0) / step;
      if (e < 0) { moving = true; continue; }
      if (e >= n + 1) {
        b.done = true;
        counts[b.k]++;
        newly++; sum += b.k; lastK = b.k;
        continue;
      }
      moving = true;
      const row = Math.min(n - 1, Math.floor(e)), f = e - Math.floor(e);
      const j = b.path.slice(0, row).reduce((s, v) => s + v, 0);
      let x, y;
      if (e < n) {
        const [x0, y0] = peg(row, j);
        const x1 = x0 + (b.path[row] ? gap / 2 : -gap / 2);
        x = x0 + (x1 - x0) * f;
        y = y0 - 5 + (boardH / n) * f - Math.sin(Math.PI * f) * 5;
      } else {
        x = binX(b.k);
        y = top + boardH + f * (binsH * 0.6);
      }
      ctx.fillStyle = C.ink;
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
    }
    if (newly) {
      balls.current = balls.current.filter((b) => !b.done);
      const s0 = statRef.current;
      const next = { ...s0, landed: s0.landed + newly, sum: s0.sum + sum, lastK };
      statRef.current = next;
      setStat(next);
    }
    return moving;
  });

  const clear = useCallback(() => {
    restart();
    balls.current = [];
    bins.current = new Array(n + 1).fill(0);
    const z = { total: 0, landed: 0, sum: 0, lastK: null };
    statRef.current = z;
    setStat(z);
    stage.kick();
  }, [restart, stage, n]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { clear(); }, [n, p, seed]);

  const throwMany = (k: number) => {
    const now = performance.now();
    const flying = auto.reduced ? 0 : Math.min(k, 40);
    let sum = 0, landedNow = 0, lastK = null as number | null;
    for (let i = 0; i < k; i++) {
      const g = B.galton(r.current, n, p);
      if (i >= k - flying) balls.current.push({ ...g, t0: now + (i - (k - flying)) * 70, done: false });
      else { bins.current[g.k]++; sum += g.k; landedNow++; lastK = g.k; }
    }
    const s0 = statRef.current;
    const next = { total: s0.total + k, landed: s0.landed + landedNow, sum: s0.sum + sum, lastK: lastK ?? s0.lastK };
    statRef.current = next;
    setStat(next);
    stage.kick();
  };
  useTrickle(auto.running && stat.total < 50000, 380, () => throwMany(1));

  const q = 1 - p;
  const kk = stat.lastK ?? Math.round(n * p);
  const lines = [
    `P_{${n}}(k) = C_{${n}}^{\\,k}\\, p^{k} q^{${n} - k},\\quad p = ${tn(p, 2)},\\; q = ${tn(q, 2)}`,
    `P_{${n}}(${kk}) = ${tn(law[kk] ?? 0, 4)},\\quad W = \\dfrac{m_{${kk}}}{N} ${fr(bins.current[kk] ?? 0, stat.landed, 4)}`,
    `\\bar{k} = ${tn(stat.landed ? stat.sum / stat.landed : null, 2)} \\to np = ${tn(n * p, 2)},\\quad \\sqrt{npq} = ${tn(Math.sqrt(n * p * q), 2)}`,
  ];
  return (
    <div ref={root}>
      <BenchFrame
        label={t('Lab bench: the Galton board', 'Лабораторный стол: доска Гальтона')}
        title={t('Galton board: n trials, k successes', 'Доска Гальтона: n испытаний, k успехов')}
        stage={<StageCanvas stage={stage} onThrow={() => throwMany(1)} className="bench-canvas--tall"
          label={t(`Galton board with ${n} rows; at each peg a ball goes right with probability ${p}. ${stat.landed} balls landed. Click or press Enter to drop one.`, `Доска Гальтона, ${n} рядов; на каждом штырьке шар уходит вправо с вероятностью ${num(p, 2)}. Упало шаров: ${stat.landed}. Щёлкните или нажмите Enter, чтобы бросить.`)} />}
        side={<>
          <Readout lines={lines} note={t('Each peg is one Bernoulli trial: right is a success. Dashes: the binomial law; yellow: the de Moivre–Laplace curve.', 'Каждый штырёк — испытание Бернулли: вправо — успех. Штрихи — биномиальный закон, жёлтая кривая — приближение Муавра — Лапласа.')} />
          <div className="bench-params">
            <Slider id="bench-n" label={t('Rows $n$', 'Рядов $n$')} value={n} display={String(n)} min={2} max={20} step={1} onChange={setN} />
            <Slider id="bench-p" label={t('Right at a peg, $p$', 'Вправо на штырьке, $p$')} value={p} display={num(p, 2)} min={0.05} max={0.95} step={0.05} onChange={setP} />
          </div>
          <Controls verb={t('Drop', 'Бросить')} onThrow={throwMany} playing={auto.playing} onPlaying={auto.setPlaying} onClear={clear}
            total={stat.total} unit={t('balls', 'шаров')} />
        </>}
      />
    </div>
  );
}
