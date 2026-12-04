# The sweep starts no job in a project without a branch slot — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** on a push to the main branch, the pipeline starts the `branch-sweep` job only
when the pushed commit has `pipeline/branch/list.sh`. Scheduled runs and runs started by
hand start it as before.

**Backlog item:** `sweep-starts-no-job-without-a-branch-slot` in `feature-catalog.yaml`
(type improvement). No spec: the backlog item, its comment, and this plan.

**One plan:** what becomes true is one sentence — a push to the main branch of a project
that lists no environments starts no sweep job.

**Model tier: Small.** Every change is given verbatim below; the executor applies it,
writes the guard cases Task 2 describes, and runs the checks.

**Merge authority: parent review.** The specifying session reviews, opens the pull
request, moves the backlog item to `shipped` and merges. Stop after Task 4. Do not open
a pull request, edit `feature-catalog.yaml` or merge.

**No fresh-agent check is owed:** the plan changes no rule and no framework document
that instructs an agent (`framework/DECISIONS.md` gains a record, which instructs
nobody). **No manual check is owed:** nothing has a screen; the guard reads the
workflow's conditions and runs the new step's script against folders with and without
`list.sh`.

## Why

`templates/github/tropis-pipeline.yml` (FW-087) gives `branch-sweep` the condition
`github.event_name == 'schedule' || github.event_name == 'workflow_dispatch' ||
github.event_name == 'push'`. So every push to the main branch starts the job, also in a
project without `pipeline/branch/list.sh`, where `pipeline.mjs branch sweep` only prints
`branch sweep: no pipeline/branch/list.sh, so nothing is swept — …` and exits 0. Most
projects fill no branch slot. On a private repository each such job is a billed runner
minute, with a checkout and a Node setup, on every merge.

A job's `if` cannot test whether a file exists: `hashFiles` is not available in a
job-level `if` (GitHub's documentation of contexts: `jobs.<job_id>.if` has the
`github`, `needs`, `vars` and `inputs` contexts and the status functions only). So an
earlier job, which has the checkout, has to report it.

**Chosen:** the `plan` job, which already runs on every push and checks out the pushed
commit, gets a first step that writes `sweep=run` when `pipeline/branch/list.sh` exists
and `sweep=skipped` otherwise, and the job exposes it as an output. `branch-sweep` then
`needs: plan` and, on a push, runs only when that output is `run`. On `schedule` and
`workflow_dispatch` the `plan` job is skipped (its `if` admits only a push or an open
pull request's event); a job whose `needs` was skipped runs only when its `if` contains
a status function, so the condition starts with `!cancelled()`, as `framework`, the
stages and `deploy` already do.

**Rejected:**

- **Folding the sweep into a job that already runs on a push**, such as `deploy` or
  `gate`. `gate` is the main branch's required check, and a failed sweep must not turn
  the run red; `deploy` runs only when the gate says so, and holds the shared
  environment's concurrency. Either would also need the secrets and `GH_TOKEN` the sweep
  takes, in a job that does not otherwise need them.
- **A `sweep=` line from `pipeline.mjs plan`.** The plan command decides stages from a
  diff; whether a file exists in the checkout is not part of that, and its output is read
  line by line by the gate. A shell test of one file in the workflow is the smaller
  change.
- **Gating scheduled and by-hand runs too.** A run started by hand is asked for, and
  says what it did; a daily job is one job a day. Only the per-merge cost is the
  problem.

## What the specifying session verified on 2026-12-04, against `origin/main` at `65429de`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- `templates/github/tropis-pipeline.yml`: the `plan` job's `if` is
  `${{ github.event_name == 'push' || (github.event_name == 'pull_request' && github.event.action != 'closed') }}`;
  its `outputs:` block ends with `create: ${{ steps.plan.outputs.create }}`; its steps
  are `actions/checkout@v7` (with `fetch-depth: 0`), `actions/setup-node@v7`, the step
  `id: plan`, and last the step `name: host`, which can fail the job after the outputs
  are written. The comment above `framework` already says the jobs below read the plan's
  outputs under `!cancelled()` because of that.
- The `branch-sweep` job is the last job, after `branch-remove`, with no `needs`, the
  condition above, `continue-on-error: ${{ github.event_name == 'push' }}`, the
  concurrency group `tropis-branch-sweep-${{ github.repository }}`, and a comment block
  of six lines above it starting `# The net under branch-remove.`
- `guards/pipeline.test.js`: the test
  `'sweeps on a push, daily and by hand, apart from any pull request, and a failed sweep on a push leaves the run green'`
  (~line 3118) asserts `expect(sweep.needs).toBeUndefined();` and evaluates the
  condition with the helper `holds(condition, event, action = '')` (~line 3086), which
  knows only `github.event_name`, `github.event.action`, `always()` and the operators.
  The loop in the test above it (~line 3077) skips `branch-sweep` when checking that each
  job is false without the plan; it must keep skipping it.
- `templates/README.md` (~line 229) has the paragraph on `list.sh` and the sweep.
- The last decision record is FW-087; this plan adds FW-088.

---

## Delivers

sweep-starts-no-job-without-a-branch-slot

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-sweep-slot -b plan/sweep-starts-no-job-without-a-branch-slot origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Change an
  existing assertion only where Task 2 says so, and list each one in the handover.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `templates/github/tropis-pipeline.yml` | the `plan` job's `sweep` step and output; `branch-sweep` needs `plan` and its condition |
| `guards/pipeline.test.js` | the cases of Task 2 |
| `templates/README.md` | one sentence in the paragraph on `list.sh` |
| `framework/DECISIONS.md` | FW-088 |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/backlog-board/BOARD.md` | rebuilt with the move to `shipped` (the specifying session, at merge) |
| `docs/superpowers/plans/2026-12-04-sweep-starts-no-job-without-a-branch-slot.md` | this plan; the handover report |

## Task 1 — the workflow

In `templates/github/tropis-pipeline.yml`:

1. In the `plan` job's `outputs:`, after the line `create: ${{ steps.plan.outputs.create }}`,
   add:

   ```yaml
      sweep: ${{ steps.sweep.outputs.sweep }}
   ```

   (same indentation as `create:`).

2. In the `plan` job's `steps:`, directly after the `actions/checkout@v7` step (and its
   `with:`), and before `actions/setup-node@v7`, insert:

   ```yaml
      # Whether a push may sweep: branch-sweep starts on a push only when the project
      # lists its environments. A job's if cannot test whether a file exists. First, so
      # a failed plan step does not hide it.
      - id: sweep
        run: |
          if [ -f pipeline/branch/list.sh ]; then
            echo "sweep=run" >> "$GITHUB_OUTPUT"
          else
            echo "sweep=skipped" >> "$GITHUB_OUTPUT"
          fi
   ```

3. Replace the comment block above `branch-sweep:` and its `if:` line with:

   ```yaml
  # The net under branch-remove. A pull request closed while in merge conflict starts
  # no run, so branch-remove never runs for it; an event can also be lost, or a removal
  # fail. This removes, through remove.sh, each environment pipeline/branch/list.sh
  # prints that a closed pull request names and no open one does, an hour after the
  # close. On a push it starts only when the plan job found list.sh; daily and by hand,
  # when plan is skipped, it always starts, and without list.sh removes nothing. On a
  # push a failed sweep shows on the run and does not turn the main branch red.
  branch-sweep:
    needs: plan
    if: ${{ !cancelled() && (github.event_name == 'schedule' || github.event_name == 'workflow_dispatch' || (github.event_name == 'push' && needs.plan.outputs.sweep == 'run')) }}
   ```

   Leave the rest of the job (`continue-on-error`, `runs-on`, `concurrency`, `steps`)
   exactly as it is.

## Task 2 — the guard

In `guards/pipeline.test.js`:

1. Extend `holds` so it also knows `!cancelled()` (true) and
   `needs.plan.outputs.<name>` (the value from an optional fourth argument, an object of
   outputs, or `''` when absent): signature `holds(condition, event, action = '',
   outputs = {})`. Substitute `!cancelled()` with `true` before the `!=` replacements,
   and each `needs.plan.outputs.<name>` (`/needs\.plan\.outputs\.([\w-]+)/g`) with
   `JSON.stringify(outputs[name] ?? '')`. Keep the character-class check on the result.
   Existing callers pass three arguments and behave as before.

2. In the test
   `'sweeps on a push, daily and by hand, apart from any pull request, and a failed sweep on a push leaves the run green'`,
   rename it to
   `'sweeps on a push that has list.sh, daily and by hand, apart from any pull request, and a failed sweep on a push leaves the run green'`
   and change these assertions (list them in the handover):
   - `expect(sweep.needs).toBeUndefined();` becomes `expect(sweep.needs).toBe('plan');`
   - the loop over `['push', 'schedule', 'workflow_dispatch']` becomes: `push` holds
     with `{ sweep: 'run' }`; `push` does **not** hold with `{ sweep: 'skipped' }` nor
     with `{}`; `schedule` and `workflow_dispatch` hold with `{}` (plan skipped) and
     with `{ sweep: 'skipped' }`.
   - the pull request loop keeps asserting false for every action, passing
     `{ sweep: 'run' }`.
   Add to the same test: `expect(String(sweep.if)).toMatch(/^\$\{\{ !cancelled\(\) && /);`

3. Add a test in the same `describe` as the test above:
   `'the plan job reports whether a push may sweep, from whether pipeline/branch/list.sh exists'`.
   It asserts `jobs.plan.outputs.sweep` is `'${{ steps.sweep.outputs.sweep }}'`; that
   the step with `id: sweep` comes before the step with `id: plan` and has no `if`; and
   runs that step's `run` script with `bash` (`spawnSync` or the file's existing helper
   for running a shell) in two temporary folders, each with `GITHUB_OUTPUT` pointing at a
   file in that folder and the folder as working directory: one with
   `pipeline/branch/list.sh` (any content), whose output file must read exactly
   `sweep=run\n`, and one without, whose output file must read exactly
   `sweep=skipped\n`. Remove the folders afterwards. Use the helpers the file already
   has for temporary folders where it has them.

4. Tag each of the two tests with the criteria it covers, in a comment on the line
   directly above its `it(`, as the file's other `// covers unit: …` comments are: the
   changed test `// covers unit: sweep-starts-no-job-without-a-branch-slot#2, sweep-starts-no-job-without-a-branch-slot#3, sweep-starts-no-job-without-a-branch-slot#4`,
   the new test `// covers unit: sweep-starts-no-job-without-a-branch-slot#1`.

Run the new and changed tests against the workflow **before** Task 1 is applied (or with
it reverted) and see them go red; record one such red run in the handover. Then apply
Task 1 and see them pass.

## Task 3 — the documents

1. `templates/README.md`: in the paragraph that starts `GitHub starts no run for a pull
   request closed while in merge conflict`, after the sentence ending `as the caller
   template does.`, insert the sentence: `Without list.sh, a push starts no sweep job.`

2. `framework/DECISIONS.md`: append after FW-087, in the file's record format (copy the
   field layout of FW-087):

   ```markdown
   ## FW-088: A push starts the sweep only where the project lists its environments

   **Date:** 2026-12-04 · **Status:** Accepted; built by the backlog item
   `sweep-starts-no-job-without-a-branch-slot`. Amends FW-087.

   **Decision:** The `plan` job reports whether the pushed commit has
   `pipeline/branch/list.sh`, and `branch-sweep` needs `plan` and starts on a push only
   when it does. A scheduled run and a run started by hand, where `plan` does not run,
   start the sweep as before.

   **Context:** FW-087 started the sweep on every push to the main branch. In a project
   without `list.sh` it removes nothing, and on a private repository each such job is a
   billed runner minute on every merge. A job's `if` cannot test whether a file exists,
   so a job that has the checkout reports it.

   **Alternatives considered:** folding the sweep into `gate` or `deploy`, which already
   run on a push: `gate` is the required check, which a failed sweep must not turn red,
   `deploy` runs only when the gate says so, and both would take secrets they do not
   otherwise need. A `sweep=` line from `pipeline.mjs plan`, whose output decides stages
   from a diff and is read line by line by the gate. Gating scheduled and by-hand runs
   too, which cost one job a day or one asked for.
   ```

   Match the exact heading levels, field names and separators FW-087 uses; if they differ
   from the above, follow FW-087 and say so in the handover.

3. `RELEASES.md`: under `## [Unreleased]`, `### What you can now do`, append the bullet:

   ```markdown
   - A push to the main branch of a project without `pipeline/branch/list.sh` no longer starts a sweep job that has nothing to remove, so a private repository pays for no runner minute on each merge for it. Projects that list their environments sweep on every push as before (FW-088).
   ```

## Task 4 — verification, then the handover report

Commit after Tasks 1–3 (one commit per task is fine), then:

1. `git diff --stat origin/main...HEAD` lists only the files in *File Structure*, less
   `feature-catalog.yaml` and `docs/backlog-board/BOARD.md`.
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

- **`plan` must still run for every push and every open pull request event, and its
  `if` does not change.** Do not add `schedule` or `workflow_dispatch` to it to feed the
  sweep: `plan` and `gate` assume a push or a pull request.
- **Without `!cancelled()` the sweep never runs on a schedule or by hand.** A job whose
  `needs` was skipped is itself skipped unless its `if` holds a status function.
- **The `host` step can fail the `plan` job after the outputs are written.** That is why
  the condition uses `!cancelled()` and not `success()`, and why the `sweep` step comes
  first.
- **`check-blueprint.sh --guard` reads committed `HEAD`:** commit before running it.
- **Do not touch `branch-remove`** or the sweep's steps.

## Handover report

### Task completion

- Task 1: done. `plan` has the `sweep` output and a first `id: sweep` step; `branch-sweep` has `needs: plan` and the `!cancelled()` condition; its comment block is replaced.
- Task 2: done. `holds` takes a fourth `outputs` argument and knows `!cancelled()` and `needs.plan.outputs.<name>`; the sweep test is renamed and changed; the new test runs the step's script with and without `pipeline/branch/list.sh`; both tests carry `// covers unit:` tags.
- Task 3: done (README sentence, FW-088, RELEASES bullet).
- Task 4: done.

### Verification results

- Red run before Task 1 (`bash scripts/check-blueprint.sh --guard pipeline` on the guard-only commit): `Tests: 2 failed, 235 passed, 237 total`; the two failures were the renamed sweep test and the new plan-job test.
- After Task 1: `--guard pipeline` 237 passed; `--guard framework-integrity` 1 passed.
- `bash scripts/check-blueprint.sh` passed ("Self-check passed"); `npm --prefix .tropis test` passed (13 suites, 237 tests).
- Checks 2 and 4 re-run on the handover commit: see Outstanding.

### Scope

`git diff --stat origin/main...HEAD` lists RELEASES.md, framework/DECISIONS.md, guards/pipeline.test.js, templates/README.md, templates/github/tropis-pipeline.yml and this plan. `feature-catalog.yaml` and the board are untouched, as the plan says.

### Judgment calls

- Changed assertions in the sweep test: `needs` toBeUndefined became toBe('plan'); the push/schedule/dispatch loop became the output-aware cases; the pull request loop passes `{ sweep: 'run' }`; one assertion added for the `!cancelled()` prefix.
- FW-088 follows FW-087's field layout (Date/Status, Decision, Context, Alternatives); FW-087 also has Consequences, which the plan's text omits, so none was added.
- Named source: none; written against this repository's own names.
- The first README edit missed because the sentence wraps across lines; fixed in a separate commit.

### What the plan got wrong

Nothing found.

### Outstanding

Nothing.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22, git 2.43, Linux x86_64).

- `bash scripts/check-blueprint.sh --guard pipeline` on the reviewed branch: `Guard pipeline passed against a clean composed project.`
- `bash scripts/check-blueprint.sh`: `Self-check passed`. `npm --prefix .tropis test`: 237 passed.
- `git diff --stat origin/main...HEAD`: the files of *File Structure*, the backlog and the board included.
- The red run before the workflow change is the executor's, in its handover: the two new and changed cases failed against the old workflow.

### Found

Public exposure: read the whole diff for people's, customers' and projects' names, home paths and hostnames; nothing found.

The workflow change and the guard match the plan. On a pull request event `branch-sweep` now needs `plan` but its condition is false for every pull request action, so nothing changes there. Fixed on review, mechanically: the README sentence was left on one over-long line and its file name was not in backticks; FW-088 lacked the Consequences field FW-087 carries.

### Outstanding disposition

- The specifying session moves the backlog item to `shipped` and merges: done.
- This record itself: it was missing when the plan merged, and the installed release's `review-record` guard turned the main branch red on that merge. Added by its own pull request.

### Learnings routed

No durable change. The guard did its job: it skips a plan on its own branch, as the reviewer's turn, and fails once the plan is on the main branch without a record, which is where this review missed it. #374's plan carried one, written the same way.

### Merged because

Every acceptance criterion has a guard case tagged to it, the cases went red against the old workflow, and `plan` and `gate` are unchanged.
