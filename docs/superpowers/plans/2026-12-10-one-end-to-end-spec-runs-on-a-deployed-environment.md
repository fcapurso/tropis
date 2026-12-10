# One end-to-end test runs alone on a pull request's environment — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** someone writing or fixing a browser test starts a workflow by hand on a branch,
names one test file and optionally a pattern of test titles, and only that selection of
the end-to-end stage runs on the pull request's environment, which is deployed first only
when it is missing or not on the branch's head.

**Backlog item:** `one-end-to-end-spec-runs-on-a-deployed-environment` in
`feature-catalog.yaml` (type feature). No spec: the backlog item, the comment above it,
and this plan.

**One plan:** what becomes true is one sentence — one end-to-end test can be run alone,
by hand, on a pull request's environment, without a pipeline run.

**Model tier: Medium.** The workflows, the documents and the decision record are given
verbatim; the executor writes one command and one option in `scripts/pipeline.mjs` to a
stated contract, and their guard cases.

**Merge authority: parent review.** The specifying session reviews, opens the pull
request, moves the backlog item to `shipped` and merges. Stop after Task 6. Do not open
a pull request, edit `feature-catalog.yaml` or merge.

**Merges after:** stage-lock-for-shared-resources, plan-job-restores-packages-only-for-the-framework-stage, draft-pull-request-takes-the-token-when-ready, ask-github-reads-large-answers, a-changed-test-says-why

**No fresh-agent check is owed:** the plan changes no rule and no framework document
that instructs an agent (`framework/DECISIONS.md` gains a record, which instructs
nobody; `templates/README.md` is the operator guide). **No manual check is owed:**
nothing has a screen. Starting the workflow on GitHub needs a project with a filled
branch slot and an end-to-end stage, which this repository is not; the guard covers the
workflow's shape and the command's behaviour.

## Why

Today the only way to run the end-to-end stage on the host is a whole pipeline run:
framework checks, sanity, unit, integration, a deploy, and every end-to-end test. A
project set up from Tropis (adopter-053214, raised in its flush of 2026-12-09) paid a full
run per attempt while fixing one browser test, and made its stage stop at the first
failure to save minutes, which then hid every later failure.

### What the run does

1. **It runs only on a branch with an open pull request that is not prose alone.** An
   environment created for a branch without one would never be removed: closing a pull
   request removes its environment (FW-029), and the sweep removes only environments a
   closed pull request names. A pull request of prose alone gets no environment and its
   close removes none (FW-079), so the run refuses it too.
2. **It deploys only when needed.** A new optional slot script,
   `pipeline/branch/deployed.sh`, prints the full commit the environment runs, or nothing
   when there is no environment. Nothing → `create.sh`, then `deploy.sh`. Another commit
   → `deploy.sh`. The checkout's own commit → nothing. Without `deployed.sh` the run
   refuses, naming the file: the pipeline cannot otherwise tell whether the environment
   exists or what it runs, and the criterion forbids an unneeded deploy.
3. **It runs the selection.** `pipeline.mjs run end-to-end --branch <branch> --file
   <path> [--titles <pattern>]` runs `pipeline/end-to-end.sh` exactly as the pipeline's
   `end-to-end-deployed` job does, plus `TROPIS_TEST_FILE` and, when given,
   `TROPIS_TEST_TITLES`. A stage that reads neither runs its whole suite.
4. **Nothing else.** No framework, sanity, unit or integration stage, no gate.

### Concurrency: none

The run has no `concurrency` block. GitHub keeps one pending job per concurrency group
and cancels the older pending one, so a run by hand joining the environment's group
`tropis-env-…` could cancel a pull request's pending deploy. A run by hand may therefore
deploy beside the pipeline's own deploy to the same environment; the stage lock
(backlog item `stage-lock-for-shared-resources`, designed to land first) is what keeps
two end-to-end runs apart. Its design, confirmed with the session building it on
2026-12-10: a helper the project calls inside its own stage script,
`node .tropis/scripts/stage-lock.mjs run <name> -- <command>`, which pushes the branch
`tropis/stage-lock/<name>` on origin and re-runs the failed jobs of runs that gave up. So
this workflow runs the same stage script the pipeline runs and is covered with no step of
its own; a project that locks the stage grants `contents: write` and `actions: write` in
the caller, as it does in `pipeline.yml`. This plan does not depend on that file existing.

### Nothing left behind on the host

The run saves no cache and uploads no artifact: `setup-node` has no `cache` (its post step
would save one), and installed packages are restored with `actions/cache/restore`, which
never saves. The only thing it may create is the pull request's own environment, which
that pull request's close removes as any other. A run that fails leaves the same.

### Two files, as for staging

Tropis ships `templates/github/tropis-one-test.yml` (a `workflow_call` workflow, installed
into `.github/workflows/` at setup and replaced on update) and
`templates/one-test-caller.yml` (copied to `.tropis/templates/`, which the project copies
to `.github/workflows/one-test.yml`), as staging ships `tropis-staging.yml` and
`staging-caller.yml`. GitHub offers a `workflow_dispatch` workflow, in the Actions tab and
to `gh workflow run`, only once its file is on the default branch ("To trigger the
workflow_dispatch event, your workflow must be in the default branch", GitHub Docs,
*Manually running a workflow*); the caller's comment and the operator guide say so.

**Rejected:** joining the environment's concurrency group (the original idea's design; it
cancels a pending pull request deploy); deploying on every run (the criterion forbids it,
and it costs the minutes the item saves); reading what the environment runs from the
pipeline's runs on GitHub (a deploy by hand or by this workflow is not in them); creating
an environment for a branch with no pull request (nothing would remove it).

## What the specifying session verified on 2026-12-10, against `origin/main` at `c42a400`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- `scripts/pipeline.mjs`: `BRANCH_ACTIONS = ['create', 'deploy', 'remove']` (~line 550);
  `branchSlot` is `filled` only with those three; `list.sh` is optional and not part of
  the slot. `branchCommand(root, action, branch, rest)` (~line 1071) dispatches `sweep`,
  refuses another action with `branch: action must be create, deploy, remove or sweep`
  (exit 2), parses `--if-open <number>` for `create`, and runs
  `pipeline/branch/<action>.sh` through `runScript` with `stageEnv()` plus
  `TROPIS_ENVIRONMENT` and `TROPIS_BRANCH`. It asks GitHub with `askGitHub(['api', …])`,
  which returns `{ value }` or `{ error }`. `permanentRefusal(root, branch)` and
  `resolveEnvironment(root, branch, { checkCollision })` are the shared checks.
  `pullRequestProse(root, { base, head })` returns `true`, `false` or `null`.
- `runCommand(root, stage, rest)` (~line 1307) accepts only `--branch <branch>` and only
  for `end-to-end`, with messages `run: unknown argument <arg>`, `run: --branch is for
  end-to-end only`, `run: --branch needs a branch` (exit 2).
- `runScript` calls `installPackages` (once per process) then `bash <script>` with
  inherited stdio.
- `commandList()` (~line 2010) prints the commands for other hosts.
- `templates/github/tropis-staging.yml` and `templates/staging-caller.yml` are the
  pattern; `scripts/set-up-project.sh` line 76 copies `templates/github/*.yml` into the
  project's `.github/workflows/` and line 100 copies `templates/staging-caller.yml` into
  `.tropis/templates/`. `scripts/installed-files.js` `SHIPPED_PATHS` lists the three
  Tropis workflows. `guards/installed-files.test.js` (*shipped pipeline workflows*) and
  `guards/set-up-project.test.js` (the expected file list, ~line 177) list them too.
- `guards/framework-checks-workflow.test.js` checks the npm cache only in the workflows
  it names (`tropis-pipeline.yml`, `tropis-staging.yml`, `tropis-framework-checks.yml`).
- `guards/framework-integrity.test.js` fails on a backticked path under `.github/` that
  does not exist, in `.claude/rules`, `.claude/framework`, `.claude/commands` and
  `AGENTS.md` of the composed project.
- `guards/pipeline.test.js` helpers: `repository()`, `write()`, `commit()`,
  `fillBranchSlot(root, body)`, `runPipeline(root, args, { env })`; the
  `describe('branch create --if-open', …)` block (~line 1927) builds a stub `gh` first on
  `PATH`. The *GitHub workflow* block (~line 3158) parses workflows with `YAML`.
- The last decision record is FW-096; this plan adds FW-097.
- `RELEASES.md` `## [Unreleased]` holds `_Nothing yet._`.

---

## Delivers

one-end-to-end-spec-runs-on-a-deployed-environment

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-one-test-exec -b plan/one-end-to-end-spec-runs-on-a-deployed-environment origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Change an
  existing assertion only where a task says so, and list each one in the handover.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.
- Run `npm --prefix .tropis ci` once in the worktree before any test.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | `run end-to-end --file/--titles`; `branch ready`; `commandList` lines; header comment |
| `templates/github/tropis-one-test.yml` | new: Tropis's one-test workflow |
| `templates/one-test-caller.yml` | new: the project's caller |
| `scripts/set-up-project.sh` | copies `one-test-caller.yml` into `.tropis/templates/` |
| `scripts/installed-files.js` | `SHIPPED_PATHS` gains `.github/workflows/tropis-one-test.yml` |
| `guards/pipeline.test.js` | **changes** the cases of Task 4, and the unknown-action message; stops holding: `branch: action must be create, deploy, remove or sweep`; allowed by: decision FW-100 |
| `guards/installed-files.test.js` | **adapts** the shipped-workflows case lists the new workflow |
| `guards/set-up-project.test.js` | **adapts** the expected files list the new workflow and caller |
| `templates/README.md` | the paragraphs of Task 5 |
| `framework/DECISIONS.md` | FW-100 (written as FW-097; renumbered at rebase, see the review record) |
| `RELEASES.md` | the `## [Unreleased]` entry |
| `feature-catalog.yaml` | the backlog item moves to `building`, then `shipped` (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt with those moves (the specifying session) |
| `docs/superpowers/plans/2026-12-10-one-end-to-end-spec-runs-on-a-deployed-environment.md` | this plan; the handover report |

## Task 1 — the selection: `run end-to-end --file <path> [--titles <pattern>]`

In `runCommand`, accept, besides `--branch <branch>`:

- `--file <path>` — only for `end-to-end`, otherwise exit 2 `run: --file is for end-to-end
  only`. A missing or empty value: exit 2 `run: --file needs a path`. The path is
  relative to the project root: an absolute path, or one with a `..` segment, exits 2
  `run: --file <path> is not a path inside the project`; a path that is not an existing
  regular file under the root exits 2 `run: --file <path> is not a file`.
- `--titles <pattern>` — only for `end-to-end` (`run: --titles is for end-to-end only`),
  only with `--file` (`run: --titles needs --file`), and a missing or empty value exits 2
  `run: --titles needs a pattern`.
- The options may come in any order, each at most once (a repeat is
  `run: unknown argument <arg>`, as any other unknown argument).

The stage's environment: with `--file`, `TROPIS_TEST_FILE` is the path exactly as given;
with `--titles`, `TROPIS_TEST_TITLES` is the pattern exactly as given. **Without either
option, both variables are deleted from the stage's environment**, so a stage never sees a
selection inherited from the caller's shell. `--file` works with and without `--branch`,
so a stage can be tried locally.

Update the function's doc comment to say so.

## Task 2 — `branch ready <branch> [--summary <file>]`

A fourth action of `branchCommand` (keep `BRANCH_ACTIONS` as the three slot scripts; the
error for an unknown action becomes `branch: action must be create, deploy, remove, ready
or sweep` — **change the existing assertion of that message in `guards/pipeline.test.js`
accordingly** and list it in the handover). In this order:

1. Arguments after the branch: only `--summary <file>`; anything else exits 2
   `branch: unknown argument <arg>`. `--if-open` stays `create` only.
2. The slot: a partial slot fails as for the others (exit 1); an empty slot exits 1
   `branch: ready needs pipeline/branch/`.
3. `pipeline/branch/deployed.sh` absent: exit 1 `branch: ready needs
   pipeline/branch/deployed.sh, which prints the commit the environment runs, or nothing
   when it has none`.
4. `permanentRefusal`, then `resolveEnvironment(root, branch, { checkCollision: true })`,
   as `deploy` does.
5. `GITHUB_REPOSITORY` unset: exit 1 `branch: ready needs GITHUB_REPOSITORY`, without
   asking GitHub.
6. Ask GitHub for the branch's open pull request:
   `askGitHub(['api', '-X', 'GET', 'repos/<owner/name>/pulls', '-f', 'state=open', '-f', 'head=<owner>:<branch>'])`,
   `<owner>` being the part of `GITHUB_REPOSITORY` before `/`. An error, or an answer that
   is not an array: exit 1 `branch: could not tell whether <branch> has an open pull
   request: <why>`. An empty array: exit 1 `branch: <branch> has no open pull request, so
   it has no environment to test in. Open one first: an environment made without one
   would never be removed.`
7. The first pull request's `base.sha` and `head.sha` through `pullRequestProse`: when it
   returns `true`, exit 1 `branch: pull request #<number> is prose alone, so it gets no
   environment and its close would remove none`. `false` or `null` go on.
8. `head` is `git rev-parse HEAD` in the root.
9. Run `deployed.sh` with the same environment the slot scripts get (`stageEnv()` plus
   `TROPIS_ENVIRONMENT`, `TROPIS_BRANCH`), after `installPackages`, capturing its stdout
   and passing its stderr through. A non-zero exit: exit 1 `branch: deployed.sh failed`.
   Its stdout trimmed: empty → none; 40 lowercase hex characters → that commit; anything
   else → exit 1 `branch: deployed.sh printed <text>, not a full commit or nothing`.
10. None → run `create.sh`, then `deploy.sh`. Another commit → run `deploy.sh`. The same
    commit → run nothing. A script that fails ends the command with its status, before any
    line is printed.
11. Print one line on stdout, and append the same line to the `--summary` file when given:
    - `branch: <name> had no environment; created it and deployed <head>`
    - `branch: <name> ran <old>; deployed <head>`
    - `branch: <name> already runs <head>; nothing deployed`

Add `ready` to `commandList()` after the `run end-to-end --branch` line:

```
'# By hand, to run one end-to-end test on a pull request\'s environment: deploys only when it is missing or not on this commit, then runs one file.',
'node .tropis/scripts/pipeline.mjs branch ready "$BRANCH" --summary "$SUMMARY"',
'node .tropis/scripts/pipeline.mjs run end-to-end --branch "$BRANCH" --file "$FILE" --titles "$TITLES"',
```

Extend the file's header comment by one sentence: `branch ready` deploys a pull request's
environment only when it is missing or not on the checked-out commit, for a run of one
end-to-end test started by hand.

## Task 3 — the workflows

Create `templates/github/tropis-one-test.yml` with exactly this content:

```yaml
# Tropis's file, replaced on update. Started through the project's one-test.yml.

name: Tropis one end-to-end test

on:
  workflow_call:
    inputs:
      file:
        description: The test file to run, relative to the project root.
        type: string
        required: true
      titles:
        description: A pattern of test titles within the file. Empty runs the whole file.
        type: string
        required: false
        default: ''
      node-version:
        description: Node.js version for the run
        type: string
        default: '22'

# No concurrency group. GitHub keeps one pending job per group and cancels the
# older one, so joining the environment's group could cancel a pull request's
# pending deploy. Where the end-to-end stage takes the stage lock, this run
# takes it too: it runs the same stage script.
# Nothing is left behind on the host: setup-node caches nothing, installed
# packages are restored and never saved, and no artifact is uploaded.
jobs:
  one-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v7
        with:
          node-version: ${{ inputs.node-version }}
      - id: keep
        run: node .tropis/scripts/pipeline.mjs keep >> "$GITHUB_OUTPUT"
      - id: kept
        if: ${{ steps.keep.outputs.key != '' }}
        uses: actions/cache/restore@v6
        with:
          path: ${{ steps.keep.outputs.paths }}
          key: ${{ steps.keep.outputs.key }}
      - if: ${{ steps.kept.outputs.cache-hit == 'true' }}
        run: echo "TROPIS_PACKAGES_READY=true" >> "$GITHUB_ENV"
      - run: node .tropis/scripts/pipeline.mjs branch ready "$BRANCH" --summary "$GITHUB_STEP_SUMMARY"
        env:
          BRANCH: ${{ github.ref_name }}
          GH_TOKEN: ${{ github.token }}
          TROPIS_SECRETS: ${{ toJSON(secrets) }}
      - run: |
          set -euo pipefail
          args=(--branch "$BRANCH" --file "$FILE")
          if [ -n "$TITLES" ]; then
            args+=(--titles "$TITLES")
          fi
          node .tropis/scripts/pipeline.mjs run end-to-end "${args[@]}"
        env:
          BRANCH: ${{ github.ref_name }}
          FILE: ${{ inputs.file }}
          TITLES: ${{ inputs.titles }}
          TROPIS_SECRETS: ${{ toJSON(secrets) }}
```

Create `templates/one-test-caller.yml` with exactly this content:

```yaml
# The project owns this file. It runs one end-to-end test file, and optionally
# only the tests whose titles match a pattern, on the environment of the
# branch it is started on, which must have an open pull request:
#   gh workflow run one-test.yml --ref <branch> -f file=<path> [-f titles=<pattern>]
# or from the Actions tab. GitHub offers a workflow started by hand only once
# its file is on the default branch, so merge this file first.
# It deploys the branch's environment only when it is missing or not on the
# branch's head, and runs no other stage.

name: One end-to-end test
run-name: One end-to-end test ${{ inputs.file }} on ${{ github.ref_name }}

on:
  workflow_dispatch:
    inputs:
      file:
        description: The test file to run, relative to the project root.
        type: string
        required: true
      titles:
        description: A pattern of test titles within the file. Empty runs the whole file.
        type: string
        required: false
        default: ''

jobs:
  one-test:
    # Reads the branch's pull request. A stage or deploy script that needs more
    # adds it here, as in pipeline.yml; an end-to-end stage that takes the stage
    # lock needs contents: write and actions: write.
    permissions:
      contents: read
      pull-requests: read
    uses: ./.github/workflows/tropis-one-test.yml
    secrets: inherit
    with:
      file: ${{ inputs.file }}
      titles: ${{ inputs.titles }}
```

In `scripts/set-up-project.sh`, add `"$BP"/templates/one-test-caller.yml` to the `cp`
that copies `pipeline-caller.yml` and `staging-caller.yml` into `.tropis/templates/`.
`templates/github/*.yml` already reaches `.github/workflows/`.

In `scripts/installed-files.js`, append `'.github/workflows/tropis-one-test.yml'` to
`SHIPPED_PATHS`.

## Task 4 — the guard

Tag each new case with the criteria it covers, as `.claude/rules/tests.md` says
(`// covers unit: one-end-to-end-spec-runs-on-a-deployed-environment#<n>`). Criteria, as
numbered in the backlog item: 1 the template with its inputs; 2 deploys only when
missing or stale, runs no other test; 3 the selection and the lock; 4 no concurrency
group; 5 nothing left behind; 6 the default-branch note.

In `guards/pipeline.test.js`:

**A — `run end-to-end --file`** (a new `describe`, criterion 3). A stage script that writes
`${TROPIS_TEST_FILE-unset}|${TROPIS_TEST_TITLES-unset}` to a file in the root:
- `--file e2e/one.spec.js` (a committed file) → `e2e/one.spec.js|unset`;
- with `--titles 'logs in'` → `e2e/one.spec.js|logs in`;
- no options, with `TROPIS_TEST_FILE` and `TROPIS_TEST_TITLES` set in the caller's env →
  `unset|unset`;
- `--file` with `--branch` on a filled slot: the stage sees `TROPIS_ENVIRONMENT` and the
  file;
- each refusal of Task 1, exit 2 with its message, the stage not run: `--file` on
  `unit`, `--titles` on `unit`, `--titles` without `--file`, empty `--file`, empty
  `--titles`, `/etc/passwd`, `../x.js`, a missing file, a directory, a repeated `--file`.

**B — `branch ready`** (a new `describe`, criterion 2). A filled slot whose `create.sh`
and `deploy.sh` each append their name to a log in the root, a `deployed.sh` that prints
`$STUB_DEPLOYED`, and a stub `gh` first on `PATH` (as in *branch create --if-open*) that
answers `api -X GET repos/acme/app/pulls -f state=open -f head=acme:feature/x` with
`$STUB_PULLS` and anything else with exit 99. `GITHUB_REPOSITORY=acme/app`. The pull
request's `base.sha` is the repository's first commit and `head.sha` its head, where the
head commit adds a code file (not prose):
- deployed prints nothing → log `create`, `deploy`; stdout the *had no environment* line;
- deployed prints another full hash → log `deploy`; the *ran … deployed* line;
- deployed prints `git rev-parse HEAD` → log empty; the *already runs* line;
- `--summary <file>` → the same line appended to that file;
- deployed prints `abc` → exit 1, nothing run; deployed exits 3 → exit 1, nothing run;
- `$STUB_PULLS` `[]` → exit 1 with the *no open pull request* message, nothing run;
- the stub exits 1 → exit 1 *could not tell*, nothing run; `{}` → the same;
- a pull request whose commits touch only prose (`base.sha`/`head.sha` around a commit
  that changes only a file `pipeline/prose.txt` lists) → exit 1 *prose alone*, nothing
  run;
- no `deployed.sh` → exit 1 naming `pipeline/branch/deployed.sh`, `gh` not called;
- empty slot → exit 1 `branch: ready needs pipeline/branch/`;
- no `GITHUB_REPOSITORY` → exit 1, `gh` not called;
- `create.sh` fails → exit with its status, `deploy.sh` not run, no line printed;
- `--other` → exit 2 `branch: unknown argument --other`; `--if-open 7` with `ready` → exit 2
  `branch: --if-open is for create only`.

**C — the workflows** (in the *GitHub workflow* block, criteria 1, 2, 4, 5, 6). Parse both
files with `YAML` and assert:
- `tropis-one-test.yml`: `on.workflow_call.inputs.file.required === true`,
  `titles.required === false`; one job, `one-test`; no `concurrency` key on the workflow
  or the job; no job has `needs`; the checkout has `fetch-depth: 0` and no `ref`; the
  setup-node step has no `cache` key; no step `uses` starts with `actions/cache@` or
  `actions/upload-artifact`, and the restore step uses `actions/cache/restore@`; the
  `run` steps that name `pipeline.mjs` are exactly `keep`, `branch ready …` and the
  `run end-to-end` step — none names `run framework`, `run sanity`, `run unit`,
  `run integration` or `npm --prefix .tropis`; the test step passes `--branch`, `--file`
  and adds `--titles` only when `TITLES` is not empty; both project steps carry
  `TROPIS_SECRETS`.
- `one-test-caller.yml`: `Object.keys(on)` is `['workflow_dispatch']`, `file` required,
  `titles` not; the one job uses `./.github/workflows/tropis-one-test.yml` with
  `secrets: inherit` and passes both inputs; its permissions are exactly
  `{ contents: 'read', 'pull-requests': 'read' }`; the text contains
  `gh workflow run one-test.yml --ref <branch> -f file=<path>` and `only once its file is
  on the default branch`.

In `guards/installed-files.test.js`, *shipped pipeline workflows*: write
`.github/workflows/tropis-one-test.yml` too and expect it in the sorted list. In
`guards/set-up-project.test.js`, add `.tropis/templates/one-test-caller.yml` and
`.github/workflows/tropis-one-test.yml` to the expected files, and assert
`.github/workflows/one-test.yml` does not exist beside the existing `staging.yml` line.

Run one guard with `bash scripts/check-blueprint.sh --guard pipeline` after committing
(see *Traps*).

## Task 5 — the documents

**`templates/README.md`**, in *The pipeline*, directly after the paragraph that starts
`When the branch slot is filled and \`pipeline/end-to-end.sh\` exists`, insert:

```markdown
To run one end-to-end test file on a pull request's environment without a pipeline run,
copy `.tropis/templates/one-test-caller.yml` to `.github/workflows/one-test.yml` and add
`pipeline/branch/deployed.sh`, which prints the full commit the environment runs, or
nothing when it has no environment; it receives what the other branch scripts receive.
GitHub offers a workflow started by hand only once its file is on the default branch, so
merge the caller first. Then run
`gh workflow run one-test.yml --ref <branch> -f file=<path>`, adding
`-f titles=<pattern>` to run only the tests whose titles match, or start it from the
Actions tab. The branch needs an open pull request that is not prose alone, since an
environment made without one would never be removed. The run deploys the environment
only when it is missing or runs another commit, then runs `end-to-end.sh` with
`TROPIS_TEST_FILE`, the file's path from the project root, and, when given,
`TROPIS_TEST_TITLES`, the pattern. Pass them to your test tool, as in
`npx playwright test "$TROPIS_TEST_FILE" --grep "$TROPIS_TEST_TITLES"`; a stage that reads
neither runs its whole suite. Nothing else runs: no other stage and no gate. The run
joins no concurrency group, so it never cancels a pull request's pending deploy; a stage
that takes the stage lock takes it here too, and the caller then grants what the lock
needs, as `pipeline.yml` does. It saves no cache and uploads nothing. Locally,
`node .tropis/scripts/pipeline.mjs run end-to-end --file <path>` runs the same selection.
```

(If `npx playwright test` with an empty `--grep` would match nothing in the reader's
tool, that is the reader's script to handle; do not add more here.)

**`framework/DECISIONS.md`**, append:

```markdown
## FW-097: One end-to-end test runs by hand on a pull request's environment

**Date:** 2026-12-10 · **Status:** Accepted; built by the backlog item
one-end-to-end-spec-runs-on-a-deployed-environment.

**Decision:** Tropis ships `tropis-one-test.yml`, called by the project's
`one-test.yml`, which a person starts on a branch with a test file and an optional
pattern of titles. `pipeline.mjs branch ready` refuses a branch with no open pull request
or one of prose alone, asks the slot's new optional `deployed.sh` which commit the
environment runs, and creates and deploys, deploys, or does nothing. `pipeline.mjs run
end-to-end --file <path> [--titles <pattern>]` then runs the stage script with
`TROPIS_TEST_FILE` and `TROPIS_TEST_TITLES`. The run joins no concurrency group, saves no
cache and uploads nothing.

**Evidence:** adopter-053214 paid a whole pipeline run for each attempt at one browser
test, and made its stage stop at its first failure to save minutes, which hid every later
failure. Raised in its upstream flush of 2026-12-09.

**Rejected:** Joining the environment's concurrency group, because GitHub keeps one
pending job per group and would cancel a pull request's pending deploy; the stage lock
keeps two end-to-end runs apart instead. Deploying on every run, which spends the minutes
the run exists to save. Reading what the environment runs from the pipeline's runs, which
do not see a deploy made by hand. Creating an environment for a branch without a pull
request, which nothing would remove (FW-029).

**Consequences:** A project adds `deployed.sh` and copies the caller before it can use the
run; without `deployed.sh` the run refuses, naming the file. An end-to-end stage that
ignores the two variables runs its whole suite.
```

**`RELEASES.md`**, under `## [Unreleased]`, replace `_Nothing yet._` with:

```markdown
### What you can now do

- **Run one end-to-end test file on a pull request's environment without a pipeline run.** Copy `.tropis/templates/one-test-caller.yml` to `.github/workflows/one-test.yml`, merge it, add `pipeline/branch/deployed.sh`, and have `pipeline/end-to-end.sh` pass `TROPIS_TEST_FILE` and `TROPIS_TEST_TITLES` to your test tool. The run deploys only when the environment is missing or behind the branch, and runs nothing else. The operator guide's pipeline section says how.
```

If `## [Unreleased]` already holds entries when you rebase, add the bullet under its
`### What you can now do` (creating the heading if absent) and keep the others.

## Task 6 — verification, then the handover report

Commit, then run and paste the output of each:

1. `bash scripts/check-blueprint.sh --guard pipeline` — passes. Then, as a throwaway
   commit, change `tropis-one-test.yml` to add `cache: npm` under setup-node's `with`,
   run the same command, see C fail naming the cache, and drop the commit
   (`git reset --hard HEAD~1`). Do the same with a `concurrency:` block on the job.
2. `bash scripts/check-blueprint.sh --guard installed-files` and
   `bash scripts/check-blueprint.sh --guard set-up-project` — pass.
3. `bash scripts/check-blueprint.sh` — the whole self-check passes.
4. `npm --prefix .tropis test` — passes (the installed release's checks on this
   repository).
5. `git diff --stat origin/main...HEAD` — every file is in the File Structure table.

Append `## Handover report` to this plan with its six sections (Task completion,
Verification results with commands, outputs, tool versions and `uname -sm`, Scope with
the worktree path, Judgment calls, What the plan got wrong, Outstanding), commit it, run
checks 1 and 3 again on that commit, and push the branch. Do not open a pull request.

## Traps

- **The self-check reads committed content only.** Commit before every
  `check-blueprint.sh` run, and make each red check a throwaway commit you drop.
- **Do not add `tropis-one-test.yml` to the list in
  `guards/framework-checks-workflow.test.js`.** That guard requires an npm cache in every
  setup-node step; this workflow has none on purpose (*Nothing left behind*), and C checks
  that.
- **Do not name `.github/workflows/…` paths in backticks in `framework/DECISIONS.md`.**
  Write the bare file names, as FW-097 above does; a backticked path under `.github/`
  that does not exist fails `framework-integrity` where the decision record is scanned.
  `templates/README.md` is not scanned and may name them.
- **`actions/cache/restore` is deliberate**, not a typo for `actions/cache`: the latter
  saves on its post step.
- **The workflow has no `ref` on its checkout** on purpose: a dispatch checks out the
  head of the branch it was started on, which `branch ready` compares with what the
  environment runs.
- **Another sprint item may have taken FW-097** by the time you rebase. If so, take the
  next free number and say so in the handover.

## Handover report

### Task completion

Tasks 1 to 6 are done. `scripts/pipeline.mjs` gains `run end-to-end --file/--titles`
(Task 1) and `branch ready` (Task 2, a `readyCommand` function called from
`branchCommand`), the `commandList` lines and the header sentence. The two workflow
files, the `set-up-project.sh` copy, `SHIPPED_PATHS`, the guard cases A, B and C, the
operator-guide paragraph, FW-097 (the number was free) and the `RELEASES.md` entry are in.

### Verification results

Tools: node v22.23.5, git 2.43, Linux x86_64 (a Claude Code cloud container).

1. `bash scripts/check-blueprint.sh --guard pipeline`: 290 passed. With `cache: npm`
   added under setup-node (throwaway commit, dropped): C failed at
   `expect(setup.with.cache).toBeUndefined()`. With a `concurrency` key on the job
   (throwaway, dropped): C failed at `expect(job.concurrency).toBeUndefined()`.
2. `--guard installed-files` and `--guard set-up-project`: both passed.
3. `bash scripts/check-blueprint.sh`: "Self-check passed: every guard caught its defect,
   the clean baseline passed, and the framework repository's own guards passed."
4. `npm --prefix .tropis test`: 14 suites, 256 tests passed.
5. `git diff --stat origin/main...HEAD`: every file is in the File Structure table, plus
   `docs/backlog-board/BOARD.md` (see What the plan got wrong).

### Scope

Worktree `../tropis-one-test-exec`, branch
`plan/one-end-to-end-spec-runs-on-a-deployed-environment`, from `origin/main` at `1c3500f`.
Existing assertion changed: the `branch: action must be create, deploy, remove or sweep`
message in `guards/pipeline.test.js` now reads `... remove, ready or sweep`. Named
source: none; written against this repository's own code.

### Judgment calls

- `--summary` with no file exits 2 `branch: --summary needs a file`, and a repeated
  argument after it `branch: unknown argument <arg>`; the plan was silent.
- `--if-open` given to `ready` gets the plan's `--if-open is for create only` message.
- The caller guard joins the wrapped `# ` comment lines before matching the sentence
  "only once its file is on the default branch".
- Repeated `--branch` is now also `run: unknown argument --branch`.

### What the plan got wrong

`docs/backlog-board/BOARD.md` is not left unchanged: the self-check's coverage count
rebuilds it once the new `covers` tags exist (criteria 1 to 6 move from gap to unit), so
the file changes in this branch although the plan assigns it to the specifying session.
The plan's guard C quotes the sentence "only once its file is on the default branch" as
one line, but the caller wraps it across two comment lines.

### Outstanding

Nothing for the executor. The specifying session reviews, opens the pull request, moves
the backlog item to `shipped` and merges. The plan's `Merges after` items may still be
building; rebase and re-run the merge criteria then.

## Review record

### Checks re-run

- `bash scripts/check-blueprint.sh --guard pipeline` on `be8ff4c`: `Tests: 290 passed, 290 total`,
  `Guard pipeline passed against a clean composed project.` (node v22, git 2.43, Linux x86_64,
  a Claude Code cloud session.)
- Re-broke the work in a throwaway commit, then dropped it: removed
  `delete env.TROPIS_TEST_FILE;` from `runCommand` and made `branch ready` never see the
  environment as already on the head. The same guard: `Tests: 3 failed, 287 passed, 290 total`.
- Read the whole diff against the plan: `branch ready` follows the eleven steps in order,
  the workflows match the plan's text, and the documents carry the plan's paragraphs.

### Found

Public exposure: the diff was read for private material; nothing found (the adopter is
named only by its pseudonym).

`docs/backlog-board/BOARD.md` changed on the executor's branch because the new `covers`
tags move criteria 1 to 6 from gap to unit; that file is in the File Structure table, so it
is in scope. The executor's four judgment calls (an empty `--summary`, an argument after
it, `--if-open` with `ready`, a repeated `--branch`) are consistent with the existing
messages and are kept.

### Outstanding disposition

Nothing outstanding from the handover. The workflow has not been started on GitHub: this
repository has no branch slot or end-to-end stage, so the first real run is an adopter's.
Nothing has a screen, so no manual check is owed.

### Learnings routed

None generalises: the plan's one wrong claim (a phrase quoted on one line that the caller
wraps over two) is the trap `planning.md` already names under *A check states what it
prints*.

### Rebase

Rebased on `origin/main` once the five items it merges after had shipped. Conflicts, all
resolved keeping both sides: `RELEASES.md` (this bullet added under the existing
*What you can now do*), `framework/DECISIONS.md` (FW-097 to FW-099 were taken by the
draft-token, stage-lock and changed-test items, so this record is FW-100),
`guards/pipeline.test.js` (the two workflow cases placed before the stage-jobs case, whose
`covers` line keeps draft-pull-request-takes-the-token-when-ready#2), and the generated
board, rebuilt. The stage lock shipped as a helper the stage script calls
(`stage-lock.mjs run <name> -- <command>`), as this plan assumed, so the one-test run takes
it with no step of its own. The File Structure rows for existing tests gained the marks
FW-099 now asks for.

### Tests changed

- `guards/pipeline.test.js` — **changes**: the expected message for an unknown `branch`
  action, `branch: action must be create, deploy, remove or sweep`, stops holding because
  `ready` is a new action (decision FW-100). The rest of its diff adds cases and moves no
  other expectation; read on its own.
- `guards/installed-files.test.js` — **adapts**: read on its own, it adds the new
  workflow to the shipped list and moves no expectation about the others.
- `guards/set-up-project.test.js` — **adapts**: read on its own, it adds the two new
  files to the expected setup and asserts `one-test.yml` is not created; no expectation
  moves.

### Merged because

Every criterion is covered by a guard case that fails when the behaviour is broken, and
the self-check passed on the branch.
