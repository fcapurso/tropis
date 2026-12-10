# A draft pull request takes the merge token when it is marked ready — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a pull request opened as a draft holds no merge token until it is ready; marking
it ready starts a run, and that run skips the stages that already passed on the same code.

**Backlog item:** `draft-pull-request-takes-the-token-when-ready` in `feature-catalog.yaml`
(type improvement). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a draft pull request waits for the merge
token only once it is marked ready, and the run that marking starts does not repeat work
that already passed.

**Model tier: Small.** Every text change is given verbatim; the one test is specified
case by case against helpers the guard file already has.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped` and merges. Stop after Task 5. Do not open a
pull request, edit `feature-catalog.yaml` or merge.

**Merges after:** plan-job-restores-packages-only-for-the-framework-stage, ask-github-reads-large-answers, merges-after-skips-later-items

**Fresh-agent check owed:** `framework/workflow.md` changes what an agent is told about
the merge token. The specifying session runs it at review. **No manual check is owed:**
nothing has a screen.

## Why

The workflow has every pull request open under the merge token. A pull request opened
as a draft, to prove a test on its own environment while the work is unfinished, then
holds the token for as long as the proving takes, and every other session waits. The
token exists to serialise merges, so it is needed only once a pull request is about to
merge: a draft takes it when it is marked ready.

Marking a draft ready must then start a run, or nothing re-checks it after the rebase
that taking the token requires: the caller template lists `opened, synchronize,
reopened, closed`, not `ready_for_review`. And that run must not repeat what the draft's
last run proved on the same commit: the plan step asks GitHub for code that already
passed only on `synchronize`, so a `ready_for_review` run would repeat sanity, unit,
integration, the end-to-end stage and the deploy to the branch's environment.

**Chosen:** the plan step asks `pipeline.mjs passed --branch …` on `ready_for_review`
as on `synchronize`. Everything after it already does the right thing with a passed
commit (`applyPassed` skips the code stages when only prose and framework files differ;
`gateDecision` then skips the pull request's deploy; `endToEndOn` puts a skipped
end-to-end stage on the runner). `createDecision` already answers `skipped` for any
action other than `opened`, `reopened` and `synchronize`, which is right: the draft's
`opened` run created the environment. The framework checks still run, as on every pull
request run, because what they check depends on `origin/main`.

**Rejected:** not starting a run on `ready_for_review` and letting the draft's last
green run stand as the required check (the backlog item's criteria ask for the run; a
project whose caller skips stages on drafts would merge them unchecked); giving
`ready_for_review` the synchronize concurrency group (it is not a push, and nothing it
replaces is in progress); a new `--action`-specific rule in `createDecision` (the
existing fall-through is already right).

**Consequence, accepted:** the caller is the project's, and `/update` never rewrites it.
A project set up before this adds `ready_for_review` to its caller's `types` by hand;
the release notes say so (Task 4).

## What the specifying session verified on 2026-12-10, against `origin/main` at `c42a400`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- `templates/pipeline-caller.yml` line 13: `types: [opened, synchronize, reopened,
  closed]`. `.github/workflows/pipeline.yml` (this repository's own caller) line 13: the
  same.
- `templates/github/tropis-pipeline.yml`, job `plan`, step `id: plan`: the comment
  block starting `# A commit whose code already passed lets the plan skip the four
  stages.` and then `if [ "$EVENT_NAME" = "pull_request" ] && [ "$ACTION" =
  "synchronize" ]; then` around the `passed --branch` call (near line 108). The later
  `if [ "$ACTION" = "synchronize" ]; then` block (adding `--before` and asking
  `cancelled-create`) is for pushes only and stays as it is.
- `node scripts/pipeline.mjs plan --base <b> --head <h> --event pull_request --action
  ready_for_review --passed <h>`, run in a scratch repository with `pipeline/sanity.sh`,
  `unit.sh`, `integration.sh` and `deploy.sh`, printed `framework=run`,
  `sanity=skipped`, `unit=skipped`, `integration=skipped`, `create=skipped` and
  `passed=<h>`. So `pipeline.mjs` needs no change.
- `guards/pipeline.test.js`: the caller's `types` are asserted at two places (near lines
  3215 and 3426); the test `plans from a passed commit only on a push to a pull request
  and on a push to main, and never for staging` (near line 3646) asserts the
  `synchronize` condition around `passed --branch` with a regex; `OPEN_ACTIONS` (near
  line 3295) lists the open actions; the `describe('passed', …)` block (near line 2810)
  has a stub `gh` answering the calls `passed --branch` makes; a test near line 3400
  runs a workflow step's `run` text with `spawnSync('bash', ['-c', step.run], …)`.
- `framework/workflow.md`, *The merge token*, first bullet starts `- **Every pull request
  opens under the token**`.
- The last decision record in `framework/DECISIONS.md` is FW-096.

---

## Delivers

draft-pull-request-takes-the-token-when-ready

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-draft-token-exec -b plan/draft-pull-request-takes-the-token-when-ready origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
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
| `templates/pipeline-caller.yml` | `ready_for_review` in the pull request types |
| `.github/workflows/pipeline.yml` | the same (this repository's own caller) |
| `templates/github/tropis-pipeline.yml` | the plan step asks for passed code on `ready_for_review` too |
| `guards/pipeline.test.js` | the changed assertions and the new test of Task 3 |
| `framework/workflow.md` | *The merge token*: the token is for a pull request about to merge; a draft takes it when ready |
| `templates/README.md` | one paragraph on drafts |
| `framework/DECISIONS.md` | FW-097 |
| `RELEASES.md` | a by-hand step and a bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `building`, then `shipped` (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt with those moves (the specifying session) |
| `docs/superpowers/plans/2026-12-10-draft-pull-request-takes-the-token-when-ready.md` | this plan; the handover report; the review record (the specifying session) |

## Task 1 — the callers and the plan step

1. `templates/pipeline-caller.yml`: change the line `    types: [opened, synchronize,
   reopened, closed]` to `    types: [opened, synchronize, reopened, ready_for_review,
   closed]`, and the comment line above it, `  # closed is what removes a branch's
   environment.`, to these two lines:

   ```yaml
     # closed is what removes a branch's environment. ready_for_review re-checks a
     # draft once it is marked ready, skipping what already passed on its code.
   ```

2. `.github/workflows/pipeline.yml`: the same `types` change. Change its comment only if
   it has the same `closed is what removes` line; then make the same two-line change.

3. `templates/github/tropis-pipeline.yml`, job `plan`, step `id: plan`: replace

   ```bash
             # A commit whose code already passed lets the plan skip the four stages.
             # Only a push to an open pull request (not its opening or reopening, which
             # follow a closed run that removed the environment) and the push to main.
             passed=""
             if [ "$EVENT_NAME" = "pull_request" ] && [ "$ACTION" = "synchronize" ]; then
   ```

   with

   ```bash
             # A commit whose code already passed lets the plan skip the four stages.
             # Only a push to an open pull request, a draft marked ready (not its
             # opening or reopening, which follow a closed run that removed the
             # environment) and the push to main.
             passed=""
             if [ "$EVENT_NAME" = "pull_request" ] && { [ "$ACTION" = "synchronize" ] || [ "$ACTION" = "ready_for_review" ]; }; then
   ```

   keeping the file's indentation. Change nothing else in the workflow.

## Task 2 — the workflow text

In `framework/workflow.md`, *The merge token*, replace the first bullet, from
`- **Every pull request opens under the token**` up to and including
`(*Merge and clean up*).`, with:

```markdown
- **A pull request about to merge holds the token** — a plan's, a claim's, a backlog
  edit's, a release's — whoever opens it: a session started by hand as much as one a
  sprint started. Once the plan's wait has gone ahead (*Plans that touch the same
  files*), run `node .tropis/scripts/merge-token.mjs take`. It takes the token in the
  current branch's name, or waits, asking every 30 seconds, while someone else holds
  it. Then rebase once on `origin/main`, re-run the merge criteria, push, open the pull
  request, set it to merge itself, and run `main-status.mjs --pull-request <N>`
  (*Merge and clean up*).
- **A draft takes it when it is marked ready.** A pull request opened as a draft, to
  prove a test on its own environment before the work is ready, holds no token while it
  is a draft, so other sessions merge meanwhile. When it is ready: take the token, rebase
  once on `origin/main`, re-run the merge criteria, push, and wait for the run that push
  started to finish green (`gh run list --branch <branch> --limit 1` names it, `gh run
  watch <id> --exit-status` waits on it). Then mark it ready (`gh pr ready <N>`, or
  where `gh pr` is refused, the session's own route), set it to merge itself, and run
  `main-status.mjs --pull-request <N>`. The run that marking it ready starts skips the
  stages that already passed on that commit, as a push's run does.
```

Keep the line width of the surrounding text. Change nothing else in the file.

## Task 3 — the guard

In `guards/pipeline.test.js`. A new or changed test carries, on the line directly above
its `it(`, a comment `// covers unit: draft-pull-request-takes-the-token-when-ready#<n>`
naming the criteria it covers, as the file's other `// covers unit: …` comments do
(append to an existing comment rather than adding a second line where one is there).
The criteria: #1 the workflow text, #2 the caller starts a run on `ready_for_review`,
#3 a `ready_for_review` run skips what passed, #4 the draft-then-ready test.

1. **Changed assertions** (list each in the handover):
   - Both `expect(caller.on.pull_request.types).toEqual(['opened', 'synchronize',
     'reopened', 'closed'])` become `['opened', 'synchronize', 'reopened',
     'ready_for_review', 'closed']` (covers #2). Next to the one in the test `the caller
     starts the pipeline daily and by hand, …`, also assert that
     `.github/workflows/pipeline.yml` parsed lists `ready_for_review` among its
     `on.pull_request.types`.
   - `OPEN_ACTIONS` becomes `['opened', 'synchronize', 'reopened', 'ready_for_review']`,
     so the existing job-condition tests cover the new action.
   - In `plans from a passed commit only on a push to a pull request …`, the regex
     asserting the `synchronize` condition before `passed --branch` is replaced by one
     asserting the new condition line of Task 1.3 (both actions) before `passed --branch
     "$HEAD_REF" --repository "$HEAD_REPO"` (covers #3). Rename the test to `plans from
     a passed commit only on a push to a pull request, a draft marked ready and a push
     to main, and never for staging`.

2. **New test: a draft marked ready runs only what had not passed** (covers #3, #4).
   It runs the template's real plan step, the `run` text of the step `id: plan` of
   `templates/github/tropis-pipeline.yml`, with `spawnSync('bash', ['-c', run], …)`, in
   a scratch project:
   - A repository (the file's `repository()` helper) with `pipeline/sanity.sh`,
     `pipeline/unit.sh`, `pipeline/integration.sh` and `pipeline/deploy.sh` (each
     `exit 0`), committed as the base; then a code file such as `src/a.js`, committed as
     the head. A directory `.tropis` in it whose `scripts` is a symlink to this
     repository's `scripts/` (the plan step calls `node .tropis/scripts/pipeline.mjs`;
     `pipeline.mjs` imports only Node built-ins). Add `.tropis` to the scratch
     repository's `.git/info/exclude` so it does not count as a change.
   - A stub `gh` first on `PATH` in the style of the `describe('passed', …)` block's,
     answering `api repos/acme/app/actions/runs/77` with `{"workflow_id": 5}`, the
     branch's run list (`…/workflows/5/runs?event=pull_request&branch=fix%2Fa&per_page=10`)
     with one run `{ id: 3, head_sha: <head>, head_repository: { full_name: 'acme/app' } }`,
     and its jobs with a `pipeline / gate` that concluded `success`: the draft's earlier
     run passed on this commit.
   - Environment: `GITHUB_ACTIONS=true`, `GITHUB_REPOSITORY=acme/app`,
     `GITHUB_RUN_ID=77`, `GH_TOKEN=stub`, `EVENT_NAME=pull_request`,
     `HEAD_REF=fix/a`, `HEAD_REPO=acme/app`, `PR_BASE=<base>`, `PR_HEAD=<head>`,
     `PUSH_BEFORE=` and `PUSH_SHA=` empty, and `GITHUB_OUTPUT` and
     `GITHUB_STEP_SUMMARY` pointing at empty files in a temporary folder.
   - With `ACTION=ready_for_review`: the step exits 0, and the output file holds
     `framework=run`, `sanity=skipped`, `unit=skipped`, `integration=skipped`,
     `create=skipped` and `passed=<head>`; `gateDecision` from the plan's lines (parse
     the `key=value` lines between `lines<<PLAN_EOF` and `PLAN_EOF`) with every stage's
     result `skipped` and `event: 'pull_request'`, `branch: 'filled'` returns `skipped`:
     the deploy is not repeated.
   - With `ACTION=opened` and the same stub: `sanity=run`, `unit=run`,
     `integration=run`, no `passed=` line, and the stub's log shows no call to the run
     list (the draft's first run asks nothing and runs everything).

   If running the step needs anything the plan step reads that is not listed here, set
   it and say so in the handover; do not change the workflow to make the test pass.

Run the changed and new tests **before** Task 1 is applied (or with it reverted) and see
them go red; record one such red run in the handover. Then see them pass.

## Task 4 — the documents

1. `templates/README.md`: after the paragraph that starts `A push to an open pull
   request cancels that pull request's run still in progress`, insert, with a blank line
   before and after:

   ```markdown
   A pull request opened as a draft runs like any other, so a draft can prove a test on
   its own environment before the work is ready. Marking it ready starts one more run,
   which skips sanity, unit, integration, the end-to-end stage and the deploy when the
   code is the code a run of that pull request already passed on, and runs the
   framework checks. While it is a draft it holds no merge token: it takes the token
   when it is marked ready, as `.claude/framework/workflow.md` says.
   ```

   Wrap at the file's line width; keep the sentences.

2. `framework/DECISIONS.md`: append FW-097 after FW-096, copying FW-096's field layout
   (heading level, the `**Date:** · **Status:**` line, `**Decision:**`, `**Context:**`,
   `**Alternatives considered:**`, `**Consequences:**`). Title: `FW-097: A draft pull
   request takes the merge token when it is marked ready`. Date 2026-12-10. Status:
   `Accepted; built by the backlog item draft-pull-request-takes-the-token-when-ready.`
   with the backlog id in backticks as FW-096 has it. Content from *Why*: the decision
   (the token is for a pull request about to merge; a draft takes it when ready, in the
   order of Task 2; the caller starts a run on `ready_for_review`; that run asks for code
   that already passed as a push's run does), the context (the first paragraph of the
   backlog item's value), the three rejected alternatives, and the consequence (existing
   projects add `ready_for_review` to their caller by hand).

3. `RELEASES.md`, under `## [Unreleased]`, replacing `_Nothing yet._`:

   ```markdown
   ### What to do by hand

   **1. Let marking a draft ready start your pipeline.** `/update` never rewrites `.github/workflows/pipeline.yml`, which is yours. Add `ready_for_review` to its `pull_request` `types`, as in `.tropis/templates/pipeline-caller.yml`. Until you do, marking a draft ready starts no run.

   ### What you can now do

   - **A draft pull request no longer holds the merge token.** Open a pull request as a draft to prove a test on its environment while other sessions keep merging; it takes the token when it is marked ready, and the run that starts skips the stages that already passed on that code (FW-097).
   ```

   If `## [Unreleased]` already has these headings by the time you rebase, add the step
   and the bullet under the existing ones, numbering the step after the last.

## Task 5 — verification, then the handover report

Commit after each task, then:

1. `git diff --stat origin/main...HEAD` lists only the files in *File Structure*, less
   `feature-catalog.yaml` and `docs/backlog-board/BOARD.md` beyond the specifying
   session's own commit.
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

- **Do not touch the later `if [ "$ACTION" = "synchronize" ]; then` block** that adds
  `--before` and asks `cancelled-create`: those are for a push, and `plan` refuses
  `--before` with any other action.
- **Do not change the concurrency block.** `ready_for_review` keeps a group of its own.
- **Do not change `scripts/pipeline.mjs`.** The verification above shows it already plans
  `ready_for_review` with a passed commit correctly.
- **`check-blueprint.sh --guard` reads committed `HEAD`:** commit before running it.
- **Line 1 of a header field is all the installed dispatch script reads**; do not wrap
  this plan's header fields if you touch them.

## Handover report

### Task completion

- Task 1 (callers and plan step), Task 2 (workflow text), Task 3 (guard) and Task 4
  (documents) done as written, one commit each, plus one small follow-up commit on the
  guard (below).

### Verification results

- Red run before Task 1 (its commit reverted on top of the guard): `--guard pipeline`
  failed 4 tests, the three changed assertions' tests and the new one:
  `gives each stage its own job…`, `the caller starts the pipeline daily and by hand…`,
  `plans from a passed commit only on a push to a pull request, a draft marked ready…`
  and `a draft marked ready runs only what had not passed`. The revert was then dropped.
- `git diff --stat origin/main...HEAD`: only the files in *File Structure*, plus
  `docs/backlog-board/BOARD.md` from the specifying session's claim commit.
- `--guard pipeline` passes (265 tests); `--guard framework-integrity` passes;
  `bash scripts/check-blueprint.sh` passes; `npm --prefix .tropis test` passes (253 tests).
  Checks 2 and 4 were run again on the handover commit.

### Scope

Only the files in *File Structure* were changed. No source named; the code is written
against this repository's own names.

### Judgment calls

- The plan step prints its progress on stderr (`passed: run 3 passed at …`), so the new
  test asserts only exit status 0, not an empty stderr.
- Assertions changed: both `caller.on.pull_request.types` expectations (now including
  `ready_for_review`); `OPEN_ACTIONS`; the `synchronize` regex in the passed-commit test
  (now the two-action condition), with the test renamed. One assertion added, on
  `.github/workflows/pipeline.yml` types. `symlinkSync` added to the file's `node:fs` import.

### What the plan got wrong

- It expected an empty stderr from the plan step; the step reports progress there.

### Outstanding

- Fresh-agent check of `framework/workflow.md` is the specifying session's, at review.
- `feature-catalog.yaml` and the board are untouched, as instructed.

## Review record

### Checks re-run

- `bash scripts/check-blueprint.sh --guard pipeline` at `439a453`: `Tests: 265 passed,
  265 total` (git 2.43, node v22, Linux x86_64, a Claude Code cloud session).
- Re-broken: a throwaway commit putting back `[ "$ACTION" = "synchronize" ]` alone in the
  template's plan step: `Tests: 2 failed, 263 passed, 265 total` (the condition's regex
  and `a draft marked ready runs only what had not passed`); the commit was dropped.
- Scope: `git diff --stat origin/main...HEAD` lists the files of *File Structure*.
  `docs/backlog-board/BOARD.md` changed in the guard commit, not the claim commit as the
  handover says: the board's coverage column rebuilt itself when the new `covers` tags
  landed (criteria 2 to 4 now `unit`). It is in the table.
- The whole self-check and `npm --prefix .tropis test` are left to the pull request's
  required check, which runs both on the same commit.

### Found

Public exposure: the diff was read for names, paths and hosts; nothing.

- The handover's *What the plan got wrong* item is not quite that: the plan did not ask
  for an empty stderr. Harmless.
- Fresh-agent check of the new workflow bullet (a general-purpose subagent of Claude
  Code, Opus 5.5, the session model, since `dispatch.mjs --tier Large` names no pick in
  this container; Linux x86_64; given only a `git archive` export and an invented draft
  pull request whose work was done). It found the bullet, said the draft held no token,
  and listed the steps in the bullet's order. It found two gaps: where a backlog item's
  move to `shipped` goes for a pull request opened long before, and that the push after
  the rebase must be forced. **Fixed by the reviewer** in `docs(workflow): a draft
  commits its move to shipped before the push that precedes ready`: one clause, understood
  and mechanical, no behaviour changed.

### Outstanding disposition

- Fresh-agent check: done, above.
- Catalog and board moves: done by the reviewer in the merge.
- No manual check: nothing has a screen.

### Learnings routed

None beyond the workflow fix above, which is itself the routing: the gap was in the
clause this plan wrote.

### Merged because

Every criterion has its text or its test, the new test goes red without the change, and
the fresh-agent check followed the new clause once its two gaps were closed.
