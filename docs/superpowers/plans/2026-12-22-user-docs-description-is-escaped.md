# A documentation description holding quotes stays a valid tag — Implementation Plan

**Goal:** every page the documentation build writes holds its whole meta description,
whatever characters it has.

**Backlog item:** `user-docs-description-is-escaped`.

**Built by its author, reviewed fresh.** A few lines in one script.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

## Why

VitePress 1.6.4 writes `<meta name="description" content="${description}">` with no
escaping, in its page template (`dist/node`, the render step), so a `"` ends the
attribute. It escapes the title and every tag from `head`, which is why the Open Graph and
Twitter tags are right. The description is `userDocs.description`, or a page's own
front-matter `description`.

## Decisions

1. `scripts/user-docs.mjs` escapes the tag in the built HTML, after VitePress has written
   each version's folder. Handing VitePress an escaped value instead would show the
   entities on the page after a client-side navigation, where it sets the attribute as
   text, and would miss front-matter descriptions.
2. The tag is found by what VitePress writes right after it, the generator meta tag, so a
   description holding `">` is still read whole.
3. It escapes as VitePress escapes the title: `<`, `>`, `"`, and an `&` that starts no
   entity.
4. A fixed defect with no choice between designs worth recording: no decision entry.

## Delivers

user-docs-description-is-escaped

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-description -b plan/user-docs-description-is-escaped origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- VitePress is not installed for the guards. The build cases run `main` against a
  stand-in generator, so the fix must also be seen once in a real build.

## Test levels

From `docs/playbooks/test-strategy.md` (a fixed defect takes the lowest level that
catches it):

- `integration`: `build` in a real folder, with a quoted description and a stand-in that
  writes the tag as VitePress does, writes the escaped tag on the version pages and the
  root page. Seen to fail before the fix.
- Once, by the builder: a real VitePress build with a quoted description and a quoted
  front-matter description.
- `end-to-end`: nothing here changes a take.
- `by hand`: no screen.

## File Structure

| File | Change |
|---|---|
| `scripts/user-docs.mjs` | escape the meta description in the built pages |
| `guards/user-docs.test.js` | **changes** — stops holding: the root page carries the quoted description unescaped; allowed by: criterion 1; unit cases added |
| `RELEASES.md` | one line under what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-22-user-docs-description-is-escaped.md` | handover report, review record |

## Tasks

1. Add the failing cases to `guards/user-docs.test.js`.
2. Escape the tag in `scripts/user-docs.mjs` and mend the comment that says the root page's
   description may hold a `"`.
3. Add the release note.
4. Append the handover report, then one fresh reviewer, then the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard user-docs` | all cases pass | names the failing case |
| the same before task 2 is committed | the new cases fail | they pass |
| the real build | each `content` holds `&quot;` and no bare `"` | the tag ends at the quote |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2, 3 | `guards/user-docs.test.js` |

## Handover report

Written by the session that wrote the plan and built it. Measured with git 2.43.0 and
node v22.24.0 on Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 3 are done.

### Verification results

- `bash scripts/check-blueprint.sh --guard user-docs`: `Tests: 52 passed, 52 total`.
- With the build's call to the escaping removed, in a throwaway commit, the quoted
  description case fails.
- A real build (VitePress 1.6.4) of this repository's documentation by a copy of the
  source script, with the description `A "quoted" <tool> & more.` and a front-matter
  description on one page: every meta description is written with entities, on
  `index.html`, `latest/`, and the version's folder.
- `node scripts/replay-tests.mjs` on this plan:
  replay `guards/user-docs.test.js`: fails — its main-branch version fails on this branch's code (exit 1)

### Scope

Only files in the File Structure table. Worktree: `../tropis-description`.

### Judgment calls

- The existing case that expected the unescaped tag on the root page now expects the
  escaped one, rather than a second case beside it.

### What the plan got wrong

The guard row was marked **adapts** until that case turned out to expect the defect.

### Outstanding

None.

## Review record

Written by the session that built the plan, from the report of one fresh Claude Code
subagent on Opus (`opus`). Git 2.43.0, node v22.24.0, Linux
x86_64, in a Claude Code cloud session.

Subagent tokens: 113,863.

### Checks re-run

- By the reviewer: `--guard user-docs` 52 passed; `--guard private-material` 30 passed;
  the full self-check passed; the build case fails with the call to the escaping removed;
  the unit case fails with the generator anchor removed; real VitePress 1.6.4 builds with
  quoted, folded, numeric and `head` descriptions; the diff's files are all in the table.

### Found

Public exposure: the reviewer read the whole diff for names, home paths, hostnames,
addresses and session ids: none.

1. The changed File Structure row lacked `stops holding` and `allowed by`, so the plan
   failed the plan check — fixed.
2. No guard covered a page other than the home page, or one in a folder — fixed: the
   stand-in writes a nested page with its own description.
3. A VitePress upgrade that reorders the head would undo the fix with nothing to say so —
   fixed by a comment naming the pinned version. Kept without a warning: the version is
   pinned, and a change to it is a plan of its own.
4. Two comments, and decision 2, said more than is so about `head` and front-matter tags —
   fixed.
5. A typed entity such as `&copy;` stays an entity — kept: VitePress does so for titles.

### Outstanding disposition

Client-side navigation was not tried in a browser; VitePress's client sets the decoded
text, which this change does not touch.

### Learnings routed

No durable change: the lesson about stand-ins hiding how VitePress escapes is in the
plan's Traps.

### Merged because

The fresh review reported, each finding is answered above, its fixes are mechanical
(comments, a plan row, a guard case), and the checks pass.

### Tests changed

- `guards/user-docs.test.js` — **changes**: the root page's quoted-description case now
  expects the escaped tag; unit cases added.
  replay `guards/user-docs.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
