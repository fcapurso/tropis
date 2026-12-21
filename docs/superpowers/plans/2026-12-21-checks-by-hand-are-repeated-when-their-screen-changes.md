# A check by hand goes stale when its screen changes, and the release repeats it — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer except the look check in
> Task 6, which the dispatching session puts to the developer after you hand over.

**Goal:** a passed check by hand that names the screens it looked at stops counting as
coverage once a file behind one of those screens changes after the newest passed check
of that screen; the board and the testing page count it so, and the testing page shows
it as stale with the files that changed; `/release` lists the stale checks, puts their
steps into the check on staging, whose pass makes them current again, and names those
whose steps ask for more than a look as ones to turn into end-to-end tests; and the test
strategy template says all of this is the default and where a project tunes it.

**Backlog item:** `checks-by-hand-are-repeated-when-their-screen-changes`, sprint
2026-12-21 ("Testing you can see"), after `item-ships-only-with-every-criterion-covered`
(FW-136, PR 652), whose ship check and pages this builds on.

**One plan:** what becomes true is one sentence — a check by hand covers its criterion
only while its screen is unchanged, and the release repeats it when it is not. The
screen's sources, the stale reading, the pages and the release step are how that is
stated and seen; none stands alone.

**Pilot: dispatched.** This item is the dispatch half of the sprint's spike
`author-builds-fresh-reviewer-checks-pilot`: the specifying session wrote this plan, a
separate executor subagent builds it, and the specifying session reviews.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the item to `shipped` and merges.

**What the specifying session verified on 2026-12-21, against `origin/main` at `ca3fe42`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- The coverage file (`scripts/test-coverage.mjs`, template `templates/test-coverage.yaml`)
  lists screens as `{ id, journeys: [{ journey, automated|manual|planned }] }` and source
  paths as `{ path, <mark> }`. Nothing links a screen to its source files today, and
  `findingParts` ignores keys it does not know, so a new optional key on a screen entry
  breaks no existing file. `pathPattern(pattern)` is exported and is the one pattern
  syntax the file uses.
- A verification entry (`templates/verification/README.md`) is a `### <date> — <subject>
  (<kinds>)` heading with `- **Change:**`, `- **Pre-conditions:**`, a steps table
  `| # | Step | Expected |`, `- **Result:**`, `- **Notes:**`, `- **Closes:**`, and later
  `#### Round N` blocks with their own Result lines. Nothing names a screen.
- `manualCovers(logText, catalog)` in `scripts/coverage.js` splits the joined text of
  every entry at `### ` headings (outside fences), takes each entry's last `- **Result:**`
  line, and counts its `Closes` criteria when that reads `pass`. Callers:
  `scripts/build-backlog-board.mjs` (line ~169) and `scripts/build-testing-page.mjs`
  (line ~61) on `verificationText(root)`, and `scripts/criteria-covered.mjs` and
  `scripts/criteria-history.mjs` on history.
- `scripts/verification.js` exports `VERIFICATION_DIR`, `LEGACY_LOG`, `splitLog`,
  `verificationText`. Entries are one file each under `docs/verification/` (FW-122); a
  project an update has not yet moved may still hold `docs/verification-log.md`.
- The testing page's *Checks by hand* section (`checks()` in the builder, `DATA.checks`
  in `templates/testing-page.html`, line ~248) shows the 15 newest entries' date,
  subject and last result.
- `guards/board-hooks.test.js` (`fill`, line ~89) and `guards/backlog-board.test.js`
  (line ~77) copy a fixed list of scripts into a scratch `.tropis/scripts/` to run the
  board's builder; a new import of the board's must be added to both lists, or the
  builder fails there.
- `commands/release.md` Stage 6 drafts the check on staging through `/manual-check`;
  where `pipeline/staging/` is empty there is no Stage 6. `commands/manual-check.md` says
  a step asks only how a screen looks or reads, and that a step needing "another
  account, a log, developer tools, an email, a timer" is an end-to-end test instead.
- `templates/test-strategy.md` `## Principles` ends with the item-ships line FW-136 added.
- Tropis's own `docs/playbooks/test-coverage.yaml` has `screens: []`, so nothing in this
  repository goes stale; the testing page and board here are unchanged by it.
- `node .tropis/scripts/dispatch.mjs --models`: Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku
  5.5. The developer's standing choice for sprint work is Opus, never Fable unless named.

## Delivers

- `checks-by-hand-are-repeated-when-their-screen-changes`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-checks-stale -b plan/checks-by-hand-are-repeated-when-their-screen-changes origin/main` |

The worktree already exists: the specifying session created it and committed this plan
there. Work in it; do not create another.

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.tropis/` (beyond the
  `node_modules` link Task 0 makes, never committed), `.github/`, `CLAUDE.md` or
  `AGENTS.md` of this repository.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Test files on
  the main branch only gain cases or lines in a fixture list (rows marked **adapts**).
- **Every commit has a body** saying what becomes true; commit with `--no-verify`: the
  installed board hook would otherwise stage a file this plan does not list.
- **This repository is public.** No home paths, hostnames, personal or computer names;
  fixtures use invented screens and `example.com`.
- **Write the code yourself, from this repository's own names;** no outside source.
- **Git runs through `spawnSync` with an argument list,** never a shell string.
- **The new shipped script starts `// Shared machinery: no part of this file is
  project-owned.`** and is listed in `scripts/installed-scripts.txt`.
- **Answer rather than throw.** The board's commit hook builds the board: a git failure
  inside the new module must give `{ state: 'unknown', why }`, never an exception.

## Behaviour

### A screen's sources (criterion 1)

A screen entry in the coverage file may carry `sources`: a list of path patterns, in the
paths entries' syntax, naming the tracked files behind the screen.

```yaml
screens:
  - id: settings
    sources:
      - src/settings/
      - src/shared/form.ts
    journeys:
      - journey: read the help panel
        manual: how it reads is judged by hand, through /manual-check
```

`findingParts` in `scripts/test-coverage.mjs` checks it, after the journeys:

- not a list, or a list with an item that is not a non-empty string:
  `docs/playbooks/test-coverage.yaml: screen <id>: sources must be a list of path patterns`
- where the tracked files were read (`found.paths` not null), a pattern matching none of
  them: `docs/playbooks/test-coverage.yaml: screen <id>: sources pattern <p> matches no
  tracked file`

Absent `sources` is not a finding. The template's comment explains the key in one
short paragraph (what it is for: telling when a check by hand of that screen goes
stale) and its example screen gains a `sources` list.

### The screens a check looked at (criterion 1)

A verification entry, and each of its rounds, may carry a line

```
- **Screens:** `settings`, `billing`
```

after its *Pre-conditions* line: the ids, in backticks, of the coverage file's screens
the steps look at. `templates/verification/README.md`'s entry template gains the line
(`- **Screens:** \`<screen id>\`, … · or none`), and `commands/manual-check.md` §3 says
to fill it from `docs/playbooks/test-coverage.yaml`'s screen ids when the project keeps
that file, and to write `none` otherwise.

### Stale (criterion 1)

`scripts/stale-checks.mjs` exports `staleChecks(root, { all = false } = {})`:

1. `root` must be a git checkout's top level with a commit at `HEAD`, else
   `{ state: 'unknown', why: 'the project is not a git checkout' }`.
   No coverage file: `{ state: 'known', checks: [], unknown: [], why: 'no docs/playbooks/test-coverage.yaml' }`.
   A coverage file that does not parse: `{ state: 'unknown', why: 'docs/playbooks/test-coverage.yaml does not parse' }`.
2. The screens with sources: each screen entry with a non-empty `sources` list, its
   regexps from `pathPattern`.
3. The checks: every `*.md` under `docs/verification/` but `README.md`, each split with
   `splitLog` into entries. An entry counts when its last `- **Result:**` line, rounds
   included, starts with `pass`, and it names at least one screen: the ids in backticks
   on its `- **Screens:**` lines, every round's lines together. The old single log
   (`LEGACY_LOG`) is not read: its entries cannot be dated by file, so they never go
   stale.
4. Each counted entry's *checked at*: the commit that last changed its file
   (`git log -1 --format=%H -- <file>`). A file that is untracked or differs from `HEAD`
   (`git status --porcelain -- <file>` prints anything) was checked now and is current.
5. Each counted entry's *changed*: the files `git diff --name-only <checked at> HEAD`
   names that match a source of a screen it names (one diff per entry; filter in JS).
6. A screen is **current** when at least one counted entry naming it has no changed
   file of that screen. An entry is **stale** when it names a screen that has sources
   and is not current. An entry naming a screen the coverage file does not list with
   sources goes to `unknown` (`{ file, screen }`), and that screen alone does not make
   it stale.
7. Each stale entry also gets `asksMore`: the steps (body rows of its tables, first
   cell a number, all rounds) whose step or expected cell names something beyond how a
   screen looks and reads, in `/manual-check`'s own words: another account, signing in
   as someone (`signed in as`, `sign in as`, `log in as`), a log (`log` or `logs` as a
   word, not `log in`), developer tools (`developer tools`, `devtools`, `console`), an
   email (`email`, `e-mail`), a timer (`timer`, `wait for`, `wait until`). Case
   insensitive, whole words. Each as `{ n, step }`.

Result `{ state: 'known', checks, unknown }`, `checks` the stale entries sorted by file
then heading, each `{ file, heading, screens, since, changed, asksMore }`
(`since` the short hash of *checked at*, `changed` sorted and de-duplicated). With
`all: true`, `checks` holds every counted entry, each with `stale: true|false`, the
current ones with `changed: []`.

`manualCovers(logText, catalog, skip = new Set())` in `scripts/coverage.js` gains a
third parameter: entries whose `### ` heading line (exactly as in the text) is in `skip`
do not count. Callers that pass nothing behave as today.

The board's builder and the testing page's builder call `staleChecks(root)` and pass
the stale entries' headings as `skip`; on `unknown` they skip nothing. The testing
page's `checks()` gives each entry it shows `stale: { since, changed }` when it is one
of the stale ones (matched by file and heading), and the template shows, in the
*Result* cell after the result, `stale: <changed files, at most 3, then "and n more">
changed since <since>` in the gap colour; the section's line under its heading says a
passed check whose screen changed since is stale and no longer counts. When the reading
is `unknown`, the section says `Cannot tell which checks are stale: <why>.`

`scripts/criteria-covered.mjs` and `scripts/criteria-history.mjs` are not changed (see
*Judgment left to the executor: none*; the criterion names the board and the testing
page).

### The command line, for /release (criteria 2 and 3)

```
usage: stale-checks.mjs [--all]
```

Run from the project root (`.tropis/scripts/` resolves the root from its own folder as
the other scripts do). Prints, exit 0:

- `unknown`: `Cannot tell which checks by hand are stale: <why>.`
- no coverage file: `No docs/playbooks/test-coverage.yaml: no check by hand can go stale.`
- nothing stale: `No check by hand has gone stale.`
- each stale check: `stale: <file> — <subject> — screens <ids, comma separated> —
  changed since <since>: <changed, comma separated>`; then for each of its `asksMore`
  steps an indented line `  step <n> asks more than how a screen looks ("<step>"): turn
  it into an end-to-end test`.
- each unknown: `unknown screen: <file> names <screen>, which docs/playbooks/test-coverage.yaml does not list with sources`.
- with `--all`: every counted check, `stale:` or `current:` first, the current ones with
  no `changed since` part.

Any other argument: the usage on stderr, exit 2.

### The release (criteria 2 and 3)

`commands/release.md`, Stage 6, before drafting: run `node
.tropis/scripts/stale-checks.mjs` (with `--all` where the project's test strategy page
says every screen is re-checked at each release) and report what it prints. Each stale
check's steps are copied into the check on staging after the *By hand* list, under a
line naming the entry they come from; the staging entry's `Screens` line names every
screen they named, so its pass makes them current again. Each step the script names as
asking more is reported to the developer as one to turn into an end-to-end test,
offered as a backlog idea (`/idea`), and kept in the check only as far as it asks how
the screen looks. A project whose test strategy page says screenshots are compared in
its end-to-end stage instead: the stale checks are listed and not added. Where the
project has no staging (Stage 1's empty `pipeline/staging/` branch), the stale checks
are listed in the report before Stage 7 and stay stale: say so. Stage 6's own heading
and its `pass`/`fail` handling are unchanged.

### The strategy line (criterion 4)

`templates/test-strategy.md`, a last bullet under `## Principles`:

> - **A check by hand goes stale when its screen changes, and the release repeats it.**
>   A passed check names the screens it looked at; once a file behind one of them (the
>   screen's `sources` in `docs/playbooks/test-coverage.yaml`) changes, the check no
>   longer covers its criterion, and `/release` puts its steps into the check on
>   staging. <Say here if this project tunes that: every screen re-checked at each
>   release, or screenshots compared in the end-to-end stage instead of by hand.
>   `/release` reads this line.>

The `by hand` row's *Where its tests live* cell, `docs/verification-log.md`, becomes
`docs/verification/` (one file per entry since FW-122; the row is touched anyway).

### The words (doc closeout)

- `commands/manual-check.md` §3: the Screens line. `commands/release.md` Stage 6 as
  above. Both change what an agent is told: a fresh-agent check is owed (Task 6).
- `templates/README.md` (the operator guide): where it describes the coverage file and
  checks by hand, `sources`, the Screens line, stale, and the command.
- `framework/DECISIONS.md`: FW-137 with its `**Covers:**` line — staleness by the
  screen's sources against the newest pass rather than by date or by every change;
  current again only through a later pass naming the screen; the old single log never
  stale; the ship check left as it is.
- `RELEASES.md` `## [Unreleased]`: a "What you can now do" line, and a by-hand line
  (add `sources` to the coverage file's screens and the Screens line to new checks, or
  nothing goes stale).
- `docs/playbooks/test-coverage.yaml`: the new script and guard.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit` — `findingParts`' sources findings, `manualCovers`' skip, the asks-more
  matching, the strategy template's line, the manual-check and release commands' words,
  the testing page's data and drawing: `guards/test-coverage-check.test.js`,
  `guards/coverage.test.js`, `guards/stale-checks.test.js`,
  `guards/testing-page.test.js`.
- `integration` — `staleChecks` and the command line on throwaway repositories with
  commits (a pass, then a change to a source: stale; a change outside the sources:
  current; a later pass naming the screen: current again; an uncommitted entry: current;
  a screen without sources: unknown; a failed or pending entry: not counted; `--all`;
  not a checkout: unknown, exit 0), and the board and the testing page dropping a stale
  check's criterion from covered: `guards/stale-checks.test.js`,
  `guards/backlog-board.test.js`, `guards/testing-page.test.js`.
- `by hand` — how the stale mark reads on the testing page: through `/manual-check`.
- `end-to-end` — not owed: the candidate try installs the new script like any other.

Every new case carries `covers unit:` or `covers integration:` tags naming the criteria
it proves: criterion 1 the reading and the pages; 2 the command line's listing and a
later pass making a screen current, and the release command's words; 3 the asks-more
lines; 4 the template's line.

## Traps

- **A whole tag naming an invented item fails the catalog guard** once a release is
  installed: build tags from parts, as `guards/criteria-history.test.js` does.
- **`git diff --name-only <a> HEAD` lists renames as the new path only;** that is
  enough here, since a renamed file still matches a folder pattern.
- **The board hook runs on every commit:** `staleChecks` runs one `git log` and one
  `git status` and one `git diff` per counted entry; keep it to that.
- **`board-hooks.test.js` and `backlog-board.test.js` copy the board's scripts by
  name:** add `stale-checks.mjs` and `test-coverage.mjs` to both lists, or the board's
  build fails in their scratch projects.
- **Two entries in two files may share a heading:** match stale entries by file and
  heading on the testing page; `manualCovers`' skip is by heading only, which is
  acceptable (a duplicate heading of a stale check also stops counting) and is stated in
  its comment.
- **The self-check's `framework-integrity`** fails on a backticked path under `docs/`,
  `scripts/` or `.claude/` that does not exist: in `framework/DECISIONS.md` name a
  project's own coverage file in plain text.
- **`scripts/check-conformance.sh` and `fixtures/defects/`** plant defects in shipped
  files; grep both for `test-coverage.mjs` and `manualCovers` before changing their
  signatures, and keep each planted defect caught.

## File Structure

| File | Change |
|---|---|
| `scripts/stale-checks.mjs` | new: `staleChecks` and its command line |
| `scripts/installed-scripts.txt` | `stale-checks.mjs` |
| `scripts/test-coverage.mjs` | `sources` findings |
| `scripts/coverage.js` | `manualCovers`' `skip` |
| `scripts/build-backlog-board.mjs` | skips stale checks |
| `scripts/build-testing-page.mjs` | skips stale checks; `stale` per shown check; the unknown line |
| `templates/testing-page.html` | the stale mark and the section's line |
| `templates/test-coverage.yaml` | `sources` explained and in the example |
| `templates/verification/README.md` | the Screens line in the entry template |
| `templates/test-strategy.md` | the principle; the by-hand row's folder |
| `templates/README.md` | the operator guide's lines |
| `commands/manual-check.md` | the Screens line |
| `commands/release.md` | Stage 6's stale checks |
| `guards/stale-checks.test.js` | new |
| `guards/test-coverage-check.test.js` | **adapts** — cases for the `sources` findings; no existing expectation moves |
| `guards/coverage.test.js` | **adapts** — a case for `manualCovers`' skip; no existing expectation moves |
| `guards/backlog-board.test.js` | **adapts** — two scripts added to the copied list, and a case for a stale check not counting; no existing expectation moves |
| `guards/board-hooks.test.js` | **adapts** — two scripts added to the copied list; no expectation moves |
| `guards/testing-page.test.js` | **adapts** — cases for the stale check not counting, its mark and the unknown line; no existing expectation moves |
| `framework/DECISIONS.md` | FW-137 |
| `RELEASES.md` | lines under `## [Unreleased]` |
| `docs/playbooks/test-coverage.yaml` | the new script and guard |
| `feature-catalog.yaml` | the claim; at ship, `shipped` with `modules` |
| `docs/backlog-board/bands.yaml` | `seen.status`; the band deleted at ship |
| `docs/verification/2026-12-21-stale-check-on-the-testing-page.md` | the look check, through `/manual-check` |
| `docs/superpowers/plans/2026-12-21-checks-by-hand-are-repeated-when-their-screen-changes.md` | this plan, handover report, review record |

If a test file this table does not list needs a change, stop and say why in the handover
rather than editing it.

Doc closeout, decided here: the decision record (real alternatives: stale by date, by
any change, or by the screen's sources; current again by a new round on the old entry or
by any later pass of the screen; repeat at release or block a merge), the operator
guide, `/manual-check`, `/release`, the templates, the release note. Two commands change
what an agent is told, so a fresh-agent check is owed (Task 6). No rule or framework
document changes.

## Tasks

### Task 0 — Setup

In the worktree: if `.tropis/node_modules` is absent, `ln -s
/home/user/tropis/.tropis/node_modules .tropis/node_modules` (never committed);
`git status --porcelain` (expected: nothing); record `git --version`, `node --version`,
`uname -sm`.

### Task 1 — Sources, test first

Cases in `guards/test-coverage-check.test.js` for the two findings and for a good
`sources` list and an absent one passing. Then `findingParts`. Commit.

### Task 2 — Stale, test first

`guards/stale-checks.test.js`: the integration cases in *Test levels* on throwaway
repositories (a `docs/playbooks/test-coverage.yaml` with one screen with sources, one
without; entries committed, then source files changed in later commits), asserting
`staleChecks`' whole result with `toEqual`; the asks-more cases (each word list item
matches; `log in` and `blog` do not); the command line's exact output for nothing
stale, one stale with an asks-more step, an unknown screen, `--all`, no coverage file,
not a checkout, and a bad argument (exit 2). Then the script and the installed list.
Commit.

### Task 3 — Not counted, test first

`manualCovers`' skip case. The board case: a scratch project whose shipped item's
criterion is covered only by a passed check of a screen whose source then changes — the
board's data no longer counts it covered; with no change, it does. The same on the
testing page, plus its stale mark text and the unknown line. Then `coverage.js`, both
builders, the page template, and the two copied lists. Commit.

### Task 4 — The commands and templates

Cases in `guards/stale-checks.test.js` reading the source files: the strategy template's
Principles hold the bullet (criterion 4); `commands/release.md` Stage 6 names
`stale-checks.mjs`, `--all` and turning a step into an end-to-end test (criteria 2 and
3); `commands/manual-check.md` and `templates/verification/README.md` hold the Screens
line. Then the files in *The words* and the templates. Commit.

### Task 5 — Checks and handover

`bash scripts/check-blueprint.sh` (in the background; about 8 minutes; commit first) and
`npm --prefix .tropis test`, both green. Each new case seen failing with its code undone
alone (a throwaway commit, `--guard <name>`, reset), and listed in the handover. Build
the testing page in a scratch project composed with `scripts/set-up-project.sh` from
this branch, with one stale check (a screen with sources, a passed entry naming it, a
later change to a source), and save a screenshot of its *Checks by hand* section and
of the item showing the criterion now a gap, at deviceScaleFactor 2, to
`/mnt/project-files/sprint-2026-12-21/work/` (Chromium through Playwright). Write the
look check with `/manual-check`'s template as `docs/verification/2026-12-21-stale-check-on-the-testing-page.md`,
`Result: pending`, its Closes line quoting criterion 1. Do not run the fresh-agent check
yourself: the dispatching session runs it. Then `## Handover report` here: task
completion, verification results with the commands and their last lines, scope
(`git diff --stat origin/main...HEAD`), judgment calls, what the plan got wrong, and
outstanding. Push the branch (`git push -u origin plan/checks-by-hand-are-repeated-when-their-screen-changes`).
