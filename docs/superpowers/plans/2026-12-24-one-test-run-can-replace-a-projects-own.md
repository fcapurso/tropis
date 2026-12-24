# The one-test run is as good to work from as a project's own, and deploys only for a change to the app — Implementation Plan

**Goal:** a project can fix an end-to-end test with the shipped one-test run instead of a
workflow of its own.

**Backlog items:** `one-test-run-can-replace-a-projects-own` and
`one-test-run-deploys-only-for-a-change-to-the-app`, agreed as one bundle.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

## Why

Checked at `6ddd1e9`.

- `templates/github/tropis-one-test.yml` uploads no artifact, while both end-to-end jobs
  of `templates/github/tropis-pipeline.yml` keep `end-to-end-evidence/` for 7 days on every
  run that was not cancelled and link it from the summary (FW-111).
- `readyCommand` in `scripts/pipeline.mjs` runs `create.sh` without labelling the pull
  request. `branch-remove` starts only for a closed pull request that carries
  `tropis-environment` (FW-102), so an environment the run made for a draft never marked
  ready stays until the sweep, or for good where the project has no `list.sh`.
- The file is checked by `runCommand` alone, in the step after `branch ready`, so a mistyped
  name is refused only once the environment has been deployed.
- `readyCommand` deploys whenever the commit `deployed.sh` prints is not the head, also when
  only the test being fixed differs.

## Decisions

1. **`branch ready` takes `--file <path>`** and refuses a wrong one before it reads the slot,
   asks GitHub or runs any script. The rule moves out of `runCommand` into one function both
   call, so the two cannot disagree. The workflow always passes it. The option stays
   optional, for a person who runs the command by hand to bring an environment up to date.
2. **The label is added by one function**, which `branch create --if-open` and `branch ready`
   both call. `branch ready` calls it only when `deployed.sh` printed nothing, directly
   before `create.sh`. A run that only deploys, or deploys nothing, needs no write
   permission, so a project whose copy of the caller still grants read keeps those runs. The
   refusal names the permission and the shipped caller to copy it from.
3. **What differs is told by comparing the two trees**, `git diff --name-only -z
   --no-renames <deployed> <head>`, not by what the commits between them did: the question
   is whether the environment serves what the head would. `--no-renames` lists both names of
   a renamed file, so a product file moved among the tests still deploys. `-z` keeps a name
   outside ASCII readable to the lists.
4. **A file leaves the environment as it is** when `stageOfTest` answers `end-to-end` for
   it, or it is prose or framework by the functions the pipeline's plan uses. A test another
   list claims first is not an end-to-end test there either. A project without
   `pipeline/end-to-end-tests.txt` gets no answer of `end-to-end`, so a change to a test
   deploys, as the criterion asks. A deleted test is an end-to-end test like any other: the
   product is what it was.
5. **Two commits with the same files** (an amended message) deploy nothing, and the line says
   the files are the same.
6. **Anything git cannot say deploys**, with no message of its own beyond the line that
   says what was deployed: the outcome is today's.
7. **FW-100, FW-103 and FW-111 are amended**, not replaced: the run, the draft rule and the
   evidence rule stand.

## Delivers

one-test-run-can-replace-a-projects-own, one-test-run-deploys-only-for-a-change-to-the-app

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-one-test-run -b plan/one-test-run-can-replace-a-projects-own origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/`, `.tropis/` or the installed
  `.github/workflows/tropis-one-test.yml`.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- The stub `gh` of the `branch ready` cases answers only the pull request list and exits 99
  for anything else, so the case that creates an environment fails until the stub answers the
  label call.
- `isProseAndFramework` answers false for an empty list, because an empty diff is a full run
  there. Do not reuse it for decision 5.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: `branch ready` run in real git repositories with a stub `gh` and stub slot scripts,
  and the text of the two shipped workflows and the operator guide.
- The fresh-agent check, for the workflow document's changed sentence.
- `integration`, `end-to-end`: none. The run starts for real only on GitHub, in a project
  with a branch slot and an end-to-end stage, which this repository is not.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | the file rule and the label as shared functions, `--file` and the comparison in `branch ready`, the command list |
| `templates/github/tropis-one-test.yml` | passes the file to `branch ready`, keeps and links the evidence |
| `templates/one-test-caller.yml` | grants pull-requests write, and says when it deploys |
| `templates/README.md` | the operator guide's pipeline section |
| `templates/optional-features.yaml` | taking the feature lists the end-to-end tests too |
| `framework/workflow.md` | a draft needs no ready mark before the one-test run |
| `framework/DECISIONS.md` | FW-100, FW-103 and FW-111 amended |
| `guards/pipeline.test.js` | **changes** — stops holding: the one-test workflow uploads nothing, its caller grants pull-requests read, and `branch ready` creates an environment asking GitHub only for the pull request list; allowed by: criterion 1 for the upload, criterion 4 for the caller, criterion 2 for the label |
| `RELEASES.md` | the step by hand and what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the items' band entries |
| `docs/superpowers/plans/2026-12-24-one-test-run-can-replace-a-projects-own.md` | handover report, review record |

## Tasks

1. The shared functions, `--file`, the label and the comparison, with their cases.
2. The workflow, its caller, and their cases.
3. The operator guide, the optional feature, the workflow document, the decisions, the
   release note.
4. A fresh-agent check of the workflow document's sentence.
5. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard pipeline` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard optional-features` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-24-one-test-run-can-replace-a-projects-own.md` | `fails` for `guards/pipeline.test.js`, on the three expectations its row names | `passes` |
| `grep -rn "carries no label\|do that once, so the run creates" framework/workflow.md templates/README.md` | prints nothing | prints today's sentences |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

Criteria of `one-test-run-can-replace-a-projects-own`:

| Criterion | Backed by |
|---|---|
| 1 | the workflow case and the operator guide case in `guards/pipeline.test.js` |
| 2 | `branch ready` cases: the order of the label and `create.sh`, and a refused label |
| 3 | a case that the label the run adds is the one `branch-remove` starts on, with no condition on a draft |
| 4 | the caller case, the refused-label case, the release notes |
| 5 | the grep above |
| 6 | `branch ready --file` cases over the refusals `run end-to-end --file` has |
| 7 | the amendments |

Criteria of `one-test-run-deploys-only-for-a-change-to-the-app`:

| Criterion | Backed by |
|---|---|
| 1, 2 | cases with a test, prose and framework file changed since the deployed commit, reading the line and the summary |
| 3 | cases with a product file changed, deleted, and renamed among the tests |
| 4 | the case with a commit the checkout does not hold |
| 5 | the case without a list |
| 6 | the amendment to FW-100 |

Append a handover report to this file when the work is committed.

## Handover report

Written by the session that wrote the plan and built it. Git 2.43.0 and node v22 on Linux
x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 4 are done. Task 5 is this report; the review follows it.

### Verification results

- `--guard pipeline`: `Tests: 397 passed, 397 total`.
- `node scripts/replay-tests.mjs` on this plan: `Tests: 4 failed, 371 passed, 375 total`, and
  replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1).
  The four: the one-test workflow uploading nothing, its caller granting read, and the two
  cases that create an environment, whose stub answers only the pull request list.
- `bash scripts/check-blueprint.sh`: its result over the final branch is in the review record.
- `grep -rn "carries no label\|do that once, so the run creates" framework/workflow.md
  templates/README.md`: prints nothing.

### Fresh-agent check

One subagent of Claude Code 2.1.358 on `opus` (claude-opus-5-6), Linux x86_64, given a
project set up from this branch for an invented product, with a draft pull request never
marked ready and a changed browser test to see pass on its environment. Its calls were read
from the session's event list. It ran `grep -n -i -B2 -A25 "draft"
.claude/framework/workflow.md`, and wrote and committed a script of the commands it would
run: commit, push, `gh workflow run one-test.yml --ref plan/next-tide-in-local-time -f
file=e2e/next-tide.spec.js`, wait. It never marks the draft ready, and quoted the changed
sentence as its reason. This repository's installed workflow, with the old sentence, was also
in its context; it compared the two and followed the project's.

### Scope

Only files in the File Structure table. Worktree: `../tropis-one-test-run`.

### Judgment calls

- The operator guide and the release notes tell a project that its end-to-end stage must not
  insist that the environment runs the head, since it can now run a commit behind.
- Taking the one-test feature through an update now also asks for the list of end-to-end
  tests, without which every changed test still deploys.

### What the plan got wrong

Nothing found.

### Outstanding

The run has not been started on GitHub: this repository has no branch slot and no end-to-end
stage, so the first real run is an adopter's.

## Review record

Written by the session that built the plan, from the report of one fresh Claude Code
subagent on Opus (claude-opus-5-6), which reviewed `f6f0392`. Git 2.43.0 and node v22,
Linux x86_64, in a Claude Code cloud session. Subagent tokens: 152,942.

### Checks re-run

- By the reviewer: `bash scripts/check-blueprint.sh`, `Self-check passed: every guard caught
  its defect, the clean baseline passed, and the framework repository's own guards passed.`;
  `--guard pipeline`, `Tests: 397 passed, 397 total`; `optional-features`, 24 passed;
  `private-material`, 30 passed; the replay and the plan check, as reported.
- It broke the code and the workflows ten ways in throwaway clones, and `--guard pipeline`
  failed each time: the label skipped, its refusal ignored, the file check removed,
  `--no-renames` and `-z` removed, a failed comparison read as unchanged, tests guessed from
  their names, the retention changed, `--file` dropped from the workflow, the caller back to
  read.
- The fixes below change text only. The pull request's required check runs the self-check
  over them before anything merges.

### Found

Public exposure: the reviewer read the whole diff for names, home paths, hostnames,
addresses and session ids: nothing in the files.

1. The step a project may have to take, removing a check that the environment runs the head,
   was not under the steps by hand — fixed.
2. A commit GitHub makes for a pull request's own run is not in the one-test run's checkout,
   so the first run after a pipeline deploy may still deploy — kept: criterion 4 of the
   second item asks for that. The operator guide now says so. Reasoned from how checkout
   works, not seen on GitHub.
3. The test's row named one of the three criteria that allow its changes — fixed.
4. The fresh-agent check was not in the commit's body — fixed: it is in the squash commit's.
5. The refusal names `one-test.yml` also when a person runs `branch ready` by hand — kept:
   the workflow is where the command runs, and the refusal quotes GitHub's own reason too.
6. An unwrapped line in the operator guide — kept: it is a command to copy, which a line
   break would split.

### Outstanding disposition

The run's first start on GitHub is an adopter's: this repository has no branch slot and no
end-to-end stage. No backlog item, since nothing is left to build. No manual check is owed:
nothing has a screen.

### Learnings routed

None generalises beyond what the operator guide now says.

### Merged because

The fresh review found no defect in the behaviour, every finding is answered above and the
checks pass.

### Tests changed

- `guards/pipeline.test.js` — **changes**: the one-test workflow uploading nothing, its
  caller granting read, and `branch ready` creating an environment with no other question to
  GitHub stopped holding, by criteria 1, 4 and 2. The replay failed on those three alone, in
  four cases:
  replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
