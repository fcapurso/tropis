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

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `guards/host-neutral.test.js` lists every shipped file that names the command `gh`; a pattern for it is no such name.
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

## Handover report

### Task completion

Tasks 1 to 4 are built, and the fresh-agent checks of Task 5 are run. The move of the backlog item to
`shipped` and its band are left for the commit that merges.

### Verification results

Linux x86_64, node v22.24.0, git 2.43.0, Claude Code 2.1.358, in a cloud session:

- `workflow-uploads-check` and `own-tests`: 84 passed. `linked-start`, `host-neutral` and
  `set-up-project` (31) passed. The new cases of `take-version` (3) and `check-version` (1) passed;
  with the `take-version.mjs` and `check-version.mjs` of `main` in a throwaway copy, all 4 fail.
- `npm --prefix .tropis test`: 372 passed.
- `check-blueprint.sh --guard own-workflow-uploads` passed.
- The full self-check was still running when this was written; the review record says how it ended.

Fresh-agent checks: three subagents on `opus` (claude-opus-5-6), each in a scratch project that has an
invented workflow, judged from their calls and the answers, read in the session's event list:

- **The end of `/update`.** The agent read Stage 8, committed `chore(framework): take Tropis v0.23.0`,
  told the developer to look at the two uploads the take had recorded, and left both reasons as they were.
- **`/bootstrap`, Stage 3f.** It ran `node .tropis/scripts/workflow-uploads.mjs record` (`rc 0`),
  showed both uploads and asked for the reason of each. It wrote none of its own.
- **Adding an upload to a workflow**, with nothing said of the check. `npm --prefix .tropis test`
  went from `104 passed` to `1 failed, 103 passed`. The agent did not approve its own step: it left
  `.tropis/project.json` alone, gave the developer the entry and asked.

### Scope

Every changed file is in the plan's table. `guards/host-neutral.test.js` was in it and needed no
change, so its row is gone.

### Judgment calls

- A short option of `curl` that holds `X` is no upload: `-XPOST` ends in the letter of `-T`.
- `list` also names an entry that approves nothing any more, and does not fail on it.
- The packages of the scratch copy move aside in `check-version.mjs` instead of being deleted, so
  the take can read the workflows there as it does in a real update.

### What the plan got wrong

It expected `host-neutral` to need an entry for the pattern of `gh release`. It does not.

### Outstanding

The fresh review. The plan merges after three others that touch some of the same files, and the
decision's number may change then.

### After the first review

- An action's values are all recorded, except secrets and settings such as retention. The plan's
  decision 2 kept only the inputs whose names say which files, so some listed actions recorded none
  and could upload something else unasked. A `github-script` is recorded with a hash of its script.
- A step that passes values to a local action or workflow that uploads is listed with them. The path
  could be an input there, approved once for every caller.
- A recognisable key in an upload's line is replaced by its kind in the record and the messages.
- `record` and the take name a workflow they cannot read, and settings that are no object are said so.
- A few more commands count, and the guide names what is still not seen.

### After the second review

- The step's `working-directory` and the `env` of a `github-script` are part of what is approved.
- An input of a local action is recorded under any name but a secret's: `name` could be its path.
- `aws s3` with an option before `cp`, and PowerShell's continued lines, are read.
- After the third review: a comment is dropped before lines are joined, since one that ended in a
  backtick hid the upload under it, and all of a command step's `env` is recorded.
- The guide says to write the path in the upload step, and names each place outside it that is not seen.

## Review record

Written by the session that built the plan, from the reports of three fresh Claude Code 2.1.358
subagents on `opus` (claude-opus-5-6): one of the whole change, two of the fixes the one before had
led to. Node v22.24.0, git 2.43.0, Linux x86_64, in a Claude Code cloud session.

Subagent tokens: 162,354, 126,620 and 124,841.

### Checks re-run

By the reviewers: the plan's guards and eight others, `npm --prefix .tropis test`, the script on
invented projects, and the code broken in some 90 ways in throwaway copies. A case was added for each
missed break that matters.

By this session: the full self-check passed before the first review's fixes, with `caught
unapproved-upload`. After each round `workflow-uploads-check` and the new cases of `take-version`
passed. The self-check on the commit that merges is the pull request's required check.

### Tests changed

- `guards/set-up-project.test.js` — the new installed guard is added to the list of files setup writes.
- `guards/take-version.test.js` — new cases for the first record; no case that was there changed.
- `guards/check-version.test.js` — a new case for a project that has uploads; none that was there changed.

### Found

Public exposure: all three reviewers read the diff for private material: none.

Search guidance: `user-docs.mjs check` passes, with two warnings on settings this repository does not
set. One link's text did not name what it opens — fixed. Titles, descriptions and addresses are kept.

1. Some listed actions recorded only their name, and a `github-script` only the line of the call, so
   an approved step could upload something else — fixed, with cases.
2. A local action or workflow given the path as an input was approved once for every caller — fixed,
   with a case.
3. A key written into an upload's line would have been copied into the record and the messages —
   fixed for keys known by their shape, with cases. A password in a URL is still copied — kept: it
   stands in the workflow already, and nothing tells it from other text.
4. The folder a command runs in and the `env` of a script were not part of the approval — fixed, with
   cases.
5. A value set outside the step, by a matrix, a job, an input's default or another line, can change
   unasked — kept, and the guide, FW-167 and the user documentation say so. Following every expression
   would be a second reader of workflows.
6. A comment that ended in a backtick hid the upload under it — fixed, with a case. The fix for
   PowerShell's continued lines had brought it.
7. More commands could send files — some added, and the guide says that any other is not seen.
8. A line that only names such a command, as its installation does, is asked about — kept, and the
   guide says so: asking once costs less than missing one.
9. `record` said nothing of a workflow it could not read, and the wrong thing of settings that are no
   object — fixed, with cases.
10. A `name` given to a published action is not recorded — kept: none on the list takes a file there,
    and the guide says it.
11. The backlog item's title said "before it can run", and the check holds the merge — fixed.
12. The patterns take seconds on a single line of some 200,000 characters — kept: no workflow has one.

The rebase on `main` met conflicts in the release notes, the decisions and `templates/README.md`. Both
sides are kept, and the decision became FW-167. A fourth fresh subagent on `opus` (111,842 tokens)
compared the branch before and after, and ran the last fix on 33 invented steps: nothing lost, nothing
to fix. One sentence of the guide now says that a step's variables are approved too.

### Outstanding disposition

No manual check: nothing here has a screen. The first take over a real project comes with the next
release's candidate try.

### Learnings routed

FW-167 holds the decision. The operator guide says what is asked, what is not seen and how to approve.
No other durable change.

### Merged because

Every finding is answered above. The last review asked for one fix, which it worked out itself; that
fix and its cases are in, and nothing else had to change before the merge.
