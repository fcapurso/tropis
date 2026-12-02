# The command matcher sees past a wrapper named by its path or with options — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the shared command matcher, `scripts/command-at-position.py`, skips a wrapper
given by its path (`/usr/bin/env`) as it skips one given by its bare name, and skips each
wrapper's own options together with their arguments (`sudo -g wheel`), so a hook built on
it speaks for the command behind the wrapper.

**Backlog item:** `command-matcher-sees-past-a-wrapper-named-by-path` in
`feature-catalog.yaml` (type bug).

**One plan:** what becomes true is one sentence — a command behind a wrapper named by its
path or carrying options of its own is matched as the command itself.

**Model tier: Small.** Every change is given verbatim below.

**Merge authority: parent review.** The specifying session reviews and merges. Stop
after Task 4; do not open a pull request, write a review record or merge.

**What the specifying session verified on 2026-12-02, against `origin/main` at `92a11fe`
(python 3.13, git, node, Linux x86_64, in a Claude Code cloud session):**

- `skip_prefix` in `scripts/command-at-position.py` skips a wrapper only when the token
  equals a name in `WRAPPERS`, and after it skips every token starting with `-`, taking
  the next token as well only for `-u`. So, with `git commit` watched, each of these
  exits 1 today: `/usr/bin/env git commit`, `/usr/bin/sudo -u ci git commit`,
  `sudo -g wheel git commit`, `env -C /tmp git commit`, `time -o t.txt git commit`,
  `exec -a name git commit`.
- `skip_prefix` is also used by `_stage_runs_shell` (whether a heredoc's reader is a
  shell) and by `scripts/branch-in-worktree.sh`, which loads this file as a module and
  calls `cap.skip_prefix`. Both gain the same reach and need no change.
  `branch-in-worktree.sh` reads only `skip_prefix`, `SEPARATORS`, `CONSUMES_NEXT` and
  `tokenize` from the module, never `WRAPPERS`, so turning `WRAPPERS` from a set into a
  dict breaks nothing there (check with `grep -n "cap\." scripts/branch-in-worktree.sh`).
- The matcher's cases are rows 1–65 of `describe('command-at-position')` in
  `guards/rule-delivery.test.js`, each `[n, command, watched, expected exit]`.
- The change under *The change*, applied to a scratch copy, makes every new row below
  give its expected exit, and `env -u HOME FOO=1 git commit` (row 10) still exits 0.

**Decided by the specifying session:**

1. **A wrapper is known by the last part of its path.** `/opt/notawrapper git commit` is
   not skipped, and neither is `envy`. A local script that happens to be named `env` is
   skipped as `env` is: the matcher then errs toward a match, which is the side it already
   errs on.
2. **Each wrapper names the options that take an argument**, from its own manual: `env`
   `-u`/`--unset`, `-C`/`--chdir`, `-S`/`--split-string`; `sudo` `-u -g -h -p -C -D -r
   -t -T -U -R` and their long forms; `time` `-f`/`-o` and long forms; `exec` `-a`;
   `npx` `-p`/`--package`; `command` and `nohup` none. Every other option stands alone,
   and `--opt=value` is one token and stands alone already. Combined short options
   (`sudo -Eu ci`) stay out of scope.
3. **The watched command named by its path (`/usr/bin/git commit`) stays out of scope**:
   the backlog item's criteria are about wrappers only.
4. No decision record and no rule change: `rules/harness-scripts.md` names the matcher
   without listing wrappers. The closeout is the script's opening comment (*The change*).
   A release-note line is the developer's at `/release`.

---

## Delivers

command-matcher-sees-past-a-wrapper-named-by-path

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-wrapper-path -b plan/wrapper-path-command-matcher origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the claim set them)

1. A command behind a wrapper named by its path is matched as it is behind the wrapper's
   bare name, as a test shows.
2. A wrapper's own options and their arguments are skipped, so a command behind
   sudo -g wheel is matched as the command itself.
3. A path whose last part is not a known wrapper is not skipped.
4. Every case the matcher's tests cover today still passes.

## The change

### `scripts/command-at-position.py`

1. In the opening comment, after the sentence ending `and a backslash-newline` / `joins
   two lines.`, add these lines (keep the `# ` prefix):

   ```
   # A wrapper (env, sudo, time, exec, nohup, command, npx), given by its name or
   # its path, is skipped with its own options and their arguments, so the command
   # behind it is at command position.
   ```

2. Replace the line

   ```python
   WRAPPERS = {'env', 'npx', 'command', 'exec', 'nohup', 'time', 'sudo'}
   ```

   with

   ```python
   # A wrapper runs the command after it. Each names the options that take the next
   # token as their argument (sudo -g wheel); every other option stands alone. A wrapper
   # given by its path (/usr/bin/env) is known by its last part.
   WRAPPERS = {
       'command': set(),
       'env': {'-u', '--unset', '-C', '--chdir', '-S', '--split-string'},
       'exec': {'-a'},
       'nohup': set(),
       'npx': {'-p', '--package'},
       'sudo': {'-u', '--user', '-g', '--group', '-h', '--host', '-p', '--prompt',
                '-C', '--close-from', '-D', '--chdir', '-r', '--role', '-t', '--type',
                '-T', '--command-timeout', '-U', '--other-user', '-R', '--chroot'},
       'time': {'-f', '--format', '-o', '--output'},
   }
   ```

3. Directly above `def skip_prefix(tokens, index):` add

   ```python
   def wrapper_name(token):
       return token.rsplit('/', 1)[-1]


   ```

4. In `skip_prefix`, replace

   ```python
       while index < count and tokens[index] in WRAPPERS:
           index += 1
           while index < count and tokens[index].startswith('-'):
               # After a wrapper, only -u takes the following token (env -u HOME).
               index += 2 if tokens[index] == '-u' else 1
   ```

   with

   ```python
       while index < count and wrapper_name(tokens[index]) in WRAPPERS:
           takes_argument = WRAPPERS[wrapper_name(tokens[index])]
           index += 1
           while index < count and tokens[index].startswith('-'):
               index += 2 if tokens[index] in takes_argument else 1
   ```

### `guards/rule-delivery.test.js`

In `describe('command-at-position')`, after row `'65'` and before the closing `];` of
`rows`, add:

```js
      // A wrapper named by its path, or with options of its own that take an argument,
      // is skipped as its bare name is. A path ending in any other name is not.
      ['66', '/usr/bin/env git commit -m x', ['git commit'], 0],
      ['67', '/usr/bin/sudo -u ci git commit', ['git commit'], 0],
      ['68', 'sudo -g wheel git commit -m x', ['git commit'], 0],
      ['69', 'sudo --user ci git commit', ['git commit'], 0],
      ['70', 'sudo --group wheel -u ci git commit', ['git commit'], 0],
      ['71', 'env -C /tmp git commit', ['git commit'], 0],
      ['72', 'time -o t.txt git commit', ['git commit'], 0],
      ['73', 'exec -a name git commit', ['git commit'], 0],
      ['74', ["/usr/bin/sudo -g wheel bash <<'EOF'", gc, 'EOF'].join('\n'), ['git commit'], 0],
      ['75', '/opt/notawrapper git commit', ['git commit'], 1],
      ['76', 'envy git commit', ['git commit'], 1],
      ['77', 'sudo -g wheel echo git commit', ['git commit'], 1],
```

**Corrected in review on 2026-12-02:** row 70 first read `sudo --group=wheel -u ci git commit`,
which the old matcher already matched (`--group=wheel` is one token, and `-u` took its
argument for every wrapper), so it could not fail before the change. The executor stopped
at Task 1 on it, as the plan said to. It now reads `sudo --group wheel -u ci git commit`.

## Traps

- **The self-check reads `HEAD` only.** Commit before each run.
- **`npm --prefix .tropis test` runs the installed release's checks, not this source.**
  It must stay green; it shows nothing of this change.
- **Run the guard alone the way the self-check stages it.** Run
  `bash scripts/check-blueprint.sh` once first so `.self-check/` exists. Then build a
  stage: `S=$(mktemp -d) && git archive HEAD | tar -x -C $S && echo '{"type":"module"}' > $S/package.json && cp $S/templates/framework-jest.config.js $S/jest.config.js && ln -s "$PWD/.self-check/node_modules" $S/node_modules`,
  and from `$S`: `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/rule-delivery.test.js -t "command-at-position"`.
  Rebuild the stage after each commit.
- **Do not edit `.tropis/hooks/command-at-position.py`.** It is the installed copy; it
  changes only when a release is installed.
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*.

## File Structure

| File | Change |
|---|---|
| `scripts/command-at-position.py` | wrappers by path and their options (*The change*) |
| `guards/rule-delivery.test.js` | rows 66–77 |
| `feature-catalog.yaml` | the item to `shipped`, with a comment mapping criteria to evidence (Task 3) |
| `docs/backlog-board/bands.yaml` | the item's block removed (Task 3) |
| `docs/backlog-board/index.html` | only if the board's hook rebuilt and staged it |
| `docs/superpowers/plans/2026-12-02-command-matcher-sees-past-a-wrapper-named-by-path.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output.

## Tasks

### Task 0 — Setup in the worktree

`npm --prefix .tropis ci`, then `git status --porcelain` (expected: nothing), then
`bash scripts/check-blueprint.sh` (expected: last line starts `Self-check passed`).
Record `git --version`, `node --version`, `python3 --version` and `uname -sm`.

### Task 1 — The rows, red before the change

Add rows 66–77 (*The change*, `guards/rule-delivery.test.js`). Commit. Build a stage and
run the matcher's cases alone (*Traps*). Expected: rows 66–74 fail, rows 75–77 and every
row 1–65 pass. Paste the `Tests:` line and the names of the failing tests. If the result
differs, check the rows against *The change* and run again; if it still differs, stop
and hand back with the output.

### Task 2 — The change

Make the four edits to `scripts/command-at-position.py`. Run
`grep -n "cap\." scripts/branch-in-worktree.sh` and confirm it names no `WRAPPERS`.
Commit. Rebuild the stage and run the matcher's cases alone: all pass. Paste the
`Tests:` line. Then run the whole of `guards/rule-delivery.test.js` from the same stage
(it covers `branch-in-worktree.sh` too): it passes. Paste its `Tests:` line.

### Task 3 — The backlog and the board

1. In `feature-catalog.yaml`, on `command-matcher-sees-past-a-wrapper-named-by-path`:
   set `status: shipped` (if it does not read `building`, set `shipped` anyway and say
   so); leave `acceptanceCriteria` as they are; set `modules` to
   `scripts/command-at-position.py` and `guards/rule-delivery.test.js`; make sure `refs`
   holds
   `docs/superpowers/plans/2026-12-02-command-matcher-sees-past-a-wrapper-named-by-path.md`.
   Add, below the comment lines already directly above the item:
   ```
   # Shipped by docs/superpowers/plans/2026-12-02-command-matcher-sees-past-a-wrapper-named-by-path.md.
   # Criteria 1-3: guards/rule-delivery.test.js, command-at-position rows 66-77 (66, 67 and
   # 74 by path; 68-73 options; 75-77 not skipped). Criterion 4: rows 1-65, unchanged.
   ```
2. In `docs/backlog-board/bands.yaml`, delete the item's block (the key
   `command-matcher-sees-past-a-wrapper-named-by-path:` and its indented lines), nothing
   else.
3. Commit. Run `npm --prefix .tropis test` and paste the `Tests:` line.

### Task 4 — Verification and handover

1. Everything committed: `npm --prefix .tropis test` (paste the `Tests:` line),
   `bash scripts/check-blueprint.sh` (paste the last line), and
   `git diff --stat origin/main...HEAD` (paste it; every file in *File Structure*).
2. Append `## Handover report` to this plan with the six sections the planning rule
   names: Task completion, Verification results (each command, its output, and the tool,
   version, operating system and architecture — never the computer's name), Scope,
   Judgment calls, What the plan got wrong, Outstanding (say the change has no screen, so
   there is no developer check, and that projects get it when a release carrying it is
   installed). Commit, and run the self-check again on that commit.
3. `git push -u origin plan/wrapper-path-command-matcher`. **Do not open a pull request**,
   write a review record, set auto-merge or merge. Leave the worktree in place.

## Handover report

### Task completion

- **Task 0, setup:** done. `npm --prefix .tropis ci` ran; the worktree was clean; the baseline self-check passed on `ba6db31`. Recorded below.
- **Task 1, the rows:** done on the corrected row 70 (`2374ce3`). Rows 66–74 fail, all other matcher rows pass. The first run, before correction, found row 70 already passing; the executor stopped there as the plan says, and the correction above was made in review.
- **Task 2, the change:** done (`8e093f9`). All four edits applied as written; `grep -n "cap\." scripts/branch-in-worktree.sh` names no `WRAPPERS`. The matcher rows pass. The full `guards/rule-delivery.test.js` run in the stage did not work; see *Verification results*.
- **Task 3, backlog and board:** done (`904c235`). The item is `status: shipped`, with `modules` set and the criteria comment above it. Its block is removed from `bands.yaml`. `docs/backlog-board/index.html` was not touched: no hook rebuilt it in this commit.
- **Task 4:** this section, the self-check and the test run on the handover commit, and the push.

### Verification results

Tool versions: git 2.43.0, Node v22.23.5, Python 3.13.18, npm 10.9.9, Linux x86_64.

- Baseline self-check on `ba6db31`, before any change: last line `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- Red, on `2374ce3`: `scripts/check-blueprint.sh` was not used here. Ran the matcher cases alone from a staged export (`git archive` plus `package.json`, `jest.config.js` from the template, `node_modules` linked to `.self-check`), with `-t "command-at-position"`. `Tests: 9 failed, 116 skipped, 68 passed, 193 total`. The nine failures are rows 66–74, the predicted set.
- Green, on `8e093f9`, same staged command: `Tests: 116 skipped, 77 passed, 193 total`. No row fails.
- The full guard `guards/rule-delivery.test.js` run from that stage: `Tests: 100 failed, 93 passed`. This is not a result about the change. The export lacks `.tropis/hooks`, because `.gitattributes` marks `/.tropis/` export-ignored, so every hook-running test fails with exit 127. The self-check handles this through its second full copy. Self-check on `8e093f9`: last line `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- `npm --prefix .tropis test` on `904c235`: `Tests: 223 passed, 223 total`.
- Handover commit (below): self-check and `npm --prefix .tropis test` re-run; results in the final line of this report.

### Scope

`git diff --stat origin/main...HEAD` (against `origin/main` at `6a6192f`):

```
 docs/backlog-board/bands.yaml                      | 16 ----------------
 ...nd-matcher-sees-past-a-wrapper-named-by-path.md |  7 +++++-
 feature-catalog.yaml                               |  9 +++++--
 guards/rule-delivery.test.js                       | 14 +++++++++++
 scripts/command-at-position.py                     | 28 ++++++++++++++++++----
 5 files changed, 51 insertions(+), 23 deletions(-)
```

Every file is in *File Structure*. The branch is one commit behind `origin/main` (`6a6192f`, a README-check commit); its base is `ba6db31`, so the merge step will need a rebase. Nothing was rebased here.

### Judgment calls

- **Row 70 change:** applied the coordinator's correction as written (the plan's correction note above *Traps*). The commit message of `2374ce3` still says rows 66–74 fail, which is now true.
- **Staged full-guard run:** did not use the staged export to judge the whole guard, because `.tropis` is export-ignored. The self-check's result is the evidence for that guard.
- **Only the `guards/rule-delivery.test.js` change is the test; no other guard edited.** No guard or test was deleted or skipped.
- **No `WRAPPERS` consumers outside the script:** confirmed by grep (none in `branch-in-worktree.sh`).

### What the plan got wrong

- The row 70 expectation (above; already corrected).
- *Traps* says to run the guard alone from a staged export. This does not work for `rule-delivery.test.js`: its hook tests need `.tropis/hooks`, which the export drops. The plan should say to run the guard through the self-check, or to build a full copy the way `check-blueprint.sh` does.
- *Traps* says `bash scripts/check-blueprint.sh` runs in the foreground. It takes longer than the 120-second tool timeout here. It must run in the background, with output to a file.

### Outstanding

The change has no screen, so there is no developer check. Projects get it when a release carrying it is installed. The branch `plan/wrapper-path-command-matcher` is pushed; no pull request is open, and no review record or merge has been made. The execute-here worktree is left in place.

## Review record

Reviewed and merged by the specifying session, 2026-12-02 (git 2.43.0, node v22.23.5,
Python 3.13.18, Linux x86_64, in a Claude Code cloud session).

### Checks re-run

- Every matcher row, outside Jest: each of the 77 rows run against the script from
  `origin/main` and against the branch's script. On the branch every row gives its
  expected exit; on `origin/main` rows 66–74 give the other exit and rows 1–65 and 75–77
  the same one. No anomaly.
- After the rebase onto `origin/main` (clean, no conflict): `npm --prefix .tropis test`
  and `bash scripts/check-blueprint.sh` on the rebased head, results below.
- Scope: `git diff --stat origin/main...HEAD` lists the five files in *File Structure*.

### Found

- Row 70 as first written could not fail before the change. The plan's mistake: the
  specifying session checked its code against the new rows but not each new row against
  the unchanged script. The executor stopped on it as told. The fix was mechanical (one
  row to the separate-argument form) and made by the reviewer on the branch, declared in
  the plan above *Traps* and in the commit body.
- No defect in the change itself. The code is the plan's text, verbatim.

### Outstanding disposition

- The executor's two points on *Traps*: the single-guard recipe fails for a guard whose
  tests need `.tropis/` (export-ignored), and the self-check outlasts a 120-second tool
  limit. The first is the subject of the backlog item `one-guard-recipe-names-framework-root`,
  already claimed; the second is a property of the agent tool, not of the framework.
  Nothing new is raised.
- No screen, so no developer check. Projects get the change with the next release.

### Learnings routed

No durable change. That a red check must be shown to fail on the unchanged code is already
the harness-scripts rule's first clause; this plan met it through the executor's Task 1,
which is where it caught row 70.

### Merged because

Every acceptance criterion has a test that fails before the change and passes after it,
the existing rows are unchanged and pass, and the self-check and the installed checks pass
on the rebased head.
