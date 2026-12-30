# A job on a project's own runner ends by deleting what it left — Implementation Plan

**Goal:** on a runner of its own, a project's next job finds nothing the last one left:
no evidence, no test results, no saved sign-in.

**Backlog item:** `a-job-leaves-no-test-output-on-the-runner`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

## Why

Checked at `1d85257`.

- A machine GitHub provides is thrown away after a job. A self-hosted runner keeps its
  working folder, and no job of the workflows in `templates/github/` deletes anything.
- `actions/checkout` runs `git clean -ffdx` and `git reset --hard HEAD` before it fetches
  (its `clean` input, on by default), so the *next* job of the same repository starts
  clean. Until then, which may be days, what the last job wrote stays on the disk, and a
  file outside the working folder, such as a report in `/tmp`, stays for good.
- GitHub empties `RUNNER_TEMP` at the start and the end of each job, so nothing here has to.
- Evidence uploads already say `retention-days: 7`. Coverage uploads name no retention, so
  they stay as long as the repository's setting, and `scripts/coverage-reports.mjs` reads the
  newest for the testing page.
- `scripts/set-up-project.sh` writes the ignore lines with `append_once`, and a take adds a
  missing one through `appendMissingLines` in `scripts/take-version.mjs`. Neither names
  evidence, test results, sign-ins or `.env` files.

## Decisions

1. **The whole working folder is cleaned, not a list of folders.** `pipeline.mjs clean` runs
   `git reset --hard HEAD` and `git clean -ffdx` at the project root. A list would miss the
   folder a project's test tool chose. Nothing is lost that the next job would have kept: its
   checkout deletes the same files.
2. **It acts only on a self-hosted runner**: `RUNNER_ENVIRONMENT` is `self-hosted`, and the
   project root is inside `GITHUB_WORKSPACE`. Anywhere else it says so and deletes nothing, so
   nobody loses work by typing it.
3. **It is the last step of every job in the five shipped workflows**, with
   `always() && runner.environment == 'self-hosted'`: after a failure and a cancel too, and
   after the uploads. One rule for every job, the gate included, is one a guard can hold.
4. **`pipeline/clean.txt` names what a project leaves outside the working folder**: one path
   per line, `#` for comments. A path is absolute, or starts with `~/` or `$TMPDIR/` (the
   system's temporary folder); its last name may hold `*`. Refused, naming the line: any other
   form, a `..`, a last name of only `*`, and a path that is or holds the working folder, the
   home folder or a temporary folder. It is read from the commit, after the reset.
5. **What is already gone is no failure. What cannot be deleted is**, naming it: a silent
   leftover is what the step exists to prevent, and a file the runner's user cannot delete
   breaks the next checkout anyway. Every line is tried before it exits 1.
6. **The ignore lines** are `end-to-end-evidence/`, `integration-evidence/`, `test-results/`,
   `.auth/` (at any depth, so Playwright's `playwright/.auth/` too), `.env`, `.env.*` and
   `!.env.example`. In an ignore file the last match wins. So `.env` and `.env.*` go to the
   *top* of a project's file, where its own `!.env.test` still wins, and `!.env.example` to
   the end, where it wins over a `.env*` the project already has. A file already tracked stays
   tracked.
7. A new decision in `framework/DECISIONS.md`, numbered at the merge.

## Delivers

a-job-leaves-no-test-output-on-the-runner

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-clean-runner -b plan/a-job-leaves-no-test-output-on-the-runner origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/`, `.tropis/` or the installed
  `.github/workflows/tropis-*.yml`.
- A case that runs `clean` does so in a temporary repository, with its own `HOME`, `TMPDIR`
  and `GITHUB_WORKSPACE`.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `guards/take-version.test.js` holds this repository's own `.gitignore` to the lines setup
  writes, so it gains them too.
- Other plans of the same sprint edit the workflows and `scripts/pipeline.mjs`: at the
  rebase, the clean step stays last in each job.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: `clean` run as a program in temporary git repositories, and the text of the five
  workflows.
- `integration`: what setup and a take write to a project's `.gitignore`, asked of git itself
  with `git check-ignore`.
- `end-to-end`, `by hand`: none. The step runs for real only on GitHub with a runner of the
  project's own, which this public repository cannot have. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `scripts/clean-job.mjs` | new: what `pipeline.mjs clean` does |
| `scripts/pipeline.mjs` | the `clean` command, the command list |
| `scripts/installed-scripts.txt` | the new script |
| `scripts/set-up-project.sh` | the ignore lines |
| `scripts/take-version.mjs` | a take puts the same two lines first |
| `templates/github/tropis-pipeline.yml` | the last step of each job |
| `templates/github/tropis-one-test.yml` | the last step of each job |
| `templates/github/tropis-staging.yml` | the last step of each job |
| `templates/github/tropis-docs.yml` | the last step of each job |
| `templates/github/tropis-framework-checks.yml` | the last step of each job |
| `templates/README.md` | the operator guide |
| `templates/optional-features.yaml` | taking runners of your own asks what the stages leave outside |
| `bootstrap.md` | the ignore lines setup writes |
| `docs/user/data-and-security.md` | what stays on a runner of your own |
| `docs/user/reference.md` | `pipeline/clean.txt` |
| `framework/DECISIONS.md` | the decision |
| `.gitignore` | the lines setup writes |
| `guards/clean-job.test.js` | new |
| `guards/pipeline.test.js` | **changes** — stops holding: no step follows the end-to-end evidence link, the integration evidence upload, the host step or the one-test run's stage; allowed by: criterion 1 |
| `guards/set-up-project.test.js` | **changes** — new cases for the ignore lines; stops holding: a project's own first ignore line stays the first in its file; allowed by: criterion 4 |
| `guards/take-version.test.js` | **adapts** — a new case for the ignore lines a take adds |
| `docs/playbooks/test-coverage.yaml` | the new script and guard |
| `RELEASES.md` | what you can now do, and the step by hand for an owned pipeline |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-30-a-job-leaves-no-test-output-on-the-runner.md` | handover report, review record |

## Tasks

1. `scripts/clean-job.mjs` and the `clean` command, with `guards/clean-job.test.js`.
2. The step in the five workflows, with its cases.
3. The ignore lines in setup and in a take, with their cases.
4. The guide, the user pages, the decision, the release note.
5. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard clean-job` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-30-a-job-leaves-no-test-output-on-the-runner.md` | `guards/pipeline.test.js` and `guards/set-up-project.test.js` fail on what their rows say stops holding | it passes, or fails elsewhere |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | a case that every job of every shipped workflow ends with the step and its condition, and cases that run `clean` over evidence, test results, a saved sign-in and a changed tracked file |
| 2 | cases with files beside the working folder that stay, links that lead out of it, named files present and gone, and each refused line |
| 3 | a case reading every upload of the shipped workflows: 7 days for evidence, none named for coverage |
| 4 | cases asking `git check-ignore` after setup and after a take, with no file, with lines the project has, and with its own `!` lines |

Append a handover report to this file when the work is committed.

## Handover report

Written by the session that wrote the plan and built it. Git 2.43.0 and node v22 on Linux
x86_64, in a Claude Code cloud session, and GitHub's `ubuntu-latest` where it says so.

### Task completion

Tasks 1 to 4 are done. Task 5 is this report; the review follows it.

### Verification results

- `bash scripts/check-blueprint.sh`, run by the pull request's unit stage on GitHub at
  `a2f16ce` (https://github.com/fcapurso/tropis/actions/runs/52806342387): `Self-check
  passed: every guard caught its defect, the clean baseline passed, and the framework
  repository's own guards passed.` It includes `guards/clean-job.test.js`.
- `--guard clean-job` alone was not run here: the session's permission mode refused it,
  because the guard deletes files, though only in folders it makes. The developer allowed the
  test, and it ran on GitHub as above.
- `node .tropis/scripts/replay-tests.mjs` on this plan, at `a2f16ce`:
  - replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  - replay `guards/set-up-project.test.js`: fails — its main-branch version fails on this branch's code (exit 1)

  The eight cases that failed in the first are the ones that held the last step of a job or
  the whole list of its steps. The one in the second held the project's own line as the first.

### Scope

Only files in the File Structure table. Worktree: `../tropis-clean-runner`.

### Judgment calls

- `/tmp` is refused whole even where `TMPDIR` names another folder.
- A project's `/.env` does not count as `.env`, unlike the other lines, whose leading slash
  is ignored: it covers no `.env` deeper in the project.

### What the plan got wrong

- It marked `guards/set-up-project.test.js` **adapts**. A case there held the project's own
  line as the first of its ignore file, which criterion 4 ends, so the row now says
  **changes**. The `guards/pipeline.test.js` row now also names the one-test run.

### Outstanding

The step has not run on a real self-hosted runner. This repository is public, so it can have
none: the first run is an adopter's.
