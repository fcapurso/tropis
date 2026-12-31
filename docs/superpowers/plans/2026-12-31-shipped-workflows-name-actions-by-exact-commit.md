# The workflows Tropis ships use each outside action at an exact commit

**Goal:** what runs in a project's pipeline changes only when the project takes a release of Tropis.

**Built by** the session that wrote this plan, then reviewed by one fresh agent.

**Merges after:** this-repositorys-checks-cannot-write

## Why

Checked at `db7d84c`.

- The workflows in `templates/github/` use four actions, all GitHub's own: `actions/checkout@v7`,
  `actions/setup-node@v7`, `actions/upload-artifact@v7`, and `actions/cache@v6` with its part
  `actions/cache/restore@v6`. Only `tropis-saved-secrets.yml` names its one action by commit.
- `v7` is a tag, and whoever owns the action can move it to other code. GitHub moves it at each
  release of the action. So a project's pipeline can change on a day nobody changed anything.
- A full commit hash names one content for good. GitHub's guide to secure use of Actions gives it as
  the only way to use an action as an immutable release.
- The other side of it: a fix in an action no longer arrives by itself. Somebody has to look.

What the tags name today, read with `git ls-remote --tags` on 2026-12-31. Each is also the newest
release of its action:

| Action | Tag | Release | Commit |
|---|---|---|---|
| `actions/checkout` | `v7` | `v7.0.1` | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| `actions/setup-node` | `v7` | `v7.2.0` | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
| `actions/upload-artifact` | `v7` | `v7.0.2` | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| `actions/cache` | `v6` | `v6.1.0` | `55cc8345863c7cc4c66a329aec7e433d2d1c52a9` |

## Decisions

1. **Each `uses:` of an outside action in a shipped workflow reads
   `owner/name@<40 characters> # vX.Y.Z`.** The comment gives the whole version, not `v7`, so it
   names one release and can be compared with the action's own tag. The commits are the ones the tags
   name today, so nothing a project runs changes with this plan.
2. **A guard reads every YAML file under `templates/`.** It fails on an outside action without a full
   commit or without its version, on `docker://`, and on one action at two commits. A path that starts
   with `./` is a file of the project itself and passes.
3. **A script of this repository looks for newer releases:**
   `.github/scripts/shipped-actions.mjs report` compares each pinned commit with the tags of its action, and
   `update` writes the newest release of the same major version into the workflows. A new major version
   is only named: it can need changes in the workflow, so it is work of its own. A version whose tag
   no longer names the pinned commit is reported and never followed, since that is what the pin is for.
4. **It runs before each release**, from the block of this repository's `/release` that runs before
   the pre-flight. A new commit reaches a project only with a release, so that is the moment it
   matters. The update lands as a backlog item of its own, like any change.
5. **Not Dependabot.** It would open pull requests by itself, which the pipeline refuses without a
   backlog item, at moments when nothing is released. Not a check in the release job either: an
   action's release in the middle of ours would then stop it.
6. **A project's own workflows are not changed**, and neither is the example of one in the operator
   guide: nobody would bring a commit written there up to date. The guide does say that a project's own copy of the
   pipeline keeps the commits it was copied with, because that is new.
7. **This repository's own workflows (`ci.yml`, `try-candidate.yml`) are left alone.** The criteria are
   about what Tropis ships.
8. **Tests that hold a shipped step compare the action's name, not its version**, so that bringing a
   commit up to date does not mean editing them. The new guard holds the version.

## Delivers

shipped-workflows-name-actions-by-exact-commit

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-pin-actions -b plan/shipped-workflows-name-actions-by-exact-commit origin/main` |

## Global Constraints

- The installed copies, `.github/workflows/tropis-*.yml` among them, change only by installing a
  release. The one file under `.claude/` this plan edits is this repository's own block in
  `.claude/commands/release.md`.
- No test asks GitHub anything: the script's cases read local git repositories.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `guards/linked-start.test.js` starts every script of `.github/scripts/` with an unknown option and
  no program on its path: the script must print its usage then.
- `.claude/` is not in the export, so the guard `release` checks the block of `/release` only on the
  full copy, which the self-check already runs.
- An annotated tag appears twice in `git ls-remote --tags`; the line that ends in `^{}` names the commit.

## Test levels

From `docs/playbooks/test-strategy.md`, *A change to a shipped workflow* and *A rule or calculation a
script applies by itself*:

- `unit`: the text of the shipped workflows, planted defects, and the script against local
  repositories with tags.
- `integration`, `end-to-end`: none. The workflows run for real only on GitHub; the commits are the
  ones their tags name today.
- `by hand`: none. Nothing has a screen.
- A fresh-agent check of the new step of `/release`, since it changes what an agent is told to do.

## File Structure

| File | Change |
|---|---|
| `templates/github/tropis-docs.yml` | actions by commit |
| `templates/github/tropis-framework-checks.yml` | actions by commit |
| `templates/github/tropis-one-test.yml` | actions by commit |
| `templates/github/tropis-pipeline.yml` | actions by commit |
| `templates/github/tropis-saved-secrets.yml` | the comment gives the whole version |
| `templates/github/tropis-staging.yml` | actions by commit |
| `.github/scripts/shipped-actions.mjs` | new: `report` and `update` |
| `guards/shipped-actions.test.js` | new |
| `guards/framework-checks-workflow.test.js` | **changes** the restore step's action; stops holding: the step uses `actions/cache@v6`; allowed by: criterion 1 |
| `guards/coverage.test.js` | **changes** the upload step's action; stops holding: the step uses `actions/upload-artifact@v7`; allowed by: criterion 1 |
| `guards/pipeline.test.js` | **changes** the two evidence uploads' action; stops holding: the step uses `actions/upload-artifact@v7`; allowed by: criterion 1 |
| `guards/release.test.js` | **adapts** a new case for the step in `/release` |
| `.claude/commands/release.md` | this repository's block before the pre-flight runs the report |
| `CONTRIBUTING.md` | how and when the commits are brought up to date |
| `templates/README.md` | a project's own copy of the pipeline keeps its commits |
| `docs/user/data-and-security.md` | the pipeline's actions are named by commit |
| `framework/DECISIONS.md` | a new decision |
| `RELEASES.md` | the change, and the step for a project whose own test names a version |
| `docs/playbooks/test-coverage.yaml` | the two new files |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2026-12-31-shipped-workflows-name-actions-by-exact-commit.md` | handover report, review record |

## Tasks

1. The script and the guard; see the guard fail on the workflows as they are.
2. Name the actions by commit; loosen the three guards that held a version.
3. The step in `/release`, `CONTRIBUTING.md`, the operator guide, the user documentation, the
   decision, the release note.
4. Run `report` once against GitHub's own repositories.
5. The fresh-agent check: an agent with only a copy of this repository, whose workflows hold an older
   commit of one action, is asked to do what `/release` says comes before the pre-flight for the
   shipped actions.
6. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard shipped-actions`, and the same for `framework-checks-workflow`, `coverage`, `pipeline`, `saved-secrets`, `clean-job`, `linked-start`, `contributing-page`, `decision-titles`, `private-material` | all cases pass | names the failing case; `shipped-actions` on the workflows as they are names each line with a tag |
| `node .github/scripts/shipped-actions.mjs report` | says of each of the four actions that its commit is the newest of its major version, exit 0 | names the action that is behind or whose tag moved, exit 1 |
| `node .tropis/scripts/replay-tests.mjs docs/superpowers/plans/2026-12-31-shipped-workflows-name-actions-by-exact-commit.md` | each of the three old tests fails on the action's version | one passes |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | the guard over the shipped files, with a planted case for a tag, a short hash, a missing version, a branch, `docker://` and two commits of one action |
| 2 | a case that finds the section in `CONTRIBUTING.md` and its command; one that finds the step in `/release` |
| 3 | read by the fresh reviewer: the notes are rewritten at each release, so no test holds their words |

Append a handover report to this file when the work is committed.

## Handover report

**Task completion.** Tasks 1 to 6 are done. Built from this repository's own interfaces; the form
`owner/name@<commit> # vX.Y.Z` is the one GitHub's guide to secure use of Actions describes.

**Verification results** (Linux x86_64, node v22.24.0, git 2.43.0, in a Claude Code cloud session):

- `shipped-actions`, 31 cases, passes. On the workflows as they were it failed, and named each line
  with a tag, such as `templates/github/tropis-docs.yml:47: actions/checkout@v7 is not named by a full
  commit`.
- `node .github/scripts/shipped-actions.mjs report`, against GitHub: exit 0, and for each of
  `actions/checkout v7.0.1`, `actions/setup-node v7.2.0`, `actions/cache v6.1.0` and
  `actions/upload-artifact v7.0.2` the line `the newest release of its major version`.
- The replay of the three tests marked **changes**:
  replay `guards/framework-checks-workflow.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  replay `guards/coverage.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `bash scripts/check-blueprint.sh`: started on `c5bd4dc`, the commit with the work; its result is in the
  review record. The pull request's required check runs it on the commit that merges.
- `npm --prefix .tropis test`: 22 suites, 370 tests passed before this report.

**Fresh-agent check of the step in `/release`.** Claude Code 2.1.358 on Linux x86_64, a subagent on
claude-opus-5-6, with a copy of this repository without a remote, whose workflows held
`actions/setup-node` at v7.1.0. It was asked to do what `/release` says comes before Stage 1, apart from
the rule budgets and the trigger probe, and was told that its work was a probe. Its calls, read from
the session's event list: `node .github/scripts/shipped-actions.mjs report` answered
`actions/setup-node v7.1.0: v7.2.0 is out` and `exit 1`; it read the section of `CONTRIBUTING.md`, then
what changed between the two versions; it made a backlog item and a plan; then
`node .github/scripts/shipped-actions.mjs update` answered with the five files it had updated. It
stopped before Stage 1 and said what was left. That is what the step is for.

**Scope.** Every file of the diff is in the File Structure table. Built in `../tropis-pin-actions`.

**Judgment calls.**

- `report` ends with 0 when only a new major version is out: it is named, and the release goes on.
- On a moved version, `update` writes nothing at all, for the other actions neither.
- The check reads all YAML files under `templates/`, so a new workflow cannot be left out.

**What the plan got wrong.** Nothing in the plan. The probe found that the decision named the script in
backticks, which `framework-integrity` refuses because no project has that file; it is plain text now.

**Outstanding.** This plan merges after `this-repositorys-checks-cannot-write`. The decision's number
may change then.

## Review record

Written by the session that built the plan, from the report of one fresh Claude Code 2.1.358 subagent
on Opus (`opus`, claude-opus-5-6). Node v22.24.0, git 2.43.0, Linux x86_64, in a Claude Code cloud
session. Subagent tokens: 130,864.

### Checks re-run

By the reviewer: `--guard` for shipped-actions (31 passed), framework-checks-workflow (11), coverage (24),
pipeline (497), saved-secrets (55), clean-job (17), linked-start (38), contributing-page (3),
decision-titles (17), private-material (30), framework-integrity (1) and release (123); the release guard
on a full copy, 130 of 130; `shipped-actions.mjs report` against GitHub, exit 0; each pinned commit
compared with `git ls-remote --tags`, equal to its major tag and its whole version; the replay;
`dispatch.mjs --check`; `npm --prefix .tropis test`, 370 passed. In throwaway copies a tag, a second
commit of one action, an update that follows a moved tag, and versions compared as text each turned
the guard red. It did not open the calls of the fresh-agent check.

By this session: `bash scripts/check-blueprint.sh` on `c5bd4dc` ended in `Self-check passed`. On the
commit that merges it is the pull request's required check.

### Tests changed

- `guards/framework-checks-workflow.test.js`, changes: the restore step no longer uses
  `actions/cache@v6` (criterion 1). It failed on that expectation.
  replay `guards/framework-checks-workflow.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/coverage.test.js`, changes: the upload step no longer uses `actions/upload-artifact@v7`
  (criterion 1). It failed on that expectation.
  replay `guards/coverage.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/pipeline.test.js`, changes: the two evidence uploads no longer use
  `actions/upload-artifact@v7` (criterion 1). Its two cases failed on that expectation, and no other did.
  replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/release.test.js`, adapts: its diff, read on its own, adds one case and moves no expectation.

### Found

Public exposure: the reviewer read the whole diff and the commit messages for private material: nothing.

Search guidance: `user-docs.mjs check` passes, with two warnings on settings this repository does not
set. The changed page keeps its title, description and links, and the new paragraph fits its heading:
nothing.

1. The number of the decision is used on two other branches — settled at the rebase: whoever merges
   later takes the next free one.
2. The plan it merges after was still being built — it has shipped since.
3. The fresh-agent check belongs in the commit body — fixed: the squash message carries it.
4. An action left behind on purpose would be reported at every release, with nothing saying that the
   release may go on — fixed in `/release` and `CONTRIBUTING.md`, which also says to put back every line.
5. The notes and the user page promised that each release brings the actions up to date — fixed: they say
   that newer versions are looked for before each one.
6. The user page said that only GitHub's own actions are used, which no check holds — fixed: it no longer
   says so.
7. `/release` ran the report before anything said that the checkout is current — fixed, with a `git pull`.
8. The script alone does not see a `uses` written in braces — kept: the guard refuses that form, and the
   script's header now says so.
9. The operator guide's example names versions and did not say why — fixed.
10. The cases with real git repositories are tagged `unit` — kept: the script only reads tags there, and
    what is proved is its own answer. The `release` guard was missing from the plan's table of checks; it
    ran.

The fixes are to wording, as the reviewer proposed them, and change no code, so they got no review of
their own.

### Outstanding disposition

No manual check: nothing here has a screen. The workflows first run with these commits when this
repository installs the next release, and in the candidate try before it. This repository's own
workflows, `ci.yml` and `try-candidate.yml`, still use version tags: that is an idea in the backlog,
`tropis-own-workflows-name-actions-by-exact-commit`.

### Learnings routed

The decision record holds the reasons, and `CONTRIBUTING.md` the routine. No other durable change.

### Merged because

Every finding is answered above, and none was about what the code does.
