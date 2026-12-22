# A link to the documentation's root address previews like its pages — Implementation Plan

**Goal:** the page the build writes at the site's root carries the newest version's home
page's title, description and link-preview tags, a canonical link to it, and still opens
it at once.

**Backlog item:** `user-docs-root-page-carries-the-link-preview`.

**Built by its author, reviewed fresh.** The work is a few lines in one script, and the
developer decided on 2026-12-22 that the session that plans an item builds it and one
fresh agent reviews it.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

## Why

`scripts/user-docs.mjs` `build` writes `<out>/index.html` as a bare refresh titled
`Documentation`. Chat and search crawlers read that page without following the refresh, so
the bare address, the one people share, previews with no description and no picture.
Checked at `cec206e`: the single `writeFileSync(join(dest, 'index.html'), …)` near the end
of `main`, with none of the tags `metaOf` puts on every built page.

## Decisions

1. The root page copies the `<title>`, the meta description and every `og:` and
   `twitter:` tag from the built `latest/index.html`, rather than working them out again,
   so a title or description a project's `index.md` sets in its front matter is carried
   too. `latest/` is built from the same pages as the version's folder, with its own base,
   so a picture given as a path points under `latest/`.
2. Where `userDocs.description` is unset, the home page carries VitePress's own default
   description, and the root copies it, as criterion 1 asks for the same tags. The build
   already warns that the setting is missing.
3. The canonical link is `<address>latest/`, and without `userDocs.address` the same path
   the refresh opens.
4. FW-124 gains a dated amendment. No new decision.

## Delivers

user-docs-root-page-carries-the-link-preview

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-root-preview -b plan/user-docs-root-page-carries-the-link-preview origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- VitePress is not installed for the guards. The build cases run `main` against a
  stand-in generator, so the tags' shape must also be seen once in a real build.

## Test levels

From `docs/playbooks/test-strategy.md` (a fixed defect takes the lowest level that
catches it):

- `integration`: `build` in a real folder writes the root page from the built home page,
  with and without the address setting. Seen to fail before the fix.
- Once, by the builder: a real VitePress build of this repository's own documentation,
  its `index.html` beside `latest/index.html`.
- `end-to-end`: nothing here changes a take.
- `by hand`: no screen. A reader is sent on at once.

## File Structure

| File | Change |
|---|---|
| `scripts/user-docs.mjs` | the root page |
| `guards/user-docs.test.js` | **adapts** — cases for the root page added |
| `framework/DECISIONS.md` | the amendment to FW-124 |
| `RELEASES.md` | one line under what you can now do |
| `feature-catalog.yaml` | shipped, modules, untested reason |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-22-user-docs-root-page-carries-the-link-preview.md` | handover report, review record |

## Tasks

1. Add the failing cases to `guards/user-docs.test.js`.
2. Write the root page in `scripts/user-docs.mjs`.
3. Amend FW-124 and add the release note.
4. Append `## Handover report`, then one fresh reviewer, then `## Review record`.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard user-docs` | all cases pass | names the failing case |
| the same before task 2 is committed | the new cases fail | they pass |
| the real build | `latest/index.html`'s title and tags also in `index.html` | `<title>Documentation</title>` |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2, 3 | `guards/user-docs.test.js` |
| 4 | `untested`: a decision record entry, read at review |
