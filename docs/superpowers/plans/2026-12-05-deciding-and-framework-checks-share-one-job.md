# One job decides and checks the framework before the stages — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the pipeline's `plan` job also runs the framework checks, so a run starts one
job before its stages instead of two; and on a push to the main branch whose tree is the
tree its pull request's green run tested, the plan skips the framework checks as it
already skips the code stages.

**Backlog item:** `deciding-and-framework-checks-share-one-job` in `feature-catalog.yaml`
(type improvement). No spec: the backlog item, this plan.

**One plan:** what becomes true is one sentence — a pipeline run pays for one job before
its stages, and that job does almost nothing on a merge that already passed.

**Model tier: Medium.** The workflow edit and the plan change are specified closely, but
the guard cases need the executor to read and adapt `guards/pipeline.test.js` and
`guards/framework-checks-workflow.test.js`.

**Merge authority: parent review.** The specifying session reviews, moves the backlog item
to `shipped`, opens the pull request and merges. Stop after Task 5. Do not open a pull
request, edit `feature-catalog.yaml` or merge.

**No fresh-agent check is owed:** the plan changes no rule and no framework document that
instructs an agent (`framework/DECISIONS.md` gains a record, which instructs nobody).
**No manual check is owed:** nothing has a screen; the guards read the workflow's
conditions and run `pipeline.mjs` against temporary repositories. Whether the workflow
behaves on GitHub can be shown only by real runs once a release is installed, as FW-048
and FW-078 already say.

## Why

`templates/github/tropis-pipeline.yml` starts, on every push and every open pull request
event, a `plan` job (plans, asks the host) and a `framework` job (the reusable
`tropis-framework-checks.yml`: checkout, `npm --prefix .tropis ci`, `pipeline.mjs run
framework`), and the stages need both. GitHub bills each job rounded up to a minute, so
the decision and the framework checks cost two billed minutes and two runner starts
before any stage, though `plan` already has a full-history checkout and Node. On the push
to the main branch after a squash merge, the plan already skips the code stages when the
merged pull request's green run tested the same code (FW-048), but the framework checks
run again on a tree that already passed them.

**Chosen:**

1. The `framework` job goes. Its two commands become one step of the `plan` job,
   between the `plan` step and the `host` step, run when the plan says `framework=run`.
   The job exposes that step's outcome as `framework-result`. The stages,
   `end-to-end-deployed` and `gate` need `plan` alone and read that output where they
   read `needs.framework.result` today.
2. `pipeline.mjs plan --event push --passed <commit>` also turns `framework` into
   `skipped` when the two-dot diff from `<commit>` to the head is **empty**: the tree is
   exactly the one the green run tested, framework files and prose included. A
   non-empty diff, even of prose alone, runs the framework checks, because they read
   prose (the backlog, plans, decision records). On a pull request event the framework
   checks always run, since what they check depends on `origin/main`, which moves
   under a pull request.
3. Deploy to staging keeps its own `framework` job calling
   `tropis-framework-checks.yml`, unchanged. That file stays.
4. The gate keeps its name, its job and its meaning: it is the required check
   `pipeline / gate`.

**Rejected:**

- **Folding the gate into the plan job on a push.** The ruleset requires `pipeline /
  gate` on pull requests, and `pipeline.mjs passed` finds a green run by a job named
  `gate`; a push run without one would change what `main-status.mjs` and the passed
  lookup read. One gate job on the push is the "almost nothing".
- **Skipping the framework checks on the push for a diff of prose alone.** The framework
  checks read prose, so a prose difference can turn them red.
- **Skipping them on a pull request whose tree already passed.** Their plan and
  review-record checks read `origin/main`, which may have moved since the green run.
- **Running the framework checks as a separate step in each stage job.** That pays for
  them four times.

**Consequence to record:** a framework check that can fail only once the change is on
the main branch (the review-record check found a plan merged without its record that
way) no longer turns the push run red when the tree is identical to the green pull
request head; it shows on the next run that checks the framework, on any pull request.

## What the specifying session verified on 2026-12-05, against `origin/main` at `8933312`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- `templates/github/tropis-pipeline.yml`: the `plan` job's steps are `actions/checkout@v7`
  (`fetch-depth: 0`), `id: sweep`, `actions/setup-node@v7` with no cache, `id: plan`,
  and last `name: host` with `if: ${{ !cancelled() }}`. Its `permissions:` are
  `actions: read`, `contents: read`, `pull-requests: read`. The job `framework` is
  `needs: plan`, `if: ${{ !cancelled() && github.event.action != 'closed' &&
  needs.plan.outputs.branch != '' }}`, `uses: ./.github/workflows/tropis-framework-checks.yml`.
  `sanity`, `unit`, `integration` and `end-to-end` are `needs: [plan, framework]` with
  `needs.framework.result == 'success'` in their `if`; `end-to-end-deployed` needs
  `[plan, framework, sanity, unit, integration, branch-create]`; `gate` needs
  `[plan, framework, sanity, unit, integration, end-to-end, end-to-end-deployed]` and
  passes `FRAMEWORK: ${{ needs.framework.result }}`.
- `templates/github/tropis-framework-checks.yml`: job `checks` — checkout at
  `inputs.ref` with `fetch-depth: 0`; setup-node with
  `cache: ${{ hashFiles('.tropis/package-lock.json') != '' && 'npm' || '' }}` and
  `cache-dependency-path: .tropis/package-lock.json`; `npm --prefix .tropis ci`;
  `node .tropis/scripts/pipeline.mjs run framework`. It passes no secrets and no
  `GH_TOKEN`. `templates/github/tropis-staging.yml` calls it from its own `framework` job.
- `scripts/pipeline.mjs`: `classify` always sets `framework: 'run'`; `applyPassed`
  returns the plan unchanged when no code stage runs, else diffs `passed` against the
  head two-dot and, when the diff is empty or prose and framework alone, turns the
  four code stages into `skipped` and adds `passed`. The `plan` command strips
  `event`, `action` and `before` before calling `planStages(root, planOpts)`.
  `stagesThatDidNotPass` holds a stage planned `run` whose result is not `success`;
  `plannedCell` prints `skipped — the same code passed at …` for a skip with `passed`.
  `commandList()` says of the framework checks: `# Always. Framework checks run even
  when the rest of the plan is skipped.`
- `guards/framework-checks-workflow.test.js` lists `NO_INSTALL = ['plan', 'gate']`;
  `guards/pipeline.test.js` asserts the job graph from about line 2975 on (needs,
  `needs.framework.result == 'success'`, the plan job's step order).
- The installed copies under `.github/workflows/` are the last release; they are not
  changed here.

## Delivers

deciding-and-framework-checks-share-one-job

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-one-job -b plan/deciding-and-framework-checks-share-one-job origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Change an
  existing assertion only where it asserts the old job graph, and list each one in the
  handover.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.
- **Tag each new or changed test with the criterion it covers**, as the neighbouring
  tests do (`// covers unit: …`); read how they do it first.

## File Structure

| File | Change |
|---|---|
| `templates/github/tropis-pipeline.yml` | the `framework` job goes; the `plan` job runs the framework checks and exposes `framework-result`; the jobs that needed `framework` read it |
| `scripts/pipeline.mjs` | `plan` on a push skips `framework` for an identical tree; the summary cell; `commandList()` |
| `guards/pipeline.test.js` | the job graph cases; the plan cases of Task 2 |
| `guards/framework-checks-workflow.test.js` | `plan` installs the framework's packages, keyed on `.tropis/package-lock.json` |
| `templates/README.md` | the pipeline paragraph on what a push skips |
| `framework/DECISIONS.md` | FW-090; an amendment line under FW-048 and FW-078 |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at review) |
| `docs/backlog-board/BOARD.md` | rebuilt with the move to `shipped` (the specifying session, at review) |
| `docs/superpowers/plans/2026-12-05-deciding-and-framework-checks-share-one-job.md` | this plan; the handover report |

## Task 1 — the guards first

Change the guards so they describe the new workflow and plan, commit, and run
`bash scripts/check-blueprint.sh --guard pipeline` and `--guard framework-checks-workflow`:
the cases that describe the change must fail against the old code. Record the failing
counts for the handover.

In `guards/pipeline.test.js`:

- The job graph: there is no job `framework` in `tropis-pipeline.yml`. `sanity`, `unit`,
  `integration` and `end-to-end` have `needs: plan` (a string or `['plan']`);
  `end-to-end-deployed` needs `['plan', 'sanity', 'unit', 'integration',
  'branch-create']`; `gate` needs `['plan', 'sanity', 'unit', 'integration',
  'end-to-end', 'end-to-end-deployed']`. Every condition that contained
  `needs.framework.result == 'success'` now contains the framework condition below
  instead, and no job's text mentions `needs.framework`.
- The `plan` job: its steps in order are checkout (`fetch-depth: 0`), `sweep`,
  setup-node, `plan`, `framework`, `host` (last). The `framework` step's `if` is
  `${{ steps.plan.outputs.framework == 'run' }}` and its `run` is
  `npm --prefix .tropis ci` followed by `node .tropis/scripts/pipeline.mjs run framework`
  (two lines of one step), with no `TROPIS_SECRETS` and no `GH_TOKEN` in its `env`.
  The job's outputs include `framework: ${{ steps.plan.outputs.framework }}` and
  `framework-result: ${{ steps.framework.outcome }}`.
- The gate passes `FRAMEWORK: ${{ needs.plan.outputs.framework-result }}`.
- Adapt the existing condition-evaluation helper (the `holds` cases near the sweep
  test) or the existing textual checks, whichever the file already uses for stage
  conditions, so that a stage's condition is true when `framework-result` is
  `success`, true when the plan said `framework=skipped` (and the result is
  `skipped`), and false when `framework-result` is `failure` or `skipped` with the
  plan saying `framework=run`.
- `tropis-staging.yml`'s `framework` job still uses
  `./.github/workflows/tropis-framework-checks.yml`: leave that case as it is.

In the same file, the plan (run `pipeline.mjs plan` against temporary repositories, as the
existing `--passed` cases do):

- `--event push --passed <commit>` where the head's tree equals `<commit>`'s tree
  (for example a squash of `<commit>` onto its base, or `<commit>` itself): prints
  `framework=skipped`, the four code stages `skipped`, `deploy` unchanged, and
  `passed=<full hash>`.
- The same with a head that differs from `<commit>` only in a prose file:
  `framework=run`, the four code stages `skipped`.
- The same with a head that differs only in a framework file: `framework=run`.
- `--event pull_request --action synchronize --passed <commit>` with an identical tree:
  `framework=run`, the code stages `skipped`.
- `--event push --passed <commit>` where every code stage was already `skipped` or
  `empty` by the diff (a prose-only change) and the tree is identical:
  `framework=skipped` too. (Today `applyPassed` returns early when no code stage runs;
  the identical-tree check must not.)
- The gate, given a plan with `framework=skipped` and `passed=<hash>` and
  `framework=skipped` as the result, on a push: prints `deploy=run` (with `deploy=run`
  planned), exits 0, and its summary's framework row reads
  `skipped — the same files passed at \`<short>\``.
- The gate, given `framework=run` planned and `framework=skipped` as the result (the
  plan job died between steps): holds and exits 1.

In `guards/framework-checks-workflow.test.js`: `NO_INSTALL` becomes `['gate']`, and the
cache case asserts that `tropis-pipeline.yml`'s `plan` job keys its setup-node cache on
`.tropis/package-lock.json` exactly as `tropis-framework-checks.yml` does
(`cacheOf(FRAMEWORK_LOCKS)`, `cache-dependency-path: .tropis/package-lock.json`). Update
the file's header comment ("plan, host and gate leave it off") to say only the gate
leaves it off.

## Task 2 — `scripts/pipeline.mjs`

1. The `plan` command passes `event` on to `planStages` (keep stripping `action` and
   `before`). `planStages(root, { base, head, passed, event })` passes `event` to
   `applyPassed`.
2. `applyPassed`: resolve `passed` and take the two-dot diff first, whatever the plan.
   When the diff is empty **and** `event === 'push'`, set `framework` to `skipped`
   besides the code stages, add `passed`, and note
   `plan: the files passed at <short>, so the framework checks and the stages are skipped`.
   Otherwise keep today's behaviour exactly, including returning the outcome unchanged
   (no `passed`, no note) when no code stage runs. Update the docblocks of
   `applyPassed` and `planStages` to say so.
3. `plannedCell`: for `framework` skipped with `plan.passed`, print
   `skipped — the same files passed at \`<short>\``. The code stages keep their text.
4. `commandList()`: the comment before `npm --prefix .tropis ci` becomes
   `# When the plan says framework=run, before the framework stage.`, and the one before
   `run framework` becomes
   `# When the plan says framework=run. It says skipped only on a push whose files passed.`
5. The module docblock at the top, if it says framework checks always run, says so no
   more. Search the file for other text claiming the framework stage always runs and
   correct it.

Run `bash scripts/check-blueprint.sh --guard pipeline` after committing.

## Task 3 — `templates/github/tropis-pipeline.yml`

1. Delete the `framework` job and the comment block above it ("The plan job fails when
   the host is not gated…"). Move that comment's substance to the comment above the
   `host` step if it is not already there: every job that needs `plan` reads its outputs
   under `!cancelled()`, and `branch=` is written only when planning succeeded.
2. In `plan`: add to `outputs:`
   `framework-result: ${{ steps.framework.outcome }}`, after `framework:`. Give its
   setup-node step the framework cache:

   ```yaml
      - uses: actions/setup-node@v7
        with:
          node-version: ${{ inputs.node-version }}
          cache: ${{ hashFiles('.tropis/package-lock.json') != '' && 'npm' || '' }}
          cache-dependency-path: .tropis/package-lock.json
   ```

   Insert between the `plan` step and the `host` step:

   ```yaml
      # The framework checks, in this job rather than one of their own, so a run pays
      # for one job before its stages. Skipped when the plan says framework=skipped: a
      # push whose files are those its pull request's green run checked. The stages
      # read this step's outcome as framework-result.
      - id: framework
        if: ${{ steps.plan.outputs.framework == 'run' }}
        run: |
          npm --prefix .tropis ci
          node .tropis/scripts/pipeline.mjs run framework
   ```

   A step's default condition is `success()`, so a failed `plan` step skips it, and
   `branch=` is then unset as before.
3. Rewrite the file's npm cache comment at the top: the plan job installs the
   framework's packages and keys its cache on `.tropis/package-lock.json`, apart from the
   project's key; the gate installs nothing and leaves it off.
4. `sanity`, `unit`, `integration`, `end-to-end`: `needs: plan`, and in the `if` replace
   `needs.framework.result == 'success'` with
   `(needs.plan.outputs.framework-result == 'success' || needs.plan.outputs.framework == 'skipped')`.
   `end-to-end-deployed`: drop `framework` from `needs` and make the same replacement.
   `gate`: drop `framework` from `needs` and set
   `FRAMEWORK: ${{ needs.plan.outputs.framework-result }}`.

Run `bash scripts/check-blueprint.sh --guard pipeline` and
`--guard framework-checks-workflow` after committing; both pass.

## Task 4 — the documents

1. `templates/README.md`, *The pipeline*, the paragraph beginning "On GitHub, a push to a
   pull request skips the four filled stages": replace the sentence
   "Framework checks run every time, and deploy to staging runs every stage." with
   "Framework checks run in the job that plans, before the stages, every time except on
   that push to the main branch when its files are exactly the ones the green run
   checked; deploy to staging runs every stage." Keep lines under 90 characters.
2. `framework/DECISIONS.md`: append after FW-089 a record
   `## FW-090: The plan job runs the framework checks, and a merge that already passed skips them`,
   in FW-078's field layout (Date/Status line naming the backlog item and "Amends FW-048
   and FW-078", **Decision**, **Evidence**, **Rejected**, **Consequences**). Decision:
   items 1–4 of *Chosen* above. Evidence: GitHub bills each job rounded up to a minute;
   the table below, for a project that fills all five stages and no branch slot,
   counted from the template's conditions, not from runs. Rejected: the four bullets
   above. Consequences: the *Consequence to record* above; the plan job runs longer by
   the framework checks, and a host that is not gated and a failing framework check now
   both show as the plan job failing, each named in its step; a project that owns its
   pipeline keeps its copy and changes nothing; whether it holds on GitHub shows only
   in real runs once a release is installed.

   | Run | Before | After |
   |---|---|---|
   | A push to a pull request changing only prose and framework files | 3 — plan, framework, gate | 2 — plan, gate |
   | A push to a pull request changing code | 7 — plan, framework, sanity, unit, integration, end-to-end, gate | 6 — the same without framework |
   | A push to a pull request whose code already passed | 3 — plan, framework, gate | 2 — plan, gate |
   | A push to the main branch changing code that did not pass on a pull request | 8 — the seven above and deploy | 7 — the same without framework |
   | A push to the main branch whose files passed on its pull request | 4 — plan, framework, gate, deploy | 3 — plan without the framework checks, gate, deploy |
   | A closing pull request | 1 — branch-remove | 1 — branch-remove |
   | Deploy to staging | 6 — framework, four stages, deploy | 6 — unchanged |

   Then add, at the end of FW-048 and of FW-078, one line each in their existing
   amendment style: `**Amended 2026-12-05** — the framework checks run in the plan job,
   and a push whose files passed skips them; FW-090.`
3. `RELEASES.md`, under `## [Unreleased]`, in the voice of the bullets already there:
   one bullet saying a pipeline run starts one job before its stages, planning and
   checking the framework together, and a merge whose files already passed on its pull
   request skips the framework checks as well as the stages and still deploys.

## Task 5 — verification, then the handover report

Commit after Tasks 1–4, then:

1. `git diff --stat origin/main...HEAD` lists only the files in *File Structure*, less
   `feature-catalog.yaml` and `docs/backlog-board/BOARD.md`.
2. `bash scripts/check-blueprint.sh --guard pipeline` passes, from committed `HEAD`.
3. `bash scripts/check-blueprint.sh --guard framework-checks-workflow` passes.
4. `bash scripts/check-blueprint.sh --guard framework-integrity` passes.
5. `bash scripts/check-blueprint.sh` passes, on committed content.
6. `npm --prefix .tropis test` passes (run `npm --prefix .tropis ci` first in a fresh
   worktree).
7. Append to this plan a `## Handover report` with the subsections
   `### Task completion`, `### Verification results`, `### Scope`,
   `### Judgment calls`, `### What the plan got wrong` and `### Outstanding`, filled in;
   commit it, run checks 2 and 5 again on that commit, and push the branch. Stop. (The
   heading is not in the plan until then: the backlog guard reads a plan carrying it as
   executed.)

## Traps

- **The `host` step must stay last and keep `if: ${{ !cancelled() }}`.** A failed
  framework step must not hide whether the host is gated.
- **Do not give the framework step `continue-on-error`.** A red framework check must
  fail the plan job, and so the run, as the framework job did.
- **The plan job's outputs must still reach the stages when the job fails.** That is
  FW-078's arrangement, and why every condition starts with `!cancelled()`. Do not add
  `success()` or `needs.plan.result` to a stage's condition.
- **A skipped step's `outcome` is `skipped`, never empty.** That is why a stage's
  condition accepts `skipped` only together with the plan saying `framework=skipped`.
- **Do not change `tropis-framework-checks.yml` or `tropis-staging.yml`.** Staging still
  calls the reusable workflow.
- **Do not touch `.github/workflows/`**: those are the installed release, and the
  pipeline that checks this pull request.
- **`check-blueprint.sh --guard` reads committed `HEAD`:** commit before running it.
- **The plan's `framework` line and `classify`:** `classify` must keep returning
  `framework: 'run'`; only `applyPassed` on a push with an empty diff turns it.

## Handover report

### Task completion

- **Task 1 — guards first.** Done. Against the old code, `--guard pipeline` failed
  10 of 247 and `--guard framework-checks-workflow` failed 2 of 5. One new case, the gate
  holding when `framework=run` was planned and the result is `skipped`, passed against
  the old code too: the gate already held on it, and the case now pins that.
- **Task 2 — `scripts/pipeline.mjs`.** Done. `plan` passes `event` to `planStages`, which
  passes it to `applyPassed`; on a push whose two-dot diff from `--passed` is empty,
  `framework` is skipped with the code stages and the note says
  `the files passed at <short>, so the framework checks and the stages are skipped`.
  `plannedCell` words the framework skip as `the same files passed`; `commandList()`
  says the two framework commands run when the plan says `framework=run`. The module
  docblock never claimed the framework stage always runs; nothing else in the file did.
- **Task 3 — the workflow.** Done as specified: no `framework` job; the plan job has the
  framework cache, a `framework` step between `plan` and `host`, and the
  `framework-result` output; the stages, `end-to-end-deployed` and the gate need `plan`
  without `framework` and read the new condition and output.
- **Task 4 — the documents.** Done: `templates/README.md`, FW-090 with the before/after
  table, the amendment lines under FW-048 and FW-078, one bullet in `RELEASES.md`
  (replacing `_Nothing yet._`).

### Verification results

On the last code commit, before this report (git 2.43, Node v22, Linux x86_64):

1. `git diff --stat origin/main...HEAD`: `RELEASES.md`, `docs/backlog-board/BOARD.md`,
   `framework/DECISIONS.md`, `guards/framework-checks-workflow.test.js`,
   `guards/pipeline.test.js`, `scripts/pipeline.mjs`, `templates/README.md`,
   `templates/github/tropis-pipeline.yml` (and this plan, with this report). See *Scope*
   on the board.
2. `bash scripts/check-blueprint.sh --guard pipeline`: 247 passed.
3. `--guard framework-checks-workflow`: 5 passed.
4. `--guard framework-integrity`: 1 passed.
5. `bash scripts/check-blueprint.sh`: passed.
6. `npm --prefix .tropis test`: 14 suites, 241 tests passed.

Checks 2 and 5 were run again on the commit carrying this report.

### Scope

Every file is in *File Structure*. `docs/backlog-board/BOARD.md` changed here, not at
review: the commit hook rebuilds the board on every commit, and the board counts the
covers tags the new tests carry, so criteria 1–4 of the backlog item now show `unit`
instead of `gap`. `feature-catalog.yaml` is untouched.

Existing assertions changed because they asserted the old job graph:

- `guards/pipeline.test.js`, *gives each stage its own job…*: the job list has no
  `framework`; the four stages need `['plan']`; the gate's needs drop `framework`; the
  assertion on `jobs.framework.if` is gone; `run framework` is looked for in the plan
  job instead of the reusable workflow (whose parse there became unused and went).
- *starts only branch-remove…*: the condition part `needs.framework.result == 'success'`
  became the new framework condition.
- *reads the plan under !cancelled()…*: the same replacement.
- *tests the pull request's own deployed commit…*: `end-to-end-deployed`'s needs drop
  `framework`, its condition part is replaced the same way, and `end-to-end` needs
  `['plan']`.
- *runs every stage between framework and deploy on the commit it deploys to staging*:
  the assertion that the pipeline's `framework` job passes `node-version` to the
  reusable workflow became that the pipeline has no `framework` job and names no
  `tropis-framework-checks.yml`. Its staging assertions are unchanged.
- `guards/framework-checks-workflow.test.js`: `NO_INSTALL` is `['gate']`; the case that
  checks every installing job's cache keys the pipeline's `plan` job on the framework's
  lock file; *is off in plan, host and gate* became *is off in the gate*; the header
  comment says only the gate leaves the cache off.

### Judgment calls

- The stage-condition cases reuse the file's `holds()` helper, which already reads
  `needs.plan.outputs.<name>`; they also check an empty `framework-result` holds no
  stage. `end-to-end-deployed`'s condition reads other jobs' results, which `holds()`
  does not know, so it is checked textually.
- `applyPassed` on a push where no code stage runs and `--passed` does not resolve
  returns the plan unchanged with no note, as today, rather than the
  `does not resolve` note, since the plan said to keep today's behaviour exactly there.
- The host step's comment absorbed the deleted job comment and says a failed framework
  step does not hide the host's answer.
- Tests tagged: workflow cases with criterion 1 (and 2 or 3 where they bear on it), plan
  and gate cases with 3, the staging case with 4. Criterion 5 is a document and has no
  test.
- Source: none. Written against this repository's own code and names.

### What the plan got wrong

- Task 5's step 1 expects the diff without `docs/backlog-board/BOARD.md`, but the commit
  hook rebuilds the board whenever a covers tag changes, so an executor who tags tests
  as the plan asks always carries it.

### Outstanding

- The specifying session moves the backlog item to `shipped` and rebuilds the board.
- Whether the workflow behaves on GitHub shows only in real runs once a release is
  installed, as FW-090 says.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22, git 2.43, Linux x86_64).

- `bash scripts/check-blueprint.sh --guard pipeline` and `--guard framework-checks-workflow` on the reviewed branch: both passed against a clean composed project.
- `bash scripts/check-blueprint.sh`: `Self-check passed`. `npm --prefix .tropis test`: 241 passed.
- `git diff --stat origin/main...HEAD`: the files of *File Structure*, the backlog and the board included.
- The red run before the change is the executor's, in its handover: 10 of 247 `pipeline` cases and 2 of 5 `framework-checks-workflow` cases failed against the old code.

### Found

Public exposure: read the whole diff for people's, customers' and projects' names, home paths and hostnames; nothing found.

The workflow, `pipeline.mjs` and the documents match the plan. The `host` step stays last under `!cancelled()`, the framework step has no `continue-on-error`, no stage condition gained `success()`, and `tropis-framework-checks.yml`, `tropis-staging.yml` and `.github/workflows/` are untouched. `applyPassed` keeps today's plan when the passed commit does not resolve or no code stage runs, except on a push with an identical tree. Nothing fixed on review.

### Outstanding disposition

- The board on the branch: the plan's scope check expected it absent, but the commit hook rebuilds it when a `covers` tag changes. Accepted: it is one of the files every plan touches.
- Behaviour on GitHub shows only in real runs once a release is installed, as FW-090 says.
- The backlog item moves to `shipped` in this pull request (FW-089).

### Learnings routed

No durable change: the plan's one miss (the board on the branch) is the hook doing what it is for, and the planning rule already lists the board among the files every plan touches.

### Merged because

Each acceptance criterion has a guard case tagged to it, the cases went red against the old workflow and plan, the required check keeps its name, and deploy to staging is unchanged.
