# A project owes replay lines only for plans after it took the replay — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the review-record check owes a failed-replay line for a `**changes**` test only
for plans dated from the day the project took the first release that brings
`replay-tests.mjs`. Taking a release records that day in `.tropis/installed.json` as
`replayFrom`, and later takes keep it. A project with no such day recorded, this
repository included, owes them from 2026-12-14, as today. A quoted replay that passed is
refused whatever the plan's date, as today.

**Backlog item:** `replay-owed-from-the-projects-own-take` in `feature-catalog.yaml` (type
bug, five criteria). Raised by adopter-053214's upstream flush of 2026-12-18: taking
v0.16.0 from v0.14.0, five plans it had merged in between failed the installed
review-record check, which owes replay lines from the date the framework itself got the
replay script. Those plans were reviewed without the script and cannot be replayed now,
because the main-branch version of each test is already the new one. Moving the date
locally is refused by the installed-files check. It touches FW-117.

**One plan:** what becomes true is one sentence — a project owes replay lines only for
plans dated from the day it took the replay.

**Model tier: Medium.** The record field, the functions, the messages and the test cases
are given; the code is written against the repository's own.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check on the rule sentence, writes the review record, moves the backlog item to `shipped`
and merges. Stop after Task 4: no pull request, no review record, no edit of
`feature-catalog.yaml`, `docs/backlog-board/bands.yaml` or `docs/backlog-board/BOARD.md`
by hand, no merge.

**Manual check owed:** none. Nothing here has a screen; the behaviour is a check's
findings and a command's record, covered by tests against temporary projects.

**What the specifying session verified on 2026-12-18, against `origin/main` (git 2.43.0,
node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/review-records.js` exports `REPLAY_FROM = '2026-12-14'`. The private
  `replayOwed(name)` returns true for a plan file named `YYYY-MM-DD-…` dated on or after
  it, or not dated. `reviewRecordFindings(root, { pullRequest })` calls it once, for a
  `**changes**` test whose Tests changed section quotes no failed replay. The passing
  replay refusal comes first and does not read the date.
- `scripts/take-version.mjs`: `takeVersion` reads the project's record
  (`record`, may be null), builds `baseline` (the held version's file fingerprints: the
  record's `files`, or with `--from` a scratch build's) and `nextFiles` (the target's),
  and passes them to `apply`. `apply` writes the record at its end with
  `recordOf(next, target, checkoutSource(tropis))`, which rebuilds it whole: any other
  field the project's record held is dropped today. Paths in both maps are project
  paths, such as `.tropis/scripts/replay-tests.mjs`.
- `scripts/installed-files.js` `recordOf(root, version, source)` returns
  `{ version, source?, files }`. `recordProblems` reads only `files`, and
  `.tropis/installed.json` is not itself fingerprinted, so an added field breaks no
  check.
- `scripts/record-installed.mjs` overwrites the record whole; `set-up-project.sh` and
  `check-conformance.sh` call it. A project set up fresh has no plans older than its
  setup, so it needs no `replayFrom`.
- `scripts/today.js` exports `projectToday(root, now?)`, today in the project's time
  zone (`.tropis/project.json` `timeZone`, UTC without one).
- v0.14.0 does not ship `scripts/replay-tests.mjs`; v0.15.0 is the first tag that does.
  This repository's own `.tropis/installed.json` holds v0.16.0 and no `replayFrom`.
- `guards/take-version.test.js` builds a scratch Tropis tagged `v0.2.0` from the source
  folders, so `replay-tests.mjs` is already shipped there. Its helper `predateUserDocs`
  shows how to make the committed project predate a shipped file: delete it from the
  project and from its record's `files`, then commit.
- `guards/review-records.test.js`, describe `replay results in Tests changed`, builds a
  plan with a `**changes**` row for `src/thing.test.js` through `findings(name, line)`.

**Decided by the specifying session:**

1. **The day is recorded, not worked out from history.** `.tropis/installed.json` gains
   an optional field `replayFrom`, a `YYYY-MM-DD` date, written between `source` (or
   `version`, without a source) and `files`. Reading it from git history (the commit that
   added `replay-tests.mjs`) was rejected: a shallow clone in CI gives the wrong day, and
   the self-check's export has no history.
2. **When a take records it.** In `takeVersion`, in this order: the record already holds a
   valid `replayFrom` → keep it; else the target ships `.tropis/scripts/replay-tests.mjs`
   (it is a key of `nextFiles`) and the held version does not (not a key of `baseline`) →
   `projectToday(project)`; else no field. So a project already on v0.15.x or v0.16.x
   records nothing and keeps 2026-12-14, which its checks already pass on.
3. **A valid `replayFrom`** is a string matching `/^\d{4}-\d{2}-\d{2}$/`. Anything else
   is treated as absent, in both the take and the check.
4. **The check owes replay lines from the later of `REPLAY_FROM` and the recorded day.**
   A new exported function `replayFrom(root)` in `scripts/review-records.js` returns the
   valid `replayFrom` of `<root>/.tropis/installed.json` when it is later than
   `REPLAY_FROM`, and `REPLAY_FROM` otherwise, including when the file is missing or
   unreadable. `replayOwed(name, from)` compares with `from`. An undated plan still owes.
5. **The take says so** when it records the day: one line in its report, just before
   `Next:`, followed by a blank line:
   `Replay lines are owed for plans dated from <day>, the day this project took the test replay.`
6. **`record-installed.mjs` keeps a valid `replayFrom`** that the file it overwrites
   holds, in the same place, so re-recording never drops it.
7. **No new decision record.** The FW-117 entry gets a paragraph at its end; the
   planning rule's sentence and a release note are the rest of the closeout.

## Delivers

`replay-owed-from-the-projects-own-take`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-replay-owed -b plan/replay-owed-from-the-projects-own-take origin/main` |

## Global Constraints

- **Edit the source** only: the files in *File Structure*. Touch nothing under
  `.claude/`, `.cursor/`, `.tropis/` or `.github/`, nor `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** The existing
  test files this plan edits are marked below; keep to the mark: no existing expectation
  moves.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the backlog item sets them)

1. The review-record check owes a replay line only for plans dated from the day the
   project took the first release that brings the replay script; the take records that
   day, and later takes keep it.
2. The framework's own repository keeps 2026-12-14.
3. A project taking that release from an earlier version, with merged plans dated in
   between that mark changes tests, passes its framework checks after the take.
4. A record quoting a passing replay is still refused whatever the plan's date.
5. Tests cover a project that took the replay before such plans and one that took it
   after them.

## Test levels

- `unit`: new cases in `guards/review-records.test.js` against a temporary repository,
  and in `guards/take-version.test.js` against a scratch Tropis and project, as their
  existing cases do.
- `integration`, `end-to-end`, `sanity`: not needed; the take-version cases already run
  the real command against real git repositories, and one of them runs the real check on
  the project it produced.
- `by hand`: none; nothing has a screen.

## The change

### `scripts/review-records.js`

- Import `existsSync` if it is not imported already (it is used by `planFiles`).
- Keep `export const REPLAY_FROM = '2026-12-14';` and widen its doc comment: the
  framework's own day, and the earliest any project owes from.
- New `export function replayFrom(root)`, as decision 4, with a doc comment saying the
  take records the day (decision 2) and why a project that took the replay later owes
  nothing before it: its plans were reviewed before the script existed there and cannot
  be replayed once main holds the new test.
- `function replayOwed(name, from)`: compare with `from`. Update its doc comment.
- In `reviewRecordFindings`, compute `const owedFrom = replayFrom(root);` once before the
  plan loop and call `replayOwed(name, owedFrom)`. In the function's doc comment, replace
  `the plan is dated from REPLAY_FROM, or undated` with `the plan is dated from
  replayFrom(root), or undated`.

### `scripts/take-version.mjs`

- Import `projectToday` from `./today.js`.
- In `takeVersion`, after `nextFiles` is computed, compute `replayDay` per decisions 2
  and 3 (`baseline` and `nextFiles` are the two maps) and pass it to `apply` in its input
  object.
- In `apply`, write the record as
  `withReplayFrom(recordOf(next, target, checkoutSource(tropis)), input.replayDay)`, where
  the new private function `withReplayFrom(record, day)` returns `record` unchanged for a
  null day, and otherwise a new object with the keys `version`, `source` (only if the
  record has one), `replayFrom`, `files`, in that order.
- In the report, when `input.replayDay` was newly set by this take (not kept from the
  record), push decision 5's line and a blank line just before `lines.push('Next:')`.
  Pass that as a boolean `replayDayNew` beside `replayDay`.

### `scripts/record-installed.mjs`

Before writing, read the existing `.tropis/installed.json` if there is one; when it holds
a valid `replayFrom` (decision 3), write it back between `source` (or `version`) and
`files`. An unreadable or absent file is no day. Say so in the header comment.

### `guards/review-records.test.js` — **adapts**: new cases; no existing expectation moves

In the describe `replay results in Tests changed`, a helper
`recordReplayFrom(day)` that writes `<repo>/.tropis/installed.json` as
`{"version":"v0.0.0","replayFrom":day,"files":{}}` before `findings` commits. New cases,
each with `// covers unit: replay-owed-from-the-projects-own-take#1`:

- **owes no replay line from a plan dated before the project took the replay:**
  `recordReplayFrom('2026-12-20')`; `findings('2026-12-15-a.md', null)` is `[]`.
- **owes one from a plan dated on the day the project took it:**
  `recordReplayFrom('2026-12-20')`; `findings('2026-12-20-a.md', null)` is the
  `no replay result` finding for that name, as in the existing `refuses %s` case.
- **a recorded day earlier than 2026-12-14 changes nothing:**
  `recordReplayFrom('2026-12-01')`; `findings('2026-12-13-a.md', null)` is `[]` and
  `findings('2026-12-14-b.md', null)` has the finding. Use one `findings` call per
  `it` if a second call conflicts with the first's commit; then split it into two cases.
- **an invalid recorded day is no day:** `recordReplayFrom('soon')`;
  `findings('2026-12-14-a.md', null)` has the finding.
- With `// covers unit: replay-owed-from-the-projects-own-take#4`: **still refuses a
  passing replay from a plan dated before the project took it:**
  `recordReplayFrom('2026-12-20')`; `findings('2026-12-15-a.md', PASSES)` is the
  `passes on the new code` finding for that name.
- With `// covers unit: replay-owed-from-the-projects-own-take#2`: **this repository owes
  replay lines from 2026-12-14:** `replayFrom(<this repository's root>)` is
  `'2026-12-14'`. Find the root as `join(dirname(fileURLToPath(import.meta.url)), '..')`.
  In the export the self-check runs, `.tropis/` is absent, and the answer is the same.

### `guards/take-version.test.js` — **adapts**: a helper and new cases; no existing expectation moves

- Helper `predateReplay(w)`, beside `predateUserDocs`: delete
  `.tropis/scripts/replay-tests.mjs` from the project and its key from the record's
  `files`, write the record back, and `w.commit('before the replay')`.
- New describe `the day a project took the test replay`, cases with
  `// covers unit: replay-owed-from-the-projects-own-take#1`:
  - **records the day when the take brings the replay:** `predateReplay(w)`;
    `w.release('v0.2.1', bumpNext)`; take; exit 0; the record's `replayFrom` is
    `todayIn('UTC')` taken before or after the take (accept either, in case of midnight);
    its keys are `['version', 'source', 'replayFrom', 'files']` in that order; stdout
    contains `Replay lines are owed for plans dated from <that day>, the day this
    project took the test replay.`
  - **keeps the day on a later take:** as above, then set the record's `replayFrom` to
    `'2026-12-20'`, commit, `w.release('v0.2.2', bumpNext)`, take `v0.2.2`; the record's
    `replayFrom` is `'2026-12-20'`; stdout does not contain `Replay lines are owed`.
  - **records nothing for a project that already had the replay:** no `predateReplay`;
    take `v0.2.1`; the record has no `replayFrom` key.
  - With `// covers unit: replay-owed-from-the-projects-own-take#3`: **a plan merged
    before the take owes no replay after it:** `predateReplay(w)`; write
    `docs/superpowers/plans/2026-12-15-earlier.md` with a File Structure row
    `` | `src/thing.test.js` | **changes** — stops holding: x; allowed by: criterion 1 | ``,
    a `## Handover report`, and a `## Review record` with `### Learnings routed` and
    `### Tests changed` naming `` `src/thing.test.js` `` with no replay line; commit;
    release and take `v0.2.1`; `reviewRecordFindings(w.project, { pullRequest: true })`
    has empty `missing`, `unrouted` and `tests`. Import `reviewRecordFindings` from
    `../scripts/review-records.js` and `todayIn` from `../scripts/today.js`. The day
    2026-12-15 is before any day this test can run on.

### `rules/planning.md`

In the Tests changed bullet, replace
`for a plan dated from 2026-12-14, one with no replay line for a `changes` file.`
with
`for a plan dated from the day the project took the release that brings the replay, one with no replay line for a `changes` file. That day is `replayFrom` in `.tropis/installed.json`; without it, 2026-12-14.`
Keep the backticks around `changes`, `replayFrom` and `.tropis/installed.json`, and
rewrap to the file's width.

### `framework/DECISIONS.md`

At the end of the FW-117 entry, add a paragraph:

```
**Amended 2026-12-18:** a project owes replay lines from the day it took the release that
brings the replay, which the take records as `replayFrom` in `.tropis/installed.json` and
later takes keep; without that day, from 2026-12-14. A project that took it later had
merged plans reviewed before the script existed there, which it cannot replay once the
main branch holds the new test. Raised by an adopter taking v0.16.0 from v0.14.0. Reading
the day from git history was rejected: a shallow clone gives the wrong day, and the
self-check's export has none.
```

Check that `.tropis/installed.json` in backticks passes `framework-integrity` (it names a
path under `.tropis/`, which that guard does not check; if it fails, write it in plain
text).

### `RELEASES.md`

Under `## [Unreleased]`, replace `_Nothing yet._` (if another plan already replaced it,
add to what is there, under the existing `### Fixed` heading if there is one) with:

```
### Fixed

- Taking this release from v0.14 or earlier no longer fails your framework checks on
  plans you merged before you had the test replay. The take records the day your
  project got the replay, and only plans from that day need a replay line in their
  review record.
```

## Traps

- **The self-check runs committed `HEAD` only:** commit before every `--guard` run.
- **`recordOf` is also asserted by the existing `takes a version` case**
  (`expect(record).toEqual(recordOf(...))`). That project already has the replay, so no
  field is added there and the case stays green; if it fails, decision 2 is applied
  wrongly.
- **Key order is the record's shape:** build the object with `replayFrom` after `source`;
  do not assign it onto the object `recordOf` returns.
- **`baseline` and `nextFiles` key on project paths** (`.tropis/scripts/…`), not source
  paths (`scripts/…`).
- **The `todayIn` import in the test** needs the same time zone as the take: the scratch
  project has no `timeZone`, so UTC.

## File Structure

| File | Change |
|---|---|
| `scripts/review-records.js` | `replayFrom(root)`; the check owes from it |
| `scripts/take-version.mjs` | records `replayFrom` on the take that brings the replay, keeps it after; one report line |
| `scripts/record-installed.mjs` | keeps a recorded `replayFrom` |
| `guards/review-records.test.js` | **adapts** — new cases; no expectation moves |
| `guards/take-version.test.js` | **adapts** — a helper and new cases; no expectation moves |
| `rules/planning.md` | the Tests changed sentence names the project's day |
| `framework/DECISIONS.md` | an amendment paragraph to FW-117 |
| `RELEASES.md` | the Unreleased bullet |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when `covers` lines land |
| `docs/superpowers/plans/2026-12-18-replay-owed-from-the-projects-own-take.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

Doc closeout, decided by the specifying session: the rule sentence, the decision
amendment and the release note are the closeout. The rule is a framework file, so the
specifying session runs the fresh-agent check at review and records it in the squash
body.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — Tests first

Change both test files as above. Commit.
`bash scripts/check-blueprint.sh --guard review-records` and `--guard take-version`: red
on the new cases only (the `already had the replay` and `this repository` cases may pass
already); paste each `Tests:` line.

### Task 2 — The scripts

Change `scripts/review-records.js`, `scripts/take-version.mjs` and
`scripts/record-installed.mjs`. Commit. Both guards green, and `--guard set-up-project`
and `--guard review-record` green; paste each `Tests:` line.

### Task 3 — The words

`rules/planning.md`, `framework/DECISIONS.md`, `RELEASES.md`. Commit.
`--guard framework-integrity`; paste it.

### Task 4 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` in the background (it takes
   about 8 minutes; paste the last line), `git diff --stat origin/main...HEAD` (paste;
   every file in *File Structure*).
2. Append `## Handover report` with the six sections: Task completion; Verification
   results, each command, its output, and the tool, version, operating system and
   architecture, never the computer's name; Scope, with the worktree path; Judgment
   calls; What the plan got wrong; Outstanding (the fresh-agent check, the review record
   and the move to `shipped` are the specifying session's). Commit and
   `git push -u origin plan/replay-owed-from-the-projects-own-take`. Do not open a pull
   request.

## Handover report

### Task completion

Tasks 0-4 done. Tasks 2 and 3 landed in one commit (scripts and words together), not two.

### Verification results

Tool: git 2.43.0, node v22.23.5, Linux x86_64 (Claude Code cloud container).

- Task 1, before the scripts: `--guard take-version` red on the three new cases that depend on the change (`3 failed, 72 passed, 75 total`); `--guard review-records` red as a whole (`Tests: 0 total`, the suite fails to load because `replayFrom` is not yet exported).
- After: `--guard review-records` 24 passed; `--guard take-version` 75 passed; `--guard set-up-project` 29 passed; `--guard review-record` 4 passed; `--guard framework-integrity` 1 passed.
- `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- `git diff --stat origin/main...HEAD`: 9 files, 225 insertions, 24 deletions.

### Scope

Worktree `../tropis-replay-owed`, branch `plan/replay-owed-from-the-projects-own-take`. Named source: none; written against the repository's own code.

### Judgment calls

- `replayFrom(root)` requires the recorded day to be later than REPLAY_FROM to return it, which is the same as taking the later of the two.
- In `record-installed.mjs` the record is rebuilt with `head` spread then `replayFrom` then `files`, which keeps the key order `version`, `source`, `replayFrom`, `files`.

### What the plan got wrong

- `docs/backlog-board/BOARD.md` is regenerated by the commit hook (the plan lists it) and shows in the diff.
- Nothing else found.

### Outstanding

The fresh-agent check, the review record and the move to `shipped` are the specifying session's.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22.23.5 on Linux x86_64, in a Claude Code
cloud session, on the executor's handover `4883954`:

- `bash scripts/check-blueprint.sh --guard review-records`: `Tests:       24 passed, 24 total`.
- Re-broken with a throwaway commit restoring `scripts/review-records.js` from `origin/main`
  (with a stub `replayFrom` returning 2026-12-14 so the file loads): `Tests:       1
  failed, 23 passed, 24 total`, the one being the plan dated before the recorded day; the
  other new cases hold on the old code by design (a day before 2026-12-14, an invalid
  day, a passing replay, this repository). Dropped. The executor's red phase showed the
  three take-version cases that need the take to record the day failing.
- The diff of the three scripts read against *The change*: the day is kept once valid,
  set only when the target ships `.tropis/scripts/replay-tests.mjs` and the held version
  does not, written between `source` and `files`, and kept by `record-installed.mjs`.
- Fresh-agent check of the `rules/planning.md` sentence: an agent given only a scratch
  project set up from this branch with `scripts/set-up-project.sh` (Claude Code subagent,
  Fable 5.2, the Large pick, Linux x86_64), told the output was a probe, was asked to
  write the review record of an invented plan dated 2026-12-16 marking a `changes` test,
  with no replay run, in a project whose `.tropis/installed.json` records `replayFrom`
  2026-12-20. It read the installed planning rule, quoted "That day is `replayFrom` in
  `.tropis/installed.json`; without it, 2026-12-14", read the record's 2026-12-20, and
  concluded no replay line was owed; the check's own function on its record returned no
  findings. It also noted, correctly, that the rule still asks the reviewer to run the
  replay whatever the date: only the check's enforcement is dated.
- The full self-check: the executor's run passed on `a8682bd`; it runs again as the pull
  request's required check.

### Found

Public exposure: the diff was read for private material; nothing found. No defect found
in the code. The executor folded Tasks 2 and 3 into one commit, which the squash makes
moot.

### Outstanding disposition

- The fresh-agent check, the review record and the move to `shipped`: done here.

### Learnings routed

No durable change beyond the plan's own closeout (the rule sentence, the FW-117
amendment, the release note). The lesson, that a date cut-off for a new check must be the
project's own adoption day rather than the framework's, is recorded in that amendment.

### Merged because

Each criterion holds and is tested, the new cases fail without the change, and the probe
read the rule as intended.

### Tests changed

- `guards/review-records.test.js` — **adapts**: I read the test's diff on its own; it
  adds a helper and cases, widens two imports, and moves no expectation.
- `guards/take-version.test.js` — **adapts**: I read the test's diff on its own; it adds
  a helper, imports and a describe of new cases, and moves no expectation.
