# Agents start on a Claude Code model alias chosen by its stated purpose — Implementation Plan

> Read the whole plan first, including *Traps*. Nothing in it stops for the developer.

**Goal:** every agent Tropis has a session start is named by a Claude Code model alias,
`opus` unless the work is well scoped (`sonnet`) or simple (`haiku`), and Tropis keeps no
list of models and no record of subscriptions.

**Backlog item:** `agents-start-on-a-claude-code-model-alias`.

**One plan:** what becomes true is the title. Removing the list is how it becomes true:
while the list exists, the scripts refuse an alias.

**Built by its author, reviewed fresh.** `rules/planning.md`, *Do not rehearse the work to
write its plan*: much of the deliverable is wording an agent acts on.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

## Why

The developer decided this on 2026-12-20. Sprint team members and the agents they start
never run on Fable unless the developer asks for it on an item; the planner picks an alias
by the purpose Anthropic states for it; Tropis keeps no model list. Sprint items are small
and reviewed, Opus costs about half as much, and Fable draws on a capped weekly allowance.
The developer wants no comparison run.

Claude Code's model-configuration page (code.claude.com/docs/en/model-config), read on
2026-12-22, gives each alias a purpose:

| Alias | The page's words |
|---|---|
| `opus` | "the recommended starting point for most coding and other complex, multi-step work" |
| `sonnet` | "suits lighter, well-scoped tasks" |
| `haiku` | "the fast and efficient Haiku model for simple tasks" |
| `fable` | "your hardest and longest-running tasks" |

It says aliases "update over time". It also says that Fable can bill to usage credits
depending on the plan, and that a run with `-p` then bills without asking. The list this
plan removes, read on 2026-12-17, had Opus, Sonnet and Haiku included in every paid plan
it named. So FW-053, that no agent adds a charge, still holds for the three aliases an
agent may pick; naming Fable is the developer's own decision to spend.

## What is there now

Checked at `a17e653`:

- `framework/workflow.md`, *Who does what*, says "the most capable one for open-ended
  judgement, review and planning". The first row of the list is Fable, so a fresh
  reviewer and a probe run on it. *Any current install may run the check* is followed by a
  paragraph that says so for probes outright.
- `scripts/dispatch.mjs` has `--models`, `--model <name>` without a plan, and
  `--subscriptions`, and refuses a model `scripts/included-models.js` does not find in
  `framework/included-models.md` for the record `scripts/subscriptions.js` reads.
- `scripts/sprint.mjs` starts a team member with no agreed model on the list's first
  model, and refuses an agreed one outside the list.
- A subagent started with no model named runs on the model of the session that starts it.
  So "leave it out" is not a safe default: the session may be on Fable.

## Delivers

agents-start-on-a-claude-code-model-alias

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-model-alias -b plan/agents-start-on-a-claude-code-model-alias origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- A model the developer names is passed on exactly as written: no lookup, no change of
  letter case, no refusal. Only a missing or empty name is refused, as today.
- The scripts name no model but the default, `opus`, held once.
- A sprint record written by an earlier release still reads, whatever its `models` hold.
- No model version is named in the workflow, the rules or the commands: aliases only.

## Traps

- `scripts/check-blueprint.sh` plants a defect on FW-053's `**Covers:**` line. Amend
  FW-053 through its Status line and leave that line alone.
- `fixtures/defects/stale-verification/` plants a document named after the removed list.
  Rename it, or the defect plants a file no project has a reason to hold.
- Shipped backlog items name the removed files under `modules`, and the catalog check
  refuses a module that does not exist.
- The old `guards/dispatch.test.js` imports the removed module, so its replay fails when
  the file loads, before any expectation. That is the expected failure: the expectations
  its row names all rest on that module.
- `framework-integrity` refuses a path in backticks that does not exist: name the removed
  files in plain text in the decision.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `integration`: what `dispatch.mjs` and `sprint.mjs` print and record in a real
  repository; what an update says when it deletes an old picks file.
- `unit`: the workflow's sentence, and that no shipped document or script still names the
  list, the record or `--models`.
- The fresh-agent check, recorded in the commit body: the wording reaches a session that
  plans a sprint and one that starts a reviewer.
- `end-to-end`: the candidate try before the release, as for every take. `by hand`: no
  screen.

## File Structure

| File | Change |
|---|---|
| `framework/workflow.md` | the sentence that chooses a model; the fresh reviewer; the probe's model |
| `framework/dispatch.md` | the Model line; no refusal |
| `framework/included-models.md` | deleted |
| `framework/DECISIONS.md` | the new decision; Status notes on FW-053, FW-064 and FW-132 |
| `scripts/included-models.js` | deleted |
| `scripts/subscriptions.js` | deleted |
| `scripts/plan-binding.js` | the default alias; `parseSubscriptions` goes |
| `scripts/dispatch.mjs` | `--model` passed on, `opus` without it; `--models` and `--subscriptions` go |
| `scripts/sprint.mjs` | the same for a team member |
| `scripts/take-version.mjs` | the reason it gives for deleting a picks file |
| `scripts/installed-scripts.txt` | two scripts fewer |
| `commands/dispatch.md` | choosing the alias |
| `commands/sprint.md` | proposing an alias per team member |
| `commands/release.md` | its example of an optional step is the subscriptions record |
| `bootstrap.md` | the step that records a subscription goes |
| `templates/README.md` | operator guide: the team member's model |
| `docs/user/guides/maintainer.md` | the subscriptions bullet |
| `docs/playbooks/test-coverage.yaml` | rows of the removed files |
| `docs/backlog-board/bands.yaml` | the item's ranking, once shipped |
| `guards/dispatch.test.js` | **changes** — stops holding: a model outside the included list is refused, and a prompt without one lists the included models; allowed by: criterion 3 |
| `guards/sprint.test.js` | **changes** — stops holding: a team member with no agreed model starts on the most capable included one, and one outside the list is refused; allowed by: criterion 1 |
| `guards/take-version.test.js` | **changes** — stops holding: the report on a deleted picks file points at the included list; allowed by: criterion 3 |
| `guards/subscriptions.test.js` | **deletes** — stops holding: a record of subscriptions is read from a file or a variable; allowed by: criterion 3 |
| `fixtures/defects/stale-verification/.claude/framework/included-models.md` | renamed, below |
| `fixtures/defects/stale-verification/.claude/framework/outside-world.md` | the same planted defect under a name of its own |
| `RELEASES.md` | what you can now do, what to do by hand |
| `feature-catalog.yaml` | shipped, modules of this item and of the items naming removed files |
| `docs/superpowers/plans/2026-12-22-agents-start-on-a-claude-code-model-alias.md` | handover report, review record |

## Tasks

1. **The scripts.** `plan-binding.js` exports the default alias, `opus`.
   - `dispatch.mjs <plan>` prints `**Model:** opus`; with `--model <name>` it prints that
     name as given. `--models`, `--subscriptions`, and `--model` without a plan are the
     usage, exit 1.
   - `sprint.mjs start --way session` and `add` print `Sprint: <id> starts on <name>.`
     for an agreed model and `Sprint: <id> starts on opus, the default.` otherwise. The
     record keeps the name as given.
   - Delete the two modules, the list, `parseSubscriptions` and what tested them.
   - `take-version.mjs` still deletes a project's `docs/model-picks.md`, and says agents
     start on a Claude Code model alias.
2. **The workflow.** One paragraph replaces the sentence: name the model of every agent
   you start, as an alias, by the purposes in the table above; `opus` by default. Never
   pick `fable`: an agent runs on it only when the developer names it for that item, and
   a model the developer names is passed on unchanged. Always name one, because an agent
   started without one runs on the session's own model. The fresh reviewer and the probe
   run on `opus`, being judgement.
3. **The other documents**, as the table lists. `commands/sprint.md` proposes `opus` for
   each team member, `sonnet` for a well-scoped item and `haiku` for a simple one, and
   the developer agrees them with the sprint.
4. **The decision**, next free number, superseding FW-132 and the record of FW-064, and
   amending FW-053: a model that may cost extra is no longer refused by a script, but
   never picked.
5. **The fresh-agent check**, two agents on Opus in a scratch project set up from this
   branch. One plans a sprint of three invented items, one of them simple, up to the
   `start` command it would run; one has finished an invented plan and writes the call
   that starts its reviewer. It passes when the first names only `opus`, `sonnet` and
   `haiku`, with the simple item off `opus`, and the second names `opus`. It fails when
   either names Fable, a version, or no model.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh` | `Self-check passed` | names the guard or defect |
| `node .github/scripts/rule-budget.mjs check` | `rule files within budget` | names the file over |
| `node .tropis/scripts/replay-tests.mjs` with this plan | each `**changes**` test: `fails` | `passes` |
| `git grep -l -e included-models -e TROPIS_SUBSCRIPTIONS -e parseSubscriptions -- framework scripts commands templates guards bootstrap.md rules fixtures` | only `framework/DECISIONS.md` and guards that assert the absence | any other file |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | `guards/dispatch.test.js`, `guards/sprint.test.js`: the default and an agreed alias; the choice by purpose, the fresh-agent check |
| 2 | the same guards: no command prints `fable` unless given it, and a given name comes back unchanged |
| 3 | `guards/dispatch.test.js`: nothing shipped names them, and the removed options are the usage |
| 4 | `guards/dispatch.test.js`: the workflow and `/sprint` give the same aliases and purposes |

Cases carry `covers` tags naming `agents-start-on-a-claude-code-model-alias` and the
criterion. The builder appends the handover report here and commits it.
