# The user documentation builds behind a linked temporary folder — Implementation Plan

**Goal:** `build` and `preview` of the user documentation work where the temporary folder
is reached through a link, as on every Mac.

**Backlog item:** `user-docs-build-behind-a-linked-folder`.

**Built by its author, reviewed fresh.** A few lines in one script.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

**Merges after:** user-docs-in-several-languages

## Why

`scripts/user-docs.mjs` makes its scratch folder with `mkdtempSync` under `os.tmpdir()`,
once for `build` and once for `preview`, and names it to VitePress as it stands. VitePress
resolves each page's real path, finds it outside the `srcDir` it was given, and reports
every link between pages as dead. Reproduced on 2026-12-22 on Linux x86_64, node v22,
VitePress 1.6.4: with `TMPDIR` pointing at a link, a three-page site with four links
between its pages fails with `4 dead link(s) found`; without the link it builds.

## Decisions

1. One helper makes the scratch folder and returns its real path (`realpathSync`), used by
   both `build` and `preview`.
2. Nothing else is resolved: the project root comes from the script's own address, which
   Node already resolves.
3. A fixed defect with no choice between designs worth recording: no decision entry.

## Delivers

user-docs-build-behind-a-linked-folder

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-docs-behind-link -b plan/user-docs-build-behind-a-linked-folder origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- VitePress is not installed for the guards. The cases run `main` against a stand-in
  generator, so the fix must also be seen once in a real build and a real preview.

## Test levels

From `docs/playbooks/test-strategy.md` (a fixed defect takes the lowest level that
catches it):

- `integration`: `build` and `preview` with `TMPDIR` behind a link, against a stand-in
  that refuses a `srcDir` that is not its own real path. Seen to fail before the fix.
- Once, by the builder: a real VitePress build compared with one without the link, and a
  real preview, both with `TMPDIR` behind a link.
- `end-to-end`: nothing here changes a take.
- `by hand`: no screen changes.

## File Structure

| File | Change |
|---|---|
| `scripts/user-docs.mjs` | resolve the scratch folder |
| `guards/user-docs.test.js` | **adapts** — cases added for a linked temporary folder |
| `RELEASES.md` | one line under what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-22-user-docs-build-behind-a-linked-folder.md` | handover report, review record |

## Tasks

1. Add the failing cases to `guards/user-docs.test.js`.
2. Resolve the scratch folder in `scripts/user-docs.mjs`.
3. Add the release note.
4. Append the handover report, then one fresh reviewer, then the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard user-docs` | all cases pass | names the failing case |
| the same before task 2 is committed | the new cases fail | they pass |
| the real build behind a link | exit 0, the same pages as without the link | dead links |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2, 3 | `guards/user-docs.test.js` |
