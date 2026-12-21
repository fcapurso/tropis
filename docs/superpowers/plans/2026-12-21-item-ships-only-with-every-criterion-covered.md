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
| `scripts/take-version.mjs` | `addShipLine` and its report lines |
| `templates/test-strategy.md` | the principle |
| `templates/catalog.yaml` | `untested` described |
| `templates/README.md` | the operator guide's lines |
| `commands/feature.md` | the shipping paragraph |
| `guards/criteria-covered.test.js` | new |
| `guards/coverage.test.js` | **adapts** — cases for `untestedProblems`, `untestedReason`, the `untested` field and gaps; no existing expectation moves |
| `guards/catalog-entries.test.js` | **adapts** — a case running `untestedProblems` on the catalog |
| `guards/backlog-board.test.js` | **adapts** — a case for `ut`, the mark and the count; no existing expectation moves |
| `guards/testing-page.test.js` | **adapts** — a case for `ut`, the chip and the gap count; no existing expectation moves |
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
