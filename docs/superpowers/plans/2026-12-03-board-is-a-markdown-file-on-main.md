# The backlog board is a Markdown file on the main branch — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the board build also writes `docs/backlog-board/BOARD.md`, a generated
GitHub-flavoured Markdown file that is committed on the main branch: every open backlog
item under its band, each expanding in place (`<details>`) to its verdict, scores,
value and acceptance criteria with the test levels that cover each criterion, then the
closed items. A git hook rebuilds and stages it at every commit; a new project guard,
`board-file`, fails while it does not match what it is built from. The branch
`tropis/board`, its publisher `scripts/publish-board.mjs`, the workflow
`templates/github/tropis-board.yml` and the branch's `history.jsonl` go: git history is
the board's history.

**Backlog item:** `board-is-a-markdown-file-on-main` in `feature-catalog.yaml`. No spec:
the design was agreed with the developer on 2026-12-03 and is recorded in the comment
above the item; this plan is its specification.

**One plan:** what becomes true is one sentence — the board is a file on the main
branch that reads the same in a clone and on the host, kept current by the commit that
changes what it is built from.

**Model tier: Large.** The output format is specified, but the executor splits a
program into a pure renderer, writes a git hook whose test commits in a real repository,
adds a guard with a planted-defect case and its fixtures, and removes a shipped script
and workflow from four guards that enumerate shipped files.

**Merge authority: parent review.** The specifying session reviews, opens the pull
request and merges. Stop after Task 9; do not open a pull request, write a review
record or merge.

**Merges after:** coverage-report-comes-from-the-test-tool

**No fresh-agent check is owed:** the plan changes no rule, no command, and no framework
document under `framework/` other than the decision record.

**What the specifying session verified on 2026-12-03, against `origin/main` at `2b1181b`
(node v22.23.5, git 2.43.0, Linux x86_64):**

- `scripts/build-backlog-board.mjs` is a program: it resolves the project root as two
  folders above its own, reads `feature-catalog.yaml` and `docs/backlog-board/bands.yaml`,
  writes `docs/backlog-board/index.html` from `templates/backlog-board.html`, and prints.
  Its title comes from `projectName()`: `.tropis/project.json`'s `name`, else the
  folder's basename. It stamps the page with today's date and a README freshness line
  (`readmeFreshnessAt`, which depends on today). It accepts `--reevaluate` and `--stamp`.
- The page bands an open item as: shelved → `D`; else its `band` in bands.yaml when it is
  one of `A`–`D`; else `D`. Band titles and notes are in the template (line ~285):
  `A` *Do now* — high value, and urgent or blocking other work; `B` *Do next* — worth
  doing, no deadline; `C` *Decide first* — an open question only the developer can
  answer stands in the way; `D` *Leave it* — nothing to do until something happens.
  Closed means `status` shipped or dropped, or a non-empty `supersededBy` (replaced).
- `scripts/board-bands.js` exports `bandLetters`, `bandScores` (value/effort points per
  id, absent when unscored), `bandBundles`; `scripts/next-work.js` exports `nextStep`,
  `inFlight`, `isClosed`, `arcs`, `bandOf`, `hasBandRows`.
- `scripts/coverage.js` exports `scanTags(root)` (reads the tree without git; skips
  dot-folders, `node_modules`, and `docs` and `coverage` at the root), `manualCovers(logText,
  catalog)`, `coverageFacts({ catalog, tags, manual, reports })` (counted items are
  `building` and `shipped` ones with criteria; each criterion carries the `levels` that
  cover it), `LEVELS`, `levelName`.
- `scripts/install-board-hooks.mjs` (the framework package's `prepare` script) writes
  `post-commit`, `post-merge`, `post-checkout` and `post-rewrite`, each a one-line
  rebuild marked `tropis-backlog-board`, leaves a project's own hook alone, prints the
  line to add when `core.hooksPath` is set, and builds once. `guards/board-hooks.test.js`
  tests it in real repositories, including that a commit leaves the tree clean.
- `scripts/publish-board.mjs`, `templates/github/tropis-board.yml` and
  `guards/publish-board.test.js` are the publisher, its workflow and its guard. The
  workflow is named in `scripts/installed-files.js` (`SHIPPED_PATHS`),
  `guards/set-up-project.test.js` (~line 179), `guards/framework-integrity.test.js`
  (~line 69), `guards/framework-checks-workflow.test.js` (lines 34 and 36),
  `guards/installed-files.test.js` (~lines 371–373), and `guards/coverage.test.js`
  (~lines 413–419, a test that the workflow runs `coverage-reports.mjs` and then
  `publish-board.mjs`). `publish-board.mjs` is listed in `scripts/installed-scripts.txt`
  and described in `templates/README.md` (lines ~53–75), the operator guide.
- An update deletes a file the new release no longer ships when the project had not
  changed it (`scripts/take-version.mjs`, `apply()`; tested in
  `guards/take-version.test.js`, *removes a file no longer shipped when unchanged*). So
  removing the workflow from `SHIPPED_PATHS` and the script from `installed-scripts.txt`
  is what removes them from projects.
- Project guards find the project with
  `process.env.FRAMEWORK_ROOT ?? resolve(here, '../..')` (`guards/catalog-entries.test.js`).
  `scripts/check-conformance.sh` lists planted-defect cases as `<fixtures/defects dir>:<guard>`
  in `CASES`; each case overlays `fixtures/base`, and the clean baseline requires every
  guard to pass on `fixtures/base` composed with the shipped instruction layer.
- `scripts/plan-overlap.mjs` `BOOKKEEPING` lists files every plan touches, including
  `docs/backlog-board/index.html`; `guards/plan-overlap.test.js` uses the set.
- The latest decision in `framework/DECISIONS.md` is FW-083. FW-081 (*CI publishes the
  board to a branch*) and FW-082 (*The board shows coverage at each test level*) describe
  what this plan replaces.
- No file in the repository carries a `covers <level>: <id>#<n>` tag yet.
- The size of the content: 207 backlog items, 165 shipped; the shipped items' titles,
  values and criteria total about 200 KB.

**Decided by the specifying session:**

- **One file, `docs/backlog-board/BOARD.md`, committed on main.** Chosen with the
  developer over GitHub Pages and over publishing from CI (a gated main branch refuses
  the pipeline's commit). The local HTML page stays, uncommitted, built from the same
  data.
- **The file is a pure function of committed content.** No date, no clock, no README
  freshness line, no folder name: the title is `.tropis/project.json`'s `name` followed
  by ` backlog`, or `Backlog` when there is none. Otherwise the guard would fail the next
  day or in another folder.
- **Rebuilt before the commit, not after.** A `pre-commit` hook rebuilds the file and
  stages it, so the commit that changes the backlog carries it and the tree stays clean.
  The hooks that run after a commit, merge, checkout or rebase rebuild only the page and
  never write a tracked file, so a checkout can never leave the tree dirty.
- **No line coverage on the board.** It shows, per criterion, the levels whose tests
  carry a covers tag for it, and the by-hand level from the verification log. Share of
  lines run belongs to the test tool's own report (`coverage-report-comes-from-the-test-tool`,
  being built in the same sprint).
- **`scripts/coverage-reports.mjs` and its tests are left alone.** With the workflow
  gone nothing calls it; `coverage-report-comes-from-the-test-tool` lists it in its
  modules and decides its fate. Not editing it keeps the two plans' file lists apart.
- **Closed items are listed apart**, each expanding only to its criteria and their
  levels, so the file stays near the catalog's own size.

---

## Delivers

board-is-a-markdown-file-on-main

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-board-markdown -b plan/board-is-a-markdown-file-on-main origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`. (The
  repository's own `.github/workflows/tropis-board.yml` is the installed release's and
  stays until a release is installed.)
- **Add no dependency. Do not lower, skip or delete a guard or a test** other than
  `guards/publish-board.test.js` and the workflow test in `guards/coverage.test.js`,
  which test what this plan deletes.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Do not push to `tropis/board` or delete it.** Push only your plan branch.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as in the backlog item)

1. In a project with the framework installed, a commit that changes the backlog carries
   `docs/backlog-board/BOARD.md` rebuilt from that commit's backlog, with no step beyond
   committing.
2. `docs/backlog-board/BOARD.md` lists every open backlog item under its band, A to D,
   each expanding in place to its verdict, its value and effort points with their
   reasons, what it is worth, and its acceptance criteria with the test levels that cover
   each, and lists the closed items apart.
3. The project's checks fail while `docs/backlog-board/BOARD.md` does not match the
   backlog, the bands, the verification log and the covers tags it is built from, and say
   which command rebuilds it; they pass once it is rebuilt.
4. Built twice from the same commit, on different days and in different folders, the
   file is the same byte for byte.
5. Two plans that both touch the board file are not reported as overlapping because of
   it.
6. The framework no longer ships `publish-board.mjs` or `tropis-board.yml`, so an update
   removes both from a project that had not changed them.
7. The local page `docs/backlog-board/index.html` is still rebuilt at each commit, merge,
   checkout and rebase and never committed, and the hooks that run after a commit, merge,
   checkout or rebase change no tracked file.

Tag each test that covers a criterion with a comment
`// covers unit: board-is-a-markdown-file-on-main#<n>` (or `integration` for a test that
runs git in a real repository), as `scripts/coverage.js` describes. The installed
catalog guard refuses a tag naming a criterion number past 7.

## File Structure

| Path | Change |
|---|---|
| `scripts/board-markdown.js` | Create: the pure renderer |
| `scripts/build-backlog-board.mjs` | Modify: also write `BOARD.md`; `--page-only`, `--file-only` |
| `scripts/install-board-hooks.mjs` | Modify: add `pre-commit`; post-hooks build the page only |
| `scripts/installed-scripts.txt` | Modify: add `board-markdown.js`, remove `publish-board.mjs` |
| `scripts/installed-files.js` | Modify: drop the workflow from `SHIPPED_PATHS` |
| `scripts/plan-overlap.mjs` | Modify: `BOARD.md` is bookkeeping |
| `scripts/check-conformance.sh` | Modify: add the case `stale-board:board-file` |
| `scripts/publish-board.mjs` | Delete |
| `templates/github/tropis-board.yml` | Delete |
| `guards/publish-board.test.js` | Delete |
| `guards/board-file.test.js` | Create: the project guard |
| `guards/board-markdown.test.js` | Create: the renderer's tests |
| `guards/backlog-board.test.js` | Modify: the build writes both files; flags |
| `guards/board-hooks.test.js` | Modify: five hooks; commit carries the file |
| `guards/coverage.test.js` | Modify: remove the `tropis-board.yml` test only |
| `guards/framework-checks-workflow.test.js` | Modify: drop the workflow |
| `guards/framework-integrity.test.js` | Modify: drop the workflow's exemption |
| `guards/installed-files.test.js` | Modify: drop the workflow |
| `guards/set-up-project.test.js` | Modify: drop the workflow; a new project has `BOARD.md` if setup makes one |
| `guards/plan-overlap.test.js` | Modify only if it fails |
| `scripts/set-up-project.sh` | Modify only if a set-up project fails `board-file` |
| `scripts/check-version.mjs` | Modify: build BOARD.md as the update's install would |
| `scripts/take-version.mjs` | Modify: build BOARD.md as the update's install would |
| `guards/check-version.test.js` | Modify: build BOARD.md as the update's install would |
| `guards/take-version.test.js` | Modify: build BOARD.md as the update's install would |
| `fixtures/base/docs/backlog-board/BOARD.md` | Create: built from the base fixture |
| `fixtures/defects/stale-board/docs/backlog-board/BOARD.md` | Create: a stale file |
| `docs/backlog-board/BOARD.md` | Create: this repository's own board |
| `templates/README.md` | Modify: the operator guide's board paragraphs |
| `framework/DECISIONS.md` | Modify: a new decision; amend FW-081, FW-082 |
| `feature-catalog.yaml` | Modify: `modules` of the item |
| `docs/superpowers/plans/2026-12-03-board-is-a-markdown-file-on-main.md` | Modify: handover report |

## Task 1 — The renderer, `scripts/board-markdown.js`

First line `// Shared machinery: no part of this file is project-owned.`, then a module
comment. Export one function:

```js
boardMarkdown({ catalog, bands, logText, tags, name }) // → string
```

`catalog` is the parsed backlog (array), `bands` the parsed bands file (object, `{}`
when absent), `logText` the verification log's text (`''` when absent), `tags` the
result of `scanTags(root)`, `name` the project's name or `null`. Pure: no file system, no
clock, no environment. Use `nextStep`, `inFlight`, `isClosed` from `next-work.js`,
`bandLetters`, `bandScores`, `bandBundles` from `board-bands.js`, and `manualCovers`,
`coverageFacts`, `levelName`, `LEVELS` from `coverage.js` (pass `reports: {}`).

**Escaping.** Every text taken from the catalog or the bands file is written with `&`,
`<` and `>` replaced by `&amp;`, `&lt;` and `&gt;`, and whitespace runs (newlines
included) collapsed to one space. Inside a table cell, `|` is also written `\|`.

**Order inside a band:** value over effort points, highest first, unscored last; then
items with status `building` before the others; then id, compared by code unit
(`a < b`), never `localeCompare`, which depends on the locale.

**The file, top to bottom** (`<…>` filled in; blank lines as shown; one trailing
newline):

```markdown
# <name> backlog                       ← or "# Backlog" when name is null

<!-- Generated by .tropis/scripts/build-backlog-board.mjs from feature-catalog.yaml, docs/backlog-board/bands.yaml, docs/verification-log.md and the covers tags in the tree. Do not edit it: a commit rebuilds it, and npm --prefix .tropis run board rebuilds it at once. -->

<open> open, <shipped> shipped. Next: <title> (`<id>`).       ← "Nothing is ready." in place of "Next: …" when nextStep returns nothing

<covered> of <criteria> acceptance criteria of building and shipped backlog items are covered by a test or a check by hand; <gaps> are gaps.     ← "1 is a gap" when gaps is 1

## In flight

- <title> (`<id>`)                    ← one per inFlight(catalog), in its order; "Nothing is being built." when none

## A — Do now

High value, and urgent or blocking other work.

<item>
<item>

## B — Do next
...
```

Bands `A`, `B`, `C`, `D` in that order, with the titles and notes the page's template
uses (*Decided by the specifying session* above lists them), each note as a sentence
with a capital and a full stop. A band with no item reads `Nothing in this band.` in
place of items. The nextStep call is `nextStep(catalog, bandLetters(bands),
bandScores(bands))`; with an empty bands object pass `null` for both, as
`publish-board.mjs` does today.

**An open item:**

```markdown
<details>
<summary><b><title></b> · <code><id></code> · <status> · <layer> · <value>/<effort></summary>

<verdict>

Value <value>: <valueWhy>. Effort <effort>: <effortWhy>.

Bundle: <bundle>. Shelved. Blocked by `<id>`, `<id>`. After `<id>`.

<value text from the catalog>

Evidence: <evidence>

| # | Acceptance criterion | Covered by |
|---|---|---|
| 1 | <criterion> | <levels> |

Refs: `<ref>`, `<ref>`

</details>
```

Rules for the item: ` · <value>/<effort>` is left out when unscored; a paragraph whose
source is empty is left out entirely, with its blank line (`verdict`, the value/effort
line, `evidence`, refs); in the value/effort line a missing reason leaves `Value 4.`;
the *Bundle / Shelved / Blocked by / After* line holds only the parts that apply and is
left out when none does (`Blocked by` and `After` list only ids whose item has not
shipped, as the page does). `<levels>` is the level names joined with `, ` (`by hand`
for the verification log), or `gap` for an item whose status is `building`, or `—` for
any other item with no level. An item with no criteria has `No acceptance criteria
yet.` in place of the table. The blank line after `</summary>` is load-bearing: without
it GitHub renders the Markdown inside as plain text.

**Closed items**, after band D:

```markdown
## Closed

<shipped> shipped, <dropped> dropped, <replaced> replaced.

<details>
<summary><b><title></b> · <code><id></code> · shipped</summary>      ← or dropped, or "replaced by <code><id></code>"

| # | Acceptance criterion | Covered by |
|---|---|---|
| 1 | <criterion> | <levels or gap> |

</details>
```

In catalog order. A closed item with no criteria has `No acceptance criteria.` in place
of the table. For a shipped item a criterion with no level reads `gap`; for a dropped or
replaced one, `—`.

Use `coverageFacts` for the levels of building and shipped items, and the same two
sources (tags at the code levels, `manualCovers` for by hand) for every other item, so
one helper answers "which levels cover `<id>#<n>`" for any item.

## Task 2 — Tests of the renderer, `guards/board-markdown.test.js`

`// Level: unit`. Build small catalogs, bands, logs and tag lists in the test and assert
on the returned string. Cover at least: the title with and without a name; the summary
line with and without a next step; *In flight* with none; the band of a shelved item, of
an item with an unknown letter, and of an unbanded item (all `D`); the order inside a
band (scores, building first, id); an item with every part and one with none (no empty
paragraphs, no stray blank lines: assert the file has no three consecutive newlines);
escaping of `<`, `&` and `|`; `gap` versus `—`; a criterion covered by a tag at two
levels and by a passed verification-log entry; the closed section's counts and the
`replaced by` summary; and that two calls with the same input return the same string.
Tag the tests for criteria 2 and 4.

Run `bash scripts/check-blueprint.sh --guard board-markdown` after committing. Passing
prints the guard's own passing line; with the renderer's escaping removed in a
throwaway commit it must fail — drop that commit afterwards.

## Task 3 — The build writes both files

In `scripts/build-backlog-board.mjs`:

- Read `docs/verification-log.md` when present, the tags with `scanTags(root)`, and the
  name from `.tropis/project.json` alone (not the folder's basename, which the page
  keeps using), and write `docs/backlog-board/BOARD.md` with `boardMarkdown`.
- `--page-only` writes only `index.html`; `--file-only` writes only `BOARD.md` (and skips
  everything the page alone needs, such as the README freshness line). With neither flag
  it writes both and prints the page's path, then `docs/backlog-board/BOARD.md`. The
  reports it prints about bands are printed in every mode, as today.
- Update the module comment.

In `guards/backlog-board.test.js`, add tests that the build writes both files, that
each flag writes only its file, and that `BOARD.md` equals `boardMarkdown(...)` on the
same inputs. Tag criterion 4 where a test builds the same project in two folders and
compares the files (do build it in two temporary folders, with `TZ` or the clock left
alone: the file has no date to differ).

## Task 4 — The hooks

In `scripts/install-board-hooks.mjs`:

- The post-commit, post-merge, post-checkout and post-rewrite hooks run the build with
  `--page-only`.
- A fifth hook, `pre-commit`, with the same marker, which never fails and never prints:

  ```sh
  #!/bin/sh
  # tropis-backlog-board: written by .tropis/scripts/install-board-hooks.mjs at each npm --prefix .tropis install.
  # Rebuilds docs/backlog-board/BOARD.md from the working tree and stages it, so the commit carries it. Never fails or prints.
  [ -d .tropis/node_modules ] || exit 0
  node .tropis/scripts/build-backlog-board.mjs --file-only >/dev/null 2>&1 || exit 0
  git add docs/backlog-board/BOARD.md >/dev/null 2>&1
  exit 0
  ```

  The two hook texts differ, so keep one text per kind; the project's-own-hook and
  `core.hooksPath` cases print the line to add for each kind.
- Its build-once at install builds both files.

In `guards/board-hooks.test.js` (`// Level: integration` if it is not already): the
install writes five hooks; a commit that changes only `feature-catalog.yaml` produces a
commit whose `docs/backlog-board/BOARD.md` (read with `git show HEAD:…`) equals a fresh
build, and leaves `git status --porcelain` empty (criterion 1); after checkout, merge and
rebase the page follows the catalog as today and `git status --porcelain` is empty
(criterion 7); a project's own `pre-commit` hook is left alone and the line printed.
Tag criteria 1 and 7. Keep every existing case.

## Task 5 — The guard, `guards/board-file.test.js`

`// Level: unit`. Reads the project at `process.env.FRAMEWORK_ROOT ?? resolve(here,
'../..')`, computes `boardMarkdown` from its `feature-catalog.yaml`, bands, verification
log, `scanTags(root)` and `.tropis/project.json` name, exactly as the build does (share
the reading code: export a `boardInputs(root)` from `board-markdown.js` that does the
reading, and keep `boardMarkdown` pure; the build calls it too). One test:

- the file is absent → fails with
  `docs/backlog-board/BOARD.md is missing: run npm --prefix .tropis run board and commit it.`
- it differs → fails with
  `docs/backlog-board/BOARD.md does not match the backlog: run npm --prefix .tropis run board and commit it. A merge or rebase conflict in it is resolved the same way.`
  followed by the first line that differs, with its line number.

Make the message the assertion's failure text, so Jest prints it as written. Tag
criterion 3.

Conformance:

1. Build `fixtures/base/docs/backlog-board/BOARD.md` from the base fixture (see *Traps*
   for how to run the source build), so the clean baseline passes.
2. Create `fixtures/defects/stale-board/docs/backlog-board/BOARD.md` holding a file the
   base fixture does not build (the base file with its first item's title changed).
3. Add `stale-board:board-file` to `CASES` in `scripts/check-conformance.sh`.

Check: `bash scripts/check-blueprint.sh` after committing. Passing, it reports the case
`stale-board` caught and the clean baseline green. If the baseline reports `board-file`
failing, the base fixture's file is wrong: rebuild it. If it reports another guard
failing that this plan did not touch, stop and hand back with the output.

## Task 6 — Remove the publisher

Delete `scripts/publish-board.mjs`, `templates/github/tropis-board.yml` and
`guards/publish-board.test.js`. Remove `publish-board.mjs` from
`scripts/installed-scripts.txt` and add `board-markdown.js` (after `board-bands.js`).
Remove `.github/workflows/tropis-board.yml` from `SHIPPED_PATHS` in
`scripts/installed-files.js`. Update `guards/set-up-project.test.js`,
`guards/framework-integrity.test.js`, `guards/framework-checks-workflow.test.js` and
`guards/installed-files.test.js` to match, and remove from `guards/coverage.test.js` the
test that reads `tropis-board.yml` and only it. Add a test, in
`guards/installed-files.test.js`, that `SHIPPED_PATHS` names no `tropis-board.yml` and
`installed-scripts.txt` no `publish-board.mjs`, tagged criterion 6 (the deletion itself
is `take-version.test.js`'s existing case).

Add `docs/backlog-board/BOARD.md` to `BOOKKEEPING` in `scripts/plan-overlap.mjs`, with a
test in `guards/plan-overlap.test.js` that two plans sharing only that file do not
overlap, tagged criterion 5.

Check: `git grep -nF -e publish-board -e tropis-board.yml -e tropis/board -e history.jsonl -- ':!framework/DECISIONS.md' ':!docs/superpowers' ':!RELEASES.md' ':!feature-catalog.yaml' ':!.claude' ':!.tropis' ':!.github'`
prints only lines in `scripts/coverage-reports.mjs` and in `guards/coverage.test.js`'s
tests of `coverage-reports.mjs` (left alone, as decided). Before the work it prints lines
in `templates/README.md`, `scripts/installed-files.js` and the deleted files too. Any
other line: fix it, or say in the handover why it stays.

If a set-up project then fails `board-file` in `guards/set-up-project.test.js` because
setup leaves no `BOARD.md`, make setup's `npm ci` step produce one (the hooks installer's
build-once already runs at `prepare`) or, if setup never runs the build, add the build to
`scripts/set-up-project.sh` after it copies the bands file, and say which in the
handover.

## Task 7 — The operator guide and the decision

`templates/README.md`, the paragraphs from "The board, `docs/backlog-board/index.html`"
through "`node .tropis/scripts/publish-board.mjs --coverage <folder>`": say that the board
is two files built from the same data — `docs/backlog-board/BOARD.md`, committed, which
anyone opens in a clone or on the host's web page, and `docs/backlog-board/index.html`,
the same board as an interactive page, never committed; that a commit rebuilds and stages
`BOARD.md` through the hook `npm --prefix .tropis install` writes, that the project's
checks fail while it is out of date, and that `npm --prefix .tropis run board` rebuilds
both, which is also how a conflict in it is resolved; that each item expands to its
criteria and the levels covering each, with how a test names a criterion (keep the
existing covers-tag sentence and the by-hand sentence); and the hooks line about a hook of
your own or `core.hooksPath`. Remove every mention of `tropis-board.yml`, `tropis/board`,
`publish-board.mjs`, `coverage.md` and the share of lines run. Leave the sentences about
`coverage/<stage>/lcov.info` and the pipeline keeping it out if they only served the
board; they belong to `coverage-report-comes-from-the-test-tool`.

`framework/DECISIONS.md`: add the next free decision number (FW-084 on `2b1181b`; if
another has landed, the next after it), *The backlog board is a Markdown file on the
main branch*, Status Accepted, *Amends FW-017, FW-081 and FW-082.* Decision: what this
plan's Goal says, and that the file holds no date or folder name so it is a function of
committed content. Rejected: the branch and its CI publisher (FW-081 — a second place to
look, and a page that needed a download); GitHub Pages (public outside Enterprise Cloud
for a private repository, GitHub's alone); a commit by CI to the main branch (a gated
main branch refuses it); rebuilding after the commit (it leaves the tree dirty).
Consequences: git history is the board's history; a conflict in the file is resolved by
rebuilding it; line coverage leaves the board for the test tool's report. At the end of
FW-081's and FW-082's Decision paragraphs add `Amended by FW-084.` (with the number you
used), and at the end of FW-017's Decision paragraph likewise.

## Task 8 — This repository's own board and the backlog item

- Build `docs/backlog-board/BOARD.md` for this repository with the source build (see
  *Traps*) and commit it.
- In `feature-catalog.yaml`, set the item's `modules` to the paths that implement it:
  `scripts/board-markdown.js`, `scripts/build-backlog-board.mjs`,
  `scripts/install-board-hooks.mjs`, `guards/board-file.test.js`. Do not change its
  status: the reviewer ships it.

## Task 9 — Verify and hand over

Run, after the last commit, from the worktree:

1. `bash scripts/check-blueprint.sh` — passes. Quote its summary lines.
2. `npm --prefix .tropis test` — the installed release's checks on this repository;
   passes (it knows nothing of `BOARD.md`; it checks the catalog, including the covers
   tags you added).
3. The source guard on this repository: `FRAMEWORK_ROOT=$PWD` with the source
   `guards/board-file.test.js` run from the scratch copy described in *Traps* — passes;
   then change one title in `feature-catalog.yaml` without rebuilding, run it again, and
   quote the failure message; restore the file.
4. `git diff --stat origin/main...HEAD` — every path is in the File Structure table.
5. Render `docs/backlog-board/BOARD.md` the way the host will:
   `gh api -X POST markdown -f mode=gfm -f text="$(cat docs/backlog-board/BOARD.md)" > "$TMPDIR/board.html"` (or with `--input` and a JSON body if the argument is too
   long), then count `<details>` and `<table>` in the output: every open item and every
   closed item has a `<details>`; every item with criteria has a `<table>`. Quote the
   counts beside the expected counts from the catalog. If `gh` cannot reach the API, say
   so and skip this check; the reviewer runs it.

Append `## Handover report` to this plan with the six sections the planning rule names,
commit it, run checks 1 and 4 again, and push the branch with
`git push -u origin plan/board-is-a-markdown-file-on-main`.

## Traps

- **The source scripts do not run from `scripts/`.** `load-yaml.mjs` resolves `yaml`
  only under `.tropis/node_modules`, so `node scripts/build-backlog-board.mjs` refuses.
  To run the source build or guard on a tree: export it (`git archive HEAD | tar -x -C
  "$S"`, or copy `fixtures/base` to `"$S"`), put the source `scripts/` and `templates/` at
  `"$S/.tropis/scripts"` and `"$S/.tropis/templates"`, symlink `"$S/.tropis/node_modules"`
  to the worktree's `.tropis/node_modules` (run `npm --prefix .tropis ci` in the worktree
  first), then run `node "$S/.tropis/scripts/build-backlog-board.mjs" --file-only` and copy
  `"$S/docs/backlog-board/BOARD.md"` back. Build from committed content, so commit first;
  a working-tree copy picks up files the commit does not hold. Never write into the
  worktree's own `.tropis/`.
- **`docs/` is not scanned for covers tags**, so this plan's own examples of the tag
  form do not count; the tags in the new guards do.
- **The board file of this repository changes whenever the backlog does.** After every
  rebase, rebuild it and commit; a conflict in it is resolved the same way.
- **`check-blueprint.sh` reads `HEAD`.** Commit before every run; a red check of an
  uncommitted change proves nothing.
- **A guard's failure text** — check it goes red: commit a stale `BOARD.md` in a
  throwaway commit, run `bash scripts/check-blueprint.sh --guard board-file`, see it
  fail with the message, then drop the commit. (Against the composed clean project this
  exercises the base fixture's file.)
- **`coverage-report-comes-from-the-test-tool` is being built at the same time, and this
  plan merges after it.** Its plan (`docs/superpowers/plans/2026-12-03-coverage-report-comes-from-the-test-tool.md`)
  edits `publish-board.mjs`, `tropis-board.yml` and `guards/publish-board.test.js`, which
  this plan deletes; deletes `scripts/coverage-reports.mjs`; and changes `coverageFacts`
  to take no `reports` and to give each level only `{ criteria }`. So build against the
  repository as you find it, and keep the renderer to what both versions share: from
  `coverageFacts` read only `items[].criteria[].levels`, `criteria`, `covered` and `gaps`,
  never `levels[...].lines`, and do not edit `scripts/coverage.js`. The specifying
  session rebases onto that plan's merge and resolves the overlap (a deleted file stays
  deleted); you do not wait for it.

## Handover report

Executed in a Claude Code cloud session. Tools: node v22.23.5, npm 10.9.9, git 2.43.0,
Jest 30.5.2 (both `.self-check/` and `.tropis/`), gh 2.89.0, on Linux x86_64.

**Status: stopped at Task 9 with one guard red that this plan does not list.** Task 5
says to stop and hand back when the clean baseline reports a guard failing that the plan
did not touch. `guards/check-version.test.js` fails (output below), and the cause is a
design question for the specifying session (*Outstanding*). Everything else is done and
green. The branch is pushed so the work can be reviewed. No pull request is open.

### Task completion

1. Renderer `scripts/board-markdown.js`: done. It exports `boardMarkdown` (pure), `boardInputs(root)` (the reading, shared by
   the build and the guard) and `BOARD_FILE`.
2. `guards/board-markdown.test.js`: done, 9 tests, tagged criteria 2 and 4. Red check done (below).
3. Build writes both files, `--page-only` / `--file-only`: done. Tests added to
   `guards/backlog-board.test.js`, tagged criterion 4. The existing README-line test now
   reads the third line of output, because `BOARD.md`'s path is printed second, as the plan says.
4. Hooks: done. `pre-commit` writes `BOARD.md` and the four post-hooks run `--page-only`.
   `guards/board-hooks.test.js` is now `// Level: integration`, tagged criteria 1 and 7,
   and every existing case is kept.
5. Guard `guards/board-file.test.js`, base fixture board, defect `stale-board`, case in
   `CASES`: done. The guard is caught on its planted defect.
6. Publisher removed, lists and guards updated, `BOOKKEEPING` extended, criterion 5 and 6
   tests added: done. Setup change: see *Judgment calls*.
7. Operator guide and FW-084 (amending FW-017, FW-081, FW-082): done.
8. This repository's `BOARD.md` and the item's `modules`: done. Status left `building`.
9. Checks run (below). Check 1 is red on `check-version` only. Check 5 could not run from this session.

### Verification results

All results are from `3085258` unless a line says otherwise.

1. `bash scripts/check-blueprint.sh` at `1f65181` (the commit after it only edits
   `feature-catalog.yaml` and one string in `guards/backlog-board.test.js`. Neither is
   in the export the self-check runs, which ignores the catalog. The guard file is in the
   export, and `backlog-board` passes on the working tree after the change, 36/36):
   ```
     caught      stale-board            board-file
     FAILED      clean baseline — a guard fails on a project with nothing wrong
                 ● check-version.mjs › lists each ignore and export line the release adds, as a step
                 ● check-version.mjs › says a release that only changes an untouched file is safe
                 ● check-version.mjs › says a rule the release drops is kept as the project's own
                 ● check-version.mjs › treats a file the project also changed as a step, and the checks still pass
   1 problem(s). A guard that cannot fail is not evidence.
     passed      private-material on the full copy of HEAD
     passed      absorb-flush on the full copy of HEAD
     ok          --guard rule-delivery
     ok          --guard readme-usable
     ok          --guard no-such-guard exits 2
   Self-check FAILED: conformance or the clean baseline (above).
   ```
   Every other conformance case reports `caught`. Each of the four tests fails with
   `expect(passedLine(r.stdout).failed).toBe(0)`, Received: 2. I reproduced this by
   setting up a project with this branch's `scripts/set-up-project.sh` and running its
   suite without `npm ci`. The two failures were `board-file`
   (`docs/backlog-board/BOARD.md is missing: run npm --prefix .tropis run board and commit
   it.`) and `framework-integrity` (`DECISIONS.md → docs/backlog-board/BOARD.md`, fixed in
   `1f65181`). After that fix the same project gives `Tests: 1 failed, 80 passed`, and the
   one failure is `board-file`. After `node ./scripts/install-board-hooks.mjs`, the
   package's `prepare` script that `npm ci` runs, it gives `Tests: 81 passed, 81 total`.
   - Task 2 check: `bash scripts/check-blueprint.sh --guard board-markdown` printed
     `Tests: 9 passed` and `Guard board-markdown passed against a clean composed project.`
     With the escaping removed in a throwaway commit it printed `Tests: 2 failed, 7
     passed` and `Guard board-markdown FAILED against a clean composed project.` The
     commit was then dropped.
2. `npm --prefix .tropis test`: `Tests: 232 passed, 232 total`. The first run here failed
   two catalog tests, both fixed in `3085258` (*What the plan got wrong*).
3. Source `guards/board-file.test.js` run with `FRAMEWORK_ROOT=$PWD` from a scratch copy:
   `Tests: 1 passed, 1 total`. With the item's title changed in `feature-catalog.yaml`
   and not rebuilt, it failed with:
   ```
   docs/backlog-board/BOARD.md does not match the backlog: run npm --prefix .tropis run board and commit it. A merge or rebase conflict in it is resolved the same way.
   First difference, line 13:
     committed: - The backlog board is a Markdown file on the main branch, the same locally and on the host (`board-is-a-markdown-file-on-main`)
     built:     - The backlog board is a Markdown file on main (probe) (`board-is-a-markdown-file-on-main`)
   ```
   The catalog was restored afterwards. `BOARD.md` rebuilt from `3085258` with the source
   build is byte-identical to the committed file (`cmp` silent).
4. `git diff --stat origin/main...HEAD` at `3085258`: 27 files, 3607 insertions(+), 964 deletions(-).
   Every path is in the File Structure table (the figures after the report's own commit
   are under *Scope*).
5. GitHub rendering: `gh api -X POST markdown --input body.json` was refused with `This
   GitHub API path is not available: sessions are bound to their configured
   repositories. ... (HTTP 403)`, so I skipped it and the reviewer runs it. Expected counts
   from the catalog: 207 items (28 open, 179 closed), so 207 `<details>`. 175 items have
   criteria, so 175 `<table>`. In the Markdown itself: 207 `<details>` lines, 175 table
   headers, a blank line after every one of the 207 `</summary>`, and no three
   consecutive newlines.

### Scope

Before this report's commit, `git diff --stat origin/main...HEAD` lists 27 files. With
it, there are 28. All of them are in the File Structure table:
`scripts/board-markdown.js`, `scripts/build-backlog-board.mjs`,
`scripts/install-board-hooks.mjs`, `scripts/installed-scripts.txt`,
`scripts/installed-files.js`, `scripts/plan-overlap.mjs`, `scripts/check-conformance.sh`,
`scripts/set-up-project.sh`, three deletions, the two new guards, the eight modified
guards, both fixtures, `docs/backlog-board/BOARD.md`, `templates/README.md`,
`framework/DECISIONS.md`, `feature-catalog.yaml`, and this plan once this report is
committed. Worktree: `../tropis-board-markdown`, created by
`.tropis/scripts/isolate-for-plan.sh` from `origin/main` at `ead0f4b`.

### Judgment calls

- **`board-file` joins the guards `set-up-project.sh` copies into a project.** The plan
  calls it a project guard, and criterion 3 says *the project's checks*. Setup copies an
  explicit list of guards, which the plan did not mention.
  `guards/set-up-project.test.js` lists it too.
- **Setup does not build `BOARD.md`.** It cannot: setup runs before
  `npm --prefix .tropis ci`, and the build needs the `yaml` package. In a real project
  `npm ci` runs `prepare`, which builds both files. So *a freshly set-up project passes
  its own checks* in `guards/set-up-project.test.js` now runs the package's `prepare`
  script after linking its test tools, as `npm ci` would, and asserts `BOARD.md` exists.
- **`docs/backlog-board/BOARD.md` is in `framework-integrity`'s exemption,** because
  FW-084 names it and a set-up project has none until `npm ci`. FW-084 names the page in
  plain text, because no project ever commits it.
- **Two shipped items' `modules`:** `backlog-board-online-without-a-checkout` is now
  `modules: []` (it listed only the two deleted files), and
  `test-coverage-per-level-on-the-board` no longer lists `publish-board.mjs`. The
  installed catalog guard requires a shipped item's modules to exist.
- A value or effort reason that ends in a full stop loses it, so the line reads `Value 3:
  <reason>.` and not `<reason>..`. Text is also trimmed after whitespace is collapsed.
- `nextStep` is given `null` for both the letters and the scores when the bands object
  has no rows, which is how `publish-board.mjs` treated a missing file.
- The build prints both paths as absolute paths (the page's path already was).
- `--file-only` with `--stamp` still stamps, and the band reports print in every mode.
- The criterion-6 test in `guards/installed-files.test.js` checks `installed-scripts.txt`
  only where the file exists. That guard ships into projects, and the list does not.
- The criterion-4 test in `guards/backlog-board.test.js` uses `unit`, because it runs no git.
- No outside source was used. The code is written against this repository's own modules.

### What the plan got wrong

- **Adding a project guard that fails on a missing file breaks every place that
  sets up or updates a project without `npm ci`.** `guards/check-version.test.js` was
  not in the table and is red (above). The same holds outside the tests:
  `scripts/check-version.mjs` takes the release into a clone and links the project's
  `node_modules`, so it runs no `prepare`, and then runs the suite. A test failing there
  that the old suite lacked is reported as `not now` (`caused.length > 0`, line ~387).
  So I expect every project that checks this release to be told `not now`, because its
  clone has no `BOARD.md`. This is inferred from the code and was not run against a real
  project.
- The plan did not say that `set-up-project.sh` copies project guards from an explicit list.
- The plan did not foresee that FW-084 would need `framework-integrity` to exempt `BOARD.md`.
- Two shipped catalog items named the deleted files in `modules`, and the installed
  catalog guard fails on that. The plan's verification of what names the workflow and
  the script covered guards and scripts, not the catalog.
- Task 6's grep check expected lines in `guards/coverage.test.js`'s tests of
  `coverage-reports.mjs`. There are none. The remaining lines are in
  `scripts/coverage-reports.mjs`, in the generated `docs/backlog-board/BOARD.md` (the
  catalog's text of closed items), and in the criterion-6 tests that assert the names are
  gone.
- The source build cannot run from `git archive HEAD` for this repository, because
  `.tropis/` and `feature-catalog.yaml` are export-ignored. I built from
  `git checkout-index` of `HEAD` into a scratch folder, as the self-check's full copy does.

### Outstanding

- **Decision for the specifying session: how a project gets `BOARD.md` before the
  `board-file` guard first runs**, on update as well as on setup. Options I see:
  - `check-version.mjs` and `take-version.mjs` build it in the clone after the take, or run
    `prepare`.
  - the guard tolerates a missing file in a project that has never committed one.
  - `/update`'s steps commit it before the checks run.

  Each touches files outside this plan's table. Until then `guards/check-version.test.js`
  is red on this branch: 4 tests, each `failed` 2 → 1 after `1f65181`.
- Check 5 (rendering through GitHub's API) is for the reviewer.
- The status of `board-is-a-markdown-file-on-main` is left to the reviewer, as the plan says.

### Follow-up after hand-back

The specifying session decided to keep `board-file` strict: a missing file fails. The
tools that stand in for an update's `npm --prefix .tropis ci` must build `BOARD.md` as its
`prepare` does. Done in `b9af663`, with four rows added to the File Structure table:

- `scripts/check-version.mjs`, `runSuite`: after the dependencies are linked or installed,
  it runs `node .tropis/scripts/build-backlog-board.mjs --file-only` in the clone, under
  the framework's step limit, and does not treat a failure as fatal.
  **Beyond the instruction:** once the suite has run, it restores `BOARD.md` from the
  project's commit, or removes it when the project had none. `runSuite` also runs for the
  baseline on the version the project holds, and the untracked file then made
  `check-version` refuse with `running the project's checks on the version it holds left
  changes in the scratch copy: ?? docs/backlog-board/BOARD.md`. That broke 16 of its 17
  tests until the clone was put back.
- `scripts/take-version.mjs`: `Next:` always lists `npm --prefix .tropis run board` before
  `npm --prefix .tropis test`. `guards/take-version.test.js`, *takes a version* (an
  update with no install), asserts the two lines in that order.
- `guards/check-version.test.js`: a new test, tagged
  `covers integration: board-is-a-markdown-file-on-main#3`. Its earlier release's
  `set-up-project.sh` does not install `board-file`, and the release under check
  restores it. The project has no `BOARD.md`. The test expects `is safe`, `0 failed`, and
  the project left unchanged. With the build line removed, the test fails with
  `Received string: "check-version: … holds v0.2.0; taking v0.2.1 is not now."`. With the
  build line, all 17 tests pass. The four cases that were failing pass without any change.

Run after `b9af663` (node v22.23.5, npm 10.9.9, Jest 30.5.2, on Linux x86_64):

```
$ bash scripts/check-blueprint.sh
  ok          clean baseline
Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.
$ npm --prefix .tropis test
Tests:       232 passed, 232 total
```

Check 5 is left to the specifying session. `commands/update.md` is unchanged: it says to
follow the take's `Next:` list, which now carries the board step.

## Review record

Reviewed by the specifying session, which also merges (parent review).

### Checks re-run

All on Linux x86_64, node v22.23.5, git 2.43.0, Jest 30.5.2.

- `bash scripts/check-blueprint.sh` on `aa47eb8`, before the rebase: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.` Run again on the rebased branch before merging; its result is quoted in the merge commit's pull request.
- The new guard re-broken: a throwaway commit changing the first heading of `fixtures/base/docs/backlog-board/BOARD.md`, then `bash scripts/check-blueprint.sh --guard board-file` printed `Tests: 1 failed, 1 total` and `Guard board-file FAILED against a clean composed project.`; with the commit dropped, `Guard board-file passed against a clean composed project.`
- Check 5, which the executor could not run (the session refuses GitHub's `markdown` endpoint): the branch's `docs/backlog-board/BOARD.md` rendered through the repository-scoped contents API (`gh api -H "Accept: application/vnd.github.html+json" repos/<owner>/<repo>/contents/docs/backlog-board/BOARD.md?ref=<branch>`, gh 2.89.0) gave 207 `<details>` and 175 `<table>`, the counts the file holds; summaries render as `<summary><b>…</b>`, so the Markdown inside each item is rendered, not shown as text.
- `npm --prefix .tropis test` on the rebased branch: `Tests: 235 passed, 235 total`.
- Scope: `git diff --name-only origin/main...HEAD` lists 33 files, every one in the File Structure table except `docs/backlog-board/bands.yaml`, a bookkeeping file every plan touches, edited only to remove this item's band when it shipped.

### Found

Public exposure: the diff was read for people's names, other projects, home paths, hostnames and email addresses; nothing. `BOARD.md` repeats the backlog's own text, already public.

- The plan missed that the new guard fails wherever a project's checks run before an install has built the file: `check-version.mjs` checks a release in a clone whose install runs no `prepare` (the executor's stop). Decided by the specifying session, not by the executor: the guard stays strict, and `check-version.mjs` and `take-version.mjs` build the file as the update's install would. Sent back to the executor as a second round with its own handover section, not fixed in review.
- Rebase onto `coverage-report-comes-from-the-test-tool` (merged first, as `Merges after` required), resolved in review: `scripts/publish-board.mjs`, `templates/github/tropis-board.yml` and `guards/publish-board.test.js`, which that plan had edited, stay deleted; `guards/coverage.test.js` keeps that plan's version less its test of `tropis-board.yml`; `templates/README.md` keeps that plan's line-coverage sentences after this plan's board paragraph; `feature-catalog.yaml`'s `test-coverage-per-level-on-the-board` modules keep `scripts/coverage.js` alone. That plan took FW-084, so this decision is FW-085, renumbered in `framework/DECISIONS.md`, `scripts/board-markdown.js` and `guards/board-file.test.js`; the handover above still says FW-084, as written before the rebase. FW-082 now records both amendments. These resolutions are mechanical: each keeps both plans' intent, and the self-check re-ran on the result.
- `coverage-report-comes-from-the-test-tool`'s criterion 4 comment named the deleted board-workflow test; it now names `guards/installed-files.test.js`, which still holds the criterion (no board workflow ships).

### Outstanding disposition

- The branch `tropis/board` and this repository's installed `.github/workflows/tropis-board.yml` stay until the next release is installed here; the workflow keeps publishing until then. Developer: after installing the release, delete the branch `tropis/board` on GitHub. Not a backlog item: it is the release's own clean-up, said in FW-085's Consequences.
- This repository's `docs/backlog-board/BOARD.md` is not checked here until a release with `board-file` is installed (the installed release has no such guard), so backlog edits before then leave it stale. Dropped as a backlog item: the release install brings the hook and the guard, and the first commit after it rebuilds the file.
- The band of the shipped `coverage-report-comes-from-the-test-tool` is still in `bands.yaml`; left to that item's session or the next `/refresh-board`, which reports it.

### Learnings routed

- A plan that adds a project guard over a generated file must say what runs the project's checks before an install has built it (`check-version.mjs`, setup). Not routed to a rule: the planning rule's *something else writes or reads a shape you are changing* already covers it, and this plan missed the reader; recorded here.
- No durable change otherwise: the design is in FW-085.

### Merged because

Every criterion has a tagged test, the self-check and the installed checks pass on the rebased branch, the new guard goes red on a stale file, and GitHub renders the file as an expandable list.
