# Waiting on a pull request reports one that merged as merged — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** when `main-status.mjs --pull-request <N>` asks GitHub to bring a branch up to
date and the request fails, it reads the pull request again; when it has merged
meanwhile, it waits for the main branch as after any merge, and only when it has not does
it stop with exit 4 as today.

**Backlog item:** `main-status-knows-a-merged-pull-request-from-a-failed-update` in
`feature-catalog.yaml` (type bug). There is no design document; the decisions below are
the design.

**One plan:** what becomes true is one sentence — a pull request that merges while the
wait is asking for its branch to be updated is reported as merged, not as not merged.

**Model tier: Small.** The code change and the test are given verbatim below.

**Merge authority: parent review.** The specifying session reviews, opens the pull
request, moves the backlog item to `shipped` and merges. Stop after Task 3; do not open a
pull request, write a review record, edit `feature-catalog.yaml` or merge.

**No fresh-agent check is owed:** nothing under `framework/`, `rules/` or `commands/`
changes. **No manual check is owed:** the change has no screen; it is a script whose
behaviour against GitHub is reproduced by the stub `gh` in its guard.

**What the specifying session verified on 2026-12-02, against `origin/main` at `92a11fe`
(git 2.43, node v22, Linux x86_64):**

- **The cause.** `seeThrough` in `scripts/main-status.mjs` (~line 163) reads the pull
  request, and when `mergeable_state` is `behind` and it is not set to merge by rebase,
  calls `gh api -X PUT repos/{owner}/{repo}/pulls/<N>/update-branch -f expected_head_sha=<head>`.
  On any error it returns at once:
  `stopped(\`it is behind ${base} and could not be brought up to date: ${reason}.\`)`,
  exit 4. When the host merged the pull request between the read and the update and the
  repository deleted the head branch, that update fails although the pull request merged,
  and the session is told it did not merge.
- **The merged path.** At the top of the loop, `pull.merged === true` leads to
  `waitForRun` on `pull.merge_commit_sha` and returns
  `Pull request #<N> merged as <short>. <run line>`. Re-entering the loop therefore
  handles a merged pull request exactly as any merge.
- **The guard.** `guards/main-status.test.js`, `describe('--pull-request')` (~line 251).
  Its stub `gh` answers `pulls/<n>` with `pull-<k>.json` on its k-th call when that file
  exists and `pull.json` otherwise; the helper `pulls(a, b, c)` writes `pull-1.json`,
  `pull-2.json` and, for the last, `pull.json`. The file `update-fails` makes every
  update-branch call fail with `gh: merge conflict between base and head (HTTP 422)`.
  The existing case *stops with exit 4 when the update is refused* (~line 353) writes one
  pull request that stays behind; with this change its second read is still behind, so it
  must still pass unchanged — that is the second acceptance criterion.
  Its reads are: the first (behind), the re-read after the failed update (merged), and
  the loop's next read (merged), which waits on the main branch: three in all.
- `RELEASES.md` has `## [Unreleased]` with one bullet under it.

**Decided by the specifying session:**

- **Re-read once, and on a merge go round the loop.** On an update error, ask
  `repos/{owner}/{repo}/pulls/<N>` again. When that answer says `merged: true`, `continue`
  the loop, whose next read reports the merge and waits for the main branch. In every
  other case — still open, closed without merging, or the re-read itself failing — stop
  with the same line as today, naming the update's reason. A failed re-read is not
  reported as "could not tell": the update's error is the thing the session can act on.
- **The guard runs the race as it happens**: a first read that is behind, an update that
  fails, a second read that has merged.

---

## Delivers

main-status-knows-a-merged-pull-request-from-a-failed-update

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-main-status-merged -b plan/main-status-knows-a-merged-pull-request-from-a-failed-update origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test**, and change no
  existing assertion.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `scripts/main-status.mjs` | re-read the pull request after a failed update; the doc comment of `seeThrough` |
| `guards/main-status.test.js` | one case: a pull request that merges between the read and the update |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/superpowers/plans/2026-12-02-main-status-knows-a-merged-pull-request-from-a-failed-update.md` | this plan; the handover report |

## Task 1 — the script

In `scripts/main-status.mjs`, in `seeThrough`, replace

```js
      if (update.error) {
        const reason = update.error.replace(/^gh failed: /, '').replace(/^gh: /, '');
        return stopped(`it is behind ${base} and could not be brought up to date: ${reason}.`);
      }
```

with

```js
      if (update.error) {
        // The host may have merged it between the read and the update, and deleted its
        // branch, which fails the update: read it again before saying it did not merge.
        const again = askGh(root, ['api', `repos/{owner}/{repo}/pulls/${number}`], options);
        if (again.value?.merged === true) continue;
        const reason = update.error.replace(/^gh failed: /, '').replace(/^gh: /, '');
        return stopped(`it is behind ${base} and could not be brought up to date: ${reason}.`);
      }
```

In the doc comment above `seeThrough`, after the sentence ending "so a rebase-merge pull
request that is behind stops with exit 4.", add the sentence: "An update that fails
stops with exit 4 too, unless a second read finds the pull request merged, which is then
waited on as any merge."

## Task 2 — the guard and the notes

1. In `guards/main-status.test.js`, directly after the case
   *stops with exit 4 when the update is refused*, add:

   ```js
       it('reports a pull request that merged while its update was refused as merged', () => {
         pulls(pull({ mergeable_state: 'behind' }), MERGED);
         writeFileSync(join(dir, 'update-fails'), '');
         const r = cli('--pull-request', '7', ...settles);
         expect(r.status).toBe(0);
         expect(r.stdout).toBe(GREEN);
         expect(updates()).toHaveLength(1);
         expect(lines('api repos/{owner}/{repo}/pulls/7')
           .filter((l) => !l.includes('update-branch'))).toHaveLength(3);
       });
   ```

   Then check it goes red with Task 1 reverted (in a scratch copy, or by stashing only
   that hunk's effect by hand — never `git stash`): it must fail on exit 4. Restore.
2. In `RELEASES.md`, under `## [Unreleased]`, after the existing bullet, add:

   ```
   - Waiting on a pull request no longer reports one as not merged when the host merged it while the wait was bringing its branch up to date: a failed update is followed by a second look, and a merged pull request is waited on as any merge.
   ```

## Task 3 — verification, then the handover report

1. `git diff --stat origin/main...HEAD` lists only the files in *File Structure*, less
   `feature-catalog.yaml`.
2. Run `guards/main-status.test.js` from an export of `HEAD`, staged as
   `scripts/check-blueprint.sh` stages it (this repository's `AGENTS.md`, *To run one
   source guard alone*): commit, `git archive HEAD | tar -x -C <tmp>`, write
   `{"type":"module"}` to `<tmp>/package.json`, copy `templates/framework-jest.config.js`
   to `<tmp>/jest.config.js`, link a `node_modules` holding Jest (the one
   `scripts/check-blueprint.sh` installs into `.self-check/`, after running it once), and
   run `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/main-status.test.js`.
   Every case passes, the existing *stops with exit 4 when the update is refused*
   included.
3. `bash scripts/check-blueprint.sh` passes, on committed content.
4. `npm --prefix .tropis test` passes.
5. Append to this plan a `## Handover report` with the subsections `### Task completion`,
   `### Verification results`, `### Scope`, `### Judgment calls`,
   `### What the plan got wrong` and `### Outstanding`, filled in; commit it, and push
   the branch. Stop. (The heading is not in the plan until then: the backlog guard reads
   a plan carrying it as executed.)

## Traps

- **`continue` re-enters the loop without waiting the interval**, on purpose: the next
  read is of a merged pull request and returns. It cannot spin: a pull request that is
  not merged on the re-read stops.
- **Assert the fake by name** (`.claude/rules/tests.md`): count the pull-request reads by
  filtering the log, never by total call count. The update-branch call also contains
  `pulls/7`, which is why the filter excludes it.
