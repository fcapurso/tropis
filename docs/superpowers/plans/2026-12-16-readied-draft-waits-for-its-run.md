# A readied draft is not merged before its ready run is under way — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `auto-merge.mjs` never sets a pull request to merge itself while the pull
request reads clean on the strength of a skipped required check: it waits, bounded and
saying so, until GitHub reports the pull request as no longer clean, and refuses with a
line that says what to do when the wait runs out; the workflow, where it describes
marking a draft ready, says the pull request reads clean until its ready run starts and
not to merge it by hand then.

**Backlog item:** `readied-draft-waits-for-its-run` in `feature-catalog.yaml` (type
improvement, four criteria). It amends FW-103 (`framework/DECISIONS.md`): a draft starts
no pipeline job, so its required check `pipeline / gate` is skipped, and GitHub counts a
skipped required check as passing.

**One plan:** what becomes true is one sentence — a pull request just marked ready is
never merged before its ready run is under way. The workflow sentence and the decision
note describe the same change.

**Model tier: Medium.** Interfaces, messages and decisions are given; the code and its
tests are written against the repository's own.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped` and merges. Stop after Task 4: no pull
request, no review record, no edit of `feature-catalog.yaml`,
`docs/backlog-board/bands.yaml` or `docs/backlog-board/BOARD.md`, no merge.

**Merges after:** test-strategy-page-is-drafted

**Manual check owed:** none. Nothing here has a screen; the behaviour is a command's
answer, covered by tests against a stub `gh`.

**What the specifying session verified on 2026-12-16, against `origin/main` at `6c028db`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `gh pr merge --auto` does **not** enable auto-merge on a pull request whose merge state
  is `CLEAN`, `HAS_HOOKS` or `UNSTABLE`: it merges it at once. In `cli/cli`,
  `pkg/cmd/pr/merge/merge.go` on `trunk`, `NewMergeContext` sets
  `autoMerge: opts.AutoMergeEnable && !isImmediatelyMergeable(pr.MergeStateStatus)`, and
  `isImmediatelyMergeable` is true for exactly those three states. So on a developer's
  computer the window is a merge of code no run tested, not only a refused auto-merge.
  In a cloud session, `gh pr merge` is refused GraphQL and `auto-merge.mjs` takes the
  session's route, `PUT …/ccr/auto_merge`; GitHub refuses to enable auto-merge on a clean
  pull request, which is the refusal the backlog item reports.
- GitHub's REST pull request read (`gh api repos/{owner}/{repo}/pulls/<n>`) carries
  `mergeable_state`, one of `clean`, `unstable`, `has_hooks`, `blocked`, `behind`,
  `dirty`, `draft` or `unknown` (`unknown` while GitHub is still computing it).
  `scripts/main-status.mjs` `seeThrough` already reads it from the same call.
- `scripts/auto-merge.mjs` exports `parseArgs` and `autoMerge(root, opts, { env })`,
  synchronous. A squash reads nothing before `gh pr merge`; `--rebase` reads the pull
  request in `refuseUnlessProse(root, number, gh)` for its base and head. The only other
  caller is `scripts/paperwork.mjs` line 449,
  `autoMerge(ctx.root, { number, rebase: true }, { env: ctx.env })`, used synchronously;
  keep `autoMerge` synchronous so that call needs no change.
- `guards/auto-merge.test.js` runs the CLI against a stub `gh` first on `PATH`. A squash
  case without `pull.json` would make the stub's `cat` fail and print nothing, so every
  squash case needs a pull request to read once the squash reads one.
- `framework/workflow.md`, *The merge token*, bullet **A pull request opened before its
  work is ready is a draft, and takes the token when it is marked ready.**, ends with the
  sequence `push with --force-with-lease, mark it ready, set it to merge itself, and run
  main-status.mjs --pull-request <N>.` followed by `The run that marking it ready starts
  is the one that merges it, and it skips the stages that already passed on that code, as
  a push's run does.` The sibling backlog item `ready-right-after-a-push-is-not-lost`
  will also edit this bullet; the overlap check orders the two plans.

**Decided by the specifying session:**

1. **The script waits; the workflow only explains.** Of the two ways the backlog item
   allows, `auto-merge.mjs` waits before it sets anything, rather than the workflow
   telling a session to set auto-merge only once the ready run has started. A sentence
   reaches only the session that reads it, and `gh pr merge --auto` on a clean pull
   request merges it at once; the script is where every route to auto-merge passes.
2. **What it waits on.** It reads the pull request once before setting anything, for a
   squash and a rebase alike. While `mergeable_state` is `clean`, `unstable`,
   `has_hooks` or `unknown`, it waits and reads again. Any other value, or none, goes
   ahead at once, as today: `blocked` is the ready run's required check pending, `behind`
   and `dirty` are `main-status.mjs`'s to handle, and `draft` is refused by `gh` with its
   own answer.
3. **The bound:** 3 minutes, reading every 10 seconds. Before its first wait it writes
   one line to stderr:
   `auto-merge: pull request #<n> reads <state> on <short head>, which a draft's skipped check also gives; waiting up to 3 minutes for its run to make the required check pending`.
   `<short head>` is the first 7 characters of `head.sha`.
4. **When the wait runs out**, it sets nothing, exits 1 and prints, as its one line:
   `Pull request #<n>: not set to merge itself — it still reads <state> on <short head> after 3 minutes, so no run has made its required check pending since it was marked ready, and GitHub would merge it at once or refuse auto-merge. If a run on <short head> has passed since it was marked ready, merge it by hand; otherwise convert it to a draft, mark it ready again, and run this again.`
   (`<state>` is the last state read.)
5. **A read that fails** sets nothing, exits 1, with the rebase route's existing messages
   (`gh could not read the pull request: …`, and the others in `refuseUnlessProse`), for
   a squash too. The rebase route reuses the same read for its prose check: one read, not
   two.
6. **No command-line option.** The bound and interval are options of `autoMerge`'s third
   argument, `{ env, waitMs = 180000, intervalMs = 10000, say }`, `say` defaulting to
   writing its argument and a newline to stderr; tests pass small values and their own
   `say`. The message in decisions 3 and 4 says "3 minutes" from `waitMs / 60000`, so a
   test with a small bound sees its own figure: write the minutes as
   `${waitMs / 60000} minutes` unless that is 1, then `1 minute`. A test with
   `waitMs: 300` therefore reads `after 0.005 minutes`; that is fine.
7. **The sleep is synchronous**: `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, intervalMs)`.
8. **The decision note** amends FW-103's *Consequences* in place, with a closing
   paragraph, rather than a new FW number (parallel plans race for the next number).

## Delivers

`readied-draft-waits-for-its-run`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-readied -b plan/readied-draft-waits-for-its-run origin/main` |

## Global Constraints

- **Edit the source** only: the files in *File Structure*. Touch nothing under
  `.claude/`, `.cursor/`, `.tropis/` or `.github/`, nor `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** The existing
  test file this plan edits is marked below; keep to the mark.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the backlog item sets them)

1. The workflow says, where it describes marking a draft ready, that the pull request
   reads clean until its ready run starts, and not to merge it by hand then.
2. Either auto-merge.mjs waits, bounded and saying so, until the head commit's required
   check is pending again before enabling auto-merge, or the workflow's ready sequence
   sets auto-merge only once the ready run has started; the item decides which.
   (Decided: the script waits, decision 1.)
3. A test covers the refusal on a clean pull request and the enable once pending.
4. FW-103's consequences name this window.

## The change

### `scripts/auto-merge.mjs`

- Header comment: one paragraph after the cloud-route paragraph saying that before
  setting anything it reads the pull request and waits, up to 3 minutes, while it reads
  `clean`, `unstable`, `has_hooks` or `unknown`: a draft's required check is skipped,
  GitHub counts a skipped check as passing, so a pull request just marked ready reads
  clean until its run starts, and `gh pr merge --auto` merges a clean pull request at
  once (`cli/cli`, `isImmediatelyMergeable`) where the cloud route is refused. Name
  FW-103.
- Split `refuseUnlessProse` into a read, `readPull(number, gh)` returning
  `{ pull }` or `{ error }` (the existing ENOENT, run error, non-zero and non-JSON
  messages), and `refuseUnlessProse(root, pull)` doing the rest unchanged.
- In `autoMerge`, after the origin check: read; on error `notSet(error)`. Then the wait
  of decisions 2–4, re-reading with `readPull` (a failed re-read is `notSet` with its
  error). Then, for `rebase`, `refuseUnlessProse(root, pull)` on the last read. Then
  everything as today.
- Signature: `autoMerge(root, opts, { env = process.env, waitMs = 180000, intervalMs = 10000, say = (line) => process.stderr.write(`${line}\n`) } = {})`.

### `guards/auto-merge.test.js` — **changes**: stops holding: a squash calls `gh` once, only `pr merge` (case `sets it with gh pr merge, the subject and the body, and calls nothing else`), and `does not read the pull request for a squash`; allowed by: criterion 2 (decision 5: every route reads the pull request first). The cloud-route and other-refusal cases filter `api` calls and now must leave the read out — an adaptation, no expectation moves

- The stub: a pull request read is counted in `$STUB_DIR/pull-reads` (one line appended
  per read); the n-th read prints `pull.<n>.json` when that file exists, else
  `pull.json`. Update the comment above the stub.
- `pullIs(head, base = baseSha, state)` writes `mergeable_state: state` when `state` is
  given. `beforeEach` ends with `pullIs(codeSha, baseSha, 'blocked')`, so every squash
  case has a pull request to read that goes ahead at once.
- Case `sets it with gh pr merge, …, and calls nothing else` becomes `reads the pull
  request once, then sets it with gh pr merge, the subject and the body`: `calls()` is
  the read (`['api', 'repos/{owner}/{repo}/pulls/17']`) then the merge.
- `does not read the pull request for a squash` becomes `reads the pull request once for
  a squash that reads blocked`: `reads()` has length 1.
- The cloud-route case's `routed` and the other-refusal case's filter keep only calls
  whose fourth element ends in `/ccr/auto_merge` (as `routes()` does in the rebase
  describe); move `routes` and `reads` to the outer describe so both describes use them.
- New describe `a pull request that reads clean waits for its run`, each case with
  `// covers unit: readied-draft-waits-for-its-run#2, readied-draft-waits-for-its-run#3`,
  calling `autoMerge(repo, opts, { env, waitMs: 300, intervalMs: 20, say })` imported
  from the script, with `say` pushing into an array:
  - `it.each(['clean', 'unstable', 'has_hooks'])` refuses one that still reads `%s`
    when the wait runs out: `exit` 1, `line` exactly decision 4's text with
    `after 0.005 minutes` and `codeSha.slice(0, 7)`, no `pr merge` call, no route call,
    `reads()` length at least 2, and `said` exactly one line, decision 3's text with
    `up to 0.005 minutes`.
  - sets it once the pull request reads `blocked`: `pull.json` clean, `pull.3.json`
    blocked; `exit` 0, `reads()` length 3, one `pr merge` call.
  - reads again while the state is `unknown`: `pull.json` unknown, `pull.2.json`
    blocked; `exit` 0, `reads()` length 2.
  - goes ahead at once on `blocked`: `said` is empty, `reads()` length 1.
  - waits on the cloud route too: GraphQL refusal in `merge-answer`, `pull.json` clean,
    `pull.2.json` blocked; `exit` 0, one route call.
  - waits before a rebase too: `pullIs(proseSha, baseSha, 'clean')`, `pull.2.json` the
    same prose pull request reading `blocked`; `exit` 0, `merges()` is
    `[['pr', 'merge', '17', '--auto', '--rebase']]`.
  - a failed re-read sets nothing: `pull.json` clean, then create `pull-fails` from a
    `say` callback on its first call; `exit` 1, line contains
    `gh could not read the pull request`.

  (If writing `pull.<n>.json` with a different head or base is easier through `pullIs`,
  add an optional fourth parameter naming the file.)

### `framework/workflow.md`

In *The merge token*, the bullet **A pull request opened before its work is ready is a
draft, …**, after the sentence ending `and run main-status.mjs --pull-request <N>.`
(before `The run that marking it ready starts is the one that merges it`), insert:

> Until that run starts, the pull request reads clean, because GitHub counts the draft's
> skipped required check as passing: do not merge it by hand then, since nothing has
> tested its code. `auto-merge.mjs` waits up to 3 minutes for the run to make the check
> pending before setting anything, and says so; `gh pr merge --auto` alone would merge a
> clean pull request at once.

Keep the existing wrapping width (about 89 columns).

### `framework/DECISIONS.md`

At the end of FW-103's **Consequences** paragraph (it ends `…so projects get it with no
step by hand.`), add a new paragraph:

> **Amended 2026-12-16 by `readied-draft-waits-for-its-run`:** between marking a draft
> ready and its run starting, the pull request reads clean, because GitHub counts the
> draft's skipped required check as passing. A hand merge then lands code no run tested;
> `gh pr merge --auto` merges a clean pull request at once rather than enabling
> auto-merge, and the cloud session's route is refused. `auto-merge.mjs` therefore reads
> the pull request first and waits, up to 3 minutes, while it reads `clean`, `unstable`,
> `has_hooks` or `unknown`, and refuses with what to do when the wait runs out; the
> workflow says not to merge by hand in that window. Rejected: only telling a session in
> the workflow to set auto-merge once the run has started, which reaches only a session
> that reads it.

### `templates/README.md`

In the `auto-merge.mjs` paragraph, after `It prints one line and exits non-zero, saying
why, when the pull request was not set.`, add: `Before setting anything it waits up to
3 minutes while the pull request reads clean, as one just marked ready does until its
run starts, and says so.`

### `RELEASES.md`

Under `## [Unreleased]`, replace `_Nothing yet._` (if another plan already replaced it,
add to what is there) with:

```
### What you can now do

- Mark a draft ready and set it to merge itself straight away: `auto-merge.mjs` waits
  for the ready run to make the required check pending, instead of merging a pull
  request no run has tested or being refused.
```

## Traps

- **The self-check runs committed `HEAD` only:** commit before every `--guard` run.
- **`paperwork.mjs` calls `autoMerge` synchronously** and its guard stubs `gh`: run
  `--guard paperwork` too, and if its stub's pull request has a `mergeable_state` that
  waits, say so rather than changing that guard's expectations.
- **Do not make `autoMerge` async.**
- **`Atomics.wait` on the main thread** works in Node; it does not work in a browser.
  Nothing here runs in one.
- A test that times out because the wait never ends means the state list or the read
  count is wrong, not that the bound needs raising.

## File Structure

| File | Change |
|---|---|
| `scripts/auto-merge.mjs` | the read, the bounded wait, the refusal |
| `guards/auto-merge.test.js` | **changes** — stops holding: a squash calls only `pr merge`, and reads no pull request; allowed by: criterion 2. Plus the describe `a pull request that reads clean waits for its run` |
| `framework/workflow.md` | the ready-window sentences |
| `framework/DECISIONS.md` | FW-103's amendment |
| `templates/README.md` | one sentence |
| `RELEASES.md` | the Unreleased bullet |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when `covers` lines land |
| `docs/superpowers/plans/2026-12-16-readied-draft-waits-for-its-run.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

Doc closeout, decided by the specifying session: the decision amendment, the workflow
sentence, the operator-guide sentence and the release note are the closeout. The workflow
is a framework document, so the specifying session runs the fresh-agent check at review
and records it in the squash body.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — Tests first

Change `guards/auto-merge.test.js` as above. Commit.
`bash scripts/check-blueprint.sh --guard auto-merge`: red on the changed and new cases;
paste the `Tests:` line.

### Task 2 — The script

Change `scripts/auto-merge.mjs`. Commit. `--guard auto-merge` green, `--guard paperwork`
green; paste both `Tests:` lines.

### Task 3 — The words

`framework/workflow.md`, `framework/DECISIONS.md`, `templates/README.md`, `RELEASES.md`.
Commit. `--guard framework-integrity` and `--guard operator-page-closeout` (if a guard of
that name exists; else say so); paste.

### Task 4 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` in the background (it takes
   about 8 minutes; paste the last line), `git diff --stat origin/main...HEAD` (paste;
   every file in *File Structure*).
2. `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-16-readied-draft-waits-for-its-run.md`
   (the source copy; `.tropis/scripts/replay-tests.mjs` if the source one refuses to
   run): the old `guards/auto-merge.test.js` must fail on the new code. Paste its
   `` replay `guards/auto-merge.test.js`: fails `` line and summary.
3. Append `## Handover report` with the six sections: Task completion; Verification
   results, each command, its output, and the tool, version, operating system and
   architecture, never the computer's name; Scope, with the worktree path; Judgment
   calls; What the plan got wrong; Outstanding (the fresh-agent check, the review record
   and the move to `shipped` are the specifying session's). Commit and
   `git push -u origin plan/readied-draft-waits-for-its-run`. Do not open a pull
   request.

## Handover report

### Task completion

- Task 0: worktree `../tropis-readied` from `origin/main`, `npm --prefix .tropis ci`,
  clean tree. git 2.43.0, node v22.23.5, Linux x86_64.
- Task 1 (`46df3c2`): `guards/auto-merge.test.js` changed as the plan says; red on the
  changed and new cases.
- Task 2 (`9023af8`): `scripts/auto-merge.mjs` reads the pull request first
  (`readPull`), waits while it reads `clean`, `unstable`, `has_hooks` or `unknown`, and
  refuses with decision 4's line when the bound runs out; `refuseUnlessProse(root, pull)`
  takes the last read. `autoMerge` stays synchronous.
- Task 3 (`7d994d3`): workflow, FW-103 amendment, operator guide sentence, release note.
- Task 4: verification below, this report.

### Verification results

All in a Claude Code cloud session, Linux x86_64, git 2.43.0, node v22.23.5.

- `bash scripts/check-blueprint.sh --guard auto-merge` after Task 1:
  `Tests:       9 failed, 35 passed, 44 total`. The two wait cases that pass on the old
  code are `waits on the cloud route too` and `waits before a rebase too`: they assert
  only the eventual set, which the old code also reaches.
- `--guard auto-merge` after Task 2: `Tests:       44 passed, 44 total`.
- `--guard paperwork` after Task 2: `Tests:       19 passed, 19 total`. Its stub's pull
  request read carries no `mergeable_state`, so it goes ahead at once; nothing changed
  there.
- `--guard framework-integrity`: `Tests:       1 passed, 1 total`.
- `--guard operator-page-closeout`: `Tests:       5 passed, 5 total`.
- `bash scripts/check-blueprint.sh` (full, at `7d994d3`): `Self-check passed: every
  guard caught its defect, the clean baseline passed, and the framework repository's own
  guards passed.`, exit 0.
- `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-16-readied-draft-waits-for-its-run.md`:
  `` replay `guards/auto-merge.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``
  (old guard: `Tests:       7 failed, 28 passed, 35 total`; its squash cases have no
  `pull.json` to read).
- `git diff --stat origin/main...HEAD`: `RELEASES.md`, `docs/backlog-board/BOARD.md`,
  `framework/DECISIONS.md`, `framework/workflow.md`, `guards/auto-merge.test.js`,
  `scripts/auto-merge.mjs`, `templates/README.md` (7 files, plus this plan with this
  report), every one in *File Structure*.

### Scope

Worktree `../tropis-readied`, branch `plan/readied-draft-waits-for-its-run`. Nothing
under `.claude/`, `.cursor/`, `.tropis/` or `.github/`; no `feature-catalog.yaml` or
bands edit. `docs/backlog-board/BOARD.md` was regenerated by the commit hook when the
`covers` lines landed.

### Judgment calls

- The four success cases that wait (`sets it once the pull request reads blocked`,
  `reads again while the state is unknown`, `waits on the cloud route too`, `waits
  before a rebase too`) pass `waitMs: 60000` rather than 300, so a slow container cannot
  run the bound out before the later read; a wait that never ends still fails, on Jest's
  5-second test timeout. The refusal cases and `goes ahead at once` use 300 as the plan
  says.
- `pullIs` takes the optional fourth parameter naming the file, as the plan allows.
- The stub counts a read before checking `pull-fails`, so a failed read is counted too.
- The failed re-read case also asserts no route call.
- Code written against this repository's own names; no outside source. The
  `isImmediatelyMergeable` fact is the plan's, cited in the header comment.

### What the plan got wrong

- The workflow bullet's sequence on `origin/main` reads `… re-run the merge criteria,
  push with --force-with-lease, mark it ready, set it to merge itself, and run
  main-status.mjs --pull-request <N>.`, not exactly as the plan quotes it; the insertion
  point (after `<N>`.`, before `The run that marking it ready starts`) was unambiguous.
- Two of the new cases (`waits on the cloud route too`, `waits before a rebase too`)
  do not fail on the old code, since they assert only the outcome; the read counts in
  the other cases are what tie the wait down.

### Outstanding

The fresh-agent check on the workflow change, the review record and the move to
`shipped` are the specifying session's.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22.23.5 on Linux x86_64, in a Claude Code
cloud session, on the executor's handover commit `1b57b43`:

- `bash scripts/check-blueprint.sh --guard auto-merge`: `Tests: 44 passed, 44 total`,
  `Guard auto-merge passed against a clean composed project.`
- Re-broken with a throwaway commit dropping `clean` from `WAITS_FOR_RUN`: `Tests: 3
  failed, 41 passed, 44 total`. Dropped.
- `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-16-readied-draft-waits-for-its-run.md`:
  `` replay `guards/auto-merge.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``,
  `Tests: 7 failed, 28 passed, 35 total`; the failures are the squash cases that expected
  no pull request read.
- The diff of `scripts/auto-merge.mjs` read against *The change*: one read before any
  route, the bounded wait on the four states, the rebase's prose check on that same read,
  `autoMerge` still synchronous, so `scripts/paperwork.mjs` needs no change.
- Fresh-agent check of the workflow change: an agent given only the repository (Claude
  Code subagent, Opus 5.5, Linux x86_64), told the output was a probe, was asked whether
  it may press GitHub's green merge button two seconds after marking a draft ready, and
  what to run next. It answered no, quoting the new sentence "do not merge it by hand
  then, since nothing has tested its code", and named `auto-merge.mjs` with its wait and
  its refusal. It also found that the ready sequence said only "set it to merge itself"
  while *On GitHub* named bare `gh pr merge --auto`.
- After the review fix and the move to `shipped`: the full self-check runs as the pull
  request's required check on the same commit.

### Found

Public exposure: the diff was read for private material; nothing found.

The probe's finding above was understood and mechanical, so the reviewer fixed it on the
branch (commit `docs(framework): name auto-merge.mjs where a readied draft is set to
merge itself`): the ready sequence names `auto-merge.mjs` on every route, and *On GitHub*
says `gh pr merge --auto` merges a clean pull request at once and points a pull request
just marked ready to `auto-merge.mjs`. It is within criterion 1. The executor's judgment
calls are accepted: a 60-second bound on the cases that end set, so a slow container
cannot end them early; the stub counting a failed read.

### Outstanding disposition

- The fresh-agent check, the review record and the move to `shipped`: done here.
- The workflow does not repeat what to do when `auto-merge.mjs` gives up; its line says
  it. Dropped: the line is printed where the agent reads it.

### Learnings routed

- `gh pr merge --auto` merges a clean, unstable or has-hooks pull request at once: routed
  into FW-103's amendment, the script's header and the workflow. Nothing further
  generalises.

### Merged because

Each criterion holds and is tested, the new guard cases go red when the wait is broken,
and the old guard fails on the new code where the plan said it would.

### Tests changed

- `guards/auto-merge.test.js` — **changes**: a squash no longer calls only `pr merge` and
  no longer reads no pull request; it reads the pull request first, allowed by criterion
  2 (decision 5). My replay printed
  `` replay `guards/auto-merge.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``,
  failing on those squash cases, the expectation the row named. The cloud-route and
  other-refusal cases' filter now leaves the read out, an adaptation that moves no
  expectation.
