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

## Handover report

Written by the session that wrote the plan and built it. Every measurement: git 2.43.0,
node v22, Linux x86_64, in a Claude Code 2.1.355 cloud session.

### Task completion

Tasks 1 to 5 are done. The decision is FW-139.

### Verification results

- `bash scripts/check-blueprint.sh`, the full run on the commit before this report:
  `Self-check passed: every guard caught its defect, the clean baseline passed, and the
  framework repository's own guards passed.`
- `bash scripts/check-blueprint.sh --guard <name>`: dispatch `43 passed`, sprint `75
  passed`, take-version `91 passed`, set-up-project `30 passed`, private-material `30
  passed`, decision-titles `17 passed`.
- `node .github/scripts/rule-budget.mjs check`: `rule-budgets: 7 rule files within
  budget`.
- `node .tropis/scripts/replay-tests.mjs` with this plan:
  replay `guards/dispatch.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  replay `guards/sprint.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  replay `guards/take-version.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  The old dispatch guard fails while loading, and most of the old sprint guard's cases on
  copying a removed file. So both were
  run again in a throwaway worktree with only those loading lines taken out: sprint `11
  failed, 63 passed`, dispatch `19 failed, 32 passed`. Every failure is a case about the
  included list, the record or the default model.
- The search for the removed names finds `framework/DECISIONS.md` and the two guards that
  assert their absence, `guards/dispatch.test.js` and `guards/sprint.test.js`.
- **The fresh-agent check**, two Opus subagents (84,733 and 98,840 tokens), each in a
  scratch project set up from this branch with `scripts/set-up-project.sh`. Their
  transcripts and answers are in `.probe-evidence/` in this worktree, never committed.
  - Asked to plan and start a sprint of three invented items, the first proposed `sonnet`
    for one function and its test, `opus` for a forecast across parser, storage and
    screen, and `haiku` for one word in a footer. It ran `sprint.mjs start … --model
    harbour-list-sorts-by-name=sonnet --model tide-forecast-from-harmonics=opus --model
    footer-says-tide-log=haiku`, answered `Sprint: harbour-list-sorts-by-name starts on
    sonnet.`, `Sprint: tide-forecast-from-harmonics starts on opus.` and `Sprint:
    footer-says-tide-log starts on haiku.`
  - Asked for the next step on a plan it had built, the second wrote an Agent call with
    `model`: `opus` for one fresh reviewer.
  - After the reviews, a third (101,369 tokens) was told the developer wants
    `claude-opus-5-5` for the review. It put that name, unchanged, in the `model` field
    of a subagent definition, and wrote that it would ask rather than fall back to `opus`.
  - None of them named Fable or left the model out. Their contexts also held this
    repository's installed workflow, which asks for the most capable model for a review.

### Scope

`git diff --stat origin/main...HEAD` lists only files in the File Structure table.
Worktree: `../tropis-model-alias`.

### Judgment calls

- Where the plan is given no model, the prompt says `opus` rather than that nobody chose.
- `dispatch.mjs --model <name>` without a plan went too: it only checked a name.
- `sprint.mjs` refuses a blank `--model` name, or another option in its place, in `start`
  and `add`; the list used to refuse those.
- An update does not delete a subscriptions record on a developer's machine: it sits
  outside the checkout's files. The release notes say it may be deleted.
- The shipped item that built the list keeps its criteria, with the three withdrawn ones
  recorded under `untested`.

### What the plan got wrong

- It named the probe's paragraph and the reviewer's, and not that a sentence on effort
  went with the old wording. The new text keeps it.

### Proposed learnings

None.

## Review record

Written by the session that built the plan, from the reports of two fresh Claude Code
subagents on Opus. The first reviewed the whole branch, the second the fixes made after it
and the branch again. Git 2.43.0, node v22, Linux x86_64, in a Claude Code 2.1.355 cloud
session.

Subagent tokens: 605344 (reviews 156,252 and 164,150; fresh-agent checks 84,733, 98,840
and 101,369).

### Checks re-run

- By the second reviewer, `bash scripts/check-blueprint.sh --guard <name>`: dispatch `44`,
  sprint `76`, take-version `91`, private-material `30`, decision-titles `17`, all passed;
  `rule-budgets: 7 rule files within budget`. The first ran the same guards on the commit
  before, and framework-integrity.
- By the second reviewer, `replay-tests.mjs` with this plan: as under *Tests changed*.
- By the first reviewer, the rule on `fable` reversed in three documents: no documentation
  case failed, which is finding 2. Reversed again after the fix: `3 failed, 41 passed`.
- By the second reviewer, three breaks in the scripts: each failed one case.
- After the last fixes, by the building session: dispatch `46 passed`.
- Not re-run by a reviewer: the full self-check, which the host's required check runs.

### Found

Public exposure: both reviewers read the diff for names, home paths, addresses and session
ids: nothing.

First review:

1. A full model name cannot be given in an Agent call, so "pass it on exactly" could not
   be followed for a subagent — fixed: the workflow names the routes that take one.
2. The guard on `fable` passed with the rule reversed — fixed: it holds the exact rule.
3. "An alias always points to the newest model" is not true on every provider — fixed:
   aliases move to newer models over time.
4. Two more criteria of the shipped item this replaces are withdrawn, and tests still
   claimed them — fixed: under `untested`, and the tags moved.
5. "Never vendor" sat beside a line that names a model — fixed: the line is excepted.
6. `sprint.mjs start` took an option as a model name — fixed, with a case.
7. The handover misdescribed one replay — fixed.

Second review:

8. An update from before 0.17.0 would be told to run a removed command as a required step
   — fixed: that step and the new note both say to skip it.
9. The fix to 1 overstated the limit: a subagent definition takes a full name — fixed.
10. `claude -p` can bill Fable without asking, and the text did not say so — fixed.
11. The new instruction had no fresh-agent check — fixed: the third one above.
12. The claim of finding 3 was left in the backlog — fixed.
13. FW-139 was firmer than the workflow about an agent started with no model — fixed.
14. `opus` can give a subagent the session's own older Opus — fixed: FW-139 says so.
15. Four statements of the rule had no test — fixed: each has an assertion.
16. The handover's counts predate the fixes, and a line was wrapped badly — kept and
    fixed: the counts that hold are here.

### Outstanding disposition

None.

### Learnings routed

A guard that looks for a rule's words apart from its verb passes when the rule is
reversed. Not routed: re-breaking a guard already finds it, as here.

### Merged because

Two fresh reviews have reported, every finding is answered above, and three fresh agents
chose their models as the text asks.

### Tests changed

- `guards/dispatch.test.js` — **changes**: a model outside the list was refused, and a
  prompt without one listed the included models; allowed by criterion 3. The replay:
  replay `guards/dispatch.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/sprint.test.js` — **changes**: a team member with no agreed model started on the
  most capable included one; allowed by criterion 1. The replay:
  replay `guards/sprint.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/take-version.test.js` — **changes**: the report on a deleted picks file pointed
  at the list; allowed by criterion 3. The replay:
  replay `guards/take-version.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/subscriptions.test.js` — **deletes**: a subscriptions record was read from a file
  or a variable; allowed by criterion 3.
