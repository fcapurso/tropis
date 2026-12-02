# A README check that finds nothing to change is recorded as a refresh — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** when `/refresh-readme`, at the `writes` or `suggests` level, judges every
section of the README fine and the page within its word limit, it records that check by
setting `refreshedAt` in `docs/readme/readme.yaml` to the commit it checked and
committing that file alone. The board's and `/next`'s README notice then stops naming
work that was just checked. `/release` pushes that commit as it pushes a refreshed page.

**Backlog item:** `readme-check-that-finds-nothing-is-recorded` in `feature-catalog.yaml`
(type bug). There is no design document; the decisions below are the design.

**One plan:** what becomes true is one sentence — a README check that finds nothing to
change moves the refresh point, as a refresh does.

**Model tier: Small.** Every change is given verbatim below.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check, moves the backlog item to `shipped` and merges. Stop after Task 4; do not open a
pull request, edit `feature-catalog.yaml` or merge.

**Decisions taken by the specifying session (the developer agreed the sprint):**

- **Reuse `refreshedAt`, add no field.** The notice (`scripts/readme-freshness.js`)
  compares the catalog now with the catalog at `refreshedAt`; a check that found the
  page current is exactly the point from which shipped work is new. A separate
  `checkedAt` field would need the notice, the board and `/next` to learn it, for no
  reader-visible difference.
- **No developer yes for the record.** At `writes` the yes protects the page's text;
  here the page is untouched and the commit changes one settings value. At `suggests`
  the level says "only report" about the page, and recording a check is not a change to
  the page.
- **`manual` and an unchosen level record nothing.** At `manual` the notice is off; with
  no settings file, writing one would choose a level for the developer.
- **A page that is over its limit, or restructured, is not "nothing to change".** The
  record is only for a check whose verdict is fine for every section and for the page.
- **No `DECISIONS.md` entry:** it fixes a gap in the shipped behaviour of
  `product-readme-is-kept-current` without choosing between designs anyone proposed.

**What the specifying session verified on 2026-12-02, against `origin/main` at `92a11fe`
(git 2.43, node v22, Linux x86_64):**

- `commands/refresh-readme.md` has, in order, the headings `## Options`,
  `## Pre-flight`, `## Read`, `## Judge`,
  ``## At `suggests`, or `manual`, or an unchosen level`` and ``## At `writes` ``. The
  suggests section reads, whole: "Report, per section, what is missing or out of date
  and why, and the page's word count against its limit. Change nothing: do not edit
  `README.md`, the settings file, or the skeleton. Stop." (wrapped over three lines).
  The writes section starts "Rewrite each out-of-date or missing section in `README.md`,
  whole, in the order the skeleton gives."
- `commands/release.md`, `## Stage 1b — The README`, has the paragraph starting
  "If it committed a refreshed README, push it (`git push origin main`)." and ending
  "Pre-flight found nothing else unpushed, so the push carries only that commit."
- `guards/readme-level.test.js` reads `../commands/refresh-readme.md` into `refresh`
  inside `describe('how a project chooses the README level', …)`, defines
  `flat = (text) => text.replace(/\s+/g, ' ')` at the top, and ends with
  `  });\n});`.
- `guards/release.test.js`, `describe('the /release README stage', …)`, has an
  `it.each` table whose row
  `['the push carries only the README commit', 'the push carries only that commit'],`
  sits in it.
- `docs/readme/readme.yaml` is under `docs/`, which `scripts/framework-commit-check.sh`
  already lets go straight to `main` where it is ungated.

## File Structure

| File | Change |
|---|---|
| `commands/refresh-readme.md` | New section *When nothing is out of date*; the two level sections send to it |
| `commands/release.md` | Stage 1b pushes the settings commit as it pushes a refreshed page |
| `guards/readme-level.test.js` | Asserts the new section |
| `guards/release.test.js` | Asserts the Stage 1b wording |
| `feature-catalog.yaml` | Specifying session only: shaping and status |
| `docs/superpowers/plans/2026-12-02-readme-check-that-finds-nothing-is-recorded.md` | This plan |

## Task 1 — `commands/refresh-readme.md`

1. Replace the body of ``## At `suggests`, or `manual`, or an unchosen level`` (the
   paragraph quoted above) with exactly:

   ```markdown
   Report, per section, what is missing or out of date and why, and the page's word count
   against its limit. Change nothing: do not
   edit `README.md`, the settings file, or the skeleton. Stop.

   At `suggests`, when every section is fine and the page is within its limit, do what
   *When nothing is out of date* says instead of stopping.
   ```

2. Directly under the heading ``## At `writes` `` and its blank line, before
   "Rewrite each out-of-date…", insert exactly this paragraph and a blank line:

   ```markdown
   When every section is fine and the page is within its limit, rewrite nothing: do what
   *When nothing is out of date* says, and stop there.
   ```

3. Insert a new section directly before ``## At `suggests`, or `manual`, or an unchosen level``,
   exactly:

   ```markdown
   ## When nothing is out of date

   Only at `writes` or `suggests`, and only when every section is fine, the page is
   within its limit and it is not being restructured. Then the check itself is recorded
   as a refresh, so the notice on the backlog board and in `/next` stops naming work that
   was just checked.

   Say that the page is up to date, with its word count against its limit. Do not edit
   `README.md` or the skeleton, and ask nothing: the page is unchanged.

   If `refreshedAt` already names the current `HEAD`, say so: there is nothing to commit.
   Stop. Otherwise set `refreshedAt` in `docs/readme/readme.yaml` to the current `HEAD` —
   `git rev-parse HEAD`, written in double quotes so YAML reads it as text — and keep the
   file's comments. Commit that one file only:
   `git add docs/readme/readme.yaml` then
   `git commit -m "…" -- docs/readme/readme.yaml`. The message says the README was
   checked against that commit and found up to date. Do not push. Stop.

   At `manual`, or with the level unchosen, record nothing: at `manual` there is no
   notice to quiet, and writing the file would choose a level for the developer.
   ```

## Task 2 — `commands/release.md`

In Stage 1b, replace the sentence

```markdown
If it committed a refreshed README, push it (`git push origin main`).
```

(which may be wrapped differently) with exactly:

```markdown
If it committed — a refreshed README, or the settings file recording a check that found
nothing to change — push it (`git push origin main`).
```

Re-wrap the rest of that paragraph only if needed; change none of its other words.

## Task 3 — guards

1. In `guards/readme-level.test.js`, before the file's last line `});`, inside the
   describe, add:

   ```js
     // Backs readme-check-that-finds-nothing-is-recorded: a check that finds the page
     // current moves refreshedAt, at writes and suggests only, with no yes asked.
     const quietAt = refresh.indexOf('## When nothing is out of date');
     const quiet = flat(refresh.slice(quietAt, refresh.indexOf('## At `suggests`', quietAt)));

     it.each([
       ['Only at `writes` or `suggests`'],
       ['ask nothing'],
       ['set `refreshedAt` in `docs/readme/readme.yaml` to the current `HEAD`'],
       ['Commit that one file only'],
       ['there is nothing to commit'],
       ['record nothing'],
     ])('the up-to-date section contains %s', (phrase) => {
       expect(quietAt).toBeGreaterThanOrEqual(0);
       expect(quiet).toContain(phrase);
     });

     it('both levels send an up-to-date page there', () => {
       const writesAt = refresh.indexOf('## At `writes`');
       const suggestsAt = refresh.indexOf('## At `suggests`');
       expect(flat(refresh.slice(writesAt))).toContain('do what *When nothing is out of date* says');
       expect(flat(refresh.slice(suggestsAt, writesAt))).toContain('do what *When nothing is out of date* says');
     });
   ```

2. In `guards/release.test.js`, in the `it.each` table of
   `describe('the /release README stage', …)`, after the row
   `['the push carries only the README commit', 'the push carries only that commit'],`
   add:

   ```js
       ['a recorded check is pushed too', 'or the settings file recording a check that found nothing to change — push it'],
   ```

## Task 4 — check and commit

Run the self-check on committed content: commit first, then
`bash scripts/check-blueprint.sh`. It must pass. Commit with:

```
fix(readme): a README check that finds nothing to change moves the refresh point

/refresh-readme at writes or suggests, finding every section fine and the page
within its limit, sets refreshedAt to the commit it checked and commits the
settings file alone; /release pushes that commit. The board and /next stop
naming work that was just checked.

Implements: readme-check-that-finds-nothing-is-recorded
Plan: docs/superpowers/plans/2026-12-02-readme-check-that-finds-nothing-is-recorded.md
```

Push the branch. Write nothing else.

## Traps

- Edit `commands/`, never `.claude/commands/` or `.tropis/`: those are the installed
  release.
- `check-blueprint.sh` checks `HEAD` only; an uncommitted edit is invisible to it.
- The suggests heading is matched by `indexOf('## At \`suggests\`')`; keep the new
  section *before* it so `quiet` ends at that heading.
