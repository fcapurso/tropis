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

## Handover report

Written by the session that wrote the plan and built it. Measured with git 2.43.0 and
node v22 on Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 3 are done.

### Verification results

- `bash scripts/check-blueprint.sh --guard user-docs`: `Tests: 54 passed, 54 total`.
- The same with the tests committed and the script unchanged: `2 failed, 52 passed`,
  the two new cases.
- A real build (VitePress 1.6.4) of a three-page site by a copy of the source script:
  before the fix, with `TMPDIR` behind a link, `4 dead link(s) found`; after it, with
  `TMPDIR` and `--out` both behind links, exit 0, and the HTML pages, with asset hashes
  normalised, equal to a build with the same folder named without the link. A temporary
  folder at another depth changes Vue's scoped-style ids (`data-v-…`), with or without a
  link.
- A real preview with `TMPDIR` behind a link served its three pages and the compiled
  module of one.

### Scope

Only files in the File Structure table. Worktree: `../tropis-docs-behind-link`.

### Judgment calls

- The new cases run the script in a process of its own: Jest's copy of the environment is
  not the one `os.tmpdir()` reads, so setting `TMPDIR` inside the test changed nothing and
  the first build case passed without the fix.

### What the plan got wrong

Nothing.

### Outstanding

It has not been run on a Mac.

## Review record

Written by the session that built the plan, from the report of one fresh Claude Code
subagent on Opus (`opus`). Git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud
session.

Subagent tokens: 101,095.

### Checks re-run

By the reviewer: `--guard user-docs` 54 passed; `--guard private-material` 30 passed; the
full self-check passed; the plan check passes; with the unresolved path restored in
`build` alone or `preview` alone, only that case fails; real VitePress 1.6.4 build and
preview behind links; no scratch folder left behind; the diff's files are all in the
table.

### Found

Public exposure: the reviewer read the whole diff for private material: none.

1. The new cases failed where the machine's own temporary folder is behind a link, as on
   a Mac: the fixture's root was unresolved, so the script was started through a link —
   fixed with `realpathSync` on the fixture's root; 54 passed with `TMPDIR` behind a link
   and without.
2. `user-docs.mjs`, started by a path through a link, does nothing and exits 0, as it does
   on the main branch — kept: outside this item's criteria, captured as
   `a-script-started-through-a-link-still-runs`.
3. The release note said Mac, where nothing was run on one — fixed: it leads with the
   condition.

### Outstanding disposition

Not run on a Mac: the fault and the fix were both seen on Linux with `TMPDIR` behind a
link, which is the mechanism a Mac's temporary folder uses.

### Learnings routed

No durable change: the two lessons (Jest's environment is not the one `os.tmpdir()` reads;
a test that starts a script must use its real path) are in comments beside the cases.

### Merged because

The fresh review reported, each finding is answered above, its fixes are mechanical, and
the checks pass.

### After the rebase on the several-languages work

The rebase (onto `0c7f36e`) conflicted in the preview block of `main()`, resolved by
keeping the main branch's block with `scratchFolder()` for its folder. The new cases then
copy the script's two language modules too. A second fresh Claude Code subagent on Opus
reviewed the resolution and found no defect: the guard 54 passed with and without
`TMPDIR` behind a link, and a real two-language build and preview worked behind a link.
Subagent tokens: 104,727.

### Tests changed

- `guards/user-docs.test.js` — **adapts**: two cases added for a linked temporary folder;
  no existing case changed.
