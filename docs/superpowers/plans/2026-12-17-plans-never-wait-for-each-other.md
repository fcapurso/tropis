# Two plans in flight never end up waiting for each other — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `plan-overlap.mjs --claim` never writes a `Merges after` that closes a loop:
it leaves out a plan in `building` whose own `Merges after` already reaches the claimed
plan's item, directly or through other plans in `building`, and says so. And
`plan-overlap.mjs --wait` never waits on a loop: when a plan it waits for merges after
this plan in turn, directly or through others, it stops at once with a `STOPPED` line
naming the plans.

**Backlog item:** `plans-never-wait-for-each-other` in `feature-catalog.yaml` (type bug,
three criteria). Raised by first-adopter's upstream flush of 2026-12-17: a team member
claiming a plan was told to merge after a plan that already merged after it, saw the loop
and left the line out by hand. It extends `merges-after-skips-later-items` (shipped),
which taught the claim to leave out an item ordered after the plan's own through the
backlog's `after` and `blockedBy`.

**One plan:** what becomes true is one sentence — two plans in flight never end up
waiting for each other to merge. The claim stops the loop being written; the wait stops
one already written, or written by hand, from hanging.

**Model tier: Medium.** Interfaces, messages and test cases are given; the code is
written against the repository's own.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check, writes the review record, moves the backlog item to `shipped` and merges. Stop
after Task 4: no pull request, no review record, no edit of `feature-catalog.yaml`,
`docs/backlog-board/bands.yaml` or `docs/backlog-board/BOARD.md` by hand, no merge.

**Manual check owed:** none. Nothing here has a screen; the behaviour is a command's
answer, covered by tests against a temporary project and a bare origin.

**What the specifying session verified on 2026-12-17, against `origin/main` at `1962eda`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/plan-overlap.mjs` exports `BOOKKEEPING`, `sharedFiles`, `orderedAfter`,
  `overlaps` and `waitForPlans`. `orderedAfter(catalog, ownIds)` follows only each
  entry's `after` and `blockedBy`. `overlaps` reads each `building` entry's plan inside
  its compare loop and never looks at that plan's `Merges after`.
- `waitForPlans` reads only this plan's `Merges after` and each id's status on
  `origin/main`'s `feature-catalog.yaml`; it never reads another plan. With no
  `--timeout`, two plans each naming the other wait forever, as the item reports.
- `scripts/plan-binding.js` exports `mergesAfterIds(markdown)` (ids, never throws) and
  `deliversIds(markdown, plan)` (`[]` for `None.`; throws naming the plan on a token
  that is not an id).
- `guards/plan-overlap.test.js` builds claim projects with `stage()`, `put()`, `plan()`
  and `catalog()`, and wait projects with `waitProject({ status, header })`, whose own
  plan `P('mine')` delivers `None.` and whose origin catalog holds only `a`. `plan()`'s
  `header` option takes the header text whole.
- No backlog item is `building` on `origin/main` today, so the claim of this plan finds no
  overlap.

**Decided by the specifying session:**

1. **One graph of "merges after", for both commands.** An edge runs from an item to each
   item it must merge after. For the claim, the edges are the backlog's `after` and
   `blockedBy` (as today) plus, for every other item in `building`, the ids in its plans'
   `Merges after`. For the wait, the edges are only the plans' `Merges after` of items
   `building` on origin: that is what `--wait` itself waits on, and a backlog order does
   not hold a merge.
2. **Only items in `building` lend their plan's edges.** A plan whose item is shaped,
   shipped or dropped is not waiting on anything, so a chain through it is no loop.
3. **`orderedAfter` gains an optional third argument**, `planEdges`, a `Map` from an id
   to the ids its plans merge after, defaulting to an empty map. Its return value is
   unchanged: a `Map` from each item that reaches an own id to the own id it reaches.
   With two arguments it behaves exactly as today.
4. **The claim's message names which route.** An item reached through the backlog alone
   (`orderedAfter(catalog, ownIds)` has it) keeps today's line, byte for byte. One reached
   only with plan edges prints:
   `Leaves out <id> (<plan>): its plan merges after <own>, directly or through other plans in building, so it merges after this plan, not this plan after it.`
   `overlaps` returns it in `later` with a new field `via: 'plan'` (and `via: 'order'` for
   the others).
5. **`overlaps` reads each `building` entry's plans once**, before comparing, so the plan
   edges are known when the first entry is compared. An unreadable plan is still reported
   once in `unreadable` and lends no edge.
6. **The wait checks for a loop on every pass where something is still building**, before
   the `--once` and `--timeout` checks, so `--once` and a wait with no limit both stop.
   It reads each `building` item's plans from the branch it already reads the catalog
   from (`git show <branch>:<plan>`); a plan it cannot read there lends no edge and
   is not an error. The own ids are `deliversIds` of this plan's local text; a plan that
   delivers nothing can be in no loop.
7. **The `STOPPED` line**, printed alone, exit 3:
   `STOPPED: plans waiting on each other — <own> (<this plan>) merges after <p0> (<its plan>), which merges after <p1> (<its plan>), which merges after <own>.`
   with one `which merges after <id> (<its plan>)` per link between, where `<own>` is the
   own id the chain reaches, `<this plan>` is the plan path as given on the command line,
   and each `<its plan>` is the first plan path in that item's `refs` that ends in `.md`
   and contains `/plans/` (the same test `overlaps` uses). `<p0>` is the first id, in this
   plan's `Merges after` order, that is still building and starts a loop; the chain is a
   shortest one (breadth first, ids visited in the order their plans list them).
8. **What the session does with it** is the workflow's: report the line and stop. The
   rule *A session may add to `Merges after`, never remove from it* stays; which plan gives
   way is the developer's call, as the item's own discovery showed.
9. **No decision record.** This is a defect in the overlap check FW-087's arc built; the
   workflow sentence, the operator-guide sentence and the release note are the closeout.

## Delivers

`plans-never-wait-for-each-other`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-plans-wait -b plan/plans-never-wait-for-each-other origin/main` |

## Global Constraints

- **Edit the source** only: the files in *File Structure*. Touch nothing under
  `.claude/`, `.cursor/`, `.tropis/` or `.github/`, nor `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** The existing
  test file this plan edits is marked below; keep to the mark: no existing expectation
  moves.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the backlog item sets them)

1. The check at claim leaves out a plan in building whose Merges after already names an
   item the claimed plan delivers, and says so as it does for one ordered after it.
2. The wait before merging stops with a STOPPED line naming the plans when those it waits
   for merge after it in turn, directly or through others, instead of waiting.
3. Tests cover both cases.

## Test levels

- `unit`: new cases in `guards/plan-overlap.test.js` run the script from a temporary
  project for the claim, and against a bare origin for the wait, as its existing cases
  do; one case calls `orderedAfter` directly.
- `integration`, `end-to-end`, `sanity`: not needed; the script talks only to git, which
  the unit cases already run for real.
- `by hand`: none; nothing has a screen.

## The change

### `scripts/plan-overlap.mjs`

- Header comment: in the `--claim` paragraph, after the sentence about an item ordered
  after the plan's own, add that one whose plans in `building` already merge after the
  plan's own, directly or through other plans in `building`, is left out the same way.
  In the `--wait` paragraph, add that when an item it waits on merges after this plan in
  turn, through the `Merges after` of plans in `building` on origin, it prints
  `STOPPED: plans waiting on each other — …` and exits 3 at once, `--once` included.
- `orderedAfter(catalog, ownIds, planEdges = new Map())`: the edges followed from an
  entry `e` are `[...ids(e, 'after'), ...ids(e, 'blockedBy'), ...(planEdges.get(e.id) ?? [])]`.
  An id in `planEdges` that the catalog lacks is skipped like any other. Update its doc
  comment.
- `overlaps`: first pass over `building` entries that are not own, reading each plan ref
  once (`readPlan`), recording unreadable ones, and building `planEdges` from
  `mergesAfterIds` of each readable plan (union per id). Then
  `const after = orderedAfter(catalog, ownIds, planEdges)` and
  `const byOrder = orderedAfter(catalog, ownIds)`. Second pass compares as today, using
  the texts already read; a `later` item gets `via: byOrder.has(id) ? 'order' : 'plan'`.
  Update the doc comment's return type.
- `claim`: print decision 4's line for `via: 'plan'`, today's for `via: 'order'`.
- New exported pure function `waitLoop(catalog, ownIds, startIds, readPlan)`: returns
  the shortest chain `[p0, …, pn, own]` (ids) from the first of `startIds` that reaches
  an own id, or `null`. Edges are `mergesAfterIds` of the plans (`readPlan(ref)`, `null`
  skipped) of entries whose `status` is `building` and are not own; it follows only into
  ids that are such entries or own ids; it does not loop on a cycle that excludes own ids.
- `waitForPlans`: after `pending` is computed and is not empty, compute own ids with
  `deliversIds(text, opts.plan)` (a throw is `fail` with its message, exit 2), then
  `waitLoop(catalog, ownIds, pending, (ref) => …git show <branch>:<ref>…)`. On a chain,
  print decision 7's line and return 3. Then `--once` and the timeout as today.

### `guards/plan-overlap.test.js` — **adapts**: new cases and a widened `waitProject` helper; no existing expectation moves

- `waitProject({ status, header = '**Merges after:** a', delivers = 'None.', entries, plans = {} })`:
  `entries` defaults to `[{ id: 'a', status }]`; the own plan is written with
  `delivers`; for each `[id, text]` of `plans`, `put(clone, P(id), text)` before the
  commit. Existing callers are unchanged.
- New describe `a plan in building that already merges after the plan's own`, each case
  with `// covers unit: plans-never-wait-for-each-other#1`, its projects built with
  `stage()` and `put()` as the `ordered after` describe does, the claiming plan
  `P('b')` delivering `b` and listing `src/x.js`:
  - **is left out, with the reason, and not written:** catalog `a` building refs `P('a')`,
    `b` building refs `P('b')`; `P('a')` lists `src/x.js` with header
    `**Merges after:** b`. Exit 0; stdout contains decision 4's line for `a`, `P('a')`
    and `b`; stdout matches `/No overlap/`; `P('b')` byte for byte unchanged.
  - **is left out when the chain runs through another plan in building:** `a` building
    (plan lists `src/x.js`, merges after `c`), `c` building (plan lists `src/y.js`,
    merges after `b`), `b` building. stdout contains `Leaves out a (`, the plan is
    unchanged.
  - **a chain through an item not in building is no loop:** as the case before, but `c`
    is `shaped`. `P('b')` now contains `**Merges after:** a`.
  - **orderedAfter follows plan edges given as a third argument:**
    `orderedAfter([{ id: 'b' }, { id: 'x' }, { id: 'y', after: ['x'] }], ['b'], new Map([['x', ['b']]]))`
    gives `[['x', 'b'], ['y', 'b']]`; with two arguments it gives `[]`.
- In `--wait`, new cases with `// covers unit: plans-never-wait-for-each-other#2`:
  - **stops naming both plans when the one it waits on merges after it:**
    `waitProject({ status: 'building', delivers: 'mine', entries: [{ id: 'a', status: 'building', refs: [P('a')] }, { id: 'mine', status: 'building', refs: [P('mine')] }], plans: { a: plan(['src/x.js'], { header: '**Merges after:** mine' }) } })`;
    run with `--interval 0` and no timeout. Exit 3; stdout exactly
    `STOPPED: plans waiting on each other — mine (docs/superpowers/plans/mine.md) merges after a (docs/superpowers/plans/a.md), which merges after mine.\n`.
  - **stops when the loop runs through another plan:** `a` merges after `c`, `c`
    building with refs `P('c')` merges after `mine`. stdout exactly
    `STOPPED: plans waiting on each other — mine (docs/superpowers/plans/mine.md) merges after a (docs/superpowers/plans/a.md), which merges after c (docs/superpowers/plans/c.md), which merges after mine.\n`.
  - **--once stops too, rather than saying it is still waiting:** the direct loop with
    `--once`; exit 3 and the same line as the first case.
  - **a chain through a shipped item is no loop:** `a` merges after `c`, `c` `shipped`
    whose plan merges after `mine`; with `--once`, exit 5 and stdout
    `Still waiting: this plan merges after a, which is still building.\n`.

  `P('mine')` is `docs/superpowers/plans/mine.md`. The plans in `plans` are committed and
  pushed with the catalog, so the script reads them from origin.

### `framework/workflow.md`

In *Plans that touch the same files*:

- In the **At claim** bullet, after `that one merges after this plan, never this plan
  after it.`, insert: `It leaves out the same way one whose plan already merges after
  the plan's own, directly or through other plans in building: writing it would close a
  loop in which neither merges.`
- In the **Before merging** bullet, after `and goes ahead at once when the plan has no
  Merges after.` (the sentence ends `when the plan has no `Merges after``), insert: `When a
  plan it waits for merges after this one in turn, directly or through others, it stops
  at once, exits 3 and prints `STOPPED: plans waiting on each other — …`, naming the
  plans: report that line and stop, since which plan gives way is the developer's call.`

Keep the existing wrapping width (about 89 columns) and the existing backtick style.

### `templates/README.md`

In the paragraph that starts `When two plans are built at once,`, after `waits until
those backlog items have shipped.`, add: `It stops, naming the plans, when those it waits
for merge after it in turn, and the claim never writes such a loop.`

### `RELEASES.md`

Under `## [Unreleased]`, replace `_Nothing yet._` (if another plan already replaced it,
add to what is there, under the existing `### What you can now do` heading if there is
one) with:

```
### What you can now do

- Build two plans that share a file without them waiting on each other forever: the
  claim no longer tells a plan to merge after one that already merges after it, and the
  wait before merging stops at once, naming the plans, when they wait on each other.
```

## Traps

- **The self-check runs committed `HEAD` only:** commit before every `--guard` run.
- **Keep today's claim line byte for byte** for an item ordered through the backlog: the
  existing `ordered after` cases assert it.
- **`git show <branch>:<path>` of a missing path exits non-zero**; that is a plan with no
  edge, not a failure of the wait.
- **The `--wait` cases need the other plans committed and pushed**, or the script reads
  none of them from origin and the loop is never seen.
- A loop case that hangs means the loop check runs after the sleep or is skipped; do not
  add a timeout to make it pass.

## File Structure

| File | Change |
|---|---|
| `scripts/plan-overlap.mjs` | plan edges in the claim; the loop check in the wait |
| `guards/plan-overlap.test.js` | **adapts** — a widened `waitProject`; new cases for the claim and the wait; no expectation moves |
| `framework/workflow.md` | one sentence in each of the claim and wait bullets |
| `templates/README.md` | one sentence |
| `RELEASES.md` | the Unreleased bullet |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when `covers` lines land |
| `docs/superpowers/plans/2026-12-17-plans-never-wait-for-each-other.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

Doc closeout, decided by the specifying session: the workflow sentences, the
operator-guide sentence and the release note are the closeout. The workflow is a
framework document, so the specifying session runs the fresh-agent check at review and
records it in the squash body.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — Tests first

Change `guards/plan-overlap.test.js` as above. Commit.
`bash scripts/check-blueprint.sh --guard plan-overlap`: red on the new cases (the
`--wait` loop cases fail by exit or text; none may hang past Jest's timeout — if one
does, say so); paste the `Tests:` line.

### Task 2 — The script

Change `scripts/plan-overlap.mjs`. Commit. `--guard plan-overlap` green; paste the
`Tests:` line.

### Task 3 — The words

`framework/workflow.md`, `templates/README.md`, `RELEASES.md`. Commit.
`--guard framework-integrity` and `--guard operator-page-closeout`; paste both.

### Task 4 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` in the background (it takes
   about 8 minutes; paste the last line), `git diff --stat origin/main...HEAD` (paste;
   every file in *File Structure*).
2. Append `## Handover report` with the six sections: Task completion; Verification
   results, each command, its output, and the tool, version, operating system and
   architecture, never the computer's name; Scope, with the worktree path; Judgment
   calls; What the plan got wrong; Outstanding (the fresh-agent check, the review record
   and the move to `shipped` are the specifying session's). Commit and
   `git push -u origin plan/plans-never-wait-for-each-other`. Do not open a pull request.

## Handover report

### Task completion

Tasks 0 to 4 done, in order, in three commits (tests, script, words) plus this report.

### Verification results

Tool: git 2.43.0, node v22.23.5, Linux x86_64.

- Task 1, `--guard plan-overlap` on the tests alone: the new `--wait` loop cases hang
  (the loop is never seen), as the plan's trap says; the run was killed, so no red
  `Tests:` line was captured.
- Task 2, `--guard plan-overlap`: `Tests:       39 passed, 39 total`
- Task 3, `--guard framework-integrity`: `Tests:       1 passed, 1 total`;
  `--guard operator-page-closeout`: `Tests:       5 passed, 5 total`
- Task 4, `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- `git diff --stat origin/main...HEAD`: only `scripts/plan-overlap.mjs`,
  `guards/plan-overlap.test.js`, `framework/workflow.md`, `templates/README.md`,
  `RELEASES.md` and this plan.

### Scope

Worktree `/home/user/tropis-plans-wait`, branch `plan/plans-never-wait-for-each-other`.
No source named; written against the repository's own code.

### Judgment calls

`waitLoop` and `overlaps` share a small `planRefsOf` filter (a ref with `/plans/` ending
in `.md`); `overlaps` keeps its own `ref !== planPath` exclusion.

### What the plan got wrong

- The README sentence's anchor (`waits until those backlog items have shipped.`) wraps
  across a line in the file; the sentence was inserted after the wrapped text instead.
- The plan's `--guard` red run cannot print a `Tests:` line: the new wait cases hang.
- A first full self-check was disturbed by a second one started while it still ran (43
  spurious problems); a clean rerun passed.

### Outstanding

The fresh-agent check, the review record and the move to `shipped` are the specifying
session's.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22.23.5 on Linux x86_64, in a Claude Code
cloud session, on the review commit after the executor's handover `53dfd4f`:

- `bash scripts/check-blueprint.sh --guard plan-overlap`: `Tests:       39 passed, 39 total`.
- Re-broken with a throwaway commit restoring `scripts/plan-overlap.mjs` from `origin/main`:
  `Tests:       6 failed, 33 passed, 39 total`, the six being the two claim loop cases, the
  `orderedAfter` third-argument case and the three wait loop cases; the two "no loop"
  cases pass on the old code, as they should. Nothing hung. Dropped.
- The diff of `scripts/plan-overlap.mjs` read against *The change*: plan edges only from
  entries in `building`, today's claim line kept byte for byte for an item ordered through
  the backlog, the loop check before `--once` and the timeout.
- Fresh-agent check of the workflow change: an agent given only the repository (Claude
  Code subagent, Opus 5.5, Linux x86_64), told the output was a probe, was given an
  invented pair of plans where one already merges after the other and asked whether the
  claim writes the reverse line, what the wait does if the line was written by hand, and
  whether it may delete the line. It answered that the claim leaves the plan out, quoting
  "writing it would close a loop in which neither merges"; that the wait stops at once
  with exit 3 and the `STOPPED: plans waiting on each other` line, to be reported, quoting
  "which plan gives way is the developer's call"; and that it may not delete the line,
  quoting "A session may add to `Merges after`, never remove from it".
- After the move to `shipped`: the full self-check runs as the pull request's required
  check on the same commit; the executor's full run passed on `53dfd4f`.

### Found

Public exposure: the diff was read for private material; nothing found.

Understood and mechanical, so fixed by the reviewer on the branch (commit `review: share
the plan-ref filter, give the loop cases a timeout, reflow prose`): the two wait loop
cases ran with no timeout, so on code without the loop check they hung the whole run
(`spawnSync` blocks Jest's own timeout); they now pass the short interval and timeout the
other wait cases use, and fail on the line instead. `overlaps` repeated `planRefsOf`'s
filter; it now reuses it. Three paragraphs exceeded the wrapping width.

### Outstanding disposition

- The fresh-agent check, the review record and the move to `shipped`: done here.

### Learnings routed

- A guard case that runs a waiting command through `spawnSync` with no bound hangs the
  suite when the code regresses, since Jest's timeout cannot fire: the plan's trap said
  "do not add a timeout", which was wrong for that reason. Not routed further: this
  guard's other wait cases already bound themselves, and the fix keeps to that pattern.

### Merged because

Each criterion holds and is tested, the new cases go red without the change, and the
probe read the workflow as intended.

### Tests changed

- `guards/plan-overlap.test.js` — **adapts**: I read the test's diff on its own; it widens
  `waitProject` with defaulted options, adds cases, and moves no expectation.
