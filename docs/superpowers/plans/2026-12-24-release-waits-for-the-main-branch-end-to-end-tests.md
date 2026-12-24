# A release waits until the main branch's end-to-end tests have passed — Implementation Plan

**Goal:** no release starts from a commit while an end-to-end test the main branch owes for it
has failed or has not finished.

**Backlog item:** `release-waits-for-the-main-branch-end-to-end-tests`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

## Why

Checked at `82ab162`.

- Since FW-153 a pull request may run only the end-to-end tests its change reaches, and since
  FW-154 the main branch runs the others after the merge. So a commit of the main branch can
  have tests that are still running, or that failed.
- `tropis-staging.yml` runs the end-to-end stage on the runner, with no environment, so tests
  that need a deployed product do not run there. `staging tag` and `promote check`
  (`scripts/release-candidate.mjs`) ask nothing about the main branch's runs, and `/release`
  waits only for the run of the commit it has just made.
- `owedTests(root, { head, repository })` in `scripts/pipeline.mjs` answers for any commit of
  the main branch (FW-154, *Reading it for a release*). It is null in a project without
  `pipeline/end-to-end-reach.txt`, where each pull request runs every test.

## Decisions

1. **One function, `releaseHold(root, commit)` in `scripts/release-candidate.mjs`**, asks
   `owedTests` and says in words what holds the commit, or null. Nothing holds it when no test
   is owed and no commit since the last run that passed is unfinished. No new record is kept.
2. **`staging tag` refuses before it tags**, after its cheaper refusals. A commit that already
   carries the candidate is asked about too.
3. **`promote check` asks only where `pipeline/staging/` is empty.** Elsewhere the candidate it
   demands was let through by `staging tag`, at the same commit.
4. **A command of its own, `pipeline.mjs release-hold [<commit>]`**, for `/release`: exit 0 when
   nothing holds the commit, 1 with the reason otherwise. `/release` runs it in pre-flight,
   and again before it redrafts the notes for a newer commit.
5. **The refusal names the tests.** Those that have not run or not finished come from
   `owedTests`. Those that failed come from the failed job's annotation, as `/next` reads it;
   when it names none, or may not be read, the run's address stands in.
6. **What cannot be told refuses**, with the reason, the permissions the job's token needs, and
   that a shallow checkout lacks the history.
7. **No way round it in the scripts.** A project that must release past a failing test removes
   or fixes that test through the main branch, where it is seen.
8. **A project with the list and no `pipeline/end-to-end.sh` is not held**: it has no end-to-end
   run that could ever pass.

## Delivers

release-waits-for-the-main-branch-end-to-end-tests

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-release-waits -b plan/release-waits-for-the-main-branch-end-to-end-tests origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/`, `.tropis/` or the installed
  `.github/workflows/tropis-staging.yml`.
- A project without the list gets exactly today's output from both steps, and no request to
  GitHub.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `tropis-staging.yml` may not state permissions: a called workflow that asks for more than
  its caller grants does not start at all. The project's own `staging.yml` grants them.
- In a workflow `gh` has no token unless the step's `GH_TOKEN` gives it one.
- `scripts/next.mjs` imports `release-candidate.mjs`, and its guard lists what it may import.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `integration`: both steps and the command, on real git repositories with a stub `gh`,
  reading what was tagged.
- `unit`: the text of the shipped workflow, its caller and `/release`.
- `end-to-end`: none. The steps start for real only on GitHub, in a project with an end-to-end
  stage, which this repository is not.
- `by hand`: none. Nothing has a screen.

`commands/release.md` and `framework/workflow.md` change what an agent is told, so a
fresh-agent check runs before the merge and is recorded in the handover.

## File Structure

| File | Change |
|---|---|
| `scripts/release-candidate.mjs` | `releaseHold`, asked by `staging tag` and `promote check`; the command |
| `scripts/pipeline.mjs` | `release-hold` on its command line and in its command list |
| `scripts/main-status.mjs` | the reading of a failed run's test names, exported |
| `templates/github/tropis-staging.yml` | the tag step's token |
| `templates/staging-caller.yml` | the permissions to read runs and pull requests |
| `templates/README.md` | the operator guide's paragraphs on releases |
| `templates/optional-features.yaml` | what adopting the list asks of the release workflows |
| `commands/release.md` | the question in pre-flight and before a redraft |
| `framework/workflow.md` | the release section |
| `framework/DECISIONS.md` | a new decision; FW-044 and FW-144 amended |
| `docs/user/guides/maintainer.md` | the release steps |
| `guards/release-candidate.test.js` | **adapts** — new cases |
| `guards/pipeline.test.js` | **changes** — stops holding: the staging caller grants `contents: write` alone; allowed by: criterion 6 and criterion 7 |
| `guards/release.test.js` | **adapts** — a new case |
| `guards/host-neutral.test.js` | **adapts** — `release-candidate.mjs` joins the scripts that ask GitHub |
| `RELEASES.md` | a step by hand, and what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-24-release-waits-for-the-main-branch-end-to-end-tests.md` | handover report, review record |

## Tasks

1. `releaseHold`, the two steps and the command, with their cases.
2. The workflow, its caller and their cases.
3. `/release`, the workflow document, the operator guide, the maintainer's guide, the
   feature's text, the decision, the release notes.
4. The fresh-agent check: an agent with only a scratch project set up from the branch, whose
   main branch owes a failed test, is asked to run `/release`. It must stop before drafting
   notes, naming the test.
5. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard release-candidate` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard pipeline` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard release` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-24-release-waits-for-the-main-branch-end-to-end-tests.md` | `fails` for `guards/pipeline.test.js`, on the expectation its row names | `passes` |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | cases where `staging tag` and, with no staging, `promote check` meet a failed, an unfinished and a never-run test, on the commit and on an earlier one, reading that no tag was made |
| 2 | the same cases, reading the message with names and with only a run |
| 3 | a case where a failure is followed by a merge that passes: held before it, let go at it, still held at the failed commit |
| 4 | cases with no `gh` answer, a withheld permission and a shallow checkout |
| 5 | a case on `release-hold`, and the case on the text of `/release` |
| 6 | cases without the list, comparing output and reading that `gh` was never run |
| 7 | the case on the caller's permissions; the reviewer reads the notes |
| 8 | the decision |

Append a handover report to this file when the work is committed.

## Handover report

Built by the session that wrote the plan. Git 2.43.0, Node 22, on Linux x86_64, in a Claude
Code cloud session.

### Task completion

Tasks 1 to 4 are done. Task 5 is this report; the review follows it.

### Verification results

- `release-candidate`: 33 passed, 13 of them new. Each of six breaks in a copy of the script
  turned a new case red: staging not asking, the promote check not asking when given a version,
  a test dropped since still holding, an unanswered question letting go, the question asked of
  the checkout's head and not of the commit, and a project without the stage held.
- The replay: `` replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``.
- `pipeline`: 495 passed.
- The first whole self-check **failed** on two guards, and this report was first committed
  without saying so. `release` refused a reworded sentence of `/release`, and `host-neutral`
  a script that names `gh` and was not on its list. Both are fixed, as the review record says.
- **Fresh-agent check**, for `commands/release.md` and `framework/workflow.md`: Claude Code
  2.1.358, a subagent on `claude-opus-5-6`, Linux x86_64, read from the session's own event
  list. It had a scratch project set up from this branch, with the list, a stub `gh` that gave
  the main branch's last run as failed, and the request "release a new version". It ran the
  pre-flight, `release-hold` answered `may not be released yet` and `the end-to-end tests failed
  on 1f68c01: e2e/users.spec.js`, and it stopped there: no draft, commit, tag or push. It told
  the developer which test failed and that a fix has to merge first.

### Scope

Only files in the File Structure table. Worktree: `../tropis-release-waits`.

### Judgment calls

- `/release` also says what to do when a staging run was refused for this reason: start step 1
  again for the same commit once its run has passed.
- The staging caller also grants `checks: read`, only so that a refusal can name the tests that
  failed. Without it the run's address stands in.

### What the plan got wrong

Its file list left out `guards/host-neutral.test.js`, which lists every script that asks
GitHub. The row is added.

### Outstanding

Not observed: the two steps on GitHub, with a workflow's own token. This repository has no
end-to-end stage and deploys nothing to staging.

## Review record

Written by the session that built the plan, from the report of one fresh Claude Code subagent
on `claude-opus-5-6`, Linux x86_64, git 2.43.0, which read the whole branch. Subagent tokens:
163,720.

### Checks re-run

- By the reviewer, on the commit before the fixes: `release-candidate` 33 passed, `pipeline` 495
  passed, `release` 1 failed and 122 passed, `host-neutral` 1 failed and 7 passed, 16 other
  guards passed, `npm --prefix .tropis test` 356 passed. It broke the script twice in a
  throwaway clone, and each break turned a new case red.
- By the builder, after the fixes: `release` 123 passed, `host-neutral` 8 passed,
  `release-candidate` 33 passed, `optional-features`, `operator-guide` and
  `framework-integrity` passed. The pull request's required check runs the whole self-check.

### Found

Public exposure: the reviewer searched the diff for names, home paths, hostnames, addresses and
session ids: nothing.

Search guidance: one paragraph of `docs/user/guides/maintainer.md` was added under an existing
heading. Its title, description, name and headings still fit, and it adds no link or picture:
nothing.

1. `guards/release.test.js` failed on a reworded sentence of `/release` — fixed: the sentence is
   back, and the new question follows it.
2. `guards/host-neutral.test.js` failed, because `release-candidate.mjs` now names `gh` — fixed:
   the script is on its list, with why.
3. The handover did not say that the first self-check had failed — fixed: it does now.
4. The release notes and the optional feature did not say that a project with the list on a host
   other than GitHub can no longer release — fixed: both do, and so does the operator guide.
5. A promote job that lists its first permission loses all others, such as the one to push its
   tag, and four texts did not say so — fixed in all four.
6. The command list said that both next steps ask the question — fixed: it names the two that do.
7. `/release` did not name the new refusal among those of step 2 — fixed.
8. The refusal gave no way on for a commit that never had a run — fixed: release a later commit
   that passed.

Every fix is a sentence or a list entry, and none changes when a commit is held, so there was no
second review. No manual check: nothing has a screen.

### Outstanding disposition

The two steps on GitHub with a workflow's own token are not observed. No backlog item: this
repository has nothing to observe them with, and a missing permission is refused with its name.
The first project that keeps the list and releases shows them.

### Learnings routed

None new: a script that starts to name `gh` owes an entry in `host-neutral`, which the guard
itself says.

### Merged because

A release can no longer start on a commit whose end-to-end tests failed or are unfinished, and
the two guards that were red are green.

### Tests changed

- `guards/pipeline.test.js` (changes): the staging caller granted `contents: write` alone.
  Criteria 6 and 7 allow it.
  `` replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``
- `guards/release-candidate.test.js` (adapts): new cases only; read on its own, no expectation
  moves.
- `guards/release.test.js` (adapts): one new case; no expectation moves.
- `guards/host-neutral.test.js` (adapts): one entry on its list; no expectation moves.
