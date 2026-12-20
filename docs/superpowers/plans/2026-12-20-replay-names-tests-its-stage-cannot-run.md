# The replay says when a changed test is not one its stage runs — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `replay-tests.mjs` replays through the unit stage only the tests the unit stage
runs. A project lists the tests of its other stages in its own `pipeline/` folder; for a
`**changes**` test one of those lists matches, the replay prints that the test is not
replayable here and runs nothing. The review-record check accepts that line only for
such a test, and only beside a line naming a run of the test's own stage in which the
old test failed on the new code. A quoted replay that passed is refused as today.

**Backlog item:** `replay-names-tests-its-stage-cannot-run` in `feature-catalog.yaml`
(type bug, five criteria). Raised by adopter-053214's upstream flush of 2026-12-20: on
its first plan after taking the replay, a changed browser test went through the unit
stage, whose runner never loads a browser spec, so the stage exited 0 and the replay
reported that the old test passes without having run it. The review-record check then
refused the record, and the only way past was to quote a failing replay nobody had
observed. It amends FW-117.

**One plan:** what becomes true is one sentence — the replay and the review-record check
tell a test the unit stage runs from one it does not, by the project's own lists.

**Model tier: Medium.** The functions, the result lines, the messages and the test cases
are given; the code is written against the repository's own, and the executor debugs
inside that approach.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check on the rule sentence, writes the review record, moves the backlog item to `shipped`
and merges. Stop after Task 4: no pull request, no review record, no edit of
`feature-catalog.yaml` or `docs/backlog-board/bands.yaml` by hand, no merge.

**Merges after:** licence-exception-names-its-licence

**Manual check owed:** none. Nothing here has a screen; the behaviour is a command's
output and a check's findings, covered by tests against temporary repositories.

**What the specifying session verified on 2026-12-20, against `origin/main` at `beff063`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/replay-tests.mjs` `main` collects the plan's `**changes**` paths with
  `markedTests`, refuses (exit 2) a path absent from `origin/main`, then refuses when
  `HEAD` has no `pipeline/unit.sh`, then calls `replayOne(root, path)` for every path,
  which runs `pipeline.mjs run unit --file <path>` in a throwaway worktree. Each result is
  one line built by `fails(path, status)` or `passes(path)`; the summary repeats the
  lines; the exit is 1 when any line contains `` `: passes — ``, else 0.
- `scripts/pipeline.mjs` has no notion of which stage runs a test: a stage is the script
  `pipeline/<stage>.sh`. Its only path selection is `pipeline/prose.txt`, read by
  `readProse(root)` and matched by the exported `matchesProse(path, proseText)`: blank
  and `#` lines ignored, a line ending in `/` is a folder and everything under it, `*`
  stays inside one path segment and `**` crosses them, a line starting with `!`
  re-includes, the last matching line wins, and a missing file (`null`) matches nothing.
  `STAGES` is `framework, sanity, unit, integration, end-to-end, deploy`. The file ends
  with a guard so that importing it runs nothing.
- `scripts/review-records.js` `reviewRecordFindings(root, { pullRequest })`: for each
  `**changes**` test of a plan with a Tests changed section, a section containing
  `` replay `<path>`: passes `` is refused; otherwise, for a plan that owes replay lines
  (`replayOwed(name, owedFrom)`), a section without `` replay `<path>`: fails `` is
  refused with `<plan>: Tests changed has no replay result for <path>; run
  replay-tests.mjs and quote its line`. It imports nothing from `pipeline.mjs`;
  `pipeline.mjs` imports it dynamically, inside `runCommand`, so a static import the
  other way closes no loop at load.
- `guards/replay-tests.test.js` builds a clone with `repo({ branch, unit })`, whose unit
  stage touches `$MARKER` and runs `$TROPIS_TEST_FILE`; `branch` adds files to the
  branch's commit. `guards/review-records.test.js`, describe `replay results in Tests
  changed`, builds a plan with a `**changes**` row for `src/thing.test.js` through
  `findings(name, line)`, where `line` is put under the test's bullet in Tests changed.
- `node .github/scripts/rule-budget.mjs report`: `rules/planning.md` holds 5633 words of
  5700, so 67 to spare.

**Decided by the specifying session:**

1. **The project's own selection is a list per stage, beside the stage's script.**
   `pipeline/<stage>-tests.txt`, for the stages `sanity`, `integration` and `end-to-end`,
   lists the tests that stage runs, one pattern per line, in the syntax of
   `pipeline/prose.txt`. A test that no list matches is the unit stage's, so a project
   with no list behaves exactly as today. The lists are read in stage order and the first
   that matches names the stage. There is no list for the unit stage, and a file named
   `pipeline/unit-tests.txt` is not read. Rejected: a fixed list of folders or file names
   (the criterion rules it out); asking the unit stage's own script whether it runs a
   file, which every project's script would have to learn to answer and which runs the
   stage to find out; a setting in `.tropis/project.json`, when the pipeline's other path
   selection already lives in `pipeline/`.
2. **One exported function answers it, in `scripts/pipeline.mjs`:**
   `stageOfTest(root, path)` returns `'sanity'`, `'integration'`, `'end-to-end'` or
   `'unit'`. It reads the lists from the working tree at `root`. The replay and the
   review-record check both import it, so they cannot disagree.
3. **The replay's line for such a test**, in place of running anything:
   `` replay `<path>`: not replayable here — the <stage> stage runs it, not the unit stage; run its main-branch version there on this branch's code and name the run in the review record ``
   Before it, in place of the `replay: running …` line:
   `replay: <path> is a test of the <stage> stage; nothing is run for it`.
   The line counts as neither a pass nor a failure: it does not change the exit status.
   No worktree is added for it.
4. **`pipeline/unit.sh` is required only when at least one test is replayed.** A plan
   whose `**changes**` tests are all another stage's replays nothing and exits 0 in a
   project with no unit stage. The check that each path is on `origin/main` stays for
   every path.
5. **The record names the run in one fixed line**, beside the quoted replay line:
   `` run `<path>`: fails — <address or id> ``, where the address is `https://` followed
   by non-space characters and the id is digits, with or without a leading `#`. As a
   regular expression over the section: the literal `` run `<path>`: fails — `` followed
   by `(https:\/\/\S+|#?\d+)`. The check cannot open the run; it holds the reviewer to
   having named one, as the handover's quoted output holds an executor.
6. **The review-record check, for each `**changes**` test, in this order:**
   1. the section quotes `` replay `<path>`: passes `` → the existing refusal, whatever
      else it quotes and whatever stage the test belongs to;
   2. else the section quotes `` replay `<path>`: fails `` → accepted, as today, whatever
      stage the test belongs to. A record merged before this change that quotes a failed
      replay for a browser test stays accepted: refusing it would turn a project's main
      branch red on taking the release, for a plan it can no longer replay;
   3. else the section quotes `` replay `<path>`: not replayable here `` → whatever the
      plan's date:
      - `stageOfTest(root, path)` is `'unit'` → refused with
        `<plan>: <path> is a test the unit stage runs, so it is replayable; run replay-tests.mjs and quote its line`;
      - otherwise, no run line of decision 5 for that path → refused with
        `<plan>: Tests changed names no run of the <stage> stage in which the main-branch version of <path> failed; name it by its address or id`;
      - otherwise accepted;
   4. else, for a plan that owes replay lines → the existing `no replay result` refusal.
7. **No conformance defect is added.** `scripts/check-conformance.sh` already plants
   `replay-passes` to prove the review-record guard is wired to the check; the new
   branches are cases of the same function, covered in `guards/review-records.test.js`.
8. **No new decision record.** FW-117 gets a second amendment paragraph; the planning
   rule's sentence, the operator guide's paragraph and a release note are the rest of
   the closeout.

## Delivers

`replay-names-tests-its-stage-cannot-run`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-replay-stage -b plan/replay-names-tests-its-stage-cannot-run origin/main` |

## Global Constraints

- **Edit the source** only: the files in *File Structure*. Touch nothing under
  `.claude/`, `.cursor/`, `.tropis/` or `.github/`, nor `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** The existing
  test files this plan edits are marked below; keep to the mark: no existing expectation
  moves.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names,
  and no address outside `example.com`, `example.org`, `example.net` and `.test`: a run
  address in a test is `https://ci.example.com/runs/42`.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the backlog item sets them)

1. For a changed test whose path the project's unit stage does not run, such as a test
   of the end-to-end stage, the replay prints that the test is not replayable here and
   runs nothing for it.
2. The replay decides which stage a path belongs to from the project's own pipeline
   selection, not from a fixed list of folders or file names.
3. The review-record check accepts a not-replayable line for such a test only when the
   record names a run of the stage that does run it, by its address or id, in which the
   old test failed on the new code, and refuses it otherwise.
4. A record quoting a passing replay for any test is still refused.
5. FW-117 is amended to say so.

## Test levels

- `unit`: new cases in `guards/pipeline.test.js`, `guards/replay-tests.test.js` and
  `guards/review-records.test.js`, against temporary folders and repositories, as their
  existing cases are. The replay cases run the real script against real git clones.
- `integration`, `end-to-end`, `sanity`: not needed; nothing here talks to a service or
  a deployed build.
- `by hand`: none; nothing has a screen.

## The change

### `scripts/pipeline.mjs`

- Move the body of `matchesProse` into a private `matchesPatterns(path, text)` with the
  same doc comment made general (a pattern list, not prose), and have `matchesProse`
  return `matchesPatterns(path, proseText)`. `matchesProse` keeps its name, its export
  and its doc comment's contract.
- Beside it, new:
  - `export const TEST_LIST_STAGES = Object.freeze(['sanity', 'integration', 'end-to-end']);`
    with a comment: the stages whose tests a project lists, in stage order; a test no
    list matches is the unit stage's.
  - `export function stageOfTest(root, path)`, as decisions 1 and 2: for each stage of
    `TEST_LIST_STAGES` in order, read `join(root, 'pipeline', `${stage}-tests.txt`)`
    (missing or unreadable is no list) and return the stage when
    `matchesPatterns(path, text)`; return `'unit'` at the end. Its doc comment states
    the file name, the syntax by reference to `matchesProse`, the default, and that
    `replay-tests.mjs` and `review-records.js` both read it (FW-117).
- In the text `pipeline.mjs` prints for its usage or help, change nothing.

### `scripts/replay-tests.mjs`

- Import `stageOfTest` from `./pipeline.mjs`.
- New line builder beside `fails` and `passes`:
  `notReplayable(path, stage)`, decision 3's line.
- In `main`, after the `origin/main` checks: compute each path's stage once. Make the
  `pipeline/unit.sh` refusal conditional on at least one path whose stage is `'unit'`
  (decision 4). In the loop, for a path whose stage is not `'unit'`, write decision 3's
  two lines to stdout, push the result line, and call nothing else; otherwise as today.
- The exit status is unchanged in its rule: 1 when any line is a pass, else 0.
- Header comment: say that a test another stage's list matches is not run, name
  `stageOfTest`, add the third result line to the sentence listing the fixed lines, and
  say exit 0 also covers a test that is not replayable here.

### `scripts/review-records.js`

- Import `stageOfTest` from `./pipeline.mjs`.
- In `reviewRecordFindings`, replace the two-branch `if` over each `**changes**` test
  with decision 6's four steps, in that order, with exactly those messages. Build the
  run-line expression with the path escaped for a regular expression.
- Add the two new messages to the function's doc comment, beside the existing ones.

### `guards/pipeline.test.js` — **adapts**: new cases; no existing expectation moves

A new describe `stageOfTest`, importing `stageOfTest` from the script as the file's
other imports are made, each case with
`// covers unit: replay-names-tests-its-stage-cannot-run#2`, against a temporary folder:

- **a test no list matches is the unit stage's:** no `pipeline/` folder at all →
  `'unit'`; and with `pipeline/end-to-end-tests.txt` holding `e2e/\n`,
  `src/a.test.js` → `'unit'`.
- **a list names its stage:** `pipeline/end-to-end-tests.txt` `e2e/\n` →
  `e2e/login.spec.ts` is `'end-to-end'`; `pipeline/integration-tests.txt`
  `**/*.integration.test.js\n` → `src/db/store.integration.test.js` is `'integration'`.
- **the list's own patterns decide, not the folder's name:** with
  `pipeline/end-to-end-tests.txt` holding `browser/**/*.flow.js\n`, `e2e/login.spec.ts`
  is `'unit'` and `browser/a/b.flow.js` is `'end-to-end'`.
- **a `!` line re-includes:** `e2e/\n!e2e/helpers.test.js\n` → `e2e/helpers.test.js` is
  `'unit'`.
- **the first stage in stage order wins:** both `sanity-tests.txt` and
  `end-to-end-tests.txt` hold `smoke/\n` → `smoke/a.test.js` is `'sanity'`.
- **a unit list is not read:** `pipeline/unit-tests.txt` holding `src/\n` and
  `pipeline/end-to-end-tests.txt` holding `src/\n` → `src/a.test.js` is `'end-to-end'`.

### `guards/replay-tests.test.js` — **adapts**: new cases; no existing expectation moves

A constant
`NOT_HERE = 'replay `tests/value.test.sh`: not replayable here — the end-to-end stage runs it, not the unit stage; run its main-branch version there on this branch\'s code and name the run in the review record'`
and new cases in the existing describe, the list added through `repo({ branch })`:

- `// covers unit: replay-names-tests-its-stage-cannot-run#1` **says a test of another
  stage is not replayable here and runs nothing:** branch adds
  `pipeline/end-to-end-tests.txt` `tests/\n`. Exit 0; stdout contains `NOT_HERE` and
  `replay: tests/value.test.sh is a test of the end-to-end stage; nothing is run for
  it`; stdout contains neither `` `: fails — `` nor `` `: passes — ``; the marker file
  does not exist; `r.tmp` is empty after the run; `state(r, PLAN)` is equal before and
  after.
- `#1` **needs no unit stage for it:** the same with `unit: false`. Exit 0, the line
  present, stderr without `no pipeline/unit.sh`.
- `#2` **replays a test the list does not match:** branch adds
  `pipeline/end-to-end-tests.txt` `e2e/\n`. Exit 0; stdout contains the existing fails
  line for the path; the marker exists.
- `#2` **replays a test the list re-includes:** list `tests/\n!tests/value.test.sh\n`.
  As the previous case.
- `#1` **replays the unit test and not the other in one plan:** main also holds
  `e2e/flow.test.sh` (the same old test body); the branch changes it to the new body,
  adds `pipeline/end-to-end-tests.txt` `e2e/\n`, and its plan marks both files
  `**changes**`. Exit 0; stdout has the fails line for `tests/value.test.sh` and the
  not-replayable line for `e2e/flow.test.sh`, and the closing summary lists both. If
  `repo()` cannot put a second test on main as it stands, give it an optional `base`
  argument of extra files committed before the push, defaulting to none, so every
  existing call is unchanged.
- `#4` **still reports a pass for a test the unit stage runs, with a list present:**
  list `e2e/\n`, and the branch leaves `src/value.txt` at `1\n` (as the existing passing
  case does). Exit 1 and the passes line.

### `guards/review-records.test.js` — **adapts**: new cases; no existing expectation moves

In the describe `replay results in Tests changed`:

- constants `NOT_HERE` (decision 3's line for `src/thing.test.js` and the `end-to-end`
  stage), `RUN_AT = 'run `src/thing.test.js`: fails — https://ci.example.com/runs/42'`
  and `RUN_ID = 'run `src/thing.test.js`: fails — #42'`;
- a helper `listEndToEnd(patterns = 'src/\n')` that writes
  `<repo>/pipeline/end-to-end-tests.txt` before `findings` commits, as
  `recordReplayFrom` writes its file;
- `findings(name, line)` puts one `line` under the bullet; where a case needs two, pass
  them joined with `'\n  '`.

Cases, with `// covers unit: replay-names-tests-its-stage-cannot-run#3` unless marked:

- **accepts a test not replayable here with a run named by its address:**
  `listEndToEnd()`; `findings('2026-12-20-a.md', NOT_HERE + '\n  ' + RUN_AT)` is `[]`.
- **accepts one named by its id:** the same with `RUN_ID`; and with the id written
  without `#`.
- **refuses it with no run named:** `listEndToEnd()`;
  `findings('2026-12-20-a.md', NOT_HERE)` is
  `['2026-12-20-a.md: Tests changed names no run of the end-to-end stage in which the main-branch version of src/thing.test.js failed; name it by its address or id']`.
- **refuses it with a run named for another test:** `listEndToEnd()`; the lines are
  `NOT_HERE` and `` run `src/other.test.js`: fails — #42 `` → the same finding.
- **refuses it with a run line that names no run:** `listEndToEnd()`; `NOT_HERE` and
  `` run `src/thing.test.js`: fails — on the build server `` → the same finding.
- **refuses it for a test the unit stage runs:** no list; `NOT_HERE + '\n  ' + RUN_AT`
  → `['2026-12-20-a.md: src/thing.test.js is a test the unit stage runs, so it is replayable; run replay-tests.mjs and quote its line']`.
  And the same with `listEndToEnd('e2e/\n')`, a list that does not match the test.
- **holds a plan dated before replay lines were owed to it too:** `listEndToEnd()`;
  `findings('2026-12-13-a.md', NOT_HERE)` is the no-run finding for that name.
- **a test of another stage with no line at all is still owed one:** `listEndToEnd()`;
  `findings('2026-12-20-a.md', null)` equals `noReplay('2026-12-20-a.md')`.
- **still accepts a failed replay quoted for a test of another stage:** `listEndToEnd()`;
  `findings('2026-12-20-a.md', FAILS)` is `[]`.
- `// covers unit: replay-names-tests-its-stage-cannot-run#4` **still refuses a passing
  replay for a test of another stage, whatever else the record quotes:**
  `listEndToEnd()`; `findings('2026-12-20-a.md', [PASSES, NOT_HERE, RUN_AT].join('\n  '))`
  is the existing `passes on the new code` finding for that name.

Use one `findings` call per `it`: a second call conflicts with the first's commit.

### `rules/planning.md`

In the Tests changed bullet, directly after the sentence ending
`` `.tropis/installed.json`; without it, 2026-12-14. ``, add, rewrapped to the file's
width:

```
For a `changes` test another stage runs, listed in that stage's
`pipeline/<stage>-tests.txt`, the replay prints `` replay `<path>`: not replayable
here — … `` and runs nothing: quote it, and under it write
`` run `<path>`: fails — <address or id> ``, naming a run of that stage in which the
old test failed on the new code. The check refuses the line without it.
```

Then run `node .github/scripts/rule-budget.mjs check`. The file had 67 words to spare;
if the check fails, shorten this addition only, keeping both quoted lines and the file
name, and say so in the handover. Change no other sentence of the rule.

### `templates/README.md`

In *The pipeline*, directly after the paragraph that ends
`a plan's handover and its review record quote its result lines.`, add a paragraph:

```
The replay runs a test through the unit stage only when the unit stage runs it. List the
tests of your other stages in `pipeline/sanity-tests.txt`,
`pipeline/integration-tests.txt` and `pipeline/end-to-end-tests.txt`, one pattern per
line as in `pipeline/prose.txt`: for a project whose browser tests live in `e2e/`,
`pipeline/end-to-end-tests.txt` holds the one line `e2e/`. A test no list matches is the
unit stage's. For a changed test of another stage the replay runs nothing and prints
`` replay `<path>`: not replayable here — … ``. Run its main-branch version in its own
stage on the branch's code, for the end-to-end stage with the one-test workflow above on
a branch that carries the old test, and name that run in the review record's Tests
changed, as `` run `<path>`: fails — <address or id> ``. Without the list, a unit runner
that never loads a browser test exits 0 for it, and the replay reports that the old test
passes when nothing ran.
```

If a guard asserts the operator guide's text (`grep -ln "templates/README.md" guards/`),
run it.

### `framework/DECISIONS.md`

At the end of the FW-117 entry, after the paragraph `**Amended 2026-12-18:** …`, add:

```
**Amended 2026-12-20:** the replay runs through the unit stage only a test the unit
stage runs. A project lists the tests of its sanity, integration and end-to-end stages
in a pattern list per stage in its pipeline folder, named for the stage and ending
`-tests.txt`, in the syntax of the prose list; a test no list matches is the unit
stage's. For a `**changes**` test of another stage the replay runs nothing and prints
`` replay `<path>`: not replayable here ``, and the review-record check accepts that
line only for a test a list matches, and only beside `` run `<path>`: fails — `` and
the address or id of a run of that stage in which the old test failed on the new code.
A quoted replay that passed is refused for any test, as before, and a quoted replay
that failed is accepted for any test, so records merged before this stand. Raised by an
adopter whose unit runner never loads a browser test: the stage exited 0 without running
the old test, the replay reported a pass, and the record could be accepted only by
quoting a failure nobody had observed. Rejected: a fixed list of folders or file names,
which is wrong for the next project; asking the unit stage's script whether it runs a
file, which every project's script would have to answer; replaying through the
end-to-end stage, which needs a deployed environment the replay cannot make.
```

The paths are named without backticks on purpose: `framework-integrity` reads this file.
FW-117's `**Covers:**` line gains nothing; leave it.

### `RELEASES.md`

Under `## [Unreleased]`, add to the `### Fixed` list, creating the heading after the
existing sections if there is none:

```
- The test replay no longer reports that a changed browser test passes when the unit
  stage never ran it. List the tests of your sanity, integration and end-to-end stages
  in `pipeline/sanity-tests.txt`, `pipeline/integration-tests.txt` and
  `pipeline/end-to-end-tests.txt`, one pattern per line as in `pipeline/prose.txt`. For
  a changed test one of them matches, the replay runs nothing and prints
  `` replay `<path>`: not replayable here ``; the review record quotes that line and
  names a run of the test's own stage in which the old test failed, as
  `` run `<path>`: fails — <address or id> ``. **By hand:** a project with tests its
  unit stage does not run adds the lists; without them nothing changes (FW-117).
```

## Traps

- **The self-check runs committed `HEAD` only:** commit before every `--guard` run. Run
  one guard with `bash scripts/check-blueprint.sh --guard <name>`.
- **`review-records.js` now imports `pipeline.mjs`,** which is large and which imports
  `review-records.js` back, dynamically, inside one command. Check that
  `node -e "import('./scripts/review-records.js')"` prints nothing and exits 0, and that
  every script the installed list ships beside `review-records.js` is still listed in
  `scripts/installed-scripts.txt` with `pipeline.mjs` (it already is). If the static
  import cannot be made to load cleanly, stop and report in the handover rather than
  copying the matcher into a second file.
- **The existing case `refuses when HEAD has no pipeline/unit.sh`** (or its like) must
  stay green: with no list, every path is the unit stage's.
- **A regular expression built from a path** must escape it: `.` in `thing.test.js`
  matches any character otherwise, and the *run named for another test* case would not
  catch it.
- **`guards/private-material.test.js` reads test files and this plan:** keep every
  address under `example.com`.
- **`rules/planning.md` has a word budget** and `.github/` is not yours to edit: shorten
  the addition, never raise the budget.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | `stageOfTest(root, path)` and `TEST_LIST_STAGES`; `matchesProse` delegates to a shared matcher |
| `scripts/replay-tests.mjs` | a test another stage's list matches is not run; its result line; `pipeline/unit.sh` required only when something is replayed |
| `scripts/review-records.js` | the not-replayable line is accepted only for such a test, with a run named |
| `guards/pipeline.test.js` | **adapts** — new cases; no expectation moves |
| `guards/replay-tests.test.js` | **adapts** — new cases; no expectation moves |
| `guards/review-records.test.js` | **adapts** — new cases; no expectation moves |
| `rules/planning.md` | the Tests changed bullet says what to quote for a test of another stage |
| `templates/README.md` | the operator guide's paragraph on the lists |
| `framework/DECISIONS.md` | a second amendment paragraph to FW-117 |
| `RELEASES.md` | the Unreleased bullet |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when `covers` lines land, where the hook still writes it |
| `docs/superpowers/plans/2026-12-20-replay-names-tests-its-stage-cannot-run.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

Doc closeout, decided by the specifying session: the rule sentence, the operator guide's
paragraph, the decision amendment and the release note are the closeout. The rule is a
framework file, so the specifying session runs the fresh-agent check at review and
records it in the squash body. Nothing changes module boundaries, and nothing changes
what a contribution's route is.

## Tasks

### Task 0 — Setup

In the plan's own checkout: `npm --prefix .tropis ci`, then `git status --porcelain`
(expected: nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — Tests first

Change the three test files as above. Commit.
`bash scripts/check-blueprint.sh --guard pipeline`, `--guard replay-tests` and
`--guard review-records`: red on the new cases only, or the suite fails to load because
`stageOfTest` is not exported yet; paste each `Tests:` line or the load error.

### Task 2 — The scripts

Change `scripts/pipeline.mjs`, `scripts/replay-tests.mjs` and
`scripts/review-records.js`. Commit. The three guards green, and `--guard review-record`
and `--guard set-up-project` green; paste each `Tests:` line. Push the branch
(`git push -u origin plan/replay-names-tests-its-stage-cannot-run`) so the work survives
the session.

### Task 3 — The words

`rules/planning.md`, `templates/README.md`, `framework/DECISIONS.md`, `RELEASES.md`.
Commit. `node .github/scripts/rule-budget.mjs check`, `--guard framework-integrity` and
`--guard decision-titles`; paste each.

### Task 4 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` in the background (it takes
   about 8 minutes; paste the last line), `git diff --stat origin/main...HEAD` (paste;
   every file in *File Structure*).
2. Append a section headed `Handover report` at the second heading level, with the six
   sections: Task completion; Verification results, each command, its output, and the
   tool, version, operating system and architecture, never the computer's name; Scope,
   with the checkout's path; Judgment calls; What the plan got wrong; Outstanding (the
   fresh-agent check, the review record and the move to `shipped` are the specifying
   session's). Commit and push. Do not open a pull request.

## Handover report

Written by the specifying session from the executor's commits: the executor, a subagent
on the Medium pick, was stopped by its usage limit after Task 3, with Tasks 0 to 3
committed and pushed and Task 4 not started.

### Task completion

- Tasks 0 to 3: done by the executor, in four commits (the tests; the scripts; a fix to
  how `pipeline.mjs` runs its command line; the words).
- Task 4: done by the specifying session, which ran the verification below and wrote
  this report.

### Verification results

git 2.43.0 and node v22.23.5 on Linux x86_64, in a Claude Code cloud session, on the
executor's last commit `87a3764`:

- `bash scripts/check-blueprint.sh --guard pipeline`: `Tests:       368 passed, 368 total`.
- `bash scripts/check-blueprint.sh --guard replay-tests`: `Tests:       15 passed, 15 total`.
- `bash scripts/check-blueprint.sh --guard review-records`: `Tests:       36 passed, 36 total`.
- `bash scripts/check-blueprint.sh --guard review-record`: `Tests:       4 passed, 4 total`.
- `node .github/scripts/rule-budget.mjs check`: `rule-budgets: 7 rule files within budget`.
- `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect,
  the clean baseline passed, and the framework repository's own guards passed.`
- `git diff --stat origin/main...HEAD`: the ten source files of *File Structure*, 368
  insertions and 21 deletions, and the generated board.

### Scope

The checkout `../tropis-replay-stage`, branch `plan/replay-names-tests-its-stage-cannot-run`.
Every file changed is in *File Structure*. Named source: none; written against the
repository's own code.

### Judgment calls

- The executor changed how `scripts/pipeline.mjs` runs its command line: inside an async
  function instead of with top-level await. The plan's trap said to stop and report if
  the static import from `review-records.js` could not be made to load cleanly; the
  executor found the cause and fixed it instead. With top-level await, `run framework
  --output` imports `review-records.js` while `pipeline.mjs` is still evaluating as the
  program, the two imports wait on each other, and Node exits 13. The fix is inside a
  file the plan lists, and the pipeline guard's cases that run the command line pass.
- `repo()` in `guards/replay-tests.test.js` gained an optional `base` argument for files
  committed to main, as the plan allowed.

### What the plan got wrong

- It took the static import of `pipeline.mjs` from `review-records.js` for one that
  "closes no loop at load". It does, when `pipeline.mjs` is the program and uses
  top-level await (above).

### Outstanding

Nothing beyond the specifying session's own steps: the fresh-agent check, the review
record and the move to `shipped`.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22.23.5 on Linux x86_64, in a Claude
Code cloud session:

- The four guards, the rule budget and the full self-check, as the handover lists them:
  the specifying session ran them itself, the executor having stopped before Task 4.
- Re-broken with a throwaway commit that restored `scripts/replay-tests.mjs` and
  `scripts/review-records.js` from `origin/main` and made `stageOfTest` answer `unit`
  for every path: `--guard pipeline` `4 failed, 364 passed`, `--guard replay-tests`
  `3 failed, 12 passed`, `--guard review-records` `9 failed, 27 passed`. Dropped, and
  all three green again on the branch.
- The diff of the three scripts read against *The change*: the four steps of decision 6
  are in that order with those messages, the run line's path is escaped, and
  `pipeline/unit.sh` is asked for only when a test is replayed.
- The executor's diagnosis of the exit 13 was checked, not taken: with top-level await
  put back in a throwaway commit, `--guard pipeline` gave `2 failed, 366 passed`, both
  `run framework --output` cases, each with `Received: 13`. Dropped; green with the fix.
- Fresh-agent check of the `rules/planning.md` sentence: an agent given only a scratch
  project set up from this branch with `scripts/set-up-project.sh` (Claude Code
  subagent, Fable 5.2, the Large pick, Linux x86_64), told the output was a probe, was
  asked to write the review record of an invented plan marking a browser test
  `**changes**`, in a project whose end-to-end list holds `e2e/`, with a handover
  reporting the not-replayable line and a failed end-to-end run. It was not told the
  format. It read the installed planning rule, ran the replay itself in a scratch clone
  (the line printed, nothing ran), and wrote in Tests changed the quoted
  `not replayable here` line and, under it, `` run `e2e/login.spec.ts`: fails — `` with
  the run's address; `reviewRecordFindings` on its record returned no findings. It said
  it found the format in the Tests changed bullet and in the replay's own line, and it
  wrote that the failure was the handover's report, not its own observation.
- After the rebase on `origin/main` and with this record committed: the guards and the
  installed checks run again, and the self-check runs as the pull request's required
  check.

### Found

Public exposure: the diff was read for private material; nothing found. The adopter is
named by its pseudonym only, and the run addresses in tests are under `example.com`.

No defect found in the code. The executor went past a trap that said to stop (the
import loop); the fix is small, in a listed file, and correct, so it stands.

### Outstanding disposition

- The fresh-agent check, the review record and the move to `shipped`: done here.

### Learnings routed

- A script that is both a program with top-level await and a module others import
  cannot be imported by a module it loads dynamically while running. The comment at the
  foot of `scripts/pipeline.mjs` records it where the next editor will meet it; no rule
  is added, since it concerns this one file.
- Nothing else generalises beyond the plan's own closeout (the rule sentence, the
  operator guide's paragraph, the FW-117 amendment, the release note).

### Merged because

Each criterion holds and is tested, the new cases fail without the change, and a fresh
agent wrote an accepted record from the rule alone.

### Tests changed

- `guards/pipeline.test.js` — **adapts**: I read the test's diff on its own; it adds an
  import and one describe of new cases, and moves no expectation.
- `guards/replay-tests.test.js` — **adapts**: I read the test's diff on its own; it adds
  a constant and new cases, and gives `repo()` and `plan()` optional arguments whose
  defaults leave every existing call as it was. No expectation moves.
- `guards/review-records.test.js` — **adapts**: I read the test's diff on its own; it
  adds constants, a helper and new cases, and moves no expectation.
