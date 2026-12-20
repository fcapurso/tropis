# The page is the only backlog board — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the backlog board is one thing, the page `docs/backlog-board/index.html`,
built on demand and never committed. No Markdown board is generated, committed or
checked, an update removes the one a project has, and the page shows what only the
Markdown board showed: which test levels cover each acceptance criterion.

**Backlog item:** `board-has-no-markdown-file` in `feature-catalog.yaml` (type
improvement, four criteria). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — the page is the only board.

**Model tier: Medium–large.** What goes and what the page gains are decided below; the
page's markup and script, the tests and the wording are written against the repository's
own, and a guard nobody listed may claim a deleted path.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check of the framework document change, drafts the developer's look at the
page, writes the review record, moves the backlog item to `shipped` and merges. Stop
after Task 7: no pull request, no review record, no move to `shipped`, no merge.

**Merges after:** workflow-keeps-only-instructions

**A manual check is owed, and it is the specifying session's to draft:** the page
changes. The executor does not draft or wait for it.

**What the specifying session verified on 2026-12-20, against `origin/main` at `5b2be54`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/build-backlog-board.mjs` writes the page and, through `writeBoardFile()`,
  the Markdown board; `--page-only` and `--file-only` choose one. It imports
  `BOARD_FILE`, `boardInputs` and `boardMarkdown` from `scripts/board-markdown.js`.
  Nothing else in `scripts/`, `.github/` or `templates/` imports that module.
- `scripts/board-markdown.js` is the only reader that joins acceptance criteria to test
  levels: `manualCovers(verificationText(root), catalog)`, `scanTags(root)` and
  `coverageFacts({ catalog, tags, manual, reports: {} })` from `scripts/coverage.js` and
  `scripts/verification.js`, and its `levelsOf(e, n)`. The page's data
  (`entries` in the build script) carries `ac`, the criteria, for open items only, and
  `templates/backlog-board.html` shows them as a plain list in `detail(e)`; closed items
  are one row each (`#closed`), with no criteria. The page shows no test level anywhere.
- `scripts/install-board-hooks.mjs` writes `pre-commit` (`FILE_HOOK`: build with
  `--file-only`, then `git add` the Markdown board) and four page hooks, each carrying
  the marker `tropis-backlog-board`; a hook file without the marker is left alone and
  the line to add is printed (`FILE_LINE`, `PAGE_LINE`), also where `core.hooksPath` is
  set.
- `scripts/check-version.mjs` `runSuite` builds the Markdown board with `--file-only`
  before the suite and puts it back afterwards. `scripts/take-version.mjs` prints
  `  npm --prefix .tropis run board` under `Next:` with a comment saying the checks fail
  without the Markdown board, and reports removed files under
  `list('Deleted, no longer shipped', deleted)`.
- `scripts/set-up-project.sh` copies `guards/board-file.test.js` into a project (line
  122). `scripts/installed-scripts.txt` lists `board-markdown.js` (line 4).
  `scripts/plan-overlap.mjs` lists `docs/backlog-board/BOARD.md` among the files every
  plan touches (line 45). `scripts/check-conformance.sh` has the defect line
  `stale-board:board-file` (line 78), whose fixture is
  `fixtures/defects/stale-board/docs/backlog-board/BOARD.md`;
  `fixtures/base/docs/backlog-board/BOARD.md` is the clean one.
- Guards naming the Markdown board, its guard or its module:
  `guards/board-markdown.test.js`, `guards/board-file.test.js`,
  `guards/board-hooks.test.js`, `guards/backlog-board.test.js` (its describe *the build
  writes the page and BOARD.md*, and line ~510), `guards/check-version.test.js` (one
  case, line ~216), `guards/take-version.test.js` (line ~272),
  `guards/set-up-project.test.js` (lines ~168 and ~743), `guards/plan-overlap.test.js`
  (line ~120), `guards/installed-files.test.js` (line 397) and
  `guards/framework-integrity.test.js` (the exemption at line ~83).
- Prose naming it: `README.md` (lines 31–32), `templates/README.md` (lines 53–64, and
  "the board" in the list at 155), `docs/user/getting-started.md` (61),
  `docs/user/guides/developer.md` (41), `docs/user/reference.md` (38),
  `framework/workflow.md` ("rebuilding the board" at ~220 and ~363, "the generated
  board" at ~359). `rules/`, `commands/` and `bootstrap.md` do not name it.
- Two shipped backlog items list `scripts/board-markdown.js` under `modules`
  (`board-is-a-markdown-file-on-main`, which also lists `guards/board-file.test.js`, and
  `verification-log-entries-do-not-collide`), and the installed `catalog-entries` check
  fails while a shipped item names a module that does not exist.
- This repository's own `docs/backlog-board/BOARD.md` is checked by the installed
  0.16.1 `board-file` guard and rebuilt by the installed pre-commit hook. It stays until
  a release carrying this change is installed here, when the update removes it.
- `RELEASES.md`'s `## [Unreleased]` reads `_Nothing yet._`. The highest decision in
  `framework/DECISIONS.md` is FW-126; other plans of this sprint are taking numbers too.
- This repository has no test strategy page.
- Built with the installed scripts here, `--file-only` takes 0.6 s and `--page-only`
  0.5 s (node v22, Linux x86_64), so reading the covers tags at every page build costs
  about a tenth of a second.

**Decided by the specifying session:**

1. **The Markdown board goes whole.** `scripts/board-markdown.js`,
   `guards/board-markdown.test.js`, `guards/board-file.test.js`, both fixtures' Markdown
   boards and the `stale-board` defect are deleted. The build writes the page and
   nothing else. It still accepts `--page-only` and `--file-only` and ignores both, so a
   line a project added to a hook of its own keeps working; a comment says so.
2. **The page takes over the coverage.** The Markdown board was the only place a
   criterion's test levels showed, and a shipped backlog item promises that a criterion
   nothing covers reads as a gap, so dropping the file without this would withdraw it.
   The build reads the verification entries and the covers tags as `boardInputs` did and
   gives the page:
   - for **every** entry, closed ones included, `ac` (its criteria) and `cv`, an array
     as long as `ac` whose element is the array of level names covering that criterion,
     in the order of `LEVELS`, each through `levelName` (so `by hand`, not `by-hand`),
     found exactly as `levelsOf` found them;
   - a placeholder `__COVERAGE__` replaced by the JSON of
     `{ covered, criteria, gaps }` from `coverageFacts`.
   The page shows each criterion with its levels beside it; where none covers it, `gap`
   for a building or shipped item and `—` for any other, as the Markdown board did. Its
   masthead gains one line: `<covered> of <criteria> criteria covered · <gaps> gaps`,
   with a title attribute saying these are the criteria of building and shipped items.
   Each closed row opens in place to its criteria with their levels. Use the page's own
   styles and patterns; add no library and no network request.
3. **No pre-commit hook.** The installer writes only the four page hooks, whose text
   calls the build with no flag. A `pre-commit` file carrying the marker is ours from an
   earlier release: delete it. A `pre-commit` without the marker that contains
   `build-backlog-board.mjs --file-only` is the project's own with our line added by
   hand: leave it, and print one line saying that line can be deleted, since the
   Markdown board is no longer built. Where `core.hooksPath` is set, print the page line
   only.
4. **An update removes the file.** `take-version.mjs` `apply()` deletes
   `docs/backlog-board/BOARD.md` from the project when it is there and adds to the
   *Deleted, no longer shipped* list the line `docs/backlog-board/BOARD.md — the
   Markdown board is no longer built; docs/backlog-board/index.html is the board`. A
   second take finds none and reports nothing. The `Next:` list no longer prints
   `npm --prefix .tropis run board`. `check-version.mjs` no longer builds or restores
   the file around the suite.
5. **New projects never get one.** `set-up-project.sh` no longer copies the
   `board-file` guard; the framework's own removal of files it no longer ships takes the
   guard and the module out of a project at its update, as it did the board publisher.
6. **The Markdown board leaves the files every plan touches**: `BOOKKEEPING` in
   `plan-overlap.mjs`, and the workflow's wording (*Branching* and *Plans that touch the
   same files*), which stops saying "the generated board" and "rebuilding the board".
7. **One decision record**, the next free FW number (FW-127 unless taken), amending
   FW-085, for decisions 1 to 4.
8. **Two shipped backlog items stop naming the deleted module.** In
   `feature-catalog.yaml`: `board-is-a-markdown-file-on-main` loses
   `scripts/board-markdown.js` and `guards/board-file.test.js` from `modules` and gains,
   as the last comment line above it, `# 2026-12-20: criteria 1 to 5 were withdrawn by
   board-has-no-markdown-file (FW-<n>).`; `verification-log-entries-do-not-collide`
   names `scripts/build-backlog-board.mjs` in place of `scripts/board-markdown.js`.
   Nothing else in that file is the executor's.

## Delivers

`board-has-no-markdown-file`

## Test levels

This repository has no test strategy page, so the levels are named from the one stage
its pipeline fills, the framework checks run by `bash scripts/check-blueprint.sh`.

- `unit` — the guards under `guards/`: the build writes only the page and gives it each
  criterion's levels and the three figures; the installer writes four hooks and removes
  a pre-commit of ours; setup writes no Markdown board and no `board-file` guard; an
  update deletes the file once; nothing the framework ships names the file.
- `by hand` — how the page reads with the levels on it: the specifying session drafts
  it, the developer looks.
- No `integration` or `end-to-end` level: nothing here deploys or calls a service.

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-board-page -b plan/board-has-no-markdown-file origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/`, `.tropis/`,
  `.github/workflows/`, `CLAUDE.md` or `AGENTS.md`. **Do not delete this repository's
  own `docs/backlog-board/BOARD.md`**: the installed checks fail without it.
- **Add no dependency.** A guard or a test goes only where *File Structure* marks it
  `**deletes**`, and an expectation moves only where it marks `**changes**`.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the backlog item sets them)

1. docs/backlog-board/BOARD.md is neither generated nor committed, in this repository or
   in any project, and an update removes it from a project that has it.
2. The generator, its guard (board-file) and every instruction to rebuild or commit the
   Markdown board go; the HTML board and bands.yaml stay.
3. The README line saying a board is kept in the repository by every commit changes with
   it.
4. The page shows, for each acceptance criterion, the test levels that cover it, and
   marks a criterion of a building or shipped item that nothing covers as a gap.

Criterion 1: decisions 1, 4 and 5; in this repository the file goes when the release is
installed, by decision 4. Criterion 2: decisions 1, 3, 5 and 6. Criterion 3: the words.
Criterion 4: decision 2. Tag each new or kept case that proves one with
`// covers unit: board-has-no-markdown-file#<n>`.

## The change

### `scripts/build-backlog-board.mjs`, `templates/backlog-board.html`
Decisions 1 and 2. The module docstring says what the page now carries and that the
two old flags are ignored. Text from the backlog reaches the page escaped, as today.

### `scripts/board-markdown.js`, `scripts/installed-scripts.txt`
The module is deleted and its line leaves the list.

### `scripts/install-board-hooks.mjs`
Decision 3. Its docstring and printed lines stop naming the Markdown board, except the
one line of decision 3 about a hand-added line.

### `scripts/take-version.mjs`, `scripts/check-version.mjs`
Decision 4. Their docstrings follow.

### `scripts/set-up-project.sh`, `scripts/plan-overlap.mjs`, `scripts/check-conformance.sh`
Decisions 5 and 6, and the `stale-board` line goes with its fixture.

### Fixtures
`fixtures/base/docs/backlog-board/BOARD.md` and
`fixtures/defects/stale-board/docs/backlog-board/BOARD.md` are deleted (`git rm`).

### Words
- `README.md`, lines 31–32 only: the board is a page built on demand, not a file kept
  in the repository by every commit. Change nothing else there.
- `templates/README.md`: the paragraph at 53–64 describes one board, the page, rebuilt
  by the hooks at each commit, merge, checkout and rebase and by
  `npm --prefix .tropis run board`, never committed; no check on it, no conflict to
  resolve. The coverage paragraph after it stays true and stays.
- `docs/user/getting-started.md`, `docs/user/guides/developer.md`,
  `docs/user/reference.md`: the board is the page; say how to open it
  (`npm --prefix .tropis run board` prints its path).
- `framework/workflow.md`: decision 6, in both places. Change no other sentence.
- `framework/DECISIONS.md`: decision 7, in the form of FW-085. Context: the committed
  file was 250 KB in this repository, changed by 33 commits on the main branch between
  2026-12-12 and 2026-12-19, and conflicted on most rebases of parallel plans; the
  developer no longer wants a board readable on the host. Decision: decisions 1 to 4.
  Rejected: keeping the file and resolving its conflicts mechanically (what FW-085 did;
  the cost is every rebase); dropping the coverage with the file (a shipped promise).
  Add `Amended by FW-<n>.` where FW-085's own status line is, as FW-081 carries
  `Amended by FW-085.` Name `docs/backlog-board/BOARD.md` there in plain text, without
  backticks: the composed project has no such file.
- `RELEASES.md`, under `## [Unreleased]`, replacing `_Nothing yet._`, in the form of the
  entries below it: under what you can now do, a bullet saying the board is one page,
  with each criterion's test levels on it, and no generated file changes with every
  commit; and, where the notes list steps taken for you or by hand, that the update
  deletes `docs/backlog-board/BOARD.md` and the next `npm --prefix .tropis ci` removes
  the pre-commit hook that rebuilt it.

### `feature-catalog.yaml`
Decision 8 only. Quote no value that has a colon followed by a space.

### Tests
- `guards/backlog-board.test.js` — **changes**: the describe *the build writes the page
  and BOARD.md* goes, replaced by cases that the build, with no flag and with each old
  flag, writes the page and no `docs/backlog-board/BOARD.md`; that every entry's `cv`
  matches its `ac` in length and names the levels from a covers tag in a staged test
  file and from a passed verification entry; that `__COVERAGE__` carries the three
  figures `coverageFacts` gives; and a case, over the repository's own source, that no
  file under `rules/`, `commands/`, `templates/`, `docs/user/`, `framework/` (other than
  `framework/DECISIONS.md`), `scripts/` (other than `take-version.mjs` and
  `install-board-hooks.mjs`), nor `README.md` or `bootstrap.md`, contains `BOARD.md`.
  Stops holding: the build writes the Markdown board; allowed by: criterion 1.
- `guards/board-hooks.test.js` — **changes**: install writes four hooks and no
  `pre-commit`; a commit that changes the backlog carries the backlog alone and leaves
  the tree clean; a `pre-commit` of ours left by an earlier release is deleted by an
  install; a project's own `pre-commit` is left as it is, with the decision 3 line
  printed only when it holds our old line. Stops holding: install writes five hooks and
  a commit carries the rebuilt Markdown board; allowed by: criterion 2.
- `guards/board-markdown.test.js`, `guards/board-file.test.js` — **deletes**: stops
  holding: the renderer's output and the check that the committed file matches a fresh
  build; allowed by: criterion 2.
- `guards/check-version.test.js` — **deletes** the case *builds BOARD.md for the
  checks…*: stops holding: the check builds the file before the suite; allowed by:
  criterion 2.
- `guards/take-version.test.js` — **changes**: stops holding: `Next:` prints
  `npm --prefix .tropis run board` before the test command; allowed by: criterion 2.
  Plus a case: a project with a committed `docs/backlog-board/BOARD.md`, on a take,
  ends without it and with decision 4's line under *Deleted, no longer shipped*; a
  second take reports no such line.
- `guards/set-up-project.test.js` — **changes**: stops holding: setup installs
  `.tropis/guards/board-file.test.js`, and the prepare script leaves
  `docs/backlog-board/BOARD.md`; allowed by: criterion 1. The prepare step now leaves
  `docs/backlog-board/index.html` and no Markdown board.
- `guards/plan-overlap.test.js` — **changes**: stops holding: two plans sharing only
  `docs/backlog-board/BOARD.md` do not overlap; allowed by: criterion 2. The case shares
  `docs/backlog-board/bands.yaml` instead.
- `guards/installed-files.test.js` — **changes**: stops holding: the installed scripts
  include `board-markdown.js`; allowed by: criterion 2. It expects the list not to name
  it.
- `guards/framework-integrity.test.js` — **adapts**: the exemption for
  `docs/backlog-board/BOARD.md` goes; no case's expectation moves.

## Traps

- **Run one guard with `bash scripts/check-blueprint.sh --guard <name>` from committed
  `HEAD`** (commit first). `npm --prefix .tropis test` runs the installed 0.16.1 checks
  on this repository and must stay green.
- **This repository's installed pre-commit hook rebuilds its own
  `docs/backlog-board/BOARD.md`** when a commit changes the backlog or a covers tag. It
  is in *File Structure* for that reason; commit what the hook stages and never edit or
  delete the file yourself.
- **Deleted tests carried covers tags** for `board-is-a-markdown-file-on-main`; they go
  with the tests. Nothing fails on a criterion that loses its tag.
- **A guard this plan does not list may claim a deleted path** (a fixture count, a list
  of defects, a list of guards). Where one fails for that reason alone, make the
  smallest change that follows the deletion, mark it in the handover under *What the
  plan got wrong* with the guard's name and failing line, and go on. Where one fails for
  any other reason, stop and hand back.
- **`framework-integrity`** refuses a backticked path under `docs/` in a rule, framework
  document or command that the composed project lacks. `docs/backlog-board/index.html`
  is not written by setup either: check how the documents name it today and keep to
  that.
- **`private-material`** scans this plan and your handover: only `example.com`, `.org`,
  `.net` and `.test` addresses, no home paths.
- **The page is not run by any guard.** The guards check its data. Open the built page
  once yourself where you can (a headless browser is enough) and say in the handover
  whether you did, with what, and what the console printed.
- **The decision number may be taken** by a plan that merges first. Use the next free
  one on your branch; the specifying session renumbers at the rebase.

## File Structure

| File | Change |
|---|---|
| `scripts/build-backlog-board.mjs` | writes the page alone, with each criterion's levels |
| `templates/backlog-board.html` | shows the levels, the figures and closed items' criteria |
| `scripts/board-markdown.js` | deleted |
| `scripts/installed-scripts.txt` | no longer lists `board-markdown.js` |
| `scripts/install-board-hooks.mjs` | four hooks; removes a pre-commit of ours |
| `scripts/take-version.mjs` | deletes a project's Markdown board; `Next:` list |
| `scripts/check-version.mjs` | no build around the suite |
| `scripts/set-up-project.sh` | no `board-file` guard |
| `scripts/plan-overlap.mjs` | the file leaves `BOOKKEEPING` |
| `scripts/check-conformance.sh` | the `stale-board` line goes |
| `fixtures/base/docs/backlog-board/BOARD.md` | deleted |
| `fixtures/defects/stale-board/docs/backlog-board/BOARD.md` | deleted |
| `README.md` | lines 31–32 |
| `templates/README.md` | one board, the page |
| `docs/user/getting-started.md` | names the page |
| `docs/user/guides/developer.md` | names the page |
| `docs/user/reference.md` | names the page |
| `framework/workflow.md` | the files every plan touches, in two places |
| `framework/DECISIONS.md` | the new decision; FW-085 amended |
| `RELEASES.md` | the note |
| `feature-catalog.yaml` | decision 8 (the executor); the move to `shipped` (the specifying session, at merge) |
| `guards/backlog-board.test.js` | **changes** — stops holding: the build writes the Markdown board; allowed by: criterion 1 |
| `guards/board-hooks.test.js` | **changes** — stops holding: install writes five hooks and a commit carries the rebuilt Markdown board; allowed by: criterion 2 |
| `guards/board-markdown.test.js` | **deletes** — stops holding: the renderer's output; allowed by: criterion 2 |
| `guards/board-file.test.js` | **deletes** — stops holding: the committed file matches a fresh build; allowed by: criterion 2 |
| `guards/check-version.test.js` | **deletes** one case — stops holding: the check builds the file before the suite; allowed by: criterion 2 |
| `guards/take-version.test.js` | **changes** — stops holding: `Next:` prints the board command before the test command; allowed by: criterion 2. Plus the removal case |
| `guards/set-up-project.test.js` | **changes** — stops holding: setup installs the `board-file` guard and prepare leaves the Markdown board; allowed by: criterion 1 |
| `guards/plan-overlap.test.js` | **changes** — stops holding: two plans sharing only the Markdown board do not overlap; allowed by: criterion 2 |
| `guards/installed-files.test.js` | **changes** — stops holding: the installed scripts include `board-markdown.js`; allowed by: criterion 2 |
| `guards/framework-integrity.test.js` | **adapts** — the exemption goes; no expectation moves |
| `docs/backlog-board/BOARD.md` | regenerated by this repository's installed commit hook |
| `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |
| `docs/verification/` | the look at the page, one new file (the specifying session) |
| `docs/superpowers/plans/2026-12-20-board-has-no-markdown-file.md` | this plan; the handover report; the review record (the specifying session) |

Doc closeout, decided by the specifying session: the decision record, the operator
guide, the user pages, the README lines and the release note are the closeout. The
fresh-agent check the workflow change owes is the specifying session's, at review.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The page carries the coverage, test first

Add the coverage cases to `guards/backlog-board.test.js`. Commit.
`bash scripts/check-blueprint.sh --guard backlog-board`: the new cases fail, the rest
pass; paste the `Tests:` line and the failing names. Change
`scripts/build-backlog-board.mjs` (reading through `scripts/board-markdown.js`'s
`boardInputs` is fine at this step) and `templates/backlog-board.html`. Commit. Green;
paste.

### Task 2 — The build writes the page alone

Change the rest of `guards/backlog-board.test.js` except the case over the source's
words. Commit; red on those cases; paste. Remove the Markdown board from the build,
delete `scripts/board-markdown.js`, `guards/board-markdown.test.js`,
`guards/board-file.test.js`, both fixtures and the `stale-board` line; update
`scripts/installed-scripts.txt`, `scripts/set-up-project.sh`,
`guards/installed-files.test.js`, `guards/set-up-project.test.js`,
`guards/framework-integrity.test.js` and decision 8 in `feature-catalog.yaml`. Commit.
`--guard backlog-board`, `--guard installed-files`, `--guard set-up-project`,
`--guard coverage`, `--guard catalog-entries`: green; paste each `Tests:` line.

### Task 3 — The hooks

Change `guards/board-hooks.test.js`. Commit; `--guard board-hooks` red; paste. Change
`scripts/install-board-hooks.mjs`. Commit. Green; paste.

### Task 4 — The update and the version check

Change `guards/take-version.test.js` and `guards/check-version.test.js`. Commit;
`--guard take-version` red on the two cases; paste. Change `scripts/take-version.mjs`
and `scripts/check-version.mjs`. Commit. `--guard take-version`,
`--guard check-version`: green; paste.

### Task 5 — The files every plan touches

Change `guards/plan-overlap.test.js` and `scripts/plan-overlap.mjs` in one commit.
`--guard plan-overlap`: green; paste.

### Task 6 — The words

Add the case over the source's words to `guards/backlog-board.test.js`. Commit;
`--guard backlog-board` red on it, naming the files that still contain the name; paste.
Then every file under *Words*. Commit. `--guard backlog-board`,
`--guard framework-integrity`, `--guard operator-page-closeout`,
`--guard user-docs`, `--guard readme-usable`: green; paste.

### Task 7 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` in the background (about 8
   minutes; paste its last lines; expected: it ends saying the self-check passed, and a
   failure names the guard), `npm --prefix .tropis test` (paste the `Tests:` line;
   expected: no failed), `git diff --stat origin/main...HEAD` (paste; every file is in
   *File Structure*).
2. `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-20-board-has-no-markdown-file.md`
   and paste each `` replay `<path>`: `` line. Each `**changes**` file must read
   `fails`, on the expectation its row names. If one reads `passes`, stop and hand back.
3. Build the page from this branch's source once and look at it, as *Traps* says: copy
   `.tropis/` to a scratch folder beside a copy of `feature-catalog.yaml`, `docs/` and
   `guards/`, lay `scripts/` and `templates/` from the branch over the copy's, and run
   its `scripts/build-backlog-board.mjs`. Say what you saw.
4. Append `## Handover report` with the six sections the planning rule names (Task
   completion; Verification results, each command, its output, and the tool, version,
   operating system and architecture, never the computer's name; Scope, with the
   worktree path; Judgment calls; What the plan got wrong; Outstanding: the developer's
   look at the page, the fresh-agent check, the review record and the move to `shipped`
   are the specifying session's). Commit, run step 1's two suites again on that commit,
   and `git push -u origin plan/board-has-no-markdown-file`. Do not open a pull request.

## Handover report

Executed by a Claude Code subagent (Opus 5.5) in the worktree `../tropis-board-page`, on
branch `plan/board-has-no-markdown-file` from `origin/main` at `7285486`. Tools: git
2.43.0, node v22.23.5, Linux x86_64.

### Task completion

- **Task 0** — done. `npm --prefix .tropis ci` (found 0 vulnerabilities); `git status
  --porcelain` printed nothing.
- **Task 1** — done: `ab678e8` (cases), `3e1e1c1` (build and template).
- **Task 2** — done: `d263a61` (cases), `9cfa182` (the Markdown board goes), plus
  `db4b521` (FW-085 names the file in plain text; see *What the plan got wrong*).
- **Task 3** — done: `f528550` (cases), `da1306b` (installer).
- **Task 4** — done: `ed6419e` (cases), `26f8e0f` (take and check), plus `c6f4427` (a
  date-bound case in `guards/take-version.test.js`; see *What the plan got wrong*).
- **Task 5** — done: `1c4f27e`, test and code in one commit as the task says.
- **Task 6** — done: `9da5341` (the case over the source's words), `bad31c9` (the words,
  FW-127, the release note).
- **Task 7** — done: the suites, the scope check, the replay and a look at the built page
  below; this report; the suites again on its commit; the push.

### Verification results

Each `--guard` run is `bash scripts/check-blueprint.sh --guard <name>` from committed
`HEAD`.

- Task 1, red at `ab678e8`: `Tests: 5 failed, 37 passed, 42 total`. Failing: *the page
  carries each criterion's test levels* › *gives every entry, closed ones included, its
  criteria and one array of levels for each*; › *names the level of a covers tag in a
  test file*; › *names by hand for a passed entry in docs/verification/, on a closed item
  too*; › *gives the page the three figures coverageFacts gives*; › *draws a criterion
  nothing covers as a gap on a building or shipped item, and as a dash otherwise*.
  Green at `3e1e1c1`: `Tests: 42 passed, 42 total`.
- Task 2, red at `d263a61`: `Tests: 3 failed, 36 passed, 39 total`. Failing: *the build
  writes the page alone* › *… with no flag …* and › *… with --file-only …*; *backlog board
  without a bands file* › *puts the README line in #readme …* (its second stdout line was
  BOARD.md's path). The `--page-only` case passed already: that flag never wrote the file.
  Green: `--guard backlog-board` `Tests: 39 passed, 39 total`; `--guard installed-files`
  `Tests: 24 passed, 24 total`; `--guard set-up-project` `Tests: 29 passed, 29 total`
  (at `db4b521`; at `9cfa182` it read `Tests: 1 failed, 28 passed, 29 total`, below);
  `--guard coverage` `Tests: 11 passed, 11 total`; `--guard catalog-entries` `Tests: 14
  passed, 14 total`.
- Task 3, red at `f528550`: `Tests: 6 failed, 8 passed, 14 total` (install writes four
  hooks; deletes our old pre-commit; a project's own post-commit; both cases of a
  project's own pre-commit; core.hooksPath). Green at `da1306b`: `Tests: 14 passed, 14
  total`.
- Task 4, red at `ed6419e`: `Tests: 3 failed, 73 passed, 76 total`: *takes a version*
  (the `Next:` list), *deletes a committed docs/backlog-board/BOARD.md, once*, and *the
  day a project took the test replay › keeps the day on a later take* (the date, below).
  Green at `c6f4427`: `--guard take-version` `Tests: 76 passed, 76 total`; `--guard
  check-version` `Tests: 18 passed, 18 total`.
- Task 5 at `1c4f27e`: `--guard plan-overlap` `Tests: 39 passed, 39 total`.
- Task 6, red at `9da5341`: `Tests: 1 failed, 39 passed, 40 total`, the case naming
  `templates/README.md`, `docs/user/getting-started.md` and
  `docs/user/guides/developer.md`. Green at `bad31c9`: `--guard backlog-board` `Tests: 40
  passed, 40 total`; `--guard framework-integrity` `Tests: 1 passed, 1 total`; `--guard
  operator-page-closeout` `Tests: 5 passed, 5 total`; `--guard user-docs` `Tests: 44
  passed, 44 total`; `--guard readme-usable` `Tests: 14 passed, 14 total`.
- Task 7 at `bad31c9`: `bash scripts/check-blueprint.sh` ended `Self-check passed: every
  guard caught its defect, the clean baseline passed, and the framework repository's own
  guards passed.`, exit 0. `npm --prefix .tropis test`: `Test Suites: 19 passed, 19
  total`, `Tests: 321 passed, 321 total`.
- `git diff --stat origin/main...HEAD`: 32 files changed, 413 insertions(+), 834
  deletions(-); every file is in *File Structure* (`docs/backlog-board/BOARD.md` changed
  by the installed pre-commit hook only).
- `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-20-board-has-no-markdown-file.md`:

  ```
  replay `guards/backlog-board.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  replay `guards/board-hooks.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  replay `guards/take-version.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  replay `guards/set-up-project.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  replay `guards/plan-overlap.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  replay `guards/installed-files.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  ```

  Where each fails: `take-version` on *takes a version*, expecting `npm --prefix .tropis
  run board` before the test command (and on the date case below, which fails on
  `main`'s code too today); `set-up-project` on *sets a project up …* (the
  `board-file` guard) and *a freshly set-up project …* (BOARD.md after prepare);
  `plan-overlap` on *two plans that share only the board file do not overlap*;
  `installed-files` on `expect(names).toContain('board-markdown.js')`.
  `backlog-board` and `board-hooks` fail to load: `Cannot find module
  '../scripts/board-markdown.js'`. The module their changed expectations exercised is
  deleted, so they fail on its absence rather than on one `expect`.
- The page, built as Task 7 step 3 says (a scratch copy of `.tropis/` with the branch's
  `scripts/` and `templates/` over it, beside copies of `feature-catalog.yaml`, `docs/` and
  `guards/`), with `docs/backlog-board/BOARD.md` removed first: the build printed the
  page's path, `README refresh point a62ada7 not found. Run /refresh-readme.` (the scratch
  copy has no git history) and `Open it in a browser.`, and wrote no `BOARD.md`. Opened in
  headless Chromium through Playwright: the masthead read `217 of 1065 criteria covered ·
  848 gaps` with the title attribute; the first open row opened to its criteria with
  `unit`, `unit`, `gap` beside them; *Closed* held 248 rows, and the first opened in place
  to its five criteria, each marked `gap`; 840 `gap` and 9 `—` marks in what was open.
  The console printed nothing, and no page error.

### Scope

Worktree `../tropis-board-page`, branch `plan/board-has-no-markdown-file`. Nothing under
`.claude/`, `.cursor/`, `.tropis/`, `.github/workflows/`, `CLAUDE.md` or `AGENTS.md`
changed. This repository's own `docs/backlog-board/BOARD.md` was not edited or deleted by
hand; the installed pre-commit hook rebuilt and staged it in the commits that changed the
backlog or a covers tag.

### Judgment calls

- The page's levels are computed in the build directly from `scripts/coverage.js`
  (`scanTags`, `manualCovers`, `LEVELS`, `levelName`, `coverageFacts`) and
  `scripts/verification.js` (`verificationText`), the same sources `levelsOf` in the
  deleted renderer used. That function preferred `coverageFacts`' per-item levels for
  building and shipped items and fell back to the same two sources for others; both
  give the same answer, so the build uses the direct filter for every entry.
- `__ENTRIES__` is now replaced through a function, as `__README__` already was, so a `$`
  in backlog text is not read as a replacement pattern; the page now carries every closed
  item's criteria too.
- Closed rows are native `<details>` elements inside the existing *Closed* `<details>`;
  open rows show the criteria as a numbered list (criterion numbers are what the covers
  tags name). Levels and marks are small tags in the page's existing colours (`--go`,
  `--crit`, `--ink-3`). No library and no new network request; the page's existing font
  links are unchanged.
- The masthead line is written by the page's script from `COVERAGE` into a
  `<div id="coverage">` whose `title` says the figures are of building and shipped items.
- The words case in `guards/backlog-board.test.js` scans recursively and asserts it saw
  `scripts/build-backlog-board.mjs`, so a wrong root cannot pass it empty.
- `guards/plan-overlap.test.js`'s changed case also asserts that `BOOKKEEPING` no longer
  holds `docs/backlog-board/BOARD.md`, so it proves decision 6 rather than passing on
  `main`'s code as well; tagged `board-has-no-markdown-file#2`.
- Tags: `#1` on the build cases, the setup prepare case, the take case and the commit
  case in `board-hooks`; `#2` on the installer cases, the installed-scripts case, the
  overlap case and the words case; `#4` on the five coverage cases. Criterion 3 is a
  wording change with no test. The case *a commit that changes only the backlog carries
  the backlog alone* already passed at Task 3's red step: from Task 2 the build no longer
  writes the file, so the old hook's `git add` staged nothing. The hook's absence is
  proved by the install case, which expects no `pre-commit`.
- The `board-is-a-markdown-file-on-main` covers tags went with their tests, as *Traps*
  says, including `#5` in `plan-overlap` and `#3` in `check-version`.
- The release note sits in *What you can now do*, as 0.15.2 carried an update's own move
  in that section; this release has nothing a person must do by hand.
- Code written against this repository's own modules; no outside source.

### What the plan got wrong

- **`framework-integrity` claimed a path the plan did not list as changing.** Removing
  the exemption for `docs/backlog-board/BOARD.md` made `--guard set-up-project` fail at
  `9cfa182` (`Tests: 1 failed, 28 passed, 29 total`): the composed project's
  `framework-integrity` reported `"DECISIONS.md → docs/backlog-board/BOARD.md"`, from
  FW-085's backticked mention. `db4b521` names it there in plain text, the smallest change
  that follows the deletion; `framework/DECISIONS.md` is in *File Structure* already.
- **A take-version case fails on 2026-12-20 whatever the branch.** *the day a project
  took the test replay › keeps the day on a later take* writes `replayFrom: '2026-12-20'`
  as "an earlier day", but a take run on 2026-12-20 records that day, so the write
  changes nothing and the case's `git commit` fails with nothing to commit (`commit -qm an
  earlier day, set by hand`, at `guards/take-version.test.js:1639`). It is the plan's
  `take-version` guard, which had to go green, so `c6f4427` writes `'2026-12-01'` instead,
  expectations unchanged. It passes on any other day, so it is a check that passes on a
  rerun with nothing changed, which the workflow says to record in the backlog; that is
  the specifying session's to file.
- The replay of `backlog-board` and `board-hooks` reads `fails` on a module that no
  longer exists, not on the expectation their rows name (above).

### Outstanding

- The developer's look at the page (a `docs/verification/` entry), the fresh-agent check
  of the `framework/workflow.md` change, the review record and the move to `shipped` are
  the specifying session's.
- The take-version date case above, for the backlog.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22 on Linux x86_64, in a Claude Code
cloud session, on the executor's handover `98bfb36` unless said otherwise:

- `bash scripts/check-blueprint.sh --guard backlog-board`: `Tests: 40 passed, 40 total`;
  `--guard board-hooks`: `Tests: 14 passed, 14 total`; `--guard take-version`:
  `Tests: 76 passed, 76 total`.
- Re-broken on a throwaway commit, then dropped: a line naming the Markdown board added
  to `rules/tests.md`, and the build's levels emptied. `--guard backlog-board`:
  `Tests: 3 failed, 37 passed, 40 total`, the words case and two of the coverage cases.
- `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-20-board-has-no-markdown-file.md`:
  exit 0, six `fails` lines, quoted under *Tests changed*.
- The page built from the branch's scripts and template over this repository's backlog,
  opened in Chromium through Playwright: the figures line, an open item's criteria with
  `unit` and `gap` marks, and a closed row opening in place; the console printed nothing.
  No Markdown board was written.
- The diffs of the build, the template, the installer, `take-version.mjs`,
  `check-version.mjs` and `framework/workflow.md` read against decisions 1 to 6; they do
  what the decisions say.
- After the rebase and the review's own commits: `npm --prefix .tropis test` and the
  guards named above, run again before the push; the full self-check is left to the pull
  request's required check, which runs it on the merged commit.

**Fresh-agent check (`framework/workflow.md`).** The `claude` command line is not signed
in inside this container, so the probe ran as a subagent of this session on Claude Fable
5.2, the Large tier's pick, in a scratch project set up with `scripts/set-up-project.sh`
from the branch. The prompt said it was a probe to be discarded and gave an invented
conflict: two branches each adding a backlog item, a rebase stopped in
`feature-catalog.yaml`. It quoted *Plans that touch the same files* ("resolved
mechanically, keeping both sides' additions … and needs no review"), ran
`git add feature-catalog.yaml` and `git rebase --continue`, changed that file alone, and
reported that the workflow asked for nothing to be rebuilt, regenerated or committed
beside it. The clause reached it, and no instruction to rebuild a board remained to
follow.

### Found

Public exposure: the diff was read for private material; nothing found.

- **Criterion 3 had no test.** The handover says so. Fixed at review, mechanically: one
  case in `guards/backlog-board.test.js` that the README no longer says a board is kept
  in the repository by every commit; main's README fails it.
- **One paragraph of `framework/workflow.md` was left unwrapped.** Rewrapped at review,
  words unchanged.
- The executor's change to FW-085 (the file named in plain text) is right: removing the
  integrity guard's exemption required it, and the plan should have said so.
- The date-bound case in `guards/take-version.test.js` was fixed on the main branch
  meanwhile (`d009120`); at the rebase the main branch's version was kept and the
  executor's dropped.
- At the rebases FW-127 and FW-128 had been taken by workflow-keeps-only-instructions and
  decisions-are-found-by-title: this decision is FW-129, renumbered in the decision
  record, the two script comments and the backlog comments, and given the `Covers` line
  the second of those now requires. The handover's mentions of FW-127 mean it. `RELEASES.md` and
  `framework/DECISIONS.md` conflicted and both sides were kept; this repository's
  `BOARD.md` was rebuilt by the installed script.
- The page's size roughly doubles, since closed items now carry their criteria. It is
  never committed, and a build takes about half a second here.

### Outstanding disposition

- The developer's look at the page: done, recorded as `pass` in the entry of 2026-12-20
  in `docs/verification/`.
- The fresh-agent check, this record and the move to `shipped`: done here.
- The date-bound take-version case: dropped as a backlog item, fixed on the main branch
  by `d009120`.
- This repository's own `docs/backlog-board/BOARD.md` goes when a release carrying this
  change is installed here: the update deletes it. Nothing to file; `/release` and
  `/update` do it.

### Learnings routed

- A plan that removes a path from the integrity guard's exemption must grep the decision
  record for the path in backticks. Not written as a rule: `AGENTS.md` here already says
  a framework document names an absent file only through that guard, and the guard said
  so at once.
- A plan's criteria table should name a test for every criterion, a wording one
  included. Already the rule (`rules/planning.md`, *A table mapping acceptance criteria
  to tests is a claim too*); the plan's author skipped it for criterion 3.
- Nothing else generalises.

### Merged because

Every criterion has a test or the developer's recorded pass, the guards went red when
re-broken, and the two review fixes are small, declared and checked by the pull
request's own run.

### Tests changed

- `guards/backlog-board.test.js` — **changes**. Stops holding: the build writes the
  Markdown board; allowed by: criterion 1. My replay:
  `` replay `guards/backlog-board.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``.
  It fails to load, on the import of the deleted renderer, which is the expectation the
  row names in its plainest form. The review added one case, for criterion 3.
- `guards/board-hooks.test.js` — **changes**. Stops holding: install writes five hooks
  and a commit carries the rebuilt Markdown board; allowed by: criterion 2. My replay:
  `` replay `guards/board-hooks.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``,
  also on the deleted renderer's import.
- `guards/take-version.test.js` — **changes**. Stops holding: `Next:` prints the board
  command before the test command; allowed by: criterion 2. My replay:
  `` replay `guards/take-version.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``,
  on *takes a version*, the expectation the row names, and on the date-bound case the
  main branch has since fixed.
- `guards/set-up-project.test.js` — **changes**. Stops holding: setup installs the
  `board-file` guard and prepare leaves the Markdown board; allowed by: criterion 1. My
  replay:
  `` replay `guards/set-up-project.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``,
  on the two cases the row names.
- `guards/plan-overlap.test.js` — **changes**. Stops holding: two plans sharing only the
  Markdown board do not overlap; allowed by: criterion 2. My replay:
  `` replay `guards/plan-overlap.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``,
  on that case.
- `guards/installed-files.test.js` — **changes**. Stops holding: the installed scripts
  include `board-markdown.js`; allowed by: criterion 2. My replay:
  `` replay `guards/installed-files.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``,
  on that expectation.
- `guards/board-markdown.test.js`, `guards/board-file.test.js` — **deletes**. Stops
  holding: the renderer's output, and the committed file matching a fresh build; allowed
  by: criterion 2.
- `guards/check-version.test.js` — **deletes** one case. Stops holding: the check builds
  the file before the suite; allowed by: criterion 2. Read on its own, the diff removes
  that case and nothing else.
- `guards/framework-integrity.test.js` — **adapts**. Read on its own, its diff removes
  the exemption for the Markdown board; no expectation moves.
