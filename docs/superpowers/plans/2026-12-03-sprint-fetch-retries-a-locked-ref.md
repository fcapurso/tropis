# A sprint command tries a fetch again when another holds the ref — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a sprint command whose fetch from origin git refuses with `cannot lock ref`,
because another sprint command in the same checkout holds or has just moved that ref,
tries the fetch again instead of stopping, so a launched run no longer records STOPPED
because the launch that started it was pushing the sprint record at the same moment.

**Backlog items:** `sprint-watch-test-passes-on-a-rerun` and
`team-member-watch-test-passes-on-a-rerun` in `feature-catalog.yaml` (both type bug, one
bundle).

**One plan:** what becomes true is one sentence — two sprint commands in one checkout no
longer make each other fail on a locked remote-tracking ref.

**Model tier: Small.** Every change is given verbatim below.

**Merge authority: parent review.** The specifying session reviews and merges. Stop
after Task 4; do not open a pull request, write a review record or merge.

**No fresh-agent check is owed:** nothing under `framework/`, `rules/`, `.claude/rules/`
or `.claude/framework/` changes.

**What the specifying session verified on 2026-12-03, against `origin/main` at `2b1181b`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/sprint.mjs` fetches from origin in exactly two places, both through the
  helper `git` (line 118, a `spawnSync`): `readBacklog` runs
  `git fetch --quiet origin`, and on failure only adds a note line and reads
  `origin/main` as last fetched; `readSprint` runs
  `git fetch --quiet origin +refs/heads/tropis/sprint:refs/remotes/origin/tropis/sprint`
  and on failure throws `Refusal('Sprint: could not fetch the sprint record — …')`.
- `launch` spawns the detached run (`sprint.mjs run <id>`) **before** it calls
  `updateSprint`, which fetches the sprint ref and pushes a new record; a push also
  updates the local `refs/remotes/origin/tropis/sprint`. The run starts with `wait`,
  which reads the backlog and the sprint, so both processes fetch and write that ref at
  the same time. `runMember` turns a `Refusal` from `wait` into a written result
  `STOPPED: Sprint: could not fetch the sprint record — …`, and the tool never starts.
- Reproduced in a scratch clone: with an empty file at
  `.git/refs/remotes/origin/tropis/sprint.lock` and the tracking ref behind origin,
  `sprint.mjs wait e1 --once` printed
  `Sprint: could not fetch the sprint record — error: cannot lock ref
  'refs/remotes/origin/tropis/sprint': Unable to create '…/sprint.lock': File exists.`
  and exited 1. Git itself waits only 100 ms for a ref lock (`core.filesRefLockTimeout`),
  and a ref that moved under a fetch fails with the same `cannot lock ref` prefix
  (`is at … but expected …`), which no lock timeout helps.
- That matches the first recorded failure: `guards/team-member-cli.test.js`, case
  *watch — reports an ended entry once, then says none is running*, printed STOPPED and
  `cannot lock ref refs/remotes/origin/tropis/sprint` in place of the PARKED line. The
  second, case *reports a run whose process died without a result*, kept no output; the
  same race makes its run write STOPPED before the fake tool starts, so the case's wait
  for the tool never ends. Its other known cause, a 20-second wait, was removed by
  `launch-grants-case-passes-on-rerun` (commit `416622a`).
- The second case's fixed `await sleep(500)` after `SIGKILL` is not a cause: `watch`
  keeps polling while `process.kill(pid, 0)` answers, which a zombie does until reaped.
  Measured in this container: a killed orphan stayed a zombie for 1457 ms, and `watch`
  would simply poll until then.
- `scripts/sprint.mjs` line 2 says no part of it is project-owned.
  `guards/team-member-cli.test.js` imports `spawnSync` but not `spawn` from
  `node:child_process`, and its helpers `simple`, `makeClone(world, name)`, `run`,
  `lines` and the timeout `T` are defined above every `describe`.

**Decided by the specifying session:**

1. **Try the fetch again on `cannot lock ref` only**, up to 40 attempts 250 ms apart
   (about 10 s). Another sprint command holds such a lock for milliseconds; a lock still
   there after 10 s is left by something else, such as a git that crashed, and is
   reported exactly as today. Any other fetch failure is returned at once, as today.
2. **Both fetches use it.** `readBacklog`'s failure is only a note, but that note is
   printed first and would still change the output the race touches.
3. **The pause blocks**, through `Atomics.wait`: both callers are synchronous, and the
   file already blocks in `spawnSync`.
4. **The case's 500 ms pause stays**: it causes nothing (above), and changing it would
   claim a cause nobody showed.
5. No decision record, rule or document change: the helper's comment is the closeout. A
   release-note line is the developer's at `/release`.

---

## Delivers

sprint-watch-test-passes-on-a-rerun
team-member-watch-test-passes-on-a-rerun

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-sprint-fetch -b plan/sprint-fetch-retries-a-locked-ref origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
  Name the worktree as `../tropis-sprint-fetch`, never by its absolute path.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the claim set them)

`sprint-watch-test-passes-on-a-rerun`:

1. A sprint command whose fetch from origin git refuses with "cannot lock ref", because
   another sprint command in the same checkout holds or has just moved that ref, tries
   the fetch again and goes on as if it had run alone.
2. A guard case runs a sprint command while the sprint branch's remote-tracking ref is
   locked, and fails when the fetch is not tried again.

`team-member-watch-test-passes-on-a-rerun`:

1. The run a launch starts no longer records STOPPED because the launch's own push of
   the sprint record locked the ref it was fetching, so the case "reports a run whose
   process died without a result" sees the tool start on every run.

## The change

### `scripts/sprint.mjs`

1. Directly after the line
   `const git = (root, env, args) => spawnSync('git', args, { cwd: root, env, encoding: 'utf8' });`
   add a blank line and:

```js
// Two sprint commands in one checkout — a launch and the run it starts, a watch and a
// run's wait — fetch the same remote-tracking refs, and git refuses the fetch that finds
// the other's lock on a ref, or the ref moved under it, with "cannot lock ref". The
// other holds it for milliseconds, so that fetch is tried again; a lock still there
// after FETCH_ATTEMPTS tries is reported as any other failure.
const LOCKED_REF = /cannot lock ref/;
const FETCH_ATTEMPTS = 40;
const FETCH_PAUSE_MS = 250;
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** `git fetch --quiet origin ...refspecs`, tried again while a ref is locked. */
function fetchOrigin(root, env, refspecs = []) {
  for (let attempt = 1; ; attempt += 1) {
    const fetched = git(root, env, ['fetch', '--quiet', 'origin', ...refspecs]);
    if (fetched.status === 0 || attempt === FETCH_ATTEMPTS || !LOCKED_REF.test(fetched.stderr)) {
      return fetched;
    }
    pause(FETCH_PAUSE_MS);
  }
}
```

2. In `readBacklog`, replace
   `  const fetched = git(root, env, ['fetch', '--quiet', 'origin']);`
   with
   `  const fetched = fetchOrigin(root, env);`
3. In `readSprint`, replace
   ``    const fetched = git(root, env, ['fetch', '--quiet', 'origin', `+${SPRINT_REF}:${tracking}`]);``
   with
   ``    const fetched = fetchOrigin(root, env, [`+${SPRINT_REF}:${tracking}`]);``

After the change, `grep -n "'fetch'" scripts/sprint.mjs` prints exactly one line, the
one inside `fetchOrigin`. If it prints another, a fetch was missed: route it through
`fetchOrigin` too and say so in the handover.

### `guards/team-member-cli.test.js`

1. Change the import line `import { spawnSync } from 'node:child_process';` to
   `import { spawn, spawnSync } from 'node:child_process';`
2. Directly before the line `describe('the documents', () => {` add:

```js
describe('two sprint commands at once', () => {
  it('† a fetch that finds the sprint ref locked is tried again', async () => {
    const world = simple();
    const clone = makeClone(world);
    const other = makeClone(world, 'other');
    expect(run(clone, ['start', 'e1', '--way', 'claude']).status).toBe(0);
    // The record moves on origin, so clone's next fetch must write its tracking ref.
    expect(run(other, ['mark', 'e1', 'parked', 'needs', 'a', 'decision']).status).toBe(0);
    // As another sprint command's fetch or push would, hold that ref's lock for a second.
    const lock = join(clone, '.git/refs/remotes/origin/tropis/sprint.lock');
    mkdirSync(dirname(lock), { recursive: true });
    writeFileSync(lock, '');
    const holder = spawn('sh', ['-c', 'sleep 1; rm -f "$0"', lock], { stdio: 'ignore' });

    const r = run(clone, ['status']);
    await new Promise((done) => {
      if (holder.exitCode !== null) done();
      else holder.once('exit', done);
    });
    expect(existsSync(lock)).toBe(false);
    expect(r.stdout).not.toContain('could not fetch');
    expect(r.status).toBe(0);
    expect(lines(r)).toContain('  e1 — parked: needs a decision');
  }, T);
});

```

## File Structure

| File | Change |
|---|---|
| `scripts/sprint.mjs` | `LOCKED_REF`, `FETCH_ATTEMPTS`, `FETCH_PAUSE_MS`, `pause`, `fetchOrigin`; its two fetches go through it |
| `guards/team-member-cli.test.js` | `spawn` imported; the case *two sprint commands at once* |
| `feature-catalog.yaml` | both items to `shipped`, with a comment mapping criteria to evidence (Task 3) |
| `docs/backlog-board/bands.yaml` | both items' blocks removed (Task 3) |
| `docs/superpowers/plans/2026-12-03-sprint-fetch-retries-a-locked-ref.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output.

## Traps

- **Run one guard alone with `bash scripts/check-blueprint.sh --guard team-member-cli`**,
  from the worktree, after committing: it runs the guard from committed `HEAD`. The
  guard starts detached processes and takes minutes; run it in the foreground and let
  it finish.
- **The red check reads committed content only.** Make the revert a throwaway commit,
  run the guard, then drop it with `git reset --hard HEAD~1`. Never `git stash`.
- **The new case can pass without exercising the retry** if `status` took longer than a
  second to reach its fetch. That only makes it pass, never fail; the red check in
  Task 2 is what shows it reaches the lock.
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*.

## Tasks

### Task 0 — Setup in the worktree

`npm --prefix .tropis ci`, then `git status --porcelain` (expected: nothing). Record
`git --version`, `node --version` and `uname -sm`.

### Task 1 — The test, red before the change

Make the two changes under *`guards/team-member-cli.test.js`*. Commit. Run the guard
alone (*Traps*). Expected: the new case fails, at
`expect(r.stdout).not.toContain('could not fetch')`, its output showing
`Sprint: could not fetch the sprint record — error: cannot lock ref`; every other case
passes. Paste the `Tests:` line and the first lines of the failure. If it fails any
other way, fix the test to match this plan and run again; if another case fails, run it
once more and report both runs.

### Task 2 — The change

Make the three changes under *`scripts/sprint.mjs`*. Run the grep given there. Commit.
Run the guard alone: every case passes. Paste the `Tests:` line.

Then the red check: in `scripts/sprint.mjs` set `const FETCH_ATTEMPTS = 1;`, commit it
as a throwaway commit, run the guard alone, expect the new case alone to fail as in
Task 1, paste the `Tests:` line, and drop the commit with `git reset --hard HEAD~1`.

### Task 3 — The backlog and the board

1. In `feature-catalog.yaml`, on `sprint-watch-test-passes-on-a-rerun` and on
   `team-member-watch-test-passes-on-a-rerun`: set `status: shipped` (if either does not
   read `building`, set `shipped` anyway and say so); leave `acceptanceCriteria`,
   `modules` and `refs` as the claim set them. Add, below the comment lines already
   directly above each item:
   ```
   # Shipped by docs/superpowers/plans/2026-12-03-sprint-fetch-retries-a-locked-ref.md.
   # Criteria: guards/team-member-cli.test.js, "two sprint commands at once", red with
   # the fetch tried once; fetchOrigin in scripts/sprint.mjs.
   ```
2. In `docs/backlog-board/bands.yaml`, delete the blocks
   `sprint-watch-test-passes-on-a-rerun:` and `team-member-watch-test-passes-on-a-rerun:`
   with every indented line under each, nothing else.
3. Commit. Run `npm --prefix .tropis test` and paste the `Tests:` line.

### Task 4 — Verification and handover

1. Everything committed: `npm --prefix .tropis test` (paste the `Tests:` line),
   `bash scripts/check-blueprint.sh` (paste the last line), and
   `git diff --stat origin/main...HEAD` (paste it; every file in *File Structure*).
2. Append `## Handover report` to this plan with the six sections the planning rule
   names: Task completion, Verification results (each command, its output, and the tool,
   version, operating system and architecture — never the computer's name), Scope,
   Judgment calls, What the plan got wrong, Outstanding (say the change has no screen,
   so there is no developer check). Commit, and run the self-check again on that commit.
3. `git push -u origin plan/sprint-fetch-retries-a-locked-ref`. **Do not open a pull
   request**, write a review record, set auto-merge or merge. Leave the worktree in
   place.

## Handover report

### Task completion

- Task 0: done. Isolation helper created `../tropis-sprint-fetch` on `plan/sprint-fetch-retries-a-locked-ref` from `origin/main` at `04b8d8c`; `npm --prefix .tropis ci` ran; the tree was clean.
- Task 1: done. Test case `two sprint commands at once` committed as `04ea5ac`; red as planned.
- Task 2: done. `fetchOrigin` and its constants committed as `ac78cf8`; green; red check done and its throwaway commit dropped.
- Task 3: done. Both items set to `shipped` with the comment lines, their two `bands.yaml` blocks removed; committed as `67d62af`. Both items read `building`, so no note was needed.
- Task 4: done (this commit, then the self-check run on it).

### Verification results

Tool versions: git 2.43.0, node v22.23.5, Linux x86_64.

- Task 1, guard alone on `04ea5ac` (`bash scripts/check-blueprint.sh --guard team-member-cli`):
  `Tests:       1 failed, 29 passed, 30 total`. The failing case was the new one; it stopped at `expect(r.stdout).not.toContain('could not fetch')` with received output `Sprint: could not fetch the sprint record — error: cannot lock ref 'refs/remotes/origin/tropis/sprint': Unable to create '…/clone/.git/refs/remotes/origin/tropis/sprint.lock': File exists.`
- Task 2, guard alone on `ac78cf8`:
  `Tests:       30 passed, 30 total`.
- Task 2 red check (`FETCH_ATTEMPTS = 1`, throwaway commit, guard alone):
  `Tests:       1 failed, 29 passed, 30 total`. The failing case was `two sprint commands at once › † a fetch that finds the sprint ref locked is tried again`. The throwaway commit was dropped with `git reset --hard HEAD~1`; `FETCH_ATTEMPTS` reads 40 again.
- Task 3, `npm --prefix .tropis test` on `67d62af`:
  `Tests:       231 passed, 231 total`.
- Task 4, `grep -n "'fetch'" scripts/sprint.mjs`: one line, inside `fetchOrigin`.
- Task 4, `bash scripts/check-blueprint.sh` on the committed branch: exit 0, last line `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- Task 4, `npm --prefix .tropis test` on the committed branch (this commit, before the report's own commit): `Tests:       231 passed, 231 total`.

### Scope

`git diff --stat origin/main...HEAD` before this handover commit:

```
 docs/backlog-board/bands.yaml  | 32 --------------------------------
 feature-catalog.yaml           | 10 ++++++++--
 guards/team-member-cli.test.js | 28 +++++++++++++++++++++++++++-
 scripts/sprint.mjs             | 25 +++++++++++++++++++++++--
 4 files changed, 58 insertions(+), 37 deletions(-)
```

Every file is in *File Structure*, apart from this report, which is that table's last row.

### Judgment calls

- The fetch retry follows Decided 1 to 4 exactly. `fetchOrigin` tests `LOCKED_REF` on stderr, so a refusal from any other cause, such as a missing remote, returns at once.
- The red check's throwaway commit was made with `git commit -qam`, not `git stash`, and was dropped with `git reset --hard HEAD~1`.
- Commit trailers: the task named `Co-Authored-By: Claude Opus 5.5`, and that is what the commits carry. The session's attribution note names a different model; the task's line was followed as the more specific instruction.
- The main checkout's local `main` (`92a11fe`) is behind `origin/main` (`04b8d8c`), and the main checkout itself is detached at `04b8d8c`. Nothing here touched either; the worktree was based on `origin/main` as the plan requires.

### What the plan got wrong

- The plan's header says `origin/main` was `2b1181b` when verified. At isolation it was `04b8d8c`, which adds the backlog claim commits for these two items. The plan's facts still held when checked: the two fetch sites were as described, and the test helpers (`simple`, `makeClone`, `run`, `lines`) and `status` exist as the plan names them.
- Nothing else in the plan was wrong.

### Outstanding

- The change has no screen, so there is no developer check (*Delivers*, workflow.md step 3 applies only to changes with a surface).
- No pull request is open, no review record is written and nothing is merged, as the plan says.
- The release note line for the fetch retry is the developer's at `/release`.
- The `npm ci` in the worktree printed npm's standard audit advisory (`npm audit fix` suggested). It did not fail the install and no dependency was changed.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22.23.5 on Linux x86_64, in a Claude
Code cloud session, on the branch at `c3c04bb`:

- `bash scripts/check-blueprint.sh --guard team-member-cli`: `Tests:       30 passed, 30 total`.
- Red check of my own: `scripts/sprint.mjs` replaced whole with the one on `origin/main`
  as a throwaway commit, the guard alone: `Tests:       1 failed, 29 passed, 30 total`;
  the commit dropped. The failing case's name was not printed by my filter; the
  executor's own red check named it as the new case, and no other case touches a lock.
- The diff read line by line against *The change*: `fetchOrigin`, its constants and both
  call sites carry exactly the given text; `grep -n "'fetch'" scripts/sprint.mjs` prints
  one line, inside `fetchOrigin`.
- `git diff --stat origin/main...HEAD`: five files, every one in *File Structure*.
- The full self-check is left to the required check on the rebased commit; the
  executor's run on `c3c04bb` passed.

### Found

Public exposure: the diff was read for private material, and nothing was found; the
handover names the worktree as `../tropis-sprint-fetch` and elides the lock's path.
Nothing else the handover did not report.

### Outstanding disposition

- No screen, so no developer check.
- A release-note line: the developer's at `/release`.
- npm's audit advisory at install: not this plan's; no dependency changed.
- The cause of the second case's one failure stays unproved, since its output was not
  kept; the backlog comment on `team-member-watch-test-passes-on-a-rerun` says so and
  names both known causes, each now removed. A further rerun-only failure there is a new
  backlog item with its output.

### Learnings routed

None generalises beyond this plan: two processes of one script sharing a checkout's
refs is particular to the launcher and its detached run. The test rule already says a
case that passes on a rerun is a bug to record, which is how this was found.

### Merged because

Two sprint commands in one checkout no longer fail on a locked tracking ref; the new
case pins it and goes red on the old script, and nothing else changed.
