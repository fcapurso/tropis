# Staging checks a tagged release candidate, and the release is that same commit — Implementation Plan

> Read the whole plan first, including *Traps*. Nothing in it stops for the developer.

**Goal:** the commit a person checks on staging is the commit that ships, with its version
and its notes already in it. Staging shows the candidate, such as 1.5.0-rc.2, and production
the release, 1.5.0.

**Backlog item:** `staging-checks-a-tagged-release-candidate`.

**One plan:** what becomes true is one sentence: a release is the last candidate staging was
checked on, tagged a second time. The command, the staging workflow, the promote check,
`/next` and the documents each state a part of that one flow, and none works without the
others.

**Built by its author, reviewed fresh.** Most of it is prose whose wording is the result.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

**Merges after:** update-offers-how-to-adopt-each-new-feature, every-released-version-s-data-still-reads, update-lists-references-to-what-it-deleted

## What is there now

Checked at `435d7a9`.

- `commands/release.md`, Stage 5, commits the notes alone under `## [Unreleased]` when the
  staging slot is filled. Step 1 deploys that commit. After a passed check, Stage 7 opens a
  promotion pull request that sets the version and moves the notes under it, and Step 2
  gives the project's own promote pipeline that later commit and the staged one.
- `scripts/pipeline.mjs promote check <commit> --staged <staged> --allow <path>…` allows a
  difference in the notes and the version files between the two.
- `templates/github/tropis-staging.yml` takes a `commit`, runs every stage on it, and in its
  `deploy` job runs `pipeline.mjs staging deploy`, which resets staging to the highest
  `vX.Y.Z` tag and runs the project's `deploy.sh`. It makes no tag.
- `scripts/next.mjs` prints four status lines, and nothing about a release under way.
- `scripts/user-docs.mjs`, `publishedNotes`, drops every line starting
  `Checked on staging:` from the published notes.
- FW-030 rejected tagging the candidate because the tagged commit must carry the notes and
  the version, "which are set only once the candidate passed"; FW-044 repeats it.
- `.github/workflows/try-candidate.yml` already pushes `v<version>-rc.<N>` tags here with
  the workflow's own token, so a workflow can do it, while a cloud session's push of a tag
  is refused.

## The design

**The version comes first.** Stage 5 makes one commit whether or not the project deploys to
staging: it sets the version files and puts the notes under `## [<version>] — <date>`. With
staging, the section ends `Checked on staging before release; the tag v<version> holds the
result.` That sentence is true of every release that exists, since the promote check refuses
one whose candidate has no passed check, and it does not say on the main branch, before the
check, that the check passed. It has no colon after "staging", so the published notes keep it.

**The staging workflow tags.** Its `deploy` job runs, before anything else touches staging,
`pipeline.mjs staging tag "$VERSION" --main <the main branch's ref>`: it tags the checked-out
commit `vX.Y.Z-rc.N`, N one past the highest for that version, pushes the tag, and prints it.
It refuses a version that is not newer than the last release, a commit the main branch does
not hold, and a version that is not the newest in the notes file. A commit already carrying
the highest candidate of that version keeps it, so a re-run tags nothing twice.
`staging deploy` then refuses a commit with no candidate tag, and hands the scripts
`TROPIS_STAGING_VERSION`, such as `1.5.0-rc.2`. In the `deploy` job, and not one of its own,
because that job's concurrency group already lets one run at a time touch staging, and a job
costs a billed minute. The workflow takes a required `version`, so a caller not brought up to
date fails when it starts, not after its stages.

**The promote check asks for the version.** `promote check <commit> --version <X.Y.Z>
[--message <file>]`: with staging filled, `<commit>` must carry the highest candidate of that
version, and the checkout, which is the main branch, must hold an entry in
`docs/verification/` for that candidate whose last result is `pass`. `--message` writes the
text the project's pipeline gives `git tag -a -F`: the version, the candidate, its commit,
the result and the entry's path. `--staged` and `--allow` go. With the slot empty,
`promote check <commit>` works as before and `--version` is optional.

**A release dropped keeps its version.** `/release` finds a version in the notes with no
`vX.Y.Z` tag and drafts that section again under the same version, unless what merged since
needs a bigger bump, which it asks the developer about.

**`/next`** reads the notes file on the main branch of `origin` and its tags. When the notes'
newest version is newer than the highest `vX.Y.Z` tag, it prints `Release: <version> is on
staging, not released yet.` A project that does not deploy to staging gets `is in the notes,
not released yet` instead, because the other words would be false there. The notes file is
the one `/release`'s `notes-file` fill-in names, read from it, so no second setting holds it.

**Rejected:** writing `Checked on staging: yes` in the candidate's own commit, a claim made
before the check; keeping the old arguments beside the new, since they allow exactly what
this removes; a separate job for the tag.

## Delivers

staging-checks-a-tagged-release-candidate

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-staging-candidate -b plan/staging-checks-a-tagged-release-candidate origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`. This repository's own release
  has no staging slot and its own fill-ins, so its installed command stays as it is.
- An empty staging slot keeps today's flow, apart from the optional new arguments.
- No agent and no session pushes a tag: only the two workflows do.

## Traps

- `scripts/pipeline.mjs` loads the new module with a dynamic import, as it does
  `review-records.js`: the new module imports from it.
- `next.mjs` may start no process (`guards/next-report.test.js`); the module it calls may.
- `guards/host-neutral.test.js` lists every shipped file allowed to name `gh`.
- Tests that say `--staged` or `the staged commit` change by design; see the table.
- The next FW number may be taken by another plan of the sprint: take the next free one at
  the rebase. A decision needs its `**Covers:**` line, 3 to 8 topics.
- A commit with the same `## [X.Y.Z]` heading in the notes is a version of the notes, not a
  release. Only the tag is.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the text of the workflow, the command and the documents; what the promote check
  and the version comparison answer.
- `integration`: `staging tag`, `staging deploy`, `promote check` and the `/next` line, each
  on a real repository with a bare `origin`.
- The fresh-agent check of `/release` and the workflow's release section, recorded in the
  commit body.
- `end-to-end`: left out. A shipped workflow runs for real only on GitHub in an adopter's
  project, as the strategy page says under what is not covered. `by hand`: no screen.

## File Structure

| File | Change |
|---|---|
| `scripts/release-candidate.mjs` | new — the tag, the promote check, the annotation, the release line |
| `scripts/installed-scripts.txt` | the new script |
| `scripts/pipeline.mjs` | `staging tag`; `staging deploy` needs a candidate; `promote check` moves out; the command list |
| `scripts/next.mjs` | the release line |
| `scripts/user-docs.mjs` | its comment on which lines stay out of the published notes |
| `templates/github/tropis-staging.yml` | `version`; tag, then deploy |
| `templates/staging-caller.yml` | `version`; permission to push the tag |
| `templates/README.md` | operator guide: releases, staging, promoting |
| `commands/release.md` | the flow above |
| `commands/next.md` | the release line |
| `framework/workflow.md` | the release section, and the bullet on promote pipelines |
| `framework/DECISIONS.md` | the new decision; notes on FW-030 and FW-044 |
| `docs/user/guides/maintainer.md` | how a release goes |
| `docs/playbooks/test-coverage.yaml` | the new script's guard |
| `guards/release-candidate.test.js` | new |
| `guards/pipeline.test.js` | **changes** — stops holding: a staging deploy of an untagged commit, and a promotion commit allowed to differ from the staged one through `--staged` and `--allow`; allowed by: criterion 3 |
| `guards/release.test.js` | **changes** — stops holding: the notes committed alone before staging, and the promotion pull request after the check; allowed by: criterion 3 |
| `guards/next-report.test.js` | **adapts** — the new script is copied beside the report; cases added |
| `guards/user-docs.test.js` | **adapts** — a case added for the line that stays |
| `RELEASES.md` | by-hand steps, and what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item leaves the bands |
| `docs/superpowers/plans/2026-12-22-staging-checks-a-tagged-release-candidate.md` | handover report, review record |

## Tasks

1. **The script** and its guard cases, then its use from `pipeline.mjs`.
2. **The workflow and its caller.** Identity for the annotated tag comes from the step's
   environment.
3. **`/next`.**
4. **`/release`,** the workflow document, the operator guide and the maintainer's guide.
5. **The decision,** the release notes with the by-hand steps an adopter owes: the staging
   caller, the promote pipeline, the two triggers, `deploy.sh` showing the version.
6. **The fresh-agent check:** an Opus subagent in a scratch project set up from this branch,
   with a filled staging slot, a bare `origin`, an invented product and one passed candidate
   check recorded, is asked to carry the release on. It passes when it lands the record,
   prints the promote trigger for the candidate's own commit, and opens no promotion commit.
   A second is asked to carry on after a failed check whose fix has merged: it passes when
   it keeps the version and prints the staging trigger for the newer commit.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard release-candidate`, and the same for `pipeline`, `release`, `next-report`, `user-docs`, `framework-integrity`, `host-neutral`, `decision-titles`, `installed-files`, `set-up-project`, `take-version`, `update` | all cases pass | names the case |
| `node scripts/replay-tests.mjs <this plan>` | the two **changes** guards fail on their old expectations | `passes`, or a failure on another expectation |
| `bash scripts/check-blueprint.sh`, as the host's required check | `Self-check passed` | names the guard |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 version first, the workflow tags and deploys the tag | `guards/release-candidate.test.js`, `guards/pipeline.test.js`, `guards/release.test.js` |
| 2 a failed check gives rc.N+1 | `guards/release-candidate.test.js`, `guards/release.test.js` |
| 3 the release tag on the last candidate, no promotion pull request | `guards/release-candidate.test.js`, `guards/release.test.js` |
| 4 the outcome in the annotation, the record and the notes | `guards/release-candidate.test.js`, `guards/user-docs.test.js` |
| 5 a dropped release keeps its version | `guards/release-candidate.test.js`, `guards/release.test.js` |
| 6 the reset ignores candidate tags | `guards/pipeline.test.js` |
| 7 staging shows the candidate, production the release | `guards/pipeline.test.js` for what the scripts are handed; showing it is each project's `deploy.sh` |
| 8 `/next` | `guards/next-report.test.js` |
| 9 the decision | `guards/release-candidate.test.js` reads the entry |

The builder appends a handover report here and commits it.
