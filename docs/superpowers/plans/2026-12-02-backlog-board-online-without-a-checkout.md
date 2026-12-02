# The backlog board is published to a branch on every push to main — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a new script, `scripts/publish-board.mjs`, builds the board from the commit
checked out and pushes it, with a short Markdown landing page and one line of totals
appended to a history file, to the branch `tropis/board` on `origin`, using git alone. A
new shipped workflow, `templates/github/tropis-board.yml`, runs it on GitHub on every
push to the default branch. Anyone who can read the repository opens the branch on the
host and sees the landing page; one download gives the full interactive board.

**Backlog item:** `backlog-board-online-without-a-checkout` in `feature-catalog.yaml`
(type feature). No spec: the design was agreed with the developer on 2026-12-02 and is
recorded in the comment above the item; this plan is its specification.

**One plan:** what becomes true is one sentence — the board is published from every push
to main to a branch anyone with repository access can open.

**Model tier: Large.** The behaviour is specified, but the executor writes a new script
against git plumbing, a test harness with a bare origin and a git shim modelled on an
existing guard, and finds its way through four guards that enumerate shipped files.

**Merge authority: parent review.** The specifying session reviews, opens the pull
request and merges. Stop after Task 7; do not open a pull request, write a review record
or merge.

**No fresh-agent check is owed:** the plan changes no rule, no framework document under
`framework/` other than the decision record, and no command.

**What the specifying session verified on 2026-12-02, against `origin/main` at `92a11fe`
(node v22, Linux x86_64):**

- `scripts/build-backlog-board.mjs` is a program, not a library: run as
  `node <scripts>/build-backlog-board.mjs` it resolves the project root as two folders
  above its own (`.tropis/scripts/` → root), writes `docs/backlog-board/index.html`,
  prints that path first, and exits 0. The page's `<title>` is `<project name> backlog`,
  HTML-escaped. `docs/backlog-board/index.html` is in `.gitignore`.
- `scripts/next-work.js` exports `inFlight(catalog)`, `isClosed(entry)` and
  `nextStep(catalog, bands, scores, layer)`; `scripts/next.mjs` and
  `build-backlog-board.mjs` show how to read `docs/backlog-board/bands.yaml` and pass
  `bandLetters(bands)` and `bandScores(bands)` from `scripts/board-bands.js`. YAML is
  read through `scripts/load-yaml.mjs`.
- `scripts/merge-token.mjs` already writes a branch on `origin` with git alone:
  `ls-remote`, `fetch --no-write-fetch-head`, `commit-tree`, and
  `push --force-with-lease=<ref>:<expected>`, treating `stale info|already exists|fetch
  first` in the push output as a lost race. `guards/merge-token.test.js` stages the
  scripts at `.tropis/scripts/` in a clone of a local bare origin and puts a git shim
  first on `PATH`. Use both as the model.
- Shipped workflows live in `templates/github/*.yml`. `scripts/set-up-project.sh` copies
  every `templates/github/*.yml` into a project's `.github/workflows/`.
  `scripts/installed-files.js` lists the shipped workflows in `SHIPPED_PATHS`; a script
  is shipped when it is listed in `scripts/installed-scripts.txt`.
- These guards enumerate shipped workflows by name and must learn the new one:
  `guards/set-up-project.test.js` (the expected file list, near
  `'.github/workflows/tropis-staging.yml'`), `guards/framework-integrity.test.js` (the
  exemption for workflows a project gets from setup, near the same name),
  `guards/framework-checks-workflow.test.js` (the `workflows` list and the npm cache
  rule: a job that installs the framework's packages keys its cache on
  `.tropis/package-lock.json`, as `tropis-framework-checks.yml` does), and
  `guards/installed-files.test.js` (near line 370). Read each before editing it;
  `guards/take-version.test.js` and `guards/pipeline.test.js` also name workflows — read
  them, and edit them only if they fail, saying so in the handover.
- `.github/workflows/pipeline.yml` triggers on push to `main` and on pull requests;
  `scripts/main-status.mjs` waits on runs of `pipeline.yml` only. A separate workflow
  file is invisible to both. The ruleset Tropis ships protects `main` and tags `v*`
  only, so the pipeline's `GITHUB_TOKEN` with `contents: write` may push
  `tropis/board`, and a push by that token starts no workflow.
- `guards/private-material.test.js` accepts an email address whose local part is
  `noreply`.
- The latest decision is FW-080. FW-017 (*The backlog board is a local page*) rejected
  "Publishing to a hosted page, which works in one agent tool, and whose address belongs
  to one project"; its Decision paragraph ends with the sentence beginning
  `Amended by FW-042`.

**Decided by the specifying session:**

- **A separate workflow, not a job in the pipeline.** `tropis-board.yml` is replaced on
  update like the others, carries its own `contents: write`, and leaves the pipeline's
  permissions and its required check untouched; a project's `pipeline.yml` needs no
  edit. It triggers on `push` with no branch filter and its job runs only when
  `github.ref` is the repository's default branch, so a project whose default branch is
  not `main` needs no edit either.
- **The landing page's title is the board page's own `<title>`**, read back from the
  built HTML and unescaped, so the project's display name has one source.
- **A lost race is retried, not failed.** The publisher re-reads the branch and rebuilds
  its commit on the new tip, up to five attempts in all, so no history line is lost.
- **Every publish appends a line,** also for a commit already published: a run is a run.
- **Commits on the board branch** are authored as `Tropis board`,
  `noreply@tropis.invalid` when git has no `user.name` configured (as in CI); otherwise
  git's own identity.

---

## Delivers

backlog-board-online-without-a-checkout

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-board-online -b plan/backlog-board-online-without-a-checkout origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Do not push `tropis/board` to the real `origin`.** Every test publishes to a local
  bare repository.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## The change — `scripts/publish-board.mjs`

A program, first line `// Shared machinery: no part of this file is project-owned.`,
then a module comment saying what it does, its usage and its exits. Run from the root of
a checkout of the commit to publish, installed at `.tropis/scripts/`:

```
node .tropis/scripts/publish-board.mjs [--branch <name>]
```

`--branch` defaults to `tropis/board`. The time it stamps is `TROPIS_NOW` (an ISO
timestamp) when set, otherwise the clock: the tests set it.

1. **Build.** Run `build-backlog-board.mjs` from the same folder as this script with
   `node`, in the project root. On a non-zero exit, exit 1 with
   `publish-board: the board did not build — <its first stderr line>`. Read
   `docs/backlog-board/index.html`.
2. **Read the facts.** `commit` is `git rev-parse HEAD`. Read `feature-catalog.yaml` and
   the bands as `next.mjs` does. Compute:
   - `statuses`: an object from each `status` value present in the catalog to its count,
     keys sorted;
   - `open`: entries for which `isClosed` is false;
   - `shipped`: `statuses.shipped ?? 0`;
   - the backlog items in flight, from `inFlight(catalog)`;
   - the next step, from `nextStep(catalog, letters, scores)` as the board computes it.
3. **The landing page, `README.md`**, exactly this shape (blank lines as shown; `<…>`
   filled in; the time as `YYYY-MM-DD HH:MM UTC`):

   ```markdown
   # <the board page's title>

   Built from commit `<first 7 characters of commit>` at <time>.

   <open> open, <shipped> shipped.

   ## In flight

   - <title> (`<id>`)

   ## Next

   <title> (`<id>`)

   ## The whole board

   [index.html](index.html) is the whole board as one page. Download it and open it in
   a browser. On GitHub, open it and choose *Download raw file*.
   ```

   One bullet per backlog item in flight, in `inFlight` order; with none, the line
   `Nothing is being built.` in place of the bullets. With no next step, the line
   `Nothing is ready.` in place of it. Titles are written as they are in the catalog.
4. **The history line**: one line of JSON, keys in this order:
   `{"commit":"<full sha>","builtAt":"<ISO timestamp>","open":<n>,"shipped":<n>,"statuses":{…}}`.
5. **Publish, with git alone.** Never run `gh` or any host tool, and never touch the
   working tree's index or files other than what the build writes.
   1. Read the branch's tip on `origin` (`ls-remote`); fetch it when present, as
      `merge-token.mjs` does. `previous` is its `history.jsonl` (`git show
      <tip>:history.jsonl`), or empty when the branch or the file is absent.
   2. Write three blobs (`git hash-object -w --stdin`): `index.html`, `README.md`, and
      `history.jsonl` = `previous` (ending in a newline when not empty) plus the new line
      and a newline. Make a tree of exactly those three (`git mktree`) and a commit
      (`git commit-tree`, with `-p <tip>` when there is a tip) whose message is
      `board: <first 7 characters of commit>` followed by a blank line and
      `Built from <full sha>.`. When `git config user.name` prints nothing, run
      `commit-tree` with `GIT_AUTHOR_NAME`, `GIT_COMMITTER_NAME` set to `Tropis board`
      and `GIT_AUTHOR_EMAIL`, `GIT_COMMITTER_EMAIL` set to `noreply@tropis.invalid`.
   3. Push `<commit>:refs/heads/<branch>` with
      `--force-with-lease=refs/heads/<branch>:<tip or empty>`. On a lost race (the
      patterns `merge-token.mjs` uses), start again from step 5.1, up to five attempts
      in all; then exit 1 with
      `publish-board: another publish kept moving <branch>; nothing was published.`
   4. Any other git failure exits 1 with `publish-board: <what failed> — <git's first
      stderr line>`.
6. On success print one line,
   `Board published to <branch> from <first 7 characters of commit>.`, and exit 0.

Add `publish-board.mjs` to `scripts/installed-scripts.txt`, after
`build-backlog-board.mjs`.

## The change — `templates/github/tropis-board.yml`

```yaml
# Tropis's board publisher. Replaced on update. On every push to the default branch it
# builds the backlog board from that commit and pushes it, with a landing page and a
# line of history, to the branch tropis/board, which anyone who can read the
# repository can open. FW-081.

name: Tropis board

on:
  push:

# One publish at a time; a later one waits rather than cancelling an earlier one, so no
# history line is lost.
concurrency:
  group: tropis-board
  cancel-in-progress: false

permissions:
  contents: write

jobs:
  board:
    if: ${{ github.ref == format('refs/heads/{0}', github.event.repository.default_branch) }}
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: '22'
          cache: <as the npm cache guard requires for the framework's lock file>
          cache-dependency-path: <likewise>
      - run: npm --prefix .tropis ci
      - run: node .tropis/scripts/publish-board.mjs
```

Fill in the two cache lines exactly as `guards/framework-checks-workflow.test.js`
requires of a job keyed on `.tropis/package-lock.json`, copying the form used in
`templates/github/tropis-framework-checks.yml`. If the build needs more history than
the checkout's default depth (it reads `git log` for the README notice), add
`fetch-depth: 0` and say so in the handover.

Add `'.github/workflows/tropis-board.yml'` to `SHIPPED_PATHS` in
`scripts/installed-files.js`, and to the guards named under *What the specifying
session verified*.

## The change — `framework/DECISIONS.md`

1. At the end of FW-017's Decision paragraph, after the sentence beginning
   `Amended by FW-042`, add: `Amended by FW-081: CI also publishes the page to a branch.`
2. Append, after FW-080, following the file's format:

   > ## FW-081: CI publishes the board to a branch anyone with repository access can open
   >
   > **Date:** 2026-12-02 · **Status:** Accepted. Amends FW-017.
   >
   > **Decision:** On every push to the default branch, `publish-board.mjs` builds the
   > board from that commit and pushes it to the branch `tropis/board` on `origin` with
   > git alone: the page as `index.html`, a short Markdown landing page as `README.md`
   > (the commit and time it was built from, the totals, what is in flight and what is
   > next, and how to download the page), and one line of totals appended to
   > `history.jsonl`. On GitHub, the shipped workflow `tropis-board.yml` runs it with
   > write access to the repository's contents only; any other host's CI can call the
   > same script. The host shows the landing page on opening the branch. The main branch
   > and its gate are untouched, and the page stays local and uncommitted on every other
   > branch.
   >
   > **Rejected:** GitHub Pages: on a private repository the site is public outside
   > Enterprise Cloud, and it is GitHub's alone. HTML committed to a branch without a
   > landing page: hosts show it as source. Hosting behind a login of its own: a second
   > set of permissions to keep. A viewer Tropis hosts that reads the branch through the
   > host's API with the viewer's login: a service Tropis would run, kept for later if
   > the download proves a nuisance. Markdown pages per band and per backlog item: the
   > downloaded page does all of it.
   >
   > **Consequences:** FW-017 rejected a hosted page for being tied to one agent tool and
   > one project's address; a branch the host renders is neither. The landing page is
   > readable on a phone; the full board needs the download. A project whose CI is not
   > GitHub Actions calls the script from its own CI with write access to push a branch.
   > The history file gives later work, such as coverage over time, a place to append
   > to.

## The change — `templates/README.md` (the operator guide)

In the paragraph about the board (around line 53, beginning `` `/next` is a report``),
after the sentence saying the page is never committed, add:
`On GitHub, the workflow \`tropis-board.yml\` also publishes it on every push to main to the branch \`tropis/board\`, whose landing page anyone who can read the repository can open; from any other host's CI, run \`node .tropis/scripts/publish-board.mjs\` after each push to main.`
Keep the paragraph's existing sentences. If a guard asserts the operator guide's claims
and fails, fix the wording to satisfy it and say so.

## Tests — `guards/publish-board.test.js` (new)

Model the harness on `guards/merge-token.test.js`: a bare origin, a clone of it shaped
as a project (`feature-catalog.yaml`, `docs/backlog-board/bands.yaml` with rows, the
board template at `.tropis/templates/backlog-board.html`, the scripts the publisher and
the build import at `.tropis/scripts/`, and a `node_modules` resolvable for `yaml`, as
`guards/backlog-board.test.js` or `merge-token.test.js` stage it), and a git shim first
on `PATH` where a case needs one. Set `TROPIS_NOW`. Every † case must fail before the
script exists and pass after it.

1. † `publishes the board, a landing page and a history line to tropis/board, leaving main alone`:
   a catalog with one item `building`, one `shaped` with criteria and no blockers, one
   `shipped`. After one run (exit 0, the one success line): `git ls-tree --name-only` of
   `origin`'s `tropis/board` is exactly `README.md`, `history.jsonl`, `index.html`;
   its `index.html` equals the `docs/backlog-board/index.html` the run built; `origin`'s
   `main` points where it did before; `git status --porcelain` in the clone prints
   nothing.
2. † `the landing page names the commit, the time, the totals, what is in flight and what is next`:
   the README contains the short commit, the time from `TROPIS_NOW` in the stated form,
   `2 open, 1 shipped.`, the building item's title and id, the shaped item as next, and
   `[index.html](index.html)` with `Download it and open it in`. A second catalog with
   nothing building and nothing ready gives `Nothing is being built.` and
   `Nothing is ready.`.
3. † `each publish appends one history line and keeps the earlier ones`: publish, make a
   commit on `main` that ships the building item, push it, publish again. `history.jsonl`
   has two lines; the first is byte-identical to what the first run wrote; the second
   names the new commit with `shipped` one higher; the second board commit's parent is
   the first.
4. † `a publish that loses the race publishes on top of the winner`: a git shim that, on
   the first `push` to `tropis/board` only, first pushes a board commit of its own
   (with a `history.jsonl` of one line `{"commit":"other"}`) to the bare origin, then
   runs the real push. After the run (exit 0): `history.jsonl` has two lines, the
   shim's line first.
5. `publishes with git alone`: a `gh` on `PATH` that records being called and exits 1.
   After a run, the record is absent.
6. `the shipped workflow runs the publisher on the default branch with contents write only`:
   parse `templates/github/tropis-board.yml`: `on` has `push`; the job's `if` compares
   `github.ref` with the default branch; both the workflow's and the job's `permissions`
   are exactly `{ contents: 'write' }`; `concurrency.cancel-in-progress` is `false`; a
   step runs `node .tropis/scripts/publish-board.mjs`.

## Traps

- **The self-check reads `HEAD` only.** Commit before each run.
- **`npm --prefix .tropis test` runs the installed release's checks, not this source.**
  It must stay green; it shows nothing of this change.
- **Run one guard alone the way the self-check runs it.** In an export of `HEAD`
  (`git archive`), write a `{"type":"module"}` package file, copy
  `templates/framework-jest.config.js` to `jest.config.js`, link a `node_modules`
  holding Jest (the self-check installs one under `.self-check/`), and run
  `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/publish-board.test.js`.
  `scripts/check-blueprint.sh` shows each step. Say the exact commands in the handover.
- **`git commit-tree` fails in a clone with no identity.** The tests' clone may have
  one configured; case 1 must also pass with `user.name` unset in the clone, so unset it
  there (`git config --unset user.name` in a clone that set it locally, and
  `HOME` pointed at an empty folder so no global identity is read).
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*.

## File Structure

| File | Change |
|---|---|
| `scripts/publish-board.mjs` | new: the publisher |
| `scripts/installed-scripts.txt` | the publisher shipped |
| `templates/github/tropis-board.yml` | new: the shipped workflow |
| `scripts/installed-files.js` | the workflow in `SHIPPED_PATHS` |
| `guards/publish-board.test.js` | new: six cases |
| `guards/set-up-project.test.js` | the new workflow (and script, if the list names scripts) expected |
| `guards/framework-integrity.test.js` | the new workflow exempted as written by setup |
| `guards/framework-checks-workflow.test.js` | the new workflow in `workflows` and the cache rule |
| `guards/installed-files.test.js` | only if it fails without the new workflow |
| `guards/take-version.test.js` | only if it fails without the new workflow |
| `guards/pipeline.test.js` | only if it fails without the new workflow |
| `framework/DECISIONS.md` | FW-081; FW-017's amendment line |
| `templates/README.md` | one sentence on the published board |
| `RELEASES.md` | one bullet under `## [Unreleased]` (Task 6) |
| `feature-catalog.yaml` | the item to `shipped`, with comments mapping criteria to cases (Task 6) |
| `docs/backlog-board/bands.yaml` | the item's row removed; `blockers` emptied on the row of `test-coverage-per-level-on-the-board` only if a guard requires it (Task 6) |
| `docs/superpowers/plans/2026-12-02-backlog-board-online-without-a-checkout.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output.

Doc closeout, decided by the specifying session: a decision record (FW-081) and the
operator guide; no rule; no upstream queue, this repository is the upstream; the
product's README is refreshed by `/refresh-readme`, not by this plan.

## Tasks

### Task 0 — Setup in the worktree

`npm --prefix .tropis ci`, then `git status --porcelain` (expected: nothing), then
`bash scripts/check-blueprint.sh` (expected: last line starts `Self-check passed`).
Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The tests, red

Write `guards/publish-board.test.js`. Commit. Run it alone (*Traps*). Expected: cases 1
to 5 fail (no script) and case 6 fails (no workflow). Paste the failing names.

### Task 2 — The publisher

Write `scripts/publish-board.mjs` and list it in `scripts/installed-scripts.txt`.
Commit. Run the guard alone: cases 1 to 5 pass, case 6 still fails. Paste the `Tests:`
line. If a case fails because the plan's expected output is wrong rather than the
script, fix the case only where the plan's prose above says otherwise, and record it
under *What the plan got wrong*.

### Task 3 — The workflow and the shipped lists

Write `templates/github/tropis-board.yml`, add it to `SHIPPED_PATHS`, and teach the
guards that enumerate workflows. Commit. Run the guard alone (every case passes), then
`bash scripts/check-blueprint.sh` (last line starts `Self-check passed`).

### Task 4 — The decision record

Make the `framework/DECISIONS.md` change. Commit.

### Task 5 — The operator guide

Make the `templates/README.md` change. Commit. `bash scripts/check-blueprint.sh`.

### Task 6 — Release note, backlog and board

1. In `RELEASES.md`, add under `## [Unreleased]`, after the existing bullet:
   `- The backlog board is online for anyone who can read the repository: on every push to main, Tropis's new workflow \`tropis-board.yml\` publishes it to the branch \`tropis/board\`, whose landing page shows what is in flight and what is next, with the whole board one download away. From another host's CI, run \`node .tropis/scripts/publish-board.mjs\` (FW-081).`
2. In `feature-catalog.yaml`, on `backlog-board-online-without-a-checkout`: set
   `status: shipped`; leave `acceptanceCriteria` as they are; set `modules` to
   `scripts/publish-board.mjs` and `templates/github/tropis-board.yml`. Above the item,
   after its existing comment lines, add
   `# Shipped by docs/superpowers/plans/2026-12-02-backlog-board-online-without-a-checkout.md.`
   and one comment line per criterion naming the cases in
   `guards/publish-board.test.js` that cover it (criterion 1: cases 1; 2: case 2;
   3: cases 3 and 4; 4: cases 5 and 6).
3. In `docs/backlog-board/bands.yaml`, delete the item's block, nothing else, unless a
   guard requires the other row named in *File Structure*.
4. Commit. Run `npm --prefix .tropis test` and paste the `Tests:` line.

### Task 7 — Verification and handover

1. Everything committed: `npm --prefix .tropis test` (paste the `Tests:` line),
   `bash scripts/check-blueprint.sh` (paste the last line), the guard alone (paste the
   `Tests:` line), and `git diff --stat origin/main...HEAD` (paste it; every file in
   *File Structure*).
2. Append `## Handover report` to this plan with the six sections the planning rule
   names: Task completion, Verification results (each command, its output, and the tool,
   version, operating system and architecture — never the computer's name), Scope,
   Judgment calls, What the plan got wrong, Outstanding (say that the workflow first
   runs in this repository only once a release carrying it is installed, so the branch
   on the real host is not yet observed). Commit, and run the self-check again on that
   commit.
3. `git push -u origin plan/backlog-board-online-without-a-checkout`. **Do not open a
   pull request**, write a review record, set auto-merge or merge. Leave the worktree in
   place.

## Handover report

### Task completion

- Task 0 done: `npm --prefix .tropis ci`, a clean `git status --porcelain`, and the
  self-check passed on `8b9e6a8` before any change.
- Task 1 done: the six cases, committed red.
- Task 2 done: `scripts/publish-board.mjs`, listed after `build-backlog-board.mjs` in
  `scripts/installed-scripts.txt`.
- Task 3 done: `templates/github/tropis-board.yml`, `SHIPPED_PATHS`, and the guards that
  list shipped workflows.
- Task 4 done: FW-081, and FW-017's amendment line.
- Task 5 done: one sentence in `templates/README.md`.
- Task 6 done: the release note, the backlog item shipped with its comment lines, and its
  band row removed. No guard required the `test-coverage-per-level-on-the-board` row to
  change, so it was left alone.
- Task 7 done: this report. No step needed the developer.

### Verification results

Run with git 2.43.0, node v22.23.5, Jest from `.self-check/` (what
`templates/package-lock.json` pins), on Linux x86_64, in a cloud session.

Task 1, the guard alone on the red commit: `Tests:       6 failed, 6 total`, failing

- publishes the board, a landing page and a history line to tropis/board, leaving main alone
- the landing page names the commit, the time, the totals, what is in flight and what is next
- each publish appends one history line and keeps the earlier ones
- a publish that loses the race publishes on top of the winner
- publishes with git alone
- the shipped workflow runs the publisher on the default branch with contents write only

Cases 1 to 5 failed copying the absent `publish-board.mjs` into the staged project; case 6
on the absent workflow file.

Task 2, the guard alone: `Tests:       1 failed, 5 passed, 6 total`, the failure case 6
(`ENOENT ... templates/github/tropis-board.yml`).

Task 3: the guard alone `Tests:       6 passed, 6 total`; each listing guard alone:
`framework-checks-workflow` 4 passed, `installed-files` 23 passed, `set-up-project` 24
passed, `take-version` 62 passed, `pipeline` 210 passed (`framework-integrity` reads a
project-shaped tree and runs only inside the self-check). Self-check: `Self-check passed:
every guard caught its defect, the clean baseline passed, and the framework repository's
own guards passed.`

Task 5, self-check: the same `Self-check passed` line.

Task 6, `npm --prefix .tropis test`: `Tests:       217 passed, 217 total`.

Task 7, on the commit before this report:

- `npm --prefix .tropis test`: `Tests:       217 passed, 217 total`
- `bash scripts/check-blueprint.sh`, last line: `Self-check passed: every guard caught its
  defect, the clean baseline passed, and the framework repository's own guards passed.`
- the guard alone: `Tests:       7 passed, 7 total` (the seventh case: *Judgment calls*)
- `git diff --stat origin/main...HEAD`:

```
 RELEASES.md                              |   1 +
 docs/backlog-board/bands.yaml            |  13 --
 feature-catalog.yaml                     |  15 +-
 framework/DECISIONS.md                   |  33 +++-
 guards/framework-checks-workflow.test.js |   8 +-
 guards/framework-integrity.test.js       |   1 +
 guards/installed-files.test.js           |   2 +
 guards/publish-board.test.js             | 291 +++++++++++++++++++++++++++++++
 guards/set-up-project.test.js            |   1 +
 scripts/installed-files.js               |   1 +
 scripts/installed-scripts.txt            |   1 +
 scripts/publish-board.mjs                | 226 ++++++++++++++++++++++++
 templates/README.md                      |   5 +-
 templates/github/tropis-board.yml        |  40 +++++
 14 files changed, 618 insertions(+), 20 deletions(-)
```

The guard alone was run as the self-check stages it, from a script in the session's
scratch folder:

```
S=$(mktemp -d)
git -C <worktree> archive HEAD | tar -x -C "$S"
echo '{"type":"module"}' > "$S/package.json"
cp "$S/templates/framework-jest.config.js" "$S/jest.config.js"
ln -s <worktree>/.self-check/node_modules "$S/node_modules"
cd "$S" && node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/publish-board.test.js
```

Also, by hand: the source scripts staged at `.tropis/scripts/` in a one-commit copy of this
repository's `HEAD` with a scratch bare repository as `origin`, never the real one. Two
runs printed `Board published to tropis/board from 1903b43.` and exited 0; the branch held
exactly `README.md`, `history.jsonl`, `index.html`; the landing page read `33 open, 153
shipped.`, one item in flight and one next; `history.jsonl` had two lines;
`git status --porcelain` showed only the untracked staged `.tropis/`. `--branch main`
exited 2 with `publish-board: --branch must not be the default branch`. Before the
catalog was added to that copy (the export leaves it out), the build failure read
`publish-board: the board did not build — node:fs:440`, which led to the fix under
*Judgment calls*.

### Scope

The diff stat above: 14 files, every one in *File Structure*, plus this plan file.
Worktree used: `../tropis-board-online` (a sibling of the main checkout), on
`plan/backlog-board-online-without-a-checkout` from `origin/main` at `8b9e6a8`, made by
`isolate-for-plan.sh`.

### Judgment calls

- **`fetch-depth: 0` in the workflow.** The build's README notice reads the catalog at
  the commit the README was last refreshed from (`readmeFreshnessAt` runs `git show` and
  `git log` on it); a depth-1 checkout would print "refresh point not found" on the board.
- **A failed build names the error line, not the first stderr line.** Node prints an
  uncaught error's source location first (`node:fs:440`), so the plan's "first stderr
  line" said nothing. The publisher reports the first line matching `Error:` or
  `<Name>Error:`, falling back to the first line, and a seventh case, *publishes nothing
  when the board does not build, and says why*, checks it and that nothing reaches the
  branch.
- **`--branch` refuses the default branch** (`main`, `master`, or what
  `origin/HEAD` names) and a name git would not accept, exiting 2: a publish there would
  replace the default branch's tree with the three board files. Exit 2 also covers an
  unknown argument and a `TROPIS_NOW` that is not a timestamp.
- **`builtAt` is `Date.toISOString()`**, with milliseconds (`2026-12-02T09:15:30.000Z`).
- **The landing page's title falls back to `Backlog`** when the page has no `<title>`.
- **`guards/installed-files.test.js` was extended** although it passed without the new
  workflow: its fixture now writes `tropis-board.yml` and expects it among the shipped
  files, so that `SHIPPED_PATHS` naming the workflow is checked somewhere. `take-version`
  and `pipeline` passed unchanged and were not edited.
- **`guards/framework-checks-workflow.test.js`**: the cache rule now keys every workflow
  in a `FRAMEWORK_ONLY` list (`tropis-framework-checks.yml`, `tropis-board.yml`) on
  `.tropis/package-lock.json`, and its comment says four workflows.
- **The test's project** is named `Kiln & Co`, so case 2 also checks that the title is
  unescaped from `Kiln &amp; Co backlog`; case 1 also checks the commit's author is
  `Tropis board <noreply@tropis.invalid>` and its message.
- **Source:** written against this repository's own `merge-token.mjs` (the lease and
  lost-race patterns) and `guards/merge-token.test.js` (the bare origin and git shim),
  as the plan says; no outside source.

### What the plan got wrong

- "On a non-zero exit, exit 1 with `publish-board: the board did not build — <its first
  stderr line>`": for a Node crash that line is a source location. Fixed as above.
- Nothing else: every claim under *What the specifying session verified* held.

### Outstanding

- The workflow first runs in this repository only once a release carrying it is
  installed, so the branch `tropis/board` on the real host is not yet observed: nobody has
  yet seen GitHub render the landing page, the job's `if` on a real push, or the push by
  the workflow's token.
- `docs/backlog-board/bands.yaml` still names `backlog-board-online-without-a-checkout`
  in the `seen.blockers` of `test-coverage-per-level-on-the-board`; no guard asked for it
  to change, so the plan left it.

## Review record

### Checks re-run

By the specifying session with git 2.43.0 and node v22.23.5 on Linux x86_64, on the
branch with the review fix committed:

- `guards/publish-board.test.js` alone, on an export of `HEAD` staged as the self-check
  stages it: `Tests:       7 passed, 7 total`.
- Re-broken on a throwaway commit (the publisher's attempts set to 1, the workflow's
  concurrency group back to a fixed name): `Tests:       2 failed, 5 passed, 7 total`
  (the race case and the workflow case); the commit was dropped.
- `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect,
  the clean baseline passed, and the framework repository's own guards passed.`
- `npm --prefix .tropis test`: `Tests:       217 passed, 217 total`.
- `git diff --stat origin/main...HEAD`: the 14 files of *File Structure* and this plan.
- The handover's diagnosis of the build-failure message (Node prints a source location
  before the error) was checked against the seventh case's expected stderr, which
  matches `Error: ENOENT`; it holds.

### Found

One defect the handover did not report, in the plan's own workflow text: the
`concurrency` group was one fixed name for a workflow that runs on a push to any
branch. GitHub keeps only the newest waiting run in a group, so a push to a plan branch
could cancel a waiting publish of the default branch, and the comment "so no history
line is lost" was false. **Fixed in review on the branch** (understood and mechanical):
the group is now `tropis-board-${{ github.ref }}`, the comment says what it guarantees
(a running publish is never cancelled; a burst of pushes publishes the newest commit),
and case 6 asserts the group names the ref. The executor's other decisions
(`fetch-depth: 0`, refusing the default branch as `--branch`, the seventh case, the
`installed-files` edit) are sound and kept.

### Outstanding disposition

- **Not yet seen on GitHub:** accepted. The workflow runs in this repository only once a
  release carrying it is installed; the first push to main after that is the first real
  run. A manual check of the landing page on GitHub belongs to that release's staging
  check. Nothing on the branch can show it sooner, and publishing to the real origin from
  a session was ruled out by the plan.
- **`seen.blockers` on `test-coverage-per-level-on-the-board`:** left. A `seen` block is
  the snapshot the band was judged against; the board's build reports the row as moved,
  which is the prompt to re-judge it now that its blocker has shipped.

### Learnings routed

No durable change: the concurrency defect is specific to this workflow and is now
asserted by its guard.

### Merged because

Every criterion has a case that goes red without its behaviour, the self-check and the
installed checks pass, and the one defect found was fixed and asserted before merge.
