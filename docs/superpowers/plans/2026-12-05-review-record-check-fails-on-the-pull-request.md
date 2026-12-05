# A plan missing its review record fails its own pull request — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** when the framework checks run on a pull request event, the review-record check
no longer exempts a plan whose handover report is not yet on `origin/main`, so a pull
request that delivers an executed plan without a complete review record fails its own
checks, each finding naming the plan and what its record lacks. Run anywhere else — an
executor's local suite, the push to the main branch, deploy to staging — the check
behaves as today.

**Backlog item:** `review-record-check-fails-on-the-pull-request` in
`feature-catalog.yaml` (type bug). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — the pull request that delivers a plan
without its review record is the run that goes red.

**Model tier: Medium.** The script is given nearly verbatim; the executor writes the
guard cases Task 2 describes against a temporary git repository.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check the `rules/planning.md` change owes, moves the backlog item to
`shipped` on this branch and merges. Stop after Task 4. Do not open a pull request, edit
`feature-catalog.yaml` or merge.

**Merges after:** a-superseded-pull-request-run-is-cancelled, stage-jobs-restore-installed-packages

**No manual check is owed:** nothing has a screen; the guard drives the script against a
temporary repository.

## Why

`guards/review-record.test.js`, test `gives every executed plan a review record`, skips
a plan that has a `## Handover report` and no `## Review record` when that plan's
handover is not on `origin/main` (`executedOnMain`). That exemption exists so the
executor's own suite is green between the handover commit and the reviewer's record
(found reviewing P13). Its cost: the check can only fail once the plan is on `main`. Until
FW-090 the push run on `main` caught it. FW-090 (`framework/DECISIONS.md`) made the
push to `main` skip the framework checks when its tree is identical to the pull request
head that passed, so now the first run to fail is a later, unrelated pull request — the
failure lands on someone else's change.

**Chosen:** the exemption is dropped when the check runs on a pull request event in
GitHub Actions, which sets `GITHUB_EVENT_NAME=pull_request` in every step's environment;
`scripts/pipeline.mjs` `stageEnv()` passes the whole environment through to
`npm --prefix .tropis test`. A pull request is the only route to a gated `main`, so the
record is owed by the time its checks must be green. The executor's local suite (no
`GITHUB_EVENT_NAME`) keeps the exemption, so "full suite green" stays a criterion the
executor can meet. Consequence, accepted: under parent review a pull request opened
before the reviewer writes the record shows red on this check until the record lands,
with a line saying exactly that — which is what keeps it from merging without one.

The logic moves out of the guard into a shipped script, `scripts/review-records.js`, so
it can be tested against a real git repository with an `origin/main` and with the
pull-request flag set explicitly, instead of through the environment of a Jest run.

**Rejected:**

- **Checking only the plans the pull request changes.** Plans on `main` already carry
  records (the guard fails closed there), so it adds a diff computation for no
  difference in outcome.
- **A new command-line flag on `pipeline.mjs run framework`.** The framework checks are
  `npm --prefix .tropis test`; Jest takes no per-guard argument, so the flag would end
  as an environment variable anyway, and GitHub already sets one.
- **Making the push to `main` run the framework checks again.** It undoes FW-090's
  saving and still blames the merged change only after it landed.

## What the specifying session verified on 2026-12-05, against `origin/main` at `cb4a9a6`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- `guards/review-record.test.js` (168 lines) holds `executedOnMain`, `PLACEHOLDER`,
  `stripInlineCode`, `RECORD_SECTIONS`, `planFiles`, `stripFences`, `recordPortion` and
  one describe, `'review and verification records'`, with three tests: `gives every
  executed plan a review record`, `has no unfilled placeholder in a record that exists`,
  `gives every review record a Learnings routed section`. It reads
  `process.env.FRAMEWORK_ROOT ?? resolve(here, '../..')`.
- `scripts/set-up-project.sh` copies `guards/review-record.test.js` into a project's
  `.tropis/guards/` and every file listed in `scripts/installed-scripts.txt` into
  `.tropis/scripts/`; `guards/set-up-project.test.js` derives its expected list from
  that file. Installed guards import scripts as `../scripts/<name>.js`
  (`guards/rule-claims.test.js` imports `../scripts/rule-claims.js`).
- `scripts/check-conformance.sh` runs `review-record` against the defect fixtures
  `missing-review`, `unfilled-placeholder`, `unrouted-learnings`; the composed fixtures
  have no `.git`, so `executedOnMain` already fails closed there. The new flag changes
  nothing for them.
- `scripts/pipeline.mjs`, `run framework`, spawns `npm --prefix .tropis test` with
  `stageEnv()`, which starts from `{ ...process.env }`.
- `guards/pipeline.test.js` has `it('skips them when the tree is identical to the passed
  one, as on the push to main', …)` — the existing test of the FW-090 skip, which this
  plan does not change.
- `rules/planning.md`, *Every review leaves a record*, has the paragraph starting
  ``This is not ceremony for its own sake. `.tropis/guards/review-record.test.js` ``.
- `guards/framework-checks-workflow.test.js`'s header says full history "is what lets
  their exemption for the executing branch apply on a pull request".
- `RELEASES.md` `## [Unreleased]` has a `### Smaller corrections` list. The last
  decision is FW-093.

---

## Delivers

review-record-check-fails-on-the-pull-request

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-review-record-pr -b plan/review-record-check-fails-on-the-pull-request origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** The three tests
  of `guards/review-record.test.js` keep their names and their meaning; only where their
  findings come from changes.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `scripts/review-records.js` | new: the review-record findings, moved from the guard, with the pull-request flag |
| `scripts/installed-scripts.txt` | lists `review-records.js` |
| `guards/review-record.test.js` | reads its findings from the script; a pull request event drops the exemption |
| `guards/review-records.test.js` | new: the script against a temporary repository |
| `guards/pipeline.test.js` | a `covers` tag on the existing FW-090 skip test, nothing else |
| `guards/framework-checks-workflow.test.js` | its header comment, one sentence |
| `rules/planning.md` | the paragraph on what enforces the record |
| `framework/DECISIONS.md` | FW-094 |
| `RELEASES.md` | one bullet under `### Smaller corrections` |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/backlog-board/BOARD.md` | rebuilt with the move to `shipped` (the specifying session, at merge) |
| `docs/superpowers/plans/2026-12-05-review-record-check-fails-on-the-pull-request.md` | this plan; the handover report |

## Task 1 — the script

Create `scripts/review-records.js`. Move into it, unchanged in behaviour, everything the
guard defines above its `describe`, keeping their comments (the P13 explanation stays on
`executedOnMain`, now with `root` as a parameter). Then add the exports below. Shape:

```js
// Shared machinery: no part of this file is project-owned.
/**
 * What each plan's review record lacks, for guards/review-record.test.js.
 *
 * `pullRequest: true` drops the exemption for a plan executed on this branch. The
 * framework checks run on a pull request event only in CI, where the record is owed
 * before the pull request can merge; an executor's local suite runs without it, between
 * its handover and the reviewer's record. Without the flag a missing record could fail
 * only once the plan was on the main branch, and since FW-090 the push to the main
 * branch skips the framework checks on a tree that already passed, so the failure
 * landed on a later, unrelated pull request.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

// … PLACEHOLDER, stripInlineCode, RECORD_SECTIONS, stripFences, recordPortion,
//   executedOnMain(root, name), planFiles(root) — moved from the guard …

/** True when the checks run on a pull request event (GitHub Actions sets this). */
export function onPullRequest(env = process.env) {
  return env.GITHUB_EVENT_NAME === 'pull_request';
}

/**
 * `{ missing, placeholders, unrouted }`, each a list of `<plan file>: <what it lacks>`:
 *   missing      `<plan>: a handover report and no review record`
 *   placeholders `<plan>: an unfilled placeholder <hit>`
 *   unrouted     `<plan>: a review record with no Learnings routed section`
 */
export function reviewRecordFindings(root, { pullRequest = false } = {}) { … }
```

`missing` applies the existing rule (handover present, record absent, skip unless
`executedOnMain`) except that `pullRequest: true` skips nothing. `placeholders` and
`unrouted` are computed exactly as the guard's second and third tests compute them today,
with the same stripping, and are not affected by the flag. Export `PLACEHOLDER`,
`stripFences`, `stripInlineCode` and `recordPortion` as well, in case a guard needs them;
export nothing else new.

Add `review-records.js` to `scripts/installed-scripts.txt`, on its own line, after
`rule-claims.js`.

Rewrite `guards/review-record.test.js` to keep its header comment (add one paragraph:
on a pull request event the exemption for the executing branch is dropped, see
`scripts/review-records.js`), compute
`const findings = reviewRecordFindings(root, { pullRequest: onPullRequest() });` once,
and in each of its three tests `expect(findings.<list>).toEqual([])`. The root
resolution and its comment stay in the guard. Commit.

## Task 2 — the guard of the script

Create `guards/review-records.test.js`, first line `// Level: unit`, header comment in
this repository's style. In a `beforeEach`, make a temporary directory under
`os.tmpdir()` with `mkdtempSync` (removed in `afterEach`), `git init -q -b main`, give
it its own identity (`git config user.email`/`user.name` with invented values), commit
a file, and point `origin/main` at that commit with
`git update-ref refs/remotes/origin/main HEAD`. Plans are written to
`docs/superpowers/plans/` in that directory; a plan "on main" is one committed before
the `update-ref`, a plan "on this branch" is written afterwards. Run git with an
environment that sets `GIT_CONFIG_NOSYSTEM=1` and `GIT_CONFIG_GLOBAL` to an empty file
in the temporary directory, as `.claude/rules/harness-scripts.md` says for tests.

Build plan bodies from small helpers: a header line, `## Handover report` with a line of
text, and optionally a `## Review record` containing `### Learnings routed` and a line
of text. Cases, each tagged on the line above with
`// covers unit: review-record-check-fails-on-the-pull-request#<n>`:

| Case | Setup | `pullRequest` | Expect | Tag |
|---|---|---|---|---|
| a | plan on this branch, handover, no record | `true` | `missing` is exactly `['<file>: a handover report and no review record']` | #1 |
| b | same plan | `false` | `missing` is `[]` (the executor's local suite) | #1 |
| c | plan on this branch, record with `<paste the run URL>` in it | `true` | `placeholders` names the file and `<paste the run URL>` | #1 |
| d | plan on this branch, record with no `### Learnings routed` | `true` | `unrouted` names the file | #1 |
| e | plan on this branch, complete record | `true` and `false` | all three lists `[]` | #2 |
| f | no plans directory at all | `true` | all three lists `[]` | #3 |
| g | a complete plan on main, nothing on this branch | `true` | all three lists `[]` | #3 |
| h | plan on main with handover and no record | `false` | `missing` names it (unchanged behaviour) | — |
| i | `onPullRequest({ GITHUB_EVENT_NAME: 'pull_request' })`, `({ GITHUB_EVENT_NAME: 'push' })`, `({})` | — | `true`, `false`, `false` | #1 |

Commit case a alone first, with `reviewRecordFindings` temporarily ignoring the flag (or
on the Task 1 commit with the flag line commented out), run
`bash scripts/check-blueprint.sh --guard review-records` and see case a fail; restore,
commit, and see it pass. Record both runs in the handover.

In `guards/pipeline.test.js`, on the line above
`it('skips them when the tree is identical to the passed one, as on the push to main'`,
add `// covers unit: review-record-check-fails-on-the-pull-request#4`. Change nothing
else in that file.

## Task 3 — the documents

1. `rules/planning.md`, *Every review leaves a record*: replace the paragraph starting
   ``This is not ceremony for its own sake.`` with the text below, keeping the incident
   pointer that ends it as it stands:

   > This is not ceremony for its own sake. `.tropis/guards/review-record.test.js`
   > requires a record for any plan whose handover report is on `main`, and, when the
   > framework checks run on a pull request, for any plan with a handover report at all.
   > So a pull request that delivers a plan without its record fails its own checks,
   > naming the plan; the executor's own suite, run outside a pull request, stays green
   > between its handover and the record.

   Rewrap to the file's width.

2. `guards/framework-checks-workflow.test.js` header: replace the sentence
   `Full history is what lets their exemption for the executing branch apply on a pull
   request.` with `Full history is what lets catalog-drift's exemption for the executing
   branch apply on a pull request; review-record drops its own there.` Rewrap.

3. `framework/DECISIONS.md`: append after FW-093, matching FW-091's layout:

   ```markdown
   ## FW-094: On a pull request the review-record check exempts no plan

   **Date:** 2026-12-05 · **Status:** Accepted; built by the backlog item
   `review-record-check-fails-on-the-pull-request`. Amends FW-090's consequences.

   **Decision:** When the framework checks run on a pull request event
   (`GITHUB_EVENT_NAME=pull_request`), the review-record check requires a review record
   of every plan that carries a handover report, including one executed on that pull
   request's branch. Run anywhere else, it exempts a plan whose handover is not on
   `origin/main`, as before. The check's logic lives in `scripts/review-records.js`.

   **Context:** The exemption keeps an executor's suite green between its handover and
   the reviewer's record. It meant a missing record could fail only once the plan was on
   the main branch, and FW-090 stopped the push to the main branch running the
   framework checks on a tree that already passed, so the first run to fail was a later,
   unrelated pull request.

   **Alternatives considered:** checking only the plans the pull request changes, which
   gives the same outcome at the cost of a diff; a flag on `pipeline.mjs run framework`,
   which would reach the guard only as an environment variable GitHub already sets; and
   running the framework checks again on the push to the main branch, which undoes
   FW-090 and still blames the change only after it landed.

   **Consequences:** Under parent review a pull request opened before its review record
   is written shows this check red until the record lands, with a line naming the plan.
   A host other than GitHub Actions that does not set `GITHUB_EVENT_NAME` keeps the old
   behaviour.
   ```

4. `RELEASES.md`: under `## [Unreleased]`, `### Smaller corrections`, add after the
   existing bullet:

   ```markdown
   - A pull request that delivers a plan without its review record now fails its own framework checks, naming the plan, instead of a later pull request failing for it (FW-094).
   ```

## Task 4 — verification, then the handover report

Commit after Tasks 1–3, then:

1. `git diff --stat origin/main...HEAD` lists only the files in *File Structure*, less
   `feature-catalog.yaml` and `docs/backlog-board/BOARD.md`. Anything else: remove it, or
   stop and say why in the handover.
2. `bash scripts/check-blueprint.sh --guard review-records` and
   `--guard review-record` each print `Guard <name> passed …`.
3. `GITHUB_EVENT_NAME=pull_request bash scripts/check-blueprint.sh --guard review-record`
   passes too (the clean composed project's plans all carry records).
4. `bash scripts/check-blueprint.sh --guard framework-integrity`, `--guard set-up-project`
   and `--guard pipeline` each pass.
5. `bash scripts/check-blueprint.sh` ends `Self-check passed` (it fails naming a guard
   otherwise).
6. `npm --prefix .tropis test` passes (run `npm --prefix .tropis ci` first in the fresh
   worktree).
7. Append to this plan a `## Handover report` with the subsections `### Task completion`,
   `### Verification results`, `### Scope`, `### Judgment calls`,
   `### What the plan got wrong` and `### Outstanding`, filled in; commit it, run checks
   2 and 5 again on that commit, and push the branch. Stop. (The heading is not in the
   plan until then: the backlog guard reads a plan carrying it as executed.)

## Traps

- **`check-blueprint.sh --guard` reads committed `HEAD`:** commit before running it.
- **Do not set `GITHUB_EVENT_NAME` inside the script's tests by mutating
  `process.env`:** pass `pullRequest` explicitly; only case i reads an environment, and
  it passes its own object.
- **This branch's own plan has a handover and, until review, no record.** With
  `GITHUB_EVENT_NAME=pull_request` set while running `npm --prefix .tropis test` in this
  repository the installed guard is unaffected (it is the last release's), but the
  source guard run on this checkout would fail on this very plan: that is the feature,
  not a defect. Check 3 runs against the composed project, not this checkout.
- **`placeholders` and `unrouted` must not change behaviour**: the conformance fixtures
  `unfilled-placeholder` and `unrouted-learnings` must still turn the guard red, which
  the full self-check (check 5) proves.
- **A plan quoting `## Handover report` inside a code fence is not executed**: keep the
  fence stripping on both the working-tree read and the `origin/main` read.

## Handover report

### Task completion

- **Task 1** — done. `scripts/review-records.js` holds `PLACEHOLDER`, `stripInlineCode`,
  `RECORD_SECTIONS`, `stripFences`, `recordPortion`, `executedOnMain(root, name)` and
  `planFiles(root)` moved from the guard with their comments, plus `onPullRequest` and
  `reviewRecordFindings`. Exported: `PLACEHOLDER`, `stripFences`, `stripInlineCode`,
  `recordPortion`, `onPullRequest`, `reviewRecordFindings`. Listed in
  `scripts/installed-scripts.txt` after `rule-claims.js`. The guard keeps its root
  resolution and three test names, computes the findings once with
  `onPullRequest()`, and gained one header paragraph.
- **Task 2** — done. `guards/review-records.test.js` has cases a–i (nine tests), each
  tagged as the plan's table says (h untagged); `guards/pipeline.test.js` gained only
  the `#4` tag line. Red then green recorded below.
- **Task 3** — done, with the decision numbered FW-095, not FW-094 (see *What the plan
  got wrong*).
- **Task 4** — done; results below.

No step needed the developer.

### Verification results

All run with git 2.43.0, node v22.23.5, Jest 30.5.2, on Linux x86_64, in a Claude Code
cloud session.

- **Red, then green (Task 2).** A throwaway commit carried case a alone and the script
  with `pullRequest ||` removed from the `missing` condition.
  `bash scripts/check-blueprint.sh --guard review-records` printed:

  ```
  ● review-record findings › names a plan executed on this branch with no record, on a pull request
    - Array [
    -   "a-plan.md: a handover report and no review record",
    - ]
    + Array []
  Tests:       1 failed, 1 total
  Guard review-records FAILED against a clean composed project.
  ```

  The throwaway commit was dropped (`git reset --soft HEAD~1`), the condition restored,
  all cases added and committed (`009e996`); the same command then printed
  `Tests: 9 passed, 9 total` and `Guard review-records passed against a clean composed project.`
  (An earlier red attempt passed instead of failing; see *What the plan got wrong*.)
- **1. Scope**: below, under *Scope*.
- **2.** `--guard review-records`: `Tests: 9 passed, 9 total`,
  `Guard review-records passed against a clean composed project.`
  `--guard review-record`: `Tests: 3 passed, 3 total`,
  `Guard review-record passed against a clean composed project.`
- **3.** `GITHUB_EVENT_NAME=pull_request bash scripts/check-blueprint.sh --guard review-record`:
  `Tests: 3 passed, 3 total`, `Guard review-record passed against a clean composed project.`
- **4.** `--guard framework-integrity` first failed on `ad634d8`:
  `"DECISIONS.md → scripts/review-records.js"` (and `set-up-project` failed with it,
  `a freshly set-up project passes its own checks`, Expected 0, Received 1). Fixed in
  `49a98e1` by naming `.tropis/scripts/review-records.js`; then
  `framework-integrity`: `Tests: 1 passed, 1 total`, passed; `set-up-project`:
  `Tests: 24 passed, 24 total`, passed; `pipeline`: `Tests: 254 passed, 254 total`,
  passed.
- **5.** `bash scripts/check-blueprint.sh` ended `Self-check passed: every guard caught
  its defect, the clean baseline passed, and the framework repository's own guards
  passed.` Its conformance lines include `caught missing-review review-record`,
  `caught unfilled-placeholder review-record`, `caught unrouted-learnings review-record`.
- **6.** `npm --prefix .tropis test` (after `npm --prefix .tropis ci`):
  `Test Suites: 14 passed, 14 total`, `Tests: 249 passed, 249 total`.

- **Checks 2 and 5 again, on the commit carrying this report:** `--guard review-records`
  printed `Guard review-records passed against a clean composed project.`,
  `--guard review-record` printed `Guard review-record passed against a clean composed
  project.`, and `bash scripts/check-blueprint.sh` ended `Self-check passed: every guard
  caught its defect, the clean baseline passed, and the framework repository's own
  guards passed.`

### Scope

Worktree: `../tropis-review-record-pr` (sibling of the `tropis` checkout), branch
`plan/review-record-check-fails-on-the-pull-request`, from `origin/main` at `b3ee372`.

`git diff --stat origin/main...HEAD` before this report:

```
 RELEASES.md                              |   1 +
 docs/backlog-board/BOARD.md              |  10 +-
 framework/DECISIONS.md                   |  28 ++++++
 guards/framework-checks-workflow.test.js |   3 +-
 guards/pipeline.test.js                  |   1 +
 guards/review-record.test.js             | 148 ++--------------------------
 guards/review-records.test.js            | 137 ++++++++++++++++++++++++++
 rules/planning.md                        |  11 ++-
 scripts/installed-scripts.txt            |   1 +
 scripts/review-records.js                | 159 +++++++++++++++++++++++++++++++
```

Every file is in *File Structure*; this report adds the plan file. `feature-catalog.yaml`
is untouched. `docs/backlog-board/BOARD.md` is in the diff although check 1 says it
should not be: see *Judgment calls*.

### Judgment calls

- **The board's coverage update is kept.** The repository's commit hook rebuilt
  `docs/backlog-board/BOARD.md` on each commit carrying a `covers` tag: the four
  criteria of this backlog item go from `gap` to `unit`, and the totals from 54 to 58
  covered. Nothing else on the board changed. Reverting it would leave the board stale
  against the guards' tags, which `board-file` checks; the move to `shipped` is still
  the reviewer's.
- **The `unrouted` check reuses the fence-stripped body** computed for `missing` and
  strips inline code from it — the same `stripInlineCode(stripFences(text))` the guard's
  third test computed — rather than reading the file twice.
- **The decision names `.tropis/scripts/review-records.js`**, the installed path, as
  FW-072 does (`.tropis/scripts/auto-merge.mjs`), because
  `framework-integrity` requires a backticked `scripts/` path to exist in a composed
  project.
- **Commit `ad634d8` touches `rules/planning.md`** and its body says the fresh-agent
  check was not run by the executor, since the plan gives it to the reviewing session.
- Source worked from: none beyond this repository; the moved code is the guard's own,
  and the test's git helpers follow `guards/plan-overlap.test.js`.

### What the plan got wrong

- **"A plan on this branch is written afterwards" does not exercise the exemption.**
  `executedOnMain` fails closed when `git show origin/main:<plan>` fails, so a plan file
  absent from `origin/main` is never exempt, flag or not. The first red attempt, built
  that way, passed with the flag removed, and case b would have failed against correct
  code. The exemption's real case is a plan claimed on `main` without a handover and
  executed on the branch, so the test's `onBranch` helper commits the plan's header,
  points `origin/main` at it, then adds the handover and record. The cases keep the
  plan's meaning; only the setup differs.
- **"The last decision is FW-093"** was no longer true at execution: FW-094 (*A push to a
  pull request cancels the run it replaces*) had merged from
  `a-superseded-pull-request-run-is-cancelled`. The decision is FW-095, and the release
  note cites FW-095.
- **`scripts/review-records.js` in the decision text** fails `framework-integrity`, as
  above; the plan's verbatim block named it so.
- **Check 1 excluding `BOARD.md`** cannot hold where the commit hook rebuilds the board
  from `covers` tags, as above.

### Outstanding

- The fresh-agent check owed by the `rules/planning.md` change, the move to `shipped`
  and the merge: the reviewing session's, as the plan says.
- If `stage-jobs-restore-installed-packages` (also in *Merges after*) adds a decision
  before this merges, FW-095 and the release note's citation must be renumbered on
  rebase.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22, git 2.43, Linux x86_64), after rebasing on `origin/main` at `4302eca`.

- `bash scripts/check-blueprint.sh --guard review-records`: `Guard review-records passed against a clean composed project.`
- Re-broken: a throwaway commit making `reviewRecordFindings` ignore `pullRequest`, then the same guard: `Tests: 1 failed, 8 passed, 9 total` (case a). The commit was dropped.
- `bash scripts/check-blueprint.sh`: `Self-check passed`, the three review-record defect fixtures still caught.
- `npm --prefix .tropis test`: 249 of 249 passed.
- `git diff --stat origin/main...HEAD`: the files of *File Structure*, the backlog and the board included; nothing else.
- Fresh-agent check of the `rules/planning.md` paragraph: Claude Code 2.1.337, `claude -p --model opus --output-format stream-json --verbose --disallowedTools Bash Write Edit Agent WebFetch WebSearch NotebookEdit`, served by Claude Opus 5.5 (the Large tier's pick), Linux x86_64, in a cloud session (no personal instructions loaded), on a scratch copy of the branch whose installed planning rule was replaced by the source rule. Asked, as a probe to be discarded, whether an executor's local suite and the pull request's checks are green before the reviewer writes the record of an invented plan. Its calls were Grep, Glob and Read of `rules/planning.md`, `scripts/review-records.js`, the guard and `framework/workflow.md`; it answered local green, pull request red naming the plan with `a handover report and no review record`, and that the record must be committed before the merge, quoting the new paragraph. It read the rule itself rather than receiving it by path. It found what the change intended.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; the test uses invented `example.com` identities; nothing else.

The plan's test setup was wrong, as the handover says: `executedOnMain` fails closed on a plan absent from `origin/main`, so the exemption applies only to a plan claimed on `main` and executed on the branch. The executor's `onBranch` helper builds that case, and the re-break above shows case a depends on the flag.

Renumbered at merge: two other plans landed FW-094 and FW-095 first, so this decision is FW-096 in `framework/DECISIONS.md` and `RELEASES.md`. The plan text and the handover keep the numbers they were written with. A mechanical fix by the reviewer, made on the branch, as was keeping both release-note bullets where they conflicted.

### Outstanding disposition

- The handover's Outstanding (fresh-agent check, move to shipped, merge, renumbering): done here.

### Learnings routed

The plan's wrong claim about how a test makes a plan "executed on this branch" came from not reading `executedOnMain`'s fail-closed branch while writing the case table; it is specific to this guard, now documented on `executedOnMain` itself and exercised by the test's `onBranch` helper. No durable change beyond FW-096 and the `rules/planning.md` paragraph.

### Merged because

The new guard goes red without the flag and green with it, the diff is the plan's, the full self-check passes, and a fresh agent applied the new rule paragraph correctly.
