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

## Handover report

Executed by a dispatched subagent (Claude Code, Opus 5.5) in a Claude Code cloud
container: git 2.43.0, node v22.23.5, Linux x86_64.

### Task completion

- **Task 0** — done. The worktree `../tropis-checks-stale` already existed with
  `.tropis/node_modules` linked; `git status --porcelain` printed only that link.
- **Task 1** — done (`aebb6b7`). `findingParts` checks `sources` after the journeys: a
  shape finding for a value that is not a list of non-empty strings, and a comparison
  finding for a pattern that matches no tracked file where the tracked files were read.
  A screen with no journeys now still has its sources checked (its finding is unchanged).
- **Task 2** — done (`ebeada8`). `scripts/stale-checks.mjs`, listed in
  `scripts/installed-scripts.txt`; `guards/stale-checks.test.js`.
- **Task 3** — done (`4008a1a`). `manualCovers`' `skip`; both builders; the page
  template; `stale-checks.mjs` and `test-coverage.mjs` added to both copied lists.
- **Task 4** — done (`642ec39`, fixed in `408d62e`). The words in *The words*, the
  templates, FW-137, the release note, Tropis's own coverage file.
- **Task 5** — done: the checks below, the red runs, the screenshots, the pending look
  check (`468c740`), this report. The fresh-agent check of `/manual-check` and
  `/release` was **not run**, as instructed: the dispatching session runs it.

### Verification results

- `bash scripts/check-blueprint.sh` on `408d62e` (the commit before this report), run
  in the background: last line `Self-check passed: every guard caught its defect, the
  clean baseline passed, and the framework repository's own guards passed.`, exit 0.
  The first full run, on `642ec39`, failed three ways, each fixed in `408d62e`: the
  commands named `docs/playbooks/test-coverage.yaml` in backticks, which
  `framework-integrity` refuses in a composed project that has no such file (and
  `check-version`'s clean-baseline cases failed with it); FW-137's Covers line had 10
  topics and 164 characters (`decision-titles`: 3 to 8, at most 160); and the testing
  page fixture's `src/home/` paths read as home paths to `private-material`. After the
  fix: `--guard framework-integrity` "passed against a clean composed project",
  `--guard decision-titles` "passed against the export of HEAD", `--guard
  private-material` "passed against the full copy of HEAD".
- `bash scripts/check-blueprint.sh --guard stale-checks` on `ebeada8`: `Tests: 15
  passed, 15 total` and `Guard stale-checks passed against a clean composed project.`
- `npm --prefix .tropis test` (the installed release's checks): `Test Suites: 18 passed,
  18 total`, `Tests: 325 passed, 325 total`, exit 0.
- **Each new case seen red with its code undone alone.** Run with Jest on the working
  tree (`node --experimental-vm-modules <jest> guards/<name>.test.js`), each mutation
  restored with `git checkout` before the next; see *Judgment calls* for why not a
  throwaway commit and `--guard`. Failing cases per mutation:
  - `scripts/test-coverage.mjs` as on main → `a screen's sources › names sources that
    are not a list of path patterns`, `› names a pattern that matches no tracked file,
    where the tracked files were read`. Every sources list refused (`ok = false`) →
    `› passes a good list and an absent one` (and the no-tracked-file case).
  - `scripts/coverage.js` as on main → `the verification log › leaves out an entry
    whose heading line is in skip, and only that one`.
  - `scripts/build-backlog-board.mjs` as on main → `the page carries each criterion's
    test levels › stops counting a passed check by hand once a file behind its screen
    changes`.
  - `scripts/build-testing-page.mjs` as on main → all three builder cases of `a check
    by hand whose screen changed since` (counts while unchanged — on the missing
    `staleUnknown` key; stops counting and marks it stale; says when it cannot tell).
  - `templates/testing-page.html` as on main → `› draws the mark after the result in
    the gap colour …` and `› says when it cannot tell which checks are stale …`.
  - `templates/test-strategy.md`, `commands/release.md`, `commands/manual-check.md`,
    `templates/verification/README.md` each as on main → the matching case of `what an
    agent is told`.
  - `scripts/stale-checks.mjs` mutated: dirty check removed → `is current while its
    file is not committed as it stands`; no screen ever current → five cases including
    `is current again once a later passed check names the screen` and `stays current
    when only a file outside its sources changes`; the asks-more regex without its
    `log in` exclusion and `e-mail` spelling → both `a step that asks more …` cases;
    unknown screens dropped → `names a screen the coverage file does not list with
    sources as unknown …` and the command line's unknown case; first result read
    instead of the last → `counts only an entry whose last result, rounds included,
    is a pass …`; bad argument accepted → `refuses any other argument with exit 2`;
    only the step cell read → `names each step of a stale check that asks more …`;
    every changed file counted regardless of sources → `stays current when only a
    file outside its sources changes`; top-level check removed → `is unknown in a
    folder inside another checkout`; no coverage file read as unknown → `is unknown
    outside a checkout, known and empty with no coverage file …` and `says when
    nothing is stale, and when there is no coverage file`; `since` dropped → `goes
    stale once a file behind its screen changes, naming the files that changed` and
    three more.
- **Screenshots** (Chromium 158.0.8127.88 through Playwright 1.63.0, deviceScaleFactor 2,
  Linux x86_64), from a scratch project composed with `scripts/set-up-project.sh` from
  an export of `642ec39`: one building item whose first criterion is closed only by a
  passed check naming the `settings` screen (sources `src/settings/`,
  `src/shared/form.ts`), then a commit changing three files behind it.
  `node .tropis/scripts/stale-checks.mjs` there printed `stale:
  docs/verification/2026-12-18-the-settings-help-panel-reads-clearly.md — The settings
  help panel reads clearly (visual) — screens settings — changed since 687c953:
  src/settings/options.ts, src/settings/page.ts, src/shared/form.ts`. Saved and read
  back: `/mnt/project-files/sprint-2026-12-21/work/stale-check-on-the-testing-page-checks.png`
  (97118 bytes) and `…/stale-check-on-the-testing-page-item.png` (64107 bytes). The
  first shows the red stale line under the green `pass`; the second the item with
  `1 gap · 2 unit` and criterion 1 marked `gap`.
- The look check: `docs/verification/2026-12-21-stale-check-on-the-testing-page.md`,
  `Result: pending`, Closes quoting criterion 1.

### Scope

`git diff --stat origin/main...HEAD` before this report: 23 files, 1061 insertions, 26
deletions — `RELEASES.md`, `commands/manual-check.md`, `commands/release.md`,
`docs/playbooks/test-coverage.yaml`,
`docs/verification/2026-12-21-stale-check-on-the-testing-page.md`,
`framework/DECISIONS.md`, `guards/backlog-board.test.js`, `guards/board-hooks.test.js`,
`guards/coverage.test.js`, `guards/stale-checks.test.js`,
`guards/test-coverage-check.test.js`, `guards/testing-page.test.js`,
`scripts/build-backlog-board.mjs`, `scripts/build-testing-page.mjs`,
`scripts/coverage.js`, `scripts/installed-scripts.txt`, `scripts/stale-checks.mjs`,
`scripts/test-coverage.mjs`, `templates/README.md`, `templates/test-coverage.yaml`,
`templates/test-strategy.md`, `templates/testing-page.html`,
`templates/verification/README.md`; this plan adds itself. Every file is in the File
Structure table. `feature-catalog.yaml` and `docs/backlog-board/bands.yaml` are not
touched: their rows are the claim and the ship, which are the reviewing session's.
Worktree used: `/home/user/tropis-checks-stale` (the `../tropis-checks-stale` of the
Repositories table); nothing written in the main checkout. Untracked and never
committed there: the `.tropis/node_modules` link, and a `node_modules` link and a
one-line `package.json` at the worktree's root used to run source guards from the
working tree.

The four **adapts** test files gain cases and list lines only; no existing expectation
moved: `guards/test-coverage-check.test.js` (a new describe), `guards/coverage.test.js`
(one case), `guards/backlog-board.test.js` (two names in the copied list, one case),
`guards/board-hooks.test.js` (two names in the copied list),
`guards/testing-page.test.js` (a new describe).

### Judgment calls

- **The command line resolves the project root from its own folder**
  (`.tropis/scripts/../..`), as the builders do, not from the working directory; its
  tests install it into a scratch project's `.tropis/scripts/` and run it from another
  directory.
- **`asksMore` is computed for every counted entry**, current ones included, and with
  `--all` the command prints the asks-more lines under current checks too: a release
  that re-checks every screen re-checks those steps as well. Without `--all` only stale
  checks are printed, as the plan says.
- **`since` is `null`** for an entry whose file is not committed as it stands (it has
  no checked-at commit); such an entry is always current, so the command line never
  prints it in a `changed since` part.
- **`changed` of a stale entry holds the changed files of every screen it names that
  has sources**, as step 5 defines it, even a screen that another entry made current.
- **One `git status`, one `git log` per file and one `git diff` per distinct
  checked-at commit**, rather than per entry: fewer calls than the Traps' bound when a
  file holds several entries.
- **The asks-more words accept plurals** (`logs`, `emails`, `timers`) and both
  `sign in as` and `signed in as`; `log in` without `as`, `logs in` and `blog` do not
  match. `log in as` matches as signing in as someone.
- **A step's cells are matched one at a time** (step, then expected), so words split
  across the two cells do not join into a match.
- **The testing page's unknown line** is carried as `staleUnknown`, the whole sentence,
  `null` when known, and drawn above the table as a note.
- **The release's no-staging branch**: the plan says to list the stale checks "in the
  report before Stage 7", but an empty slot goes from Stage 5 straight to *Step 2* and
  has no Stage 7. The listing went into Stage 5's empty-slot paragraph, before *Step 2*,
  saying the checks stay stale.
- **Red runs on the working tree, not throwaway commits with `--guard`.** Each mutation
  was made in the working tree and Jest run on it from the worktree, then restored;
  every guard involved reads files beside it, never committed content, so the working
  tree is what it reads. The full self-check and `--guard` runs above are on committed
  HEAD.
- **The operator guide** got one new paragraph, *A check by hand that goes stale*,
  after the coverage-file paragraphs, rather than edits spread through them.
- `/manual-check` §3 also tells a round to carry its own Screens line where it looks at
  other screens, since the plan says each round may carry one.

### What the plan got wrong

- *The release* says a project with no staging lists the stale checks "before Stage 7";
  that branch has no Stage 7 (see *Judgment calls*).
- *The words* and the release Behaviour name `docs/playbooks/test-coverage.yaml` for the
  commands; written in backticks, as the plan's quoted strategy line has it, it fails
  `framework-integrity` in a composed project. The Traps name the trap only for
  `framework/DECISIONS.md`. The commands now name it in plain text; the templates keep
  backticks, which the guard does not read.
- The plan's example FW-137 topics would have run past `decision-titles`' limits of
  eight topics and 160 characters; the Covers line was cut to eight.
- `scripts/take-version.mjs` adds FW-136's principle to a project's own strategy page on
  update; nothing does that for this principle, so an adopter gets it only by reading
  the release note's by-hand line. The plan did not ask for it and the file is not in
  the table; left as outstanding.

### Outstanding

- **The fresh-agent check** of `commands/manual-check.md` and `commands/release.md`,
  owed by the doc closeout: not run here (a subagent cannot start agents). The
  dispatching session runs it.
- **The look check**
  `docs/verification/2026-12-21-stale-check-on-the-testing-page.md` is `pending`, for
  the developer, with the two screenshots above.
- **The claim and the ship** in `feature-catalog.yaml` and `bands.yaml`, and the review
  record: the reviewing session's.
- **Whether an update should add the new principle** to a project's own test strategy
  page, as `take-version.mjs` does for FW-136's: a possible follow-up backlog item.

## Review record

Pilot: dispatched
First review at: d786b18
Findings at first review: 3
- The strategy template's `by hand` row still said a check runs once per change, while the new principle says it runs again at release once stale — fixed: the row says so.
- The board builder's docstring had two lines run past its width after the edit — fixed: rewrapped.
- Nothing takes the new principle into a project's own strategy page on update, as FW-136's line was — kept: the criterion names the template only, and `/release` applies the default (repeat stale checks) when a page has no such line; a project that tunes it writes its own line.
Subagent tokens: 361861

Reviewed by the specifying session, which wrote the plan, after an executor subagent
(Claude Code, Opus 5.5) built it. Claude Code cloud session: git 2.43.0, node v22.23.5,
Linux x86_64. Subagent tokens are the executor (273,619) and the fresh-agent check of
`/release` and `/manual-check` (88,242).

### Checks re-run

- Each new guard seen red with its code undone, on a throwaway commit through `--guard`:
  `manualCovers` ignoring `skip` and no screen ever current in `stale-checks.mjs` →
  coverage `Tests: 1 failed, 18 passed, 19 total`; stale-checks `5 failed, 13 passed,
  18 total`; testing-page `2 failed, 20 passed, 22 total`; backlog-board `1 failed, 59
  passed, 60 total`. Reset, then at `783e662`: coverage `19 passed`, stale-checks `18
  passed`, testing-page `22 passed`, backlog-board `60 passed`, test-strategy `10
  passed`, test-coverage-check `22 passed`, board-hooks `14 passed`.
- The full self-check and `npm --prefix .tropis test` ran green at `d786b18` (handover);
  the required check `pipeline / gate` runs the self-check again on this pull request's
  head before it merges.
- `git diff --stat origin/main...HEAD`: every file is in the File Structure table.

### Found

Public exposure: the diff was read for names, home paths, hostnames and addresses:
nothing. Fixtures use invented screens and paths; the scratch project in the look check
and the probe is invented.

The three findings above; two fixed on the branch, each mechanical and declared here,
one kept with its reason.

The fresh-agent check of `/release` and `/manual-check`: a subagent (Claude Code, Fable
5.2, the most capable included model; Linux x86_64) given only a scratch project
composed from this branch with `scripts/set-up-project.sh` — a `booking` screen with
`sources`, a passed check naming it whose step 3 signs in as a second account, then a
later commit changing `src/booking/page.js` — and asked to continue `/release` at Stage
6. It ran `node .tropis/scripts/stale-checks.mjs`, which printed `stale:
docs/verification/2026-12-10-booking-page-reads-clearly.md — Booking page reads clearly
(screen) — screens booking — changed since 4249bf4: src/booking/page.js` and `step 3
asks more than how a screen looks (…): turn it into an end-to-end test`; it wrote the
staging entry with `- **Screens:** `booking``, copied steps 1–2 under a line naming the
stale entry, left step 3 out and offered it as an `/idea`. With that entry's result set
to pass and committed, `stale-checks.mjs --all` printed both checks `current:` and `No
check by hand has gone stale.` It found what the change intended.

### Outstanding disposition

- *The look check* — `docs/verification/2026-12-21-stale-check-on-the-testing-page.md`:
  `pass`, observed by the developer on 2026-12-21.
- *The fresh-agent check* — run, above.
- *The strategy principle on update* — dropped: see the kept finding; nothing breaks
  without it.

### Learnings routed

- A command that names a project's own optional file in backticks fails
  `framework-integrity` in a composed project that lacks it (the executor's first full
  run): the AGENTS.md gotcha already says so; no new rule.
- The pilot's measures are in the lines above, for the spike's finding.

### Merged because

Every criterion has a tagged case that fails without its code, the look check passed,
the fresh-agent check found the clause, and the self-check passes on the branch.

### Tests changed

- `guards/test-coverage-check.test.js` — **adapts**: one new describe; read on its own,
  no existing case changed.
- `guards/coverage.test.js` — **adapts**: one new case; no expectation moved.
- `guards/backlog-board.test.js` — **adapts**: two scripts added to the copied list and
  one new case; no expectation moved.
- `guards/board-hooks.test.js` — **adapts**: two scripts added to the copied list; no
  expectation moved.
- `guards/testing-page.test.js` — **adapts**: one new describe; no existing case
  changed.
