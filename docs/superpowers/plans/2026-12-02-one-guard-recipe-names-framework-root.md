# One source guard runs alone with one command — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `bash scripts/check-blueprint.sh --guard <name>` runs one source guard from
committed `HEAD` exactly where the full self-check runs it, every self-check run proves
that path works, and the gotcha in `AGENTS.md` names that command instead of the staging
steps that fail for most guards.

**Backlog item:** `one-guard-recipe-names-framework-root` in `feature-catalog.yaml`
(type bug). There is no design document; the decisions below are the design.

**One plan:** what becomes true is one sentence — an executor runs any one source guard
alone, the first time, with one command.

**Model tier: Medium.** The shell is described step by step below, with names and
output lines given; the executor writes it against the two scripts as they stand.

**Merge authority: parent review.** The specifying session reviews, moves the backlog
item to `shipped`, opens the pull request and merges. Stop after Task 4; do not open a
pull request, write a review record, edit `feature-catalog.yaml` or merge.

**No fresh-agent check is owed:** nothing under `framework/`, `rules/` or `commands/`
changes. Neither script ships to projects (neither is listed in
`scripts/installed-scripts.txt` or `scripts/installed-hooks.txt`), so no release note
and no operator-guide change is owed.

**What the specifying session verified on 2026-12-02, against `origin/main` at `92a11fe`
(git 2.43, Node.js 22, Linux x86_64):**

- **The defect, measured.** An export of `HEAD` staged exactly as `AGENTS.md`'s gotcha
  *To run one source guard alone* says (`git archive HEAD | tar -x`, a
  `{"type":"module"}` package file, `templates/framework-jest.config.js` copied to
  `jest.config.js`, `node_modules` linked to `.self-check/node_modules`), then
  `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/rule-delivery.test.js`:
  the suite fails, every hook test among the failures (for example
  `capture-at-merge fires on a plan merge and stays silent otherwise › emits the routing questions for gh pr merge`).
  The same staging with no guard named: `Test Suites: 8 failed, 43 passed, 51 total`;
  the eight are `rule-delivery`, `rules-generated`, `rule-areas`, `fresh-clone`,
  `framework-integrity`, `entry-file`, `doc-currency`, `catalog-entries`.
- **Why.** Every guard resolves its root as `process.env.FRAMEWORK_ROOT ?? resolve(here, '../..')`
  (or `'..'` for the framework repository's own guards, `'../../..'` for two). The
  project guards expect to sit at `.tropis/guards/` inside a project, so in a bare
  export their root is the export's parent directory. The self-check never runs them
  there: `scripts/check-conformance.sh` builds a clean project with `compose ""` (the
  base fixture, the shipped hooks and scripts copied into `.tropis/hooks/` and
  `.tropis/scripts/`, the shipped instruction layer when `INSTRUCTIONS` is set, the
  rules generated) into `$WORK` and runs `FRAMEWORK_ROOT="$WORK" $TEST_CMD <guard>`.
- **The framework repository's own guards run elsewhere.** `scripts/check-blueprint.sh`
  lists them in `FRAMEWORK_GUARDS` (line ~102) and runs each through `run_guard <tree>
  <guard>`, which sets `FRAMEWORK_ROOT="<tree>" TROPIS_EXPECT_FRAMEWORK=1`; the tree is
  `$STAGE` (the export) for every one except `private-material`, whose clean run is
  `run_guard "$FULL" private-material` (line ~207): `$FULL` is the second copy of
  `HEAD` that keeps the export-ignored paths.
- **How `check-blueprint.sh` is laid out.** It takes no arguments today. In order: the
  test tools are installed into `.self-check/` (or `NODE_MODULES` is used) and `NM` set;
  `STAGE`, `RUNLOG`, `LOGS` and the `cleanup` trap; the export into `$STAGE` and the full
  copy into `$FULL`; the package file, Jest config and `node_modules` link in `$STAGE`;
  `cd "$STAGE"`; the conformance run (`INSTRUCTIONS="$STAGE" FIXTURES="$STAGE/fixtures"
  SCRIPTS="$STAGE/scripts" TEST_CMD="node --experimental-vm-modules $NM/.bin/jest --config $STAGE/jest.config.js" bash "$STAGE/scripts/check-conformance.sh"`);
  then `FRAMEWORK_GUARDS`, `run_guard`, `keep_log`, the `UNLISTED` loop, `plant`,
  `plant_word`, `plant_add`; then the verdict, whose passing line is
  `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
  and whose failing lines start `Self-check FAILED:`.
- **How `check-conformance.sh` is laid out.** Variables (`TEST_CMD`, `FIXTURES`,
  `SCRIPTS`, `WORK`, `LOGS`, `RUNLOG`, `INSTRUCTIONS`, `CASES`), `keep`, the stray-script
  check, `install_instructions`, `compose`, then the `CASES` loop, the clean baseline and
  its verdict. It is run only by `check-blueprint.sh`.
- A full `bash scripts/check-blueprint.sh` took about five minutes here; one guard alone
  takes seconds (`rule-delivery` about 12).
- The gotcha's paragraph in `AGENTS.md` is the only place the staging recipe is written
  (a search of `AGENTS.md`, `framework/`, `rules/`, `commands/`, `templates/`,
  `README.md` and `CONTRIBUTING.md` for "one source guard" and `guards/<name>` finds
  that paragraph and nothing else). Older plans under `docs/superpowers/plans/` quote it;
  they are records and are not changed.

**Decided by the specifying session:**

- **One mode of the existing script, not a new script.** It reuses the install, the
  staging and the composition the self-check already does, so it cannot drift from it.
- **Where a guard runs:** a name in `FRAMEWORK_GUARDS` runs through `run_guard`, against
  `$FULL` for `private-material` and `$STAGE` for the rest; any other name runs against
  the clean project `check-conformance.sh` composes. Nothing is planted.
- **Output:** the guard's Jest output goes to the terminal as it runs, not to a log
  file, followed by one verdict line (below). The exit status is the guard's.
- **The self-check proves the path on every run**, through the same function the flag
  calls, on `rule-delivery` (a project guard that runs shipped hooks) and `readme-usable`
  (a framework repository guard).

---

## Delivers

one-guard-recipe-names-framework-root

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-one-guard -b plan/one-guard-recipe-names-framework-root origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/` or `CLAUDE.md`. `AGENTS.md` is this repository's
  own project config and is edited in Task 3.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `scripts/check-conformance.sh` | a `GUARD` mode: compose the clean project, run one guard, exit with its status |
| `scripts/check-blueprint.sh` | the `--guard <name>` argument, the `one_guard` function, its use in the full run, the usage comment |
| `AGENTS.md` | the gotcha *To run one source guard alone* rewritten; the *Commands* block gains one line |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/superpowers/plans/2026-12-02-one-guard-recipe-names-framework-root.md` | this plan; the handover report |

## Task 1 — `GUARD` in `check-conformance.sh`

1. Add a variable beside the others, with a one-line comment:
   `GUARD="${GUARD:-}"` — set by `check-blueprint.sh --guard`, it names one guard to run
   against the clean project, and nothing else runs.
2. After `compose()` is defined and before `echo "Conformance: every guard must fail on its planted defect"`,
   when `GUARD` is non-empty: `compose ""`; run `FRAMEWORK_ROOT="$WORK" $TEST_CMD "$GUARD"`
   with its output going to the terminal (not to `$RUNLOG`); keep its status; `rm -rf "$WORK"`;
   `exit` with that status. The stray-script check above it still runs first.

## Task 2 — `--guard` in `check-blueprint.sh`

1. **Arguments**, at the top, before anything is installed: no argument is today's full
   run. `--guard <name>` sets `GUARD=<name>`. Anything else — `--guard` with no name, a
   second name, an unknown option — prints
   `Usage: bash scripts/check-blueprint.sh [--guard <name>]` to stderr and exits 2.
   Strip a trailing `.test.js` and a leading `guards/` from the name, so
   `guards/rule-delivery.test.js` and `rule-delivery` both work.
2. **Move `FRAMEWORK_GUARDS`** (and its comment) above the conformance run, so the
   guard mode can read it. Its value does not change.
3. **`one_guard <name>`**, defined after `cd "$STAGE"` and before the conformance run:
   - When `$STAGE/guards/<name>.test.js` does not exist, print
     `No guard <name>: guards/<name>.test.js is not in HEAD.` to stderr and return 2.
   - When `<name>` is in `FRAMEWORK_GUARDS`: run
     `FRAMEWORK_ROOT="<tree>" TROPIS_EXPECT_FRAMEWORK=1 node --experimental-vm-modules "$NM/.bin/jest" --config "$STAGE/jest.config.js" "guards/<name>.test.js"`,
     where `<tree>` is `$FULL` for `private-material` and `$STAGE` otherwise, with its
     output on the terminal. `run_guard` is defined later and writes to `$RUNLOG`, so
     write the command here; do not reorder `run_guard`.
   - Otherwise: run `check-conformance.sh` with the same `INSTRUCTIONS`, `FIXTURES`,
     `SCRIPTS` and `TEST_CMD` the full run passes it, plus `GUARD=<name>`.
   - Return the guard's status, and before returning print one line: on 0,
     `Guard <name> passed against <where>.`; otherwise `Guard <name> FAILED against <where>.`,
     where `<where>` is `the export of HEAD` (`$STAGE`), `the full copy of HEAD`
     (`$FULL`) or `a clean composed project`.
4. **The flag:** right after `one_guard` is defined, when `GUARD` is set, print
   `Checking <short HEAD> of <repository>: guard <name>` (the full run's opening line, with
   `: guard <name>`), run `one_guard "$GUARD"` and exit with its status. The full run's
   own `Checking …` line stays where it is for the full run.
5. **The full run proves the path.** After the `plant_add` lines and before the verdict,
   add a section:
   ```
   echo
   echo "One guard alone: --guard must run a project guard and a framework guard on a clean tree"
   echo
   ```
   then, for each of `rule-delivery` and `readme-usable`: run `one_guard <name>` with
   its output (the Jest output and its verdict line) sent to `$RUNLOG`; on status 0 print
   `  ok          --guard <name>` and delete nothing else; otherwise `keep_log <name> "one guard alone"`,
   print `  FAILED      --guard <name> fails on a clean tree` and set `framework=1`. Then
   run `one_guard no-such-guard` with its output to `$RUNLOG` and require status 2:
   print `  ok          --guard no-such-guard exits 2`, or
   `  FAILED      --guard no-such-guard exited <status>, not 2` and set `framework=1`.
   The verdict lines are unchanged: a failure here is reported as the framework
   repository's own guards failing.
6. **The usage comment** at the top gains, after `bash scripts/check-blueprint.sh`:
   ```
   #   bash scripts/check-blueprint.sh --guard <name>
   #     runs one guard from guards/, from HEAD, where the full run runs it: a guard in
   #     FRAMEWORK_GUARDS against the export, any other against a clean composed project.
   ```

## Task 3 — `AGENTS.md`

1. Replace the whole bullet that begins `- **To run one source guard alone, stage it the way the self-check does.**`
   (it ends `as the plan for flush-runs-in-a-cloud-session did.`) with exactly:

   ```
   - **To run one source guard alone, run `bash scripts/check-blueprint.sh --guard <name>`.**
     It runs `guards/<name>.test.js` from committed `HEAD` where the self-check runs it,
     in seconds: the framework repository's own guards against the export, every other
     guard against the clean project the self-check composes, its hooks and scripts
     installed. Staging an export by hand is not enough: a guard that reads a project,
     such as `rule-delivery`, finds none there and fails on a clean tree. Commit first. A
     plan that names another command sends its executor to work this out again, as the
     plans for flush-runs-in-a-cloud-session and executor-never-interrupts-its-dispatcher
     did.
   ```
2. In the *Commands* code block, after the `check-blueprint.sh` line, add
   `bash scripts/check-blueprint.sh --guard <name>   # one guard alone, from HEAD`.

## Task 4 — verification, then the handover report

Commit Tasks 1–3 first: every check here reads committed content.

1. `git diff --stat origin/main...HEAD` lists only files in *File Structure*, less
   `feature-catalog.yaml` (which the claim already changed on `main`; it must not appear).
2. `bash scripts/check-blueprint.sh --guard rule-delivery` ends
   `Guard rule-delivery passed against a clean composed project.` and exits 0. Before
   the work this command ran the whole self-check, ignoring the argument.
3. `bash scripts/check-blueprint.sh --guard guards/readme-usable.test.js` ends
   `Guard readme-usable passed against the export of HEAD.`, exit 0;
   `--guard private-material` ends `… against the full copy of HEAD.`, exit 0.
4. `bash scripts/check-blueprint.sh --guard no-such-guard` prints the *No guard* line
   and exits 2; `bash scripts/check-blueprint.sh --guard` and
   `bash scripts/check-blueprint.sh --bogus` print the usage line and exit 2.
5. **The flag reports a failure.** Make a throwaway commit that deletes one line from
   `scripts/capture-at-merge.sh` that `rule-delivery` depends on (or replaces its body
   with `exit 0`), run `--guard rule-delivery`: it must end
   `Guard rule-delivery FAILED against a clean composed project.` and exit non-zero.
   Then `git reset --hard HEAD~1`.
6. `bash scripts/check-blueprint.sh` ends with the *Self-check passed* line, and its
   output contains the three `ok` lines of the *One guard alone* section.
7. `npm --prefix .tropis test` passes.
8. Append to this plan a `## Handover report` with the subsections `### Task completion`,
   `### Verification results`, `### Scope`, `### Judgment calls`,
   `### What the plan got wrong` and `### Outstanding`, filled in with each command's
   actual closing lines and exit status, and the tool versions, operating system and
   architecture. Commit it, run checks 2 and 6 again on that commit, and push the branch.
   Stop.

If a check fails, fix the work and run it again; if it cannot pass as written, say so
under *What the plan got wrong* and stop.

## Traps

- **Every check reads committed content.** A change left in the working tree is not
  what `check-blueprint.sh` exports. The red check in Task 4 step 5 is a throwaway
  commit for that reason.
- **`set -euo pipefail` is on in `check-blueprint.sh`.** Capture a guard's status with
  `set +e` … `set -e` (as the conformance call does) or `if … then … else … fi`; a bare
  failing command ends the script before the verdict line.
- **The `cleanup` trap removes `$STAGE` and `$FULL` on exit.** The guard mode exits
  through it too; leave it in place.
- **`check-conformance.sh` refuses to run when the base fixture carries a `.sh` file.**
  That check stays before the `GUARD` branch.
- **Do not add a guard name to `FRAMEWORK_GUARDS`** or change its value; the `UNLISTED`
  loop depends on it.
- **`AGENTS.md` names other plans by backlog id in plain text**, never as a path in
  backticks: `framework-integrity` fails a backticked path under `docs/` that does not
  exist.

## Handover report

### Task completion

- **Task 1** done: `GUARD` in `scripts/check-conformance.sh`, after the stray-script check
  and `compose()`, before the conformance loop.
- **Task 2** done: argument parsing, `FRAMEWORK_GUARDS` moved above the conformance run
  (value unchanged), `one_guard`, the flag's early exit, the *One guard alone* section,
  the usage comment.
- **Task 3** done: the gotcha replaced verbatim; the *Commands* line added.
- **Task 4** done: every check below; this report; checks 2 and 6 re-run on the report's
  commit; branch pushed.

### Verification results

Run with git 2.43.0, Node.js v22.23.5, Jest 30.5.2 (from `NODE_MODULES` set to the main
checkout's `.self-check/node_modules`, so the self-check did not install its tools again
in the worktree), on Linux x86_64. Checks 1–7 ran on commit `0fa1afb`.

1. `git diff --stat origin/main...HEAD`: `AGENTS.md | 18`, `scripts/check-blueprint.sh | 96`,
   `scripts/check-conformance.sh | 13`, `3 files changed, 112 insertions(+), 15 deletions(-)`
   (before this report's commit). No `feature-catalog.yaml`.
2. `--guard rule-delivery`: `Tests: 181 passed, 181 total`, then
   `Guard rule-delivery passed against a clean composed project.`, exit 0.
3. `--guard guards/readme-usable.test.js`: opening line `… : guard readme-usable`,
   `Tests: 14 passed, 14 total`, `Guard readme-usable passed against the export of HEAD.`,
   exit 0. `--guard private-material`: `Tests: 30 passed, 30 total`,
   `Guard private-material passed against the full copy of HEAD.`, exit 0.
4. `--guard no-such-guard`: `No guard no-such-guard: guards/no-such-guard.test.js is not in HEAD.`,
   exit 2. `--guard` and `--bogus`: `Usage: bash scripts/check-blueprint.sh [--guard <name>]`,
   exit 2 each.
5. Throwaway commit replacing `scripts/capture-at-merge.sh` with `exit 0`, then
   `--guard rule-delivery`: `Tests: 4 failed, 177 passed, 181 total`,
   `Guard rule-delivery FAILED against a clean composed project.`, exit 1. Dropped with
   `git reset --hard HEAD~1`; HEAD back at `0fa1afb`, tree clean.
6. `bash scripts/check-blueprint.sh`: `ok clean baseline`; the section prints
   `ok --guard rule-delivery`, `ok --guard readme-usable`, `ok --guard no-such-guard exits 2`;
   last line `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`,
   exit 0.
7. `npm --prefix .tropis test`: `Test Suites: 13 passed, 13 total`,
   `Tests: 218 passed, 218 total`, exit 0.

Re-run on the commit carrying this report (before a wording-only amend of this
paragraph, then again after it): check 2 ended
`Guard rule-delivery passed against a clean composed project.`, exit 0; check 6 printed
the three `ok --guard` lines and ended with the *Self-check passed* line, exit 0.

### Scope

`AGENTS.md`, `scripts/check-blueprint.sh`, `scripts/check-conformance.sh` and this plan:
all in *File Structure*. Worktree used: `../tropis-one-guard`, branch
`plan/one-guard-recipe-names-framework-root`, from `origin/main` at `9332a4b`.

### Judgment calls

- **`cd /` at the start of `cleanup`.** The first runs of the flag ended with
  `sh: 0: getcwd() failed: No such file or directory` after the verdict line: the trap
  deletes `$STAGE` while the script's working directory is inside it. The line no longer
  appears in the flag's output or the full run's. Not in the plan; the file is in the table.
- **`check-conformance.sh` passes `guards/$GUARD.test.js` to Jest, not the bare name.**
  The bare name is a path pattern, so a name that is a substring of another guard's file
  name would run both. Same outcome for every current guard.
- **Usage errors are checked before anything is installed**, and the name is stripped of
  `guards/` and `.test.js` after parsing; an empty `--guard ""` is a usage error.
- **The flag's opening line** is `Checking <short HEAD> of <checkout path>: guard <name>`,
  printed after `cd "$STAGE"`; the full run's opening line moved below `one_guard`'s
  definition with no change in wording.
- No named source was used; the code is written against these two scripts.

### What the plan got wrong

Nothing that blocked the work. The plan did not foresee the `getcwd` line the cleanup
trap produced once a command could exit while in `$STAGE` (see *Judgment calls*); whether
the full run printed it before this change was not checked.

### Outstanding

- **A self-check failure that passed on a rerun with nothing changed.** On commit
  `85b924d` (this report's first pushed form) the full self-check failed once, at the
  clean baseline:
  `● watch › † reports an ended entry once, then says none is running`
  (`guards/team-member-cli.test.js:688`), where the expected `PARKED: needs a decision`
  line was instead `STOPPED: Sprint: could not fetch the sprint record — error: cannot lock ref 'refs/remotes/origin/tropis/sprint': is at <sha> but expected <sha>`.
  The next full run on the same commit passed, exit 0, as did the two runs on `0fa1afb`
  and `fcfe231` before it. Neither the guard nor `scripts/sprint.mjs` is touched by this
  plan; the race looks like two git fetches of the sprint record racing on one ref, but
  that cause is not verified. The workflow calls this a bug to record in the backlog
  with both runs; this plan forbids editing `feature-catalog.yaml`, so the specifying
  session records it. Same tools and platform as above.
- The backlog item's move to `shipped`, the review record, the pull request and
the merge are the specifying session's.

## Review record

### Checks re-run

All by the specifying session in a Claude Code cloud session, git 2.43, Node.js 22, Linux
x86_64, on `ab063e4`, with `NODE_MODULES` pointing at the main checkout's `.self-check/`.

- `--guard rule-delivery`: `Tests: 181 passed, 181 total`, ends `Guard rule-delivery passed against a clean composed project.`, exit 0.
- `--guard guards/readme-usable.test.js`: `Tests: 14 passed, 14 total`, ends `Guard readme-usable passed against the export of HEAD.`, exit 0.
- `--guard framework-integrity`, one of the eight guards that failed under the old recipe: ends `Guard framework-integrity passed against a clean composed project.`, exit 0.
- `--guard no-such-guard`: the *No guard* line, exit 2. `--guard` alone and `--bogus`: the usage line, exit 2.
- Red check: a throwaway commit replacing `scripts/capture-at-merge.sh` with `exit 0`: `Tests: 4 failed, 177 passed, 181 total`, ends `Guard rule-delivery FAILED against a clean composed project.`, exit 1; the commit was then dropped.
- Diff: `AGENTS.md`, the two scripts and this plan, as the File Structure table says; `feature-catalog.yaml` added by this review.
- The full self-check was not re-run here: the required check `pipeline / gate` runs it (`pipeline/unit.sh`) on the merge commit before anything lands. The executor's three full runs passed with the three *One guard alone* `ok` lines.

### Found

Public exposure: the diff was read for private material; nothing found.

- Two changes beyond the plan, both in listed files and both right: `cd /` at the start of `cleanup()` (the trap deleted the directory the shell stood in, so every run, the full one included, ended with `sh: 0: getcwd() failed`; the specifying session saw that line after its own full run before the plan), and the conformance mode passing `guards/<name>.test.js` to Jest rather than a bare pattern.

### Acceptance criteria

1. `--guard <name>` runs the guard where the self-check runs it, prints its output and exits with its status: the runs above, and the *One guard alone* section, which every self-check runs on `rule-delivery` and `readme-usable`. Automated.
2. An unknown name exits 2 naming the guard: the same section's `no-such-guard` case. Automated.
3. Every self-check run proves the path and fails when it fails: the section sets `framework=1`, which turns the verdict red. Automated.
4. `AGENTS.md` names the one command: read in the diff above.

### Outstanding disposition

- The sprint watch test that failed once and passed on a rerun with nothing changed: backlog item `sprint-watch-test-passes-on-a-rerun`, with both runs in its comment.

### Learnings routed

The gotcha in `AGENTS.md` is itself the routed learning. Nothing else generalises.

### Merged because

The one command runs every guard the old recipe failed on, the self-check proves it on every run, and the red check shows the flag reports a failure.
