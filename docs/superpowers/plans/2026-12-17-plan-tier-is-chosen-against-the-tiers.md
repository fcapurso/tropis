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
