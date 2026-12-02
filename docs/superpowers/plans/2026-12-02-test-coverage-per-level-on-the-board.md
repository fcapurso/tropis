# The published board shows test coverage at every test level — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the board branch `tropis/board` shows, for each test level (sanity, unit,
integration, end-to-end, by hand), how much of the code the level ran and how many
acceptance criteria it covers, lists every criterion nothing covers as a gap, and keeps
each figure in its history so the landing page can show how it moved. Tropis measures
nothing itself: a stage script that measures leaves an LCOV report, the pipeline keeps it,
the board workflow fetches it, and the publisher reads it. Criterion coverage comes from
tags in tests and from the verification log, and the project's checks refuse a tag that
names nothing.

**Backlog item:** `test-coverage-per-level-on-the-board` in `feature-catalog.yaml` (type
feature). No spec: the developer raised and shaped it on 2026-12-02 (the comment above the
item); the specifying session settled what the comment left open, below. This plan is its
specification.

**One plan:** what becomes true is one sentence — the published board shows code and
criterion coverage at every test level, and how both have moved.

**Model tier: Large.** Everything is specified, but the executor writes two scripts and a
shared module, extends the publisher, two shipped workflows and a shipped guard, adds a
conformance defect, and builds a test harness with a `gh` shim and a git history whose
commits differ in prose only, modelled on existing guards.

**Merge authority: parent review.** The specifying session reviews, opens the pull request
and merges. Stop after Task 8; do not open a pull request, write a review record or merge.

**Merges after:** one-guard-recipe-names-framework-root, integration-stage-keeps-its-evidence, isolation-reads-the-plan-from-the-base-it-isolates-from

**No fresh-agent check is owed:** the plan changes no rule, no command and no framework
document other than the decision record. Telling agents to tag their tests is left to a
rule change of its own (Task 7 records it as an idea).

**What the specifying session verified on 2026-12-02, against `origin/main` at `3b9a628`
(node v22, Linux x86_64):**

- `scripts/publish-board.mjs` builds the page, reads the catalog and bands, and pushes one
  commit holding `index.html`, `README.md` and `history.jsonl` to `tropis/board` with git
  alone, retrying a lost race up to five times; `landingPage()` writes the README and
  `main()` writes the history line with keys in the order `commit, builtAt, open, shipped,
  statuses`. `guards/publish-board.test.js` pins the three file names (case 1), the key
  order (case 3), and in *the shipped board workflow* that the workflow's and the job's
  permissions are exactly `{ contents: 'write' }` and that a step runs exactly
  `node .tropis/scripts/publish-board.mjs`. It stages the scripts listed in its `SCRIPTS`
  constant at `.tropis/scripts/` in a clone of a local bare origin.
- `scripts/pipeline.mjs` exports `STAGES` (`framework, sanity, unit, integration,
  end-to-end, deploy`) and `isProseAndFramework(paths, proseText)`; the prose list is
  `pipeline/prose.txt`, read as `readProse` reads it (absent → `null`). Its command block
  runs only when the file is the program, so importing it runs nothing.
- `templates/github/tropis-pipeline.yml` has one job per stage: `sanity`, `unit`,
  `integration`, `end-to-end` (each `run: node .tropis/scripts/pipeline.mjs run <stage>`),
  and `end-to-end-deployed`, which runs the end-to-end stage in the branch's environment.
  `end-to-end` requires `end-to-end-on != 'environment'` and `end-to-end-deployed`
  requires `end-to-end-on == 'environment'`, so at most one of them runs in a run.
  `end-to-end-deployed` already uploads `end-to-end-evidence` with
  `actions/upload-artifact@v7`, asserted in `guards/pipeline.test.js` near line 2873.
  `guards/pipeline.test.js` near line 2832 asserts only the `plan` job declares
  permissions.
- `templates/github/tropis-board.yml` has one job, `board`, with `contents: write` at the
  workflow and the job, that checks out with `fetch-depth: 0`, installs `.tropis`, and
  runs the publisher.
- Shipped guards import shared code as `../scripts/<file>`, which resolves both here
  (`guards/` → `scripts/`) and in a project (`.tropis/guards/` → `.tropis/scripts/`):
  `guards/plan-dispatchable.test.js` and `guards/rule-claims.test.js` do. A script ships
  when it is listed in `scripts/installed-scripts.txt`; `scripts/set-up-project.sh` and the
  conformance `compose()` install from that list.
- `guards/catalog-entries.test.js` is copied into every project and reads the project at
  `FRAMEWORK_ROOT` (or two folders up). `scripts/check-conformance.sh` proves each guard
  can fail: `CASES` lines `<defect>:<guard>`, each defect an overlay folder
  `fixtures/defects/<defect>/` copied over `fixtures/base/`. `fixtures/base/` is a project
  with its own `feature-catalog.yaml` (one entry, `example-entry`, shipped, one criterion)
  and an empty `src/frontend/`.
- `docs/verification-log.md`: entries are `### ` headings under `## Entries`; the template
  above them sits inside a fenced code block and also contains a `### ` line. Each entry
  has `- **Result:** <pass | pending | fail … | skipped …>` and
  `- **Closes:** \`<id>\` — "<criterion text>"`, sometimes several ids and quotes on one
  line, sometimes a parenthesis after a quote, and `#### Round 2` sub-sections with
  their own Result line.
- The latest decision is FW-081, which says the history file gives "later work, such as
  coverage over time, a place to append to".
- `backlog-board-online-without-a-checkout`'s first criterion says the branch "holds three
  files"; this plan adds a fourth.
- `integration-stage-keeps-its-evidence` is `building` and its plan edits
  `templates/github/tropis-pipeline.yml`; the claim's overlap check wrote
  `Merges after` for it into this header, and for `one-guard-recipe-names-framework-root`,
  whose plan edits `scripts/check-conformance.sh`.

**Decided by the specifying session:**

- **Levels** are the four code stages, `sanity`, `unit`, `integration`, `end-to-end`
  (`STAGES` without `framework` and `deploy`), and `by hand`, the verification log. The
  scheduled watch of outside services is outside the pipeline and has no level.
- **The tag names its level.** A test names what it covers with
  `covers <level>: <backlog id>#<criterion number>`, several references separated by
  commas, in a comment in any language. The shaping comment wrote `covers:` with no level;
  nothing in a project says which level a file belongs to without a configuration file of
  its own, and the tag beside the test is where a reader looks. Criterion numbers count
  from 1 in the item's `acceptanceCriteria`.
- **Code coverage is the share of lines run**, summed over an LCOV report's records
  (`LH`/`LF`, or its `DA` lines where a record has no `LF`). A level with no report, or a
  report with no lines, is `not measured`, never 0%.
- **The report travels as an artifact.** Each stage job uploads `coverage/<stage>/lcov.info`
  as `tropis-coverage-<stage>`. On a push to the default branch, before publishing, a new
  script asks GitHub for those artifacts and takes, per stage, the newest one from a
  commit whose code is the published commit's: the same commit, or one that differs from it
  only in prose and framework files. That is the pull request's head for a squash-merged
  up-to-date branch, which is the commit whose stages the main branch's run skips as
  already passed. The publisher reads a folder and knows nothing of GitHub, so another
  host's CI fills the folder its own way.
- **Gaps count criteria of `shipped` and `building` items.** An idea has none, and a
  shaped item is not built.
- **Fresh-agent checks are not a level** at first: they are recorded in commit bodies and
  check framework text, not a backlog item's criteria. Left out, with no merge gate on any
  figure and no coverage of the framework's own Bash scripts, as the shaping comment said.
- **The full list lives in a fourth file, `coverage.md`,** which the host renders as the
  README is; `index.html` is unchanged.
- **The scan skips what is not the project's own tests:** dot-folders, `node_modules`,
  `docs/` and `coverage/` at the root, the root's `feature-catalog.yaml`, and any folder
  below the root holding a `feature-catalog.yaml` of its own (another project — in this
  repository the conformance fixtures). Text that is not followed by a reference is not a
  tag, so the operator guide and the decision record can show the form with placeholders.

---

## Delivers

test-coverage-per-level-on-the-board

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-coverage-levels -b plan/test-coverage-per-level-on-the-board origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Nothing reaches the network.** Every test uses local bare repositories and shims; do
  not push `tropis/board` to the real `origin`, and do not call the real `gh`.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## The change — `scripts/coverage.js` (new, shipped)

An ES module, first line `// Shared machinery: no part of this file is project-owned.`,
then a module comment. Its examples use placeholders (`<level>`, `<backlog id>`), never a
concrete tag (*Traps*). Exports:

- `LEVELS`: `['sanity', 'unit', 'integration', 'end-to-end', 'by-hand']`, and
  `CODE_LEVELS`, the first four, derived from `STAGES` imported from `./pipeline.mjs`
  (every stage but `framework` and `deploy`). `levelName(level)` returns `by hand` for
  `by-hand`, otherwise the level.
- `readLcov(text)` → `{ hit, found }` or `null`. Records run from `SF:` to
  `end_of_record`. Per record: the `LF:`/`LH:` values when `LF:` is present, otherwise the
  number of `DA:` lines (`found`) and of `DA:` lines whose count, the second field, is
  above 0 (`hit`). Summed over records; `null` when the sum of `found` is 0.
- `scanTags(root)` → `[{ file, line, level, id, n }]`, `file` relative to `root` with `/`
  separators, `line` from 1, sorted by file then line. It walks `root` (no git: the
  self-check exports have no `.git`), in sorted order, not following symbolic links, and
  skips: any folder whose name starts with `.`; `node_modules`; `docs` and `coverage`
  directly under `root`; any folder below `root` that holds a file `feature-catalog.yaml`;
  the file `feature-catalog.yaml` directly under `root`; files over 1 MiB; files whose first
  8000 bytes hold a NUL byte. In each line, every match of
  `/\bcovers (sanity|unit|integration|end-to-end): /g` is followed by references matched
  from that point: `^\s*([a-z0-9][a-z0-9-]*)#(\d+)`, then repeatedly `^\s*,\s*([a-z0-9][a-z0-9-]*)#(\d+)`.
  Each reference is one tag; a match followed by no reference yields nothing.
- `tagProblems(tags, catalog)` → strings, one per tag that names an id no catalog item has
  (`<file>:<line>: covers names <id>, which is not a backlog item`) or a number outside
  1 to the item's criteria count (`<file>:<line>: covers names <id>#<n>, but <id> has <k>
  acceptance criteria`).
- `manualCovers(logText, catalog)` → a `Set` of `<id>#<n>`. Lines inside fenced code
  blocks (between lines starting with three backticks) are ignored. An entry runs from a
  line starting `### ` to the next such line. It counts only when its last line starting
  `- **Result:**` has, after that label, text that starts with `pass` once trimmed. On each
  of its lines starting `- **Closes:**`, read in order the backticked spans and the
  straight-double-quoted strings: a quoted string belongs to the nearest backticked span
  before it that is a catalog id, and covers that item's criterion whose text equals the
  quote once both have every run of whitespace collapsed to one space and are trimmed.
  A quote that matches nothing is ignored.
- `coverageFacts({ catalog, tags, manual, reports })` → the figures the publisher writes.
  `reports` maps a code level to `readLcov`'s result or `null`. Counted items are those
  with `status` `building` or `shipped` and at least one criterion. Returns
  `{ levels, criteria, covered, gaps, items }`: `levels` an object in `LEVELS` order,
  each code level `{ lines: { hit, found } | null, criteria }`, `by-hand` `{ criteria }`,
  where `criteria` counts the distinct counted criteria that level covers; `criteria` the
  number of counted criteria; `covered` how many some level covers; `gaps` the rest;
  `items` the counted items in catalog order with `building` ones first, each
  `{ id, title, status, criteria: [{ text, levels: [...] }] }`, `levels` in `LEVELS`
  order.

## The change — `scripts/publish-board.mjs`

1. **Argument:** `--coverage <folder>`, resolved from the current directory. For each code
   level, `<folder>/<level>/lcov.info` read with `readLcov` when the file exists, else
   `null`. Without `--coverage`, every code level is `null`. Update the usage line and the
   module comment.
2. **Facts:** `scanTags(root)`; `manualCovers` of `docs/verification-log.md` when it
   exists, else an empty set; `coverageFacts`.
3. **History line:** a sixth key, `coverage`, after `statuses`:
   `{ levels, criteria, covered, gaps }` exactly as `coverageFacts` returns them (no
   `items`).
4. **Landing page:** after the `## Next` section and before `## The whole board`:

   ```
   ## Test coverage

   | Level | Lines run | Criteria covered |
   |---|---|---|
   | sanity | not measured | 0 |
   | unit | 82.4% of 1498 lines (was 80.1%) | 12 (was 10) |
   | integration | not measured | 3 |
   | end-to-end | not measured | 0 |
   | by hand | — | 5 |

   18 of 240 acceptance criteria of shipped and building backlog items are covered at some level; 222 are gaps, listed in [coverage.md](coverage.md).
   ```

   The percentage is `hit / found * 100` with one decimal, then `% of <found> lines`. A
   `(was …)` follows a figure when an earlier line of the branch's history has that figure
   and the latest such line's figure, formatted the same way, differs: for lines, the
   latest earlier line whose `coverage.levels[level].lines` is not null; for criteria, the
   latest earlier line that has `coverage`. Lines written before this change have no
   `coverage` and are passed over. The previous history is already read by `readBranch`;
   when a lost race makes the publisher re-read the branch, it rewrites the landing page
   from the history it just read.
5. **`coverage.md`**, a fourth file on the branch:

   ```
   # <title> — test coverage by criterion

   Built from commit `<short>` at <same time as README>. A criterion nothing covers is a **gap**.

   ## <item title> (`<id>`), <status>

   1. <criterion text> — unit, by hand
   2. <criterion text> — **gap**
   ```

   Items in `coverageFacts`'s order, criteria numbered from 1, levels by `levelName`
   joined with `, `. With no counted item, the body after the first paragraph is
   `No shipped or building backlog item has acceptance criteria.`
6. The success line, the exits and the git plumbing are unchanged.

## The change — `scripts/coverage-reports.mjs` (new, shipped)

A program, first line `// Shared machinery: no part of this file is project-owned.`, a
module comment with usage and exits:

```
node .tropis/scripts/coverage-reports.mjs --into <folder>
```

Run on GitHub from a checkout of the commit to publish, with `gh` authenticated. For each
code level, in order:

1. `gh api "repos/{owner}/{repo}/actions/artifacts?name=tropis-coverage-<level>&per_page=20"`,
   parsed as JSON; candidates are `artifacts` not `expired`, newest `created_at` first.
2. A candidate's commit is `workflow_run.head_sha`. It qualifies when it is `HEAD`, or when
   it is available locally — after `git fetch --quiet --no-write-fetch-head origin <sha>`
   if `git cat-file -e <sha>^{commit}` fails, a failed fetch disqualifying it — and
   `git diff --name-only --no-renames <sha> HEAD` lists only paths `isProseAndFramework`
   accepts with `pipeline/prose.txt` (or none). At most ten candidates are tried.
3. For the first that qualifies: `gh run download <workflow_run.id> --name
   tropis-coverage-<level> --dir <folder>/<level>`. Print
   `coverage-reports: <level> from run <run id> at <sha7>`.
4. Otherwise print `coverage-reports: <level> has no report for this code`. When `gh`
   cannot be run or exits non-zero for the list or the download, print
   `coverage-reports: <level> could not be fetched — <first stderr line or the error>`.

Exit 0 whatever was found; exit 2 with a usage line on stderr for missing or unknown
arguments. Never runs `gh` with GraphQL (`gh api` on a REST path and `gh run download`
only).

## The change — `templates/github/tropis-pipeline.yml`

In each of the jobs `sanity`, `unit`, `integration`, `end-to-end` and
`end-to-end-deployed`, after the step that runs the stage (in `end-to-end-deployed`,
after the `run end-to-end` step and before its evidence upload), add:

```yaml
      # Keeps the stage's coverage report, when it left one, for the board. FW-082.
      - if: ${{ !cancelled() }}
        uses: actions/upload-artifact@v7
        with:
          name: tropis-coverage-<stage>
          path: coverage/<stage>/lcov.info
          if-no-files-found: ignore
```

with `<stage>` the job's stage (`end-to-end` in both end-to-end jobs). No permissions
change: uploading needs none.

## The change — `templates/github/tropis-board.yml`

Workflow and job `permissions` become `contents: write` and `actions: read` (listing and
downloading artifacts). Before the publisher, a step:

```yaml
      - run: node .tropis/scripts/coverage-reports.mjs --into "$RUNNER_TEMP/tropis-coverage"
        env:
          GH_TOKEN: ${{ github.token }}
```

and the publisher's step becomes
`node .tropis/scripts/publish-board.mjs --coverage "$RUNNER_TEMP/tropis-coverage"`. Update
the header comment: the board also shows coverage, read from the pipeline's artifacts.

## The change — `guards/catalog-entries.test.js` (shipped)

In `catalog invariants`, a case
`'names only backlog items and their criteria in covers tags'`: `tagProblems(scanTags(root), catalog)`
equals `[]`. Import from `../scripts/coverage.js`. Extend the module comment by one
sentence.

## The change — conformance

- `scripts/check-conformance.sh`: add `dangling-covers-tag:catalog-entries` to `CASES`,
  beside the other `catalog-entries` lines.
- `fixtures/defects/dangling-covers-tag/feature-catalog.yaml`: a byte-for-byte copy of
  `fixtures/base/feature-catalog.yaml`. It makes the folder a project of its own, so the
  scan of this repository skips it once a release with the guard is installed here.
- `fixtures/defects/dangling-covers-tag/src/frontend/kiln.test.js`: one line,
  `// covers unit: no-such-entry#1`.

## The change — `framework/DECISIONS.md`

A new **FW-082: The board shows coverage at each test level, read from what the project
measures** (Date 2026-12-02, Status Accepted, *Amends FW-081*), written from *Decided by
the specifying session* above: Decision (levels; LCOV per stage at
`coverage/<stage>/lcov.info`, kept as an artifact and fetched for the same code; the tag
`covers <level>: <backlog id>#<criterion number>` with placeholders; by hand from the
verification log's passed entries; gaps of shipped and building items; the history line's
`coverage`; `coverage.md`; the guard), Rejected (Tropis running a coverage tool, FW-005; a
tag without a level, or levels by path, which needs a configuration file per project;
stage jobs writing to the board branch, since a pull request's code is not the main
branch's; fresh-agent checks as a level; a merge gate on a figure; the figures inside
`index.html`), Consequences (a level reads not measured until its stage script writes a
report; a push to main whose own run measures, rather than one skipped as passed, is
published before that run ends and shows the newest earlier report of the same code or
none; tags name criteria by number, so reordering an item's criteria moves its tags and
the guard catches a number past the end only). Add `Amended by FW-082.` at the end of
FW-081's Decision paragraph.

## The change — `templates/README.md` (the operator guide)

After the paragraph about `tropis-board.yml` (near line 57), a short paragraph: the
published board shows test coverage per level; a stage script that measures writes
`coverage/<stage>/lcov.info` (LCOV, which most coverage tools write); a test names what it
covers with `covers <level>: <backlog id>#<criterion number>` in a comment, and the
project's checks refuse one naming nothing; the by-hand level is the verification log's
passed entries; another host's CI fills a folder of `<level>/lcov.info` and passes it to
the publisher with `--coverage`.

## Tests

### `guards/coverage.test.js` (new, first line `// Level: unit`)

Build every concrete tag from parts (`` `cov${'ers'} unit: …` ``) — *Traps*. Cases:

1. `readLcov`: two records with `LF`/`LH` sum; a record with only `DA` lines counts them;
   text with no lines returns `null`.
2. `scanTags` on a scratch tree: tags in `//`, `#` and `/* … */` comments, a
   comma-separated list, two tags on one line; nothing from a dot-folder, `node_modules`,
   root `docs/` and `coverage/`, a nested folder with its own `feature-catalog.yaml`, a
   binary file, the root `feature-catalog.yaml`; a match followed by no reference yields
   nothing; files and lines as specified.
3. `tagProblems`: an unknown id and a number past the end each give the specified line; a
   valid tag gives none.
4. `manualCovers`: a passed entry's quotes count; a `pending` and a `fail` entry's do not;
   a later round's `pass` counts and a later round's `fail` cancels an earlier `pass`; a
   quote is attributed to the id before it when a line names two ids; the fenced template
   is ignored; whitespace differences between quote and criterion do not matter.
5. `coverageFacts`: only building and shipped items count, building first; levels, covered
   and gaps as specified.
6. `coverage-reports.mjs`, run as installed (`.tropis/scripts/` in a clone of a local bare
   origin, `gh` a shim first on `PATH` answering from a JSON file and writing
   `lcov.info` for `run download`): a newer artifact from a commit that changed code is
   passed over for an older one whose commit differs only in a `docs/` file; the artifact
   of `HEAD` is taken; a level with no qualifying artifact prints its line; a `gh` that
   exits 1 prints the could-not-be-fetched line and the script exits 0; no `gh`
   invocation contains `graphql`.
7. The workflows: in `templates/github/tropis-pipeline.yml`, each of the five jobs has the
   upload step after its stage step, with the specified `if`, name, path and
   `if-no-files-found`; in `templates/github/tropis-board.yml`, the permissions and the two
   steps in order.

### `guards/publish-board.test.js` (changed)

Case 1 expects four files; case 3 expects `coverage` as the sixth key, with every code
level `lines: null` when no `--coverage` is passed; the workflow case expects the new
permissions and steps. New cases: with a `--coverage` folder holding a unit report, a
tagged test file in the clone and a passed verification-log entry, the landing page's
table, summary line and `coverage.md` are as specified; a second publish with a different
report shows `(was …)` beside both figures; a level with no report reads `not measured`.

## Traps

- **A concrete tag in this repository is scanned.** Once a release with the guard is
  installed here, `catalog-entries` scans every file outside the skipped folders,
  `guards/`, `scripts/`, `templates/` and `framework/` included. Write tags in tests from
  parts and examples in prose with placeholders. The conformance overlay is safe only
  because it holds its own `feature-catalog.yaml`.
- **The self-check reads `HEAD` only.** Commit before each run.
- **`npm --prefix .tropis test` runs the installed release's checks, not this source.**
  It must stay green; it shows nothing of this change.
- **Run one guard alone the way the self-check runs it.** In an export of `HEAD`
  (`git archive`), write a `{"type":"module"}` package file, copy
  `templates/framework-jest.config.js` to `jest.config.js`, link a `node_modules`
  holding Jest (the self-check installs one under `.self-check/`), and run
  `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/<name>.test.js`.
  `scripts/check-blueprint.sh` shows each step. Say the exact commands in the handover.
- **The publisher's clone in the tests has no git identity**, and `HOME` is an empty
  folder; keep it so.
- **`integration-stage-keeps-its-evidence` and `one-guard-recipe-names-framework-root`
  edit the same files.** Do not wait for them or merge from them; the reviewer rebases at
  merge.
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*.

## File Structure

| File | Change |
|---|---|
| `scripts/coverage.js` | new: LCOV, tags, verification log, figures |
| `scripts/coverage-reports.mjs` | new: fetches the reports on GitHub |
| `scripts/publish-board.mjs` | `--coverage`, the history key, the landing page section, `coverage.md` |
| `scripts/installed-scripts.txt` | the two new scripts shipped |
| `scripts/check-conformance.sh` | the new defect case |
| `fixtures/defects/dangling-covers-tag/feature-catalog.yaml` | new: copy of the base catalog |
| `fixtures/defects/dangling-covers-tag/src/frontend/kiln.test.js` | new: the dangling tag |
| `fixtures/README.md` | only if a guard requires the new defect listed there |
| `guards/catalog-entries.test.js` | the tag case |
| `guards/coverage.test.js` | new: seven cases |
| `guards/publish-board.test.js` | four files, the history key, the workflow, three new cases |
| `guards/pipeline.test.js` | only if it fails because of the new upload steps |
| `guards/set-up-project.test.js` | only if it fails because of the new scripts |
| `guards/dispatch.test.js` | only if it fails because of the new scripts |
| `guards/framework-checks-workflow.test.js` | only if it fails because of the workflow changes |
| `templates/github/tropis-pipeline.yml` | five upload steps |
| `templates/github/tropis-board.yml` | permissions, the fetch step, the publisher's argument |
| `framework/DECISIONS.md` | FW-082; FW-081's amendment line |
| `templates/README.md` | one paragraph |
| `RELEASES.md` | one bullet under `## [Unreleased]` (Task 7) |
| `feature-catalog.yaml` | the item to `shipped` with its criteria mapped; the earlier board item's first criterion; one new idea (Task 7) |
| `docs/backlog-board/bands.yaml` | the item's row removed (Task 7) |
| `docs/superpowers/plans/2026-12-02-test-coverage-per-level-on-the-board.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output.

Doc closeout, decided by the specifying session: a decision record (FW-082) and the
operator guide; no rule (the rule telling agents to tag is a new idea); no upstream queue,
this repository is the upstream; the product's README is refreshed by `/refresh-readme`.

## Tasks

### Task 0 — Setup in the worktree

`npm --prefix .tropis ci`, then `git status --porcelain` (expected: nothing), then
`bash scripts/check-blueprint.sh` (expected: last line starts `Self-check passed`).
Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The tests, red

Write `guards/coverage.test.js` and the changes to `guards/publish-board.test.js`. Commit.
Run both alone (*Traps*). Expected: every case of `coverage.test.js` fails (no module, no
script, no workflow steps); in `publish-board.test.js` the changed and new cases fail and
the others pass. Paste the failing names.

### Task 2 — The shared module

Write `scripts/coverage.js` and list it in `scripts/installed-scripts.txt`. Commit. Cases 1
to 5 of `coverage.test.js` pass. Paste the `Tests:` line. If a case fails because the
plan's expected output is wrong rather than the code, fix the case only where the plan's
prose says otherwise, and record it under *What the plan got wrong*.

### Task 3 — The publisher

Change `scripts/publish-board.mjs`, and add `coverage.js` and `pipeline.mjs` to the test's
`SCRIPTS` list. Commit. Every case of `publish-board.test.js` but the workflow case passes.

### Task 4 — Fetching the reports, and the workflows

Write `scripts/coverage-reports.mjs`, list it in `scripts/installed-scripts.txt`, and
change both workflows. Commit. Both guards pass alone; then `bash scripts/check-blueprint.sh`
(last line starts `Self-check passed`). Fix only the guards *File Structure* allows.

### Task 5 — The shipped guard and its defect

Add the case to `guards/catalog-entries.test.js`, the `CASES` line and the overlay.
Commit. `bash scripts/check-blueprint.sh`: the output has a line
`caught      dangling-covers-tag    catalog-entries` and the last line starts
`Self-check passed`. If it reads `NOT CAUGHT` or `CANNOT RUN`, fix the guard or the
overlay and run it again.

### Task 6 — The decision record and the operator guide

Make the `framework/DECISIONS.md` and `templates/README.md` changes. Commit.
`bash scripts/check-blueprint.sh`.

### Task 7 — Release note, backlog and board

1. In `RELEASES.md`, add under `## [Unreleased]`, after the existing bullets:
   `- The published board shows test coverage at every test level: for sanity, unit, integration, end-to-end and by hand, how much of the code each ran and how many acceptance criteria it covers, every criterion nothing covers listed as a gap in \`coverage.md\`, and how each figure moved since the last publish. A stage script that measures writes \`coverage/<stage>/lcov.info\`; a test names what it covers with a \`covers <level>: <backlog id>#<criterion number>\` comment, and the project's checks refuse one that names nothing (FW-082).`
2. In `feature-catalog.yaml`:
   - On `test-coverage-per-level-on-the-board`: `status: shipped`; leave
     `acceptanceCriteria` as they are; `modules` lists `scripts/coverage.js`,
     `scripts/coverage-reports.mjs` and `scripts/publish-board.mjs`. After the existing
     comment lines above it, add
     `# Shipped by docs/superpowers/plans/2026-12-02-test-coverage-per-level-on-the-board.md.`
     and one comment line per criterion naming the cases that cover it.
   - On `backlog-board-online-without-a-checkout`, first criterion: replace `holds three
     files built from that commit, the board page index.html, a landing page README.md and
     history.jsonl` with `holds files built from that commit, among them the board page
     index.html, a landing page README.md and history.jsonl`; add the comment line
     `# Its first criterion no longer counts the files: test-coverage-per-level-on-the-board added coverage.md.`
     above it, after its existing comments.
   - Add, after `test-coverage-per-level-on-the-board`, a new item with the comment
     `# 2026-12-02, left out of test-coverage-per-level-on-the-board's plan, which added the tag without a rule.`:
     id `tests-name-the-criteria-they-cover`, title
     `An agent writing a test tags the acceptance criterion it covers`, status `idea`,
     value `The board counts a criterion as covered at a level only when a test carries a covers tag naming it, and nothing tells an agent writing a test to add one, so criteria stay gaps on the board although tests cover them. The test rule says when to tag and how.`,
     `acceptanceCriteria: []`, type `improvement`, layer `product`, no `blockedBy`,
     `modules: []`, `refs: []`.
3. In `docs/backlog-board/bands.yaml`, delete the shipped item's block, nothing else.
4. Commit. Run `npm --prefix .tropis test` and paste the `Tests:` line.

### Task 8 — Verification and handover

1. Everything committed: `npm --prefix .tropis test` (paste the `Tests:` line),
   `bash scripts/check-blueprint.sh` (paste the last line and the `dangling-covers-tag`
   line), `guards/coverage.test.js` and `guards/publish-board.test.js` alone (paste each
   `Tests:` line), and `git diff --stat origin/main...HEAD` (paste it; every file in
   *File Structure*).
2. Run the scan on this repository itself and paste the output:
   `node -e "import('./scripts/coverage.js').then(async (m) => { const YAML = (await import('./scripts/load-yaml.mjs')).default; const fs = await import('node:fs'); const c = YAML.parse(fs.readFileSync('feature-catalog.yaml', 'utf8')); const t = m.scanTags('.'); console.log(t.length, m.tagProblems(t, c)); })"`
   — expected `0 []`. Anything else means a concrete tag landed in a scanned file: fix it.
3. Append `## Handover report` to this plan with the six sections the planning rule
   names: Task completion, Verification results (each command, its output, and the tool,
   version, operating system and architecture — never the computer's name), Scope,
   Judgment calls, What the plan got wrong, Outstanding (say that the workflows first run
   in a project only once a release carrying them is installed, so no artifact, fetch or
   published coverage has been seen on GitHub). Commit, and run the self-check again on
   that commit.
4. `git push -u origin plan/test-coverage-per-level-on-the-board`. **Do not open a pull
   request**, write a review record, set auto-merge or merge. Leave the worktree in place.

## Handover report

### Task completion

| Task | Commit | State |
|---|---|---|
| 0 Setup | — | done; the first self-check on the base `967e6dd` was red on a timing flake in a guard this plan does not touch (*Outstanding*) |
| 1 Tests, red | `test(board): coverage at each test level, red` | done |
| 2 Shared module | `feat(board): shared machinery for coverage at each test level` | done |
| 3 Publisher | `feat(board): the published board shows coverage at each test level` | done |
| 4 Fetch script and workflows | `feat(board): the pipeline keeps each stage's coverage report and the board fetches it` | done |
| 5 Shipped guard and defect | `feat(catalog): the project's checks refuse a covers tag that names nothing` | done |
| 6 Decision record and operator guide | `docs(board): FW-082 and the operator guide on coverage at each level` | done |
| 7 Release note, backlog, bands | `chore(backlog): ship test-coverage-per-level-on-the-board` | done |
| 8 Verification and handover | this commit | done |

### Verification results

Run with git 2.43.0 and node v22.23.5 on Linux x86_64, in a Claude Code cloud session.

One guard alone, as the self-check stages it: in an empty scratch folder,
`git -C <worktree> archive HEAD | tar -x`, `echo '{"type":"module"}' > package.json`,
`cp templates/framework-jest.config.js jest.config.js`,
`ln -s <worktree>/.self-check/node_modules node_modules`, then
`node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/<name>.test.js`.

- Task 1, red: `Tests: 17 failed, 4 passed, 21 total` for both guards together. Every case
  of `coverage.test.js` failed (11). In `publish-board.test.js` these failed: *publishes
  the board, a landing page and a history line to tropis/board, leaving main alone*; *each
  publish appends one history line and keeps the earlier ones*; the three new cases in
  *test coverage on the board*; and the workflow case. The other four passed.
- Task 2, `guards/coverage.test.js`: `Tests: 4 failed, 7 passed, 11 total`; the four
  failures were cases 6 and 7 (script and workflows not yet written), cases 1 to 5 passed.
- Task 3, `guards/publish-board.test.js`: `Tests: 1 failed, 9 passed, 10 total`, the
  workflow case alone failing.
- Task 4: both guards `Tests: 21 passed, 21 total`; `bash scripts/check-blueprint.sh`
  ended `Self-check passed: every guard caught its defect, the clean baseline passed, and
  the framework repository's own guards passed.`
- Task 5 and 6: the self-check passed each time, with
  `  caught      dangling-covers-tag    catalog-entries`.
- Task 7: `npm --prefix .tropis test` → `Tests: 225 passed, 225 total`.
- Task 8, on `921b83f` (everything but this report):
  - `npm --prefix .tropis test` → `Tests: 225 passed, 225 total`
  - `bash scripts/check-blueprint.sh` → `  caught      dangling-covers-tag    catalog-entries`
    and `Self-check passed: every guard caught its defect, the clean baseline passed, and
    the framework repository's own guards passed.`
  - `guards/coverage.test.js` alone → `Tests: 11 passed, 11 total`
  - `guards/publish-board.test.js` alone → `Tests: 10 passed, 10 total`
  - The scan of this repository → `0 []`, run with `./.tropis/scripts/load-yaml.mjs` in
    place of `./scripts/load-yaml.mjs` (*What the plan got wrong*).
  - `git diff --stat origin/main...HEAD`: 17 files, every one in *File Structure*
    (`RELEASES.md`, `docs/backlog-board/bands.yaml`, `feature-catalog.yaml`, the two
    overlay files, `framework/DECISIONS.md`, `guards/catalog-entries.test.js`,
    `guards/coverage.test.js`, `guards/publish-board.test.js`,
    `scripts/check-conformance.sh`, `scripts/coverage-reports.mjs`, `scripts/coverage.js`,
    `scripts/installed-scripts.txt`, `scripts/publish-board.mjs`, `templates/README.md`,
    both workflows), plus this plan with this report.

### Scope

Only files in *File Structure*. None of the conditional ones was needed:
`guards/pipeline.test.js`, `guards/set-up-project.test.js`, `guards/dispatch.test.js`,
`guards/framework-checks-workflow.test.js` and `fixtures/README.md` passed unchanged.
Written against this repository's own names; no outside source was worked from.

### Judgment calls

- **One gap reads `1 is a gap`**, every other count `<n> are gaps`; the plan's example
  showed only the plural. The test pins the singular.
- **`(was …)` beside lines run shows the percentage alone**, as the plan's example does,
  and appears only when the percentage at one decimal differs and the level is measured
  now; a level now not measured shows no `(was …)`.
- **The landing page's `(was …)` reads the history just fetched**: the README is written
  inside the retry loop, while `coverage.md` and the history line are written once.
- **A final LCOV record with no `end_of_record` still counts**; lines outside any record
  are ignored.
- **`coverage-reports.mjs` prints every line to stdout**, the could-not-be-fetched line
  included, and also treats unparseable JSON from `gh api` as could-not-be-fetched. It
  accepts only a 40-hex `head_sha` before handing it to git, and creates
  `<folder>/<level>` before `gh run download`.
- **The operator guide's paragraph** splits the long board paragraph after "printed the
  line to add.", so it sits right after the `tropis-board.yml` text instead of after the
  code block that follows.
- **The criterion mapping comments** in `feature-catalog.yaml` name each case by its title,
  as the earlier board item's comments do.

### What the plan got wrong

- **Task 8's scan command imports `./scripts/load-yaml.mjs`, which refuses to run from
  the source**: it says "the framework's packages are not installed", since `yaml`
  resolves only under `.tropis/`. Run with `./.tropis/scripts/load-yaml.mjs` it printed
  `0 []`.
- Nothing else: no expected output in the plan had to change.

### Outstanding

- **Nothing has been seen on GitHub.** The workflows first run in a project once a release
  carrying them is installed, so no `tropis-coverage-<stage>` artifact, no fetch by
  `coverage-reports.mjs` and no published coverage has been observed. In particular,
  `gh api "repos/{owner}/{repo}/..."` and `gh run download` resolving the repository from
  the checkout's `origin`, and an `actions: read` token being enough to list and download
  artifacts, are taken from GitHub's documentation, not seen.
- **A flaky guard on `main`.** The first self-check, on the unchanged base `967e6dd`,
  failed the clean baseline on `guards/team-member-cli.test.js`, *watch › † reports a run
  whose process died without a result* (line 703, waiting for the fake launch's first
  record), and passed on every later run with nothing in that area changed. By the
  workflow that is a bug to record in the backlog with both runs; this plan may not edit
  the backlog beyond its own items, so it is left to the reviewer.
- The rule telling agents to tag their tests is the new idea
  `tests-name-the-criteria-they-cover`.

## Review record

### Checks re-run

By the specifying session with git 2.43.0 and node v22.23.5 on Linux x86_64, in a Claude
Code cloud session, on an export of `73aff51` staged as the self-check stages it:

- `guards/coverage.test.js` and `guards/publish-board.test.js` together:
  `Tests:       21 passed, 21 total`.
- Re-broken in the export, one at a time, each restored afterwards:
  - `coverage-reports.mjs` taking any artifact, whatever its code: `coverage.test.js`
    `Tests:       1 failed, 10 passed, 11 total`.
  - `manualCovers` counting an entry whatever its result: `1 failed, 10 passed, 11 total`.
  - `scanTags` no longer skipping `docs/` and `coverage/`: `1 failed, 10 passed, 11 total`.
  - the publisher's `(was …)` beside lines removed: `publish-board.test.js`
    `Tests:       1 failed, 9 passed, 10 total`.
- The conformance defect `dangling-covers-tag` and the self-check are left to the
  host's required check, which runs `scripts/check-blueprint.sh` on the pull request's
  commit before anything merges; the handover reports it caught on four commits.
- `git diff --stat origin/main...HEAD`: 17 files, every one in *File Structure*, and this
  plan.
- The handover's one diagnosis, that the Task 8 scan command could not import
  `./scripts/load-yaml.mjs` from the source because `yaml` is installed under `.tropis/`
  only: holds — the source folder has no `node_modules`, and the installed copy resolves.

### Found

Public exposure: the diff was read for people's names, other projects, home paths and
hostnames; nothing.

Nothing the handover did not report. The executor's judgment calls (singular gap wording,
the landing page rebuilt inside the retry loop, `coverage-reports.mjs` printing to stdout
and refusing a non-hex `head_sha`, the operator guide's paragraph split) are sound and
kept.

### Outstanding disposition

- **Not yet seen on GitHub:** accepted. The artifact uploads, the fetch through
  `gh api` and `gh run download` with `actions: read`, and the published coverage run in
  a project only once a release carrying them is installed; this repository's own
  workflows are the installed release. That release's staging check is where they are
  first observed (criteria 1 and 2 rest on the workflow assertions and the `gh` shim
  until then).
- **A test that failed once and passed on a rerun with nothing changed**
  (`guards/team-member-cli.test.js`, the watch case for a run whose process died without
  a result, on `967e6dd`): recorded as the idea `team-member-watch-test-passes-on-a-rerun`
  in this branch, with the run the executor saw.
- **The rule telling agents to tag their tests:** the idea
  `tests-name-the-criteria-they-cover`, written by Task 7.

### Learnings routed

The plan's Task 8 command imported a shared module from the source folder, where its
dependency is not installed: the trap the project config already names (a source script
does not load outside a staged export or `.tropis/`). No durable change: it is already
written down.

### Rebased before merge

Rebased on `origin/main` once the three plans it merges after had shipped. Two
conflicts: `RELEASES.md`, both bullets kept (mechanical); and the `integration` job in
`templates/github/tropis-pipeline.yml`, where `integration-stage-keeps-its-evidence` had
added an evidence upload after the stage step. Resolved by putting the coverage upload
after the stage step and before the evidence upload, as in `end-to-end-deployed`. Then
`bash scripts/check-blueprint.sh`: `caught      dangling-covers-tag    catalog-entries`
and `Self-check passed: every guard caught its defect, the clean baseline passed, and the
framework repository's own guards passed.`; `npm --prefix .tropis test`:
`Tests:       226 passed, 226 total`.

### Merged because

Every criterion has a case that goes red without its behaviour, the scope matches the
plan, and what cannot be seen before a release is recorded for that release's check.
