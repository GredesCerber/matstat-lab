import type { ModuleId } from '../modules';
import { localized } from '../i18n-core.ts';

/** Lecture blocks. Each one is an orbit of stations around the globe (docs/research/lecture-module-map.md). */
export const orbits = [
  localized({ id: 'probability', numeral: 'I', name: 'Probability', short: 'Prob.', lectures: 'L1–L3' } as const, { name: 'Вероятность', short: 'Вероят.', lectures: 'Лекции 1–3' }),
  localized({ id: 'variables', numeral: 'II', name: 'Random variables', short: 'Variables', lectures: 'L4–L6' } as const, { name: 'Случайные величины', short: 'СВ', lectures: 'Лекции 4–6' }),
  localized({ id: 'limits', numeral: 'III', name: 'Limit theorems', short: 'Limits', lectures: 'L6–L9' } as const, { name: 'Предельные теоремы', short: 'Пределы', lectures: 'Лекции 6–9' }),
  localized({ id: 'statistics', numeral: 'IV', name: 'Statistics', short: 'Stats', lectures: 'L10–L12' } as const, { name: 'Статистика', short: 'Статист.', lectures: 'Лекции 10–12' }),
] as const;
export type OrbitId = (typeof orbits)[number]['id'];

/** The first and last lecture of each orbit (the labels above). Lecture 6 is listed by two orbits (#390). */
const orbitLectureRange: Record<OrbitId, readonly [number, number]> = {
  probability: [1, 3],
  variables: [4, 6],
  limits: [6, 9],
  statistics: [10, 12],
};
/**
 * The orbit that lists lecture `n`, for a lecture opened directly (#390). When two orbits list it, `preferred` (the orbit
 * already shown) wins if it is one of them; otherwise the first in the course order. Null outside lectures 1–12.
 */
export const orbitOfLecture = (n: number, preferred?: OrbitId | null): OrbitId | null => {
  const listing = orbits.map((o) => o.id).filter((id) => n >= orbitLectureRange[id][0] && n <= orbitLectureRange[id][1]);
  if (preferred && listing.includes(preferred)) return preferred;
  return listing[0] ?? null;
};

type Base = { id: string; name: string; orbit: OrbitId; lectures: string; summary: string; hidden?: boolean };
/** A station backed by one of the six existing prototype instruments. */
export type LegacyStation = Base & { kind: 'legacy'; module: ModuleId };
/** A station whose kernel follows the shared contract (`spikes/<kernel>/kernel.mjs`). */
export type KernelStation = Base & { kind: 'kernel'; kernel: string; issue: number };
/** A station with its own screen built on the shared simulation modules, not on a kernel (#258: the Convergence Laboratory). */
export type LabStation = Base & { kind: 'lab'; lab: 'convergence'; issue: number };
export type Station = LegacyStation | KernelStation | LabStation;

export const stations: readonly Station[] = [
  { kind: 'kernel', id: 'urn', name: 'Urn', orbit: 'probability', lectures: 'L1', kernel: 'lecture-combinatorics', issue: 38,
    summary: 'Count ordered and unordered samples with and without replacement, then draw them.' },
  { kind: 'kernel', id: 'events', name: 'Outcomes and events', orbit: 'probability', lectures: 'L1', kernel: 'lecture-outcome-space', issue: 129,
    summary: 'Every outcome of $\\Omega$ as an object: pick $A$ and $B$, light up $A \\cup B$, $AB$, $\\bar{A}$ and read $P = \\dfrac{m}{n}$.' },
  { kind: 'kernel', id: 'combinatorics', name: 'Combinatorics', orbit: 'probability', lectures: 'L1', kernel: 'lecture-outcome-space', issue: 130, hidden: true,
    summary: 'Type $n$ and $k$: permutations, arrangements and combinations rebuild one by one; large values show the exact count.' },
  { kind: 'kernel', id: 'conditional', name: 'Conditional probability', orbit: 'probability', lectures: 'L2', kernel: 'lecture-conditional-bayes', issue: 117, hidden: true,
    summary: 'Drag the events $A$ and $B$, then condition on $B$: the rest of $\\Omega$ falls away and $P(A \\mid B)$ is what is left of $A$.' },
  { kind: 'kernel', id: 'bayes-tree', name: 'Bayes tree', orbit: 'probability', lectures: 'L2', kernel: 'lecture-conditional-bayes', issue: 118, hidden: true,
    summary: 'Particles flow down a tree as wide as its probabilities; turn it round by the outcome $A$ and read the posteriors.' },
  { kind: 'kernel', id: 'frequency', name: 'Frequency', orbit: 'probability', lectures: 'L1', kernel: 'lecture-geometric-probability', issue: 40,
    summary: 'Watch the relative frequency of an event settle near its probability.' },
  { kind: 'kernel', id: 'darts', name: 'Darts', orbit: 'probability', lectures: 'L1 · L4', kernel: 'lecture-geometric-probability', issue: 40,
    summary: "Throw points into a region, even one you type; compare the hit rate with its area, see the three Bertrand chords and estimate $\\pi$ with Buffon's needle." },
  { kind: 'kernel', id: 'bayes', name: 'Bayes', orbit: 'probability', lectures: 'L1 · L2', kernel: 'lecture-conditional-bayes', issue: 43,
    summary: 'Read conditional, total and posterior probabilities as counts of simulated outcomes.' },
  { kind: 'kernel', id: 'bernoulli', name: 'Bernoulli', orbit: 'probability', lectures: 'L3 · L9', kernel: 'lecture-bernoulli-approximations', issue: 39,
    summary: 'Compare the exact binomial law with the de Moivre–Laplace and Poisson approximations.' },

  { kind: 'kernel', id: 'distribution', name: 'Distribution Explorer', orbit: 'variables', lectures: 'L5', kernel: 'lecture-distribution-explorer', issue: 91,
    summary: 'Draw a sample from any law, built in or typed, and set its histogram and empirical CDF against $f(x)$ and $F(x)$, with $\\bar{x}$, $s^2$ beside $MX$, $DX$.' },
  { kind: 'kernel', id: 'cdf', name: 'Distribution function', orbit: 'variables', lectures: 'L5', kernel: 'lecture-random-vectors', issue: 131,
    summary: 'Outcomes of two dice fly to their values $X(\\omega)$; the area under $f$ left of a typed $x$ is $F(x)$ on the linked staircase or curve.' },
  { kind: 'kernel', id: 'moments', name: 'Moments', orbit: 'variables', lectures: 'L6', kernel: 'lecture-random-vectors', issue: 44,
    summary: 'Compare mean, median, mode, skewness and kurtosis with theory; check the $3\\sigma$ rule; gamma and beta laws change shape before your eyes.' },
  { kind: 'kernel', id: 'balance', name: 'Centre of mass', orbit: 'variables', lectures: 'L6', kernel: 'lecture-random-vectors', issue: 132,
    summary: 'Masses $p_i$ at points $x_i$ on a beam: drag or type them, and the fulcrum slides to $M\\xi = \\sum x_i p_i$.' },
  { kind: 'kernel', id: 'transform', name: 'Transform', orbit: 'variables', lectures: 'L6', kernel: 'lecture-random-vectors', issue: 44,
    summary: 'Push a sample through $y = \\varphi(x)$ and compare it with the transformed density.' },
  { kind: 'kernel', id: 'scatter', name: 'Scatter', orbit: 'variables', lectures: 'L6', kernel: 'lecture-random-vectors', issue: 44,
    summary: 'Type $\\rho$ and watch the cloud morph, with $r$ beside it; a parabola and a ring have $r \\approx 0$ yet plain dependence.' },

  { kind: 'kernel', id: 'convolution', name: 'Convolution', orbit: 'limits', lectures: 'L6', kernel: 'lecture-limit-theorems', issue: 41,
    summary: 'Add uniforms and compare the exact piecewise density with the simulated sum.' },
  { kind: 'legacy', id: 'convergence', name: 'Convergence', orbit: 'limits', lectures: 'L7', module: 'convergence',
    summary: 'Track the running sample mean as the number of observations grows.' },
  { kind: 'kernel', id: 'lln', name: 'Law of large numbers (LLN)', orbit: 'limits', lectures: 'L7', kernel: 'lecture-limit-theorems', issue: 41,
    summary: 'Set the Chebyshev bound $1/k^2$ against real tails, and watch running means settle, except for Cauchy.' },
  { kind: 'kernel', id: 'clt', name: 'Central limit theorem (CLT)', orbit: 'limits', lectures: 'L8 · L9', kernel: 'lecture-limit-theorems', issue: 41,
    summary: 'Standardise sums of independent draws and compare them with the normal law.' },
  { kind: 'kernel', id: 'charfn', name: 'Characteristic function', orbit: 'limits', lectures: 'L9', kernel: 'lecture-limit-theorems', issue: 121,
    summary: 'Every value $x_j$ turns into a unit vector $e^{itx_j}$; their mean is $\\hat\\varphi(t)$, and it settles on $\\varphi(t) = M e^{itX}$.' },
  // #258: one model, two panels: the LLN panel (where one mean goes) beside the CLT panel (what shape many means have).
  { kind: 'lab', id: 'convergence-lab', name: 'Convergence Laboratory', orbit: 'limits', lectures: 'L7 · L8', lab: 'convergence', issue: 258,
    summary: 'One model, two questions: where does one running mean go (LLN), and what shape do many sample means have (CLT)?' },

  { kind: 'kernel', id: 'sample', name: 'Sample', orbit: 'statistics', lectures: 'L10', kernel: 'lecture-sampling-goodness-of-fit', issue: 45,
    summary: 'Build the variation series, frequency table, histogram and empirical CDF.' },
  { kind: 'kernel', id: 'fit', name: 'Fit', orbit: 'statistics', lectures: 'L10 · L11', kernel: 'lecture-sampling-goodness-of-fit', issue: 45,
    summary: 'Test a hypothesised law with the Kolmogorov and Pearson $\\chi^2$ criteria.' },
  { kind: 'kernel', id: 'estimation', name: 'Estimation', orbit: 'statistics', lectures: 'L12', kernel: 'lecture-estimation-intervals', issue: 46,
    summary: 'Repeat samples: $s^2$ with divisor $n$ is biased, with $n - 1$ it is not. Compare their MSE.' },
  { kind: 'kernel', id: 'confidence', name: 'Confidence Intervals', orbit: 'statistics', lectures: 'L12', kernel: 'lecture-estimation-intervals', issue: 46,
    summary: 'Build normal, $t$ and $\\chi^2$ intervals for the mean and variance; measure how often they cover the truth.' },
  { kind: 'kernel', id: 'testing', name: 'Hypothesis Testing', orbit: 'statistics', lectures: 'L11', kernel: 'lecture-hypothesis-tests', issue: 97,
    summary: 'Type $H_0\\colon a = a_0$ and the truth; watch repeated tests reject at rate $\\alpha$ or $1 - \\beta$, on a 3D power surface.' },
  { kind: 'kernel', id: 'homogeneity', name: 'Homogeneity', orbit: 'statistics', lectures: 'L11', kernel: 'lecture-estimation-intervals', issue: 46,
    summary: 'Test whether two series of trials share one probability p (z-test for two proportions).' },
  // Not in the lectures; the owner gave its orbit IV slot to Homogeneity (docs/decisions.md, 2026-11-25). Still reachable by URL.
  { kind: 'legacy', id: 'randomness', name: 'Randomness', orbit: 'statistics', lectures: 'extra', module: 'randomness', hidden: true,
    summary: 'Count runs on either side of the model median in the original draw order.' },
  { kind: 'kernel', id: 'contract-fixture', name: 'Contract fixture', orbit: 'probability', lectures: 'L1', kernel: 'scene-module-host', issue: 37, hidden: true,
    summary: 'Test fixture for the kernel contract; reachable only by URL.' },
];

/** Russian names and summaries (i18n/README.md); the English above stays the source. */
const ru: Record<string, { name: string; summary: string }> = {
  urn: { name: 'Урна', summary: 'Упорядоченные и неупорядоченные выборки с возвращением и без: подсчитайте и разыграйте.' },
  events: { name: 'Исходы и события', summary: 'Каждый исход $\\Omega$ как объект: выберите $A$ и $B$, подсветите $A \\cup B$, $AB$, $\\bar{A}$ и прочитайте $P = \\dfrac{m}{n}$.' },
  combinatorics: { name: 'Комбинаторика', summary: 'Введите $n$ и $k$: перестановки, размещения и сочетания строятся одно за другим; при больших значениях — точное число.' },
  conditional: { name: 'Условная вероятность', summary: 'Перетаскивайте события $A$ и $B$, затем поставьте условие $B$: остальная часть $\\Omega$ уходит, а $P(A \\mid B)$ — то, что осталось от $A$.' },
  'bayes-tree': { name: 'Дерево Байеса', summary: 'Частицы текут по дереву, ширина ветвей — их вероятности; переверните его по исходу $A$ и прочтите апостериорные вероятности.' },
  frequency: { name: 'Частота', summary: 'Посмотрите, как относительная частота события устанавливается около его вероятности.' },
  darts: { name: 'Дартс', summary: 'Бросайте точки в область, хоть в свою: сравните долю попаданий с её площадью, посмотрите три хорды Бертрана и оцените $\\pi$ иглой Бюффона.' },
  bayes: { name: 'Байес', summary: 'Условная, полная и апостериорная вероятности как подсчёт смоделированных исходов.' },
  bernoulli: { name: 'Бернулли', summary: 'Сравните точный биномиальный закон с приближениями Муавра — Лапласа и Пуассона.' },
  distribution: { name: 'Исследование распределения', summary: 'Разыграйте выборку из любого закона, встроенного или своего, и сравните гистограмму и эмпирическую функцию распределения с $f(x)$ и $F(x)$, а $\\bar{x}$, $s^2$ — с $MX$, $DX$.' },
  cdf: { name: 'Функция распределения', summary: 'Исходы двух костей летят к своим значениям $X(\\omega)$; площадь под $f$ левее введённого $x$ равна $F(x)$ на связанном графике.' },
  moments: { name: 'Моменты', summary: 'Сравните среднее, медиану, моду, асимметрию и эксцесс с теорией; проверьте правило $3\\sigma$; гамма- и бета-законы меняют форму на глазах.' },
  transform: { name: 'Преобразование', summary: 'Пропустите выборку через $y = \\varphi(x)$ и сравните её с плотностью преобразованной величины.' },
  balance: { name: 'Центр масс', summary: 'Массы $p_i$ в точках $x_i$ на рычаге: перетащите или введите их, и опора сдвинется в $M\\xi = \\sum x_i p_i$.' },
  scatter: { name: 'Рассеяние', summary: 'Задайте $\\rho$ и смотрите, как меняется облако и $r$ рядом с ним; у параболы и кольца $r \\approx 0$, хотя зависимость видна.' },
  convolution: { name: 'Композиция', summary: 'Сложите равномерные величины и сравните точную кусочную плотность с моделью суммы.' },
  convergence: { name: 'Сходимость', summary: 'Следите за скользящим выборочным средним по мере роста числа наблюдений.' },
  lln: { name: 'Закон больших чисел (ЗБЧ)', summary: 'Граница Чебышёва $1/k^2$ против настоящих хвостов; средние стабилизируются — кроме закона Коши.' },
  'convergence-lab': { name: 'Лаборатория сходимости', summary: 'Одна модель, два вопроса: куда идёт одно скользящее среднее (ЗБЧ) и какую форму имеют многие выборочные средние (ЦПТ)?' },
  charfn: { name: 'Характеристическая функция', summary: 'Каждое значение $x_j$ превращается в единичный вектор $e^{itx_j}$; их среднее — $\\hat\\varphi(t)$, и оно садится на $\\varphi(t) = M e^{itX}$.' },
  clt: { name: 'Центральная предельная теорема (ЦПТ)', summary: 'Стандартизуйте суммы независимых величин и сравните их с нормальным законом.' },
  sample: { name: 'Выборка', summary: 'Постройте вариационный ряд, таблицу частот, гистограмму и эмпирическую функцию распределения.' },
  fit: { name: 'Согласие', summary: 'Проверьте гипотезу о законе распределения по критериям Колмогорова и $\\chi^2$ Пирсона.' },
  estimation: { name: 'Оценивание', summary: 'Повторяйте выборки: $s^2$ с делителем $n$ смещена, с $n - 1$ — нет. Сравните их средний квадрат ошибки.' },
  confidence: { name: 'Доверительные интервалы', summary: 'Постройте нормальный, $t$- и $\\chi^2$-интервалы для среднего и дисперсии; измерьте, как часто они накрывают истинное значение.' },
  testing: { name: 'Проверка гипотез', summary: 'Задайте $H_0\\colon a = a_0$ и истину: повторные проверки отвергают $H_0$ с частотой $\\alpha$ или $1 - \\beta$; 3D-поверхность мощности.' },
  homogeneity: { name: 'Однородность', summary: 'Проверьте, одна ли вероятность $p$ у двух серий испытаний ($z$-критерий для двух долей).' },
  randomness: { name: 'Случайность', summary: 'Подсчитайте серии по обе стороны от медианы модели в исходном порядке значений.' },
  'contract-fixture': { name: 'Тестовое ядро', summary: 'Тестовое ядро для проверки контракта; открывается только по ссылке.' },
};
/** Lecture references in Russian, with their word: «Лекция 6», «Лекции 1 · 4» (English adds "Lecture" where it shows them). */
const ruLectures = (l: string) =>
  l === 'extra' ? 'Вне лекций' : `${l.includes('·') ? 'Лекции' : 'Лекция'} ${l.replace(/L(?=\d)/g, '')}`;
for (const s of stations) localized(s, { ...ru[s.id], lectures: ruLectures(s.lectures) });

/** Each orbit holds at most six stations: the six slots around the globe. */
export const stationsOf = (orbit: OrbitId) => stations.filter((s) => s.orbit === orbit && !s.hidden);
export const findStation = (id: string) => stations.find((s) => s.id === id);
/** Prototype module ids equal station ids, so a module whose station moved to a kernel keeps its orbit. */
export const orbitOfModule = (module: ModuleId): OrbitId =>
  stations.find((s) => (s.kind === 'legacy' && s.module === module) || s.id === module)?.orbit ?? 'variables';
