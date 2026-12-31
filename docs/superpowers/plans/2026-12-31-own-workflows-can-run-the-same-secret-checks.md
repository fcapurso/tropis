# A project's own workflow can run the evidence and log checks with one command — Implementation Plan

**Goal:** tests that a project runs in a workflow of its own, outside the pipeline, get the same
protection as a stage: their log is cleaned and what they leave is searched before it is uploaded.

**Backlog item:** `own-workflows-can-run-the-same-secret-checks`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** a-saved-secret-in-a-pull-request-holds-the-merge

## Why

Checked at `ac83efa`.

- `pipeline.mjs run <stage>` cleans a script's output (`runWithCleanLog`), names its secrets in
  `TROPIS_SECRET_NAMES` (`nameSecrets`) and searches its folders (`evidenceChecked`, through
  `checkStage`). All three take their secrets from `TROPIS_SECRETS`, the JSON payload of the shipped
  workflows, and `run` accepts only the names of the stages and runs only `pipeline/<stage>.sh`.
- A workflow of a project's own, such as one that tests after a merge, runs `npx playwright test` or
  the like. It has no stage, and `pipeline/secrets.txt` has no line for it, so today it can use none
  of this.
- `checkStage` knows a coverage report by a path that starts with `coverage/`, so the folder
  `coverage` itself would be judged as evidence.

## Decisions

1. **One command: `pipeline.mjs run-own --secrets <NAME,NAME> --upload <folder> -- <command>`.** It is
   part of `pipeline.mjs`, as `run` is; its code is a module of its own, `own-tests.mjs`.
2. **The secrets are named, and their values are read from the step's environment.** The workflow
   writes each as `APP_PASSWORD: ${{ secrets.APP_PASSWORD }}` under `env`, which is how a test reads
   it anyway. So the names are those of the variables, as in `TROPIS_SECRET_NAMES`.
3. **`--secrets` cannot be left out.** Without the names no value is searched for, and the run would
   look checked. A workflow without secrets says `--secrets none`. In CI a name that the step does
   not have at all stops the command before the tests start: it is a slip in the name or a missing
   line under `env`. One with an empty value is ignored, as on a pull request from a fork.
4. **`TROPIS_SECRETS` is refused.** It belongs to the steps that run a stage, whose names come from
   the project's list. Two sources of names could disagree.
5. **The workflow names the folders it uploads, with `--upload`, once for each.** A project's own
   tests write where they like. A folder is inside the project, is not the project itself, nor in
   `.git` or `.tropis`, and does not lie in another one named: the check moves and deletes what it
   judges. One that does not exist when the tests end is fine. A file in its place fails the step.
6. **`evidence=checked` is written to `$GITHUB_OUTPUT` as for a stage**, and only when `--upload` was
   given, so an upload whose folder nobody named does not run.
7. **The exit status is the command's, or 1 when it passed and the search stops the upload.** A wrong
   argument is 2, before anything runs.
8. **One implementation.** The parts of `run` that name the secrets and search the folders are shared,
   and the settings under `evidence` apply unchanged. The messages say *the step* where a stage's say
   *the stage*.
9. **It runs in the project's folder**, as a stage's script does. The command is given as its words;
   one that needs a shell is `bash -c '…'` or a script.

## Delivers

own-workflows-can-run-the-same-secret-checks

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-run-own -b plan/own-workflows-can-run-the-same-secret-checks origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- Every secret in a test is made up. Nothing names a project.
- Node.js alone: no package, for the command and everything it loads.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- Several guards copy `pipeline.mjs` into a scratch project alone, so it loads `own-tests.mjs` only
  when the command is given.
- `RUNS_PROJECT_SCRIPT` in `stage-secrets.mjs` already matches `pipeline.mjs run-own`, since `\b` stands
  before the hyphen. That is right: with a list, a job that takes every secret at once is refused. Its
  advice to copy a block is wrong for this command and changes.
- A new script needs its line in `scripts/installed-scripts.txt` and in the test coverage file, and
  guard `host-neutral` lists what may name the host's tool.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the command in real git repositories with no package installed, with commands that print,
  fail and leave folders behind; the example job of the operator guide, run step by step from the
  guide's own text.
- `integration`, `end-to-end`: none. The upload exists only on GitHub, in a project with such a
  workflow.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `scripts/own-tests.mjs` | new: the command |
| `scripts/pipeline.mjs` | the command's entry; the naming of secrets and the search shared with it; the list of commands |
| `scripts/evidence-check.mjs` | messages for a step; `coverage` itself is a coverage report |
| `scripts/stage-secrets.mjs` | what the check says of such a step that takes every secret |
| `scripts/installed-scripts.txt` | the script |
| `guards/own-tests.test.js` | new |
| `docs/playbooks/test-coverage.yaml` | the new files |
| `templates/README.md` | the command, a whole example job, what stays the project's own |
| `docs/user/data-and-security.md` | a project's own workflows |
| `framework/DECISIONS.md` | a new decision; FW-159 and FW-162 name it |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2026-12-31-own-workflows-can-run-the-same-secret-checks.md` | handover report, review record |

## Tasks

1. `evidence-check.mjs` and `pipeline.mjs`: share the two parts. The guards of both stay green
   unchanged.
2. `own-tests.mjs` with its cases, and the message of `stage-secrets.mjs`.
3. The operator guide with the example job, the user documentation, the decision, the release note.
4. Run the command once on a real Playwright whose test types a password and fails, with `CI=true`.
5. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard own-tests`, and the same for `evidence-check`, `picture-lists`, `log-filter`, `stage-secrets-check`, `linked-start`, `host-neutral`, `pipeline` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| Task 4 | no planted value in the output or in what is left to upload | a planted value |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | a case with a secret printed, one left in a file, and one name marked as no password, in one command |
| 2 | cases for each exit with what `$GITHUB_OUTPUT` holds; the guide's example job, whose step is run as written and whose upload waits for it |
| 3 | a case that reads `TROPIS_SECRET_NAMES` in the command; one that finds the sentence on the picture helper in the guide |
| 4 | every case runs with the scripts copied where no `node_modules` is on the path |
| 5 | a case that finds both in the guide |

Append a handover report to this file when the work is committed.
