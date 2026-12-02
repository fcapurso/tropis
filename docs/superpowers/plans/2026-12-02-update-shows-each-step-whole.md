# /update shows every by-hand step whole — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the update helper reads each step a release's notes ask for by hand whole,
from its numbered lead to the next step or the end of its subsection, so the list, code
block or closing paragraph that follows a blank line stays part of it.

**Backlog item:** `update-shows-each-step-whole` in `feature-catalog.yaml` (type bug).

**One plan:** what becomes true is one sentence — `/update` shows each by-hand step as
the release notes wrote it, nothing after its first paragraph cut off.

**Model tier: Small.** Every change is given verbatim below.

**Merge authority: parent review.** The specifying session reviews and merges. Stop
after Task 4; do not open a pull request, write a review record or merge.

**No fresh-agent check is owed:** nothing under `framework/`, `rules/`, `.claude/rules/`
or `.claude/framework/` changes.

**What the specifying session verified on 2026-12-02, against `origin/main` at `92a11fe`
(git 2.43, node v22, Linux x86_64, in a Claude Code cloud session):**

- `releaseSteps(text, held, target)` in `scripts/update.mjs` collects the lines of every
  `###` subsection whose heading matches `BY_HAND` into one array `hand`, splits it into
  paragraphs at blank lines (`paragraphs`), and keeps only the paragraphs that match
  `STEP` (`/^\*\*\d+\. /`). Every other paragraph of a by-hand subsection is dropped
  without a word. `/update` (`commands/update.md`, Stage 4) shows each step's `text`.
- In `RELEASES.md`, that drops: in `## [0.11.0]`, step 2's five-bullet list and its
  closing paragraph `If a run does otherwise, write what you saw to the upstream queue
  and flush it.`; in `## [0.8.2]`, the fenced code block that step 2 (`**2. Optional:
  update the fallback paragraph in your AGENTS.md.**`) says to paste, which follows
  `with:` after a blank line; in `## [0.8.0]`, the paragraph before step 1 (`These steps
  are for a project that deploys to staging…`).
- `scripts/update.mjs` line 1 says no part of it is project-owned. `guards/update.test.js`
  imports `releaseSteps` from `../scripts/update.mjs` and holds the `releaseSteps` cases
  and *Tropis's own release notes*, which read this repository's `RELEASES.md`.
- `/update` runs the **installed** helper, `.tropis/scripts/update.mjs`, from the
  project's held release. So a project sees whole steps from the first update it takes
  after it holds a release carrying this change.

**Decided by the specifying session:**

1. **A step runs from its lead to the next lead or the end of its subsection.** Its
   lead is a line matching `STEP` that follows a blank line (or opens the subsection)
   and is not inside a fenced code block. Lists, code and closing paragraphs are kept,
   blank lines included, as the notes wrote them; the text is trimmed at both ends.
2. **A step never runs into the next subsection**, by-hand or not: each by-hand
   subsection is read on its own.
3. **Text before a subsection's first step belongs to no step**, as today (v0.8.0's
   opening paragraph). Attaching it to every step, or reporting it as unread, is a
   different change; it is not this item.
4. **`unread` and the stray-step check are unchanged.**
5. No decision record, rule, operator-guide or command change: `commands/update.md`
   already says to show each step from `steps`, and the helper's JSDoc is the closeout.
   A release-note line is the developer's at `/release`.

---

## Delivers

update-shows-each-step-whole

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-update-steps -b plan/update-shows-each-step-whole origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the claim set them)

1. The update helper gives each by-hand step from its numbered lead up to the next step
   or the end of its subsection, so a list, code block or closing paragraph after a
   blank line is part of it, as the notes wrote it.
2. A step-shaped line inside a fenced code block does not start a step, and a step never
   runs on into the next subsection.
3. Read from Tropis's own notes, v0.11.0's step 2 holds its five checks and its closing
   paragraph, and v0.8.2's step 2 holds the block it says to paste.

## The change

### `scripts/update.mjs`

1. Directly after the function `paragraphs` (which stays: the stray-step check uses it),
   add:

```js
/** A line that opens or closes a fenced code block. */
const FENCE = /^\s*(```|~~~)/;

/**
 * The steps in one by-hand subsection, each whole: from a line that starts like a
 * numbered step, after a blank line and outside a fenced code block, up to the next such
 * line or the end of the subsection — lists, code and closing paragraphs included, as
 * the notes wrote them. Text before the first step belongs to no step.
 * @param {string[]} lines
 * @returns {string[]}
 */
function stepsIn(lines) {
  const steps = [];
  let current = null;
  let fenced = false;
  let afterBlank = true;
  for (const line of lines) {
    if (!fenced && afterBlank && STEP.test(line)) {
      current = [];
      steps.push(current);
    }
    if (FENCE.test(line)) fenced = !fenced;
    afterBlank = line.trim() === '';
    if (current) current.push(line);
  }
  return steps.map((step) => step.join('\n').trim());
}
```

2. In `releaseSteps`, replace

```js
    let inHand = false;
    let hasHand = false;
    const hand = [];
    const other = [];
    for (const line of item.lines) {
      if (line.startsWith('### ')) {
        inHand = BY_HAND.test(line);
        if (inHand) hasHand = true;
        hand.push('');
        other.push('');
        continue;
      }
      (inHand ? hand : other).push(line);
    }
    const read = paragraphs(hand).filter((p) => STEP.test(p));
```

with

```js
    let inHand = false;
    let hasHand = false;
    const hand = [];
    const other = [];
    for (const line of item.lines) {
      if (line.startsWith('### ')) {
        inHand = BY_HAND.test(line);
        if (inHand) {
          hasHand = true;
          hand.push([]);
        }
        other.push('');
        continue;
      }
      if (inHand) hand[hand.length - 1].push(line);
      else other.push(line);
    }
    const read = hand.flatMap(stepsIn);
```

3. In the JSDoc directly above `export function releaseSteps`, replace the sentence
   `A step is a paragraph whose first line
 * starts `**<n>. `; it is optional when that lead starts `**<n>. Optional:`.` with:

```
 * A step starts at a line that starts `**<n>. ` after a blank line, outside a fenced
 * code block, and runs whole to the next step or the end of its subsection, lists and
 * code included; it is optional when that lead starts `**<n>. Optional:`.
```

   Keep the comment's line breaks within 90 columns, each line starting ` * `.

### `guards/update.test.js`

Directly after the `describe('releaseSteps', …)` block (the one ending with the case
`reports nothing outside the versions between held and target`), add:

```js
const WHOLE = `# Releases

## [0.9.0] — 2026-11-01

### What to do by hand

Read this before any step; it belongs to none.

**1. Watch the runs.** Look for these:

- one
- two

If a run does otherwise, say so.

**2. Replace the paragraph.** With:

\`\`\`
first code line

**3. Not a step, inside a fence.**
\`\`\`

### What you can now do

- Not part of step 2.

### Optional steps to do by hand

**1. Optional: last.** Ends at the end of its subsection.
`;

describe('releaseSteps keeps each step whole', () => {
  it('reads a step up to the next step or the end of its subsection', () => {
    const { steps, unread } = releaseSteps(WHOLE, 'v0.8.0', 'v0.9.0');
    expect(steps).toEqual([
      {
        version: 'v0.9.0',
        optional: false,
        text: '**1. Watch the runs.** Look for these:\n\n- one\n- two\n\nIf a run does otherwise, say so.',
      },
      {
        version: 'v0.9.0',
        optional: false,
        text: '**2. Replace the paragraph.** With:\n\n```\nfirst code line\n\n**3. Not a step, inside a fence.**\n```',
      },
      {
        version: 'v0.9.0',
        optional: true,
        text: '**1. Optional: last.** Ends at the end of its subsection.',
      },
    ]);
    expect(unread).toEqual([]);
  });
});
```

Inside the existing `describe("Tropis's own release notes", …)` block, after its last
case (`gives the update helper steps from every version that numbers one`), add:

```js
  it('gives v0.11.0 step 2 its checks and v0.8.2 step 2 its block, whole', () => {
    const step = (version, lead) => steps.find(
      (s) => s.version === version && s.text.startsWith(lead),
    );
    const watch = step('v0.11.0', '**2. Watch the first runs');
    expect(watch).toBeDefined();
    expect(watch.text).toContain("- No run's summary warns");
    expect(watch.text).toContain('- Where your main branch is not gated');
    expect(watch.text.endsWith('write what you saw to the upstream queue and flush it.')).toBe(true);
    const fallback = step('v0.8.2', '**2. Optional: update the fallback paragraph');
    expect(fallback).toBeDefined();
    expect(fallback.text).toContain('```\n**If the development workflow is not already in your context');
    expect(fallback.text.endsWith('```')).toBe(true);
  });
```

## Traps

- **Running one guard alone.** Jest with `--rootDir .` refuses, and the guards are ES
  modules. Commit first, then build a stage the way `scripts/check-blueprint.sh` does
  (lines 72–85): `STAGE=$(mktemp -d)`, `git archive HEAD | tar -x -C "$STAGE"`,
  `echo '{"type":"module"}' > "$STAGE/package.json"`,
  `cp "$STAGE/templates/framework-jest.config.js" "$STAGE/jest.config.js"`,
  `ln -s "$PWD/.self-check/node_modules" "$STAGE/node_modules"` (run
  `bash scripts/check-blueprint.sh` once first so `.self-check/node_modules` exists), then
  from `$STAGE`:
  `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/update.test.js`.
- **The template literal `WHOLE` holds backticks**, escaped as `` \` `` in the source. The
  expected `text` strings hold them unescaped inside single quotes. Copy both exactly.
- **The red check runs on the stage, never the worktree.** Never `git stash`.
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*.

## File Structure

| File | Change |
|---|---|
| `scripts/update.mjs` | `FENCE`, `stepsIn`, the by-hand loop in `releaseSteps`, its JSDoc |
| `guards/update.test.js` | `WHOLE` and its case; one case in *Tropis's own release notes* |
| `feature-catalog.yaml` | the item to `shipped`, with a comment mapping criteria to evidence (Task 3) |
| `docs/backlog-board/bands.yaml` | the item's block removed (Task 3) |
| `docs/backlog-board/index.html` | only if the board's hook rebuilt and staged it |
| `docs/superpowers/plans/2026-12-02-update-shows-each-step-whole.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output.

## Tasks

### Task 0 — Setup in the worktree

`npm --prefix .tropis ci`, then `git status --porcelain` (expected: nothing), then
`bash scripts/check-blueprint.sh` (expected: last line starts `Self-check passed`).
Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The tests, red before the change

Add both test additions from *`guards/update.test.js`*. Commit. Build a stage and run
the guard alone (*Traps*). Expected: `reads a step up to the next step or the end of its
subsection` fails (its diff shows step 1's `text` as `**1. Watch the runs.** Look for
these:` alone) and `gives v0.11.0 step 2 its checks and v0.8.2 step 2 its block, whole`
fails at `toContain("- No run's summary warns")`; every other case passes. Paste the
`Tests:` line and the first lines of each failure. If it fails any other way, fix the
tests to match this plan and run again.

### Task 2 — The change

Make the three changes under *`scripts/update.mjs`*. Commit. Rebuild the stage and run
the guard alone: every case passes. Paste the `Tests:` line.

Then one red check in a scratch copy of that stage: in its `scripts/update.mjs`, replace
`const read = hand.flatMap(stepsIn);` with
`const read = hand.flatMap((lines) => paragraphs(lines).filter((p) => STEP.test(p)));`
(the old reading, per subsection) and run the guard alone. Both new cases fail. Paste
the `Tests:` line. Discard the scratch copy.

### Task 3 — The backlog and the board

1. In `feature-catalog.yaml`, on `update-shows-each-step-whole`: set `status: shipped`
   (if it does not read `building`, set `shipped` anyway and say so); leave
   `acceptanceCriteria` and `modules` as the claim set them; make sure `refs` holds
   `docs/superpowers/plans/2026-12-02-update-shows-each-step-whole.md`. Add, below the
   comment lines already directly above the item:
   ```
   # Shipped by docs/superpowers/plans/2026-12-02-update-shows-each-step-whole.md.
   # Criteria 1 and 2: guards/update.test.js, "releaseSteps keeps each step whole".
   # Criterion 3: guards/update.test.js, "Tropis's own release notes", the v0.11.0 and
   # v0.8.2 case. A project sees it from the first update it takes after holding a
   # release that carries this.
   ```
2. In `docs/backlog-board/bands.yaml`, delete the block `update-shows-each-step-whole:`
   and every indented line under it, nothing else.
3. Commit. Run `npm --prefix .tropis test` and paste the `Tests:` line.

### Task 4 — Verification and handover

1. Everything committed: `npm --prefix .tropis test` (paste the `Tests:` line),
   `bash scripts/check-blueprint.sh` (paste the last line), and
   `git diff --stat origin/main...HEAD` (paste it; every file in *File Structure*).
2. Append `## Handover report` to this plan with the six sections the planning rule
   names: Task completion, Verification results (each command, its output, and the tool,
   version, operating system and architecture — never the computer's name), Scope,
   Judgment calls, What the plan got wrong, Outstanding (say the change has no screen,
   so there is no developer check). Commit, and run the self-check again on that commit.
3. `git push -u origin plan/update-shows-each-step-whole`. **Do not open a pull
   request**, write a review record, set auto-merge or merge. Leave the worktree in
   place.

## Handover report

### Task completion

- Task 0 (setup): done. `npm --prefix .tropis ci` installed; `git status` was clean; the baseline self-check printed `Self-check passed`.
- Task 1 (tests, red): done. Commit `1153ecc`. Both new cases failed where the plan said: the first on step 1's text cut at `Look for these:`, the second at `toContain("- No run's summary warns")`. Every other case passed.
- Task 2 (change): done. Commit `9573592`. All 13 cases pass. The scratch red check (old per-subsection reading) failed both new cases. The scratch copy was discarded.
- Task 3 (backlog and board): done. Commit `90d4b1d` (amended once, message only). Catalog item set to `shipped` with the evidence comment; the band block for the item was removed (the last 18 lines of `docs/backlog-board/bands.yaml`). `docs/backlog-board/index.html` was not changed by the board hook.
- Task 4 (verification and this report): done. No pull request, review record, auto-merge or merge.

### Verification results

- `git --version` git 2.43.0; `node --version` v22.23.5; `uname -sm` Linux x86_64; Jest 30.5.2 (installed release).
- Task 1, guard alone on a fresh `git archive` stage: `Tests: 2 failed, 11 passed, 13 total`.
- Task 2, guard alone on a fresh stage: `Tests: 13 passed, 13 total`.
- Task 2, scratch red check: `Tests: 2 failed, 11 passed, 13 total`.
- Task 3 and 4, `npm --prefix .tropis test`: `Test Suites: 13 passed, 13 total`, `Tests: 221 passed, 221 total`.
- Task 4, `bash scripts/check-blueprint.sh` on the committed branch at `90d4b1d`: last line `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- Task 4, scope check `git diff --stat origin/main...HEAD` before this report: four files, all in *File Structure*: `docs/backlog-board/bands.yaml` (-18), `feature-catalog.yaml` (+6/-1), `guards/update.test.js` (+71), `scripts/update.mjs` (+39/-6). This report adds the plan file, also in *File Structure*.

### Scope

As above: four source files, plus this report on the plan's own file. Nothing under `.claude/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md` was touched, and no dependency was added.

### Judgment calls

- `stepsIn` starts `afterBlank` as `true`, so a subsection whose first line is a step lead starts a step, as the plan's text says. Text before a subsection's first step is still dropped, as the plan decided.
- Plan Task 3's commit body is the agent's own wording; the first draft claimed that a shipped item is not banded, which I did not verify. I amended the message to remove that sentence before the branch went anywhere. The commit body now only says the band entry is removed with the item.
- Plan Task 0's stage directories were created with the plan's own `mktemp -d` command, which writes under `/tmp`, not the session scratchpad. The stages are throwaway.
- The privacy hook's reminder about checking commits for private material arrived after commit `1153ecc` was made. I then read that commit's diff and the later ones: they hold test code and YAML, with no home paths, hostnames, names or email addresses.

### What the plan got wrong

Nothing that changed the outcome. Every stated expected failure and pass matched. The plan's line-length rule holds for the lines this change adds: none of them is over 90 columns (the `update.mjs` lines the awk check flagged were already there before this change).

### Outstanding

- The change has no screen, so there is no developer check (`/manual-check` not needed; the review record should say so).
- Not done, as the plan asked: the overlap check (`plan-overlap.mjs --claim`), the merge token, the pull request, auto-merge, and `main-status.mjs`. The branch `plan/update-shows-each-step-whole` is pushed and this worktree (`../tropis-update-steps`) is left in place.
- The catalog says `shipped` on this branch before anything is on `main`, as the plan specified. Until the merge lands, `main` still reads `building`.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22.23.5 on Linux x86_64, in a stage
built from the branch's `HEAD` as *Traps* says:

- `guards/update.test.js`: `Tests:       13 passed, 13 total`.
- Red check of my own: the stage's `scripts/update.mjs` replaced whole with the one on
  `origin/main`. `Tests:       2 failed, 11 passed, 13 total`, the two new cases.
- The diff read line by line against *The change*: `FENCE`, `stepsIn`, the by-hand loop
  and the JSDoc carry exactly the given text; the stray-step check and `unread` are
  untouched.
- `git diff --stat origin/main...HEAD`: five files, every one in *File Structure*.
- The full self-check is left to the required check on the rebased commit; the
  executor's run on its own commit passed.

### Found

The handover named the worktree by its absolute path under the home directory, which
`guards/private-material.test.js` did not refuse. Fixed by the reviewer on the branch,
to `../tropis-update-steps`: mechanical, and nothing else in the diff changes. Otherwise
the diff was read for private material and nothing was found.

### Outstanding disposition

- No screen, so no developer check.
- A release-note line: the developer's at `/release`.
- A paragraph before a subsection's first step (v0.8.0's) still belongs to no step, as
  the plan decided; no backlog item, since no release since v0.8.0 has written one.

### Learnings routed

None generalises beyond this plan. A home path the private-material guard misses is a
gap in that guard only if the guard means to catch it; its scope is the hashed names and
the listed shapes, and this repository's own instructions already say to read one's diff.

### Merged because

`/update`'s helper now reads each by-hand step whole, the tests pin it on invented notes
and on Tropis's own, they fail on the old reading, and nothing else changed.
