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
