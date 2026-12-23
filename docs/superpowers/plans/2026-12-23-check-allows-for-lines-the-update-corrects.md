# The check before an update does not count a line the update itself corrects — Implementation Plan

> Read the whole plan first, including *Traps*. Nothing in it stops for the developer.

**Goal:** the check `/update` runs first no longer answers `not now` when the only thing
failing is a line of the project's own documents that names what the release removed. It
answers `safe with these steps` and gives each such line as a step.

**Backlog item:** `check-allows-for-lines-the-update-corrects`.

**Built by its author, reviewed fresh.** One script changes, with its cases and its
documents, and it fits the session that planned it.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

## Why

The framework checks fail on an entry file that names, in backticks, a file that is not
there. When a release deletes a framework file the entry file names, that check fails in
the scratch copy the release is taken in, and the developer is advised against a release
that is safe: the take lists the line and `/update` proposes its correction in the same
commit. The notes of 0.19.0 had to tell adopters to go on past the verdict by hand. A
project skipping several releases is the likeliest to meet it.

## What is there now

Checked at `ba6ad8b`.

- `checkVersion()` in `scripts/check-version.mjs` runs the project's framework checks and
  its stages in a clone, takes the release there with `takeVersion`, commits, and runs
  both again. A failure not there before is counted against the release.
- `apply()` in `scripts/take-version.mjs` works out `leftovers` with
  `leftoverReferences`: `{ file, line, names, text }` for each line of the entry files,
  README, operator guide and `docs/` naming something removed. It prints them under
  *Needs a decision* but does not return them in `result`, so the check never sees them.
- `runSuite()` links the project's `.tropis/node_modules` into the clone each time it is
  called, so a second call after the take fails on the link already there.
- A project's `pipeline/framework.sh` may run the same checks, so one such line also
  breaks that stage.

## Decisions

1. **Which failures the lines cause is found by running, not by matching names.** When
   something fails because of the release and the take listed lines, the check empties
   those lines in the scratch copy, commits, and runs the framework checks and the broken
   stages once more. What passes now failed only because of those lines. Matching a
   check's name or its message was rejected: one check can report such a line and a real
   fault of the release together, and would then hide the fault. After the lines are
   emptied that check still fails, and still counts.
2. **A failure that appears only in the second run is ignored.** Emptying a line stands in
   for a correction nobody has written yet; it may upset a check the real one would not.
   Only the failures the release caused are judged.
3. **Lines are steps only when a check fails on them.** Every other listed line is found
   by the take and corrected by `/update` as today, and does not change the verdict.
4. **The second run happens only when it can change the answer**: the release caused a
   failure, and the take listed at least one line. Every other check takes as long as now.
5. **When the second run gives no result**, every failure counts, as now.

## Delivers

check-allows-for-lines-the-update-corrects

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-check-lines -b plan/check-allows-for-lines-the-update-corrects origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- A check with no such line prints what it printed before.
- The check still writes nothing in the project.

## Traps

- `framework-integrity` refuses a backticked path under `docs/`, `scripts/` or `.claude/`
  that a composed project lacks, in the shipped commands and framework documents.
- The case's invented framework document must exist in the older release and not in the
  newer, and nothing shipped may name it, or the release itself is at fault.
- `private-material` reads this file and the handover: no home path, no address.
- Other items of this sprint edit `RELEASES.md`, `commands/update.md` and
  `feature-catalog.yaml`; the overlap check orders the merges.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `integration`: a real project and a real tagged release, the check run as a command.
  The verdict, the steps and the stage lines for a release whose only fault is such a
  line, and for one that also has a fault of its own.
- `unit`: none of its own. What counts as such a line is
  `guards/leftover-references.test.js`'s, which does not change.
- `end-to-end`: the release's own candidate try, which runs this check on this repository.
- `sanity`, `by hand`: nothing here has a linter or a screen.
- No fresh-agent check: the command's added sentence says how to read the report and
  changes nothing an agent is told to do.

## File Structure

| File | Change |
|---|---|
| `scripts/check-version.mjs` | the second run, the steps, the report's lines |
| `scripts/take-version.mjs` | returns the lines it lists, and exports how one is printed |
| `guards/check-version.test.js` | **adapts** — cases added |
| `commands/update.md` | Stage 3 says how such a line is reported |
| `framework/DECISIONS.md` | FW-142 amended |
| `templates/README.md` | operator guide: what `not now` leaves out |
| `docs/user/install.md` | the same, for adopters |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item leaves the bands |
| `docs/superpowers/plans/2026-12-23-check-allows-for-lines-the-update-corrects.md` | handover report, review record |

## Tasks

1. Add the cases to `guards/check-version.test.js`, each with its `covers` tag, and see
   the first fail on the script as it is.
2. `take-version.mjs` returns `leftovers`; `check-version.mjs` does the second run.
3. The command, the decision, the documents and the release note.
4. Append the handover report, have one fresh agent review, write the review record, and
   move the item to `shipped`.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard check-version` | all cases pass | before task 2, the new cases for a line alone fail with `not now` |
| the same, with the second run's result ignored in a throwaway copy | — | the cases for a line alone fail |
| the same, with every failure excused whenever a line is listed, in a throwaway copy | — | the case with a fault of the release's own fails |
| `bash scripts/check-blueprint.sh --guard take-version` | all cases pass | any failure |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2, 3, 4 | `guards/check-version.test.js` |

## Handover report

Written by the session that wrote the plan and built it. Measured with git 2.43.0 and node
v22.24.0 on Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 3 are done. The backlog's move to `shipped` is committed after the review.

### Verification results

- Before task 2, `--guard check-version`: `2 failed, 19 passed`. The case for a line
  alone received `not now`; the case with the release's own fault counted the stage that
  fails on the line alone.
- After it: `22 passed`. `--guard take-version`: `96 passed`.
- In throwaway copies, the four new cases: with the second run's result ignored, 3 failed;
  with every failure excused once a line is listed, 2 failed; with a check counted as
  passing because it no longer runs, 1 failed.
- `update`, `release`, `private-material`, `framework-integrity`, `decision-titles`,
  `host-neutral` and `temporary-clauses` pass.

### Scope

Only files in the File Structure table. Worktree: `../tropis-check-lines`.

### Judgment calls

- What passes in the second run is read as passes, not as an absence of failure: a test
  file that no longer loads without the line reports none of its tests by name, and would
  otherwise have been excused. The fourth case holds it.
- When anything is excused, every line the take listed becomes a step, since the second
  run empties them together and cannot say which one a check failed on.

### Outstanding

- A line in a file the take does not search, such as a rule of the project's own, still
  makes the answer `not now`. The update does not correct such a line, so the item does
  not cover it.
- An answer of `not now` also stays where emptying a line breaks its file, such as one entry
  of a JSON document under `docs/`. It errs on the cautious side, and FW-142 says so.

### After the first review

The first fresh review reproduced three defects in the second run. It started where the
first run had left the tree, so a stage that rebuilds a stale file passed the second time;
its emptied lines were a commit of their own, so a stage reading the last commit no longer
saw the release; and it wrote through a document that links out of the project. The second
run now happens in a copy taken before the first, runs the framework checks and every stage
up to the last broken one, amends the take's commit, and leaves such a document alone. This
replaces the way decision 1 describes the run, not what it decides. Decision 3 holds for
whether lines become steps; once they do, every listed line does.

Three cases were added, each seen to fail in a throwaway copy with its own fix undone and
the other two passing.
