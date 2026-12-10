# A pull request runs the pipeline once it is ready — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a draft pull request starts no pipeline job on its pushes, and marking it ready
starts the run that checks it, creating its environment where none was made.

**Backlog item:** `pipeline-runs-when-a-pull-request-is-ready` in `feature-catalog.yaml`
(type feature). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — the pipeline runs on a pull request
once it is ready, not on every push while it is a draft.

**Model tier: Medium.** Every text change is given verbatim; the guard's new cases are
specified case by case against helpers the guard file already has, and one of them runs a
workflow step's real text, which takes some care.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped` and merges. Stop after Task 6. Do not open a
pull request, edit `feature-catalog.yaml` or merge.

**Fresh-agent check owed:** `framework/workflow.md` changes what an agent is told about
opening a pull request. The specifying session runs it at review. **No manual check is
owed:** nothing has a screen.

## Why

Every push to an open pull request starts a full pipeline run. In two projects the runs
before a branch's last one were about half of all pull-request minutes, 1,027 of them in
4 days (Dec 6 to 10, 2026). Some of those earlier runs found real failures, so an agent
still needs a way to ask for one run while it works.

GitHub already has the signal: a draft. A pull request can be opened as a draft, marked
ready (`ready_for_review`, which the caller template already starts a run on, FW-097), and
converted back to a draft (`converted_to_draft`, which no caller lists, so it starts
nothing).

**Decided by the specifying session:**

1. **A draft runs nothing.** In `templates/github/tropis-pipeline.yml`, the `plan` job and
   the `gate` job start only when the pull request is not a draft
   (`github.event.pull_request.draft != true`; on a push there is no pull request, and
   `null != true` holds). Every other job that runs on an open pull request needs `plan`
   and is already false without it (the guard `each job but branch-remove must carry a
   condition that is false when the plan job did not run` holds this). `branch-remove`
   (on `closed`) and `branch-sweep` are untouched, so closing a draft still removes an
   environment it has. The change is in the file `/update` replaces, so projects get it
   with no step by hand.
2. **The required check on a draft is skipped, and that is safe.** A draft cannot merge.
   Marking it ready starts a run whose gate is the newest check on the head commit.
   `firstGreenRun` counts only a run whose gate concluded `success`, so a draft's skipped
   gate never counts as code that already passed.
3. **Marking ready creates the environment when no green run had code to create it for.**
   Until now a draft's `opened` run created it, and `createDecision` answers `skipped` for
   `ready_for_review`. Now the `ready_for_review` run decides as a push does, with the
   passed commit as the head before: `plan --action ready_for_review --passed <commit>`
   computes `proseBefore` from `<commit>` (the base against it), and without `--passed`
   it is unknown. `createDecision` returns, for `ready_for_review`, `run` unless
   `proseBefore === false`. So a pull request whose earlier green run already had code
   (and therefore its environment) is not created again, and FW-097's test that a ready
   run with a passed commit plans `create=skipped` keeps holding. `create.sh` must already
   survive running again, so an unknown answer creating again is safe.
4. **How an agent signals ready, and asks for one run while working.** A pull request
   opened before its work is ready is opened as a draft. To have one run while still
   working, the agent marks it ready and converts it back to a draft once the run has
   started: the run goes on (its jobs read the payload of the event that started it), and
   the converting starts nothing. To prove a test on its own environment, it does that
   once, so the run creates the environment, and then runs the one-test workflow as often
   as it needs. When the work is ready, FW-097's sequence applies, less its wait for a
   push's run, since a draft's push starts none: take the token, rebase, re-run the
   merge criteria, commit what belongs in the merge, push, mark it ready, set it to merge
   itself, and wait for the main branch.

**Rejected:** a label or a commit-message marker for "work in progress" (people and
agents forget to add it, and a label event would have to be a trigger); filtering in the
caller (a caller cannot filter `on:` by draft, and callers are the project's, so every
project would edit its own by hand); running only the framework checks on a draft (that
is still a billed job per push, the cost this removes); a `workflow_dispatch` input to ask
for one run (the caller is the project's, and a run started by hand is not a pull request
run, so its gate is not the pull request's check).

**Consequences, accepted:** a project that wants every push to a draft checked opens it
ready instead. The one-test workflow on a draft that was never marked ready creates an
environment no label marks, which the close does not remove; the sweep does, where the
project has `pipeline/branch/list.sh`. The operator guide says so.

## What the specifying session verified on 2026-12-10, against `origin/main` at `1db10bd`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- `templates/github/tropis-pipeline.yml`: job `plan`, line 31,
  `if: ${{ github.event_name == 'push' || (github.event_name == 'pull_request' && github.event.action != 'closed') }}`;
  job `gate`, line 456,
  `if: ${{ always() && (github.event_name == 'push' || (github.event_name == 'pull_request' && github.event.action != 'closed')) }}`.
  Jobs `sanity`, `unit`, `integration`, `end-to-end`, `branch-create`,
  `end-to-end-deployed` need `plan` and test its outputs; `deploy` needs `gate` and tests
  `needs.gate.outputs.deploy == 'run'`.
- `scripts/pipeline.mjs`: `createDecision` (line 253) returns `run` for `opened` and
  `reopened`, decides `synchronize` from `proseBefore`/`cancelledCreate`, and `skipped`
  otherwise. The `plan` command (near line 2325) destructures
  `{ action, before, 'cancelled-create': cancelledCreate = false, ...planOpts }`, so
  `planOpts.passed` is the `--passed` value, and computes `proseBefore` only from
  `before`.
- `guards/pipeline.test.js`: `describe('createDecision', …)` near line 1717 with a
  `cases` table; `describe('createDecision after a cancelled run', …)` near 1737; the test
  `runs plan and gate only for a push or an open pull request's event` near 3725; the
  helper `holds(condition, event, action = '', outputs = {}, labels = [])` near 3642,
  which refuses any expression part it does not know; the test near 4090 running the
  template's plan step with `ACTION=ready_for_review` and a stubbed green run at the head
  asserts `create=skipped`, which decision 3 keeps.
- `framework/workflow.md`, *The merge token*, has the bullet starting
  `- **A draft takes it when it is marked ready.**` and ending
  `as a push's run does.`
- `templates/README.md` has the paragraph starting
  `A pull request opened as a draft runs like any other,`.
- `RELEASES.md`, `## [Unreleased]`, *What you can now do*, has the bullet starting
  `- **A draft pull request no longer holds the merge token.**` (FW-097, not yet
  released).
- The last decision record in `framework/DECISIONS.md` is FW-102.

---

## Delivers

pipeline-runs-when-a-pull-request-is-ready

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-ready-exec -b plan/pipeline-runs-when-a-pull-request-is-ready origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Change an
  existing assertion only where a task says so, and list each one in the handover.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `templates/github/tropis-pipeline.yml` | `plan` and `gate` skip a draft |
| `scripts/pipeline.mjs` | `createDecision` and the `plan` command decide `ready_for_review` |
| `guards/pipeline.test.js` | **adapts**: `holds()` learns the draft flag; new cases for drafts and `ready_for_review` creation |
| `framework/workflow.md` | *The merge token*: the draft bullet |
| `templates/README.md` | the paragraph on drafts |
| `framework/DECISIONS.md` | FW-103 |
| `RELEASES.md` | the FW-097 bullet under `## [Unreleased]` rewritten |
| `feature-catalog.yaml` | the backlog item moves to `building`, then `shipped` (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt with those moves (the specifying session) |
| `docs/backlog-board/bands.yaml` | the item's seen status (the specifying session) |
| `docs/superpowers/plans/2026-12-10-pipeline-runs-when-a-pull-request-is-ready.md` | this plan; the handover report; the review record (the specifying session) |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output.

Doc closeout, decided by the specifying session: the workflow, the operator guide, the
decision record and the release notes are the closeout. No rule: the workflow is where an
agent reads how a pull request is opened.

## Task 1 — the workflow template

In `templates/github/tropis-pipeline.yml`:

1. Job `plan`: replace the comment and `if` line

   ```yaml
       # A push, or a pull request's event other than its close. Not the daily or by-hand
       # sweep, which runs branch-sweep alone.
       if: ${{ github.event_name == 'push' || (github.event_name == 'pull_request' && github.event.action != 'closed') }}
   ```

   with

   ```yaml
       # A push, or a pull request's event other than its close, once the pull request
       # is not a draft: a draft's pushes start no job, and marking it ready starts the
       # run. Not the daily or by-hand sweep, which runs branch-sweep alone.
       if: ${{ github.event_name == 'push' || (github.event_name == 'pull_request' && github.event.action != 'closed' && github.event.pull_request.draft != true) }}
   ```

2. Job `gate`: replace its `if` line with

   ```yaml
       # Not on a draft, as plan: a draft cannot merge, and its required check comes from
       # the run that marking it ready starts.
       if: ${{ always() && (github.event_name == 'push' || (github.event_name == 'pull_request' && github.event.action != 'closed' && github.event.pull_request.draft != true)) }}
   ```

Change nothing else in the file.

## Task 2 — `ready_for_review` creates the environment

In `scripts/pipeline.mjs`:

1. `createDecision`: after the `synchronize` line add

   ```js
     if (action === 'ready_for_review') return proseBefore !== false ? 'run' : 'skipped';
   ```

   and extend its doc comment with one sentence: `Marking a draft ready decides as a push
   does, with the commit a green run of the pull request passed at as the head before:
   a draft's pushes start no run, so no environment was created unless that run had code
   (FW-103).`

2. The `plan` command, where `proseBefore` is computed: for `action === 'ready_for_review'`
   compute it from `planOpts.passed` instead of `before`
   (`pullRequestProse(root, { base: revisions.base, head: planOpts.passed })`), and
   `null` when `planOpts.passed` is undefined. Keep the `before` path for every other
   action. `parsePlanArgs` needs no change: `--passed` is already accepted with any
   action, and `--before` stays refused outside `synchronize`.

## Task 3 — the guard

In `guards/pipeline.test.js`. A new or changed test carries, on the line directly above
its `it(`, a comment `// covers unit: pipeline-runs-when-a-pull-request-is-ready#<n>`
naming the criteria it covers (append to an existing `// covers unit:` line where there
is one). The criteria: #1 a draft starts no job, #2 marking ready creates the environment
where no green run had code, #3 the workflow text, #4 the operator guide.

1. **`holds()` learns the draft flag (adapts).** Add a sixth parameter `draft = false`,
   and replace `github.event.pull_request.draft` with `JSON.stringify(draft)` before the
   other replacements (keep the order such that `github.event_name` and
   `github.event.action` replacements cannot touch it; replace the longer name first).
   Update the doc comment's list of known parts. Every existing call keeps its meaning,
   since a non-draft is what they test.
2. **New test, `starts no job on a draft pull request, and runs once it is marked
   ready`** (covers #1): for `plan` and `gate`, `holds(jobs[id].if, 'pull_request',
   action, {}, [], true)` is `false` for `opened`, `synchronize` and `reopened`, and
   `true` for the same with `draft` false; `ready_for_review` with `draft` false is
   `true`; `push` holds with `draft` false. Also assert that `branch-remove`'s `if` does
   not contain `draft`, so closing a draft still removes its environment, and that no
   job other than `plan` and `gate` mentions `pull_request.draft`.
3. **`createDecision` cases (adapts, new rows in the `cases` table)** (covers #2):
   `['code, ready, no green run', { branch: 'filled', action: 'ready_for_review', prose: false, proseBefore: null }, 'run']`,
   `['code, ready, green run was prose', { …, proseBefore: true }, 'run']`,
   `['code, ready, green run had code', { …, proseBefore: false }, 'skipped']`,
   `['prose, ready', { branch: 'filled', action: 'ready_for_review', prose: true, proseBefore: null }, 'skipped']`,
   `['empty slot, ready', { branch: 'empty', action: 'ready_for_review', prose: false }, 'skipped']`.
4. **New test, `plan --action ready_for_review creates unless a green run had code`**
   (covers #2), in the style of the file's `describe('plan --action', …)` tests (its
   `proseProject()` and `planPr()` helpers, or their equivalents: read them first) in a
   project whose branch slot is filled: with a code head and no `--passed`, the lines
   hold `create=run`; with `--passed` at a commit that already had code, `create=skipped`;
   with `--passed` at a commit that had only prose (and a code head), `create=run`.
5. The existing test near line 4090 (the template's plan step run with
   `ACTION=ready_for_review`) must pass unchanged: it asserts `create=skipped` with a
   green run at a code head.

Run the new and changed tests **before** Tasks 1 and 2 are applied (or with them
reverted) and see them go red; record one such red run in the handover. Then see them
pass.

## Task 4 — the workflow text

In `framework/workflow.md`, *The merge token*, replace the bullet from
`- **A draft takes it when it is marked ready.**` up to and including
`as a push's run does.` with:

```markdown
- **A pull request opened before its work is ready is a draft, and takes the token when
  it is marked ready.** Open it as a draft (`gh pr create --draft`, or `-F draft=true`
  to `gh api -X POST 'repos/{owner}/{repo}/pulls'` where `gh pr` is refused). The
  pipeline starts no job on a draft, so the pushes made while it is worked on cost
  nothing, and it holds no token, so other sessions merge meanwhile. To have one run
  while still working, mark it ready and, once the run has started, convert it back to
  a draft (`gh pr ready <N>` and `gh pr ready <N> --undo`, or where `gh pr` is refused,
  the session's own route): converting starts nothing, and the run goes on. To prove a
  test on its own environment, do that once, so the run creates the environment, then
  run the one-test workflow as often as needed. When it is ready: take the token, rebase
  once on `origin/main`, re-run the merge criteria, commit what belongs in the merge (a
  backlog item's move to `shipped`, a review record), push with `--force-with-lease`,
  mark it ready, set it to merge itself, and run `main-status.mjs --pull-request <N>`.
  The run that marking it ready starts is the one that merges it, and it skips the
  stages that already passed on that code, as a push's run does.
```

Keep the line width of the surrounding text. Change nothing else in the file.

## Task 5 — the documents

1. `templates/README.md`: replace the paragraph starting `A pull request opened as a draft
   runs like any other,` (through `as `.claude/framework/workflow.md` says.`) with:

   ```markdown
   A pull request that is a draft starts no job: the pipeline runs once it is marked
   ready, so the pushes made while the work is unfinished cost nothing. To have one run
   while still working, mark it ready and convert it back to a draft once the run has
   started; converting starts nothing, and the run goes on. The run that marking it
   ready starts creates the pull request's environment unless a green run of that pull
   request already had code, and skips sanity, unit, integration, the end-to-end stage
   and the deploy when the code is the code such a run passed on. To prove a test on a
   draft's environment, mark it ready once so its run creates the environment, then use
   the one-test workflow below: an environment the one-test run creates on a draft that
   was never ready carries no label, so its close does not remove it and the sweep does.
   While it is a draft it holds no merge token: it takes the token when it is marked
   ready, as `.claude/framework/workflow.md` says.
   ```

   Wrap at the file's line width; keep the sentences.

2. `framework/DECISIONS.md`: append FW-103 after FW-102, copying FW-102's field layout.
   Title: `FW-103: A draft pull request starts no pipeline job, and marking it ready
   starts the run`. Date 2026-12-10. Status: `Accepted; built by the backlog item
   `pipeline-runs-when-a-pull-request-is-ready`.` (the id in backticks, as FW-097 has
   it). Content from *Why*: the context (the measured cost), the decision (decisions 1, 3
   and 4), the rejected alternatives, and the consequences (decision 2's skipped check,
   a project that wants drafts checked opens them ready, the one-test environment on a
   never-ready draft). Say that it amends FW-097, whose draft proved a test through its
   own runs.

3. `RELEASES.md`, under `## [Unreleased]`, *What you can now do*: replace the bullet
   starting `- **A draft pull request no longer holds the merge token.**` with:

   ```markdown
   - **A draft pull request costs nothing until it is ready.** The pipeline starts no job on a draft's pushes, and marking it ready starts the run that checks it, creating its environment where none was made and skipping the stages that already passed on that code. A draft holds no merge token, so other sessions keep merging; to have one run while still working, mark it ready and convert it back to a draft (FW-097, FW-103).
   ```

   Change nothing else in the file.

## Task 6 — verification, then the handover report

Commit after each task, then:

1. `git diff --stat origin/main...HEAD` lists only the files in *File Structure*, less
   those marked as the specifying session's beyond its own claim commit.
2. `bash scripts/check-blueprint.sh --guard pipeline` passes, from committed `HEAD`.
3. `bash scripts/check-blueprint.sh --guard framework-integrity` passes.
4. `bash scripts/check-blueprint.sh` passes, on committed content.
5. `npm --prefix .tropis test` passes (run `npm --prefix .tropis ci` first in a fresh
   worktree).
6. Append to this plan a `## Handover report` with the subsections `### Task completion`,
   `### Verification results`, `### Scope`, `### Judgment calls`,
   `### What the plan got wrong` and `### Outstanding`, filled in; commit it, run checks
   2 and 4 again on that commit, and push the branch. Stop. (The heading is not in the
   plan until then: the backlog guard reads a plan carrying it as executed.)

## Traps

- **Do not touch the concurrency block or the callers** (`templates/pipeline-caller.yml`,
  `.github/workflows/pipeline.yml`): the types already list `ready_for_review`, and a
  draft's push still joining the cancel group is harmless.
- **Do not change `parsePlanArgs`.** `--before` stays a `synchronize`-only argument.
- **`holds()` must refuse nothing new for existing calls.** Its final regex allows words,
  so `false`/`true`/`null` pass; check that every existing test still passes after the
  helper change and before adding a case.
- **`check-blueprint.sh --guard` reads committed `HEAD`:** commit before running it.
- **Line 1 of a header field is all the installed dispatch script reads**; do not wrap
  this plan's header fields if you touch them.

## Handover report

### Task completion

- Task 1 (workflow template): done. `plan` and `gate` skip a draft; nothing else in the file changed.
- Task 2 (`pipeline.mjs`): done. `createDecision` decides `ready_for_review`; the `plan` command computes `proseBefore` from `--passed` for that action, `null` without it.
- Task 3 (guard): done, committed before Tasks 1 and 2. Red run observed: `bash scripts/check-blueprint.sh --guard pipeline` gave `Tests: 4 failed, 300 passed, 304 total` (the two new `createDecision` rows for `ready_for_review` creating, `plan --action ready_for_review creates unless a green run had code`, and `starts no job on a draft pull request, and runs once it is marked ready`). Green after Tasks 1 and 2: 304 passed.
- Task 4 (workflow text), Task 5 (README paragraph, FW-103, release-notes bullet): done as given.
- Task 6: checks below; branch pushed.

### Verification results

- `--guard pipeline`: 304 passed. `--guard framework-integrity`: passed.
- `bash scripts/check-blueprint.sh`: passed.
- `npm --prefix .tropis test`: 262 passed.
- The existing test running the template's plan step with `ACTION=ready_for_review` passed unchanged (`create=skipped`).

### Scope

`git diff --stat origin/main...HEAD` lists the files in *File Structure* plus `docs/backlog-board/BOARD.md` (see below) and this plan.

### Judgment calls

- Changed existing assertions: none. `holds()` gained a sixth parameter (as specified); every existing call passes unchanged.
- The `// covers unit:` comment for the `createDecision` rows sits above the loop's `it(` in the generated-test loop.
- Fresh-agent check: not run by the executor; the specifying session runs it.
- Named source: none; written against this repository's own helpers.

### What the plan got wrong

- `docs/backlog-board/BOARD.md` is not only the specifying session's: the guards regenerate its coverage counts from the `// covers unit:` lines, so criteria 1 and 2 changed from `gap` to `unit` and the totals from 86 to 88 covered. That change is committed in the test commit. Criteria 3 and 4 (workflow text, operator guide) have no test and stay `gap`; the plan asked for none.

### Outstanding

Fresh-agent check, the review record, the move to `shipped` and the merge, all the specifying session's.

## Review record

### Checks re-run

- `bash scripts/check-blueprint.sh --guard pipeline` at `d77109c`: `Tests: 304 passed,
  304 total` (git 2.43, node v22, Linux x86_64, a Claude Code cloud session).
- Re-broken: a throwaway revert of `085f8f7` (the template and `pipeline.mjs` change):
  `Tests: 4 failed, 300 passed, 304 total`, the two `ready_for_review` rows expecting
  `run`, the `plan --action ready_for_review` test and the draft-jobs test; the revert
  was dropped.
- Scope: `git diff --stat origin/main...HEAD` lists only files of *File Structure*.
  `docs/backlog-board/BOARD.md` changed in the guard commit as the handover says: its
  coverage column rebuilt from the new `covers` tags.
- The whole self-check and `npm --prefix .tropis test` are left to the pull request's
  required check, which runs both on the same commit.

### Tests changed

- `guards/pipeline.test.js`: **adapts**, as the plan's File Structure says. Its diff,
  read on its own, adds rows and cases and gives `holds()` a `draft` parameter that
  defaults to `false`; no expectation it held moves. Added after the merge, when the
  release candidate's review-record check found the section missing.

### Found

Public exposure: the diff was read for names, paths and hosts; nothing.

- Fresh-agent check of the new workflow bullet (a general-purpose subagent of Claude
  Code 2.1.341, Opus 5.5, the session model, since `dispatch.mjs --tier Large` names no
  pick in this container; Linux x86_64; given only an export of the branch with the new
  `framework/workflow.md` in place of the installed one, and an invented unfinished plan
  in a cloud session where `gh pr` is refused). It opened the pull request as a draft
  with `-F draft=true`, took no token, said a draft's pushes start no job, got one run by
  marking ready and converting back, proved a test by doing that once and then running
  the one-test workflow, and listed the merge steps in the bullet's order. It found three
  gaps: whether the midway mark takes the token, how to see the run has started, and what
  the refused-`gh pr` route for ready and draft is. **Fixed by the reviewer** in
  `docs(workflow): a midway mark ready takes no token, and says how to see its run
  start`: one clause each, understood and mechanical, no behaviour changed.
- It also noted that `gh workflow run`, which the one-test caller names, is not among the
  commands the workflow says a cloud session passes. That predates this plan (FW-100);
  dropped here, noted below.

### Outstanding disposition

- Fresh-agent check: done, above.
- Catalog, bands and board moves: done by the reviewer in the merge.
- No manual check: nothing has a screen. The behaviour on GitHub (a draft's run with
  every job skipped, a ready run creating the environment) is observed on the first run
  in a project after a release carrying this is installed; this repository's own
  installed workflow is the last release's.
- `gh workflow run` in a cloud session: dropped as a separate question for FW-100's
  one-test caller, not this plan's; a session that is refused it reports the refusal.

### Learnings routed

None beyond the workflow fix above, which is itself the routing: the gaps were in the
clause this plan wrote.

### Merged because

Every criterion has its text or its test, the new tests go red without the change, and
the fresh-agent check followed the new clause once its three gaps were closed.
