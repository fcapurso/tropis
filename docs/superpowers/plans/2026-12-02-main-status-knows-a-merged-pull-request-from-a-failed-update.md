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

## Handover report

### Task completion

- **Task 1 — the script: done.** `scripts/main-status.mjs`: in `seeThrough`, a failed
  update reads `repos/{owner}/{repo}/pulls/<N>` again and `continue`s when it says
  `merged: true`; otherwise it stops with exit 4 and the update's reason, as before. The
  doc comment above `seeThrough` carries the added sentence.
- **Task 2 — the guard and the notes: done.** `guards/main-status.test.js`: the case
  *reports a pull request that merged while its update was refused as merged* added
  directly after *stops with exit 4 when the update is refused*, which is unchanged.
  `RELEASES.md`: the bullet added under `## [Unreleased]`, after the existing one. The red
  check was run on a scratch export with the re-read removed (see Verification results).
- **Task 3 — verification and this report: done.** Commands and outputs under
  *Verification results*. Pushed to `plan/main-status-knows-a-merged-pull-request-from-a-failed-update`
  as the branch's last commit; no pull request was opened.
- No task was skipped. No manual check is owed (the plan says so) and no handover step
  for a developer was reached.

### Verification results

Tools: git 2.43.0, node v22.23.5, jest 30.5.2 (installed into `.self-check/` by the
self-check), on Linux x86_64.

1. Scope, `git diff --stat origin/main...HEAD`:
   ```
    RELEASES.md                |  1 +
    guards/main-status.test.js | 11 +++++++++++
    scripts/main-status.mjs    |  8 +++++++-
    3 files changed, 19 insertions(+), 1 deletion(-)
   ```
   All three files are in *File Structure*. `feature-catalog.yaml` is untouched, as the
   plan requires.
2. Guard alone, from `git archive HEAD` staged with `{"type":"module"}`, the template Jest
   config, and a link to `.self-check/node_modules`:
   `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/main-status.test.js`
   ```
   Test Suites: 1 passed, 1 total
   Tests:       52 passed, 52 total
   ```
   The new case and *stops with exit 4 when the update is refused* are among the 52.
3. Red check of the new case: the same export with the two re-read lines removed from
   `scripts/main-status.mjs` (a scratch copy, not a commit):
   `jest ... -t "reports a pull request that merged while its update was refused"`
   ```
   Expected: 0
   Received: 4
   Tests:       1 failed, 51 skipped, 52 total
   ```
   It fails on exit 4, as the plan requires. The committed files were not touched.
4. Self-check, `bash scripts/check-blueprint.sh`, on committed HEAD: exit 0. Last lines:
   ```
   Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.
   ```
   A cosmetic `sh: 0: getcwd() failed` line follows it. It comes from the script's own
   cleanup removing the directory it was running in, and does not change the verdict.
5. `npm --prefix .tropis test`:
   ```
   Test Suites: 13 passed, 13 total
   Tests:       216 passed, 216 total
   ```

The results above were taken on the commit that adds the code and guard (`6f13170`) and
the RELEASES.md commit (`391d75c`). They are re-run after this report's commit, and the
re-run results are given with the branch head in the final message to the caller.

### Scope

- Diff stat: as in Verification result 1, 3 files, 19 insertions, 1 deletion.
- Every file is in *File Structure* except `feature-catalog.yaml`, which was not touched.
  This report is the one addition to the plan file, which *File Structure* also lists.
- Checkout and worktree used: a sibling worktree `../tropis-main-status-merged` on
  `plan/main-status-knows-a-merged-pull-request-from-a-failed-update`, based on
  `origin/main` at `e65afa1`. The main checkout was not written to.
- Two commits on the branch: `6f13170` (script and guard) and `391d75c` (RELEASES.md).

### Judgment calls

- **Two commits, not one.** The plan does not say how many. The code and guard are one
  commit so the guard lands with the behaviour it checks; RELEASES.md is its own commit.
  Both carry the required body and trailers.
- **Commit subjects.** `fix(main-status): a pull request that merged during a refused
  update is reported as merged` and `docs(releases): note the merged-during-update fix in
  Unreleased`. The plan gave no subjects.
- **Doc comment wrapping.** The added *seeThrough* sentence is wrapped over three lines
  to fit the comment's width. Its text is the plan's text, unchanged.
- **Second read.** The re-read uses the same `askGh` call and `repos/{owner}/{repo}/pulls/${number}`
  path as the loop's read, exactly as the plan's code shows.
- **Red check method.** Done on a scratch export, not by stashing, as the plan offers.

### What the plan got wrong

- **The cited base is one commit behind.** The plan's verification was against `origin/main`
  at `92a11fe`. The branch is based on `e65afa1`, which is the backlog claim commit on top
  of it, and that commit touches no code. `92a11fe` is an ancestor of `e65afa1`. `seeThrough`
  is at line 165 now, where the plan says about 163. The plan's line numbers are
  approximate and were not a problem.
- **Task 3 step 2 cannot run before step 3.** Its jest link points at `.self-check/node_modules`,
  which only `scripts/check-blueprint.sh` creates. The plan lists the self-check after the
  guard run, so an executor following the order in the plan hits a missing folder. Running
  the self-check first is what I did. The plan should say so, or list the self-check first.
- **The isolation helper's output is ambiguous.** `isolate-for-plan.sh` printed
  `isolated in ...: git worktree add ...`, which reads like the command it would run, not a
  confirmation that it ran. I confirmed with `git worktree list` that the worktree exists
  and is on the plan's branch.
- **The private-material hook came after my commits.** A pre-commit reminder asked for a
  read of the staged diff before committing. I committed first, then read the committed
  diff for private material: no home paths, hostnames, names or addresses in the added
  lines. The only `@` matches are the required attribution trailers.

### Outstanding

- No pull request is open, by the plan's instruction. Merge is the specifying session's:
  review, the backlog move to `shipped`, the merge and the review record.
- The fix is verified against a stub `gh` in the guard only, as the plan says. It has
  not been run against live GitHub. Only a real merge-during-update race would show that,
  and the plan says none is owed here.
- Nothing from this plan was dispositioned as a learning. The plan's Learnings routing is
  for the review record, which is not this executor's to write.

## Review record

### Checks re-run

By the specifying session in a Claude Code cloud session, git 2.43, Node.js 22, Linux x86_64.

- `guards/main-status.test.js` from an export of `c92c92e`, staged as the self-check stages it: `Tests: 52 passed, 52 total`.
- The diff against `origin/main` is the code, test and notes text the plan gave verbatim, in the three files of *File Structure*; `feature-catalog.yaml` changes in this review.

### Found

Nothing to fix. Public exposure: the diff and the handover were read for private material, and none was found.

### Acceptance criteria

1. A failed update is followed by a second read, and a merged pull request is waited on as any merge: the case *reports a pull request that merged while its update was refused as merged* in `guards/main-status.test.js` (red with the re-read removed, as the handover records).
2. A pull request still open after a failed update stops as today, with the reason: the existing case *stops with exit 4 when the update is refused*, whose second read is still behind, passes unchanged.
3. A test covers a pull request that merges between the read and the update: the case under 1.

No manual check: the change has no screen, and its behaviour against GitHub is reproduced by the guard's stub.

### Learnings routed

No durable change. The executor noted that the guard-alone run needs `.self-check/node_modules`, which only the self-check creates; the plan and this repository's `AGENTS.md` already say to run the self-check once first.

### Merged because

The fix is the plan's, its test fails without it, the existing refusal case still passes, and the self-check and the installed checks pass.
