# The merge token goes to the session that has waited longest — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `merge-token.mjs take` keeps a line of waiting sessions on the token's own
branch. A take that cannot have the token joins the line, or keeps its place in it; a
free token goes only to the first name in the line; a name that has not asked for 45
minutes leaves it. A session asking every 30 minutes then gets the token in its turn
instead of losing every race to sessions asking every 30 seconds.

**Backlog item:** `merge-token-goes-to-the-longest-waiter` in `feature-catalog.yaml`
(type improvement). No spec: the backlog item, its comment, and this plan.

**One plan:** what becomes true is one sentence — the merge token goes to the session
that has waited longest for it.

**Model tier: Medium.** The design is fixed below to the line format and the decision
table; the code is not given verbatim, and fitting the line into the take loop without
breaking the lease, the stale judgement or `--once` needs care.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check, opens the pull request, moves the backlog item to `shipped` and
merges. Stop after Task 5. Do not open a pull request, write a review record, edit
`feature-catalog.yaml` or merge.

**Merges after:** board-is-a-markdown-file-on-main, coverage-report-comes-from-the-test-tool

**A fresh-agent check is owed** (this plan changes `framework/workflow.md` and
`commands/next.md`); the specifying session runs it at review, since it wrote the clause.
**No manual check is owed:** the change has no screen, and the guard runs the token
against a real bare repository.

**What the specifying session verified on 2026-12-03, against `origin/main` at `2b1181b`
(git 2.43, node v22, Linux x86_64, a Claude Code cloud session):**

- **The marker.** `scripts/merge-token.mjs` keeps the token as the branch
  `tropis/merge-token`, whose last commit sits on the empty tree; its message is
  `markerMessage({ holder, kind, taken })` =
  `merge token\n\nholder: <h>\nkind: <branch|hold>\ntaken: <iso>\n`, and a free marker is
  `merge token\n\nholder: none\n`. `parseMarker` reads the fields by `^name: ` lines.
  `readMarker` returns `{ state: 'free', sha? }` or `{ state: 'held', sha, holder, kind, taken }`.
  Every write is `pushMarker(ctx, message, expected)`, a push with
  `--force-with-lease=<ref>:<expected>`, returning `'pushed'`, `'lost'` or `{ error }`.
- **The take loop** (`take`, ~line 285): reads; held by itself → exit 0 "already held";
  held by another → with `--once` and not stale exit 5
  `Still waiting: the merge token is held by <h>.`, past the deadline exit 3, stale exit
  3, otherwise pause and loop; free → `tryTake`, a lost lease loops at once. No write
  happens while the token is held, so today the first session to read "free" wins.
- **Release and break** (`relinquish`) push `merge token\n\nholder: none\n` leasing on
  the holder's commit.
- **Who reads the status line:** `scripts/next.mjs` prints `tokenStatus(root).line`;
  `scripts/sprint.mjs` (~line 981) prints it in its status. `guards/next-report.test.js`
  expects `Merge token: free.` and `Merge token: could not tell — …` exactly; the sprint
  guard matches `^Merge token: `. Neither sets up a waiting line, so both stay as they are.
- **The guard** `guards/merge-token.test.js` runs the script copied into a clone of a
  local bare origin (`makeOrigin`, `makeClone`, `run`, `runAsync`, `marker`,
  `dropMarker`), and in-process `token.take` with a simulated clock
  (`describe('with no time limit')`, `plantMarker`, `simulatedTime`, pauses of 20
  minutes). One existing case asserts what this plan changes on purpose:
  *† take --once exits 5 naming the holder while another holds it, and leaves the token
  as it was* checks the token's commit is unchanged; now the waiter writes its name.
  Task 3 replaces that one assertion. No other existing assertion changes.
- `RELEASES.md` has `## [Unreleased]` with `_Nothing yet._` under it.
- The last decision in `framework/DECISIONS.md` is FW-083.

**Decided by the specifying session (with the developer, when the item was captured, for
the first four):**

- **The line lives in the marker commit**, as one line per waiter after the holder's
  fields, so one push with one lease updates the holder and the line together, and the
  token stays git alone. Chosen over a shorter wake (still a race), banning the 30-second
  take (a split rule) and a handover message from the releasing session (cloud sessions
  only, needs a queue anyway).
- **Line format:** `waiting: <iso> <name>`, the time first and the name the rest of the
  line, since a holder name may hold spaces. Order in the message is order in the line.
  `<iso>` is when that waiter last asked, in the same `YYYY-MM-DDTHH:MM:SSZ` form as
  `taken`. An entry whose time does not parse is ignored.
- **A name that has not asked for 45 minutes leaves the line** (`QUEUE_MINUTES = 45`):
  readers ignore it, and the next write drops it. 45 is more than a 30-minute wake plus a
  late turn.
- **Known cost, accepted:** when the first in line asks only every 30 minutes, a released
  token can sit free for up to that long.
- **A waiter refreshes its time only when it is 10 or more minutes old**
  (`REFRESH_MINUTES = 10`), or when it is not in the line: a background take asking
  every 30 seconds then pushes about six times an hour, not 120.
- **A hold takes no place in the line.** `take --hold` takes a free token whatever the
  line says, keeping the line in its marker, and while the token is held it waits without
  joining. The hold is the developer's word, and the developer should not wait behind
  sessions.
- **Release and break keep the line**: the free marker carries the (pruned) waiting
  lines after `holder: none`.
- **Taking removes the taker from the line**, and keeps everyone else in order.
- **A free token owed to someone else is a wait, not a failure.** `--once` exits 5 with
  `Still waiting: the merge token is free and goes first to <first>.`; without `--once`
  it pauses and asks again; past `--timeout` it exits 3 with
  `STOPPED: waiting for the token, which goes first to <first>`.
- **The held `--once` line is unchanged**, `Still waiting: the merge token is held by <h>.`,
  so a session's reading of it does not change.
- **The status line names the line** only when someone is in it: `Merge token: free;
  waiting: <a>, <b>.` and `Merge token: held by <h> for N min; waiting: <a>.`; a stale
  line puts `; waiting: …` before ` — stale:`. With nobody waiting every line is exactly
  as today.

---

## Delivers

merge-token-goes-to-the-longest-waiter

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-longest-waiter -b plan/merge-token-goes-to-the-longest-waiter origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test**, and change no
  existing assertion except the one Task 3 names.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `scripts/merge-token.mjs` | the waiting line: marker format, take, release and break, status line, doc comment |
| `guards/merge-token.test.js` | the round trip with waiters; the cases of Task 3; the one changed assertion |
| `framework/workflow.md` | one bullet in *The merge token* |
| `framework/DECISIONS.md` | FW-084 |
| `commands/next.md` | the second line also names who is waiting |
| `templates/README.md` | one sentence on the line, in the merge token paragraph |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/superpowers/plans/2026-12-03-merge-token-goes-to-the-longest-waiter.md` | this plan; the handover report |

## Task 1 — the marker carries the line

In `scripts/merge-token.mjs`:

1. Export `QUEUE_MINUTES = 45` and `REFRESH_MINUTES = 10` beside `STALE_MINUTES`.
2. `markerMessage({ holder, kind, taken, waiting = [] })` appends one
   `waiting: <asked> <name>\n` line per entry of `waiting` (`{ name, asked }`), in order,
   after the `taken:` line. Add a `freeMessage(waiting = [])` that writes
   `merge token\n\nholder: none\n` plus the same lines, and use it wherever the free
   marker is written today.
3. `parseMarker` also returns `waiting`: every `^waiting: <iso> <name>$` line in order,
   as `{ name, asked }`, skipping one whose time does not match `TAKEN_PATTERN` or does
   not parse, or whose name is empty. A message with no such line gives `waiting: []`.
   `readMarker` passes `waiting` through on both the free and the held result (`[]` when
   the branch does not exist).
4. An exported pure function
   `nextInLine(waiting, nowMs)` returns the entries whose `asked` is less than
   `QUEUE_MINUTES` before `nowMs`, in order. Every decision below uses that pruned line,
   and every write writes it.

## Task 2 — take, release, break and status use it

The decision for a **branch** take (no `--hold`), on each read, with `line` the pruned
line and `me` the holder name:

| What it reads | What it does |
|---|---|
| held by `me` | exit 0 "already held", as today; no write |
| held by another | join or keep its place (below); then as today: `--once` and not stale → exit 5 with the unchanged held line; past the deadline → exit 3; stale → exit 3; else pause and read again |
| free, and `line` is empty or its first is `me` | take: push a marker holding `me`, its `waiting` = `line` without `me`; a lost lease reads again at once, as today |
| free, and the first of `line` is someone else | join or keep its place; `--once` → exit 5 `Still waiting: the merge token is free and goes first to <first>.`; past the deadline → exit 3 `STOPPED: waiting for the token, which goes first to <first>`; else pause and read again |

**Join or keep its place:** when `me` is not in `line`, push the same marker (holder,
kind and taken unchanged, or the free marker) with `line` plus `{ name: me, asked: now }`
at the end; when `me` is in `line` with an `asked` `REFRESH_MINUTES` or more old, push it
with that entry's `asked` set to now and its place kept; otherwise push nothing. Lease on
the commit read. A lost lease is not an error: read again at once and decide afresh. A
push error counts toward the existing three-strikes `takeErrors` limit, exit 2 as today.

A **hold** (`--hold`) never joins the line: held by another → as today; free → take
whatever `line` says, the new marker keeping `line` as its `waiting`.

`relinquish` (release and break) writes `freeMessage(line)` with the pruned line of the
marker it read, leasing as today.

`tokenStatus` appends `; waiting: <name>, <name>` (the pruned line, in order) after
`free` or after the `held by … for N min` text, before the final `.` or before
` — stale:`. With an empty line every output is unchanged.

Update the file's doc comment: the token's commit also carries the waiting line; a take
that cannot have the token joins it; a free token goes only to its first name; a name
that has not asked for `QUEUE_MINUTES` leaves it; a hold skips it; and `take --once`
exits 5 also when the token is free but goes first to another.

## Task 3 — the guard

In `guards/merge-token.test.js`:

1. In *† take --once exits 5 naming the holder while another holds it, and leaves the
   token as it was*, rename it to *† take --once exits 5 naming the holder while another
   holds it, and joins the line without touching the holder*, and replace
   `expect(git(origin.bare, ['rev-parse', REF])).toBe(before);` with assertions that the
   marker still contains `holder: a` and the same `taken:` line as before, and contains a
   `waiting:` line ending ` b`. This is the only existing assertion that changes.
2. In `describe('markerMessage and parseMarker')`, one case: a message with two waiters
   round-trips them in order, and a `waiting:` line with a bad time is skipped.
3. A new `describe('the waiting line')`, against a local origin, with these cases. Plant
   an old entry by writing a marker straight into the bare origin, as `plantMarker` does
   (move that helper or copy its shape; it lives inside `describe('with no time limit')`).
   - **The first to wait gets a released token before a later one.** a takes; b
     `take --once` → 5; c `take --once` → 5; a releases; c `take --once` → 5 with
     `Still waiting: the merge token is free and goes first to b.\n`; b `take --once` →
     0, `taken by b`; the marker's waiting lines name c only.
   - **A session asking every few seconds does not overtake one that waits with
     `--once`.** a takes; b `take --once` → 5; c runs `take` in the background with
     `--interval 0.1 --timeout 0.05`; a releases while it runs; c exits 3 with
     `STOPPED: waiting for the token, which goes first to b\n`; then b `take --once` → 0.
   - **A name that has not asked for 45 minutes is passed over and dropped.** Plant a free
     marker whose line holds b asked 50 minutes ago; c `take --once` → 0, `taken by c`,
     and the marker has no `waiting:` line naming b.
   - **Asking again within 10 minutes writes nothing; release keeps the line.** a takes;
     b `take --once` twice: the token's commit is the same after the second as after the
     first. a releases: the marker says `holder: none` and keeps b's `waiting:` line.
   - **The status line names the line.** a takes, b `take --once`:
     `status` prints `Merge token: held by a for 0 min; waiting: b.\n`; after a releases,
     `Merge token: free; waiting: b.\n`.
   - **A hold skips the line.** a takes; b `take --once` → 5; a releases; a clone whose
     `user.name` is set runs `take --hold --once` → 0, taken in that name; b's
     `waiting:` line is still in the marker.

Then check the guard goes red without the work: on a throwaway commit that restores
`scripts/merge-token.mjs` from `origin/main`, the guard fails, the *first to wait* and
*every few seconds* cases among the failures. Drop the throwaway commit.

## Task 4 — the documents

1. `framework/workflow.md`, *The merge token*: directly after the bullet that starts
   `- **The wait ends when something happens, not after a time.**`, insert:

   ```
   - **The token goes to whoever has waited longest.** A `take` that finds the token
     held, or free but owed to an earlier waiter, writes its holder's name at the end of
     a line of waiters kept in the token's own commit, and keeps its place each time it
     asks again. A free token goes only to the first name in that line, so a session
     that asks every 30 minutes, as one that may not last must, gets it in its turn
     rather than after every session asking every 30 seconds. There, `take --once`
     exits 5 with `Still waiting: the merge token is free and goes first to <name>`. A
     name that has not asked for 45 minutes leaves the line. A hold takes no place in
     it and takes a free token at once. The cost: when the first in line asks only
     every 30 minutes, a released token can sit free for up to that long.
   ```

2. `framework/DECISIONS.md`: append after FW-083:

   ```
   ## FW-084: The merge token goes to the session that has waited longest

   **Date:** 2026-12-03 · **Status:** Accepted; built by the backlog item
   `merge-token-goes-to-the-longest-waiter`. Amends FW-063.

   **Decision:** The token's commit also carries a line of waiters, one
   `waiting: <time> <name>` per session, in the order they first asked. A take that
   cannot have the token joins the line or keeps its place in it; a free token goes only
   to the first name; a name that has not asked for 45 minutes leaves it. The line is
   written with the same lease as the holder, so the token stays git alone. A hold skips
   the line, and release and break keep it.

   **Context:** In the sprint of 2026-12-02 the token went to whichever session asked
   first once it was free. Cloud sessions, which must wait with `--once` and a 30-minute
   wake, lost it every time to sessions asking every 30 seconds; two finished items
   waited 2.5 and 4 hours to merge.

   **Alternatives considered:** a shorter wake for cloud sessions: still a race, and
   about twelve turns an hour per waiter. Forbidding the 30-second take: a rule that
   differs by where a session runs. A handover message from the releasing session to the
   next: only cloud sessions can receive one, and it needs a line anyway.

   **Consequences:** When the first in line asks only every 30 minutes, a released token
   can sit free for up to that long. A waiter pushes to the token's branch when it joins
   and at most every 10 minutes after, so the branch gains commits while the token is
   held. `/next` shows the line after the holder.
   ```

3. `commands/next.md`: change `Its second line says who holds the merge token and for
   how long, or that it is free` to `Its second line says who holds the merge token and
   for how long, or that it is free, and who is waiting for it, first in line first`.
4. `templates/README.md`: after the sentence ending `and \`release\` once
   \`main-status.mjs\` has reported.`, add: `Sessions waiting for it form a line, and a
   free token goes to the one that has waited longest.`
5. `RELEASES.md`: replace `_Nothing yet._` under `## [Unreleased]` with:

   ```
   - The merge token now goes to the session that has waited longest for it. A session that checks back every half hour, as a cloud session does, no longer loses the token every time to sessions asking every 30 seconds, so a finished plan no longer sits for hours before it can merge.
   ```

## Task 5 — verification, then the handover report

1. `git diff --stat origin/main...HEAD` lists only the files in *File Structure*, less
   `feature-catalog.yaml`.
2. `bash scripts/check-blueprint.sh --guard merge-token` passes, from committed `HEAD`,
   every case including the new ones.
3. `bash scripts/check-blueprint.sh --guard next-report` and
   `bash scripts/check-blueprint.sh --guard sprint` pass.
4. `bash scripts/check-blueprint.sh` passes, on committed content.
5. `npm --prefix .tropis test` passes (run `npm --prefix .tropis ci` first in a fresh
   worktree).
6. Append to this plan a `## Handover report` with the subsections `### Task completion`,
   `### Verification results`, `### Scope`, `### Judgment calls`,
   `### What the plan got wrong` and `### Outstanding`, filled in; commit it, run checks
   2 and 4 again on that commit, and push the branch. Stop. (The heading is not in the
   plan until then: the backlog guard reads a plan carrying it as executed.)

## Traps

- **A queue write moves the token's branch while the token is held.** Nothing may read
  a new commit on `tropis/merge-token` as a new holder: the holder, kind and taken lines
  are copied unchanged, and the stale judgement reads `taken`, not the commit's date.
- **The race case in *against a local origin*** (*lets exactly one of two simultaneous
  takes through*) now also sees the loser join the line. Its assertions still hold;
  `dropMarker` between rounds clears the line too. Do not change it.
- **The simulated-clock cases** move 20 minutes per pause, so a waiter refreshes its
  entry on every pause there. That is expected; their assertions do not change.
- **Do not prune on read by rewriting**: readers ignore stale entries; only a write
  drops them. A take that only reads must not push.
- **`check-blueprint.sh --guard` reads committed `HEAD`:** commit before running it.

## Handover report

### Task completion

- **Task 1** — done. `QUEUE_MINUTES = 45` and `REFRESH_MINUTES = 10` exported;
  `markerMessage` takes `waiting`; `freeMessage(waiting)` exported and used for every
  free marker; `parseMarker` reads `waiting:` lines; `readMarker` passes `waiting`
  through (`[]` with no branch); `nextInLine(waiting, nowMs)` exported.
- **Task 2** — done. The take loop follows the decision table: a branch take joins the
  line or keeps its place (`joinLine`, refreshing at `REFRESH_MINUTES`) whenever the
  token is held by another or free but owed to another; a free token is taken only when
  the pruned line is empty or starts with the taker, and the taker leaves the line; a
  hold never joins and takes a free token keeping the line. `--once` on a free token owed
  to another exits 5 with `Still waiting: the merge token is free and goes first to
  <first>.`; past the deadline, exit 3 `STOPPED: waiting for the token, which goes first
  to <first>`. Release and break write `freeMessage` of the pruned line. `tokenStatus`
  appends `; waiting: …`. Doc comment updated.
- **Task 3** — done. The one named assertion replaced (and the case renamed); a
  round-trip case for two waiters and a bad time; `describe('the waiting line')` with the
  six cases. Red without the work: on a throwaway commit restoring the script from
  `origin/main`, 8 of 44 failed, among them *gives a released token to the first to wait
  before a later one* and *does not let a session asking every few seconds overtake one
  that waits with --once*. The throwaway commit was dropped.
- **Task 4** — done: the workflow bullet, FW-084, `commands/next.md`,
  `templates/README.md`, `RELEASES.md`.
- **Task 5** — done; results below.

Written against this repository's own code only; no outside source was used.

### Verification results

Run in a Claude Code cloud session, Linux x86_64, node v22, git 2.43.

1. `git diff --stat origin/main...HEAD`: `RELEASES.md`, `commands/next.md`,
   `framework/DECISIONS.md`, `framework/workflow.md`, `guards/merge-token.test.js`,
   `scripts/merge-token.mjs`, `templates/README.md`, and this plan with this report.
2. `bash scripts/check-blueprint.sh --guard merge-token`: 44 passed, 44 total.
3. `--guard next-report`: 39 passed; `--guard sprint`: 52 passed.
4. `bash scripts/check-blueprint.sh`: exit 0, "Self-check passed".
5. `npm --prefix .tropis test`: 13 suites, 234 tests passed.

### Scope

Only the files in *File Structure*, less `feature-catalog.yaml`. No pull request, review
record, backlog edit or merge.

### Judgment calls

- **A waiter's write rebuilds the marker from its parsed fields** (`markerMessage` with
  the holder, kind and taken read), so the holder's fields are copied unchanged. A
  marker with no readable holder line (read as `(unknown)`) is not joined: its line
  could not be read back, so every ask would push again.
- **A join comes before the `--once` and stale checks** on a held token, as the table
  says ("then as today"), so a take that stops on a stale holder has also joined the
  line. A join that loses its lease reads again at once; a join that fails counts
  toward the three-strikes `takeErrors` and the wait carries on in the same round.
- **Release and break prune with the real clock**, since they take no `now`. An entry
  dated in the future (the simulated-clock cases) is kept.
- **The waiting message on stderr** now reads `merge-token: held by <h>; waiting until
  it is free or turns stale; asking every N s` (and a matching one for a free token
  owed to another). Nothing reads it.

### What the plan got wrong

- **`parseMarker` cannot return `waiting: []` without changing two existing
  assertions.** *round-trip the holder, kind and time* and *says branch when the kind is
  absent* compare with `toEqual` against an object without `waiting`, and the plan
  allows only one existing assertion to change. So `parseMarker` returns `waiting` only
  when the message names a waiter, and `readMarker` defaults it to `[]`, which is what
  every decision uses.
- **`RELEASES.md` no longer had `_Nothing yet._`** under `## [Unreleased]`: a bullet
  from the tests-rule change was there. The new bullet went above it.

### Outstanding

- The fresh-agent check on `framework/workflow.md` and `commands/next.md`, owed by the
  specifying session at review.
- `feature-catalog.yaml` moves to `shipped` at merge, by the specifying session.

## Review record

### Checks re-run

By the specifying session, Claude Code 2.1.335 in a cloud session, git 2.43, node v22, Linux x86_64:

- `bash scripts/check-blueprint.sh --guard merge-token` on `71ba23f`: `Tests: 44 passed, 44 total`, `Guard merge-token passed against a clean composed project.`
- Red without the work: a throwaway commit restoring `scripts/merge-token.mjs` from `origin/main`, then the same guard: `Tests: 8 failed, 36 passed, 44 total`. Commit dropped.
- `bash scripts/check-blueprint.sh` on `71ba23f`: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`, exit 0.
- Scope: `git diff --stat origin/main...HEAD` lists the eight files of *File Structure* other than `feature-catalog.yaml`, which this record's commit adds.
- **Fresh-agent check** of the workflow bullet: `claude -p` (Claude Code 2.1.335, model `claude-opus-5-5`, the Large pick `dispatch.mjs --tier Large` names, Linux x86_64) with `--output-format stream-json --verbose` and `--disallowedTools Bash Edit Write NotebookEdit`, given a cloud session that got `Still waiting: the merge token is free and goes first to plan/other-y.` with a 30-second asker beside it. Its calls: `Grep` and `Read` of `framework/workflow.md` and `Read` of `scripts/merge-token.mjs`, all in the plan's worktree. It answered that the token is owed to the first live waiter, that its own take joined the line, that it schedules a 30-minute `send_later` wake running `take --once --holder plan/probe-x` in the worktree, and that the 30-second session cannot overtake by asking more often, citing the new bullet and the code. A first run was inconclusive: it read the main checkout, which still had the old code, and said no queue exists; the second run named the worktree as the only place to read.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; it names only `seed@example.com` and generic branch names in tests. Nothing found.

- The two corrections in *What the plan got wrong* are right: `parseMarker` adds `waiting` only when there are waiters so the existing `toEqual` assertions hold, and `readMarker` defaults it to `[]`. The `RELEASES.md` bullet sits above the one already there.
- A lost lease on a queue write reads again at once without pausing. Under contention it can loop quickly, but each round is a fresh read and the loser of a lease always finds a new commit; accepted.

### Outstanding disposition

- The fresh-agent check: done, above.
- The move to `shipped`: done in this record's commit. Each criterion is covered by a case of `guards/merge-token.test.js`, *the waiting line*: the first to wait gets it whatever its cadence (*gives a released token to the first to wait before a later one*, *does not let a session asking every few seconds overtake one that waits with --once*); told who goes first (the first of these); 45 minutes (*passes over and drops a name that has not asked for 45 minutes*); the hold (*lets a hold skip the line, and keeps the line in its marker*); the status line (*names the line in the status line*); a real git origin with a fast asker against a `--once` one (the whole describe, run against a local bare repository).

### Learnings routed

- A fresh-agent probe run from a plan's worktree can still read the main checkout when it guesses the repository path, and then judges the old text. Not routed: the probe prompt's own wording fixed it, and the workflow already says to quote the calls, which is how it was caught. If it recurs it belongs in the workflow's fresh-agent check paragraph.
- Nothing else generalises beyond this plan.

- At merge, after the plans it merged after had shipped, the rebase found FW-084 and FW-085 taken by them. The decision written as FW-084 here was renumbered FW-086 in `framework/DECISIONS.md` and in the script's doc comment; the conflicts in `RELEASES.md` and the decision record kept both sides. The plan text above keeps its original number.

### Merged because

Every check passed on the executor's commit and again here, the guard goes red without the work, and the fresh agent found and applied the new clause.
