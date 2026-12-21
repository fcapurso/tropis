# A backlog item ships only when every criterion is covered or says why not — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer, but the check by hand in
> Task 6.

**Goal:** a pull request that moves a backlog item to `shipped` is refused by the
pipeline while one of the item's acceptance criteria has no `covers` tag, no passed
check by hand and no recorded reason; an item records per criterion why it is not
tested, and the board and the testing page show such a criterion as deliberately
untested; legacy items are never refused; and the test strategy says so, in the
template and, through the take that brings the check, in each project's own page.

**Backlog item:** `item-ships-only-with-every-criterion-covered`, sprint 2026-12-21
("Testing you can see"), after `criteria-gaps-split-new-from-legacy` (FW-135, PR 649),
whose legacy rule this check reuses.

**One plan:** what becomes true is one sentence — an item ships only with every
criterion covered or explained. The reason field, its display and the strategy's line
are how that is said and seen; none stands alone.

**Pilot: author-built.** This item is in the pilot half of the sprint's spike
`author-builds-fresh-reviewer-checks-pilot`: the specifying session builds the plan
itself, writes the handover report as an executor would, and sends the pushed branch to
one fresh reviewer subagent given only this plan and the diff
(`framework/workflow.md`, *Who does what*, the one exception). The plan still passes
`dispatch.mjs`.

**Merge authority: parent review.** The specifying session reviews the fresh reviewer's
findings, writes the review record (with the pilot's lines), and merges.

**What the specifying session verified on 2026-12-21, against `origin/main` at `8c2351b`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/closing-issues.mjs` is the model for a pull request check: `check --base
  <commit> --head <commit>` reads `feature-catalog.yaml` at both with `git show`, finds
  the items the head moves to `shipped` (`shippedIssues`), prints `::error::` lines and
  exits 0, 1 or 2. `templates/github/tropis-pipeline.yml` runs it as the plan job's
  `issues` step, after `framework`, on a pull request only, with `PR_BASE` and
  `PR_HEAD`; its failure counts as the framework checks' failure in three places: the
  job's `framework-result` output, the `gate` step's `if`, and that step's `FRAMEWORK`
  env. The plan job checks out with `fetch-depth: 0`, so the whole history is there.
- `guards/pipeline.test.js` pins the plan job's step order (line ~4499: `[...,
  'framework', 'issues', 'gate', 'runner', 'host']`) and those three expressions
  (lines ~4509, ~4534, ~4539), each with `toBe`/`toContain`.
- `scripts/criteria-history.mjs` exports `legacyItems(root)` (reads `HEAD`), `tagsAt(root,
  commit)` (the tags `scanTags` would find in a checkout of that commit) and
  `verificationAt(root, commit)` (every verification entry at that commit, joined as
  `verificationText` joins a checkout's). `scripts/coverage.js` exports `manualCovers`,
  `coverageFacts`, `coverageSplit`.
- `guards/coverage.test.js` asserts `coverageFacts`'s and `coverageSplit`'s whole results
  with `toEqual`, and `guards/backlog-board.test.js` asserts the board's `COVERAGE`
  object is exactly `{ covered, criteria, gaps }`. A field added only when an item has a
  reason, and a gap count that leaves reasoned criteria out, keep every one of them
  true: no fixture there has a reason.
- `scripts/take-version.mjs`'s `apply` adopts the user docs only when the take's `added`
  list holds `.tropis/scripts/user-docs.mjs` (`adoptUserDocs`), and prints a `User
  documentation` list in its report. The same shape, keyed on the new script, makes the
  strategy line a once-only step that never comes back after a developer removes it.
- `commands/feature.md` already says, under *To `shipped`*, that a criterion with no
  test and no recorded check does not ship.

## Delivers

- `item-ships-only-with-every-criterion-covered`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-criteria-covered -b plan/item-ships-only-with-every-criterion-covered origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.tropis/`, `.github/`,
  `CLAUDE.md` or `AGENTS.md` of this repository. This repository's own pipeline runs the
  installed release, so the new step reaches it only when a release is installed.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Test files on
  the main branch only gain cases, except `guards/pipeline.test.js`, whose pinned step
  list and three expressions change (Tests changed).
- **Every commit has a body** saying what becomes true; commit with `--no-verify` when
  the installed board hook stages a file this plan does not list.
- **This repository is public.** No home paths, hostnames, personal or computer names;
  fixtures use `example.com`.
- **Write the code yourself, from this repository's own names;** no outside source.
- **Git runs through `spawnSync` with an argument list,** never a shell string.
- **The new shipped script starts `// Shared machinery: no part of this file is
  project-owned.`** and is listed in `scripts/installed-scripts.txt`.

## Behaviour

### The reason (criterion 2)

An item may carry `untested`, a mapping from a criterion's number (counting from 1 in
`acceptanceCriteria`) to one line saying why no level tests it:

```yaml
  untested:
    3: Only the release's notes say it, and no check reads notes.
```

`untestedProblems(catalog)` in `scripts/coverage.js`, pure, one line per breach:
`<id>: untested must map criterion numbers to reasons` when the value is not a mapping
or is empty; `<id>: untested names criterion <n>, but <id> has <k> acceptance criteria`
for a key that is not a whole number from 1 to k; `<id>: untested gives criterion <n> no
reason` for a value that is not a non-empty string. The installed guard
`guards/catalog-entries.test.js` runs it on the project's catalog.

`untestedReason(item, n)` in `scripts/coverage.js`: the trimmed reason, or null.

`coverageFacts` gives a criterion no level covers, on an item with a reason for it, a
field `untested: <reason>`; nothing else in its result changes shape. Its `gaps` and
`coverageSplit`'s `newWork.gaps` leave such criteria out (still counted in `criteria`,
not in `covered`). So deliberately untested = criteria − covered − gaps, which the
pages compute.

### The check (criteria 1 and 3)

`scripts/criteria-covered.mjs`:

```
usage: criteria-covered.mjs check [--base <commit>] [--head <commit>]
```

`--base` defaults to `origin/main`, `--head` to `HEAD`, so a developer runs it bare
before opening the pull request. It reads the catalog at both commits (absent counts as
empty); the items the head holds as `shipped` that the base does not; and, at the head:
the legacy items (`legacyItems(root, head)`), the tags (`tagsAt(root, head)`) and the
passed checks by hand (`manualCovers(verificationAt(root, head), headCatalog)`). For
each such item that is not legacy, each criterion with no tag at any level, no passed
check and no reason is a breach.

- Nothing shipped, or every shipped item covered: one line, `criteria-covered: every
  criterion of the items this change ships is covered or says why not (<ids>)` or
  `criteria-covered: this change ships no backlog item`, exit 0.
- A legacy item shipped (only possible where no commit has added a tag yet): it is
  named on one line, `criteria-covered: <id> is legacy, shipped before covers tags
  began, and is not checked`, exit 0 if nothing else fails.
- A breach: per criterion one line,
  `::error::criteria-covered: this change ships <id>, but its criterion <n> ("<text>")
  has no covers tag, no passed check by hand in docs/verification/ and no reason under
  untested. Tag a test that proves it, record a check with /manual-check, or write why
  it is not tested under untested: <n>: in the item.`, exit 1.
- Legacy unknown (a shallow clone, not a checkout), or a catalog git cannot read: one
  line naming why, exit 2.
- An unknown option: the usage, exit 2.

`legacyItems(root, at = 'HEAD')` gains the commit it reads, used in place of every
`HEAD` inside it; callers that pass nothing behave as today.

### The pipeline (criterion 1)

`templates/github/tropis-pipeline.yml`, plan job, a step `criteria` right after
`issues`, with the same `if` as `issues`, `PR_BASE` and `PR_HEAD` from the event, and
`run: node .tropis/scripts/criteria-covered.mjs check --base "$PR_BASE" --head
"$PR_HEAD"`. Its comment says what it refuses and that its failure counts as the
framework checks'. Its failure counts wherever `issues`'s does:

- `framework-result: ${{ (steps.issues.outcome == 'failure' || steps.criteria.outcome
  == 'failure') && 'failure' || steps.framework.outcome }}`
- the `gate` step's `if` gains `&& steps.criteria.outcome != 'failure'`
- its `FRAMEWORK` env is the same expression as `framework-result`.

The comments above `framework` and `gate` that name the issues step name this one too.

### What the pages show (criterion 2)

- Board (`scripts/build-backlog-board.mjs`, `templates/backlog-board.html`): an entry
  whose item has a reason carries `ut`, one reason or null per criterion. A criterion
  with no level and a reason shows the mark `untested` (class `lv-untested`, the plain
  grey of `lv-none`) followed by the reason in the criterion's line. The masthead's new
  work line adds `· <u> untested by choice` when u > 0, u = criteria − covered − gaps of
  `SPLIT.newWork`; the line used when legacy is unknown adds the same from `COVERAGE`.
- Testing page (`scripts/build-testing-page.mjs`, `templates/testing-page.html`): a
  criterion with a reason carries `ut: <reason>`; its chip reads `untested` (grey) and
  the reason follows the criterion's text; `gaps()` counts only criteria with no level
  and no reason; the new-work figures add one, `untested by choice`, when it is above 0.

### The strategy line (criterion 4)

`templates/test-strategy.md`, a last bullet under `## Principles`:

> - **An item ships only with every acceptance criterion covered or explained.** Each
>   criterion has a test whose `covers` tag names it, a passed check by hand in
>   `docs/verification/`, or a reason under the item's `untested` saying why no level
>   tests it. The pipeline refuses a pull request that ships an item otherwise. Items
>   shipped before the first `covers` tag are legacy and are not refused.

`scripts/take-version.mjs`: when the take's `added` list holds
`.tropis/scripts/criteria-covered.mjs` and the project has
`docs/playbooks/test-strategy.md`, `addShipLine(project)` puts the bullet (read from the
next release's `.tropis/templates/test-strategy.md`, the line starting `- **An item ships
only` and its continuation lines) after the last non-blank line of the page's
`## Principles` section, unless the page already holds `An item ships only with every
acceptance criterion`. The report gains a list `Test strategy` with one line: `added
"An item ships only with every acceptance criterion covered or explained" to
docs/playbooks/test-strategy.md, under Principles`, or, with no `## Principles` heading,
under *Needs a decision*: `docs/playbooks/test-strategy.md has no Principles section:
add the line "…" where your principles are`. No page: nothing.

### The words (doc closeout)

- `commands/feature.md`, *To `shipped`*, after the issues paragraph: a criterion no level
  tests is recorded under `untested` with why; `node .tropis/scripts/criteria-covered.mjs
  check` says before the pull request what the pipeline will refuse. The closing
  paragraph keeps saying an unbacked criterion does not ship, naming the reason as the
  third way. A command change that alters what an agent is told: a fresh-agent check
  (Task 6).
- `templates/catalog.yaml`: `untested` in the optional fields' comments.
- `templates/README.md`: where the guide describes covers tags and checks by hand, the
  refusal, `untested`, the bare command, and legacy.
- `framework/DECISIONS.md`: FW-136 with its `**Covers:**` line — why the pull request
  check reads the head's history (one legacy rule), why spikes are not exempt, why the
  strategy line is added once.
- `RELEASES.md` `## [Unreleased]`: a "What you can now do" line and a by-hand line
  (projects whose next item would be refused: tag, check or give reasons).
- `docs/user/reference.md`: the command in its commands table, if the table lists
  `closing-issues.mjs`; otherwise nothing.
- `docs/playbooks/test-coverage.yaml`: the new script and guard.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit` — `untestedProblems`, `untestedReason`, the facts' `untested` field and gaps,
  the split's gaps, the board's and the page's data and marks, the workflow's step and
  expressions, the strategy template's line: `guards/coverage.test.js`,
  `guards/backlog-board.test.js`, `guards/testing-page.test.js`,
  `guards/pipeline.test.js`, `guards/criteria-covered.test.js`.
- `integration` — the check on a throwaway repository with commits (a shipped item
  covered by tag, by check, by reason; a breach naming each criterion; a legacy item; a
  history with no tag; a building item untouched; shallow clone exit 2; defaults to
  `origin/main`), and the take adding the line once on a composed project:
  `guards/criteria-covered.test.js`, `guards/take-version.test.js`.
- `by hand` — how the untested mark reads on the board and the testing page: through
  `/manual-check` (a generated page, per the strategy's table).
- `end-to-end` — not owed: the candidate try installs the new script like any other.

Every new case carries `covers unit:` or `covers integration:` tags naming the criteria
it proves.

## Traps

- **A whole tag naming an invented item fails the catalog guard** once a release is
  installed: build tags from parts, as `guards/criteria-history.test.js` does.
- **`git show <commit>:feature-catalog.yaml` fails differently for an absent file and
  a bad commit:** an absent catalog is empty, anything else is exit 2 (copy
  `catalogAt` from `closing-issues.mjs`).
- **A YAML key `3:` parses as the number 3;** the JS object key is the string `'3'`.
  A key counts when `Number(key)` is a whole number from 1 to k.
- **`board-hooks.test.js` and `backlog-board.test.js` stage copies of the board's
  scripts:** the board imports nothing new here, so their lists stay as they are.
- **`take-version.test.js` composes projects from the source;** a test that the line is
  added needs a project whose installed record predates the script, so the take lists
  it as Added. Read how its existing user-docs adoption case builds one and copy that.
- **The catalog guard is installed in projects:** a project with a malformed `untested`
  fails its own checks, which is the point; Tropis's own catalog has none yet.
- **The self-check's `framework-integrity`** fails on a backticked path under `docs/`,
  `scripts/` or `.claude/` that does not exist: in `framework/DECISIONS.md` name
  `docs/playbooks/test-strategy.md` in plain text.

## File Structure

| File | Change |
|---|---|
| `scripts/coverage.js` | `untestedProblems`, `untestedReason`; `coverageFacts`'s `untested` field and gaps; `coverageSplit`'s gaps |
| `scripts/criteria-history.mjs` | `legacyItems(root, at)` |
| `scripts/criteria-covered.mjs` | new: the check |
| `scripts/installed-scripts.txt` | `criteria-covered.mjs` |
| `templates/github/tropis-pipeline.yml` | the `criteria` step and its three counts |
| `scripts/build-backlog-board.mjs` | `ut` per entry |
| `templates/backlog-board.html` | the `untested` mark, reason and count |
| `scripts/build-testing-page.mjs` | `ut` per criterion |
| `templates/testing-page.html` | the `untested` chip, reason, gap count and figure |
| `scripts/set-up-project.sh` | installs `templates/testing-page.html`, which no project got (added in build: see Handover) |
| `scripts/take-version.mjs` | `addShipLine` and its report lines |
| `templates/test-strategy.md` | the principle |
| `templates/catalog.yaml` | `untested` described |
| `templates/README.md` | the operator guide's lines |
| `commands/feature.md` | the shipping paragraph |
| `guards/criteria-covered.test.js` | new |
| `guards/coverage.test.js` | **adapts** — cases for `untestedProblems`, `untestedReason`, the `untested` field and gaps; no existing expectation moves |
| `guards/catalog-entries.test.js` | **adapts** — a case running `untestedProblems` on the catalog |
| `guards/backlog-board.test.js` | **adapts** — a case for `ut`, the mark and the count; no existing expectation moves |
| `guards/testing-page.test.js` | **adapts** — cases for `ut`, the chip and the gap count, and one building the page in a project set up from the release; no existing expectation moves |
| `guards/pipeline.test.js` | **changes** — stops holding: the plan job's steps are exactly `[..., 'framework', 'issues', 'gate', ...]`, and `framework-result`, the gate's `if` and its `FRAMEWORK` env count only the issues step's failure; allowed by: criterion 1. A new case pins the `criteria` step |
| `guards/take-version.test.js` | **adapts** — cases for the line added once, kept when present, and reported without a Principles section |
| `framework/DECISIONS.md` | FW-136 |
| `RELEASES.md` | lines under `## [Unreleased]` |
| `docs/user/reference.md` | the command, if its table lists the pull request checks |
| `docs/playbooks/test-coverage.yaml` | the new script and guard |
| `feature-catalog.yaml` | the claim; at ship, `shipped` with `modules` |
| `docs/backlog-board/bands.yaml` | `seen.status`; the band deleted at ship |
| `docs/verification/2026-12-21-untested-mark.md` | the check by hand, through `/manual-check` |
| `docs/superpowers/plans/2026-12-21-item-ships-only-with-every-criterion-covered.md` | this plan, handover report, review record |

Doc closeout, decided here: the decision record (real alternatives: a check in a guard
against `origin/main` or a pipeline step; exempting spikes or not; adding the strategy
line on every take or once), the operator guide, `/feature`, the catalog template, the
release note. `/feature` changes what an agent is told, so a fresh-agent check is owed
(Task 6). No rule or framework document changes.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, `git status --porcelain` (expected: nothing),
record `git --version`, `node --version`, `uname -sm`.

### Task 1 — The reason, test first

Cases in `guards/coverage.test.js`: `untestedProblems` (a good mapping passes; a list, an
empty mapping, criterion 0, criterion k+1, `'x'`, an empty or blank reason each give
their line); `untestedReason`; `coverageFacts` on an item with a reason gives that
criterion `untested` and one fewer gap, and a covered criterion with a reason stays
covered without the field; `coverageSplit` leaves it out of `gaps`. The catalog guard's
case. Then the code.

### Task 2 — The check, test first

`guards/criteria-covered.test.js` on a throwaway repository with a bare `origin`: the
cases in *Test levels*, each asserting the exact lines and exit; a malformed option
gives the usage and 2. Then `legacyItems(root, at)` and the script; the installed list.

### Task 3 — The pipeline

`guards/pipeline.test.js`: the step list and three expressions as *The pipeline* says,
and a case pinning the `criteria` step's `if`, env and `run`. Then the template.

### Task 4 — The pages

Cases: the board's entry with a reason carries `ut`, the template marks `untested` and
shows the reason and count; the page's criterion carries `ut`, `gaps()` leaves it out,
the chip and figure. Then the builders and templates.

### Task 5 — The strategy line and the words

Cases in `guards/take-version.test.js`: a take that adds `criteria-covered.mjs` puts the
bullet once at the end of Principles and reports it; a page already holding it is left
alone; a page with no Principles section is reported under *Needs a decision*; no page,
nothing. A case that `templates/test-strategy.md`'s Principles hold the bullet. Then
the code, the template, and the documents in *The words*.

### Task 6 — Checks, the look, the fresh agent, handover

`bash scripts/check-blueprint.sh` (in the background; about 8 min) and
`npm --prefix .tropis test`, both green. Build the board and the testing page from a
scratch project with an item carrying a reason, screenshot the untested mark on each,
and record the look check with `/manual-check` (written as `pending` before the
developer looks). A fresh agent with only a scratch project composed from this branch,
asked to ship an invented item one of whose criteria nothing tests, using only `/feature`
and the files: it should write a reason under `untested` and run the check; record what
it did. Then `## Handover report` here.

## Handover report

Written by the specifying session, which built the plan itself (pilot: author-built).
Every measurement: git 2.43.0, node v22.23.5, Linux x86_64, in a Claude Code cloud
session.

### Task completion

- Task 0 — done.
- Task 1 — done: `untestedReason`, `untestedProblems`, the facts' `untested` field and
  gaps, the split's gaps; the catalog guard's case.
- Task 2 — done: `scripts/criteria-covered.mjs`, `legacyItems(root, at)`, seven cases
  on throwaway repositories (nine after review).
- Task 3 — done: the `criteria` step and its three counts; the pinned list and
  expressions changed, a case pins the step.
- Task 4 — done: board and testing page, each with data and drawing cases (the board's
  drawing runs the template's own `criteriaList` and `untestedCount`).
- Task 5 — done: `addShipLine`, four take cases, the template line, `/feature`, the
  catalog template, the operator guide, FW-136, the release note, the user reference,
  the coverage file.
- Task 6 — done but the look check: it is written as pending in
  `docs/verification/2026-12-21-untested-mark.md` and put to the developer with two
  screenshots. The check that it has been done: that entry's Result line reads `pass`.

### Verification results

- `bash scripts/check-blueprint.sh` at the feature commit (before the rebase): `Self-check
  passed: every guard caught its defect, the clean baseline passed, and the framework
  repository's own guards passed.`
- `npm --prefix .tropis test`: `Tests: 324 passed, 324 total`.
- `bash scripts/check-blueprint.sh --guard <name>`, after the rebase: criteria-covered
  `Tests: 7 passed, 7 total`; coverage `18 passed`; backlog-board `59 passed`;
  testing-page `18 passed`; pipeline `377 passed`; take-version `91 passed`;
  framework-checks-workflow `11 passed`; host-neutral `8 passed`.
- Each new case fails with its code undone alone (throwaway commit, `--guard`, reset):
  no reason check in `uncovered` → criteria-covered `1 failed`; no passed-check check →
  `1 failed`; legacy not skipped → `1 failed`; facts' gaps counting reasons → coverage
  `1 failed`; split's gaps counting reasons → `1 failed`; a criterion number above k
  accepted → `1 failed`; the board template ignoring `ut` → backlog-board `1 failed`;
  the board builder without `ut` → `1 failed`; the page's `gaps()` counting reasons →
  testing-page `1 failed`; the page builder without `ut` → `1 failed`; the gate's `if`
  without the criteria step → pipeline `1 failed`; the take without `addShipLine` →
  take-version `2 failed`; `set-up-project.sh` without the template → testing-page
  `1 failed`.
- `node .tropis/scripts/replay-tests.mjs docs/superpowers/plans/2026-12-21-item-ships-only-with-every-criterion-covered.md`:
  replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  — the two failing cases are `runs the framework checks in the plan job, between the
  plan and host steps` (the step list and `framework-result`) and `decides the gate in
  the plan job when the plan starts no stage job` (`FRAMEWORK`), the expectations the
  row names.
- The fresh-agent check of `/feature`: an Opus subagent in a scratch project composed
  from this branch (`set-up-project.sh`), asked to ship an invented item whose second
  criterion nothing backed, read `.claude/commands/feature.md`, ran
  `node .tropis/scripts/criteria-covered.mjs check` (on the branch: `this change ships
  no backlog item`; on a scratch copy with the promotion: the `::error::` line naming
  criterion 2, exit 1), and declined to ship or to write an `untested` reason for a
  criterion a test or check could cover. 79,595 subagent tokens.

### Scope

`git diff --stat origin/main...HEAD`: 28 files, each in the File Structure table.
Worktree: `../tropis-criteria-covered`.

### Judgment calls

- The board's coverage line puts `· <u> untested by choice` after `criteria covered`,
  not after `gaps owed`, so the existing assertion on `' owed &middot; Legacy: …'` keeps
  holding.
- A reason on a criterion that is also covered is allowed and not shown: covered wins.
- `--base`/`--head` values starting with `-` are refused, so a forgotten value cannot
  swallow the next flag.

### What the plan got wrong

- It did not know that `scripts/set-up-project.sh` never installed
  `templates/testing-page.html` (PR 649), so `npm --prefix .tropis run testing` crashed
  in every set-up project; found building the page for the look check. Fixed here (one
  line) with a case that builds the page in a project set up from the release; the row
  was added to File Structure.

### Outstanding

- The look check, by the developer: `docs/verification/2026-12-21-untested-mark.md`.

## Review record

Pilot: author-built
First review at: 75d5cd9
Findings at first review: 9
- The release note had no by-hand line, which the plan asked for — fixed: `### What to do by hand` under `## [Unreleased]`.
- `/feature`, the operator guide and the user reference said the bare check answers for the branch, while it reads committed content only — fixed: each says to commit the move first.
- The `criteria` step is skipped when the issues step fails, so its refusals show only after a re-run — kept: it is the issues step's own condition, which the plan chose, and a failed issues step already fails the run.
- No case for a legacy item re-shipped in a history with tags, an absent base catalog, or a catalog that does not parse — fixed: two cases (seven became nine).
- A take-version case's name promised a no-page case it did not hold — fixed: renamed; the no-page case is the next one.
- The take's Needs a decision wording differs slightly from the plan's — kept: the code's wording is pinned by its test and says more.
- The board shows `untested` on an idea or shaped item that carries a reason, which its figures do not count — kept: the reason is recorded and true, and the board marks such items' other criteria `—`, not as gaps, so nothing contradicts.
- A reason that is not text reads as no reason, and the check then asks for one — kept: the catalog guard names it first ("gives criterion 3 no reason").
- The look check's expected figures did not say where the fourth criterion came from — fixed: its pre-conditions name the shipped item.
Subagent tokens: 207400

Reviewed by the specifying session, which built the plan (pilot), after one fresh Claude
Code subagent on Opus reviewed the plan and `git diff origin/main...HEAD` at `75d5cd9`
with no other context. Claude Code cloud session: git 2.43.0, node v22.23.5, Linux x86_64.
Subagent tokens are the fresh-agent check of `/feature` (79,595) and the reviewer
(127,805).

### Checks re-run

- After the fixes, `bash scripts/check-blueprint.sh --guard criteria-covered`: `Tests: 9
  passed, 9 total`.
- The full self-check and `npm --prefix .tropis test` are re-run after the rebase,
  before the pull request opens.
- `git diff --stat origin/main...HEAD`: every file is in the File Structure table.

### Found

Public exposure: the diff was read for names, home paths, hostnames and addresses, and
the reviewer read it too: nothing. Fixtures use `example.com`; the scratch project in
the look check is invented.

The nine findings above; five fixed on the branch, each mechanical and declared here,
four kept with their reasons.

### Outstanding disposition

- *The look check* — `docs/verification/2026-12-21-untested-mark.md`: `pass`, observed
  by the developer on 2026-12-21.

### Learnings routed

- A shipped script that reads a template needs that template installed by
  `scripts/set-up-project.sh`, and a guard that copies the template itself cannot see
  it missing: fixed here with a case that builds the page in a project set up from the
  release. One occurrence; no rule.
- The pilot's measure is in the lines above, for the spike's finding.

### Merged because

Every criterion has a tagged case that fails without its code, the fresh-agent check
found the clause, and the self-check passes on the rebased branch.

### Tests changed

- `guards/pipeline.test.js` — **changes**: the plan job's step list gains `criteria`,
  and `framework-result` and the gate's `FRAMEWORK` count its failure; allowed by
  criterion 1. My replay:
  replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  — on `runs the framework checks in the plan job, between the plan and host steps` and
  `decides the gate in the plan job when the plan starts no stage job`, the expectations
  the row names.
- `guards/coverage.test.js` — **adapts**: one new describe; read on its own, no
  existing case changed.
- `guards/catalog-entries.test.js` — **adapts**: an import and one new case; no
  expectation moved.
- `guards/backlog-board.test.js` — **adapts**: one new describe; no existing case
  changed.
- `guards/testing-page.test.js` — **adapts**: two new describes; no existing case
  changed.
- `guards/take-version.test.js` — **adapts**: helpers and one new describe appended; no
  existing case changed.

