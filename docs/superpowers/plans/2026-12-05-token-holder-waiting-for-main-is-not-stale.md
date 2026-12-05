# A token holder waiting for the main branch's run is not called stale — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** where `origin` is on GitHub, a merge token held by a branch whose pull request
has merged since the token was taken is not judged stale while the main branch's push
run of the pipeline on that merge commit has not finished. Once that run has finished,
or where the host cannot be asked about it, the token is judged as before.

**Backlog item:** `token-holder-waiting-for-main-is-not-stale` in `feature-catalog.yaml`
(type bug). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a holder doing what the merge sequence
tells it to, waiting for the run its merge started, is not called stale.

**Model tier: Medium.** The script change is given verbatim; the executor writes the
guard cases Task 2 describes against the stub the guard already has.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check the `framework/workflow.md` change owes, moves the backlog item to
`shipped` on this branch and merges. Stop after Task 4. Do not open a pull request, edit
`feature-catalog.yaml` or merge.

**No manual check is owed:** nothing has a screen; the guard drives the script against a
faked GitHub.

## Why

`framework/workflow.md`, *Merge and clean up*, has the holder keep the token after its
pull request merges, until `main-status.mjs --pull-request <N>` has reported on the run
the merge started on `main`, and only then release it. That run can take longer than
`STALE_MINUTES` (30) after the take. Meanwhile the repository deletes the merged head
branch, so `scripts/merge-token.mjs` `judgeStale` finds no open pull request and no
branch (`tipMinutes === null`) and, once the token is 30 minutes old, calls the holder
stale. Every waiting `take` then exits 3 with `STOPPED: … which is stale`, and `/next`
shows it as stale: a stop that needs the developer's word to clear, for a holder that is
doing exactly what it was told.

**Chosen:** when GitHub otherwise shows the holder stale, ask one more thing: whether a
pull request from the holder's branch merged at or after the token's `taken` time and
the push run of `pipeline.yml` (`WORKFLOW`, exported by `scripts/main-status.mjs`) on its
merge commit has not completed. If so, it is not stale. A merge with no run listed yet
counts as pending for `STALE_MINUTES` after `merged_at`, since GitHub lists a push run a
few seconds after the push. Any error from these two reads, or an origin that is not on
GitHub, leaves the judgement as it is today, as the backlog item's fourth criterion asks.

**Rejected:**

- **A longer `STALE_MINUTES`.** It delays finding a holder that really was abandoned, and
  no fixed figure covers a slow pipeline.
- **Releasing the token at merge, before the main branch's run.** The workflow keeps it
  so that the next pull request does not merge on top of a main branch about to turn
  red; that is FW-049's arrangement, not this item's to change.
- **Treating an error in the new reads as pending.** The holder would then never turn
  stale where the runs cannot be read, which the backlog item rules out: there the token
  is judged as today.

## What the specifying session verified on 2026-12-05, against `origin/main` at `8933312`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- `scripts/merge-token.mjs` imports `{ originOnGitHub }` from `./main-status.mjs`;
  `scripts/main-status.mjs` exports `WORKFLOW = 'pipeline.yml'`.
- `isStale({ kind, minutes, openPull, tipMinutes })` is exported and is the only
  decision; `judgeStale(ctx, marker, minutes, now)` (GitHub) ends with
  `return isStale({ kind: marker.kind, minutes, openPull, tipMinutes });`.
  `judgeStaleByGit` (not GitHub) also calls `isStale`. `judgeHolder` calls one of the two
  and is used by both `tokenStatus` and `take` (including `--once`).
- The helper `gh(ctx, args)` returns `{ status, stdout, stderr, error }`, `error` set on
  any failure; `minutesSince(ms, now)` exists.
- `guards/merge-token.test.js`, describe `'against an origin on GitHub, faked'`: the
  stub gh (`STUB_GH`) answers any URL starting `repos/{owner}/{repo}/pulls` with
  `state.pulls`, `/branches/` with `state.branch`, and exits 99 on anything else;
  `stage({ planted, ...initial })` writes `initial` to `state.json`; helpers `ago`,
  `message`, `run`, `scriptOf` exist. The describe `'isStale'` has `it.each` tables.
  The file has no `// covers` tags yet; its first line is `// Level: unit`.
- `guards/next-report.test.js` and `guards/sprint.test.js` have stub gh of their own;
  the new reads run only when a branch holder is otherwise stale on a GitHub origin.
- `framework/workflow.md`, *The merge token*, has the bullet starting
  `- **A stale token is broken only on the developer's word.**`.
- `RELEASES.md` `## [Unreleased]` holds only `_Nothing yet._`. The last decision is
  FW-089.

---

## Delivers

token-holder-waiting-for-main-is-not-stale

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-holder-stale -b plan/token-holder-waiting-for-main-is-not-stale origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Change an
  existing assertion only where Task 2 says so, and list each one in the handover.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `scripts/merge-token.mjs` | `isStale` takes `mainRunPending`; `mainRunPending` asks GitHub; `judgeStale` uses it; header comment |
| `guards/merge-token.test.js` | the stub answers closed pull requests and runs; the cases of Task 2 |
| `framework/workflow.md` | two sentences in the stale-token bullet |
| `framework/DECISIONS.md` | FW-090 |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/backlog-board/BOARD.md` | rebuilt with the move to `shipped` (the specifying session, at merge) |
| `docs/superpowers/plans/2026-12-05-token-holder-waiting-for-main-is-not-stale.md` | this plan; the handover report |

## Task 1 — the script

In `scripts/merge-token.mjs`:

1. Change the import line to `import { originOnGitHub, WORKFLOW } from './main-status.mjs';`

2. Replace `isStale` and its comment with:

   ```js
   /**
    * Whether a held token has been abandoned: held by a branch for at least STALE_MINUTES
    * with no open pull request, no push in that time, and no main-branch run still going
    * for a pull request of the holder's that merged. `tipMinutes` is the age of the
    * branch's last commit, null when the branch does not exist. A hold is never stale.
    */
   export function isStale({ kind, minutes, openPull, tipMinutes, mainRunPending = false }) {
     return kind === 'branch' && typeof minutes === 'number' && minutes >= STALE_MINUTES
       && !openPull && !mainRunPending && (tipMinutes === null || tipMinutes >= STALE_MINUTES);
   }
   ```

3. In `judgeStale`, replace its last line
   `return isStale({ kind: marker.kind, minutes, openPull, tipMinutes });` with:

   ```js
     const judged = { kind: marker.kind, minutes, openPull, tipMinutes };
     if (!isStale(judged)) return false;
     return isStale({ ...judged, mainRunPending: mainRunPending(ctx, marker, now) });
   ```

   and add directly after `judgeStale`:

   ```js
   /**
    * Whether the holder is waiting for the main branch's run on its own merge, as the
    * merge sequence has it do before releasing: a pull request from the holder's branch
    * merged at or after `taken`, and the push run of WORKFLOW on its merge commit not yet
    * completed, or not yet listed within STALE_MINUTES of the merge. An error in either
    * read means not pending, so the holder is judged as it was before this was asked.
    */
   function mainRunPending(ctx, marker, now) {
     const closed = gh(ctx, ['api', 'repos/{owner}/{repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100']);
     if (closed.error) return false;
     let list;
     try {
       list = JSON.parse(closed.stdout);
     } catch {
       return false;
     }
     if (!Array.isArray(list)) return false;
     const taken = Date.parse(marker.taken);
     const merged = list
       .filter((pull) => pull?.head?.ref === marker.holder && typeof pull.merge_commit_sha === 'string'
         && typeof pull.merged_at === 'string' && Date.parse(pull.merged_at) >= taken)
       .sort((a, b) => Date.parse(b.merged_at) - Date.parse(a.merged_at))[0];
     if (!merged) return false;
     const runs = gh(ctx, ['api',
       `repos/{owner}/{repo}/actions/workflows/${WORKFLOW}/runs?head_sha=${merged.merge_commit_sha}&event=push&per_page=100`]);
     if (runs.error) return false;
     let found;
     try {
       found = JSON.parse(runs.stdout).workflow_runs;
     } catch {
       return false;
     }
     if (!Array.isArray(found)) return false;
     if (found.length === 0) return minutesSince(Date.parse(merged.merged_at), now) < STALE_MINUTES;
     return found.some((run) => run?.status !== 'completed');
   }
   ```

4. In the file's header comment, change the sentence
   `Only judging whether a holder went stale asks GitHub through \`gh\`, which reads.` to
   `Only judging whether a holder went stale asks GitHub through \`gh\`, which reads: its
   pull requests, its branch, and the main branch's run on its merge (decision FW-090).`
   (wrapped to the comment's width).

Leave `staleReason`, `judgeStaleByGit` and every printed line as they are.

## Task 2 — the guard

In `guards/merge-token.test.js`:

1. **The stub.** In `STUB_GH`, replace the `pulls` branch so that a URL containing
   `state=closed` answers `state.closed || []` and any other pulls URL answers
   `state.pulls || []` as now; and add, before the final `else`, a branch for a URL
   containing `/actions/workflows/`: when `state.runsError` is set, `fail(403, 'Resource
   not accessible by integration', true)`; otherwise print
   `JSON.stringify({ workflow_runs: state.runs || [] })`. Update the comment above
   `STUB_GH` to name `closed`, `runs` and `runsError`. Existing cases pass no `closed`, so
   they are judged as before; none of their assertions changes.

2. **`isStale`.** Add to the `'is not stale for %s'` table the row
   `['a main-branch run still going for its merged pull request', { ...base, mainRunPending: true }]`.
   Tag the `describe('isStale'` block's second `it.each` with
   `// covers unit: token-holder-waiting-for-main-is-not-stale#1` on the line above it.

3. **New cases**, in the describe `'against an origin on GitHub, faked'`, each with
   `planted: message('plan/x', ago(T))`, `pulls: []`, `branch: null` (the head branch
   deleted on merge), and a `closed` entry
   `{ head: { ref: 'plan/x' }, merged_at: ago(M), merge_commit_sha: 'abc123' }` unless
   said otherwise. "Status" means `run(clone, [], env).stdout`; "once" means
   `run(clone, ['take', '--holder', 'plan/a', '--once'], env)`. Tag each `it(` with the
   criteria in brackets, as `// covers unit: token-holder-waiting-for-main-is-not-stale#<n>`
   on the line above it.

   a. *(#1)* T = 300, M = 280, `runs: [{ status: 'in_progress' }]`: status contains
      `held by plan/x for 300 min` and not `stale`; once exits 5 with stdout
      `Still waiting: the merge token is held by plan/x.\n`; and the stub's log
      (`calls()`) has a call whose URL contains
      `actions/workflows/pipeline.yml/runs?head_sha=abc123&event=push`. Repeat the status
      assertion with `runs: [{ status: 'queued' }]`.
   b. *(#1)* T = 45, M = 5, `runs: []` (merged, run not listed yet): status has no
      `stale`.
   c. *(#2)* T = 45, M = 40, `runs: [{ status: 'completed', conclusion: 'success' }]`:
      status contains `stale` and `break --holder plan/x`; once exits 3 with stdout
      starting `STOPPED: waiting for the token, held by plan/x, which is stale`. Repeat
      the status assertion with `conclusion: 'failure'`, and with `runs: []` and M = 40
      (merged 40 minutes ago, still no run).
   d. *(#3)* T = 45: status contains `stale` with `closed: []`; with a closed pull request
      of `plan/x` whose `merged_at` is `null` (closed unmerged); with one merged at
      M = 50 (before the take) and `runs: [{ status: 'in_progress' }]`; and with one of
      another branch, `head: { ref: 'plan/other' }`, M = 5, `runs: [{ status: 'in_progress' }]`.
   e. *(#4)* T = 45, M = 40, `runsError: true`: status contains `stale`, as today.

   Also tag the existing test `'shows that holder as stale in the status line, and not
   once its branch has a push'` (the local, non-GitHub origin) with
   `// covers unit: token-holder-waiting-for-main-is-not-stale#4`: it shows an origin
   that cannot be asked judged as today.

Commit the guard first, run `bash scripts/check-blueprint.sh --guard merge-token` on that
commit, before Task 1, and see cases 2, a and b go red (c, d, e pass on the old script,
which is right: they assert it unchanged). Record the red summary line and the failing
test names in the handover. Then commit Task 1 and see the guard pass.

## Task 3 — the documents

1. `framework/workflow.md`, *The merge token*, in the bullet starting
   `- **A stale token is broken only on the developer's word.**`, after the sentence
   ending `` `node .tropis/scripts/merge-token.mjs break --holder <holder>`. `` and before
   `A hold is never stale.`, insert:

   > Where `origin` is on GitHub, a token whose holder's pull request has merged is not
   > stale while the main branch's run on the merge commit has not finished: the holder
   > is waiting for that run, as *Merge and clean up* says. Once the run has finished,
   > or where the runs cannot be read, the 30 minutes apply as before.

   Rewrap the bullet to the file's width; change nothing else in it.

2. `framework/DECISIONS.md`: append after FW-089, matching FW-089's layout (Date and
   Status line, then **Decision:**, **Context:**, **Alternatives considered:**,
   **Consequences:**):

   ```markdown
   ## FW-090: A holder waiting for the main branch's run on its merge is not stale

   **Date:** 2026-12-05 · **Status:** Accepted; built by the backlog item
   `token-holder-waiting-for-main-is-not-stale`. Amends FW-049.

   **Decision:** Where `origin` is on GitHub and a branch holder would otherwise be
   stale, the token asks whether a pull request from that branch merged at or after the
   take and the push run of the pipeline on its merge commit has not completed. If so,
   the holder is not stale. A merge whose run is not listed yet counts as pending for 30
   minutes after the merge. Where `origin` is not on GitHub, or either read fails, the
   holder is judged as before.

   **Context:** The merge sequence has the holder keep the token until the wait for the
   main branch has reported. By then the repository has deleted the merged branch, so
   the holder showed no open pull request and no push, and after 30 minutes every
   waiting session stopped on a stale line that only the developer could clear.

   **Alternatives considered:** a longer stale time, which delays finding a holder that
   really was abandoned and fits no particular pipeline; releasing at merge, which lets
   the next pull request merge onto a main branch about to turn red; and counting a
   failed read as pending, under which a holder whose runs cannot be read never turns
   stale.

   **Consequences:** Only the 100 most recently updated closed pull requests are read,
   enough for a merge within the stale time. A run re-run by hand on the merge commit is
   pending again while it runs.
   ```

3. `RELEASES.md`: under `## [Unreleased]`, replace `_Nothing yet._` with:

   ```markdown
   ### Smaller corrections

   - A session waiting for the merge token no longer stops on a stale holder whose pull request has merged and is waiting for the main branch's run on it (FW-090).
   ```

## Task 4 — verification, then the handover report

Commit after Tasks 1–3, then:

1. `git diff --stat origin/main...HEAD` lists only the files in *File Structure*, less
   `feature-catalog.yaml` and `docs/backlog-board/BOARD.md`. Anything else: remove it, or
   stop and say why in the handover.
2. `bash scripts/check-blueprint.sh --guard merge-token` prints
   `Guard merge-token passed against a clean composed project.` (it fails, naming the
   failing tests, otherwise: fix the work and run it again).
3. `bash scripts/check-blueprint.sh --guard framework-integrity`,
   `--guard next-report` and `--guard sprint` each print `Guard <name> passed …`.
4. `bash scripts/check-blueprint.sh` ends `Self-check passed` (it fails naming a guard
   otherwise).
5. `npm --prefix .tropis test` passes (run `npm --prefix .tropis ci` first in the fresh
   worktree).
6. Append to this plan a `## Handover report` with the subsections `### Task completion`,
   `### Verification results`, `### Scope`, `### Judgment calls`,
   `### What the plan got wrong` and `### Outstanding`, filled in; commit it, run checks
   2 and 4 again on that commit, and push the branch. Stop. (The heading is not in the
   plan until then: the backlog guard reads a plan carrying it as executed.)

## Traps

- **`check-blueprint.sh --guard` reads committed `HEAD`:** commit before running it; the
  red run of Task 2 is a real commit of the guard alone, before the script change.
- **Cases c, d and e pass on the old script.** They are there to show the change did not
  widen the exemption; do not change them to make them go red.
- **An error in the new reads is not pending.** The file's other GitHub reads treat an
  error as "not stale"; this one deliberately falls back to the old judgement instead
  (the backlog item's fourth criterion). Do not "make it consistent".
- **The stub exits 99 on a URL it does not know**, which `gh()` reports as an error; a
  case asserting "not stale" can then pass for the wrong reason. Case a's check of the
  stub log is what rules that out.
- **Do not change `staleReason` or any printed line**: other guards and `/next` read
  them.

## Handover report

### Task completion

- **Task 1** — done as given: `scripts/merge-token.mjs` imports `WORKFLOW`; `isStale`
  takes `mainRunPending`; `judgeStale` asks `mainRunPending` only when the holder is
  otherwise stale; header comment names the three reads and FW-090. `staleReason`,
  `judgeStaleByGit` and every printed line unchanged.
- **Task 2** — done: the stub answers `state=closed` pulls from `closed` and
  `/actions/workflows/` from `runs` / `runsError`, comment updated; the `isStale` row
  added and tagged `#1`; cases a–e added, each tagged; the local-origin stale test tagged
  `#4`. No existing assertion changed. Cases a–e sit in a nested
  `describe('a holder whose pull request has merged')` inside
  `'against an origin on GitHub, faked'`, sharing small helpers.
- **Task 3** — done as given: the workflow bullet, FW-090, the release-notes bullet.

### Verification results

- Red run, guard alone committed (`c589560`), before Task 1:
  `Tests: 3 failed, 47 passed, 50 total` / `Guard merge-token FAILED against a clean
  composed project.` Failing:
  - `isStale › is not stale for a main-branch run still going for its merged pull request`
  - `… a holder whose pull request has merged › is not stale while the main branch's run on its merge commit has not finished`
  - `… a holder whose pull request has merged › is not stale when it merged a few minutes ago and its run is not listed yet`
  Cases c, d, e passed on the old script, as the plan expects.
- After Task 1: `Tests: 50 passed, 50 total` / `Guard merge-token passed against a clean
  composed project.`
- `--guard framework-integrity`, `next-report`, `sprint`: each passed.
- `bash scripts/check-blueprint.sh`: `Self-check passed: …`.
- `npm --prefix .tropis test`: 14 suites, 246 tests passed.
- (git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

### Scope

`git diff --stat origin/main...HEAD`: `RELEASES.md`, `docs/backlog-board/BOARD.md`,
`framework/DECISIONS.md`, `framework/workflow.md`, `guards/merge-token.test.js`,
`scripts/merge-token.mjs`, and this plan. `feature-catalog.yaml` untouched.

### Judgment calls

- **`docs/backlog-board/BOARD.md` changed on this branch.** The commit hook rebuilt the
  board when the guard commit added the `// covers` tags: the item's four criteria now
  read `unit` instead of `gap`, and the coverage count went from 24 to 28 of 840. It is
  generated output and in the File Structure table, so it was kept rather than reverted;
  the specifying session rebuilds it again with the move to `shipped`.
- Cases a–e grouped in a nested describe with helpers `merged`, `held`, `status`,
  `once`, instead of five flat `it`s repeating the staging; each assertion is the one
  the plan lists.
- Source worked from: none beyond this plan's verbatim code and the guard's existing
  stub and helpers.

### What the plan got wrong

- File Structure says the board is rebuilt by the specifying session at merge; in fact
  the commit hook rebuilds it as soon as a `covers` tag is committed, so the executor's
  branch already carries a board change.

### Outstanding

- Fresh-agent check for the `framework/workflow.md` change, the move to `shipped` and the
  merge: the specifying session's, per the plan.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22, git 2.43, Linux x86_64).

- `bash scripts/check-blueprint.sh --guard merge-token` on the executor's last commit: `Guard merge-token passed against a clean composed project.`
- Re-broken: a throwaway commit restoring `scripts/merge-token.mjs` from `origin/main`, then the same guard: `Tests: 3 failed, 47 passed, 50 total`, the new `isStale` row and cases a and b, as the handover reports. The commit was dropped.
- `git diff --stat origin/main...HEAD`: the files of *File Structure*, the backlog and the board included; nothing else.
- The script diff matches Task 1 verbatim; the guard diff adds the cases of Task 2 and changes no existing assertion.
- The full self-check and the installed release's tests are the executor's figures above; the required check `pipeline / gate` runs the self-check again on the merged commit.
- Fresh-agent check of the `framework/workflow.md` clause: Claude Code 2.1.337, `claude -p --model claude-opus-5-5 --output-format stream-json --verbose --disallowedTools Bash,Edit,Write`, Linux x86_64, in a cloud session (no personal instructions loaded). Asked, as a probe to be discarded, whether a token held 42 minutes by a branch whose pull request merged 15 minutes ago, with the main branch's run still going, is stale. Its calls were a Grep and a Read of `framework/workflow.md`; it quoted the new sentences, answered "not stale", kept waiting with `take --once`, and said the 30 minutes apply again once the run finishes. It found what the clause intended.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; nothing.

The board change the handover reports is the commit hook rebuilding a generated file after the `// covers` tags; it is right, and the plan's table was wrong to say only the merge rebuilds it.

Renumbered at merge: another plan landed its own FW-090 first, so this decision is FW-091 in `framework/DECISIONS.md`, `RELEASES.md` and the script's header comment. The plan text above keeps the number it was written with. A mechanical fix by the reviewer, made on the branch.

### Outstanding disposition

- The handover's Outstanding (fresh-agent check, move to shipped, merge): done here.
- The probe raised two gaps. That a token can turn stale as soon as the run finishes, with no further grace: dropped, it is what the backlog item's second criterion asks ("as before"). That a holder keeping the token for a follow-up pull request from another branch could look stale: dropped, FW-089 moved the usual follow-up, the move to shipped, into the plan's own pull request, and a follow-up that remains opens within minutes, well inside the 30.

### Learnings routed

The plan's wrong claim about the board (a guard commit that adds `// covers` tags rebuilds it at once) is specific to how this plan's table was worded; File Structure already lists the board, so nothing generalises. No durable change beyond FW-091 and the workflow sentences.

### Merged because

The guard goes red without the fix and green with it, the diff is the plan's, and a fresh agent applied the new clause correctly.
