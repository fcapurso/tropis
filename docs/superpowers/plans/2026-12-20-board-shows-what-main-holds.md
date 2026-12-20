# The board can be built from what the main branch and the paperwork queue hold — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `npm --prefix .tropis run board -- --from main` and `-- --from queue` build the
backlog board's page from `feature-catalog.yaml` and `docs/backlog-board/bands.yaml` as
origin's main branch, or the paperwork queue, holds them, from any checkout and without a
pull; the page says which it was built from. Without `--from` nothing changes.

**Backlog item:** `board-shows-what-main-holds`, asked for by the developer on 2026-12-20
in this sprint and given to the team member building `board-has-no-markdown-file`.

**One plan:** what becomes true is one sentence — the board can be built from what the
main branch or the paperwork queue holds, whatever the checkout has.

**Blocked by `board-has-no-markdown-file`.** That item removes the Markdown board from the
same builder (`BOARD.md`, `--file-only`, `scripts/board-markdown.js`, the `board-file`
guard). Start only once it has shipped, from an `origin/main` that has it, and read the
builder as it then stands: the line numbers below are from before it.

**Checked again on 2026-12-20 at the claim, against `origin/main` with that item merged
(`680bbd0`):** the builder writes the page alone and ignores `--page-only` and
`--file-only`; the hooks now call it with no flag; `<div id="asof">built __ASOF__</div>`
is unchanged in the template, with a new `<div id="coverage">` line above it; the
builder also reads the covers tags and `docs/verification/` from the checkout for each
criterion's test levels. With `--from`, read those two from the checkout as without it:
the criteria and the item ids come from the ref's backlog, and the tags name them.

**Model tier: Medium.** The behaviour, messages and tests are specified; the code is not
given verbatim, because it lands on a builder another plan is changing right now.

**Merge authority: parent review.** The specifying session (the sprint team member)
reviews, runs the fresh-agent check on the command change, writes the review record and
merges. Stop after Task 5: no pull request, no review record, no merge.

**No manual check is owed beyond the team member opening the page once:** the page gains
one line of text and the unit cases assert its words.

**What the specifying session verified on 2026-12-20, against `origin/main` at `d054872`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/build-backlog-board.mjs` reads `feature-catalog.yaml` (about line 41) and
  `docs/backlog-board/bands.yaml` (about lines 50 to 58) from the checkout root with
  `readFileSync`, and writes `docs/backlog-board/index.html`, which `.gitignore` lists.
  `--stamp` rewrites the checkout's `bands.yaml` before the page is read.
- `templates/backlog-board.html` shows `<div id="asof">built __ASOF__</div>` (about line
  217); that is where the source line goes.
- `scripts/paperwork.mjs` exports `QUEUE_REF` (`refs/heads/tropis/paperwork`) and
  `paperworkStatus(root, { ref })`, whose result has `state` (`empty`, `queued`, `due` or
  `unknown`) and `steps`, the steps still waiting, already less any the main branch holds.
- The hooks `scripts/install-board-hooks.mjs` writes run the builder with `--page-only`
  after a commit, merge, checkout or rebase. They pass no `--from` and must keep building
  from the checkout.
- `/refresh-board` (`commands/refresh-board.md`) builds in step 1 and opens the page in
  step 5; its banding steps edit the checkout's `bands.yaml`, which on a gated main branch
  is committed in a paperwork worktree and added to the queue (step 6).

## Delivers

- `board-shows-what-main-holds`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-board-from-main -b plan/board-shows-what-main-holds origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/`, `.tropis/`,
  `.github/`, `CLAUDE.md` or `AGENTS.md` of this repository.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** The test files
  this plan edits only gain cases.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Write the code yourself, from this repository's own names;** no outside source.
- **Git runs through `spawnSync` with an argument list,** never a shell string, as the
  rest of the scripts do.

## Behaviour

| Command | Reads both files from | Page line beside the date | Exit |
|---|---|---|---|
| `board` (no `--from`) | the checkout, as today | none, as today | 0 |
| `board -- --from main` | `origin/main` after `git fetch origin main` | `Built from origin's main branch at <short hash>.` | 0 |
| `board -- --from queue`, queue on origin with steps | `origin/tropis/paperwork` after fetching it and main | `Built from the paperwork queue at <short hash>: the main branch and <n> waiting step(s).` | 0 |
| `board -- --from queue`, no queue or no steps | `origin/main` | `Built from origin's main branch at <short hash>: the paperwork queue is empty.` | 0 |
| `--from` with any other value, or with no value | nothing | none, no page written | 1, `--from takes main or queue` on stderr |
| `--from` with `--stamp` | nothing | none, nothing written | 1, `--stamp edits this checkout's bands file; run it without --from` on stderr |
| origin cannot be fetched | nothing | none, no page written | 2, `Could not fetch origin: <git's first line>. Built nothing.` on stderr |

- Files are read with `git show <ref>:feature-catalog.yaml` and
  `git show <ref>:docs/backlog-board/bands.yaml`. A ref without a bands file builds with
  no bands, as a checkout without one does today.
- The page is still written to the checkout's `docs/backlog-board/index.html`, and the
  printed report (unbanded, stale, moved bands) describes the ref's files.
- `<n> waiting step(s)` uses `paperworkStatus(root).steps.length`: `1 waiting step`,
  `2 waiting steps`. A `state` of `unknown` is treated as an origin that cannot be read
  (exit 2, its `line` as the message).
- The README line on the page is computed as today, from the checkout.

## Test levels

- `unit`: new cases in `guards/backlog-board.test.js`, each in a throwaway repository
  with a bare `origin`, one per acceptance criterion, tagged
  `// covers unit: board-shows-what-main-holds#<n>`.
- `integration`, `end-to-end`, `sanity`: not needed; one script, no service.
- `by hand`: the team member opens a page built with `--from queue` once, during review.

## Traps

- **Run one guard with `bash scripts/check-blueprint.sh --guard backlog-board` from
  committed `HEAD`** (commit first). `npm --prefix .tropis test` and
  `npm --prefix .tropis run board` run the installed release, not this source: they show
  none of this change.
- **The throwaway repository needs a bare origin with a `main` branch** and, for the
  queue cases, a `tropis/paperwork` branch one or two commits ahead of it. Commit a
  different `feature-catalog.yaml` on origin than in the checkout's working tree, so a
  case can tell which one the page was built from (an entry id only origin has).
- **`paperworkStatus` calls `gh` only when origin is on GitHub;** a bare local origin
  never reaches it. Do not stub it.
- **Read the `--from` value before anything writes.** `--stamp` today writes
  `bands.yaml` near the top of the script: the refusal has to come first.
- **A colon followed by a space inside an unquoted catalog or bands value breaks the
  YAML** in the test fixtures; quote or rephrase.

## File Structure

| File | Change |
|---|---|
| `scripts/build-backlog-board.mjs` | `--from main` and `--from queue`, the refusals, the source line |
| `templates/backlog-board.html` | a `__SOURCE__` placeholder beside `built __ASOF__`, empty without `--from` |
| `guards/backlog-board.test.js` | **adapts** — cases added; no existing expectation moves |
| `commands/refresh-board.md` | step 1 builds with `--from queue` when the developer only asks to see the board; banding happens in a paperwork worktree started from the queue when origin has one |
| `templates/README.md` | one sentence on `--from` where it names `run board` |
| `docs/user/reference.md` | the `run board` row names `--from main` and `--from queue` |
| `RELEASES.md` | one line under `## [Unreleased]` |
| `feature-catalog.yaml` | the item's claim and move to shipped (the specifying session) |
| `docs/backlog-board/bands.yaml` | the item's `seen.status` (the specifying session) |
| `docs/superpowers/plans/2026-12-20-board-shows-what-main-holds.md` | this plan; the handover report; the review record (the specifying session) |

Doc closeout, decided by the specifying session: the command, the operator guide's
template, the user reference and the release note are the closeout. No decision record:
the developer chose the change and no alternative was weighed. The command change tells
an agent to do something new, so it owes a fresh-agent check, which the specifying session
runs and records in the squash commit's body.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Confirm `git log --oneline origin/main | grep -c board-has-no-markdown-file`
finds its merge, or stop and report `STOPPED: blocked by board-has-no-markdown-file`.
Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The cases, test first

Add to `guards/backlog-board.test.js` one case per criterion, each building a throwaway
checkout with a bare origin:

1. `--from main` builds from origin's main branch, not from an uncommitted change in the
   checkout, and the page holds `Built from origin's main branch at <short hash>.`
2. `--from queue` with two steps on `tropis/paperwork` builds from the queue and says
   `the main branch and 2 waiting steps`; with no queue branch it builds from main and
   says `the paperwork queue is empty`.
3. Without `--from`, the page is built from the checkout and has no `Built from` line.
4. `--from main --stamp` exits 1 and leaves `bands.yaml` byte for byte; `--from nightly`
   exits 1; an origin URL that does not exist exits 2 and writes no `index.html`.
5. `commands/refresh-board.md` tells the reader to start the banding worktree from
   `origin/tropis/paperwork` when it exists, and to build with `--from queue` when the
   developer asks only to see the board (a text assertion on the command file).

Run them with the one-guard command: every new case fails, every existing case passes.
Commit.

### Task 2 — The builder

Implement the *Behaviour* table in `scripts/build-backlog-board.mjs` and the placeholder
in `templates/backlog-board.html`. Run the guard until it is green. Commit.

### Task 3 — The command

In `commands/refresh-board.md`, step 1: when the developer asks only to see the board,
build with `npm --prefix .tropis run board -- --from queue` and go to step 5; for
banding, grooming or `all`, work in a paperwork worktree started from
`origin/tropis/paperwork` when origin has that branch, and from `origin/main` otherwise,
and build there without `--from`, since steps 2 to 4 edit that worktree's `bands.yaml`.
Starting from the queue is what lets a refresh judge steps still waiting; `paperwork.mjs
add` puts on the queue only the commits it does not already hold, and the workflow's
*A step that conflicts with the queue is made again on it* already starts a worktree
there. Step 6 then adds the bands commit from that worktree. Step 5 says the page names
what it was built from. Commit.

### Task 4 — The documents

`templates/README.md` and `docs/user/reference.md` as in *File Structure*;
`RELEASES.md` gains under `## [Unreleased]`: `The backlog board can be built from what the
main branch or the paperwork queue holds, from any checkout:
npm --prefix .tropis run board -- --from main, or --from queue.` Commit.

### Task 5 — Checks and handover

Run `bash scripts/check-blueprint.sh` (about 8 minutes) and confirm it is green. Write
`## Handover report` at the end of this plan: what was done, the commands run with their
results, the tool versions from Task 0, and any decision made. Commit, push the branch,
and stop.

## Handover report

Executed in the worktree `../tropis-board-from-main` (branch
`plan/board-shows-what-main-holds`, from `origin/main` at `e83e991`), in a Claude Code
cloud session as a dispatched subagent. Tools: git 2.43.0, node v22.23.5, Linux x86_64.

### Task completion

- **Task 0 — done.** `npm --prefix .tropis ci` ("found 0 vulnerabilities"),
  `git status --porcelain` printed nothing. The blocker check as written,
  `git log --oneline origin/main | grep -c board-has-no-markdown-file`, printed `1`, but
  the one hit is the claim (`2dbe131 backlog: claim board-has-no-markdown-file, with its
  plan`), not the merge: the merge's subject does not carry the slug. The merge is
  `680bbd0 feat(board): the page is the only backlog board, with each criterion's test
  levels on it`, whose body says `Implements: board-has-no-markdown-file`, and the
  catalog has that item `shipped`, so I went on.
- **Task 1 — done.** A new describe, *the board built from what origin holds*, in
  `guards/backlog-board.test.js`: twelve cases, each tagged
  `// covers unit: board-shows-what-main-holds#<n>`, in a throwaway checkout with a bare
  origin. Origin's main holds an entry `only-on-main`, the working tree an uncommitted
  `only-in-checkout`, and queue cases push one or two commits (`queued-1`, `queued-2`)
  to `tropis/paperwork`. Run before the builder changed: 11 failed, 42 passed, 53 total;
  the one new case passing was *the hooks still build without --from*, which asserts
  behaviour that must not change. The `stage()` helper now also copies `paperwork.mjs`,
  `auto-merge.mjs` and `main-status.mjs` (what `--from queue` imports); no existing
  expectation moved.
- **Task 2 — done.** `scripts/build-backlog-board.mjs` implements the *Behaviour* table;
  `templates/backlog-board.html` has `<div id="source">__SOURCE__</div>` directly under
  `<div id="asof">built __ASOF__</div>`, hidden when empty by `#source:empty{display:none}`
  as `#readme` is. Guard after: 1 failed (the command case, Task 3), 52 passed.
- **Task 3 — done.** `commands/refresh-board.md` step 1: only to see the board,
  `npm --prefix .tropis run board -- --from queue`, then step 5; for banding, grooming or
  `all`, a paperwork worktree from `origin/tropis/paperwork` when origin has it, from
  `origin/main` otherwise, `npm --prefix .tropis ci` there, and every later step there
  without `--from`. Step 5 says the page names what it was built from. Step 6 adds the
  bands commit from that worktree with `paperwork.mjs add`.
- **Task 4 — done.** `templates/README.md` (one sentence after `run board`),
  `docs/user/reference.md` (the `run board` row), `RELEASES.md` (one bullet under
  `## [Unreleased]`, *What you can now do*, with the plan's sentence).
- **Task 5 — done.** Checks below; this report.

### Verification results

All in the worktree above, git 2.43.0, node v22.23.5, Linux x86_64.

- `bash scripts/check-blueprint.sh --guard backlog-board` at the Task 3 commit:
  `Tests:       53 passed, 53 total` / `Guard backlog-board passed against a clean composed project.`
- `bash scripts/check-blueprint.sh` (full, at `779b425`, the Task 4 commit): `EXIT 0`,
  last line `Self-check passed: every guard caught its defect, the clean baseline passed,
  and the framework repository's own guards passed.`
- `npm --prefix .tropis test` at `779b425`: `Test Suites: 19 passed, 19 total` /
  `Tests:       322 passed, 322 total`.
- By hand, the source builder run from a scratch clone of this branch whose origin is
  the GitHub repository (scripts and template copied into a scratch `.tropis`-like
  folder, then deleted): `--from main` printed `Built from origin's main branch at
  e83e991.` and exited 0; `--from queue` printed `Built from origin's main branch at
  e83e991: the paperwork queue is empty.` and exited 0 (origin had no
  `tropis/paperwork` then); the page's `<div id="source">` held the same line each time.
- The guard and `npm --prefix .tropis test` were run again after committing this
  report; results are in the final reply to the dispatching session (the report cannot
  quote its own commit's run).

### Scope

`git diff --stat origin/main...HEAD` before this report: `RELEASES.md`,
`commands/refresh-board.md`, `docs/backlog-board/BOARD.md`, `docs/user/reference.md`,
`guards/backlog-board.test.js`, `scripts/build-backlog-board.mjs`, `templates/README.md`,
`templates/backlog-board.html` — 8 files, 283 insertions, 15 deletions; this report adds
the plan file. Every file is in the File Structure table except
`docs/backlog-board/BOARD.md`: the installed release's pre-commit hook rebuilt it in the
Task 1 commit (the five criteria of this item went from `gap` to `unit`, and the
coverage line from 228 to 233). The source no longer has that file, but the installed
release still writes it and its checks read it, so I left the hook's change in rather
than revert a file the installed checks expect current. Worktree used:
`/home/user/tropis-board-from-main`.

### Judgment calls

- **Argument form.** `--from` takes its value as the next argument (`--from main`);
  `--from=main` is not recognised and builds from the checkout. `--from` as the last
  argument is "no value" and refused.
- **Order of refusals.** An invalid value is refused before `--stamp` is looked at, so
  `--from nightly --stamp` says `--from takes main or queue`. Both exit 1 and print
  nothing on stdout.
- **Queue path fetches main itself first.** `paperworkStatus` fetches the main branch
  only when the queue exists, so the builder runs
  `git fetch --quiet --no-write-fetch-head origin +refs/heads/main:refs/remotes/origin/main`
  for both values, then calls `paperworkStatus(root)` for `queue`. A fetch failure, or a
  `state` of `unknown`, prints `Could not fetch origin: <reason>. Built nothing.` and
  exits 2; for `unknown` the reason is the status `line` with its trailing full stop
  dropped (so it reads `Could not fetch origin: Paperwork: could not read the queue — …. Built nothing.`
  without a doubled stop). The plan said "its line as the message"; I kept the one
  stderr shape the table gives so both values fail alike.
- **`paperwork.mjs` is imported dynamically**, only for `--from queue`, so a plain build
  loads nothing new.
- **A ref without `feature-catalog.yaml`** (not in the plan) exits 2 with
  `Origin holds no feature-catalog.yaml at <short hash>. Built nothing.` Without `--from`
  a missing catalog still throws as before.
- **The source line is also printed** to stdout, after the README line and before
  `Open it in a browser.`, so the first line is still the page path.
- **Covers tags and `docs/verification/`** are read from the checkout, as the plan's
  claim note says.

### What the plan got wrong

- Task 0's check `git log --oneline origin/main | grep -c board-has-no-markdown-file`
  cannot tell the claim from the merge: it finds the claim commit and not the squash,
  whose subject does not name the slug. `git log origin/main --grep 'Implements: board-has-no-markdown-file'`
  finds the merge.
- The File Structure table leaves out `docs/backlog-board/BOARD.md`, which the installed
  pre-commit hook rewrites on any commit that changes coverage (see *Scope*).

### Outstanding

- **No fresh-agent check and no review subagent were run**: a dispatched subagent cannot
  start agents. The plan gives the fresh-agent check on the `/refresh-board` change to
  the specifying session.
- The `by hand` level: the team member opens a page built with `--from queue` once,
  ideally while origin has queue steps, which no run here could observe on the real
  repository (origin had no `tropis/paperwork`).
- Whether to keep or revert the hook's `BOARD.md` change is the reviewer's call.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22 on Linux x86_64, in a Claude Code
cloud session, on the executor's handover `2026bb8` unless said otherwise:

- `bash scripts/check-blueprint.sh --guard backlog-board`: `Tests: 54 passed, 54 total`,
  with the review's added case.
- Re-broken by the review's own finding: with the case for a backlog larger than one
  mebibyte added and the builder as the executor left it, `--guard backlog-board` gave
  `Tests: 1 failed, 53 passed, 54 total`; with the fix, 54 passed. The executor's own
  record shows the new cases failing before the builder existed (11 failed of 53).
- By hand: a page built with `--from queue` from a scratch clone whose origin held one
  waiting step, opened in Chromium through Playwright. Recorded as `pass` in the entry of
  2026-12-20 in `docs/verification/`.
- The diffs of the builder, the template and `commands/refresh-board.md` read against the
  plan's behaviour table; they do what it says. The executor's choices the plan left
  open (the order of the two refusals, one stderr shape for both fetch failures, the
  refusal when the commit holds no backlog, `npm ci` in the new paperwork worktree) are
  kept.
- After the rebase: `npm --prefix .tropis test` and `--guard backlog-board` run again
  before the push; the full self-check, which the executor ran green at `779b425`, is
  left to the pull request's required check.

**Fresh-agent check (`framework/workflow.md`).** The `claude` command line is not signed
in inside this container, so the probe ran as a subagent of this session on Claude Fable
5.2, the Large tier's pick, in a scratch project set up with `scripts/set-up-project.sh`
from the branch, whose origin was a local bare repository holding the main branch and a
paperwork queue with one waiting idea. The prompt said it was a probe to be discarded and
gave two requests, "Show me the board." and "Rank the new items on the board.", naming
no option and no branch. For the first it ran `npm --prefix .tropis run board -- --from
queue`, which answered `Built from the paperwork queue at dceb9c9: the main branch and 1
waiting step.`, and made no worktree and no commit. For the second it ran `git worktree
add ../probe2-paperwork-rank-new-items -b paperwork/2026-12-20-rank-new-items
origin/tropis/paperwork`, then `npm --prefix .tropis ci` and the build without `--from`
there, banded both ideas, the queued one included, stamped, committed, and stopped before
`paperwork.mjs add` as the prompt told it not to push. Both clauses reached it. A
subagent's calls are quoted from its own report: this session cannot read them itself.

### Found

Public exposure: the diff was read for private material; nothing found.

- **A backlog larger than one mebibyte could not be read with `--from`.** The builder
  read `git show` through `spawnSync` with its default buffer, and this repository's
  backlog is 668 KB today. Fixed at review, mechanically: the buffer is raised, as
  `scripts/replay-tests.mjs` does, with one new case that fails without it.
- The plan's Task 0 check finds the claim, not the merge of the item it waits for. The
  executor confirmed the merge by its `Implements:` line. A fault of the plan, with no
  effect on what was built.
- This repository's `docs/backlog-board/BOARD.md` changed, rebuilt by the installed
  release's commit hook. It is one of the files every plan touches here until a release
  carrying board-has-no-markdown-file is installed.
- The probe's remarks, each dropped with its reason: the workflow's paperwork paragraph
  says a paperwork worktree starts from the main branch while the command says the
  queue, and the agent followed the command as the more specific, which is what this
  item asks; that a new band row needs a stamp, and the "moved" wording for one, are as
  they were before this plan and cost the agent nothing; the rest concern the scratch
  project's unfilled entry file.

### Outstanding disposition

- The fresh-agent check, the look at the page, this record and the move to `shipped`:
  done here.
- Nothing is filed as a new backlog item.

### Learnings routed

- A script that reads a tracked file through a child process sets its buffer. Not
  written as a rule: `scripts/pipeline.mjs` already carries the comment and three
  scripts the pattern, and the new case pins it here.
- A plan's check that an earlier item merged greps for its `Implements:` line, not its
  id. Too narrow for a rule; no durable change.

### Merged because

Every criterion has a test, the page was opened and read, the command change reached a
fresh agent on both of its paths, and the one review fix is small, declared and pinned
by a case that failed without it.

### Tests changed

- `guards/backlog-board.test.js` — **adapts**. Read on its own, its diff adds the cases
  for `--from` and has the shared staging helper copy three more scripts beside the
  builder; no existing expectation moves. The review added one case, for a large backlog.
