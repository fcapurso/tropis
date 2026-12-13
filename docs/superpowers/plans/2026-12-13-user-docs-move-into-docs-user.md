# Tropis's own users read its documentation in docs/user — Implementation Plan

> **Shape: built by its author, reviewed by a fresh agent.** The deliverable is prose
> whose wording is the result, so the specifying session writes the pages itself and a
> fresh agent with only the repository, on the Large tier's included pick, reviews the
> branch and writes the review record (`.claude/rules/planning.md`, *Do not rehearse the
> work to write its plan*). The guard is code and is written with its tests first.

**Goal:** someone adopting Tropis reads, per version, how to set a project up, start work
and update it, from filled `docs/user/` pages, while README.md stays a short front door
and the operator guide stays the per-project reference, with no paragraph in two places.

**Backlog item:** `user-docs-move-into-docs-user` in `feature-catalog.yaml` (type chore).
The topic map the developer approved on 2026-12-13 is
`docs/superpowers/specs/2026-12-13-user-docs-topic-map.md`; it decides which section
moves where, and this plan follows it.

**One plan:** what becomes true is one sentence — Tropis's user documentation lives in
`docs/user/`, each topic in one place.

**Model tier: Large** for the review; the author builds.

**Merge authority: self-merge** once the fresh review passes and the developer has
recorded a pass of the preview check in `docs/verification-log.md`.

**Merges after:** project-chooses-its-repository-host

**Manual check owed:** the developer reads the site in preview (criterion 7), through
`/manual-check`.

## Delivers

user-docs-move-into-docs-user

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-user-docs -b plan/user-docs-move-into-docs-user origin/main` |

## Global Constraints

- The repository is public: no names, home paths or another project's internals in a page.
- Pages link off the site only to GitHub addresses; a relative link out of `docs/user/`
  is a dead link in the built site and fails the build.
- Nothing leaves `templates/README.md`. Nothing leaves `README.md` that the topic map
  does not move.
- Every claim a page makes about a command or script is checked against its source in
  `commands/` or `scripts/` before it is written.

## Acceptance criteria (as in the backlog item)

1. A topic map in the item's refs names one owner for each topic README.md and the
   operator guide carry today, approved by the developer; nothing is removed that the
   map does not move.
2. docs/user holds an overview and getting started page, an install and update page
   (/update included), a guide each for the developer, the maintainer and the
   contributor, a reference, a troubleshooting page and a data and security page, each
   filled; no skeleton placeholder text is left.
3. The troubleshooting page lists each STOPPED line the merge token, overlap and sprint
   waits print, and each reason main-status gives for a pull request that did not merge,
   with what the reader does.
4. README.md stays a short front door: what Tropis is, how to start, where the
   documentation is.
5. No paragraph lives in two places; the reference links the operator guide; a check
   fails when a page under docs/user repeats a paragraph of README.md or
   templates/README.md.
6. CONTRIBUTING.md, framework/, decision records and plans stay off the site; the
   contributor guide links CONTRIBUTING.md.
7. `node .tropis/scripts/user-docs.mjs build` builds with no dead link, and its release
   notes page shows the released versions. The developer reads the site in preview and
   records a pass.

## Decided by the specifying session

- **The operator guide keeps every paragraph.** It is what an adopter's agent reads for
  the installed version, and about a dozen guards pin its claims. Pages link to its
  sections by name as "your project's `.tropis/README.md`".
- **Links to files off the site go to GitHub** (`https://github.com/fcapurso/tropis/blob/main/...`):
  a relative link out of `docs/user/` is a dead link in the built site.
- **README's Documentation line links `docs/user/`** in the repository; the item
  `tropis-releases-publish-its-user-docs` replaces it with the published address.
- **The guard runs on this repository only**, in the framework's own guards: it reads
  `README.md`, `templates/README.md` and `docs/user/`, which a composed project does not
  have as this repository has them. A paragraph is a block between blank lines, or one
  list item; tables, headings, code and blocks under 12 words are skipped; text is
  compared with whitespace collapsed and Markdown emphasis and backticks removed.

## File Structure

| File | Change |
|---|---|
| `docs/superpowers/specs/2026-12-13-user-docs-topic-map.md` | the approved topic map |
| `docs/user/index.md` | filled: overview, who it is for, how it works, where it stands |
| `docs/user/getting-started.md` | filled |
| `docs/user/install.md` | filled: what it needs, install, update |
| `docs/user/guides/index.md` | filled: the three roles |
| `docs/user/guides/developer.md` | new |
| `docs/user/guides/maintainer.md` | new |
| `docs/user/guides/contributor.md` | new |
| `docs/user/reference.md` | filled |
| `docs/user/troubleshooting.md` | filled |
| `docs/user/data-and-security.md` | filled |
| `README.md` | the moved sections leave; a Documentation line |
| `docs/readme/skeleton.md` | this repository's outline: the sections that stay, and Documentation |
| `guards/readme-usable.test.js` | **changes** `both open-source README outlines list requirements once, under What it needs`, `this repository's outline gives Using it day to day the developer's part, sprint first` and `Using it day to day shows /sprint first and not /dispatch or /feature`: stops holding: this repository's outline and README have What it needs and Using it day to day, which the topic map moves to docs/user; they keep holding for the default outline, and a new test pins that this repository's outline names docs/user; allowed by: criterion 1 and criterion 4 |
| `guards/user-docs-repeats.test.js` | new: the pages the map names, the no-repeat and the placeholder check |
| `scripts/check-blueprint.sh` | the guard joins `FRAMEWORK_GUARDS`, with a removed page and a repeated paragraph planted |
| `RELEASES.md` | a line under `## [Unreleased]` |
| `docs/verification-log.md` | the preview check |
| `docs/superpowers/plans/2026-12-13-user-docs-move-into-docs-user.md` | this plan; the handover report; the review record |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml`, `docs/backlog-board/BOARD.md` | the claim and the move to `shipped` |

## Tasks

1. The guard first: `guards/user-docs-repeats.test.js`, red against today's tree for the
   placeholders. Run with `bash scripts/check-blueprint.sh --guard user-docs-repeats`
   after committing.
2. Fill the pages, following the map, writing anew rather than copying: every moved
   section is rewritten for its page, and the guard proves no paragraph was left behind
   in two places.
3. README, its skeleton and `readme-usable`.
4. `node .tropis/scripts/user-docs.mjs build --out /tmp/user-docs-site` (tags fetched),
   with no dead link, and the release notes page listing the released versions.
5. The full self-check, `bash scripts/check-blueprint.sh`, and `npm --prefix .tropis test`.
6. The preview check through `/manual-check`; the fresh review; the merge.

## Traps

- `bash scripts/check-blueprint.sh` checks committed content only: commit before each run.
- The guard joins `FRAMEWORK_GUARDS`, and each `plant` first runs it on the clean export:
  it must pass there, so the pages are filled before the self-check can pass.
- `project-chooses-its-repository-host` also touches `README.md`: this plan merges after
  it, and the rebase settles README by hand.
- The build needs the repository's tags (`git fetch --tags`) for its version picker.

## Merge criteria

- `bash scripts/check-blueprint.sh` passes; `npm --prefix .tropis test` passes.
- The build in task 4 passes with no dead link.
- The fresh review's record says pass, and the verification log records the preview
  check as `pass`.
- `git diff --stat origin/main...HEAD` lists only the files above.
