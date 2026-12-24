# A pull request runs only the end-to-end tests its change can reach — Implementation Plan

**Goal:** a pull request runs the end-to-end tests its change can affect, and the main branch
runs all of them after a merge that ran only some.

**Backlog item:** `end-to-end-runs-the-tests-a-change-can-reach`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** a-better-local-version-is-proposed-to-tropis, covers-tags-count-in-a-projects-own-tooling-folder, one-test-run-refuses-titles-that-match-nothing

## Why

Checked at `424834f`.

- `planStages` in `scripts/pipeline.mjs` gives the end-to-end stage one value for the whole
  suite, `run`, `skipped` or `empty`, and `run end-to-end` hands the script one file or
  nothing. A change to one screen runs every test.
- `applyPassed` skips the code stages on a push to main when the merged files passed on the
  pull request. After a pull request that ran only some tests that would leave the others
  never run.
- On a push the end-to-end stage runs on the runner with no environment (FW-074). It hardly
  ever ran there, because of the skip above. Where a project tests a deployed product, a
  whole run on the main branch needs an environment holding the merged commit.
- Nothing names the tests that failed: `pipeline.mjs` says which script exited, and
  `main-status.mjs` gives the run's address.

## Decisions

1. **The list is `pipeline/end-to-end-reach.txt`, plain text beside `prose.txt`.** One entry
   a line: patterns, `->`, then `all`, `none`, or patterns of end-to-end tests. Patterns are
   those of `prose.txt`, separated by spaces, with `*` standing for a space in a name. The
   plan step reads it before any package is installed, so it cannot be YAML.
2. **Which files are tests is `pipeline/end-to-end-tests.txt`**, the list that exists, read
   through `stageOfTest`. A changed test always runs. An entry that matches it adds what it
   reaches, so a helper kept among the tests can reach `all`. A deleted test reaches nothing
   by itself.
3. **Anything unsure means every test**: a changed file no entry matches, a list with a
   problem the check would report, no list of tests, a missing or unknown base. A choice
   that covers every test counts as every test.
4. **`plan` decides and says it.** On a pull request whose end-to-end stage would run, and
   only where the list exists, it prints `end-to-end-tests=all` or a JSON array on one line,
   and `--summary` appends the paragraph that names the tests and the unmatched files. With
   nothing reached the stage's value is `none`: no end-to-end job starts, nothing is
   deployed to the pull request's environment, the gate passes and its table says why. The
   environment is still created when the pull request opens, as for any code change; the
   one-test run or `branch deploy` deploys to it on demand.
5. **The stage gets the tests in `TROPIS_TEST_FILES`**, one path a line, through `run
   end-to-end --tests <all or the array>`. Unset means every test. A script that ignores it
   runs its whole suite, which is slower and safe.
6. **On the push of a merge, the pull request's choice is worked out again** from the same
   list, tests and diff, `base...<passed head>`. The files are the ones that passed, so the
   answer is the same. Unless it was every test, the end-to-end stage runs, all of it, while
   the other stages stay skipped. A pull request of prose alone starts no run, as today.
7. **The main branch's run uses an environment of its own, `end-to-end-main`**, made by the
   branch slot's own scripts, where the slot is filled and the list exists. A new job
   creates it (`create.sh` succeeds when run again, by its contract), deploys the merged
   commit and tests. The name is fixed, not the main branch's: a main branch called
   `production` or `development` names a permanent environment, which the slot refuses.
   Runs queue on it with `queue: max`, so none is replaced while it waits. The gate waits
   for it, so a failure holds the deploy. Without a slot the stage runs on the runner, as
   today.
8. **Failures are named by the stage and reported on the run.** The end-to-end stage gets
   `TROPIS_FAILED_TESTS`, a file to which it appends each failing test. When it fails,
   `pipeline.mjs` prints them on stderr, so they are in the run's annotation (FW-113), and in
   the summary. `main-status.mjs`, which every merge waits on and `/next` prints, adds them
   to its red line. No issue is opened: that needs another permission and somebody to close it.
9. **The check is an installed guard**, `end-to-end-reach`, over the function the plan
   uses. `pipeline.mjs reach` prints the same findings, and with `--base` what the checked
   out branch would run.
10. **`/update` offers it** as an entry of the optional features, after `stage-test-lists`,
    with a starter file. An unfilled starter has no entry, which the check reports.

## Delivers

end-to-end-runs-the-tests-a-change-can-reach

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-end-to-end-reach -b plan/end-to-end-runs-the-tests-a-change-can-reach origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/`, `.tropis/` or the installed
  `.github/workflows/tropis-pipeline.yml`.
- A project without the list gets exactly today's plan output and today's jobs.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `guards/pipeline.test.js` pins the jobs of the pipeline, the lines `plan` prints and the
  concurrency group of each environment job.
- Several guards copy `scripts/pipeline.mjs` alone into a scratch project, so it may import
  no other script at the top.
- The self-check's clean project is no git checkout: the check lists files from disk there.
- `git diff --name-only` quotes a name outside ASCII; use `-z`.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the list's reading, the choice, the plan, the gate, the stage's environment and
  the main branch's status line, in real git repositories with stub scripts and a stub
  `gh`; the text of the shipped workflow; the installed guard, with a planted defect.
- `integration`, `end-to-end`: none. The jobs start for real only on GitHub, in a project
  with an end-to-end stage, which this repository is not.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | the list, the choice, `plan`, `run end-to-end --tests`, failed tests, the gate, `reach` |
| `scripts/main-status.mjs` | the red line names the failed end-to-end tests |
| `scripts/set-up-project.sh` | installs the guard and the starter list |
| `scripts/check-conformance.sh` | the planted defect |
| `fixtures/defects/unreachable-end-to-end-test/pipeline/end-to-end-reach.txt` | an entry naming a test that does not exist |
| `fixtures/defects/unreachable-end-to-end-test/pipeline/end-to-end-tests.txt` | the defect's list of tests |
| `fixtures/defects/unreachable-end-to-end-test/e2e/home.spec.js` | the defect's one test |
| `templates/github/tropis-pipeline.yml` | passes the tests on, and the main branch's end-to-end job |
| `templates/end-to-end-reach.txt` | the starter list |
| `templates/optional-features.yaml` | the offer |
| `templates/README.md` | the operator guide's pipeline section |
| `docs/user/guides/maintainer.md` | the choice, among the pipeline's |
| `docs/playbooks/test-coverage.yaml` | the new guard |
| `framework/DECISIONS.md` | a new decision; FW-048, FW-074 and FW-117 amended |
| `guards/end-to-end-reach.test.js` | the installed check |
| `guards/pipeline.test.js` | **changes** — stops holding: the gate ignores the deployed job's result on a push whose plan says environment, the pipeline has eleven jobs, and the deployed job runs every end-to-end test; allowed by: criterion 2 and criterion 4 |
| `guards/main-status.test.js` | **adapts** — new cases |
| `guards/set-up-project.test.js` | **adapts** — the installed guard and starter list |
| `guards/optional-features.test.js` | **adapts** — a project that uses the feature |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-24-end-to-end-runs-the-tests-a-change-can-reach.md` | handover report, review record |

## Tasks

1. The list, the choice, `plan`, the push after a merge and the gate, with their cases.
2. `run end-to-end --tests`, the failed tests, `main-status.mjs`, with their cases.
3. The workflow and its cases.
4. The guard, its defect, the starter list, setup and the optional feature.
5. The operator guide, the maintainer's guide, the decision, the release note. Run the
   guide's example script against a real Playwright suite with a failing test.
6. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard pipeline` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard main-status` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard optional-features` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed`, with `caught` beside `unreachable-end-to-end-test` | names the failing guard |
| `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-24-end-to-end-runs-the-tests-a-change-can-reach.md` | `fails` for `guards/pipeline.test.js`, on the expectations its row names | `passes` |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | cases on the list: first match wins, some, none, all |
| 2 | cases on `plan` and `run end-to-end --tests` in real repositories: a changed test, an unmatched file, prose and framework |
| 3 | cases on `plan`, the gate and the summary with nothing reached; the workflow case that no job starts |
| 4 | cases on `plan --event push --passed` after a partial, a whole and a prose pull request; the workflow case on the main branch's job |
| 5 | cases on a failing stage's stderr, annotation and summary, and on `main-status.mjs` |
| 6 | the guard's cases and its planted defect |
| 7 | the existing cases, unchanged, on projects without the list; the optional feature's case |
| 8 | the decision |

Append a handover report to this file when the work is committed.
