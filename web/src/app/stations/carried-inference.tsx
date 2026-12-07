import { useMemo, useState } from 'react';
import { t } from '../i18n';
import { replaySample, sampleEstimates, sampleInterval, sampleTest, type Descriptor } from './carried-sample.mjs';

export function CarriedInference({ descriptor, station, params }: { descriptor: Descriptor; station: string; params: Record<string, number> }) {
  const [accepted, setAccepted] = useState(false);
  const x = useMemo(() => replaySample(descriptor), [descriptor]);
  const f = (v: number) => Number(v.toPrecision(6)).toString();
  const estimates = sampleEstimates(x);
  const interval = station === 'confidence' ? sampleInterval(x, params.gamma, params.target === 1 ? 'variance' : 'mean') : null;
  const test = station === 'testing' ? sampleTest(x, { a0: params.a0, alpha: params.alpha, tail: ['two', 'right', 'left'][params.tail] ?? 'two', sigma: params.sigmaKnown === 1 ? params.sigma : null }) : null;
  return <section className="carried-inference" data-testid="carried-inference">
    {!accepted ? <button onClick={() => setAccepted(true)}>{t('Use carried sample', 'Использовать перенесённую выборку')}</button> : <>
      <strong>{t('Carried sample · observed values', 'Перенесённая выборка · наблюдаемые значения')}</strong>
      {station === 'estimation' && <p>n = {estimates.n} · {t('mean', 'среднее')} = {f(estimates.mean)} · {t('median', 'медиана')} = {f(estimates.median)} · {t('variance (divisor n)', 'дисперсия (делитель n)')} = {f(estimates.varianceN)} · {t('variance (divisor n−1)', 'дисперсия (делитель n−1)')} = {f(estimates.varianceN1)}</p>}
      {interval && <p>{t('Confidence interval', 'Доверительный интервал')} ({f(params.gamma)}): [{f(interval.lower)}; {f(interval.upper)}]</p>}
      {station === 'testing' && (test ? <p>{t('Test statistic', 'Статистика критерия')} = {f(test.stat)} · p = {f(test.pValue)} · {test.reject ? t('Reject H₀', 'Отклонить H₀') : t('Do not reject H₀', 'Нет оснований отклонить H₀')}</p> : <p>{t('The t-test is undefined for zero sample variance.', 'При нулевой дисперсии выборки t-критерий не определён.')}</p>)}
      {station === 'testing' && params.sigmaKnown === 1 && <p>{t('The z-test uses the population σ entered in the model; it must be valid for this carried sample.', 'z-критерий использует заданное в модели σ генеральной совокупности; оно должно подходить для перенесённой выборки.')}</p>}
      {station !== 'estimation' && <p>{t('Exact inference assumes independent normal observations; other laws or rounding may invalidate it.', 'Точный вывод предполагает независимые нормальные наблюдения; другой закон или округление могут нарушить это условие.')}</p>}
      <p>{t('The simulation below uses its own draws.', 'Моделирование ниже использует собственные выборки.')}</p>
      <button onClick={() => setAccepted(false)}>{t('Stop using sample', 'Не использовать выборку')}</button>
    </>}
  </section>;
}
