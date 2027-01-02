# A public repository does without the check for saved secrets — Implementation Plan

**Goal:** a project whose settings say it is public no longer has the workflow that GitHub
blocks there, and nothing tells it to expect or require that workflow's result.

**Backlog item:** `a-public-repository-has-no-failed-saved-secrets-run`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** tropis-own-workflows-name-actions-by-exact-commit

## Why

Checked at `6d8ab98`.

- `templates/github/tropis-saved-secrets.yml` starts on `pull_request_target`. Since December 2026
  GitHub disables that event in a public repository unless its owner allows it in a policy
  (https://github.blog/changelog/2026-11-02-pull_request_target-blocked-by-default-december-2, read
  through a search result: this session's network refuses the page itself).
- The last five runs of the workflow in this repository, which is public, are
  `startup_failure` with no job, run 53290888476 the newest. So each push to a pull request shows
  a failed run, and the status `saved secrets` is never set.
- Where an owner does allow the event, the script compares nothing in a public repository, since
  the answer would tell anyone which guess at a secret was right (FW-163). So the workflow is
  never of use there.
- `templates/README.md` says of a public repository that "the status passes", and
  `docs/user/data-and-security.md` that the check "compares nothing and says so". Neither is what
  happens. A project that believed them and required the status could merge nothing.
- A project says it is public with `"public": true` in `.tropis/project.json`. `/bootstrap` asks,
  after `scripts/set-up-project.sh` has put the workflow in place. Nothing in
  `scripts/take-version.mjs` reads that key.

## Decisions

1. **Not installed, rather than kept from starting.** The event is the only one that gives a
   workflow the secrets and keeps the pull request from changing it, and GitHub reads `on` before
   any condition of a job. A workflow switched off on GitHub's website is a setting no file shows,
   which an update cannot make.
2. **`.tropis/project.json` decides, not a question to GitHub.** The take runs without a network
   answer today, and the key is what every other part of Tropis reads.
3. **One new command, `saved-secrets.mjs remove`**, deletes the workflow and its entry in
   `.github/workflow-triggers.yaml`, and says to take `saved secrets` out of the required checks.
   `/bootstrap` runs it when the answer is public. A project that goes public later, or wants to do
   without the check, runs the same command.
4. **A take does the same in a public project**, by the same function, before it reads the state
   that `leftover-references.mjs` compares with: the operator guide goes on naming the workflow
   for private repositories, and those lines need no correction. It then leaves the workflow out
   of everything it lists, on this take and the later ones.
5. **An edited workflow stays.** The take never deletes what a project changed. It says under
   *Needs a decision* that the workflow is of no use there, and names the command.
6. **The entry is taken out as text**, as it is put in: the project's comments and its other
   entries stay as they are. The last entry leaves `triggers: []`. A shape that cannot be edited
   safely is left alone, and the report says to take the entry out by hand.
7. **No command to bring it back.** A project that becomes private copies the workflow from the
   Tropis release it holds and runs `record`, which exists; the guide says so. It is rare.
8. The script's own refusal to compare in a public repository stays: an owner can allow the event.
9. This repository's own copy, `.github/workflows/tropis-saved-secrets.yml`, belongs to the
   installed release, so it goes when the next release is installed here. That take is the first
   real run of this change.
10. FW-163 is amended; no new decision record.

## Delivers

a-public-repository-has-no-failed-saved-secrets-run

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-public-saved-secrets -b plan/a-public-repository-has-no-failed-saved-secrets-run origin/main` |

## Global Constraints

- Edit nothing under `.claude/` or `.tropis/`, nor a `.github/workflows/tropis-*.yml` file: they are
  the installed release.
- The workflow's file name, its job and the status `saved secrets` keep their names.
- No message prints a secret or its value.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `withEntry` finds an entry by text, in any quotes and in a flow map. What takes an entry out has
  to agree with it on what an entry is, or a take leaves one behind and the checks fail.
- A record with no list under `triggers` fails the framework checks, so an emptied list is written
  as `[]`.
- A project that deleted the workflow is told at each take `removed by the project, not restored`.
  A public project must not be.
- `settingsToMove` moves an older settings file: read `public` after that move, as `userDocs` is.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: taking an entry out of the record, by text; what the guide, the user pages and
  `/bootstrap` say.
- `integration`: `saved-secrets.mjs remove` in a project that setup made; a take in a public
  project, in one that edited the workflow, and in a private one.
- `end-to-end`: the candidate try of the next release, on this repository, which is public.
- `by hand`: none. Nothing has a screen.

`commands/bootstrap.md` changes what an agent does, so a fresh agent runs that stage in a scratch
project, and the commit body records it.

## File Structure

| File | Change |
|---|---|
| `scripts/saved-secrets.mjs` | `withoutEntry`, `removeCheck` and the command `remove` |
| `scripts/take-version.mjs` | a public project loses the workflow and its entry |
| `templates/github/tropis-saved-secrets.yml` | its comment says a public repository does without it |
| `templates/workflow-triggers.yaml` | the entry says the same |
| `commands/bootstrap.md` | runs `remove` when the repository is or will be public |
| `templates/optional-features.yaml` | the offer of the pipeline copies no entry for a workflow the project lacks |
| `templates/README.md` | the operator guide: public repositories, going public, going private, doing without the check |
| `docs/user/data-and-security.md` | the same for users |
| `docs/user/troubleshooting.md` | the failed run with no job, and the status that never appears |
| `docs/user/reference.md` | who owns the workflow's row |
| `framework/DECISIONS.md` | FW-163 amended |
| `guards/saved-secrets.test.js` | **changes** — stops holding: the script's usage line names four commands; allowed by: criterion 3 |
| `guards/take-version.test.js` | **adapts** — new cases for a public project |
| `RELEASES.md` | what the update does, and what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2027-01-02-a-public-repository-has-no-failed-saved-secrets-run.md` | handover report, review record |

## Tasks

1. The cases for `withoutEntry` and `remove`, seen to fail; then the script.
2. The cases for the take, seen to fail; then `scripts/take-version.mjs`.
3. The command, the guide, the user pages, the comments and FW-163, with the cases that hold them.
4. The fresh-agent check of `/bootstrap`'s stage, in a scratch project.
5. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard saved-secrets`, and the same for `take-version`, `set-up-project`, `linked-start`, `framework-integrity`, `private-material` | all cases pass | names the failing case |
| `node .tropis/scripts/user-docs.mjs check` | no finding | names the page |
| `node .tropis/scripts/replay-tests.mjs` with this plan | the old `guards/saved-secrets.test.js` fails on the usage line alone | it passes, or fails on more |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | the take's cases in `guards/take-version.test.js`: public, public with an edited workflow, private |
| 2 | the case that reads `/bootstrap`, with the one that runs the command in a project setup made; the fresh-agent check |
| 3 | the cases of `remove` and of taking an entry out, in `guards/saved-secrets.test.js` |
| 4 | the case that reads the guide and the user pages |

Append a handover report to this file when the work is committed.

## Handover report

### Task completion

Tasks 1 to 4 are done.

### Verification results

Claude Code 2.1.358, node v22.24.0, git 2.43.0, Linux x86_64, in a Claude Code cloud session.

- `--guard saved-secrets`, `take-version`, `set-up-project`, `linked-start`, `framework-integrity`,
  `private-material`, `decision-titles`, `operator-guide`, `workflow-triggers-check`: each passed.
- `node .tropis/scripts/user-docs.mjs check`: no finding; its two warnings are about settings this
  repository has not set.
- The fresh-agent check of `/bootstrap`'s stage 3b: a subagent on `opus` (claude-opus-5-6) with only
  a scratch project that setup made from this branch, told that the repository is on GitHub and
  public. It wrote `"public": true` and called `node .tropis/scripts/saved-secrets.mjs remove`, which
  answered `saved-secrets: removed .github/workflows/tropis-saved-secrets.yml and its entry in
  .github/workflow-triggers.yaml.` Both are gone from its commit, and the project's checks pass. The
  call and its answer were read from the session's event list.
- The replay and the full self-check are in the review record.

### Scope

Only files in the File Structure table. Worktree: `../tropis-public-saved-secrets`.

### Judgment calls

- The fresh agent said it had chosen not to add the entry back: the same stage then tells it to add
  each entry of the template that the record lacks, and the template holds this one. That step, and
  the same one in the offer of the pipeline, now leave out an entry for a workflow the project does
  not have.
- A record whose list stands on the key's own line is left to a person, with a message.

### What the plan got wrong

`templates/optional-features.yaml` was not in its table; it is now.

### Outstanding

This repository's own copy of the workflow goes when the next release is installed here. Until then
its runs go on failing.
