# A changed test expectation is proved by running the old test — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a new script, `replay-tests.mjs`, runs the main-branch version of each test a
plan marks `**changes**` against the branch's committed code, through the project's own
unit stage, and reports each as failing or passing with the runner's output, leaving the
plan's checkout as it found it; the planning rule requires that run in the handover and
again at review; and the review-record check refuses a record whose replay shows an old
test passing, or, for a plan dated from 2026-12-14, one with no replay result for a
changed test.

**Backlog item:** `a-changed-test-is-replayed` in `feature-catalog.yaml` (type
improvement, four criteria). No spec: the backlog item and this plan. It builds on
`a-changed-test-says-why` (FW-099), whose plan is
`docs/superpowers/plans/2026-12-10-a-changed-test-says-why.md`: read its review record.

**One plan:** what becomes true is one sentence — a plan's claim that a test's
expectation changed on purpose is observed by running the old test on the new code.

**Model tier: Medium.** Interfaces, output lines and decisions are given; the script and
its tests are written against the repository's own code.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check of the rule change, writes the review record, moves the backlog item to `shipped`
and merges. Stop after Task 7: no pull request, no review record, no edit of
`feature-catalog.yaml` or `docs/backlog-board/bands.yaml`, no merge.

**No manual check is owed:** nothing has a screen.

**What the specifying session verified on 2026-12-13, against `origin/main` at `5d9ec78`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/plan-binding.js` exports `markedTests(markdown, extra)`, returning
  `{ path, mark }` for each test path in a File Structure row whose Change cell starts
  with `**adapts**`, `**changes**` or `**deletes**`, and `testPatternsFrom(settings)`.
  It imports only `./projections.js`.
- `scripts/pipeline.mjs` `runCommand(root, stage, rest)` (around line 1697) accepts
  `--branch`, `--file` and `--titles` for `end-to-end` only: any of them after another
  stage prints `run: <option> is for end-to-end only` and exits 2. With `--file` it sets
  `TROPIS_TEST_FILE` (a regular file inside the project, checked); without it it deletes
  `TROPIS_TEST_FILE` and `TROPIS_TEST_TITLES` from the stage's environment. It runs
  `pipeline/install.sh` first unless `TROPIS_PACKAGES_READY=true` is in its environment,
  and prints `<stage>: empty — no pipeline/<stage>.sh` and exits 0 when the stage script
  is absent. `projectRoot()` is `git rev-parse --show-toplevel` from the working
  directory. Its imports are Node built-ins only.
- `guards/pipeline.test.js`, describe `run end-to-end --file` (around line 1966), has an
  `it.each` whose first row is `[['unit', '--file', 'e2e/one.spec.js'], 'run: --file is
  for end-to-end only']`. Its `project()` helper writes `pipeline/unit.sh` as
  `touch "$PWD/unit-ran.marker"`.
- `scripts/review-records.js` `reviewRecordFindings(root, { pullRequest })` returns
  `{ missing, placeholders, unrouted, tests }`; `tests` holds `<plan>: a review record
  with no Tests changed section` and `<plan>: Tests changed does not name <path>`. The
  section is read from `### Tests changed` to the next `##`/`###` heading, with inline
  code kept. `guards/review-records.test.js` has no case on the `tests` list today.
- Eight merged plans carry `**changes**` rows and review records with no replay line
  (`grep -l '\*\*changes\*\*' docs/superpowers/plans/*.md`), the latest dated
  2026-12-12. Hence the date in decision 6.
- This repository's `pipeline/unit.sh` runs `COVERAGE="$PWD/coverage/unit" bash
  scripts/check-blueprint.sh`, the whole self-check (about 7.5 minutes here), which
  exports committed `HEAD`. `bash scripts/check-blueprint.sh --guard <name>` runs
  `guards/<name>.test.js` alone from committed `HEAD`, in seconds after its first tool
  install into `.self-check/`; an unknown name exits 2.
- `scripts/check-conformance.sh` reads `CASES="${CASES:-…}"`; the review-record cases
  are `missing-review`, `unfilled-placeholder`, `unrouted-learnings`, `tests-unlisted`.
  `fixtures/defects/tests-unlisted/docs/superpowers/plans/2026-01-04-tests-unlisted.md`
  is a complete executed plan with a review record lacking `### Tests changed`.
- `guards/private-material.test.js` allows email addresses at `example.com`.
- `scripts/installed-scripts.txt` lists each shipped script, one per line; the newest
  last line is `dependency-licences.mjs`.
- `RELEASES.md`'s `## [Unreleased]` reads `_Nothing yet._`.
- The highest decision in `framework/DECISIONS.md` is FW-115.

**Decided by the specifying session:**

1. **The replay runs the committed `HEAD` in a throwaway worktree, never in the plan's
   checkout.** It adds a detached worktree of `HEAD` in a new directory under the
   operating system's temporary folder, writes each test's `origin/main` content over it
   there, commits that as a throwaway commit (so a stage that reads committed content,
   like this repository's, sees it), runs the stage, and removes the worktree. The
   plan's checkout — its files, index, `HEAD`, branches, stash and worktree list — is
   never written. Uncommitted changes in the plan's checkout are not replayed; the script
   warns when there are any.
2. **One worktree per test**, so each old test runs against the branch's code alone, with
   every other test as the branch has it.
3. **Through the unit stage, one file at a time.** The script runs
   `node <its own directory>/pipeline.mjs run unit --file <path>` with the worktree as
   working directory. `pipeline.mjs run unit` accepts `--file` (but still not `--titles`
   or `--branch`) and passes `TROPIS_TEST_FILE` to `pipeline/unit.sh`. A unit stage that
   ignores the variable runs its whole suite, which still answers the question, slower.
   The replay removes `TROPIS_PACKAGES_READY`, `TROPIS_TEST_FILE` and
   `TROPIS_TEST_TITLES` from the stage's environment, so the fresh worktree's packages
   are installed by `pipeline/install.sh` where the project has one.
4. **Only `**changes**` rows are replayed.** An `**adapts**` test moves no expectation and
   a `**deletes**` test has nothing on the branch to run against.
5. **The result line is fixed text**, so a record can quote it and a guard can read it:
   `` replay `<path>`: fails — its main-branch version fails on this branch's code (exit <n>) ``
   and
   `` replay `<path>`: passes — its main-branch version passes on this branch's code; correct the plan or the test ``.
6. **The review-record check reads the result lines.** For each `**changes**` test of a
   plan with a review record and a Tests changed section: a section containing
   `` replay `<path>`: passes `` is refused, whatever the plan's date; a section with no
   `` replay `<path>`: fails `` is refused when the plan's file name starts with a date on
   or after `2026-12-14`, or with no date. Earlier plans were reviewed before the replay
   existed and stay as they are.
7. **This repository's `pipeline/unit.sh` honours the selection:** with
   `TROPIS_TEST_FILE` naming `guards/<name>.test.js`, it runs
   `bash scripts/check-blueprint.sh --guard <name>`; otherwise the whole self-check, as
   today.
8. **One decision record**, the next free FW number (FW-116 unless taken), for
   decisions 1, 3, 4 and 6.

## Delivers

`a-changed-test-is-replayed`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-replay -b plan/a-changed-test-is-replayed origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/`, `.tropis/`,
  `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Every existing
  test file this plan edits is marked below; keep to the mark.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
  The throwaway commit's identity is `tropis-replay` / `replay@example.com`.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the backlog item sets them)

1. A script runs the main-branch version of each test a plan marks changes against the
   branch's code, through the project's own unit stage script and without reading the
   test, and reports each as failing or passing with the runner's output.
2. The script leaves the plan's checkout as it found it.
3. The planning rule requires that run for every changes row, its output in the
   handover, and the reviewer running it again; the review record's Tests changed
   section records each result.
4. A changes test whose old version passes on the new code stops the merge until the
   plan or the test is corrected.

| Criterion | Evidence |
|---|---|
| 1 | `guards/replay-tests.test.js` (an old test that fails, one that passes, the runner's output printed); `guards/pipeline.test.js` (`run unit --file` passes the selection) |
| 2 | `guards/replay-tests.test.js` (status, `HEAD`, branches, stash, worktree list and a dirty file the same after a run) |
| 3 | `rules/planning.md`; the fresh-agent check, at review |
| 4 | `guards/review-records.test.js` cases; defect fixture `replay-passes` caught by `review-record` |

## The change

### `scripts/pipeline.mjs`

In `runCommand`: `--file` is accepted after `unit` as after `end-to-end`; `--branch` and
`--titles` stay end-to-end only. The refusal for `--file` after any other stage becomes
`run: --file is for unit and end-to-end only`; the refusals for `--branch` and
`--titles` keep their text. `--titles` after `unit` still says
`run: --titles is for end-to-end only`. Update the JSDoc: `--file` selects one test of the
unit or end-to-end stage.

### `scripts/replay-tests.mjs` (new)

First line `#!/usr/bin/env node`, second line
`// Shared machinery: no part of this file is project-owned.`, then a module docstring in
the style of `scripts/closing-issues.mjs` (usage, what it does, exits). Node built-ins
and `./plan-binding.js` only.

`usage: replay-tests.mjs <plan>` — `<plan>` a path to a plan file, relative to the
working directory or absolute.

1. Resolve the repository root with `git rev-parse --show-toplevel` from the working
   directory. Read the plan; read `.tropis/project.json` at the root for
   `testPatternsFrom` (absent or unparseable → `[]`). The tests to replay are the
   distinct paths of `markedTests(plan, extra)` whose mark is `changes`, in plan order.
2. None: print `replay: the plan marks no test **changes**; nothing to replay` and exit 0.
3. Before running anything, exit 2 with one line on stderr starting `replay-tests: ` when:
   `origin/main` cannot be read (`git rev-parse --verify origin/main^{commit}`); a path is
   not a file on `origin/main` (`git cat-file -e origin/main:<path>`): `` replay-tests:
   `<path>` is marked **changes** but is not on the main branch ``; `pipeline/unit.sh` is
   not in `HEAD` (`git cat-file -e HEAD:pipeline/unit.sh`): `replay-tests: HEAD has no
   pipeline/unit.sh, so there is no unit stage to replay a test through`.
4. When `git status --porcelain --untracked-files=no` prints anything, print on stderr
   `replay-tests: the checkout has uncommitted changes; replaying HEAD <short sha> without
   them` and go on.
5. For each path, in order:
   - print `replay: running the main-branch version of <path> through pipeline/unit.sh`;
   - `mkdtemp` a directory under `os.tmpdir()` named `tropis-replay-*`, and
     add a detached worktree of `HEAD` at `<dir>/tree` from the root (git's `worktree
     add` subcommand with `--detach`; see *Traps* for why the plan does not spell the
     command out);
   - write `git show origin/main:<path>` (as a Buffer, byte for byte) to `<path>` in the
     worktree, creating its folder if needed; then in the worktree
     `git -c user.name=tropis-replay -c user.email=replay@example.com -c commit.gpgsign=false commit -q --no-verify --allow-empty -a -m "replay <path>"`
     (`--allow-empty` covers a test identical on both sides);
   - run `node <this script's directory>/pipeline.mjs run unit --file <path>` with the
     worktree as working directory, stdin ignored and stdout and stderr inherited, so the
     runner's output appears in order, with the environment described in decision 3;
   - in a `finally`, always: `git worktree remove --force <dir>/tree` from the root, then
     `rmSync(<dir>, { recursive: true, force: true })` and `git worktree prune`;
   - print the result line of decision 5, with the stage's exit status; a status of 0 is
     `passes`, anything else `fails`.
6. After the last test print an empty line, `replay of <plan path as given> at <short
   HEAD>:` and each result line again, in order.
7. Exit 1 when any test passes, else 0. Anything else not understood (no argument, more
   than one, an unreadable plan): the usage or the reason on stderr, exit 2.

The script never reads the content of a test, only moves it.

### `scripts/installed-scripts.txt`

Add `replay-tests.mjs` as a new last line.

### `pipeline/unit.sh`

```bash
#!/usr/bin/env bash
# The framework's self-check: the source folders checked as the next release.
# It also leaves Jest's coverage report of the clean baseline in coverage/unit/.
# With TROPIS_TEST_FILE naming one guard, as replay-tests.mjs passes it, it runs that
# guard alone from committed HEAD.
set -euo pipefail
case "${TROPIS_TEST_FILE:-}" in
  guards/*.test.js)
    name="${TROPIS_TEST_FILE#guards/}"
    exec bash scripts/check-blueprint.sh --guard "${name%.test.js}"
    ;;
esac
COVERAGE="$PWD/coverage/unit" bash scripts/check-blueprint.sh
```

### `scripts/review-records.js`

Export `REPLAY_FROM = '2026-12-14'`. In `reviewRecordFindings`, where the Tests changed
section is read, after the naming check, for each marked test whose mark is `changes`:

- the section contains `` replay `<path>`: passes `` → `tests` gains
  `` <plan>: the main-branch version of <path> passes on the new code; correct the plan or the test and replay it ``;
- otherwise, when replay is owed (decision 6: the file name's leading `YYYY-MM-DD-` is
  absent or `>= REPLAY_FROM`) and the section does not contain `` replay `<path>`: fails ``
  → `` <plan>: Tests changed has no replay result for <path>; run replay-tests.mjs and quote its line ``.

Update the docstring's list for `tests`.

### `guards/replay-tests.test.js` (new)

`// Level: unit` and a docstring, as the other guards start. Build each case in a
temporary git repository with a bare `origin` (see `guards/review-records.test.js` and
`guards/closing-issues.test.js` for the empty-config, identity and temp-dir pattern):

- `pipeline/unit.sh`: `bash "$TROPIS_TEST_FILE"` (it runs the selected test; nothing
  in it reads the test's content);
- `src/value.txt` holding `1`; `tests/value.test.sh`: `test "$(cat src/value.txt)" = 1 || { echo "expected 1, got $(cat src/value.txt)"; exit 1; }`;
- commit, push to `origin` `main`, fetch, then on a branch commit `src/value.txt` = `2`,
  the test expecting `2`, and a plan file whose File Structure has the row
  `` | `tests/value.test.sh` | **changes** — stops holding: the value is 1; allowed by: criterion 1 | ``.

Run the script as `node <repo root>/scripts/replay-tests.mjs <plan>` with the temporary
repository as working directory (the script finds `pipeline.mjs` beside itself). Cases,
each with a `covers` tag:

- `// covers unit: a-changed-test-is-replayed#1` — the old test fails: exit 0, stdout
  contains `expected 1, got 2` (the runner's output) and
  `` replay `tests/value.test.sh`: fails ``.
- `#1` — a loosened test passes: the branch keeps `src/value.txt` = `1` but rewrites the
  test (say, `test -f src/value.txt`) and marks it changes: exit 1, stdout contains
  `` replay `tests/value.test.sh`: passes ``.
- `#1` — no changes row (the row marked `**adapts**`): exit 0, the "nothing to replay"
  line, and `pipeline/unit.sh` never ran (have it touch a marker outside the repository
  first, and check the marker is absent).
- `#1` — a changes path not on `origin/main`: exit 2, stderr names it, nothing ran.
- `#1` — no `pipeline/unit.sh` in `HEAD`: exit 2.
- `// covers unit: a-changed-test-is-replayed#2` — before a run, leave a tracked file
  modified and an untracked file present; record `git status --porcelain`,
  `git rev-parse HEAD`, `git branch --list`, `git stash list`, `git worktree list
  --porcelain` and the modified file's content; after the run each is the same, and no
  `tropis-replay-*` directory created by the run remains under the temporary folder (set
  `TMPDIR` to a directory of the test's own and check it is empty afterwards). Stderr
  contains `uncommitted changes`.
- `#2` — the same holds after a run whose stage fails and after one whose old test
  passes.

### `guards/pipeline.test.js` — **changes** the `it.each` `refuses %j with exit 2 and runs nothing` in describe `run end-to-end --file`: stops holding: `run unit --file` is refused as `run: --file is for end-to-end only`; allowed by: criterion 1

That row becomes `[['sanity', '--file', 'e2e/one.spec.js'], 'run: --file is for unit and
end-to-end only']`; every other row stays. Add one case to the describe, with
`// covers unit: a-changed-test-is-replayed#1`: a project whose `pipeline/unit.sh`
records `${TROPIS_TEST_FILE-unset}|${TROPIS_TEST_TITLES-unset}` into `seen.txt`;
`run unit --file e2e/one.spec.js` exits 0 and records `e2e/one.spec.js|unset`, and
`run unit` with `TROPIS_TEST_FILE` inherited from the environment records `unset|unset`.

### `guards/review-records.test.js` — **adapts**: cases added on the `tests` list; no existing expectation moves

Cases with `// covers unit: a-changed-test-is-replayed#4`, using the file's helpers, on a
plan whose File Structure marks `src/thing.test.js` `**changes**` with both labels and
whose review record has a Tests changed section naming it:

- named `2026-12-14-a.md`, the section quoting `` replay `src/thing.test.js`: fails — … ``:
  `tests` is `[]`;
- the same with `` replay `src/thing.test.js`: passes — … ``: one entry naming the path
  and `passes on the new code`;
- named `2026-12-13-a.md` with no replay line: `[]`; named `2026-12-14-a.md` or
  `a.md` with none: one entry `has no replay result for src/thing.test.js`;
- named `2026-12-01-a.md` with a passes line: still refused.

### Defect fixture `replay-passes`, and `scripts/check-conformance.sh`

`fixtures/defects/replay-passes/docs/superpowers/plans/2027-01-05-replay-passes.md`: copy
`fixtures/defects/tests-unlisted/…/2026-01-04-tests-unlisted.md` and change it so the
row marks `src/thing.test.js` `**changes** — stops holding: the thing is one; allowed by:
criterion 1`, and its review record has a `### Tests changed` section naming
`` `src/thing.test.js` `` with the line
`` replay `src/thing.test.js`: passes — its main-branch version passes on this branch's code; correct the plan or the test ``.
Add `replay-passes:review-record` to `CASES` beside `tests-unlisted:review-record`.

### `rules/planning.md`

1. In *The File Structure table is a claim about the repository, not about the diff*,
   directly after the paragraph that ends `` `.tropis/project.json`. `` (the one starting
   `` A `**changes**` or `**deletes**` row also says ``), add one blank line and:

```markdown
**A `**changes**` row is proved by running the old test on the new code.** Saying that
an expectation stopped holding is a claim; `node .tropis/scripts/replay-tests.mjs
<plan>` observes it. It runs the main-branch version of each test the plan marks
`**changes**` against the branch's committed code, one at a time, through the project's
unit stage, which receives the file in `TROPIS_TEST_FILE`, and leaves the checkout as
it found it. Each old test must fail, and on the expectation its row says stops
holding. One that passes was changed for nothing, or the code does not do what the plan
says: the merge waits until the plan or the test is corrected and the replay is run
again. One that also fails elsewhere shows a change the plan did not declare. The
executor runs it once the work is committed and puts its output in the handover's
Verification results; the reviewer runs it again.
```

2. In *Every review leaves a record*, at the end of the `- **Tests changed**` bullet
   (after `a record without the section, or one that leaves out a marked test.`), add,
   in the same bullet and indent:

```markdown
  For each `changes` file, also quote the line your own replay printed for it,
  `` replay `<path>`: fails — … ``, and say whether it failed on the expectation the
  row named. The check refuses a record quoting `` replay `<path>`: passes ``, and,
  for a plan dated from 2026-12-14, one with no replay line for a `changes` file.
```

### `framework/DECISIONS.md`

Append after the last entry, in the format of the entries above (read the last one
first): `## FW-116: A changed test is replayed against the new code, and a record whose
old test passes is refused` (the next free number). Context: the backlog item's value;
FW-099 made a changed test declared but not observed. Decision: decisions 1, 3, 4 and 6.
Alternatives rejected: swapping the old test into the plan's own checkout and restoring
it (a crash or interrupt leaves the checkout changed, and a stage that reads committed
content would not see it); reading the test to run only the changed case (a parser per
test language, and the item asks for no reading); replaying `**deletes**` rows (nothing
on the branch to run them against); requiring a replay line in every record (eight
merged plans were reviewed before the replay existed). Consequences: a unit stage that
ignores `TROPIS_TEST_FILE` replays through its whole suite; a stage that needs packages
installs them in each throwaway worktree through `pipeline/install.sh`; uncommitted work
is not replayed. Built by the backlog item `a-changed-test-is-replayed`.

### `templates/README.md`

Directly after the paragraph that ends ``Locally,
`node .tropis/scripts/pipeline.mjs run end-to-end --file <path>` runs the same
selection.``, add a paragraph: `node .tropis/scripts/pipeline.mjs run unit --file <path>`
gives `pipeline/unit.sh` the same `TROPIS_TEST_FILE`; pass it to your test tool so one
file runs, as a stage that ignores it runs its whole suite. `node
.tropis/scripts/replay-tests.mjs <plan>` uses it to run the main-branch version of each
test a plan marks `**changes**` on the branch's committed code, each in a throwaway
worktree with its packages installed by `pipeline/install.sh`, and reports whether each
old test still passes; a plan's handover and its review record quote its result lines.
Then run `bash scripts/check-blueprint.sh --guard operator-page-closeout`.

### `RELEASES.md`

Under `## [Unreleased]`, replace `_Nothing yet._` (or, if other entries are there, add to
`### What you can now do`, creating it if absent):

```markdown
### What you can now do

- **A test a plan says it changes is run in its old form on the new code.** `node .tropis/scripts/replay-tests.mjs <plan>` runs the main-branch version of each test the plan marks **changes** through your unit stage, which now receives the file in `TROPIS_TEST_FILE` (`pipeline.mjs run unit --file <path>`); each must fail. The handover and the review record quote its results, and the review-record check refuses a record whose old test passes. Pass `TROPIS_TEST_FILE` to your test tool in `pipeline/unit.sh`, or each replay runs your whole unit suite.
```

## Traps

- **The self-check reads `HEAD` only.** Commit before each run; run one guard with
  `bash scripts/check-blueprint.sh --guard <name>`.
- **`guards/pipeline.test.js` is a `**changes**` row of this plan**, so Task 6 replays it
  with the new script: its old version must fail on the new code (the old `unit --file`
  row expects a refusal that no longer happens). That replay goes through this
  repository's `pipeline/unit.sh` with `--guard pipeline`, so it needs the Task 3 change
  committed first, and installs the self-check's tools into the throwaway worktree.
- **The replay script runs `pipeline.mjs` from its own directory.** Run it as
  `node scripts/replay-tests.mjs …` here: the installed `.tropis/scripts/pipeline.mjs`
  refuses `run unit --file` until a release is installed.
- **Do not commit in the plan's checkout from the script, and never `git stash`.**
  The throwaway commit lives only in the temporary detached worktree.
- **`git worktree remove` refuses a worktree with untracked files** unless `--force`.
- **The plan check refuses any worktree-creating command written out in a plan outside
  its Repositories table**, which is why step 5 of the replay describes it in words.
- **The commit hook regenerates `docs/backlog-board/BOARD.md`** when `covers` lines land;
  commit the regenerated board with the commit that caused it.
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*. If a guard demands a change to a file not listed, stop and hand back
  with its output, unless it is a one-line mechanical consequence of this plan; then add
  a row for it and say so in the handover.

## File Structure

| File | Change |
|---|---|
| `scripts/replay-tests.mjs` | new: the replay |
| `scripts/installed-scripts.txt` | lists `replay-tests.mjs` |
| `scripts/pipeline.mjs` | `run unit --file` |
| `scripts/review-records.js` | replay results in Tests changed |
| `pipeline/unit.sh` | runs one guard when `TROPIS_TEST_FILE` names one |
| `guards/replay-tests.test.js` | new: the script's tests |
| `guards/pipeline.test.js` | **changes** — stops holding: `run unit --file` is refused as `run: --file is for end-to-end only`; allowed by: criterion 1. Plus one case added |
| `guards/review-records.test.js` | **adapts** — cases added on the `tests` list; no existing expectation moves |
| `fixtures/defects/replay-passes/docs/superpowers/plans/2027-01-05-replay-passes.md` | new |
| `scripts/check-conformance.sh` | the `replay-passes` case |
| `rules/planning.md` | the replay paragraph, and the replay line in Tests changed |
| `framework/DECISIONS.md` | FW-117 (FW-116 was taken at rebase) |
| `templates/README.md` | `run unit --file` and the replay |
| `RELEASES.md` | one bullet |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when `covers` lines land |
| `docs/superpowers/plans/2026-12-13-a-changed-test-is-replayed.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

Doc closeout, decided by the specifying session: the rule paragraphs, the decision
record, the operator-guide paragraph and the release note are the closeout. The
fresh-agent check the rule change owes is the specifying session's, at review.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — `run unit --file`, test first

Change `guards/pipeline.test.js` as above. Commit. Run
`bash scripts/check-blueprint.sh --guard pipeline`: expected red on the changed row and
the new case only; paste the `Tests:` line. Change `scripts/pipeline.mjs`. Commit. Run
again: green; paste.

### Task 2 — The replay script, test first

Write `guards/replay-tests.test.js` and add `replay-tests.mjs` to
`scripts/installed-scripts.txt`. Commit. `--guard replay-tests`: red (the script is
missing); paste. Write `scripts/replay-tests.mjs`. Commit. `--guard replay-tests`: green;
paste. Red check: a throwaway commit that skips the `finally` cleanup; `--guard
replay-tests` must fail on a `#2` case; paste, then drop the commit
(`git reset --hard HEAD~1`).

### Task 3 — This repository's unit stage

Change `pipeline/unit.sh`. Commit. Run
`TROPIS_TEST_FILE=guards/today.test.js bash pipeline/unit.sh` and paste its last line
(expected: the one-guard pass line for `today`).

### Task 4 — The review record

Add the `guards/review-records.test.js` cases, the `replay-passes` fixture and its
`CASES` entry. Commit. `--guard review-records`: red on the new cases; paste. Change
`scripts/review-records.js`. Commit. `--guard review-records` and `--guard
review-record`: green; paste. Then
`CASES='replay-passes:review-record' bash scripts/check-conformance.sh` (or the full
self-check if that does not run alone): the fixture is `caught`; paste.

### Task 5 — The words

`rules/planning.md`, `framework/DECISIONS.md`, `templates/README.md`, `RELEASES.md`.
Commit. `--guard operator-page-closeout` and `--guard framework-integrity`; paste.

### Task 6 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` (paste the last line),
   `npm --prefix .tropis test` (paste the `Tests:` line), `git diff --stat
   origin/main...HEAD` (paste; every file in *File Structure*).
2. `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-13-a-changed-test-is-replayed.md`:
   expected exit 0, the summary line `` replay `guards/pipeline.test.js`: fails — … ``,
   and above it the runner's output naming the failing `unit --file` case. Paste the
   summary and the failing test's name. If it passes, stop and hand back: the plan or
   the test is wrong. Then `git status --porcelain` and `git worktree list`: unchanged.
3. Append `## Handover report` with the six sections the planning rule names (Task
   completion; Verification results, each command, its output, and the tool, version,
   operating system and architecture, never the computer's name; Scope, with the
   worktree path; Judgment calls; What the plan got wrong; Outstanding: no screen, so no
   developer check; the fresh-agent check, the review record and the move to `shipped`
   are the specifying session's). Commit, run the self-check again on that commit, and
   `git push -u origin plan/a-changed-test-is-replayed`. Do not open a pull request.

## Handover report

### Task completion

- Task 0 — done. `npm --prefix .tropis ci`; `git status --porcelain` printed nothing.
  git 2.43.0, node v22.23.5, Linux x86_64 (a Claude Code cloud container).
- Task 1 — done: test commit `46c8fe9`, code commit `9d735d2`.
- Task 2 — done: test commit `ec7a4be`, script commit `29878ee`; red check made as a
  throwaway commit and dropped with `git reset --hard HEAD~1`.
- Task 3 — done: `c2034a8`.
- Task 4 — done: test and fixture commit `7843d14`, code commit `2729e96`. The
  conformance run alone could not run (below); the full self-check shows the fixture
  caught.
- Task 5 — done: `46bbc1a`.
- Task 6 — done: this report; the branch pushed. No pull request, no review record, no
  edit of `feature-catalog.yaml` or `docs/backlog-board/bands.yaml`.

### Verification results

Every run below: git 2.43.0, node v22.23.5, Jest 30.5.2 (the self-check's tools), on
Linux x86_64, in a Claude Code cloud container.

- Task 1, red: `bash scripts/check-blueprint.sh --guard pipeline` →
  `Tests:       2 failed, 351 passed, 353 total`, the failures
  `run end-to-end --file › gives the unit stage the file, and removes an inherited selection without it`
  and `run end-to-end --file › refuses ["sanity","--file","e2e/one.spec.js"] with exit 2 and runs nothing`.
- Task 1, green: same command → `Tests:       353 passed, 353 total`.
- Task 2, red: `--guard replay-tests` → `Tests:       9 failed, 9 total` (no script).
- Task 2, green: `--guard replay-tests` → `Tests:       9 passed, 9 total`.
- Task 2, red check (the `finally` cleanup removed in a throwaway commit):
  `Tests:       3 failed, 6 passed, 9 total`, the three `#2` cases
  (`leaves the checkout as it found it, and warns that uncommitted changes are not replayed`,
  `… after a run whose stage fails`, `… after a run whose old test passes`). Dropped.
- Task 3: `TROPIS_TEST_FILE=guards/today.test.js bash pipeline/unit.sh` → last line
  `Guard today passed against a clean composed project.`
- Task 4, red: `--guard review-records` → `Tests:       4 failed, 11 passed, 15 total`
  (the four refusing cases; the two accepting cases hold before the change, as they
  should).
- Task 4, green: `--guard review-records` → `Tests:       15 passed, 15 total`;
  `--guard review-record` → `Tests:       4 passed, 4 total`.
- Task 4, conformance: `CASES='replay-passes:review-record' bash scripts/check-conformance.sh`
  → `CANNOT RUN  replay-passes          review-record fails on the clean project, so its
  failure proves nothing`, and the clean baseline failed with `npm error enoent Could not
  read package.json` at the worktree root: run alone it has no composed project. In the
  full self-check: `caught      replay-passes          review-record`.
- Task 5: `--guard operator-page-closeout` → `Tests:       5 passed, 5 total`;
  `--guard framework-integrity` → `Tests:       1 passed, 1 total`.
- Task 6, on `46bbc1a`: `bash scripts/check-blueprint.sh` → last line
  `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- `npm --prefix .tropis test` → `Tests:       294 passed, 294 total`.
- `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-13-a-changed-test-is-replayed.md`
  → exit 0. The runner's output names the failing case
  `run end-to-end --file › refuses ["unit","--file","e2e/one.spec.js"] with exit 2 and runs nothing`
  (`Expected: 2`, `Received: 0`), then `Tests:       1 failed, 351 passed, 352 total`,
  `Guard pipeline FAILED against a clean composed project.`, and the summary:

  ```
  replay of docs/superpowers/plans/2026-12-13-a-changed-test-is-replayed.md at 46bbc1a:
  replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  ```

  It fails on the expectation the row names, and on nothing else. Before and after it,
  `git status --porcelain` printed the same (nothing) and `git worktree list` the same two
  worktrees; no `tropis-replay-*` directory remained under `/tmp`.

### Scope

`git diff --stat origin/main...HEAD` before this report:

```
 RELEASES.md                                        |   4 +-
 docs/backlog-board/BOARD.md                        |   8 +-
 .../superpowers/plans/2027-01-05-replay-passes.md  |  55 ++++++
 framework/DECISIONS.md                             |  49 ++++++
 guards/pipeline.test.js                            |  15 +-
 guards/replay-tests.test.js                        | 192 +++++++++++++++++++++
 guards/review-records.test.js                      |  45 +++++
 pipeline/unit.sh                                   |   8 +
 rules/planning.md                                  |  16 ++
 scripts/check-conformance.sh                       |   1 +
 scripts/installed-scripts.txt                      |   1 +
 scripts/pipeline.mjs                               |  11 +-
 scripts/replay-tests.mjs                           | 155 +++++++++++++++++
 scripts/review-records.js                          |  27 ++-
 templates/README.md                                |   8 +
 15 files changed, 585 insertions(+), 10 deletions(-)
```

Every file is in the File Structure table; this report adds the plan file, also listed.
`docs/backlog-board/BOARD.md` was regenerated by the commit hook as `covers` lines
landed. Worktree used: `/home/user/tropis-replay`, on `plan/a-changed-test-is-replayed`
from `origin/main` at `6a800fc`.

Provenance: the script and tests were written against this repository's own code
(`scripts/plan-binding.js`, `scripts/pipeline.mjs`, the patterns of
`scripts/closing-issues.mjs` and `guards/closing-issues.test.js`); no outside source.

### Judgment calls

- **The replay's git calls run with `core.hooksPath=/dev/null`.** Worktrees share the
  plan checkout's hooks, and this repository installs `post-checkout` and `post-commit`
  hooks that `--no-verify` does not skip. They would run in the throwaway worktree; none
  of them belongs there.
- **`git add -- <path>` before the throwaway `commit -a`.** `-a` stages only tracked
  files, so a test the branch removed from its tree would otherwise not be committed.
- **A failure to prepare the worktree (add, read `origin/main:<path>`, commit) exits 2
  with a `replay-tests:` line**, never a `fails` result: otherwise a setup error would
  read as the old test failing, which is the result a record needs. The worktree is
  still removed in the `finally`.
- **One more `#1` case than the plan listed:** no argument, two arguments and an
  unreadable plan each exit 2 and run nothing, as step 7 of the script's description
  says.
- **The `#2` case with a failing stage** has `pipeline/unit.sh` itself exit 7 on the
  branch; the result is `fails` with exit 0, as decision 5 implies.
- **The `pipeline.mjs` refusal for `--file`** is a separate branch from the one for
  `--branch`/`--titles`, so `run unit --titles x` still says
  `run: --titles is for end-to-end only` (its row in the `it.each` is unchanged and
  green).

### What the plan got wrong

- The header says "Stop after Task 7"; the plan has Tasks 0–6, and the dispatch prompt
  said Task 6. Stopped after Task 6.
- Task 4's `CASES='replay-passes:review-record' bash scripts/check-conformance.sh` does
  not run alone in this repository: it needs the composed project the self-check passes
  it, so the clean baseline fails on a missing `package.json` and the case reports
  `CANNOT RUN`. The plan's fallback, the full self-check, shows it `caught`.
- Nothing else: every claim in *What the specifying session verified* held.

### Outstanding

- No screen, so no developer check.
- The fresh-agent check of the `rules/planning.md` change, the review record (with its
  Tests changed section for `guards/pipeline.test.js` and `guards/review-records.test.js`;
  this plan is dated 2026-12-13, so the replay line is not yet enforced for it, though
  the line above can be quoted), and the move to `shipped` are the specifying session's.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22.23.5 on Linux x86_64, in a Claude Code
cloud session, on the executor's handover commit `a3a5dd2` unless said otherwise:

- `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-13-a-changed-test-is-replayed.md`:
  exit 0, `` replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``.
  The runner's output names one failing case, `run end-to-end --file › refuses
  ["unit","--file","e2e/one.spec.js"] with exit 2 and runs nothing` (`Tests: 1 failed,
  351 passed, 352 total`): the expectation the row says stops holding, and nothing else.
  Afterwards `git status --porcelain` printed nothing, `git worktree list` was unchanged
  and no `tropis-replay-*` folder was left in the temporary folder.
- `bash scripts/check-blueprint.sh --guard replay-tests`: `Tests: 9 passed, 9 total`.
- Re-broken with a throwaway commit making `reviewRecordFindings` ignore a quoted passing
  replay, then `--guard review-records`: `Tests: 2 failed, 13 passed, 15 total`. Dropped.
- After the rebase on `origin/main` and the move to `shipped`: `bash
  scripts/check-blueprint.sh` exit 0 in 11m46s, `caught      replay-passes
  review-record`, last line `Self-check passed: every guard caught its defect, the clean
  baseline passed, and the framework repository's own guards passed.`;
  `npm --prefix .tropis test`: `Tests: 297 passed, 297 total`.
- `git diff --stat origin/main...HEAD`: every file is in *File Structure*.
- The diffs of `scripts/replay-tests.mjs`, `scripts/pipeline.mjs`,
  `scripts/review-records.js` and `pipeline/unit.sh` read against *The change*: the
  throwaway worktree, the fixed result lines, the date rule and the one-guard unit stage
  behave as decisions 1 to 7 say. The executor's judgment calls (hooks off in the
  throwaway worktree, `git add` before `commit -a`, setup failures exiting 2) are
  accepted: each keeps a replay from reading as a result it is not.

**Fresh-agent check (criterion 3, the change to `rules/planning.md`).** The `claude` CLI
(Claude Code 2.1.346) is not signed in inside this container, so the probe ran as a
subagent of this session on Claude Opus 5.5, the Large tier's model, in a scratch copy of
the branch whose `.claude/rules/planning.md` was the source rule under the installed
header and whose `.tropis/scripts/` held the new script. The prompt said it was a probe
to be discarded, described an invented backlog item whose one criterion makes
`today.js` fall back to UTC instead of throwing, asked for the plan, and asked what the
executor and the reviewer would run and record about the changed test and what follows
if its old version passed. It did not mention the replay. It read `planning.md`, marked
`guards/today.test.js` `**changes**` with both labels, put
`node .tropis/scripts/replay-tests.mjs <plan>` in the plan's verification task once the
work is committed with its output in the handover, said the reviewer runs it again and
quotes `` replay `guards/today.test.js`: fails — … `` in Tests changed saying whether it
failed on the named expectation, and that a passing old test holds the merge and is
refused by the review-record check. The clause reached it and was followed. It noted the
export has no `AGENTS.md` (export-ignored by design) and that a plan dated after today
fails `catalog-drift`, which the prompt's invented date caused; neither is this change's.

### Found

Public exposure: the diff was read for private material; nothing found.

At the rebase, `framework/DECISIONS.md` and `RELEASES.md` conflicted with
plain-english-requests-reach-the-right-command, which landed first and took FW-116. Both
sides were kept: this plan's decision is FW-117, and the references in
`scripts/replay-tests.mjs`, `scripts/review-records.js` and
`guards/replay-tests.test.js` were renumbered. `BOARD.md` was rebuilt.

### Tests changed

- `guards/pipeline.test.js` — **changes**. Stops holding: `run unit --file` is refused
  as `run: --file is for end-to-end only`; allowed by: criterion 1. My replay:
  `` replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``,
  on that expectation alone (the one failing case above). The diff also adds one case.
- `guards/review-records.test.js` — **adapts**. Read on its own, its diff only adds
  cases on the `tests` list; it removes or edits no line, so no expectation moves.

### Outstanding disposition

None. The change has no screen, so there is no developer check. The fresh-agent check is
recorded above.

### Learnings routed

Nothing generalises beyond the plan: the FW number race at rebase is already in the
project's delivery notes, and the plan's "Stop after Task 7" slip was a typo.

### Merged because

The old version of a test a plan says it changes now runs on the branch's code and must
fail, its line is quoted in the record and read by the review-record check, and the
first replay, of this plan's own changed test, failed on exactly the expectation the plan
named.
