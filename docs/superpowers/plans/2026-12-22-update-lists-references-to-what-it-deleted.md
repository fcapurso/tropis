# Taking a release lists every project file that still names what it removed — Implementation Plan

> Read the whole plan first, including *Traps*. Nothing in it stops for the developer.

**Goal:** a project that takes a release is told each line of its own documents that still
names a file, a command or a script option the release removed, and `/update` corrects
those lines, with the developer's yes, in the update's own commit.

**Backlog item:** `update-lists-references-to-what-it-deleted`.

**Built by its author, reviewed fresh.** It is one new module, a call to it, and one item
in a command, and fits the session that planned it.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

**Merges after:** every-released-version-s-data-still-reads

## Why

`scripts/take-version.mjs` deletes what a release stopped shipping and reports it under
*Deleted, no longer shipped*. Nothing reads the project's own documents, so they go on
naming what is gone while every check passes. One adopter's take of the release that
dropped a second agent tool left its entry file naming the removed rules folder, its
operator guide two removed commands, and its README a deleted board file.

## What is there now

Checked at `435d7a9`.

- `apply()` collects deletions in `deleted`: the plain path for a shipped file, and a path
  followed by ` — <why>` for the three the take deletes by name (the Markdown board, the
  model picks, the generated `.cursor/rules/` files). It also deletes a dropped rule's
  text and additions, and moves three files (`.claude/project.json`,
  `.claude/worktree-setup.txt`, `docs/verification-log.md`), leaving nothing at the old
  path. A shipped file the project changed is kept, not deleted.
- The project's own text of each file is read before it is overwritten, so what a script
  took before and after the take can be compared without the old release: compared
  between v0.16.1 and v0.18.0, outside comment lines, `sprint.mjs` lost `launch`, `run`,
  `watch` and `--tool`, and `dispatch.mjs` lost `--subscriptions` and `--tier`. The new
  `dispatch.mjs` still names `--models` in a comment, so comments must not count.
- `commands/update.md` Stage 6 works through the take's report before Stage 8's commit.

## Decisions

1. **Searched:** `CLAUDE.md`, `AGENTS.md`, `README.md`, `.tropis/README.md` and every
   text file git tracks under `docs/`. **Not searched**, because they record what was
   true when written or are generated: `docs/superpowers/`, `docs/verification/`,
   `docs/backlog-board/`, and a document that says it is a historical record or
   generated, by the two marks `guards/doc-currency.test.js` reads.
2. **What counts as removed:** a path that existed before the take and does not after,
   moved files included; a folder the take emptied; a slash command whose file went; a
   script of `.tropis/package.json` that went; an option or subcommand that a script
   under `.tropis/scripts/` had in its code and no longer has. An option or subcommand is
   a hit only where the line, or the line before it, names its script.
3. **A name alone** (`BOARD.md` with no folder) is a hit only when no file left in the
   project has that name. With a folder it is a hit when it is the end of the removed
   path, so `docs/tests.md` is not a hit for `.tropis/rules/tests.md`.
4. **The take lists and changes nothing.** `/update` proposes each correction. Rewriting
   in the take was rejected: whether a sentence goes, or names what replaced the thing,
   needs a reader.
5. **The operator guide's drift from the template** is another matter, left open in the
   item's comment. It becomes an idea of its own, `operator-guide-follows-its-template`.

## Delivers

update-lists-references-to-what-it-deleted

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-leftover-references -b plan/update-lists-references-to-what-it-deleted origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- A take that removes nothing prints what it printed before.

## Traps

- `framework-integrity` refuses a backticked path under `docs/`, `scripts/` or `.claude/`
  that a composed project lacks. The new module is not installed into projects, like
  `take-version.mjs`: name it in plain text in shipped documents.
- `guards/take-version.test.js` copies `scripts/` whole into its scratch Tropis, so the
  new module reaches it with no list to change.
- Three other items of this sprint may edit `commands/update.md`, `RELEASES.md` and
  `framework/DECISIONS.md`. Take the next free FW number at the rebase.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: what is a hit and what is not; that `/update` says to correct each line before
  its commit.
- `integration`: a take that deletes a file, a command and an option lists each line, in
  a real project.
- A fresh agent runs the new item of `/update` in a scratch project, recorded in the
  commit body.
- `sanity`, `end-to-end`, `by hand`: nothing here has a linter or a screen, and the
  release's own candidate run takes the version in this repository.

## File Structure

| File | Change |
|---|---|
| `scripts/leftover-references.mjs` | new: what a take removed, and the lines that name it |
| `scripts/take-version.mjs` | gathers what it removed, lists the hits under *Needs a decision* |
| `commands/update.md` | Stage 6 item 15, and Stage 8's list of what is left |
| `guards/leftover-references.test.js` | new: the unit cases |
| `guards/take-version.test.js` | **adapts** — cases added for a take that removes things |
| `guards/update.test.js` | **adapts** — a case added for the command's text |
| `docs/playbooks/test-coverage.yaml` | the new script and guard |
| `framework/DECISIONS.md` | the new decision |
| `templates/README.md` | operator guide: what the take lists |
| `docs/user/install.md` | what to expect after an update |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item leaves the bands |
| `docs/superpowers/plans/2026-12-22-update-lists-references-to-what-it-deleted.md` | handover report, review record |

## Tasks

1. `scripts/leftover-references.mjs` with its unit cases, `covers` tags included.
2. The call in `apply()`, after everything the take writes, with the integration cases.
3. `commands/update.md` and its case.
4. The decision, the documents, the release note, the coverage file and the backlog.
5. A fresh-agent check on Opus: a scratch project holding an invented older release, with
   an entry file, operator guide and README naming things the next one removes. It is told
   to work through Stage 6 onwards of the command, with the developer's answers given. It
   passes when each listed line is corrected or left as answered, and the corrections are
   in the update's commit; it fails when a listed line is not put to the developer, or is
   changed outside that commit.
6. Append `## Handover report`, then one fresh reviewer, then `## Review record`.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard leftover-references` | all cases pass | before the work: no such guard |
| `bash scripts/check-blueprint.sh --guard take-version` | all cases pass | with the call taken out, the new cases fail |
| `bash scripts/check-blueprint.sh --guard update` | all cases pass | with item 15 taken out, the new case fails |
| a real take of v0.18.0 by a project set up from v0.16.1, by this branch's script | lists planted lines naming `docs/model-picks.md` and `sprint.mjs launch` | lists none of them |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2 | `guards/take-version.test.js`, `guards/leftover-references.test.js` |
| 3 | `guards/leftover-references.test.js` |
| 4 | `guards/update.test.js`, and the fresh-agent check |
