# Right after a merge, the main branch finds the run that passed — Implementation Plan

**Goal:** a run whose jobs GitHub cannot list yet no longer hides an older run that passed.

**Backlog item:** `main-branch-finds-the-passed-run-right-after-a-merge`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** tropis-own-workflows-name-actions-by-exact-commit

## Why

Checked at `6d8ab98`, in `scripts/pipeline.mjs`.

- Merging closes the pull request, and the close starts one more pipeline run on the head commit.
  For its first seconds GitHub answers 404 to the question for that run's jobs.
- `firstGreenRun(runs, jobsOf)` walks the runs from the newest and returns the first error it meets.
  `passedMerge` calls it for the pull request that merged, so the close's run ends the search
  before the run that passed is read. Its error reaches `passed --merged`, which then finds nothing
  to skip, and `owedTests`, which then owes every end-to-end test.
- `pullRequestRanTests`, which looks for the run in which the pull request's end-to-end tests
  passed, returns the first error in the same way.
- A run that was read and has no green gate is already passed over for an older one. A green gate
  proves that its commit's code passed, whatever a newer run says, so passing over a run that could
  not be read is as safe.
- The message names the address `gh` was asked for, and the warning under it says the job's token
  needs `actions: read`. The list of runs needs the same permission and was answered a moment
  before, so for the jobs of one run that advice is wrong.

## Decisions

1. **Both searches go on past a run whose jobs cannot be read**, and return the newest such error
   only when no run that passed is found. Every test then runs, as today.
2. **The error says `the jobs of run <id> could not be read: <why>`**, and carries no permission.
   The list of runs keeps its own.
3. **A run of the main branch itself that cannot be read still ends the search**, in
   `mainBranchRun`: it may have failed, and nothing older says otherwise.
4. **No retry and no wait.** The older run is the answer, whenever the newer one becomes readable.
5. `cancelled-create` is left alone: it asks another question, and its error only creates an
   environment again.
6. No decision of its own: FW-048 and FW-154 each get an amendment line.

## Delivers

main-branch-finds-the-passed-run-right-after-a-merge

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-finds-passed-run -b plan/main-branch-finds-the-passed-run-right-after-a-merge origin/main` |

## Global Constraints

- Edit nothing under `.claude/` or `.tropis/`: they are the installed release.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- This repository has no end-to-end stage, so only the guard's made-up project shows the effect.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: both searches against a stub `gh` that answers 404 for a run's jobs, and the shipped
  workflow's own plan step run for a merge of prose.
- `integration`, `end-to-end`: none. GitHub's 404 cannot be had on demand, and this repository has
  no end-to-end stage.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | `firstGreenRun`, `pullRequestRanTests`, and the error of `jobsOf` in `workflowOnGitHub` |
| `guards/pipeline.test.js` | **adapts** — new cases, and its two stubs can leave a run's jobs unreadable |
| `framework/DECISIONS.md` | an amendment line under FW-048 and FW-154 |
| `RELEASES.md` | the change under Unreleased |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2027-01-02-main-branch-finds-the-passed-run-right-after-a-merge.md` | handover report, review record |

## Tasks

1. The new cases, seen to fail on the code as it is.
2. The two searches and the error.
3. The amendment lines and the release note.
4. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| The new cases against `scripts/pipeline.mjs` of `origin/main` | each new case fails | one passes, so it tests nothing |
| `bash scripts/check-blueprint.sh --guard pipeline`, and the same for `decision-titles`, `private-material`, `framework-integrity`, `release-candidate` | `Guard <name> passed` | names the failing case |
| `bash scripts/check-blueprint.sh`, here or as the pull request's required check | ends in `Self-check passed` | names the failing guard |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | a case of `passed` with a newer run that answers 404 and an older green one, for a merge commit and for a branch |
| 2 | a case of `owed` with a newer branch run that answers 404 and an older one whose end-to-end job passed |
| 3 | a case of `passed` and one of `owed` with no run that passed, which read the summary |
| 4 | a case that runs the shipped workflow's plan step for a merge of prose while the close's run answers 404 |

Append a handover report to this file when the work is committed.
