# A new push to a pull request cancels the run it replaces — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a push to an open pull request cancels that pull request's run still in
progress for an earlier push, and nothing else is ever cancelled; an environment whose
creation that cancel cut short is created by the next run.

**Backlog item:** `a-superseded-pull-request-run-is-cancelled` in `feature-catalog.yaml`
(type improvement). No spec: the backlog item, its comment, and this plan.

**One plan:** what becomes true is one sentence — a pull request's superseded run stops
when a newer push arrives, without losing the environment it was creating.

**Model tier: Medium.** The workflow text, the decision rule and the documents are given
verbatim; the executor writes one lookup function in `scripts/pipeline.mjs` to a stated
contract, and its guard cases.

**Merge authority: parent review.** The specifying session reviews, opens the pull
request, moves the backlog item to `shipped` and merges. Stop after Task 5. Do not open
a pull request, edit `feature-catalog.yaml` or merge.

**Merges after:** sprint-status-shows-an-idle-team-member, deciding-and-framework-checks-share-one-job, billed-ci-minutes-per-merged-pull-request

**No fresh-agent check is owed:** the plan changes no rule and no framework document
that instructs an agent (`framework/DECISIONS.md` gains a record, which instructs
nobody; `templates/README.md` is the operator guide). **No manual check is owed:**
nothing has a screen. The reviewer observes the cancel on this repository's own pull
request (*Task 5*).

## Why

Every push to an open pull request starts a full run of `.github/workflows/pipeline.yml`,
and the run for the push before it carries on to the end, end-to-end stage included,
though its result no longer decides anything: the host's required check is read on the
pull request's head commit, which only the newest run tests. The first adopter built a
cancel in its own caller workflow on 2026-11-09; a second project set up from Tropis ran
every superseded run to its end. `rules/tests.md` already carries the rule a cancel
needs (*A suite that writes to shared services keeps its record of what it wrote off
the runner*).

### Where the cancel goes: the caller, at workflow level

**Chosen:** a workflow-level `concurrency` block in the caller,
`templates/pipeline-caller.yml` (and this repository's own caller,
`.github/workflows/pipeline.yml`):

- A `synchronize` event of a pull request joins the group
  `<workflow>-pull-request-<number>` with `cancel-in-progress: true`, so it cancels that
  pull request's run in progress for an earlier push, and only that.
- Every other event — `opened`, `reopened`, `closed`, a push to the main branch, the
  schedule, a run by hand — gets a group of its own, keyed on `github.run_id`, which no
  other run shares. So it is never cancelled, never waits, and cancels nothing. (Two
  runs in one group also replace each other while *pending*, whatever
  `cancel-in-progress` says; a group of one cannot.)
- Turning the cancel off is one place: delete the block. The comment beside it says so
  and names the rule on keeping a suite's record off the runner.

**Rejected:**

- **A `concurrency` block in the called workflow, `tropis-pipeline.yml`.** It would reach
  every project on update with no step by hand, but the switch would then sit in a file
  the project does not own: a project whose stage cannot survive a cancel would have to
  copy the whole pipeline to turn it off. Whether a workflow-level block in a called
  workflow governs the caller's run is also not settled by recall, and this design does
  not depend on it.
- **One group for every event of a pull request, cancelling only on `synchronize`.**
  `closed` would then wait behind a running push's run, and a pending `opened` or
  `closed` run would be replaced by a newer one, which the second criterion forbids.

**Consequence, accepted:** the caller is the project's, and `/update` never rewrites an
existing one. A project set up before this adds the block by hand; the release notes
give it (Task 4). New projects get it from the template at bootstrap.

### The required check

The gate keeps `always()`. A cancelled run still runs its gate, which finds the stages
cancelled and fails, on the superseded commit, which is no longer the pull request's
head: it holds nothing. Changing it to `!cancelled()` would skip the gate in a run
cancelled by hand on the *newest* commit, and GitHub reports a skipped required job as
passing — auto-merge would then merge untested code. The one minute the cancelled gate
costs is the price of that.

### The environment a cancel cut short (FW-079)

`createDecision` creates the environment on `synchronize` only when the pull request
was prose before the push (or cannot be told), "since otherwise the environment exists".
A cancel breaks that: when the push that first gave a prose pull request other changes
has its run cancelled — during `plan`, or during `branch-create` — the next push sees a
pull request that was not prose before it and creates nothing, and no later push ever
does.

**Chosen:** on `synchronize`, when the decision would otherwise be `skipped`, it is `run`
when GitHub does not show the environment as created. A new command
`pipeline.mjs cancelled-create --branch <ref> --repository <owner/name> [--summary <file>]`
walks this branch's earlier pull request runs of the same workflow, newest first, the
current run excluded:

- a run with a job named `branch-create` (or ending `/ branch-create`) that concluded
  `success` → the environment was created: answer *no*;
- otherwise, a run that was cancelled or has not completed (`conclusion` `cancelled`, or
  `status` not `completed`) → it says nothing; look at the next older one;
- otherwise (a run that completed and was not cancelled) → the rule as before holds from
  that run on: answer *no*;
- no run left in the page → answer *yes*.

It prints `yes` on stdout for *yes* and nothing for *no*. Where GitHub cannot answer, it
answers *yes* and warns, naming the permission, since `create.sh` must succeed when run
again (`templates/README.md`) and a missing environment is worse than one job. The plan
step passes `--cancelled-create` to `pipeline.mjs plan` when it printed `yes`, and
`createDecision` takes it.

**Rejected:** creating on every push of a pull request that is not prose (one job per
push, undoing FW-079's saving); retrying only when the immediately previous run's
`branch-create` was cancelled (a run cancelled during `plan` has no `branch-create`
result to read, and its successor would still skip).

## What the specifying session verified on 2026-12-05, against `origin/main` at `8933312`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- `templates/pipeline-caller.yml`: `name: Pipeline`, then `on:` (push to `main`;
  `pull_request` types `[opened, synchronize, reopened, closed]`; `schedule`;
  `workflow_dispatch`), then `jobs:` with the one job `pipeline` calling
  `./.github/workflows/tropis-pipeline.yml`. No `concurrency`.
- `.github/workflows/pipeline.yml` (this repository's own caller): the same, without
  `schedule` and `workflow_dispatch`.
- `templates/github/tropis-pipeline.yml`: the `plan` job's step `id: plan` builds
  `pr_args` (with `--action "$ACTION"`, and on `synchronize` `--before "$PUSH_BEFORE"`)
  and calls `pipeline.mjs plan`. It already calls `pipeline.mjs passed --branch
  "$HEAD_REF" --repository "$HEAD_REPO" --summary "$GITHUB_STEP_SUMMARY"` on
  `synchronize`. The job's permissions include `actions: read`. The `gate` job's `if`
  starts `${{ always() &&`.
- `scripts/pipeline.mjs`: `createDecision({ branch, action, prose, proseBefore })`
  (~line 249); `findPassed` (~line 1588) shows how to ask GitHub inside Actions
  (`askGitHub`, `GITHUB_ACTIONS`, `GITHUB_REPOSITORY`, `GITHUB_RUN_ID`, the run's
  `workflow_id`, `runsFromRepository`, `passedWarning`, the `PASSED_ACTIONS` permission
  string); `parsePlanArgs` (~line 468) parses `plan`'s options; the `plan` command block
  (~line 1855) calls `createDecision`; `commandList` (~line 1741) lists commands for
  other hosts.
- `guards/pipeline.test.js`: the `describe('GitHub workflow', …)` block (~line 2975)
  reads the caller and the pipeline as YAML; a `holds(condition, event, action = '',
  outputs = {})` helper evaluates job conditions; `createDecision` has unit cases.
- The last decision record is FW-089; this plan adds FW-090.

---

## Delivers

a-superseded-pull-request-run-is-cancelled

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-cancel-superseded-exec -b plan/a-superseded-pull-request-run-is-cancelled origin/main` |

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
| `templates/pipeline-caller.yml` | the `concurrency` block |
| `.github/workflows/pipeline.yml` | the same block (this repository's own caller) |
| `templates/github/tropis-pipeline.yml` | the plan step asks `cancelled-create` on `synchronize` and passes `--cancelled-create` |
| `scripts/pipeline.mjs` | `createDecision`'s `cancelledCreate`; `plan --cancelled-create`; the `cancelled-create` command and its lookup |
| `guards/pipeline.test.js` | the cases of Task 3 |
| `templates/README.md` | the paragraph of Task 4 |
| `framework/DECISIONS.md` | FW-090; an amendment line under FW-079 |
| `RELEASES.md` | a by-hand step and a bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `building`, then `shipped` (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt with those moves (the specifying session) |
| `docs/superpowers/plans/2026-12-05-a-superseded-pull-request-run-is-cancelled.md` | this plan; the handover report |

## Task 1 — the callers

In `templates/pipeline-caller.yml`, between the `on:` block (after `workflow_dispatch:`)
and `jobs:`, insert, with one blank line before and after:

```yaml
# A push to an open pull request cancels that pull request's run still in progress
# for an earlier push. Every other event gets a group of its own, so it is never
# cancelled and cancels nothing. To turn the cancel off, delete this block: do so
# when a stage cannot survive a cancel, and read "A suite that writes to shared
# services keeps its record of what it wrote off the runner" in
# .claude/rules/tests.md first.
concurrency:
  group: ${{ github.workflow }}-${{ github.event_name == 'pull_request' && github.event.action == 'synchronize' && format('pull-request-{0}', github.event.pull_request.number) || github.run_id }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' && github.event.action == 'synchronize' }}
```

In `.github/workflows/pipeline.yml`, insert the same block, character for character,
between the `on:` block (after the `pull_request:` types line) and `jobs:`.

## Task 2 — the plan job and `pipeline.mjs`

1. `scripts/pipeline.mjs`, `createDecision`: add the input `cancelledCreate = false`, and
   on `synchronize` return `'run'` when `proseBefore !== false || cancelledCreate`. Update
   its doc comment: a push also creates it when an earlier run's creation may have been
   cancelled (FW-090). Every other branch of the function is unchanged.

2. `plan` takes a flag `--cancelled-create` (no value), parsed in `parsePlanArgs`,
   accepted only together with `--action synchronize` (otherwise exit 2 with a usage
   line in the style of the existing ones), and passed to `createDecision`.

3. A command `cancelled-create --branch <ref> --repository <owner/name> [--summary <file>]`,
   dispatched beside `passed` in the command block:
   - Wrong or missing options: stderr usage line, exit 2.
   - Not in GitHub Actions (`GITHUB_ACTIONS !== 'true'`), or `GITHUB_REPOSITORY` /
     `GITHUB_RUN_ID` unset: print nothing on stdout, a `cancelled-create: …` line on
     stderr saying why, exit 0.
   - Branch slot not `filled` (`branchSlot(projectRoot())`): print nothing, a line saying
     so, exit 0, and ask GitHub nothing.
   - Otherwise, ask GitHub as `findPassed` does: the current run's `workflow_id`, then
     `repos/<repo>/actions/workflows/<id>/runs?event=pull_request&branch=<ref>&per_page=10`,
     keep `runsFromRepository(runs, repository)`, drop the run whose `id` is
     `GITHUB_RUN_ID`, and decide with a new exported pure function
     `cancelledCreateDecision(runs, jobsOf)` implementing the walk of *Why* (returns
     `{ cancelled: boolean, line: string }` or `{ error, permission? }` where `jobsOf`
     errs). Name match for the job: `name === 'branch-create'` or
     `String(name).endsWith('/ branch-create')`.
   - On an answer GitHub could not give: print `yes`, and on stderr (and appended to the
     summary file when given, as `passedCommand` does with its `> [!WARNING]` block) a
     warning that the pipeline could not ask GitHub whether an earlier run's creation of
     the environment was cancelled, so it creates the environment again, and that the
     job's token needs `actions: read` (reuse the wording pattern of `passedWarning`).
   - Every outcome writes one `cancelled-create: …` line on stderr (and to the summary
     when given) saying what was found, naming the run it decided on.
   - Exit 0 in every case but a usage error.

4. `templates/github/tropis-pipeline.yml`, the `plan` job's step `id: plan`: inside the
   existing `if [ "$ACTION" = "synchronize" ]; then` block that adds `--before`, after the
   `pr_args+=(--before "$PUSH_BEFORE")` line, add:

   ```bash
              # A cancelled earlier run may have cut its creation of the environment short.
              cancelled_create=$(node .tropis/scripts/pipeline.mjs cancelled-create --branch "$HEAD_REF" --repository "$HEAD_REPO" --summary "$GITHUB_STEP_SUMMARY")
              if [ "$cancelled_create" = "yes" ]; then
                pr_args+=(--cancelled-create)
              fi
   ```

   (indentation matching the surrounding lines). Change nothing else in the workflow.

Leave `commandList` unchanged: hosts other than GitHub get no cancel from this plan.

## Task 3 — the guard

In `guards/pipeline.test.js`, each new or changed test tagged on the line directly above
its `it(` as the file's other `// covers unit: …` comments are, with the criteria it
covers (`a-superseded-pull-request-run-is-cancelled#1` … `#6`):

1. **The caller cancels only a push's superseded run** (covers #1, #2): parse
   `templates/pipeline-caller.yml`; assert `concurrency.group` and
   `concurrency['cancel-in-progress']` equal the strings of Task 1; with `holds`, assert
   `cancel-in-progress` holds for `pull_request`/`synchronize` and for nothing else among
   `pull_request` × `opened|reopened|closed`, `push`, `schedule`, `workflow_dispatch`;
   assert the group expression contains `github.run_id` as the fallback and
   `github.event.pull_request.number` in the synchronize branch. Assert
   `.github/workflows/pipeline.yml` parses to the same `concurrency` object. (If `holds`
   cannot evaluate `format(…)` or `||` between strings, evaluate only
   `cancel-in-progress` with it and assert the group by string; say so in the handover.)
2. **The comment beside it points at the rule** (covers #5): the caller's text contains
   `delete this block` and `keeps its record of what it wrote off the runner`, and
   `rules/tests.md` contains the bullet whose bold lead is `A suite that writes to shared
   services keeps its record of what it wrote off the runner.`
3. **The gate still runs in a cancelled run** (covers #3): `jobs.gate.if` starts
   `${{ always() &&` (an existing assertion may already cover it; tag it rather than
   duplicate it, and say which in the handover).
4. **`createDecision`** (covers #4): on `synchronize`, `proseBefore: false` with
   `cancelledCreate: true` → `run`; with it false or absent → `skipped` as before; a prose
   pull request stays `skipped` with it true; `opened`, `reopened`, `closed` are
   unchanged by it.
5. **`cancelledCreateDecision`** (covers #4): newest run with a successful
   `pipeline / branch-create` → `cancelled: false`; newest run cancelled, the next older
   with a successful create → `false`; newest cancelled, next older completed `success`
   with no create job (or a skipped one) → `false`; newest cancelled with its
   `branch-create` `cancelled`, and no other run → `true`; a run `in_progress` treated as
   cancelled; empty list → `true`; a `jobsOf` error → `{ error, permission }`.
6. **`plan --cancelled-create`** (covers #4): in a temporary repository with a filled
   branch slot (the file's existing helpers), `plan --action synchronize --before <sha>
   --cancelled-create` where the pull request was not prose before prints `create=run`,
   and without the flag `create=skipped`; the flag without `--action synchronize` exits
   2.
7. **The command outside Actions** (covers #4): `cancelled-create --branch x
   --repository o/r` with `GITHUB_ACTIONS` unset prints nothing on stdout and exits 0;
   missing `--repository` exits 2.
8. **The workflow passes the flag only on synchronize** (covers #4): the step
   `id: plan`'s `run` text contains the `cancelled-create` call and
   `pr_args+=(--cancelled-create)`, both after `if [ "$ACTION" = "synchronize" ]; then`
   and before that block's `fi`.

Run the new and changed tests **before** Tasks 1–2 are applied (or with them reverted)
and see them go red; record one such red run in the handover. Then see them pass.

## Task 4 — the documents

1. `templates/README.md`: after the paragraph that starts `A pull request whose files are
   all prose or framework`, insert a paragraph:

   ```markdown
   A push to an open pull request cancels that pull request's run still in progress for
   an earlier push, through the `concurrency` block in `.github/workflows/pipeline.yml`.
   Opening, reopening and closing a pull request, a push to the main branch and the
   scheduled and by-hand sweeps are never cancelled. The pull request's required check
   comes from the newest run; a cancelled run's gate fails on a commit that is no longer
   the pull request's head, and holds nothing. When the cancel cut short the creation
   of the environment, the next push creates it. A stage cancelled mid-run gets no
   teardown: if one of yours writes to a shared service, keep its record of what it
   wrote off the runner, as the tests rule says, or delete the block to turn the cancel
   off.
   ```

   Wrap at the file's line width; keep the sentences.

2. `framework/DECISIONS.md`: append FW-090 after FW-089, copying FW-089's field layout
   (heading level, `**Date:** · **Status:**` line, and its field names). Content: the
   decision (the caller's workflow-level block as in *Why*; `cancelled-create` and
   `createDecision`'s new input), the context (the backlog item's value and comment),
   the rejected alternatives of *Why* (called-workflow block; one group per pull
   request; gate on `!cancelled()`; create on every push; look only at the previous
   run), and the consequence (existing projects add the block by hand). Status line:
   `Accepted; built by the backlog item a-superseded-pull-request-run-is-cancelled.
   Amends FW-079: a push also creates the environment when an earlier run's creation
   may have been cancelled.` Under FW-079, after its existing `**Amended …**` lines if
   any (else directly under its heading's record, in the same form as the
   `**Amended 2026-11-15** — …; FW-079.` lines elsewhere in the file), add
   `**Amended 2026-12-05** — a push also creates the environment when GitHub does not
   show an earlier run's creation finishing; FW-090.`

3. `RELEASES.md`, under `## [Unreleased]` (replacing `_Nothing yet._`):

   ```markdown
   ### What to do by hand

   **1. Add the cancel to your pipeline's caller.** `/update` never rewrites `.github/workflows/pipeline.yml`, which is yours. Copy the `concurrency` block, with its comment, from `.tropis/templates/pipeline-caller.yml` into it, between `on:` and `jobs:`. Until you do, every superseded run still runs to its end. Leave it out if a stage of yours cannot survive a cancel.

   ### What you can now do

   - **A new push to a pull request cancels the run it replaces**, so the minutes stop going to runs whose result no longer decides anything. Opening, reopening and closing a pull request, pushes to the main branch and the sweeps are never cancelled, and an environment whose creation a cancel cut short is created on the next push. Deleting the block turns it off (FW-090).
   ```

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

The reviewer then opens the pull request and, while its run is in progress, pushes one
more commit (the review record), and reads with `gh api` that the earlier run concluded
`cancelled` and the newer one ran: this repository's own caller carries the block from
the pull request's head.

## Traps

- **Do not change the gate's `always()`** (*Why*, *The required check*).
- **Do not put `concurrency` in `tropis-pipeline.yml` at workflow level**, and do not
  touch the job-level `tropis-env-…` and `tropis-branch-sweep-…` groups: they serialise
  environment work and must not cancel.
- **The group's fallback must be unique per run** (`github.run_id`): a constant fallback
  makes the main branch's pushes replace each other while pending.
- **`cancelled-create` must never fail the plan job**: it exits 0 except on a usage
  error, and the workflow does not `set +e` around it.
- **`check-blueprint.sh --guard` reads committed `HEAD`:** commit before running it.
- **Line 1 of a header field is all the installed dispatch script reads**; do not wrap
  this plan's header fields if you touch them.

## Handover report

### Task completion

- **Task 1 — the callers:** done. The block is in `templates/pipeline-caller.yml` (after
  `workflow_dispatch:`) and, character for character, in `.github/workflows/pipeline.yml`
  (after the `pull_request:` types line). Commit `feat(pipeline): a push to a pull
  request cancels the run it replaces`.
- **Task 2 — the plan job and `pipeline.mjs`:** done. `createDecision` takes
  `cancelledCreate`; `plan --cancelled-create` (refused with exit 2 and `plan:
  --cancelled-create is for --action synchronize` otherwise); the `cancelled-create`
  command, with the exported pure `cancelledCreateDecision(runs, jobsOf)`; the plan
  step's five lines inside the `synchronize` block. `commandList` unchanged. Commit
  `feat(pipeline): a push creates the environment a cancelled run did not finish
  creating`.
- **Task 3 — the guard:** done, the eight items as seven new tests plus one tag and one
  added assertion on an existing test (see *Judgment calls*). Commit `test(pipeline):
  guard the cancel of a superseded pull request run`.
- **Task 4 — the documents:** done: the `templates/README.md` paragraph, FW-090 and the
  FW-079 amendment line, the `RELEASES.md` by-hand step and bullet. Commit `docs: record
  and explain the cancel of a superseded pull request run`.
- **Task 5 — verification and this report:** done; no step needed the developer. The
  pull request, the observed cancel and the backlog move are the reviewer's.

### Verification results

Run with git 2.43.0, node v22.23.5, Jest from the self-check's own install, on Linux
x86_64, in a Claude Code cloud session.

- **Red before the work.** The new tests were committed alone as a throwaway commit on
  top of `origin/main` (later dropped). `bash scripts/check-blueprint.sh --guard
  pipeline` first failed to load the suite (`SyntaxError: The requested module
  '../scripts/pipeline.mjs' does not provide an export named 'cancelledCreateDecision'`);
  with a second throwaway commit adding a stub export `cancelledCreateDecision() {
  return {}; }` it printed `Tests: 7 failed, 237 passed, 244 total`, the seven being:
  `createDecision after a cancelled run › creates on a push when …`,
  `plan --cancelled-create › creates on a push to a pull request that was not prose
  before only with the flag …`, `cancelled-create › walks back past cancelled runs …`,
  `cancelled-create › prints nothing and exits 0 outside GitHub Actions …`,
  `GitHub workflow › the caller cancels a pull request's run in progress …`,
  `GitHub workflow › the caller says beside the cancel how to turn it off …`,
  `GitHub workflow › the plan step asks whether a cancel cut the creation short …`.
  The gate assertion (#3) passed red too, as expected: `always()` is already there.
- **1. Scope:** `git diff --stat origin/main...HEAD` (before this report's commit):
  `.github/workflows/pipeline.yml | 10`, `RELEASES.md | 8`,
  `docs/backlog-board/BOARD.md | 12`, `framework/DECISIONS.md | 60`,
  `guards/pipeline.test.js | 139`, `scripts/pipeline.mjs | 145`, `templates/README.md |
  11`, `templates/github/tropis-pipeline.yml | 5`, `templates/pipeline-caller.yml | 10`;
  `9 files changed, 387 insertions(+), 13 deletions(-)`.
- **2.** `bash scripts/check-blueprint.sh --guard pipeline`: `Tests: 244 passed, 244
  total` / `Guard pipeline passed against a clean composed project.`
- **3.** `bash scripts/check-blueprint.sh --guard framework-integrity`: `Guard
  framework-integrity passed against a clean composed project.`
- **4.** `bash scripts/check-blueprint.sh`: exit 0, `Self-check passed: every guard
  caught its defect, the clean baseline passed, and the framework repository's own guards
  passed.`
- **5.** `npm --prefix .tropis test` (after `npm --prefix .tropis ci` in the worktree):
  exit 0, `Test Suites: 14 passed, 14 total`, `Tests: 243 passed, 243 total`.
- **Command smoke test (not committed):** with a stub `gh` first on `PATH` and
  `GITHUB_ACTIONS=true`, `cancelled-create --branch fix/a --repository acme/app` over
  runs 77 (current, in progress, excluded), 76 (cancelled, `branch-create` cancelled)
  and 75 (success) printed nothing on stdout and `cancelled-create: run 75 created the
  environment` when 75's `branch-create` succeeded, and `cancelled-create: run 75
  finished without a cancel, so the push decides as before` when 75 had no create job;
  with a run id the stub did not answer, it printed `yes`, the `could not ask GitHub …;
  the environment is created again` line and the `actions: read` warning, exit 0 in each.
- Checks 2 and 4 are run again on this report's commit; results in *Outstanding* only if
  they differ (they did not, or this line would say so).

### Scope

Worktree used: `../tropis-cancel-superseded-exec` (a sibling of the main checkout),
branch `plan/a-superseded-pull-request-run-is-cancelled` from `origin/main` at
`6c6135b`. Every file in the diff is in *File Structure*. `docs/backlog-board/BOARD.md`
is in the diff because the repository's pre-commit hook rebuilds and stages it: the
first commit carried the board showing criteria 1–5 covered by `unit` (the test file's
`// covers unit:` tags were in the working tree then). `feature-catalog.yaml` is
untouched.

### Judgment calls

- **The group is asserted by its text, `cancel-in-progress` with `holds`.** `holds`
  cannot evaluate `format(…)`, so the test checks the group string, splits it on ` || `
  and asserts the synchronize branch names `github.event.pull_request.number` and the
  fallback is `github.run_id }}`.
- **#3 is tagged on the existing first `GitHub workflow` test** (`gives each stage its
  own job, …`), whose assertion `toContain('always()')` covered it only loosely; one
  assertion was added there, that `jobs.gate.if` starts with `${{ always() &&`. No
  existing assertion was changed.
- **The warning is given on every failure to ask, not only a refused request**: the
  plan says to warn on any answer GitHub could not give, and every request here needs
  `actions: read`, so a malformed answer names it too.
- **Not a git repository, or a branch slot that is not `filled` (an error included),
  answers no** with a line, and asks GitHub nothing; the plan job's own slot check fails
  the run for a half-filled slot anyway.
- **`plan --cancelled-create` with no `--action` at all exits 2** with the same line; the
  guard covers that too.
- Source: written against this repository's own `findPassed`/`passedCommand` and
  `firstGreenRun`; no outside source.

### What the plan got wrong

- **Task 3 item 2's check could not pass as written:** the bold lead in `rules/tests.md`
  wraps after "off the", so the file does not contain the one-line string. The test
  collapses whitespace before matching, with a comment saying why.
- **Task 3 item 8's "before that block's `fi`"** needed the `fi` at the block's own
  indentation; YAML strips the block's base indentation, so the test reads the
  indentation of the `if` line rather than a fixed count of spaces.
- Nothing else: every other claim of *What the specifying session verified* held.

### Outstanding

- The reviewer's observation of a cancel on this repository's own pull request (*Task
  5*): only possible once the pull request is open. Its run uses the installed release's
  `.github/workflows/tropis-pipeline.yml`, which does not call `cancelled-create`, so
  only the caller's block is exercised there.
- `cancelled-create` against GitHub itself was exercised only through a stub `gh`; the
  first real `synchronize` run in a project with a filled branch slot is its first live
  use.
- Criterion 6 is covered by the release notes, not a test, so the board shows it as a
  gap.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22, git 2.43, Linux
x86_64), after rebasing on `origin/main` at `cb4a9a6`.

- `bash scripts/check-blueprint.sh`: `Self-check passed`. `npm --prefix .tropis test`:
  14 suites, 247 tests passed.
- `git diff --stat origin/main...HEAD`: the files of *File Structure*, the backlog and
  the board included.
- The red run before the change is the executor's, in its handover: 7 new cases failed
  against a stub export.

### Found

Public exposure: read the whole diff for people's, customers' and projects' names, home
paths and hostnames; nothing found.

The callers, the plan step, `cancelledCreateDecision` and the command match the plan;
the gate keeps `always()`. The executor's two unplanned choices are sound: the warning
names `actions: read` on any failure to ask, and a project without a filled branch slot
asks GitHub nothing.

Fixed on review, mechanically, in the rebase onto the main branch, which had taken the
plans this one merged after:

- FW-090 to FW-093 had been taken meanwhile, so this plan's record is **FW-094**, and the release note, the amendment under FW-079 and the comment on
  `createDecision` say so. The plan's text above still says FW-090; it is the plan as
  dispatched.
- `scripts/pipeline.mjs`: the plan command now takes `event` from `planOpts`
  (deciding-and-framework-checks-share-one-job); the destructuring keeps that and adds
  `cancelled-create`.
- `guards/pipeline.test.js`: the workflow test carries both backlog items' tags on one
  `// covers unit:` line.
- `RELEASES.md`: this item's by-hand step and bullet sit above the bullets already under
  `## [Unreleased]`, under a `### What you can now do` heading.
- The board was rebuilt from the backlog rather than merged.

### Observed on this pull request

This repository's own caller carries the block from the pull request's head. Pull
request #411 opened at `cb3d5dc` (run 47549513771); a push of `83206f9` started run
47549529371 while that one was in progress, and the opening run was not cancelled. This
commit is a second push, made while run 47549529371 was in progress.

### Outstanding disposition

- The backlog item moves to `shipped` in this pull request (FW-089): done.
- Criterion 6 has no test: the release notes carry the by-hand step, which is how this
  criterion is met.

### Learnings routed

No durable change. The plan's open question — whether a block in the called workflow
governs the caller's run — was avoided rather than answered, and FW-093 says so.

### Merged because

Criteria 1 to 5 each have a guard case tagged to it, the cases went red without the
change, and criterion 6 is the release notes' by-hand step.
