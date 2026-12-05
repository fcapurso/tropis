# The sprint status tells an idle team member from one at work — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `sprint.mjs status` says, for each team member it shows as building or merging,
how long ago that team member last moved, and shows the ones that have not moved for over
60 minutes apart, as idle. The `/sprint` command tells the sprint session to ask the tool
whether such a team member's session is still running before reporting it as at work.

**Backlog item:** `sprint-status-shows-an-idle-team-member` in `feature-catalog.yaml`
(type bug). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence: the sprint status tells an idle team
member from one at work.

**Model tier: Medium.** The code is specified closely below, but the executor writes it
and its tests, and updates one existing test's expected output.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check on `commands/sprint.md`, moves the item to `shipped`, opens the pull request and
merges. Stop after Task 5. Do not open a pull request, write a review record, change the
item's status or merge.

**What the specifying session verified on 2026-12-05, against `origin/main` at `8933312`
(Claude Code 2.1.337 in a cloud session, node v22, Linux x86_64):**

- **Where the status line comes from.** `status(ctx)` in `scripts/sprint.mjs` prints
  `  <id> — <byId[id]><teamNote(...)>` for each entry; `byId` comes from `statuses()`,
  which calls the exported, pure `statusOf()`. `statusOf` returns `'building'` for an
  entry `building` on main with nothing to merge after, and `` `merging (#${n})` `` for a
  `building` entry with an open pull request whose head branch name contains the id.
  Stopped and parked entries are printed first under `Sprint: needs you — …`, and the
  line `Sprint: the rest.` is printed only when that group is.
- **Nothing in the record says when a team member last moved.** A mark is
  `{ state }` or `{ state, reason }` (function `mark`, and `launch` writes
  `{ state: 'planning' }`). Tests assert that shape exactly:
  `guards/sprint.test.js` lines 375, 1124, 1170, 1186 and
  `guards/team-member-cli.test.js` line 389. So the time goes in a field of its own, not
  in the mark (Decision 2).
- **Every status run already fetches all of origin's branches.** `readBacklog()` runs
  `git fetch --quiet origin` with no refspec, so the clone's configured
  `+refs/heads/*:refs/remotes/origin/*` brings every branch, a team member's
  `plan/<id>-<slug>` included, into `refs/remotes/origin/`. When the fetch fails, the
  refs are as last fetched, and status says so already.
- **Which tests print a building or merging line today:** only
  `† shows each of the eleven states for an origin on GitHub, stopped and parked entries
  first` in `guards/sprint.test.js` (`  merging1 — merging (#11)`,
  `  building1 — building`). Its clock is `2026-11-02T10:30:00Z`, the sprint started at
  `T0` (`09:00`), neither entry has a branch on origin or a mark, so both will show as
  idle, 1.5 h. `guards/team-member-cli.test.js` asserts no building or merging status
  line (`grep -n "— building\|— merging" guards/team-member-cli.test.js` prints nothing).
- **Who else reads `marks` or the record:** `teamMarks`, `drop`, `mark`, `launch` in
  `scripts/sprint.mjs`; nothing outside that file reads `sprint.json`'s fields
  (`git grep -n "\.marks" -- scripts commands` names only `scripts/sprint.mjs`).
- **The operator guide** for this is `templates/README.md` (line 147: "Ask it where the
  sprint stands at any time; team members that need you come first.").

## Delivers

sprint-status-shows-an-idle-team-member

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-idle-member -b plan/sprint-status-shows-an-idle-team-member origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Do not lower, skip or delete a guard or a test.** The one existing expected output
  that changes is named in Task 3.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed. A measurement names the tool, version, operating system and
  architecture, never the computer.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.

## Decisions

1. **A team member last moved at the later of: the newest tip commit of an origin branch
   whose name contains its id, and its last mark.** The branch's last push is read as its
   tip commit's committer date (`%(committerdate:unix)`), since git keeps no push time; a
   commit, an amend and a rebase each set it, and a push follows each in this workflow.
   The id-in-branch-name match is the one `statusOf` already uses for pull requests.
   Where neither exists, the sprint's start stands in, so a team member that has done
   nothing since the sprint started reads as not having moved since then.
2. **The mark's time goes in a new record field, `moved: { <id>: <ISO time> }`**, written
   by `mark` (every state, `clear` included) and by `launch`, and removed by `drop`. The
   mark keeps its shape, so no reader or test of it changes.
3. **The threshold is 60 minutes**, a constant `IDLE_MINUTES` in `scripts/sprint.mjs`,
   stated in the idle line. Long enough that a team member waiting a turn for the merge
   token, or for a 30-minute wake, is not flagged at once; short enough that a session
   idle for hours stands out at the first check.
4. **Only entries shown as building or merging are timed.** `waiting to merge, after …`,
   planning, claiming and the rest are printed exactly as before (criterion 4).
5. **The idle group comes after the stopped-and-parked group and before the rest.**
   `Sprint: the rest.` is printed whenever either group is.
6. **`report` and `end` do not change.** The criteria are about the status.

## Traps

- **A mark made in a test without `at(...)` uses the real clock**, which is later than
  every fake `TROPIS_SPRINT_NOW` in the file. A building entry marked that way would read
  as moved in the future. Clamp a negative age to 0, and in the new tests pass `at(...)`
  to every `mark`.
- **A commit's date in a test is set with `GIT_COMMITTER_DATE`** (and
  `GIT_AUTHOR_DATE`), in the environment of the `git commit` that makes it, not on the
  status run.
- **The test's `publish()` helper commits to `main` in the seed clone.** A team member's
  branch needs its own helper that commits on a branch in the seed and pushes that branch
  to the bare origin, then returns the seed to `main`.
- **`refs/remotes/origin/HEAD`** is listed by `for-each-ref` as `HEAD` after
  `lstrip=3`; skip it.

## The change — `scripts/sprint.mjs`

1. Beside `DEFAULT_BUDGET`: `const IDLE_MINUTES = 60;`
2. Beside `hours`, a helper for an age:
   `ago(ms)` returns `` `${m} min` `` for `m = Math.floor(max(ms, 0) / 60000)` under 60,
   and `` `${hours(ms)} h` `` from 60 minutes up.
3. A function `branchTips(root, env)` returning a `Map` from branch name to the tip's
   committer time in milliseconds, from
   `git for-each-ref --format=%(refname:lstrip=3)%09%(committerdate:unix) refs/remotes/origin`,
   skipping `HEAD`, and empty when the command fails.
4. A function `lastMoved(sprint, id, tips)`: the largest of `Date.parse(sprint.moved?.[id])`
   (when present), every tip time whose branch name contains `id`, and
   `Date.parse(sprint.started)`.
5. `mark`: alongside the new `marks`, write `moved: { ...(current.moved ?? {}), [id]: isoSeconds(ctx.now()) }`
   in every branch of the update, `clear` included.
6. `launch`: the same in the update that marks the entry planning.
7. `drop`: remove `moved[id]` as it removes `marks[id]` and `notes[id]`.
8. `status`: after `statuses()`, read `branchTips` once. For each entry whose `byId[id]`
   is `'building'` or starts with `'merging ('`, compute `age = ctx.now() - lastMoved(...)`,
   and its line is `` `  ${id} — ${byId[id]}, last moved ${ago(age)} ago${teamNote(...)}` ``.
   Those with `age > IDLE_MINUTES * 60000` and not needing you form the idle group,
   printed after the needs-you group as
   `` `Sprint: idle — ${n} not moved for over ${IDLE_MINUTES} min.` `` followed by their
   lines, in sprint order. The rest follow as now, preceded by `Sprint: the rest.` when
   either group was printed. Every other line of `status` is unchanged.
9. The file's header comment: `status` is described as where it stands, with how long ago
   each team member building or merging last moved and those idle over 60 minutes apart;
   and the record's `moved` field is named where marks are described, if they are.

Example, for a sprint started at 09:00 and read at 10:30, with `b1` building and its
branch last pushed at 10:20, and `b2` building with no branch and no mark:

```
Sprint: idle — 1 not moved for over 60 min.
  b2 — building, last moved 1.5 h ago
Sprint: the rest.
  b1 — building, last moved 10 min ago
```

## The change — `commands/sprint.md`

1. In *2. Start the whole team*, after the sentence ending "and run
   `node .tropis/scripts/sprint.mjs mark <id> planning` for it.", add:
   "Where the tool lets you name a session, name each team member's after the backlog
   item it carries, so you can find it again from `status`."
2. In *3. Where are we?*, after the first paragraph, add this paragraph verbatim:

   > `status` gives each team member it shows as building or merging the time since it
   > last moved: its branch's last push on `origin` or its last mark, whichever is later.
   > It shows apart, as idle, one that has not moved for over 60 minutes. A team member
   > that has stopped looks the same as one at work until then, and one waiting its turn
   > can look idle. So, where the tool can say whether a team member's session is
   > running — in a Claude Code cloud session, its session tools — ask it before
   > reporting that team member as at work, and report a session that is not running as
   > idle, with the time `status` gives, whatever line `status` printed for it. Report
   > an idle one whose session is running as running, waiting. Where the tool cannot
   > say, report `status` as it stands.

## The change — `templates/README.md`

Line 147, "Ask it where the sprint stands at any time; team members that need you come
first." becomes "Ask it where the sprint stands at any time; team members that need you
come first, then any that has not moved for an hour."

## Tests — `guards/sprint.test.js`

A new `describe('idle team members', …)`, each case tagged on the line above it with
`// covers unit: sprint-status-shows-an-idle-team-member#<n>` for the criteria it runs:

- **at work** (criteria 1, 4): `b1` building, a branch `plan/b1-slug` pushed with a
  commit dated `T0 + 80 min`; status at `T0 + 90 min` prints
  `  b1 — building, last moved 10 min ago`, and no line starting `Sprint: idle`.
- **idle** (criteria 1, 2): `b1` building, its branch's commit dated `T0 + 10 min`, `b2`
  building with nothing; status at `T0 + 3 h` prints exactly the idle line for 2, then
  `  b1 — building, last moved 2.8 h ago`, `  b2 — building, last moved 3.0 h ago`.
- **the later of the two** (criterion 1): branch commit at `T0 + 10 min`, `mark b1
  planning` at `T0 + 50 min`; status at `T0 + 80 min` says `last moved 30 min ago`. A
  second branch commit at `T0 + 70 min` pushed, status at `T0 + 80 min` says
  `last moved 10 min ago`.
- **merging** (criteria 1, 2): an entry with an open pull request from the stub gh
  (as the eleven-states case does) and nothing since the start, read 2 h after it, is in
  the idle group as `merging (#n), last moved 2.0 h ago`.
- **drop** removes `moved[id]` from the record on origin.

## File Structure

| File | Change |
|---|---|
| `scripts/sprint.mjs` | *The change — `scripts/sprint.mjs`* |
| `guards/sprint.test.js` | the new cases; the eleven-states case's expected output |
| `commands/sprint.md` | the two additions |
| `templates/README.md` | the one sentence |
| `feature-catalog.yaml` | the reviewer moves the item to `shipped` (not the executor) |
| `docs/backlog-board/bands.yaml` | the reviewer's `seen.status` (not the executor) |
| `docs/superpowers/plans/2026-12-05-sprint-status-shows-an-idle-team-member.md` | the handover report; the review record |

## Tasks

### Task 0 — Setup

Create the worktree with the command in *Repositories*, then `npm --prefix .tropis ci`
there. The guard runs alone from committed `HEAD` with
`bash scripts/check-blueprint.sh --guard sprint` (commit first). Before any change it
passes.

### Task 1 — The new cases, red

Write the new cases of *Tests*, commit, and run the guard. Each new case fails (the
lines carry no `last moved`). Record the failing case names in the handover.

### Task 2 — The script

Make *The change — `scripts/sprint.mjs`*, commit, run the guard. Every new case passes;
the eleven-states case fails on its building and merging lines.

### Task 3 — The eleven-states case

Its expected list after the `Sprint: needs you` group and its two lines becomes:

```
'Sprint: idle — 2 not moved for over 60 min.',
'  merging1 — merging (#11), last moved 1.5 h ago',
'  building1 — building, last moved 1.5 h ago',
'Sprint: the rest.',
'  shipped1 — shipped',
'  dropped1 — dropped',
'  claiming1 — claiming (#12)',
'  waitmerge1 — waiting to merge, after building1',
'  blocked1 — waiting for notship1 to ship',
'  planning1 — planning',
'  fresh1 — not started',
'Sprint: other open pull requests — #99 feature/unrelated.',
```

Commit, run the guard: it passes in full. If any other existing case in `sprint.test.js`
or `team-member-cli.test.js` fails, stop and record it: this plan says none does.

### Task 4 — The command and the guide

Make the changes to `commands/sprint.md` and `templates/README.md`, commit, and run
`bash scripts/check-blueprint.sh`. It passes. Run `--guard team-member-cli` too.

### Task 5 — Checks and handover

Run `npm --prefix .tropis test` in the worktree; it passes. Run
`git diff --stat origin/main...HEAD`; every file is in *File Structure*. Add
`## Handover report` at the end of this plan (task completion, verification results with
each command and what it printed, scope, judgment calls, what the plan got wrong,
outstanding), commit, run the self-check again on that commit, and push the branch. Stop.

## Handover report

**Stopped at Task 3**, as Task 3 says to: an existing case in `guards/sprint.test.js`
that the plan says does not fail, fails. Tasks 0–2 are done, Task 3's change to the
eleven-states case is made and committed, and Tasks 4 and 5 (`commands/sprint.md`,
`templates/README.md`, the full self-check, `npm --prefix .tropis test`) are not done.

### The failing case

`the record on origin › † a local sprint file is carried to origin by the next change`
(`guards/sprint.test.js`, the line
`expect(onOrigin(a)).toEqual({ ...old, marks: { e1: { state: 'planning' } } });`).
It compares the whole record after `mark e1 planning`, not only `marks`, so the new
`moved` field Decision 2 has `mark` write makes it fail:

```
+   "moved": Object {
+     "e1": "2026-12-05T15:45:49Z",
+   },
```

The plan's list of tests asserting the record (lines 375, 1124, 1170, 1186) names this
line as asserting the mark's shape; it asserts the whole record. The mark there is made
without `at(...)`, so the time is the real clock's. A fix that keeps the case's strength
would mark with `at(...)` and expect `moved: { e1: <that time> }` beside `marks`; that
changes an existing expected output the plan did not name, so it is left to the reviewer.
No other existing case fails.

### Task completion

- Task 0: worktree from `origin/main` at `1398fc8`; `npm --prefix .tropis ci`;
  `bash scripts/check-blueprint.sh --guard sprint` passed, 52 of 52.
- Task 1 (`e0131fb`): `describe('idle team members', …)` with the five cases. Guard:
  5 failed, 52 passed. Failing: `† shows a team member that pushed recently as building,
  with how long ago it last moved, and no idle group`; `† shows apart, as idle, the team
  members that have not moved for over 60 minutes`; `† counts from the later of the
  branch's last push and the last mark`; `† times a merging team member too, from the
  sprint's start when nothing else moved`; `† mark records when the team member moved,
  and drop removes it from the record on origin`.
- Task 2 (`cbc60e5`, `eabcfee`): the script as *The change — `scripts/sprint.mjs`*
  says. Guard: the idle case, the eleven-states case and the local-sprint-file case
  failed. The idle case was my test's fault (`eabcfee`, below); the other two are the
  expected one and the one above.
- Task 3 (`7a4d9a4`): the eleven-states expected list as the plan gives it. Guard:
  1 failed (the case above), 56 passed. `bash scripts/check-blueprint.sh --guard
  team-member-cli`: passed, 30 of 30.

### Judgment calls

- The idle case compares `out.slice(2, 6)`, not `out.slice(2)`: on a local origin the
  status ends with `Sprint: open pull requests unknown — origin is not on GitHub.`,
  which the plan's case text did not account for.
- The drop case carries no `covers` tag: it runs none of the four criteria.
- `Sprint: the rest.` is printed whenever the needs-you or the idle group is, even when
  nothing follows it, as the needs-you group already did.
- `lastMoved` ignores an unparsable time rather than letting it make the age `NaN`.
- `docs/backlog-board/BOARD.md` is in the diff, outside *File Structure*: the commit hook
  rebuilt the board when the new `covers` tags made criteria 1, 2 and 4 covered at
  `unit`. I kept it, since it is generated from what is committed.

### Outstanding

- The failing case above: the reviewer's call.
- Task 4 and Task 5 as the plan writes them; the fresh-agent check on
  `commands/sprint.md` remains the reviewer's, as planned.

### Scope

`git diff --stat origin/main...HEAD` before this report: `docs/backlog-board/BOARD.md`,
`guards/sprint.test.js`, `scripts/sprint.mjs`.

## Review record

Reviewed by the specifying session (Claude Code 2.1.337 in a cloud session, node
v22.23.5, Linux x86_64), on 2026-12-05.

### Checks re-run

- `bash scripts/check-blueprint.sh --guard sprint`, on `c79ff0e`:
  `Tests: 57 passed, 57 total`. `--guard team-member-cli`: `Tests: 30 passed, 30 total`.
- **Re-broken:** `scripts/sprint.mjs` restored from `origin/main` in a throwaway commit,
  `--guard sprint`: `Tests: 7 failed, 50 passed, 57 total` (the five new cases, the
  eleven-states case and the whole-record case); the commit was then dropped.
- `bash scripts/check-blueprint.sh` on `c79ff0e`: `Self-check passed: every guard caught
  its defect, the clean baseline passed, and the framework repository's own guards
  passed.` `npm --prefix .tropis test`: `Test Suites: 14 passed, 14 total`,
  `Tests: 240 passed, 240 total`.

### Found

Fixed by the reviewer, on the branch. Understood and mechanical, so not sent back:

- `† a local sprint file is carried to origin by the next change` compares the whole
  record, so the new `moved` field made it fail. It now marks at a fixed time and expects
  `moved: { e1: '2026-11-02T10:05:00Z' }`, as strict as before. The plan wrongly listed it
  among the cases asserting only a mark's shape.
- Tasks 4 and 5 were not run by the executor, which stopped at Task 3. The reviewer made
  the two changes the plan gives verbatim, to `commands/sprint.md` and
  `templates/README.md`, and ran the checks above.
- After the fresh-agent check (below), one sentence of `commands/sprint.md` was tightened
  from "ask it before reporting that team member as at work" to "ask it about each team
  member shown as building or merging before reporting any as at work", because the
  probe read the old wording as asking only about team members that `status` showed at
  work.

### Fresh-agent check

(`commands/sprint.md` changes what the sprint session is told).
This is a fresh subagent with only the repository, on Claude Opus 5.5 in Claude Code
2.1.337, Linux x86_64. It was given an invented sprint: a `status` output with one team
member at work, two idle, and one shipped, and what the session tools would answer.
It was asked what to report for each. It reported the "at work" member whose session is
not running as idle, with the time `status` gave. It reported the idle member whose
session is running as running, waiting, and the one with no session found as `status`
has it. For each it quoted the new paragraph. Its one doubt, whether to ask about the
idle ones too, is what the tightened sentence settles. Nothing in this probe depended on
a hook.

### Scope

`git diff --stat origin/main...HEAD`: the files in *File Structure*, plus
`docs/backlog-board/BOARD.md`. The board hook rebuilt it from the new `covers` tags and
the status change, so it is the generated board every plan touches.

### Learnings routed

One learning, about this plan: *A table of what a change breaks
reads whole-record comparisons as shape checks*. The plan was written from a grep for
the mark's shape and missed a `toEqual` on the whole record. That is already the
planning rule's "Something else writes or reads a shape you are changing". No durable
change: the rule covers it, and adding a second copy is what `learnings.md` warns against.
No decision record: the choices (tip commit date as last push, a separate `moved` field,
60 minutes) are recorded in the plan and the script's header, and none reverses an
earlier decision.

### Outstanding disposition

Nothing left outstanding. The executor's open item, the whole-record case, is fixed
above.

### Merged because

Every criterion is met. Criteria 1, 2 and 4 are covered by the tagged cases in
`guards/sprint.test.js`, which go red against the old script. Criterion 3 is the new
paragraph in `commands/sprint.md`, and the fresh-agent check followed it. The
self-check and the installed checks pass after the rebase on `origin/main`.
