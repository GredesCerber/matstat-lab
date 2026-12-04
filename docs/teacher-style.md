# Teacher's lecture style (source for the lecture rewrite)

The course teacher gave the team her materials (Google Drive folder "Теория вероятностей материалы"):
her slide decks (folder «ТВМС»), an electronic textbook in the classical Gmurman manner (26 chapters),
a printed manual split into pages, «Комплекс по ТВиМС» (Павлодар, 2002), Бахтизин's methodical guide,
the lab and test guides, and *Elementary Statistics*. She likes how they are written, so the 12 interactive
lectures follow the same structure, tone and notation. This file is the checklist for that rewrite.

## Shape of a lecture

The newest decks («статистика начало с экспериментом», «ЗБЧ ЦПТ», «Статистика гайд и пример»,
«точечные и интервальные») share one shape. The lab lectures keep it:

1. **The question of the lecture.** One sentence that frames the topic, often as a contrast
   («Теория вероятностей: модель → данные. Статистика: данные → модель.»).
2. **Experiment first.** A short class experiment with a goal, equal conditions and a protocol
   (paper balls into an urn, a reaction-time test). In the lab the live station plays this part:
   the first step says what we do, what we record and what we will compute from it.
3. **Definitions** in the classical wording: «Событие называется достоверным, если…»,
   with the term in bold and lists of kinds (достоверное / невозможное / случайное;
   совместные / несовместные / противоположные / равновозможные; полная группа).
4. **Theorems** stated as «Теорема (Чебышёва). Если …, то …», followed by «Следствие.» and the
   meaning in plain words («Подчеркнём смысл теоремы…»).
5. **History in context:** name, years, country and one line of contribution
   («Я. Бернулли (1655–1705, Швейцария) — автор «Искусства предположений»…»), and tables of real
   historical experiments (Бюффон 4040 бросков, Керрих 10 000, Пирсон 24 000).
6. **Worked problems** with everyday plots (стрелки, детали, пакеты акций, клубни картофеля,
   рост студентов, ректор и средний возраст). The solution is always laid out the same way:
   - «Пример N. …» → «Решение.» → data line «По условию: $n = 400$; $p = 0{,}2$; $q = 1 - p = 0{,}8$» →
     formula → numbers → «Ответ: …».
   - For a random variable: «Эксперимент: … Величина $X$: … Событие: …», then the solution.
   - For counting: «Основное множество: … ⇒ Соединение: … ⇒ Важен ли порядок? … ⇒ это сочетание
     «из пяти по три»» (she writes «обратить внимание на его оформление!»).
   - For interval estimates and tests: «Последовательность действий. Шаг 1 … Шаг 5. Написать ответ.»
7. **Practical notes:** which table to open (функция Гаусса $\varphi(x)$, функция Лапласа $\Phi(x)$,
   $t$-таблица), the most used $z$-values (1,645; 1,96; 2,575), the Excel function (НОРМРАСП).
8. **Ловушки** (traps): biased samples, dependence, outliers, "the mean hides the shape".
9. **Итоги лекции** (3–5 bullet sentences) and **«Дальше:»** — the question the next lecture answers.

## Notation

| Idea | Teacher's notation |
| --- | --- |
| random variable | $X$, values $x_i$, probabilities $p_i$; ряд распределения as a table |
| expectation, variance, st. deviation | $M(X)$, $D(X)$, $\sigma(X) = \sqrt{D(X)}$ |
| distribution function | $F(x) = P(X < x)$ (strict inequality) |
| density | $f(x) = F'(x)$ |
| normal law | $X \sim N(a, \sigma)$, $M(X) = a$, $D(X) = \sigma^2$ |
| Gauss and Laplace functions | $\varphi(x) = \frac{1}{\sqrt{2\pi}} e^{-x^2/2}$, $\Phi(x) = \frac{1}{\sqrt{2\pi}} \int_0^x e^{-t^2/2}\,dt$ (odd, $\Phi(\infty) = 0{,}5$) |
| counting | $P_n = n!$, $A_n^m$, $C_n^m$, $\bar A_n^m = n^m$ |
| Bernoulli scheme | $P_n(k) = C_n^k p^k q^{n-k}$, наивероятнейшее число $k_0$ |
| relative frequency | частость $W(A) = m/n$ |
| total probability, Bayes | hypotheses $H_1, \ldots, H_n$, $P(A \mid H_i)$ |
| statistics | $\bar x$, $s^2$, $\hat p$, надёжность $\gamma$, уровень значимости $\alpha$, $H_0$ / $H_1$, точность $E$, $df = n - 1$ |

Numbers in Russian text use the decimal comma: $0{,}95$ (in TeX, `0{,}95`).

## Tone

- Short sentences, one idea each; the teacher speaks to the class («Рассмотрим…», «Выясним…»,
  «Подчеркнём смысл…», «Обратите внимание…»).
- Definitions are exact; plain-language meaning comes right after, never instead.
- Each topic ends with a problem the student can solve by hand with a table, and the lab adds the
  live experiment that checks the answer.
