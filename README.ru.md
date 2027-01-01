<div align="center">

<img src="web/public/statum.svg" width="88" alt="">

# STATUM LAB

**Интерактивная лаборатория Монте-Карло по теории вероятностей и математической статистике.<br>Сделайте прогноз, запустите опыт и сравните результат с теорией.**

[English](README.md) · **Русский**

<p>
  <a href="https://gredescerber.github.io/matstat-lab/"><img alt="сайт: открыть" src="https://img.shields.io/badge/%D1%81%D0%B0%D0%B9%D1%82-%D0%BE%D1%82%D0%BA%D1%80%D1%8B%D1%82%D1%8C-e6df7a?style=flat-square&labelColor=080808"></a>
  <a href="https://github.com/GredesCerber/matstat-lab/releases/latest"><img alt="версия" src="https://img.shields.io/github/v/release/GredesCerber/matstat-lab?style=flat-square&labelColor=080808&color=e6df7a&label=%D0%B2%D0%B5%D1%80%D1%81%D0%B8%D1%8F"></a>
  <a href="https://github.com/GredesCerber/matstat-lab/actions/workflows/pages.yml"><img alt="GitHub Pages" src="https://img.shields.io/github/actions/workflow/status/GredesCerber/matstat-lab/pages.yml?branch=main&style=flat-square&labelColor=080808&label=pages"></a>
  <a href="LICENSE"><img alt="лицензия: MIT" src="https://img.shields.io/badge/%D0%BB%D0%B8%D1%86%D0%B5%D0%BD%D0%B7%D0%B8%D1%8F-MIT-e6df7a?style=flat-square&labelColor=080808"></a>
</p>

### [Открыть в браузере](https://gredescerber.github.io/matstat-lab/?lang=ru) &nbsp;·&nbsp; [Скачать](#скачать) &nbsp;·&nbsp; [Начать с лекции 1](https://gredescerber.github.io/matstat-lab/?lang=ru#lecture/1/1)

<a href="https://gredescerber.github.io/matstat-lab/?lang=ru"><img src="docs/screenshots/ru/home.webp" alt="Орбитальная лаборатория: Земля и шесть станций-опытов по предельным теоремам вокруг неё, у каждой живой предпросмотр"></a>

</div>

## Зачем

Как объём выборки и форма распределения влияют на точность оценок и надёжность выводов? Ответ даёт формула, а здесь можно увидеть, как это происходит.

Студент выбирает распределение, делает прогноз, запускает опыт и сравнивает теорию с моделированием. Преподаватель показывает те же опыты на проекторе. Ничего не нужно устанавливать, регистрация не нужна.

<div align="center">
<a href="https://gredescerber.github.io/matstat-lab/?lang=ru#lecture/6/7"><img src="docs/screenshots/ru/live-figure.gif" width="720" alt="Рисунок лекции 6 строится сам: 1500 случайных пар заполняют плоскость, а две гистограммы по краям ложатся на свои кривые"></a>
<p><sub>Рисунок из лекции 6: 1500 случайных пар и законы обеих координат. Нажмите, чтобы запустить самим.</sub></p>
</div>

## Что внутри

- **Двенадцать лекций:** 113 шагов с живыми рисунками, формулами, вариантами «а что если», доказательствами и примерами; для занятия есть режим показа.
- **24 станции-опыта:** на четырёх орбитах: вероятность, случайные величины, предельные теоремы, статистика; опыт запускается сразу, как только вы открыли станцию.
- **Одно зерно — одни и те же значения:** любой прогон можно повторить в точности, а скопированная ссылка открывает тот же прогон.
- **Журнал прогонов:** сохраняйте прогоны, сравнивайте два из них, выгружайте в JSON и CSV, загружайте и воспроизводите.
- **Свои законы:** распределение или область можно ввести самому, а не только выбрать из списка.
- **Два языка:** интерфейс, опыты и лекции на русском и английском; переключение не сбрасывает идущий опыт.
- **Работает без интернета:** как приложение для Windows, macOS и Linux.

## Как это выглядит

Каждая картинка открывает живую версию.

<table>
<tr>
<td width="50%" valign="top"><a href="https://gredescerber.github.io/matstat-lab/?lang=ru#lecture/6/7"><img alt="Лекция 6: облако случайных пар, подсвеченное в углу событие X < x, Y < y и гистограммы обеих координат" src="docs/screenshots/ru/lecture-joint-law.webp"></a><br><b>Лекция 6.</b> Случайный вектор и две его тени</td>
<td width="50%" valign="top"><a href="https://gredescerber.github.io/matstat-lab/?lang=ru#lecture/6/3"><img alt="Лекция 6: гистограмма 2000 нормальных значений с полосами в одну, две и три сигмы и портрет Гаусса" src="docs/screenshots/ru/lecture-three-sigma.webp"></a><br><b>Лекция 6.</b> Правило трёх сигм</td>
</tr>
<tr>
<td width="50%" valign="top"><a href="https://gredescerber.github.io/matstat-lab/?lang=ru#station/testing?seed=3"><img alt="Станция «Проверка гипотез»: трёхмерная поверхность мощности критерия" src="docs/screenshots/ru/experiment-testing.webp"></a><br><b>Проверка гипотез.</b> Мощность критерия как поверхность</td>
<td width="50%" valign="top"><a href="https://gredescerber.github.io/matstat-lab/?lang=ru#station/clt?seed=11"><img alt="Станция ЦПТ: гистограмма стандартизованных сумм и нормальная кривая, точное значение, приближение и моделирование" src="docs/screenshots/ru/experiment-clt.webp"></a><br><b>Центральная предельная теорема.</b> Точное значение, приближение и опыт</td>
</tr>
<tr>
<td width="50%" valign="top"><a href="https://gredescerber.github.io/matstat-lab/?lang=ru#station/convergence-lab"><img alt="Лаборатория сходимости: скользящие средние в коридоре рядом с гистограммами выборочных средних" src="docs/screenshots/ru/convergence-lab.webp"></a><br><b>Лаборатория сходимости.</b> Две предельные теоремы рядом</td>
<td width="50%" valign="top"><a href="https://gredescerber.github.io/matstat-lab/?lang=ru#station/bayes-tree?seed=4"><img alt="Дерево Байеса: частицы текут по ветвям, ширина которых равна вероятностям" src="docs/screenshots/ru/bayes-tree.webp"></a><br><b>Дерево Байеса.</b> Ширина ветвей — это вероятности</td>
</tr>
</table>

## Курс

| Орбита | Лекции | Станции |
| --- | --- | --- |
| **I. Вероятность** | 1–3 | Урна, Исходы и события, Частота, Дартс, Байес, Бернулли |
| **II. Случайные величины** | 4–6 | Исследование распределения, Функция распределения, Моменты, Центр масс, Преобразование, Рассеяние |
| **III. Предельные теоремы** | 6–9 | Композиция, Сходимость, Закон больших чисел (ЗБЧ), Центральная предельная теорема (ЦПТ), Характеристическая функция, Лаборатория сходимости |
| **IV. Статистика** | 10–12 | Выборка, Согласие, Оценивание, Доверительные интервалы, Проверка гипотез, Однородность |

Ещё несколько станций открываются из лекций: Комбинаторика, Условная вероятность, Дерево Байеса.

## Скачать

Приложение для компьютера — та же лаборатория. Оно работает без интернета и обновляется само, кроме пакета `.deb`: его обновляют установкой нового `.deb`.

| Платформа | Скачать |
| --- | --- |
| Windows 10/11 x64 | [StatumLab-windows-x64-setup.exe](https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-windows-x64-setup.exe) |
| macOS (Apple Silicon и Intel) | [StatumLab-macos-universal.dmg](https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-macos-universal.dmg) |
| Linux x86_64, AppImage | [StatumLab-linux-x86_64.AppImage](https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-linux-x86_64.AppImage) |
| Linux x86_64, Debian/Ubuntu | [StatumLab-linux-amd64.deb](https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-linux-amd64.deb) |

[Все файлы и описание версии](https://github.com/GredesCerber/matstat-lab/releases/latest)

<details>
<summary><b>При первом запуске появится предупреждение: что делать</b></summary>

Установщики не подписаны, поэтому при первом запуске появится предупреждение:

- **Windows:** SmartScreen пишет «Система Windows защитила ваш компьютер». Нажмите **Подробнее → Выполнить в любом случае**.
- **macOS (Gatekeeper):** система сообщает, что Apple не может проверить приложение на вредоносное ПО. В Finder щёлкните по приложению правой кнопкой (или с Control) → **Открыть**, затем ещё раз **Открыть**. В macOS 15 и новее, если кнопки «Открыть» нет: Системные настройки → Конфиденциальность и безопасность → **Открыть всё равно**. Если macOS пишет, что приложение «повреждено», один раз выполните в Терминале `xattr -cr "/Applications/Statum Lab.app"`.
- **Linux:** сначала сделайте AppImage исполняемым (`chmod +x StatumLab-linux-x86_64.AppImage`); `.deb` ставится командой `sudo apt install ./StatumLab-linux-amd64.deb`.

</details>

## Запуск из исходников

Нужен Node.js 22.18+, а для браузерных тестов ещё установленный Chrome.

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --port 4175
```

Затем откройте http://127.0.0.1:4175/.

| Команда (в `web/`) | Что делает |
| --- | --- |
| `npm test` | модульные тесты (`node --test`): `tests/unit/` и ядра опытов в `src/app/kernels/` |
| `npm run build` | проверка типов (`tsc --noEmit`) и production-сборка (`vite build`) |
| `npm run e2e` | браузерные тесты Playwright на экранах компьютера, телефона и планшета |

<details>
<summary><b>Браузерные тесты: время и порты</b></summary>

Тесты, чувствительные ко времени, идут последними и в один поток: под нагрузкой от параллельных потоков они не укладываются в свои лимиты. Это все тесты, которые замедляют процессор страницы (`Emulation.setCPUThrottlingRate`), и тесты из списка `otherTimingSensitiveTests`. Запускает их только проект `timing-sensitive` в `web/playwright.config.ts` — как завершающий шаг пустого проекта `e2e-start`, от которого зависят все остальные проекты, поэтому он стартует после того, как закончились все другие проекты, даже если часть их тестов упала. Название нового теста, который замедляет процессор, нужно добавить там в `cpuThrottledTests`; до этого падает `web/tests/unit/e2e-cpu-throttled-project.test.mjs`.

**Порт для E2E.** Порт 4175 — для вашего собственного dev-сервера. Браузерные тесты приложения в `web/` (`npm --prefix web run e2e`) поднимают свой dev-сервер на порту своего worktree, от 4400 до 4999, поэтому параллельные сессии агентов на одной машине никогда не делят сервер. Worktree задачи crew `<repo>.worktrees/<issue>` использует 4400 + номер задачи по модулю 600 (задача 522 → 4922). Любая другая рабочая копия получает порт по хешу своего пути. Одна и та же папка всегда получает один и тот же порт. Чтобы выбрать порт самому, задайте `PORT=4275` (PowerShell: `$env:PORT=4275`). Если порт уже кто-то слушает, запуск остановится с сообщением «http://127.0.0.1:<port> is already used», а не будет тестировать чужой сервер: остановите тот сервер или задайте другой `PORT`.

</details>

### На чём сделано

- **Приложение:** React 19, TypeScript, Vite 7, KaTeX, Motion, Radix UI; моделирование идёт в Web Worker
- **Для компьютера:** Tauri 2, подписанные обновления
- **Тесты:** модульные тесты статистических ядер (`node --test`), Playwright на экранах компьютера, телефона и планшета, проверки доступности axe; запускаются локально
- **CI/CD:** GitHub Actions публикует сайт, коротко проверяет статическую сборку и собирает версии для компьютера ([как](docs/release.md), на английском)

<details>
<summary><b>Где что лежит в репозитории</b></summary>

| Путь | Что там |
| --- | --- |
| [docs/brief.md](docs/brief.md) | исходное ТЗ проекта |
| [docs/brief-analysis.md](docs/brief-analysis.md) | демо-сценарий и требования `R*` |
| [docs/prd.md](docs/prd.md) | что мы строим (черновик) |
| [docs/decisions.md](docs/decisions.md) | решения, принятые на этапе discovery |
| [docs/architecture.md](docs/architecture.md) | предложенная архитектура и отличия от неё в готовом приложении |
| [docs/research/](docs/research/) | заметки исследований, по одной на задачу discovery |
| [docs/playbooks/](docs/playbooks/) | график, чек-листы, правила для issues |
| [spikes/](spikes/) | эксперименты этапа discovery; [visual-foundation](spikes/visual-foundation/) — работающий прототип |
| [spikes/visual-foundation/lectures/](spikes/visual-foundation/lectures/) | сценарии лекций `L01`–`L12` |
| [contracts/](contracts/) | API-контракты между зонами |
| [tests/](tests/) | приёмочные тесты |

Документы в `docs/` написаны в основном на английском.

Ранний прототип оставлен для справки в [`spikes/visual-foundation/`](spikes/visual-foundation/).

</details>

## Как мы работаем

Проект делают люди и ИИ-агенты вместе с помощью [agent-crew](https://github.com/GredesCerber/agent-crew).

- Задачи — это issues на GitHub; изменения проходят через задачу crew и PR.
- Правила для агентов и людей: [AGENTS.md](AGENTS.md) (на английском).
- Статус команды: закреплённый issue «crew digest».

> **Новенький в команде?** Попросите капитана добавить вас в этот репозиторий, затем скажите своему агенту для программирования (Claude Code или Codex) на любом языке: **«Подключись к разработке GredesCerber/matstat-lab»**. Агент прочитает [JOIN.md](JOIN.md) и сделает остальное; от вас нужен только вход в GitHub, когда он попросит.

## Лицензия

Код распространяется по [лицензии MIT](LICENSE). У некоторых материалов свои условия:

- **Портреты учёных:** общественное достояние, CC0 или CC BY-SA; автор, источник и лицензия каждого указаны в [`scientists.json`](web/src/app/content/lectures/scientists.json).
- **Шрифты** (Onest, Space Grotesk, Cormorant Garamond, IBM Plex Mono, Instrument Serif): SIL Open Font License 1.1.
- **Очертания Земли:** [Natural Earth](https://www.naturalearthdata.com/), общественное достояние.
