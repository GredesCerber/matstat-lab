import { getLang, t, useLang } from '../i18n';
import type { SampleDraws as Model } from './kernel-contract';
import { cutoffShare, deviationTotals, placeDraws } from './sample-draw-math.mjs';
import { Reserve } from './draw-reserve';
import { useDrawSteps } from './use-draw-steps';
import './draw-models.css';

/**
 * #555: single draws of the sample on their way into the readouts. The first draws (the kernel's own, in draw order)
 * drop into the histogram bin or support cell whose bar they add to (Distribution Explorer), fall left or right of the
 * bound x (Distribution function), or stand at their distance from the sample mean (Moments). Every outcome is also
 * written out, and the model never draws a number of its own.
 */
const W = 640;
/** A number for reading: four significant digits (six for a total), a true minus sign, the Russian decimal comma. */
export function num(v: number, digits = 4) {
  if (!Number.isFinite(v)) return '—';
  const s = String(Number(v.toPrecision(digits))).replace('-', '−');
  return getLang() === 'en' ? s : s.replace('.', ',');
}
/** An interval [a, b) in the current language (a semicolon in Russian, where the comma is the decimal mark). */
const interval = (a: number, b: number) => `[${num(a)}${getLang() === 'en' ? ', ' : '; '}${num(b)})`;

export function SampleDraws({ model, drawKey, playing }: { model: Model; drawKey: number; playing: boolean }) {
  useLang();
  const total = model.values.length;
  const identity = `${drawKey}|${model.kind}|${model.n}|${model.values.join(',')}`;
  const { step, reduced, animating, skipped } = useDrawSteps(total, identity, playing);
  const rows = placeDraws(model);
  const shown = rows.slice(0, step);
  return (
    <section className="draw-model" data-testid="sample-draws" data-kind={model.kind} data-step={step} data-total={total} data-n={model.n}
      data-reduced={String(reduced)} data-animating={String(animating)} data-skipped={String(skipped)} aria-label={t('Single draws of the sample', 'Отдельные значения выборки')}>
      {model.kind === 'bins' || model.kind === 'cells' ? <Bars model={model} rows={shown} all={rows} identity={identity} />
        : model.kind === 'cutoff' ? <Cutoff model={model} rows={shown} all={rows} identity={identity} />
          : <Deviations model={model} rows={shown} all={rows} identity={identity} />}
    </section>
  );
}

type Rows = ReturnType<typeof placeDraws>;

function Bars({ model, rows, all, identity }: { model: Extract<Model, { kind: 'bins' | 'cells' }>; rows: Rows; all: Rows; identity: string }) {
  const density = model.kind === 'bins';
  const m = model.counts.length, base = 128, top = 34, barW = (W - 20) / Math.max(1, m);
  const heights = model.counts.map((c) => c / model.n); // proportional to the drawn bars: density c/(n·h) or share c/n
  const peak = Math.max(...heights, ...(density ? [] : model.probs), 1e-12);
  const h = (v: number) => (v / peak) * (base - top);
  const at = (j: number) => 10 + (j + 0.5) * barW;
  const hit = new Set(rows.map((r) => (density ? r.bin : r.cell)));
  const stack = new Map<number, number>();
  const label = (j: number) => (density ? model.lo + j * model.width : model.cells[j]);
  const ends = density ? [model.lo, model.lo + m * model.width] : [model.cells[0], model.cells[m - 1]];
  const head = density
    ? t(`Bars are densities: height = count / (n·h), bin width h = ${num(model.width)}`, `Столбцы — плотность: высота = число / (n·h), ширина интервала h = ${num(model.width)}`)
    : t('Bars are point probabilities: height = count / n; the tick is the exact P(X = x)', 'Столбцы — вероятности точек: высота = число / n; штрих — точная P(X = x)');
  const text = (r: Rows[number]) => (
    density
              ? t(`Draw ${r.draw}: x = ${num(r.value)} → bin ${r.bin! + 1} ${interval(r.from!, r.to!)}; its bar holds ${r.count} of ${model.n} draws, density ${num(r.density!)}`,
                `Значение ${r.draw}: x = ${num(r.value)} → интервал ${r.bin! + 1} ${interval(r.from!, r.to!)}; в его столбце ${r.count} значений из ${model.n}, плотность ${num(r.density!)}`)
              : t(`Draw ${r.draw}: x = ${num(r.value)} → the bar of the value ${num(r.value)}: ${r.count} of ${model.n} draws, share ${num(r.share!)}; probability P(X = ${num(r.value)}) = ${num(r.prob!)}`,
                `Значение ${r.draw}: x = ${num(r.value)} → столбец значения ${num(r.value)}: ${r.count} из ${model.n}, доля ${num(r.share!)}; вероятность P(X = ${num(r.value)}) = ${num(r.prob!)}`)
  );
  return (
    <>
      <p className="draw-model-head" data-scale={density ? 'density' : 'probability'}>
        <b>{t(`Where the first ${model.values.length} draws land`, `Куда попадают первые ${model.values.length} значений`)}</b> · {head}
      </p>
      <svg viewBox={`0 0 ${W} 150`} role="img" aria-label={t(`${rows.length} of the first draws shown in their ${density ? 'bins' : 'cells'}, out of a sample of ${model.n}`,
        `${rows.length} первых значений в своих ${density ? 'интервалах' : 'точках'}, выборка из ${model.n}`)}>
        <line className="dm-axis" x1={10} x2={W - 10} y1={base} y2={base} />
        {heights.map((v, j) => (
          <rect key={j} className="dm-bar" data-bar={j} data-hit={hit.has(j) || undefined} x={10 + j * barW + barW * 0.08} width={barW * 0.84} y={base - h(v)} height={h(v)} />
        ))}
        {!density && model.probs.map((p, j) => <line key={j} className="dm-theory" x1={10 + j * barW + barW * 0.1} x2={10 + (j + 1) * barW - barW * 0.1} y1={base - h(p)} y2={base - h(p)} />)}
        <g key={identity}>
          {rows.map((r) => {
            const j = (density ? r.bin : r.cell)!, k = stack.get(j) ?? 0;
            stack.set(j, k + 1);
            const y = Math.max(8, base - h(heights[j]) - 7 - k * 9);
            return <circle key={r.draw} className="dm-dot" data-draw={r.draw} data-bar={j} cx={at(j)} cy={y} r={Math.min(4, Math.max(2.5, barW * 0.3))}><title>{`x = ${num(r.value)}`}</title></circle>;
          })}
        </g>
        <text className="dm-tick" x={10} y={146}>{num(ends[0])}</text>
        <text className="dm-tick" x={W - 10} y={146} textAnchor="end">{num(ends[1])}</text>
        {!density && m <= 21 && model.cells.map((v, j) => j > 0 && j < m - 1 && <text key={j} className="dm-tick" x={at(j)} y={146} textAnchor="middle">{num(label(j))}</text>)}
      </svg>
      <Reserve ghost={<ol className="dm-ghost-list">{all.map((r) => <li key={r.draw}>{text(r)}</li>)}</ol>}>
        <ol className="dm-list">
          {rows.map((r) => (
            <li key={r.draw} data-draw={r.draw} data-value={r.value} {...(density ? { 'data-bin': r.bin } : { 'data-cell': r.cell })}>{text(r)}</li>
          ))}
        </ol>
      </Reserve>
    </>
  );
}

/** Each shown draw in its own lane on a number line, so close values never hide each other. */
function lanes(values: number[], marks: number[]) {
  const all = [...values, ...marks];
  let lo = Math.min(...all), hi = Math.max(...all);
  if (!(hi > lo)) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.06;
  lo -= pad; hi += pad;
  const height = 30 + values.length * 10;
  return { height, px: (v: number) => 12 + ((v - lo) / (hi - lo)) * (W - 24), lane: (i: number) => 18 + i * 10, base: height - 8, lo, hi };
}

function Cutoff({ model, rows, all, identity }: { model: Extract<Model, { kind: 'cutoff' }>; rows: Rows; all: Rows; identity: string }) {
  const L = lanes(model.values, [model.x]);
  const share = cutoffShare(model), shownBelow = rows.filter((r) => r.below).length;
  const text = (r: Rows[number]) => (r.below
    ? t(`Draw ${r.draw}: ${num(r.value)} < ${num(model.x)}, below the bound`, `Значение ${r.draw}: ${num(r.value)} < ${num(model.x)}, левее границы`)
    : t(`Draw ${r.draw}: ${num(r.value)} ≥ ${num(model.x)}, not below the bound`, `Значение ${r.draw}: ${num(r.value)} ≥ ${num(model.x)}, не левее границы`));
  return (
    <>
      <p className="draw-model-head"><b>{t(`The first ${model.values.length} draws against the bound x = ${num(model.x)}`, `Первые ${model.values.length} значений и граница x = ${num(model.x)}`)}</b></p>
      <svg viewBox={`0 0 ${W} ${L.height}`} role="img" aria-label={t(`${shownBelow} of ${rows.length} shown draws lie below x = ${num(model.x)}`, `${shownBelow} из ${rows.length} показанных значений левее x = ${num(model.x)}`)}>
        <rect className="dm-region" x={12} y={8} width={Math.max(0, L.px(model.x) - 12)} height={L.base - 8} />
        <line className="dm-axis" x1={12} x2={W - 12} y1={L.base} y2={L.base} />
        <line className="dm-bound" x1={L.px(model.x)} x2={L.px(model.x)} y1={4} y2={L.base + 4} />
        <g key={identity}>
          {rows.map((r, i) => <circle key={r.draw} className="dm-dot" data-draw={r.draw} data-side={r.below ? 'below' : 'above'} cx={L.px(r.value)} cy={L.lane(i)} r={3.5}><title>{`x = ${num(r.value)}`}</title></circle>)}
        </g>
      </svg>
      <Reserve ghost={<ol className="dm-ghost-list">{all.map((r) => <li key={r.draw}>{text(r)}</li>)}</ol>}>
        <ol className="dm-list">
          {rows.map((r) => <li key={r.draw} data-draw={r.draw} data-value={r.value} data-side={r.below ? 'below' : 'above'}>{text(r)}</li>)}
        </ol>
      </Reserve>
      <p className="dm-sum" data-testid="cutoff-empirical" data-below={share.below} data-share={share.share}>
        {t(`Shown: ${shownBelow} of ${rows.length} below x. Whole sample: ${share.below} of ${share.n} draws below x, so the empirical share Fₙ(x) = ${share.below} / ${share.n} = ${num(share.share, 6)}.`,
          `Среди показанных левее x: ${shownBelow} из ${rows.length}. Во всей выборке левее x ${share.below} значений из ${share.n}, эмпирическая доля Fₙ(x) = ${share.below} / ${share.n} = ${num(share.share, 6)}.`)}
      </p>
      <p className="dm-sum dm-sum--theory" data-testid="cutoff-theory" data-theory={share.theory}>
        {t(`Theory, not counted: F(x) = P(X < x), the area under the density left of x, = ${num(share.theory, 6)}.`,
          `Теория, без подсчёта: F(x) = P(X < x), площадь под плотностью левее x, = ${num(share.theory, 6)}.`)}
      </p>
    </>
  );
}

function Deviations({ model, rows, all, identity }: { model: Extract<Model, { kind: 'deviations' }>; rows: Rows; all: Rows; identity: string }) {
  const L = lanes(model.values, [model.mean]);
  const tot = deviationTotals(model);
  const done = rows.length === model.values.length;
  const totalText = t(`Sum of (xᵢ − x̄)² over the ${model.values.length} shown draws: ${num(tot.shownSum, 6)}; over the other ${tot.rest}: ${num(tot.restSum, 6)}; over all n = ${model.n}: ${num(tot.total, 6)}. Divided by the station's divisor n − 1 = ${tot.divisor}: s² = ${num(tot.variance, 6)}, the variance readout.`,
            `Сумма (xᵢ − x̄)² по ${model.values.length} показанным значениям: ${num(tot.shownSum, 6)}; по остальным ${tot.rest}: ${num(tot.restSum, 6)}; по всем n = ${model.n}: ${num(tot.total, 6)}. Делим на делитель станции n − 1 = ${tot.divisor}: s² = ${num(tot.variance, 6)} — показание дисперсии.`);
  return (
    <>
      <p className="draw-model-head"><b>{t('Each draw\'s distance from the sample mean', 'Отклонение каждого значения от выборочного среднего')}</b> · x̄ = {num(model.mean, 6)}</p>
      <svg viewBox={`0 0 ${W} ${L.height}`} role="img" aria-label={t(`${rows.length} draws with their distances from the sample mean ${num(model.mean)}`, `${rows.length} значений и их отклонения от выборочного среднего ${num(model.mean)}`)}>
        <line className="dm-axis" x1={12} x2={W - 12} y1={L.base} y2={L.base} />
        <line className="dm-bound" x1={L.px(model.mean)} x2={L.px(model.mean)} y1={4} y2={L.base + 4} />
        <g key={identity}>
          {rows.map((r, i) => (
            <g key={r.draw} className="dm-dev" data-draw={r.draw} data-sign={r.d! < 0 ? 'minus' : 'plus'}>
              <line className="dm-gap" x1={L.px(model.mean)} x2={L.px(r.value)} y1={L.lane(i)} y2={L.lane(i)} />
              <circle className="dm-dot" cx={L.px(r.value)} cy={L.lane(i)} r={3.5}><title>{`x = ${num(r.value)}`}</title></circle>
            </g>
          ))}
        </g>
      </svg>
      <Reserve ghost={<table className="dm-ghost-table"><thead><tr><th scope="col">{t('Draw', 'Значение')}</th><th scope="col">xᵢ</th><th scope="col">xᵢ − x̄</th><th scope="col">(xᵢ − x̄)²</th></tr></thead><tbody>{all.map((r) => <tr key={r.draw}><th scope="row">{r.draw}</th><td>{num(r.value)}</td><td>{num(r.d!)}</td><td>{num(r.d2!)}</td></tr>)}</tbody></table>}>
        <table className="dm-table" aria-label={t('Distances from the sample mean', 'Отклонения от выборочного среднего')}>
          <thead><tr><th scope="col">{t('Draw', 'Значение')}</th><th scope="col">xᵢ</th><th scope="col">xᵢ − x̄</th><th scope="col">(xᵢ − x̄)²</th></tr></thead>
          <tbody>
            {rows.map((r) => <tr key={r.draw} data-draw={r.draw} data-d2={r.d2}><th scope="row">{r.draw}</th><td>{num(r.value)}</td><td>{num(r.d!)}</td><td>{num(r.d2!)}</td></tr>)}
          </tbody>
        </table>
      </Reserve>
      <Reserve ghost={<p className="dm-sum">{totalText}</p>}>
        {done && <p className="dm-sum" data-testid="deviation-total" data-sum={tot.total} data-divisor={tot.divisor} data-variance={tot.variance}>{totalText}</p>}
      </Reserve>
    </>
  );
}
