# A job on a self-hosted runner installs its packages fresh — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** on a self-hosted runner, no job of the four workflows Tropis ships restores or
saves GitHub's package caches — setup-node's npm cache, its automatic cache included,
and the installed packages `pipeline.mjs keep` keys — and the keep step's log says so
and why. On a GitHub-hosted runner every cache input evaluates exactly as today.

**Backlog item:** `self-hosted-runners-install-packages-fresh` in `feature-catalog.yaml`
(type improvement). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a job on a self-hosted runner installs
its packages fresh instead of downloading GitHub's cache.

**Model tier: Small.** Every workflow, code, guard and prose change is given verbatim;
the executor places it and runs the checks.

**Merge authority: self-merge on the criteria below**, by the specifying session after
its review. The executor stops after Task 5: no pull request, no edit of
`feature-catalog.yaml` or `docs/backlog-board/bands.yaml`, no merge.

**No manual check is owed:** nothing has a screen. The runner condition is read from
GitHub's documented `runner.environment` and `RUNNER_ENVIRONMENT`; the guards hold every
job to it.

## Why

Measured by the developer on a private adopting project whose jobs run on self-hosted
Linux arm64 runners (61 jobs):

- `actions/cache` restoring the kept `node_modules` (about 162 MB compressed): 64 s on
  average, 182 s at most, about a third of all job time. The time is the download, at
  about 3 MB/s over the runner owner's own internet connection, not the unpacking.
- setup-node's npm cache: about 19 s to restore and 8 s to save after the job.
- A fresh `npm ci` on the same runner with no cache at all: 53 s.

On GitHub's machines the cache is fast and stays as it is.

**Chosen:** the runner decides, with no setting. Each setup-node step's `cache` input
gains `runner.environment != 'self-hosted' &&` in front, each setup-node step gains
`package-manager-cache: ${{ runner.environment != 'self-hosted' }}` (setup-node turns on
an automatic npm cache when `package.json` names npm in `packageManager`, even with
`cache` empty), and `keepPlan` in `scripts/pipeline.mjs` returns no key when
`RUNNER_ENVIRONMENT` is `self-hosted`. With no key the `kept` step (`if: ${{
steps.keep.outputs.key != '' }}`) is skipped, so `actions/cache` neither restores nor
saves, `TROPIS_PACKAGES_READY` is never set, and `pipeline/install.sh` runs before the
job's first project script, as it does today on a cache miss. `keep` prints its reason to
stderr, which is the step's log, as it already does for its other no-key reasons.

**Reliability.** Nothing partial is restored on any runner: a self-hosted job starts
from `actions/checkout`'s clean workspace and installs through the project's
`install.sh`, which the operator guide already tells to install from the lock files.
GitHub-hosted jobs keep the exact-key restore with no `restore-keys`.

**Jobs that need no packages install none.** Unchanged: the gate has no `cache` input and
no keep step, and the plan job installs only `.tropis/`'s packages, only when its
framework step runs. `package-manager-cache` is added to the gate's setup-node too, so
its automatic cache stays off on a self-hosted runner.

**Rejected:**

- **A repository variable to choose caching.** Nothing asks for one; one measured
  project had both kinds of runner behave as above. A project whose own runner has a
  fast link to GitHub and wants the cache back owns the pipeline, as for any other
  change. The developer asked for no new settings unless truly needed.
- **Restoring with `restore-keys` or keeping `node_modules` on the runner's disk.** Either
  can hand a job packages other than the lock file's; the constraint is reliability
  first.
- **One condition in YAML only, on the `kept` step.** The keep step would then print a
  key it does not use, and nothing in the log would say why the restore was skipped.
  Deciding in `keepPlan` gives the log line and a unit test in one place.

## What the specifying session verified on 2026-12-12, against `origin/main` at `bde7778`

(git 2.43, node v22, Linux x86_64, in a Claude Code cloud session.)

- GitHub's documentation (contexts reference) lists `runner.environment`, with the values
  `github-hosted` and `self-hosted`, and lists the `runner` context as available in
  `jobs.<job_id>.steps.with` and `jobs.<job_id>.steps.if`. The variables reference lists
  the default environment variable `RUNNER_ENVIRONMENT` with the same two values.
- `actions/setup-node@v7`'s `action.yml` has the input `package-manager-cache`, default
  `true`, described as "Set to false to disable automatic caching". Its `src/main.ts`
  reads it as `(core.getInput('package-manager-cache') || 'true').toUpperCase() ===
  'TRUE'`, so the expression's `true` on a GitHub-hosted runner is today's default, and
  `false` turns the automatic cache off.
- Counts in `templates/github/`, for `uses: actions/setup-node@` / lines exactly
  `          node-version: ${{ inputs.node-version }}` / lines starting
  `          cache: ${{ hashFiles(` / `uses: actions/cache`:
  `tropis-pipeline.yml` 11 / 11 / 10 / 10; `tropis-staging.yml` 2 / 2 / 2 / 2;
  `tropis-framework-checks.yml` 1 / 1 / 1 / 1; `tropis-one-test.yml` 1 / 1 / 0 / 1.
  The one setup-node step in the pipeline with no `cache` input is the gate's. Every
  `actions/cache` step (including `actions/cache/restore@v6` in one-test) has
  `if: ${{ steps.keep.outputs.key != '' }}`.
- `guards/pipeline.test.js`'s `runClean` (describe `installed packages`) deletes
  `GITHUB_ENV`, `TROPIS_PACKAGES_READY`, `RUNNER_OS`, `RUNNER_ARCH` and `ImageOS` from the
  environment so a run inside GitHub Actions leaks nothing in. On a self-hosted CI runner
  `RUNNER_ENVIRONMENT=self-hosted` would leak in and empty every key, so Task 4 adds it.
- `guards/framework-checks-workflow.test.js` builds the expected `cache` input with
  `cacheOf`, used by the tests `is on in every job that installs or runs the project,
  keyed on its lock files` and `is keyed in the pipeline's plan job on the framework's
  lock file, as in the framework checks workflow`. Its `workflows` list leaves out
  `tropis-one-test.yml`.
- The last decision in `framework/DECISIONS.md` is FW-106. `RELEASES.md`'s
  `## [Unreleased]` holds only `_Nothing yet._`.

---

## Delivers

self-hosted-runners-install-packages-fresh

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-self-hosted-fresh -b plan/self-hosted-runners-install-packages-fresh origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer, project
  or computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `templates/github/tropis-pipeline.yml` | every setup-node step's `cache` and `package-manager-cache` inputs; the header comment |
| `templates/github/tropis-staging.yml` | the same |
| `templates/github/tropis-framework-checks.yml` | the same |
| `templates/github/tropis-one-test.yml` | its setup-node step's `package-manager-cache` input; the header comment |
| `scripts/pipeline.mjs` | `keepPlan` returns no key on a self-hosted runner, with its reason |
| `guards/framework-checks-workflow.test.js` | **changes** `cacheOf`, used by the tests `is on in every job that installs or runs the project, keyed on its lock files` and `is keyed in the pipeline's plan job on the framework's lock file, as in the framework checks workflow`: stops holding: the npm cache input is on whatever the runner; allowed by: criterion 1, FW-107. Also a new describe, a `covers` line on `is off in the gate, which installs nothing` and on `are not restored in a job that runs no project script`, and the header comment |
| `guards/pipeline.test.js` | **adapts** `runClean` in describe `installed packages`: it also deletes `RUNNER_ENVIRONMENT`. New tests in describes `keep` and `the install before the first script` |
| `templates/README.md` | the operator guide's pipeline section says what a self-hosted runner does with the caches, and how to see it in the log |
| `framework/DECISIONS.md` | FW-107 |
| `RELEASES.md` | the release note under `## [Unreleased]` |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when the new `covers` lines land |
| `docs/superpowers/plans/2026-12-12-self-hosted-runners-install-packages-fresh.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

## Task 1 — the workflows

Run from the worktree root:

```bash
for f in templates/github/tropis-pipeline.yml templates/github/tropis-staging.yml templates/github/tropis-framework-checks.yml templates/github/tropis-one-test.yml; do
  sed -i "s/^          cache: \${{ hashFiles(/          cache: \${{ runner.environment != 'self-hosted' \&\& hashFiles(/" "$f"
  sed -i "/^          node-version: \${{ inputs.node-version }}\$/a\\          package-manager-cache: \${{ runner.environment != 'self-hosted' }}" "$f"
done
```

Then check: for the four files, in the order above,
`grep -c "package-manager-cache: \${{ runner.environment != 'self-hosted' }}"` prints
11, 2, 1, 1; `grep -c "cache: \${{ runner.environment != 'self-hosted' && hashFiles("`
prints 10, 2, 1, 0; and `grep -c '^          cache: \${{ hashFiles('` prints 0 for
each. In every setup-node step, `package-manager-cache` sits directly after
`node-version`, inside its `with:`.

Then the header comments:

1. `templates/github/tropis-pipeline.yml`: directly after the line
   `# nothing would be the one every stage restored.` insert:

   ```
   # On a self-hosted runner both caches are off in every job: setup-node's, its
   # automatic cache included, and the installed packages, for which pipeline.mjs keep
   # prints no key and says why in its log. Downloading GitHub's cache over the
   # runner's own connection is slower than installing fresh, so pipeline/install.sh
   # runs instead (FW-107).
   ```

2. `templates/github/tropis-staging.yml` and `templates/github/tropis-framework-checks.yml`:
   directly after the line that starts `# Installed packages: as in tropis-pipeline.yml`
   insert:

   ```
   # On a self-hosted runner neither cache is used, as in tropis-pipeline.yml.
   ```

3. `templates/github/tropis-one-test.yml`: directly after the line
   `# packages are restored and never saved, and no artifact is uploaded.` insert:

   ```
   # On a self-hosted runner nothing is restored either, as in tropis-pipeline.yml.
   ```

Commit: `feat(pipeline): a self-hosted runner's jobs leave GitHub's npm cache off`.

## Task 2 — keep

In `scripts/pipeline.mjs`:

1. Directly above the line `export function keepPlan({ installScript, lockFiles, keepText, read, env, node }) {`
   — that is, between the end of its `/** ... */` comment and the function — nothing
   changes; instead, in that comment, change the line
   ` * \`{ error }\` for a malformed keep.txt, and otherwise \`{ key, paths }\`.`
   to these two lines:

   ```
    * `{ error }` for a malformed keep.txt, and otherwise `{ key, paths }`. On a
    * self-hosted runner (`env.RUNNER_ENVIRONMENT`) nothing is kept, before any other check.
   ```

2. Directly above that comment (above its `/**` line), insert:

   ```js
   // A self-hosted runner downloads GitHub's cache over its owner's connection, which
   // measured slower than installing fresh (FW-107).
   export const SELF_HOSTED_REASON =
     "keep: a self-hosted runner (RUNNER_ENVIRONMENT=self-hosted), so GitHub's caches are skipped: no installed packages or npm cache are restored or saved, because downloading them over the runner's own connection is slower than installing fresh; pipeline/install.sh, where there is one, installs the packages from the lock files";

   ```

3. Make the first line of the function body:

   ```js
     if (env.RUNNER_ENVIRONMENT === 'self-hosted') return { key: '', reason: SELF_HOSTED_REASON };
   ```

   directly before the existing
   `  if (!installScript) return { key: '', reason: 'keep: no pipeline/install.sh, nothing kept' };`.

`keepCommand` needs no change: for an empty key it already writes the reason to stderr and
`key=` to stdout.

Commit: `feat(pipeline): keep keeps nothing on a self-hosted runner and says why`.

## Task 3 — the workflow guard

In `guards/framework-checks-workflow.test.js`:

1. In the header comment, directly before the line ` * Checks the template in this repository, not a project: it is not installed.`, insert:

   ```
    * Also: on a self-hosted runner every setup-node step in the four shipped workflows
    * leaves the npm cache off, its automatic cache included, and every restore of the
    * installed packages waits on the key pipeline.mjs keep prints, which is empty there
    * (FW-107). On a GitHub-hosted runner the inputs evaluate as before.
    *
   ```

2. Replace the `cacheOf` definition (two lines) with:

   ```js
   const ON_GITHUB = "runner.environment != 'self-hosted'";
   const cacheOf = (patterns) =>
     `\${{ ${ON_GITHUB} && hashFiles(${patterns.map((p) => `'${p}'`).join(', ')}) != '' && 'npm' || '' }}`;
   ```

3. Directly above `  it('is off in the gate, which installs nothing', () => {` add the line
   `  // covers unit: self-hosted-runners-install-packages-fresh#4`, and directly above
   `  it('are not restored in a job that runs no project script', () => {` add the same
   line.

4. At the end of the file, add:

   ```js
   const SHIPPED = [...workflows, 'tropis-one-test.yml'];
   const stepsOf = (name) =>
     Object.entries(parse(name).jobs).flatMap(([job, body]) => (body.steps ?? []).map((step) => ({ name, job, step })));

   describe('the caches on a self-hosted runner', () => {
     // covers unit: self-hosted-runners-install-packages-fresh#1, self-hosted-runners-install-packages-fresh#3
     it('are off in every setup-node step, its automatic cache included, and as before on GitHub\'s machines', () => {
       const setups = SHIPPED.flatMap(stepsOf).filter(({ step }) => /^actions\/setup-node@/.test(step.uses ?? ''));
       expect([...new Set(setups.map((s) => s.name))].sort()).toEqual([...SHIPPED].sort());
       for (const { name, job, step } of setups) {
         const where = `${name} ${job}`;
         expect({ where, auto: step.with?.['package-manager-cache'] }).toEqual({ where, auto: `\${{ ${ON_GITHUB} }}` });
         if (step.with?.cache !== undefined) {
           expect({ where, cache: step.with.cache.startsWith(`\${{ ${ON_GITHUB} && hashFiles(`) }).toEqual({ where, cache: true });
         }
       }
     });

     // covers unit: self-hosted-runners-install-packages-fresh#1
     it('restore the installed packages only under the key keep prints, which is empty there', () => {
       const caches = SHIPPED.flatMap(stepsOf).filter(({ step }) => /^actions\/cache(\/restore)?@/.test(step.uses ?? ''));
       expect(caches.length).toBeGreaterThan(0);
       for (const { name, job, step } of caches) {
         const where = `${name} ${job}`;
         expect({ where, if: step.if, key: step.with?.key })
           .toEqual({ where, if: "${{ steps.keep.outputs.key != '' }}", key: '${{ steps.keep.outputs.key }}' });
       }
     });
   });
   ```

Commit: `test(pipeline): hold every shipped job's caches off on a self-hosted runner`.

## Task 4 — the keep tests

In `guards/pipeline.test.js`, describe `installed packages`:

1. In `runClean`, change
   `    for (const name of ['GITHUB_ENV', 'TROPIS_PACKAGES_READY', 'RUNNER_OS', 'RUNNER_ARCH', 'ImageOS']) delete base[name];`
   to
   `    for (const name of ['GITHUB_ENV', 'TROPIS_PACKAGES_READY', 'RUNNER_OS', 'RUNNER_ARCH', 'ImageOS', 'RUNNER_ENVIRONMENT']) delete base[name];`

2. In describe `keep`, directly after the test
   `it('keeps nothing with install.sh but no lock file and no keep.txt', ...)` (after its
   closing `});`), add:

   ```js

       // covers unit: self-hosted-runners-install-packages-fresh#1, self-hosted-runners-install-packages-fresh#2
       it('keeps nothing on a self-hosted runner, and says why in its log', () => {
         const root = projectWithLocks();
         const result = runClean(root, ['keep'], { ...RUNNER, RUNNER_ENVIRONMENT: 'self-hosted' });
         expect(result.status).toBe(0);
         expect(result.stdout).toBe('key=\n');
         expect(result.stderr).toContain("keep: a self-hosted runner (RUNNER_ENVIRONMENT=self-hosted), so GitHub's caches are skipped");
         expect(result.stderr).toContain('slower than installing fresh');
       });

       // covers unit: self-hosted-runners-install-packages-fresh#3
       it('keys a GitHub-hosted runner exactly as when the runner environment is unset', () => {
         const root = projectWithLocks();
         const unset = runClean(root, ['keep'], RUNNER);
         const hosted = runClean(root, ['keep'], { ...RUNNER, RUNNER_ENVIRONMENT: 'github-hosted' });
         expect(hosted.status).toBe(0);
         expect(hosted.stdout).toBe(unset.stdout);
         expect(keyOf(hosted.stdout)).not.toBe('');
         expect(hosted.stderr).toBe(unset.stderr);
       });
   ```

3. In describe `the install before the first script`, directly after the test
   `it('runs pipeline/install.sh before the stage and marks the packages ready for later steps', ...)`
   (after its closing `});`), add:

   ```js

       // covers unit: self-hosted-runners-install-packages-fresh#2
       it('runs pipeline/install.sh on a self-hosted runner, where nothing was restored', () => {
         const root = stageProject('echo install > order.txt\n');
         const result = runClean(root, ['run', 'unit'], { RUNNER_ENVIRONMENT: 'self-hosted' });
         expect(result.status).toBe(0);
         expect(order(root)).toBe('install\nunit\n');
         expect(result.stdout).toContain('install: pipeline/install.sh\n');
       });
   ```

Commit: `test(pipeline): keep keeps nothing on a self-hosted runner`.

## Task 5 — the prose, verification, then the handover report

1. `templates/README.md`: directly after the paragraph that ends
   `request putting the jobs back on GitHub's machines would itself wait for the runner`
   / `that is off.`, and before the paragraph beginning
   `Tropis ships the pipeline and replaces its copy on update.`, insert (followed by a
   blank line):

   ```markdown
   On a runner of your own, no job downloads or saves GitHub's caches: neither
   `actions/setup-node`'s npm cache, its automatic one included, nor what
   `pipeline/install.sh` installed. That download goes over the runner's own internet
   connection, and in one project it took longer than installing from scratch, so each
   job that runs your scripts runs `pipeline/install.sh` instead; have it install exactly
   what your lock files say, as `npm ci` does. A job's log shows this: its keep step
   prints `keep: a self-hosted runner (RUNNER_ENVIRONMENT=self-hosted), so GitHub's
   caches are skipped` and the reason, and its setup-node step lists
   `package-manager-cache: false` among its inputs. `pipeline/keep.txt` is not used
   there: what it names stays on the runner's own disk between jobs, unless the runner
   starts clean each time. Jobs on GitHub's machines keep their caches.
   ```

2. `framework/DECISIONS.md`: append at the end of the file:

   ```markdown

   ## FW-107: A job on a self-hosted runner installs its packages fresh instead of downloading GitHub's cache

   **Context:** Every job of the shipped workflows restored setup-node's npm cache and
   the installed packages from GitHub's cache, which is fast on GitHub's machines. Since
   FW-106 a project can run its jobs on a runner of its own, where that cache is
   downloaded over the runner owner's internet connection. Measured on a private
   adopting project with self-hosted Linux arm64 runners, over 61 jobs: restoring the
   kept `node_modules`, about 162 MB compressed, took 64 s on average and 182 s at most,
   about a third of all job time, at about 3 MB/s; setup-node's npm cache took about
   19 s to restore and 8 s to save; a fresh `npm ci` on the same runner with no cache
   took 53 s.

   **Decision:** When `runner.environment` is `self-hosted`, every setup-node step
   leaves `cache` empty and sets `package-manager-cache` to false, and `pipeline.mjs
   keep` prints no key and says why, so `actions/cache` neither restores nor saves and
   `pipeline/install.sh` runs before the job's first project script. On a GitHub-hosted
   runner every input evaluates as before. Nothing is configured.

   **Alternatives considered:** a repository variable choosing whether to cache, which
   nothing asks for yet and which the developer asked to avoid unless truly needed;
   restoring a partial key, or keeping `node_modules` on the runner's disk, either of
   which can hand a job packages other than the lock file's; a condition on the restore
   step alone, which leaves the keep step printing a key nothing uses and the log
   saying nothing about why.

   **Consequences:** A self-hosted job pays a fresh install where it paid a download,
   which measured faster. A project whose own runner has a fast link to GitHub loses
   the cache and owns the pipeline to get it back. `pipeline/keep.txt` is unused on a
   self-hosted runner. Built by the backlog item
   `self-hosted-runners-install-packages-fresh`.
   ```

3. `RELEASES.md`: replace the line `_Nothing yet._` under `## [Unreleased]` with:

   ```markdown
   ### What you can now do

   - **A job on a runner of your own installs its packages fresh instead of downloading GitHub's cache.** On a self-hosted runner, no job restores or saves setup-node's npm cache or the `node_modules` your pipeline keeps; `pipeline/install.sh` installs them from your lock files instead. That download travels over your own internet connection, and in one project it took longer than installing from scratch and about a third of all job time. Jobs on GitHub's machines keep their caches as before. The keep step's log says when the caches were skipped and why (FW-107).
   ```

Commit: `docs(pipeline): say that a self-hosted runner installs packages fresh`.

4. Verify. Commit everything first: the self-check reads committed `HEAD`.

   ```bash
   bash scripts/check-blueprint.sh --guard framework-checks-workflow
   bash scripts/check-blueprint.sh --guard pipeline
   bash scripts/check-blueprint.sh --guard runner-choice
   bash scripts/check-blueprint.sh --guard private-material
   bash scripts/check-blueprint.sh
   git diff --stat origin/main...HEAD
   ```

   All must pass, and the diff must list only the files in File Structure, minus the
   three the specifying session edits at merge. Then append `## Handover report` to this
   plan file, with the six sections `.claude/rules/planning.md` names (Task completion,
   Verification results, Scope, Judgment calls, What the plan got wrong, Outstanding),
   and commit it as `docs(plan): handover for self-hosted-runners-install-packages-fresh`.
   Push the branch.

## Traps

- **The `sed` in Task 1 must touch only setup-node steps.** The pattern is anchored at
  ten spaces of indent; the staging workflow's `framework` job also passes
  `node-version: ${{ inputs.node-version }}`, at six spaces, to the framework checks
  workflow, and must not gain `package-manager-cache` (a reusable workflow has no such
  input, and the call would fail). Check the counts Task 1 gives.
- **Inside the YAML, `&&` is literal.** In the `sed` replacement, `\&` stands for a
  literal `&`; the result must read `runner.environment != 'self-hosted' && hashFiles(`.
- **`keep.txt` is not validated on a self-hosted runner.** The self-hosted return comes
  first on purpose, so its log line is printed on every job; do not move it after the
  keep.txt parse.
- **A test that sets `RUNNER_ENVIRONMENT` goes through `runClean`**, never
  `process.env`, or it leaks into later tests.
- **The commit hook regenerates `docs/backlog-board/BOARD.md`** when the `covers` lines
  land. Commit the regenerated board with the commit that caused it.

## Handover report

### Task completion

- Task 1 (workflows): done. Counts match the plan: `package-manager-cache` 11, 2, 1, 1; the prefixed `cache` 10, 2, 1, 0; bare `cache: ${{ hashFiles(` 0 in each file. The staging workflow's reusable-call `node-version` (six spaces) is untouched. Header comments inserted in the four files.
- Task 2 (keep): done. `SELF_HOSTED_REASON` added; `keepPlan` returns no key on `RUNNER_ENVIRONMENT=self-hosted` before any other check; the doc comment updated.
- Task 3 (workflow guard): done. `ON_GITHUB`, the new `cacheOf`, the header note, two `covers` lines, and the new describe `the caches on a self-hosted runner` appended.
- Task 4 (pipeline guard): done. `RUNNER_ENVIRONMENT` added to `runClean`; two tests in `keep`; one test in `the install before the first script`.
- Task 5 (prose): done. Operator guide paragraph in `templates/README.md`, FW-107 appended to `framework/DECISIONS.md`, `_Nothing yet._` replaced under `## [Unreleased]` in `RELEASES.md`.

### Verification results

Each run against the committed `HEAD` (`9b79743` before this report was appended):

- `bash scripts/check-blueprint.sh --guard framework-checks-workflow`: pass, 11 of 11 tests.
- `bash scripts/check-blueprint.sh --guard pipeline`: pass, 310 of 310 tests.
- `bash scripts/check-blueprint.sh --guard runner-choice`: pass, 6 of 6 tests.
- `bash scripts/check-blueprint.sh --guard private-material`: pass, 30 of 30 tests, against the full copy of HEAD.
- `bash scripts/check-blueprint.sh` (full self-check): exit 0, `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- `git diff --stat origin/main...HEAD`: 11 files, all on the plan's File Structure. `docs/backlog-board/BOARD.md` is among them, regenerated by the commit hook on the two `covers` commits, as the plan says.

### Scope

Only the files in File Structure were touched. `feature-catalog.yaml` and `docs/backlog-board/bands.yaml` were not edited. No pull request was opened and nothing was merged.

### Judgment calls

- Co-Authored-By trailer: the task's notes gave `Claude Opus 5.5`, and the session's attribution reminder gave `Claude Haiku 5.5`. The task instruction is the user's own and takes precedence under the attribution rule, so every commit carries the Opus 5.5 line and the session trailer.
- The worktree `../tropis-self-hosted-fresh` already existed on `plan/self-hosted-runners-install-packages-fresh` at `c3d1b5f`, which is `origin/main` at the time of fetch. The isolate helper reported it rather than creating it, and I used it as is.
- Source: the code was written from the plan's verbatim text against this repository's own names. No external source was consulted.

### What the plan got wrong

Nothing found. Every anchor the plan names matched the file, every count matched, and every verification passed on the first run. No guard or test was lowered, skipped or deleted.

### Outstanding

- The specifying session owns the review record, the move of `self-hosted-runners-install-packages-fresh` to `shipped` in `feature-catalog.yaml` and `docs/backlog-board/bands.yaml`, and the merge.
- Not run: `npm --prefix .tropis test` and the board or next reports. The plan does not ask for them, and they test the installed release, not this source.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22, git 2.43, Linux x86_64), on the executor's commit `0a6867b`.

- `bash scripts/check-blueprint.sh --guard framework-checks-workflow`: `Tests: 11 passed, 11 total`.
- `bash scripts/check-blueprint.sh --guard pipeline`: `Tests: 310 passed, 310 total`.
- Re-broken: a throwaway commit deleting the `RUNNER_ENVIRONMENT === 'self-hosted'` line from `keepPlan`, then `--guard pipeline`: `Tests: 1 failed, 309 passed, 310 total`. Dropped.
- Re-broken: a throwaway commit deleting `package-manager-cache` from the gate's setup-node step, then `--guard framework-checks-workflow`: `Tests: 1 failed, 10 passed, 11 total`. Dropped.
- `git diff --stat origin/main...HEAD`: the files of *File Structure* only.
- The full self-check passed on the executor's run; the pull request's required check runs it again on the merged commit.

### Tests changed

- `guards/framework-checks-workflow.test.js` (**changes**): `cacheOf`, which the tests `is on in every job that installs or runs the project, keyed on its lock files` and `is keyed in the pipeline's plan job on the framework's lock file, as in the framework checks workflow` compare against, now expects `runner.environment != 'self-hosted' &&` in front. Stops holding: the npm cache input is on whatever the runner. Allowed by: criterion 1, FW-107. The rest of the old expression is unchanged, so on a GitHub-hosted runner it evaluates as before (criterion 3).
- `guards/pipeline.test.js` (**adapts**): read on its own, `runClean` now also deletes `RUNNER_ENVIRONMENT` from the inherited environment; no expectation moves, and it keeps a run on a self-hosted CI runner from emptying every key in the existing tests.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; the measurements name an adopting project only as "a private adopting project", and nothing else was found.

The handover's verification results do not name the tool, version and platform that ran them; the re-runs above do. The criterion-2 install test passes with or without the change (install.sh already runs whenever `TROPIS_PACKAGES_READY` is unset); it documents the self-hosted path, and the keep test is the one that goes red. No runner of this public repository is self-hosted, so `runner.environment` evaluating to `self-hosted` is taken from GitHub's documentation and setup-node v7's source, as the plan records; it is first observed on a private project's own runner after a release carrying this is installed.

### Outstanding disposition

- Nothing outstanding from the handover: the review record, the move to `shipped` and the merge are done here.
- Observed by the developer: on a project with self-hosted runners, after the next release is installed, a stage job's keep step prints the self-hosted line and the job's time drops.

### Learnings routed

None generalises beyond this plan: the operator guide and FW-107 record what changed.

### Merged because

Every criterion is held by a guard that goes red without the change, and GitHub-hosted runners' cache inputs are the old expressions behind a term that is true there.
