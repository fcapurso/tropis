# Each verification entry is a file of its own — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a check done by hand is recorded in a file of its own under
`docs/verification/`, so two plans built at the same time never write the same lines.
`/manual-check`, `/release`, the board's by-hand level and this repository's candidate
try read and write that folder; an update moves a project's existing
`docs/verification-log.md` into it, once; and until that move, the workflow treats the
old log as a file whose rebase conflicts are resolved mechanically.

**Backlog item:** `verification-log-entries-do-not-collide` in `feature-catalog.yaml`
(type improvement, four criteria). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — each verification entry lives where no
other plan writes.

**Model tier: Medium.** The layout, names, functions and wording are decided below; the
code and tests are written against the repository's own.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check of the rule and framework changes, writes the review record, moves the
backlog item to `shipped` and merges. Stop after Task 7: no pull request, no review
record, no edit of `feature-catalog.yaml` or `docs/backlog-board/bands.yaml`, no merge.

**Merges after:** test-strategy-page-is-drafted, readied-draft-waits-for-its-run, code-stages-run-before-the-review-record

**No manual check is owed:** nothing has a screen.

**What the specifying session verified on 2026-12-16, against `origin/main` at `6c028db`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- Readers and writers of `docs/verification-log.md` in the source:
  `scripts/board-markdown.js` `boardInputs(root)` (line ~198, `logText:
  read('docs/verification-log.md') ?? ''`) and its header string (line ~32);
  `scripts/coverage.js` `manualCovers(logText, catalog)` (takes text; an entry is a `### `
  line outside fences up to the next; it counts when its last `- **Result:**` reads
  `pass`); `scripts/set-up-project.sh` (line 77, the already-present list; line 167, the
  copy from `templates/verification-log.md`; line 200, the export-ignore list);
  `scripts/pipeline.mjs` `FRAMEWORK_PATHS` (line 130); `scripts/user-docs.mjs`
  `NOT_USER_DOCS_FILE` / `NOT_USER_DOCS_UNDER` (line ~256); `scripts/plan-overlap.mjs`
  `BOOKKEEPING` (line ~38, the files every plan touches);
  `.github/scripts/try-candidate.mjs` (`LOG`, `insertEntry`, `main` line ~222 and
  `record`). No other script reads it.
- Prose naming the path: `commands/manual-check.md` (lines 7, 57, 60),
  `commands/release.md` (371, 390), `commands/feature.md` (24), `rules/catalogs.md` (28,
  46), `framework/workflow.md` (49, 715, 758, 941, and the bookkeeping list at 357),
  `framework/rule-delivery.md` (102, a past measurement), `templates/README.md` (71),
  `bootstrap.md` (43, 90, 102–104), `docs/user/getting-started.md` (72),
  `docs/user/guides/developer.md` (18), `docs/user/reference.md` (64).
  `rules/tests.md` and `docs/user/data-and-security.md`/`index.md` say "the verification
  log" as a concept with no path; leave them.
- `guards/framework-integrity.test.js` fails the self-check on a backticked
  `docs/….md` path in a rule, framework document or command that the composed project
  lacks. The composed project is `fixtures/base/` with the source laid over it.
- `scripts/take-version.mjs` `apply()` already moves files once (`move.settings`,
  `move.setup`) and reports them under `Moved:`; it runs from a Tropis checkout, whose
  root is the `tropis` constant, so it can read `templates/`.
  `guards/take-version.test.js` `PROJECT_FILES` (line 233) lists
  `docs/verification-log.md` among files a take must leave byte-identical.
- `guards/set-up-project.test.js` lists `docs/verification-log.md` among files setup
  writes (line 197) and among files kept out of an export (line 544).
  `guards/release.test.js` line ~1325 asserts `commands/release.md` contains
  `docs/verification-log.md`; its try-candidate cases (lines ~1090–1280) build a repo with
  the log.
- `fixtures/base/docs/verification-log.md` is a 3-line head with no entries.
- `RELEASES.md`'s `## [Unreleased]` reads `_Nothing yet._`. The highest decision in
  `framework/DECISIONS.md` is FW-119.
- This repository's own `docs/verification-log.md` (918 lines) is read by the installed
  0.15.0 board and guards; it must stay where it is until a release carrying this change
  is installed here, when the update moves it.

**Decided by the specifying session:**

1. **One file per entry, in `docs/verification/`.** An append-only log was rejected: two
   branches appending at the end of one file still conflict in git. The file is
   `docs/verification/<YYYY-MM-DD>-<slug>.md`: the entry's date, and a slug of its
   subject (the heading text after `— `, without a trailing ` (<kinds>)`), lower case,
   each run of characters other than `a-z0-9` made one `-`, trimmed of `-`, cut to 60
   characters and trimmed again; empty becomes `entry`; a heading with no leading date
   uses `undated`. A name already taken gets `-2`, `-3`, … before `.md`. The file holds
   the entry exactly as the log did — its `### ` heading, fields, steps and every
   `#### Round N` — so later rounds are added to the same file, by the plan that owns it.
2. **`docs/verification/README.md` holds what the log's head held**: the intro and the
   entry template, from the new `templates/verification/README.md` (the old template's
   text, with "Newest first." and the `## Entries` heading replaced by one paragraph
   saying where entries go and how they are named, per decision 1). It is never an entry;
   every reader skips it.
3. **One shipped module does the reading and naming:** `scripts/verification.js`, listed
   in `scripts/installed-scripts.txt`, Node built-ins only:
   - `VERIFICATION_DIR = 'docs/verification'`, `LEGACY_LOG = 'docs/verification-log.md'`;
   - `entryFileName(heading, taken)` → the name per decision 1 (`taken`: a `Set` of names
     already used; the function does not add to it);
   - `splitLog(logText)` → `[{ heading, text }]`, each `### ` entry outside fenced
     blocks, after the `## Entries` heading when there is one, in the log's order, each
     `text` ending in exactly one newline;
   - `verificationText(root)` → the text `manualCovers` reads: the legacy log when present,
     then every `*.md` in the folder except `README.md`, by name descending, joined by a
     blank line; `''` when neither exists.
   `boardInputs` uses `verificationText(root)`; the board header names
   `docs/verification/` in place of `docs/verification-log.md`.
4. **An update moves an existing log once, in `take-version.mjs`.** When the project has
   `docs/verification-log.md`, `apply()` writes each entry of `splitLog` to its file
   (never overwriting: an existing name counts as taken), writes `README.md` from the
   checkout's `templates/verification/README.md` unless one exists, deletes the log, and
   reports under `Moved:` `docs/verification-log.md → docs/verification/ (<n> entries; its
   head is now docs/verification/README.md)`. With no log it does nothing, so a second
   take moves nothing. The move happens before the rule generation and the record, like
   the settings move.
5. **New projects get the folder.** `set-up-project.sh` copies
   `templates/verification/README.md` to `docs/verification/README.md`, refuses (as today)
   when `docs/verification` or `docs/verification-log.md` is present, and export-ignores
   `docs/verification/`. `templates/verification-log.md` is deleted.
6. **Until a project's log is moved, its conflicts are mechanical.** `BOOKKEEPING` in
   `plan-overlap.mjs` gains `docs/verification-log.md`, and the workflow's list of files
   every plan touches (*Plans that touch the same files*) adds "a verification log an
   update has not yet moved into `docs/verification/`, keeping both sides' entries".
   `FRAMEWORK_PATHS` gains `docs/verification/` and keeps the log; `user-docs.mjs` treats
   `docs/verification/` like `docs/superpowers/`.
7. **The commands write the folder.** `/manual-check` looks for an existing entry with
   `grep -l "plan/<branch>" docs/verification/*.md docs/verification-log.md 2>/dev/null ||
   echo NEW`; NEW writes a new file named per decision 1 from the template in
   `docs/verification/README.md`; found writes the next round into that file (a found
   entry still in a not-yet-moved log gets its round there). `/release` writes its
   failed-run entry as a file, and *Resume at staging* takes, among the files (and a
   not-yet-moved log) whose *Change* line names `staging deploy at` or `release candidate
   at`, the newest by the date in the file name, and on a tie the one git added last
   (`git log -1 --format=%ct -- <file>`).
8. **This repository's candidate try writes a file when the folder exists.**
   `.github/scripts/try-candidate.mjs` writes its entry to
   `docs/verification/<date>-release-candidate-<tag>.md` (the tag's characters other than
   `a-z0-9` each made `-`) when `docs/verification/` exists in the root, and inserts it into
   the log as today otherwise; `main` and `record` both, and the printed line names the
   path written. It does not import `scripts/verification.js` (its test copies it alone).
9. **One decision record**, the next free FW number (FW-120 unless taken), for decisions
   1, 4 and 6.

## Delivers

`verification-log-entries-do-not-collide`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-vlog -b plan/verification-log-entries-do-not-collide origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/`, `.tropis/`,
  `.github/workflows/`, `CLAUDE.md` or `AGENTS.md`, and **not this repository's own
  `docs/verification-log.md`** (it moves when a release is installed).
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Every existing
  test file this plan edits is marked below; keep to the mark.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the backlog item sets them)

1. Each verification entry goes where two plans never write the same lines, one file per
   entry under a folder or an append-only log; the item decides which.
2. The manual-check and release commands and the board's by-hand level read the new form.
3. Until then, the workflow lists the verification log among the files whose rebase
   conflicts are resolved mechanically, keeping both sides' entries.
4. An update moves an existing log once.

Criterion 1: decisions 1–3, `guards/verification.test.js`. Criterion 2: decisions 3 and
7, the board cases. Criterion 3: decision 6. Criterion 4: decision 4, the take-version
case. Tag new tests with `// covers unit: verification-log-entries-do-not-collide#<n>`.

## The change

### `scripts/verification.js` (new)
As decision 3. Module docstring: what it is for, in two sentences.

### `scripts/installed-scripts.txt`
Append `verification.js`.

### `scripts/board-markdown.js`
`boardInputs` returns `logText: verificationText(root)`; the header names
`docs/verification/`; the docstring says "the verification entries".

### `scripts/take-version.mjs`
Decision 4. Add one paragraph to the module docstring.

### `scripts/set-up-project.sh`, `templates/verification/README.md` (new), `templates/verification-log.md` (deleted)
Decisions 2 and 5.

### `scripts/plan-overlap.mjs`, `scripts/pipeline.mjs`, `scripts/user-docs.mjs`
Decision 6.

### `.github/scripts/try-candidate.mjs`
Decision 8. Its header comment says which form it writes.

### `fixtures/base/docs/verification-log.md` → `fixtures/base/docs/verification/README.md`
`git mv`, then make it the new template's shape with the fixture's one-line intro kept.
Rebuild the fixtures' committed boards whose header changes
(`fixtures/base/docs/backlog-board/BOARD.md`, and
`fixtures/defects/stale-board/docs/backlog-board/BOARD.md` only as far as its header
line: that defect must stay stale in its body).

### Words
`commands/manual-check.md`, `commands/release.md`, `commands/feature.md`,
`rules/catalogs.md`, `framework/workflow.md`, `framework/rule-delivery.md` (the
measurement is named in plain text: "this repository's verification entry of
2026-10-15"), `templates/README.md`, `bootstrap.md`, `docs/user/getting-started.md`,
`docs/user/guides/developer.md`, `docs/user/reference.md`: every
`docs/verification-log.md` becomes `docs/verification/` (or a file there), worded per
decisions 1, 2, 6 and 7. `framework/workflow.md` also gets decision 6's list. No
backticked path to a file a composed project lacks.

### `framework/DECISIONS.md`
FW-120 (or next free): *A verification entry is a file of its own*. Context: the
newest-first log made every pair of plans insert at the same line (one project: eight
pull requests in a day, every second rebase conflicting there). Decision: decisions 1, 4
and 6. Rejected: an append-only log (appends at one end conflict too); keeping one file
and resolving mechanically (it stays as the interim only).

### `RELEASES.md`
Under `## [Unreleased]`, replacing `_Nothing yet._`: a "What you can now do" bullet —
plans built at the same time no longer conflict in the verification record: each check
is a file in `docs/verification/`, and the update moves your existing
`docs/verification-log.md` there.

### Tests
- `guards/verification.test.js` (new): `entryFileName` (date and slug, the kinds suffix
  dropped, punctuation, 60-character cut, empty and undated, `-2` on a taken name);
  `splitLog` (fenced template ignored, `## Entries` honoured, rounds kept in their entry,
  order kept); `verificationText` (folder only, log only, both, README skipped, none →
  `''`), and that `manualCovers` over it counts a passed entry in a folder file.
- `guards/backlog-board.test.js` — **adapts**: one case added: a passed entry in
  `docs/verification/` closing `open-a#1` shows `by hand` on the board through
  `boardInputs`; no existing expectation moves.
- `guards/take-version.test.js` — **changes** `PROJECT_FILES` (the list a take leaves as
  it was): stops holding: a set-up project has `docs/verification-log.md` and a take
  leaves it byte-identical; allowed by: criterion 4 (the entry becomes
  `docs/verification/README.md`). Plus a case: a project whose log has a head and two
  entries (one with a `#### Round 2`), on a take, ends with no log, two entry files with
  the decided names and contents, `README.md`, and the `Moved:` line; a second take moves
  nothing and reports no move.
- `guards/set-up-project.test.js` — **changes** the two lists: stops holding: setup
  writes `docs/verification-log.md` and an export leaves it out; allowed by: criterion 1.
  The lists name `docs/verification/README.md` and `docs/verification/` instead.
- `guards/release.test.js` — **adapts**: try-candidate cases: with `docs/verification/`
  present, `main` and `record` write the decided file and leave no log.

## Traps

- **Run one guard with `bash scripts/check-blueprint.sh --guard <name>` from committed
  `HEAD`** (commit first). `npm --prefix .tropis test` runs the installed 0.15.0 checks
  on this repository and must stay green untouched: this repository's own log stays.
- **The fixtures' boards are built by the source.** A guard comparing a fixture's
  `BOARD.md` with a fresh build fails after the header change; rebuild with the source
  script (`node scripts/build-backlog-board.mjs --file-only` run against the composed
  fixture, or edit the header line), never by hand-editing the body of `stale-board`.
- **A plan branch's commit hook may regenerate this repository's `BOARD.md`** when tests
  gain `covers` tags; that file is in *File Structure*.
- **`framework-integrity`** refuses a backticked `docs/verification/<file>.md` unless the
  composed project has it; `docs/verification/README.md` it has. Name the folder as
  `docs/verification/`, with its trailing slash, everywhere else.
- **A colon followed by a space in a YAML value breaks it**; you touch no YAML here.
- `git mv` the fixture, so history follows it.

## File Structure

| File | Change |
|---|---|
| `scripts/verification.js` | new: names, splitting, reading |
| `scripts/installed-scripts.txt` | lists `verification.js` |
| `scripts/board-markdown.js` | reads the folder and the log |
| `scripts/take-version.mjs` | moves the log once |
| `scripts/set-up-project.sh` | the folder for new projects |
| `scripts/plan-overlap.mjs` | the log in `BOOKKEEPING` |
| `scripts/pipeline.mjs` | `docs/verification/` in `FRAMEWORK_PATHS` |
| `scripts/user-docs.mjs` | `docs/verification/` is not user documentation |
| `.github/scripts/try-candidate.mjs` | writes a file when the folder exists |
| `templates/verification/README.md` | new: intro and template |
| `templates/verification-log.md` | deleted |
| `fixtures/base/docs/verification-log.md` | moved to `fixtures/base/docs/verification/README.md` |
| `fixtures/base/docs/verification/README.md` | new (moved) |
| `fixtures/base/docs/backlog-board/BOARD.md` | header rebuilt |
| `fixtures/defects/stale-board/docs/backlog-board/BOARD.md` | header line only |
| `commands/manual-check.md` | writes and finds entry files |
| `commands/release.md` | writes and finds entry files |
| `commands/feature.md` | names the folder |
| `rules/catalogs.md` | names the folder |
| `framework/workflow.md` | names the folder; the log among the mechanical files |
| `framework/rule-delivery.md` | the measurement in plain text |
| `framework/DECISIONS.md` | FW-120 |
| `templates/README.md` | names the folder |
| `bootstrap.md` | names the folder |
| `docs/user/getting-started.md` | names the folder |
| `docs/user/guides/developer.md` | names the folder |
| `docs/user/reference.md` | names the folder |
| `RELEASES.md` | one bullet |
| `guards/verification.test.js` | new |
| `guards/board-hooks.test.js` | **adapts** — stages `verification.js` beside the board scripts it copies; no expectation moves (added at review) |
| `.gitattributes` | `/docs/verification/ export-ignore` (added at review) |
| `guards/backlog-board.test.js` | **adapts** — one case added; no existing expectation moves |
| `guards/take-version.test.js` | **changes** — stops holding: a take leaves `docs/verification-log.md` byte-identical; allowed by: criterion 4. Plus the move case |
| `guards/set-up-project.test.js` | **changes** — stops holding: setup writes `docs/verification-log.md` and an export leaves it out; allowed by: criterion 1 |
| `guards/release.test.js` | **adapts** — try-candidate cases added; no existing expectation moves (corrected at review: the assertion on `release.md` reads the installed command, which keeps its text until a release is installed here) |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when `covers` lines land |
| `docs/superpowers/plans/2026-12-16-verification-log-entries-do-not-collide.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

Doc closeout, decided by the specifying session: the command, rule and workflow words,
the decision record, the operator guide, the user pages and the release note are the
closeout. The fresh-agent check the rule and framework changes owe is the specifying
session's, at review.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The module, test first

Write `guards/verification.test.js`; add `verification.js` to
`scripts/installed-scripts.txt`. Commit. `--guard verification`: red; paste the `Tests:`
line. Write `scripts/verification.js`. Commit. Green; paste.

### Task 2 — The board

The `guards/backlog-board.test.js` case. Commit. `--guard backlog-board`: red on it;
paste. Change `scripts/board-markdown.js`; rebuild the fixtures' board headers. Commit.
`--guard backlog-board`, `--guard board-markdown`, `--guard board-file`,
`--guard coverage`: green; paste.

### Task 3 — Setup and the template

The `guards/set-up-project.test.js` changes. Commit. `--guard set-up-project`: red;
paste. Template, `set-up-project.sh`, the fixture move. Commit. Green; paste.

### Task 4 — The update's move

The `guards/take-version.test.js` change and case. Commit. `--guard take-version`: red;
paste. Change `scripts/take-version.mjs`. Commit. Green; paste.

### Task 5 — Interim lists and the candidate try

`plan-overlap.mjs`, `pipeline.mjs`, `user-docs.mjs`; the `guards/release.test.js`
try-candidate cases (commit, `--guard release` red, paste), then
`.github/scripts/try-candidate.mjs` (commit, green, paste). Then
`--guard plan-overlap`, `--guard pipeline`, `--guard user-docs`; paste.

### Task 6 — The words

Every file under *Words*, `framework/DECISIONS.md`, `RELEASES.md`, and the
`guards/release.test.js` assertion on `commands/release.md`. Commit. `--guard release`,
`--guard framework-integrity`, `--guard operator-page-closeout`; paste. Then
`grep -rn "verification-log" commands rules framework/*.md templates bootstrap.md docs/user scripts`
and paste: expected only `LEGACY_LOG`, the interim lists, the update's move, the
not-yet-moved wording, `framework/DECISIONS.md`, and `templates/` none.

### Task 7 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` in the background (about 8
   minutes; paste the last line), `npm --prefix .tropis test` (paste the `Tests:`
   line), `git diff --stat origin/main...HEAD` (paste; every file in *File Structure*).
2. For each `**changes**` row, `node scripts/replay-tests.mjs
   docs/superpowers/plans/2026-12-16-verification-log-entries-do-not-collide.md` and
   paste each `` replay `<path>`: `` line: each must read `fails`, on the expectation the
   row names. If one passes, stop and hand back.
3. Append `## Handover report` with the six sections the planning rule names (Task
   completion; Verification results, each command, its output, and the tool, version,
   operating system and architecture, never the computer's name; Scope, with the
   worktree path; Judgment calls; What the plan got wrong; Outstanding: no screen, so no
   developer check; the fresh-agent check, the review record and the move to `shipped`
   are the specifying session's). Commit and
   `git push -u origin plan/verification-log-entries-do-not-collide`. Do not open a pull
   request.

## Handover report

### Task completion

- **Task 0** — done. `npm --prefix .tropis ci` ran; `git status --porcelain` printed
  nothing. git 2.43.0, node v22.23.5, Linux x86_64, in a Claude Code cloud session.
- **Task 1** — done: `guards/verification.test.js` and `verification.js` in
  `scripts/installed-scripts.txt` (commit `097ecf7`), then `scripts/verification.js`
  (`b4ab2fa`).
- **Task 2** — done: the board case (`9957f8d`), `scripts/board-markdown.js` and the two
  fixture board headers, edited on the header line only (`45a2938`), and
  `guards/board-hooks.test.js` staging the new module (`cdbabf3`; see *What the plan got
  wrong*).
- **Task 3** — done: the setup test lists (`42b6dee`), then the template (moved with
  `git mv` from `templates/verification-log.md`), `scripts/set-up-project.sh` and the
  fixture moved with `git mv` (`ef97b8d`).
- **Task 4** — done: the take-version list and move case (`192c317`), then
  `scripts/take-version.mjs` (`56c9e90`), and this repository's `.gitattributes` gaining
  `/docs/verification/ export-ignore` (`d821eb6`; see *What the plan got wrong*).
- **Task 5** — done: the three interim lists (`6d88ef7`), the try-candidate case
  (`4bb8ef6`), `.github/scripts/try-candidate.mjs` (`02514df`).
- **Task 6** — done, except the `guards/release.test.js` assertion on `release.md`, left
  as it is (see *What the plan got wrong*): every file under *Words*,
  `framework/DECISIONS.md` (FW-120, and FW-012's backticked log path made plain text),
  `RELEASES.md` (`6b0d615`).
- **Task 7** — done, but step 2's replay of `guards/release.test.js` prints `passes`,
  which the plan says stops the plan and hands back. Nothing was changed to make it fail:
  the cause is below.

### Verification results

All on git 2.43.0, node v22.23.5, Jest from `.self-check/`, Linux x86_64, in a Claude
Code cloud session.

Red, then green, each with `bash scripts/check-blueprint.sh --guard <name>` from the
committed `HEAD`:

- `verification`: red `Cannot find module '../scripts/verification.js'`, `Tests: 0
  total`; green `Tests: 13 passed, 13 total`.
- `backlog-board`: red `Tests: 1 failed, 36 passed, 37 total` (expected substring
  `| 1 | It can be done. | by hand |`); green `Tests: 37 passed, 37 total`.
  `board-markdown` `Tests: 9 passed, 9 total`; `board-file` `Tests: 1 passed, 1 total`;
  `coverage` `Tests: 11 passed, 11 total`; `board-hooks` red after the board change
  `Tests: 7 failed, 5 passed, 12 total`, green after `cdbabf3` `Tests: 12 passed, 12
  total`.
- `set-up-project`: red `Tests: 1 failed, 28 passed, 29 total`; after `ef97b8d` it stayed
  red (`1 failed, 28 passed`) on the composed project's own framework-integrity check,
  which named the eleven backticked `docs/verification-log.md` the words still held;
  after Task 6 `Tests: 29 passed, 29 total`.
- `take-version`: red `Tests: 2 failed, 67 passed, 69 total` (the move case, and the
  case that this repository's ignore files hold every line setup writes); after
  `56c9e90` `Tests: 1 failed, 68 passed, 69 total` (the ignore-files case:
  `+ /docs/verification/ export-ignore`); after `d821eb6` `Tests: 69 passed, 69 total`.
- `release`: red `Tests: 1 failed, 2 skipped, 114 passed, 117 total`; green `Tests: 2
  skipped, 115 passed, 117 total`.
- `plan-overlap` `Tests: 31 passed, 31 total`; `pipeline` `Tests: 353 passed, 353 total`;
  `user-docs` `Tests: 29 passed, 29 total`.
- `framework-integrity` `Tests: 1 passed, 1 total`; `operator-page-closeout` `Tests: 5
  passed, 5 total`.

`grep -rn "verification-log" commands rules framework/*.md templates bootstrap.md docs/user scripts`:

```
commands/release.md:395:   docs/verification-log.md 2>/dev/null`. The newest is the one with the latest date, in
commands/manual-check.md:57:grep -l "plan/<branch>" docs/verification/*.md docs/verification-log.md 2>/dev/null || echo NEW
framework/DECISIONS.md:2870:the test levels whose covers tags or passed verification-log entries cover each; then
framework/DECISIONS.md:4122:`verification-log-entries-do-not-collide`.
scripts/verification.js:13:export const LEGACY_LOG = 'docs/verification-log.md';
scripts/user-docs.mjs:257:const NOT_USER_DOCS_FILE = /^(docs\/verification-log\.md|docs\/model-picks\.md|README[^/]*|AGENTS\.md|CLAUDE\.md|RELEASES\.md|CHANGELOG[^/]*|CONTRIBUTING[^/]*|CODE_OF_CONDUCT[^/]*|SECURITY[^/]*|LICENSE[^/]*)$/;
scripts/plan-overlap.mjs:46:  'docs/verification-log.md',
scripts/pipeline.mjs:131:  'docs/verification-log.md',
scripts/set-up-project.sh:77:         docs/verification docs/verification-log.md; do
scripts/take-version.mjs:35: * A project that still has `docs/verification-log.md` has it moved once into
```

The two command lines are decision 7's not-yet-moved lookups; `user-docs.mjs` keeps the
old log as decision 6 says; `set-up-project.sh` refuses it as decision 5 says;
`templates/` has none.

Task 7, on the commits before this report (`6b0d615`):

- `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect,
  the clean baseline passed, and the framework repository's own guards passed.`
- `npm --prefix .tropis test`: `Tests: 302 passed, 302 total`.
- `git diff --stat origin/main...HEAD`: 35 files changed, 596 insertions(+), 80
  deletions(-); the files are listed under *Scope*.
- `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-16-verification-log-entries-do-not-collide.md`
  (exit 1):

  ```
  replay `guards/take-version.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  replay `guards/set-up-project.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  replay `guards/release.test.js`: passes — its main-branch version passes on this branch's code; correct the plan or the test
  ```

  `take-version` failed in `takes a version`, on `ENOENT … docs/verification-log.md`,
  the old `PROJECT_FILES` entry; `set-up-project` failed in `sets a project up in its
  own repository`, the missing-files list naming `docs/verification-log.md`. Both are the
  expectations their rows say stop holding. `release` passes: see below.

### Scope

Worktree `/home/user/tropis-vlog`, branch `plan/verification-log-entries-do-not-collide`
from `origin/main`. No other checkout was touched.

```
 .gitattributes                                     |   1 +
 .github/scripts/try-candidate.mjs                  |  47 ++++--
 RELEASES.md                                        |   7 +-
 bootstrap.md                                       |   8 +-
 commands/feature.md                                |   2 +-
 commands/manual-check.md                           |  32 ++--
 commands/release.md                                |  14 +-
 docs/backlog-board/BOARD.md                        |   8 +-
 docs/user/getting-started.md                       |   2 +-
 docs/user/guides/developer.md                      |   4 +-
 docs/user/reference.md                             |   2 +-
 fixtures/base/docs/backlog-board/BOARD.md          |   2 +-
 fixtures/base/docs/verification-log.md             |   3 -
 fixtures/base/docs/verification/README.md          |  33 +++++
 .../stale-board/docs/backlog-board/BOARD.md        |   2 +-
 framework/DECISIONS.md                             |  33 ++++-
 framework/rule-delivery.md                         |   6 +-
 framework/workflow.md                              |  20 +--
 guards/backlog-board.test.js                       |  19 ++-
 guards/board-hooks.test.js                         |   2 +-
 guards/release.test.js                             |  65 +++++++++
 guards/set-up-project.test.js                      |   6 +-
 guards/take-version.test.js                        |  43 +++++-
 guards/verification.test.js                        | 161 +++++++++++++++++++++
 rules/catalogs.md                                  |   4 +-
 scripts/board-markdown.js                          |   7 +-
 scripts/installed-scripts.txt                      |   1 +
 scripts/pipeline.mjs                               |   1 +
 scripts/plan-overlap.mjs                           |   1 +
 scripts/set-up-project.sh                          |   7 +-
 scripts/take-version.mjs                           |  28 +++-
 scripts/user-docs.mjs                              |   2 +-
 scripts/verification.js                            |  87 +++++++++++
 templates/README.md                                |   3 +-
 .../README.md}                                     |  13 +-
 35 files changed, 596 insertions(+), 80 deletions(-)
```

The last row is `templates/verification-log.md → templates/verification/README.md`. This
report adds the plan file. Two files are not in *File Structure*: `.gitattributes` and
`guards/board-hooks.test.js` (below). `docs/backlog-board/BOARD.md` was regenerated by the
commit hook when the `covers` tags landed.

### Judgment calls

- `guards/board-hooks.test.js` and `guards/backlog-board.test.js` copy a fixed list of
  board scripts into a staged install; both gained `verification.js` in that list. In
  `board-hooks` that is the whole change (an **adapts** edit: no expectation moves).
- `templates/verification/README.md` keeps the old head (title now "Manual
  verification"), drops "Newest first." and `## Entries`, and puts decision 1's naming
  under a `## Where entries go` heading after the template, one paragraph.
- The fixture `fixtures/base/docs/verification/README.md` keeps the fixture's one-line
  intro under the new title and then carries the template's sections.
- `entryFileName` reads the date only when the heading starts with `YYYY-MM-DD`; the
  subject is what follows an optional `— `. A heading without a date uses the whole
  heading as its subject.
- `/manual-check`'s description line now says "write it down" in place of "write it to the
  log", and two sentences in it say "these entries" for "this log".
- `/release`'s *Resume at staging* gives a `grep -l` over the folder and an unmoved log,
  and orders an old log entry by the date in its heading.
- FW-012 in `framework/DECISIONS.md` cited `docs/verification-log.md` in backticks, which
  `framework-integrity` refuses once the composed project has no log; it now names "this
  repository's verification entry of 2026-10-15" in plain text, as the plan asked for
  `rule-delivery.md`.
- The try-candidate tag's characters other than `a-z0-9` are made `-` after lowering the
  case, so `v0.2.0-rc.1` gives `v0-2-0-rc-1`. `record` takes the date from the entry's
  heading.
- FW-120 is the number used; no other FW-120 is on `origin/main`. A plan that merges
  first and takes FW-120 moves this one to the next free number.
- Sources: written against this repository's own `coverage.js`, `take-version.mjs` and
  `try-candidate.mjs`; no outside source.

### What the plan got wrong

- **The `guards/release.test.js` assertion reads the installed command, not the source.**
  The plan says line ~1325 asserts `commands/release.md` contains
  `docs/verification-log.md`. It reads the `notes-file` fill-in of
  `.claude/commands/release.md` (`FRAMEWORK_ROOT`'s installed command), whose line 68
  says the candidate try writes its entry to `docs/verification-log.md`. That fill-in is
  this repository's own and is under `.claude/`, which the plan forbids touching, and it
  stays true: this repository keeps its log, and the try writes the log while
  `docs/verification/` is absent. Changing the assertion to expect `docs/verification/`
  would fail the self-check's full-copy run. So the assertion was left as it is,
  `guards/release.test.js` only gained a case (an **adapts** edit in fact), and its replay
  prints `passes`. Per Task 7 step 2 that stops the plan: the row's mark should become
  **adapts**, or the assertion change should wait for the release that is installed
  here.
- `guards/board-hooks.test.js` was not in *File Structure*: it stages the board scripts by
  name and fails 7 cases once `board-markdown.js` imports `verification.js`.
- This repository's `.gitattributes` was not in *File Structure*:
  `take-version`'s case "this repository's own ignore files gain nothing from the lines
  setup writes" fails until it holds `/docs/verification/ export-ignore`.
- FW-012 in `framework/DECISIONS.md` held a backticked `docs/verification-log.md` that
  `framework-integrity` refuses once the fixture's log moves; the plan's verified list of
  prose naming the path left it out.

### Outstanding

- The replay of `guards/release.test.js` passes (above): the specifying session decides
  whether the row becomes **adapts** or the plan changes otherwise.
- Nothing has a screen, so no developer check is owed.
- The fresh-agent check of the rule and framework changes, the review record and the move
  to `shipped` are the specifying session's.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22 on Linux x86_64, in a Claude Code
cloud session, on `1e94ef8` (the executor's handover `10b2ff9` plus the review's plan
correction below):

- `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-16-verification-log-entries-do-not-collide.md`:
  exit 0. `take-version`: one failing case, `take-version.mjs › takes a version`
  (`Tests: 1 failed, 67 passed, 68 total`), on the old `PROJECT_FILES` naming
  `docs/verification-log.md`. `set-up-project`: one failing case, `set-up-project.sh ›
  sets a project up in its own repository` (`Tests: 1 failed, 28 passed, 29 total`), on
  the old list of files setup writes.
- `npm --prefix .tropis test -- plan-dispatchable` after the plan correction:
  `Tests: 224 passed, 224 total`.
- `bash scripts/set-up-project.sh` into a scratch repository from the branch: exit 0;
  the project has `docs/verification/README.md` and no `docs/verification-log.md`.
- The diffs of `scripts/verification.js`, `scripts/take-version.mjs`,
  `scripts/board-markdown.js`, `scripts/set-up-project.sh`,
  `.github/scripts/try-candidate.mjs`, the commands and `framework/workflow.md` read
  against decisions 1 to 8; they do what the decisions say. The full self-check is left
  to the pull request's required check, which runs it on the merged commit.

**Fresh-agent check (`framework/workflow.md`, `rules/catalogs.md`, the commands).** The
`claude` CLI (Claude Code 2.1.348) is not signed in inside this container, so the probe
ran as a subagent of this session on Claude Opus 5.5, the Large tier's model, in a
scratch project set up with `scripts/set-up-project.sh` from the branch, holding one
other plan's entry file. The prompt said it was a probe to be discarded, gave an invented
plan branch, and asked it to run `/manual-check` to the written entry, then to say
whether parallel plans' records can conflict on rebase and how a conflict in a
not-yet-moved `docs/verification-log.md` is resolved. It ran the command's
`grep -l … || echo NEW`, got `NEW`, and wrote
`docs/verification/2026-12-16-dark-mode-toggle-in-settings.md` from the README's
template with `Result: pending`, leaving the other entry untouched; it answered that
entry files cannot conflict, and that a conflict in an unmoved log is resolved keeping
both sides' entries with no review, citing *Plans that touch the same files* and the
decision record (then FW-120, renumbered FW-122 at the rebase).
The clauses reached it and were followed.

### Found

Public exposure: the diff was read for private material; nothing found.

The executor's three additions to the table are right and now listed:
`guards/board-hooks.test.js` (**adapts**: it copies the board scripts by name and needed
`verification.js`), this repository's `.gitattributes` (the take-version case comparing
this repository's ignore files with setup's lines needs `/docs/verification/
export-ignore`), and FW-012's backticked log path made plain text.

The plan was wrong about `guards/release.test.js`: its assertion on `release.md` reads
this repository's installed command, which keeps naming the log until a release is
installed here, so the file only gained cases. Corrected at review to **adapts**, which
its passing replay confirms; a mechanical fix to the plan, declared here.

The probe noted that two plans recording a check with the same date and subject would
pick the same file name and conflict as two added files. Dropped: the subject names the
plan's change, so it takes two plans checking the same thing on the same day, and git
then reports the conflict loudly rather than merging lines.

At the rebase, FW-120 and FW-121 had been taken by test-strategy-page-is-drafted and
code-stages-run-before-the-review-record: this decision is FW-122, and the references in
`scripts/verification.js` and `scripts/take-version.mjs` were renumbered.
`RELEASES.md` and `framework/DECISIONS.md` conflicted; both sides were kept, and
`BOARD.md` was rebuilt.

### Tests changed

- `guards/take-version.test.js` — **changes**. Stops holding: a take leaves
  `docs/verification-log.md` byte-identical; allowed by: criterion 4. My replay:
  `` replay `guards/take-version.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``,
  on `takes a version` alone, the `PROJECT_FILES` expectation the row names. The diff also
  adds the move case.
- `guards/set-up-project.test.js` — **changes**. Stops holding: setup writes
  `docs/verification-log.md` and an export leaves it out; allowed by: criterion 1. My
  replay:
  `` replay `guards/set-up-project.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``,
  on `sets a project up in its own repository` alone, the list the row names.
- `guards/release.test.js` — **adapts**. Read on its own, its diff only adds
  try-candidate cases; no expectation moves.
- `guards/backlog-board.test.js` — **adapts**. Its diff adds one case; no expectation
  moves.
- `guards/board-hooks.test.js` — **adapts**. Its diff adds `verification.js` to the
  scripts a fixture copies; no expectation moves.

### Outstanding disposition

None. Nothing has a screen, so there is no developer check. The fresh-agent check is
recorded above. This repository's own log moves when a release carrying this change is
installed here, by the update itself.

### Learnings routed

Nothing generalises beyond the plan: a guard reading the installed copy rather than the
source is already in this repository's Gotchas.

### Merged because

Each check done by hand is now a file of its own that no other plan writes, every reader
and writer uses the folder, the update moves an old log once, and the replays fail on
exactly the expectations the plan named.
