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
