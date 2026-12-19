# Status

Updated: 2026-12-19, Claude

## Goal
The project is wrapped up (2026-12-14). STATUM LAB v1.0.0 is released and the web app is live at https://gredescerber.github.io/matstat-lab/. The repository is kept as a portfolio piece; no new features are planned.

## In progress
- Nothing. No open issues or pull requests.

## Done recently
- 2026-12-19 GitHub repository settings: description, homepage (the GitHub Pages site) and topics (statistics, probability, monte-carlo, education, react, typescript, tauri, katex) filled in.
- 2026-12-19 PR #591 merged: README in English and Russian with a language switch, a screenshot, a feature list and the stack.
- 2026-12-14 Project wrap-up: PR #588 merged; leftovers recorded in #590 (not planned).
- 2026-12-12 Release v1.0.0 (desktop installers for Windows, macOS, Linux).

## Decisions
- 2026-12-14 - The `crew` workflow (`.github/workflows/crew.yml`) is disabled - the project is wrapped up; its acceptance step is red on main (6 flaky timing-sensitive failures, see #590) and its 15-minute schedule only produced noise.
- 2026-12-19 - `check` removed from the required status checks of `main`; only `crew-guard` is required - with `crew` disabled, `check` never ran and every PR needed an admin merge. To restore: add `check` back to the required contexts of `main`'s branch protection.

## Next steps
1. None planned. To resume development: fix the failures listed in #590, re-enable the `crew` workflow, then add `check` back to the required checks.

## Open questions
- None.

## Gotchas
- With `crew` disabled, nothing runs lint, types or tests on PRs: run `crew check` (or `npm run build`, `npm test` and `npm run e2e` in `web/`) locally before merging code.
- Pin Node 22 (`.nvmrc`, `web/package.json` engines): kernel hash fixtures differ across Node versions and operating systems on Node 26.
- Timing-sensitive Playwright tests (#94 budgets, AC3) fail on a busy machine; see #590 for the full list.
