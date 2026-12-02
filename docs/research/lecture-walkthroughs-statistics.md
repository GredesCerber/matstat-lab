# Walkthrough manuscripts for lectures 10–12

**Fact — scope.** Research deliverable for [#53](https://github.com/GredesCerber/matstat-lab/issues/53), assigned to `adekin06`, against main `65b5dd2`. This document contains 51 proposed host-format steps: L10 has 14, L11 has 21 and L12 has 16. Each ends with three questions and their answers. The teaching text is Russian as requested by #53; field names, station IDs, coordination and this report are English.

**Fact — integration boundary.** The allowed research area is `docs/research/**`. The JSON manuscripts below are embedded research artifacts, validated with the real #50 host schema. This PR does not replace the app's existing draft/story files, renumber their figures or portals, set those app scripts to ready, or claim a classroom UI rollout. Incorporating these steps into the current scrolling stories needs its own authorized implementation scope. `status:draft` in the manuscripts means pending independent content/integration review.

**Assumption — teaching proposal.** Use one concept per step. A displayed formula may combine equivalent expressions for that concept. Keep corrected source examples in student text and interpretation/source discrepancies in teacher `notes`. An optional experiment always carries a real catalog ID, an explicit seed and numeric parameters. Omit a link when only an unregistered kernel substation exists.

## Sources and provenance

**Fact.** Original course sources were read from Git objects, without merging the source branch or committing PDFs: [`course-lectures` commit `8dfee73781e39d6946d76c07866f2a0534a3d988`](https://github.com/GredesCerber/matstat-lab/tree/8dfee73781e39d6946d76c07866f2a0534a3d988/lectures). PDF page positions are one-based:

| Source | Pages | SHA-256 |
|---|---:|---|
| [L10](https://github.com/GredesCerber/matstat-lab/blob/8dfee73781e39d6946d76c07866f2a0534a3d988/lectures/L10.pdf) | 14 | `55facf445cd4f410c91ec1b9de982043595d41540ee02f5749420f36661860bb` |
| [L11](https://github.com/GredesCerber/matstat-lab/blob/8dfee73781e39d6946d76c07866f2a0534a3d988/lectures/L11.pdf) | 14 | `9ec7cfc9ba2f00a4aba72da19ed8b425df5e0c849a8efd2d8233a1c544f27eea` |
| [L12](https://github.com/GredesCerber/matstat-lab/blob/8dfee73781e39d6946d76c07866f2a0534a3d988/lectures/L12.pdf) | 10 | `2d91eabf46ca8ef162716667e2a63b74bf14025b071265bfd4411db4ab4e65b1` |

**Fact.** Numeric examples reuse [independent audit #42](lecture-worked-examples-audit.md), specifically its [reference fixtures](../../spikes/lecture-worked-examples-audit/fixtures/references.json). Source text was extracted with bundled pypdf; ambiguous glyphs/tables were checked against PDFium page renders. The original `k ≤ 5 lg n` on L10 p6, contradictory ECDF wording on p7, fitted-parameter adjustment on p11, and L11 p10's erroneous `/21` substitution were visually confirmed. L12's repeated equation numbers are namespaced below by subject and page.

**Fact.** The format is [host #50](lecture-walkthrough-host.md) and [current script contract](../../spikes/visual-foundation/lectures/README.md). Catalog and implemented parameters come from [catalog.ts](../../spikes/visual-foundation/src/stations/catalog.ts), [sampling/fit kernel](../../spikes/lecture-sampling-goodness-of-fit/kernel.mjs), [estimation/interval kernel](../../spikes/lecture-estimation-intervals/kernel.mjs) and [hypothesis kernel](../../spikes/lecture-hypothesis-tests/kernel.mjs). The catalog's lecture labels for Fit/Estimation/Confidence/Testing currently disagree with the source lecture map; preset validation uses real IDs and kernels, without changing those labels here.

**Fact — independent mathematical conventions.** [NIST t quantiles](https://www.itl.nist.gov/div898/handbook/eda/section3/eda3672.htm) distinguish one- and two-tailed critical probabilities. [NIST variance inference](https://www.itl.nist.gov/div898/handbook/eda/section3/eda358.htm) supports reversing the χ² quantile denominators. [NIST F test](https://www.itl.nist.gov/div898/handbook/eda/section3/eda359.htm) preserves sample order and warns that its displayed F subscripts use upper-tail probabilities; our manuscripts use CDF quantiles throughout. [NIST KS limitations](https://www.itl.nist.gov/div898/handbook/eda/section3/eda35g.htm) require a continuous, fully specified F; fitting its parameters changes the null calibration.

## Formula coverage (AC1)

**Fact — audit of the supplied pages.** `L10-S02` means one-based step 2 of the L10 manuscript below. Every numbered expression, unnumbered method formula and worked example has a destination or an explicit omission. Numbered labels are not global identifiers: L10 ends at (121); sample notation (122) is at L11 p1; L12 restarts and duplicates numbers within sections.

| Source item | PDF pages | Manuscript coverage / omission |
|---|---|---|
| L10 (118), population/sample and representativeness | 4–5 | S01; iid is an explicit model assumption, not a conclusion from a sample |
| L10 (119), counts, Table 10 | 5 | S02–S03; distinguish sorted observations with ties from distinct variants |
| L10 Table 11, W=m/n, sum W=1 | 5 | S03 |
| L10 H=W/h, unit area; h=R/k, range, bin heuristic | 6 | S04–S05; source inequality and app heuristic named separately |
| L10 (120), (121), all five ECDF properties | 7 | S06–S07; right continuity for ≤, 0 below min, 1 at/above max |
| L10 Glivenko convergence statement | 7–8 | Supplement to S07: under iid, sup norm tends to 0 almost surely; no universal finite-n error guarantee is inferred |
| L10 Kolmogorov limit, K series, D, √nD, threshold/p procedure | 8 | S08–S09; replace source CDF/tail confusion by explicit roles |
| L10 exponential CDF and Table 12 | 9 | S10; complete numerical row remains in #42 fixture `L10-exponential-table` |
| L10 Pearson statistic, interval masses, df, quantile, n>50 / k≥5 guidance | 10–11 | S11–S12; sample-size/bin-count heuristics alone do not ensure adequate expected counts |
| L10 Table 13 midpoint sum, λ=1/x̄, displayed contributions and decision | 11–13 | S13 as an invalid-data diagnostic; no valid fit decision claimed |
| L11 (122), estimator as function of sample | 1 | S01 |
| L11 unbiasedness, efficiency/MSE, consistency definitions | 2 | S02–S03; consistency means convergence in probability |
| L11 (123) | 2 | S02 |
| L11 (124), (125) | 2 | S04 (equivalent algebraic forms) |
| L11 (126), square-root estimators, higher moments | 3 | S05; square-root bias noted. Higher-moment plug-in formulas omitted: source only mentions them qualitatively, without a worked formula/example |
| L11 (127) | 4 | S06 |
| L11 (128), (129), (131), Φ definition, standard error | 4–5 | S07, using equivalent normal-quantile notation |
| L11 (130), (132), variance standard error | 4–5 | S08 |
| L11 (133) t density, (134) χ² density | 6–7 | Full Gamma-density expressions explicitly omitted as technical derivations; S11/S13 retain pivots, distributions and normality conditions |
| L11 (135) central t integral | 8 | S11–S12 via equivalent CDF-quantile t_(1+γ)/2,n−1; central mass γ |
| L11 (136) | 8 | S12 |
| L11 (137), equal χ² tails | 9 | S14 |
| L11 (138) | 10 | S15 |
| L11 (139), Eδ=0, pooled variance derivation | 11–12 | S18 |
| L11 normal tail illustration, two-sided decision / p | 12–13 | S19 |
| L11 (140) | 13 | S20 |
| L12 simple/composite examples, errors, power | 1–2 | S01–S02 |
| L12 left/right/two-sided regions, normal Φ₀ equations | 2–4 | S03–S04; equality conventions for discrete cases require separate size calculation |
| L12 proportion U, worked example | 3–4 | S05–S06 |
| L12 known-σ mean U and observed U | 4–5 | S07 |
| L12 mean (4), (5), three t rejection regions | 5 | S08 |
| L12 variance H₀ (6), variance ratio (6), F rejection regions | 5–6 | S09; preserve orientation; CDF lower/upper tails |
| L12 grouped normal estimates, cell probabilities, Pearson (1), (2) | 6–7 | S10–S11; include support tails and recalibration caveats |
| L12 uniform density, M, σ, moment estimates (3), edge/interior expected counts | 8 | S12; overlap-length formula covers edge and interior cells |
| L12 exponential estimate and expected counts | 9 | S13; correct source n_i p_i to n p_i |
| L12 KS (3), limit law (4), D+/D−, Fn±λ confidence band | 9 | S14; band is clipped to [0,1] and has stated null/model conditions |
| L12 printed λ_n approximation with inconsistent z/λ definition | 9 | Numerical use explicitly omitted; ambiguous source is not a reference oracle. Fully specified continuous-null finite-n kernel is used instead |
| L12 skewness (5), excess kurtosis (6) | 10 | S15; sample shape diagnostics are not a calibrated normality test |

## Worked examples and explicit skips (AC1, AC3)

**Fact.** All 19 L10–L12 groups from #42 are accounted for in the machine-readable coverage block below; it stores their original source inputs/results rather than inventing missing observations. The following additional distinctions matter:

| Source example | Treatment |
|---|---|
| L10 p2 motion ODE S''=a, S(0)=0, S'(0)=V₀ and S=V₀t+at²/2 | Explicitly skipped as a deterministic introductory analogy, outside sampling/fit teaching; no statistical kernel is expected |
| L10 p2 simplex constraints and answer y₁=1,y₂=.5, objective 9 | Explicitly skipped as an optimization analogy; audited value remains linked in #42 |
| L10 p2–3 rainy-day fractions | S01, preserving arithmetic and separating the pooled-day target from common-p homogeneity |
| L10 p9–10 KS and p11–13 Pearson examples | S10/S13 identify invalid data; source accept decisions are not scientific oracles |
| L10 p13 proposed 8-bin rework | Explicitly skipped as an unanswered exercise over incomplete/invalid source frequencies; no unique defensible answer key can be recovered |
| L10 p13 promised interval for λ; p14 generic moments fallback | λ interval is not solved in this lecture and is deferred; qualitative fallback retained in L11 estimator context |
| L11 p5–6 22 observations, approximate intervals | S09–S10, with raw-data variance and both corrected intervals |
| L11 p10 t / χ² intervals | S16: data-derived variant; S17: separately stated x̄=3.0318,s²=.0303 variant. They are not silently mixed |
| L11 p12 ±1.96 tails | S19; .0250 is rounded, not an exact quantile identity |
| L11 p14 two-coin and one-coin examples | S18–S20; preserve printed −.447 / −1.26 as rounding, correct wrong null numerator |
| L11 unspecified second-series / pooled coin tests | Explicitly skipped: the source suggests them without evaluating an answer; do not attribute an invented result to the lecture |
| L12 p1 a=3, λ=2, treatment-method illustration | S01, definitions and context only; no numeric risk answer is supplied |
| L12 p4 n=50,p̂=.12,p₀=.1 right-tail example | S06: U=.471404521, normal critical 2.326347874; separately exact binomial p=.383876992 and size ≈.0245 |
| L12 p4–10 symbolic z/t/F/GOF recipes | S07–S15; the source supplies no further numerical worked dataset or computed answer |

**Fact — correctness pins.** ECDF inconsistency is visible at L10-S06; Pearson df and the stale map reading at L10-S12; L11 sample variance, t interval and χ² quantiles at L11-S09/S16/S17; coin numerator at L11-S20; the Φ/Φ₀ split at L12-S04. The lab's ≤ convention is reported as current behavior, without changing the team's open cross-lecture convention decision. In particular, the original L10 text already subtracts fitted parameters: it is not accurate to claim it universally omits that correction.

## Proposed manuscripts

**Assumption — proposed teaching material.** These are standalone #50 step scripts for content review, not replacements for the current live-figure/story wiring. Source statements and corrections in their notes are facts supported by the source inventory and #42. Read each `notes` field as teacher text, not instructions to an agent.

### L10

```json
{
  "lecture": 10,
  "title": "Выборки и согласие с распределением",
  "status": "draft",
  "scientists": [
    "glivenko",
    "kolmogorov",
    "pearson"
  ],
  "steps": [
    {
      "title": "От части к целому",
      "idea": "Случайная выборка должна представлять нужную генеральную совокупность. Модель ниже предполагает независимые одинаково распределённые наблюдения.",
      "formula": [
        "X_1,\\ldots,X_n\\overset{\\mathrm{iid}}\\sim F"
      ],
      "example": "В лекции: 8/31 дождливых дней в августе, 13/30 в сентябре, 21/61 за оба месяца.",
      "notes": "Неоднородность не делает 21/61 арифметически неверным. Сначала задайте цель: вероятность для случайного дня двух месяцев или одна общая месячная вероятность. Формула (118), с.4; вводный пример, с.2–3."
    },
    {
      "title": "Вариационный ряд",
      "idea": "Упорядочим все наблюдения, сохраняя повторы; отдельно можно выписать различные значения и их кратности.",
      "formula": [
        "x_{(1)}\\le\\cdots\\le x_{(n)},\\qquad \\sum_r m_r=n"
      ],
      "notes": "Формула (119) и таблица 10. Строгое возрастание в записи различных вариант не означает отсутствия повторов в выборке.\nКонтроль для этого seed: n=100; k=10; area=1; mean=0.855931. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "sample",
        "seed": 10010,
        "params": {
          "law": 0,
          "n": 100,
          "bins": 10,
          "digits": 0,
          "view": 0
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Таблица частот",
      "idea": "Каждое наблюдение должно попасть ровно в одну ячейку; последняя ячейка включает правую границу.",
      "formula": [
        "W_r=\\frac{m_r}{n},\\qquad\\sum_r W_r=1"
      ],
      "notes": "Таблица 11, с.5. Хвостовые ячейки критерия согласия должны также покрывать поддержку модели."
    },
    {
      "title": "Гистограмма как плотность",
      "idea": "Высота столбца равна вероятностной массе, делённой на ширину: сравниваем площади, а не высоты.",
      "formula": [
        "H_r=\\frac{W_r}{h_r},\\qquad\\sum_r H_rh_r=1"
      ],
      "notes": "С.6, рис.32. Неравные ширины требуют именно деления на h_r.\nКонтроль для этого seed: n=100; k=10; area=1; mean=0.855931. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "sample",
        "seed": 10010,
        "params": {
          "law": 0,
          "n": 100,
          "bins": 10,
          "digits": 0,
          "view": 0
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Ширина ячейки и размах",
      "idea": "Число интервалов определяет детализацию; это выбор исследователя, а не статистическая теорема.",
      "formula": [
        "R=x_{\\max}-x_{\\min},\\qquad h=\\frac{R}{k}"
      ],
      "example": "Лекция, с.6, печатает k ≤ 5 lg n. Станция при bins=0 выбирает приближение k ≈ 5 lg n; здесь задано bins=10.",
      "notes": "Знак ≤ проверен по изображению страницы; не выдавайте правило приложения за точную цитату лекции."
    },
    {
      "title": "Какая именно эмпирическая функция",
      "idea": "Выбираем согласованное определение: доля наблюдений, не превосходящих x, даёт непрерывную справа лестницу.",
      "formula": [
        "F_n(x)=\\frac1n\\sum_{i=1}^n\\mathbf1\\{x_i\\le x\\}"
      ],
      "example": "Для диагностической выборки (1,1,2): F_n(1)=2/3; при строгом x_i<x значение было бы 0.",
      "notes": "В (120) лекция одновременно пишет P(ξ<x), считает «не превосходящих» и называет функцию непрерывной слева. Это несовместимо на скачках; текущая станция явно использует ≤. Межлекционное соглашение остаётся решением владельца.\nКонтроль для этого seed: distinct=39; mean=0.856; ecdf=$P(\\xi \\le x)$. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "sample",
        "seed": 10010,
        "params": {
          "law": 0,
          "n": 100,
          "bins": 10,
          "digits": 1,
          "view": 1
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Свойства лестницы",
      "idea": "Накопленная частота не убывает, лежит от нуля до единицы и скачет на кратность значения, делённую на n.",
      "formula": [
        "F_n(x_r)=\\sum_{i\\le r}W_i,\\quad\\Delta F_n=\\frac{m_r}{n}"
      ],
      "notes": "(121), с.7: до минимума 0, на максимуме и после него 1 при принятом ≤. Для сгруппированных данных точная лестница внутри интервала без исходных наблюдений неизвестна. Теорема Гливенко при iid: sup_x |F_n(x)−F(x)|→0 почти наверное."
    },
    {
      "title": "Расстояние Колмогорова",
      "idea": "Сравниваем всю эмпирическую функцию с заранее полностью заданной непрерывной F.",
      "formula": [
        "D_n=\\sup_x|F_n(x)-F(x)|=\\max_i\\left\\{\\frac{i}{n}-F(x_{(i)}),F(x_{(i)})-\\frac{i-1}{n}\\right\\}"
      ],
      "notes": "Нужны iid и непрерывная F без параметров, оценённых по этой же выборке. Иначе обычная нулевая калибровка неприменима.\nКонтроль для этого seed: dn=0.079042; ksp=0.155702; ksdecision=do not reject $H_0$; skew=0.196071; kurt=0.074153. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "fit",
        "seed": 10010,
        "params": {
          "law": 0,
          "h0": 0,
          "n": 200,
          "alpha": 0.05,
          "cells": 10,
          "estimate": 0,
          "merge": 1,
          "reps": 0,
          "view": 0
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Критическая область, а не вероятность гипотезы",
      "idea": "Заранее выбираем α и отвергаем H₀, если наблюдаемая статистика слишком велика при H₀.",
      "formula": [
        "K(z)=1+2\\sum_{j=1}^{\\infty}(-1)^j e^{-2j^2z^2}\\ (z>0),\\quad p_{\\rm asym}=1-K(\\sqrt nD_n)"
      ],
      "notes": "С.8: K(0)=0. K — предельная CDF, не верхний хвост. В лекции эти роли смешаны и предложено «принять при α₀>0.2». Не переносим это как универсальное правило. Станция отдельно вычисляет конечновыборочный p; не путайте D_n и √n D_n."
    },
    {
      "title": "Почему печатный пример KS не является выборкой",
      "idea": "Проверяем исходные данные раньше критерия: накопленная частота не может уменьшаться.",
      "formula": [
        "F_n(50)\\le F_n(55)"
      ],
      "example": "Таблица 12: 0.78 при 50 и 0.72 при 55; заявлено n=16, но значения не кратны 1/16. Разность на сетке 0.0879501 при 55 не является проверенным sup по корректной ECDF.",
      "notes": "С.9–10. Лекция печатает D=0.088, z=0.352, 0.999 и вывод о согласии. Их нельзя использовать как валидный тестовый эталон. Для F(t)=1−exp(−0.03t), F(40)=0.6988058: округлённое 1000F равно 699, а не 700."
    },
    {
      "title": "Пирсон: наблюдаемое против ожидаемого",
      "idea": "Берём вероятности интервалов, а не значения CDF в их концах; сумма ожидаемых чисел равна n.",
      "formula": [
        "X^2=\\sum_{i=1}^{s}\\frac{(m_i-np_i)^2}{np_i},\\qquad p_i=F(b_i)-F(a_i)"
      ],
      "notes": "С.10–11. До применения χ²-приближения проверьте полноту ячеек и ожидаемые числа; объединяйте редкие ячейки осмысленно.\nКонтроль для этого seed: chi2=6.67856; df=6; chip=0.351599; small=0. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "fit",
        "seed": 10010,
        "params": {
          "law": 0,
          "h0": 0,
          "n": 200,
          "alpha": 0.05,
          "cells": 10,
          "estimate": 0,
          "merge": 1,
          "reps": 0,
          "view": 1
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Степени свободы",
      "idea": "После объединения ячеек вычитаем ограничение суммы и число оценённых параметров.",
      "formula": [
        "\\nu=s-1-r"
      ],
      "example": "Для 16 ячеек и одного оценённого параметра ν=14; χ²₀.₉₅(14)=23.6847913, печатные 23.7 — округление.",
      "notes": "Лекция уже вычитает параметры и получает 14. Старый correctness pin карты неточен: проблема также в смешении n (объём) и числа ячеек. В пресете cells=10 после объединения ν=6; нельзя подставлять исходные 10 автоматически."
    },
    {
      "title": "Печатная таблица Пирсона: сначала контроль массы",
      "idea": "Недостоверная таблица не становится корректной после красивого p-value.",
      "formula": [
        "\\sum_iW_i=0.91\\ne1"
      ],
      "example": "С.11–13: заявлено n=16. Печатные веса не дают целых m_i=16W_i; сумма произведений середин на веса 23.285 не является средним полной выборки.",
      "notes": "Лекция печатает 0.0829 и 1.326. Сумма именно напечатанных вкладов 0.06321; 16×0.06321=1.01136, а 16×0.0829=1.3264. Пропущены хвост и столбец, ожидаемые числа слишком малы. Не нормируем таблицу молча и не выдаём ни одно из этих чисел за валидный χ²-тест."
    },
    {
      "title": "Проверьте себя",
      "idea": "Ответьте до открытия заметок.",
      "example": "1. Площадь или высота гистограммы равна 1?\n2. Чему F_n(1) для (1,1,2) при ≤?\n3. Сколько df при 8 полных ячейках и двух оценённых параметрах?",
      "notes": "Ответы: 1. Суммарная площадь. 2. 2/3. 3. 8−1−2=5; это ещё не гарантирует достаточных ожидаемых чисел."
    }
  ]
}
```

### L11

```json
{
  "lecture": 11,
  "title": "Оценки, доверительные интервалы и однородность",
  "status": "draft",
  "scientists": [
    "gosset"
  ],
  "steps": [
    {
      "title": "Оценка — случайная функция данных",
      "idea": "До опыта оценка случайна; после наблюдения получаем её численное значение.",
      "formula": [
        "\\widehat a=g(X_1,\\ldots,X_n)"
      ],
      "notes": "(122), с.1. Работаем при оговорённой модели iid с нужными конечными моментами."
    },
    {
      "title": "Выборочное среднее",
      "idea": "Среднее выборки несмещённо оценивает среднее совокупности при конечном математическом ожидании.",
      "formula": [
        "\\bar X=\\frac1n\\sum_iX_i,\\qquad E\\bar X=a"
      ],
      "notes": "(123), с.2."
    },
    {
      "title": "Качество оценки",
      "idea": "Несмещённость, состоятельность и эффективность отвечают на разные вопросы.",
      "formula": [
        "\\operatorname{MSE}(\\widehat a)=\\operatorname{Var}(\\widehat a)+(E\\widehat a-a)^2"
      ],
      "notes": "С.2: состоятельность означает сходимость по вероятности; сравнение эффективности требует заданной модели и класса оценок. Несмещённая оценка не обязана иметь минимальный MSE."
    },
    {
      "title": "Дисперсия с делителем n",
      "idea": "Это центральный эмпирический момент второго порядка, но его математическое ожидание меньше σ².",
      "formula": [
        "v_n=\\frac1n\\sum_i(X_i-\\bar X)^2=\\frac1n\\sum_iX_i^2-\\bar X^2"
      ],
      "notes": "(124)–(125), с.2. E v_n=(n−1)σ²/n."
    },
    {
      "title": "Поправка Бесселя",
      "idea": "Делитель n−1 устраняет смещение дисперсии; он не делает её квадратный корень несмещённым.",
      "formula": [
        "s^2=\\frac{n}{n-1}v_n,\\qquad Es^2=\\sigma^2"
      ],
      "notes": "(126), с.3. Сравните bias и MSE в конкретном прогоне.\nКонтроль для этого seed: bias-n=-0.193544; bias-n1=0.00807; mse-n=0.348641; mse-n1=0.486286. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "estimation",
        "seed": 11011,
        "params": {
          "n": 5,
          "sigma": 1,
          "law": 0,
          "R": 500,
          "view": 0
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Что покрывает доверительный интервал",
      "idea": "Повторяем процедуру над новыми выборками; доля интервалов, содержащих фиксированный параметр, равна заявленному покрытию при выполнении условий.",
      "formula": [
        "P_a\\{\\widehat a-\\varepsilon_\\gamma<a<\\widehat a+\\varepsilon_\\gamma\\}=\\gamma"
      ],
      "notes": "(127), с.4. После наблюдения не приписываем фиксированному параметру частотную вероятность γ."
    },
    {
      "title": "Приближённый интервал среднего",
      "idea": "При нормальном приближении стандартная ошибка среднего оценивается как s/√n.",
      "formula": [
        "\\bar x\\pm z_{(1+\\gamma)/2}\\frac{s}{\\sqrt n}"
      ],
      "notes": "(128),(129),(131), с.4–5. Φ здесь CDF от −∞. Символ t_γ в этой части лекции обозначает нормальный квантиль, а не Student t. Условие n>20 из лекции — эвристика, не универсальная гарантия."
    },
    {
      "title": "Приближённый интервал дисперсии",
      "idea": "Оценка стандартной ошибки дисперсии зависит от четвёртого момента; приведённое нормальное приближение привязано к нормальной модели.",
      "formula": [
        "s^2\\pm z_{(1+\\gamma)/2}\\,s^2\\sqrt{\\frac{2}{n-1}}"
      ],
      "notes": "(130),(132), с.4–5. Не обещаем правильного покрытия для произвольной асимметричной генеральной совокупности."
    },
    {
      "title": "Пересчитать 22 измерения",
      "idea": "Данные важнее напечатанного промежуточного значения.",
      "formula": [
        "\\bar x=\\frac{66.7}{22},\\qquad s^2=\\frac{202.81-66.7^2/22}{21}"
      ],
      "example": "С.5: n=22, сумма 66.7, сумма квадратов 202.81; x̄=3.03181818, v_n=0.026714876, s²=0.027987013.",
      "notes": "Лекция печатает s²=0.0303; это не дисперсия перечисленных 22 значений."
    },
    {
      "title": "Приближённые интервалы по исходным данным",
      "idea": "Подставляем пересчитанную дисперсию в оба приближения при γ=0.95.",
      "formula": [
        "I_M=(2.961912,3.101724),\\qquad I_D=(0.011059,0.044915)"
      ],
      "example": "Лекция, с.6: (2.9593,3.1043) и (0.0119,0.0487).",
      "notes": "Не заменяйте результаты сырых данных результатами из ошибочной сводки.\nКонтроль для этого seed: coverage-t-mean=0.975; l11-s2=0.027987; l11-t=$2.9576 < M < 3.1060$; l11-approx=$2.9619 < M < 3.1017$; $0.0111 < D < 0.0449$. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "confidence",
        "seed": 11011,
        "params": {
          "n": 22,
          "gamma": 0.95,
          "target": 0,
          "law": 0,
          "R": 200,
          "view": 1
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Откуда Student t",
      "idea": "Для нормальной выборки стандартизованное среднее с оценённой дисперсией имеет точное t-распределение.",
      "formula": [
        "T=\\frac{(\\bar X-a)\\sqrt n}{s}\\sim t_{n-1}"
      ],
      "notes": "(133),(135), с.6–8: плотность t и её центральный интеграл задают квантиль t_(1+γ)/2,n−1. Полная Gamma-запись плотности пропущена в сценарии как технический вывод, но не её смысл и условия."
    },
    {
      "title": "Точный интервал среднего при нормальности",
      "idea": "Квантиль Student учитывает неопределённость оценки дисперсии.",
      "formula": [
        "\\bar x\\pm t_{(1+\\gamma)/2,n-1}\\frac{s}{\\sqrt n}"
      ],
      "notes": "(136), с.8. Делим s на √n; n−1 находится в df, а не вместо n в стандартной ошибке."
    },
    {
      "title": "Почему интервал дисперсии асимметричен",
      "idea": "Для нормальной выборки сумма квадратов имеет χ²-распределение.",
      "formula": [
        "Q=\\frac{(n-1)s^2}{\\sigma^2}\\sim\\chi^2_{n-1}"
      ],
      "notes": "(134), с.7: Gamma-плотность χ² пропущена как технический вывод; поддержка Q≥0 и асимметрия сохраняются."
    },
    {
      "title": "Два хвоста χ²",
      "idea": "Здесь q_p означает CDF-квантиль: P(Q≤q_p)=p. Не смешиваем его с верхнехвостовыми индексами таблицы лекции.",
      "formula": [
        "P\\{q_{\\alpha/2}<Q<q_{1-\\alpha/2}\\}=1-\\alpha"
      ],
      "notes": "(137), с.9. У лекции таблица названа через правый хвост; наш индекс всюду через CDF."
    },
    {
      "title": "Точный интервал дисперсии",
      "idea": "При обращении неравенств большие квантили оказываются в знаменателе нижней границы.",
      "formula": [
        "\\left(\\frac{(n-1)s^2}{q_{1-\\alpha/2}},\\frac{(n-1)s^2}{q_{\\alpha/2}}\\right)"
      ],
      "notes": "(138), с.10. Точность зависит от нормальности, а не только от n.\nКонтроль для этого seed: coverage-chi2-variance=0.96; l11-chi2=$0.0166 < D < 0.0572$. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "confidence",
        "seed": 11011,
        "params": {
          "n": 22,
          "gamma": 0.95,
          "target": 1,
          "law": 0,
          "R": 200,
          "view": 1
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Исправить оба точных интервала",
      "idea": "По исходным 22 значениям вычисляем квантили заново.",
      "formula": [
        "t_{0.975,21}=2.079613845,\\quad q_{0.025}=10.28289778,\\quad q_{0.975}=35.47887591"
      ],
      "example": "Получаем I_M=(2.957645,3.105992), I_D=(0.016566,0.057156). Лекция печатает (2.9528,3.1108), (0.017,0.064) и χ²=9.9,37.6.",
      "notes": "Табличная ошибка и ошибочная дисперсия — разные причины расхождения."
    },
    {
      "title": "Отдельная сводка — отдельная задача",
      "idea": "Если на с.10 принять x̄=3.0318 и s²=0.0303 именно как новые входные данные, ответ всё равно отличается от печатного.",
      "formula": [
        "I_M=(2.954622,3.108978),\\qquad I_D=(0.017935,0.061879)"
      ],
      "notes": "Не подменяем эту сводку сырыми данными с.5. В напечатанной подстановке Student стоит √(0.0303/21); необходимо √(0.0303/22)."
    },
    {
      "title": "Однородность двух серий",
      "idea": "При H₀ обе независимые серии Бернулли имеют одну вероятность; оцениваем её объединённой частотой.",
      "formula": [
        "Z=\\frac{m_1/n_1-m_2/n_2}{\\sqrt{\\widehat p(1-\\widehat p)(1/n_1+1/n_2)}},\\quad\\widehat p=\\frac{m_1+m_2}{n_1+n_2}"
      ],
      "example": "С.14: для двух серий по 1000 с 480 и 490 успехами p̂=0.485, Z=−0.447414978.",
      "notes": "(139), с.11–12. В выводе Eδ=0, Varδ=p(1−p)(1/n₁+1/n₂); замена p на p̂ даёт приближение, требующее достаточных ожидаемых чисел. Не отождествляйте случайный z-first с фиксированным примером l11-z.\nКонтроль для этого seed: z-first=-0.672072; l11-z=-0.447415; l11-z140=-1.264911. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "homogeneity",
        "seed": 11011,
        "params": {
          "n1": 1000,
          "p1": 0.48,
          "n2": 1000,
          "p2": 0.49,
          "alpha": 0.05,
          "R": 200
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Двустороннее решение",
      "idea": "Два хвоста имеют суммарную вероятность α; неотвержение не доказывает равенство вероятностей.",
      "formula": [
        "p=2\\Phi(-|Z|),\\qquad |Z|>z_{1-\\alpha/2}\\Rightarrow\\text{reject }H_0"
      ],
      "example": "С.12–13: Φ(−1.96)=0.024997895≈0.0250.",
      "notes": "Для примера предыдущего шага при α=.05 H₀ не отвергается."
    },
    {
      "title": "Одна монета против p₀",
      "idea": "Проверка однородности и проверка симметричности монеты — разные нулевые гипотезы.",
      "formula": [
        "Z=\\frac{m/n-p_0}{\\sqrt{p_0(1-p_0)/n}}"
      ],
      "example": "При m=480,n=1000,p₀=0.5 получаем −1.264911064; H₀ не отвергается при α=0.05.",
      "notes": "(140), с.13–14. Лекция печатает числитель 0.480−0.490, но её −1.26 соответствует 0.480−0.5. Печатный числитель дал бы −0.632455532."
    },
    {
      "title": "Проверьте себя",
      "idea": "Сформулируйте условия прежде вычислений.",
      "example": "1. Можно ли заменить √22 на √21 в Student-интервале при n=22?\n2. Какой χ²-квантиль делит нижнюю границу?\n3. Несмещённое ли s=√s², если s² несмещённо?",
      "notes": "Ответы: 1. Нет; 21 — число df. 2. Большой CDF-квантиль q₀.₉₇₅ при γ=.95. 3. Обычно нет: нелинейное преобразование не сохраняет несмещённость."
    }
  ]
}
```

### L12

```json
{
  "lecture": 12,
  "title": "Проверка гипотез, ошибки и согласие",
  "status": "draft",
  "scientists": [
    "fisher",
    "snedecor",
    "pearson",
    "kolmogorov"
  ],
  "steps": [
    {
      "title": "Нулевая и альтернативная гипотезы",
      "idea": "Направление альтернативы выбирают по научному вопросу до просмотра статистики.",
      "formula": [
        "H_0:a=3,\\qquad H_1:a\\ne3\\ \\text{or }a>3\\ \\text{or }a<3"
      ],
      "example": "С.1: H₀:λ=2 — простая гипотеза при заданном семействе; λ>2 — составная.",
      "notes": "Медицинский пример лекции — качественная иллюстрация цены ошибок, а не универсальное правило, какая ошибка опаснее."
    },
    {
      "title": "Два вида ошибок",
      "idea": "Фиксируем α под H₀ и изучаем мощность при конкретной альтернативе.",
      "formula": [
        "\\alpha=P(\\text{reject }H_0\\mid H_0),\\quad\\beta(\\theta)=P(\\text{do not reject }H_0\\mid\\theta),\\quad\\pi(\\theta)=1-\\beta(\\theta)"
      ],
      "notes": "С.1–2. Неотвержение не означает, что H₀ верна с вероятностью 1−α."
    },
    {
      "title": "Критическая область",
      "idea": "Для двустороннего симметричного теста делим уровень между хвостами; для одностороннего берём один хвост.",
      "formula": [
        "\\mathcal K_+=\\{Z>z_{1-\\alpha}\\},\\quad\\mathcal K_-=\\{Z<z_\\alpha\\},\\quad\\mathcal K_2=\\{|Z|>z_{1-\\alpha/2}\\}"
      ],
      "notes": "С.2–4: z_p здесь CDF-квантиль. Для дискретной статистики отдельно определяют включение границы и фактический размер теста."
    },
    {
      "title": "Не перепутать две Φ",
      "idea": "В этой лекции Φ₀ отсчитывает площадь от нуля, а CDF Φ — от минус бесконечности.",
      "formula": [
        "\\Phi_0(x)=\\frac1{\\sqrt{2\\pi}}\\int_0^xe^{-t^2/2}\\,dt=\\Phi(x)-\\tfrac12"
      ],
      "example": "При x=0: Φ₀(0)=0 и Φ(0)=0.5. Для правого α=.01: Φ₀(z₀.₉₉)=.49.",
      "notes": "С.3: для двух сторон Φ₀(z₁₋α/₂)=(1−α)/2; для правого хвоста Φ₀(z₁₋α)=(1−2α)/2. Не используем erf как ту же функцию."
    },
    {
      "title": "Доля успехов: нормальное приближение",
      "idea": "Под нулевой гипотезой стандартизуем частоту с дисперсией, вычисленной при p₀.",
      "formula": [
        "U=\\frac{(m/n-p_0)\\sqrt n}{\\sqrt{p_0(1-p_0)}}\\ \\dot\\sim\\ N(0,1)"
      ],
      "notes": "С.3. При малых np₀ или n(1−p₀) приближение может нарушать номинальный уровень. Отдельные kernel-подстанции proportion/variances не зарегистрированы в текущем каталоге: не создаём неработающие experiment-ссылки."
    },
    {
      "title": "Печатный пример с n=50",
      "idea": "Вычисляем наблюдаемую статистику и критическую точку, различая приближённый тест и точную биномиальную модель.",
      "formula": [
        "U=\\frac{(.12-.1)\\sqrt{50}}{\\sqrt{.1\\cdot.9}}=0.471404521<z_{.99}=2.326347874"
      ],
      "example": "С.4: 6 успехов из 50; α=.01, H₁:p>.1. Лекция округляет U=.471 и критическую точку 2.33. H₀ не отвергается.",
      "notes": "Точный верхнехвостовой p при m=6 равен 0.383876992. Нормальная критическая область здесь m≥10 имеет точный размер около .0245, а не .01. Эти три величины нельзя смешивать."
    },
    {
      "title": "Среднее с известной σ",
      "idea": "Для нормальной выборки с известной дисперсией нормальная калибровка точная.",
      "formula": [
        "U=\\frac{(\\bar X-a_0)\\sqrt n}{\\sigma}\\sim N(0,1)"
      ],
      "notes": "С.4–5. Показанные type1 и power — частоты из R=200, не аналитические вероятности.\nКонтроль для этого seed: statistic=2.4663; decision=reject $H_0$; type1=0.045; power=0.66. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "testing",
        "seed": 12012,
        "params": {
          "sigmaKnown": 1,
          "a0": 0,
          "mu": 0.5,
          "sigma": 1,
          "n": 16,
          "alpha": 0.05,
          "tail": 1,
          "R": 200,
          "view": 0,
          "truth": 1
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Среднее с неизвестной σ",
      "idea": "При нормальности используем исправленное s и Student с n−1 df; хвост задаёт альтернатива.",
      "formula": [
        "T=\\frac{(\\bar X-a_0)\\sqrt n}{s}\\sim t_{n-1}"
      ],
      "notes": "(4),(5), с.5. Для правого хвоста t₁₋α, для левого t_α, для двух сторон ±t₁₋α/₂.\nКонтроль для этого seed: statistic=2.478485; decision=reject $H_0$; type1=0.06; power=0.46. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "testing",
        "seed": 12012,
        "params": {
          "sigmaKnown": 0,
          "a0": 0,
          "mu": 0.5,
          "sigma": 1,
          "n": 16,
          "alpha": 0.05,
          "tail": 0,
          "R": 200,
          "view": 0,
          "truth": 1
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Сравнение двух дисперсий",
      "idea": "Для независимых нормальных выборок сохраняем порядок X и Y в статистике и в степенях свободы.",
      "formula": [
        "F=\\frac{s_X^2}{s_Y^2}\\sim F_{n_X-1,n_Y-1}\\quad(H_0:\\sigma_X^2=\\sigma_Y^2)"
      ],
      "notes": "Оба (6), с.5–6. Лекция предлагает большую выборочную дисперсию делить на меньшую даже для H₁:σ²_X>σ²_Y. Это теряет направление; односторонний тест должен использовать X/Y. Для двух сторон отвергаем ниже q_α/₂ или выше q₁₋α/₂, с CDF-квантилями F. Подстанция variances есть в kernel, но нет в каталоге — эксперимент не обещаем."
    },
    {
      "title": "Пирсон и число оценённых параметров",
      "idea": "Каждая полная ячейка имеет ожидаемое число npᵢ; сумма ожидаемых чисел должна быть n.",
      "formula": [
        "X^2=\\sum_{i=1}^{s}\\frac{(m_i-np_i)^2}{np_i},\\qquad\\nu=s-1-r"
      ],
      "notes": "(1),(2), с.7: правый хвост χ². После объединения пересчитываем s. Оценивание параметров и выбор ячеек требуют соответствующей калибровки; одного вычитания r не всегда достаточно.\nКонтроль для этого seed: chi2=6.67856; df=6; chip=0.351599; small=0. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "fit",
        "seed": 10010,
        "params": {
          "law": 0,
          "h0": 0,
          "n": 200,
          "alpha": 0.05,
          "cells": 10,
          "estimate": 0,
          "merge": 1,
          "reps": 0,
          "view": 1
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Подгонка нормального закона",
      "idea": "В лекции параметры оцениваются по серединам групп, а вероятности — разностями CDF на границах.",
      "formula": [
        "\\widehat a=\\sum_i x_i^*W_i,\\quad\\widehat\\sigma^2=\\sum_i(x_i^*-\\widehat a)^2W_i,\\quad p_i=\\Phi\\!\\left(\\frac{b_i-\\widehat a}{\\widehat\\sigma}\\right)-\\Phi\\!\\left(\\frac{a_i-\\widehat a}{\\widehat\\sigma}\\right)"
      ],
      "notes": "С.6–7: при двух оценённых параметрах ν=s−3. Добавьте крайние хвостовые ячейки; пределы от минимума до максимума сами по себе не покрывают нормальную модель. Пресет предыдущего шага проверяет полностью заданную F, а не выдаёт эту подгонку за откалиброванный тест."
    },
    {
      "title": "Подгонка равномерного закона",
      "idea": "Метод моментов связывает границы с оценками среднего и стандартного отклонения.",
      "formula": [
        "a^*=\\bar x_B-\\sqrt3\\,\\sigma_B,\\quad b^*=\\bar x_B+\\sqrt3\\,\\sigma_B,\\quad p_i=\\frac{|[l_i,r_i]\\cap[a^*,b^*]|}{b^*-a^*}"
      ],
      "notes": "(3), с.8. Это обобщает крайние и внутренние интервалы лекции. Для U(a,b): f=1/(b−a), M=(a+b)/2, σ=(b−a)/(2√3). Два оценённых параметра, ν=s−3; групповые оценки и случайные границы не дают автоматической χ²-калибровки."
    },
    {
      "title": "Подгонка экспоненциального закона",
      "idea": "Вероятность ячейки вычисляется через разность экспонент, с учётом поддержки и хвоста.",
      "formula": [
        "\\widehat\\lambda=\\frac1{\\bar x_B},\\quad p_i=e^{-\\widehat\\lambda l_i}-e^{-\\widehat\\lambda r_i},\\quad m_i'=np_i"
      ],
      "notes": "С.9 печатает n_i′=n_i p_i. Верно общее n, а не наблюдаемое число в этой ячейке. Для одной оценённой λ: ν=s−2. Ячейка, уходящая к +∞, необходима для полной вероятности."
    },
    {
      "title": "Колмогоров: максимум с двух сторон скачка",
      "idea": "Для упорядоченной выборки проверяем оба края каждого скачка.",
      "formula": [
        "D_n^+=\\max_i\\left(\\frac in-F(x_{(i)})\\right),\\quad D_n^-=\\max_i\\left(F(x_{(i)})-\\frac{i-1}{n}\\right),\\quad D_n=\\max(D_n^+,D_n^-)"
      ],
      "notes": "Повторные (3),(4), с.9: предельная CDF K(λ) та же, что в L10; √nD_n сравниваем с квантилем K, либо D_n с конечновыборочным порогом. F непрерывна и полностью задана. Напечатанная аппроксимация λ_n смешивает z и λ; её численное применение пропущено до однозначного определения, используем конечновыборочную реализацию.\nКонтроль для этого seed: dn=0.079042; ksp=0.155702; ksdecision=do not reject $H_0$; skew=0.196071; kurt=0.074153. Это конкретный воспроизводимый прогон, а не обещание для другого seed. Полоса: [max(0,F_n(x)−λ),min(1,F_n(x)+λ)] при соответствующем модельном пороге λ.",
      "experiment": {
        "station": "fit",
        "seed": 10010,
        "params": {
          "law": 0,
          "h0": 0,
          "n": 200,
          "alpha": 0.05,
          "cells": 10,
          "estimate": 0,
          "merge": 1,
          "reps": 0,
          "view": 0
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Моменты как диагностика формы",
      "idea": "Малые асимметрия и эксцесс совместимы с нормальностью, но не доказывают её.",
      "formula": [
        "m_r=\\frac1n\\sum_i(x_i-\\bar x)^r,\\quad a_s=\\frac{m_3}{\\sigma_B^3},\\quad e_k=\\frac{m_4}{\\sigma_B^4}-3"
      ],
      "notes": "(5),(6), с.10. Для нормального закона теоретические значения 0 и 0; в конечной выборке они случайны. При σ_B=0 показатели не определены. В fit доступны readouts skew и kurt.\nКонтроль для этого seed: dn=0.079042; ksp=0.155702; ksdecision=do not reject $H_0$; skew=0.196071; kurt=0.074153. Это конкретный воспроизводимый прогон, а не обещание для другого seed.",
      "experiment": {
        "station": "fit",
        "seed": 10010,
        "params": {
          "law": 0,
          "h0": 0,
          "n": 200,
          "alpha": 0.05,
          "cells": 10,
          "estimate": 0,
          "merge": 1,
          "reps": 0,
          "view": 0
        },
        "label": "Открыть эксперимент"
      }
    },
    {
      "title": "Проверьте себя",
      "idea": "Проверьте направление, условия и смысл ответа.",
      "example": "1. Почему Φ₀(0) не равно Φ(0)?\n2. Что не так с max(s²_X,s²_Y)/min(s²_X,s²_Y) для правосторонней H₁:σ²_X>σ²_Y?\n3. Означает ли неотвержение H₀ вероятность 0.99 её истинности?",
      "notes": "Ответы: 1. Разные нижние пределы интеграла; разность 0.5. 2. Теряется знак направления, возможное большое s²_Y тоже ведёт к отвержению. 3. Нет; α — характеристика процедуры при H₀."
    }
  ]
}
```

## Preset evidence and followable links (AC2)

**Fact.** Ten distinct presets below were executed against the real kernels. Every declared numeric value is within its station's min/max/step grid; no alias/default clamp is relied on. The same input/seed reproduces the selected readouts. Teacher notes include rounded expected results; the evidence keeps full numeric precision. Coverage/power outputs are finite-R observations, not a claim of exact nominal error or independent proof of the kernel's mathematics. #42 is the independent source-example oracle.

**Fact.** Only catalog stations `sample`, `fit`, `estimation`, `confidence`, `homogeneity` and `testing` are linked. The hypothesis kernel exports `proportion`, `mean`, `variances` internally, but these are not catalog routes; L12 proportion/F steps therefore have no experiment link. The two source coin examples are fixed `l11-z` / `l11-z140` readouts, not the random `z-first` run. These distinctions are essential for a teacher to state the right expected result.

| Preset | Follow in a local app running on port 4175 |
|---|---|
| `sample-hist` | [Open sample](http://127.0.0.1:4175/#station/sample?seed=10010&law=0&n=100&bins=10&digits=0&view=0) |
| `sample-ecdf` | [Open sample](http://127.0.0.1:4175/#station/sample?seed=10010&law=0&n=100&bins=10&digits=1&view=1) |
| `fit-ks` | [Open fit](http://127.0.0.1:4175/#station/fit?seed=10010&law=0&h0=0&n=200&alpha=0.05&cells=10&estimate=0&merge=1&reps=0&view=0) |
| `fit-pearson` | [Open fit](http://127.0.0.1:4175/#station/fit?seed=10010&law=0&h0=0&n=200&alpha=0.05&cells=10&estimate=0&merge=1&reps=0&view=1) |
| `estimation` | [Open estimation](http://127.0.0.1:4175/#station/estimation?seed=11011&n=5&sigma=1&law=0&R=500&view=0) |
| `confidence-mean` | [Open confidence](http://127.0.0.1:4175/#station/confidence?seed=11011&n=22&gamma=0.95&target=0&law=0&R=200&view=1) |
| `confidence-variance` | [Open confidence](http://127.0.0.1:4175/#station/confidence?seed=11011&n=22&gamma=0.95&target=1&law=0&R=200&view=1) |
| `homogeneity` | [Open homogeneity](http://127.0.0.1:4175/#station/homogeneity?seed=11011&n1=1000&p1=0.48&n2=1000&p2=0.49&alpha=0.05&R=200) |
| `testing-z` | [Open testing](http://127.0.0.1:4175/#station/testing?seed=12012&sigmaKnown=1&a0=0&mu=0.5&sigma=1&n=16&alpha=0.05&tail=1&R=200&view=0&truth=1) |
| `testing-t` | [Open testing](http://127.0.0.1:4175/#station/testing?seed=12012&sigmaKnown=0&a0=0&mu=0.5&sigma=1&n=16&alpha=0.05&tail=0&R=200&view=0&truth=1) |

```json
{
  "presets": [
    {
      "id": "sample-hist",
      "station": "sample",
      "kernel": "lecture-sampling-goodness-of-fit",
      "seed": 10010,
      "params": {
        "law": 0,
        "n": 100,
        "bins": 10,
        "digits": 0,
        "view": 0
      },
      "expected": [
        {
          "key": "n",
          "value": 100
        },
        {
          "key": "k",
          "value": 10
        },
        {
          "key": "area",
          "value": 1.0000000000000002
        },
        {
          "key": "mean",
          "value": 0.8559306621626865
        }
      ]
    },
    {
      "id": "sample-ecdf",
      "station": "sample",
      "kernel": "lecture-sampling-goodness-of-fit",
      "seed": 10010,
      "params": {
        "law": 0,
        "n": 100,
        "bins": 10,
        "digits": 1,
        "view": 1
      },
      "expected": [
        {
          "key": "distinct",
          "value": 39
        },
        {
          "key": "mean",
          "value": 0.856
        },
        {
          "key": "ecdf",
          "value": "$P(\\xi \\le x)$"
        }
      ]
    },
    {
      "id": "fit-ks",
      "station": "fit",
      "kernel": "lecture-sampling-goodness-of-fit",
      "seed": 10010,
      "params": {
        "law": 0,
        "h0": 0,
        "n": 200,
        "alpha": 0.05,
        "cells": 10,
        "estimate": 0,
        "merge": 1,
        "reps": 0,
        "view": 0
      },
      "expected": [
        {
          "key": "dn",
          "value": 0.0790417561987879
        },
        {
          "key": "ksp",
          "value": 0.15570239465733537
        },
        {
          "key": "ksdecision",
          "value": "do not reject $H_0$"
        },
        {
          "key": "skew",
          "value": 0.1960706759624422
        },
        {
          "key": "kurt",
          "value": 0.0741528926720707
        }
      ]
    },
    {
      "id": "fit-pearson",
      "station": "fit",
      "kernel": "lecture-sampling-goodness-of-fit",
      "seed": 10010,
      "params": {
        "law": 0,
        "h0": 0,
        "n": 200,
        "alpha": 0.05,
        "cells": 10,
        "estimate": 0,
        "merge": 1,
        "reps": 0,
        "view": 1
      },
      "expected": [
        {
          "key": "chi2",
          "value": 6.678560316841164
        },
        {
          "key": "df",
          "value": 6
        },
        {
          "key": "chip",
          "value": 0.35159896391252266
        },
        {
          "key": "small",
          "value": 0
        }
      ]
    },
    {
      "id": "estimation",
      "station": "estimation",
      "kernel": "lecture-estimation-intervals",
      "seed": 11011,
      "params": {
        "n": 5,
        "sigma": 1,
        "law": 0,
        "R": 500,
        "view": 0
      },
      "expected": [
        {
          "key": "bias-n",
          "value": -0.1935439585527794
        },
        {
          "key": "bias-n1",
          "value": 0.00807005180902487
        },
        {
          "key": "mse-n",
          "value": 0.3486407403751518
        },
        {
          "key": "mse-n1",
          "value": 0.48628618274068675
        }
      ]
    },
    {
      "id": "confidence-mean",
      "station": "confidence",
      "kernel": "lecture-estimation-intervals",
      "seed": 11011,
      "params": {
        "n": 22,
        "gamma": 0.95,
        "target": 0,
        "law": 0,
        "R": 200,
        "view": 1
      },
      "expected": [
        {
          "key": "coverage-t-mean",
          "value": 0.975
        },
        {
          "key": "l11-s2",
          "value": 0.027987012987012998
        },
        {
          "key": "l11-t",
          "value": "$2.9576 < M < 3.1060$"
        },
        {
          "key": "l11-approx",
          "value": "$2.9619 < M < 3.1017$; $0.0111 < D < 0.0449$"
        }
      ]
    },
    {
      "id": "confidence-variance",
      "station": "confidence",
      "kernel": "lecture-estimation-intervals",
      "seed": 11011,
      "params": {
        "n": 22,
        "gamma": 0.95,
        "target": 1,
        "law": 0,
        "R": 200,
        "view": 1
      },
      "expected": [
        {
          "key": "coverage-chi2-variance",
          "value": 0.96
        },
        {
          "key": "l11-chi2",
          "value": "$0.0166 < D < 0.0572$"
        }
      ]
    },
    {
      "id": "homogeneity",
      "station": "homogeneity",
      "kernel": "lecture-estimation-intervals",
      "seed": 11011,
      "params": {
        "n1": 1000,
        "p1": 0.48,
        "n2": 1000,
        "p2": 0.49,
        "alpha": 0.05,
        "R": 200
      },
      "expected": [
        {
          "key": "z-first",
          "value": -0.6720719484543352
        },
        {
          "key": "l11-z",
          "value": -0.4474149775610241
        },
        {
          "key": "l11-z140",
          "value": -1.2649110640673529
        }
      ]
    },
    {
      "id": "testing-z",
      "station": "testing",
      "kernel": "lecture-hypothesis-tests",
      "seed": 12012,
      "params": {
        "sigmaKnown": 1,
        "a0": 0,
        "mu": 0.5,
        "sigma": 1,
        "n": 16,
        "alpha": 0.05,
        "tail": 1,
        "R": 200,
        "view": 0,
        "truth": 1
      },
      "expected": [
        {
          "key": "statistic",
          "value": 2.466299990589662
        },
        {
          "key": "decision",
          "value": "reject $H_0$"
        },
        {
          "key": "type1",
          "value": 0.045
        },
        {
          "key": "power",
          "value": 0.66
        }
      ]
    },
    {
      "id": "testing-t",
      "station": "testing",
      "kernel": "lecture-hypothesis-tests",
      "seed": 12012,
      "params": {
        "sigmaKnown": 0,
        "a0": 0,
        "mu": 0.5,
        "sigma": 1,
        "n": 16,
        "alpha": 0.05,
        "tail": 0,
        "R": 200,
        "view": 0,
        "truth": 1
      },
      "expected": [
        {
          "key": "statistic",
          "value": 2.4784848009783613
        },
        {
          "key": "decision",
          "value": "reject $H_0$"
        },
        {
          "key": "type1",
          "value": 0.06
        },
        {
          "key": "power",
          "value": 0.46
        }
      ]
    }
  ],
  "auditCoverage": [
    {
      "id": "L10-linear-program",
      "skipReason": "Introductory deterministic optimization analogy; audited separately in #42, outside sampling/GOF station scope."
    },
    {
      "id": "L10-rain-ratios",
      "step": [
        10,
        1
      ]
    },
    {
      "id": "L10-ecdf-jumps",
      "step": [
        10,
        6
      ]
    },
    {
      "id": "L10-exponential-table",
      "step": [
        10,
        10
      ]
    },
    {
      "id": "L10-kolmogorov-data",
      "step": [
        10,
        10
      ]
    },
    {
      "id": "L10-pearson-data",
      "step": [
        10,
        13
      ]
    },
    {
      "id": "L10-pearson-df",
      "step": [
        10,
        12
      ]
    },
    {
      "id": "L11-sample22",
      "step": [
        11,
        9
      ]
    },
    {
      "id": "L11-approximate-mean",
      "step": [
        11,
        10
      ]
    },
    {
      "id": "L11-approximate-variance",
      "step": [
        11,
        10
      ]
    },
    {
      "id": "L11-student-data",
      "step": [
        11,
        16
      ]
    },
    {
      "id": "L11-chi-data",
      "step": [
        11,
        16
      ]
    },
    {
      "id": "L11-student-given",
      "step": [
        11,
        17
      ]
    },
    {
      "id": "L11-chi-given",
      "step": [
        11,
        17
      ]
    },
    {
      "id": "L11-normal-tail-196",
      "step": [
        11,
        19
      ]
    },
    {
      "id": "L11-homogeneity",
      "step": [
        11,
        18
      ]
    },
    {
      "id": "L11-coin-null",
      "step": [
        11,
        20
      ]
    },
    {
      "id": "L12-proportion-test",
      "step": [
        12,
        6
      ]
    },
    {
      "id": "L12-phi-origins",
      "step": [
        12,
        4
      ]
    }
  ]
}
```

## Reproduce validation

**Fact — local validation, 2026-11-30.** The bundled Python ran all **10 independent audit tests** successfully and reproduced all **70 reference groups unchanged** with `build_references.py --check`. New manuscript validation and browser-link results are recorded below after execution. Full `crew check` remains a separate harness result; skipped checks are not scientific validation.

After `npm ci` in `spikes/visual-foundation`, save the following JavaScript fence to an ignored local `.crew/check-statistics.mjs` and run `node .crew/check-statistics.mjs` from repository root (Node 22.18+). It extracts this document's actual JSON, validates the host format and KaTeX, checks catalog/kernel parameter contracts, reproduces preset readouts, verifies teacher-note agreement and checks that every #42 L10–L12 example has a coverage entry. It does not overwrite the app, PDFs, goldens or reference fixtures.

```javascript
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const root=process.cwd();
const load=async p=>import(pathToFileURL(root+'/'+p).href);
const {validateLecture}=await load('spikes/visual-foundation/src/lectures/script.ts');
const {resolveParams}=await load('spikes/visual-foundation/src/stations/kernel-contract.ts');
const {splitMath}=await load('spikes/visual-foundation/src/math-text.mjs');
const {default:katex}=await load('spikes/visual-foundation/node_modules/katex/dist/katex.mjs');
const doc=fs.readFileSync('docs/research/lecture-walkthroughs-statistics.md','utf8');
const blocks=[...doc.matchAll(/^```json\r?\n([\s\S]*?)^```/gm)].map(m=>JSON.parse(m[1]));
assert.equal(blocks.length,4,'three lecture manuscripts and one evidence object');
const lectures=blocks.slice(0,3), evidence=blocks[3];
const catalog=fs.readFileSync('spikes/visual-foundation/src/stations/catalog.ts','utf8');
const registered=new Map([...catalog.matchAll(/\{ kind: 'kernel', id: '([^']+)'[^\n]*kernel: '([^']+)'/g)].map(m=>[m[1],m[2]]));
const scientists=JSON.parse(fs.readFileSync('spikes/visual-foundation/lectures/scientists.json','utf8')).scientists;
let formulas=0,links=0,readouts=0;
for(const l of lectures){
 assert.deepEqual(validateLecture(l,{stations:[...registered.keys()],scientists:scientists.map(s=>s.slug)}),[],'host schema L'+l.lecture);
 for(const s of l.steps){
  const tex=[...(s.formula??[])];
  for(const key of ['title','idea','example','notes'])for(const p of splitMath(s[key]??''))if(p.math)tex.push(p.value);
  for(const t of tex){katex.renderToString(t,{throwOnError:true,strict:'error'});formulas++;}
  if(!s.experiment)continue;
  links++;
  const e=s.experiment;
  const check=evidence.presets.find(c=>c.station===e.station&&c.seed===e.seed&&JSON.stringify(c.params)===JSON.stringify(e.params));
  assert.ok(check,'experiment must have seeded evidence: '+s.title);
  for(const r of check.expected){const expected=typeof r.value==='number'?Number(r.value.toFixed(6)):r.value;assert.ok(s.notes.includes(r.key+'='+expected),'teacher notes must state '+r.key);}
 }
 assert.ok(l.steps.at(-1).example.includes('3.'),'three final check questions');
 assert.ok(l.steps.at(-1).notes.includes('Ответы'),'question answers');
}
for(const c of evidence.presets){
 assert.equal(registered.get(c.station),c.kernel,'real catalog route/kernel');
 const k=await load('spikes/'+c.kernel+'/kernel.mjs');
 const params=k.stations[c.station].params;
 assert.ok(Object.keys(c.params).every(key=>params.some(p=>p.key===key)),'declared parameter keys only');
 const resolved=resolveParams(params,c.params);
 for(const [key,v] of Object.entries(c.params))assert.equal(resolved[key],v,'no clamp/snap: '+c.id+'/'+key);
 const run=()=>k.run(c.params,{seed:c.seed,station:c.station});
 const first=run();assert.deepEqual(first.readouts,run().readouts,'deterministic '+c.id);
 for(const r of c.expected){const actual=first.readouts.find(x=>x.key===r.key)?.observed;if(typeof r.value==='number')assert.ok(Math.abs(actual-r.value)<=1e-10*Math.max(1,Math.abs(r.value)),c.id+'/'+r.key);else assert.equal(actual,r.value,c.id+'/'+r.key);readouts++;}
}
const fixtures=JSON.parse(fs.readFileSync('spikes/lecture-worked-examples-audit/fixtures/references.json','utf8')).values.filter(v=>/^L1[012]-/.test(v.id));
assert.deepEqual(evidence.auditCoverage.map(c=>c.id).sort(),fixtures.map(f=>f.id).sort(),'every audited source example represented exactly once');
for(const c of evidence.auditCoverage){if(c.step){const [n,i]=c.step;assert.ok(lectures.find(l=>l.lecture===n)?.steps[i-1],c.id+' step exists');}else assert.ok(c.skipReason?.length>20,c.id+' explicit skip reason');}
console.log(JSON.stringify({lectures:lectures.length,steps:lectures.reduce((n,l)=>n+l.steps.length,0),formulas,experimentOccurrences:links,distinctPresets:evidence.presets.length,readouts,auditGroups:fixtures.length}));
```

**Fact — completed local results.**

- Extracted manuscript check: **3 valid lectures, 51 steps, 58 valid TeX expressions**, 14 experiment occurrences, 10 distinct catalog presets, **37 matching readouts**, and all 19 #42 source groups mapped once.
- Real browser smoke: **10/10 presets passed**, Edge 158.0.4370.33, 1366×768, English UI, reduced motion, one worker, 14.1 s. Each documented hash was opened in a fresh page, the seed was checked, every selected table readout was compared with the documented value at UI precision (or its original TeX/plain-text parts), no alert was shown and no `pageerror` occurred. The English UI isolates readout reproduction from Russian content review; the Russian manuscripts themselves remain document data and were not installed into the app.
- Independent reference audit: **10 Python tests passed; all 70 reference groups reproduced unchanged**. No SciPy/NumPy installation was needed; calculations use the existing audit's standard-library implementation.
- Full `crew check`: **warning, all configured steps skipped, `verified:false`**. This is not a substitute for the checks above. This documentation-only task does not claim a full application E2E/build rerun or successful remote CI application checks.

**Fact — browser reproduction method.** Serve the same checkout's app on any free local port, set the language to English and emulate reduced motion before opening the links (so autoplay does not advance the seeded first draw). For each evidence preset, compare `.readouts tbody tr` with its kernel's keyed `readouts` order; numeric UI values use `Intl.NumberFormat('en-US', {maximumSignificantDigits:5})`. For string/formula cells compare their plaintext and KaTeX `annotation` contents. Check the Random seed input, `[role=alert]` absence and `pageerror`. The portable validator above supplies the full-precision kernel comparison independently of display formatting. Viewport smoke is not a screenshot, accessibility or mobile acceptance claim.


## Position

**Assumption — proposal.** Keep these manuscripts as the content baseline for the current lecture stories: preserve the live diagrams while incorporating the missing statistical assumptions, source errata and end-of-class questions under explicit implementation authorization. Retain full-precision independent examples and seeded readout evidence separately from rounded classroom text. Use actual station IDs rather than the catalog's currently inconsistent lecture badges.

**Uncertainty.** The owner still needs to settle the shared strict/non-strict CDF convention and decide how these content steps fit the existing story/portal indices. The three unregistered hypothesis substation modes cannot be promised as scene experiments. Fitted-distribution Pearson calibration (especially moment-fitted uniform data and random bin boundaries) is an existing scientific limitation, not something a formula transcription fixes. We make no new team decision, modify no shared plan and leave existing application scripts in their current state.
