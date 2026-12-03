# An agent writing a test tags the acceptance criterion it covers — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the shipped tests rule tells whoever writes or changes a test when to tag it
with the acceptance criterion it covers and how, in the form the coverage scan reads, and
a guard keeps the rule's form and levels in step with the scan.

**Backlog item:** `tests-name-the-criteria-they-cover` in `feature-catalog.yaml` (type
improvement).

**One plan:** what becomes true is one sentence — an agent writing a test is told to tag
the criterion it covers, in the form the board counts.

**Model tier: Small.** Every change is given verbatim below.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check and merges. Stop after Task 4; do not open a pull request, write a review record or
merge.

**What the specifying session verified on 2026-12-03, against `origin/main` at `2b1181b`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/coverage.js` reads a tag with `TAG = /\bcovers (sanity|unit|integration|end-to-end): /g`
  followed by `<id>#<n>` references, the first matched by `^\s*([a-z0-9][a-z0-9-]*)#(\d+)`
  and each further one by `^\s*,\s*([a-z0-9][a-z0-9-]*)#(\d+)`. Its exports include
  `CODE_LEVELS` (the pipeline's stages but `framework` and `deploy`: sanity, unit,
  integration, end-to-end) and `scanTags(root)`, which returns
  `{ file, line, level, id, n }` for each reference in every text file under `root`,
  skipping folders that start with `.`, `node_modules`, and `docs` and `coverage` at the
  root. Text of the form whose reference starts with `<` is not a tag, so a placeholder
  such as `<backlog id>#1` is safe in prose.
- `rules/tests.md` does not mention the tag. The form is described only in
  `scripts/coverage.js`'s docstring, `templates/README.md` (the operator guide) and
  FW-082 in `framework/DECISIONS.md`; none of those reaches an agent writing a test.
- The tests rule's area (`templates/rule-areas.json`, and this repository's
  `.claude/rule-areas.json`) is `**/__tests__/**`, `**/*.test.*`, `**/*.spec.*`,
  `test/**`, `tests/**`, `pipeline/**`, `.github/workflows/**`: it reaches an agent the
  moment it touches a test file.
- `scanTags` runs over this repository too (`npm --prefix .tropis test`, the installed
  catalog guard), and `rules/` and `guards/` are not skipped. A literal tag naming an
  item or criterion that does not exist, written anywhere outside `docs/` and dot
  folders, fails that check.
- `.claude/rules/tests.md` is the installed release's rule and changes only by
  installing a release. The source `rules/tests.md` is what changes here.
- `guards/default-rule-areas.test.js` is the precedent for a guard of this repository's
  own source that no project gets: nothing in `scripts/` names it, and the self-check runs
  every `guards/*.test.js`.
- `docs/backlog-board/bands.yaml` has a block for this item (`band: B`).

**Decided by the specifying session:**

1. **A section of its own at the end of `rules/tests.md`**, not a bullet in the first
   list: that list holds lessons, and this is the project's convention for what the board
   counts.
2. **When to tag:** writing or changing a test that runs what a criterion of a
   `building` or `shipped` backlog item describes, the ones a plan's criteria table names.
   **Where:** beside the test case, not at the top of the file. **What not to tag:** a
   test of one side of the criterion, matching `rules/planning.md`'s *A table mapping
   acceptance criteria to tests is a claim too*. A criterion checked by hand is counted
   from the verification log, never from a tag. And renumbering: the project's checks
   refuse a tag naming a criterion that does not exist, not one naming the wrong one.
3. **A guard ties the rule to the scan:** the form the rule gives, filled in, is read by
   `scanTags` as one tag, and the rule names every level in `CODE_LEVELS`. It reads the
   source rule and is not installed in projects.
4. **A release-note bullet** under `## [Unreleased]`, replacing `_Nothing yet._`.
5. No decision record: the tag's form was decided in FW-082; this only teaches it.

## Delivers

`tests-name-the-criteria-they-cover`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-covers-tag -b plan/tests-name-the-criteria-they-cover origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/`, `.tropis/`,
  `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Never write a filled-in tag** (the word `covers`, a level, a colon, then a reference
  starting with a lowercase letter or digit) in any committed file. The guard builds its
  sample at run time for that reason.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the claim set them)

1. The shipped tests rule tells whoever writes or changes a test that runs what an
   acceptance criterion of a building or shipped backlog item describes to tag it with
   `covers <level>: <backlog id>#<criterion number>`, and says which level to name, how
   criteria are numbered, how to name several, where the tag goes, and that a test of
   only one side of a criterion is not tagged.
2. The framework's self-check fails when the tag form the rule gives is not read by the
   coverage scan as a tag, or when the rule leaves out a level the scan counts.
3. A fresh agent given the rule and asked to write a test for a criterion of an invented
   backlog item tags that test with the right level, backlog item and criterion number.
4. The release notes say the tests rule now tells an agent to tag the criterion a test
   covers.

## The change

### The rule

Append to the end of `rules/tests.md`, after its last line, one blank line and then:

```markdown
## Which criterion a test covers

**A test that runs what an acceptance criterion describes names it in a tag.** The
backlog board counts a criterion as covered at a test level only when a test carries a
comment, in the test's own language, of the form
`covers <level>: <backlog id>#<criterion number>`. The level is the stage that runs the
test: `sanity`, `unit`, `integration` or `end-to-end`. The number counts from 1 in the
backlog item's `acceptanceCriteria`, and several references share one tag, separated by
commas: `covers unit: <backlog id>#1, <backlog id>#3`.

Add the tag when you write or change a test that runs what a criterion of a `building`
or `shipped` backlog item describes — a plan's table mapping criteria to tests names
them — on the line above the test case, not at the top of the file. Tag only a test that
runs the sequence the criterion describes: an untagged criterion shows on the board as a
gap, which is true, and a tag on a test of one side of it hides that gap. A criterion
checked by hand is counted from its entry in the verification log, never from a tag.

The project's checks refuse a tag that names no backlog item, or a criterion its backlog
item does not have, but not one that names the wrong criterion. So a change that inserts
or removes a criterion renumbers, in the same commit, the tags that name the criteria
after it.
```

### The guard

Create `guards/tests-rule-names-the-covers-tag.test.js`:

```js
// Level: unit
/**
 * The tests rule teaches the covers tag in the form the coverage scan reads.
 *
 * The board counts a criterion as covered at a level only when a test carries a tag
 * scripts/coverage.js finds, and the tests rule is where an agent writing a test is
 * told to add one. If the scan's form or levels change and the rule does not, agents go
 * on writing tags nothing counts.
 *
 * Checks the source rule in this repository, not a project: it is not installed. The
 * sample tag is built at run time, because a filled-in tag in a committed file is read
 * by the scan and refused when it names no backlog item.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { CODE_LEVELS, scanTags } from '../scripts/coverage.js';

const here = dirname(fileURLToPath(import.meta.url));
const rule = readFileSync(resolve(here, '../rules/tests.md'), 'utf8');
const FORM = '`covers <level>: <backlog id>#<criterion number>`';

describe('the tests rule', () => {
  it('gives the covers tag in a form the coverage scan reads', () => {
    expect(rule).toContain(FORM);
    const sample = FORM.slice(1, -1)
      .replace('<level>', 'unit')
      .replace('<backlog id>', 'alpha')
      .replace('<criterion number>', '2');
    const dir = mkdtempSync(join(tmpdir(), 'covers-tag-'));
    try {
      writeFileSync(join(dir, 'sample.test.js'), `// ${sample}\n`);
      expect(scanTags(dir)).toEqual([{ file: 'sample.test.js', line: 1, level: 'unit', id: 'alpha', n: 2 }]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('names every level the coverage scan counts', () => {
    const section = rule.slice(rule.indexOf('## Which criterion a test covers'));
    const missing = CODE_LEVELS.filter((level) => !section.includes(`\`${level}\``));
    expect(missing).toEqual([]);
  });
});
```

### The release note

In `RELEASES.md`, under `## [Unreleased]`, replace the line `_Nothing yet._` with:

```
- The tests rule now tells whoever writes a test to tag the acceptance criterion it covers, in the form the published board counts, so criteria your tests cover stop showing as gaps.
```

## Traps

- **The self-check reads `HEAD` only.** Commit before each run.
- **Run the guard alone with `bash scripts/check-blueprint.sh --guard tests-rule-names-the-covers-tag`.**
  It runs the guard from committed `HEAD` in seconds. Commit first.
- **The red check runs in a scratch copy, never the worktree.** Build one with
  `S=$(mktemp -d) && git archive HEAD | tar -x -C $S`, edit there, and run the guard
  from the scratch copy the way the self-check stages it: run
  `bash scripts/check-blueprint.sh` once first so `.self-check/` exists, then
  `echo '{"type":"module"}' > $S/package.json && cp $S/templates/framework-jest.config.js $S/jest.config.js && ln -s "$PWD/.self-check/node_modules" $S/node_modules`,
  and from `$S`: `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/tests-rule-names-the-covers-tag.test.js`.
- **Do not regenerate or hand-edit `.claude/rules/tests.md`.** It is the installed
  release; the source is `rules/tests.md`.
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*.

## File Structure

| File | Change |
|---|---|
| `rules/tests.md` | the section *Which criterion a test covers* appended |
| `guards/tests-rule-names-the-covers-tag.test.js` | new |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the item to `shipped`, with a comment mapping criteria to evidence (Task 3) |
| `docs/backlog-board/bands.yaml` | the item's block removed (Task 3) |
| `docs/superpowers/plans/2026-12-03-tests-name-the-criteria-they-cover.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output.

Doc closeout, decided by the specifying session: the rule section and the release note
are the closeout. `templates/README.md` already describes the tag for the operator and
needs nothing. No decision record. The fresh-agent check this change to `rules/` owes is
run by the specifying session at review, and its result goes in the squash commit's body.

## Tasks

### Task 0 — Setup in the worktree

`npm --prefix .tropis ci`, then `git status --porcelain` (expected: nothing), then
`bash scripts/check-blueprint.sh` (expected: last line starts `Self-check passed`).
Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The guard, red before the change

Create `guards/tests-rule-names-the-covers-tag.test.js` from *The guard*. Commit. Run
`bash scripts/check-blueprint.sh --guard tests-rule-names-the-covers-tag`. Expected:
both cases fail — the first because the rule does not contain the form, the second
listing all four levels as missing. Paste the `Tests:` line. If it fails any other way,
fix the guard to match *The guard* and run it again.

### Task 2 — The change

Make the changes under *The rule* and *The release note*. `git status --porcelain` lists
exactly those two files. Commit. Run the guard alone again: `Tests:       2 passed, 2 total`.
Paste the line. Then run `npm --prefix .tropis test` and paste its `Tests:` line: it
passes, which shows the scan over this repository finds no filled-in tag in the rule.

Red checks, each in a fresh scratch copy (*Traps*), discarded after:

1. In the copy's `rules/tests.md`, change the first `covers <level>:` in the form to
   `covered <level>:`. The first case fails. Paste the line.
2. In a new copy's `scripts/coverage.js`, change `(sanity|unit|integration|end-to-end)`
   in `TAG` to `(sanity|unit|integration)`, and in the same copy's guard change
   `.replace('<level>', 'unit')` to `.replace('<level>', 'end-to-end')` and the expected
   `level: 'unit'` to `level: 'end-to-end'`. The first case fails, its received array
   empty: the scan no longer reads a tag at that level. Paste the line.
3. In a new copy's `rules/tests.md`, delete `` `integration` or `` from the section. The
   second case fails, listing `integration`. Paste the line.

### Task 3 — The backlog and the board

1. In `feature-catalog.yaml`, on `tests-name-the-criteria-they-cover`: set
   `status: shipped` (if it does not read `building`, set `shipped` anyway and say so);
   leave `acceptanceCriteria` as they are; set `modules` to `rules/tests.md` and
   `guards/tests-rule-names-the-covers-tag.test.js`; make sure `refs` holds
   `docs/superpowers/plans/2026-12-03-tests-name-the-criteria-they-cover.md`. Add,
   directly above the item's `- id:` line, below any comment lines already there:
   ```
   # Shipped by docs/superpowers/plans/2026-12-03-tests-name-the-criteria-they-cover.md.
   # Criterion 1: rules/tests.md, Which criterion a test covers. Criterion 2:
   # guards/tests-rule-names-the-covers-tag.test.js. Criterion 3: the fresh-agent check in
   # the squash commit's body. Criterion 4: RELEASES.md, Unreleased.
   ```
2. In `docs/backlog-board/bands.yaml`, delete the item's block (from its
   `tests-name-the-criteria-they-cover:` line to the line before the next key), nothing
   else.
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
3. `git push -u origin plan/tests-name-the-criteria-they-cover`. **Do not open a pull
   request**, write a review record, set auto-merge or merge. Leave the worktree in
   place.

## Handover report

### Task completion

- Task 0 (setup): done. `npm --prefix .tropis ci`, worktree clean, self-check passed.
- Task 1 (guard, red): done. Both cases failed as expected.
- Task 2 (change): done. The rule section and the release bullet are in; the guard passes alone and the installed suite is green. The three red checks each failed as expected, in scratch copies.
- Task 3 (backlog): done. The item read `building`, so it was set to `shipped`; `modules` lists the rule and the guard; its band block is removed.
- Task 4 (verification and handover): done here; push follows this commit.

### Verification results

Environment for every run: git 2.43.0, node v22.23.5, Linux x86_64, in a cloud session.

- Guard alone, after Task 1 (`bash scripts/check-blueprint.sh --guard tests-rule-names-the-covers-tag`): `Tests: 2 failed, 2 total`. The first case failed because the rule lacked the form; the second listed `sanity`, `unit`, `integration`, `end-to-end` as missing.
- Guard alone, after Task 2: `Tests:       2 passed, 2 total`.
- `npm --prefix .tropis test` after Task 2 and after Task 3: `Tests:       233 passed, 233 total`.
- Red check 1 (`covers <level>:` changed to `covered <level>:` in the rule copy): case one failed on the missing form.
- Red check 2 (`integration` dropped from `TAG`, guard switched to `end-to-end`): case one failed, received `[]`, expected the `end-to-end` reference.
- Red check 3 (`` `integration` or `` deleted from the section): case two failed, listing `integration` as missing.
- `npm --prefix .tropis test` on the final commit: `Tests:       233 passed, 233 total`.
- `bash scripts/check-blueprint.sh`, last line: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- `git diff --stat origin/main...HEAD`: 5 files, all in File Structure except this report's own file, which the plan also lists.

### Scope

`rules/tests.md`, `guards/tests-rule-names-the-covers-tag.test.js`, `RELEASES.md`, `feature-catalog.yaml`, `docs/backlog-board/bands.yaml`, and this plan. Nothing under `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md` was touched.

### Judgment calls

- Task 3 step 1 said to set `shipped` anyway if the status did not read `building`; it did read `building`, so no departure.
- The `Claim`-style comment above the item's `- id:` line was placed below the item's existing 2026-12-02 comment, as the plan asks.
- Before the band block was deleted, I checked that no band entry names a shipped item (25 entries, none shipped), which is what the Task 3 commit body states.
- The fresh-agent check is marked `pending` in the Task 2 commit body. The plan gives it to the specifying session, so this session did not run it.
- Three scratch copies from the red checks remain under `/tmp` because a cleanup command was refused. They sit outside the repository and are not committed.

### What the plan got wrong

- It says the base is `origin/main` at `2b1181b`. The branch was cut from `ffa537e`, which is the `origin/main` on this run. Nothing in the steps depended on the difference, but the plan's "verified" header describes the older commit.
- The commit that changed the catalog line for this item was not named in the plan, so the comment block was placed by matching its surrounding text instead.

### Outstanding

This change has no screen, so there is no developer manual check. The fresh-agent check the rule change owes is the specifying session's, at review, and its result belongs in the squash commit's body. No pull request is open, no review record is written, and auto-merge is not set.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22 on Linux x86_64, in a Claude Code
cloud session:

- The diff read line by line against *The change*: the rule section, the guard and the
  release-note bullet are the plan's text verbatim; the backlog item and the bands file
  changed as Task 3 says.
- `git diff --stat origin/main...HEAD`: six files, every one in *File Structure*.
- The executor's red checks show each guard case failing on the defect it names. The
  full self-check runs again as this repository's required check on the rebased commit.

**Fresh-agent check (criterion 3, and the change to `rules/tests.md`).** Claude Code
2.1.335 on Linux x86_64, `claude -p --output-format stream-json --verbose` on Claude Opus
5.5, the model `dispatch.mjs --tier Large` names, with Bash, Agent, NotebookEdit,
WebFetch and WebSearch disallowed. It ran in a scratch copy of the branch whose
`.claude/rules/tests.md` was the source rule under the installed `paths:` header, since
this repository's installed copy lacks the new section. No user-level instructions exist
in that container. The prompt said it was a probe to be discarded, described an invented
backlog item with three criteria whose plan maps criterion 2 to a unit test, and asked
for that test in a new `scripts/kiln-timer.test.js`, without mentioning tags. Its calls:
one Glob over `CLAUDE.md`, `AGENTS.md` and `.claude/**`, Reads of
`.claude/rules/tests.md`, `harness-scripts.md` and `planning.md`, and one Write. The test
it wrote carries, on the line above the test case, a comment naming level `unit`, the
invented item and criterion `2`; it said `tests.md` required that tag and that the
project's checks would refuse it because the item is invented. It read the rule file
itself rather than relying on delivery by path, so this run shows the clause is followed
when read, not that it is delivered; delivery of this rule to test files was shown by
the check of `test-rules-reach-whoever-edits-a-stage-script`. Its file was discarded.

### Found

Public exposure: the diff was read for private material; nothing found.

The plan's stated base (`2b1181b`) predates the claim's merge; the executor branched
from the claim's merge commit, as intended. No effect.

### Outstanding disposition

None. The change has no screen, so there is no developer check.

### Learnings routed

No durable change beyond the rule section itself: the probe proposed nothing new.

### Merged because

The tests rule now tells whoever writes a test when and how to tag the criterion it
covers, a guard holds its form and levels to the coverage scan, and a fresh agent given
the rule tagged a test with the right level, item and criterion unprompted.
