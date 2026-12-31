**English** | [Русский](README.ru.md)

# STATUM LAB

**An interactive Monte Carlo laboratory for probability and mathematical statistics: students run seeded experiments and compare theory with simulation, instructors show the same experiments on a projector.**

**Open in the browser:** https://gredescerber.github.io/matstat-lab/ · **Desktop app:** [Windows, macOS, Linux](#download)

![The orbital laboratory: the Earth with the experiment stations of the probability orbit around it, and the shared active sample at the bottom](docs/screenshots/en/home.png)

Its central question: how do sample size and the shape of a distribution affect estimator accuracy and the reliability of statistical conclusions? Students pick a distribution, predict, run a seeded experiment, and compare theory with the simulated result; instructors use the same experiments on a projector.

## What it does

- **An orbital map of the course.** Four orbits (probability, random variables, limit theorems, statistics) hold the experiment stations; opening a station starts its experiment.
- **Twelve lectures with live figures.** The **Lectures** drawer plays the course step by step: formulas rendered with KaTeX, "what if" variations, intuition, definition and proof blocks, worked examples, and a presenter mode for the classroom.
- **Reproducible experiments.** Every run has a seed, so the same seed gives the same draws. Simulations run in a Web Worker, so the page stays responsive on large samples.
- **One shared sample.** The active sample (model, size, seed) at the bottom of the screen feeds the sample record and the convergence station; other stations draw their own.
- **Two languages.** The interface, the experiments and all twelve lectures are in English and Russian; the EN/RU switch in the top bar changes the language at once and keeps the running experiment.
- **Web and desktop.** The app is published on GitHub Pages and packaged with Tauri for Windows, macOS and Linux; the desktop version works offline and updates itself (except the `.deb` package).

## Screenshots

| | |
| --- | --- |
| ![Lecture 6, the three sigma rule: the step-by-step script on the left, a live histogram of 2,000 normal draws with the one, two and three sigma bands on the right](docs/screenshots/en/lecture-three-sigma.png) | ![Lecture 7, the law of large numbers: 200 running means inside the corridor and the share of paths outside it](docs/screenshots/en/lecture-law-of-large-numbers.png) |
| ![The central limit theorem station: standardized sums against the normal law, with the exact value, the approximation and the simulation](docs/screenshots/en/experiment-clt.png) | The same screens in Russian: [docs/screenshots/ru/](docs/screenshots/ru/) |

## Tech stack

- **App:** React 19, TypeScript, Vite 7, KaTeX, Motion, Radix UI
- **Desktop:** Tauri 2 with the updater plugin
- **Tests:** `node --test` unit tests for the statistics kernels, Playwright end-to-end tests on desktop, phone and tablet viewports, axe accessibility checks
- **CI/CD:** GitHub Actions (GitHub Pages, a smoke test of the static build, desktop builds and releases); the unit and end-to-end tests run locally
- **Process:** people and AI coding agents working through GitHub issues and PRs with [agent-crew](https://github.com/GredesCerber/agent-crew)

The earlier prototype stays in [`spikes/visual-foundation/`](spikes/visual-foundation/) for reference.

## Download

The lab is also a desktop app for Windows, macOS and Linux. It works offline and updates itself, except the `.deb` package: update that one by installing the newer `.deb`. These links always download the newest release:

| Platform | Download |
| --- | --- |
| Windows 10/11 x64 | [StatumLab-windows-x64-setup.exe](https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-windows-x64-setup.exe) |
| macOS (Apple Silicon and Intel) | [StatumLab-macos-universal.dmg](https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-macos-universal.dmg) |
| Linux x86_64, AppImage | [StatumLab-linux-x86_64.AppImage](https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-linux-x86_64.AppImage) |
| Linux x86_64, Debian/Ubuntu | [StatumLab-linux-amd64.deb](https://github.com/GredesCerber/matstat-lab/releases/latest/download/StatumLab-linux-amd64.deb) |

The current desktop release is v1.0.0 of 12 December 2026. The site is newer: the run journal, JSON/CSV export and import, and the convergence laboratory are only there.

All files and release notes: https://github.com/GredesCerber/matstat-lab/releases/latest

The installers are not code-signed, so the first run shows a warning:

- **Windows:** SmartScreen says "Windows protected your PC". Click **More info → Run anyway**.
- **macOS (Gatekeeper):** "Apple cannot check it for malicious software". In Finder, right-click (or Control-click) the app → **Open**, then **Open** again. On macOS 15 and later, if there is no Open button: System Settings → Privacy & Security → **Open Anyway**. If macOS says the app "is damaged", run `xattr -cr "/Applications/Statum Lab.app"` in Terminal once.
- **Linux:** make the AppImage executable first (`chmod +x StatumLab-linux-x86_64.AppImage`); install the `.deb` with `sudo apt install ./StatumLab-linux-amd64.deb`.

How releases are made: [docs/release.md](docs/release.md).

> **New on the team?** Ask the captain to add you to this repo, then tell your coding agent (Claude Code or Codex), in any language: **"Join the development of GredesCerber/matstat-lab"**. The agent reads [JOIN.md](JOIN.md) and does the rest; you only log in to GitHub when it asks.

## Run the app

You need Node.js 22.18+ and, for the browser tests, an installed Chrome.

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --port 4175
```

Open http://127.0.0.1:4175/. The orbital scene opens the experiment stations; the **Lectures** drawer plays the twelve course lectures step by step.

| Command (in `web/`) | What it does |
| --- | --- |
| `npm test` | unit tests (`node --test`): `tests/unit/` and the experiment kernels in `src/app/kernels/` |
| `npm run build` | type check (`tsc --noEmit`) and production build (`vite build`) |
| `npm run e2e` | Playwright browser tests on desktop, phone and tablet viewports |

Timing-sensitive specs run last, on one worker: under load from parallel workers they miss their time limits. These are every test that slows the page CPU (`Emulation.setCPUThrottlingRate`) and the tests listed in `otherTimingSensitiveTests`. Only the `timing-sensitive` project in `web/playwright.config.ts` runs them, as the teardown of an empty `e2e-start` project that every other project depends on, so it starts after all other projects have finished, even when some of their tests failed. A new test that throttles the CPU needs its title added to `cpuThrottledTests` there; `web/tests/unit/e2e-cpu-throttled-project.test.mjs` fails until it is.

**E2E port.** Port 4175 is for your own dev server. The browser tests of the app in `web/` (`npm --prefix web run e2e`) start their own dev server on a port of their worktree, from 4400 to 4999, so parallel agent sessions on one machine never share a server. A crew task worktree `<repo>.worktrees/<issue>` uses 4400 + issue mod 600 (task 522 → 4922). Any other checkout uses a port from a hash of its path. The same folder always gets the same port. To pick the port yourself, set `PORT=4275` (PowerShell: `$env:PORT=4275`). If something already listens on the port, the run stops with "http://127.0.0.1:<port> is already used" instead of testing someone else's server: stop that server or set another `PORT`.

How to use the lab (controls, autoplay, saved results) is in the [prototype README](spikes/visual-foundation/README.md).

## Where things are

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

## How we work

This project is built by people and AI agents together with [agent-crew](https://github.com/GredesCerber/agent-crew).

- Tasks are GitHub issues; changes go through a crew task and a PR.
- Rules for agents and humans: [AGENTS.md](AGENTS.md).
- Team status: the pinned "crew digest" issue.
