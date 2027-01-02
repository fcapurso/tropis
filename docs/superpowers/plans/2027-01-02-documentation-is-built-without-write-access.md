# A release's documentation is built by a job that can only read — Implementation Plan

**Goal:** the packages that build a release's documentation run where nothing can write and no
secret is at hand, and a second job publishes what they built.

**Backlog item:** `documentation-is-built-without-write-access`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

## Why

Checked at `34322be`. `templates/github/tropis-docs.yml` has one job, `docs`. It installs the site
generator's packages (`user-docs.mjs build` runs `npm ci` in `.tropis/docs-site/`), builds the
pages, and runs the project's `pipeline/docs/publish.sh`. So a compromised package runs with the
permissions the calling job grants, which is write access where the pages are pushed to a branch,
and in the job that is given the secrets listed for `docs`. `.github/workflows/ci.yml` here calls it
with `contents: write`.

## Decisions

1. **Two jobs, `build` and `publish`.** `build` states `contents: read`, names no secret, and does
   not leave its token in the checkout. `publish` states no permissions, so it has those of the
   calling job, and its checkout is the one `publish.sh` had before: whole history, tags, token.
2. **The built folder travels as one tar archive in an artifact.** `upload-artifact` given loose
   files leaves out hidden ones unless told, and refuses names with characters such as `:`.
3. **`publish` refuses an archive that holds a link or anything else that is no plain file or
   folder.** The build never leaves one (VitePress copies what a link leads to), and an upload that
   follows links could otherwise publish a file of the job that has the token.
4. **`publish` restores no package cache.** The build can write the cache, and a package
   `publish.sh` installs could then come from it.
5. **The workflow as a whole runs once at a time**, where the one job did. A build decides from the
   tags whether its version is the newest, so an older release's build that publishes after a newer
   release's would put old pages back in `latest/`. For the same reason `user-docs.mjs publish`
   refuses a folder built before a newer major.minor was tagged: a failed upload can be run again
   alone, on the folder built before. An older patch's run put its pages over a newer patch's before
   this plan, and still does: that is left to an item of its own.
6. **A calling job that lists permissions, or whose workflow does, must include `contents: read`.** GitHub refuses a called
   job more than its caller has, and a value there cannot be an expression. A caller with none listed in either place
   has it, as in the operator guide's example, and a private repository's caller needed it already
   for the checkout. What is left is a public repository whose calling job lists other permissions
   only: the release notes and the guide say to add the line. Leaving the build's permissions empty
   was rejected, since a private repository could then not check out.
7. A new decision, FW-168, and a line under FW-109, which it amends.
8. `docs/user/` is unchanged: its page on publishing names the script and points to the guide.

Tried on GitHub, in this repository, 2027-01-02, with a temporary copy of the workflow and a
`publish.sh` that only lists the folder (dropped since):

- The build's token: `Contents: read`. The publishing job's: what the caller granted.
- The listing of names, modes and sizes had the same checksum in both jobs, 130 entries, a hidden
  folder and a name with `:` and `?` among them.
- Two runs started together: the second's build started after the first's publishing ended.
- A caller granting only `id-token: write`: `startup_failure`, no job.
- The job `build` of a finished run, re-run alone: `publish` ran again after it, on the new folder.

## Delivers

documentation-is-built-without-write-access

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-docs-read-only -b plan/documentation-is-built-without-write-access origin/main` |

## Global Constraints

- Edit nothing under `.claude/` or `.tropis/`, nor a `.github/workflows/tropis-*.yml` file.
- Every job keeps its `clean` step last, and every action is named by commit.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- The installed `.github/workflows/tropis-docs.yml` stays one job until a release is installed, so
  the comment in `ci.yml` has to hold before and after.
- No run of the real workflow happens before the next release that is installed here and the one
  after it.

## Test levels

From `docs/playbooks/test-strategy.md`, a change to a shipped workflow:

- `unit`: the workflow's text, and its two steps that pack and unpack run on a made-up folder.
- `end-to-end`: none. GitHub alone runs a workflow; the trial above stands in for it.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `templates/github/tropis-docs.yml` | two jobs |
| `scripts/user-docs.mjs` | `publish` refuses a folder older than the newest release |
| `guards/user-docs.test.js` | **adapts** — new cases for the two jobs and for that refusal |
| `guards/stage-secrets-check.test.js` | **changes** — stops holding: the step given the secrets for docs is in a job named docs; allowed by: criterion 2 |
| `guards/framework-checks-workflow.test.js` | **changes** — stops holding: every setup-node step has the automatic cache on GitHub's machines; allowed by: criterion 2 |
| `guards/clean-job.test.js` | **changes** — stops holding: every upload is evidence or a coverage report; allowed by: criterion 2 |
| `templates/README.md` | the operator guide: which job has which rights |
| `.github/workflows/ci.yml` | its comment on the docs job |
| `framework/DECISIONS.md` | FW-168, and FW-109 amended |
| `RELEASES.md` | the step by hand, and what a project gets |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2027-01-02-documentation-is-built-without-write-access.md` | handover report, review record |

## Tasks

1. The new cases, seen to fail on the workflow as it is.
2. The workflow, and the three guards that held its old shape.
3. The guide, the comment in `ci.yml`, the decision and the release note.
4. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| The new cases against the workflow of `origin/main` | the case that reads the shipped file fails | it passes, so it tests nothing |
| `bash scripts/check-blueprint.sh --guard user-docs`, and the same for `stage-secrets-check`, `framework-checks-workflow`, `clean-job`, `runner-choice`, `shipped-actions`, `own-workflow-permissions`, `decision-titles`, `private-material`, `framework-integrity` | `Guard <name> passed` | names the failing case |
| `node .tropis/scripts/replay-tests.mjs docs/superpowers/plans/2027-01-02-documentation-is-built-without-write-access.md` | each `**changes**` test fails on its old expectation | one passes |
| `bash scripts/check-blueprint.sh`, here or as the pull request's required check | ends in `Self-check passed` | names the failing guard |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2 | the case that reads the shipped workflow's two jobs |
| 3 | a case that runs the pack and unpack steps and compares the folders |
| 4 | the same case for the folder's path and the checkout, and the existing cases of `publish` |
| 5 | a case that plants each fault in the workflow and sees it named |
| 6 | a case that reads the operator guide |

## Handover report

### Task completion

Tasks 1 to 3 are done.

### Verification results

Claude Code 2.1.358, node v22.24.0, git 2.43.0, Linux x86_64, in a Claude Code cloud session.

- The new cases against the workflow of `origin/main`: the one that reads the
  shipped file failed, and so did every other case that reads it. Against the new one all passed.
- The guards user-docs, stage-secrets-check, framework-checks-workflow, clean-job, runner-choice,
  shipped-actions, own-workflow-permissions, decision-titles, private-material,
  framework-integrity, release, host-neutral and optional-features passed.
- The replay, each old test failing on the expectation its row names:
  - replay `guards/stage-secrets-check.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  - replay `guards/framework-checks-workflow.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  - replay `guards/clean-job.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- On GitHub: the runs 53303159536 and 53303159522 (the trial the plan describes), and 53303159512,
  the startup failure. Their workflow was the template as first committed, with `--version 0.23` and
  a step that lists the folder added to the build.
- The full self-check runs as the pull request's required check.

### Scope

The table's files. Worktree: `../tropis-docs-read-only`.

### Judgment calls

- The cases that plant a link use one that stays inside the folder: the container's `tar` unpacks a
  link that leads out as a plain file, where GitHub's keeps the link. The check does not read where
  a link leads.
- The trial ran before the claim, because its results decided the plan.

### What the plan got wrong

Nothing found.

### Outstanding

The shipped workflow itself has not published a release yet. Here it first does at the first release
made after the one that carries it is installed.

## Review record

Written by the session that built the plan, from the reports of three fresh Claude Code 2.1.358
subagents on Opus (`opus`, claude-opus-5-6): the first reviewed the whole change, the second the fix
for the first's finding 1, the third the fix for the second's. Node v22.24.0, git 2.43.0, Linux
x86_64, in a Claude Code cloud session.

### Checks re-run

- By the reviewers: the guards the plan names, all passed; the new cases against the workflow of
  `origin/main`; the replay, where each old test failed; the trial's runs on GitHub, whose tokens,
  order and matching folders they read in the logs. The third broke eleven things one at a time:
  seven failed the expected case, and the others are finding 11.
- By this session, after the last fix and the rebase: user-docs, and the guards the changed files
  belong to. The full self-check is the pull request's required check.

### Tests changed

- `guards/user-docs.test.js`: **adapts**. It gains cases, and the ones it had are unchanged.
- `guards/stage-secrets-check.test.js`: **changes**. The step given the secrets for docs is in the
  job `publish`, and the made-up site names its newest version, which `publish` now reads.
  replay `guards/stage-secrets-check.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/framework-checks-workflow.test.js`: **changes**. The publishing job's setup-node step uses
  no cache.
  replay `guards/framework-checks-workflow.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/clean-job.test.js`: **changes**. One upload is the built documentation.
  replay `guards/clean-job.test.js`: fails — its main-branch version fails on this branch's code (exit 1)

### Found

Public exposure: all three reviewers read the diff for private material: none.

First review:

1. A failed upload re-run alone after a newer release would have put old pages back in `latest/`.
   Fixed: `user-docs.mjs publish` refuses such a folder. Re-running `build` was tried on GitHub.
2. The step by hand missed permissions listed at the top of the calling workflow. Fixed in the
   release note, the guide, the workflow and FW-168.
3. Nothing held that the workflow runs once at a time. Fixed, with a case.
4. The plan said the trial's folder held a file that can be run; the build drops that. Fixed.
5. The guard knew only some ways to install. Fixed: it lists all that the publishing job may run.
6. The artifact's name could meet one of the caller's. Kept: it says Tropis's name, and a second
   upload under it in one run is what re-running `build` needs.

Second review:

7. An older patch of the same version is not refused, and the text said it was. The text is fixed.
   The behaviour is the one from before this plan, and is filed as
   `an-older-patchs-documentation-stays-behind-the-newer-one`.
8. A folder without `latest/` but with an outdated version list was published. Fixed, with cases,
   and so was a `versions.json` that cannot be read, and two sentences.

Third review:

9. A newer version tagged between the two jobs stops the older one's upload. Kept, and stated in
   FW-168: it needs two releases within a minute, and the message says what to re-run.
10. Only the newest version is compared, not the whole list. Kept: comparing it all would refuse
    more in the case of 9, and it takes a first documented release of an older line to matter.
11. Four things no case held. Fixed for three; the fourth changes nothing when broken. This last
    change is to tests and one sentence, and had no review of its own.

### Outstanding disposition

The workflow first publishes in this form at the release after the one that carries it is installed
here. No backlog item, since nothing is left to build. No manual check: nothing here has a screen.

### Learnings routed

FW-168, and the operator guide. `docs/user/` needs no change: its page names the script and points
to the guide.

### Merged because

Each criterion has its case, and every finding is answered above.
