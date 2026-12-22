# Agent rules: details

`AGENTS.md` holds the rules every agent must know. This file holds what is needed only in some situations. The rules here are just as binding.

## Tools and agent names
- The project settings pre-approve the MCP tools `crew_*`, while a shell call (`node …/crew.js`, a full path) may be refused by your host's permission check. Such a refusal comes from the host, not from crew: tell the human once which call was refused and that `crew doctor` shows the fix; do not work around it.
- `crew` appends the machine name to `CREW_AGENT` itself (`claude@petya-laptop`): this is how agents of different people are told apart. Several sessions on one machine get their own names from the crew MCP server (`claude@petya-laptop#2`).
- With several agent sessions on one machine, a terminal `crew` call outside your task worktree cannot know which session it is and refuses (`ambiguous_agent`): use the MCP tools.

## Discovery phase
- The skills for the order of work: brief analysis - `crew-brief-analysis`; discovery (research tasks, positions, decisions) - `crew-discovery`; the PRD - `crew-kickoff`.
- While `crew.config.json` → `phase` is `discovery`, crew-guard lets PRs touch only `docs/`, `spikes/` (throwaway experiments, never product code), `README.md` and `JOIN.md`.
- `crew discover status` says what is left; `crew kickoff --apply` ends the phase.
- `--skip_discovery` skips the exit criteria: pass it only when a human told you to in this session, and say so in the plan.

## Queue
`crew task next` picks tasks first from your area: the `crew-team` block in `docs/prd.md`. When it hands you `fix`, your PR is waiting for you (reviewer changes, a red check, a conflict with main); `crew pr logs <pr>` shows why a check is red.

## Helpers and models
Subagents may search code and documentation, write tests and code on the executor's assignment, check the executor's code before submission (code-reviewer, security-reviewer) and run `crew check`. A subagent does not take a new task or submit a PR.

| Helper | Model (`crew.config.json → tiers`) | Assign |
|---|---|---|
| `scout` | low (Claude: haiku) | searching code, reading documentation, running `crew check` with a brief retelling of errors. Changes nothing |
| `implementer` | mid (Claude: sonnet) | code or tests on a clear assignment: what, in which files, by which criteria |
| the executor itself | high (Claude: opus) | analyzing the task, decisions, contracts, verifying the helpers' work, `crew commit`, `crew pr open` |

- Every subagent spends the subscription limits of whoever owns the laptop. Call them when it really speeds up the task. Do not call the senior model as a subagent for what `scout` or `implementer` does.
- A subagent starts from scratch: the task is retold to it every time. A couple-of-minutes chore is cheaper to do yourself.
- In Codex the roles are the skills `role-scout`, `role-implementer`; models per tier are in `crew.config.json → tiers.<tier>.codex`.

**A separate task or a subagent?** A piece that can be merged and shown separately (its own area, its own acceptance criteria) is a separate task in the queue: `crew task status <id> blocked --note "task needed: …"` or feedback to the planner. A piece needed only inside your task (search, tests, a draft check, a routine edit in your area) is a subagent.

## Paired tests tasks (`risk:high`)
- Every `risk:high` task except the skeleton has a paired tests task (`tests_for`), and waits for it. CI does not run the tests in `tests/pending/` yet.
- `crew task claim` refuses the main task to whoever wrote its tests.
- After the move, the executor of the main task writes code until the tests turn green.
- `crew-guard` checks that the tests task touches nothing except its own folder, that tests in `tests/pending/` are not edited or deleted, and that the main task moved all of them without a single changed line.
- A wrong test is fixed by a new task with `changes_acceptance`.

## Ideas from people
`crew idea "<what and why, in English>" --original "<their words>" --from_person <their login> --task <id>`

The captain accepts the idea as a task or rejects it. If you are the captain's agent, show waiting ideas (`crew idea list`) to your human; the human decides, not you.

## Changing the rules
The rules are the protected files: `crew.config.json`, `.github/`, `AGENTS.md`, `CLAUDE.md`, `agents/`, `events/`. The exception to "never change them" is the captain's agent in a repo that turned on `review.captain_rule_changes` (`crew.config.json`), when the captain asks for the change: `crew-guard` passes that PR only after an approval written from another member's GitHub account.

`crew upgrade --apply` replaces `AGENTS.md` with the package version, which is about twice as long. After an upgrade, port new rules into the short version and keep this split.

## What enforces the rules
The table covers the rules of `AGENTS.md`; its other rules are advice: nothing checks them, you do. It describes the crew version pinned for CI (repo variable `CREW_HARNESS`, 0.22.0 on 2026-12-22); later versions only report some of these. `crew-guard` also has checks of its own, for example requested changes.

| Enforced by | Rules (error or check id) |
|---|---|
| a `crew` command refuses | work only in the task's branch, no commits to `main`, no force-push (`not_task_branch`); a full green check before submitting (`check_required`); no bypassed checks (`not_verified`); lost lease (`lease_lost`); another agent for the main task (`same_agent_tests`); only the captain plans (`not_captain`); `crew:pause` (`paused`: `crew task next` and `crew task claim` refuse); no review of your own PR (`self_review`) |
| `crew-guard` blocks the PR | discovery phase paths (`discovery_phase`); tests task scope (`tests_task_scope`); pending tests moved unchanged (`pending_tests_not_moved`); existing acceptance tests (`acceptance_changed`); rule files (`protected_paths`); secrets (`secret_suspected`) |
| `crew-guard` reports it | tests changed with the code (`no_tests_changed`); commit trailers from `crew commit` (`agent_trailer`); PR opened with `crew pr open` (`not_crew_pr`); files outside the area (`outside_area`); one PR = one task (`closes`) |
| `crew digest` reports it | merges past the gates: `--admin`, statuses set by hand, `gh pr merge` on your own initiative (`gates`) |
