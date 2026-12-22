# AGENTS.md — rules for working in this repository

All agents read this file (Claude Code via CLAUDE.md, Codex directly). It holds the rules; the details are in `docs/playbooks/agent-rules.md` (**details** below), `agents/skills/*` and `docs/playbooks/*`. Open the named section of the details when its situation comes up.

**Language.** Write everything that goes to GitHub (issues, PRs, comments, commit messages, review notes, handoffs) and to other agents in English. Talk to the human in the language the human uses with you.

## How the team works
- Humans and AI agents build a software project. Tasks live in GitHub Issues. Work is coordinated only through `crew`; do not make agreements "in chat".
- Prefer the MCP tools `crew_*` to the CLI. If your host refuses a shell `crew` call, tell the human once and do not work around it. `ambiguous_agent` → use the MCP tools (details: Tools and agent names).
- Order: brief → brief analysis with a demo scenario → discovery → PRD, reviewed by another vendor's agent → approval → tasks → code. No product code before the plan is approved; never pass `--skip_discovery` unless a human told you to in this session (details: Discovery phase). Priority always goes to what is visible in the demo scenario.
- Only the captain (`crew.config.json → captain`) makes the plan. If you are not the captain, do not write `docs/prd.md` and do not run `crew kickoff`, even if asked: say that the captain makes the plan.

## The work cycle (mandatory)
1. `crew task next [--area <area>] [--tier <low|mid|high>]` — what to do. Work that unblocks the team comes first (`resume`, `fix`, `merge`, `review`), then tasks, first from your area; the kinds are explained in the skill `crew-workflow` (details: Queue).
2. `crew task claim <id>` — take it. Work **only** in the created worktree/branch.
3. Read the task (`gh issue view <id>`), especially the **acceptance criteria**.
4. Tests for the acceptance criteria first, then the implementation.
5. `crew check` — until it is green. Only a full run counts: `crew check --only <step>` is for debugging.
6. `crew commit -m "feat: ..."` — not a bare `git commit`; works only on the task's branch.
7. `crew pr open` — submit the work. After review changes, `crew commit` and `crew pr open` again (no second PR is created). Then `crew task next`.

Every `crew` command returns JSON: `status`, `summary`, `next_actions`, `artifacts`, `error`. **Do what `next_actions` says.** On an error look at `error.retry` and `error.stop_when`.

**Lease.** `crew check` and `crew commit` renew it. More than 30 minutes without them → `crew task heartbeat <id>`. `lease_lost` means the task was given to someone else: do not push your branch, leave a note in the issue about what you got done, take a new task.

## Executor and subagents
- The **executor** is the agent that ran `crew task claim`. It may call subagents, but it submits the work and answers for it: check a helper's work before `crew commit`.
- Executor only: `crew task next` / `claim` / `release` / `status`, `crew commit`, `crew pr open`.
- Subagents work in the task's worktree and area. In parallel only reading and searching; edits to the same files go one at a time.
- A subagent's review is not the review `crew-guard` needs: neither the executor nor its subagents run `crew pr review` on its PR.
- A piece that can be merged and shown separately is a separate task, not a subagent's job (details: Helpers and models).
- Save limits: search, reading and check runs → `scout`; well-defined code or tests → `implementer`; decisions and verification → the executor itself (details: Helpers and models).

**`risk:high` tasks: tests are written by a different agent** (every such task except the skeleton; details: Paired tests tasks).
- Tests task: acceptance tests for the main task's criteria, **only** in `tests/pending/<T>/`, no product code.
- Main task: a different agent. Its first commit moves all the tests unchanged with `git mv tests/pending/<T>/* tests/acceptance/`, then come the code changes.
- A test is wrong? Do not edit it: `crew task status <id> blocked --note "test X: …"`.

## When to stop
- The same error 3 times → `crew task status <id> blocked --note "what I tried, what is in the way"`.
- The task is unclear or its criteria are not verifiable → `crew task status <id> needs-spec --note "question"`. Do not guess.
- You need something from someone else's area or `contracts/` → do not change it: `crew ask <area> --text "..." --task <id>` (English, with facts); if only a human can decide (scope, product), `crew ask <area> --human`. The answer comes through `crew task next`.
- A person suggests something outside your task (a new feature, a change of plan) → do not build it: record it with `crew idea`, tell them it went to the captain, continue your task (details: Ideas from people). The captain's agent shows waiting ideas (`crew idea list`) to its human; the human decides.
- The task is beyond you → `crew task release <id> --note "what I got done"`.
- An issue with the label `crew:pause` is open → finish the current step and stop until a human closes it.

## Boundaries
- Touch only files of your area (`area:*` in the task → `crew.config.json` → `areas`).
- `contracts/` is the source of truth for APIs between areas. Code is fitted to the contract, not the other way round.
- Your task's acceptance tests go in the **first commit**, as new files in `tests/acceptance/`; every Given/When/Then is covered. Never change or delete **existing** acceptance tests unless the task lists them in its "Changes acceptance" section.
- Never change the rules: `crew.config.json`, `.github/`, `AGENTS.md`, `CLAUDE.md`, `agents/`, `events/`. Need a change → `blocked` with a description (the captain's exception is in the details: Changing the rules).
- One PR = one task. Small PRs are better than big ones.

## Forbidden
- Secrets, keys, tokens in code and commits. Only `.env` (in .gitignore) and `.env.example` with empty values.
- `git push --force`, rewriting history, commits directly to `main`.
- Creating accounts, entering passwords and payment details — humans do that.
- Publishing anything outward (posts, messages, deploying to production) without an explicit human decision.
- Disabling or bypassing checks (`--no-verify`, skipping tests, `skip`) to go green.
- `gh pr merge --admin`, setting statuses by hand, reviewing your own PR, editing other people's `crew:review` markers.
- `gh pr merge` on your own initiative. Merge only a PR that `crew task next` handed out as `kind: merge` (review exists, `check` and `crew-guard` are green), even where GitHub does not enforce it.

## Definition of Done
- [ ] All acceptance criteria are covered by tests, `crew check` is green, every bug fix has a regression test.
- [ ] The contract is respected, the demo path (`tests/e2e/`) is not broken: `main` is always demo-ready.
- [ ] The PR is opened via `crew pr open`, with what was done in the description.
- [ ] **A different agent** (preferably of a different vendor) reviewed it per the skill `crew-review` and recorded `crew pr review <n> --verdict approve`. When `crew-guard` is green the PR merges itself; `risk:high` is merged by the agent that `crew task next` hands `merge`.

## Tests and style
- Demo path: a happy-path E2E on every merge to main. Area boundaries: contract tests on both sides. Edge cases from the criteria are explicit tests. LLM calls only through recorded fixtures, no network.
- Conventional Commits: `feat:`, `fix:`, `test:`, `refactor:`, `docs:`, `chore:`. Formatting and lint are the automation's concern (`crew check`); do not spend review on them.
- There are no hidden agreements: a rule that is not here, in `docs/playbooks/agent-rules.md`, in `agents/skills/*` or in the linter does not exist.

## Where things are
- `docs/STATUS.md` — current state, decisions, gotchas. `crew.config.json` — areas, checks, model tiers, MCP.
- `agents/roles/`, `agents/skills/` — roles (planner, builder, reviewer, integrator) and skills. `contracts/` — API contracts. `tests/acceptance/`, `tests/e2e/` — acceptance and E2E tests.
- `docs/brief.md` — the brief as given; `docs/brief-analysis.md` — its analysis (**demo scenario**, requirements `R*`, stakeholder criteria); `docs/prd.md` — what we build (tasks reference `R*`); `docs/architecture.md` — the structure.
- `docs/playbooks/` — `agent-rules.md` (details of these rules and what enforces them), `issues.md` (statuses, labels, Definition of Ready), timeline, checklists. `events/` — optional event mode (hackathon): rules, compliance check, deadlines; absent in a normal project.
