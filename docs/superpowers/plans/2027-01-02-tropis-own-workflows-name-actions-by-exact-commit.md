# The workflows only this repository runs name actions by commit — Implementation Plan

**Goal:** every outside action in a workflow only this repository runs is named at an exact commit,
and stays as current as those in the shipped workflows.

**Backlog item:** `tropis-own-workflows-name-actions-by-exact-commit`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

## Why

Checked at `6d8ab98`. `.github/workflows/ci.yml`, whose `release` job can write to the repository
to push a release's tag, and `.github/workflows/try-candidate.yml`, whose `tag` job can too, use
`actions/checkout`, `actions/setup-node` and `actions/upload-artifact` by the tag `v7`. Whoever owns
an action can move that tag to other code. The shipped workflows name the same three actions by
commit (FW-165). `pipeline.yml` uses only a workflow of this repository. The `tropis-*.yml` files are
the installed release's and change only by installing one.

On 2027-01-02 `git ls-remote --tags` gave for each of the three the same commit for `v7` and for the
version the shipped workflows name, so this change runs the same code as before it.

## Decisions

1. **Each of the eight lines takes the shipped workflows' commit and version comment.**
2. **`shipped-actions.mjs` reads this repository's own workflows too**: every YAML file under
   `.github/workflows/` but those `templates/github/` holds a file of the same name for, beside
   `templates/`. So
   `/release` names a newer release of them and `update` writes it, in one form and at one commit
   for each action everywhere. A list of file names was rejected: a new workflow would be missed.
3. **The installed release's files are left out.** They hold the last release's commits, which lag
   `templates/` after an `update` until the next release is installed.
4. **FW-165 is amended**, not followed by a new entry: it says these workflows still use tags.
5. No release note, operator guide or user documentation: a project sees none of this.

## Delivers

tropis-own-workflows-name-actions-by-exact-commit

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-own-pins -b plan/tropis-own-workflows-name-actions-by-exact-commit origin/main` |

## Global Constraints

- Edit nothing under `.claude/` or `.tropis/`, nor a `.github/workflows/tropis-*.yml` file.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `guards/shipped-actions.test.js` runs the script in a scratch folder with no `.github/`.
- `allowedUploads` in `.tropis/project.json` records the upload in `try-candidate.yml`;
  `npm --prefix .tropis test` must still accept it.
- The two workflows start only on the main branch and push tags, so they first run in this form at
  the next release.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the guard on the real workflows; the script on made-up ones, own and installed.
- `end-to-end`: none now. The candidate try is that level, and it runs at the next release.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `.github/workflows/ci.yml` | each outside action by commit |
| `.github/workflows/try-candidate.yml` | each outside action by commit |
| `.github/scripts/shipped-actions.mjs` | reads the repository's own workflows too |
| `guards/shipped-actions.test.js` | **adapts** — gains cases for the own workflows |
| `CONTRIBUTING.md` | the section says which workflows |
| `framework/DECISIONS.md` | FW-165 amended |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2027-01-02-tropis-own-workflows-name-actions-by-exact-commit.md` | handover report, review record |

## Tasks

1. The guard's new cases, seen to fail on the two workflows as they are.
2. The script and the two workflows.
3. `CONTRIBUTING.md` and FW-165.
4. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard shipped-actions`, and the same for `release`, `own-workflow-permissions`, `private-material`, `framework-integrity`, `decision-titles`, `contributing-page` | all cases pass | names the failing case |
| `node .github/scripts/shipped-actions.mjs report` | exit 0, one line for each action | exit 1 or 2 |
| `npm --prefix .tropis test` | all pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | the guard's cases on the real workflows |
| 2 | the guard's case that runs `report` and `update` on an own workflow |

## Handover report

### Task completion

Tasks 1 to 3 are done.

### Verification results

Claude Code 2.1.358, node v22.24.0, git 2.43.0, Linux x86_64, in a Claude Code cloud session, at `35650d0`.

- `--guard shipped-actions` before the script and workflows changed: 3 cases failed, naming the
  two workflows' tags and the script reading only `templates/`.
- After: the guards shipped-actions, release, own-workflow-permissions, private-material,
  framework-integrity, decision-titles, contributing-page and linked-start passed.
- `shipped-actions.mjs report`: the four actions are each at the newest release of their major
  version.
- `npm --prefix .tropis test`: 374 of 374 passed.
- The full self-check runs as the pull request's required check.

### Scope

The table's files. Worktree: `../tropis-own-pins`.

### Judgment calls

- None beyond the plan's decisions.

### What the plan got wrong

Nothing found.

### Outstanding

Neither workflow has run on GitHub in this form: both start only on the main branch and push tags.
The next release runs them.

## Review record

Written by the session that built the plan, from the reports of two fresh Claude Code 2.1.358
subagents on Opus (`opus`, claude-opus-5-6): the first reviewed `2b9fb4e`, the second the fix for
the first's finding 1. Node v22.24.0, git 2.43.0, Linux x86_64, in a Claude Code cloud session.

### Checks re-run

- By the reviewers: the guards shipped-actions, release, own-workflow-permissions,
  private-material, framework-integrity, decision-titles, contributing-page and linked-start, and
  `npm --prefix .tropis test` (374 of 374), all passed. `shipped-actions.mjs report` exited 0.
  The guard failed on a version tag put back, and `git ls-remote` gave the pinned commit for `v7`.
- By this session, after the last fix: shipped-actions, decision-titles and private-material.
  The handover report's results are from before the two fixes. The full self-check is the pull
  request's required check.

### Tests changed

- `guards/shipped-actions.test.js`: **adapts**. It gains cases for the repository's own workflows,
  and the ones it had are unchanged.

### Found

Public exposure: both reviewers read the whole diff for private material: none.

1. A workflow of this repository named `tropis-*.yml` was neither checked nor read. Fixed: only
   the installed copies are left out, known by name in `templates/github/`, with a case. This
   replaces the rule decision 2 of the plan first named.
2. FW-165 was rewritten with no dated note, and its title and topics said only shipped. Fixed.
3. A sentence of `CONTRIBUTING.md` no longer followed. Fixed.
4. An import split for nothing. Fixed.
5. The branch commits had no body. Kept: they are working history, and the squash message is
   written at the merge.
6. A shipped workflow renamed or dropped leaves its installed copy read as this repository's own
   until the release without it is installed. Kept, and stated in the function's comment and
   FW-165: the install record that would tell is not in the export the guard reads, and this
   happens only on a rename or removal.
7. No case ran `report` with an installed copy that lags. Fixed.
8. The handover report predates the fixes. Answered under *Checks re-run*.
9. An action of this repository under `.github/actions/` would not be read. Kept: there is none,
   and the item is about workflows.

### Outstanding disposition

Both workflows first run in this form at the next release. No backlog item, since nothing is left
to build. No manual check: nothing here has a screen.

### Learnings routed

FW-165 is amended and `CONTRIBUTING.md` says which workflows the release's look covers.

### Merged because

Both criteria are held by the guard, and every finding is answered above.
