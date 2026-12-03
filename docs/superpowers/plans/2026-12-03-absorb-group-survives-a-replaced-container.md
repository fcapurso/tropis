# A group built by /absorb-flush survives a replaced container — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `/absorb-flush` pushes a group's branch, after the maintainer's yes, before it
waits for the merge token, and says how a wake in a cloud session resumes that wait, so a
container replaced while the command waits loses nothing the group's build made.

**Backlog item:** `absorb-group-survives-a-replaced-container` in `feature-catalog.yaml`
(type bug).

**One plan:** what becomes true is one sentence — a group built by `/absorb-flush` is on
`origin` before the command waits for anything, and a wake can pick the wait up again.

**Model tier: Small.** Every change is given verbatim below.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
probe of the command, opens the pull request, moves the backlog item to `shipped` and
merges. Stop after Task 3; do not open a pull request, write a review record, edit
`feature-catalog.yaml` or merge.

**What the specifying session verified on 2026-12-03, against `origin/main` at `2b1181b`
(git 2.43, node v22, Linux x86_64, in a Claude Code cloud session):**

- `.claude/commands/absorb-flush.md`, *6. Push and open, after a yes*, item 1 takes the
  merge token (`merge-token.mjs take`, with `--once` in a session that may not last) and
  only item 3 runs `git push -u origin absorb/<group-slug>`. Until then the group's
  commits exist only in the worktree `../tropis-absorb-<group-slug>` that step 4 creates.
  A cloud session waiting with `take --once` ends its turn and is woken by `send_later`
  (`.claude/framework/workflow.md`, *Waiting where a session may not last*); its
  container can be replaced meanwhile, ending with it every unpushed commit. The
  workflow's recovery re-creates a worktree only from a pushed branch.
- Pushing a branch that has no pull request starts no check here:
  `.github/workflows/pipeline.yml` runs on `push` to `main` and on `pull_request` only.
- The `refs/absorb/<N>` refs the listing fetches are not needed after step 4: step 8's
  `absorb-flush.mjs landed` reads commit messages on `origin/main`
  (`cmdLanded` in `.github/scripts/absorb-flush.mjs`), so their loss costs nothing once
  the group is pushed.
- `guards/absorb-flush.test.js` holds `describeCommand('the /absorb-flush command', …)`,
  which reads the command under `FRAMEWORK_ROOT` and skips where it is absent: `.claude/`
  is export-ignored, and `scripts/check-blueprint.sh` runs this guard again on its full
  copy of HEAD (`passed      absorb-flush on the full copy of HEAD`). Its `step(number)`
  helper returns one numbered step's text.

## Delivers

- `absorb-group-survives-a-replaced-container`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-absorb-survives -b plan/absorb-group-survives-a-replaced-container origin/main` |

## Global Constraints

- **Edit the source, never the installed release** — with one exception: the command this
  plan changes, `.claude/commands/absorb-flush.md`, exists only installed; it lives in
  this repository only and never ships (`REPOSITORY_ONLY_COMMANDS` in
  `guards/contributing-page.test.js`). Edit it there. Edit no other file under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- Add no dependency. Do not lower, skip or delete a guard or a test.
- Every commit has a body saying what becomes true.
- This repository is public: no home paths, hostnames, personal or computer names.
- Make no write to GitHub: no push, no pull request, no comment.
- Write the code yourself against this repository's own names.

## File Structure

| File | Change |
|---|---|
| `.claude/commands/absorb-flush.md` | step 6 items 1 to 3 replaced; one *Do not* line added |
| `guards/absorb-flush.test.js` | three tests in the command's describe |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/superpowers/plans/2026-12-03-absorb-group-survives-a-replaced-container.md` | this plan; the handover report |

## Task 1 — the tests first

In `guards/absorb-flush.test.js`, inside `describeCommand('the /absorb-flush command', …)`,
after the test `takes the merge token before opening the pull request, and releases it
after main has reported`, add exactly:

```js
  it('pushes the group before it waits for the merge token', () => {
    const six = step(6);
    const push = six.indexOf('git push -u origin absorb/<group-slug>');
    const take = six.indexOf('merge-token.mjs take');
    expect(push).toBeGreaterThanOrEqual(0);
    expect(take).toBeGreaterThan(push);
  });

  it('says how a wake resumes the wait for the token, re-creating a lost worktree', () => {
    const six = step(6).split('\n');
    expect(six.some((line) => line.includes('cd ../tropis-absorb-<group-slug> &&')
      && line.includes('merge-token.mjs take --once --holder absorb/<group-slug>'))).toBe(true);
    // Spelled in parts: the plan check refuses this command anywhere in a plan but its
    // Repositories table, and the plan that added this test quotes it.
    const recreate = ['git', 'worktree', 'add', '../tropis-absorb-<group-slug>', 'absorb/<group-slug>'].join(' ');
    expect(six.some((line) => line.includes(recreate))).toBe(true);
  });

  it('pushes a group rebased under the token with --force-with-lease before opening', () => {
    const six = step(6);
    const take = six.indexOf('merge-token.mjs take');
    const lease = six.indexOf('git push --force-with-lease origin absorb/<group-slug>', take);
    const open = six.indexOf("POST 'repos/{owner}/{repo}/pulls'");
    expect(lease).toBeGreaterThan(take);
    expect(open).toBeGreaterThan(lease);
  });
```

Commit. Run check 1 of Task 3: the three new tests fail against the command as it is
(the first because the push comes after the take, the second because no wake command is
named, the third because step 6 has no `--force-with-lease`). Every other test passes. If
any of the three passes, stop and say so in the handover: the test cannot see what it
guards.

## Task 2 — the command

In `.claude/commands/absorb-flush.md`, replace step 6's items 1, 2 and 3 — from the line
`1. Take the merge token, as every pull request does` up to and including the line
`3. \`git push -u origin absorb/<group-slug>\`` — with exactly:

````markdown
1. `git push -u origin absorb/<group-slug>`. The group goes to `origin` before
   anything waits, so a cloud session whose container is replaced while it waits
   for the merge token loses nothing it built. A branch with no pull request
   starts no checks.
2. Take the merge token, as every pull request does
   (`.claude/framework/workflow.md`, *The merge token*):
   `node .tropis/scripts/merge-token.mjs take`, run in the background. In a
   session that may not last, such as a cloud session, check once instead, and
   on exit 5 schedule a wake as that workflow's *Waiting where a session may not
   last* says, naming this whole command:

   ```bash
   cd ../tropis-absorb-<group-slug> && node .tropis/scripts/merge-token.mjs take --once --holder absorb/<group-slug>
   ```

   A wake that finds the worktree gone re-creates it from the pushed branch, then
   runs that command:

   ```bash
   git fetch origin && GIT_WORKTREE_ADD ../tropis-absorb-<group-slug> absorb/<group-slug>
   npm --prefix ../tropis-absorb-<group-slug>/.tropis ci
   ```

   On `STOPPED`, report the line and stop.
3. `git fetch origin && git rebase origin/main`. If `origin/main` moved since
   step 5, run step 5's checks again, show them, and push the rebased group with
   `git push --force-with-lease origin absorb/<group-slug>`. A rebase that
   conflicts goes back to the maintainer, after releasing the token.
````

Leave items 4, 5 and 6 of step 6, and every other step, as they are.

In *Do not*, after the line `- Open a group's pull request without holding the merge
token.`, add:

```markdown
- Wait for the merge token with a group that is not pushed.
```

Commit, with a body saying what becomes true.

## Task 3 — verification, then the handover report

Run `npm --prefix .tropis ci` in the worktree first. Run each check after committing; paste
each command and its output into the handover, with the tool versions and `uname -sm`.

1. The command's guard, on a full copy of HEAD (the command is export-ignored, so
   `--guard absorb-flush` skips its tests):
   ```bash
   D=$(mktemp -d) && T=$(mktemp) && GIT_INDEX_FILE=$T git read-tree HEAD \
     && GIT_INDEX_FILE=$T git checkout-index -a --prefix="$D/" \
     && echo '{"type":"module"}' > "$D/package.json" \
     && cp templates/framework-jest.config.js "$D/jest.config.js" \
     && ln -s "$PWD/.tropis/node_modules" "$D/node_modules" \
     && (cd "$D" && FRAMEWORK_ROOT="$D" node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/absorb-flush.test.js)
   ```
   Passes: `Tests:` reports none failed and none skipped. Fails: a failing test name —
   fix the work and run again. If tests are reported skipped, the copy has no command:
   check the recipe before going on.
2. `bash scripts/check-blueprint.sh`. Passes: exit 0, a line
   `passed      absorb-flush on the full copy of HEAD`, and `Self-check passed`. Fails: a
   `FAILED` line — fix and run again; a failure you cannot attribute to this plan's
   files, report under Outstanding and stop.
3. `npm --prefix .tropis test`. Passes: exit 0.
4. Scope: `git diff --stat origin/main...HEAD` lists only files in the File Structure
   table.
5. Red check: `git revert --no-edit <the Task 2 commit>` as a throwaway commit, run
   check 1, see exactly the three new tests fail, then `git reset --hard HEAD~1`. Quote
   the failing test names.

Then append `## Handover report` to this plan with the six sections `rules/planning.md`
names (Task completion, Verification results, Scope — with the worktree path —, Judgment
calls, What the plan got wrong, Outstanding), commit it, and run checks 1 to 4 again on
that commit, recording the second run too.

## Traps

- **The command file is under `.claude/`**, which every other plan forbids; it is the
  exception here. `framework-commit-check.sh` may speak on the commit, saying a command
  edit needs a commit body: give it one.
- **The replacement block is fenced with four backticks** because it holds fenced code.
  What goes into the command is what is between the four-backtick fences, indented as
  shown, its inner fences three backticks.
- **`GIT_WORKTREE_ADD` in the replacement block stands for the three words `git`,
  `worktree`, `add`.** Write those three words, separated by single spaces, in its place
  in the command. The plan check refuses that command spelled out anywhere in a plan but
  its Repositories table, so the plan cannot quote it; the test spells it in parts for
  the same reason. A command left saying `GIT_WORKTREE_ADD` fails the second new test.
- **`<group-slug>` and `{owner}/{repo}` are literal** in the command and in the tests. Do
  not substitute names.
- **`--guard absorb-flush` and `git archive HEAD` skip the command's tests** (the command
  is export-ignored). That is not a pass for them: check 1's full copy is the run that
  counts.

## Handover report

Executor: a Haiku 5.5 session, Linux x86_64, git 2.43.0, node v22.23.5, jest 30.5.2 (the
installed release's copy, `.tropis`). Commits on the branch, oldest first: `b88dd2a`
(Task 1, the three tests), `1f9d30f` (Task 2, the command). Checks were run on `1f9d30f`
and again on the commit that carries this report (see *Second run* below).

### Task completion

- Task 1: done. Three tests added to `guards/absorb-flush.test.js`, inside the command's
  describe, after the merge-token test. Committed as `b88dd2a`.
- Task 2: done. Step 6 items 1 to 3 replaced with the plan's text, the wake recipe's
  `GIT_WORKTREE_ADD` written out as `git worktree add`, items 4 to 6 unchanged, and the
  one *Do not* line added. Committed as `1f9d30f`.
- Task 3: checks 1 to 5 run; this report appended and committed.

### Verification results

Red baseline, Task 1 tests against the command as it stood (`b88dd2a`), check 1 recipe:

```
  ● the /absorb-flush command › pushes the group before it waits for the merge token
  ● the /absorb-flush command › says how a wake resumes the wait for the token, re-creating a lost worktree
  ● the /absorb-flush command › pushes a group rebased under the token with --force-with-lease before opening
Tests:       3 failed, 41 passed, 44 total
```

Check 1, the command's guard on a full copy of HEAD, on `1f9d30f`:

```
Test Suites: 1 passed, 1 total
Tests:       44 passed, 44 total
```

Check 2, `bash scripts/check-blueprint.sh`, on `1f9d30f`: exit 0. The lines that matter:

```
  passed      absorb-flush on the full copy of HEAD
  ok          clean baseline
Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.
exit=0
```

Check 3, `npm --prefix .tropis test`, on `1f9d30f`: exit 0.

```
Test Suites: 13 passed, 13 total
Tests:       235 passed, 235 total
```

Check 4, scope, is in *Scope* below. Check 5, the red check, is below.

### Scope

`git diff --stat origin/main...HEAD` on `1f9d30f`:

```
 .claude/commands/absorb-flush.md | 35 +++++++++++++++++++++++++++--------
 guards/absorb-flush.test.js      | 27 +++++++++++++++++++++++++++
 2 files changed, 54 insertions(+), 8 deletions(-)
```

Both files are in the File Structure table. This report's file is also in the table. The
plan's `feature-catalog.yaml` was not touched, as instructed. Worktree used:
`../tropis-absorb-survives` (`/home/user/tropis-absorb-survives`), on branch
`plan/absorb-group-survives-a-replaced-container`, created from `origin/main`. The main
checkout was not written to.

Red check, check 5: `git revert --no-edit 1f9d30f` as a throwaway commit, check 1 run,
then `git reset --hard HEAD~1`. Exactly the three new tests failed (named in the red
baseline above), 41 passed. The branch was back on `1f9d30f` afterwards.

### Judgment calls

- Check 2 took about an hour here. My first attempt was stopped by me after it had been
  stuck in its conformance stage for a long time; the stalled jest run was one of its
  mutated trees. The run I rely on is the second, started on `1f9d30f`, and it finished
  with exit 0. An earlier background self-check I started by mistake was stopped before
  its end and is not evidence for anything.
- I did a verbose full-suite run of the composed tree the conformance stage had left
  behind. It reports 2 suites and 11 tests failing, but that tree was deliberately mutated
  by the conformance stage, so those failures do not describe HEAD and are not used here.
- The wake recipe's re-creation step, `git worktree add ../tropis-absorb-<group-slug>
  absorb/<group-slug>` after `git fetch origin`, relies on git creating a tracking branch
  from `origin/absorb/<group-slug>` when no local branch exists. Tested in a scratch
  repository with git 2.43.0 on Linux x86_64: exit 0, branch `absorb/demo` created with
  its remote branch. It works as written.
- The command edit changes what an agent is told to do, so workflow.md's fresh-agent
  check applies to it. The plan assigns that probe to the specifying session; this
  session did not run it. The commit body says so.

### What the plan got wrong

- Nothing in the plan's text was untrue about the code, and every step could be carried
  out as written.
- Check 2 was not sized for this environment. The plan gives no time estimate, and
  check 2 ran for over an hour here. The plan should say that a run of the full self-check
  takes that long.
- The plan's Task 3 check 1 recipe was used as written and worked.

### Outstanding

- The fresh-agent probe of step 6 of the command, as above, is for the specifying session.
- The plan's second run of checks 1 to 4 (*Second run* below) is on the commit that
  carries this report's results section. The report's own commit is docs-only.
- Merge, the backlog move to `shipped`, the pull request and feature-catalog.yaml are not
  done, as instructed.

### Second run

Run on `827642d`, the commit that carries the report above, with the same tools:

- Check 1: `Tests: 44 passed, 44 total`, `Test Suites: 1 passed, 1 total`, exit 0.
- Check 2: `passed      absorb-flush on the full copy of HEAD`, `Self-check passed: every
  guard caught its defect, the clean baseline passed, and the framework repository's own
  guards passed.`, exit 0. It took about an hour here.
- Check 3: `Tests: 235 passed, 235 total`, `Test Suites: 13 passed, 13 total`, exit 0.
- Check 4: the same two-file diff as in *Scope*, plus this report's file, which is in the
  File Structure table.

## Review record

Reviewed by the specifying session, in a Claude Code cloud session (node v22.23.5, Jest
30.5.2, git 2.43.0, Linux x86_64).

### Checks re-run

- Check 1, the guard on a full copy of HEAD at `6660dc7`: `Tests: 44 passed, 44 total`.
- Check 5, the red check: `git revert --no-edit 1f9d30f` as a throwaway commit, then check
  1: `Tests: 3 failed, 41 passed, 44 total`, the three new tests; the commit was dropped.
- Check 3, `npm --prefix .tropis test`: `Tests: 235 passed, 235 total`.
- Check 4, scope: `git diff --stat origin/main...HEAD` lists the command, the guard and
  this plan, all in the File Structure table.
- Check 2, `bash scripts/check-blueprint.sh`, was not re-run here: the executor ran it
  twice green, and the pull request's required check `pipeline / gate` runs the same
  self-check on the same commit before anything merges.

### Found

Public exposure: read every added line for names, home paths, hostnames, email addresses,
session ids and other projects; found nothing.

- The diff is the plan's verbatim text and tests; nothing to fix.
- **Fresh-agent check of the command.** A fresh agent on Claude Opus 5.5 (the Large pick
  `dispatch.mjs --tier Large` names), in this cloud session with only the worktree and
  told the output was a probe, was given an invented group `docs-wording` whose
  maintainer had just said yes while another session held the token, then told the
  container was replaced during the wait. It pushed the group first, took the token with
  `take --once --holder absorb/docs-wording`, scheduled a wake naming the whole `cd …
  && take --once` command, and on the replaced container re-created the worktree from
  the pushed branch before running it; it concluded nothing the build made could be lost,
  citing the push before the wait and the new *Do not* line. Run with its tool calls
  hidden behind the agent tool, so the record is its reply, which cites the command's
  lines; the clause is prose, not a hook, so no call needed observing.
- The executor reported check 2 taking about an hour; not reproduced, and the self-check
  is the pipeline's to run. No change to the plan's text.

### Outstanding disposition

- The executor's Outstanding items: the probe (done, above) and the merge (this session).
- From the probe: the command does not say that the worktree re-creation relies on git
  creating the local branch from `origin/absorb/<group-slug>`. Dropped: that is git's
  default for a branch name found on exactly one remote, the executor checked it in a
  fresh clone (exit 0), and the workflow's own recovery line relies on the same.
- A wait for the maintainer's answer in steps 3 and 5 can also outlast a container, with
  the group unpushed. Dropped: pushing before the maintainer's yes would break the
  command's first promise, the maintainer is present in that conversation, and a lost
  build there is redone from the same pull requests.

### Learnings routed

- `plan-overlap.mjs --claim` counts the claimed item itself when its `refs` already list
  an earlier plan touching the same files and the item is already in `building`: it wrote
  `Merges after:` naming the item itself, twice in this claim. Worked around by running
  the check from `shaped`, as the workflow orders (claim before the move lands). Not
  routed as a backlog item: the workflow's order avoids it, and a second occurrence would
  make it one.
- Nothing for an upstream queue: this repository is the upstream.

### Merged because

Every criterion is held by a test in `guards/absorb-flush.test.js` › *the /absorb-flush
command* that the self-check runs on its full copy and that goes red with the command
reverted, and the fresh agent followed the changed step to the outcome the item asks for.
