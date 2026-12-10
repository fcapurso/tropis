# A raced take of the merge token waits its turn instead of failing — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** when two sessions write the merge token at the same moment and the remote
refuses the loser's ref update as `cannot lock ref '<ref>': is at <sha> but expected
<sha>`, `merge-token.mjs` counts that as a lost lease, exactly as it counts `stale info`,
`already exists` and `fetch first`: the take reads the token again and waits its turn,
and a release reads it again, instead of exiting 2 as though the token could not be
reached.

**Backlog item:** `merge-token-reads-a-raced-lease-as-lost` in `feature-catalog.yaml`
(type bug). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a session that loses a simultaneous
write of the merge token reads it again rather than stopping with an error.

**Model tier: Small.** The code change is one regular expression, given verbatim; the
test's server hook and its expected lines are given verbatim too.

**Merge authority: self-merge on the criteria below**, by the specifying session after
its review. The executor stops after Task 4: no pull request, no edit of
`feature-catalog.yaml`, no merge.

**No manual check is owed:** nothing has a screen; the guard drives the script against a
real bare repository.

## Why

`pushMarker` in `scripts/merge-token.mjs` pushes with `--force-with-lease` on the commit
it read. Two pushes that both pass the client-side lease check can still race on the
remote's ref update: the remote then refuses the second with

```
remote: error: cannot lock ref 'refs/heads/tok': is at 5fbbec5c… but expected 7e31066c…
!	0ff6cf25…:refs/heads/tok	[remote rejected] (failed to update ref)
```

and `git push` exits 1. `pushMarker` matches only `/stale info|already exists|fetch
first/`, so this is returned as `{ error }`, and `take` exits 2 with `Merge token: could
not take — …`, which the workflow tells a session to report and go on without the token.
`scripts/stage-lock.mjs` (`pushLock`, around line 150) already reads the same refusal as
lost, with the pattern `/stale info|already exists|fetch first|is at [0-9a-f]+ but
expected/i` and a comment saying why.

## What the specifying session verified on 2026-12-10, against `origin/main` at `7864f18`

- `scripts/merge-token.mjs`, `pushMarker` (around line 207), is the only push in the
  file; `tryTake`, `joinLine` (via `queue` in `take`) and `tryRelease` all call it and
  already handle `'lost'` (take reads again; release reads again and reports).
- With git 2.43.0 on Linux x86_64, a bare repository whose `pre-receive` hook runs
  `env -u GIT_QUARANTINE_PATH git update-ref <ref> <other commit>` makes the very next
  lease push fail with exactly the lines quoted above, exit 1. The `env -u` is needed:
  git refuses ref updates from inside the push's quarantine. The hook can delete itself
  (`rm -f "$0"`) so only the first push races.
- `guards/merge-token.test.js` has `makeOrigin()` (returns `{ bare, … }`), `makeClone`,
  `run(clone, args)`, `marker(bare)` (the token commit's message), `dropMarker`, and a
  `with no time limit` block that builds marker commits in the bare repository with
  `git commit-tree` and `markerMessage` under `GIT_IDENTITY` (around line 327). The
  simultaneous-takes test (around line 157) installs a `pre-receive` hook the same way.
- `take --once` exits 5 with a line starting `Still waiting:` while another holds the
  token; exit 2 means it could not reach the token.

## Decided by the specifying session

- **Match the stage lock's pattern exactly**, `is at [0-9a-f]+ but expected`, so the two
  scripts read the same refusal the same way. No other output counts as lost.
- **No document changes.** The workflow already says a lost take reads again; only the
  script was wrong about which refusal is a loss.

---

## Delivers

merge-token-reads-a-raced-lease-as-lost

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-raced-lease -b plan/merge-token-reads-a-raced-lease-as-lost origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan:** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as in the backlog item)

1. A take whose lease push the remote refuses as `is at <sha> but expected <sha>` reads
   the token again and waits its turn, never exiting 2.
2. A test reproduces the refusal against a real repository.

Tag the new test with `// covers integration: merge-token-reads-a-raced-lease-as-lost#1`
and `// covers integration: merge-token-reads-a-raced-lease-as-lost#2` (two lines above
the `it`). The catalog guard refuses a criterion number past 2.

## File Structure

| Path | Change |
|---|---|
| `scripts/merge-token.mjs` | Modify: `pushMarker` counts the raced ref update as lost |
| `guards/merge-token.test.js` | Modify: one new case (no existing test edited) |
| `RELEASES.md` | Modify: one line under Unreleased, *Smaller corrections* |

## Task 1 — the script

In `scripts/merge-token.mjs`, `pushMarker`, replace

```js
  if (/stale info|already exists|fetch first/i.test(`${pushed.stdout}${pushed.stderr}`)) return 'lost';
```

with

```js
  // Two pushes that both pass the lease check can still race on the remote's ref update,
  // and the loser is told the ref `is at <sha> but expected <sha>`: a lost lease too.
  if (/stale info|already exists|fetch first|is at [0-9a-f]+ but expected/i.test(`${pushed.stdout}${pushed.stderr}`)) return 'lost';
```

and extend the JSDoc's `'lost' when another session moved the branch first` to
`'lost' when another session moved the branch first, before or during the push`.

## Task 2 — the test

In `guards/merge-token.test.js`, inside `describe('against a local origin')` (after the
simultaneous-takes test), add a case named
`'reads a ref update the remote refused mid-race as a lost lease, and waits its turn'`:

1. `makeOrigin()`, `makeClone(origin, 'a')`. Run `take --holder a` then
   `release --holder a` so the token branch exists and is free.
2. In `origin.bare`, build a marker commit held by `other`
   (`markerMessage({ holder: 'other', kind: 'branch', taken: <now, ISO seconds>, waiting: [] })`,
   using the `commit-tree` helper pattern of the `with no time limit` block; read
   `markerMessage`'s signature in the script and match it).
3. Write `hooks/pre-receive` in `origin.bare`, mode 755:
   `#!/bin/sh\nrm -f "$0"\nenv -u GIT_QUARANTINE_PATH git update-ref refs/heads/tropis/merge-token <sha>\n`
   with the sha from step 2 (use `TOKEN_REF` if the test file imports it).
4. Run `take --holder b --once` from a second clone `b`. Expect status 5, stdout
   starting `Still waiting:`, stdout not containing `could not take`, and
   `marker(origin.bare)` containing `holder: other`.

## Task 3 — release notes

`RELEASES.md`, `## [Unreleased]`, `### Smaller corrections`: add after the last bullet

```
- **Two sessions taking the merge token at the same moment no longer stop one of them with an error.** When the remote refuses the slower write as `is at … but expected …`, the take reads the token again and waits its turn, as the stage lock already did.
```

## Task 4 — verification and handover

Commit first; then:

- `bash scripts/check-blueprint.sh --guard merge-token`
- Re-break once: revert Task 1's regex alone in a throwaway commit, run the guard,
  confirm the new case fails with exit 2, and drop the commit.
- `bash scripts/check-blueprint.sh` (the full self-check)
- `git diff --stat origin/main...HEAD` lists only the File Structure files, the plan,
  and possibly `docs/backlog-board/BOARD.md` (the commit hook regenerates it).

Append `## Handover report` to this plan: what was done per task, the commands run and
their result lines, the re-break, deviations, the source worked from, and Outstanding.
Commit and push the branch. Stop.

## Traps

- Without `env -u GIT_QUARANTINE_PATH` the hook's `update-ref` is refused and the push
  succeeds, so the test passes without the fix: the re-break is what proves it.
- The marker commit for `other` must exist in the bare repository before the push (build
  it there), since the hook runs in the bare repository.
- `--once` keeps the case fast; do not wait with a real interval.

## Handover report

**Tasks 1 to 3, done as specified:** `pushMarker` matches `is at [0-9a-f]+ but expected` as a lost lease (JSDoc extended); `RELEASES.md` has the line under Smaller corrections.

**Task 2, extended.** The plan's case, built as written, passes with the regex reverted, so it proves nothing. `take` already counts a push error and reads again, giving up only after three in a row, each one `--interval` (30 s) apart, so a raced take never exited 2 on the first refusal. Only the sleep differed. Two changes make the guard fail on the broken script:
- the raced-take case times the run and expects under 15 s (the broken script sleeps 30 s before it reads again);
- a second case drives `release` through the same hook: a release that is refused mid-race must read the token again and print `held by other, not a; left as it is.` with exit 1, where the broken script exits 2 at once.
Both cases carry the two `covers integration` tags.

**Commands and results** (git 2.43.0, Node v22.23.5, Linux x86_64, a cloud container):
- `bash scripts/check-blueprint.sh --guard merge-token`: `Tests: 52 passed, 52 total`, `Guard merge-token passed against a clean composed project.`
- Re-break (regex reverted in a throwaway commit, then dropped): `Tests: 2 failed, 50 passed, 52 total`; the take case `Expected: < 15000, Received: 30208`, the release case failed on its exit line.
- `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- `git diff --stat origin/main...HEAD`: RELEASES.md, guards/merge-token.test.js, scripts/merge-token.mjs, docs/backlog-board/BOARD.md (regenerated by the commit hook).

**Source worked from:** none; written against this repository's own names, with `scripts/stage-lock.mjs`'s pattern as the given reference.

**Outstanding:** the pull request, the `feature-catalog.yaml` edit and the merge, left to the specifying session. Acceptance criterion 1's wording ("never exiting 2") overstates the earlier behaviour for take; the fix removes the 30 s sleep and the error count, and makes release read again.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (git 2.43.0, Node v22.23.5, Linux x86_64).

- `bash scripts/check-blueprint.sh --guard merge-token` after the review's own commit: `Guard merge-token passed against a clean composed project.`
- Re-broken: a throwaway commit removing `|is at [0-9a-f]+ but expected` from the pattern, then the same guard: `Tests: 2 failed, 50 passed, 52 total`, `Guard merge-token FAILED against a clean composed project.` The commit was dropped.
- The handover's diagnosis, that a raced take did not exit 2 at once but slept one interval and counted an error: confirmed in `take`, which returns `failed` only after three push errors in a row and otherwise reads again after `intervalMs`; and `relinquish` returns `failed` on the first push error. The re-break's failures (30 s on the take, exit 2 on the release) match it.
- `git diff --stat origin/main...HEAD`: the plan's three files, the plan, the backlog, the bands file and the board.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; the tests use invented holders; nothing.

The plan's test could not fail: it claimed a raced take exited 2, which it did only after three races in a row. The executor timed the take and added a release case, which fail without the fix. The plan's criterion 1 still holds as written, since nothing in a raced take now counts toward an exit 2. Two mechanical fixes by the reviewer: the extended JSDoc line was rewrapped to the file's width, and the release note now says what the race cost (a 30-second wait for a take, an exit 2 for a release) rather than that a take exited 2.

### Outstanding disposition

- The pull request, the move to `shipped` and the merge: done here.
- Criterion 1's wording overstating the old take behaviour: dropped; the criterion holds after the fix, and the release note gives the accurate account.

### Learnings routed

The plan wrote its expected failure from the backlog item's account of the bug instead of reading how `take` handles a push error; `rules/planning.md` already asks a check to state what it prints against the repository as it is, before the work. No durable change.

### Merged because

The guard fails without the fix on both the take and the release paths and passes with it, the full self-check passed on the executor's commit, and the diff is the plan's plus bookkeeping.
