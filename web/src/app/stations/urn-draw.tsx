import { useEffect, useState, type CSSProperties } from 'react';
import { t, useLang } from '../i18n';
import { useStationReducedMotion } from '../motion-preference';
import type { Urn, UrnTrial } from './kernel-contract';
import { OutcomeIcon } from './outcome-icon';
import { urnOutcome } from './outcome-icon-math.mjs';

/**
 * #89: your own urn, drawn live. The balls you typed sit in the urn grouped by colour; the first sample of the draw
 * leaves it ball by ball and lands in the tray. Without replacement a drawn ball leaves a hole; with replacement it
 * flies out as a copy and the urn stays whole. The other samples of the draw are listed under it with their count X
 * of the colour followed, the same samples the kernel counts.
 */
const W = 660, H = 210;
const JAR = { x: 22, y: 26, w: 250, h: 168 };
const TRAY = { x: 312, y: 70, w: 330 };
/** Colours 1 … 6: one hue each, readable on the dark scene and apart from each other. */
export const URN_COLOURS = ['#e8e485', '#9fd3c7', '#e88a7a', '#b9a3e8', '#7fb2e5', '#d9d9d9'];

/** Ball centres in the jar, colour by colour, filling rows from the bottom up. */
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
  return { r, at: (t: number) => ({ x: TRAY.x + cell / 2 + (t % 15) * cell, y: TRAY.y + Math.floor(t / 15) * (cell + 6) }) };
}

export function UrnDraw({ urn, drawKey, trial }: { urn: Urn; drawKey: number; trial?: UrnTrial | null }) {
  useLang();
  const reduced = useStationReducedMotion();
  const N = urn.counts.reduce((a, b) => a + b, 0);
  const first = urn.samples[0];
  const total = first?.balls.length ?? 0;
  const sampleKey = JSON.stringify([urn.counts, urn.replace, urn.r, urn.focus, first]);
  const [step, setStep] = useState(reduced ? total : 0);
  // Each draw replays its first sample ball by ball, within about a second (one autoplay tick).
  useEffect(() => {
    if (reduced || !total) return setStep(total);
    setStep(0);
    const every = Math.max(45, Math.min(150, 950 / total));
    let k = 0;
    const timer = setInterval(() => {
      k++;
      setStep(k);
      if (k >= total) clearInterval(timer);
    }, every);
    return () => clearInterval(timer);
  }, [drawKey, sampleKey, reduced]);

  const colourOf: number[] = [];
  urn.counts.forEach((c, i) => { for (let j = 0; j < c; j++) colourOf.push(i); });
  const jar = jarLayout(N), tray = trayLayout(total);
  const drawn = first ? first.balls.slice(0, step) : [];
  const out = new Set(urn.replace ? [] : drawn);
  const hits = drawn.filter((b) => colourOf[b] === urn.focus).length;
  const done = step >= total;
  // #333: the recorded trial's ball and whether it met the target; read from the kernel, never drawn here.
  const trialOutcome = urnOutcome(trial);
  const trialBall = trial && trial.drawn.length ? trial.drawn[0] : null;
  const colourName = (i: number) => t(`colour ${i + 1}`, `цвет ${i + 1}`);
  const summary = t(
    `Urn of ${N} balls (${urn.counts.map((c, i) => `${c} of colour ${i + 1}`).filter((s) => !s.startsWith('0 ')).join(', ')}); ${urn.r} drawn ${urn.replace ? 'with' : 'without'} replacement; the first sample holds ${first ? first.colours.filter((c) => c === urn.focus).length : 0} balls of colour ${urn.focus + 1}`,
    `Урна из ${N} шаров (${urn.counts.map((c, i) => `${c} цвета ${i + 1}`).filter((s) => !s.startsWith('0 ')).join(', ')}); вынуто ${urn.r} ${urn.replace ? 'с возвращением' : 'без возвращения'}; в первой выборке ${first ? first.colours.filter((c) => c === urn.focus).length : 0} шаров цвета ${urn.focus + 1}`,
  );

  return (
    <section className="urn-draw" aria-label={t('Your urn', 'Ваша урна')} data-replace={urn.replace || undefined} data-reduced={reduced || undefined}>
      <div className="urn-head">
        <span className="urn-legend">
          {urn.counts.map((c, i) => c > 0 && (
            <span key={i} className="urn-chip" data-focus={i === urn.focus || undefined}>
              <i style={{ background: URN_COLOURS[i] }} aria-hidden />{colourName(i)} · {c}
            </span>
          ))}
        </span>
        <span className="urn-mode">{urn.replace ? t('with replacement: the ball goes back', 'с возвращением: шар возвращается') : t('without replacement: the ball stays out', 'без возвращения: шар не возвращается')}</span>
      </div>
      <p className="urn-sample-title">{t(`Sample 1: ${urn.r} balls drawn one by one`, `Выборка 1: ${urn.r} шаров по одному`)}</p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
        <path className="urn-jar" d={`M${JAR.x - 8},${JAR.y - 10} L${JAR.x - 8},${JAR.y + JAR.h + 8} Q${JAR.x - 8},${JAR.y + JAR.h + 16} ${JAR.x},${JAR.y + JAR.h + 16} L${JAR.x + JAR.w},${JAR.y + JAR.h + 16} Q${JAR.x + JAR.w + 8},${JAR.y + JAR.h + 16} ${JAR.x + JAR.w + 8},${JAR.y + JAR.h + 8} L${JAR.x + JAR.w + 8},${JAR.y - 10}`} />
        {colourOf.map((c, id) => {
          const p = jar.at(id);
          return <circle key={id} className="urn-ball" data-ball={id} data-out={out.has(id) || undefined} data-focus={c === urn.focus || undefined} cx={p.x} cy={p.y} r={jar.r} fill={URN_COLOURS[c]} />;
        })}
        {Array.from({ length: total }, (_, k) => {
          const p = tray.at(k);
          return <circle key={`slot${k}`} className="urn-slot" cx={p.x} cy={p.y} r={tray.r} />;
        })}
        <g key={drawKey}>
          {drawn.map((b, k) => {
            const p = tray.at(k), from = jar.at(b);
            const style = { '--fx': `${from.x - p.x}px`, '--fy': `${from.y - p.y}px` } as CSSProperties;
            return <circle key={k} className="urn-drawn" data-focus={colourOf[b] === urn.focus || undefined} cx={p.x} cy={p.y} r={tray.r} fill={URN_COLOURS[colourOf[b]]} style={style} />;
          })}
        </g>
      </svg>
      <p className="urn-count" data-done={done || undefined}>
        {t(`N = ${N} balls`, `N = ${N} шаров`)} · {t(`X = ${hits} of colour ${urn.focus + 1}`, `X = ${hits} цвета ${urn.focus + 1}`)}{done ? '' : '…'}
        {trialOutcome && trialBall !== null && (
          <span className="urn-trial" data-matched={trialOutcome === 'hit' || undefined}>
            <i className="urn-trial-ball" style={{ background: URN_COLOURS[colourOf[trialBall]] }} aria-hidden />
            <OutcomeIcon key={drawKey} outcome={trialOutcome} reduced={reduced}
              label={trialOutcome === 'hit' ? t('matches the target', 'совпадает с целью') : t('does not match the target', 'не совпадает с целью')} />
          </span>
        )}
      </p>
      <ol className="urn-samples" aria-label={t('Samples of this draw', 'Выборки этого прогона')}>
        {urn.samples.map((s, i) => (
          <li key={i} data-first={i === 0 || undefined}>
            <span className="urn-dots" aria-hidden>
              {s.colours.map((c, k) => <i key={k} data-focus={c === urn.focus || undefined} style={{ background: URN_COLOURS[c] }} />)}
            </span>
            <span className="urn-x">X = {s.colours.filter((c) => c === urn.focus).length}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
