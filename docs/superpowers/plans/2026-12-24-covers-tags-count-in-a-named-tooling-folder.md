# Covers tags count in a hidden folder the project names — Implementation Plan

**Goal:** a project that keeps its checks in a folder whose name starts with a dot names
that folder once, and the tags there count wherever tags are counted.

**Backlog item:** `covers-tags-count-in-a-projects-own-tooling-folder`.

**Built by its author, reviewed fresh.** Two scripts, one message and one check.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

**Merges after:** a-better-local-version-is-proposed-to-tropis, one-test-run-can-replace-a-projects-own, one-test-run-deploys-only-for-a-change-to-the-app

## Why

Checked at `6ddd1e9`. Tags are found in two places. `scanTags` in `scripts/coverage.js`
walks the checkout, for the board, the testing page and the installed guard
`catalog-entries`. `tagsAt` in `scripts/criteria-history.mjs` runs `git grep` on a commit,
for the check on shipping, the legacy rule and the trend. Both skip a folder starting with
a dot, `node_modules`, `docs` and `coverage` at the root, and a folder holding its own
`feature-catalog.yaml`. The first does it in code, the second by git pathspecs written to
match.

So a test in `.checks/` that proves a criterion is not read. `criteria-covered.mjs` then
refuses the pull request with "has no covers tag", which looks false to whoever wrote the
tag, and says nothing of where it looked.

Hidden folders are skipped for two reasons that still hold: `.tropis/` holds Tropis's own
guards, whose tags name Tropis's backlog items, and tools leave copies of a project in
hidden folders, such as caches and worktrees.

## Decisions

1. **The setting is `"tagFolders"` in `.tropis/project.json`**, a list of folders as paths
   from the repository root, such as `[".checks", "packages/app/.tooling"]`. A leading
   `./` and a trailing `/` are ignored.
2. **Naming a folder lifts the dot of that folder only.** A folder is read when, after the
   deepest named folder on its path, or after the root when none is, no name starts with a
   dot. So `.checks/lib` is read with `.checks`, `.checks/.cache` is not unless it is named
   too, and naming `.a/b` reads nothing else of `.a`.
3. **Nothing else is lifted.** `.tropis`, `.git` and `node_modules` at any depth, `docs`
   and `coverage` at the root, and another project's folder stay unread though named.
   Naming one fails the project's checks, since the setting would do nothing.
4. **One function decides, `folderCounts` in `coverage.js`**, for both readers. With no
   folder named, `tagsAt` keeps today's pathspecs. With one, it searches hidden folders as
   well and keeps what `folderCounts` accepts, because a git exclusion cannot be undone for
   one folder inside it.
5. **The setting is read from the tree being asked about**: the checkout for `scanTags`,
   the commit for `tagsAt`. **The legacy rule and the trend apply the newest commit's
   setting to the whole history.** The first tag is then the first in any folder that
   counts today, though it is older than the setting. That can turn an item from legacy
   into new work: one shipped after the first tag in the named folder and before the first
   tag elsewhere. It is right, since tests could already name its criteria, and nothing is
   refused for it, since only an item a pull request ships is checked. Reading each
   commit's own setting instead would put a jump in the trend on the day of the setting,
   and would hide the first tag from `git log -G`, which finds a change to a tag and not to
   a setting.
6. **The refusal names each tag it passed over** for that criterion in a hidden folder, as
   `file:line`, with the folder to add to `tagFolders`: the path down to the last name that
   starts with a dot, which is the one that makes it count. For a tag in `.tropis/` it says
   that no setting counts it. A tag under `docs`, `coverage`, `node_modules` or another
   project is not mentioned: no setting counts it, and in `docs` it is prose, since plans
   quote tags.
7. **`git grep` runs with `-z`.** Without it git quotes a path holding a letter outside
   ASCII, so `.checks/é.js` starts with a quotation mark and not with a dot.
8. **The check on the setting goes in `catalog-entries`**, beside the one that refuses a
   tag naming nothing. It reports a value that is not a list of paths, a folder that is not
   there or is a link, and a folder never read. Names are compared exactly as the disk
   spells them, so a wrong capital fails on a Mac as it does on the runner.
9. **The tests rule gets no line.** The refusal and the guide say it where it matters, and
   every session writing a test would otherwise load it.

## Delivers

covers-tags-count-in-a-projects-own-tooling-folder

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-covers-tags -b plan/covers-tags-count-in-a-named-tooling-folder origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- A whole tag in a guard that names an invented item fails this repository's own checks.
  The guards build theirs from parts.
- `guards/criteria-covered.test.js` pins the whole refusal and has a case with a tag in
  `docs/`. Both must pass unedited: they show that nothing changes without a hidden tag.
- The decision number is the next free one at the rebase; another plan may take FW-151.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: which folders count, what the setting's check says, and what `scanTags` finds.
- `integration`: on throwaway repositories, that `tagsAt` agrees with `scanTags`, what
  naming a folder does to the legacy rule, the refusal's text, and that the board and the
  testing page count a tag in a named folder.
- `end-to-end`: nothing here changes a take.
- `by hand`: no screen changes; only the figures on it can.

## File Structure

| File | Change |
|---|---|
| `scripts/coverage.js` | the setting, `folderCounts`, the setting's check; `scanTags` uses them |
| `scripts/criteria-history.mjs` | `tagsAt`, the legacy rule and the trend follow the setting; the tags passed over |
| `scripts/criteria-covered.mjs` | the refusal names the tags passed over |
| `guards/catalog-entries.test.js` | **adapts**: a new case, the setting's check on the project |
| `guards/coverage.test.js` | **adapts**: new cases |
| `guards/criteria-history.test.js` | **adapts**: new cases |
| `guards/criteria-covered.test.js` | **adapts**: new cases |
| `guards/backlog-board.test.js` | **adapts**: a new case |
| `guards/testing-page.test.js` | **adapts**: a new case |
| `fixtures/defects/missing-tag-folder/.tropis/project.json` | new: names a folder that is not there |
| `scripts/check-conformance.sh` | the new defect's line |
| `templates/README.md` | the setting, in the settings paragraph, beside the tag's form and in the files table |
| `docs/user/reference.md` | what the check on shipping says of a tag it passed over |
| `framework/DECISIONS.md` | why hidden folders stay skipped unless named |
| `RELEASES.md` | one entry under what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2026-12-24-covers-tags-count-in-a-named-tooling-folder.md` | handover report, review record |

## Tasks

1. Write the new cases, commit, and see them fail.
2. `coverage.js`, then `criteria-history.mjs`, then `criteria-covered.mjs`.
3. The check on the setting, with its planted defect.
4. The guide, the reference, the decision and the release note.
5. Append the handover report, then one fresh reviewer, then the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard <name>` for `coverage`, `criteria-history`, `criteria-covered`, `catalog-entries`, `backlog-board` and `testing-page` | all cases pass | names the failing case |
| the same with the cases committed and the scripts unchanged | the new cases fail, the old pass | the new ones pass |
| `bash scripts/check-blueprint.sh` | `Self-check passed` | `Self-check FAILED` |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | `coverage`, `criteria-history`, `criteria-covered`, `backlog-board`, `testing-page` guards |
| 2 | `coverage` and `criteria-history` guards |
| 3 | `criteria-covered` guard |
| 4 | `coverage` guard, and the planted defect against `catalog-entries` |
| 5 | the existing cases of the four guards, unedited; a case with no setting |
| 6 | the decision record; no test can judge a reason, so the item says so under `untested` |

The plan ends with a handover report appended to this file and committed.
