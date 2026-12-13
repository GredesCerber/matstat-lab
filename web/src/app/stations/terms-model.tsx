import { useEffect, useState } from 'react';
import { dec, t, useLang } from '../i18n';
import { useStationReducedMotion } from '../motion-preference';
import type { Series, TermsCorridor, TermsStep, TermsTrace } from './kernel-contract';
import { SHOWN_TERMS as SHOWN, shouldReveal, shownTerms } from './terms-model-math.mjs';
import './terms-model.css';

/**
 * #557: one existing replicate of the Convolution, LLN or CLT station, traced from its terms to the sum, running mean
 * or standardized mean the chart collects. Everything shown comes from the kernel's `terms` result: the model draws
 * no random value of its own. While the experiment plays the terms appear one by one; paused, under reduced motion or
 * after the last term, the final state stands. A new result, a pause or closing the station cancels the old reveal.
 */
const num = (v: number, digits = 4) => dec(String(Number(v.toPrecision(digits)))).replace(/^-/, '−');

/** How many of `count` parts are revealed: all at once unless `animate`, one per tick otherwise; restarts on `identity`. */
function useReveal(identity: string, count: number, animate: boolean) {
  const [state, setState] = useState({ identity, shown: animate ? 0 : count });
  useEffect(() => {
    if (!animate) {
      setState({ identity, shown: count });
      return;
    }
    setState({ identity, shown: 0 });
    let k = 0;
    const every = Math.max(40, Math.min(160, 900 / Math.max(1, count)));
    const timer = setInterval(() => {
      k++;
      setState({ identity, shown: k });
      if (k >= count) clearInterval(timer);
    }, every);
    return () => clearInterval(timer);
  }, [identity, count, animate]);
  return state.identity === identity ? Math.min(state.shown, count) : animate ? 0 : count;
}

export function TermsModel({ terms, source, drawKey, playing }: { terms: TermsTrace; source?: Series; drawKey: number; playing: boolean }) {
  useLang();
  const reduced = useStationReducedMotion();
  const animate = shouldReveal({ playing, reduced });
  const identity = `${drawKey}|${JSON.stringify(terms)}`;
  const common = { 'data-testid': 'terms-model', 'data-kind': terms.kind, 'data-reduced': String(reduced), 'data-playing': String(animate) };
  if (terms.kind === 'sum' || terms.kind === 'standardized') return <ReplicateModel terms={terms} source={source} identity={identity} animate={animate} common={common} />;
  if (terms.kind === 'mean') return <MeanModel terms={terms} identity={identity} animate={animate} common={common} />;
  return <DistanceModel terms={terms} source={source} common={common} />;
}

type Common = Record<string, string>;
type Replicate = Extract<TermsTrace, { kind: 'sum' | 'standardized' }>;

function ReplicateModel({ terms, source, identity, animate, common }: { terms: Replicate; source?: Series; identity: string; animate: boolean; common: Common }) {
  const chips = shownTerms(terms.values);
  const count = chips.length + 1;
  const shown = useReveal(identity, count, animate);
  const final = shown >= count;
  const bins = source?.x.length ?? 0;
  const where = terms.bin == null || !terms.edges
    ? t('it falls outside the drawn bars', 'оно лежит за пределами нарисованных столбцов')
    : t(`it lands in bar ${terms.bin + 1}${bins ? ` of ${bins}` : ''}, [${num(terms.edges[0], 3)}, ${num(terms.edges[1], 3)})`,
      `оно попадает в столбец ${terms.bin + 1}${bins ? ` из ${bins}` : ''}, [${num(terms.edges[0], 3)}; ${num(terms.edges[1], 3)})`);
  const list = chips.map((v) => (v == null ? '…' : num(v))).join(' + ');
  const head = t(`Replicate ${terms.replicate} of ${terms.total}: its ${terms.values.length} terms`, `Повтор ${terms.replicate} из ${terms.total}: его слагаемых — ${terms.values.length}`);
  const sentence = terms.kind === 'sum'
    ? t(`Sum: ${list} = ${num(terms.value)}; ${where}.`, `Сумма: ${list} = ${num(terms.value)}; ${where}.`)
    : t(`Mean x̄ = (${list})/${terms.n} = ${num(terms.mean)}. Standardized: z = (x̄ − μ)·√n/σ = (${num(terms.mean)} − ${num(terms.mu)})·√${terms.n}/${num(terms.sigma)} = ${num(terms.value)}; ${where}.`,
      `Среднее x̄ = (${list})/${terms.n} = ${num(terms.mean)}. Нормировка: z = (x̄ − μ)·√n/σ = (${num(terms.mean)} − ${num(terms.mu)})·√${terms.n}/${num(terms.sigma)} = ${num(terms.value)}; ${where}.`);
  return (
    <section className="terms-model" {...common} data-final={String(final)} data-bin={terms.bin ?? ''} data-value={String(terms.value)} data-values={JSON.stringify(terms.values)}
      aria-label={terms.kind === 'sum' ? t('From terms to the sum', 'От слагаемых к сумме') : t('From terms to the standardized mean', 'От слагаемых к нормированному среднему')}>
      <p className="tm-head"><b>{head}</b></p>
      <ol className="tm-terms" aria-label={t('Terms of the replicate', 'Слагаемые повтора')}>
        {chips.map((v, i) => (
          <li key={i} className="tm-term" data-on={String(i < shown)} data-gap={v == null || undefined}>{v == null ? t(`… ${terms.values.length - SHOWN + 1} more`, `… ещё ${terms.values.length - SHOWN + 1}`) : num(v)}</li>
        ))}
        <li className="tm-term tm-result" data-on={String(final)}>{terms.kind === 'sum' ? 'Σ' : 'z'} = {num(terms.value)}</li>
      </ol>
      {source && <MiniHistogram source={source} bin={final ? terms.bin : null} value={final ? terms.value : null} />}
      <p className="tm-outcome">{sentence}</p>
    </section>
  );
}

const W = 320, H = 84;
function MiniHistogram({ source, bin, value }: { source: Series; bin: number | null; value: number | null }) {
  const n = source.x.length;
  if (!n) return null;
  const top = Math.max(...source.y, 1e-12);
  const lo = source.x[0], step = n > 1 ? source.x[1] - source.x[0] : 1, hi = lo + n * step;
  const bw = W / n;
  const at = (v: number) => ((v - lo) / (hi - lo)) * W;
  return (
    <svg className="tm-hist" viewBox={`0 0 ${W} ${H + 4}`} aria-hidden="true">
      {source.y.map((y, i) => <rect key={i} className="tm-bar" data-on={String(i === bin)} x={i * bw} y={H - (y / top) * (H - 6)} width={Math.max(0.5, bw - 0.6)} height={(y / top) * (H - 6)} />)}
      {value != null && value >= lo && value <= hi && <line className="tm-mark" x1={at(value)} x2={at(value)} y1={0} y2={H} />}
      <line className="tm-axis" x1={0} x2={W} y1={H + 0.5} y2={H + 0.5} />
    </svg>
  );
}

type Mean = Extract<TermsTrace, { kind: 'mean' }>;
function MeanModel({ terms, identity, animate, common }: { terms: Mean; identity: string; animate: boolean; common: Common }) {
  const [pick, setPick] = useState({ identity, i: terms.steps.length - 1 });
  const i = pick.identity === identity ? pick.i : terms.steps.length - 1;
  const step = terms.steps[i];
  const shown = useReveal(`${identity}|${i}`, 2, animate);
  const final = shown >= 2;
  if (!step) return null;
  const N = terms.steps[terms.steps.length - 1].n;
  return (
    <section className="terms-model" {...common} data-final={String(final)} data-step={step.n} data-x={String(step.x)} data-prev={step.prev == null ? '' : String(step.prev)} data-mean={String(step.mean)}
      data-mu={terms.mu == null ? 'none' : String(terms.mu)} aria-label={t('The running-mean update', 'Шаг скользящего среднего')}>
      <p className="tm-head"><b>{t(`Path ${terms.path}: the next observation and the new running mean`, `Траектория ${terms.path}: очередное наблюдение и новое скользящее среднее`)}</b></p>
      <div className="tm-steps" role="group" aria-label={t('Step n', 'Шаг n')}>
        {terms.steps.map((s, j) => (
          <button key={s.n} type="button" aria-pressed={j === i} onClick={() => setPick({ identity, i: j })}
            aria-label={t(`Step n = ${s.n}`, `Шаг n = ${s.n}`)}>{j > 0 && s.n - terms.steps[j - 1].n > 1 ? `… ${s.n}` : s.n}</button>
        ))}
      </div>
      <MeanLine step={step} mu={terms.mu} final={final} />
      <p className="tm-outcome">{stepSentence(step)}</p>
      <p className="tm-note">{terms.mu == null
        ? t('The Cauchy law has no population mean, so none is drawn: the running mean has nothing to settle on.', 'У закона Коши нет математического ожидания, поэтому оно не нарисовано: скользящему среднему не к чему стремиться.')
        : t(`Population mean MX = ${num(terms.mu)} (dashed line).`, `Математическое ожидание MX = ${num(terms.mu)} (штриховая линия).`)}</p>
      {terms.corridor && <CorridorLink corridor={terms.corridor} N={N} cauchy={terms.mu == null} />}
    </section>
  );
}

function stepSentence(s: TermsStep) {
  if (s.prev == null) return t(`Step n = 1: observation x₁ = ${num(s.x)}; the first mean is the observation itself, X̄₁ = ${num(s.mean)}.`,
    `Шаг n = 1: наблюдение x₁ = ${num(s.x)}; первое среднее равно самому наблюдению, X̄₁ = ${num(s.mean)}.`);
  return t(`Step n = ${s.n}: observation xₙ = ${num(s.x)}, previous mean X̄ₙ₋₁ = ${num(s.prev)}; new mean X̄ₙ = ((n − 1)·X̄ₙ₋₁ + xₙ)/n = (${s.n - 1}·${num(s.prev)} + ${num(s.x)})/${s.n} = ${num(s.mean)}, the point plotted at n = ${s.n}.`,
    `Шаг n = ${s.n}: наблюдение xₙ = ${num(s.x)}, прежнее среднее X̄ₙ₋₁ = ${num(s.prev)}; новое среднее X̄ₙ = ((n − 1)·X̄ₙ₋₁ + xₙ)/n = (${s.n - 1}·${num(s.prev)} + ${num(s.x)})/${s.n} = ${num(s.mean)} — точка графика при n = ${s.n}.`);
}

function MeanLine({ step, mu, final }: { step: TermsStep; mu: number | null; final: boolean }) {
  const vals = [step.x, step.mean, ...(step.prev == null ? [] : [step.prev]), ...(mu == null ? [] : [mu])];
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = (hi - lo || 1) * 0.12;
  lo -= pad; hi += pad;
  const at = (v: number) => 12 + ((v - lo) / (hi - lo)) * (W - 24);
  return (
    <svg className="tm-line" viewBox={`0 0 ${W} 56`} aria-hidden="true">
      <line className="tm-axis" x1={6} x2={W - 6} y1={30} y2={30} />
      {mu != null && <line className="tm-mu" x1={at(mu)} x2={at(mu)} y1={6} y2={50} />}
      {step.prev != null && <circle className="tm-prev" cx={at(step.prev)} cy={30} r={5} />}
      <rect className="tm-obs" x={at(step.x) - 5} y={25} width={10} height={10} />
      {final && <circle className="tm-new" cx={at(step.mean)} cy={30} r={6} />}
      {final && step.prev != null && <line className="tm-move" x1={at(step.prev)} x2={at(step.mean)} y1={44} y2={44} />}
    </svg>
  );
}

function CorridorLink({ corridor: c, N, cauchy }: { corridor: TermsCorridor; N: number; cauchy: boolean }) {
  const shareText = t(`${c.outside} of ${c.paths} paths are outside: ${c.outside}/${c.paths} = ${num(c.share)}, the share in the readout.`,
    `Вне коридора ${c.outside} из ${c.paths} траекторий: ${c.outside}/${c.paths} = ${num(c.share)} — доля в показаниях.`);
  const centre = cauchy ? '0' : 'a';
  if (!c.leaver) return (
    <div className="tm-corridor" data-leaver="none">
      <p className="tm-outcome">{t(`No path is outside ${centre} ± ${num(c.eps)} at n = ${N}. `, `При n = ${N} ни одна траектория не выходит за ${centre} ± ${num(c.eps)}. `)}{shareText}</p>
    </div>
  );
  const l = c.leaver;
  const dev = Math.abs(l.final - c.centre);
  const span = Math.max(1.6 * c.eps, Math.min(6 * c.eps, Math.max(...l.means.map((v) => Math.abs(v - c.centre))) * 1.1));
  const x1 = l.lgn[l.lgn.length - 1] || 1;
  const px = (v: number) => 6 + (v / x1) * (W - 12);
  const py = (v: number) => 34 - (Math.max(-span, Math.min(span, v - c.centre)) / span) * 28;
  const left = l.leftAt == null ? null : Math.log10(l.leftAt);
  return (
    <div className="tm-corridor" data-leaver={l.path} data-left-at={l.leftAt ?? ''}>
      <svg className="tm-path" viewBox={`0 0 ${W} 68`} aria-hidden="true">
        <rect className="tm-band" x={6} width={W - 12} y={py(c.centre + c.eps)} height={py(c.centre - c.eps) - py(c.centre + c.eps)} />
        <polyline className="tm-leaver" points={l.means.map((v, j) => `${px(l.lgn[j]).toFixed(1)},${py(v).toFixed(1)}`).join(' ')} />
        {left != null && <line className="tm-left" x1={px(left)} x2={px(left)} y1={4} y2={64} />}
        <circle className="tm-new" cx={px(x1)} cy={py(l.final)} r={4} />
      </svg>
      <p className="tm-outcome">
        {l.leftAt == null
          ? t(`Path ${l.path} is outside the corridor ${centre} ± ${num(c.eps)} from the start. `, `Траектория ${l.path} вне коридора ${centre} ± ${num(c.eps)} с самого начала. `)
          : t(`Path ${l.path} leaves the corridor ${centre} ± ${num(c.eps)} at n = ${l.leftAt} and stays outside. `, `Траектория ${l.path} выходит из коридора ${centre} ± ${num(c.eps)} при n = ${l.leftAt} и остаётся вне его. `)}
        {t(`At n = ${N} its mean is ${num(l.final)}: |${num(l.final)} − ${num(c.centre)}| = ${num(dev)} ≥ ${num(c.eps)}. It is one of them: `,
          `При n = ${N} её среднее ${num(l.final)}: |${num(l.final)} − ${num(c.centre)}| = ${num(dev)} ≥ ${num(c.eps)}. Она одна из них: `)}
        {shareText}
      </p>
    </div>
  );
}

type Distance = Extract<TermsTrace, { kind: 'distance' }>;
function DistanceModel({ terms, source, common }: { terms: Distance; source?: Series; common: Common }) {
  const xs = source?.x ?? [], ys = source?.y ?? [];
  const top = Math.max(terms.distance, ...ys, 1e-9), left = Math.min(terms.n, ...xs), right = Math.max(terms.n, ...xs);
  const px = (v: number) => 10 + ((v - left) / (right - left || 1)) * (W - 20);
  const py = (v: number) => 56 - (v / top) * 48;
  return (
    <section className="terms-model" {...common} data-final="true" data-n={terms.n} data-distance={String(terms.distance)} data-on-grid={String(terms.onGrid)}
      aria-label={t('The chosen n and its distance', 'Выбранное n и его расстояние')}>
      <p className="tm-head"><b>{t(`Chosen n = ${terms.n}`, `Выбрано n = ${terms.n}`)}</b></p>
      {xs.length > 0 && (
        <svg className="tm-line" viewBox={`0 0 ${W} 62`} aria-hidden="true">
          <polyline className="tm-dline" points={xs.map((x, j) => `${px(x).toFixed(1)},${py(ys[j]).toFixed(1)}`).join(' ')} />
          <line className="tm-mu" x1={px(terms.n)} x2={px(terms.n)} y1={4} y2={58} />
          <circle className="tm-new" data-open={!terms.onGrid || undefined} cx={px(terms.n)} cy={py(terms.distance)} r={5} />
        </svg>
      )}
      <p className="tm-outcome">
        {t(`Kolmogorov distance at n = ${terms.n}: Dₙ = ${num(terms.distance)}. `, `Расстояние Колмогорова при n = ${terms.n}: Dₙ = ${num(terms.distance)}. `)}
        {terms.onGrid
          ? t('It is the point of the distance line at this n.', 'Это точка линии расстояний при этом n.')
          : t('This n is not on the line\'s grid; the distance comes from the same replicates, so it equals the histogram view\'s distance at this n (open circle).', 'Этого n нет на сетке линии; расстояние посчитано по тем же повторам и совпадает с расстоянием в виде гистограммы при этом n (пустой кружок).')}
      </p>
    </section>
  );
}
