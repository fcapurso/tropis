# A pipeline job with unchanged lock files does not install its packages again — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a project that puts its install in `pipeline/install.sh` has it run once per
job before its first script, and on GitHub a job whose lock files, install script, runner
and Node version are unchanged restores what an earlier job installed and skips the
install.

**Backlog item:** `stage-jobs-restore-installed-packages` in `feature-catalog.yaml` (type
improvement).

**One plan:** what becomes true is one sentence — a pipeline job restores the packages an
earlier job installed from the same lock files and does not install them again.

**Model tier: Medium.** The workflow steps, the guard for them, the operator-guide text
and the decision record are given verbatim; the `pipeline.mjs` code and its tests are
specified as behaviour and checks, and written by the executor.

**Merge authority: parent review.** The specifying session reviews and merges. Stop
after Task 5; do not open a pull request, write a review record or merge.

**Merges after:** sprint-status-shows-an-idle-team-member, a-superseded-pull-request-run-is-cancelled, deciding-and-framework-checks-share-one-job, billed-ci-minutes-per-merged-pull-request

**What the specifying session verified on 2026-12-05, against `origin/main` at `8933312`
(git 2.43, node v22, Linux x86_64, in a Claude Code cloud session):**

- Stages are the project's own scripts: `pipeline.mjs run <stage>` runs
  `pipeline/<stage>.sh` through `runScript(root, script, env)` (`scripts/pipeline.mjs`,
  near line 1142), which is also what runs `pipeline/branch/<action>.sh` (`branchCommand`,
  near line 1104, and `remove.sh` in the sweep near line 1013) and
  `pipeline/staging/reset.sh` and `deploy.sh` (near lines 640 and 657). Nothing in
  `pipeline.mjs` installs packages today; the operator guide (`templates/README.md`,
  *The pipeline*, the paragraph starting "Each stage starts from a shallow checkout")
  tells a stage script to install the product's dependencies itself. So restoring
  `node_modules` alone would save nothing: a stage running `npm ci` deletes it first.
  The install has to move out of the stage scripts to a place the framework can skip.
- `pipeline.mjs` imports only Node built-ins (`node:child_process`, `node:crypto`,
  `node:fs`, `node:os`, `node:path`, …), and stage jobs run it without installing
  `.tropis/`, so a new subcommand must add no import of a package.
- `templates/github/tropis-pipeline.yml` jobs whose steps run
  `pipeline.mjs run|branch|staging`: `sanity`, `unit`, `integration`, `end-to-end`,
  `branch-create`, `end-to-end-deployed`, `deploy`, `branch-remove`, `branch-sweep`.
  `templates/github/tropis-staging.yml`: `stages`, `deploy`.
  `templates/github/tropis-framework-checks.yml`: `checks` (`run framework`, which runs
  `pipeline/framework.sh` through `runScript` when it exists). `plan` and `gate` run none
  of these; `framework` in the pipeline and in staging is a call with no steps. Every one
  of the eleven listed jobs has exactly one `actions/setup-node@v7` step.
- `actions/cache`, read from its `v6` tag on 2026-12-05 (`README.md`, `action.yml`):
  `v6` is the newest major tag; `path` takes a list, one per line, and expands `~`;
  output `cache-hit` is `'true'` only on an exact match of `key`; the post step saves
  only when there was no exact hit, and only when the job succeeded
  (`post-if: "success()"`). With no `restore-keys`, a miss restores nothing.
- GitHub-hosted runners set `RUNNER_OS`, `RUNNER_ARCH` and `ImageOS` in every step's
  environment, and give each step's `$GITHUB_ENV` file: a line `NAME=value` appended to it
  sets `NAME` for every later step of the job. (GitHub Actions documentation, default
  environment variables and workflow commands; `ImageOS` is set by the runner images.)
- `guards/framework-checks-workflow.test.js` holds the npm-cache cases from the previous
  plan (`docs/superpowers/plans/2026-11-15-stage-jobs-restore-npm-from-a-cache.md`),
  which this plan leaves in place. `guards/pipeline.test.js` *run, gate and commands*
  runs the CLI through a `runPipeline(root, args)` helper on temporary git repositories.
- Neither guard is installed into projects; both run in the self-check.
- No backlog item is in `building`, so the claim's overlap check found nothing.

**Decided by the specifying session:**

1. **The install moves to `pipeline/install.sh`.** `pipeline.mjs` runs it once per job,
   immediately before the first project script it runs (in `runScript`), with that
   script's environment, unless the packages are ready. Without `install.sh` nothing
   changes. Locally it runs too, so a stage behaves the same on a developer's machine.
2. **"Ready" is one variable, `TROPIS_PACKAGES_READY=true`.** The workflow sets it on an
   exact cache hit. `pipeline.mjs` sets it after `install.sh` succeeds — in its own
   process, and, when `GITHUB_ENV` names a file, by appending
   `TROPIS_PACKAGES_READY=true` there — so a job that calls `pipeline.mjs` twice
   (`end-to-end-deployed`: `branch deploy`, then `run end-to-end`) installs once.
3. **What is kept:** the `node_modules` beside every committed `package-lock.json` or
   `npm-shrinkwrap.json`, outside `.tropis/` and outside any `node_modules/`, plus each
   path the project lists in `pipeline/keep.txt`. **The key:**
   `tropis-packages-<RUNNER_OS>-<RUNNER_ARCH>[-<ImageOS>]-node<exact Node version>-<sha256>`,
   the hash taken over `install.sh`, every such lock file, `keep.txt` and each version
   file `keep.txt` names. No `restore-keys`: a changed lock file restores nothing and
   installs from scratch.
4. **Nothing to key on keeps nothing.** No `install.sh`, or an `install.sh` with no lock
   file and no `keep.txt` line: `keep` prints `key=` and the cache step is skipped.
5. **`pipeline/keep.txt`** holds one tool per line: its path, whitespace, and the file its
   version is read from, relative to the project root (`~/.cache/ms-playwright
   package-lock.json`). Blank lines and lines starting `#` are ignored. A line that is not
   two fields, or whose version file does not exist, fails `keep` naming the line: a
   misconfiguration shows on the run.
6. **The npm download cache stays.** On a miss it still speeds the install.
7. **Written out in each job**, as the npm cache was: no anchor, no composite action.
8. **Decision record FW-090** (Task 4), because it chooses between real alternatives and
   changes where a project installs.

---

## Delivers

stage-jobs-restore-installed-packages

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-installed-packages -b plan/stage-jobs-restore-installed-packages origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency, and no import of a package in `scripts/pipeline.mjs`.** Do not
  lower, skip or delete a guard or a test.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the claim set them)

1. A stage job whose lock files, runner and Node version are unchanged since a run that
   saved them starts with its packages installed, and its stage does not install them
   again.
2. A changed lock file installs from scratch, as today.
3. A project with no lock file runs as today, without failing.
4. A project can name another installed tool to keep the same way, with the file its
   version is read from.

| Criterion | Evidence this plan produces |
|---|---|
| 1 | `pipeline.test.js` *installed packages*: `keep` gives the same key for unchanged inputs; `run` skips `install.sh` when ready; the workflow guard holds the cache and the ready variable in every job. The restore on a real run is observed after a release is installed. |
| 2 | *installed packages*: a changed lock file changes the key; the workflow guard holds that no step has `restore-keys`. |
| 3 | *installed packages*: no `install.sh`, and `install.sh` with no lock file, print `key=`; `run` without `install.sh` runs the stage as before. |
| 4 | *installed packages*: a `keep.txt` path is in `paths`, and a change to its version file changes the key. |

## The change

### 1. `scripts/pipeline.mjs`

**a. `keep` subcommand.** `node .tropis/scripts/pipeline.mjs keep`, run from anywhere in
the project (resolve the root as the other subcommands do, `projectRoot()`; outside a
repository, the same `pipeline: not a git repository` error and exit 1). Prints, for
`$GITHUB_OUTPUT`:

```
key=<key>
paths<<TROPIS_KEEP_EOF
<one path per line>
TROPIS_KEEP_EOF
```

or, when nothing is kept, the single line `key=` and a reason on stderr (`keep: no
pipeline/install.sh, nothing kept` or `keep: no lock file and no pipeline/keep.txt line,
nothing kept`). Exit 0 in both cases.

- Lock files: `git ls-files -z` in the root, keeping paths whose last segment is
  `package-lock.json` or `npm-shrinkwrap.json`, that do not start with `.tropis/` and
  have no `node_modules` segment. Sorted. Each gives the path `<dir>/node_modules`, or
  `node_modules` for the root.
- `pipeline/keep.txt`, when it exists: each line that is not blank and does not start
  with `#` (after trimming) splits on whitespace into exactly two fields, `<path>
  <version-file>`. Otherwise exit 1 with `keep: pipeline/keep.txt line <n>: expected a
  path and the file its version is read from`. A version file missing from the root:
  exit 1 with `keep: pipeline/keep.txt line <n>: no file <version-file>`. Each path is
  appended to the paths as written, in file order, after the `node_modules` paths.
- Key: `tropis-packages-${os}-${arch}${image ? `-${image}` : ''}-node${process.versions.node}-${hash}`,
  where `os`, `arch`, `image` are `RUNNER_OS`, `RUNNER_ARCH`, `ImageOS` from the
  environment, falling back to `process.platform`, `process.arch` and nothing; and
  `hash` is the hex SHA-256 of, in this order, for `pipeline/install.sh`, each lock file
  (sorted), `pipeline/keep.txt` (when it exists) and each version file (in `keep.txt`
  order): the text `file:<relative path>\n`, then the file's bytes, then `\n`.
- Export the pure part, `keepPlan({ installScript, lockFiles, keepText, read, env, node })`
  or a shape of your choosing, if it makes the tests simpler; the CLI tests below are
  required either way.

**b. The install before the first script.** In `runScript(root, script, env)` (or a
wrapper every one of its callers goes through), before running `script`:

- If `pipeline/install.sh` does not exist, or the packages are ready, run `script` as
  today. Ready means `process.env.TROPIS_PACKAGES_READY === 'true'` or a module-level
  flag set after an install in this process. When skipped because ready (and
  `install.sh` exists), print `install: packages ready, pipeline/install.sh not run` to
  stdout once per process.
- Otherwise print `install: pipeline/install.sh`, run `bash pipeline/install.sh` with
  `cwd: root`, the same `env` and `stdio: 'inherit'`. On a non-zero exit, write
  `install: pipeline/install.sh failed` to stderr and return its status without running
  `script`. On success set the module flag, and when `process.env.GITHUB_ENV` names a
  file, append `TROPIS_PACKAGES_READY=true\n` to it. Then run `script`.

**c. `commands`.** In `commandList()`, directly after the two `permissions` lines, add:

```
'# In each job that runs a stage, before it, where the host keeps files between jobs. Prints key= and paths for the host\'s cache; on an exact hit, set TROPIS_PACKAGES_READY=true for the steps after it.',
'node .tropis/scripts/pipeline.mjs keep',
```

**d.** Add `keep` wherever the file lists its subcommands for a usage or unknown-command
message, if it has such a list.

### 2. The workflows

In every job listed under *What the specifying session verified* (nine in
`tropis-pipeline.yml`, two in `tropis-staging.yml`, `checks` in
`tropis-framework-checks.yml`), insert directly after the job's `actions/setup-node@v7`
step, at the same indentation as the other steps:

```yaml
      - id: keep
        run: node .tropis/scripts/pipeline.mjs keep >> "$GITHUB_OUTPUT"
      - id: kept
        if: ${{ steps.keep.outputs.key != '' }}
        uses: actions/cache@v6
        with:
          path: ${{ steps.keep.outputs.paths }}
          key: ${{ steps.keep.outputs.key }}
      - if: ${{ steps.kept.outputs.cache-hit == 'true' }}
        run: echo "TROPIS_PACKAGES_READY=true" >> "$GITHUB_ENV"
```

Leave `plan` and `gate` exactly as they are. Change no other step.

Extend the comment above `jobs:` in each file. In `tropis-pipeline.yml` append:

```yaml
# Installed packages: each job that runs a project script restores what
# pipeline/install.sh installed, keyed on the project's lock files, install.sh,
# pipeline/keep.txt, the runner and the Node version (pipeline.mjs keep), and on an
# exact hit sets TROPIS_PACKAGES_READY so install.sh does not run. No restore-keys: a
# changed lock file installs from scratch.
```

In `tropis-staging.yml` and `tropis-framework-checks.yml` append:

```yaml
# Installed packages: as in tropis-pipeline.yml.
```

### 3. The workflow guard

Append to `guards/framework-checks-workflow.test.js`, after its last `describe`, and add
one paragraph to its opening comment: "Also: every job in the three shipped workflows that
runs a project script restores the installed packages right after setting up Node, and
sets TROPIS_PACKAGES_READY only on an exact hit; plan and gate do not."

```js
const PROJECT_SCRIPT = /pipeline\.mjs (run|branch|staging)\b/;
const KEEP_STEPS = [
  { id: 'keep', run: 'node .tropis/scripts/pipeline.mjs keep >> "$GITHUB_OUTPUT"' },
  {
    id: 'kept',
    if: "${{ steps.keep.outputs.key != '' }}",
    uses: 'actions/cache@v6',
    with: { path: '${{ steps.keep.outputs.paths }}', key: '${{ steps.keep.outputs.key }}' },
  },
  {
    if: "${{ steps.kept.outputs.cache-hit == 'true' }}",
    run: 'echo "TROPIS_PACKAGES_READY=true" >> "$GITHUB_ENV"',
  },
];
const allJobs = () =>
  workflows.flatMap((name) =>
    Object.entries(parse(name).jobs).map(([job, body]) => ({ name, job, steps: body.steps ?? [] })),
  );

describe('the installed packages in the shipped workflows', () => {
  it('are restored right after setup-node in every job that runs a project script', () => {
    const runners = allJobs().filter(({ steps }) => steps.some((s) => PROJECT_SCRIPT.test(String(s.run ?? ''))));
    expect([...new Set(runners.map((r) => r.name))].sort()).toEqual([...workflows].sort());
    for (const { name, job, steps } of runners) {
      const where = `${name} ${job}`;
      const at = steps.findIndex((s) => /^actions\/setup-node@/.test(s.uses ?? ''));
      expect({ where, steps: steps.slice(at + 1, at + 4) }).toEqual({ where, steps: KEEP_STEPS });
    }
  });

  it('are not restored in a job that runs no project script', () => {
    for (const { name, job, steps } of allJobs()) {
      if (steps.some((s) => PROJECT_SCRIPT.test(String(s.run ?? '')))) continue;
      const where = `${name} ${job}`;
      expect({ where, keep: steps.some((s) => s.id === 'keep' || /^actions\/cache@/.test(s.uses ?? '')) })
        .toEqual({ where, keep: false });
    }
  });

  it('never restores from a partial key', () => {
    for (const { name, job, steps } of allJobs()) {
      for (const step of steps) {
        expect({ where: `${name} ${job}`, restoreKeys: step.with?.['restore-keys'] })
          .toEqual({ where: `${name} ${job}`, restoreKeys: undefined });
      }
    }
  });
});
```

`workflows` and `parse` are defined earlier in the file by the npm-cache cases; reuse
them. If either name differs, use the file's own and say so in the handover.

### 4. The CLI tests

Add `describe('installed packages', …)` to `guards/pipeline.test.js`, using the file's
`repository()`, `write()`, `commit()` and `runPipeline()` helpers. Each case commits
what it writes (lock files are found through `git ls-files`). Pass the environment
explicitly where a case depends on it (`RUNNER_OS`, `RUNNER_ARCH`, `ImageOS`,
`TROPIS_PACKAGES_READY`, `GITHUB_ENV`), and make sure an inherited
`TROPIS_PACKAGES_READY` or `GITHUB_ENV` from the machine running the tests cannot leak
in. If `runPipeline` cannot take an environment, extend it with an optional one
without changing existing callers. Cases, each a separate `it`:

1. No `pipeline/install.sh`: `keep` prints exactly `key=\n`, exit 0.
2. `install.sh` and no lock file, no `keep.txt`: `key=\n`, exit 0.
3. `install.sh`, `package-lock.json` at the root, `web/package-lock.json`,
   `.tropis/package-lock.json` and `vendor/node_modules/x/package-lock.json`: exit 0; the
   key starts `tropis-packages-Linux-X64-ubuntu24-node<process.versions.node>-` with
   `RUNNER_OS=Linux`, `RUNNER_ARCH=X64`, `ImageOS=ubuntu24`; `paths` is exactly
   `node_modules` and `web/node_modules`, in the heredoc shape above.
4. The key is the same on a second run with nothing changed, and the same after a commit
   changing an unrelated file; it differs after `web/package-lock.json` changes, after
   `install.sh` changes, and with `ImageOS=ubuntu22`.
5. `keep.txt` with a comment line, a blank line and `~/.cache/ms-playwright
   browsers.txt` (and a committed `browsers.txt`): `~/.cache/ms-playwright` is the last
   of the `paths`, and changing `browsers.txt` changes the key.
6. `keep.txt` line `~/.cache/tool` (one field): exit 1, stderr names `line 1`.
   `keep.txt` line `~/.cache/tool missing.txt`: exit 1, stderr names `no file missing.txt`.
7. `run unit` with `pipeline/install.sh` writing `install` to a file `order.txt` and
   `pipeline/unit.sh` appending `unit` to it: `order.txt` reads `install` then `unit`;
   stdout has `install: pipeline/install.sh`; with `GITHUB_ENV` set to a temporary file,
   that file then contains `TROPIS_PACKAGES_READY=true`.
8. The same with `TROPIS_PACKAGES_READY=true`: `order.txt` holds only `unit`; stdout has
   `install: packages ready, pipeline/install.sh not run`.
9. `install.sh` that exits 3: `run unit` exits 3, `unit.sh` did not run, stderr has
   `install: pipeline/install.sh failed`.
10. No `install.sh`: `run unit` runs `unit.sh`, and stdout has no line starting `install:`.

### 5. The operator guide

In `templates/README.md`, *The pipeline*, replace the paragraph

```
Each stage starts from a shallow checkout of the commit, with no submodules and no ref
for the base branch. The framework stage has `.tropis/` installed; the other stages have
nothing installed. A stage script that reads git history, such as a file as it stands on
the main branch, fetches that history first; one that needs submodules or the product's
dependencies fetches and installs them first.
```

with

```
Each stage starts from a shallow checkout of the commit, with no submodules and no ref
for the base branch. The framework stage has `.tropis/` installed. A stage script that
reads git history, such as a file as it stands on the main branch, fetches that history
first; one that needs submodules fetches them first.

Put the commands that install the product's dependencies in `pipeline/install.sh`, not
in each stage's script. It runs once in a job, before the first of your scripts that job
runs — a stage, `pipeline/branch/` or `pipeline/staging/` — and locally before the stage
you run. On GitHub a job keeps what it installed: the `node_modules` beside each
committed `package-lock.json` or `npm-shrinkwrap.json` outside `.tropis/`. A later job
restores it when those lock files, `pipeline/install.sh`, the runner and the Node
version are all unchanged, and then `pipeline/install.sh` does not run; a changed lock
file installs from scratch. To keep another installed tool the same way, such as the
browsers a test runner downloads, add a line to `pipeline/keep.txt`: its path, a space,
and the file its version is read from, as in `~/.cache/ms-playwright package-lock.json`.
A change to that file installs it again. `node .tropis/scripts/pipeline.mjs keep` prints
what a job keeps and its key. Without `pipeline/install.sh` nothing is kept, and each
stage installs what it needs itself, as before.
```

### 6. The decision record

Append to `framework/DECISIONS.md` (if FW-090 is taken on `origin/main` when you get
there, use the next free number and say so in the handover):

```
## FW-090: A job restores what pipeline/install.sh installed and skips the install

**Date:** 2026-12-05 · **Status:** Accepted; built by the backlog item
`stage-jobs-restore-installed-packages`.

**Decision:** A project puts its install in `pipeline/install.sh`. `pipeline.mjs` runs it
once per job, before the first project script, unless `TROPIS_PACKAGES_READY` is
`true`. Each job of the shipped workflows that runs a project script restores, with
`actions/cache` and no restore keys, the `node_modules` beside each committed npm lock
file outside `.tropis/` and each path in `pipeline/keep.txt`, under a key of the runner,
the image, the exact Node version and a hash of `install.sh`, the lock files, `keep.txt`
and the version files it names; an exact hit sets `TROPIS_PACKAGES_READY`.

**Context:** The npm download cache (`stage-jobs-restore-npm-from-a-cache`) saves the
fetch but not the install, which still takes most of a minute in each stage job of each
code run. The install was the stage scripts' own business, and a stage that runs
`npm ci` deletes `node_modules` first, so restoring it alone would save nothing: the
framework has to know where the install is, to skip it.

**Alternatives considered:** a variable the stage scripts read to decide whether to
install, which leaves every project to write the same condition into every script and
runs the install inside the stage's own time; restoring with restore keys and running the
install anyway, which `npm ci` turns back into a full install; a separate install step in
each job, which the developer's local run of a stage would not have; keeping
`node_modules` without `install.sh` in the key, which would keep a stale install when the
commands change but the lock files do not.

**Consequences:** A project gains nothing until it moves its install into
`pipeline/install.sh`, and a project that does not runs as before. Locally, a stage runs
`install.sh` first. A failed job saves nothing, and concurrent jobs that miss each
install and race to save one entry, of which the first wins. The image is in the key,
so a runner image upgrade installs once more.
```

## Traps

- **The self-check reads `HEAD` only.** Commit before each run.
- **Run one guard alone with `bash scripts/check-blueprint.sh --guard <name>`**, from
  committed `HEAD`, e.g. `--guard pipeline` and `--guard framework-checks-workflow`.
- **`npm --prefix .tropis test` runs the installed release's checks, not this source.**
  It must stay green; it shows nothing of this change.
- **Do not edit `.github/workflows/`.** Those are this repository's installed copies.
- **`pipeline.test.js` is long and slow**; while iterating, `-t "installed packages"`
  through `--guard` is not available, so run it from a stage if you need speed: run the
  self-check once so `.self-check/` exists, then
  `S=$(mktemp -d) && git archive HEAD | tar -x -C $S && echo '{"type":"module"}' > $S/package.json && cp $S/templates/framework-jest.config.js $S/jest.config.js && ln -s "$PWD/.self-check/node_modules" $S/node_modules`
  and from `$S`: `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/pipeline.test.js -t "installed packages"`.
  Rebuild the stage after each commit. The `--guard` run is the one that counts.
- **The heredoc delimiter in `keep`'s output must not appear in a path.** It cannot for
  `node_modules` paths; refuse a `keep.txt` path equal to `TROPIS_KEEP_EOF` only if you
  think it worth a line — not required.
- **Test environment leakage.** These tests may themselves run inside GitHub Actions,
  where `GITHUB_ENV`, `RUNNER_OS` and `ImageOS` are set: build each case's environment
  explicitly, deleting `GITHUB_ENV` and `TROPIS_PACKAGES_READY` unless the case sets them.
- **Plans this one merges after reshape the same jobs.** `deciding-and-framework-checks-share-one-job`
  and `a-superseded-pull-request-run-is-cancelled` change `tropis-pipeline.yml`,
  `pipeline.mjs` and these guards. You start from `origin/main` as it is; the job list in
  *What the specifying session verified* is as of `8933312`. If your base already
  carries one of them and the job set differs, the rule stands: every job whose steps
  run `pipeline.mjs run|branch|staging` gets the three steps right after its setup-node
  step, and no other job does. Apply it to the jobs as they are, and say so in the
  handover.
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | `keep` subcommand, the install before the first script, the `commands` lines |
| `guards/pipeline.test.js` | `installed packages` cases; `runPipeline` takes an environment if needed |
| `templates/github/tropis-pipeline.yml` | three steps in nine jobs, a comment |
| `templates/github/tropis-staging.yml` | three steps in two jobs, a comment |
| `templates/github/tropis-framework-checks.yml` | three steps in `checks`, a comment |
| `guards/framework-checks-workflow.test.js` | three cases, one paragraph of its opening comment |
| `templates/README.md` | *The pipeline*: one paragraph replaced by two |
| `framework/DECISIONS.md` | FW-090 |
| `docs/superpowers/plans/2026-12-05-stage-jobs-restore-installed-packages.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output. The backlog item's move to `shipped` is the reviewing session's (FW-089).

Doc closeout, decided by the specifying session: the operator guide and FW-090 are the
closeout. No rule (the guide is where a project author reads what goes in `pipeline/`).
The product README is refreshed at `/release`. A release-note line is the developer's at
`/release`.

## Tasks

### Task 0 — Setup in the worktree

`npm --prefix .tropis ci`, then `git status --porcelain` (expected: nothing), then
`bash scripts/check-blueprint.sh` (expected: last line starts `Self-check passed`).
Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The workflow guard, red first

Append the guard from *3. The workflow guard*. Commit. Run
`bash scripts/check-blueprint.sh --guard framework-checks-workflow`. Expected: the npm
cache cases pass; `are restored right after setup-node …` fails (its first diff names a
job with steps that are not `KEEP_STEPS`); `are not restored …` and `never restores …`
pass. Paste the `Tests:` line. Then make *2. The workflows*. Commit. Run the guard again:
all pass. Paste the `Tests:` line. Also run `--guard pipeline` and paste its `Tests:`
line: the *GitHub workflow* cases must still pass.

Red check, in a throwaway commit dropped after (`git reset --hard HEAD~1`): delete the
`if:` line from the `kept` step of `tropis-staging.yml` `deploy`. The guard fails naming
`tropis-staging.yml deploy`. Paste the line.

### Task 2 — `keep`, red first

Write cases 1–6 of *4. The CLI tests*. Commit. Run them (stage or `--guard pipeline`):
they fail because `keep` is an unknown command. Paste the `Tests:` line. Implement
*1a*, *1c* and *1d*. Commit. Run again: they pass. Paste the `Tests:` line.

### Task 3 — The install, red first

Write cases 7–10. Commit. Run: 7, 8 and 9 fail, 10 passes. Paste the `Tests:` line.
Implement *1b*. Commit. Run `--guard pipeline`: everything passes. Paste the `Tests:`
line.

### Task 4 — Guide and decision

Make *5* and *6*. Commit.

### Task 5 — Verification and handover

1. Everything committed: `npm --prefix .tropis test` (paste the `Tests:` line),
   `bash scripts/check-blueprint.sh` (paste the last line), and
   `git diff --stat origin/main...HEAD` (paste it; every file in *File Structure*).
2. Read your own diff for private material (names, home paths outside `/home/user`,
   hostnames).
3. Append `## Handover report` to this plan with the six sections the planning rule
   names: Task completion, Verification results (each command, its output, and the tool,
   version, operating system and architecture — never the computer's name), Scope,
   Judgment calls, What the plan got wrong, Outstanding (say the change has no screen,
   so there is no developer check, and that a restore on a real run is observed after a
   release carrying this is installed in a project that has `pipeline/install.sh`).
   Commit, and run the self-check again on that commit.
4. `git push -u origin plan/stage-jobs-restore-installed-packages`. **Do not open a pull
   request**, write a review record, set auto-merge or merge. Leave the worktree in
   place.

## Handover report

### Task completion

- **Task 0** — done. Worktree from `isolate-for-plan.sh`, `npm --prefix .tropis ci`, tree
  clean, baseline self-check passed on `8930757`.
- **Task 1** — done: guard appended (red, 1 failed), workflows changed (green), red check
  on `tropis-staging.yml deploy` run in a throwaway commit and dropped. The *GitHub
  workflow* cases of `pipeline.test.js` went red on the workflow change; fixed in their
  own commit (see *What the plan got wrong*).
- **Task 2** — done: cases 1–6 red, then `keep` (1a), the `commands` lines (1c); 1d
  needed nothing (below). Green.
- **Task 3** — done: cases 7–10, 7–9 red and 10 green; then 1b; full `--guard pipeline`
  green.
- **Task 4** — done: operator guide paragraph replaced by the two given; FW-090 appended
  (the number was free on `origin/main`).
- **Task 5** — done: checks below, diff read for private material (nothing found),
  this report, self-check re-run on its commit, branch pushed. No pull request.

### Verification results

All run with git 2.43.0, Node v22.23.5, on Linux x86_64, in a Claude Code cloud session.

- Task 0, `bash scripts/check-blueprint.sh` on `8930757`: `Self-check passed: every guard
  caught its defect, the clean baseline passed, and the framework repository's own guards
  passed.`
- Task 1, guard red (`453b7c4`), `--guard framework-checks-workflow`:
  `Tests:       1 failed, 6 passed, 7 total` — the failure is *are restored right after
  setup-node in every job that runs a project script*, first diff `"where":
  "tropis-pipeline.yml sanity"`.
- Task 1, after the workflows (`c62c19f`): `Tests:       7 passed, 7 total`.
- Task 1, `--guard pipeline` on `c62c19f`: `Tests:       3 failed, 234 passed, 237 total`
  — *GitHub workflow › gives each stage its own job…*, *› tests the pull request's own
  deployed commit…*, *› runs every stage between framework and deploy on the commit it
  deploys to staging*, each because it took a job's first `run` step (now `keep`). After
  `cf5c322` they pass (see the full run below).
- Task 1, red check (throwaway commit `8dff325`, dropped): `Tests:       1 failed, 6
  passed, 7 total`, failing *are restored right after setup-node…* with the diff
  `-       "if": "${{ steps.keep.outputs.key != '' }}",` under `"id": "kept"`. The jest
  diff does not print the `where` line, because `where` matched (see *What the plan got
  wrong*); the only `if:` removed was the one in `tropis-staging.yml deploy`.
- Task 2, red (`86c5aa3`, stage run of `-t "installed packages"`):
  `Tests:       6 failed, 237 skipped, 243 total`.
- Task 2, green (`feat` commit adding `keep`): `Tests:       237 skipped, 6 passed, 243 total`.
- Task 3, red (cases 7–10 committed): `Tests:       3 failed, 237 skipped, 7 passed, 247
  total` — the three failures are cases 7, 8 and 9; case 10 passes.
- Task 3, green, `bash scripts/check-blueprint.sh --guard pipeline`:
  `Tests:       247 passed, 247 total`.
- Task 5, `npm --prefix .tropis test`: `Tests:       245 passed, 245 total` (14 suites).
- Task 5, `bash scripts/check-blueprint.sh` on `ad75701`: `Self-check passed: every guard
  caught its defect, the clean baseline passed, and the framework repository's own guards
  passed.` Re-run on this report's commit: see the line after the push, in the executor's
  final reply.
- Task 5, `git diff --stat origin/main...HEAD` before this report:

  ```
   framework/DECISIONS.md                       |  33 ++++++
   guards/framework-checks-workflow.test.js     |  53 +++++++++
   guards/pipeline.test.js                      | 162 ++++++++++++++++++++++++++-
   scripts/pipeline.mjs                         | 129 ++++++++++++++++++++-
   templates/README.md                          |  21 +++-
   templates/github/tropis-framework-checks.yml |  11 ++
   templates/github/tropis-pipeline.yml         |  95 ++++++++++++++++
   templates/github/tropis-staging.yml          |  21 ++++
   8 files changed, 516 insertions(+), 9 deletions(-)
  ```

### Scope

Every file in the diff stat is in *File Structure*, plus this plan file for the report.
Worktree used: `/home/user/tropis-installed-packages` (sibling of the main checkout), on
`plan/stage-jobs-restore-installed-packages` from `origin/main` at `8930757`. The base
carries none of the plans this one merges after (they were claimed, not merged), so the
job set was the one the plan lists: nine jobs in `tropis-pipeline.yml`, two in
`tropis-staging.yml`, `checks` in `tropis-framework-checks.yml`. `origin/main` has since
moved to `947e269` with two backlog claims that touch none of these files.

### Judgment calls

- **The CLI tests use a local `runClean` helper** inside `describe('installed packages')`
  rather than extending `runPipeline`: `runPipeline` merges onto `process.env` and cannot
  delete a variable, and the cases must drop an inherited `GITHUB_ENV`,
  `TROPIS_PACKAGES_READY`, `RUNNER_OS`, `RUNNER_ARCH` and `ImageOS`. Existing callers are
  untouched.
- **`keepPlan` is exported** (pure: takes the lock-file list, `keep.txt` text and a
  reader) and `keepCommand` does the I/O. A version file that is a directory counts as
  missing (`no file …`), rather than throwing.
- **After an install, the process does not also print the "packages ready" line** for
  later scripts in the same process; it prints that line once per process only when it
  skipped the install.
- **1d needed nothing:** the file's unknown-command message is `pipeline: unknown
  command` and lists no subcommands.
- **`pipeline/branch/list.sh` does not trigger the install.** `branch sweep` runs it
  through its own `spawnSync`, not `runScript`, and the plan names `runScript`; the
  sweep's `remove.sh` does go through `runScript`. If a project's `list.sh` needs its
  packages, that is a follow-up.
- **The framework stage installs too** when `pipeline/framework.sh` exists, since it
  goes through `runScript`, as the plan's job list implies (`checks` gets the cache).
- No named outside source; written against this repository's own names.

### What the plan got wrong

- **"the *GitHub workflow* cases must still pass" after Task 1 could not hold as
  written.** Three of them (`guards/pipeline.test.js`, near lines 3047, 3240, 3315)
  select a job's project command as its first `run` step, which is now the `keep` step.
  Fixed in its own commit (`cf5c322`) with an `isProjectRun` filter that skips the `keep`
  and `TROPIS_PACKAGES_READY` steps; they still assert the same commands. The file was
  already in *File Structure*.
- **The red check's expected output "The guard fails naming `tropis-staging.yml
  deploy`"** does not appear: Jest's deep-equality diff prints only the differing lines,
  and `where` is equal on both sides, so the job name is not in the output. The failure
  is still the one intended (the missing `if:` line in the `kept` step, the only failure).

### Outstanding

- The change has no screen, so there is no developer check.
- A restore on a real run is observed only after a release carrying this is installed in
  a project that has `pipeline/install.sh`; this repository runs its installed release.
- The backlog item's move to `shipped` is the reviewing session's (FW-089).

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22.23.5 on Linux x86_64, in a Claude
Code cloud session, on the branch's `81ee0b1`:

- `bash scripts/check-blueprint.sh --guard framework-checks-workflow`:
  `Tests:       7 passed, 7 total`.
- `bash scripts/check-blueprint.sh --guard pipeline`: `Tests:       247 passed, 247 total`.
- Planted defect, not one of the executor's: `installPackages` made to ignore
  `TROPIS_PACKAGES_READY`, in a throwaway commit since dropped. `--guard pipeline`:
  `Tests:       1 failed, 246 passed, 247 total`.
- The diff read against *The change*: `keep`, `keepPlan` and the install in `runScript`
  behave as specified; the three steps sit right after setup-node in nine pipeline jobs,
  both staging jobs and `checks`, and nowhere else; no `restore-keys`.
- The full self-check is left to this repository's required check, which runs
  `bash scripts/check-blueprint.sh` on the rebased commit before anything merges; the
  executor's run on `81ee0b1` passed.

### Found

- The executor's commit `cf5c322`, which lets three existing *GitHub workflow* cases
  read past the new steps, is mechanical and keeps what those cases assert; the plan
  should have foreseen it. Accepted.
- Public exposure: the diff was read for private material; nothing found.

### Outstanding disposition

- `pipeline/branch/list.sh` does not run `install.sh` first, since `branch sweep` runs it
  outside `runScript`: no backlog item. Nothing shows a `list.sh` that needs the
  product's packages, and the operator guide says the install precedes "the first of your
  scripts that job runs", which the sweep's `remove.sh` still gets.
- The restore on a real run: recorded on the shipped item's comment; nothing shows it
  before a release carrying this is installed in a project with `pipeline/install.sh`.
  A run that shows otherwise is a bug against this item.
- A release-note line: the developer's at `/release`. It needs to tell adopters to move
  their install into `pipeline/install.sh`, or they gain nothing.

### Learnings routed

None generalises beyond what the plan's Traps already say. The point that restoring
`node_modules` is worthless while a stage runs `npm ci` is in FW-095 and the operator
guide, where a project author reads it.

### Merged because

A project that installs in `pipeline/install.sh` now has every shipped job that runs its
scripts restore the install under an exact key of its lock files, install script, kept
tools, runner and Node version, and skip the install on a hit; without `install.sh`
nothing changes. The guards hold each part and go red when one is removed.

### Rebase before merge

Rebased by the reviewing session on `origin/main` after the four plans this one merges
after had shipped. Conflicts and how they were resolved:

- `templates/github/tropis-pipeline.yml`, the comment above `jobs:`: both kept.
- `guards/pipeline.test.js`: the `cancelled-create` cases and `isProjectRun`, both
  additions, both kept.
- `scripts/pipeline.mjs`, `commandList()`: the `keep` lines kept above the framework
  lines as they now read on `main`.
- `framework/DECISIONS.md`: FW-090 to FW-094 had landed, so this item's record is
  FW-095.
- `docs/backlog-board/bands.yaml` and `BOARD.md`: `main` now keeps a shipped item's band
  block with `seen: shipped`, so the block stays with that status instead of being
  removed, and the board is rebuilt.

One change beyond the conflicts, as the plan's *Traps* says for a reshaped job set:
`deciding-and-framework-checks-share-one-job` moved the framework stage into `plan`, so
`plan` now runs a project script and gets the three steps after its setup-node step, and
that plan's step-order case lists them. The resolution is mechanical; it is reviewed by
the required check on the rebased commit.

The restore in `plan` runs even on a push where the plan skips the framework stage, on
the job every run waits for. Whether to restore there only when the framework stage runs
is a design question, captured as a backlog idea of its own
(`plan-job-restores-packages-only-for-the-framework-stage`), not a change to this item.
