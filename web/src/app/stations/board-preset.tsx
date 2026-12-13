import { locale, t, useLang } from '../i18n';
import type { Board as Data } from './kernel-contract';
import { BoardOutcome } from './outcome-icon';
import { presetTally, SINE_HIT_BANDS, SINE_Y } from './board-preset-math.mjs';
import './board-preset.css';
import { formatNumber } from '../number-format.mjs';

/**
 * #553: the hit/miss board of the two Monte Carlo presets of Darts, the sin² example and the quarter disc. Every mark
 * is one of the first darts of the kernel's own loop, with the kernel's hit or miss: a hit is a dot, a miss a cross, so
 * the two differ by shape as well as colour. The last dart drawn is ringed and named by the outcome icon (#333). Under
 * the board the counts m of n of all the throws give the share the readout shows, and 4 · m/n the estimate of π.
 */
type Preset = Extract<Data, { kind: 'preset' }>;
const W = 300, H_SINE = 200;
/** As the readout table writes a number: six significant digits from the kernel, then at most five on screen. */
const num = (v: number) => formatNumber(Number(v.toPrecision(6)), locale(), { maximumSignificantDigits: 5 }).replace(/\u00a0/g, '\u2009');

export function PresetBoard({ board, drawKey, reduced, playing }: { board: Preset; drawKey: number; reduced: boolean; playing?: boolean }) {
  useLang();
  const tally = presetTally(board);
  if (!tally) return null;
  const sine = board.preset === 'sine';
  const H = sine ? H_SINE : W;
  const [y0, y1] = SINE_Y;
  const X = (x: number) => (sine ? (x / Math.PI) * W : x * W);
  const Y = (y: number) => (sine ? ((y1 - y) / (y1 - y0)) * H : W - y * W);
  const curve = sine ? Array.from({ length: 121 }, (_, i) => { const x = (Math.PI * i) / 120; return `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(0.5 - Math.sin(x) ** 2).toFixed(1)}`; }).join('') : '';
  const { shown, shownHits, m, n, share, pi, last } = tally;
  const still = !playing || undefined;
  const title = sine
    ? t('Darts on [0, π]: hit where √(0.5 − sin²x) exists', 'Дротики на [0, π]: попадание, где √(0,5 − sin²x) существует')
    : t('Darts in the unit square: hit inside the quarter disc', 'Дротики в единичном квадрате: попадание внутри четверти круга');
  const ratio = share == null ? '—' : num(share);
  return (
    <figure className="board board--preset" data-testid="darts-preset-board" data-preset={board.preset} data-reduced={reduced || undefined} data-still={still}>
      <figcaption className="board-head">
        <b>{title}</b>
        <span className="board-count" data-count={shownHits}>{t(`${shownHits} of the first ${shown} drawn hit`, `${shownHits} из первых ${shown} нарисованных попали`)}</span>
        <BoardOutcome board={board} drawKey={drawKey} playing={playing} />
      </figcaption>
      <svg viewBox={`-14 -8 ${W + 22} ${H + 28}`} role="img"
        aria-label={sine
          ? t(`Darts over x from 0 to π: the shaded bands are the x with sin²x ≤ 1/2; ${shownHits} of the first ${shown} darts hit (dots), the rest miss (crosses)`, `Дротики над x от 0 до π: закрашены полосы, где sin²x ≤ 1/2; ${shownHits} из первых ${shown} дротиков попали (точки), остальные промахнулись (крестики)`)
          : t(`Darts in the unit square: the quarter disc is shaded; ${shownHits} of the first ${shown} darts land inside (dots), the rest outside (crosses)`, `Дротики в единичном квадрате: четверть круга закрашена; ${shownHits} из первых ${shown} дротиков внутри (точки), остальные снаружи (крестики)`)}>
        {sine ? (
          <>
            {SINE_HIT_BANDS.map(([a, b]) => <rect key={a} className="board-region" x={X(a)} y={0} width={X(b) - X(a)} height={H} />)}
            <rect className="board-square" x={0} y={0} width={W} height={H} />
            <line className="board-axis" x1={0} x2={W} y1={Y(0)} y2={Y(0)} />
            <path className="board-curve" d={curve} />
          </>
        ) : (
          <>
            <path className="board-region" d={`M0 ${W}L0 0A${W} ${W} 0 0 1 ${W} ${W}Z`} />
            <rect className="board-square" x={0} y={0} width={W} height={W} />
          </>
        )}
        <g key={drawKey}>
          {board.darts.slice(0, shown).map(([x, y], i) => {
            const cx = X(x), cy = Y(y), delay = { animationDelay: `${Math.min(i, 300) * 2}ms` };
            return board.hits[i]
              ? <circle key={i} className="board-dart" data-hit cx={cx} cy={cy} r={2.4} style={delay} />
              : <path key={i} className="board-dart board-dart--miss" d={`M${cx - 2.2} ${cy - 2.2}l4.4 4.4m0 -4.4l-4.4 4.4`} style={delay} />;
          })}
          {last && <circle className="board-latest" data-outcome={last.outcome} cx={X(board.darts[last.index][0])} cy={Y(board.darts[last.index][1])} r={6} />}
        </g>
        {sine ? (
          <>
            <text className="board-tick" x={0} y={H + 7} dominantBaseline="hanging">0</text>
            <text className="board-tick" x={X(Math.PI / 4)} y={H + 7} textAnchor="middle" dominantBaseline="hanging">π/4</text>
            <text className="board-tick" x={X((3 * Math.PI) / 4)} y={H + 7} textAnchor="middle" dominantBaseline="hanging">3π/4</text>
            <text className="board-tick" x={W} y={H + 7} textAnchor="end" dominantBaseline="hanging">π</text>
          </>
        ) : (
          <>
            <text className="board-tick" x={0} y={W + 7} dominantBaseline="hanging">0</text>
            <text className="board-tick" x={W} y={W + 7} textAnchor="end" dominantBaseline="hanging">1</text>
            <text className="board-tick" x={-4} y={0} textAnchor="end" dominantBaseline="hanging">1</text>
          </>
        )}
      </svg>
      <p className="board-preset-key" aria-hidden>
        <span><svg viewBox="0 0 10 10" width={10} height={10}><circle className="board-dart board-dart--key" cx={5} cy={5} r={3} /></svg> {t('hit', 'попадание')}</span>
        <span><svg viewBox="0 0 10 10" width={10} height={10}><path className="board-dart board-dart--key board-dart--key-miss" d="M2 2l6 6m0 -6l-6 6" /></svg> {t('miss', 'промах')}</span>
        <span><svg viewBox="0 0 14 14" width={12} height={12}><circle className="board-dart--key-latest" cx={7} cy={7} r={5.5} /></svg> {t('last dart drawn', 'последний нарисованный дротик')}</span>
      </p>
      <p className="board-preset-ratio" data-hits={m} data-darts={n} data-share={share ?? undefined} data-pi={pi ?? undefined}>
        {t(`${m} of all ${n} darts hit: m/n = ${m}/${n} = ${ratio}`, `Попали ${m} из всех ${n} дротиков: m/n = ${m}/${n} = ${ratio}`)}
        {pi != null && <> · <span className="board-preset-pi">{t(`4 × m/n = ${num(pi)}, the estimate of π`, `4 × m/n = ${num(pi)} — оценка π`)}</span></>}
      </p>
    </figure>
  );
}
