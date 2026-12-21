# One local page shows everything about testing — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `npm --prefix .tropis run testing` builds one page on the developer's machine,
`docs/testing/index.html`, never committed, showing every acceptance criterion of
building and shipped items with the levels covering it, new work's gaps apart from
legacy items shipped before tests could name criteria, a trend read from git history,
each stage's code coverage per file from the newest report for the code on the main
branch, the project's coverage file, its test strategy's levels and the latest checks
by hand. The backlog board splits its coverage figure the same way and links to the page.

**Backlog items:** `testing-page-shows-all-of-testing` and
`criteria-gaps-split-new-from-legacy`, one bundle of sprint 2026-12-21 ("Testing you can
see"), shaped from the developer's brainstorm of 2026-12-20 and the mockup the developer
approved there.

**One plan:** what becomes true is one sentence — a developer sees all of testing on one
local page, with new work's gaps counted apart from legacy. The split is part of it: the
page's first criterion figure is the split one.

**Pilot: author-built.** This bundle is in the pilot half of the sprint's spike
`author-builds-fresh-reviewer-checks-pilot`: the specifying session builds the plan
itself, writes the handover report as an executor would, and sends the pushed branch to
one fresh reviewer subagent given only this plan and the diff
(`framework/workflow.md`, *Who does what*, the one exception). The plan still passes
`dispatch.mjs`.

**Merge authority: parent review.** The specifying session reviews the fresh reviewer's
findings, writes the review record (with the pilot's three lines), and merges.

**What the specifying session verified on 2026-12-21, against `origin/main` at `cb91f29`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/coverage.js` exports `scanTags`, `manualCovers`, `coverageFacts`, `LEVELS`,
  `CODE_LEVELS`, `levelName`. `coverageFacts` counts building and shipped items with
  criteria and returns `{ levels, criteria, covered, gaps, items }`;
  `guards/coverage.test.js` asserts that whole shape with `toEqual`, and
  `guards/backlog-board.test.js` asserts the board's `COVERAGE` object is exactly
  `{ covered, criteria, gaps }`. So both stay as they are; the split is new data beside them.
- `scripts/build-backlog-board.mjs` writes `docs/backlog-board/index.html` from
  `templates/backlog-board.html`; `.gitignore` lists the page, and
  `scripts/set-up-project.sh` appends that line with `append_once .gitignore`;
  `scripts/take-version.mjs` appends missing `.gitignore` lines from the next release's
  composed project, so a line added in `set-up-project.sh` reaches existing projects.
  The board prints the page's path and `Open it in a browser.`; it opens nothing itself.
- The first first-parent commit of `origin/main` that adds a covers tag outside `docs/`
  is `967e6dd` (2026-12-02): `git log --first-parent -G` over 712 commits took 0.7 s.
  Parsing `feature-catalog.yaml` (690 kB) takes about 0.1 s.
- The pipeline uploads each code stage's `coverage/<stage>/` as the artifact
  `tropis-coverage-<stage>` (`templates/github/tropis-pipeline.yml`). On this repository
  a push to `main` skips the code stages when only prose and framework files differ from
  code that already passed, so main's push runs carry no report: the newest
  `tropis-coverage-unit` came from the pull request run on `2bf5a9c`, whose diff from
  `origin/main` is `feature-catalog.yaml` and `docs/backlog-board/bands.yaml` alone.
  `gh api repos/{owner}/{repo}/actions/artifacts` and `git fetch origin <sha>` of a pull
  request head both work here; `gh run download` does not (the cloud network refuses
  the artifact host), so the download is tested with a fake `gh`.
- `scripts/pipeline.mjs` exports `isProseAndFramework(paths, proseText)`, the test the
  pipeline uses to skip code stages; `pipeline/prose.txt` is its list.
- `scripts/main-status.mjs` exports `originOnGitHub(root, env)`; its `askGh` is private.
- `scripts/test-coverage.mjs` exports `COVERAGE_FILE` and `projectCoverage(root)`;
  `scripts/verification.js` exports `verificationText(root)` and `splitLog`.
- `guards/coverage.test.js` runs `coverage-summary.mjs` from a scratch copy holding only
  `coverage-summary.mjs`, `coverage.js` and `pipeline.mjs`: a new import there breaks it.

## Delivers

- `testing-page-shows-all-of-testing`
- `criteria-gaps-split-new-from-legacy`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-testing-page -b plan/testing-page-shows-all-of-testing origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.tropis/`, `.github/`,
  `CLAUDE.md` or `AGENTS.md` of this repository.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** The test files
  this plan edits only gain cases.
- **Every commit has a body** saying what becomes true; commit with `--no-verify` only
  if the installed board hook stages a file this plan does not list.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Write the code yourself, from this repository's own names;** no outside source.
- **Git and gh run through `spawnSync` with an argument list,** never a shell string.
- **Every new shipped script starts `// Shared machinery: no part of this file is
  project-owned.`** and is listed in `scripts/installed-scripts.txt`.

## Behaviour

### The legacy rule (criteria-gaps-split-new-from-legacy #1)

Written once, in `scripts/criteria-history.mjs` (`legacyItems`) and the decision record:

> An item is **legacy** when it was already `shipped` in `feature-catalog.yaml` at the
> parent of the oldest commit, on HEAD's first-parent history, that added a covers tag
> where the board reads tags. Its uncovered criteria are not gaps owed. Its covered ones
> count as covered at once.

- Tags are read where `scanTags` reads them: not under `docs/`, `coverage/`, a folder
  starting with `.`, `node_modules`, or a folder holding its own `feature-catalog.yaml`,
  and not in the root catalog.
- No commit ever added a tag: every shipped item is legacy.
- The oldest such commit has no parent (the history starts with tags): nothing is legacy.
- The clone is shallow and that commit's parent is missing: legacy is unknown; the split
  is not shown, and both pages say `Legacy cannot be told: this clone's history is
  shallow. Run git fetch --unshallow.`
- Not a git checkout: legacy is unknown, with `Legacy cannot be told: not a git checkout.`
- A building item is never legacy; neither is an item that ships later.

`coverageSplit(facts, legacy)` in `scripts/coverage.js`, pure: from `coverageFacts`'s
`items` and a `Set` of legacy ids, `{ newWork: { criteria, covered, gaps }, legacy: {
criteria, covered } }`. `coverageFacts` is unchanged.

### The trend (testing-page-shows-all-of-testing #2)

`coverageTrend(root, legacy)`: one point per calendar day (the day's last first-parent
commit of HEAD, committer date, UTC) from the day of the oldest tag commit to HEAD, the
newest 60 days at most. Each point is `{ day, commit, newWork: { criteria, covered },
legacy: { criteria, covered } }`, counted as `coverageFacts` and `coverageSplit` count
at that commit: the catalog from `git show <commit>:feature-catalog.yaml`, the tags from
`git grep` at that commit under the same exclusions as `scanTags` (each matching line
parsed by the same function `scanTags` uses), the passed checks by hand from
`docs/verification/*.md` and `docs/verification-log.md` at that commit. A commit whose
catalog does not parse is left out. No tag commit, or legacy unknown: no trend, and the
page says why.

### The newest code coverage report (testing-page-shows-all-of-testing #3)

`scripts/coverage-reports.mjs`, `newestReports(root, { env, offline })`, one result per
stage of `CODE_LEVELS`:

1. `--offline`, origin not on GitHub (`originOnGitHub`), or `gh` missing or failing:
   every stage `{ stage, state: 'not measured', why }`, the why naming the cause.
2. The default branch from `gh api repos/{owner}/{repo}`; fetch it
   (`git fetch --quiet --no-write-fetch-head origin +refs/heads/<b>:refs/remotes/origin/<b>`).
3. The newest 100 artifacts, `gh api 'repos/{owner}/{repo}/actions/artifacts?per_page=100'`
   (never `--paginate`). For each stage, its `tropis-coverage-<stage>` artifacts that have
   not expired, newest `created_at` first, at most 10: fetch the artifact's
   `workflow_run.head_sha` when the checkout lacks it; the first whose
   `git diff --name-only <sha> origin/<b>` is empty or `isProseAndFramework` with
   `pipeline/prose.txt` is the report for the code on the main branch.
4. When `docs/testing/reports/<stage>/report.json` names that artifact's id, use the
   folder as it is; otherwise empty it and `gh run download <run id> -n
   tropis-coverage-<stage> -D docs/testing/reports/<stage>`, then write `report.json`
   (`{ artifact, run, sha, main }`).
5. Read `lcov.info` in that folder with `lcovRows` (below): `{ stage, state: 'measured',
   run, sha, main, rows }`. No candidate, a failed download or no `lcov.info`: `not
   measured` with the reason, such as `no report among the newest 100 artifacts is for
   the code on main`.

`lcovRows(text)` moves into `scripts/coverage.js` from `coverage-summary.mjs`: each
record's own `LF`/`LH`/`BRF`/`BRH`, paths shortened as now, least covered first.
`coverage-summary.mjs` imports it and prints the same Markdown as today.

### The page (testing-page-shows-all-of-testing #1 to #6)

`scripts/build-testing-page.mjs` [`--offline`] writes `docs/testing/index.html` from
`templates/testing-page.html`, prints its path and `Open it in a browser.`, as the board
does, and exits 0 whatever it could not read (it says so on the page). Sections, in order:

1. **Header:** title `<project> testing`, `Built from <branch> at <short HEAD>, <date>`,
   a link `Backlog board` to `../backlog-board/index.html`.
2. **Figures:** new work `<covered> of <criteria>` and its share, gaps owed, legacy
   criteria and covered among them; or the line saying why legacy cannot be told and the
   plain `coverageFacts` figures.
3. **Acceptance criteria:** one row per building and shipped item with criteria: title,
   id, status, `legacy` where it is, covered of total; each row opens to its criteria,
   each with its levels or `gap` (new work) or `legacy` (legacy). Filter buttons `Gaps
   owed`, `Building`, `Shipped`, `Legacy`, any combination, and `All`. Counts per level.
4. **Covered criteria over time:** an inline SVG line of new work's covered share per
   point, its first and last day labelled, legacy's covered count in the title text;
   or why there is no trend.
5. **Code coverage:** per stage, `measured` with the run, the commit and main's commit,
   then a table File, Lines, Branches (hit of found and share, `—` where none), least
   covered first, every row; or `not measured — <why>`. No totals anywhere.
6. **Coverage file:** `docs/playbooks/test-coverage.yaml` entries per kind (endpoints,
   screens, paths) with their mark and its text, and `projectCoverage`'s findings; or
   `Not set up yet: docs/playbooks/test-coverage.yaml does not exist.`
7. **Test strategy:** the rows of the `## Test levels` table of
   `docs/playbooks/test-strategy.md`, as a table with its own header row; or `Not set
   up yet: docs/playbooks/test-strategy.md does not exist.` (or `has no Test levels
   table.`).
8. **Checks by hand:** the newest 15 entries of `docs/verification/` and an unmoved
   `docs/verification-log.md`, newest first by the heading's date: date, subject,
   last result (`pass`, `fail …`, `pending`); or `No checks by hand recorded yet.`

All text from files is HTML-escaped; data reaches the page as JSON placeholders, as the
board's does.

### The board (criteria-gaps-split-new-from-legacy #2, testing-page #6)

`build-backlog-board.mjs` passes `__SPLIT__` (the `coverageSplit` result, or `{ unknown:
<why> }`) and each entry an `lg: true` when legacy. The masthead coverage line reads
`New work: <c> of <n> criteria covered · <g> gaps owed · Legacy: <c> of <n> covered`, or
today's line followed by the why when legacy is unknown. `noneMark` returns `legacy` for
a legacy item's uncovered criterion. The masthead gains a link `Testing` to
`../testing/index.html`, with the title `Build it with npm --prefix .tropis run testing`.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit` — the legacy rule's cases, `coverageSplit`, `lcovRows`, the page's data and
  escaping, the board's split and link: `guards/coverage.test.js`,
  `guards/testing-page.test.js`, `guards/backlog-board.test.js`.
- `integration` — what reads a real git repository: the legacy rule and the trend on a
  throwaway repository with commits, the report search and download against a bare
  origin and a fake `gh` on `PATH`: `guards/criteria-history.test.js`,
  `guards/testing-page.test.js`.
- `by hand` — how the page looks and reads, built from this repository's own data:
  through `/manual-check` (a generated page, per the strategy's table).
- `end-to-end` — not owed: nothing here changes what a release installs beyond a new
  script, which the candidate try already installs.

Every new case carries `covers unit:` or `covers integration:` tags naming the criteria
it proves.

## Traps

- **`coverage-summary.mjs`'s test copies three scripts.** `lcovRows` goes into
  `coverage.js`, which that copy already holds; import nothing new there.
- **The board hook rebuilds the board at every commit** and the board now runs git: a
  failure there must not fail the hook. Every git call in `criteria-history.mjs`
  returns an `unknown` answer on failure; nothing throws.
- **`git log -G` shows no diff for a merge commit** unless asked:
  `--diff-merges=first-parent`.
- **A guard case that runs the builder with a fake `gh`** sets `PATH` and must bound
  every spawn with a timeout (spawnSync blocks Jest's own).
- **`guards/host-neutral.test.js` lists every shipped file naming `gh`:** add
  `scripts/coverage-reports.mjs` with its reason.
- **`private-material`** allows only example addresses; fixtures name nobody.

## File Structure

| File | Change |
|---|---|
| `scripts/coverage.js` | `coverageSplit`, `lcovRows`, `tagsInLine` (the line parser `scanTags` now calls) |
| `scripts/coverage-summary.mjs` | uses `lcovRows`; same output |
| `scripts/criteria-history.mjs` | new: `legacyItems`, `coverageTrend`, `tagsAt`, `manualAt` |
| `scripts/coverage-reports.mjs` | new: `newestReports` |
| `scripts/build-testing-page.mjs` | new: the page's builder |
| `templates/testing-page.html` | new: the page |
| `scripts/build-backlog-board.mjs` | `__SPLIT__`, `lg`, the link |
| `templates/backlog-board.html` | the split line, `legacy` mark, the link |
| `templates/package.json` | `"testing": "node ./scripts/build-testing-page.mjs"` |
| `scripts/installed-scripts.txt` | the three new scripts |
| `scripts/set-up-project.sh` | `append_once .gitignore 'docs/testing/'` |
| `.gitignore` | `docs/testing/` |
| `guards/coverage.test.js` | **adapts** — cases added for `coverageSplit` and `lcovRows`; no existing expectation moves |
| `guards/backlog-board.test.js` | **adapts** — cases added for the split, the legacy mark and the link; no existing expectation moves |
| `guards/board-hooks.test.js` | **adapts** — its staged copy of the board's scripts gains `criteria-history.mjs`, which the board now imports; no expectation moves |
| `guards/host-neutral.test.js` | **adapts** — `scripts/coverage-reports.mjs` on the GitHub-only list |
| `guards/criteria-history.test.js` | new |
| `guards/testing-page.test.js` | new |
| `framework/DECISIONS.md` | FW-135: the legacy rule and where the code coverage comes from |
| `templates/README.md` | the operator guide: `run testing`, what the page shows, the legacy rule |
| `docs/user/reference.md` | a `run testing` row; `docs/testing/` in the files table |
| `RELEASES.md` | lines under `## [Unreleased]` |
| `feature-catalog.yaml` | the bundle's claim and move to shipped, with `modules` |
| `docs/backlog-board/bands.yaml` | the two bands' `seen.status`; deleted at ship |
| `docs/playbooks/test-coverage.yaml` | marks the three new scripts and two new guards (added at rebase: the file reached main meanwhile, and lists every script and guard by name) |
| `docs/verification/2026-12-21-testing-page.md` | the check by hand, through `/manual-check` |
| `docs/superpowers/plans/2026-12-21-testing-page-shows-all-of-testing.md` | this plan, handover report, review record |

Doc closeout, decided here: the decision record (two real alternatives weighed for the
legacy rule — a date in the settings, or a rule from history — and for the report —
the latest main push run, or the newest report whose code equals main's), the operator
guide, the user reference and the release note. No rule or framework document changes,
so no fresh-agent check is owed.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, `git status --porcelain` (expected: only
this plan), record `git --version`, `node --version`, `uname -sm`.

### Task 1 — The shared pieces, test first

Cases in `guards/coverage.test.js` for `coverageSplit` (legacy ids split; empty set gives
everything new; a covered legacy criterion counts as covered) and `lcovRows` (same rows
and order as today's summary). Then the code; `coverage-summary.mjs` imports `lcovRows`.

### Task 2 — History

`guards/criteria-history.test.js` on a throwaway repository: legacy as the rule says
(shipped before the first tag commit; an item shipping after it is new; no tag commit;
a root commit with tags; a tag only under `docs/` does not count; a shallow clone gives
unknown), `tagsAt(HEAD)` equals `scanTags` on the checkout, and the trend's points per
day. Then `scripts/criteria-history.mjs`.

### Task 3 — Reports

Cases in `guards/testing-page.test.js` with a bare origin on a github.com-shaped URL
rewritten by `url.<bare>.insteadOf`, and a fake `gh` script on `PATH` answering `api` and
`run download` from fixture files: the first artifact whose code equals main's is used,
one with a code change is passed over, an expired one is skipped, a cached report is
not downloaded again, a failed download reads not measured with gh's line, `--offline`
asks nothing. Then `scripts/coverage-reports.mjs`.

### Task 4 — The page and the board

Cases: the page holds each section's data (criteria with levels and legacy, filters,
trend, reports with no total, coverage file or not set up, strategy rows or not set up,
checks by hand newest first), escapes `<` in backlog text, links the board; the board's
`SPLIT`, `lg` and link. Then the builder, the template, the board's changes, the
package script, installed list, `.gitignore` lines, `host-neutral` list.

### Task 5 — Documents

FW-135 with its `**Covers:**` line, the operator guide, the user reference, the release
note's lines.

### Task 6 — Checks and handover

`bash scripts/check-blueprint.sh` (in the background; about 8 min) and
`npm --prefix .tropis test`, both green; build the page from this repository with a copy
of the source scripts (`.tropis/scripts/*-next` copies, deleted after) and check it by
eye; then `## Handover report` here.

## Handover report

Written by the specifying session, which built the plan itself (pilot: author-built).
Every measurement here: git 2.43.0, node v22.23.5, Linux x86_64, in a Claude Code cloud
session.

### Task completion

- **Task 0** — done, in `../tropis-testing-page`.
- **Task 1** — done: `coverageSplit`, `lcovRows` and `tagsInLine` in `scripts/coverage.js`;
  `coverage-summary.mjs` prints through `lcovRows`, its own cases unchanged and passing.
- **Task 2** — done: `scripts/criteria-history.mjs` (`legacyItems`, `coverageTrend`,
  `tagsAt`, `verificationAt`, `filesAt`), `guards/criteria-history.test.js`.
- **Task 3** — done: `scripts/coverage-reports.mjs` (`newestReports`), cases in
  `guards/testing-page.test.js` with a git shim answering `remote get-url origin` with a
  github.com address (git expands `insteadOf` in `get-url`, so the plan's
  `insteadOf` route could not make a local origin read as GitHub) and a fake `gh`.
- **Task 4** — done: builder, template, board split and link, package script, installed
  list, `.gitignore` lines, host-neutral entry.
- **Task 5** — done: FW-135, the operator guide, the user reference, the release note.
- **Task 6** — done: checks below. The look check is drafted as
  `docs/verification/2026-12-21-testing-page.md`, `pending`: it is the developer's.

### Verification results

- `bash scripts/check-blueprint.sh` (with `COVERAGE` set, as the unit stage runs it):
  `Self-check passed: every guard caught its defect, the clean baseline passed, and the
  framework repository's own guards passed.` The first run failed three guards on the
  clean project — `framework-integrity` (FW-135 named two absent paths in backticks),
  `set-up-project` (`written down here` is a forbidden phrase outside a block) and
  `check-version` (the project checks failing on the first) — fixed, then this pass.
- `bash scripts/check-blueprint.sh --guard <name>`: `coverage` 15 passed,
  `criteria-history` 7 passed, `testing-page` 11 passed, `backlog-board` 57 passed,
  `board-hooks` 14 passed, `framework-integrity` 1 passed, `set-up-project` 30 passed.
- `npm --prefix .tropis test`: `Tests: 322 passed, 322 total`.
- Each new case fails without the code it covers: with the prose-and-framework test in
  `coverage-reports.mjs` forced true and the `</` escape removed from the builder,
  `testing-page` gave `Tests: 3 failed, 7 passed`; with the `docs` pathspec and the
  nested-project filter removed from `criteria-history.mjs`, `criteria-history` failed
  `does not count a tag under docs/ or in a folder starting with a dot` and `are those
  scanTags finds in a checkout of it`.
- Built over this repository from a scratch copy of the source scripts: legacy is 170
  items, from the first tag commit `c6d8e3d` (2026-12-03); new work 253 of 332 criteria
  covered, 79 gaps owed; legacy 10 of 780 covered; 16 trend points; `legacyItems` took
  0.9 s and the trend 4.9 s; the whole build about 10 s. The report search found run
  50665295452 on `2bf5a9c` for `tropis-coverage-unit`, whose code is main's; the real
  `gh run download` was refused by the cloud network (artifact host), so the screenshots
  use a local run's lcov under that run.
- Screenshots and the built page: `/mnt/project-files/sprint-2026-12-21/work/testing-page/`
  (outside the repository; attached for the look check).

### Scope

`git diff --stat origin/main...HEAD`: 24 files, every one in the File Structure table
(`guards/board-hooks.test.js` was added to the table during the build: the board now
imports `criteria-history.mjs`, and that guard stages a list of the board's scripts).
Worktree: `../tropis-testing-page`.

### Judgment calls

- "Opens it in the browser, as the backlog board does": the board prints the page's path
  and `Open it in a browser.` and opens nothing; the testing page does the same.
- The page lives in `docs/testing/`, ignored whole, so the downloaded reports sit beside
  it under `docs/testing/reports/`.
- The criteria list opens on *Gaps owed*: the full list of 245 items made a page 25,000
  pixels tall. Consecutive criteria with the same mark share one chip (`1–4 gap`).
- The coverage file and the strategy each take the full width; side by side, the
  strategy's five-column table was cramped.
- The legacy rule picks the first commit that adds a tag `tagsAt` counts, not just the
  first `git log -G` hit: on this repository `8e226e7` matches `-G` but holds only
  invented ids in a nested project's folder.
- The look check closes criterion 2 by hand as well; every criterion of both items also
  has a tagged test.

### What the plan got wrong

- Task 3's `url.<bare>.insteadOf` cannot make a local origin read as GitHub:
  `git remote get-url` expands `insteadOf`. A git shim on `PATH` was used instead.
- The File Structure table missed `guards/board-hooks.test.js` (now listed, **adapts**).
- FW-135 could not name shipped paths in backticks: in a composed project the scripts
  are under `.tropis/scripts/` and `docs/testing/` does not exist.

### Outstanding

- The look check, `docs/verification/2026-12-21-testing-page.md`, waits for the
  developer.
- A real `gh run download` was not run here; on the developer's machine the first build
  of the page after a release is the first.

## Review record

Pilot: author-built
First review at: 878c861
Findings at first review: 7
- `coverage-reports.mjs` detected renames, unlike the pipeline's own prose test, so code moved onto a prose path read as main's code — fixed (`--no-renames`, new case).
- The *Shipped* filter hid legacy items, which are shipped too — fixed, and the filter logic now runs in a test.
- The filter test only read strings from the template — fixed: the page's own `shown()` and `runs()` run in two new cases.
- No case for a strategy page without a Test levels table, or for the 15-check cap — fixed, one new case.
- `criteria-history.mjs` reads the catalog at the repository's top level, so a project in a subfolder of a larger repository reads no legacy — kept: Tropis sets a project up at its repository's root.
- The git fetches had no time limit — fixed: bounded like `gh`, with its own message.
- A failed download empties the stage's cached report — kept: the plan's step 4 asks for it, and a stale report under a newer run would mislead more.
Subagent tokens: 140069

Reviewed by the specifying session, which built the plan (pilot), after one fresh Claude
Code subagent on Opus reviewed the plan and `git diff origin/main...HEAD` at `878c861`
with no other context. Claude Code cloud session: git 2.43.0, node v22.23.5, Linux x86_64.

### Checks re-run

- After the fixes, `bash scripts/check-blueprint.sh --guard testing-page`: `Tests: 15
  passed, 15 total`. With `--no-renames` removed and the old *Shipped* filter put back,
  the same guard gave `Tests: 2 failed, 13 passed`.
- The full self-check is re-run after the rebase, before the pull request opens.
- `git diff --stat origin/main...HEAD`: every file is in the File Structure table.

### Found

Public exposure: the diff was read for names, home paths, hostnames and addresses, and
the reviewer grepped it too: nothing. Fixtures use `example.com` and `acme/widgets`; the
handover names a public run id and a container path that names nobody.

The seven findings above; five fixed on the branch, each mechanical and declared here,
two kept with their reasons.

### Outstanding disposition

- *The look check* — passed: `docs/verification/2026-12-21-testing-page.md`.
- *A real `gh run download`* — dropped, no backlog item: the cloud network refuses the
  artifact host; the first build on a developer's machine after the release is the
  first, and the page says plainly when a download fails.

### Learnings routed

- `git diff` detects renames by default, so a path test on its names must pass
  `--no-renames`, as `pipeline.mjs` does: into the code here and its new case; one
  occurrence, no rule.
- The pilot's measure is in the lines above, for the spike's finding.

### Merged because

Every criterion of both items has a tagged case that fails without its code, the look
check passed, and the self-check passes on the rebased branch.

### At the rebase

`main` gained Tropis's own coverage file and FW-134 meanwhile. This plan's decision became
FW-135, and `docs/playbooks/test-coverage.yaml` gained entries for the three new scripts
and two new guards, added to the File Structure table; the installed `test-coverage-file`
guard passes on it. `bands.yaml` conflicted only where both sides deleted entries.

### Tests changed

- `guards/coverage.test.js` — **adapts**: new cases for `coverageSplit` and `lcovRows`;
  no existing case changed.
- `guards/backlog-board.test.js` — **adapts**: `criteria-history.mjs` added to the
  scripts the board's throwaway project gets, and a new describe for the split, the
  legacy mark and the link; no existing assertion changed.
- `guards/board-hooks.test.js` — **adapts**: `criteria-history.mjs` added to the scripts
  it stages, since the board now imports it; no assertion changed.
- `guards/host-neutral.test.js` — **adapts**: one entry allowing
  `scripts/coverage-reports.mjs` to name `gh`, with its reason.
