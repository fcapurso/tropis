# This repository's checks run with a token that can only read — Implementation Plan

**Goal:** no job of this repository's own workflows that runs its checks holds a token that can
change the repository.

**Backlog item:** `this-repositorys-checks-cannot-write`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

## Why

Checked at `db7d84c`.

- `.github/workflows/pipeline.yml`, which runs the checks of a pull request and of a push to the
  main branch, grants `actions`, `contents` and `pull-requests`, each `read`. Nothing to change.
- `.github/workflows/ci.yml` tags a release. Its one job `release` has `contents: write` and runs
  `scripts/check-blueprint.sh` before it tags, with the packages that installs. So everything the
  self-check runs has a token that can push.
- `.github/workflows/try-candidate.yml` has one job with `contents: write`. It runs
  `.github/scripts/try-candidate.mjs`, which pushes the candidate's tag and then runs
  `check-version.mjs`, which runs the self-check twice.
- The other files, `tropis-*.yml`, are the installed release's. `tropis-saved-secrets.yml` starts by
  itself and states its permissions; the rest start only through `workflow_call`, so the job that
  calls them decides what their token may do.
- No guard looks at the permissions of this repository's own workflows. A job that states none gets
  the repository's default, a setting outside the repository that anyone with admin rights changes.

## Decisions

1. **In `ci.yml`, a job `check` that reads, then `release` that writes.** `check` takes every step
   before the tag, and the question whether the documentation can be published. `release` checks out
   the commit it is given, tags it and pushes the tag, and runs nothing of the repository. A failure
   to answer the documentation question now stops the release before the tag rather than after it.
2. **In `try-candidate.yml`, a job `tag` that writes, then `try` that reads.** The tag still goes up
   before the try, so it names what was tried even if the try dies.
3. **`try-candidate.mjs` gets one command for each: `tag <X.Y.Z> [--commit <hash>]`, which prints the
   tag alone on standard output, and `try <tag> [--entry <file>] [--run <url>]`.** The form that did
   both goes: only the workflow used it.
4. **The guard covers each workflow with a trigger besides `workflow_call`**, and says of each job:
   - it states its permissions on the job, by name. Permissions of the whole workflow do not count,
     nor do `read-all` and `write-all`;
   - outside the installed release's files, each `write` has its reason in a comment on its line;
   - a job with a `write` runs none of the checks, by the commands that start them.
5. **It is a guard of this repository only**, in `FRAMEWORK_GUARDS`, with a planted defect.
6. No decision record, release note or user documentation: a project that installs Tropis sees none
   of this. The workflows' comments say why the jobs are apart.

## Delivers

this-repositorys-checks-cannot-write

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-checks-cannot-write -b plan/this-repositorys-checks-cannot-write origin/main` |

## Global Constraints

- Edit nothing under `.claude/` or `.tropis/`, nor a `.github/workflows/tropis-*.yml` file: they are
  the installed release.
- The file names, inputs, run title and artifact of both workflows stay: `/release` uses them.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `guards/linked-start.test.js` starts every script with an unknown option and expects its usage.
- A guard that calls `isBlueprintTree` must be listed in `FRAMEWORK_GUARDS`, and a new guard file
  needs its entry in the test coverage file.
- Neither workflow can be run before the merge: both refuse to start anywhere but on the main
  branch, and they push tags. They first run at the next release.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the new guard on the real workflows and on made-up ones; the release job's own steps, run
  in a scratch repository, with the tag made in a second checkout as on GitHub.
- `integration`: `try-candidate.mjs tag` and then `try`, from two checkouts of one bare repository.
- `end-to-end`: none now. The candidate try is that level, and it runs at the next release.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `.github/workflows/ci.yml` | the jobs `check` and `release`; a reason beside each write |
| `.github/workflows/try-candidate.yml` | the jobs `tag` and `try` |
| `.github/scripts/try-candidate.mjs` | the commands `tag` and `try` |
| `guards/own-workflow-permissions.test.js` | new |
| `guards/release.test.js` | **changes** — stops holding: the release workflow has the jobs `release` and `docs`, and the script tags and tries in one command; allowed by: criterion 1 |
| `scripts/check-blueprint.sh` | the guard in `FRAMEWORK_GUARDS`, and its planted defect |
| `docs/playbooks/test-coverage.yaml` | the new guard |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2026-12-31-this-repositorys-checks-cannot-write.md` | handover report, review record |

## Tasks

1. The guard, seen to fail on both workflows as they are.
2. The script, the two workflows, and the cases of `guards/release.test.js`.
3. The self-check's list and plant, and the coverage file.
4. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard own-workflow-permissions`, and the same for `release`, `linked-start`, `private-material` | all cases pass | names the failing case |
| The new guard against the workflows of `origin/main` | names the job `release` of `ci.yml` and the job `try` of `try-candidate.yml` | names neither |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| `node .tropis/scripts/replay-tests.mjs` with this plan | the old `guards/release.test.js` fails on the job names and on the script's old form | it passes |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | the guard's cases on the real workflows; the cases of `guards/release.test.js` that hold which job checks and which one tags |
| 2 | a case with a job that states none, and the defect planted in the self-check |

Append a handover report to this file when the work is committed.

## Handover report

### Task completion

Tasks 1 to 3 are done.

### Verification results

Claude Code 2.1.358, node v22.24.0, git 2.43.0, Linux x86_64, in a Claude Code cloud session, at `7030779`.

- `--guard own-workflow-permissions`: `Guard own-workflow-permissions passed against the export of
  HEAD.` `release`, `linked-start`, `private-material` and `framework-integrity` passed too.
- The new guard against the workflows as they were at `db7d84c` named `ci.yml, job release: runs the
  checks with a token that can write` and the same for `try-candidate.yml, job try`, and each of
  the three writes without a reason.
- replay `guards/release.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  15 of its cases fail. They look for the checks in the job `release` or give the script the old
  form, as the plan's row says.
- The full self-check runs again as the pull request's required check.

### Scope

Only files in the File Structure table. Worktree: `../tropis-checks-cannot-write`.

### Judgment calls

- The question whether the documentation can be published comes before the self-check, not after it:
  it takes a second, and its failure should not cost a whole self-check.
- `try` refuses a tag that `origin` does not have, with a message of its own.
- The release job's checkout takes the one commit it tags, without history. The cases run its steps
  in such a checkout, against a bare repository.
- The guard names the commands that start the checks in a list. A new command that starts them has
  to be added to it.

### What the plan got wrong

Nothing found.

### Outstanding

Neither workflow has run on GitHub in its new form: both start only on the main branch and push
tags. The next release runs them, the candidate try first, which marks a commit but releases nothing.

## Review record

Written by the session that built the plan, from the report of one fresh Claude Code 2.1.358
subagent on Opus (`opus`, claude-opus-5-6), which reviewed `2009661`. Node v22.24.0, git 2.43.0,
Linux x86_64, in a Claude Code cloud session. Subagent tokens: 126,242.

### Checks re-run

- By the reviewer: the guards own-workflow-permissions, release, linked-start, private-material,
  framework-integrity and own-workflow-runners passed. The new guard failed on the workflows as they
  were, naming both jobs, and on the self-check's planted defect, for the reason it is planted. The
  plan check passed, and every changed file is in the plan's table.
- By this session, after the fixes: own-workflow-permissions and release. The self-check on the
  commit that merges is the pull request's required check.

### Tests changed

- `guards/release.test.js`: **changes**. The release workflow no longer has only the jobs `release`
  and `docs`, and the script no longer tags and tries in one command; criterion 1 allows it.

  replay `guards/release.test.js`: fails — its main-branch version fails on this branch's code (exit 1)

  The 15 cases that failed are those of the release job, the docs job and the candidate try, on what
  the row names.

### Found

Public exposure: the reviewer read the whole diff for private material: none.

1. A comment in `ci.yml` said that no job whose token can push runs the commit's code, while the docs
   job builds the documentation, packages included — fixed: it names the release job, and says what
   the docs job does. Building and pushing the documentation in two jobs is not part of this item:
   that is no check, and `tropis-docs.yml` is a shipped workflow.
2. The guard missed checks started in a job that writes through an action or a workflow of this
   repository, `node --test`, or an install of packages — fixed, with cases: such a job may use none
   of this repository's actions or workflows but the one for the documentation.
3. The guard missed a write given through a YAML alias — fixed, with a case.
4. The backlog item was not yet moved to shipped, and this record was missing — done here.

The fixes are mechanical: the reviewer named each gap, and each has a case that fails without it.

### Outstanding disposition

Both workflows first run in their new form at the next release. No backlog item, since nothing is
left to build. No manual check: nothing here has a screen.

### Learnings routed

The guard's messages say what to do, and the workflows' comments say why the jobs are apart. No
other durable change: no project that installs Tropis sees this.

### Merged because

Both criteria are held by the guard and by the cases that run the release's own steps, and every
finding is answered above.
