# Line and branch coverage per file comes from the test tool's own report — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a stage that measures leaves its test tool's own report in `coverage/<stage>/`
(the `lcov.info` and, beside it, the HTML report the tool writes); the pipeline keeps the
whole folder as the run's downloadable artifact `tropis-coverage-<stage>` and writes a
per-file table of lines and branches, as the tool reported them, on the run's summary
page; the same table prints locally from the report a local run left. Tropis stops
counting lines: the board's share-of-lines figure, the script that fetched reports for it,
and the board workflow's read access to the pipeline's artifacts all go. This
repository's own unit stage starts measuring.

**Backlog item:** `coverage-report-comes-from-the-test-tool` in `feature-catalog.yaml`
(type improvement). No spec: the developer raised it on 2026-12-03 as design feedback on
the shipped `test-coverage-per-level-on-the-board` (the comment above the item), and the
specifying session shaped it in the sprint. This plan is its specification.

**One plan:** what becomes true is one sentence — line and branch coverage per file is the
test tool's own report, kept by the pipeline and summarised on its run, and no longer a
figure Tropis computes.

**Model tier: Large.** The content is specified, but the executor writes one new script
and its tests, removes a feature across a script, the publisher, two shipped workflows
and two guards, wires Jest's own coverage into the conformance run, and must judge the
Jest coverage behaviour on ES modules it observes.

**Merge authority: parent review.** The specifying session reviews, opens the pull request
and merges. Stop after Task 8; do not open a pull request, write a review record or merge.

**No fresh-agent check is owed:** the plan changes no rule, no command and no framework
document other than the decision record. The operator guide (`templates/README.md`)
changes, which the doc-closeout table routes to the plan itself.

**What the specifying session verified on 2026-12-03, against `origin/main` at `2b1181b`
(node v22, Linux x86_64):**

- `scripts/coverage.js` exports `CODE_LEVELS`, `LEVELS`, `levelName`, `readLcov`,
  `scanTags`, `tagProblems`, `manualCovers` and `coverageFacts({ catalog, tags, manual,
  reports })`. `coverageFacts` returns `levels` where each code level is
  `{ lines: reports?.[level] ?? null, criteria }` and `by-hand` is `{ criteria }`.
  `readLcov` sums `LF`/`LH` (or `DA` lines) over records — this is the line counting the
  item removes.
- `scripts/coverage-reports.mjs` (112 lines) fetches each level's newest
  `tropis-coverage-<level>` artifact of the same code through `gh api` and
  `gh run download`, for `publish-board.mjs --coverage`. It imports `CODE_LEVELS` from
  `./coverage.js` and `isProseAndFramework` from `./pipeline.mjs`. It is listed in
  `scripts/installed-scripts.txt` (line 7) and so ships to every project.
  `scripts/take-version.mjs` (`apply`, the `else if (projectText !== null)` branch)
  deletes from a project a shipped file the next release no longer has, when the project
  left it unchanged — so dropping it from the list removes it on update.
- `scripts/publish-board.mjs` imports `CODE_LEVELS, LEVELS, coverageFacts, levelName,
  manualCovers, readLcov, scanTags` from `./coverage.js`; takes `--coverage <folder>`
  (`parseArgs`), reads `<folder>/<level>/lcov.info` in `reports()`, passes them to
  `coverageFacts`, renders a `## Test coverage` table on the landing page whose rows show
  `<share> of <n> lines`, `not measured` or `(was <share>)` from the history
  (`coverageSection`, `previous`), and writes the `coverage` key of each history line with
  each code level's `lines`. Its module comment (lines 1–25) describes `--coverage`.
- `templates/github/tropis-board.yml` has workflow and job permissions
  `{ contents: write, actions: read }`, a step
  `node .tropis/scripts/coverage-reports.mjs --into "$RUNNER_TEMP/tropis-coverage"` with
  `GH_TOKEN`, then `node .tropis/scripts/publish-board.mjs --coverage "$RUNNER_TEMP/tropis-coverage"`.
  Its header comment's last two sentences explain the coverage fetch and `actions read`.
- `templates/github/tropis-pipeline.yml`: the jobs `sanity`, `unit`, `integration`,
  `end-to-end` and `end-to-end-deployed` each have, right after the step whose `run`
  starts `node .tropis/scripts/pipeline.mjs run <stage>`, a step commented
  `# Keeps the stage's coverage report, when it left one, for the board. FW-082.` with
  `if: ${{ !cancelled() }}`, `uses: actions/upload-artifact@v7`, and `with:` `name:
  tropis-coverage-<stage>`, `path: coverage/<stage>/lcov.info`,
  `if-no-files-found: ignore` (`end-to-end-deployed` uses stage `end-to-end`).
  No job in it declares permissions except `plan`.
- `guards/coverage.test.js`: `describe('reading an LCOV report')` tests `readLcov`;
  `describe('the figures')` calls `coverageFacts` with `reports`;
  `describe('fetching the reports on GitHub, as installed')` tests
  `coverage-reports.mjs` with a `gh` shim; `describe('the shipped workflows')` has
  `'each stage job keeps its coverage report after running the stage'` (asserting the step
  right after the run step equals the upload step above) and
  `'the board fetches the reports with actions read, then publishes them'`.
- `guards/publish-board.test.js`: `SCRIPTS` (near line 30) stages `coverage.js` and
  `pipeline.mjs` among others; `describe('test coverage on the board')` (from near line
  328) passes `--coverage` folders built by `lcov()`/`coverageFolder()`, asserts the
  landing page's coverage table, the history line's `coverage` key with `lines`, the
  `(was …)` figure and `not measured`; the test near line 428 asserts the board workflow's
  permissions `{ contents: 'write', actions: 'read' }` and the two steps above.
- `scripts/check-blueprint.sh` runs `scripts/check-conformance.sh` with
  `TEST_CMD="node --experimental-vm-modules $NM/.bin/jest --config $STAGE/jest.config.js"`;
  the config is `templates/framework-jest.config.js` (`roots: ['<rootDir>/guards']`,
  `transform: {}`) copied to the export's root. Guards import shared code as
  `../scripts/<file>`, which in the export resolves to `$STAGE/scripts/`.
  `check-conformance.sh` runs its **clean baseline** as one command,
  `FRAMEWORK_ROOT="$WORK" $TEST_CMD >"$RUNLOG" 2>&1` (near line 183), every guard in one
  Jest run. Jest is `^30.0.0` (`templates/package.json`); Jest's `lcov` coverage reporter
  writes `lcov.info` and an HTML report in `lcov-report/` into its coverage directory.
- `pipeline/unit.sh` is this repository's own unit stage (project-owned, not shipped): it
  runs `bash scripts/check-blueprint.sh`. `.gitignore` here does not ignore `coverage/`.
- `scripts/set-up-project.sh` near line 141 writes a project's ignore lines with
  `append_once .gitignore '<line>'`; `scripts/take-version.mjs` (near line 736) appends the
  next release's missing `.gitignore` lines to the project's on update.
  `guards/set-up-project.test.js` near line 647 asserts one such line appears exactly once.
- `feature-catalog.yaml`: the shipped item `test-coverage-per-level-on-the-board` lists
  `scripts/coverage-reports.mjs` in `modules`; `guards/catalog-entries.test.js` (*finds
  every shipped entry's modules*) fails when a shipped item's module is missing. Its
  criteria 2, 3 and 6 describe the fetch and the line share.
- `templates/README.md` (the operator guide, `.tropis/README.md` in a project), the
  paragraph starting `The published board also shows test coverage at each level`,
  describes the line share, the fetch, and `publish-board.mjs --coverage <folder>`.
- The latest decision is FW-083; FW-082 decided the line share and the fetch.
- `board-is-a-markdown-file-on-main` (same sprint) will rewrite the publisher and remove
  `tropis-board.yml`; if it has merged before this plan's merge, the rebase resolves the
  overlap (*Traps*).

**Decided by the specifying session:**

- **Where the report lives.** A stage script that measures writes its tool's report into
  `coverage/<stage>/`: `lcov.info`, and whatever else the tool writes there, its HTML
  report included. Tropis reads only `lcov.info`, and only to transcribe it.
- **What the pipeline keeps.** Each stage job uploads the whole folder `coverage/<stage>/`
  as `tropis-coverage-<stage>`, with `if-no-files-found: ignore`, as today.
- **The summary.** A new shipped script, `coverage-summary.mjs <stage>`, prints Markdown
  from `coverage/<stage>/lcov.info` at the repository root: a heading, a sentence naming
  the artifact, and one row per `SF` record with lines and branches as the record's own
  `LF`/`LH` and `BRF`/`BRH` give them, least covered first. No totals: summing is counting.
  Each stage job appends it to `$GITHUB_STEP_SUMMARY`. A pull request comment was rejected:
  every pipeline job reads only, and writing to pull requests would widen that.
- **The board keeps criteria, drops lines.** Each level's row shows only the criteria it
  covers; the section says each stage's line and branch report is its pipeline run's
  artifact. The history line's `coverage.levels` keeps `{ criteria }` per level, with no
  `lines`. `--coverage`, `readLcov`, `coverage-reports.mjs` and the board workflow's fetch
  step and `actions: read` go.
- **This repository measures in its unit stage**, from Jest's own coverage of the
  conformance clean baseline, the one run that loads every guard against a clean project:
  `check-conformance.sh` adds Jest's coverage options to that run when `COVERAGE` names a
  folder. Guards that run scripts as child processes do not show up in it; that is what
  Jest reports, and it stays as reported.

---

## Delivers

coverage-report-comes-from-the-test-tool

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-coverage-report -b plan/coverage-report-comes-from-the-test-tool origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test** other than the
  tests this plan names for removal (they test what the plan removes).
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan:** no API key, no cloud agent API.
- **Nothing reaches the network** in a test: no real `gh`, no push in a test.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.
- Every new test carries a tag naming the criterion it covers, in a comment:
  `covers unit: coverage-report-comes-from-the-test-tool#<n>` (the criterion numbers are
  in the task that writes it).

## File Structure

| File | Change |
|---|---|
| `scripts/coverage-summary.mjs` | new, shipped: prints a stage's per-file table |
| `scripts/installed-scripts.txt` | add `coverage-summary.mjs`, remove `coverage-reports.mjs` |
| `scripts/coverage-reports.mjs` | deleted |
| `scripts/coverage.js` | remove `readLcov`; `coverageFacts` takes no `reports`, levels hold `{ criteria }` |
| `scripts/publish-board.mjs` | remove `--coverage`, line figures, `readLcov` use; section points to the run's report |
| `templates/github/tropis-pipeline.yml` | each stage job uploads `coverage/<stage>/` and writes the summary |
| `templates/github/tropis-board.yml` | remove the fetch step, `--coverage`, `actions: read`; header comment |
| `scripts/check-conformance.sh` | the clean baseline adds Jest's coverage options when `COVERAGE` is set |
| `scripts/set-up-project.sh` | `append_once .gitignore 'coverage/'` |
| `pipeline/unit.sh` | runs the self-check with `COVERAGE` set to `coverage/unit` |
| `.gitignore` | add `coverage/` |
| `guards/coverage.test.js` | drop the LCOV and fetch tests; figures without `reports`; workflow tests for the new steps; new summary tests |
| `guards/publish-board.test.js` | coverage tests without lines; board workflow test without the fetch |
| `guards/set-up-project.test.js` | asserts `coverage/` is ignored once |
| `templates/README.md` | the coverage paragraph |
| `framework/DECISIONS.md` | new decision amending FW-082 |
| `RELEASES.md` | an `[Unreleased]` entry |
| `feature-catalog.yaml` | the shipped item's `modules` and a comment; this item's coverage comments |
| `docs/superpowers/plans/2026-12-03-coverage-report-comes-from-the-test-tool.md` | the handover report |

## Tasks

### Task 1 — `scripts/coverage-summary.mjs` (new, shipped)

First line `// Shared machinery: no part of this file is project-owned.`, then a module
comment saying what it does, its usage line, that it reads only `lcov.info` and
transcribes each record's own figures, and its exits. Find the repository root with
`git rev-parse --show-toplevel` run in the current directory, falling back to two folders
above the script only when git answers nothing (*Traps*).

Usage: `node .tropis/scripts/coverage-summary.mjs <stage>`, `<stage>` one of
`CODE_LEVELS` (import it from `./coverage.js`).

- Missing argument, more than one, or a stage not in `CODE_LEVELS`: one line on stderr,
  `coverage-summary: usage: node .tropis/scripts/coverage-summary.mjs <stage>, a stage of sanity, unit, integration, end-to-end`,
  exit 2.
- `<root>/coverage/<stage>/lcov.info` absent: print nothing, exit 0. (A stage that does
  not measure adds nothing to the run's page.)
- Otherwise parse records from `SF:<path>` to `end_of_record`: keep `path`, and the
  numbers on `LF:`, `LH:`, `BRF:`, `BRH:` lines, each absent when the record has no such
  line. Do not count `DA:` or `BRDA:` lines.
- Path shown: when every record's path is absolute, strip the longest leading run of
  whole directories they all share; otherwise show each as written. Use `/` separators.
- Each cell: `<hit> of <found> (<p>%)`, `<p>` = hit/found×100 with one decimal, when
  `found` is present and above 0; `—` otherwise (`LF`/`LH` for lines, `BRF`/`BRH` for
  branches; a missing hit with a present found counts as 0).
- Order: by line share ascending (records with `—` for lines last), then by branch share
  ascending (`—` last), then by path.
- At most 100 rows; when there are more, a line after the table:
  `…and <n> more files, in the full report.`
- Output, exactly this shape (blank lines as shown):

```
### Coverage — <stage>

The test tool's own report, per file, as it wrote it. The full report, with the tool's HTML pages where it wrote them, is this run's artifact `tropis-coverage-<stage>`; after a local run it is in `coverage/<stage>/`.

| File | Lines | Branches |
|---|---|---|
| <path> | <cell> | <cell> |
```

- A report with no records prints the heading and the sentence, then
  `The report lists no files.` in place of the table. Exit 0.
- A file path containing `|` has it escaped as `\|`.

Add `coverage-summary.mjs` to `scripts/installed-scripts.txt` (keep the file's order:
look at it and place the line where its ordering puts it).

**Tests, in `guards/coverage.test.js`**, a new `describe('the per-file summary')`, run the
script as installed: copy `scripts/coverage-summary.mjs`, `scripts/coverage.js` and
`scripts/pipeline.mjs` (and anything `pipeline.mjs` imports — check its import lines)
into `<tmp>/.tropis/scripts/` of a temporary folder initialised with `git init -q`, and
run it with `cwd` that folder. Cases, each tagged
`covers unit: coverage-report-comes-from-the-test-tool#2, coverage-report-comes-from-the-test-tool#3`:

1. A report with three records — absolute paths under one shared directory, one with
   `LF:4 LH:1 BRF:2 BRH:2`, one with `LF:10 LH:10` and no `BR*` lines, one with
   `LF:4 LH:1 BRF:4 BRH:1` — and `DA:` lines that disagree with `LH` (so a counter would
   show other figures): stdout equals the whole expected Markdown, order
   `<third>` (25.0%, branches 25.0%), `<first>` (25.0%, branches 100.0%), `<second>`
   (100.0%, `—`), paths shown relative to the shared directory.
2. No `coverage/<stage>/lcov.info`: stdout empty, exit 0.
3. Usage: no argument, two arguments, and `deploy` each exit 2 with the usage line on
   stderr.
4. 101 records: 100 rows and the `…and 1 more files, in the full report.` line.

### Task 2 — the pipeline keeps the folder and writes the summary

In `templates/github/tropis-pipeline.yml`, in each of the five jobs above, replace the
step after the run step with these two steps, in this order (`<stage>` the job's stage;
`end-to-end-deployed` uses `end-to-end`):

```yaml
      # Writes the stage's coverage, per file as its test tool reported it, on the
      # run's summary page. Nothing when the stage left no report.
      - if: ${{ !cancelled() }}
        run: node .tropis/scripts/coverage-summary.mjs <stage> >> "$GITHUB_STEP_SUMMARY"
      # Keeps the stage's coverage report, the test tool's whole folder, as a
      # download on the run.
      - if: ${{ !cancelled() }}
        uses: actions/upload-artifact@v7
        with:
          name: tropis-coverage-<stage>
          path: coverage/<stage>/
          if-no-files-found: ignore
```

Replace the test `'each stage job keeps its coverage report after running the stage'`
in `guards/coverage.test.js` with one asserting, for each of the five jobs, that the two
steps right after the run step equal exactly those two steps (as parsed YAML: the comments
are not part of the value), tagged
`covers unit: coverage-report-comes-from-the-test-tool#1, coverage-report-comes-from-the-test-tool#2`.

### Task 3 — Tropis stops counting lines

- `scripts/coverage.js`: delete `readLcov` and its doc comment. `coverageFacts({ catalog,
  tags, manual })`: every level, code or by hand, is `{ criteria }`. Update its doc comment
  and the module comment (which says the code levels are read from the LCOV report — say
  instead that the line and branch report is the test tool's own, which the pipeline
  keeps and `coverage-summary.mjs` summarises).
- Delete `scripts/coverage-reports.mjs` and its line in `scripts/installed-scripts.txt`.
- `scripts/publish-board.mjs`: remove `--coverage` from `parseArgs` and from the usage
  text, `reports()`, the `readLcov` import, `percent`, and the `lines` part of
  `previous()` (it keeps the criteria from the latest earlier line that has
  `coverage.levels`). `coverageSection` renders `| Level | Criteria covered |` with one row
  per level (keep how it shows the criteria now, including any `(was …)` it gives for
  criteria — read it), then one sentence after the table, exactly:
  `Line and branch coverage per file is each stage's own test tool report: the pipeline run keeps it as the artifact tropis-coverage-<stage> and shows it per file on the run's summary page.`
  then the existing sentence about criteria and gaps. Update the module comment: remove
  `--coverage` and its paragraph, and say where line coverage now is.
- `templates/github/tropis-board.yml`: remove the `coverage-reports.mjs` step, drop
  `--coverage "$RUNNER_TEMP/tropis-coverage"` from the publish step (its `run` becomes
  exactly `node .tropis/scripts/publish-board.mjs`), set both `permissions` blocks to
  `contents: write` alone, and replace the header comment's last two sentences with:
  `The board also shows which acceptance criteria each test level covers. FW-082, amended by FW-084.`
  (use the decision number Task 6 takes).
- `guards/coverage.test.js`: delete `describe('reading an LCOV report')` and
  `describe('fetching the reports on GitHub, as installed')` (they test what is removed);
  in `describe('the figures')` stop passing `reports` and expect `{ criteria }` for every
  level; replace `'the board fetches the reports with actions read, then publishes them'`
  with a test that the board workflow and job permissions are exactly
  `{ contents: 'write' }`, no step runs `coverage-reports.mjs`, and a step runs exactly
  `node .tropis/scripts/publish-board.mjs`, tagged
  `covers unit: coverage-report-comes-from-the-test-tool#4`.
- `guards/publish-board.test.js`: remove the `--coverage` arguments, `lcov()` and
  `coverageFolder()`, and the tests that only test line figures (a level with no report or
  no lines reading `not measured`; `(was <share>)` for lines). Update the landing-page
  expectation to the new table and sentence, and the history expectation to levels of
  `{ criteria }` only. Add, in the landing-page test, an assertion that the page contains
  no `%` and no `lines`/`not measured` text in the coverage section, tagged
  `covers unit: coverage-report-comes-from-the-test-tool#4`. Fix the workflow test near
  line 428 to the new permissions and single step. If `SCRIPTS` lists
  `coverage-reports.mjs`, remove it.
- After this task, `git grep -nF -e readLcov -e coverage-reports -- scripts guards templates`
  and `git grep -nF -e "--coverage" -- scripts/publish-board.mjs scripts/coverage.js guards templates`
  print nothing. Before it, both print hits.

### Task 4 — projects ignore `coverage/`

- `scripts/set-up-project.sh`: add `append_once .gitignore 'coverage/'` after the
  `docs/backlog-board/index.html` line.
- `guards/set-up-project.test.js`: in the test near line 640 that asserts
  `docs/backlog-board/index.html` appears once, also assert `coverage/` appears exactly
  once, tagged `covers unit: coverage-report-comes-from-the-test-tool#3`.
- This repository's `.gitignore`: add `coverage/`.

### Task 5 — this repository's unit stage measures

- `scripts/check-conformance.sh`: in a comment near the top's environment variables, add
  `COVERAGE=<folder>`: the clean baseline also writes Jest's own coverage report (LCOV and
  HTML) there. In the clean baseline only, when `COVERAGE` is set and non-empty, append to
  that one `$TEST_CMD` these options:
  `--coverage --coverageProvider=v8 --coverageReporters=lcov --coverageDirectory="$COVERAGE" --collectCoverageFrom='scripts/**/*.{js,mjs}'`.
  Collect from the folder the guards import from: check where that is in the composed
  project (`$WORK`) versus the Jest root (the folder holding `jest.config.js`), since
  `collectCoverageFrom` is relative to Jest's `rootDir`; write the glob that matches the
  scripts the guards actually import, and say in the handover which it is and why.
  Nothing else in the script changes, and with `COVERAGE` unset the baseline command is
  exactly as before.
- `pipeline/unit.sh`: `COVERAGE="$PWD/coverage/unit" bash scripts/check-blueprint.sh`
  (make sure the folder path is absolute; `check-blueprint.sh` `cd`s into the export).
  Keep its comment and add one sentence that it leaves Jest's coverage report in
  `coverage/unit/`.
- **Check:** commit, then run `bash pipeline/unit.sh` from the worktree root. Passing:
  its last line is the self-check's green verdict, `coverage/unit/lcov.info` exists with
  at least one `SF:` line naming a file under `scripts/`, and
  `coverage/unit/lcov-report/index.html` exists. Then run
  `node scripts/coverage-summary.mjs unit | head -20` and quote it in the handover.
  Failing: no `coverage/unit/`, or a report with no `SF:` lines — Jest's v8 coverage did
  not see the ES modules. Then try once without `--coverageProvider=v8` (Jest's default
  instrumentation) and report which worked. If neither yields records, revert Task 5's
  two files, finish the rest of the plan, and put it under Outstanding with the output.
- `git status --porcelain` after the run prints nothing (the report is ignored).

### Task 6 — the decision, the operator guide, the release notes

- `framework/DECISIONS.md`: append `## FW-084: Line and branch coverage is the test
  tool's own report, kept on the run` (take the next free number if FW-084 is taken by
  then, and use it everywhere this plan says FW-084), `**Date:** 2026-12-03 · **Status:**
  Accepted; built by the backlog item `coverage-report-comes-from-the-test-tool`. Amends
  FW-082.` Decision: the Decided bullets above, in the record's own style (read FW-082
  and FW-083 first). Rejected: Tropis summing a share of lines (it counts nothing); a pull
  request comment (needs write access every pipeline job lacks); GitHub Pages and a hosted
  coverage service (the item's comment). Consequences: the board's history lines written
  before keep `lines`, which nothing reads; a project's stage script that wrote only
  `lcov.info` keeps working and gains the summary; the HTML report appears only when the
  tool writes one into the folder; `coverage-reports.mjs` is removed from a project on
  update when unchanged.
- `templates/README.md`: rewrite the paragraph starting `The published board also shows
  test coverage at each level` so it says: the board shows, per level, how many
  acceptance criteria of building and shipped items it covers, with the gaps in
  `coverage.md`; line and branch coverage is the test tool's own report — a stage script
  that measures writes it into `coverage/<stage>/`, `lcov.info` (LCOV, which most tools
  write) plus whatever the tool writes beside it, such as its HTML report; the pipeline
  keeps the folder as the run's artifact `tropis-coverage-<stage>` and shows each file's
  lines and branches on the run's summary page; after a local run,
  `node .tropis/scripts/coverage-summary.mjs <stage>` prints the same table and the
  folder holds the report to open; `coverage/` is ignored by git. Keep the covers-tag and
  by-hand sentences. Remove the `--coverage <folder>` sentence.
- `RELEASES.md`: under `## [Unreleased]`, replace `_Nothing yet._` with a `### Changed`
  heading (check the format other releases use for their headings and follow it) and one
  bullet for the people who run projects: coverage per file now comes from your test
  tool's own report, downloadable from the pipeline run with its HTML pages and
  summarised per file on the run's page; the board no longer shows a share of lines, and
  its workflow no longer reads the pipeline's artifacts; write your stage's whole report
  into `coverage/<stage>/` to get it (FW-084). If another plan has already replaced
  `_Nothing yet._`, add to what is there.

### Task 7 — the backlog

In `feature-catalog.yaml`:

- `test-coverage-per-level-on-the-board`: remove `scripts/coverage-reports.mjs` from
  `modules`, and add one line to the comment block directly above the item:
  `# 2026-12-03: criterion 2 and the share of lines in criteria 3 and 6 were withdrawn by coverage-report-comes-from-the-test-tool (FW-084).`
- `coverage-report-comes-from-the-test-tool`: stay `building` (the reviewer moves it to
  `shipped`). Add, at the end of the comment block above it, one line per criterion
  naming the test that covers it, in the form the lines above
  `test-coverage-per-level-on-the-board` use (`# Criterion <n> by <guard>, <test name>.`).

Run `npm --prefix .tropis run board` is **not** needed: the board file is generated and
ignored.

### Task 8 — verify, hand over

Commit. Then run, from the worktree, and quote each command and its last lines:

1. The two `git grep` commands at the end of Task 3 → print nothing (before the work
   both printed hits).
2. `bash scripts/check-blueprint.sh --guard coverage` → `Guard coverage passed against a clean composed project.`
3. `bash scripts/check-blueprint.sh --guard publish-board` → passed.
4. `bash scripts/check-blueprint.sh --guard set-up-project` → passed.
5. `bash scripts/check-blueprint.sh --guard catalog-entries` → passed.
6. `bash pipeline/unit.sh` → the full self-check's green verdict, and the coverage
   files of Task 5.
7. `npm --prefix .tropis test` → passes (the installed release's checks on this
   repository: the backlog and the covers tags).
8. Red checks: make a throwaway commit that moves the summary step after the upload step
   in one job of `tropis-pipeline.yml`, run check 2, see it fail on that job, drop the
   commit (`git reset --hard HEAD~1`). Do the same with a throwaway commit that sorts the
   summary rows most covered first.
9. `git diff --stat origin/main...HEAD` → every file in the File Structure table.

Append `## Handover report` to this plan file with the six sections the planning rule
names (Task completion, Verification results with tool, version, OS and architecture,
Scope with the worktree path, Judgment calls, What the plan got wrong, Outstanding).
Commit it, run checks 2–7 again, push the branch with
`git push -u origin plan/coverage-report-comes-from-the-test-tool`, and stop.

## Traps

- **The repository root in `coverage-summary.mjs`.** Here the script sits at
  `scripts/`, one folder below the root; in a project at `.tropis/scripts/`, two below.
  So do not derive the root from the script's location alone: ask
  `git rev-parse --show-toplevel` in the current directory, and fall back to two folders
  above the script only when git answers nothing. The pipeline runs it from the
  repository root.
- **The `--coverage` search is narrowed on purpose.** It looks for the publisher's
  removed flag; Jest's own `--coverage`, which Task 5 adds to
  `scripts/check-conformance.sh`, is meant to stay, so that search leaves `scripts/` out
  but for the two files that had the flag.
- **The self-check reads committed content only.** Commit before every
  `check-blueprint.sh` and `pipeline/unit.sh` run, and make red checks throwaway commits.
- **`board-is-a-markdown-file-on-main` and other sprint plans touch the same files.** If
  `origin/main` moved before you finish, do not rebase; the reviewer does.
- **Shipped items' history lines.** Old history lines on a project's board branch hold
  `lines`; `previous()` must ignore that key, not fail on it.
- **The decision number.** Another plan in the sprint may take FW-084 first; the reviewer
  renumbers at rebase if so.

## Handover report

Executed in the worktree `/home/user/tropis-coverage-report`, branch
`plan/coverage-report-comes-from-the-test-tool`, created from `origin/main` at `605735a`
by `.tropis/scripts/isolate-for-plan.sh` (it ran the plan's own isolation command). Run
with node v22.23.5, Jest 30.5.2, git 2.43.0, GNU bash 5.2.21, on Linux x86_64, in a
Claude Code cloud session.

### Task completion

- **Task 1** — done. `scripts/coverage-summary.mjs` is new and listed in
  `scripts/installed-scripts.txt` where `coverage-reports.mjs` stood (the list groups
  the board's scripts together and is not alphabetical). Four tests in
  `describe('the per-file summary, as installed')` in `guards/coverage.test.js`.
- **Task 2** — done in all five jobs; the workflow test replaced.
- **Task 3** — done. `readLcov`, `coverage-reports.mjs`, `--coverage`, `reports()`,
  `percent` and the lines half of the history reading are gone; the history reader is
  `earlierCriteria` (the plan's `previous()`), which reads only `.criteria` and so
  ignores the `lines` key old history lines hold.
- **Task 4** — done.
- **Task 5** — done; v8 coverage worked on the first try (below).
- **Task 6** — done; the decision took FW-084.
- **Task 7** — done; the item stays `building`.
- **Task 8** — done; this report.

### Verification results

1. Before the work both `git grep` commands printed hits (`readLcov` in
   `scripts/coverage.js`, `guards/coverage.test.js`; `coverage-reports` in
   `scripts/installed-scripts.txt`, the board workflow and both guards; `--coverage` in
   `scripts/publish-board.mjs`, `templates/README.md`, the board workflow and both
   guards). After:
   `git grep -nF -e readLcov -e coverage-reports -- scripts guards templates` printed
   nothing, exit 1; `git grep -nF -e "--coverage" -- scripts/publish-board.mjs scripts/coverage.js guards templates`
   printed nothing, exit 1.
2. `bash scripts/check-blueprint.sh --guard coverage` → `Tests: 12 passed, 12 total` /
   `Guard coverage passed against a clean composed project.`
3. `bash scripts/check-blueprint.sh --guard publish-board` → `Tests: 9 passed, 9 total` /
   `Guard publish-board passed against a clean composed project.`
4. `bash scripts/check-blueprint.sh --guard set-up-project` → `Tests: 24 passed, 24 total` /
   `Guard set-up-project passed against a clean composed project.`
5. `bash scripts/check-blueprint.sh --guard catalog-entries` → `Tests: 12 passed, 12 total` /
   `Guard catalog-entries passed against a clean composed project.`
6. `bash pipeline/unit.sh` (7 min) → last line `Self-check passed: every guard caught
   its defect, the clean baseline passed, and the framework repository's own guards
   passed.` `coverage/unit/lcov.info` holds 20 `SF:` records, all under `scripts/`
   (first: `SF:scripts/board-bands.js`), and `coverage/unit/lcov-report/index.html`
   exists. `git status --porcelain` afterwards printed nothing.
   `node scripts/coverage-summary.mjs unit | head -20`:

   ```
   ### Coverage — unit

   The test tool's own report, per file, as it wrote it. The full report, with the tool's HTML pages where it wrote them, is this run's artifact `tropis-coverage-unit`; after a local run it is in `coverage/unit/`.

   | File | Lines | Branches |
   |---|---|---|
   | scripts/take-version.mjs | 203 of 845 (24.0%) | 20 of 32 (62.5%) |
   | scripts/sprint.mjs | 406 of 1181 (34.4%) | 14 of 33 (42.4%) |
   | scripts/pipeline.mjs | 676 of 1766 (38.3%) | 143 of 153 (93.5%) |
   | scripts/main-status.mjs | 128 of 286 (44.8%) | 8 of 19 (42.1%) |
   | scripts/update.mjs | 201 of 335 (60.0%) | 50 of 59 (84.7%) |
   | scripts/plan-overlap.mjs | 127 of 210 (60.5%) | 17 of 32 (53.1%) |
   | scripts/load-yaml.mjs | 14 of 22 (63.6%) | 1 of 2 (50.0%) |
   | scripts/subscriptions.js | 20 of 31 (64.5%) | 1 of 1 (100.0%) |
   | scripts/readme-freshness.js | 79 of 122 (64.8%) | 26 of 26 (100.0%) |
   | scripts/merge-token.mjs | 311 of 445 (69.9%) | 45 of 88 (51.1%) |
   | scripts/next-work.js | 282 of 387 (72.9%) | 56 of 67 (83.6%) |
   | scripts/plan-binding.js | 592 of 715 (82.8%) | 191 of 221 (86.4%) |
   | scripts/installed-files.js | 406 of 415 (97.8%) | 129 of 135 (95.6%) |
   | scripts/rule-claims.js | 88 of 89 (98.9%) | 21 of 23 (91.3%) |
   ```

   The first run of `pipeline/unit.sh` failed its clean baseline on three tests; see
   *What the plan got wrong*. The second, after the fixes, is the one quoted.
7. `npm --prefix .tropis test` → `Test Suites: 13 passed, 13 total`,
   `Tests: 230 passed, 230 total`.
8. Red checks, each a throwaway commit dropped with `git reset --hard HEAD~1`:
   - the unit job's summary step moved after its upload step → check 2 failed:
     `● the shipped workflows › each stage job writes the summary, then keeps the whole
     report folder, after running the stage`, the diff naming `"unit"`;
     `Tests: 1 failed, 11 passed`.
   - the summary sorted most covered first (both comparisons reversed in
     `coverage-summary.mjs`) → check 2 failed: `● the per-file summary, as installed ›
     transcribes each record's own figures, least covered first, …` and `● … › shows at
     most 100 files and says how many more the full report has`;
     `Tests: 2 failed, 10 passed`.
9. `git diff --stat origin/main...HEAD` → 20 files with this report (below).

Checks 2–7 were run again after this report was committed; their results are the
ones above.

### Scope

```
 .gitignore                                         |   1 +
 RELEASES.md                                        |   4 +-
 docs/superpowers/plans/2026-12-03-coverage-report-comes-from-the-test-tool.md | (this report)
 feature-catalog.yaml                               |   6 +-
 framework/DECISIONS.md                             |  41 +++++
 guards/coverage.test.js                            | 301 ++++-----
 guards/pipeline.test.js                            |   1 +
 guards/publish-board.test.js                       |  98 ++---
 guards/set-up-project.test.js                      |   2 +
 pipeline/unit.sh                                   |   3 +-
 scripts/check-conformance.sh                       |  17 +-
 scripts/coverage-reports.mjs                       | 112 ----
 scripts/coverage-summary.mjs                       | 112 ++++
 scripts/coverage.js                                |  60 +--
 scripts/installed-scripts.txt                      |   2 +-
 scripts/publish-board.mjs                          |  73 +--
 scripts/set-up-project.sh                          |   1 +
 templates/README.md                                |  22 +-
 templates/github/tropis-board.yml                  |  12 +-
 templates/github/tropis-pipeline.yml               |  45 ++-
```

Every file is in the File Structure table except `guards/pipeline.test.js` (one line;
see *What the plan got wrong*). Worktree: `/home/user/tropis-coverage-report`.

### Judgment calls

- **Collect from `scripts/**/*.{js,mjs}` relative to Jest's rootDir, the export's root
  (`$STAGE`).** The config is `$STAGE/jest.config.js`, so rootDir is `$STAGE`, and the
  guards import `../scripts/<file>` from `$STAGE/guards/`, which resolves to
  `$STAGE/scripts/` — not the composed project's `$WORK/.tropis/scripts/`, which only
  child processes run. So the plan's glob is the right one as written; the report's
  paths come out as `scripts/<file>`, relative.
- **`COVERAGE` is not exported to the runs `check-conformance.sh` starts**
  (`export -n COVERAGE` after reading it). Without it the variable reached every Jest
  process, and `guards/conformance-output.test.js`, which runs `check-conformance.sh`
  itself with a stub runner, handed the stub the coverage options and broke two of its
  tests. The baseline command line is unchanged when `COVERAGE` is unset; the options
  are passed with `${COVERAGE_OPTS[@]+"${COVERAGE_OPTS[@]}"}`, because bash before 4.4
  (macOS's 3.2) calls an empty array unbound under `set -u`.
- **The board workflow tests compare the job's whole list of commands**
  (`npm --prefix .tropis ci`, `node .tropis/scripts/publish-board.mjs`) instead of
  asserting that no step runs `coverage-reports.mjs`: the plan's own Task 3 search must
  print nothing across `guards/`, and naming the removed script in a test made it print
  two hits. The whole list is the stronger assertion.
- **A blank line before `…and <n> more files, in the full report.`** In Markdown a line
  directly after a table is read as another row, so the line follows the table after a
  blank line.
- **Absolute paths** include Windows drive paths (`C:/…`) after `\` is turned to `/`.
- **The release note's heading is `### What you can now do`**, not `### Changed`: no
  release in `RELEASES.md` uses `### Changed`, and the recent ones use *What you can now
  do* and *Smaller corrections*.
- **The decision record has a Context paragraph**, as FW-083 does, giving the
  developer's feedback; FW-005 is cited for "Tropis counts nothing", as FW-082 cites it.
- No named source was used: the code is written against this repository's own
  `coverage.js`, `publish-board.mjs` and guards. The LCOV field names (`SF`, `LF`, `LH`,
  `BRF`, `BRH`, `end_of_record`) are the format's own.

### What the plan got wrong

- **`guards/publish-board.test.js` had a third expectation of `lines`**: the history
  test of a first publish (near line 201, `{ lines: null, criteria: 0 }` per code level),
  which the plan's list did not name. Updated to `{ criteria: 0 }`.
- **`guards/pipeline.test.js` asserts the `end-to-end-deployed` job's run commands
  exactly** (near line 2867), so Task 2's summary step failed it. It is not in the File
  Structure table; one line adds the summary command to the expected list.
- **`COVERAGE` leaking into `guards/conformance-output.test.js`** (above): the plan said
  nothing else in `check-conformance.sh` changes; one more line was needed.
- **Task 3's first search and its own test contradicted each other** (above).

### Outstanding

- Nothing from the plan. The reviewer moves the item to `shipped`, and renumbers FW-084
  at rebase if another plan has taken it.
- Not checked here: a real GitHub Actions run of the new steps (the summary appended to
  `$GITHUB_STEP_SUMMARY`, the folder upload). The pipeline running on the pull request
  exercises them in this repository only if its installed release carries them, which
  it does not until a release is installed.

## Review record

### Checks re-run

By the specifying session, on node v22.23.5, Jest 30.5.2, git 2.43.0 and bash 5.2.21,
Linux x86_64, in a cloud session:

- Before the rebase, at `2961d27`: `bash scripts/check-blueprint.sh --guard coverage`,
  `Tests: 12 passed, 12 total`, `Guard coverage passed against a clean composed
  project.`; `--guard publish-board`, `Tests: 9 passed, 9 total`, passed.
- Re-break: a throwaway commit reversing the summary's sort in
  `scripts/coverage-summary.mjs` made `--guard coverage` print `Tests: 2 failed, 10
  passed, 12 total` and `Guard coverage FAILED`; the commit was dropped.
- After rebasing on `origin/main` at `45278b2`, on the commit carrying this record:
  `bash pipeline/unit.sh` exited 0, last line `Self-check passed: every guard caught its
  defect, the clean baseline passed, and the framework repository's own guards passed.`,
  and left `coverage/unit/lcov.info` with 20 `SF:` records and `coverage/unit/lcov-report/`,
  with `git status --porcelain` showing nothing of it. `npm --prefix .tropis test` first
  failed one test, `gives every review record a Learnings routed section`, because this
  record's sections were bold labels rather than `###` headings. Fixed; re-run, it printed
  `Test Suites: 13 passed, 13 total` and `Tests: 235 passed, 235 total`, and
  `--guard catalog-entries` passed.
- The executor's diagnoses checked: `guards/pipeline.test.js` near line 2867 does list
  the `end-to-end-deployed` job's commands exactly, so the new summary step needed one
  line there; `check-conformance.sh` is itself run by guards
  (`guards/conformance-output.test.js`), so an exported `COVERAGE` would have reached
  them, and `export -n` keeps it to the clean baseline.

### Found



- Public exposure: the diff was read for private material (names, other projects, home
  paths, hostnames, email addresses); nothing found beyond the `example.com` identities
  tests already used.
- The plan's file table missed `guards/pipeline.test.js` and a third `lines`
  expectation in `guards/publish-board.test.js`; both changes are the minimum the plan's
  own work demanded. The plan's Task 3 search for `coverage-reports` could not print
  nothing while its own test named that file; the executor compared the board job's
  whole command list instead, which is stricter.
- Two rebases: the first conflicted only in `RELEASES.md` `[Unreleased]` (a file every
  plan touches), resolved by keeping both entries; the second was clean. FW-084 was still
  free.

### Outstanding disposition



- The new summary and upload steps have not run on GitHub: this repository's own
  workflow is the installed release, which uploads only `lcov.info` until a release
  carrying this change is installed. Dropped as a backlog item: the next release's
  install runs them on the first pipeline run, and a failure there is a red main branch
  that `main-status.mjs` reports.
- Renumbering FW-084: not needed, it was free at merge.

### Learnings routed

one finding generalises: a plan that adds a step to a workflow job
must list every guard that pins that job's steps, and here two did
(`guards/coverage.test.js`, `guards/pipeline.test.js`). The planning rule's *Something
else writes or reads a shape you are changing* already covers it; no new rule. Nothing
else generalises.

### Merged because

every acceptance criterion has a test that runs it, the guards this
change touches pass and one goes red when the summary's order is broken, and the only
deviations from the file table are edits the plan's own work required.
