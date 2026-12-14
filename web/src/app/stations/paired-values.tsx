import { useState } from 'react';
import { getLang, t, useLang } from '../i18n';
import type { PairedValues as Model } from './kernel-contract';
import { matchingOutcome, placePairs, signOf } from './paired-values-math.mjs';
import { num } from './sample-draws';
import { Reserve } from './draw-reserve';
import { useDrawSteps } from './use-draw-steps';
import './draw-models.css';

/**
 * #556: one input becomes one output (Transform), one pair feeds the covariance (Scatter), one permutation feeds the
 * count of matches (lottery). Everything shown is the kernel's own draws; each outcome is also written out.
 */
const W = 640;
const interval = (a: number, b: number) => `[${num(a)}${getLang() === 'en' ? ', ' : '; '}${num(b)})`;

export function PairedValues({ model, drawKey, playing }: { model: Model; drawKey: number; playing: boolean }) {
  useLang();
  const total = model.kind === 'matching' ? model.perm.length : model.xs.length;
  const identity = `${drawKey}|${model.kind}|${model.kind === 'matching' ? model.perm.join(',') : `${model.xs.join(',')}|${model.ys.join(',')}`}`;
  const { step, reduced, animating, skipped } = useDrawSteps(total, identity, playing);
  return (
    <section className="draw-model" data-testid="paired-values" data-kind={model.kind} data-step={step} data-total={total}
      data-reduced={String(reduced)} data-animating={String(animating)} data-skipped={String(skipped)} aria-label={t('Paired values', 'Пары значений')}>
      {model.kind === 'map' || model.kind === 'atom' ? <MapPairs model={model} step={step} identity={identity} />
        : model.kind === 'pairs' ? <CloudPair model={model} step={step} identity={identity} />
          : <Matching model={model} step={step} identity={identity} />}
    </section>
  );
}

/** φ as a reader writes it, with the current numbers. */
function formulaOf(model: Extract<Model, { kind: 'map' | 'atom' }>) {
  if (model.kind === 'atom') return `0·x ${model.b < 0 ? '−' : '+'} ${num(Math.abs(model.b))}`;
  if (model.phi === 0) return `${num(model.alpha)}·x ${model.b < 0 ? '−' : '+'} ${num(Math.abs(model.b))}`;
  if (model.phi === 1) return 'eˣ';
  if (model.phi === 2) return `e^(−${num(model.beta)}·x)`;
  return 'x²';
}

function axis(values: number[]) {
  let lo = Math.min(...values), hi = Math.max(...values);
  if (!(hi > lo)) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.06;
  return { lo: lo - pad, hi: hi + pad };
}

function MapPairs({ model, step, identity }: { model: Extract<Model, { kind: 'map' | 'atom' }>; step: number; identity: string }) {
  const all = placePairs(model), rows = all.slice(0, step);
  const g = formulaOf(model), atom = model.kind === 'atom';
  const inAxis = axis(model.xs);
  const outAxis = atom ? { lo: model.b - 1, hi: model.b + 1 } : { lo: model.lo, hi: model.hi };
  const X = (v: number, a: { lo: number; hi: number }) => 14 + ((Math.min(a.hi, Math.max(a.lo, v)) - a.lo) / (a.hi - a.lo)) * (W - 28);
  const topY = 26, botY = 132, bins = atom ? 0 : model.counts.length;
  const peak = atom ? 1 : Math.max(1, ...model.counts);
  const hit = new Set(rows.map((r) => r.bin));
  const text = (r: (typeof all)[number]) => (
    atom
              ? t(`Pair ${r.pair}: x = ${num(r.x)} → y = ${num(r.y)}, the point mass`, `Пара ${r.pair}: x = ${num(r.x)} → y = ${num(r.y)}, точечная масса`)
              : r.bin == null
                ? t(`Pair ${r.pair}: x = ${num(r.x)} → y = ${num(r.y)}, outside the shown range`, `Пара ${r.pair}: x = ${num(r.x)} → y = ${num(r.y)}, вне показанного диапазона`)
                : t(`Pair ${r.pair}: x = ${num(r.x)} → y = ${num(r.y)}, bin ${r.bin + 1} ${interval(r.from!, r.to!)}; its bar holds ${r.count} of ${model.n}`,
                  `Пара ${r.pair}: x = ${num(r.x)} → y = ${num(r.y)}, интервал ${r.bin + 1} ${interval(r.from!, r.to!)}; в его столбце ${r.count} из ${model.n}`)
  );
  return (
    <>
      <p className="draw-model-head"><b>{t(`The first ${model.xs.length} inputs ξ carried through y = ${g}`, `Первые ${model.xs.length} значений ξ через y = ${g}`)}</b> · {atom
        ? t(`slope 0: every output is ${num(model.b)}, a point mass P(η = ${num(model.b)}) = 1`, `наклон 0: каждое значение равно ${num(model.b)}, точечная масса P(η = ${num(model.b)}) = 1`)
        : t(`each output lands in the histogram bin it adds to (${bins} bins on ${interval(model.lo, model.hi).replace(')', ']')})`, `каждое значение попадает в свой интервал гистограммы (${bins} интервалов на ${interval(model.lo, model.hi).replace(')', ']')})`)}</p>
      <svg viewBox={`0 0 ${W} 160`} role="img" aria-label={t(`${rows.length} inputs mapped to their outputs`, `${rows.length} значений ξ и их образы`)}>
        <text className="dm-tick" x={2} y={topY - 8}>ξ</text>
        <text className="dm-tick" x={2} y={botY + 22}>η</text>
        <line className="dm-axis" x1={14} x2={W - 14} y1={topY} y2={topY} />
        <line className="dm-axis" x1={14} x2={W - 14} y1={botY} y2={botY} />
        {!atom && model.counts.map((c, j) => {
          const w = (W - 28) / bins, h = (c / peak) * 40;
          return <rect key={j} className="dm-bar" data-bar={j} data-hit={hit.has(j) || undefined} x={14 + j * w + w * 0.08} width={w * 0.84} y={botY - h} height={h} />;
        })}
        {atom && <g className="dm-atom" data-testid="point-mass"><line x1={X(model.b, outAxis)} x2={X(model.b, outAxis)} y1={botY} y2={botY - 46} /><circle cx={X(model.b, outAxis)} cy={botY - 46} r={4} /></g>}
        <g key={identity}>
          {rows.map((r) => (
            <g key={r.pair} className="dm-pair" data-pair={r.pair}>
              <line className="dm-gap" x1={X(r.x, inAxis)} y1={topY} x2={X(r.y, outAxis)} y2={botY} />
              <circle className="dm-dot" cx={X(r.x, inAxis)} cy={topY} r={3.5}><title>{`x = ${num(r.x)}`}</title></circle>
              <circle className="dm-dot dm-dot--out" data-outside={(!atom && r.bin == null) || undefined} cx={X(r.y, outAxis)} cy={botY} r={3.5}><title>{`y = ${num(r.y)}`}</title></circle>
            </g>
          ))}
        </g>
        <text className="dm-tick" x={14} y={topY + 16}>{num(inAxis.lo)}</text>
        <text className="dm-tick" x={W - 14} y={topY + 16} textAnchor="end">{num(inAxis.hi)}</text>
        <text className="dm-tick" x={14} y={botY + 16}>{num(outAxis.lo)}</text>
        <text className="dm-tick" x={W - 14} y={botY + 16} textAnchor="end">{num(outAxis.hi)}</text>
      </svg>
      <Reserve ghost={<ol className="dm-ghost-list">{all.map((r) => <li key={r.pair}>{text(r)}</li>)}</ol>}>
        <ol className="dm-list">
          {rows.map((r) => (
            <li key={r.pair} data-pair={r.pair} data-x={r.x} data-y={r.y} data-bin={r.bin ?? (atom ? undefined : 'outside')}>{text(r)}</li>
          ))}
        </ol>
      </Reserve>
      {atom && <p className="dm-sum" data-testid="point-mass-text">{t(`All ${model.n} outputs equal ${num(model.b)}: η has no density, only the mass P(η = ${num(model.b)}) = 1.`, `Все ${model.n} значений η равны ${num(model.b)}: у η нет плотности, только масса P(η = ${num(model.b)}) = 1.`)}</p>}
    </>
  );
}

function CloudPair({ model, step, identity }: { model: Extract<Model, { kind: 'pairs' }>; step: number; identity: string }) {
  const all = placePairs(model), rows = all.slice(0, step), total = all.length;
  const [pick, setPick] = useState(0);
  const sel = Math.min(pick, total - 1), chosen = all[sel];
  const show = chosen && sel < rows.length;
  const xa = axis([...model.xs, model.mx]), ya = axis([...model.ys, model.my]);
  const H = 190;
  const X = (v: number) => 14 + ((v - xa.lo) / (xa.hi - xa.lo)) * (W - 28);
  const Y = (v: number) => H - 14 - ((v - ya.lo) / (ya.hi - ya.lo)) * (H - 28);
  const maxAbs = Math.max(...all.map((r) => Math.abs(r.product!)), 1e-12);
  const sign = chosen ? signOf(chosen.product!) : 0;
  const word = sign > 0 ? t('positive: it pulls the covariance up', 'положительный: тянет ковариацию вверх')
    : sign < 0 ? t('negative: it pulls the covariance down', 'отрицательный: тянет ковариацию вниз') : t('zero: it does not move the covariance', 'ноль: не меняет ковариацию');
  const contribution = chosen && t(`Pair ${chosen.pair}: (x, y) = (${num(chosen.x)}, ${num(chosen.y)}); x − x̄ = ${num(chosen.dx!)}, y − ȳ = ${num(chosen.dy!)}; (x − x̄)(y − ȳ) = ${num(chosen.product!)}, ${word}.`,
    `Пара ${chosen.pair}: (x, y) = (${num(chosen.x)}; ${num(chosen.y)}); x − x̄ = ${num(chosen.dx!)}, y − ȳ = ${num(chosen.dy!)}; (x − x̄)(y − ȳ) = ${num(chosen.product!)}, ${word}.`);
  const sizeBar = chosen && <span className="dm-size" aria-hidden><i style={{ width: `${(Math.abs(chosen.product!) / maxAbs) * 100}%` }} data-sign={sign} /></span>;
  const productText = (r: (typeof all)[number]) => t(`Pair ${r.pair}: (x − x̄)(y − ȳ) = ${num(r.product!)}`, `Пара ${r.pair}: (x − x̄)(y − ȳ) = ${num(r.product!)}`);
  return (
    <>
      <p className="draw-model-head"><b>{t('One pair and its share of the covariance', 'Одна пара и её вклад в ковариацию')}</b> · {t(`means of this cloud: x̄ = ${num(model.mx)}, ȳ = ${num(model.my)}`, `средние этого облака: x̄ = ${num(model.mx)}, ȳ = ${num(model.my)}`)}</p>
      <div className="dm-picks" role="group" aria-label={t('Highlighted pair', 'Выделенная пара')}>
        {all.map((r, i) => (
          <button key={r.pair} type="button" aria-pressed={i === sel} data-pair={r.pair} onClick={() => setPick(i)}>{t(`Pair ${r.pair}`, `Пара ${r.pair}`)}</button>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={show ? t(`Pair ${chosen.pair}: product ${num(chosen.product!)}`, `Пара ${chosen.pair}: произведение ${num(chosen.product!)}`) : t('Pairs of the cloud', 'Пары облака')}>
        <line className="dm-bound" x1={X(model.mx)} x2={X(model.mx)} y1={8} y2={H - 8} />
        <line className="dm-bound" x1={8} x2={W - 8} y1={Y(model.my)} y2={Y(model.my)} />
        {show && <rect className="dm-area" data-sign={sign > 0 ? 'plus' : sign < 0 ? 'minus' : 'zero'} x={Math.min(X(chosen.x), X(model.mx))} y={Math.min(Y(chosen.y), Y(model.my))}
          width={Math.abs(X(chosen.x) - X(model.mx))} height={Math.abs(Y(chosen.y) - Y(model.my))} />}
        <g key={identity}>
          {rows.map((r, i) => <circle key={r.pair} className="dm-dot" data-pair={r.pair} data-active={i === sel || undefined} cx={X(r.x)} cy={Y(r.y)} r={i === sel ? 5 : 3.5}><title>{`(${num(r.x)}, ${num(r.y)})`}</title></circle>)}
        </g>
        <text className="dm-tick" x={X(model.mx) + 4} y={18}>x̄</text>
        <text className="dm-tick" x={W - 14} y={Y(model.my) - 4} textAnchor="end">ȳ</text>
      </svg>
      <Reserve ghost={<p className="dm-sum">{contribution}{sizeBar}</p>}>
        {show && (
          <p className="dm-sum" data-testid="pair-contribution" data-pair={chosen.pair} data-product={chosen.product} data-sign={sign}>
            {contribution}
            {sizeBar}
          </p>
        )}
      </Reserve>
      <Reserve ghost={<ol className="dm-ghost-list">{all.map((r) => <li key={r.pair}>{productText(r)}</li>)}</ol>}>
        <ol className="dm-list">
          {rows.map((r) => <li key={r.pair} data-pair={r.pair} data-product={r.product}>{productText(r)}</li>)}
        </ol>
      </Reserve>
      <p className="dm-sum" data-testid="pair-covariance" data-cov={model.cov}>
        {t(`Cov = Σ (xᵢ − x̄)(yᵢ − ȳ) / (n − 1) over all n = ${model.n} pairs = ${num(model.cov, 6)}: positive and negative products ${Math.abs(model.cov) < 0.05 * maxAbs ? 'nearly cancel' : 'do not cancel'}.`,
          `Ковариация = Σ (xᵢ − x̄)(yᵢ − ȳ) / (n − 1) по всем n = ${model.n} парам = ${num(model.cov, 6)}: положительные и отрицательные произведения ${Math.abs(model.cov) < 0.05 * maxAbs ? 'почти гасят друг друга' : 'не гасят друг друга'}.`)}
      </p>
    </>
  );
}

function Matching({ model, step, identity }: { model: Extract<Model, { kind: 'matching' }>; step: number; identity: string }) {
  const out = matchingOutcome(model), n = model.perm.length, done = step >= n;
  const fixedSoFar = out.fixed.filter((i) => i < step).length;
  const peak = Math.max(1, ...model.counts), barW = (W - 28) / Math.max(1, model.ks.length);
  const players = out.fixed.map((i) => i + 1).join(', ');
  const finalText = out.count === 0
            ? t(`No player drew their own ticket: 0 matches. Its bar k = 0 counts ${out.draws} of ${model.reps} draws.`, `Никто не вытянул свой билет: 0 совпадений. Столбец k = 0 — ${out.draws} тиражей из ${model.reps}.`)
            : t(`${out.count} ${out.count === 1 ? 'match' : 'matches'} (player${out.count === 1 ? '' : 's'} ${players}). Its bar k = ${out.count} counts ${out.draws} of ${model.reps} draws.`,
              `Совпадений: ${out.count} (игрок${out.count === 1 ? '' : 'и'} ${players}). Столбец k = ${out.count} — ${out.draws} тиражей из ${model.reps}.`);
  const liveText = done ? finalText : t(`Counting matches: ${fixedSoFar} so far…`, `Считаем совпадения: пока ${fixedSoFar}…`);
  const cardView = (card: number, i: number, ghost = false) => (
    <li key={i} {...(ghost ? {} : { 'data-place': i + 1, 'data-card': card + 1 })} data-fixed={card === i || undefined}>
      <span>{i + 1}</span><b>{card + 1}</b><span className="sr-only">{card === i ? t(' own ticket', ' свой билет') : ''}</span>
    </li>
  );
  return (
    <>
      <p className="draw-model-head"><b>{t(`Lottery draw ${model.trial} of ${model.reps}: ${n} players, each draws a ticket`, `Тираж ${model.trial} из ${model.reps}: ${n} игроков тянут билеты`)}</b> · {t('a match: a player draws their own ticket', 'совпадение: игрок вытянул свой билет')}</p>
      <Reserve ghost={<ol className="dm-ghost-cards">{model.perm.map((card, i) => cardView(card, i, true))}</ol>}>
        <ol className="dm-cards" key={identity} aria-label={t('Places and the tickets drawn', 'Места и вытянутые билеты')}>
          {model.perm.slice(0, step).map((card, i) => cardView(card, i))}
        </ol>
      </Reserve>
      <Reserve ghost={<p className="dm-sum">{finalText}</p>}>
        <p className="dm-sum" data-testid="matching-count" data-count={done ? out.count : fixedSoFar} data-done={String(done)}>{liveText}</p>
      </Reserve>
      <svg viewBox={`0 0 ${W} 96`} role="img" aria-label={t(`Draws per number of matches; highlighted: k = ${out.count}`, `Тиражи по числу совпадений; выделено k = ${out.count}`)}>
        <line className="dm-axis" x1={14} x2={W - 14} y1={76} y2={76} />
        {model.counts.map((c, j) => {
          const h = (c / peak) * 60;
          return <g key={j}>
            <rect className="dm-bar" data-k={model.ks[j]} data-active={String(done && j === out.bar)} x={14 + j * barW + barW * 0.1} width={barW * 0.8} y={76 - h} height={h} />
            <text className="dm-tick" x={14 + (j + 0.5) * barW} y={92} textAnchor="middle">{model.ks[j]}</text>
          </g>;
        })}
      </svg>
    </>
  );
}
