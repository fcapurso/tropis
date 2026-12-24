# After a merge the main branch runs only the end-to-end tests the pull requests did not — Implementation Plan

**Goal:** the main branch's end-to-end run after a merge covers the tests no pull request ran
on the merges it has not yet passed, instead of every test.

**Backlog item:** `main-branch-runs-only-the-end-to-end-tests-still-owed`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

## Why

Checked at `d64c237`, all in `scripts/pipeline.mjs` and `templates/github/tropis-pipeline.yml`.

- On the push of a merge whose pull request ran some of the end-to-end tests, `planStages`
  sets the stage to `run` and the main branch's job runs every test (FW-153, point 4).
- `reachedTests` works out what a pull request ran, from the list and the tests in the
  checked-out tree only. Nothing reads them as they stood at an earlier merge.
- A push looks at its own merge alone. When the run before it failed or was cancelled, a
  merge whose pull request ran every test plans no end-to-end stage, and its run is green.
  Narrowing the run without looking back would lose those tests.
- The main branch's runs with an environment take turns (`queue: max`). Those on the runner,
  in a project with no branch slot, do not.

## Decisions

1. **What is owed is worked out when needed, from git and GitHub's own record of runs.
   Nothing is stored.** From the pushed commit back along first parents, each commit is
   looked at until one whose run settled the debt: its end-to-end job passed, or that job did
   not start and the gate passed. Each commit before that adds the tests its pull request did
   not run.
2. **What a pull request ran is `reachedTests` at that merge**: the diff from the merge's
   parent to the head commit that passed, with the list, the tests and the prose list read
   from the merge commit, not from the checkout. A merge with no list then, or whose list was
   unusable, ran every test and owes none.
3. **A failed run settles nothing.** All its tests stay owed until a run passes. A failed
   stage names the tests that failed but not those it never reached, as when it stops at the
   first failure, so the rest cannot be taken as passed. A cancelled or replaced run settles
   nothing either, so its tests go to the next.
4. **Anything unsure means every test**: GitHub cannot be asked, a commit from no pull request
   or with no green run, code that differs from what passed, a commit git cannot find, or no
   settled run within 30 commits. The summary says which.
5. **A commit that landed with others counts with them.** A rebase merge puts several commits
   on the main branch and starts one run, on the last. Its pull request says so.
6. **`plan` decides whether the job starts; the job works out the tests again when it
   starts.** By then the run before it has finished, so its tests are not run twice. When
   nothing is owed any more, the job creates and deploys nothing and passes.
7. **Every push looks, prose included**, in a project with the list, so a prose merge after a
   red run is not green over a failed test.
8. **Runs still queue, none replaced** (FW-153, point 5), now on the runner too. Replacing a
   waiting run would lose its deploy when the newer merge is prose, and leave a merge with no
   verdict. When a run is cancelled anyway, point 3 keeps its tests.
9. **A release script can ask for any commit**: `owedTests(root, { head, repository })` is
   exported and gives, for each commit not settled, the tests it adds and whether its run
   failed, is unfinished or never ran the tests. `pipeline.mjs owed --commit` prints it.

## Delivers

main-branch-runs-only-the-end-to-end-tests-still-owed

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-owed-tests -b plan/main-branch-runs-only-the-end-to-end-tests-still-owed origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/`, `.tropis/` or the installed
  `.github/workflows/tropis-pipeline.yml`.
- A project without the list gets exactly today's plan output, today's jobs, and no new
  request to GitHub.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- Several guards copy `scripts/pipeline.mjs` alone into a scratch project, so it may import
  no other script at the top.
- When the job before it ends, a waiting job starts before the earlier run's gate has
  finished: read the end-to-end job's own result, not only the gate's.
- A job that lists permissions has only those. The main branch's jobs list none and get the
  caller's.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: what is owed, the plan and the command, in real git repositories with a stub `gh`;
  the text of the shipped workflow.
- `integration`, `end-to-end`: none. The jobs start for real only on GitHub, in a project
  with an end-to-end stage, which this repository is not.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | the list read at a revision, `owedTests`, `owed`, `plan` on a push |
| `templates/github/tropis-pipeline.yml` | the main branch's jobs run what is owed, in turn |
| `templates/README.md` | the operator guide's pipeline section |
| `templates/end-to-end-reach.txt` | its comment on the main branch's run |
| `templates/optional-features.yaml` | the feature's text |
| `docs/user/guides/maintainer.md` | the same choice, in one bullet |
| `framework/DECISIONS.md` | a new decision; FW-153 amended |
| `guards/pipeline.test.js` | **changes** — stops holding: the main branch runs every end-to-end test after a merge whose pull request ran some, a push plans that without asking GitHub, and the main branch's job deploys and tests without first asking what is owed; allowed by: criterion 1 and criterion 2 |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-24-main-branch-runs-only-the-end-to-end-tests-still-owed.md` | handover report, review record |

## Tasks

1. The list, tests and prose read at a revision; `owedTests` and `owed`, with their cases.
2. `plan` on a push, with its cases.
3. The workflow and its cases.
4. The operator guide, the maintainer's guide, the feature's text, the decision, the release
   note.
5. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard pipeline` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard optional-features` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-24-main-branch-runs-only-the-end-to-end-tests-still-owed.md` | `fails` for `guards/pipeline.test.js`, on the expectations its row names | `passes` |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | cases on `owed` over several merges in real repositories: each by its own change, the list changed between two merges, a failed run, a cancelled run, a run that passed, a rebase merge; the workflow case on the job that asks again |
| 2 | one case for each reason of decision 4 |
| 3 | the decision |

Append a handover report to this file when the work is committed.

## Handover report

Built by the session that wrote the plan. Git 2.43.0, Node 22, on Linux x86_64, in a Claude
Code cloud session.

- Every task is done. Two rules were added while building, both in the spirit of decisions 2
  and 4. A merge of prose and framework files alone owes nothing, though its pull request ran
  no test. A branch pushed as it was, so that the merge commit is the pull request's own head,
  owes every test, because the commit before it is then the branch's own.
- `pipeline`: every case passes. Each of four breaks in a copy of the script turned its cases
  red: a failed run taken as settled, the list read from the checkout, prose merges judged by
  the list, and a rebase merge's commits counted apart.
- `npm --prefix .tropis test`: 355 passed.
- The replay: `` replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``.
  Its seven failing cases are on a push that plans without asking GitHub, the words of the
  summary, and the main branch's job running every test.
- The first self-check found the new decision naming a file no project has. Fixed; the guards
  that failed on it were run again and pass.
- Read in GitHub's documentation on 2026-12-24: `queue: max` keeps up to 100 waiting jobs and
  cancels the rest, and a job's concurrency may read the `needs` context.
- After two fresh reviews, decision 3 is stricter than written above: after a run that
  failed, was cut short or was started again, and while an earlier one may still fail,
  every test is owed, not only that run's share. A pull request into another branch than
  the main one runs every test. Both replace special cases that lost a test in some order
  of merges and restarts; FW-154 says how it is now.
- Not observed: the jobs on GitHub. This repository has no end-to-end stage.
- No fresh-agent check is owed for `framework/`: only decisions were added there, which
  instruct no agent.

## Review record

Written by the session that built the plan, from the reports of five fresh Claude Code
subagents on `claude-opus-5-6`, Linux x86_64, git 2.43.0. Three read the whole branch; the
last two read only the fixes that changed what counts as owed. Subagent tokens: 185,039,
160,637, 201,920, 139,280 and 139,452.

### Checks re-run

- By the reviewers: `pipeline` from the committed branch, twice whole and otherwise the cases
  that bear on the change; `criteria-covered.mjs check` and the documentation check. Between
  them they broke the script about thirty ways. Of the breaks no case noticed, those that could
  lose a test by an ordinary route now have one.
- By the builder, on the final commit: `pipeline`, `framework-integrity`,
  `optional-features`, `decision-titles`, `private-material`, `host-neutral`, the replay and
  the installed release's checks. The pull request's required check runs the whole self-check.

### Found

Public exposure: every reviewer read the diff it was given for names, home paths, hostnames,
addresses and session ids: nothing.

Search guidance: one sentence and one bullet of `docs/user/guides/maintainer.md` changed. Its
title, description, name and headings still fit, and neither adds a link or a picture.

1. A failed run's tests could be dropped: when it had been given every test because GitHub did
   not answer, when it was started again, or when an earlier merge was — fixed: after a run that
   failed, was cut short or was started again, every test is owed until one passes.
2. A push of prose while an earlier run was still going could turn green and hide that run's
   failure — fixed: while an earlier run may still fail, every test is owed.
3. The list, or the list of tests, removed and put back lost what was owed — fixed: every test
   is owed.
4. A stacked pull request was credited with tests chosen against another base — fixed: it runs
   every test when it merges into another branch than the main one.
5. A stacked pull request of prose, retargeted to the main branch, was credited with tests that
   never ran on the code under it — fixed: a pull request's tests count only where a run of its
   branch shows they passed on that code. A first fix, running every stage on it, asked for an
   environment nobody created; the fourth review caught that, and it was replaced.
6. A commit pushed straight to the main branch was folded into a later pull request that also
   held it — fixed: a commit with a run of its own, and any pushed with it, count by themselves.
7. An older run of the same code was credited with the tests of the final diff — fixed: with
   those of its own commit.
8. `plan` crashed on a list not yet committed, an exact match was hidden by the rebase check,
   and sentences in the guide, FW-048 and FW-153 were out of date — fixed.
9. A list that keeps no listed test runs every test on every push — kept: it is safe, and the
   list's own guard reports it.
10. A rebase merge of 30 commits or more runs every test — kept, and FW-154 says so.
11. A commit pushed straight to the main branch with its run suppressed, then held by a later
    pull request, is still folded into it — kept: it needs an ungated main branch and a skipped
    run, and nothing on GitHub tells it from a rebase merge.
12. The stages other than the end-to-end one are still skipped for a prose pull request
    stacked on unchecked code and retargeted — kept: it was so before this plan.
13. Nothing here shows the jobs on GitHub — kept: this repository has no end-to-end stage. The
    first project with the list shows them.

The last correction, 7, is the edit the fifth reviewer tried and proposed, so no sixth review
was run. No manual check: nothing has a screen.

### Tests changed

- `guards/pipeline.test.js`: a push planned without asking GitHub, the summary said the main
  branch runs every test, and the main branch's job did. Criterion 1 moves all three.
  `` replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``

### Learnings routed

No durable change beyond the decision and the operator guide.
