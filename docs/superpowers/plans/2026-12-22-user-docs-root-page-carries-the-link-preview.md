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

## Handover report

Written by the session that wrote the plan and built it. Measured with git 2.43.0 and
node v22.24.0 on Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 3 are done.

### Verification results

- `bash scripts/check-blueprint.sh --guard user-docs`: `Tests: 46 passed, 46 total`.
- The same with `scripts/user-docs.mjs` as it was before the fix, in a throwaway commit:
  `Tests: 2 failed, 44 passed, 46 total`, the two new cases.
- A real build (VitePress 1.6.4) of this repository's documentation, by a copy of the
  source script run from `.tropis/scripts/`: `index.html` holds `<title>Overview |
  Tropis</title>`, the description, `og:type`, `og:site_name`, `og:title`,
  `twitter:card` and `twitter:title`, each as `latest/index.html` has it, and
  `<link rel="canonical" href="/tropis/latest/">`. This repository sets no description,
  picture or address, so the description is VitePress's default and no picture tag is
  written.

### Scope

Only files in the File Structure table. Worktree: `../tropis-root-preview`.

### Judgment calls

- The canonical link without `userDocs.address` is the path the refresh opens.

### What the plan got wrong

Nothing found.

### Outstanding

None.

## Review record

Written by the session that built the plan, from the reports of two fresh Claude Code
subagents on Opus. The first reviewed the whole branch, the second the fix made after it.
Git 2.43.0, node v22.24.0, Linux x86_64, in a Claude Code cloud session.

Subagent tokens: 193714 (102,832 and 90,882).

### Checks re-run

- By the first reviewer: `--guard user-docs` `46 passed`, and `2 failed, 44 passed` with
  the main branch's script; `--guard private-material` `30 passed`;
  `--guard decision-titles` `17 passed`; `npm --prefix .tropis test` 327 passed; seven
  real VitePress 1.6.4 builds; the diff's files are all in the File Structure table.
- By the second reviewer: `--guard user-docs` `48 passed`, and real builds on six inputs.
- By the builder, after the last fix: `--guard user-docs` `49 passed`, and a real build
  with a folded description and a reversed tag, both copied as `latest/` has them.

### Found

Public exposure: the first reviewer read the diff for names, home paths, hostnames and
addresses: nothing.

First review:

1. A description holding a `"` lost its meta description on the root page, since
   VitePress does not escape it — fixed: the whole tag is copied. A description holding
   the text `</head>` still cuts the head short — kept: no real description holds it.
2. A front-matter tag with its attributes in another order was dropped — fixed, with a
   case for each of 1 and 2.
3. A header comment line was left unwrapped — fixed.
4. The builder's real build set no description, picture or address — fixed: built again
   with all three, and the reviewer's own builds had them.

Second review:

5. Taking one line per tag, the fix for 1 and 2, cut a value that holds a newline, as a
   folded front-matter description does — fixed: a tag runs from its line's `<meta` to
   the first `>` that ends a line, with a case. A value with a `>` ending an inner line
   would still be cut — kept: rare. This fix is the reviewer's own suggestion, mechanical,
   checked by the new case and a real build, and got no third review.

### Outstanding disposition

- VitePress writes the meta description unescaped on every page, older than this
  change: filed as `user-docs-description-is-escaped`.

### Learnings routed

A stand-in for a generator hides how the real one escapes and wraps: both findings came
from real builds. It is in the plan's Traps; nothing new is routed.

### Merged because

Two fresh reviews have reported, every finding is answered above, and the checks pass.

### Tests changed

- `guards/user-docs.test.js` — **adapts**: cases added for the root page, no expectation
  moved.
