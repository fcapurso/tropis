# The isolation helper reads a plan the working tree lacks from the remote's main branch — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** when the plan it is given is absent from the working tree it runs in,
`scripts/isolate-for-plan.mjs` fetches `origin`, reads the plan from the remote's main
branch, says so, and isolates as usual. When the working tree holds the plan nothing
changes. When neither has it, the helper stops and names both places it looked.

**Backlog item:** `isolation-reads-the-plan-from-the-base-it-isolates-from` in
`feature-catalog.yaml` (type bug). There is no design document; the decisions below are
the design.

**One plan:** what becomes true is one sentence — a plan that reached the main branch
after a checkout last moved can still be isolated from that checkout.

**Model tier: Small.** The code, the messages and the tests are given below; the
executor places them and runs the checks.

**Merge authority: parent review.** The specifying session reviews, opens the pull
request, moves the backlog item to `shipped` and merges. Stop after Task 3; do not open
a pull request, write a review record, edit `feature-catalog.yaml` or merge.

**No fresh-agent check is owed:** nothing under `framework/`, `rules/` or `commands/`
changes.

**What the specifying session verified on 2026-12-02, against `origin/main` at `92a11fe`
(git 2.43, Node.js 22, Linux x86_64):**

- **The cause.** `scripts/isolate-for-plan.mjs` reads the plan with
  `readFileSync(resolve(repoRoot, planArg), 'utf8')` (~line 34) and, on any failure,
  writes `cannot read <planArg>` and exits 1. A Claude Code cloud session has one
  checkout, left on a branch the cloud assigned it (`framework/workflow.md`,
  *Branching*: "A cloud session leaves the branch it was assigned alone"), so a plan
  that landed on `main` after the session started is not in that working tree, and the
  helper stops although the plan's own isolation command (`... origin/main`) would cut
  a worktree that holds it.
- **The base cannot be read before the plan.** The base a row isolates from is the last
  word of its isolation command (`isolationBase()` in `scripts/plan-binding.js`, ~line
  113, default `HEAD`), and that command is in the plan. So the helper reads a missing
  plan from the remote's main branch, the base every plan this framework writes names
  (`framework/workflow.md`, *Branching*: "The base is `origin/main`"). The check already
  in the helper (~lines 88–104) then refuses, as today, any row whose own base lacks the
  plan, so a plan read this way with a row based on `HEAD` is still refused, by name.
- **What is there to reuse.** In the same file, `git(cwd, ...args)` (spawnSync wrapper,
  defined ~line 77, after the plan is read), `remoteName(ref)` (~line 87) and the
  lookup of `refs/remotes/origin/HEAD` then `refs/remotes/origin/main` (~line 104) all
  exist; the read must move below `git` or `git` above the read. `planPath` (~line 92)
  is `relative(repoRoot, resolve(repoRoot, planArg))`. `notes` (~line 85) are printed
  to stdout after the main-status line and before any worktree is created.
- **The tests.** `guards/dispatch.test.js`, `describe('isolation helper', ...)` (~line
  426), builds throwaway repositories with `project(planText)`, `plan(rows)`, `git(cwd,
  ...args)` (throws on a non-zero exit), `run(cwd, cmd, args)`, and a local
  `withOrigin()` (~line 541) that bare-clones the project to `<parent>/remote.git`,
  adds it as `origin` and fetches. Its fixture rows use the helper `isolation(dir)`,
  which builds the isolation command with no base (so `HEAD`); the constant `W` spells
  the git subcommand so the literal command appears nowhere outside a plan's
  Repositories table. A bare clone plus `remote add` plus `fetch` creates
  `refs/remotes/origin/main` and no `refs/remotes/origin/HEAD`, so the remote's main
  branch is named `origin/main` in these tests.
- `RELEASES.md` has `## [Unreleased]` with one bullet under it (FW-080).

**Decided by the specifying session:**

- **The working tree is asked first, and only on a miss does anything else happen.**
  No fetch, no note and no change of message when the working tree has the plan.
- **On a miss: fetch, then read from the remote's main branch.** Run
  `git fetch --quiet origin` in the repository root (its failure does not stop the
  helper), find the remote's main branch as the helper already does
  (`refs/remotes/origin/HEAD`, else `refs/remotes/origin/main`), and read
  `git show <ref>:<planPath>`. On success, push this note first into `notes`, so it
  prints after the main-status line:

  ```
  Read <planPath> from <remote main> at <short>: this checkout's working tree does not have it.
  ```

  `<remote main>` is `remoteName(ref)`, `<short>` the first 7 characters of the commit
  `ref` resolves to.
- **Neither has it: one line on stderr, exit 1, nothing created.**

  ```
  cannot read <planPath>: not in this checkout's working tree (<absolute path>), nor <where>. Nothing was created.
  ```

  where `<absolute path>` is `resolve(repoRoot, planArg)` and `<where>` is, in order of
  the first that applies:
  - no remote named `origin` (`git remote get-url origin` fails):
    `on origin's main branch: there is no remote named origin`
  - no remote main branch found after the fetch, and the fetch failed:
    `on origin's main branch: fetching origin failed: <first line of the fetch's stderr>`
  - no remote main branch found, the fetch succeeded:
    `on origin's main branch: origin has no main branch here`
  - the remote main branch exists and the fetch succeeded:
    `in <remote main> at <short>, fetched just now`
  - the remote main branch exists and the fetch failed:
    `in <remote main> at <short>, as last fetched (fetching origin failed: <first line of the fetch's stderr>)`
- **Not changed:** `scripts/dispatch.mjs`, which also reads the plan from the working
  tree. It runs in the specifying session, which wrote the plan and has it; the backlog
  item is about the session that isolates.
- **The release note** is one bullet under `## [Unreleased]`, after the one there.

---

## Delivers

isolation-reads-the-plan-from-the-base-it-isolates-from

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-isolation-reads-plan -b plan/isolation-reads-the-plan-from-the-base-it-isolates-from origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test**; change an
  existing assertion only where this plan changes what it asserts.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `scripts/isolate-for-plan.mjs` | read a plan the working tree lacks from the remote's main branch; the refusal naming both places; the module docstring gains one paragraph |
| `guards/dispatch.test.js` | three tests in *isolation helper* |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |

Nothing else names the helper's reading of the plan: `templates/README.md` (~line 76)
says only that the helper prints the main-status line before it creates a worktree,
which stays true; `framework/dispatch.md` and `commands/dispatch.md` name the helper
without describing how it reads the plan.

## Task 1 — the helper

In `scripts/isolate-for-plan.mjs`:

1. Move `const git = ...` and the `remoteName` helper above the plan read, and factor
   the remote-main lookup into a function, so the read and the base check share it:

   ```js
   // origin/HEAD points at the remote's default branch where a clone set it; a remote
   // added by hand has only origin/main.
   const remoteMainRef = () => ['refs/remotes/origin/HEAD', 'refs/remotes/origin/main']
     .find((ref) => git(repoRoot, 'rev-parse', '--verify', '--quiet', ref).status === 0);
   ```

   and use it where the base check now computes `remoteMain`.
2. Declare `notes` and `planPath` before the read. Replace the read's `catch` with the
   behaviour under *Decided*: fetch, `remoteMainRef()`, `git show`, the note, or the
   refusal with the right `<where>`. Keep `markdown` holding the plan text either way.
   A comment above the fallback says why in one or two sentences: a checkout left on a
   branch it may not move (a cloud session's) lacks a plan that reached the main branch
   after it last moved, and the plan's base cannot be known before the plan is read.
3. Add one paragraph to the module docstring: a plan the working tree lacks is read
   from the remote's main branch after a fetch, and the base check below still refuses
   a row whose own base lacks it.

4. In `RELEASES.md`, under `## [Unreleased]`, after the bullet already there, add:

   ```markdown
   - The isolation helper `/dispatch`'s prompt runs now reads a plan its checkout does not have from the remote's main branch, after fetching it, so a session whose only checkout stays on its own branch, as a cloud session's does, can isolate a plan that landed after it started.
   ```

## Task 2 — the tests

In `guards/dispatch.test.js`, inside `describe('isolation helper', ...)`, after the test
*isolates a base that holds the plan and is on the remote's main branch, with no note*,
add a fixture and three tests. Build any row with a base from `W`, as `isolation()`
does, never with the literal subcommand.

```js
  const LATE = 'docs/superpowers/plans/2026-01-03-late.md';
  const fromOrigin = (dir) => `| project (\`example-project\`) | execute here | \`git ${W} add ../${dir} -b plan/example origin/main\` |`;

  /** withOrigin, plus a plan that reached origin's main branch after this checkout last fetched. */
  function withLatePlan() {
    const made = withOrigin();
    const other = join(made.parent, 'other-clone');
    git(made.parent, 'clone', '-q', join(made.parent, 'remote.git'), other);
    git(other, 'config', 'user.email', 't@t');
    git(other, 'config', 'user.name', 't');
    writeFileSync(join(other, LATE), plan([fromOrigin('example-project-wt')]));
    git(other, 'add', '.');
    git(other, 'commit', '-qm', 'a plan lands on main');
    git(other, 'push', '-q', 'origin', 'main');
    return made;
  }
```

1. **`reads a plan the working tree lacks from the remote's main branch, and isolates`**:
   `withLatePlan()`; first assert `existsSync(join(root, LATE))` is false (the fixture's
   property this test depends on); run the helper with `LATE` in `root`; expect exit 0,
   stdout containing `Read ${LATE} from origin/main at ` and
   `this checkout's working tree does not have it`, `join(parent,
   'example-project-wt', LATE)` existing, and `existsSync(join(root, LATE))` still false.
2. **`reads the working tree's plan when it has one, and fetches nothing`**:
   `withLatePlan()`; write into `root` at `LATE` a plan whose one row is
   `fromOrigin('example-project-local')`, uncommitted. Because the working tree's copy
   is read and nothing is fetched, the local `origin/main` still lacks `LATE`, so the
   helper refuses at the base check: expect exit 1, stderr containing `${LATE} is not
   committed in`, stdout not containing `Read `, and neither `example-project-local` nor
   `example-project-wt` created under `parent`. (Had the helper fetched or read origin's
   copy, it would have isolated `example-project-wt` and exited 0.)
3. **`names both places it looked when neither has the plan, and creates nothing`**:
   `withOrigin()`; run the helper with
   `docs/superpowers/plans/2026-01-04-nowhere.md`; expect exit 1, stderr containing
   `cannot read docs/superpowers/plans/2026-01-04-nowhere.md`,
   `not in this checkout's working tree (`, `in origin/main at ` and `fetched just now`,
   and `example-project-wt` not created.

Run the suite after writing them (Task 3, step 2), then revert Task 1's change to the
read in the staged export only and confirm tests 1 and 3 go red; restore it.

## Task 3 — verification, then the handover report

1. `git diff --stat origin/main...HEAD` lists only the files in *File Structure*, less
   `feature-catalog.yaml`.
2. Run `guards/dispatch.test.js` from an export of `HEAD`, staged as
   `scripts/check-blueprint.sh` stages it (this repository's `AGENTS.md`, *To run one
   source guard alone*): commit, `git archive HEAD | tar -x -C <tmp>`, write
   `{"type":"module"}` to `<tmp>/package.json`, copy `templates/framework-jest.config.js`
   to `<tmp>/jest.config.js`, link a `node_modules` holding Jest (the one
   `scripts/check-blueprint.sh` installs into `.self-check/`, after running it once), and
   run `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/dispatch.test.js`.
3. `bash scripts/check-blueprint.sh` passes, on committed content.
4. `npm --prefix .tropis ci` once in the worktree, then `npm --prefix .tropis test`
   passes.
5. Append to this plan a `## Handover report` with the subsections `### Task completion`,
   `### Verification results`, `### Scope`, `### Judgment calls`,
   `### What the plan got wrong` and `### Outstanding`, filled in; commit it, run steps
   2 to 4 again on that commit, and push the branch. Stop. (The heading is not in the
   plan until then: the backlog guard reads a plan carrying it as executed.)

## Traps

- **stdout order is asserted.** Existing tests expect the main-status line first and
  `isolated in ...` second when there is no note. The read note goes into `notes`, which
  print after the main-status line, and only on a miss.
- **Do not fetch when the working tree has the plan.** Test 2 goes red if you do.
- **`git show <ref>:<path>` needs a path relative to the repository root with forward
  slashes**; `planPath` is that on Linux and macOS.
- **This plan quotes no worktree command outside its Repositories table.** The test
  fixture spells the subcommand with `W`; keep it that way, or the plan check refuses
  this plan and the guard scanning the tests may too.

## Handover report

### Task completion

- **Task 1 (the helper): done.** `scripts/isolate-for-plan.mjs`: `git` and `remoteName` moved above the plan read; `planPath`, `notes` and `remoteMainRef()` declared there; the read's catch now calls `readFromRemoteMain()`, which fetches origin, reads `git show <remote main>:<planPath>`, pushes the *Read ...* note, or refuses with the two-place message. The base check uses `remoteMainRef()`. Docstring paragraph added. `RELEASES.md` bullet added under `## [Unreleased]`, after the existing one.
- **Task 2 (the tests): done.** Three tests and the `LATE` / `fromOrigin` / `withLatePlan` fixture added inside `describe('isolation helper')`, after the existing *no note* test. Rows use `W` and `isolation()`; the literal subcommand appears only in the Repositories table.
- **Task 3 (verification and report): done**, see below. Step 5 committed this report and the checks were run again on the report's own commit.
- Not done, as the plan says: no pull request, no review record, no edit to `feature-catalog.yaml`, no merge.

### Verification results

Environment: Linux x86_64, git 2.43.0, Node.js v22.23.5. Results below are from the code commit `5dd0fb1`, run before this report was written. The same checks were run again on the commit that carries this report, after committing it; those results are in the final reply, because this report cannot name its own commit.

1. `git diff --stat origin/main...HEAD` (on `5dd0fb1`): `RELEASES.md | 1 +`, `guards/dispatch.test.js | 63 +++`, `scripts/isolate-for-plan.mjs | 75 +++---`, `3 files changed, 126 insertions(+), 13 deletions(-)`. Every file is in *File Structure*; `feature-catalog.yaml` is untouched.
2. Dispatch guard from an export of `HEAD` (`git archive HEAD`, `{"type":"module"}` written, `templates/framework-jest.config.js` as `jest.config.js`, `node_modules` linked to the one `scripts/check-blueprint.sh` installed in `.self-check/`), command `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/dispatch.test.js`:
   `Tests: 48 passed, 48 total`.
3. Red check: the original read (`git show <base>:scripts/isolate-for-plan.mjs`) written into the export only, same guard with `-t 'isolation helper'`:
   `● isolation helper › reads a plan the working tree lacks from the remote's main branch, and isolates`
   `● isolation helper › names both places it looked when neither has the plan, and creates nothing`
   `Tests: 2 failed, 37 skipped, 9 passed`. Test 2 (`reads the working tree's plan ... fetches nothing`) stayed green, as the plan predicts. The export's helper was then restored from the worktree and compared byte for byte (`cmp`: same).
4. `bash scripts/check-blueprint.sh` (exports `HEAD`): exit 0, `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.` The `private-material` guard passed on the full copy of `HEAD`.
5. `npm --prefix .tropis ci` in the worktree: exit 0 (npm audit notice only, no action taken). Then `npm --prefix .tropis test`: `Test Suites: 13 passed, 13 total`, `Tests: 224 passed, 224 total`, exit 0.

### Scope

- Worktree used: `../tropis-isolation-reads-plan` (sibling of the main checkout), branch `plan/isolation-reads-the-plan-from-the-base-it-isolates-from`, created by `.tropis/scripts/isolate-for-plan.sh` from `origin/main`. The helper printed the one `git worktree add` it ran; I did not run that command myself.
- Diff stat is in Verification item 1; all three files appear in *File Structure*.

### Judgment calls

- **Order of the refusal checks.** The plan says to fetch, then choose the refusal `<where>`. I check for a remote named `origin` before fetching, so a checkout with no `origin` gets no fetch at all. The message is the same as the plan's first case.
- **Notes on the read path.** The read note is pushed into `notes` before any base-check note, so it prints after the main-status line and before any worktree is created, as *Decided* asks.
- **The "not fetched" path is not exercised live here.** This working tree already held the plan, so the fallback ran only through the fixture's bare clone of origin (tests 1 and 3), not against a real cloud checkout.
- **A log file.** The self-check's output went to a file under `/tmp` in this container, outside the repository, because I did not redirect it to the scratchpad. Nothing from it is committed.

### What the plan got wrong

- **Line numbers are slightly off.** `git(cwd, ...)` is at line 74 (the plan says ~77), `notes` at 81 (~85), `remoteName` at 82 (~87) and `planPath` at 87 (~92). The code they name is as the plan describes; only the line references were wrong. Each was found by reading the file, not by the plan's references.
- Nothing else in the plan was untrue. Its claims about the fixtures (`withOrigin` creating `refs/remotes/origin/main` and no `origin/HEAD`), the stdout ordering the existing tests assert, and the `W` constant all held.

### Outstanding

- Nothing the executor could not do. The reviewer should confirm the fallback on a real checkout whose only branch is its own: the tests cover it with a bare-clone origin, not a live cloud session.
- The release note and `scripts/isolate-for-plan.mjs` docstring are the only prose changes; `templates/README.md` and `framework/dispatch.md` were not changed, as the plan says.

## Review record

### Checks re-run

All by the specifying session in a Claude Code cloud session, git 2.43, Node.js 22, Linux x86_64, on `e02f498`.

- `git diff --stat origin/main...HEAD`: `RELEASES.md`, `guards/dispatch.test.js`, `scripts/isolate-for-plan.mjs` and this plan; `feature-catalog.yaml` added by this review. All are in *File Structure*.
- `guards/dispatch.test.js` from a staged export of `HEAD`: `Tests: 48 passed, 48 total`. With the read's fallback replaced by the old refusal in the export only: `Tests: 2 failed, 46 passed, 48 total`, the two being *reads a plan the working tree lacks…* and *names both places it looked…*. Test 2 cannot go red that way, since the old helper also read the working tree and fetched nothing; it guards against a future fetch on a hit.
- `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- `npm --prefix .tropis test`: `Tests: 224 passed, 224 total`.
- **The fallback, live, as the handover asked.** This session's main checkout was put on `92a11fe`, a commit before the plan landed, and the branch's helper was run there on this plan. It printed `Read docs/superpowers/plans/2026-12-02-isolation-reads-the-plan-from-the-base-it-isolates-from.md from origin/main at 967e6dd: this checkout's working tree does not have it.` after the main-status line, then reached the worktree command, which stopped only because the plan's branch already existed. On a plan nowhere it printed `cannot read docs/superpowers/plans/2026-12-02-nowhere.md: not in this checkout's working tree (…), nor in origin/main at 967e6dd, fetched just now. Nothing was created.` and exited 1.

### Found

Public exposure: the diff was read for private material, and none was found. The handover names its worktree by relative path only.

- Nothing the handover did not report. The line-number drift it names is real and harmless.

### Acceptance criteria

1. When the working tree lacks the plan, the helper fetches and reads it from the base it isolates from, and isolates as usual: test *reads a plan the working tree lacks from the remote's main branch, and isolates*, and the live run above. The base read is the remote's main branch, the base every plan names; a row based elsewhere is still refused by the base check.
2. When the working tree holds the plan, nothing changes: test *reads the working tree's plan when it has one, and fetches nothing*, plus every earlier isolation test unchanged.
3. When neither has the plan, the helper stops and names both places it looked: test *names both places it looked when neither has the plan, and creates nothing*, and the live run above.
4. A test covers the three cases against real git: the three tests above, each on real repositories with a bare-clone origin.

No screen changes, so there is no developer check by hand.

### Outstanding disposition

- The handover's one outstanding item, a live run on a checkout without the plan, was done by this review (above).

### Learnings routed

None generalises beyond this plan. `scripts/dispatch.mjs` also reads a plan from the working tree, but it runs in the session that wrote the plan, so it does not hit this; not a backlog item.

### Merged because

Every criterion has a test that goes red without the fix, the fallback worked live from a checkout that lacked the plan, and every check passes.
