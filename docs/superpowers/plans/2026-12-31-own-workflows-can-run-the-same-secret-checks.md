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

## Handover report

**Built.** Tasks 1 to 4. `pipeline.mjs run-own` is `scripts/own-tests.mjs`. It calls what a stage
uses: `runWithCleanLog` for the log, `secretsToCover` for `TROPIS_SECRET_NAMES`, and
`evidenceChecked`, which now takes its folders from the caller, for the search.

**Decided while building, beyond the plan:**

- A file where `--upload` names a folder fails the step after the command, since only then can it be
  seen, and `evidence=checked` is not written.
- Outside CI a name without a variable stops nothing, so the command can be tried on a person's own
  computer.
- The guide says to give each such command a step of its own: two in one step share one
  `$GITHUB_OUTPUT`, and the first's answer would stand for the second.
- The example job ends with `pipeline.mjs clean` on a runner of the project's own, since deleting
  files stays the workflow's work.

**Checked** (Linux x86_64, node v22, git 2.43):

- `own-tests`, 26 cases, among them the guide's example step run as it is written; with
  `evidence-check`, `picture-lists`, `log-filter` and `stage-secrets-check`, 220 cases passed, the
  last four unchanged. `linked-start`, `host-neutral`, `framework-integrity`, `decision-titles` and
  `private-material` passed.
- Playwright 1.63.0 with `CI=true`: a test that types a password, prints it and fails left it nowhere
  in the output, and its HTML report, which names it, was not left to upload: exit 1, no
  `evidence=checked`. A test with nothing secret kept its report: exit 0 and `evidence=checked`.

**After the first review**, each with a case in `guards/own-tests.test.js`:

- `--upload /` stood for the project itself; it is refused, and so is a pattern such as `results/*`.
- `evidence=checked` is written only when a folder that `--upload` names was there to search, and the
  run says which was not. Decision 5 had an absent folder pass as checked, so a slip in the name
  would have let the upload take another folder unsearched.
- A folder that a link leads out of the project fails the step and is left as it is.
- A message about a wrong argument does not print what does not look like a name or an option,
  except a folder given to `--upload`.
- A step that runs a stage and `run-own` is told to copy the block, as before.

**After the second review**, the first two with a case each:

- The checks told a job that starts `pipeline/<name>.sh` through `run-own` to copy the block of a
  stage, which `run-own` refuses; they say to name the secrets again.
- A link inside the project led past the refusal of the project itself, `.git` and `.tropis`; what a
  folder's path really leads to is compared too.
- The guide and FW-164 say that a wrong folder name beside a right one is not caught, and the user
  documentation that the folders are named.

**Left for the review and the merge:** the plan merges after another that touches four of the same
files. The decision's number may change then.

## Review record

Written by the session that built the plan, from the reports of three fresh Claude Code 2.1.358
subagents on Opus (`opus`, claude-opus-5-6): one of the whole change, two of the fixes the one before
had led to. Node v22.24.0, git 2.43.0, Linux x86_64, in a Claude Code cloud session.

Subagent tokens: 126,951, 149,534 and 99,002.

### Checks re-run

By the reviewers: the guards own-tests, evidence-check, picture-lists, log-filter,
stage-secrets-check, linked-start, host-neutral, private-material, framework-integrity,
decision-titles, pipeline and user-docs passed; the command in several dozen throwaway repositories;
the code broken in 24 ways in throwaway copies, each caught by `own-tests`.

By this session: the full self-check passed before the first review's fixes, and `own-tests` and
`stage-secrets-check` after each round. The self-check on the commit that merges is the pull request's
required check.

### Tests changed

None: `guards/own-tests.test.js` is new.

### Found

Public exposure: all three reviewers read the diff for private material: none.

Search guidance: `user-docs.mjs check` passes, with two warnings on settings this repository does
not set. The changed page keeps its title, description and links, and the new paragraph stands
under a heading that says what it holds: nothing to fix.

1. `--upload /` stood for the project itself, which the search would have moved and could have
   deleted — fixed, with a case.
2. A slip in the name of the only folder let the upload take another one unsearched — fixed, with a
   case: `evidence=checked` needs a folder that was there. A pattern is refused.
3. A wrong name beside a right one is not caught — kept: tests may leave no evidence, so a missing
   folder is no error. The log names it, and the guide and FW-164 say so.
4. A value given in place of a name was printed — fixed, with a case. One in capitals alone still
   is — kept: it cannot be told from a name, whose spelling the message has to show.
5. The guide's example lacked its entry in `.github/workflow-triggers.yaml` — fixed: the guide says it.
6. A job that takes every secret got the wrong advice in some mixes of commands — fixed for a step
   that also runs a stage, and for `run-own` that starts a script under `pipeline/`, each with a case.
   Kept for one step with `run-own` and, on another line, a stage's script started directly: the job is
   still reported.
7. A link led `--upload` out of the project, to the project itself, or into `.git` and `.tropis` —
   fixed, with cases. One to the root of the file system was missed and is fixed without a case, since
   the case would search the whole computer if it failed.
8. Two names for one folder through a link fail with a message that does not say why — kept: nothing
   is uploaded.
9. Settings that cannot be used pass when no folder was left — kept, as for a stage; `evidence=checked`
   is no longer written then.
10. The user documentation did not say that the folders are named — fixed.

### Outstanding disposition

No manual check: nothing here has a screen. The command first runs on GitHub in a project that
installs the release and has such a workflow.

### Learnings routed

FW-164 holds the decision, and FW-159 and FW-162 name it. The operator guide says how to use the
command and what stays the project's own. No other durable change.

### Merged because

Every finding of the three reviews is answered above, and the last review found nothing that had to
change before the merge.
