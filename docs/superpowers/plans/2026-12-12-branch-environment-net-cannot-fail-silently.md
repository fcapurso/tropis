# A branch environment's removal is retried, and its sweep cannot do nothing silently — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a pull request's environment no longer stays behind because one removal failed
once, or because the sweep meant to catch it had no `pipeline/branch/list.sh` and said
so only in a log line.

**Backlog item:** `branch-environment-net-cannot-fail-silently` in `feature-catalog.yaml`
(type bug). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a project with branch environments is
told, wherever it would otherwise not notice, when an environment was not removed or
cannot be swept.

**Model tier: Medium.** The behaviour, names, messages and tests are specified; the
executor writes the code and fits the tests into an existing 4,000-line guard.

**Merge authority: self-merge on the criteria below**, by the specifying session after
its review. The executor stops after Task 7: no pull request, no edit of
`feature-catalog.yaml`, no merge.

**Merges after:** end-to-end-evidence-on-every-run, release-tags-cannot-move

**No manual check is owed:** nothing has a screen. Every behaviour is driven by the
pipeline guard against a real git repository with stub scripts and a stub `gh`.

## Why

In one adopter, three pull request environments stayed on a test site. One came from a
pull request closed while in merge conflict (GitHub starts no run for it, so the
`branch-remove` job never ran), one from a removal that failed once on a network fault
(`pipeline.mjs branch remove` runs `remove.sh` once and exits with its status), and the
sweep that exists for both cases removed none of them: the project had no
`pipeline/branch/list.sh`, so `branch sweep` printed one stdout line and exited 0, a
green job nobody opens. Setup never asks for `list.sh`, Tropis ships no template for it,
and a project set up before the sweep existed also lacks the `schedule` and
`workflow_dispatch` triggers in its caller, so even with a `list.sh` it sweeps only on a
push to the main branch. Separately, the sweep runs `list.sh` with `spawnSync` directly,
skipping `pipeline/install.sh`, so a `list.sh` that needs the project's tools (a cloud
CLI installed by `install.sh`) fails in the daily job.

## What the specifying session read on 2026-12-12, against `origin/main` at `0b5d2b4`

- `scripts/pipeline.mjs`:
  - `sweepCommand` (around line 989): without `list.sh` it writes `branch sweep: no
    pipeline/branch/list.sh, so nothing is swept — fill it to remove the environments of
    closed pull requests` to stdout and returns 0. It runs `list.sh` with
    `spawnSync('bash', [listScript], …)`, not `runScript`, so `installPackages` never
    runs. Each removal is `runScript(root, …remove.sh, removeEnv)`, once; a failure
    prints `branch sweep: <name> not removed — remove.sh exited <n>` to stdout and the
    sweep goes on, exiting 1 at the end.
  - `branchCommand` (around line 1216): `remove` runs `runScript(…remove.sh)` once and
    returns its status. Any argument after the branch other than `--if-open` exits 2.
  - `installPackages` / `runScript` (around line 1433): install runs once per process
    and once per job (it appends `TROPIS_PACKAGES_READY=true` to `$GITHUB_ENV`).
  - `permissionGaps` / `permissionsReport` (around line 2156): how the script already
    finds every workflow whose job `uses:` `tropis-pipeline.yml` or
    `project-pipeline.yml`, parsing YAML through a dynamic `import('./load-yaml.mjs')`
    because the framework's packages are not installed in every job.
  - Nothing in `scripts/` retries a failed project script. The backlog item's "as an
    install already is (three times, 30 seconds apart)" describes the adopter's own
    `install.sh`; it is the shape to copy, not code to reuse.
- `templates/github/tropis-pipeline.yml`: the plan job's step `id: sweep` (before
  `setup-node`) writes `sweep=run` or `sweep=skipped` from `[ -f
  pipeline/branch/list.sh ]`; the `branch-remove` job's last step runs `node
  .tropis/scripts/pipeline.mjs branch remove "$HEAD_REF"`; the `branch-sweep` job's last
  step runs `node .tropis/scripts/pipeline.mjs branch sweep`. Neither passes a summary
  file.
- `templates/pipeline-caller.yml` already lists `schedule` and `workflow_dispatch`.
- `scripts/set-up-project.sh` copies the callers and other templates into
  `.tropis/templates/` (around line 139); `guards/set-up-project.test.js` lists them.
- `commands/bootstrap.md` Stage 3b and `commands/update.md` Stage 8 say nothing about
  `pipeline/branch/`.
- `templates/README.md` (the operator guide, installed as `.tropis/README.md`) describes
  the slot, `list.sh` and the sweep around lines 317–355.

## Decided by the specifying session

- **`pipeline.mjs` retries, not the remove contract.** A contract only works if every
  project rewrites its `remove.sh`; the retry in the shared script reaches every project
  on its next release. Three attempts in all, 30 seconds apart, the same shape as the
  adopter's install. `remove.sh` must already succeed when run again (the operator guide
  says so), so a retry is safe. The wait is read from `TROPIS_REMOVE_RETRY_SECONDS` when
  set (a whole number, `0` allowed), so tests do not wait; nothing documents it as a
  project setting.
- **A summary file is passed explicitly, `--summary <file>`,** as `branch ready`,
  `gate`, `host`, `passed` and `cancelled-create` already take it. `branch remove` and
  `branch sweep` gain it; the workflow passes `"$GITHUB_STEP_SUMMARY"`.
- **The run summary's note about a missing `list.sh` is written by the plan job's
  existing `sweep` shell step**, not by a node command: that step runs before
  `setup-node` and needs no packages, and it already tests for `list.sh`. It writes the
  note only when the slot is filled (`create.sh`, `deploy.sh` and `remove.sh` all
  present) and `list.sh` is absent, on every event the plan job runs for.
- **A new `pipeline.mjs branch check` says, for setup and update, what a filled slot
  lacks:** `list.sh`, and the `schedule` and `workflow_dispatch` triggers in each
  workflow that calls the pipeline. It is advisory: exit 0 whatever it finds, 2 on a bad
  argument, 1 on a partly filled slot (as every other `branch` action). Bootstrap and
  update run it and show its lines.
- **Tropis ships `templates/branch-list.sh`,** installed as
  `.tropis/templates/branch-list.sh`, stating the contract and failing until filled, so
  a copied but unfilled template makes the sweep remove nothing and fail visibly rather
  than list nothing and pass.
- **No decision record entry and no release note here:** the retry is a fix of the
  existing contract, and `/release` drafts notes from the backlog.

---

## Delivers

branch-environment-net-cannot-fail-silently

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-branch-net -b plan/branch-environment-net-cannot-fail-silently origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** One existing
  test changes its expectation because the behaviour changes (Task 6); say so in the
  handover.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan:** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as in the backlog item)

1. A failed removal is retried, as an install already is (three times, 30 seconds
   apart), either by pipeline.mjs or by the remove contract saying so; a removal that
   still fails says so on the run's summary.
2. A project that fills pipeline/branch/ is told at setup and on each run's summary while
   it has no list.sh, and Tropis ships a list.sh template stating the contract, names on
   stdout only, everything else on stderr, never a permanent name.
3. The branch sweep installs the project's tools through pipeline/install.sh before it
   runs list.sh, as every other script call does.
4. The update command tells a project set up before the sweep that its caller lacks the
   schedule and workflow_dispatch triggers.

Tag each new test with `// covers unit: branch-environment-net-cannot-fail-silently#<n>`
for the criterion it proves, as the guard's other tests do.

## File Structure

| Path | Change |
|---|---|
| `scripts/pipeline.mjs` | Modify: removal retried; `--summary` on `branch remove` and `branch sweep`; sweep installs before `list.sh`; new `branch check`; header comment and JSDoc |
| `templates/branch-list.sh` | Create: the `list.sh` template |
| `templates/github/tropis-pipeline.yml` | Modify: plan job's `sweep` step writes the missing-`list.sh` note; `branch-remove` and `branch-sweep` pass `--summary` |
| `scripts/set-up-project.sh` | Modify: install the template into `.tropis/templates/` |
| `templates/README.md` | Modify: the operator guide on retries, the template, `branch check` and the summary |
| `commands/bootstrap.md` | Modify: Stage 3b names `list.sh`, the template and `branch check` |
| `commands/update.md` | Modify: Stage 8 runs `branch check` and prints what it reports |
| `guards/pipeline.test.js` | **changes** — new tests; the sweep's failed-removal test, the two step `run` strings and the usage message updated (Task 6). stops holding: a failed `remove.sh` runs once, the workflow steps pass no `--summary`, the action list ends at `sweep`; allowed by: criterion 1 |
| `guards/set-up-project.test.js` | **adapts** — one more installed template expected |
| `docs/backlog-board/BOARD.md` | May be regenerated by the commit hook when tests gain `covers` tags |

If a guard you did not expect fails because of these changes (for example one that pins
the operator guide or the commands), fix the cause in the files above where you can; if
the fix needs another file, add it, and list it under *What the plan got wrong*.

## Task 1 — retry a removal, and say on the summary when it still fails

In `scripts/pipeline.mjs`:

1. Export two constants near `BRANCH_ACTIONS`:

   ```js
   export const REMOVE_ATTEMPTS = 3;
   export const REMOVE_RETRY_SECONDS = 30;
   ```

2. Add a function `removeEnvironment(root, env, summary)` that runs
   `runScript(root, join(root, 'pipeline', 'branch', 'remove.sh'), env)` up to
   `REMOVE_ATTEMPTS` times, stopping at the first exit 0. Between attempts it writes to
   stderr `branch: remove.sh exited <status> for <env.TROPIS_ENVIRONMENT>; trying again
   in <seconds> seconds (attempt <next> of 3)` and waits synchronously:
   `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, seconds * 1000)`.
   `seconds` is `TROPIS_REMOVE_RETRY_SECONDS` from `process.env` when it is a string of
   digits, else `REMOVE_RETRY_SECONDS`. When the last attempt fails and `summary` is
   given, it appends to that file:

   ```
   **The environment <name> was not removed.** remove.sh exited <status> 3 times, <seconds> seconds apart. Remove it by hand; the sweep tries again only where pipeline/branch/list.sh lists it.
   ```

   followed by a blank line. It returns the last status.

3. `branch remove <branch> [--summary <file>]`: in `branchCommand`, accept `--summary
   <file>` after the branch for `remove` only (`--summary` with another action, or with
   no file, exits 2 with `branch: --summary is for remove only` /
   `branch: --summary needs a file`; `ready` keeps its own parsing). `remove` then calls
   `removeEnvironment(root, env, summary)` instead of `runScript`. `create` and `deploy`
   are unchanged and are not retried.

4. In `sweepCommand`, replace the single `runScript(…remove.sh…)` with
   `removeEnvironment(root, removeEnv, summary)`. The stdout lines stay as they are.

Update the JSDoc of `branchCommand` and `sweepCommand`, and the file's header comment,
to say a removal is tried three times, 30 seconds apart.

## Task 2 — the sweep takes `--summary`, installs first, and cannot pass silently

In `sweepCommand`:

1. Arguments: `--dry-run` and `--summary <file>`, each at most once, in any order.
   Anything else exits 2 with `branch: unknown argument <arg>` as now;
   `--summary` with no file exits 2 with `branch: --summary needs a file`.
2. Without `list.sh`: keep the stdout line exactly as it is, and when `summary` is given
   also append

   ```
   **No environment was swept.** pipeline/branch/ has no list.sh, so an environment whose removal failed, or whose pull request closed in merge conflict, stays. Copy .tropis/templates/branch-list.sh to pipeline/branch/list.sh and fill it.
   ```

   and a blank line. The exit status stays 0: the job's result is not where this is
   said, the summary is.
3. After `const env = stageEnv(); if (!env) return 1;` and before `list.sh` runs, call
   `installPackages(root, env)`. On a non-zero status write `branch sweep:
   pipeline/install.sh failed, so nothing is removed` to stderr and return 1. This holds
   for `--dry-run` too: `list.sh` needs the tools either way.
4. When at least one removal failed and `summary` is given, the per-environment
   paragraph from `removeEnvironment` is already there; add nothing else.

In `templates/github/tropis-pipeline.yml`, the `branch-sweep` job's step becomes
`node .tropis/scripts/pipeline.mjs branch sweep --summary "$GITHUB_STEP_SUMMARY"`, and the
`branch-remove` job's step becomes
`node .tropis/scripts/pipeline.mjs branch remove "$HEAD_REF" --summary "$GITHUB_STEP_SUMMARY"`.
Keep their `env` blocks as they are.

## Task 3 — the run summary says so on every run while `list.sh` is missing

In `templates/github/tropis-pipeline.yml`, the plan job's step `id: sweep` keeps
writing `sweep=run` / `sweep=skipped` to `$GITHUB_OUTPUT` exactly as now, and, when
`pipeline/branch/create.sh`, `deploy.sh` and `remove.sh` all exist and `list.sh` does
not, also appends to `$GITHUB_STEP_SUMMARY` the same paragraph Task 2 writes (word for
word, then a blank line) and prints `::warning::` followed by its text without the
`**` marks, so it shows on the run's page as an annotation. Keep it plain `bash`, no
`node`: the step runs before `setup-node`. Update the comment above the step to say so.

## Task 4 — `branch check`, the template, and setup

1. **`templates/branch-list.sh`** (new). A bash script whose comment block states the
   contract, then fails until filled:

   - It prints the name of each environment that exists now, one per line, on stdout,
     and nothing else on stdout. Blank lines and lines starting with `#` are ignored.
   - Everything else, its own messages and any tool's output, goes to stderr (`>&2`).
   - It never prints a permanent environment's name (the names in
     `pipeline/branch/permanent.txt`, or the defaults when that file is absent); the
     sweep keeps them anyway, but a list of only branch environments is the contract.
   - It exits non-zero when it cannot list them; the sweep then removes nothing and
     fails.
   - It runs from the project root after `pipeline/install.sh`, with the stage's secrets
     in its environment, as the other branch scripts.
   - Its body until filled: `echo "pipeline/branch/list.sh: list your environments here, one name per line on stdout" >&2` then `exit 1`.

   Open it with `#!/usr/bin/env bash` and a first comment line saying the project owns
   the file once it is copied to `pipeline/branch/list.sh`, in the manner of
   `templates/pipeline-caller.yml`'s first line.

2. **`scripts/set-up-project.sh`**: copy `templates/branch-list.sh` into
   `$PROJECT/.tropis/templates/` with the callers. In `guards/set-up-project.test.js`,
   add `.tropis/templates/branch-list.sh` to the installed templates the test expects.

3. **`branch check [--summary <file>]`** in `scripts/pipeline.mjs`, dispatched from
   `branchCommand` like `sweep` (no branch argument). It is `async` because it parses
   YAML through `await import('./load-yaml.mjs')`, as `permissionsReport` does; make the
   top-level call site await it. Behaviour, one line per finding on stdout:

   - Slot `empty`: `branch check: no pipeline/branch/, nothing to check`, exit 0.
   - Slot partly filled: the slot's error on stderr, exit 1, as the other actions.
   - Filled, no `list.sh`: `branch check: pipeline/branch/ has no list.sh, so the sweep removes nothing — copy .tropis/templates/branch-list.sh to pipeline/branch/list.sh and fill it`
   - For each `.github/workflows/*.yml` or `*.yaml` with a job whose `uses:` matches
     `/\/(tropis|project)-pipeline\.yml$/` (reuse that pattern; extract a shared helper
     from `permissionGaps` if it keeps both readable), and whose `on:` lacks
     `schedule`, `workflow_dispatch` or both (an `on:` may be a string, a list or a map):
     `branch check: <path> has no <schedule trigger|workflow_dispatch trigger|schedule or workflow_dispatch trigger>, so the sweep does not run daily and by hand — add it as .tropis/templates/pipeline-caller.yml does, with its entry in .github/workflow-triggers.yaml`
     (name only what is missing; mention `.github/workflow-triggers.yaml` only when
     `schedule` is among them, since `workflow_dispatch` needs no entry).
   - A workflow file that does not parse: `branch check: <path> is not valid YAML, so it was not read`.
   - Filled and nothing missing: `branch check: pipeline/branch/ has list.sh and every workflow that calls the pipeline sweeps daily and by hand`.
   - `--summary <file>` appends each finding line to the file too. Exit 0 in every case
     above but the partial slot.

   Add `branch check` to the `branch` usage line (`action must be create, deploy,
   remove, ready, sweep or check`) and update the test that pins that message.

4. **`commands/bootstrap.md`**, Stage 3b, after the paragraph on filling stages: one
   short paragraph saying that a project that gives each pull request an environment
   fills `pipeline/branch/` and also `pipeline/branch/list.sh`, copied from
   `.tropis/templates/branch-list.sh`, so the sweep can remove an environment its
   pull request's close did not; and that once the slot is filled,
   `node .tropis/scripts/pipeline.mjs branch check` says what it still lacks — run it
   and show its lines.

## Task 5 — update tells an older project

In `commands/update.md` Stage 8, in the list printed after the commit, add an item:
the lines `node .tropis/scripts/pipeline.mjs branch check` prints, run in the worktree
after the commit, when it prints anything but the "no pipeline/branch/" or the
"nothing missing" line; say they are for the developer to act on and are not done by
the update. Keep the item in the style of its neighbours.

## Task 6 — the operator guide and the tests

1. **`templates/README.md`**, in the paragraphs on `pipeline/branch/` and the sweep:
   say that a removal is tried three times, 30 seconds apart, and that one that still
   fails is named on the run's summary; that `.tropis/templates/branch-list.sh` is the
   template for `list.sh` and states its contract; that while the slot is filled and
   `list.sh` is missing every run's summary says so; that the sweep runs
   `pipeline/install.sh` first; and that `node .tropis/scripts/pipeline.mjs branch
   check` says what a filled slot still lacks. Replace the sentence that currently ends
   "so a project with `pipeline/branch/` wants `list.sh`" only if your new text says the
   same; do not leave two statements of it.

2. **`guards/pipeline.test.js`**. Make the existing `runPipeline` helper pass
   `TROPIS_REMOVE_RETRY_SECONDS: '0'` unless the caller's `env` sets it, so no existing
   test waits. Then, each tagged with the criterion it proves:

   - (#1) `REMOVE_ATTEMPTS` is 3 and `REMOVE_RETRY_SECONDS` is 30.
   - (#1) `branch remove` with a `remove.sh` that fails twice then succeeds (count
     attempts in a file) exits 0, ran it 3 times, and wrote two `trying again` lines to
     stderr; with one that always fails it exits with its status after 3 attempts and,
     given `--summary`, the file holds the paragraph naming the environment. With
     `TROPIS_REMOVE_RETRY_SECONDS=1`, two failures take at least 2 seconds (measure
     `Date.now()` around the call) — this proves the wait is real.
   - (#1) `--summary` refused for `create` and without a file (exit 2, the messages).
   - (#1) In `describe('branch sweep')`, the existing test "goes on to the next name
     when remove.sh fails for one, and exits 1" now expects `feature-x` attempted 3
     times in `removed.log` before `feature-z`; with `--summary` the file names
     `feature-x`. Change that test's expectation, nothing else in it, and say why in
     the handover.
   - (#2) Sweep without `list.sh` and with `--summary`: stdout line unchanged, exit 0,
     the summary holds the paragraph. The existing "sweeps nothing, exits 0 and never
     asks GitHub without list.sh" test stays as it is.
   - (#2) The plan job's `sweep` step, run with `bash -c` as the existing test does, in
     three directories: filled slot without `list.sh` (output `sweep=skipped`, summary
     holds the paragraph, stdout holds `::warning::`); filled slot with `list.sh`
     (`sweep=run`, summary empty); no slot (`sweep=skipped`, summary empty). Set
     `GITHUB_STEP_SUMMARY` to a temp file. Extend the existing test or add one beside
     it; the existing assertions stay.
   - (#2) The paragraph the workflow step writes and the one `sweepCommand` writes are
     the same text: assert that the step's `run` contains the sentence from the
     script's output.
   - (#2) `templates/branch-list.sh` exists, its comments mention stdout, stderr and
     `permanent.txt`, and run with `bash` it exits non-zero with nothing on stdout.
   - (#2, #4) `branch check`: empty slot; partial slot (exit 1); filled without
     `list.sh` and a caller with both triggers (the `list.sh` line only); filled with
     `list.sh` and a caller whose `on:` is a map with `push` and `pull_request` only (the
     trigger line naming both and `workflow-triggers.yaml`); a caller with `schedule`
     but not `workflow_dispatch` (names only `workflow_dispatch`, no
     `workflow-triggers.yaml`); `on: [push, workflow_dispatch]` (names only `schedule`);
     everything present (the nothing-missing line); `--summary` appends the finding
     lines. Each exits 0.
   - (#3) Sweep with a `pipeline/install.sh` that writes a marker file, and a `list.sh`
     that fails unless the marker exists: the sweep succeeds and `install: 
     pipeline/install.sh` precedes the `list.sh` output; with an `install.sh` that exits
     1 the sweep exits 1 with the install message, `list.sh` never ran (its own marker
     absent) and `gh` was never called.
   - Update the workflow-shape tests that pin the `branch remove` and `branch sweep`
     step `run` strings (the existing `expect(removeStep.run).toBe(…)` and
     `expect(step.run).toBe('node .tropis/scripts/pipeline.mjs branch sweep')`) to the
     new strings, and the usage-message test to the new action list.

## Task 7 — verification and handover

Commit first (`bash scripts/check-blueprint.sh` reads committed content only); then:

- `bash scripts/check-blueprint.sh --guard pipeline` — passes.
- `bash scripts/check-blueprint.sh --guard set-up-project` — passes.
- **Re-break once each, in a throwaway commit dropped afterwards
  (`git reset --hard HEAD~1`):** (a) set `REMOVE_ATTEMPTS` to 1 — the retry tests fail;
  (b) remove the `installPackages` call from `sweepCommand` — the #3 test fails. Record
  the failing test names.
- `bash scripts/check-blueprint.sh` (the full self-check; about 8 minutes).
- `git diff --stat origin/main...HEAD` lists only the File Structure files and this plan.

Append `## Handover report` to this plan, with its six sections: Task completion;
Verification results (each command, its result lines, and git, Node and the operating
system and architecture that ran it; the re-breaks included); Scope (the diff stat and
the worktree path used); Judgment calls (the source worked from included); What the plan
got wrong; Outstanding. Under Judgment calls, add `### Tests changed` naming each
existing test whose expectation changed and why. Commit, run the pipeline guard again on
that commit, and push the branch. Stop.

## Traps

- **`installPackages` is once per process.** The sweep calls it before `list.sh`, and
  `runScript` calls it again before each `remove.sh`; the second call is a no-op by
  design. Do not add a second install.
- **Do not retry `list.sh`.** A failed list removes nothing and fails the job, which
  is already visible; only removal is retried.
- **`Atomics.wait` with 0 ms returns at once**; that is what keeps the guard fast under
  `TROPIS_REMOVE_RETRY_SECONDS=0`. Do not use `setTimeout`: these commands are
  synchronous.
- **The plan job's `sweep` step must not start failing.** It runs under `set -e`
  semantics only if you add them; a missing `GITHUB_STEP_SUMMARY` in a local run should
  not fail it (`>> "${GITHUB_STEP_SUMMARY:-/dev/null}"`).
- **`branch check` needs the framework's packages for YAML**, which a project has after
  `npm --prefix .tropis ci`: bootstrap and update both run it after that. It is never
  called from the workflow.
- **The repository's own `.github/workflows/` is the installed release.** Do not edit
  it; the guard reads the template.
- `guards/pipeline.test.js` asserts `sweep.steps.slice(0, 2)` equals the
  `branch-remove` job's first two steps; leave the first two steps of both jobs alone.

## Handover report

### Task completion

- **Task 1** — done. `REMOVE_ATTEMPTS` (3) and `REMOVE_RETRY_SECONDS` (30) are exported;
  `removeEnvironment` runs `remove.sh` up to three times through `runScript`, waits with
  `Atomics.wait`, reads `TROPIS_REMOVE_RETRY_SECONDS` when it is all digits, and appends
  the not-removed paragraph to the summary. `branch remove <branch> --summary <file>` is
  accepted; `--summary` with another action or without a file exits 2 with the plan's
  messages. The header comment and the JSDoc of `branchCommand` and `sweepCommand` say
  three times, 30 seconds apart.
- **Task 2** — done. The sweep takes `--dry-run` and `--summary <file>` once each in any
  order, writes the no-`list.sh` paragraph to the summary (still exit 0), and calls
  `installPackages` before `list.sh`, for `--dry-run` too. The workflow's `branch-remove`
  and `branch-sweep` steps pass `--summary "$GITHUB_STEP_SUMMARY"`.
- **Task 3** — done. The plan job's `sweep` step, in plain bash, also writes the
  paragraph to `${GITHUB_STEP_SUMMARY:-/dev/null}` and a `::warning::` line when the slot
  is filled and `list.sh` is absent; the comment above it says so.
- **Task 4** — done. `templates/branch-list.sh` (executable), installed by
  `set-up-project.sh` into `.tropis/templates/`; `branch check [--summary <file>]` as
  specified, async, awaited at the top-level call site; `callsPipeline` extracted from
  `permissionGaps` and shared. Bootstrap Stage 3b has the paragraph.
- **Task 5** — done. `commands/update.md` Stage 8 lists the `branch check` lines.
- **Task 6** — done. Operator guide paragraphs rewritten (the old "so a project with
  `pipeline/branch/` wants `list.sh`" sentence is kept as it was, since the new text
  does not restate it in those words — see Judgment calls); tests added and changed.
- **Task 7** — done; below.

### Verification results

Run on Linux x86_64, git 2.43.0, Node v22.23.5, on commit `07dc9cf`.

- `bash scripts/check-blueprint.sh --guard pipeline` — `Tests: 330 passed, 330 total`;
  `Guard pipeline passed against a clean composed project.`
- `bash scripts/check-blueprint.sh --guard set-up-project` — `Tests: 29 passed, 29
  total`; `Guard set-up-project passed against a clean composed project.`
- Re-break (a), `REMOVE_ATTEMPTS = 1`, throwaway commit dropped: `Tests: 5 failed, 325
  passed`. Failing: *branch remove retries › tries three times, 30 seconds apart*;
  *› succeeds on the third attempt after two failures, saying each retry on stderr*;
  *› exits with the status after three failures and names the environment on the
  summary*; *› waits between attempts*; *branch sweep › goes on to the next name when
  remove.sh fails for one, and exits 1*.
- Re-break (b), `installPackages` call removed from `sweepCommand`, throwaway commit
  dropped: `Tests: 2 failed, 328 passed`. Failing: *branch sweep › runs
  pipeline/install.sh before list.sh*; *branch sweep › removes nothing, never runs
  list.sh and never asks GitHub when the install fails*.
- `bash scripts/check-blueprint.sh` — exit 0; `Self-check passed: every guard caught its
  defect, the clean baseline passed, and the framework repository's own guards passed.`

### Scope

Worktree: `../tropis-branch-net` (made by `isolate-for-plan.sh`, which ran despite the
main checkout being on its cloud-assigned branch), branch
`plan/branch-environment-net-cannot-fail-silently`.

```
 commands/bootstrap.md                |   6 +
 commands/update.md                   |   4 +
 docs/backlog-board/BOARD.md          |  10 +-
 guards/pipeline.test.js              | 282 ++++++++++++++++++++++++++++++++++-
 guards/set-up-project.test.js        |   1 +
 scripts/pipeline.mjs                 | 222 ++++++++++++++++++++++++---
 scripts/set-up-project.sh            |   2 +-
 templates/README.md                  |  21 ++-
 templates/branch-list.sh             |  21 +++
 templates/github/tropis-pipeline.yml |  12 +-
```

`BOARD.md` was regenerated by the commit hook from the new `covers` tags, as the File
Structure allows. This plan file gains the handover report in the handover commit.

### Judgment calls

- **Source worked from:** none outside this repository. The code follows this
  repository's own `readyCommand` (`--summary` parsing), `permissionsReport` (YAML
  through `load-yaml.mjs`) and `installPackages`.
- The paragraph is a constant `NO_LIST_SUMMARY` in `pipeline.mjs`; the workflow step
  carries the same words literally. The guard proves they match transitively: the
  sweep test asserts the script writes `NO_LIST_PARAGRAPH`, and the workflow test
  asserts the step's `run` contains `NO_LIST_PARAGRAPH` and writes exactly it.
- In `sweepCommand` the `GITHUB_REPOSITORY` check stays before the install, as the plan
  places the install after `stageEnv()`.
- `branch check` prints the nothing-missing line only when there are no findings; an
  unparsable workflow counts as a finding. It does not repeat the
  `permissions`-style "no workflow calls the pipeline" case: a filled slot with no
  caller and with `list.sh` prints the nothing-missing line.
- The operator guide's later sentence "is left to the sweep, so a project with
  `pipeline/branch/` wants `list.sh`" is kept: the new text says how to fill `list.sh`
  and that runs warn without it, but not that a lost label leaves the environment to
  the sweep, so removing it would lose that point, and nothing restates it.
- The sweep's install test asserts the whole stdout (install line, then the removal
  line) rather than the order of `list.sh` output, since `list.sh`'s stdout is captured
  as names, not printed; the marker file proves `list.sh` ran after the install.
- `templates/branch-list.sh` is committed executable.

### Tests changed

- *branch sweep › goes on to the next name when remove.sh fails for one, and exits 1*:
  now expects `feature-x` attempted three times in `removed.log` before `feature-z`,
  and, run with `--summary`, the not-removed paragraph naming `feature-x`. Its fixture
  is unchanged. Why: criterion 1, a failed removal is now retried.
- The workflow-shape tests pinning the `branch remove` and `branch sweep` step `run`
  strings now expect `--summary "$GITHUB_STEP_SUMMARY"` (Task 2).
- *branch sweep › names sweep among the actions when the action is unknown*: the
  message now ends `ready, sweep or check` (Task 4).
- `runPipeline` now sets `TROPIS_REMOVE_RETRY_SECONDS: '0'` unless the caller's `env`
  does, so no test waits; every caller's `env` still overrides it.

### What the plan got wrong

Nothing that needed another file. The helper `isolate-for-plan.sh` did not refuse
although the main checkout was on its cloud-assigned branch, not `main`; it read the
plan from `origin/main` and made the worktree as the Repositories table says.

### Outstanding

- The specifying session's review, the backlog item's move to `shipped`, the pull
  request and the merge, as the plan's merge authority says.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (git 2.43.0, Node v22.23.5, Linux x86_64), on the executor's commit `96d7ba5`.

- `bash scripts/check-blueprint.sh --guard pipeline`: `Tests: 330 passed, 330 total`, `Guard pipeline passed against a clean composed project.`
- Re-broken: a throwaway commit setting `REMOVE_ATTEMPTS` to 1, then the same guard: `Tests: 5 failed, 325 passed, 330 total`. The commit was dropped.
- `git diff --stat origin/main...HEAD`: the File Structure files, the plan and the board.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; nothing.

The code, the workflow step, the template and the three documents do what the plan asks. The executor's three judgment calls are sound: the operator guide's sentence on lost labels stays because it says something the new text does not; the shared-text test compares both writers against one constant; and `branch check` with no caller workflow says nothing is missing, which is right for a project on another host. The bootstrap and update edits add one instruction each to a command; they were read against the commands' neighbouring items and not probed separately, since they only run and show a command's output.

### Outstanding disposition

- The review, the move to `shipped`, the pull request and the merge: done here.

### Learnings routed

Nothing generalises beyond this plan: the item's lesson (a safety net that cannot run must say so where people look) is what the plan built.

### Merged because

Every criterion has a test that fails without its code, the full self-check passed on the executor's commit, and the guard passed again here.

### Tests changed

- `guards/pipeline.test.js` (**changes**): the sweep test "goes on to the next name when remove.sh fails for one, and exits 1" now expects `feature-x` tried three times, because a removal is retried (criterion 1); the `branch remove` and `branch sweep` step `run` strings now carry `--summary "$GITHUB_STEP_SUMMARY"` (criterion 1); the usage message ends `sweep or check` (criterion 4). `runPipeline` defaults `TROPIS_REMOVE_RETRY_SECONDS` to `0` so no test waits. Every other expectation is unchanged; the rest of the diff adds tests.
- `guards/set-up-project.test.js` (**adapts**): read on its own, it adds `.tropis/templates/branch-list.sh` to the expected templates and moves no expectation.
