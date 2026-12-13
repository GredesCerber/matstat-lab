import { useEffect, useState, type CSSProperties } from 'react';
import { t, useLang } from '../i18n';
import { useStationReducedMotion } from '../motion-preference';
import type { UrnTrial } from './kernel-contract';
import { URN_COLOURS } from './urn-draw';
import { boxState, drawState, trialSteps } from './urn-trial-math.mjs';

/**
 * #551: one seeded trial of the urn views 1–3, replayed from the kernel's `urnTrial` (repetition 0 of the draw the
 * counters use; nothing random here). Views 1–2 reuse the look of `UrnDraw` (#89): the balls leave the urn one by one
 * into the tray, a drawn ball leaves a hole without replacement; view 3 drops the balls into their boxes and marks the
 * boxes left empty. The chart marks the bar of the outcome (see `trialMark`). The replay runs only while the station
 * plays; reduced motion, a pause or a new result shows the final state at once.
 */
const W = 660, H = 210;
const JAR = { x: 22, y: 26, w: 250, h: 168 };
const TRAY = { x: 312, y: 70, w: 330 };
/** View 1 numbers every ball in one colour; view 2 has red and white balls. */
const NUMBERED = URN_COLOURS[0], RED = URN_COLOURS[2], WHITE = URN_COLOURS[5];

function jarLayout(n: number) {
  const ratio = JAR.w / JAR.h;
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * ratio)));
  const rows = Math.max(1, Math.ceil(n / cols));
  const cell = Math.min(JAR.w / cols, JAR.h / rows, 32);
  const r = Math.max(2.2, cell * 0.42);
  const x0 = JAR.x + (JAR.w - cols * cell) / 2 + cell / 2;
  const y0 = JAR.y + JAR.h - cell / 2;
  return { r, at: (i: number) => ({ x: x0 + (i % cols) * cell, y: y0 - Math.floor(i / cols) * cell }) };
}
function trayLayout(count: number) {
  const perRow = Math.min(count, 15);
  const cell = Math.min(22, TRAY.w / Math.max(perRow, 1));
  const r = Math.max(2.4, cell * 0.42);
  return { r, at: (k: number) => ({ x: TRAY.x + cell / 2 + (k % 15) * cell, y: TRAY.y + Math.floor(k / 15) * (cell + 6) }) };
}

export function UrnTrialModel({ trial, drawKey, playing }: { trial: UrnTrial; drawKey: number; playing: boolean }) {
  useLang();
  const reduced = useStationReducedMotion();
  const total = trialSteps(trial);
  const identity = `${drawKey}|${JSON.stringify(trial)}`;
  const animate = playing && !reduced && total > 0;
  const [progress, setProgress] = useState({ id: identity, step: animate ? 0 : total });
  // A new result restarts at ball 0; a pause, reduced motion or a stale step shows the whole trial at once.
  const step = !animate ? total : progress.id === identity ? progress.step : 0;
  useEffect(() => {
    if (!animate) return;
    setProgress({ id: identity, step: 0 });
    const every = Math.max(45, Math.min(150, 950 / total));
    let k = 0;
    const timer = setInterval(() => {
      k++;
      setProgress({ id: identity, step: k });
      if (k >= total) clearInterval(timer);
    }, every);
    return () => clearInterval(timer);
  }, [identity, animate, total]);
  const done = step >= total;

  return (
    <section className="urn-draw urn-trial" data-testid="urn-trial" aria-label={t('One trial', 'Один опыт')} data-kind={trial.kind}
      data-bar={trial.bar ?? undefined} data-done={done || undefined} data-still={!animate || undefined} data-reduced={reduced || undefined}
      data-replace={(trial.kind === 'numbers' && trial.replace) || undefined}>
      {trial.kind === 'boxes' ? <Boxes trial={trial} step={step} drawKey={drawKey} /> : <Draw trial={trial} step={step} drawKey={drawKey} />}
    </section>
  );
}

function Draw({ trial, step, drawKey }: { trial: Extract<UrnTrial, { kind: 'numbers' | 'red' }>; step: number; drawKey: number }) {
  const numbers = trial.kind === 'numbers';
  const replace = numbers && trial.replace;
  const final = drawState(trial);
  const now = drawState(trial, step);
  const out = new Set(now.out);
  const jar = jarLayout(trial.n), tray = trayLayout(final.drawn.length);
  const colour = (b: number) => (numbers ? NUMBERED : b < trial.red ? RED : WHITE);
  const label = (b: number) => (numbers ? String(b + 1) : b < trial.red ? t('red', 'красный') : t('white', 'белый'));
  const seq = final.drawn.map(label).join(', ');
  const k = final.drawn.length;
  const mode = replace ? t('with replacement: the ball goes back', 'с возвращением: шар возвращается') : t('without replacement: the ball stays out', 'без возвращения: шар не возвращается');
  let outcome: string;
  if (trial.kind === 'red') {
    outcome = t(`X = ${final.marked} red of ${k} drawn · bar s = ${trial.bar}`, `X = ${final.marked} красных из ${k} вынутых · столбик s = ${trial.bar}`);
  } else {
    const sample = k ? `(${final.sample.map((b) => b + 1).join(', ')})` : '∅';
    const same = k ? (final.allEqual ? t('all numbers equal', 'все номера равны') : t('not all numbers equal', 'номера не все равны')) : t('nothing drawn', 'ничего не вынуто');
    const bar = trial.bar == null ? t('the samples are not listed, so no bar', 'выборки не перечислены, столбика нет') : t(`bar ${trial.bar}`, `столбик ${trial.bar}`);
    outcome = t(`Sample ${sample} · ${same} · ${bar}`, `Выборка ${sample} · ${same} · ${bar}`);
  }
  const summary = trial.kind === 'red'
    ? t(`Urn of ${trial.n} balls, ${trial.red} red; ${k} drawn without replacement, in order: ${seq || 'none'}; ${final.marked} red`,
        `Урна из ${trial.n} шаров, ${trial.red} красных; вынуто ${k} без возвращения, по порядку: ${seq || 'ничего'}; красных ${final.marked}`)
    : t(`Urn of ${trial.n} numbered balls; ${k} drawn ${replace ? 'with' : 'without'} replacement, in order: ${seq || 'none'}`,
        `Урна из ${trial.n} пронумерованных шаров; вынуто ${k} ${replace ? 'с возвращением' : 'без возвращения'}, по порядку: ${seq || 'ничего'}`);
  return (
    <>
      <div className="urn-head">
        <span className="urn-legend">
          {trial.kind === 'red' ? <>
            <span className="urn-chip" data-focus><i style={{ background: RED }} aria-hidden />{t('red', 'красные')} · {trial.red}</span>
            <span className="urn-chip"><i style={{ background: WHITE }} aria-hidden />{t('white', 'белые')} · {trial.n - trial.red}</span>
          </> : <span className="urn-chip"><i style={{ background: NUMBERED }} aria-hidden />{t(`balls 1…${trial.n}`, `шары 1…${trial.n}`)}</span>}
        </span>
        <span className="urn-mode">{mode}</span>
      </div>
      <p className="urn-sample-title">{t(`One trial: ${k} balls drawn one by one`, `Один опыт: ${k} шаров по одному`)}</p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
        <path className="urn-jar" d={`M${JAR.x - 8},${JAR.y - 10} L${JAR.x - 8},${JAR.y + JAR.h + 8} Q${JAR.x - 8},${JAR.y + JAR.h + 16} ${JAR.x},${JAR.y + JAR.h + 16} L${JAR.x + JAR.w},${JAR.y + JAR.h + 16} Q${JAR.x + JAR.w + 8},${JAR.y + JAR.h + 16} ${JAR.x + JAR.w + 8},${JAR.y + JAR.h + 8} L${JAR.x + JAR.w + 8},${JAR.y - 10}`} />
        {Array.from({ length: trial.n }, (_, id) => {
          const p = jar.at(id);
          return (
            <g key={id} className="urn-ball" data-ball={id} data-out={out.has(id) || undefined} data-focus={(!numbers && id < trial.red) || undefined}>
              <circle cx={p.x} cy={p.y} r={jar.r} fill={colour(id)} />
              {numbers && jar.r >= 7 && <text className="urn-num" x={p.x} y={p.y} aria-hidden>{id + 1}</text>}
            </g>
          );
        })}
        {Array.from({ length: k }, (_, j) => {
          const p = tray.at(j);
          return <circle key={`slot${j}`} className="urn-slot" cx={p.x} cy={p.y} r={tray.r} />;
        })}
        <g key={drawKey}>
          {now.drawn.map((b, j) => {
            const p = tray.at(j), from = jar.at(b);
            const style = { '--fx': `${from.x - p.x}px`, '--fy': `${from.y - p.y}px` } as CSSProperties;
            return (
              <g key={j} className="urn-drawn" data-ball={b} data-focus={(!numbers && b < trial.red) || undefined} style={style}>
                <circle cx={p.x} cy={p.y} r={tray.r} fill={colour(b)} />
                {numbers && tray.r >= 7 && <text className="urn-num" x={p.x} y={p.y} aria-hidden>{b + 1}</text>}
              </g>
            );
          })}
        </g>
      </svg>
      <p className="urn-order">{t('Drawn in order: ', 'Порядок вынимания: ')}<span data-order>{seq || '—'}</span></p>
      <p className="urn-count" data-done={now.done || undefined}>
        {now.done ? outcome : t(`${now.step} of ${k} drawn…`, `вынуто ${now.step} из ${k}…`)}
      </p>
    </>
  );
}

function Boxes({ trial, step, drawKey }: { trial: Extract<UrnTrial, { kind: 'boxes' }>; step: number; drawKey: number }) {
  const { m, placed } = trial;
  const n = placed.length;
  const now = boxState(trial, step);
  const final = boxState(trial);
  const gap = 6;
  const bw = Math.min(64, (W - 20 - gap * (m - 1)) / m);
  const x0 = (W - (bw * m + gap * (m - 1))) / 2;
  const top = 24, bottom = 178;
  const most = Math.max(1, ...final.fill.map((b) => b.length));
  const r = Math.max(3, Math.min(10, bw * 0.32, (bottom - top - 8) / (2.2 * most)));
  const emptyList = final.empty.map((e) => e + 1).join(', ');
  const outcome = final.empty.length
    ? t(`${final.empty.length} empty: box ${emptyList} · bar e = ${trial.bar}`, `пустых ${final.empty.length}: ящик ${emptyList} · столбик e = ${trial.bar}`)
    : t(`No box stays empty · bar e = ${trial.bar}`, `Пустых ящиков нет · столбик e = ${trial.bar}`);
  const where = placed.map((box, ball) => `${ball + 1}→${box + 1}`).join(', ');
  const summary = t(`${n} balls into ${m} boxes, ball → box: ${where}; empty boxes: ${emptyList || 'none'}`,
    `${n} шаров по ${m} ящикам, шар → ящик: ${where}; пустые ящики: ${emptyList || 'нет'}`);
  return (
    <>
      <div className="urn-head">
        <span className="urn-legend"><span className="urn-chip"><i style={{ background: NUMBERED }} aria-hidden />{t(`balls 1…${n}`, `шары 1…${n}`)}</span></span>
        <span className="urn-mode">{t('each ball picks one of the boxes at random', 'каждый шар выбирает ящик наудачу')}</span>
      </div>
      <p className="urn-sample-title">{t(`One trial: ${n} balls placed one by one`, `Один опыт: ${n} шаров по одному`)}</p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
        {final.fill.map((_, box) => {
          const x = x0 + box * (bw + gap);
          const empty = now.done && final.empty.includes(box);
          return (
            <g key={box} className="urn-box" data-box={box} data-empty={empty || undefined}>
              <path d={`M${x},${top} L${x},${bottom} L${x + bw},${bottom} L${x + bw},${top}`} />
              <text className="urn-box-label" x={x + bw / 2} y={bottom + 16} aria-hidden>{box + 1}</text>
              {empty && <text className="urn-box-empty" x={x + bw / 2} y={(top + bottom) / 2} aria-hidden>∅</text>}
            </g>
          );
        })}
        <g key={drawKey}>
          {now.fill.flatMap((balls, box) => balls.map((ball, j) => {
            const x = x0 + box * (bw + gap) + bw / 2, y = bottom - r - 3 - j * (2.2 * r);
            return (
              <g key={ball} className="urn-placed" data-ball={ball} data-box={box} style={{ '--fy': `${top - y - r}px` } as CSSProperties}>
                <circle cx={x} cy={y} r={r} fill={NUMBERED} />
                {r >= 7 && <text className="urn-num" x={x} y={y} aria-hidden>{ball + 1}</text>}
              </g>
            );
          }))}
        </g>
      </svg>
      <p className="urn-order">{t('Ball → box: ', 'Шар → ящик: ')}<span data-order>{where || '—'}</span></p>
      <p className="urn-count" data-done={now.done || undefined}>
        {now.done ? outcome : t(`${now.step} of ${n} placed…`, `размещено ${now.step} из ${n}…`)}
      </p>
    </>
  );
}
