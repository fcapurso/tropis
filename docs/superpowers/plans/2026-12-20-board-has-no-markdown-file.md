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
