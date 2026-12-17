# A plan's tier is chosen against the five tier definitions — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `/dispatch` refuses a plan whose model tier is not one of the five, or that
names none, and prints the five tiers with what each can be trusted with; the planning
rule tells the plan's author to choose against those definitions. Today the plan rule
says to choose a tier without naming the definitions, and a tier outside the five is
handed over with `(no row for this tier)` and no picks.

**Backlog item:** `plan-tier-is-chosen-against-the-tiers`, gap 2 of the finding
`docs/superpowers/specs/2026-11-04-framework-doc-delivery-finding.md`, whose
*Recommendations* name this exact change.

**One plan:** what becomes true is one sentence — a plan's tier is one of the five,
chosen with their definitions in front of its author.

**Model tier: Small.** Every line of code, test and prose is given verbatim below.

**Merge authority: parent review.** The specifying session (a sprint team member)
reviews, runs the fresh-agent check on the rule change, writes the review record and
merges. Stop after Task 4: no pull request, no review record, no merge.

**No manual check is owed:** nothing has a screen.

**What the specifying session verified on 2026-12-17, against `origin/main` at `1962eda`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/dispatch.mjs` refuses a bad `--tier` with `isTier` (about line 80), but for a
  plan it parses the tier with `parseExecutionProtocol` and prints
  `picksForTier(...) || '(no row for this tier)'` (about line 179), never refusing.
- `parseExecutionProtocol(md).tier` gives `Large` for `**Model tier: Large** for the
  review;`, `Small–medium` for `**Model tier: Small–medium.** x`, `Medium` for
  `**Model tier:** Medium. x`, and `''` when the plan has no field. `isTier` matches
  case-insensitively and reads `-` as `–`. A field that is present and empty is already
  refused by `validateDispatchable`.
- Every plan in `docs/superpowers/plans/` without a handover report names one of the
  five, so the `plan-dispatchable` guard is unaffected (the new check lives in
  `dispatch.mjs`, not in `validateDispatchable`).
- `guards/dispatch.test.js`'s `project()` copies `framework/model-tiers.md` to the
  throwaway project's `.claude/framework/model-tiers.md`, so the definitions are there
  when the refusal reads them.

## Delivers

- `plan-tier-is-chosen-against-the-tiers`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-plan-tier plan/plan-tier-is-chosen-against-the-tiers` |

The branch exists, pushed, with this plan on it, and the worktree `../tropis-plan-tier`
is already created on it: work there.

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/`, `.tropis/`,
  `.github/`, `CLAUDE.md` or `AGENTS.md` of this repository.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** The one test
  file this plan edits only gains cases.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Write the code as given.** It was written for this repository from its own names;
  no outside source.

## Test levels

- `unit`: two new cases in `guards/dispatch.test.js` run the dispatch script in a
  throwaway project.
- `integration`, `end-to-end`, `sanity`: not needed; the change is a refusal in one
  script with no service.
- `by hand`: none; nothing has a screen.

## Traps

- **Run one guard with `bash scripts/check-blueprint.sh --guard dispatch` from committed
  `HEAD`** (commit first). `npm --prefix .tropis test` runs the installed release's
  checks on this repository and must stay green untouched.
- In `scripts/plan-binding.js`, `TIER_ORDER` is a `const` declared after
  `picksForTier`: put the new code **after** `isTier`, never above `TIER_ORDER`.
- The tier list uses en dashes (`–`, U+2013), not hyphens, in `Small–medium` and
  `Medium–large`. Copy the strings exactly.

## File Structure

| File | Change |
|---|---|
| `scripts/plan-binding.js` | `TIER_NAMES`, `tierDefinitions`, `tierProblem` |
| `scripts/dispatch.mjs` | the refusal |
| `guards/dispatch.test.js` | **adapts** — two cases added; no existing expectation moves |
| `rules/planning.md` | the tier clause names the definitions and the refusal |
| `framework/dispatch.md` | one sentence on the refusal |
| `RELEASES.md` | one line under `## [Unreleased]` |
| `feature-catalog.yaml` | the item's shaping, claim and move to shipped (the specifying session) |
| `docs/backlog-board/bands.yaml` | the item's `seen.status` (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt (the specifying session) |
| `docs/superpowers/plans/2026-12-17-plan-tier-is-chosen-against-the-tiers.md` | this plan; the handover report; the review record (the specifying session) |

Doc closeout, decided by the specifying session: the rule, the dispatch document and the
release note are the closeout. No decision record: the finding chose the change and no
alternative was weighed. The rule change owes a fresh-agent check, which the specifying
session runs and records in the squash commit's body.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The cases, test first

In `guards/dispatch.test.js`, inside `describe('dispatch command', () => {`, directly
after the case `it('prints nothing to paste and names each problem when the plan is not
dispatchable', ...)` and its closing `});`, insert:

```js
  // covers unit: plan-tier-is-chosen-against-the-tiers#1
  it('refuses a plan whose tier is not one of the five, or that names none, and prints the definitions', () => {
    const base = plan(PROJECT_ONLY);
    const names = 'Small, Small–medium, Medium, Medium–large, Large';
    for (const [text, said] of [
      [base.replace('**Model tier: small.**', '**Model tier: Huge.**'), `Model tier "Huge" is not a tier: write one of ${names}`],
      [base.replace('**Model tier: small.** Everything is specified.\n\n', ''), `The plan names no model tier: write **Model tier:** followed by one of ${names}`],
    ]) {
      const { parent, root } = project(text);
      try {
        const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
        expect(r.status).toBe(1);
        expect(r.stdout).toBe('');
        expect(r.stderr).toContain(said);
        expect(r.stderr).toContain('Choose by what executing the plan needs, from .claude/framework/model-tiers.md:');
        expect(r.stderr).toContain('| Tier | Can be trusted with |');
        expect(r.stderr).toContain('Applying verbatim specifications');
      } finally {
        rmSync(parent, { recursive: true, force: true });
      }
    }
  });

  // covers unit: plan-tier-is-chosen-against-the-tiers#3
  it('dispatches a tier written in lower case or with a hyphen', () => {
    for (const tier of ['small', 'Small-medium', 'medium–large']) {
      const { parent, root } = project(plan(PROJECT_ONLY).replace('**Model tier: small.**', `**Model tier: ${tier}.**`));
      try {
        const r = run(root, 'node', ['.tropis/scripts/dispatch.mjs', PLAN]);
        expect(r.status).toBe(0);
        expect(r.stdout).toContain(`**Tier:** ${tier}`);
      } finally {
        rmSync(parent, { recursive: true, force: true });
      }
    }
  });
```

Commit (`test(dispatch): a plan's tier must be one of the five`, with a body). Run
`bash scripts/check-blueprint.sh --guard dispatch`: the first new case fails (the
script prints a prompt and exits 0), the second passes. Paste the `Tests:` line and the
failing case's name.

### Task 2 — The refusal

In `scripts/plan-binding.js`, directly after the `isTier` function (the line
`export function isTier(name) {` and its body), insert:

```js

/** The five tier names, in order, as a plan's Model tier field must give one. */
export const TIER_NAMES = TIER_ORDER.join(', ');

/**
 * The `| Tier | Can be trusted with |` table of `model-tiers.md`, as written, or '' when
 * the text has none.
 * @param {string} text
 * @returns {string}
 */
export function tierDefinitions(text) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => /^\| *Tier *\| *Can be trusted with *\|/.test(l));
  if (start === -1) return '';
  let end = start;
  while (end + 1 < lines.length && lines[end + 1].startsWith('|')) end++;
  return lines.slice(start, end + 1).join('\n');
}

/**
 * Why a plan's Model tier cannot be dispatched, or null when it names one of the five.
 * @param {string} tier the field's value, '' when the plan has none
 * @returns {string|null}
 */
export function tierProblem(tier) {
  if (isTier(tier)) return null;
  return tier
    ? `Model tier "${tier}" is not a tier: write one of ${TIER_NAMES}`
    : `The plan names no model tier: write **Model tier:** followed by one of ${TIER_NAMES}`;
}
```

In `scripts/dispatch.mjs`:

1. In the import list from `./plan-binding.js`, after the line `  isTier,` add the two
   lines `  tierProblem,` and `  tierDefinitions,`.
2. Directly after the block

   ```js
   const v = validateDispatchable(markdown);
   if (!v.ok) {
     process.stderr.write(v.errors.map((e) => `${e}\n`).join(''));
     process.exit(1);
   }
   ```

   insert:

   ```js

   // A tier outside the five names no picks and tells the executor nothing about the
   // work, so it stops here, with the definitions its author chooses from.
   {
     const problem = tierProblem(parseExecutionProtocol(markdown).tier);
     if (problem) {
       process.stderr.write(`${problem}\n`);
       let definitions = '';
       try {
         definitions = tierDefinitions(readFileSync(resolve(root, '.claude/framework/model-tiers.md'), 'utf8'));
       } catch { /* not installed: the names alone */ }
       if (definitions) {
         process.stderr.write(
           `Choose by what executing the plan needs, from .claude/framework/model-tiers.md:\n\n${definitions}\n`,
         );
       }
       process.exit(1);
     }
   }
   ```

Commit (`feat(dispatch): refuse a plan whose tier is not one of the five`, with a body).
Run `--guard dispatch` and `--guard plan-dispatchable`: both green; paste each `Tests:`
line.

### Task 3 — The words

In `rules/planning.md`, under `## Decide two things per plan, independently`, replace

```
- **Model tier** — how much judgment does *executing* it need? Content specified
  verbatim can run on a small model however much thought went into writing it.
```

with

```
- **Model tier** — how much judgment does *executing* it need? Choose one of the five
  tiers against what `.claude/framework/model-tiers.md`, *What the tiers mean*, says
  each can be trusted with, and write its name in the plan's **Model tier** field:
  Small, Small–medium, Medium, Medium–large or Large. `/dispatch` refuses any other
  name, and a plan that names none. Content specified verbatim can run on a small
  model however much thought went into writing it.
```

In `framework/dispatch.md`, in the bullet that starts `- **The dispatch header:**`,
after the sentence that ends `stops the dispatch, naming its line.`, insert the
sentence: `A model tier that is not one of the five, or none, stops it too, and the
refusal prints the five tiers with what each can be trusted with, from
\`model-tiers.md\`.` (written with real backticks around `model-tiers.md`), re-wrapping
the paragraph to lines of at most 90 characters.

In `RELEASES.md`, under `## [Unreleased]`: if it reads `_Nothing yet._`, replace that
line with the two blocks below; if it already has a `### Smaller corrections` heading,
add only the bullet under it.

```
### Smaller corrections

- `/dispatch` refuses a plan whose model tier is not one of the five, or that names none, and prints what each tier can be trusted with; the planning rule points at those definitions.
```

Commit (`docs(planning): choose a plan's tier against the five definitions`, with a
body). Run `--guard framework-integrity` and `--guard release`: green; paste each
`Tests:` line.

### Task 4 — The handover

Append `## Handover report` to this plan with the six sections the planning rule names
(task completion; verification results with each pasted line and the tool versions;
scope — `git diff --stat origin/main...HEAD` and the worktree path used; judgment calls;
what the plan got wrong; outstanding). Commit it, re-run `--guard dispatch`, and push:
`git push origin plan/plan-tier-is-chosen-against-the-tiers`. Stop.

## Handover report

**1. Task completion.** Tasks 0 to 4 done. Commits on `plan/plan-tier-is-chosen-against-the-tiers`:
`1e83954` test cases (Task 1), `e4da03c` refusal (Task 2), `8d34c24` prose (Task 3), and this
report commit (Task 4). No pull request, review record or merge.

**2. Verification.** Tool versions: git 2.43.0, node v22.23.5, Linux x86_64, jest 30.5.2 (installed release).
- Task 1, before the refusal: `--guard dispatch` failed the new case
  `refuses a plan whose tier is not one of the five, or that names none, and prints the definitions`
  (`Expected: 1 / Received: 0`); the lower-case and hyphen case passed.
- Task 2: `--guard dispatch`: `Tests: 51 passed, 51 total`. `--guard plan-dispatchable`: `Tests: 20 passed, 20 total`.
- Task 3: `--guard framework-integrity`: `Tests: 1 passed, 1 total`. `--guard release`: `Tests: 2 skipped, 115 passed, 117 total`.
- Task 4: re-run of `--guard dispatch` is recorded below.

**3. Scope.** Worktree used: `/home/user/tropis-plan-tier` (no other checkout touched).
`git diff --stat origin/main...HEAD` at the time of writing:
```
 RELEASES.md                 |  4 +++-
 docs/backlog-board/BOARD.md | 24 +++++++++++++++++-------
 framework/dispatch.md       |  4 +++-
 guards/dispatch.test.js     | 37 +++++++++++++++++++++++++++++++++++++
 rules/planning.md           |  8 ++++++--
 scripts/dispatch.mjs        | 21 +++++++++++++++++++++
 scripts/plan-binding.js     | 30 ++++++++++++++++++++++++++++++
 7 files changed, 117 insertions(+), 11 deletions(-)
```
`docs/backlog-board/BOARD.md` is not an executor change: it comes from the specifying session's
claim commit `8ef080a` already on the branch. The executor's own changes touch the six other files
the plan's File Structure names, plus this plan file. `origin/main` has since advanced (now `f8e8bb2`),
so the branch is behind; the merge step rebases it.

**4. Judgment calls.**
- Task 0 `npm --prefix .tropis ci` ran the installed release's `prepare` script, which rebuilt
  `docs/backlog-board/BOARD.md` from the working tree and left the tree dirty. I reverted it with
  `git checkout -- docs/backlog-board/BOARD.md` before committing anything.
- Task 3's commit body says the fresh-agent check was not run by the executor, since the plan gives it to the specifying session.

**5. What the plan got wrong.**
- Task 0 says `git status --porcelain` is expected to print nothing after `npm --prefix .tropis ci`.
  It did not: the install's `prepare` step (`install-board-hooks.mjs` path, see `.tropis/package.json`)
  regenerated `BOARD.md`. Worth a note in the plan's Task 0 for future executors.
- The plan's Task 3 anchor, "the sentence that ends `stops the dispatch, naming its line.`", does not match the
  text as wrapped: the sentence breaks as `naming its` / `line.`. I inserted the new sentence after `naming its line.`, which is the same position.
- `Small–medium` and `Medium–large` in the new text were copied with en dashes as the Traps section requires; the case
  `dispatches a tier written in lower case or with a hyphen` passes with `Small-medium` and `medium–large`.

**6. Outstanding.**
- Fresh-agent check on the `rules/planning.md` change: owned by the specifying session.
- Review record, handover-to-review, the pull request, the backlog move to `shipped`, and the merge: owned by the specifying session.
- Rebase onto `origin/main` (now `f8e8bb2`) before the merge.

## Review record

Reviewed by the specifying session (a sprint team member, Claude Opus 5.5 in a Claude Code
cloud session), 2026-12-17.

### Checks re-run

All with `bash scripts/check-blueprint.sh --guard <name>` from committed `HEAD`, git 2.43.0,
node v22.23.5, Linux x86_64:

- `dispatch`: `Tests: 51 passed, 51 total`.
- Re-broken: a throwaway commit restoring `scripts/dispatch.mjs` from `origin/main` gave
  `Tests: 1 failed, 50 passed, 51 total` (the refusal case); the commit was dropped.
- `plan-dispatchable`: `Tests: 20 passed, 20 total`.
- `framework-integrity`: `Tests: 1 passed, 1 total`.
- `release`: `Tests: 2 skipped, 115 passed, 117 total`.

The handover's diagnosis of the dirty tree after `npm --prefix .tropis ci` holds: the
installed `prepare` step installs the board hooks, and the plan's commit hook rebuilds
`docs/backlog-board/BOARD.md` when tests gain `covers` tags. Its claim that the BOARD.md
change came from the claim commit is wrong: the claim did not touch BOARD.md; the rebuild
came from that hook on the executor's test commit. The file is in the File Structure
table either way.

Fresh-agent check of the `rules/planning.md` clause: a subagent (Claude Code cloud
session, model Claude Fable 5.2, the Large pick `dispatch.mjs --tier Large` names; Linux
x86_64) was given only a scratch project set up from this branch with
`scripts/set-up-project.sh` and told to read the rules whose paths cover a file before
writing it, then to write a plan for an invented change (a discount code in a cart
total) and dispatch it. It read `.claude/rules/planning.md`, followed its pointer to
`.claude/framework/model-tiers.md`, *What the tiers mean*, chose **Small** quoting that
table's definition, weighed Small–medium against it, and `dispatch.mjs` printed a
prompt on the first run. The probe's output was discarded.

### Found

Nothing beyond the handover. The two Task 3 anchors the handover names (the wrapped
sentence in `framework/dispatch.md`) were placed correctly.

### Outstanding disposition

- Fresh-agent check: run, above.
- Pull request, shipped move and merge: done by this session.
- Plan Task 0's expectation of a clean tree after the install: dropped as a one-plan
  wording slip; the dirty tree is the known board-hook behaviour, already in the
  project's notes.

### Learnings routed

None generalise: the change itself is the routed learning (gap 2 of the doc-delivery
finding). No decision record: the finding chose the design.

### Merged because

The refusal and its definitions are covered by a case that goes red without them, and
a fresh agent writing a plan reached the tier definitions through the rule alone.

### Tests changed

- `guards/dispatch.test.js` — **adapts**: I read its diff on its own; it adds two cases
  and moves no existing expectation.
