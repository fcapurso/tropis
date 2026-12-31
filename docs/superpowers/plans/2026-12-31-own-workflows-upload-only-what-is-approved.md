# An upload in a project's own workflow is approved once — Implementation Plan

**Goal:** a step that uploads files from a workflow of the project's own fails the framework checks
until the project's record approves it with a reason.

**Backlog item:** `own-workflows-upload-only-what-is-approved`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** shipped-deploys-can-use-a-github-environment, shipped-workflows-name-actions-by-exact-commit, this-repositorys-checks-cannot-write

## Why

Checked at `db7d84c`.

- What the pipeline's stages upload is searched first (FW-159), and a project's own workflow can ask
  for the same search with `pipeline.mjs run-own` (FW-164). Nothing notices a workflow that does
  neither: an upload step added there is seen by nobody but whoever reads the diff closely.
- `scripts/workflow-triggers.js` with `guards/workflow-triggers.test.js` is the pattern for a check
  of own workflows against a record. `allowedKeys` in `.tropis/project.json` (`scripts/known-keys.mjs`)
  is the pattern for a list of exact, reasoned exceptions whose missing entry the check prints.
- `scripts/take-version.mjs` runs from a Tropis checkout with no package installed, so it cannot
  import `load-yaml.mjs`, which ends the process there. `/update` runs `npm --prefix .tropis ci` in
  the project before the take (Stage 5), so the project's own `yaml` package is there.
  `scripts/check-version.mjs` takes the release in a scratch copy too, but removes that copy's
  packages just before the take, then runs the checks: without the record they would fail and the
  verdict would be `not now`.
- `guards/installed-files.test.js` already fails on a shipped workflow the project edited.

## Decisions

1. **The record is `allowedUploads` in `.tropis/project.json`**, a list of
   `{ "file", "step", "uploads", "reason" }`. JSON, because the update writes it with no package of
   its own.
2. **An entry approves one step for what it uploads today.** `step` is `<job> / <name>`, the name
   being the step's `name`, else its `id`, else what it runs. `uploads` is the action without its
   version and the inputs that say which files go where, or the command's line. So a new version of
   the action or another retention asks nothing, and another path asks again: a person who approved a
   report did not approve the whole folder.
3. **What counts as an upload is a stated list, not a guess at every way out.** An action whose name
   says `upload`, a list of well-known actions that take files elsewhere, a `github-script` that calls
   an upload, and in `run` the commands `gh release create|upload`, `curl` with a file or a form,
   `wget --post-file`, `aws s3 cp|sync|mv`, `gsutil` and `gcloud storage` copies, `az storage` uploads,
   `scp`, `sftp` and `rsync`. Where a line could be either way, it is asked about. The guide names
   what is not seen: a script the step starts, an action of somebody else's with another name, a
   container image or a package, a cache.
4. **A local action's steps are read too**, from its `action.yml`, when an own workflow uses it.
   Otherwise the step moves there and nobody is asked. Its `file` is that `action.yml`.
5. **The workflows Tropis ships are left out**, by `SHIPPED_PATHS`. A project's own copy of the
   pipeline is its own.
6. **The first record is written once**: by the take that brings the check, and by `/bootstrap`, and
   only where the project has no `allowedUploads`. Each reason says that the step was there before the
   check and that nobody has looked at it. A project with no uploads gets `[]`, so that a later
   `record` cannot approve what was added since. The report lists what was recorded, and `/update`
   asks the developer to look at it.
7. **The take reads the workflows with the project's `yaml` package**, handed to functions that take
   it as an argument. `check-version.mjs` sets the packages aside and says where. Where there is none,
   the take's Next list names the command to run after the install.
8. **An entry that approves nothing any more fails nothing**, and `list` names it. Merging a step away
   must not turn a run red, and that same upload was approved once.
9. **It is a check of the merge.** A workflow that a pull request starts runs before anyone approves
   it. The guide says so.

## Delivers

own-workflows-upload-only-what-is-approved

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-own-uploads -b plan/own-workflows-upload-only-what-is-approved origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- Every secret in a test is made up. Nothing names a project.
- The reason given for the work is the general risk above, nowhere more.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `guards/host-neutral.test.js` lists every shipped file that may contain the word `gh`.
- A guard in `guards/` that is installed is copied by name in `scripts/set-up-project.sh`.
- A new script must behave when started through a link (`linked-start`) and print its usage for an
  unknown option with no packages installed: it loads `yaml` only for a known command.
- `docs/playbooks/test-coverage.yaml` needs a line for each new file; only
  `npm --prefix .tropis test` shows a missing one.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: which steps count, what an entry approves, each message, the command line.
- `integration`: what a take and a version check do to a real project that has uploads.
- `end-to-end`: the candidate try before the release takes it over this repository, which has one
  such upload. Nothing to write.
- `by hand`: none. Nothing has a screen.
- The changed commands get a fresh-agent check.

## File Structure

| File | Change |
|---|---|
| `scripts/workflow-uploads.mjs` | new: finds the steps, compares them with the record, writes the first record |
| `guards/own-workflow-uploads.test.js` | new, installed: the check on a project |
| `guards/workflow-uploads-check.test.js` | new: the cases |
| `scripts/installed-scripts.txt` | the script |
| `scripts/set-up-project.sh` | copies the installed guard |
| `guards/set-up-project.test.js` | **adapts**: the installed guard in the list of files |
| `scripts/take-version.mjs` | writes the first record |
| `scripts/check-version.mjs` | keeps the packages for the take |
| `guards/take-version.test.js` | **adapts**: new cases |
| `guards/check-version.test.js` | **adapts**: a new case |
| `guards/host-neutral.test.js` | **adapts**: the script may name `gh` |
| `scripts/check-conformance.sh` | the planted defect |
| `fixtures/defects/unapproved-upload/.github/workflows/nightly.yml` | new: the defect |
| `commands/update.md` | the developer looks at what was recorded |
| `commands/bootstrap.md` | records the uploads a project already has |
| `templates/README.md` | the check, the setting, its limits |
| `docs/user/guides/maintainer.md` | a sentence on it |
| `docs/user/data-and-security.md` | what is checked in a project's own workflows |
| `docs/user/troubleshooting.md` | the message and what to do |
| `docs/user/reference.md` | the command |
| `docs/playbooks/test-coverage.yaml` | the new files |
| `framework/DECISIONS.md` | a new decision |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2026-12-31-own-workflows-upload-only-what-is-approved.md` | handover report, review record |

## Tasks

1. The script and its cases.
2. The installed guard, setup, the planted defect.
3. The take and the version check, each with a case that fails without the change.
4. The commands, the guide, the user documentation, the decision, the release note.
5. A fresh-agent check of the update's step. Append `## Handover report`; then one fresh reviewer and
   the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard workflow-uploads-check`, and the same for `own-workflow-uploads`, `take-version`, `check-version`, `set-up-project`, `host-neutral`, `linked-start` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed`, with `caught unapproved-upload` | names the failing guard |
| `npm --prefix .tropis test` | passes | names the failing check |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | cases that list steps of each kind, pass an approved one, and fail one with no entry, an entry with no reason, and an approved step whose path changed; the planted defect |
| 2 | a take over a project with an upload, after which the check finds nothing; a version check of the same project whose verdict is not `not now` |
| 3 | a case on the whole message |

Append a handover report to this file when the work is committed.
