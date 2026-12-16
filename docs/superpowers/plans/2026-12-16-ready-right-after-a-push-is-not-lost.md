# Marking a draft ready right after a push gets a run and its environment — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a push run that starts after a draft was marked ready creates the pull
request's environment when no earlier run did; `main-status.mjs --pull-request` stops,
saying what to do, when a ready pull request has had no run testing its head for three
minutes; and the workflow says to let the push's own run show before marking a draft
ready.

**Backlog item:** `ready-right-after-a-push-is-not-lost` in `feature-catalog.yaml` (type
bug, four criteria). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — marking a draft ready right after a
push no longer leaves its head untested or its environment missing without anyone told.

**Model tier: Medium.** The code is given nearly verbatim and the test cases are spelled
out; the executor fits them to the files and runs the guards.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check on the workflow change, writes the review record, moves the backlog item to
`shipped` and merges. Stop after Task 5. Do not open a pull request, edit
`feature-catalog.yaml` or `docs/backlog-board/bands.yaml`, or merge.

**Merges after:** test-strategy-page-is-drafted, readied-draft-waits-for-its-run, verification-log-entries-do-not-collide, code-stages-run-before-the-review-record

**Fresh-agent check owed:** `framework/workflow.md` changes what an agent is told about
marking a draft ready. The specifying session runs it at review. **No manual check is
owed:** nothing has a screen.

## Why

Raised by a project's flush (the comment above the backlog item). An agent that pushes
to a draft and marks it ready a few seconds later met three outcomes:

1. **No run on the head.** The mark reached GitHub before the push had moved the pull
   request's head, so the `ready_for_review` run tested the commit before; the push's
   `synchronize` run carried `draft: true` in its payload, so every job was skipped
   (FW-103). Nothing tests the head, and `main-status.mjs --pull-request` waits
   silently for 30 minutes.
2. **Two runs on one head.** The push's payload already said `draft: false`, so both the
   `synchronize` and the `ready_for_review` run tested the head. FW-094 cancels only a
   `synchronize` run superseded by another `synchronize`, so both ran.
3. **An end-to-end stage with no environment.** The `synchronize` run's plan asked
   `createDecision`, which creates on a push only when the commit before was prose or
   `cancelledCreate` says an earlier creation may have been cut short. The commit before
   had code, and `cancelledCreateDecision` walked back through the branch's earlier runs:
   the ready run was still going (says nothing), and the next was a draft run, which is
   `completed` with conclusion `skipped` — "any other completed run answers no". So it
   skipped the create, though no run had ever created the environment.

**Chosen:**

- **A draft's run says nothing in the walk.** `cancelledCreateDecision` treats a run
  whose conclusion is `skipped` as it treats a cancelled or unfinished one: it asks the
  next older run. A draft's run is exactly that (verified below). When no older run
  created the environment or finished having decided not to, the walk ends and answers
  yes, so the push run creates it. This is criterion 1: "finds the pull request no
  longer a draft" is a `synchronize` run whose plan job ran, and "no environment" is no
  earlier run that created it or that ran and decided it existed.
- **`main-status.mjs --pull-request` notices a head nothing is testing.** On each poll of
  a pull request that is not a draft, not behind and whose head's check runs are all
  `completed`/`skipped` or absent, it lists the pipeline's runs on the head. If none is
  unfinished or concluded other than `skipped`, it notes the time it first saw that for
  that head; once that has lasted `--no-run-after` seconds (default 180), it stops with
  exit 4 and says to convert the pull request to a draft and mark it ready again. A
  check run that is going or concluded otherwise means something is testing the head, so
  the extra call is made only in the stuck shape.
- **The workflow keeps the wait for the push's own run, permanently.** Criterion 3 asks
  for it until the two fixes hold. With them, outcome 2 (two runs) still happens, and it
  is only avoided by letting the push's run show first; and the fixes reach a project
  only when it installs the release. The cost is seconds. So the workflow's ready
  sequence says: push, wait until `gh run list --branch <branch> --limit 1` shows the
  push's run on the pushed commit, then mark it ready.

**Rejected:**

- **Reading the live draft state in the plan step** (`gh api pulls/<n>`) instead of the
  payload. The plan job does not start at all when the payload says draft (FW-103's
  `if`), so there is nothing to read it with; starting the job to ask would bill a job
  per draft push, the cost FW-103 removed.
- **Cancelling the `ready_for_review` run when a `synchronize` run on the same head
  starts, or the reverse.** Both need one concurrency group for the two events, and
  FW-094 rejected that: a pending opening, reopening or ready run would be replaced by a
  newer one.
- **Creating the environment on every `synchronize` run of a ready pull request.** One
  job per push, undoing FW-079's saving.
- **Keying the stall on `mergeable_state`.** A head whose only gate is a draft's skipped
  one reads `clean`, since GitHub counts a skipped required check as passing, so the
  existing `blocked` branch never sees it.

## What the specifying session verified on 2026-12-16, against `origin/main` at `6c028db`

(git 2.43, node v22, gh 2.x, Linux x86_64, in a Claude Code cloud session.)

- On this repository, a pipeline run started by a push to a draft pull request
  (run 49862131255, event `pull_request`) is `status: completed`, `conclusion: skipped`,
  and every job in it, `pipeline / plan` and `pipeline / branch-create` included, is
  `completed`/`skipped`. Of the last 100 `pull_request` runs of `pipeline.yml`, 45
  concluded `skipped`. The check runs on such a head are all `completed`/`skipped`.
- `scripts/pipeline.mjs`: `createDecision` (about line 260) returns `run` for
  `synchronize` when `proseBefore !== false || cancelledCreate`.
  `cancelledCreateDecision(runs, jobsOf)` (about line 2405) loops over `runs`: returns
  `cancelled: false` when `createdEnvironment(answer.jobs)`; `continue`s when
  `run.conclusion === 'cancelled' || run.status !== 'completed'`; otherwise returns
  `cancelled: false` with the line `cancelled-create: run <id> finished without a cancel,
  so the push decides as before`; after the loop returns `cancelled: true` with the line
  `cancelled-create: no earlier run shows the environment created and none finished
  without a cancel, so this run creates it`. `findCancelledCreate` lists at most 10 runs
  (`per_page=10`).
- `guards/pipeline.test.js` imports `createDecision` and `cancelledCreateDecision`; its
  describe `cancelled-create` defines `run(id, status, conclusion)`, `created(conclusion)`
  and `decide(runs, jobs)`, and its two tests assert the yes line only with
  `/^cancelled-create: /`. No test has a run concluded `skipped`.
- `scripts/main-status.mjs`: `seeThrough(root, number, { env, ghTimeoutMs, intervalMs,
  timeoutMs })` polls `pulls/<n>`, then `commits/<head>/check-runs`, stops on a red check,
  on `dirty`, on a rebase-merge `behind`, updates a `behind` branch, checks the `blocked`
  required-check case with `listRuns(root, ['--commit', head], options)`, then the
  deadline. `listRuns` returns runs with fields `status,conclusion,headSha,url,createdAt,
  displayTitle`, newest first. `parseArgs` accepts `--wait`, `--pull-request`,
  `--interval`, `--timeout`. `USAGE` is
  `usage: main-status.mjs [--wait <commit> | --pull-request <number>] [--interval <seconds>] [--timeout <minutes>]`,
  and no test asserts more of it than `usage: main-status.mjs`.
- `guards/main-status.test.js`: the stub gh answers `run list` with `runs-<n>.json` on
  its n-th call when that file exists, else `runs.json`, whatever the `--commit`;
  `check-runs` with `checks.json`. The describe `--pull-request` defines `HEAD_SHA`,
  `MERGED_SHA`, `pull(fields)`, `MERGED`, `pulls(...)`, `checks(...)` (every check
  `status: 'completed'`), `lines(word)`, `GREEN`, `settles`, and a `beforeEach` writing
  `runs.json` as one green run on `MERGED_SHA`. The test `gives the same answer when
  every gh call is slow` polls only `behind` pull requests.
- `framework/workflow.md`, *The merge token*, the bullet beginning **A pull request opened
  before its work is ready is a draft** ends its ready sequence with `push with
  `--force-with-lease`, mark it ready, set it to merge itself, and run
  `main-status.mjs --pull-request <N>`.` *Merge and clean up*, *On GitHub*, has the
  sentence beginning `Its exits are those of `--wait` below, plus 4 when the pull request
  did not merge.`
- `templates/README.md` has the paragraph beginning `A pull request that is a draft
  starts no job:`. `docs/user/troubleshooting.md`, *Why a pull request did not merge*,
  has a table whose last row is `still open — not merged within 30 minutes.`
- The last decision in `framework/DECISIONS.md` is FW-119. `RELEASES.md`'s
  `## [Unreleased]` holds `_Nothing yet._`.

---

## Delivers

ready-right-after-a-push-is-not-lost

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-ready-after-push -b plan/ready-right-after-a-push-is-not-lost origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Change no
  existing assertion; this plan only adds tests.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.
- **Run each new test red first**, against the code before your change, and record the
  red run in the handover.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | `cancelledCreateDecision` walks past a run concluded `skipped`; its docstring, its yes line and `createDecision`'s docstring |
| `guards/pipeline.test.js` | **adapts**: one new test in describe `cancelled-create` |
| `scripts/main-status.mjs` | the stop for a ready head with no run, the `--no-run-after` option, the usage line and the header comment |
| `guards/main-status.test.js` | **adapts**: a new describe inside `--pull-request`, and one refused-arguments case |
| `framework/workflow.md` | the ready sequence waits for the push's own run; the exit 4 reasons name the new one |
| `templates/README.md` | the operator guide's draft paragraph |
| `docs/user/troubleshooting.md` | a row for the new line |
| `framework/DECISIONS.md` | FW-120 |
| `RELEASES.md` | the release note under `## [Unreleased]` |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when the new `covers` lines land |
| `docs/superpowers/plans/2026-12-16-ready-right-after-a-push-is-not-lost.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

## Task 1 — the walk past a draft's runs

In `scripts/pipeline.mjs`, `cancelledCreateDecision`:

- Replace `if (run.conclusion === 'cancelled' || run.status !== 'completed') continue;`
  with
  `if (run.conclusion === 'cancelled' || run.conclusion === 'skipped' || run.status !== 'completed') continue;`
- The returned yes line becomes
  `'cancelled-create: no earlier run shows the environment created and none finished without a cancel or a skip, so this run creates it'`.
- In its docstring, replace `a run cancelled or not completed says nothing, and the next
  older one is asked;` with `a run cancelled, skipped (a draft's run, whose jobs all
  skipped) or not completed says nothing, and the next older one is asked;`.

In `createDecision`'s docstring, after the sentence ending `been cancelled (FW-094).`,
add: `A draft's runs skip every job, so a push run that starts after a draft was marked
ready finds no run that created the environment and creates it (FW-120).`

Add to `guards/pipeline.test.js`, in describe `cancelled-create`, after its first test:

```js
  // covers unit: ready-right-after-a-push-is-not-lost#1, ready-right-after-a-push-is-not-lost#4
  it('walks past a draft\'s skipped runs, so a push run that starts after the mark creates the environment', () => {
    // Opened as a draft with code (run 1), pushed to as a draft (run 2), then pushed to
    // and marked ready seconds apart: the ready run (4) is still going when the push's
    // run (5, excluded as the current run) asks.
    const skipped = [{ name: 'pipeline / plan', conclusion: 'skipped' }, { name: 'pipeline / branch-create', conclusion: 'skipped' }];
    const decided = decide([run(4, 'in_progress', null), run(2, 'completed', 'skipped'), run(1, 'completed', 'skipped')],
      { 2: skipped, 1: skipped });
    expect(decided.cancelled).toBe(true);
    expect(decided.line).toMatch(/^cancelled-create: /);
    expect(createDecision({
      branch: 'filled', action: 'synchronize', prose: false, proseBefore: false, cancelledCreate: decided.cancelled,
    })).toBe('run');
    // Past a draft's runs, a run that created the environment, or that ran and left it, still answers no.
    expect(decide([run(5, 'completed', 'skipped'), run(3, 'completed', 'success')], { 5: skipped, 3: created() }).cancelled).toBe(false);
    expect(decide([run(5, 'completed', 'skipped'), run(3, 'completed', 'success')], { 5: skipped }).cancelled).toBe(false);
  });
```

Run it red first (before the code change the first expectation fails), then green:
`bash scripts/check-blueprint.sh --guard pipeline` after committing. Commit as
`fix(pipeline): a push run after a draft is marked ready creates the environment`.

## Task 2 — the stop for a head nothing tests

In `scripts/main-status.mjs`:

1. `seeThrough`'s options gain `noRunMs = 180000`, beside `timeoutMs`. Before the
   `for (;;)` loop add `const quiet = new Map();` (head → the time it was first seen with
   no run).
2. Add, just before the `if (Date.now() >= deadline)` check inside the loop:

   ```js
    // A push and a mark ready seconds apart can leave the head with no run: the ready
    // run tested the commit before, and the push's run saw a draft and skipped every job.
    // Asked only when nothing on the head is going or has run, and never on a draft.
    const checkRuns = checks.value?.check_runs ?? [];
    const untested = checkRuns.every((check) => check.status === 'completed' && check.conclusion === 'skipped');
    if (pull.draft !== true && pull.mergeable_state !== 'behind' && untested) {
      const onHead = listRuns(root, ['--commit', head], options);
      const testing = !onHead.error && onHead.value.some((r) => r.headSha === head
        && (r.status !== 'completed' || r.conclusion !== 'skipped'));
      if (onHead.error || testing) quiet.delete(head);
      else {
        if (!quiet.has(head)) quiet.set(head, Date.now());
        if (Date.now() - quiet.get(head) >= noRunMs) {
          return stopped(`no pipeline run is testing ${short(head)} after ${noRunMs / 1000} seconds: a push and `
            + 'a mark ready seconds apart can start none. Convert it to a draft and mark it ready again, '
            + 'which starts one, and run this again.');
        }
      }
    }
   ```

   Keep the existing `checks.value?.check_runs ?? []` uses as they are; the new constant
   is only read by the new block.
3. `parseArgs`: `opts` starts as `{ intervalMs: 30000, timeoutMs: 1800000, noRunMs: 180000 }`,
   and accepts `--no-run-after <seconds>` when `Number(value) >= 0`, setting
   `opts.noRunMs = Number(value) * 1000`. It is accepted with either mode; `--wait` ignores it.
4. `USAGE` becomes
   `'usage: main-status.mjs [--wait <commit> | --pull-request <number>] [--interval <seconds>] [--timeout <minutes>] [--no-run-after <seconds>]\n'`.
5. In the header comment, after `require has no check run (nothing will start it).` add
   ` A ready pull request whose head no pipeline run has tested for --no-run-after seconds
   (180 by default) stops with exit 4 too, saying to convert it to a draft and mark it
   ready again.` (rewrap the comment).

Add to `guards/main-status.test.js`, inside describe `--pull-request`, after the describe
`a pipeline that finished without its required check`:

```js
    // covers unit: ready-right-after-a-push-is-not-lost#2
    describe('a ready pull request with no run on its head', () => {
      const SKIPPED_RUN = run('completed', 'skipped', HEAD_SHA, '2026-10-31T12:00:00Z');
      const LINE = 'Pull request #7: did not merge — no pipeline run is testing feed000 after 0 seconds: a push and '
        + 'a mark ready seconds apart can start none. Convert it to a draft and mark it ready again, '
        + 'which starts one, and run this again.\n';
      const now = ['--no-run-after', '0', ...settles];
      beforeEach(() => checks(['pipeline / plan', 'skipped'], ['pipeline / gate', 'skipped']));

      it('stops with exit 4 when the only run on the head is a draft\'s skipped run', () => {
        pulls(pull({ mergeable_state: 'clean' }));
        runs([SKIPPED_RUN]);
        const r = cli('--pull-request', '7', ...now);
        expect(r.status).toBe(4);
        expect(r.stdout).toBe(LINE);
        expect(lines('run list').some((l) => l.includes(`--commit ${HEAD_SHA}`))).toBe(true);
      });

      it('stops when the head has no check and no run at all', () => {
        pulls(pull({ mergeable_state: 'clean' }));
        writeFileSync(join(dir, 'checks.json'), JSON.stringify({ total_count: 0, check_runs: [] }));
        runs([]);
        const r = cli('--pull-request', '7', ...now);
        expect(r.status).toBe(4);
        expect(r.stdout).toBe(LINE);
      });

      it('waits on while a run on the head is going', () => {
        pulls(pull({ mergeable_state: 'clean' }), pull({ mergeable_state: 'clean' }), MERGED);
        runs([run('in_progress', '', HEAD_SHA, '2026-10-31T12:30:00Z'), SKIPPED_RUN], 1);
        runs([run('in_progress', '', HEAD_SHA, '2026-10-31T12:30:00Z'), SKIPPED_RUN], 2);
        const r = cli('--pull-request', '7', ...now);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
      });

      it('does not ask about a draft', () => {
        pulls(pull({ draft: true }), MERGED);
        const r = cli('--pull-request', '7', ...now);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
        expect(lines('run list').filter((l) => l.includes(HEAD_SHA))).toEqual([]);
      });

      it('does not ask while a check on the head is going', () => {
        pulls(pull({ mergeable_state: 'clean' }), MERGED);
        writeFileSync(join(dir, 'checks.json'), JSON.stringify({ total_count: 1, check_runs: [
          { name: 'pipeline / plan', status: 'in_progress', conclusion: null, html_url: 'https://github.com/acme/example/runs/1' },
        ] }));
        const r = cli('--pull-request', '7', ...now);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
        expect(lines('run list').filter((l) => l.includes(HEAD_SHA))).toEqual([]);
      });

      it('waits three minutes by default before it stops', () => {
        pulls(pull({ mergeable_state: 'clean' }), MERGED);
        runs([SKIPPED_RUN], 1);
        const r = cli('--pull-request', '7', ...settles);
        expect(r.status).toBe(0);
        expect(r.stdout).toBe(GREEN);
      });
    });
```

In the `it.each` of refused arguments at the end of describe `--pull-request`, add the
case `[['--pull-request', '1', '--no-run-after', 'soon']]`.

Note for `waits three minutes by default`: `runs-1.json` serves the first `run list`
(the new block's), and the merged run's wait reads `runs.json` from the describe's
`beforeEach`. In `waits on while a run on the head is going`, the first two `run list`
calls are the new block's, and the third is the merged run's.

Run the new tests red first, then `bash scripts/check-blueprint.sh --guard main-status`
after committing. Commit as
`fix(main-status): a ready pull request whose head no run tests stops and says what to do`.

## Task 3 — the prose

**`framework/workflow.md`**, *The merge token*, the draft bullet. Replace

```
  merge criteria, push with `--force-with-lease`, mark it ready, set it to merge itself,
  and run `main-status.mjs --pull-request <N>`. The run that marking it ready starts is
```

with (rewrap the paragraph to its width):

```
  merge criteria, push with `--force-with-lease`, wait until `gh run list --branch
  <branch> --limit 1` shows the push's own run on the pushed commit, mark it ready, set
  it to merge itself, and run `main-status.mjs --pull-request <N>`. A mark made a few
  seconds after a push can reach GitHub first: the ready run then tests the commit
  before, and the push's run, which still saw a draft, starts no job. `main-status.mjs`
  stops when no run has tested the head for three minutes, and says to convert the pull
  request to a draft and mark it ready again. The run that marking it ready starts is
```

The bullet's earlier sentence `To have one run while still working, mark it ready` is
left as it is.

*Merge and clean up*, *On GitHub*: in the sentence listing why the line names exit 4
(`Its line then names why: a conflict, a failed check, auto-merge off, the pull request
closed, or a pipeline that finished without a check the main branch requires.`), insert
`a ready pull request whose head no run has tested for three minutes,` before `or a
pipeline that finished`.

**`templates/README.md`**, the paragraph beginning `A pull request that is a draft starts
no job:` — after its sentence ending `and the run goes on.`, add:

```
Let the push's own run show before marking a draft ready: a mark a few seconds after a
push can start no run on the pushed commit, and `main-status.mjs --pull-request` then
says so after three minutes. A push run that starts after the mark creates the
environment when no earlier run of the pull request did.
```

**`docs/user/troubleshooting.md`**, *Why a pull request did not merge*: add a row before
the `still open` row:

```
| `no pipeline run is testing <commit> after 180 seconds: …` | the pull request was marked ready a few seconds after a push, and no run started on the pushed commit. Convert it to a draft and mark it ready again (`gh pr ready <N> --undo`, then `gh pr ready <N>`), which starts one, and wait again. Next time, let the push's own run show in `gh run list --branch <branch> --limit 1` before marking it ready |
```

**`framework/DECISIONS.md`**: append, after FW-119,

```
## FW-120: A push run after a draft is marked ready creates its environment, and a head no run tests is reported

**Date:** 2026-12-16 · **Status:** Accepted; built by the backlog item
`ready-right-after-a-push-is-not-lost`. Amends FW-094's walk and FW-103's ready sequence.

**Context:** An agent that pushed to a draft and marked it ready a few seconds later got,
in one project, sometimes no run on the head, sometimes two runs on one head about 40
seconds apart, and once a run whose end-to-end stage failed for want of an environment.
GitHub may deliver the mark before the push has moved the head, so the ready run tests
the commit before and the push's run, whose payload says draft, skips every job. Or the
push's payload already says ready, so both runs test the head. A push run decides the
environment through FW-094's walk, which read a draft's run, completed and skipped, as a
run that had decided the environment existed.

**Decision:** `cancelledCreateDecision` treats a run concluded `skipped` as it treats a
cancelled or unfinished one: it says nothing, and the next older run is asked. A push run
whose earlier runs are all a draft's therefore creates the environment.
`main-status.mjs --pull-request` lists the pipeline's runs on the head of a pull request
that is not a draft, not behind, and whose check runs are all skipped or absent; when
none is unfinished or concluded otherwise for `--no-run-after` seconds (180 by default),
it stops with exit 4 and says to convert the pull request to a draft and mark it ready
again. The workflow's ready sequence waits until the push's own run shows before marking
the pull request ready.

**Alternatives considered:** reading the live draft state in the plan step (the plan job
does not start on a draft's payload, and starting it to ask would bill a job per draft
push, FW-103's cost); one concurrency group for `synchronize` and `ready_for_review`
(FW-094 rejected it: a pending ready run would be replaced by a newer one); creating the
environment on every push of a ready pull request (FW-079's saving undone); keying the
stall on `mergeable_state` (a head whose only gate is a draft's skipped one reads
`clean`).

**Consequences:** Two runs on one head still happen when the push's payload already says
ready; the workflow's wait avoids it, and the fixes reach a project only when it
installs the release, so the wait stays. Both runs may then create the environment,
which `create.sh` must already survive. The walk asks at most ten runs, so a draft with
more than ten pushes since the environment was created creates it again. The stall check
costs one `gh run list` call per poll, only in the stuck shape.
```

**`RELEASES.md`**: under `## [Unreleased]`, replace `_Nothing yet._` with

```
### What you can now do

- **Mark a draft ready right after a push without losing its run.** A push run that
  starts after the mark creates the pull request's environment when no earlier run did,
  and `main-status.mjs --pull-request` says within three minutes when no run is testing
  the head, and what to do. The workflow now waits for the push's own run before marking
  a draft ready.
```

(If `## [Unreleased]` already holds a `### What you can now do` list when you rebase, add
the bullet to it instead.)

Commit as `docs: marking a draft ready waits for the push's own run, and the stop for an untested head is documented`.

## Task 4 — verification

Commit everything first: the self-check reads committed `HEAD`.

```bash
bash scripts/check-blueprint.sh --guard pipeline
bash scripts/check-blueprint.sh --guard main-status
bash scripts/check-blueprint.sh --guard framework-integrity
bash scripts/check-blueprint.sh --guard user-docs-repeats
bash scripts/check-blueprint.sh --guard private-material
bash scripts/check-blueprint.sh
npm --prefix .tropis test
git diff --stat origin/main...HEAD
```

The full self-check takes about eight minutes: run it in the background. All must pass,
and the diff must list only the files in File Structure, minus the three the specifying
session edits at merge. A failure in a guard this plan did not list means the table was
wrong: fix the work if the failure is yours to fix within the table, and otherwise stop
and say so in the handover.

## Task 5 — the handover report

Append `## Handover report` to this plan file, with the six sections
`.claude/rules/planning.md` names (Task completion, Verification results, Scope,
Judgment calls, What the plan got wrong, Outstanding), including the red runs, and
commit it as `docs(plan): handover for ready-right-after-a-push-is-not-lost`. Push the
branch (`git push -u origin plan/ready-right-after-a-push-is-not-lost`).

## Traps

- **The stub gh ignores `--commit`.** It serves `runs-<n>.json` by call count, which is
  why the new block filters on `r.headSha === head` and why the tests number their run
  files by the order of `run list` calls.
- **The new block must not run when the pull request is behind**: the slow-gh test polls
  only `behind` pull requests and would grow past its time.
- **The commit hook regenerates `docs/backlog-board/BOARD.md`** when `covers` lines land.
  Commit the regenerated board with the commit that caused it.
- **Do not change an existing assertion.** If an existing test fails, your code is
  wrong, not the test.
- **Other plans of this sprint also write FW-120.** Write it as FW-120 here; the
  specifying session renumbers it, and the references in `scripts/pipeline.mjs`, at the
  rebase before merge, since this plan merges after them.

## Handover report

Executed 2026-12-16 in a Claude Code cloud session (Linux x86_64, node v22.23.5, git
2.43.0), in the worktree `../tropis-ready-after-push` on
`plan/ready-right-after-a-push-is-not-lost` from `origin/main` at `d40ece5`.

### Task completion

- **Task 1** — done. `cancelledCreateDecision` walks past a run concluded `skipped`; its
  yes line and docstring and `createDecision`'s docstring changed as specified (the
  FW-120 sentence sits right after the FW-094 sentence, as the plan placed it). The new
  test is in describe `cancelled-create`, after its first test.
- **Task 2** — done. `seeThrough` gains `noRunMs` and the `quiet` map, the block sits just
  before the deadline check, `parseArgs` accepts `--no-run-after <seconds>`, `USAGE` and
  the header comment name it. The new describe sits inside `--pull-request` after
  `a pipeline that finished without its required check`; the refused case is in the
  `it.each`.
- **Task 3** — done: `framework/workflow.md` (the draft bullet and the exit 4 reasons),
  `templates/README.md` (paragraph rewrapped), `docs/user/troubleshooting.md`,
  `framework/DECISIONS.md` (FW-120), `RELEASES.md`.
- **Task 4** — done, all green (below). **Task 5** — this report; branch pushed.
- No developer handover was owed or made.

### Verification results

Red runs, each from a commit holding only the new tests (kept in the branch's history as
`test(...) (red)` commits; the squash folds them):

- `bash scripts/check-blueprint.sh --guard pipeline` at `bac4962`: 1 failed, 353 passed —
  the new test failed at `expect(decided.cancelled).toBe(true)` (received `false`).
- `bash scripts/check-blueprint.sh --guard main-status` at `f0d6a16`: 6 failed, 53 passed —
  all six new tests in `a ready pull request with no run on its head` failed. The new
  refused-arguments case `--no-run-after soon` passed already, since the flag was unknown
  before the change and so refused; it guards that a bad value stays refused.

Green, at the branch's code commits and then at the docs commit:

- `--guard pipeline`: 354 passed.
- `--guard main-status`: 59 passed.
- `--guard framework-integrity`: 1 passed.
- `--guard user-docs-repeats`: 4 passed.
- `--guard private-material`: 30 passed.
- `bash scripts/check-blueprint.sh` (full, at `4de08e5`): exit 0, "Self-check passed:
  every guard caught its defect, the clean baseline passed, and the framework
  repository's own guards passed."
- `npm --prefix .tropis test`: 16 suites, 303 tests passed.
- `git diff --stat origin/main...HEAD`: 10 files — `RELEASES.md`,
  `docs/backlog-board/BOARD.md`, `docs/user/troubleshooting.md`, `framework/DECISIONS.md`,
  `framework/workflow.md`, `guards/main-status.test.js`, `guards/pipeline.test.js`,
  `scripts/main-status.mjs`, `scripts/pipeline.mjs`, `templates/README.md`; with this
  report, the plan file too. All in File Structure.

### Scope

Only the files in File Structure, minus `feature-catalog.yaml` and
`docs/backlog-board/bands.yaml`, which were not touched. `docs/backlog-board/BOARD.md` was
regenerated by the commit hook with the commit that added the `covers` lines.

### Judgment calls

- **Code source:** written against this repository's own names from the plan's near-verbatim
  code; no outside source.
- **Rewrapping.** The workflow's ready sequence was replaced against the file's actual line
  breaks, which differed slightly from the plan's quoted two lines (the file has `commit
  what belongs in the merge …, re-run the merge criteria,` before `push`); the inserted
  text is the plan's, in the file's order. The exit 4 sentence was rewrapped only on the
  lines it touched. The `templates/README.md` paragraph was rewrapped whole.
- **Red runs through `--guard`.** The guards cannot run from the worktree with the
  installed jest (no root `package.json` marks them ES modules), and `--guard` reads
  committed `HEAD`, so each red run used a commit holding only the new tests. Those
  commits stay on the branch as working history.

### What the plan got wrong

- The plan quoted the workflow's ready-sequence lines in a wrapping the file no longer
  had; the replacement went by meaning, not by the quoted text (above). Nothing else.

### Outstanding

- Criterion 3 (the workflow text) shows as `gap` on the board: it is prose, covered by
  the fresh-agent check the specifying session owes at review, not by a test.
- For the specifying session: the fresh-agent check on `framework/workflow.md`, the review
  record, the move to `shipped`, renumbering FW-120 (in `framework/DECISIONS.md` and the
  docstring in `scripts/pipeline.mjs`) if another plan of the sprint takes it first, and
  the merge.

## Review record

### Checks re-run

By the specifying session, in a Claude Code cloud session (git 2.43.0, node v22, Linux
x86_64), after rebasing on `origin/main` at `4eac602`:

- `bash scripts/check-blueprint.sh --guard pipeline`: 362 passed.
- `bash scripts/check-blueprint.sh --guard main-status`: 59 passed.
- `bash scripts/check-blueprint.sh --guard framework-integrity`: 1 passed.
- `bash scripts/check-blueprint.sh --guard user-docs-repeats`: 4 passed.
- `bash scripts/check-blueprint.sh --guard private-material`: 30 passed.
- `bash scripts/check-blueprint.sh` (full): run after this record is committed; its result
  is in the pull request's description, and the pull request's required check runs it again.
- Re-broke both fixes in a throwaway commit before the rebase (the `skipped` clause
  removed from `cancelledCreateDecision`, the new block in `seeThrough` disabled):
  `--guard pipeline` 1 failed, 353 passed (the new test); `--guard main-status` 3 failed,
  56 passed (the three cases that expect the stop). Dropped the commit after.
- Fresh-agent check of the workflow change: a subagent on Claude Opus 5.5 (the Large
  tier's pick), in this cloud session (the `claude` command line is not signed in here),
  with only the repository, asked to write the exact sequence to land a finished draft
  pull request from a cloud session and what to do on the new exit 4 line. It put "wait
  until `gh run list --branch … --limit 1` shows the run on the pushed SHA" between the
  push and the mark, quoting the new sentence, and answered the exit 4 line with convert
  to draft, mark ready, set auto-merge again, wait again. It found one gap: the remedy
  left re-enabling auto-merge to the general rule, which the branch now says outright.

### Found

Public exposure: read the whole diff for private material; nothing.

- The probe's gap above, fixed on the branch by the reviewer (two sentences, mechanical).
  The reason it gives, that a draft holds no auto-merge, is not checked against GitHub:
  its auto-merge documentation does not say whether converting to a draft turns
  auto-merge off. Setting it again is harmless either way, and `main-status.mjs` says
  `auto-merge is off.` if it was.
- The rebase met `readied-draft-waits-for-its-run`, which rewrote the same ready
  sentence in `framework/workflow.md` (auto-merge set with `auto-merge.mjs`, which waits
  for the ready run). The resolution keeps both: the wait for the push's run comes before
  the mark, the sibling's clean-window text follows, then this plan's stop, with the
  re-set naming `auto-merge.mjs`. It is a resolution outside the files every plan
  touches, reviewed here against both plans' criteria. FW-120 was taken by the
  test-strategy decision, so this decision is FW-123, and `scripts/pipeline.mjs` says so.
- The docstring of `cancelledCreateDecision` had one overlong line; rewrapped.

### Outstanding disposition

- Criterion 3 shows as `gap` on the board because it is prose: covered by the
  fresh-agent check above, not a test. No backlog item.
- Two smaller gaps the probe named are not this plan's: no fallback for a cloud session
  with no GitHub tool to mark ready (every cloud session here has one), and where the
  worktree removal falls in a draft's sequence (already in *Merge and clean up*). Dropped.

### Learnings routed

None generalise beyond this plan: the fixes are in the shipped scripts and the workflow,
which is where they act. Sprint plans racing for one decision number is already in the
project's notes.

### Merged because

Every criterion is met: the walk passes a draft's runs (test, re-broken red), the stall is
reported with what to do (tests, re-broken red), the workflow waits for the push's run
(fresh-agent check), and the tests cover a push run after the mark whose previous commit
had code.

### Tests changed

- `guards/pipeline.test.js` — **adapts**: read its diff on its own; it adds one test to
  describe `cancelled-create` and moves no expectation.
- `guards/main-status.test.js` — **adapts**: read its diff on its own; it adds a describe
  inside `--pull-request` and one refused-arguments case, and moves no expectation.
