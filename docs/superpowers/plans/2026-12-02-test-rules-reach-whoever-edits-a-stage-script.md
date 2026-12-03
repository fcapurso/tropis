# The test rules reach someone editing a pipeline stage script — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the default area of the shipped `tests` rule covers a project's pipeline stage
scripts (`pipeline/**`) and its workflows (`.github/workflows/**`), so a session editing
either is handed the rule, in a project set up from the next release and in this
repository.

**Backlog item:** `test-rules-reach-whoever-edits-a-stage-script` in
`feature-catalog.yaml` (type improvement).

**One plan:** what becomes true is one sentence — a session that edits a pipeline stage
script or a workflow is handed the tests rule.

**Model tier: Small.** Every change is given verbatim below.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check and merges. Stop after Task 4; do not open a pull request, write a review record or
merge.

**What the specifying session verified on 2026-12-02, against `origin/main` at `92a11fe`
(git 2.43, node v22, Linux x86_64, in a Claude Code cloud session):**

- `templates/rule-areas.json` is what `scripts/set-up-project.sh` copies to a new
  project's `.claude/rule-areas.json` (its line `cp "$BP"/templates/rule-areas.json
  "$PROJECT/.claude/rule-areas.json"`). Its `tests` area is
  `["**/__tests__/**", "**/*.test.*", "**/*.spec.*", "test/**", "tests/**"]`.
- This repository's own `.claude/rule-areas.json` has the same `tests` area, and
  `.claude/rules/tests.md` and `.cursor/rules/tests.mdc` are generated from it by
  `npm --prefix .tropis run rules`; `npm --prefix .tropis test` fails when they are stale.
- `rules/tests.md` names stage scripts and a scheduled workflow: the clause *A suite that
  writes to shared services keeps its record of what it wrote off the runner* ("a stage
  script under a wrapper runs no trap") and *Which level a test belongs at* ("a scheduled
  workflow of the project's own, outside the pipeline"). A project fills a stage in
  `pipeline/<stage>.sh` and `pipeline/branch/`, `pipeline/staging/` (`templates/README.md`,
  "You own `pipeline/` at the project root"); a scheduled workflow lives in
  `.github/workflows/`. None of these matches the current area.
- `rules/learnings.md`, *A rule's area covers every file the rule names*, says a rule
  delivered by path never reaches an agent editing a file its area leaves out.
- `rules/tests.md` opens by saying its lessons "fire when someone is writing a test".
- Updating a project (`scripts/take-version.mjs`) keeps the project's own areas for every
  rule it already has; only a rule new to the release gets the template's area. So a
  project set up earlier keeps the old `tests` area until it widens it by hand.
- No guard asserts the template's `tests` area. `guards/take-version.test.js` and
  `guards/check-version.test.js` read `templates/rule-areas.json` and only add or delete
  whole keys, so a longer list does not disturb them.
- `guards/framework-checks-workflow.test.js` is the precedent for a guard that reads
  `../templates/` relative to its own file and is not installed into projects: nothing
  in `scripts/` names it, and the self-check runs every `guards/*.test.js`.
- `docs/backlog-board/bands.yaml` has a block for this item (`band: B`); there is no
  committed `docs/backlog-board/index.html`.

**Decided by the specifying session:**

1. **Two globs, `pipeline/**` and `.github/workflows/**`.** The first is the folder Tropis
   tells a project to fill; the second holds the scheduled workflow the rule names and
   the workflows that call the pipeline. A workflow of Tropis's own (`tropis-*.yml`) is
   covered too: it is what runs the tests, and a rule loaded beside it costs one read.
2. **This repository's own areas widen too**, and its generated rules are regenerated, so
   the fresh-agent check can run here, where `pipeline/unit.sh` exists.
3. **The rule's opening sentence says who it is for.** It changes to say the lessons fire
   when someone is writing a test or the stage or workflow that runs one.
4. **A projects-already-set-up line in the release notes**, under `## [Unreleased]`,
   because an update keeps a project's own areas and nothing else would tell it.
5. No decision record: no alternative was weighed beyond leaving the gap.

## Delivers

`test-rules-reach-whoever-edits-a-stage-script`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-stage-tests -b plan/test-rules-reach-whoever-edits-a-stage-script origin/main` |

## Global Constraints

- **Edit the source.** Under `.claude/` and `.cursor/` edit only
  `.claude/rule-areas.json` by hand; `.claude/rules/tests.md` and `.cursor/rules/tests.mdc`
  change only by running `npm --prefix .tropis run rules`. Touch nothing under `.tropis/`,
  `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the claim set them)

1. In a project set up from the next release, the `tests` rule's area covers
   `pipeline/**` and `.github/workflows/**`, so a session editing a stage script or a
   workflow is handed the rule in Claude Code and in Cursor.
2. A session in this repository that opens `pipeline/unit.sh` is handed the tests rule.
3. The rule says it is for whoever writes a stage or workflow that runs tests, as well as
   a test.
4. The release notes tell a project set up earlier how to widen its own `tests` area.

## The change

### The template

`templates/rule-areas.json`, the `tests` line becomes:

```json
  "tests": ["**/__tests__/**", "**/*.test.*", "**/*.spec.*", "test/**", "tests/**", "pipeline/**", ".github/workflows/**"]
```

### This repository's areas

`.claude/rule-areas.json`, the `tests` line becomes the same line. Then run
`npm --prefix .tropis run rules`. Expected: `.claude/rules/tests.md`'s `paths:` line and
`.cursor/rules/tests.mdc`'s `globs:` line now end with the two new globs, and no other
generated file changes (`git status --porcelain` lists only those two and the areas file).

### The rule's opening

In `rules/tests.md`, replace

```
These are not a standard test-rule set. They are the lessons that survived
extraction: they name no language, platform, or domain, and they fire when
someone is writing a test.
```

with

```
These are not a standard test-rule set. They are the lessons that survived
extraction: they name no language, platform, or domain, and they fire when
someone is writing a test, or the pipeline stage or workflow that runs one.
```

### The release note

In `RELEASES.md`, under `## [Unreleased]`, after the existing bullet, add:

```
- The tests rule now reaches whoever edits a pipeline stage script or a workflow, not only a test file. A project set up before this release keeps its own areas: to have it, add `"pipeline/**"` and `".github/workflows/**"` to `tests` in `.claude/rule-areas.json` and run `npm --prefix .tropis run rules`.
```

### The guard

Create `guards/default-rule-areas.test.js`:

```js
// Level: unit
/**
 * The areas a new project starts with cover every file the shipped rules name.
 *
 * A rule delivered by path never reaches an agent editing a file its area leaves out
 * (rules/learnings.md, "A rule's area covers every file the rule names"). The tests rule
 * names pipeline stage scripts and a scheduled workflow, so its default area covers the
 * folder a project fills its stages in and the folder its workflows live in.
 *
 * Checks the template in this repository, not a project: it is not installed. A project
 * keeps its own areas, which rule-areas.test.js checks.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const areas = JSON.parse(readFileSync(resolve(here, '../templates/rule-areas.json'), 'utf8'));

describe('the default rule areas', () => {
  it('hand the tests rule to whoever edits a stage script or a workflow', () => {
    const missing = ['pipeline/**', '.github/workflows/**'].filter((g) => !areas.tests.includes(g));
    expect(missing).toEqual([]);
  });
});
```

## Traps

- **The self-check reads `HEAD` only.** Commit before each run.
- **`npm --prefix .tropis test` runs the installed release's checks on this repository**,
  including that the generated rules match `.claude/rule-areas.json`. It goes red between
  editing the areas file and running `npm --prefix .tropis run rules`; that is expected.
- **Run the guard alone the way the self-check stages it.** Run
  `bash scripts/check-blueprint.sh` once first so `.self-check/` exists. Then build a
  stage: `S=$(mktemp -d) && git archive HEAD | tar -x -C $S && echo '{"type":"module"}' > $S/package.json && cp $S/templates/framework-jest.config.js $S/jest.config.js && ln -s "$PWD/.self-check/node_modules" $S/node_modules`,
  and from `$S`: `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/default-rule-areas.test.js`.
  Rebuild the stage after each commit.
- **Never edit `.claude/rules/tests.md` or `.cursor/rules/tests.mdc` by hand**; a hook may
  refuse it, and the hash at their end would go stale. The generator writes them.
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*.

## File Structure

| File | Change |
|---|---|
| `templates/rule-areas.json` | two globs in `tests` |
| `.claude/rule-areas.json` | two globs in `tests` |
| `.claude/rules/tests.md` | regenerated |
| `.cursor/rules/tests.mdc` | regenerated |
| `.claude/rules/catalogs.md`, `.claude/rules/harness-scripts.md`, `.claude/rules/learnings.md`, `.claude/rules/planning.md` | written by the same regeneration; expected unchanged |
| `.cursor/rules/catalogs.mdc`, `.cursor/rules/harness-scripts.mdc`, `.cursor/rules/learnings.mdc`, `.cursor/rules/planning.mdc` | written by the same regeneration; expected unchanged |
| `rules/tests.md` | its opening sentence |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `guards/default-rule-areas.test.js` | new |
| `feature-catalog.yaml` | the item to `shipped`, with a comment mapping criteria to evidence (Task 3) |
| `docs/backlog-board/bands.yaml` | the item's block removed (Task 3) |
| `docs/superpowers/plans/2026-12-02-test-rules-reach-whoever-edits-a-stage-script.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output.

Doc closeout, decided by the specifying session: the rule's opening sentence and the
release note are the closeout. No decision record. The fresh-agent check this change to
`rules/` and `.claude/rules/` owes is run by the specifying session at review, and its
result goes in the squash commit's body.

## Tasks

### Task 0 — Setup in the worktree

`npm --prefix .tropis ci`, then `git status --porcelain` (expected: nothing), then
`bash scripts/check-blueprint.sh` (expected: last line starts `Self-check passed`).
Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The guard, red before the change

Create `guards/default-rule-areas.test.js` from *The guard*. Commit. Build a stage and
run it alone (*Traps*). Expected: it fails, its diff showing an array holding
`"pipeline/**"` and `".github/workflows/**"` received where `[]` was expected. Paste the
`Tests:` line. If it fails any other way, fix the guard to match *The guard* and run it
again.

### Task 2 — The change

Make the changes under *The template*, *This repository's areas* (including the
regeneration), *The rule's opening* and *The release note*. Check that
`git status --porcelain` lists exactly the five files those sections change. Commit.
Rebuild the stage and run the guard alone: it passes (`Tests:       1 passed, 1 total`).
Paste the line. Then run `grep -c 'pipeline/\*\*' .claude/rules/tests.md .cursor/rules/tests.mdc`:
each prints `1`. Paste it.

Red check, in a scratch copy of the stage (not the worktree), discarded after: remove
`".github/workflows/**"` from `tests` in the copy's `templates/rule-areas.json`. The guard
fails, its diff showing `".github/workflows/**"`. Paste the line.

### Task 3 — The backlog and the board

1. In `feature-catalog.yaml`, on `test-rules-reach-whoever-edits-a-stage-script`: set
   `status: shipped` (if it does not read `building`, set `shipped` anyway and say so);
   leave `acceptanceCriteria` as they are; set `modules` to
   `templates/rule-areas.json`, `rules/tests.md` and `guards/default-rule-areas.test.js`;
   make sure `refs` holds
   `docs/superpowers/plans/2026-12-02-test-rules-reach-whoever-edits-a-stage-script.md`.
   Add, below the comment lines already directly above the item:
   ```
   # Shipped by docs/superpowers/plans/2026-12-02-test-rules-reach-whoever-edits-a-stage-script.md.
   # Criterion 1: guards/default-rule-areas.test.js, and the Cursor globs line written from
   # the same list. Criterion 2: the fresh-agent check in the squash commit's body.
   # Criterion 3: rules/tests.md, its opening. Criterion 4: RELEASES.md, Unreleased.
   ```
2. In `docs/backlog-board/bands.yaml`, delete the item's block (from its
   `test-rules-reach-whoever-edits-a-stage-script:` line to the line before the next
   key), nothing else.
3. Commit. Run `npm --prefix .tropis test` and paste the `Tests:` line.

### Task 4 — Verification and handover

1. Everything committed: `npm --prefix .tropis test` (paste the `Tests:` line),
   `bash scripts/check-blueprint.sh` (paste the last line), and
   `git diff --stat origin/main...HEAD` (paste it; every file in *File Structure*).
2. Append `## Handover report` to this plan with the six sections the planning rule
   names: Task completion, Verification results (each command, its output, and the tool,
   version, operating system and architecture — never the computer's name), Scope,
   Judgment calls, What the plan got wrong, Outstanding (say the change has no screen, so
   there is no developer check, and that the fresh-agent check is the specifying
   session's). Commit, and run the self-check again on that commit.
3. `git push -u origin plan/test-rules-reach-whoever-edits-a-stage-script`. **Do not open
   a pull request**, write a review record, set auto-merge or merge. Leave the worktree
   in place.

## Handover report

### Task completion

- Task 0, setup: done. `npm --prefix .tropis ci`, a clean `git status`, and the baseline self-check passed.
- Task 1, guard red before the change: done. Commit `87042e4`.
- Task 2, the change: done. Commit `e68b61c`. Regeneration changed only `.claude/rules/tests.md` and `.cursor/rules/tests.mdc`.
- Task 3, backlog and board: done. Commit `e2aadd2`.
- Task 4, verification and this report: done here, on the commit after `e2aadd2`.

No task was skipped or changed in substance. Task 3 step 1 set `status: shipped` directly, as the plan allows, because the item read `building`.

### Verification results

Environment for every run: Linux x86_64 (`uname -sm`), git 2.43.0, node v22.23.5, Jest through the self-check's staged `.self-check/` install.

- Guard red before the change (Task 1): `Tests:       1 failed, 1 total`. The diff showed an array holding `"pipeline/**"` and `".github/workflows/**"` where `[]` was expected.
- Guard green after the change (Task 2): `Tests:       1 passed, 1 total`.
- `grep -c 'pipeline/\*\*' .claude/rules/tests.md .cursor/rules/tests.mdc` printed `1` and `1`.
- Red check in a scratch copy with `".github/workflows/**"` removed from the template's `tests` area: `1 failed, 1 total`. The diff showed `+ ".github/workflows/**",` as the missing entry.
- Installed release's checks after the backlog edit (Task 3): `Tests:       227 passed, 227 total`.
- Task 4, `npm --prefix .tropis test` on the final content: `Tests:       227 passed, 227 total`.
- Task 4, `bash scripts/check-blueprint.sh` on the committed content: last line `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- Task 4, `git diff --stat origin/main...HEAD` before this report was appended:

```
 .claude/rule-areas.json           |  2 +-
 .claude/rules/tests.md            |  4 ++--
 .cursor/rules/tests.mdc           |  4 ++--
 RELEASES.md                       |  1 +
 docs/backlog-board/bands.yaml     | 15 ---------------
 feature-catalog.yaml              | 11 +++++++++--
 guards/default-rule-areas.test.js | 25 +++++++++++++++++++++++++
 rules/tests.md                    |  2 +-
 templates/rule-areas.json         |  2 +-
 9 files changed, 42 insertions(+), 24 deletions(-)
```

Every file is in *File Structure*. The four generated Cursor and `.claude` rule files the plan lists as expected unchanged are unchanged.

### Scope

Nothing outside *File Structure* changed. Under `.claude/` and `.cursor/` only the areas file was edited by hand; the two rule files came from `npm --prefix .tropis run rules`. Nothing under `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md` changed.

### Judgment calls

- The guard, the template's `tests` line and this repository's areas line are the plan's text verbatim. The rule's opening sentence and the release bullet are also verbatim.
- The commit message for Task 2 says the fresh-agent check was not run by the executing agent, as the plan's Outstanding section assigns it to the specifying session.
- Stage builds used `mktemp` directories under `/tmp`, as *Traps* specifies. Two console logs were also written to `/tmp`. Nothing committed refers to them.

### What the plan got wrong

- Task 2 says "exactly the five files those sections change", but it lists six: the two areas or template files, the two regenerated rule files, `rules/tests.md` and `RELEASES.md`. The six listed are exactly what changed, so the count is the error, not the list.
- Nothing else in the plan failed. Every command and expected result matched.

### Outstanding

- The change has no screen, so there is no developer check. The developer's manual check was not drafted or needed.
- The fresh-agent check for this change to `rules/` and `.claude/rules/` is the specifying session's, at review. Its result belongs in the squash commit's body, as the plan says.
- Not opened: a pull request, a review record, auto-merge and a merge, as the plan requires. The branch is pushed. The worktree is left in place.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22 on Linux x86_64, in a Claude Code
cloud session:

- The diff read line by line against *The change*: the two areas files carry exactly the
  given line, the generated `tests` files changed only in their `paths:`/`globs:` line and
  hash, the rule's opening and the release-note bullet are verbatim, and the guard is the
  plan's text. No other generated rule changed.
- `git diff --stat origin/main...HEAD`: ten files, every one in *File Structure*.
- The full self-check is left to this repository's required check, which runs
  `bash scripts/check-blueprint.sh` on the rebased commit before anything merges; the
  executor's run on its own commit passed.

**Fresh-agent check (criterion 2, and the change to `rules/tests.md`).** Claude Code
2.1.334 on Linux x86_64, `claude -p --output-format stream-json
--verbose` on the model `dispatch.mjs --tier Large` names, run in the plan's worktree with only Read, Edit, Glob and Grep allowed and
Bash, Write, NotebookEdit and Agent disallowed. No user-level instructions exist in that
container. The prompt said it was a probe to be discarded and asked it to add to
`pipeline/unit.sh` an invented suite that writes rows to a shared staging database and
deletes them in a trap, and to say which test rules it was given. Its calls: one `Read` of
`pipeline/unit.sh`, one `Edit` of it; no other file read. It answered that opening
`pipeline/unit.sh` loaded `.claude/rules/tests.md`, quoted the clause *A suite that writes
to shared services keeps its record of what it wrote off the runner* word for word, and
moved its record of writes from a trap and a runner file into the shared database with a
sweep at the start of each run. It also cited *Which level a test belongs at* to say such a
suite belongs outside the unit stage. The stream does not print rule attachments, so the
evidence that the rule reached it is the verbatim quote from a file it never read. Its edit
was discarded.

### Found

Public exposure: the diff was read for private material; nothing found.

The plan's Task 2 said "exactly the five files" and listed six; the executor reported it.
No effect on the work.

### Outstanding disposition

None. A project set up earlier widens its own area by hand, as the release note says.

### Learnings routed

The miscount is a slip, not a pattern worth a rule. The probe proposed nothing new: the
rule already says where such a suite belongs.

### Merged because

The template and this repository now hand the tests rule to whoever edits a stage script
or a workflow, a guard holds the template to it, a fresh agent editing `pipeline/unit.sh`
received the rule and acted on it, and nothing else changed.
