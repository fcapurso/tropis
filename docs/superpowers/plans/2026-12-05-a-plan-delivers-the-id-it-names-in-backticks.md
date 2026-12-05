# A backlog id written in backticks in a plan is read, not dropped — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the plan reader reads a backlog id under `## Delivers` or in `Merges after`
the same whether or not it is written in backticks, and stops, naming the plan and the
token, on anything under Delivers that is not an id; so the overlap check never names a
plan's own backlog item.

**Backlog item:** a-plan-delivers-the-id-it-names-in-backticks in `feature-catalog.yaml`
(type bug).

**One plan:** what becomes true is one sentence — a plan's backlog ids are read whether
or not they are in backticks, and an unreadable one stops the reader instead of
vanishing.

**Model tier: Small.** Every change is given verbatim below.

**Merge authority: parent review.** The specifying session reviews and merges. Stop
after Task 4; do not open a pull request, write a review record or merge.

**What the specifying session verified on 2026-12-05, against `origin/main` at `8933312`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/plan-binding.js` holds `const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;` and two
  readers. `mergesAfterIds(markdown)` splits the `Merges after` header field on
  `/[\s,]+/` and keeps the tokens `ID` matches. `deliversIds(markdown)` reads the
  section through `extractSection` (which trims it) after removing HTML comments,
  returns `[]` for no section or `None.`, and for each line and each comma-separated
  part strips a leading `-` or `*` and keeps the token only when `ID` matches. A token
  in backticks never matches, so it is dropped without a word.
- `scripts/plan-overlap.mjs` calls `deliversIds(planText)` in `overlaps()` to learn the
  plan's own ids, and skips a `building` entry whose id is among them. `overlaps()` is
  called from `claim()`, which already reports errors as `plan-overlap: <message>` on
  stderr and returns 2. With the own id dropped, a `building` entry that is the plan's
  own item and refs another plan sharing a file (an earlier plan for the same item, say)
  is reported as an overlap, and `**Merges after:**` naming it is written into the plan;
  the wait before merging then never ends, because that item ships only when this plan
  merges.
- `deliversIds` has no other caller (`grep -rn deliversIds scripts guards`).
  `mergesAfterIds` is also used by `scripts/sprint.mjs`.
- Three other copies of the Delivers reader exist and drop a backticked id the same way:
  `deliveredIds` in `scripts/next-work.js` (the backlog report's waiting plans),
  `deliveredIds` in `guards/catalog-drift.test.js` (every Delivers id of an executed plan
  must be shipped) and an inline one in `scripts/capture-at-merge.sh`. `next-work.js`
  imports nothing, and `guards/next-report.test.js` copies a fixed list of scripts into
  its fixture, so importing `plan-binding.js` there would widen this plan; each copy gets
  the same one-line backtick strip instead.
- Five plans under `docs/superpowers/plans/` write their Delivers ids in backticks
  (`2026-11-04-rules-return-after-compaction.md`,
  `2026-12-02-absorb-flush-runs-in-a-cloud-session.md`,
  `2026-12-02-test-rules-reach-whoever-edits-a-stage-script.md`,
  `2026-12-03-absorb-group-survives-a-replaced-container.md`,
  `2026-12-03-tests-name-the-criteria-they-cover.md`). No plan there has any other token
  under Delivers that `ID` rejects, so the new stop refuses no existing plan.
- `RELEASES.md` reads `_Nothing yet._` under `## [Unreleased]`.
- `docs/backlog-board/bands.yaml` has a block for this item (`band: B`).

**Decided by the specifying session:**

1. **One pair of enclosing backticks is removed** from a token before it is checked:
   `` `an-id` `` reads `an-id`. Nothing else is unwrapped.
2. **Only `deliversIds` in `plan-binding.js` stops.** It throws an `Error` whose message
   starts with the plan's path and quotes the token as written. Its callers' message
   format already prints `plan-overlap: <message>` and exits 2, so the claim stops there.
   `mergesAfterIds` only gains the backtick strip: the criteria ask nothing more of it,
   and `withMergesAfter` writes the field itself.
3. **`next-work.js` and `catalog-drift.test.js` only gain the backtick strip**, and keep
   skipping other tokens: a backlog report or a guard over every plan should not stop on
   one plan's prose. `capture-at-merge.sh` is left alone: its inline reader is passed
   through single quotes with doubled backslashes, so `"\\n"` and `\\s` reach node as a
   literal backslash, and its Delivers listing is wrong for other reasons; that is a
   separate defect, captured as its own backlog item by the claim.
4. **No rule changes.** `rules/planning.md` says what Delivers holds; it does not say
   how an id is written, and need not. So no fresh-agent check is owed.
5. **A release-note bullet** under `## [Unreleased]`, replacing `_Nothing yet._`.
6. No decision record: no alternative of note was weighed.

## Delivers

a-plan-delivers-the-id-it-names-in-backticks

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-backticks -b plan/a-plan-delivers-the-id-it-names-in-backticks origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/`, `.tropis/`,
  `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the claim set them)

1. An id under a plan's Delivers section, written with or without backticks, is read as
   the same id.
2. A Merges after field that names an id in backticks is read the same way.
3. A token under Delivers that is not an id after backticks are removed stops the reader
   with a message naming the plan and the token, instead of being skipped.
4. The overlap check never writes a Merges after line naming the plan's own backlog item.
5. Tests cover each case.

| Criterion | Test |
|---|---|
| 1 | `guards/plan-overlap.test.js`, *the ids a plan delivers*, first case; `guards/next-report.test.js`, the backticked waiting plan; `guards/catalog-drift.test.js` over this repository's five backticked plans (red check 3) |
| 2 | `guards/plan-overlap.test.js`, *Merges after in a plan header*, the backticked case |
| 3 | `guards/plan-overlap.test.js`, *the ids a plan delivers*, second case; `--claim`, the exit-2 case |
| 4 | `guards/plan-overlap.test.js`, `--claim`, the own-item case |
| 5 | all of the above, each red-checked in Task 2 |

## The change

### `scripts/plan-binding.js`

Replace, from `const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;` to the closing `}` of
`deliversIds`, with:

```js
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The token with one pair of enclosing backticks removed: `` `an-id` `` reads `an-id`. */
function unquoted(token) {
  const m = /^`([^`]*)`$/.exec(token);
  return m ? m[1] : token;
}

/**
 * The entry ids in the plan's `Merges after` field, in order, without duplicates. An id
 * may be written in backticks.
 * @param {string} markdown
 * @returns {string[]}
 */
export function mergesAfterIds(markdown) {
  const { value } = headerFields(markdown).mergesAfter;
  return [...new Set(value.split(/[\s,]+/).map(unquoted).filter((t) => ID.test(t)))];
}

/**
 * The catalog ids under `## Delivers`: one per line or comma separated, an optional
 * leading `-` or `*`, each bare or in backticks, comments ignored, `None.` for no ids.
 * Any other token throws, naming `plan` and the token: a token left out would make the
 * overlap check take the plan's own entry for another plan's.
 * @param {string} markdown
 * @param {string} [plan] the plan's path, for the message
 * @returns {string[]}
 */
export function deliversIds(markdown, plan = 'the plan') {
  const section = extractSection(markdown.replace(/<!--[\s\S]*?-->/g, ''), 'Delivers');
  if (section == null || section === 'None.') return [];
  const ids = [];
  for (const line of section.split('\n')) {
    for (const part of line.split(',')) {
      const raw = part.trim().replace(/^[-*]\s*/, '');
      if (raw === '') continue;
      const token = unquoted(raw);
      if (!ID.test(token)) {
        throw new Error(`${plan}: "${raw}" under Delivers is not a backlog id; write one id per line or comma separated, or None.`);
      }
      ids.push(token);
    }
  }
  return ids;
}
```

### `scripts/plan-overlap.mjs`

1. In `overlaps()`, replace `const own = new Set(deliversIds(planText));` with
   `const own = new Set(deliversIds(planText, planPath));`, and add one sentence to its
   docstring, after `An entry this plan delivers is itself, not a rival.`:
   `Throws, naming the plan, when its Delivers holds something that is not an id.`
2. In `claim()`, replace
   `  const { found, unreadable } = overlaps(catalog, planPath, text, readPlan);` with:

```js
  let found;
  let unreadable;
  try {
    ({ found, unreadable } = overlaps(catalog, planPath, text, readPlan));
  } catch (e) {
    process.stderr.write(`plan-overlap: ${e.message}\n`);
    return 2;
  }
```

### `scripts/next-work.js`

In `deliveredIds`, replace
`      const token = part.trim().replace(/^[-*]\s*/, '');` with
``      const token = part.trim().replace(/^[-*]\s*/, '').replace(/^`([^`]*)`$/, '$1');``

### `guards/catalog-drift.test.js`

In `deliveredIds`, replace
`      const tok = part.trim().replace(/^[-*]\s*/, '');` with
``      const tok = part.trim().replace(/^[-*]\s*/, '').replace(/^`([^`]*)`$/, '$1');``

### `guards/plan-overlap.test.js`

1. Change `const { mergesAfterIds, withMergesAfter, validateDispatchable } = binding;` to
   `const { mergesAfterIds, withMergesAfter, validateDispatchable, deliversIds } = binding;`.
2. Inside `describe('Merges after in a plan header', ...)`, as its last case:

```js
  // covers unit: a-plan-delivers-the-id-it-names-in-backticks#2
  test('reads an id written in backticks as the same id', () => {
    const md = '# T\n\n**Merges after:** `a`, b, `c-d`\n\n## Delivers\n\nNone.\n';
    expect(mergesAfterIds(md)).toEqual(['a', 'b', 'c-d']);
    expect(withMergesAfter(md, ['a'])).toBe(md);
  });
```

3. A new `describe` directly before `describe('--claim', ...)`:

```js
describe('the ids a plan delivers', () => {
  const delivers = (body) => `# T\n\n## Delivers\n\n${body}\n\n## Tasks\n\nDo it.\n`;

  // covers unit: a-plan-delivers-the-id-it-names-in-backticks#1
  test('reads an id written with or without backticks as the same id', () => {
    expect(deliversIds(delivers('`a-b`'))).toEqual(['a-b']);
    expect(deliversIds(delivers('a-b'))).toEqual(['a-b']);
    expect(deliversIds(delivers('- `a-b`, c\n* `d`\n\n<!-- a note -->'))).toEqual(['a-b', 'c', 'd']);
    expect(deliversIds(delivers('None.'))).toEqual([]);
    expect(deliversIds('# T\n\nNo section.\n')).toEqual([]);
  });

  // covers unit: a-plan-delivers-the-id-it-names-in-backticks#3
  test('stops on a token that is not an id, naming the plan and the token', () => {
    expect(() => deliversIds(delivers('`a-b` and more'), 'docs/p.md'))
      .toThrow('docs/p.md: "`a-b` and more" under Delivers is not a backlog id');
    expect(() => deliversIds(delivers('a, `B_c`'), 'docs/p.md'))
      .toThrow('docs/p.md: "`B_c`" under Delivers is not a backlog id');
  });
});
```

4. Inside `describe('--claim', ...)`, after the case `'exits 2 on a plan with no File
   Structure table'`:

```js
  // covers unit: a-plan-delivers-the-id-it-names-in-backticks#1, a-plan-delivers-the-id-it-names-in-backticks#4
  test('never names the plan\'s own entry, written in backticks under Delivers', () => {
    const root = stage();
    put(root, 'feature-catalog.yaml', catalog([
      { id: 'b', status: 'building', refs: [P('b-first'), P('b')] },
    ]));
    put(root, P('b-first'), plan(['src/x.js']));
    put(root, P('b'), plan(['src/x.js'], { header: HEADER, delivers: '`b`' }));
    const r = run(root, '--claim', P('b'));
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/No overlap/);
    expect(readFileSync(join(root, P('b')), 'utf8')).not.toContain('Merges after');
  });

  // covers unit: a-plan-delivers-the-id-it-names-in-backticks#3
  test('exits 2 naming the plan and the token when Delivers holds something that is not an id', () => {
    const root = claimProject({ own: ['src/x.js'] });
    put(root, P('b'), plan(['src/x.js'], { header: HEADER, delivers: 'b, and the rest' }));
    const r = run(root, '--claim', P('b'));
    expect(r.status).toBe(2);
    expect(r.stderr).toContain(`plan-overlap: ${P('b')}: "and the rest" under Delivers is not a backlog id`);
    expect(readFileSync(join(root, P('b')), 'utf8')).not.toContain('Merges after');
  });
```

### `guards/next-report.test.js`

Directly after the case `'is not marked by a plan that was executed, names another
entry, or hides Delivers in a fence'` (it ends with
`expect(stdout).toContain('Next step: target — band B — write its plan\n');` and `});`):

```js

  // covers unit: a-plan-delivers-the-id-it-names-in-backticks#1
  it('points at a waiting plan that names its entry in backticks', () => {
    const { stdout, stderr } = stageReport(shapedEntry('target', 'Target'), 'target:\n  band: B\n', undefined, {
      '2026-11-01-a-plan.md': PLAN('`target`'),
    });
    expect(stderr).toBe('');
    expect(stdout).toContain(`Next step: target — band B — dispatch ${PLAN_PATH}\n`);
  });
```

### The release note

In `RELEASES.md`, under `## [Unreleased]`, replace `_Nothing yet._` with:

```markdown
- A plan may write the backlog ids it delivers, and those in `Merges after`, in
  backticks: they are read as the ids. Before, a backticked id under `## Delivers` was
  dropped, so the overlap check at claim could write a `Merges after` line naming the
  plan's own backlog item, and the wait before merging never ended. Anything under
  `## Delivers` that is not an id now stops the overlap check, naming the plan and what
  it found, instead of being skipped.
```

## Traps

- **The self-check reads `HEAD` only.** Commit before each run.
- **Run one guard alone with `bash scripts/check-blueprint.sh --guard <name>`**, for
  example `--guard plan-overlap`. It runs from committed `HEAD` in seconds. Commit first.
- **`npm --prefix .tropis test` runs the installed release, not your change.** It checks
  this repository as a project (its backlog, plans, tags); use it only where a task
  says to.
- **Red checks run in a scratch copy, never the worktree.** Build one with
  `S=$(mktemp -d) && git archive HEAD | tar -x -C $S`, edit there, and run the guard
  from the scratch copy the way the self-check stages it: run
  `bash scripts/check-blueprint.sh` once first so `.self-check/` exists, then
  `echo '{"type":"module"}' > $S/package.json && cp $S/templates/framework-jest.config.js $S/jest.config.js && ln -s "$PWD/.self-check/node_modules" $S/node_modules`,
  and from `$S`: `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/<name>.test.js`.
  `catalog-drift` reads the project at `FRAMEWORK_ROOT` and asks git there whether a
  plan is executed on `origin/main`; for its red check, point `FRAMEWORK_ROOT` at the
  worktree (Task 2).
- **This plan's own Delivers is written bare on purpose.** The installed release reads
  it, and drops a backticked id until a release with this fix is installed.
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*.

## File Structure

| File | Change |
|---|---|
| `scripts/plan-binding.js` | `unquoted`; `mergesAfterIds` and `deliversIds` read backticked ids; `deliversIds` throws on any other token |
| `scripts/plan-overlap.mjs` | passes the plan path; a claim stops with exit 2 on the throw |
| `scripts/next-work.js` | the backtick strip |
| `guards/catalog-drift.test.js` | the backtick strip |
| `guards/plan-overlap.test.js` | five new cases |
| `guards/next-report.test.js` | one new case |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the item to `shipped`, with a comment mapping criteria to evidence (Task 3) |
| `docs/backlog-board/bands.yaml` | the item's block removed (Task 3) |
| `docs/superpowers/plans/2026-12-05-a-plan-delivers-the-id-it-names-in-backticks.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output.

Doc closeout, decided by the specifying session: the release note is the closeout. No
rule, no decision record, no operator guide change. The capture-at-merge reader's
separate defect is captured as its own backlog item by the claim.

## Tasks

### Task 0 — Setup in the worktree

`npm --prefix .tropis ci`, then `git status --porcelain` (expected: nothing), then
`bash scripts/check-blueprint.sh` (expected: last line starts `Self-check passed`).
Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The tests, red before the change

Make the changes under *`guards/plan-overlap.test.js`* and *`guards/next-report.test.js`*
only. Commit. Run `bash scripts/check-blueprint.sh --guard plan-overlap` and
`bash scripts/check-blueprint.sh --guard next-report`. Expected: in `plan-overlap`, the
backticked Merges after case, both *the ids a plan delivers* cases, and both new
`--claim` cases fail (the own-entry case because `Merges after` is written, the exit-2
case because the status is 0); in `next-report`, the new case fails. Paste each `Tests:`
line. If anything else fails, or a new case passes, stop and hand back with the output.

### Task 2 — The change

Make the changes under *`scripts/plan-binding.js`*, *`scripts/plan-overlap.mjs`*,
*`scripts/next-work.js`*, *`guards/catalog-drift.test.js`* and *The release note*.
Commit. Run the two guards alone again, then `--guard catalog-drift`: all pass. Paste
each `Tests:` line.

Red checks, each in a fresh scratch copy (*Traps*) unless it says otherwise, discarded
after:

1. In the copy's `scripts/plan-binding.js`, change `const token = unquoted(raw);` to
   `const token = raw;`. Run `plan-overlap`: the first *ids a plan delivers* case and the
   own-entry `--claim` case fail. Paste the line.
2. In a new copy's `scripts/plan-overlap.mjs`, change `deliversIds(planText, planPath)`
   to `deliversIds(planText)`. Run `plan-overlap`: the exit-2 case fails, its message
   naming `the plan` instead of the path. Paste the line.
3. In the worktree, set `status: building` on `tests-name-the-criteria-they-cover` in
   `feature-catalog.yaml`, without committing. In a fresh scratch copy, from `$S`, run
   `FRAMEWORK_ROOT=<the worktree's absolute path> node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/catalog-drift.test.js`.
   Expected: `Tests:       1 failed, 3 passed, 4 total`, naming
   `2026-12-03-tests-name-the-criteria-they-cover.md: tests-name-the-criteria-they-cover is building`.
   Then, in the same copy, remove `.replace(/^`([^`]*)`$/, '$1')` from
   `guards/catalog-drift.test.js` and run it again: it passes, because the guard never
   saw that id. Paste both lines, then `git checkout feature-catalog.yaml` in the
   worktree and check `git status --porcelain` prints nothing. (The specifying session
   ran the first half of this on `8933312` with the strip applied by hand and saw the
   failure line above.)

### Task 3 — The backlog and the board

1. In `feature-catalog.yaml`, on `a-plan-delivers-the-id-it-names-in-backticks`: set
   `status: shipped` (if it does not read `building`, set `shipped` anyway and say so);
   leave `acceptanceCriteria` as they are; set `modules` to `scripts/plan-binding.js`,
   `scripts/plan-overlap.mjs`, `scripts/next-work.js` and `guards/catalog-drift.test.js`;
   make sure `refs` holds
   `docs/superpowers/plans/2026-12-05-a-plan-delivers-the-id-it-names-in-backticks.md`.
   Add, directly above the item's `- id:` line, below any comment lines already there:
   ```
   # Shipped by docs/superpowers/plans/2026-12-05-a-plan-delivers-the-id-it-names-in-backticks.md.
   # Criteria 1 to 4: guards/plan-overlap.test.js, with criterion 1 also in
   # guards/next-report.test.js and guards/catalog-drift.test.js. Criterion 5: those
   # tests, each red-checked in the plan's handover.
   ```
2. In `docs/backlog-board/bands.yaml`, delete the item's block (from its
   `a-plan-delivers-the-id-it-names-in-backticks:` line to the line before the next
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
   there is no developer check). Commit, and run the self-check again on that commit.
3. `git push -u origin plan/a-plan-delivers-the-id-it-names-in-backticks`. **Do not
   open a pull request**, write a review record, set auto-merge or merge. Leave the
   worktree in place.

## Handover report

### Task completion

- Task 0: dependencies installed, tree clean, self-check passed before any change.
- Task 1: tests added and committed red (`4bd4777`). The red set is exactly as the plan
  expects: the five `plan-overlap` cases and the one `next-report` case.
- Task 2: change committed (`0b1f545`). Both guards and `catalog-drift` pass. Red checks
  1 to 3 run as specified; see Verification.
- Task 3: item set to `shipped` with the criteria comment, its `modules` filled, its
  block removed from `bands.yaml` (`899f382`).
- Task 4: this report, committed and pushed. No pull request, review record or merge.

### Verification results

Tool and platform for every run: git 2.43.0, node v22.23.5, Linux x86_64, in a Claude
Code cloud session.

- Task 1, `bash scripts/check-blueprint.sh --guard plan-overlap` (red):
  `Tests:       5 failed, 22 passed, 27 total`. The failing cases: the backticked
  Merges after case, both `the ids a plan delivers` cases, both new `--claim` cases.
- Task 1, `--guard next-report` (red): `Tests:       1 failed, 39 passed, 40 total`. The
  failing case: `points at a waiting plan that names its entry in backticks`.
- Task 2, `--guard plan-overlap`: `Tests:       27 passed, 27 total`.
- Task 2, `--guard next-report`: `Tests:       40 passed, 40 total`.
- Task 2, `--guard catalog-drift`: `Tests:       4 passed, 4 total`; the self-check
  line reads `Guard catalog-drift passed against a clean composed project.`
- Red check 1 (scratch copy, `const token = raw;` in `plan-binding.js`): `Tests:
  2 failed, 25 passed, 27 total`; the failing cases are the first `ids a plan delivers`
  case and the own-entry `--claim` case, as the plan says.
- Red check 2 (scratch copy, `deliversIds(planText)` in `plan-overlap.mjs`): `Tests:
  1 failed, 26 passed, 27 total`. The exit-2 case fails with the message
  `plan-overlap: the plan: "and the rest" under Delivers is not a backlog id; ...`.
- Red check 3 (`tests-name-the-criteria-they-cover` set to `building` in the worktree,
  run from a scratch copy with `FRAMEWORK_ROOT` at the worktree): `Tests:       1 failed,
  3 passed, 4 total`, failing on `2026-12-03-tests-name-the-criteria-they-cover.md:
  tests-name-the-criteria-they-cover is building`. With the strip removed from the
  guard's copy: `Tests:       4 passed, 4 total`. The catalog was then restored with
  `git checkout`, and the worktree was clean.
- Task 3, `npm --prefix .tropis test`: `Tests:       244 passed, 244 total`.
- Task 4, after the handover commit: `npm --prefix .tropis test` gave `Tests:       244
  passed, 244 total`, and `bash scripts/check-blueprint.sh` ended `Self-check passed`.
  Reported to the reviewing session, which recorded them here.

### Scope

`git diff --stat origin/main...HEAD` lists every file in File Structure, plus
`docs/backlog-board/BOARD.md`, which is not in the table. The commit that moved the item
to `shipped` rebuilt the generated board, as `BOARD.md` says a commit does; nothing was
edited by hand. The table should name the board, since every backlog move changes it.

### Judgment calls

- The guard copies in the scratch red checks were built as Traps describes. Red check 3
  set the catalog status in the worktree and left the commit alone, as the plan says.
- The first commit (`4bd4777`) ran through the public-repository hook before I had run
  `git diff --cached`. I had reviewed the test text as I wrote it: the fixtures use
  `a-b`, `docs/p.md`, `src/x.js` and the plan's own path. After the branch was complete I
  scanned every added line for home paths, host names, e-mail addresses and URLs; the
  scan found none.
- Commit messages carry the attribution lines the session reminder asked for.

### What the plan got wrong

- File Structure omits `docs/backlog-board/BOARD.md`, rebuilt by the item's commit (see
  Scope).
- Nothing else: every command, expected count and red-check line matched the run.

### Outstanding

The change has no screen, so there is no developer check. The reviewing session should
check `git diff origin/main...HEAD` and the three commits, then merge under the
parent-review arrangement the plan names. The worktree `/home/user/tropis-backticks` is
left in place, as Task 4 says.

## Review record

### Checks re-run

By the specifying session, on the branch after its review fixes: see the squash commit.

### Found

- The `overlaps()` docstring sentence was inserted on one over-long line; rewrapped.
- The handover's Task 4 line pointed at results not in the file; replaced with them.
- `docs/backlog-board/BOARD.md` is in the diff but not in *File Structure*: the commit
  hook rebuilds it on a backlog change. A generated bookkeeping file, accepted.

Each fix is mechanical and was made by the reviewer on the branch.

### Outstanding disposition

No screen, so no developer check. capture-at-merge-reads-delivers is in the backlog as an
idea.

### Learnings routed

No durable change: the plan's File Structure missing the generated board is already how
earlier plans read; nothing new to teach.

### Merged because

Every criterion has a test that went red without the change, the self-check and the
installed checks pass, and the scope is the plan's files plus the generated board.
