# A plan's code is tested even before its review record is written — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** on a pipeline run, a plan that has a handover report and no review record no
longer fails the framework stage. The framework step runs the framework checks without
that one finding, writes the plans that lack a record to a step output, and the code
stages run as if the framework stage had passed. The gate then holds the run, naming
each plan, so nothing merges without its record. Every other framework finding stops
the code stages as today.

**Backlog item:** `code-stages-run-before-the-review-record` in `feature-catalog.yaml`
(type bug, four criteria). No spec: the backlog item and this plan. It amends FW-096
(`framework/DECISIONS.md`), which made the review-record check fail on the pull request.

**One plan:** what becomes true is one sentence — a missing review record holds the
gate instead of stopping the code stages.

**Model tier: Medium.** The interfaces, names, output lines and workflow text are given;
the code and tests are written against the repository's own helpers.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped` and merges. Stop after Task 6: no pull
request, no review record, no edit of `feature-catalog.yaml` or
`docs/backlog-board/bands.yaml`, no merge.

**Merges after:** test-strategy-page-is-drafted, readied-draft-waits-for-its-run

**No manual check is owed:** nothing has a screen.

**What the specifying session verified on 2026-12-16, against `origin/main` at
`6c028db` (git 2.43, node v22, Linux x86_64, in a Claude Code cloud session):**

- `templates/github/tropis-pipeline.yml`, job `plan`: step `id: framework` has
  `if: ${{ steps.plan.outputs.framework == 'run' }}` and `run` exactly
  `npm --prefix .tropis ci` then `node .tropis/scripts/pipeline.mjs run framework`.
  Step `id: issues` runs after it only when `steps.framework.outcome == 'success'`. The
  plan job's outputs include `framework-result: ${{ steps.issues.outcome == 'failure'
  && 'failure' || steps.framework.outcome }}`, which every code stage job's `if` reads
  (`needs.plan.outputs.framework-result == 'success' || needs.plan.outputs.framework ==
  'skipped'`). Step `id: gate` (named `gate`) decides the gate inside the plan job when
  no stage job runs; its `if` ends `&& steps.framework.outcome != 'failure' &&
  steps.issues.outcome != 'failure' }}`, its env has `EVENT_NAME`, `BRANCH`,
  `FRAMEWORK`, `PLAN_LINES`, and its run calls `pipeline.mjs gate` with
  `"framework=$FRAMEWORK" "sanity=skipped" "unit=skipped" "integration=skipped"
  "end-to-end=skipped" "end-to-end-deployed=skipped"`, writing `gated=yes` unless the
  decision is `deploy=run`. Job `gate` runs unless `gated == 'yes'`; its step `id: gate`
  has env `FRAMEWORK: ${{ needs.plan.outputs.framework-result }}` and the stage results,
  and passes `"framework=$FRAMEWORK" … "end-to-end-deployed=$END_TO_END_DEPLOYED"`.
  `.github/workflows/tropis-pipeline.yml` is today an identical copy, the installed one.
- `scripts/pipeline.mjs`: `runCommand(root, stage, rest)` (around line 1698) is
  synchronous; it accepts `--branch`, `--file`, `--titles`, refusing an unknown one with
  `run: unknown argument <option>` and exit 2. For `framework` it runs
  `npm --prefix .tropis test` with the stage's environment (`stageEnv()`), returns its
  status with `framework: npm --prefix .tropis test exited <n>` on stderr when it fails,
  then runs `pipeline/framework.sh` when it exists. Its imports are Node built-ins only.
  `gateDecision({ plan, results, event, branch })` (around line 429) returns `held` when
  `stagesThatDidNotPass(plan, results)` is non-empty. `deployCell` words a hold as
  `` held — <stages> did not pass ``. `parseGateArgs` takes every `key=value` argument
  into `results` and requires one per stage before deploy. `gateCommand` writes
  `deploy=<decision>`, appends `summaryTable(...)` to `--summary` (or stderr), and on
  `held` writes `gate: deploy held — <stages> did not pass` to stderr and returns 1.
  `commandList()` prints `node .tropis/scripts/pipeline.mjs run framework` and the gate
  line ending `end-to-end-deployed="$END_TO_END_DEPLOYED"`.
- `scripts/review-records.js` exports `onPullRequest(env)` and
  `reviewRecordFindings(root, { pullRequest })`, whose `missing` holds
  `<plan file name>: a handover report and no review record`. It imports Node
  built-ins and `./plan-binding.js`, which imports only `./projections.js`, which
  imports nothing: no package is needed, so `pipeline.mjs` can import it statically.
  All three are in `scripts/installed-scripts.txt`.
- `guards/review-record.test.js` (installed as `.tropis/guards/review-record.test.js`,
  run by `npm --prefix .tropis test`) asserts `findings.missing` equals `[]` in
  `it('gives every executed plan a review record')`.
- `guards/pipeline.test.js`: describe `run, gate and commands` (around line 2961) has
  `runs the project framework script after the framework tests` and `stops the framework
  stage when its tests fail`, writing `.tropis/package.json` with a `test` script. A
  test around line 4205 asserts `framework.run` **toBe**
  `'npm --prefix .tropis ci\nnode .tropis/scripts/pipeline.mjs run framework\n'`. The
  test `decides the gate in the plan job when the plan starts no stage job` and `the
  gate reads the framework checks' outcome from the plan job` use `toContain` / exact
  `env.FRAMEWORK` only. `runPipeline` sets `GITHUB_ACTIONS: ''` and passes the rest of
  the process environment.
- `tropis-staging.yml` calls no gate and runs `run framework` with no option: it keeps
  today's behaviour.
- The highest decision in `framework/DECISIONS.md` is FW-119. `RELEASES.md`'s
  `## [Unreleased]` reads `_Nothing yet._`.

**Decided by the specifying session:**

1. **The deferral is asked for, never inferred.** `pipeline.mjs run framework --output
   <file>` defers the finding; `run framework` without it behaves exactly as today, so a
   local run, the staging workflow and a host without the option keep failing on a
   missing record.
2. **The guard leaves the finding out only when told.** `run framework --output` runs
   `npm --prefix .tropis test` with `TROPIS_REVIEW_RECORD=gate` in its environment.
   `scripts/review-records.js` exports `missingOwedNow(findings, env = process.env)`,
   returning `[]` when `env.TROPIS_REVIEW_RECORD === 'gate'` and `findings.missing`
   otherwise; the guard asserts `missingOwedNow(findings)` equals `[]`. The other three
   assertions do not change.
3. **`run framework --output` names the plans itself.** When the tests and
   `pipeline/framework.sh` pass, it computes `reviewRecordFindings(root, { pullRequest:
   onPullRequest() }).missing` — the same call the guard makes — and appends one line to
   `<file>`: `review-record=<plan file names, space-separated>`, empty after `=` when
   none lacks a record. For each plan lacking one it writes to stderr
   `framework: <plan file name> has a handover report and no review record; the code
   stages run, and the gate holds until the record is written`. When the tests or the
   project script fail it writes nothing to `<file>` and returns their status, as today.
   `--output` is for `framework` only: `run <other stage> --output x` prints
   `run: --output is for framework only` and exits 2; `--output` with no value prints
   `run: --output needs a file` and exits 2.
4. **The gate holds on it.** `pipeline.mjs gate` accepts an optional
   `review-record=<names>` argument (absent means none). A non-empty value makes
   `gateDecision` return `held` whatever the stages did. `gateCommand` on such a hold
   writes `gate: deploy held — <reasons>` where the reasons, joined with `; `, are
   `<stages> did not pass` when any stage did not pass and
   `no review record in <name>, <name>` (in the order given). The deploy cell reads
   `held — <the same reasons>`. Below the table, the summary gets the line
   `` **No review record:** `docs/superpowers/plans/<name>` has a handover report and no review record. The code stages ran; this run fails until the record is written. ``
   once per plan, followed by an empty line.
5. **The workflow carries it.** The framework step runs
   `node .tropis/scripts/pipeline.mjs run framework --output "$GITHUB_OUTPUT"`; the plan
   job outputs `review-record: ${{ steps.framework.outputs.review-record }}`; the plan
   job's own gate step adds `&& steps.framework.outputs.review-record == ''` to its `if`
   (so the gate job, not the plan job, holds the run and the plan job stays green), and
   both gate steps pass `"review-record=$REVIEW_RECORD"` with env `REVIEW_RECORD` read
   from the framework step's output (plan job) or `needs.plan.outputs.review-record`
   (gate job). `framework-result` is unchanged: a deferred record leaves the framework
   step `success`, so the code stages run.
6. **Accepted cost:** a run held only for the record does not count as passed, so the
   push that adds the record runs the code stages again. Skipping them then is a
   separate change.
7. **One decision record**, the next free FW number (FW-120 unless taken at rebase),
   amending FW-096's consequences.

## Delivers

`code-stages-run-before-the-review-record`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-review-gate -b plan/code-stages-run-before-the-review-record origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/`, `.tropis/`,
  `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test** beyond what the
  File Structure marks.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths outside `/home/user`, hostnames, personal
  or computer names.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the backlog item sets them)

1. A pull request whose only framework finding is a plan with a handover report and no
   review record runs its code stages as if the framework stage had passed.
2. That run still fails its gate, naming the missing review record, so nothing merges
   without one.
3. Any other framework finding still stops the code stages as today.
4. A test covers both cases.

| Criterion | Evidence |
|---|---|
| 1 | `guards/pipeline.test.js`: `run framework --output` exits 0 and writes the names with a plan lacking its record; the workflow's framework step passes `--output`, and `framework-result` is unchanged |
| 2 | `guards/pipeline.test.js`: the gate holds on `review-record=<name>` with all stages green, naming the plan on stderr and in the summary; both gate steps pass it |
| 3 | `guards/pipeline.test.js`: `run framework --output` with failing tests returns their status and writes nothing; `guards/review-records.test.js`: `missingOwedNow` keeps the finding without the variable |
| 4 | the cases above |

## The change

### `scripts/review-records.js`

Add, after `onPullRequest`:

```js
/**
 * The missing records the framework checks fail on now. Empty when the pipeline's
 * framework step defers them to the gate (TROPIS_REVIEW_RECORD=gate, set by
 * `pipeline.mjs run framework --output`), so the code stages still run.
 */
export function missingOwedNow(findings, env = process.env) {
  return env.TROPIS_REVIEW_RECORD === 'gate' ? [] : findings.missing;
}
```

### `guards/review-record.test.js`

Import `missingOwedNow` beside the others; the first `it` asserts
`expect(missingOwedNow(findings)).toEqual([]);`. Add to the file's comment one sentence:
`Run by pipeline.mjs run framework --output, the missing record is left to the gate,
which holds the run naming the plan, so the code stages still run.`

### `scripts/pipeline.mjs`

- Import `{ onPullRequest, reviewRecordFindings }` from `./review-records.js`.
- `runCommand`: accept `--output <file>` for `framework` only, with the messages in
  decision 3; keep the existing option checks' wording for the others.
- For `framework` with `--output`: set `env.TROPIS_REVIEW_RECORD = 'gate'` for the
  tests and the project script; after both pass, compute the missing names (the part of
  each `missing` entry before `: a handover report`), write the stderr lines and append
  `review-record=<names joined by one space>\n` to the file. Without `--output`, delete
  `TROPIS_REVIEW_RECORD` from the environment, so one set outside cannot defer.
- `gateDecision`: also `held` when `results['review-record']` is a non-empty string
  after trimming. A helper `missingRecords(results)` splits it on whitespace.
- `deployCell` and `gateCommand`: the reasons of decision 4. `summaryTable` appends the
  `**No review record:**` lines after the table when there are any.
- `commandList()`: the framework line becomes
  `node .tropis/scripts/pipeline.mjs run framework --output "$OUTPUT"`, with its
  comment line saying `--output names the plans that lack a review record, for the
  gate.`; the gate line gains ` review-record="$REVIEW_RECORD"` at its end.
- Update the doc comments of `gateDecision` and `gateCommand` in one sentence each.

### `templates/github/tropis-pipeline.yml`

As decision 5. Framework step `run`:

```yaml
        run: |
          npm --prefix .tropis ci
          node .tropis/scripts/pipeline.mjs run framework --output "$GITHUB_OUTPUT"
```

Plan job output, after `framework-result`:
`review-record: ${{ steps.framework.outputs.review-record }}`. Plan job gate step: `if`
gains `&& steps.framework.outputs.review-record == ''` before its closing `}}`; env
gains `REVIEW_RECORD: ${{ steps.framework.outputs.review-record }}`; the gate call
gains `"review-record=$REVIEW_RECORD"` after `"end-to-end-deployed=skipped"`. Gate job
step: env gains `REVIEW_RECORD: ${{ needs.plan.outputs.review-record }}`; the call gains
`"review-record=$REVIEW_RECORD"` after `"end-to-end-deployed=$END_TO_END_DEPLOYED"`.
Extend the comment above the framework step by one sentence: `A plan with a handover
report and no review record does not fail it: the step writes the plan to review-record,
the code stages run, and the gate holds the run.`

### `guards/pipeline.test.js`

In describe `run, gate and commands`, new cases:

1. `run framework --output` with `.tropis/package.json` whose test is
   `test "$TROPIS_REVIEW_RECORD" = gate` and a plan
   `docs/superpowers/plans/2026-01-01-a.md` holding `## Handover report` and no
   `## Review record`: exit 0, the file reads `review-record=2026-01-01-a.md\n`, stderr
   contains `framework: 2026-01-01-a.md has a handover report and no review record`.
2. The same with the plan carrying `## Review record`: the file reads
   `review-record=\n`.
3. `run framework --output` with tests that fail (`false`): status 1, the file is not
   written.
4. `run framework` without `--output`, with test `test -z "$TROPIS_REVIEW_RECORD"`,
   run with `TROPIS_REVIEW_RECORD=gate` in its environment: exit 0 (an outside variable
   cannot defer).
5. `run unit --output f` → exit 2, `run: --output is for framework only\n`;
   `run framework --output` → exit 2, `run: --output needs a file\n`.
6. `gate` (the describe's `gate` helper, extended with an optional `extra` list of
   arguments) on a push with every stage `success` and `review-record=2026-01-01-a.md`:
   status 1, stdout `deploy=held\n`, stderr contains `gate: deploy held — no review
   record in 2026-01-01-a.md`, the summary contains
   `| deploy | held — no review record in 2026-01-01-a.md |` and the `**No review
   record:**` line. With `unit=failure` too: stderr contains `gate: deploy held — unit
   did not pass; no review record in 2026-01-01-a.md`. With `review-record=` (empty):
   `deploy=run`, status 0.
7. `gateDecision` with `results` carrying `'review-record': 'a.md'` → `held`; with
   `'review-record': ''` → as without.

In the workflow describe (around line 4205): the `framework.run` expectation becomes
the new text (the **changes** row); new expectations that
`jobs.plan.outputs['review-record']` is
`${{ steps.framework.outputs.review-record }}`; the plan job's gate step `if` contains
`steps.framework.outputs.review-record == ''`, its env `REVIEW_RECORD` is
`${{ steps.framework.outputs.review-record }}` and its run contains
`"review-record=$REVIEW_RECORD"`; the gate job's step env `REVIEW_RECORD` is
`${{ needs.plan.outputs.review-record }}` and its run contains
`"review-record=$REVIEW_RECORD"`. Tag the new cases
`// covers unit: code-stages-run-before-the-review-record#<n>` with the criterion number.

### `guards/review-records.test.js`

New describe `missingOwedNow`: with `{ missing: ['a.md: …'] }`, returns the list for
`{}` and for `{ TROPIS_REVIEW_RECORD: 'other' }`, and `[]` for
`{ TROPIS_REVIEW_RECORD: 'gate' }`. Tag `covers unit: code-stages-run-before-the-review-record#3`.

### `framework/DECISIONS.md`

Append:

```markdown
## FW-120: A missing review record holds the gate, and the code stages still run

**Date:** 2026-12-16 · **Status:** Accepted; built by the backlog item
`code-stages-run-before-the-review-record`. Amends FW-096's consequences.

**Decision:** The pipeline's framework step runs `pipeline.mjs run framework --output`.
The review-record check then leaves out a plan that has a handover report and no review
record; the step names each such plan in its `review-record` output, the code stages run
as if the framework checks had passed, and the gate holds the run, naming each plan, on
the summary and in its log. Every other framework finding fails the step and stops the
code stages as before. Run without `--output` — locally, by another host, or by the
deploy to staging — the check fails on a missing record as before.

**Context:** Under parent review the record is written after the code is reviewed, so
a pull request opened with the handover ran nothing but the framework checks and ended
red having tested nothing. Projects worked around it by committing the handover last.

**Alternatives considered:** a second framework job run after the code stages, which
bills a job on every run; dropping the check from pull requests, which lets a plan merge
without its record; and having the gate read the plan files itself, which ties the gate
to a checkout and to the review-record logic.

**Consequences:** A pull request opened before its review record shows its code stages'
real results and a red gate naming the plan. The run held only for the record does not
count as passed, so the push that adds the record runs the code stages again.
```

Renumber at rebase if FW-120 is taken.

### `templates/README.md`

After the paragraph that ends `An item without \`issues\` is not checked.`, add:

```markdown
A plan that has a handover report and no review record does not stop the code stages.
The framework checks leave that finding to the gate: the stages run, and the gate holds
the run, naming the plan, until the review record is committed.
```

### `RELEASES.md`

Under `## [Unreleased]`, replace `_Nothing yet._` (or, if other entries are there, add
to `### What you can now do`, creating it if absent):

```markdown
### What you can now do

- **A pull request is tested before its review record is written.** A plan with a handover report and no review record no longer stops the code stages: they run, and the gate holds the run, naming the plan, until the record is committed. Nothing to do: the pipeline's framework step passes `--output` to `pipeline.mjs run framework`.
```

## Traps

- **The self-check reads `HEAD` only.** Commit before each run; run one guard with
  `bash scripts/check-blueprint.sh --guard <name>`.
- **`guards/pipeline.test.js` is a `**changes**` row**, so Task 6 replays it with
  `node scripts/replay-tests.mjs <this plan>`: its old version must fail on the new
  code, on the `framework.run` expectation. The replay goes through this repository's
  `pipeline/unit.sh` with `--guard pipeline` and takes several minutes.
- **The installed `.tropis/` does not have this change.** `npm --prefix .tropis test`
  runs the installed guard, which knows nothing of `TROPIS_REVIEW_RECORD`; that is
  expected. Check the source with its own guards.
- **`npm --prefix .tropis test` fails in this worktree once the handover is written**
  if `GITHUB_EVENT_NAME=pull_request` is set: leave it unset.
- **Another sprint item may touch `scripts/pipeline.mjs` or the workflow.** Rebase
  conflicts there are the specifying session's.
- **The commit hook regenerates `docs/backlog-board/BOARD.md`** when `covers` lines
  land; commit the regenerated board with the commit that caused it.
- **The plan check refuses any worktree-creating command written out in a plan outside
  its Repositories table.**
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*. If a guard demands a change to a file not listed, stop and hand back
  with its output, unless it is a one-line mechanical consequence of this plan; then add
  a row for it and say so in the handover.

## File Structure

| File | Change |
|---|---|
| `scripts/review-records.js` | `missingOwedNow` |
| `scripts/pipeline.mjs` | `run framework --output`; the gate holds on `review-record` |
| `templates/github/tropis-pipeline.yml` | the framework step's `--output`; the plan output; both gate steps |
| `guards/review-record.test.js` | **adapts** — asserts through `missingOwedNow`; with `TROPIS_REVIEW_RECORD` unset, as in every run before this plan, no expectation moves |
| `guards/pipeline.test.js` | **changes** — stops holding: the framework step runs `pipeline.mjs run framework` with no option; allowed by: criterion 1. Plus the cases added |
| `guards/review-records.test.js` | **adapts** — cases added for `missingOwedNow`; no existing expectation moves |
| `framework/DECISIONS.md` | FW-121 (FW-120 was taken at rebase) |
| `templates/README.md` | one paragraph |
| `RELEASES.md` | one bullet |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when `covers` lines land |
| `docs/superpowers/plans/2026-12-16-code-stages-run-before-the-review-record.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the claim, and the move to `shipped` (the specifying session) |

Doc closeout, decided by the specifying session: the decision record, the operator-guide
paragraph and the release note are the closeout. No rule or framework instruction
changes (`framework/DECISIONS.md` records a decision and instructs no agent), so no
fresh-agent check is owed.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The finding the guard owes now, test first

Add the `guards/review-records.test.js` cases. Commit. `--guard review-records`: red on
the new cases; paste the `Tests:` line. Add `missingOwedNow` and change
`guards/review-record.test.js`. Commit. `--guard review-records` and `--guard
review-record`: green; paste.

### Task 2 — `run framework --output` and the gate, test first

Add the `guards/pipeline.test.js` cases 1–7. Commit. `--guard pipeline`: red on those
cases only; paste. Change `scripts/pipeline.mjs`. Commit. `--guard pipeline`: green;
paste.

### Task 3 — The workflow, test first

Change the workflow expectations in `guards/pipeline.test.js`. Commit. `--guard
pipeline`: red on them only; paste. Change `templates/github/tropis-pipeline.yml`.
Commit. `--guard pipeline` and `--guard framework-checks-workflow`: green; paste.

### Task 4 — The words

`framework/DECISIONS.md`, `templates/README.md`, `RELEASES.md`. Commit. `--guard
operator-page-closeout` and `--guard framework-integrity`; paste.

### Task 5 — Try it end to end on a scratch project

In a scratch directory under `/tmp`: a git repository with a `.tropis/` copied from
this worktree's `scripts/` and `guards/` the way `scripts/set-up-project.sh` lays it out
(run that script from this worktree if it does so in one step), a plan with a handover
and no record, committed. Run `node .tropis/scripts/pipeline.mjs run framework --output
out.txt` and paste its exit status, `out.txt` and the stderr line; then pipe a plan of
`framework=run` and every other stage `run` to `pipeline.mjs gate --plan - --event
pull_request framework=success sanity=success unit=success integration=success
end-to-end=success "review-record=$(sed -n 's/^review-record=//p' out.txt)"` and paste
its stdout, stderr and status (expected `deploy=held`, exit 1, naming the plan).
Remove the scratch directory.

### Task 6 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` in the background (it takes
   about 8 minutes; paste the last line), `git diff --stat origin/main...HEAD` (paste;
   every file in *File Structure*).
2. `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-16-code-stages-run-before-the-review-record.md`:
   expected the summary line `` replay `guards/pipeline.test.js`: fails — … `` and above
   it the runner's output naming the failing `framework.run` case. Paste both. If it
   passes, stop and hand back. Then `git status --porcelain` and `git worktree list`:
   unchanged.
3. Append `## Handover report` with the six sections the planning rule names (Task
   completion; Verification results, each command, its output, and the tool, version,
   operating system and architecture, never the computer's name; Scope, with the
   worktree path; Judgment calls; What the plan got wrong; Outstanding: no screen, so no
   developer check; the review record and the move to `shipped` are the specifying
   session's). Commit and `git push -u origin
   plan/code-stages-run-before-the-review-record`. Do not open a pull request.

## Handover report

### Task completion

- **Task 0** — done. `npm --prefix .tropis ci` ran in the worktree; `git status --porcelain`
  printed nothing. git 2.43.0, node v22.23.5, `uname -sm` Linux x86_64, in a Claude Code
  cloud session.
- **Task 1** — done, test first. The `missingOwedNow` cases were committed first
  (`2d87e45`) and the guard was red; then `missingOwedNow` and the adapted
  `guards/review-record.test.js` (`d9abae5`), green.
- **Task 2** — done, test first. Cases 1–7 committed (`f41b63b`), red on exactly those
  seven; then `scripts/pipeline.mjs` (`c9d82cc`, with a follow-up fix `fc4974a` to the
  summary's trailing empty line, which case 6 caught), green.
- **Task 3** — done, test first. Workflow expectations committed (`ad9fb09`), red on the
  two workflow cases only; then `templates/github/tropis-pipeline.yml` (`cfbf9da`), green.
- **Task 4** — done (`b212208`): FW-120 (the number was free), the `templates/README.md`
  paragraph, the `RELEASES.md` bullet.
- **Task 5** — done, on a scratch project under `/tmp` set up with this worktree's
  `scripts/set-up-project.sh`; results below; the directory was removed.
- **Task 6** — done: self-check, scope, replay, this report. No pull request opened.

### Verification results

All in a Claude Code cloud session, git 2.43.0, node v22.23.5, Linux x86_64, run with
`bash scripts/check-blueprint.sh --guard <name>` from committed `HEAD`.

- Task 1, red: `--guard review-records` → `Test suite failed to run` /
  `SyntaxError: The requested module '../scripts/review-records.js' does not provide an
  export named 'missingOwedNow'`, `Tests:       0 total`.
- Task 1, green: `--guard review-records` → `Tests:       17 passed, 17 total`;
  `--guard review-record` → `Tests:       4 passed, 4 total`.
- Task 2, red: `--guard pipeline` → `Tests:       7 failed, 353 passed, 360 total`, the
  seven failures being exactly the seven new cases under
  `run, gate and commands › a plan with a handover report and no review record`.
- Task 2, green: `--guard pipeline` → `Tests:       360 passed, 360 total`.
- Task 3, red: `--guard pipeline` → `Tests:       2 failed, 359 passed, 361 total`:
  `GitHub workflow › runs the framework checks in the plan job, between the plan and host
  steps` and `GitHub workflow › carries the plans with no review record from the
  framework step to both gate steps`.
- Task 3, green: `--guard pipeline` → `Tests:       361 passed, 361 total`;
  `--guard framework-checks-workflow` → `Tests:       11 passed, 11 total`.
- Task 4: `--guard operator-page-closeout` → `Tests:       5 passed, 5 total`;
  `--guard framework-integrity` → `Tests:       1 passed, 1 total`.
- Task 5, scratch project (plan `2026-01-01-a.md` with `## Delivers` / `None.` and a
  handover, no record, committed):
  `node .tropis/scripts/pipeline.mjs run framework --output out.txt` → exit 0,
  `Tests:       97 passed, 97 total`; `out.txt` reads `review-record=2026-01-01-a.md`;
  stderr `framework: 2026-01-01-a.md has a handover report and no review record; the code
  stages run, and the gate holds until the record is written`.
  The same without `--output` → exit 1, `● review and verification records › gives every
  executed plan a review record`, `framework: npm --prefix .tropis test exited 1`.
  Then `printf 'framework=run\nsanity=run\nunit=run\nintegration=run\nend-to-end=run\ndeploy=run\n' |
  node .tropis/scripts/pipeline.mjs gate --plan - --event pull_request framework=success
  sanity=success unit=success integration=success end-to-end=success
  "review-record=$(sed -n 's/^review-record=//p' out.txt)"` → stdout `deploy=held`, exit 1,
  stderr the table with `| deploy | held — no review record in 2026-01-01-a.md |`, then
  ``**No review record:** `docs/superpowers/plans/2026-01-01-a.md` has a handover report
  and no review record. The code stages ran; this run fails until the record is
  written.``, then `gate: deploy held — no review record in 2026-01-01-a.md`.
  Before the plan had `## Delivers`, the same `--output` run exited 1 on `● catalog drift ›
  every Delivers id on an executed live plan is shipped` and wrote no `out.txt`: another
  framework finding still stops the stage (criterion 3), observed on a real project.
- Task 6.1: `bash scripts/check-blueprint.sh` (background, at `b212208`) → last line
  `Self-check passed: every guard caught its defect, the clean baseline passed, and the
  framework repository's own guards passed.`, exit 0. Re-run at `a183e55`, the commit
  adding this report: the same last line, exit 0.
- Task 6.1 scope: `git diff --stat origin/main...HEAD` at `b212208`:
  ```
   RELEASES.md                          |   4 +-
   docs/backlog-board/BOARD.md          |   8 +--
   framework/DECISIONS.md               |  26 ++++++++
   guards/pipeline.test.js              | 113 ++++++++++++++++++++++++++++++++++-
   guards/review-record.test.js         |   8 ++-
   guards/review-records.test.js        |  17 +++++-
   scripts/pipeline.mjs                 |  97 ++++++++++++++++++++++++------
   scripts/review-records.js            |   9 +++
   templates/README.md                  |   4 ++
   templates/github/tropis-pipeline.yml |  15 +++--
   10 files changed, 269 insertions(+), 32 deletions(-)
  ```
  plus this plan file with this report. Every file is in the File Structure table.
- Task 6.2: `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-16-code-stages-run-before-the-review-record.md`
  → the runner's output names `● GitHub workflow › runs the framework checks in the plan
  job, between the plan and host steps` (expected `…run framework`, received `…run
  framework --output "$GITHUB_OUTPUT"`), `Tests:       1 failed, 352 passed, 353 total`,
  and the summary line
  ``replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1)``;
  exit 0. It failed on the `framework.run` expectation only, as the row says. Afterwards
  `git status --porcelain` printed nothing and `git worktree list` was unchanged.

### Scope

Worktree `/home/user/tropis-review-gate` on `plan/code-stages-run-before-the-review-record`
from `origin/main` (`c6e77d0`); `/home/user/tropis` was not touched. The diff stat is
above; every file is in *File Structure*. Nothing under `.claude/`, `.cursor/`,
`.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md` changed.

### Judgment calls

- **`review-records.js` is imported lazily, not statically.** The plan said
  `pipeline.mjs` could import it at the top. It cannot without breaking five guards that
  copy `pipeline.mjs` alone (with other scripts, but not `review-records.js`,
  `plan-binding.js` and `projections.js`) into a scratch `.tropis/scripts/`:
  `guards/paperwork.test.js`, `guards/next-report.test.js`,
  `guards/backlog-board.test.js`, `guards/board-hooks.test.js`,
  `guards/coverage.test.js`. Checked by copying `pipeline.mjs` alone to a temporary
  folder and running `node pipeline.mjs commands`: `ERR_MODULE_NOT_FOUND`. So
  `runCommand` became `async` (its one caller already sits in the async main and now
  awaits it) and does `await import('./review-records.js')` only under `--output`, after
  the tests and project script pass. A comment says why.
- **The `commandList()` comment.** The plan's sentence `--output names the plans that
  lack a review record, for the gate.` was appended to the existing comment line for the
  framework command rather than replacing it.
- **Hold reasons** are built by one helper, `holdReasons`, used by `deployCell` and
  `gateCommand`; `missingRecords` reads `results['review-record']` after
  `stageResults`, which passes unknown keys through.
- **Summary layout.** The `**No review record:**` lines follow the table after one empty
  line, each line followed by an empty line, so a Markdown table is not continued into
  them.
- **Test fixtures.** Case 1 relies on `executedOnMain` failing closed in a scratch
  repository with no `origin`, so the missing record is found without
  `GITHUB_EVENT_NAME=pull_request`; the case passes the same in CI and locally. Case 3
  writes the handover plan too, so it shows the tests' failure wins over a deferral.
- Source worked from: none beyond this repository's own code; written against its own
  names.

### What the plan got wrong

- **"`pipeline.mjs` can import it statically"** was untrue for the guards that copy
  `pipeline.mjs` without `review-records.js` (list above). It is the *one import and
  twelve test files* trap from the planning rule; handled by a lazy import instead of
  adding five unlisted test files to the table.
- Task 5's scratch plan needs `## Delivers` too, or the catalog-drift guard is a second
  finding and `run framework --output` (correctly) fails; the plan did not say so.
- Everything else matched: line numbers, helper names, messages, FW-120 free,
  `RELEASES.md` reading `_Nothing yet._`.

### Outstanding

- No screen, so no developer check.
- The review record, the replay re-run and the move to `shipped` are the specifying
  session's. `templates/github/tropis-framework-checks.yml` and the staging workflow
  still run `run framework` with no option, keeping today's behaviour, as decided.

## Review record

Reviewed by the specifying session, 2026-12-16, git 2.43.0, node v22, Linux x86_64, in a
Claude Code cloud session.

### Checks re-run

- `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-16-code-stages-run-before-the-review-record.md`
  at `390e1a8`: `` replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``.
- Re-break: a throwaway commit deleting the line in `gateDecision` that holds on
  `review-record`, then `bash scripts/check-blueprint.sh --guard pipeline`:
  `Tests: 2 failed, 359 passed, 361 total`; the commit was dropped.
- `git diff --stat origin/main...HEAD`: 11 files, each in File Structure.
- The full self-check is the pull request's required check on the merged commit; the
  executor's two runs passed (`a183e55`).

### Found

Public exposure: the diff was read for private material; nothing.

The executor imported `review-records.js` dynamically, making `runCommand` async,
because five guards copy `pipeline.mjs` alone into a scratch `.tropis/scripts/`; the
plan's claim that a static import was safe was untrue. Read the change: the import runs
only under `--output`, after the tests and the project script pass, and the one caller
awaits it. Nothing else found.

### Tests changed

- `guards/pipeline.test.js` — **changes**: the framework step's `run` text now passes
  `--output "$GITHUB_OUTPUT"`, allowed by criterion 1. `` replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``,
  on the case `runs the framework checks in the plan job, between the plan and host
  steps`, the `framework.run` expectation the row named. The rest of its diff adds cases.
- `guards/review-record.test.js` — **adapts**: read on its own, it asserts through
  `missingOwedNow`, which returns `findings.missing` unchanged when
  `TROPIS_REVIEW_RECORD` is unset; no expectation moves.
- `guards/review-records.test.js` — **adapts**: read on its own, it adds the
  `missingOwedNow` describe; no expectation moves.

### Outstanding disposition

- No screen: no developer check is owed.
- The staging and framework-checks workflows keep `run framework` without `--output`:
  dropped, as decided (decision 1).
- A run held only for its record does not count as passed, so the push adding the record
  runs the code stages again (decision 6): dropped for now; a later item can count a run
  whose only hold was the record.

### Learnings routed

The plan's untrue claim (a static import is safe) generalises as: a script some guards
copy alone cannot gain a sibling import. Not routed to a rule: the five guards fail at
once with `ERR_MODULE_NOT_FOUND`, which says what to do. Nothing else generalises.

### Merged because

Every criterion has a test that fails without the change, the replay failed on the
expectation the plan named, and the self-check passed.
