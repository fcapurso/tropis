# A project's script gets only the secrets the project lists for it — Implementation Plan

**Goal:** each step that runs a project's script receives the secrets the project's list names
for that script, and no others.

**Backlog item:** `a-stage-gets-only-the-secrets-it-names`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** a-job-leaves-no-test-output-on-the-runner, a-known-key-in-a-pull-request-holds-the-merge

## Why

Checked at `1d85257`.

- Every step of the shipped workflows that runs a project's script has
  `TROPIS_SECRETS: ${{ toJSON(secrets) }}`: `tropis-pipeline.yml`, `tropis-staging.yml`,
  `tropis-one-test.yml` and `tropis-docs.yml` in `templates/github/`. `stageEnv` in
  `scripts/pipeline.mjs` and `publishEnv` in `scripts/user-docs.mjs` turn that object into
  environment variables.
- `installPackages` in `pipeline.mjs` runs `pipeline/install.sh` inside the first step that runs a
  project's script, with that step's environment, so a package's install script sees every secret.
- Three steps also give `GH_TOKEN` for Tropis's own calls to GitHub (`branch create`,
  `branch sweep`, `branch ready`), and the project's scripts inherit it.

## How a project's list reaches the workflow

GitHub fills the `secrets` context on its side, from the expressions a workflow file holds. Three
facts decide the design:

- `toJSON(secrets)` and an index that is not a literal, such as `secrets[inputs.name]`, bring in
  the whole context. This is what the `overprovisioned-secrets` audit of the zizmor linter
  reports, and why it asks for each secret by its literal name. So a name cannot be read from a
  file or an input while the run goes on: it must stand in the workflow file.
- A reusable workflow called with `secrets: inherit` can name a secret it does not declare
  (GitHub, *Reuse workflows*: "you can reference them even if they are not explicitly defined in
  the `on` key"). So the callers a project owns stay as they are.
- A secret of a GitHub environment reaches only a job of the called workflow that names the
  environment, and only by a literal `secrets.<name>` or the whole context (same page). Naming
  secrets in the caller would shut those out, which a later item needs.

So **the shipped workflow files differ per project, in marked lines only, and a command writes
those lines from the project's list.** `installed-files.js` already leaves the inside of a
`project-owned` block out of a file's fingerprint, so a filled block is not a changed file.

## Decisions

1. **The list is `pipeline/secrets.txt`**, plain text, so nothing needs a package to read it. One
   line per name of the table below, `<job>: NAME, NAME`; a line with nothing after the colon
   and a job with no line both give none. `production-only: NAME, NAME` marks names. `#` starts a
   comment. An unknown job, a repeated line or a name that is no variable name is an error that
   names the line. Other marks can join later as lines of their own.
2. **The names are those of the scripts**, so the same script gets the same secrets wherever it
   runs, and `end-to-end.sh`, which runs in three places with different needs, has three:

   | Name | What gets them |
   |---|---|
   | `install` | `pipeline/install.sh`, in every job |
   | `sanity`, `unit`, `integration`, `deploy` | `pipeline/<name>.sh`, in the pipeline and before staging |
   | `end-to-end` | `pipeline/end-to-end.sh` on a pull request, on a push without environments, and before staging |
   | `end-to-end-main` | `pipeline/end-to-end.sh` in the main branch's own environment |
   | `one-test` | `pipeline/end-to-end.sh` and `end-to-end-list.sh` in the one-test run |
   | `branch-create`, `branch-deploy`, `branch-list`, `branch-remove` | that script of `pipeline/branch/`; `deployed.sh` counts as `branch-deploy` |
   | `staging` | both scripts of `pipeline/staging/` |
   | `docs` | `pipeline/docs/publish.sh` |

   The sweep runs `list.sh` and `remove.sh`, and each gets its own.
3. **Each `TROPIS_SECRETS` line sits alone in a `project-owned` block whose begin line names the
   jobs of the list it serves.** With no list it reads `${{ toJSON(secrets) }}`, as today. With one
   it reads a JSON object built from `toJSON(secrets.NAME)` for each name, or `{}`.
   `stage-secrets.mjs write` fills every such block in every workflow, a project's own copies
   included, and gives the same text when run again.
4. **A step that runs scripts under more than one name** (the sweep, the one-test run's `branch
   ready`) receives them all, and `pipeline.mjs` passes each script its own, read from the list.
5. **`github_token` is a name on the list.** With a list, a script not listed for it gets neither
   `github_token` nor the `GH_TOKEN` its step has for Tropis. `actions/checkout` keeps the token
   for git on the runner, as today; the guide says so.
6. **Installing is a step of its own**, `pipeline.mjs install <job>...`, before the first step
   with a script's secrets, with the `install` line's only. It installs nothing when none of the
   jobs' scripts exists. Later steps find the packages ready. A stage run on a developer's
   computer still installs first, and so does an own copy of the workflow without the step, there
   with the `install` names alone once a list exists.
7. **The staging run's four stages stay one matrix**, with a step per stage, since one step
   cannot name four different lists.
8. **No list: one warning per run**, from the `plan` command, and from the commands of the runs
   that have no plan (a sweep not started by a push, staging, one test, the documentation).
9. **A stage script that installs packages itself warns**, naming `pipeline/install.sh`.
10. **The check** (`stage-secrets.mjs check`, and an installed guard) fails when the list has an
    error, when a block does not hold what the list says, when a job that runs a project's script
    takes the whole context, and when a `production-only` name is listed for something a pull
    request can start: `install`, the four stages, `one-test`, and creating, deploying and
    removing. A secret not marked that both a pull request and `deploy`, `staging` or `docs` get
    is reported and passes. The framework stage prints that report as a notice.
11. **`stage-secrets.mjs propose [--secrets <names>]` drafts the first list** from the scripts and
    the project's files they name, and lists what is unclear: a secret no script was seen to use,
    with the files that name it, and names that look like production's. `/update` runs it, asks,
    writes the list and runs `write`, in the update's own commit. The take's `Next:` list names
    the command, because an update runs the update command of the release it leaves.
12. **A new project starts strict**: the pipeline feature writes the list from a template.
13. **The take fills the blocks** of the workflows it installs from the project's list, so an
    update never puts the whole context back.
14. A listed name the repository has no secret for is named in a warning, never as a failure: a
    pull request from a fork gets no secrets.

## Delivers

a-stage-gets-only-the-secrets-it-names

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-stage-secrets -b plan/a-stage-gets-only-the-secrets-it-names origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/`, `.tropis/` or the installed
  `.github/workflows/tropis-*.yml`.
- A project without the list keeps today's behaviour: every script that got a secret still gets it.
- Tests use made-up names and values. No text names a project or tells of an event: the reason is
  the general risk the backlog item states.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- Several guards copy `pipeline.mjs` into a scratch folder with a fixed list of files, so a module
  it imports joins those lists.
- A block's marker lines are part of the fingerprint: `write` changes the inside only.
- `framework-integrity` refuses a framework document that names an absent file in backticks, and
  the list is one no fresh project has.
- What GitHub does with the filled lines cannot be seen from here; actionlint checks their syntax.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: reading the list, filling a block, the check's findings, the draft, and the text of the
  shipped workflows.
- `integration`: what a script of a scratch project really receives from each command, and what a
  take leaves in a project that has a list.
- `end-to-end`: none here. The candidate try covers the release, and the filled workflows run for
  real only on GitHub.
- `by hand`: none. Nothing has a screen.

`commands/update.md` changes what an agent is told, so a fresh-agent check runs before the merge.

## File Structure

| File | Change |
|---|---|
| `scripts/stage-secrets.mjs` | new: the list, the blocks, `write`, `check`, `propose` |
| `scripts/pipeline.mjs` | `install`; each script's own secrets; the warnings; the notice |
| `scripts/user-docs.mjs` | the documentation upload's environment and warning |
| `scripts/take-version.mjs` | fills the blocks; names `propose` under `Next:` |
| `scripts/set-up-project.sh` | the guard and the template; fills the blocks where a list exists |
| `scripts/installed-scripts.txt` | the new script |
| `scripts/check-blueprint.sh` | the new guard, where its list needs it |
| `templates/github/tropis-pipeline.yml` | the blocks and the install steps |
| `templates/github/tropis-staging.yml` | the same, and a step per stage |
| `templates/github/tropis-one-test.yml` | the blocks and the install step |
| `templates/github/tropis-docs.yml` | the block |
| `templates/stage-secrets.txt` | new: the list a new project starts with |
| `templates/optional-features.yaml` | the pipeline feature writes the list |
| `templates/branch-list.sh` | which secrets it gets |
| `templates/README.md` | the operator guide |
| `commands/update.md` | the first list |
| `framework/DECISIONS.md` | a new decision; FW-095 and FW-109 amended |
| `docs/user/data-and-security.md` | what a stage script receives |
| `docs/playbooks/test-coverage.yaml` | the new script and guards, where the file exists |
| `guards/stage-secrets.test.js` | new: the installed check |
| `guards/stage-secrets-check.test.js` | new: the script's own cases |
| `guards/pipeline.test.js` | **changes** — stops holding: packages install in the step that has the scripts' secrets, and the staging stages share one run line; allowed by: criterion 6 and criterion 1 |
| `guards/framework-checks-workflow.test.js` | **adapts** — the install steps |
| `guards/take-version.test.js` | **adapts** — new cases |
| `guards/user-docs.test.js` | **adapts** — new cases |
| `guards/release.test.js` | **adapts** — copies the module |
| `guards/backlog-board.test.js` | **adapts** — copies the module |
| `guards/board-hooks.test.js` | **adapts** — copies the module |
| `guards/coverage.test.js` | **adapts** — copies the module |
| `guards/next-report.test.js` | **adapts** — copies the module |
| `guards/paperwork.test.js` | **adapts** — copies the module |
| `guards/host-neutral.test.js` | **adapts** — the script joins those that name GitHub |
| `guards/framework-integrity.test.js` | **adapts** — the list joins the files a project may lack |
| `RELEASES.md` | what you can now do, and the update's question |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-30-a-stage-gets-only-the-secrets-it-names.md` | handover report, review record |

## Tasks

1. `stage-secrets.mjs`: the list, the blocks, `write` and `check`, with their cases.
2. `pipeline.mjs` and `user-docs.mjs`: `install`, each script's own secrets, the warnings.
3. The four workflows, and the cases that read them. Run actionlint on them filled and unfilled.
4. `propose`, the take, setup, the template and the pipeline feature.
5. `/update`, the operator guide, the user page, the decision, the release notes.
6. The fresh-agent check: an agent with only a scratch project whose stage scripts use made-up
   secrets, one of them unclear, does the update's step for the list. It must write the list, ask
   about the unclear one and leave the check green.
7. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard stage-secrets-check` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard pipeline` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard take-version` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-30-a-stage-gets-only-the-secrets-it-names.md` | `fails` for `guards/pipeline.test.js`, on what its row names | `passes` |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | a case that finds, for each step of the four workflows that runs a project's script, the names its block serves; cases on the list's errors |
| 2 | a case that fills the four workflows from a list and finds the whole context nowhere, an unlisted job with `{}`; a case that runs each command and reads what its script received |
| 3 | cases that run the commands without a list, reading that the script still gets every secret and the run one warning |
| 4 | cases on `propose`; a case that takes a release in a project without a list; the fresh-agent check |
| 5 | cases that list and do not list `github_token`, reading the script's environment; a case where `propose` finds its use |
| 6 | a case on the order and the block of the install step in every job; a case where `install.sh` sees only its own names |
| 7 | a case where a stage that installs passes and warns; the fresh-agent check for the offer |
| 8 | cases on a marked name listed for a pull request's job, and on an unmarked one both get |

Append a handover report to this file when the work is committed.
