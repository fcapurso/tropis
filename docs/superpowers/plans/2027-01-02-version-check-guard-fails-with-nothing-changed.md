# The version check does not depend on git's upkeep — Implementation Plan

**Goal:** the version check gives the same verdict however busy the machine is, whatever git's own
upkeep is doing beside it.

**Backlog item:** `version-check-guard-fails-with-nothing-changed`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

## Why

Checked at `6d8ab98`.

The guard's case "gives a line naming what the release removed as a step" failed in run 53036296974,
attempt 1, and passed in attempt 2 of the same commit. The log says only that the verdict was
`not now`.

- `checkVersion` in `scripts/check-version.mjs` commits the take in its scratch copy
  (`commitInClone`), then at once copies that copy (`copyOf`, with `cpSync`), for a second run of the
  checks without the lines that name what the release removed. When the copying throws, `copyOf`
  returns null, nothing is excused, and the failures of those lines count against the release:
  `not now`. The report does not say that the second run never happened.
- `git commit` starts `git maintenance run --auto`. Git 2.47 and later leave it running in the
  background, where it holds `.git/objects/maintenance.lock` for some milliseconds and then deletes
  it. `cpSync` lists the folder, then fails with `ENOENT` on the file that went meanwhile.
- The runner had git 2.56.1 (the job's log). The item's attempts to make the case fail ran where git
  is 2.43, which does not leave it in the background.

Measured with git 2.56.1 built from its source, git 2.43.0 and Node v22.24.0, on Linux x86_64 with
four cores:

| What ran | Tries | Copies that failed |
|---|---|---|
| a commit, then `cpSync` of the repository, git 2.56.1 | 119 | 31, all `ENOENT` on `.git/objects` |
| the same, git 2.43.0 | 117 | 0 |
| the same, git 2.56.1 with `maintenance.autoDetach=false` | 117 | 0 |
| the check itself up to its copy, git 2.56.1, four busy processes beside it | 32 | 1, the same error |
| the same, with `maintenance.auto=false` | 16 | 0 |
| the same, git 2.56.1, without the busy processes | 33 | 0 |

The time limit of an inner test, the item's suspect, is not the cause as far as can be told: the
slowest check in such a project took 49 ms, and the limit is 5 s. The report of the failed run is
gone, so that this race is what happened in that run is inferred: it gives that verdict, it needs
that git, and it comes with load.

## Decisions

1. **The scratch copy is cloned with git's automatic upkeep off**: `maintenance.auto=false`, and
   `gc.auto=0` for a git too old to know the first. It is written in the copy's own configuration, so
   it holds for every git command run there, a project's stages included, and the second copy has it
   too. The copy is deleted minutes later, so upkeep is of no use there. Waiting for the lock or
   trying the copy again would leave the race and hide it.
2. **When the second run cannot be made, the report says so and why.** It happens where the copy, its
   commit or the run of its checks fails. The verdict stays `not now`: nothing showed that the lines
   are the only cause. Without this line, the whole report of the failed run would not have told the
   cause either.
3. **The guard adds the whole report to the failure of a case**, by its last run of the check.
4. **The guard's own repositories have the upkeep off too**, since the check clones one just after a
   commit there.

## Delivers

version-check-guard-fails-with-nothing-changed

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-version-check -b plan/version-check-guard-fails-with-nothing-changed origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- The repository is public: nothing names a project.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- A test cannot rely on the race, which a fast machine rarely shows. It looks at what git starts.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the failure of a case carries the report.
- `integration`: what the check does in real repositories: which git commands it starts, and what it
  reports when the copy cannot be made.
- `end-to-end`: the candidate try before the release. Nothing to write.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `scripts/check-version.mjs` | the scratch copy's configuration; the line in the report |
| `guards/check-version.test.js` | **adapts**: new cases, and a failing case prints the report |
| `framework/DECISIONS.md` | FW-142 says what the report does when the second run cannot be made |
| `RELEASES.md` | the fix |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2027-01-02-version-check-guard-fails-with-nothing-changed.md` | handover report, review record |

## Tasks

1. The new cases, seen to fail. Then the script.
2. The decision, the release note.
3. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard check-version` | all cases pass | names the failing case, with the report |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| the new cases with `scripts/check-version.mjs` of `main` | cannot pass there | they pass, so they prove nothing |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | a case that records every git command of a whole check with `GIT_TRACE`, finds the commit of the take and no upkeep |
| 2 | a case where the project's stage leaves a named pipe, which cannot be copied, and the report says so |
| 3 | a case that fails on purpose inside the guard's own wrapper, and whose error holds the report |

Append a handover report to this file when the work is committed.

## Handover report

### Task completion

Tasks 1 and 2 are built. The move of the backlog item to `shipped`, its `modules` and its band are
left for the commit that merges.

### Verification results

Linux x86_64, Node v22.24.0, git 2.43.0 and, where it says so, git 2.56.1 built from its source:

- The cases that the change to the script answers failed with the script of `main`: the trace showed `git maintenance run --auto
  --quiet` after each commit, and a stage in the way of the second copy changed nothing in the
  report. They pass with the change. Two more cases pass there too: the one where no second run is
  needed, and the one on the guard's own failure output, which reads nothing of the script. The upkeep case and the case that had failed in the run pass
  with git 2.56.1 too.
- The check up to its copy, with git 2.56.1 and the self-check running beside it: 68 tries, no copy
  failed. Before the change, 1 of 32 did. So few failures before prove little alone; what proves the
  fix is that no upkeep starts.
- A failing case prints the whole report between the message and the code, seen in the cases above
  while they failed.

### Scope

Every changed file is in the plan's table.

### Judgment calls

- Node v22.24.0 leaves a named pipe out of a copy without an error, so the case for a failed copy puts a
  file where the second copy goes. A second case has git refuse the commit.
- The build began on the branch while the claim waited for its turn to land.

### What the plan got wrong

The named pipe of the criteria table, above.

### After the first review

- When the second run gives no result, the report has the end of its output, not its last line alone,
  which says nothing of the cause. It has a case of its own now.
- The report names the project where the reason named the second copy, which is gone by then.

## Review record

Written by the session that built the plan, from the reports of two fresh Claude Code subagents on
`opus` (claude-opus-5-6): one of the whole change, one of the fix the first had led to. Node
v22.24.0, git 2.43.0 and 2.56.1, Linux x86_64, in a Claude Code cloud session.

Subagent tokens: 122,193 and 102,753.

### Checks re-run

By the reviewers: the guards check-version, private-material, decision-titles,
framework-integrity, user-docs and release passed. The first made the race happen on its own: 36 of
120 copies failed with git 2.56.1, none with the upkeep off, none with git 2.43.0. The second undid
each half of the fix, and one case failed for each.

By this session: the full self-check passed before the first review's fix, and the cases of the changed path after
it. The self-check on the commit that merges is the pull request's required
check.

### Tests changed

- `guards/check-version.test.js` — new cases, and the wrapper every case runs in adds the report to a
  failure. Nothing that a case there expected has changed.

### Found

Public exposure: both reviewers read the diff for private material: none.

1. When the second run gave no result, the report gave only the last line of its output, which says
   nothing of the cause — fixed, with a case.
2. The reason named the second copy, which is deleted by then — fixed: the report names the project,
   as it does for the first copy. A failed copy can then read as if the project were at fault — kept:
   the words before it say that it is the scratch copy.
3. The handover claimed that every new case fails with the script of `main`, and that a named pipe is
   copied — fixed in the handover.
4. The line that the case for finding 1 looks for stands eighth from the end of fifteen, so a much
   longer stack in another Jest would hide it — kept: the case then shows that the report lost the
   cause.
5. In a project whose folder is named `corrected`, the second copy would go into the first and fail —
   kept: it was so before, the answer is the cautious one, and the report now gives the reason.

### Outstanding disposition

No manual check: nothing here has a screen. That this race is what failed the run of 2026-12-31 is
inferred, since that run's report is gone. If the case fails again, the log now has the report.

### Learnings routed

FW-142 holds the decision. No other durable change: no other script of Tropis copies a repository.

### Merged because

Every finding is answered above, and the second review found nothing that had to change.
