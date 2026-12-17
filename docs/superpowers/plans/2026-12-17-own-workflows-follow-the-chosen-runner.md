# A project's own workflows follow the chosen runner or say why not — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a project that sets `TROPIS_RUNS_ON` is told that the variable moves only the
workflows Tropis ships, is told which of its own workflow jobs to move and which to
keep on GitHub's runners, and cannot leave one of its own jobs on GitHub's runners
without a comment saying why: while the variable is set, the framework checks fail on
each such job, naming it.

**Backlog item:** `own-workflows-follow-the-chosen-runner` in `feature-catalog.yaml`
(type improvement, four criteria). It extends FW-106 (a repository variable chooses
where the shipped workflows' jobs run) and points at FW-107 (a self-hosted job installs
fresh instead of downloading GitHub's cache), both in `framework/DECISIONS.md`.

**One plan:** what becomes true is one sentence — a project's own workflow jobs either
read `TROPIS_RUNS_ON` or say why they stay on GitHub's runners, and the project is told
so. The guide paragraph, the setup and update steps and the check are three sides of
that one thing.

**Model tier: Medium.** The script's interface, its messages, the comment convention
and every file's change are decided below; the code and tests are written against the
repository's own names.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped` and merges. Stop after Task 5: no pull
request, no review record, no edit of `feature-catalog.yaml`,
`docs/backlog-board/bands.yaml` or `docs/backlog-board/BOARD.md` by hand, no merge.

**Merges after:** user-docs-take-a-project-stylesheet, published-notes-drop-the-maintainer-intro, user-docs-list-install-before-getting-started, user-docs-have-a-description-and-link-preview, plans-never-wait-for-each-other

**Manual check owed:** none. Nothing here has a screen; the behaviour is a script's
findings and a guard's result, covered by tests on invented workflows.

**What the specifying session verified on 2026-12-17, against `origin/main` at `080e32c`
(git 2.43.0, node v22, yaml 2.9.1, Linux x86_64, in a Claude Code cloud session):**

- `scripts/workflow-triggers.js` is the model to follow: a shared module installed at
  `.tropis/scripts/`, read by an installed guard `guards/workflow-triggers.test.js`
  (`FRAMEWORK_ROOT ?? resolve(here, '../..')`), and tested case by case by the
  uninstalled `guards/workflow-triggers-check.test.js`. It reads every file in
  `.github/workflows/` matching `/\.ya?ml$/`, sorted, and imports YAML from
  `./load-yaml.mjs`.
- `yaml` 2.9.1's `parseDocument` does **not** attach a comment to the `runs-on` pair
  predictably: a comment line directly above `runs-on:` as the job's first key lands on
  the job map's `commentBefore`, a same-line comment on the value's `comment`, and one
  above `runs-on:` after another key on neither the key nor the job. So the comment is
  found in the job's **text**, not in the parsed comments: see decision 3.
- In the four shipped workflows, every job that starts a runner already has the
  `runs-on` expression `guards/runner-choice.test.js` pins, containing
  `vars.TROPIS_RUNS_ON`. The callers `templates/pipeline-caller.yml`,
  `templates/staging-caller.yml` and `templates/one-test-caller.yml` have only `uses:`
  jobs. So a check over every workflow in `.github/workflows/` passes the shipped ones
  with no list of shipped file names.
- `pipeline.mjs run framework` runs `npm --prefix .tropis test` with
  `stageEnv()`, a copy of `process.env` (only `TROPIS_SECRETS` is unpacked), so an
  `env:` on the framework step reaches every installed guard.
- A workflow cannot read a repository variable before the job starts except through
  `vars`, and a guard run on a developer's computer cannot read it at all. So the check
  runs only where the framework step passes it in: in CI. Locally, and in the
  self-check, the variable is unset and the guard passes.
- `scripts/check-conformance.sh` runs every case with the same environment, so a case
  cannot set `TROPIS_RUNS_ON` for one guard alone: this guard gets no conformance
  case, and `guards/workflow-runners-check.test.js` proves it can fail instead
  (decision 6).
- `scripts/take-version.mjs` builds its *Added* list by comparing a fresh
  `scripts/set-up-project.sh` run with the project, so a new line in
  `scripts/installed-scripts.txt` shows as `.tropis/scripts/workflow-runners.mjs` in
  *Added* on the update that brings it, as `.tropis/templates/test-strategy.md` did for
  `commands/update.md` step 11.
- `guards/host-neutral.test.js` already lists `commands/bootstrap.md`,
  `commands/update.md` and `templates/README.md` as allowed to name `gh`. The new
  script names no `gh`.

**Decided by the specifying session:**

1. **Where the check runs.** In the framework checks, as an installed guard, only while
   the variable is set: both framework steps (the `framework` step of the `plan` job in
   `templates/github/tropis-pipeline.yml`, and the `checks` job's
   `node .tropis/scripts/pipeline.mjs run framework` step in
   `templates/github/tropis-framework-checks.yml`) get
   `TROPIS_RUNS_ON: ${{ github.event.repository.visibility != 'public' && vars.TROPIS_RUNS_ON || '' }}`
   in an `env:` map, so a public repository, where the variable is ignored, is not
   checked either. The guard fails while that value, trimmed, is not empty. A failing
   guard, not a warning: the backlog item's evidence is four jobs nobody noticed for a
   week, and a warning is what nobody notices.
2. **What "reads the variable" means.** The job's `runs-on`, as parsed and then
   `JSON.stringify`-ed, contains `vars.TROPIS_RUNS_ON`. The check does not demand the
   shipped expression or FW-107's setup-node conditions; the guide asks for both.
3. **The comment.** A line comment whose text, after `#` and any spaces, begins
   `Stays on GitHub's runners:` followed by at least one non-space character (the
   reason), anywhere in the job's text from its key up to the end of the line where
   its `runs-on` value ends. That covers the line above `runs-on:`, the same line, and
   a line between the job's key and `runs-on:`; a comment in the previous job, or after
   the `runs-on` line, does not count. Find the span with `YAML.parseDocument`: the job
   pair's `key.range[0]` to the `runs-on` pair's `value.range[2]`, extended to the next
   `\n` (or the end of the text). Match each line of the span with
   `/#\s*Stays on GitHub's runners:\s*(\S.*)$/`.
4. **Which jobs.** Every job of every workflow in `.github/workflows/` with a
   `runs-on` key. A job with `uses:` and no `runs-on` starts no runner and is skipped;
   so is a job with neither (GitHub refuses it anyway).
5. **The script: `scripts/workflow-runners.mjs`**, installed, with exports and a
   command line:
   - `export const MARK = "Stays on GitHub's runners:";`
   - `export function workflowJobs(workflows)`: `workflows` is
     `{ file, text }[]` as in `workflow-triggers.js`. Returns, in file order then job
     order, `{ file, job, runsOn, triggers, reads, stays }` for each job of decision 4,
     where `runsOn` is the value as a string (a string as is, anything else
     `JSON.stringify`-ed), `triggers` every event name under `on:` (manual ones
     included, in the order written; use `automaticEvents` from
     `./workflow-triggers.js` for the shape and add `workflow_dispatch` and
     `workflow_call` back when present, or read the names directly the same way),
     `reads` decision 2, and `stays` the reason from decision 3 or `null`. A file that
     does not parse yields `{ file, failed: true }` once, in its place.
   - `export function runnerFindings(workflows)`: one finding per failed file, then one
     per job with `reads` false and `stays` null, in that order:
     - `.github/workflows/<file>: not valid YAML, so its jobs' runners were not read`
     - `.github/workflows/<file>, job <job>: runs on <runsOn>, which TROPIS_RUNS_ON does not move. If it is started by hand while someone works, make its runs-on read the variable as Tropis's own workflows do; if it runs unattended or does something irreversible, keep it and write "# Stays on GitHub's runners: <why>" above its runs-on.`
   - `export function projectWorkflows(root)`: the `{ file, text }[]` of
     `<root>/.github/workflows/`, as `projectFindings` in `workflow-triggers.js` reads
     them (empty when the folder is absent).
   - `export function projectRunnerFindings(root, env = process.env)`: `[]` when
     `(env.TROPIS_RUNS_ON ?? '').trim()` is empty; otherwise
     `runnerFindings(projectWorkflows(root))`.
   - Command line, `node .tropis/scripts/workflow-runners.mjs` from the project root
     (root = `process.cwd()`), for setup and update: prints one line per job whose
     `reads` is false, `<file>, job <job> (started by: <triggers joined ", ">): ` then
     `stays on GitHub's runners: <stays>` or `runs on <runsOn>, which TROPIS_RUNS_ON does not move`;
     `(started by: none)` when there are no triggers; then, for each failed file, its
     finding line. When nothing is printed otherwise, it prints
     `Every job of the project's own workflows reads TROPIS_RUNS_ON.` It always exits 0.
     Detect running as a script as `scripts/dependency-licences.mjs` line 363 does.
   - Header comment: what it checks, why the comment is read from the text (yaml's
     comment placement, decision 3), that it is installed at `.tropis/scripts/` and
     read by `.tropis/guards/own-workflow-runners.test.js`, and that the guard checks
     only where the framework step passes `TROPIS_RUNS_ON`. Start the file with
     `// Shared machinery: no part of this file is project-owned.` as the other
     shipped scripts do.
6. **The guards.** `guards/own-workflow-runners.test.js`, installed, shaped as
   `guards/workflow-triggers.test.js`: `// Level: unit`, a header saying it fails on a
   job of the project's own workflows that neither reads `TROPIS_RUNS_ON` nor says why
   it stays on GitHub's runners, only while the variable is set (in CI the framework
   step passes it; on a computer it is unset and nothing is checked), one `it`:
   `expect(projectRunnerFindings(root)).toEqual([])`, with
   `// covers unit: own-workflows-follow-the-chosen-runner#4`.
   `guards/workflow-runners-check.test.js`, not installed, holds the cases (Tests,
   below), including a run of `projectRunnerFindings` with the variable set over a
   project holding an offending job — the proof that the guard can fail.
7. **Setup and update.** Bootstrap's Stage 3b and a new update step 12 read the
   variable with
   `gh api repos/<owner>/<name>/actions/variables/TROPIS_RUNS_ON --jq .value`
   (an HTTP 404 means it is unset), and only when it is set and the repository is not
   public, run `node .tropis/scripts/workflow-runners.mjs` and propose a choice for each
   job it lists: read the variable for a job started only by `workflow_dispatch` (by
   hand while someone works); keep it with the comment for a scheduled or otherwise
   unattended job, or one that deploys to production or does anything else that cannot
   be undone. Apply on yes, so it is committed with the setup or the update. When the
   variable is unset, say nothing about it.
8. **The decision note** amends FW-106's *Consequences* in place, with a closing
   paragraph, rather than a new FW number (parallel plans race for the next number).

## Delivers

`own-workflows-follow-the-chosen-runner`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-own-runners -b plan/own-workflows-follow-the-chosen-runner origin/main` |

## Global Constraints

- **Edit the source** only: the files in *File Structure*. Touch nothing under
  `.claude/`, `.cursor/`, `.tropis/` or `.github/`, nor `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** The existing
  test files this plan edits are marked below; keep to the mark.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria and the tests that run them

| # | Criterion (short) | Test |
|---|---|---|
| 1 | the operator guide says the variable moves only the shipped workflows, and a project's own workflows choose their runner themselves | `guards/runner-choice.test.js`, the adapted guide case |
| 2 | it gives the rule for each own job: by hand reads the variable with FW-107's conditions; unattended or irreversible stays, with a comment saying why | `guards/runner-choice.test.js`, the adapted guide case |
| 3 | setup and the update that brings this, when the variable is set, list the own workflows and propose the choice | `guards/workflow-runners-check.test.js`, *setup and update run it*; the command line cases |
| 4 | a check lists every own job that neither reads the variable nor carries the comment; a test covers both cases | `guards/workflow-runners-check.test.js`, the finding cases and the `projectRunnerFindings` cases; `guards/own-workflow-runners.test.js` installed |

## Test levels

There is no `docs/playbooks/test-strategy.md` in this repository; the levels come from
the stages the self-check fills.

- `unit`: `guards/workflow-runners-check.test.js` proves every rule of decisions 2–5 on
  invented workflows, the guard's gating on the variable, the shipped templates passing,
  the framework steps passing the variable and the commands naming the script;
  `guards/runner-choice.test.js` proves the guide's paragraph; the self-check's clean
  baseline proves the installed guard passes a project with the variable unset.
- `integration`, `end-to-end`, `sanity`: not needed. The script reads files and has no
  service. Whether GitHub evaluates the `env:` expression as written is the same
  expression shape FW-106 probed for `runs-on`; the review confirms the plan job's log
  on the pull request's own run shows the framework step's environment.
- `by hand`: none; nothing has a screen.

## The change

### `scripts/workflow-runners.mjs` — new

As decision 5.

### `scripts/installed-scripts.txt`

One line, `workflow-runners.mjs`, in the file's order.

### `guards/own-workflow-runners.test.js` — new, installed

As decision 6.

### `guards/workflow-runners-check.test.js` — new

`// Level: unit`, header like `guards/workflow-triggers-check.test.js` (tests the
script case by case on invented workflows; not installed; reads files beside it, never
`FRAMEWORK_ROOT`). Each case carries `// covers unit: own-workflows-follow-the-chosen-runner#<n>`
with the criterion numbers given. Helper: `wf(file, jobs)` building a workflow text
`name: X\non: workflow_dispatch\njobs:\n` + the job lines given. Cases (all expecting
exact arrays):

- (#4) a job whose `runs-on` is the shipped expression: no finding.
- (#4) a job on `ubuntu-latest` with no comment: exactly the job finding of decision 5,
  with `<runsOn>` `ubuntu-latest`.
- (#4) the comment on the line above `runs-on:`, on the same line, and on a line
  between the job key and `runs-on:` with another key (`name:`) between: no finding,
  and `workflowJobs` gives `stays` as the reason text, trimmed.
- (#4) a comment with no reason (`# Stays on GitHub's runners:` alone): the finding.
- (#4) the comment in the job before, and the comment on a line after `runs-on:` in the
  same job: the finding for the job it does not belong to, none for the other.
- (#4) a `uses:` job: no entry in `workflowJobs`, no finding; a job with a list
  `runs-on: [self-hosted, linux]` and no comment: the finding with
  `["self-hosted","linux"]`.
- (#4) a file that does not parse: exactly its not-valid finding, and the other files'
  findings after it.
- (#4) `projectRunnerFindings` on a temporary project (`mkdtempSync` under
  `os.tmpdir()`, removed after) holding one offending job: `[]` with `TROPIS_RUNS_ON`
  absent, `''` and `'  '`; the finding with `'self-hosted'`. With no
  `.github/workflows/` and the variable set: `[]`.
- (#4) every workflow in `templates/github/` and the three callers in `templates/`
  (`pipeline-caller.yml`, `staging-caller.yml`, `one-test-caller.yml`):
  `runnerFindings` gives `[]`.
- (#4) both framework steps pass the variable: parse `templates/github/tropis-pipeline.yml`
  (`jobs.plan.steps`, the step with `id: framework`) and
  `templates/github/tropis-framework-checks.yml` (`jobs.checks.steps`, the step whose
  `run` is `node .tropis/scripts/pipeline.mjs run framework`); each step's
  `env.TROPIS_RUNS_ON` is exactly decision 1's expression.
- (#3) the command line on a temporary project with one `workflow_dispatch` job on
  `ubuntu-latest`, one `schedule` job with the comment, and one job reading the
  variable: stdout is exactly the two lines of decision 5, exit 0. On a project whose
  jobs all read it: exactly the all-read line.
- (#3) setup and update run it: `commands/bootstrap.md` and `commands/update.md` each
  contain `node .tropis/scripts/workflow-runners.mjs` and
  `actions/variables/TROPIS_RUNS_ON`.

### `guards/runner-choice.test.js` — **adapts**: the case `is explained in the operator guide` gains assertions; nothing it held stops holding

Add to that case (and add `own-workflows-follow-the-chosen-runner#1, own-workflows-follow-the-chosen-runner#2`
to its `covers` line): the guide contains `moves only the workflows Tropis ships`,
`` # Stays on GitHub's runners: <why> ``, `package-manager-cache` and
`node .tropis/scripts/workflow-runners.mjs`.

### `templates/github/tropis-pipeline.yml` and `templates/github/tropis-framework-checks.yml`

Decision 1's `env:` on the framework step of each, with a one-line comment above the
`env:` key: `# The framework checks fail on a job of the project's own workflows that ignores the runner chosen here (FW-106).`
(wrap at the file's width). In `tropis-pipeline.yml` the step already has `id`, `if`
and `run`; put `env:` before `run:`. Change nothing else in either file.

### `scripts/set-up-project.sh` and `guards/set-up-project.test.js`

Copy `guards/own-workflow-runners.test.js` with the other installed guards (the `cp`
list beside `workflow-triggers.test.js`). In `guards/set-up-project.test.js` —
**adapts**: the expected installed-file list gains
`.tropis/guards/own-workflow-runners.test.js` and
`.tropis/scripts/workflow-runners.mjs` wherever the list names the other installed
guards and scripts; nothing it held stops holding.

### `templates/README.md`

After the paragraph that begins `A runner of your own needs bash, git, curl and tar`,
insert:

> `TROPIS_RUNS_ON` moves only the workflows Tropis ships. The workflows the project
> wrote itself choose their runner themselves, and stay on GitHub's machines until they
> do. Decide for each of their jobs. One started by hand while someone works, such as a
> test runner, reads the variable as Tropis's own workflows do: copy the `runs-on` line
> of a job in `.github/workflows/tropis-pipeline.yml`, and on each
> `actions/setup-node` step its `cache` and `package-manager-cache` conditions, so that
> on a runner of your own it installs fresh rather than downloading GitHub's cache. One
> that runs unattended or does something irreversible, such as a scheduled check or a
> production deploy, stays on GitHub's runners, with the comment
> `# Stays on GitHub's runners: <why>` on its `runs-on` line or above it: nobody is
> there to notice that your runner is off, and a deploy should not wait for it.
> `node .tropis/scripts/workflow-runners.mjs` lists the jobs that do neither, and while
> the variable is set the framework checks fail on each of them, naming the job.

Keep the file's wrapping width.

### `commands/bootstrap.md`

In Stage 3b, after the **The gate.** paragraph and before **Any other host.**, add a
paragraph:

> **The runner of the project's own workflows.** On GitHub, when the repository is not
> public, read the variable that moves the shipped workflows' jobs:
> `gh api repos/<owner>/<name>/actions/variables/TROPIS_RUNS_ON --jq .value`. A 404
> means it is unset: say nothing about it. When it is set, run
> `node .tropis/scripts/workflow-runners.mjs`, show its lines, and say that the
> variable moves only the workflows Tropis ships. For each job it lists that has no
> reason yet, propose one choice: a job started only by hand (`workflow_dispatch`)
> reads the variable, as the operator guide's pipeline section says; a scheduled or
> otherwise unattended job, or one that deploys to production or does anything else
> that cannot be undone, keeps its runner with the comment
> `# Stays on GitHub's runners: <why>` above its `runs-on`. Apply each choice on yes,
> so it is committed with the setup. While the variable is set, the framework checks
> fail on a job left with neither.

### `commands/update.md`

After step 11 of Stage 6, add step 12 with the same content, its condition being: the
take's Added list includes `.tropis/scripts/workflow-runners.mjs`, `origin` names
`github.com`, and `.tropis/project.json` does not hold `"public": true`. Its last
sentence: the choices are committed with the update, and a job the developer declines
to change is reported at the end as a required step not done, since the framework
checks will fail on it.

### `framework/DECISIONS.md`

At the end of FW-106's **Consequences** paragraph (it ends `Built by the backlog item
` + "`project-chooses-where-its-jobs-run`."), add a new paragraph:

> **Amended 2026-12-17 by `own-workflows-follow-the-chosen-runner`:** the variable
> moves only the shipped workflows, and one adopter's own workflows stayed on GitHub's
> runners for a week with nothing saying so. A job of a project's own workflows now
> either reads the variable or carries the comment `# Stays on GitHub's runners: <why>`:
> one started by hand while someone works moves, one that runs unattended or does
> something irreversible stays, since nobody would notice the runner being off and a
> deploy should not wait for it. The framework step passes the variable to the
> framework checks, which fail on a job with neither while it is set; a guard on a
> developer's computer cannot read a repository variable, so it checks nothing there.
> Rejected: a warning in the plan job, which is what nobody read for a week; checking
> every project whether or not it sets the variable, which would make projects that
> never use a runner of their own annotate every job; recording the choice in
> `.tropis/project.json`, which can disagree with the variable.

### `RELEASES.md`

Under `## [Unreleased]`, replace `_Nothing yet._` (if another plan already replaced it,
add to what is there, under the same headings) with:

```
### By hand

- If you set `TROPIS_RUNS_ON`, your own workflows' jobs must now each read it or say
  why they stay on GitHub's runners, or the framework checks fail. The update lists
  them and proposes a choice for each.

### What you can now do

- See which of your own workflows a runner of your own does not reach:
  `node .tropis/scripts/workflow-runners.mjs` lists them.
```

## Traps

- **The self-check runs committed `HEAD` only:** commit before every `--guard` run.
  `bash scripts/check-blueprint.sh --guard <name>` runs one guard.
- **`npm --prefix .tropis test` runs the installed release, not this source.**
- **Do not set `TROPIS_RUNS_ON` in your shell** while running the self-check: the
  composed project's own fixture workflows would then be checked.
- **The yaml parser's comments are not where you expect** (verified above): use the
  text span of decision 3, not `commentBefore`.
- A `runs-on` value's `range[2]` may already include a trailing comment on the same
  line; extending to the next `\n` covers both cases.
- **`guards/framework-checks-workflow.test.js` and `guards/pipeline.test.js` read the
  two workflow templates.** Run both with `--guard` after Task 3; if one pins the
  framework step's keys exactly, say so in the handover rather than weakening it, and
  adapt it only by adding `env` to what it expects, marked **adapts** in the handover.
- `guards/framework-integrity.test.js` fails on a path in backticks under `docs/`,
  `scripts/` or `.claude/` that does not exist: every path this plan writes into a
  framework document or command exists once the plan lands
  (`.tropis/scripts/workflow-runners.mjs` is under `.tropis/`, which the guard does
  not check). Run `--guard framework-integrity` after Task 4.

- **Other plans in building edit `commands/update.md` and `commands/bootstrap.md`**
  (the user-docs polish bundle). If `origin/main` already has a step 12 in Stage 6 when
  you start, make yours the next number; the reviewer renumbers again at rebase.

## File Structure

| File | Change |
|---|---|
| `scripts/workflow-runners.mjs` | new: the script (decision 5) |
| `scripts/installed-scripts.txt` | one line |
| `guards/own-workflow-runners.test.js` | new, installed (decision 6) |
| `guards/workflow-runners-check.test.js` | new: the cases |
| `guards/runner-choice.test.js` | **adapts**: the guide case gains assertions |
| `guards/set-up-project.test.js` | **adapts**: two expected installed files |
| `scripts/set-up-project.sh` | copies the guard |
| `templates/github/tropis-pipeline.yml` | the framework step's `env` |
| `templates/github/tropis-framework-checks.yml` | the framework step's `env` |
| `templates/README.md` | one paragraph |
| `commands/bootstrap.md` | one paragraph in Stage 3b |
| `commands/update.md` | step 12 |
| `framework/DECISIONS.md` | FW-106's amendment |
| `RELEASES.md` | the Unreleased lines |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when `covers` lines land |
| `docs/superpowers/plans/2026-12-17-own-workflows-follow-the-chosen-runner.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

Doc closeout, decided by the specifying session: the decision amendment, the operator
guide paragraph, the setup and update steps and the release notes are the closeout.
`commands/` changes what an agent is told to do, so the specifying session runs a
fresh-agent check at review and records it in the squash body.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — Tests first

Write `guards/workflow-runners-check.test.js` and `guards/own-workflow-runners.test.js`,
adapt `guards/runner-choice.test.js` and `guards/set-up-project.test.js`. Commit.
`bash scripts/check-blueprint.sh --guard workflow-runners-check`: red (the script does
not exist); paste the `Tests:` line or the error.

### Task 2 — The script and its installation

`scripts/workflow-runners.mjs`, `scripts/installed-scripts.txt`,
`scripts/set-up-project.sh`. Commit. `--guard workflow-runners-check` (the cases of
decisions 2–5, the project and command-line cases green; the template, guide and
command cases may still be red), `--guard own-workflow-runners` and
`--guard set-up-project` green; paste each `Tests:` line.

### Task 3 — The workflows

The two templates. Commit. `--guard workflow-runners-check`,
`--guard runner-choice`, `--guard framework-checks-workflow`, `--guard pipeline`; paste.

### Task 4 — The words

`templates/README.md`, `commands/bootstrap.md`, `commands/update.md`,
`framework/DECISIONS.md`, `RELEASES.md`. Commit. `--guard workflow-runners-check`,
`--guard runner-choice`, `--guard framework-integrity`, `--guard host-neutral`,
`--guard operator-page-closeout` and `--guard update` (each if a guard of that name
exists; else say so); paste.

### Task 5 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` in the background (it takes
   about 8 minutes; paste the last lines), `git diff --stat origin/main...HEAD` (paste;
   every file in *File Structure*).
2. Append `## Handover report` with the six sections: Task completion; Verification
   results, each command, its output, and the tool, version, operating system and
   architecture, never the computer's name; Scope, with the worktree path; Judgment
   calls; What the plan got wrong; Outstanding (the fresh-agent check, the review record
   and the move to `shipped` are the specifying session's). Commit and
   `git push -u origin plan/own-workflows-follow-the-chosen-runner`. Do not open a pull
   request.
