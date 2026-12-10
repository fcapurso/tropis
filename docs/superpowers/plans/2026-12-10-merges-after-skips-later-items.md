# A plan never merges after a backlog item ordered after its own — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the overlap check's claim never writes into a plan's `Merges after` a backlog
item that is ordered after the plan's own item — one that names it in `after` or
`blockedBy`, directly or through other backlog items — and prints why it left that item
out. A sprint's team member does not start (and so does not claim) its backlog item while
an item it is after, directly or through others, is still being worked on: `sprint.mjs
wait` waits for those as it waits for what the item is blocked by.

**Backlog item:** `merges-after-skips-later-items` in `feature-catalog.yaml` (type bug).
No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a plan's wait at merge can no longer
point at a backlog item that is itself waiting for the plan.

**Model tier: Medium.** The behaviour and every printed line are given verbatim; the
executor writes the two functions and the test cases Tasks 1–3 list, against the
existing test helpers.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check the `framework/workflow.md` change owes, moves the backlog item to
`shipped` on this branch and merges. Stop after Task 5. Do not open a pull request, edit
`feature-catalog.yaml` or merge.

**No manual check is owed:** nothing has a screen; the guards drive both scripts.

## Why

In one adopter's sprint, item L was designed to follow item E (`after: [E]`). L was
claimed while E was being built; E's own claim came later, saw L in `building` sharing a
file, and wrote `**Merges after:** L` into E's plan. L in turn waited for E (its order and
its code), so E's `plan-overlap.mjs --wait` could never end: L had to be parked back to
`shaped` by hand before E could merge.

Two things let it happen, and this plan closes both:

1. `overlaps()` in `scripts/plan-overlap.mjs` compares with every `building` item and
   never asks how the two are ordered.
2. `sprint.mjs wait <id>` waits only for `blockedBy`, so a team member whose item only
   says `after` starts at once and claims before the item it follows has shipped.

## What the specifying session verified on 2026-12-10, against `origin/main` at `c42a400`

- `scripts/plan-overlap.mjs` exports `BOOKKEEPING`, `sharedFiles`, `overlaps(catalog,
  planPath, planText, readPlan)` → `{ found, unreadable }`, and `waitForPlans`. `claim()`
  prints `Overlaps <id> (<plan>): <files>` per found item, then writes `Merges after`
  with `withMergesAfter` and prints `Merges after: <ids> — written to|already in <plan>.`
  With nothing found it prints `No overlap: <plan> shares no file with a plan in
  building.` The plan's own ids come from `deliversIds(planText, planPath)`
  (`scripts/plan-binding.js`).
- `rules/catalogs.md`, *Order and supersession*: `after` — follows another in a designed
  sequence; `blockedBy` — starting early would not work. `guards/catalog-entries.test.js`
  refuses a cycle through `blockedBy` and `after`, so the closure below is finite on a
  valid backlog (still guard against cycles with a visited set).
- `scripts/sprint.mjs`: `wait(ctx, opts, print)` (around line 1128) reads the backlog
  each interval, waits for each `blockedBy` not shipped, returns exit 3 `PARKED: depends
  on <id>` when a blocker is dropped or marked parked/stopped in the sprint, exit 0
  `Sprint: <id> can start — nothing it is blocked by is still open.`, exit 5 with `Still
  waiting: <id> is blocked by <ids>, which has|have not shipped.` under `--once`, and
  prints `Sprint: <id> waits for <ids> to ship.` once. `readSprint(root, env).sprint`
  is the sprint record or null; its `entries` is a list of `{ id, ... }`. `teamMarks`
  gives the marks. `runMember` calls `wait` before starting a command-line team member.
- `brief()` (around line 1024) and `COMMAND_LINE_NOTE` (around line 438) say "the wait for
  what it is blocked by" / "Everything this entry is blocked by has shipped already";
  `guards/sprint.test.js` asserts the brief's text (`describe('brief')`, the `BRIEF`
  template).
- `framework/workflow.md`, *Delivering a backlog item* step 0, starts the wait only "If
  the backlog item is `blockedBy` one that has not shipped". *Plans that touch the same
  files*, first bullet, describes the claim.
- `RELEASES.md` `## [Unreleased]` reads `_Nothing yet._`.

## Decided by the specifying session

- **"Ordered after the plan's item" means: the other item reaches one of the plan's own
  ids by following `after` and `blockedBy`, any number of steps**, through items of any
  status. That is exactly "directly or through others" in the criterion.
- **Left out only when it would have been named.** An item ordered after and sharing no
  file is not mentioned. One ordered after and sharing a file is printed as left out and
  never written; the rest of the claim is unchanged. An id already in the plan's
  `Merges after` stays (a session may add, never remove).
- **The sprint wait counts `after` only while the item is being worked on.** `after`
  says starting early would still work, so an item it is after that nobody is building
  must not hold a team member forever. The wait waits for every item the entry is after,
  directly or through others (following `after` and `blockedBy`), that is not shipped
  and not dropped and either is `building` on origin or is in the current sprint and not
  marked parked or stopped. Such an item parked, stopped or dropped is no longer waited
  for and never yields `PARKED` — only a `blockedBy` blocker does, as today. With no
  sprint under way, only `building` items count.
- **Wording, verbatim** (`<a>` lists ids joined by `, `):
  - claim, per item left out: `Leaves out <id> (<plan>): it is ordered after <own>, so it merges after this plan, not this plan after it.` where `<own>` is the plan's own id it reaches (the first in Delivers order).
  - wait, printed once: `Sprint: <id> waits for <a> to ship.` — the blockers and the
    items it is after together, blockers first, no duplicates.
  - wait, exit 0: `Sprint: <id> can start — nothing it is blocked by or after is still open.`
  - wait `--once`, exit 5: `Still waiting: <id> is blocked by or after <a>, which has|have not shipped.`
  - the brief: `from the wait for what it` / `is blocked by or after to the merge: ...`
    (only the words "or after" are added; rewrap nothing else).
  - `COMMAND_LINE_NOTE`: `Everything this entry is blocked by or after has shipped already, so skip the wait for it.` keeping the same line breaks as far as the 90-column width allows.

---

## Delivers

merges-after-skips-later-items

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-merges-after -b plan/merges-after-skips-later-items origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Change an
  existing test's expected text only where this plan changes the line it asserts.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan:** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as in the backlog item)

1. The overlap check's claim does not name in Merges after an item that is after the
   plan's own item, directly or through others, and says why it left it out.
2. A sprint does not claim an item before every item it is after has shipped.
3. Tests cover both.

Tag each test that covers a criterion with a comment
`// covers unit: merges-after-skips-later-items#<n>` (or `integration` for a test that
runs git in a real repository, as the sprint `wait` tests do). The catalog guard refuses
a criterion number past 3.

## File Structure

| Path | Change |
|---|---|
| `scripts/plan-overlap.mjs` | Modify: `orderedAfter`, `overlaps` returns `later`, `claim` prints it |
| `guards/plan-overlap.test.js` | Modify: cases for Task 1 |
| `scripts/sprint.mjs` | Modify: `wait` counts items the entry is after; brief and note wording; header comment |
| `guards/sprint.test.js` | Modify: cases for Task 2; brief and wait lines |
| `framework/workflow.md` | Modify: step 0 and the claim bullet |
| `RELEASES.md` | Modify: one line under Unreleased |

## Task 1 — the claim leaves out a later item

In `scripts/plan-overlap.mjs`:

1. Export `orderedAfter(catalog, ownIds)`: returns a `Map` from each catalog id whose
   chain of `after` and `blockedBy` reaches an id in `ownIds` (not counting the own ids
   themselves) to the own id it reaches. Non-array or missing fields count as empty;
   ids absent from the catalog are skipped; a visited set prevents looping.
2. In `overlaps`, compute it once from `deliversIds(planText, planPath)`. An entry in the
   map that shares files goes to a new `later: Array<{id, plan, files, after}>` (where
   `after` is the own id it reaches) instead of `found`. Update the JSDoc.
3. In `claim`, print each `later` line (wording above) before the `found` lines; the
   rest is unchanged, so when only later items overlap it prints `No overlap: ...` after
   them and leaves the plan byte for byte.
4. Update the file's header comment for `--claim` in one sentence.

Tests in `guards/plan-overlap.test.js`, `describe('--claim')`, using `stage`, `put`,
`catalog`, `plan`, `HEADER`, `P` and `run` as the neighbouring tests do:

- a: own item `b`; `a` building with `after: ['b']` and a plan sharing `src/x.js` →
  stdout contains the exact `Leaves out a (...)` line, `No overlap`, and the plan has no
  `Merges after`.
- b: through others — `a` building with `blockedBy: ['m']`, `m` shaped with
  `after: ['b']` → left out, line names `b`.
- c: `a` later and `c` building, unordered, both sharing → `Merges after:** c` only.
- d: unit test of `orderedAfter` on a small catalog with a cycle-free chain and an
  unknown id.

## Task 2 — the sprint waits for what the item is after

In `scripts/sprint.mjs`, `wait`:

1. Read the sprint record once per loop (it already reads marks from it). Compute the
   items the entry is after, directly or through others, following `after` and
   `blockedBy` from the entry; drop the entry's own direct `blockedBy` (handled as
   today) and any id not in the backlog.
2. Keep the existing blocker loop unchanged. Then add to `open` each of those items not
   already in it that is not shipped, not dropped, not marked parked or stopped, and is
   `building` or in `sprint.entries`.
3. Use the wording above for the three lines. Update the `wait` comment and the
   header's `sprint.mjs wait` usage lines to say "blocked by or after".
4. Change the brief and `COMMAND_LINE_NOTE` wording as above.

Tests in `guards/sprint.test.js`, using `makeWorld`, `makeClone`, `run`, `spawnScript`,
`publish`, `entry`, `row` as the `wait` tests do:

- e: `after-only`: `first` building, `next` with `after: ['first']` → `wait next --once`
  exits 5 with the exact Still waiting line; after publishing `first` shipped it exits 0
  with the new can-start line.
- f: an `after` item that is shaped and not in a sprint (or no sprint) does not hold the
  wait: exit 0 at once.
- g: in a started sprint holding `first` (shaped) and `next` (`after: ['first']`), `next`
  waits; after `mark first parked ...` it exits 0, not 3.
- h: through others: `next` `after: ['mid']`, `mid` shaped not in sprint with
  `blockedBy: ['first']`, `first` building → waits, naming `first`.
- Update the existing expected lines that this plan rewords (the can-start lines, the
  `--once` line, and the `BRIEF` template). Nothing else in them changes.

## Task 3 — the documents

`framework/workflow.md`:

- *Delivering a backlog item*, step 0: "If the backlog item is `blockedBy` or `after` one
  that has not shipped, run ... It ends when everything the backlog item is blocked by
  has shipped, and every backlog item it is after, directly or through others, has
  shipped or is no longer being worked on, and has no time limit." Keep the rest.
- *Plans that touch the same files*, first bullet: after "writes `**Merges after:** <id>`
  into the plan's header." add: "It leaves out, and says so, a backlog item ordered after
  the plan's own through `after` or `blockedBy`, directly or through others: that one
  merges after this plan, never this plan after it."

`RELEASES.md`: replace `_Nothing yet._` under `## [Unreleased]` with a `### Smaller
corrections` heading and the line: `- A plan no longer waits at merge for a backlog item
that is itself ordered after the plan's own, and a sprint's team member waits for the
items its backlog item is after, not only for its blockers.` (If another plan has
already added the heading, add the line under it.)

## Task 4 — verification

Commit first; then:

- `bash scripts/check-blueprint.sh --guard plan-overlap`
- `bash scripts/check-blueprint.sh --guard sprint`
- `bash scripts/check-blueprint.sh` (the full self-check)
- `git diff --stat origin/main...HEAD` lists only the File Structure files and the plan.

Re-break once: temporarily make `orderedAfter` return an empty map, run the
plan-overlap guard, confirm cases a and b fail, and drop that change.

## Task 5 — the handover report

Append `## Handover report` to this plan: what was done per task, the commands run and
their result lines, the re-break, deviations, the source worked from, and Outstanding
(fresh-agent check, move to shipped, merge). Commit and push the branch. Stop.

## Traps

- `sprint.test.js` wait tests start real processes; keep each new waiting test under the
  existing 30 s timeout and use `--once` where the case allows.
- The `wait` command must keep working with no sprint under way (`readSprint` returns a
  null sprint).
- Do not let an `after` item produce `PARKED`: only a `blockedBy` blocker parks.
- `guards/catalog-entries.test.js` is the installed release's backlog check, not a test
  to change here.

## Handover report

**Task 1.** `orderedAfter` exported from `scripts/plan-overlap.mjs`; `overlaps` returns
`later`; `claim` prints the `Leaves out` line before the `Overlaps` lines. Four cases
(a to d) in `guards/plan-overlap.test.js`; its `catalog` helper now writes `after` and
`blockedBy`.

**Task 2.** `wait` in `scripts/sprint.mjs` follows `after` and `blockedBy` from the
entry and waits for items that are building or in the sprint and not shipped, dropped,
parked or stopped; only a `blockedBy` blocker parks. Wording changed as the plan gives.
Four cases (e to h) in `guards/sprint.test.js`; the can-start, `--once` and `BRIEF`
lines updated. The note in `guards/team-member-cli.test.js` also asserts
`COMMAND_LINE_NOTE` and had to change with it (not in the plan's file list).

**Task 3.** `framework/workflow.md` step 0 and the claim bullet; `RELEASES.md` line.

**Task 4.** `bash scripts/check-blueprint.sh --guard plan-overlap`: 31 passed.
`--guard sprint`: 61 passed. Full self-check: "Self-check passed: every guard caught its
defect, the clean baseline passed, and the framework repository's own guards passed."
(its first run failed on `team-member-cli`, fixed as above). Re-break (`orderedAfter`
returning an empty map): 4 failed, 27 passed, including cases a and b; dropped.

**Deviations.** `guards/team-member-cli.test.js` edited (above). `docs/backlog-board/BOARD.md`
is regenerated by the commit hook (criterion coverage 61 to 64, the item's three
criteria now unit, integration, unit) and is in the diff. Case tags use `unit` for the
claim cases that spawn the script, as the neighbouring tests do.

**Source worked from.** None; written against this repository's own names.

**Outstanding.** Fresh-agent check for the `framework/workflow.md` change, move of
the backlog item to `shipped`, merge.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22.23.5, git 2.43, Linux x86_64).

- `bash scripts/check-blueprint.sh --guard sprint`: `Guard sprint passed against a clean composed project.` (61 tests).
- `bash scripts/check-blueprint.sh --guard plan-overlap`: `Guard plan-overlap passed against a clean composed project.` (31 tests).
- Re-broken: a throwaway commit making the sprint wait never count an item the entry is after, then `--guard sprint`: `Tests: 3 failed, 58 passed, 61 total`. The commit was dropped. The executor's re-break of `orderedAfter` (4 failed of 31) is in the handover.
- `bash scripts/check-blueprint.sh` after rebasing on `origin/main`: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- `git diff --stat origin/main...HEAD`: the File Structure files, the plan, `guards/team-member-cli.test.js` (see Found), the backlog and the board.
- Fresh-agent check of the two `framework/workflow.md` clauses: a general-purpose subagent on Claude Opus 5.5 (the standalone `claude` 2.1.341 is not signed in inside this cloud container), Linux x86_64, given only a scratch copy of the branch at `/tmp/probe` whose installed workflow and two scripts were replaced by the source ones, told the output was a probe to be discarded. Its calls were Reads of `AGENTS.md`, the workflow, `sprint.mjs` and `plan-overlap.mjs`. On an invented pair of items, it answered that a team member whose item is `after` one building in the sprint runs `sprint.mjs wait` first and starts once that one ships, is dropped, parked or stopped; that the earlier item's claim leaves the later one out of `Merges after`, quoting the `Leaves out ...` line; and that an `after` item that is shaped and in no sprint does not hold the wait. It found what the change intended. It noted that step 0's first sentence ("`after` one that has not shipped") reads stricter than the wait it describes; the next sentence and the command settle it, so the wording stays.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; the tests use invented ids; nothing.

`guards/team-member-cli.test.js` asserts `COMMAND_LINE_NOTE` verbatim and was missing from the plan's File Structure; the executor updated its four expected lines, which is the edit the wording change demands.

Two mechanical fixes by the reviewer, on the branch: the sprint wait stopped following the chain at an item that has shipped or been dropped (`after` stays on a shipped item, so an old item's order would otherwise reach a current one); and lines the new wording pushed past the documents' width in `framework/workflow.md` and the two scripts' header comments were rewrapped. Both guards were re-run after them.

### Outstanding disposition

- The handover's Outstanding (fresh-agent check, move to shipped, merge): done here.

### Learnings routed

The plan's file list missed a guard that asserts a script's text verbatim; `rules/planning.md`, *The File Structure table is a claim about the repository*, already asks for a grep of what consumes a changed shape, and the plan's author did not grep the old sentence. No durable change beyond the two workflow clauses.

### Merged because

Both guards go red without the change and green with it, the diff is the plan's plus one guard that asserts the changed text, the full self-check passes, and a fresh agent applied both new workflow clauses correctly.
