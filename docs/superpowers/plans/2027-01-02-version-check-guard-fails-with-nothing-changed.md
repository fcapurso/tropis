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
