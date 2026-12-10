# The plan job restores installed packages only when its framework stage needs them — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a job whose only project script is the framework stage — the pipeline's `plan`
job and the framework checks workflow's `checks` job — restores the installed packages
only when that stage will run `pipeline/framework.sh`: in `plan`, only when the plan says
`framework=run` and the file exists; in `checks`, only when the file exists. Every other
job restores them as today.

**Backlog item:** `plan-job-restores-packages-only-for-the-framework-stage` in
`feature-catalog.yaml` (type improvement). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a job that runs only the framework
stage restores the installed packages only when that stage will use them.

**Model tier: Small.** Every workflow and guard change is given verbatim; the executor
places it and runs the checks.

**Merge authority: parent review.** The specifying session reviews, moves the backlog
item to `shipped` on this branch and merges. Stop after Task 3. Do not open a pull
request, edit `feature-catalog.yaml` or merge.

**No manual check is owed:** nothing has a screen; the guard reads the shipped
workflow templates.

## Why

FW-095 put three steps right after `actions/setup-node` in every job that runs a project
script: `keep` (prints the cache key and paths), `kept` (`actions/cache@v6`, restores on
an exact key) and a step that sets `TROPIS_PACKAGES_READY=true` on a hit, so
`pipeline/install.sh` does not run. `pipeline.mjs` runs `install.sh` only from
`runScript`, immediately before a project script.

The `plan` job of `templates/github/tropis-pipeline.yml` got those steps because its
`framework` step runs `pipeline.mjs run framework`. But that step runs only when the plan
says `framework=run`, and `run framework` (`scripts/pipeline.mjs`, `runCommand`) runs
`npm --prefix .tropis test` and then calls `runScript` — and so `install.sh` — only when
`pipeline/framework.sh` exists. So the `plan` job, which every run waits for, restores
the project's packages on every push whose plan skips the framework stage, and in every
project with no `pipeline/framework.sh`, and uses them in neither. The `checks` job of
`templates/github/tropis-framework-checks.yml` (called by the staging workflow) has the
same waste when `pipeline/framework.sh` is absent.

**Chosen:** move the three steps in `plan` to just after the `plan` step, before the
`framework` step, and give the `keep` step the condition the `framework` step will meet
and the file `runScript` needs: `steps.plan.outputs.framework == 'run' &&
hashFiles('pipeline/framework.sh') != ''`. In `checks`, give the `keep` step
`hashFiles('pipeline/framework.sh') != ''`. The other two steps need no change: a skipped
`keep` has no `key` output, so `kept` is skipped, and a skipped `kept` has no
`cache-hit`, so the ready step is skipped.

**Rejected:**

- **Restoring from inside `pipeline.mjs`.** The cache is the host's action; the script
  cannot call it.
- **A separate job for the framework stage.** FW-090 merged deciding and the framework
  checks into one job so a run pays for one job before its stages.
- **Leaving `keep` before `plan` and conditioning only `kept`.** `keep` is cheap, but a
  failing `keep` before `plan` would hide the plan's outputs; after `plan` it cannot.

## What the specifying session verified on 2026-12-10, against `origin/main` at `c42a400`

(git 2.43, node v22, Linux x86_64, in a Claude Code cloud session.)

- `templates/github/tropis-pipeline.yml`, job `plan`: steps in order are checkout, `sweep`,
  setup-node, `keep`, `kept`, the ready step, `plan`, `framework`
  (`if: ${{ steps.plan.outputs.framework == 'run' }}`, runs `npm --prefix .tropis ci`
  then `node .tropis/scripts/pipeline.mjs run framework`), `host`.
- `templates/github/tropis-framework-checks.yml`, job `checks`: checkout, setup-node,
  `keep`, `kept`, ready step, `npm --prefix .tropis ci`, `pipeline.mjs run framework`.
- `scripts/pipeline.mjs` `runCommand`: for `framework` it runs `npm --prefix .tropis
  test`, then `if (!existsSync(script)) return 0;` before `runScript`. `installPackages`
  is called only from `runScript`. `environmentCommand`, `passed`, `cancelled-create`,
  `plan` and `host`, which the `plan` job also runs, call no project script.
- `guards/framework-checks-workflow.test.js`, test `are restored right after setup-node
  in every job that runs a project script`, requires `KEEP_STEPS` at the three steps after
  setup-node in every job whose steps match `PROJECT_SCRIPT`, which includes `plan` and
  `checks` (`pipeline.mjs run framework`). It must change with this plan. The guard is
  not installed into projects; it runs in the self-check.
- GitHub Actions evaluates `hashFiles` in a step's `if` against the workspace, which the
  checkout step has filled by then.
- No backlog item is in `building`, so the claim's overlap check found nothing.

---

## Delivers

plan-job-restores-packages-only-for-the-framework-stage

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-plan-job-restore-exec -b plan/plan-job-restores-packages-only-for-the-framework-stage origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** The existing
  tests of `guards/framework-checks-workflow.test.js` keep their names; the one named in
  Task 2 changes only as given.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `templates/github/tropis-pipeline.yml` | `plan` job: the three restore steps move after `plan` and `keep` gains its condition; the header comment |
| `templates/github/tropis-framework-checks.yml` | `checks` job: `keep` gains its condition; the header comment |
| `guards/framework-checks-workflow.test.js` | the restore test treats a job whose only project script is the framework stage as given; header comment |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/backlog-board/BOARD.md` | rebuilt with the move to `shipped` (the specifying session, at merge) |
| `docs/superpowers/plans/2026-12-10-plan-job-restores-packages-only-for-the-framework-stage.md` | this plan; the handover report |

## Task 1 — the workflows

In `templates/github/tropis-pipeline.yml`, job `plan`:

1. Delete these lines, which follow the `actions/setup-node@v7` step:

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

2. Insert, between the end of the `plan` step (its `} >> "$GITHUB_OUTPUT"` line) and the
   comment `# The framework checks, in this job rather than one of their own, …`:

   ```yaml
         # The installed packages, only where the framework step will run
         # pipeline/framework.sh: run framework runs no project script without it.
         - id: keep
           if: ${{ steps.plan.outputs.framework == 'run' && hashFiles('pipeline/framework.sh') != '' }}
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

3. In the header comment, replace

   ```
   # Installed packages: each job that runs a project script restores what
   ```

   with

   ```
   # Installed packages: each job that runs a project script (plan only when its
   # framework step will run pipeline/framework.sh) restores what
   ```

   leaving the lines after it as they are.

In `templates/github/tropis-framework-checks.yml`, job `checks`, replace

```yaml
      - id: keep
        run: node .tropis/scripts/pipeline.mjs keep >> "$GITHUB_OUTPUT"
```

with

```yaml
      # run framework runs no project script without pipeline/framework.sh.
      - id: keep
        if: ${{ hashFiles('pipeline/framework.sh') != '' }}
        run: node .tropis/scripts/pipeline.mjs keep >> "$GITHUB_OUTPUT"
```

and replace the header line `# Installed packages: as in tropis-pipeline.yml.` with
`# Installed packages: as in tropis-pipeline.yml, only when pipeline/framework.sh exists.`

No other job in either file changes.

## Task 2 — the guard

In `guards/framework-checks-workflow.test.js`:

1. Below `const KEEP_STEPS = [ … ];` add:

   ```js
   // A job whose only project script is the framework stage restores the packages just
   // before that stage, and only when it will run pipeline/framework.sh, the one project
   // script run framework runs.
   const FRAMEWORK_STAGE = /pipeline\.mjs run framework\b/;
   const FRAMEWORK_KEEP = {
     'tropis-pipeline.yml plan':
       "${{ steps.plan.outputs.framework == 'run' && hashFiles('pipeline/framework.sh') != '' }}",
     'tropis-framework-checks.yml checks': "${{ hashFiles('pipeline/framework.sh') != '' }}",
   };
   const onlyFrameworkStage = (steps) =>
     steps.filter((s) => PROJECT_SCRIPT.test(String(s.run ?? ''))).every((s) => FRAMEWORK_STAGE.test(String(s.run)));
   ```

2. Replace the body of the test `are restored right after setup-node in every job that
   runs a project script` with:

   ```js
       const runners = allJobs().filter(({ steps }) => steps.some((s) => PROJECT_SCRIPT.test(String(s.run ?? ''))));
       expect([...new Set(runners.map((r) => r.name))].sort()).toEqual([...workflows].sort());
       const frameworkOnly = runners.filter(({ steps }) => onlyFrameworkStage(steps)).map(({ name, job }) => `${name} ${job}`);
       expect(frameworkOnly.sort()).toEqual(Object.keys(FRAMEWORK_KEEP).sort());
       for (const { name, job, steps } of runners) {
         const where = `${name} ${job}`;
         if (FRAMEWORK_KEEP[where]) continue;
         const at = steps.findIndex((s) => /^actions\/setup-node@/.test(s.uses ?? ''));
         expect({ where, steps: steps.slice(at + 1, at + 4) }).toEqual({ where, steps: KEEP_STEPS });
       }
   ```

3. Add, after that test, inside the same `describe`:

   ```js
     // covers unit: plan-job-restores-packages-only-for-the-framework-stage#1, plan-job-restores-packages-only-for-the-framework-stage#2, plan-job-restores-packages-only-for-the-framework-stage#3
     it('are restored only when the framework stage will run pipeline/framework.sh, in a job that runs only that stage', () => {
       for (const [where, condition] of Object.entries(FRAMEWORK_KEEP)) {
         const [name, job] = where.split(' ');
         const steps = parse(name).jobs[job].steps;
         const stage = steps.findIndex((s) => FRAMEWORK_STAGE.test(String(s.run ?? '')));
         const at = steps.findIndex((s) => s.id === 'keep');
         const [keep, ...rest] = KEEP_STEPS;
         expect({ where, steps: steps.slice(at, at + 3) })
           .toEqual({ where, steps: [{ ...keep, if: condition }, ...rest] });
         expect({ where, before: at < stage }).toEqual({ where, before: true });
         expect({ where, once: steps.filter((s) => s.id === 'keep').length }).toEqual({ where, once: 1 });
         if (job === 'plan') {
           const plan = steps.findIndex((s) => s.id === 'plan');
           expect({ where, afterPlan: at > plan }).toEqual({ where, afterPlan: true });
         }
       }
     });
   ```

   The tag is one line: `scripts/coverage.js` reads several ids after one `covers`
   only when they sit on its line, separated by commas.

4. In the file's header comment, replace `an exact hit; plan and gate do not.` with
   `an exact hit; the gate does not, and plan and the framework checks restore them only
   when the framework stage will run pipeline/framework.sh.`

Run `bash scripts/check-blueprint.sh --guard framework-checks-workflow` after committing
(it reads `HEAD`). Then break it on purpose to see it go red: in a throwaway commit drop
the `hashFiles(...)` part of the `plan` job's `keep` condition, run the guard, record the
failing line, and drop the commit with `git reset --hard HEAD~1`.

## Task 3 — release note, verification, then the handover report

1. In `RELEASES.md`, under `## [Unreleased]`, replace `_Nothing yet._` with a
   `### Smaller corrections` heading and this bullet (if the section already has content
   from another plan, add the heading only if absent and the bullet under it):

   ```
   - **The pipeline's first job no longer restores your installed packages when it will not use them.** It restores them only when the framework checks run and the project has `pipeline/framework.sh`, so a run whose framework checks are skipped, or a project without that script, starts its stages sooner.
   ```

2. Commit, then:
   1. `git diff --stat origin/main...HEAD` lists only the files in *File Structure*, less
      `feature-catalog.yaml` and `docs/backlog-board/BOARD.md`.
   2. `bash scripts/check-blueprint.sh --guard framework-checks-workflow` prints
      `Guard framework-checks-workflow passed …`.
   3. `bash scripts/check-blueprint.sh --guard coverage` and `--guard pipeline` pass.
   4. `bash scripts/check-blueprint.sh` ends `Self-check passed`.
   5. `npm --prefix .tropis ci && npm --prefix .tropis test` passes.
   6. Both workflow files still parse: `node -e` reading them with the `yaml` package the
      guard uses (from `.self-check/node_modules` or `.tropis/node_modules`).
3. Append to this plan a `## Handover report` with the subsections `### Task completion`,
   `### Verification results`, `### Scope`, `### Judgment calls`,
   `### What the plan got wrong` and `### Outstanding`, filled in; commit it, run checks
   2 and 4 again on that commit, and push the branch. Stop. (The heading is not in the
   plan until then: the backlog guard reads a plan carrying it as executed.)

## Traps

- **`check-blueprint.sh --guard` reads committed `HEAD`:** commit before running it.
- **Do not touch `.github/workflows/`.** Those are this repository's installed copies of
  the last release and differ from the templates on purpose.
- **Indentation:** the `plan` job's steps are indented six spaces before `- `; a step
  inserted at another depth parses as part of the previous step's `run` block or fails.
- **The `plan` step's `run` is a `|` block ending with `} >> "$GITHUB_OUTPUT"`;** insert
  after that line, not inside the block.

## Handover report

Tools: node v22, git 2.43, Linux x86_64, in a Claude Code cloud session.

### Task completion

- Task 1: done. The `plan` job's three restore steps now follow the `plan` step, and `keep` carries the condition from the plan. The `checks` job's `keep` has `hashFiles('pipeline/framework.sh') != ''`. Both header comments are updated.
- Task 2: done. `FRAMEWORK_STAGE`, `FRAMEWORK_KEEP` and `onlyFrameworkStage` are added, the restore test is changed as given, and the new test is added with its one-line `covers` tag. The header comment is updated. Dropping `hashFiles(...)` from the `plan` job's `keep` condition in a throwaway commit turned the guard red (1 failed, 8 passed): `- "if": "${{ steps.plan.outputs.framework == 'run' && hashFiles('pipeline/framework.sh') != '' }}"` against `+ "if": "${{ steps.plan.outputs.framework == 'run' }}"`. The commit was dropped with `git reset --hard HEAD~1`.
- Task 3: done. The `RELEASES.md` bullet is added under `### Smaller corrections`.

### Verification results

- Scope: the diff lists the plan's files plus `guards/pipeline.test.js` (see below).
- `--guard framework-checks-workflow` passed (9 tests); `--guard coverage` passed.
- `--guard pipeline` failed until the one line named below was updated; it passes now.
- `bash scripts/check-blueprint.sh` ends `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- `npm --prefix .tropis test`: 14 suites, 251 tests passed.
- Both workflow templates parse with the `yaml` package.

### Scope

`guards/pipeline.test.js` is outside the plan's File Structure; one line changed (see below). `feature-catalog.yaml` is untouched.

### Judgment calls

Named source worked from: none; written against this repository's own names.

### What the plan got wrong

`guards/pipeline.test.js` (test "runs the framework checks in the plan job, between the plan and host steps") asserts the plan job's step order, with the restore steps before `plan`. It was not in the File Structure. The one expected-order line now reads `'actions/setup-node', 'plan', 'keep', 'kept', 'undefined', 'framework', 'host'`.

### Outstanding

None. The specifying session moves the backlog item to `shipped` and merges.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22, git 2.43, Linux x86_64), on the executor's commit `6d427f9`.

- `bash scripts/check-blueprint.sh --guard framework-checks-workflow`: `Guard framework-checks-workflow passed against a clean composed project.`
- `bash scripts/check-blueprint.sh --guard pipeline`: `Guard pipeline passed against a clean composed project.`
- Re-broken: a throwaway commit replacing the `checks` job's `keep` condition with `${{ true }}`, then the same guard: `Tests: 1 failed, 8 passed, 9 total`. The commit was dropped. The executor's re-break of the `plan` job's condition went red the same way.
- `git diff --stat origin/main...HEAD`: the files of *File Structure* plus `guards/pipeline.test.js` (below); nothing else.
- The full self-check is re-run after the rebase, before the pull request opens; its required check on the pull request runs it again.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; nothing.

The plan's File Structure missed `guards/pipeline.test.js`, whose test `runs the framework checks in the plan job, between the plan and host steps` fixes the plan job's step order. The executor's one-line change to the expected order is the only right one and is kept: a mechanical consequence of Task 1.

### Outstanding disposition

- The handover's Outstanding (move to shipped, merge): done here.

### Learnings routed

A plan that moves steps within a shipped workflow job must grep `guards/` for tests that assert that job's step order, not only the guard it names. Specific enough to this repository's two workflow guards that no rule is warranted; recorded here. No other durable change: the operator guide already says a job installs before the first of the project's scripts it runs, which stays true.

### Merged because

Both new conditions are pinned by a guard that goes red without them, the diff is the plan's plus one forced test line, and the guards pass.
