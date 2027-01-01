<div align="center">

<img src="web/public/statum.svg" width="88" alt="">

# STATUM LAB

**An interactive Monte Carlo laboratory for probability and mathematical statistics.<br>Make a prediction, run the experiment and compare the result with theory.**

**English** · [Русский](README.ru.md)

<p>
  <a href="https://gredescerber.github.io/matstat-lab/"><img alt="site: open" src="https://img.shields.io/badge/site-open-e6df7a?style=flat-square&labelColor=080808"></a>
  <a href="https://github.com/GredesCerber/matstat-lab/releases/latest"><img alt="release" src="https://img.shields.io/github/v/release/GredesCerber/matstat-lab?style=flat-square&labelColor=080808&color=e6df7a&label=release"></a>
  <a href="https://github.com/GredesCerber/matstat-lab/actions/workflows/pages.yml"><img alt="GitHub Pages" src="https://img.shields.io/github/actions/workflow/status/GredesCerber/matstat-lab/pages.yml?branch=main&style=flat-square&labelColor=080808&label=pages"></a>
  <a href="LICENSE"><img alt="license: MIT" src="https://img.shields.io/badge/license-MIT-e6df7a?style=flat-square&labelColor=080808"></a>
</p>

### [Open in the browser](https://gredescerber.github.io/matstat-lab/?lang=en) &nbsp;·&nbsp; [Download](#download) &nbsp;·&nbsp; [Start with lecture 1](https://gredescerber.github.io/matstat-lab/?lang=en#lecture/1/1)

<a href="https://gredescerber.github.io/matstat-lab/?lang=en"><img src="docs/screenshots/en/home.webp" alt="The orbital laboratory: the Earth with six experiment stations of the limit theorems around it, each with a live preview"></a>

</div>

## Why

How do the sample size and the shape of a distribution affect the accuracy of estimates and the reliability of conclusions? A formula gives the answer; here you can watch it happen.

Students pick a distribution, make a prediction, run the experiment and compare theory with simulation. Instructors show the same experiments on a projector. Nothing to install and no account.

<div align="center">
<a href="https://gredescerber.github.io/matstat-lab/?lang=en#lecture/6/7"><img src="docs/screenshots/en/live-figure.gif" width="720" alt="A figure of lecture 6 drawing itself: 1,500 random pairs fill the plane, and the two histograms at the edges settle on their bell curves"></a>
<p><sub>A figure of lecture 6: 1,500 random pairs and the laws of both coordinates. Click it to run it yourself.</sub></p>
</div>

## What is inside

- **Twelve lectures:** 113 steps with live figures, formulas, “what if” variations, proofs and worked examples; a presenter mode for the classroom.
- **24 experiment stations:** on four orbits: probability, random variables, limit theorems, statistics; a station starts its experiment as soon as it opens.
- **Same seed, same draws:** every run can be repeated exactly, and a copied link opens the same run.
- **Run journal:** save runs, compare two of them, export to JSON and CSV, import and replay.
- **Your own laws:** type a distribution or a region instead of choosing one from the list.
- **Two languages:** the interface, experiments and lectures are in English and Russian; switching keeps the running experiment.
- **Works offline:** as a desktop app for Windows, macOS and Linux.

## A look around

Every picture opens the live version.

<table>
<tr>
<td width="50%" valign="top"><a href="https://gredescerber.github.io/matstat-lab/?lang=en#lecture/6/7"><img alt="Lecture 6: a cloud of random pairs, the event X < x, Y < y lit in the corner, and both marginal histograms" src="docs/screenshots/en/lecture-joint-law.webp"></a><br><b>Lecture 6.</b> A random vector and its two shadows</td>
<td width="50%" valign="top"><a href="https://gredescerber.github.io/matstat-lab/?lang=en#lecture/6/3"><img alt="Lecture 6: a histogram of 2,000 normal draws with the bands of one, two and three sigma and a portrait of Gauss" src="docs/screenshots/en/lecture-three-sigma.webp"></a><br><b>Lecture 6.</b> The three sigma rule</td>
</tr>
<tr>
<td width="50%" valign="top"><a href="https://gredescerber.github.io/matstat-lab/?lang=en#station/testing?seed=3"><img alt="The Hypothesis Testing station: a three-dimensional surface of the power of a test" src="docs/screenshots/en/experiment-testing.webp"></a><br><b>Hypothesis Testing.</b> The power of a test as a surface</td>
<td width="50%" valign="top"><a href="https://gredescerber.github.io/matstat-lab/?lang=en#station/clt?seed=11"><img alt="The CLT station: a histogram of standardized sums against the normal curve, with the exact value, the approximation and the simulation" src="docs/screenshots/en/experiment-clt.webp"></a><br><b>Central limit theorem.</b> Exact value, approximation and simulation</td>
</tr>
<tr>
<td width="50%" valign="top"><a href="https://gredescerber.github.io/matstat-lab/?lang=en#station/convergence-lab"><img alt="The Convergence Laboratory: running means in a corridor beside the histograms of sample means" src="docs/screenshots/en/convergence-lab.webp"></a><br><b>Convergence Laboratory.</b> Both limit theorems side by side</td>
<td width="50%" valign="top"><a href="https://gredescerber.github.io/matstat-lab/?lang=en#station/bayes-tree?seed=4"><img alt="The Bayes tree: particles flow down branches as wide as their probabilities" src="docs/screenshots/en/bayes-tree.webp"></a><br><b>Bayes tree.</b> Branches as wide as their probabilities</td>
</tr>
</table>

## The course

| Orbit | Lectures | Stations |
| --- | --- | --- |
| **I. Probability** | 1–3 | Urn, Outcomes and events, Frequency, Darts, Bayes, Bernoulli |
| **II. Random variables** | 4–6 | Distribution Explorer, Distribution function, Moments, Centre of mass, Transform, Scatter |
| **III. Limit theorems** | 6–9 | Convolution, Convergence, Law of large numbers, Central limit theorem, Characteristic function, Convergence Laboratory |
| **IV. Statistics** | 10–12 | Sample, Fit, Estimation, Confidence Intervals, Hypothesis Testing, Homogeneity |

A few more stations open from the lectures: Combinatorics, Conditional probability, Bayes tree.

## Download

The desktop app is the same lab. It works offline and updates itself, except the `.deb` package: update that one by installing the newer `.deb`.

| Platform | Download |
| --- | --- |
| Windows 10/11 x64 | [StatumLab-windows-x64-setup.exe](https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-windows-x64-setup.exe) |
| macOS (Apple Silicon and Intel) | [StatumLab-macos-universal.dmg](https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-macos-universal.dmg) |
| Linux x86_64, AppImage | [StatumLab-linux-x86_64.AppImage](https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-linux-x86_64.AppImage) |
| Linux x86_64, Debian/Ubuntu | [StatumLab-linux-amd64.deb](https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-linux-amd64.deb) |

[All files and release notes](https://github.com/GredesCerber/matstat-lab/releases/latest)

<details>
<summary><b>The first run shows a warning: what to do</b></summary>

The installers are not code-signed, so the first run shows a warning:

- **Windows:** SmartScreen says "Windows protected your PC". Click **More info → Run anyway**.
- **macOS (Gatekeeper):** "Apple cannot check it for malicious software". In Finder, right-click (or Control-click) the app → **Open**, then **Open** again. On macOS 15 and later, if there is no Open button: System Settings → Privacy & Security → **Open Anyway**. If macOS says the app "is damaged", run `xattr -cr "/Applications/Statum Lab.app"` in Terminal once.
- **Linux:** make the AppImage executable first (`chmod +x StatumLab-linux-x86_64.AppImage`); install the `.deb` with `sudo apt install ./StatumLab-linux-amd64.deb`.

</details>

## Run it from source

You need Node.js 22.18+ and, for the browser tests, an installed Chrome.

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --port 4175
```

Then open http://127.0.0.1:4175/.

| Command (in `web/`) | What it does |
| --- | --- |
| `npm test` | unit tests (`node --test`): `tests/unit/` and the experiment kernels in `src/app/kernels/` |
| `npm run build` | type check (`tsc --noEmit`) and production build (`vite build`) |
| `npm run e2e` | Playwright browser tests on desktop, phone and tablet viewports |

<details>
<summary><b>Browser tests: timing and ports</b></summary>

Timing-sensitive specs run last, on one worker: under load from parallel workers they miss their time limits. These are every test that slows the page CPU (`Emulation.setCPUThrottlingRate`) and the tests listed in `otherTimingSensitiveTests`. Only the `timing-sensitive` project in `web/playwright.config.ts` runs them, as the teardown of an empty `e2e-start` project that every other project depends on, so it starts after all other projects have finished, even when some of their tests failed. A new test that throttles the CPU needs its title added to `cpuThrottledTests` there; `web/tests/unit/e2e-cpu-throttled-project.test.mjs` fails until it is.

**E2E port.** Port 4175 is for your own dev server. The browser tests of the app in `web/` (`npm --prefix web run e2e`) start their own dev server on a port of their worktree, from 4400 to 4999, so parallel agent sessions on one machine never share a server. A crew task worktree `<repo>.worktrees/<issue>` uses 4400 + issue mod 600 (task 522 → 4922). Any other checkout uses a port from a hash of its path. The same folder always gets the same port. To pick the port yourself, set `PORT=4275` (PowerShell: `$env:PORT=4275`). If something already listens on the port, the run stops with "http://127.0.0.1:<port> is already used" instead of testing someone else's server: stop that server or set another `PORT`.

</details>

### Built with

- **App:** React 19, TypeScript, Vite 7, KaTeX, Motion, Radix UI; simulations run in a Web Worker
- **Desktop:** Tauri 2, signed updates
- **Tests:** unit tests of the statistics kernels (`node --test`), Playwright on desktop, phone and tablet screens, axe accessibility checks; they run locally
- **CI/CD:** GitHub Actions publish the site, smoke-test the static build and build the desktop releases ([how](docs/release.md))

<details>
<summary><b>Where things are in the repository</b></summary>

| Path | What |
| --- | --- |
| [docs/brief.md](docs/brief.md) | the project brief as given |
| [docs/brief-analysis.md](docs/brief-analysis.md) | demo scenario and requirements `R*` |
| [docs/prd.md](docs/prd.md) | what we build (draft) |
| [docs/decisions.md](docs/decisions.md) | decisions taken during discovery |
| [docs/architecture.md](docs/architecture.md) | the architecture proposal, with a note on what was built differently |
| [docs/research/](docs/research/) | research notes, one per discovery task |
| [docs/playbooks/](docs/playbooks/) | timeline, checklists, issue rules |
| [spikes/](spikes/) | discovery experiments; [visual-foundation](spikes/visual-foundation/) is the running prototype |
| [spikes/visual-foundation/lectures/](spikes/visual-foundation/lectures/) | lecture scripts `L01`–`L12` |
| [contracts/](contracts/) | API contracts between areas |
| [tests/](tests/) | acceptance tests |

The earlier prototype stays in [`spikes/visual-foundation/`](spikes/visual-foundation/) for reference.

</details>

## How we work

This project is built by people and AI agents together with [agent-crew](https://github.com/GredesCerber/agent-crew).

- Tasks are GitHub issues; changes go through a crew task and a PR.
- Rules for agents and humans: [AGENTS.md](AGENTS.md).
- Team status: the pinned "crew digest" issue.

> **New on the team?** Ask the captain to add you to this repo, then tell your coding agent (Claude Code or Codex), in any language: **"Join the development of GredesCerber/matstat-lab"**. The agent reads [JOIN.md](JOIN.md) and does the rest; you only log in to GitHub when it asks.

## License

The code is under the [MIT License](LICENSE). Some materials keep their own terms:

- **Portraits of scientists:** public domain, CC0 or CC BY-SA; the author, source and licence of each are in [`scientists.json`](web/src/app/content/lectures/scientists.json).
- **Fonts** (Onest, Space Grotesk, Cormorant Garamond, IBM Plex Mono, Instrument Serif): SIL Open Font License 1.1.
- **The outline of the Earth:** [Natural Earth](https://www.naturalearthdata.com/), public domain.
