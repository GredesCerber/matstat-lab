# STATUM LAB

STATUM LAB is an interactive Monte Carlo laboratory for students and instructors of probability and mathematical statistics. Its central question: how do sample size and the shape of a distribution affect estimator accuracy and the reliability of statistical conclusions? Students pick a distribution, predict, run a seeded experiment, and compare theory with the simulated result; instructors use the same experiments on a projector.

**Status:** the app lives in [`web/`](web/) and is published on GitHub Pages: https://gredescerber.github.io/matstat-lab/. The earlier prototype stays in [`spikes/visual-foundation/`](spikes/visual-foundation/) for reference.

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
| [docs/architecture.md](docs/architecture.md) | how it is structured |
| [docs/research/](docs/research/) | research notes, one per discovery task |
| [docs/playbooks/](docs/playbooks/) | timeline, checklists, issue rules |
| [spikes/](spikes/) | discovery experiments; [visual-foundation](spikes/visual-foundation/) is the running prototype |
| [spikes/visual-foundation/lectures/](spikes/visual-foundation/lectures/) | lecture scripts `L01`–`L12` |
| [contracts/](contracts/) | API contracts between areas |
| [tests/](tests/) | acceptance tests |

## How we work

This project is built by people and AI agents together with [agent-crew](https://github.com/GredesCerber/agent-crew).

- Tasks are GitHub issues; every change goes through a crew task and a reviewed PR.
- Rules for agents and humans: [AGENTS.md](AGENTS.md).
- Team status: the pinned "crew digest" issue.
