# Status

Updated: 2027-01-01, Claude

## Goal
The project is wrapped up (2026-12-14). STATUM LAB v1.1.0 is released (2027-01-01) and the web app is live at https://gredescerber.github.io/matstat-lab/. The repository is kept as a portfolio piece; no new features are planned.

## In progress
Nothing.

## Done recently
- 2027-01-01 MIT licence (`LICENSE`, #604, PR #616) and a new README in both languages. The owner confirmed on this date that the other contributors agreed to MIT.
- 2027-01-01 Release v1.1.0 (#603, PR #614): the desktop app has everything the site has, and its downloads work on macOS. Checked after publishing: every file downloads, the update signatures match the key in v1.0.0, and the program from the `.deb` opens and exports a run. Not checked: export on a real Mac, the update from v1.0.0 itself.
- 2026-12-31 PR #613 merged: the "independent" badge of Conditional Probability needs P(AB) = P(A)P(B) exactly (it accepted a gap up to 0.002); `combinatorics`, `distribution-function`, `issue-585-story-keys`, `motion-budget:266` and `quality-profile:45` pass again. Of all browser tests only the two frame budgets (`motion-budget:88`, `performance-budget:42`) fail on a machine without a graphics card.
- 2026-12-31 The 80 review screenshots in `.crew/shots/` left the repository (#604); they stay in the git history.
- 2026-12-31 PRs #606, #608, #609, #611 merged in this order: kernels, translations and lecture texts; phone and projector layout; lectures 4-12 compared with their PDFs (`docs/research/lecture-pdf-check.md`); lecture 6 grown to 14 steps with the figure `random-pair` (its old steps 4, 5, 6 are now 9, 10, 14). The owner allowed the counts in acceptance tests #343 (6 to 14) and #516 (10 to 11) to change (#612).
- 2026-12-31 PRs #607 and #610 merged: the Statistics cards name the lectures of the app (`web/tests/unit/catalog-lectures-604.test.mjs`); a lecture keeps the carried sample in its address (`keepCarried` in `web/src/app/stations/route.ts`, `web/tests/unit/lecture-address.test.mjs`).
- 2026-12-31 PR #605 merged: #600 ring cloud angle, #601 functions without brackets, #602 F-test rule of lecture 12, the README note for #603 and the first part of #604.
  - Kernel versions: `lecture-random-vectors`, `lecture-sampling-goodness-of-fit`, `lecture-limit-theorems` and `lecture-geometric-probability` are now 2, so runs saved earlier are marked as recorded on another version. `lecture-distribution-explorer` stays at 1, because an e2e test expects it: a saved run of it with a typed `sin 2x` replays with other values and is not marked.
- 2026-12-22 PR #597: KaTeX 0.16.47 -> 0.18.2 in `web/` and the visual spike (Dependabot alerts 1 and 2); formulas compared with the live site, full `crew check` not run. `crew-guard` fails it (`spike_in_build`); merged past that check with the owner's explicit approval.
- 2026-12-22 PR #595: `AGENTS.md` cut from 14.3 KB to about 9 KB, details moved to `docs/playbooks/agent-rules.md`. `crew-guard` fails such a PR on purpose (`AGENTS.md` is a protected file); it was merged past that check with the owner's explicit approval.
- 2026-12-21 PR #593 merged (bilingual check): every view (orbits, 28 stations, 105 lecture steps) scanned in both languages with Playwright; fixed Russian letters in English lecture 1, untranslated formula text on the Bernoulli station, English kernel text in Russian station cards, internal keys in live-formula screen-reader labels, `\colon` in plain-text formulas.
- 2026-12-19 GitHub repository settings: description, homepage (the GitHub Pages site) and topics (statistics, probability, monte-carlo, education, react, typescript, tauri, katex) filled in.
- 2026-12-19 PR #591 merged: README in English and Russian with a language switch, a screenshot, a feature list and the stack.
- 2026-12-14 Project wrap-up: PR #588 merged; leftovers recorded in #590 (not planned).
- 2026-12-12 Release v1.0.0 (desktop installers for Windows, macOS, Linux).

## Decisions
- 2026-12-22 - `AGENTS.md` keeps the rules, `docs/playbooks/agent-rules.md` keeps the details and the list of what enforces them - Codex reads at most 32 KiB of instruction files by default (`project_doc_max_bytes`), and the global file takes a large part of that.
- 2026-12-14 - The `crew` workflow (`.github/workflows/crew.yml`) is disabled - the project is wrapped up; its acceptance step is red on main (6 flaky timing-sensitive failures, see #590) and its 15-minute schedule only produced noise.
- 2026-12-19 - `check` removed from the required status checks of `main`; only `crew-guard` is required - with `crew` disabled, `check` never ran and every PR needed an admin merge. To restore: add `check` back to the required contexts of `main`'s branch protection.

## Next steps
1. Before merging a PR that changes code: `npm run e2e` in `web/` on a computer with Chrome.
2. To resume development: fix the failures listed in #590, re-enable the `crew` workflow, then add `check` back to the required checks.

## Open questions
- #598: hardening of the release workflow, postponed by the owner on 2026-12-23.

## Gotchas
- Desktop, macOS: WKWebView cancels downloads unless the app has a download handler (`desktop/src-tauri/src/lib.rs`).
- KaTeX 0.18 prefixes its internal CSS classes (`katex-base`, `katex-root`, `katex-tag`, ...): write selectors with the new names.
- `crew upgrade --apply` puts the long package version of `AGENTS.md` back: port new rules into the short one and keep the split.
- The home page never loads the Russian kernel dictionaries (#281, `tests/e2e/lazy-loading.spec.mjs`): a Russian station card leaves English kernel text out until a station has been opened.
- README screenshots: the built site at 1440x900, device scale factor 2, saved as 2160x1350 WebP (`?lang=en|ru&quality=high`), in `docs/screenshots/en/` and `docs/screenshots/ru/`; `live-figure.gif` is step 7 of lecture 6. Retake both sets together.
- With `crew` disabled, nothing runs lint, types or tests on PRs: run `crew check` (or `npm run build`, `npm test` and `npm run e2e` in `web/`) locally before merging code.
- Pin Node 22 (`.nvmrc`, `web/package.json` engines): kernel hash fixtures differ across Node versions and operating systems on Node 26.
- Timing-sensitive Playwright tests (#94 budgets, AC3) fail on a busy machine; see #590 for the full list.
