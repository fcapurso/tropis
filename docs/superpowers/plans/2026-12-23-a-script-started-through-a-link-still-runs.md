# A framework script started through a link does its work — Implementation Plan

**Goal:** a script started by a path that goes through a linked folder does what it does
when started by its real path, instead of nothing with exit 0.

**Backlog item:** `a-script-started-through-a-link-still-runs`.

**Built by its author, reviewed fresh.** One condition in twelve scripts and one guard.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

## Why

A script that is both imported and started asks whether it was started, by comparing
`process.argv[1]` with its own `import.meta.url`. Node resolves links in the second and
not in the first. A script that compares them as they stand decides it was only imported,
so it does nothing, prints nothing and exits 0.

Measured on 2026-12-23, node v22 on Linux x86_64, in a project made with
`scripts/set-up-project.sh`: every `.tropis/scripts/*.mjs` was started with
`--no-such-option` by its real path and through a link to the project's folder. The output
or the exit differed for five and for no other: `architecture.mjs`,
`dependency-licences.mjs`, `test-coverage.mjs`, `user-docs.mjs` and `workflow-runners.mjs`.
All seven scripts of `.github/scripts/` that this repository keeps for itself did nothing
through the link: `absorb-flush`, `open-pulls`, `release`, `rule-budget`, `trigger-probe`,
`try-candidate` and `v8-coverage-lcov`.

The other shipped scripts that ask already compare `realpathSync` of both sides, inside a
`try` that answers no when the path cannot be read. `load-yaml.mjs` uses `process.argv[1]`
only to name its caller in a message.

## Decisions

1. **The twelve scripts take the check the others already have**, word for word, as
   `ranDirectly`. A module shared by all of them was considered and not taken: guards and
   projects copy single scripts, each of which would then need one more file, and it would
   touch 19 scripts that are right.
2. **The repository's own seven are included.** It is the same defect with the same cure,
   and `release.mjs` doing nothing with exit 0 would be the worst case of it.
3. **The guard finds the scripts itself**: every `.mjs` of the two folders that mentions
   both `process.argv[1]` and `import.meta`. It starts each both ways and compares, and
   refuses one that is silent when started by its real path, since nothing could then be
   compared. A list in the guard would miss the next script.
4. A fixed defect with no choice worth recording for the framework: no decision entry.

## Delivers

a-script-started-through-a-link-still-runs

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-linked-start -b plan/a-script-started-through-a-link-still-runs origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- The guard passes an option no script knows, so that each prints its usage and does no
  work. It must contact nothing: `open-pulls.mjs` ignores its arguments and calls `gh`, so
  the guard gives the scripts a `PATH` with no program in it.
- The check must not throw when `process.argv[1]` names no file, as under `node -e` with
  an argument, or importing the script would fail.

## Test levels

From `docs/playbooks/test-strategy.md` (a fixed defect takes the lowest level that
catches it):

- `unit`: each script that asks how it was started, started both ways from a copy of the
  two folders. Seen to fail before the fix.
- `integration`: not needed. What each script does once started is unchanged and has its
  own guard.
- `end-to-end`: nothing here changes a take.
- `by hand`: no screen changes.

## File Structure

| File | Change |
|---|---|
| `scripts/architecture.mjs` | the check follows links |
| `scripts/dependency-licences.mjs` | the check follows links |
| `scripts/test-coverage.mjs` | the check follows links |
| `scripts/user-docs.mjs` | the check follows links |
| `scripts/workflow-runners.mjs` | the check follows links |
| `.github/scripts/absorb-flush.mjs` | the check follows links |
| `.github/scripts/open-pulls.mjs` | the check follows links |
| `.github/scripts/release.mjs` | the check follows links |
| `.github/scripts/rule-budget.mjs` | the check follows links |
| `.github/scripts/trigger-probe.mjs` | the check follows links |
| `.github/scripts/try-candidate.mjs` | the check follows links |
| `.github/scripts/v8-coverage-lcov.mjs` | the check follows links |
| `guards/linked-start.test.js` | new: starts each script both ways |
| `docs/playbooks/test-coverage.yaml` | the new guard's entry |
| `RELEASES.md` | one line under what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2026-12-23-a-script-started-through-a-link-still-runs.md` | handover report, review record |

## Tasks

1. Add `guards/linked-start.test.js` and its `test-coverage.yaml` entry, commit, and see it
   fail for the twelve scripts.
2. Give the twelve scripts the check, and remove imports nothing uses any more.
3. Start the five shipped scripts through a link in a set-up project and compare what they
   write, not only their usage: `user-docs.mjs check`, `architecture.mjs write` and
   `dependency-licences.mjs notices`.
4. Add the release note.
5. Append the handover report, then one fresh reviewer, then the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard linked-start` | all cases pass | names each script that differs |
| the same before task 2 is committed | the twelve cases fail | they pass |
| the same with one script's old check restored in a throwaway commit | that script's case fails | it passes |
| the guards of the changed scripts, each with `--guard` | pass | name the failing case |
| `bash scripts/check-blueprint.sh` | `Self-check passed` | `Self-check FAILED` |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2, 3 | `guards/linked-start.test.js` |

The plan ends with a handover report appended to this file and committed.

## Handover report

Written by the session that wrote the plan and built it. Measured with node v22.24.0 and
git 2.43.0 on Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 4 are done.

### Verification results

- `bash scripts/check-blueprint.sh --guard linked-start`: `Tests: 31 passed, 31 total`.
- The same with the guard committed and the scripts unchanged: `12 failed, 19 passed`, the
  twelve scripts the plan names.
- The same with the old check restored in `scripts/user-docs.mjs` alone, in a throwaway
  commit: `1 failed, 30 passed`, naming `scripts/user-docs.mjs`.
- The guards of the changed scripts, each with `--guard`, all pass: architecture-check 41,
  dependency-licences-check 31, test-coverage-check 22, user-docs 54, user-docs-languages
  31, user-docs-search 14, workflow-runners-check 16, absorb-flush 35 (9 skipped, as on
  any export), release 121 (6 skipped), rule-budget 42, trigger-probe 7, v8-coverage-lcov
  8. Also host-neutral 8, test-coverage-file 1 and private-material 30.
- In a project made with `scripts/set-up-project.sh` from the branch, started by the real
  path and through a link to the project's folder: `architecture.mjs write` rewrote
  `docs/architecture.md` and `dependency-licences.mjs notices` wrote
  `THIRD-PARTY-NOTICES.md`, the bytes equal both ways; `user-docs.mjs check`,
  `test-coverage.mjs` and `workflow-runners.mjs` printed the same both ways.

### Scope

Only files in the File Structure table. Worktree: `../tropis-linked-start`.

### Judgment calls

- `open-pulls.mjs`, `rule-budget.mjs` and `workflow-runners.mjs` each lost an import that
  only the old check used.

### What the plan got wrong

Nothing.

### Outstanding

It has not been run on a Mac or on Windows. `try-candidate.mjs` was started only as far as
its usage, since its work needs a release candidate.

## Review record

Written by the session that built the plan, from the report of one fresh Claude Code
subagent on Opus (`opus`). Node v22.24.0, git 2.43.0, Linux x86_64, in a Claude Code
cloud session.

Subagent tokens: 120,505.

### Checks re-run

By the reviewer: `--guard linked-start` 31 passed, and the fifteen other guards the
handover names, all with its figures; before the fix `12 failed, 19 passed`; with the old
check restored in `user-docs.mjs` 1 failed, and in `release.mjs` and
`v8-coverage-lcov.mjs` 2 failed, each named; all 38 scripts of a set-up project started
both ways with no arguments, the same output, exit and files; the plan check passes; the
diff's files are all in the table. It did not reproduce the rewrite of
`docs/architecture.md`, having no such page in its project.

By this session: the full `bash scripts/check-blueprint.sh` on the reviewed commit,
`Self-check passed`; `--guard linked-start` again after the review fixes and the rebase,
31 passed.

### Found

Public exposure: the reviewer read the whole diff for private material: none.

1. The release note said the commands did nothing in a linked folder, where only a start
   whose own path goes through the link did nothing — fixed: the note says which starts
   failed and which already worked.
2. The guard found a script only by the text `process.argv[1]`, so one that asks in
   another way escaped it — fixed: it also finds a comparison with `import.meta` and
   `import.meta.main`. The scripts found today are the same.
3. The plan says the other scripts compare inside a `try`, and `scripts/stored-data.mjs`
   has none, so importing it under `node -e` with an argument that names no file throws —
   kept: it follows links, nothing imports it that way, and whoever does sees the error at
   once.
4. The new guard's entry in the coverage file says the self-check proves it can fail, and
   nothing plants a defect for it — kept: every guard's entry carries that sentence. Its
   failure was seen by hand, as above.

### Outstanding disposition

Not run on a Mac or on Windows: the fault and the cure were both seen on Linux through a
link. `try-candidate.mjs` runs in full at the next release.

### Learnings routed

No durable change: the guard holds the lesson for every script of the two folders, and its
header says why the plain comparison fails.

### Merged because

The fresh review reported, each finding is answered above, its fixes are mechanical, and
the checks pass.
