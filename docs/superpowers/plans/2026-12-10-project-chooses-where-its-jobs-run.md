# A project chooses the machines its pipeline jobs run on — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** every job in the four workflows Tropis ships runs on the runner a private
repository names in its repository variable `TROPIS_RUNS_ON`, and on `ubuntu-latest`
when the variable is unset or empty, or when the repository is public.

**Backlog item:** `project-chooses-where-its-jobs-run` in `feature-catalog.yaml` (type
feature). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a project chooses, without editing a
file Tropis replaces, the machines its shipped workflows' jobs run on.

**Model tier: Small.** Every workflow, guard and prose change is given verbatim; the
executor places it and runs the checks.

**Merge authority: parent review.** The specifying session reviews, moves the backlog
item to `shipped` on this branch and merges. Stop after Task 4. Do not open a pull
request, edit `feature-catalog.yaml` or merge.

**Merges after:** paperwork-lands-once-a-day-unless-work-waits, paperwork-pull-request-runs-one-job, pipeline-runs-when-a-pull-request-is-ready

**No manual check is owed:** nothing has a screen. The expression was probed on GitHub
(below); the guard holds every job to it.

## Why

Every job in `templates/github/tropis-pipeline.yml`, `tropis-framework-checks.yml`,
`tropis-staging.yml` and `tropis-one-test.yml` says `runs-on: ubuntu-latest`. Those
files are replaced on every update, so a private project that wants its jobs off
GitHub's billed minutes, on a runner of its own, must copy and own the whole pipeline.

**Chosen:** a repository variable, `TROPIS_RUNS_ON`, read by every job's `runs-on`:

```
${{ vars.TROPIS_RUNS_ON && github.event.repository.visibility != 'public' && ((startsWith(vars.TROPIS_RUNS_ON, '[') || startsWith(vars.TROPIS_RUNS_ON, '{')) && fromJSON(vars.TROPIS_RUNS_ON) || vars.TROPIS_RUNS_ON) || 'ubuntu-latest' }}
```

The value is a label (`self-hosted`), or a JSON list of labels
(`["self-hosted", "linux"]`) or a JSON object (`{"group": "mine"}`), which are what
`runs-on` accepts. Unset or empty, or in a public repository, it is `ubuntu-latest`, as
today. A public repository ignores it because a runner of one's own runs the code of any
fork's pull request, and a public repository's GitHub-hosted minutes are free anyway.
The plan job warns, in a step named `runner`, when the variable is set and ignored.

**Rejected:**

- **A `workflow_call` input set in the project's `pipeline.yml`.** Reviewable in a file,
  but when the project's own runner is off, a pull request changing the input back runs
  on that same runner and never goes green, so on a gated main branch it cannot merge:
  the project is locked out. A variable changes in the repository's settings at once.
  And the input would need threading through `staging.yml` and `one-test.yml` as well.
- **A field in `.tropis/project.json`.** `runs-on` is evaluated before any checkout, so
  it cannot read a file.
- **One variable per job.** Nothing asks for it yet; a project with a job its runner
  cannot run owns the pipeline, as today.

## What the specifying session verified on 2026-12-10, against `origin/main` at `1db10bd`

(git 2.43, node v22, gh, Linux x86_64, in a Claude Code cloud session.)

- Fifteen jobs carry `runs-on: ubuntu-latest`: in `tropis-pipeline.yml` the jobs `plan`,
  `sanity`, `unit`, `integration`, `end-to-end`, `branch-create`, `end-to-end-deployed`,
  `gate`, `deploy`, `branch-remove` and `branch-sweep` (`grep -c 'runs-on: ubuntu-latest'`
  prints 11); `tropis-framework-checks.yml` `checks`;
  `tropis-staging.yml` `stages` and `deploy` (its `framework` job calls the framework
  checks workflow and has no `runs-on`); `tropis-one-test.yml` `one-test`.
- **The expression's parsing, probed on GitHub** with a matrix value in place of the
  variable, in a workflow pushed to this branch (run 48543072321, since removed): an
  empty value ran on `ubuntu-latest` (Ubuntu 26.04), `ubuntu-24.04` ran on Ubuntu 24.04,
  and `["ubuntu-24.04"]` ran on Ubuntu 24.04 with its label parsed. So `&&`/`||` short
  circuits and `fromJSON` is not reached for a plain label. On that push
  `github.event.repository.visibility` was `public`.
- GitHub documents `vars` and `github` among the contexts `jobs.<id>.runs-on` may read,
  and a reusable workflow in the same repository reads the caller repository's `vars`.
- `guards/pipeline.test.js`, test `runs the framework checks in the plan job, between the
  plan and host steps`, pins the plan job's step kinds as
  `['actions/checkout', 'sweep', 'actions/setup-node', 'plan', 'keep', 'kept',
  'undefined', 'framework', 'host']` and `host` last. Task 1 adds `runner` before `host`,
  so that list changes; `host` stays last.
- No guard asserts `ubuntu-latest` in the shipped templates.
  `guards/workflow-triggers-check.test.js` uses it in its own fixtures only.
- The last decision in `framework/DECISIONS.md` is FW-102.

---

## Delivers

project-chooses-where-its-jobs-run

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-runs-on -b plan/project-chooses-where-its-jobs-run origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `templates/github/tropis-pipeline.yml` | every `runs-on`; a header comment; the plan job's `runner` step |
| `templates/github/tropis-framework-checks.yml` | `runs-on`; a header comment |
| `templates/github/tropis-staging.yml` | both `runs-on`; a header comment |
| `templates/github/tropis-one-test.yml` | `runs-on`; a header comment |
| `guards/runner-choice.test.js` | new guard |
| `guards/pipeline.test.js` | **changes** the test `runs the framework checks in the plan job, between the plan and host steps`: its step list gains `runner` before `host`. What stops holding: that `framework` is directly followed by `host`. What allows it: this plan adds the warning step there, and `host` stays last |
| `templates/README.md` | the operator guide's pipeline section says how to choose |
| `framework/DECISIONS.md` | FW-103 |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `docs/superpowers/plans/2026-12-10-project-chooses-where-its-jobs-run.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/backlog-board/BOARD.md`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

## Task 1 — the workflows

1. In all four files under `templates/github/`, replace every line
   `    runs-on: ubuntu-latest` with (four spaces of indent, one line):

   ```
       runs-on: ${{ vars.TROPIS_RUNS_ON && github.event.repository.visibility != 'public' && ((startsWith(vars.TROPIS_RUNS_ON, '[') || startsWith(vars.TROPIS_RUNS_ON, '{')) && fromJSON(vars.TROPIS_RUNS_ON) || vars.TROPIS_RUNS_ON) || 'ubuntu-latest' }}
   ```

   Afterwards `grep -c 'runs-on: ubuntu-latest' templates/github/*.yml` prints `0` for
   each of the four files (before the change it prints 11, 1, 2 and 1), and
   `grep -h 'runs-on:' templates/github/*.yml | sort -u` prints the one line above.

2. In each of the four files, add this comment directly above the line `jobs:` (after
   any comment already there, separated by nothing):

   ```
   # Runner: every job runs where the repository variable TROPIS_RUNS_ON says — a
   # label, or a JSON list or object as runs-on takes it — and on ubuntu-latest when it
   # is unset or empty, or the repository is public, where a runner of your own would
   # run any fork's code. The operator guide's pipeline section says how to choose.
   ```

3. In `templates/github/tropis-pipeline.yml`, job `plan`, insert this step directly
   before the step `- name: host` and its comment block (the comment starting
   `# Whether the main branch is gated by the host`), so `host` stays last:

   ```yaml
         # TROPIS_RUNS_ON is ignored in a public repository: say so, rather than run on
         # GitHub's machines with nobody told.
         - name: runner
           if: ${{ !cancelled() && vars.TROPIS_RUNS_ON && github.event.repository.visibility == 'public' }}
           run: |
             echo "::warning::TROPIS_RUNS_ON is set, but this repository is public, so every job runs on ubuntu-latest: a runner of your own would run the code of any fork's pull request."
             echo "TROPIS_RUNS_ON is ignored: this repository is public." >> "$GITHUB_STEP_SUMMARY"
   ```

Commit: `feat(pipeline): every shipped job runs where TROPIS_RUNS_ON says`.

## Task 2 — the guards

1. Create `guards/runner-choice.test.js`:

   ```js
   // Level: unit
   /**
    * Every job in the four shipped workflows runs where the repository variable
    * TROPIS_RUNS_ON says, and on ubuntu-latest when it is unset or empty or the
    * repository is public; the plan job warns when it is set and ignored; the operator
    * guide says how to choose.
    *
    * The expression's evaluation was probed on GitHub (plan
    * 2026-12-10-project-chooses-where-its-jobs-run); this holds every job to that text.
    * Checks the templates in this repository, not a project: it is not installed.
    */
   import { readFileSync } from 'node:fs';
   import { fileURLToPath } from 'node:url';
   import { dirname, resolve } from 'node:path';
   import YAML from 'yaml';

   const here = dirname(fileURLToPath(import.meta.url));
   const blueprint = resolve(here, '..');
   const WORKFLOWS = ['tropis-pipeline', 'tropis-framework-checks', 'tropis-staging', 'tropis-one-test'];
   const RUNS_ON = "${{ vars.TROPIS_RUNS_ON && github.event.repository.visibility != 'public' && ((startsWith(vars.TROPIS_RUNS_ON, '[') || startsWith(vars.TROPIS_RUNS_ON, '{')) && fromJSON(vars.TROPIS_RUNS_ON) || vars.TROPIS_RUNS_ON) || 'ubuntu-latest' }}";

   const jobsOf = (name) =>
     Object.entries(YAML.parse(readFileSync(resolve(blueprint, `templates/github/${name}.yml`), 'utf8')).jobs);

   describe('where the shipped jobs run', () => {
     // covers unit: project-chooses-where-its-jobs-run#1, project-chooses-where-its-jobs-run#2
     it.each(WORKFLOWS)('every job of %s that starts a runner reads TROPIS_RUNS_ON', (name) => {
       const runners = jobsOf(name).filter(([, job]) => !job.uses);
       expect(runners.length).toBeGreaterThan(0);
       for (const [id, job] of runners) {
         expect([id, job['runs-on']]).toEqual([id, RUNS_ON]);
       }
     });

     // covers unit: project-chooses-where-its-jobs-run#3
     it('ignores the variable in a public repository, and the plan job says so', () => {
       expect(RUNS_ON).toContain("github.event.repository.visibility != 'public'");
       const plan = Object.fromEntries(jobsOf('tropis-pipeline')).plan;
       const runner = plan.steps.find((step) => step.name === 'runner');
       expect(runner.if).toBe("${{ !cancelled() && vars.TROPIS_RUNS_ON && github.event.repository.visibility == 'public' }}");
       expect(runner.run).toContain('::warning::TROPIS_RUNS_ON is set');
     });

     // covers unit: project-chooses-where-its-jobs-run#1
     it('is explained in the operator guide', () => {
       const guide = readFileSync(resolve(blueprint, 'templates/README.md'), 'utf8');
       expect(guide).toContain('`TROPIS_RUNS_ON`');
     });
   });
   ```

2. In `guards/pipeline.test.js`, in the test named in File Structure, change the line

   ```js
       expect(kinds).toEqual(['actions/checkout', 'sweep', 'actions/setup-node', 'plan', 'keep', 'kept', 'undefined', 'framework', 'host']);
   ```

   to

   ```js
       expect(kinds).toEqual(['actions/checkout', 'sweep', 'actions/setup-node', 'plan', 'keep', 'kept', 'undefined', 'framework', 'runner', 'host']);
   ```

   and directly above it, after the existing two comment lines, add
   `    // runner warns when TROPIS_RUNS_ON is ignored: runner-choice.test.js holds it.`

Commit: `test(pipeline): hold every shipped job to TROPIS_RUNS_ON`.

## Task 3 — the prose

1. `templates/README.md`: at the end of the section `## The pipeline`, directly before
   the paragraph that begins `Tropis ships the pipeline and replaces its copy on update.`,
   insert these paragraphs (each followed by a blank line):

   ```markdown
   Every job of the pipeline, the deploy to staging and the one-test run starts on
   GitHub's `ubuntu-latest`. To run them on machines of your own, such as a computer that
   is usually on or a small rented server, so that a private repository's jobs stop
   counting against GitHub's billed minutes, register those machines as self-hosted
   runners of the repository (Settings → Actions → Runners), then set the repository
   variable `TROPIS_RUNS_ON` (Settings → Secrets and variables → Actions → Variables) to
   the label every job should ask for, such as `self-hosted`, or to a JSON list of labels,
   such as `["self-hosted", "linux"]`, or to a runner group, such as `{"group": "mine"}`.
   Unset or empty, every job runs on `ubuntu-latest` as before. A public repository
   ignores it, and the plan job warns: there a runner of your own would run the code of
   any fork's pull request, and GitHub bills a public repository's minutes to nobody.

   A runner of your own needs bash, git, curl and tar, which `actions/setup-node` uses to
   install Node, and `gh`, which the plan job, the sweep and the stage lock call. Anything
   your stage scripts use beyond what `pipeline/install.sh` installs must be on it too,
   such as a browser's system libraries for end-to-end tests. When it is off, jobs wait
   for it for up to a day: clear the variable, then cancel and re-run the waiting run, and
   it runs on GitHub's machines. A variable changes without a pull request, which is why
   the choice is a variable and not a line in `.github/workflows/pipeline.yml`: a pull
   request putting the jobs back on GitHub's machines would itself wait for the runner
   that is off.
   ```

2. `framework/DECISIONS.md`: append at the end of the file:

   ```markdown

   ## FW-103: A repository variable chooses where the shipped workflows' jobs run

   **Context:** Every job in the four workflows Tropis ships named `ubuntu-latest`, and
   those files are replaced on update. A private project whose GitHub-hosted minutes
   cost money could move its jobs to a runner of its own only by owning the whole
   pipeline, and with it every later fix to it.

   **Decision:** Every job's `runs-on` reads the repository variable `TROPIS_RUNS_ON`: a
   label, or a JSON list or object parsed with `fromJSON` when it starts with `[` or `{`.
   Unset or empty, it is `ubuntu-latest`. It is ignored when the event says the
   repository is public, and the plan job then warns. One value serves every job.

   **Alternatives considered:** a `workflow_call` input set in the project's own
   `pipeline.yml`, which is reviewable but locks a gated project out when its runner is
   off, since the pull request that moves the jobs back waits for that runner, and which
   would need threading through the staging and one-test callers too; a field in
   `.tropis/project.json`, which `runs-on` cannot read before a checkout; one variable
   per job, which nothing asks for yet.

   **Consequences:** The choice lives in the repository's settings, not in a reviewed
   file, so it shows in no diff; the guide says where to look. A self-hosted runner must
   carry bash, git, curl, tar and `gh`. A fork's pull request in a public repository never
   reaches a project's own machine through these workflows. Built by the backlog item
   `project-chooses-where-its-jobs-run`.
   ```

3. `RELEASES.md`: under `## [Unreleased]`, `### What you can now do`, add as the first
   bullet:

   ```markdown
   - **Run the pipeline on machines of your own.** In a private repository, register a self-hosted runner and set the repository variable `TROPIS_RUNS_ON` to its label, or a JSON list of labels, and every job of the pipeline, the deploy to staging and the one-test run starts there instead of on GitHub's billed machines. Unset, nothing changes. The operator guide's pipeline section says what the runner needs (FW-103).
   ```

Commit: `docs(pipeline): say how a project chooses where its jobs run`.

## Task 4 — verification, then the handover report

Commit everything first: the self-check reads committed `HEAD`.

```bash
bash scripts/check-blueprint.sh --guard runner-choice
bash scripts/check-blueprint.sh --guard pipeline
bash scripts/check-blueprint.sh --guard framework-checks-workflow
bash scripts/check-blueprint.sh --guard private-material
bash scripts/check-blueprint.sh
git diff --stat origin/main...HEAD
```

All must pass, and the diff must list only the files in File Structure (minus the three
the specifying session edits), plus this plan. Then append `## Handover report` to this
plan file, with the six sections `.claude/rules/planning.md` names (Task completion,
Verification results, Scope, Judgment calls, What the plan got wrong, Outstanding), and
commit it as `docs(plan): handover for project-chooses-where-its-jobs-run`. Push the
branch.

## Traps

- The `runs-on` line is long; keep it on one line, exactly as given. A YAML folded
  scalar would change the string the guard compares.
- The header comment contains `ubuntu-latest`; the guard parses YAML, so comments are
  not jobs. Do not reword the comment to avoid the word.
- `tropis-staging.yml`'s `framework` job has `uses:` and no `runs-on`; leave it so. The
  guard skips jobs with `uses`.
- In the `runner` step's `if`, `vars.TROPIS_RUNS_ON` stands alone as a truth test: an
  unset variable is empty, which is false.

## Handover report

### Task completion

- Task 1 done (commit "feat(pipeline): every shipped job runs where TROPIS_RUNS_ON says"): all 15 runner-starting jobs carry the one `runs-on` line; `grep -c 'runs-on: ubuntu-latest'` prints 0 for each of the four files and `grep -h 'runs-on:' ... | sort -u` prints one line. Header comment added above `jobs:` in each file; the `runner` step sits in the plan job directly before `host`.
- Task 2 done (commit "test(pipeline): hold every shipped job to TROPIS_RUNS_ON"): `guards/runner-choice.test.js` created; the step list in `guards/pipeline.test.js` gains `runner` before `host`, with the comment line.
- Task 3 done (commit "docs(pipeline): say how a project chooses where its jobs run"): operator guide paragraphs, FW-103, the RELEASES.md bullet.
- Task 4 done. No manual check was owed.

### Verification results

Run from committed HEAD (node v22, Linux x86_64, Jest as installed by the self-check):

- `--guard runner-choice`: passed, 6 tests.
- `--guard pipeline`: passed, 297 tests.
- `--guard framework-checks-workflow`: passed, 9 tests.
- `--guard private-material`: passed, 30 tests.
- `bash scripts/check-blueprint.sh`: passed ("Self-check passed ...").
- Re-run after this report was committed: see the final push note in the executor's reply.

### Scope

`git diff --stat origin/main...HEAD` lists the four templates, `guards/runner-choice.test.js`, `guards/pipeline.test.js`, `templates/README.md`, `framework/DECISIONS.md`, `RELEASES.md` and this plan, plus `docs/backlog-board/BOARD.md` (below).

### Judgment calls

- `docs/backlog-board/BOARD.md` is in the diff although the plan did not list it for the executor. Running the guards regenerated it: the new `// covers unit:` markers moved this item's three criteria from `gap` to `unit` and the coverage count from 86 to 89. It was swept into the second commit by `git add -A`. It is the generated result of the guard and describes this item truthfully; the specifying session may keep it or rebuild the board at merge.
- No named source was worked from; the workflow expression, guard and prose are the plan's verbatim text, placed by hand.

### What the plan got wrong

Nothing that blocked. The File Structure did not anticipate the board's regeneration by the covers markers (above).

### Outstanding

Nothing for the executor. The specifying session moves the backlog item to `shipped`, reviews and merges.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22, git 2.43, Linux x86_64), on the executor's commit `aa475f1`.

- `bash scripts/check-blueprint.sh --guard runner-choice`: `Tests: 6 passed, 6 total`.
- `bash scripts/check-blueprint.sh --guard pipeline`: `Tests: 297 passed, 297 total`.
- Re-broken: a throwaway commit putting `runs-on: ubuntu-latest` back on the one-test job, then `--guard runner-choice`: `Tests: 1 failed, 5 passed, 6 total`. The commit was dropped.
- `grep -h 'runs-on:' templates/github/*.yml | sort | uniq -c`: one line, 15 times.
- `git diff --stat origin/main...HEAD`: the files of *File Structure* and `docs/backlog-board/BOARD.md` (below); nothing else.
- The full self-check is re-run after the rebase, before the pull request opens; its required check on the pull request runs it again.

### Tests changed

- `guards/pipeline.test.js`, `runs the framework checks in the plan job, between the plan and host steps`: **changes**, as the plan's File Structure says. `framework` is no longer directly followed by `host`; the new `runner` step sits between them and `host` stays last.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; nothing.

The executor's handover is accurate. `docs/backlog-board/BOARD.md` was regenerated by the board hook when the guard's `covers unit:` markers moved this item's criteria from gap to unit; the plan listed the board only for the move to `shipped`, and the change is the generated truth, so it is kept and rebuilt here with that move.

How the expression evaluates on GitHub rests on the shaping probe (run 48543072321: an empty value ran on `ubuntu-latest`, a label and a JSON list on the named image). The variable's path itself cannot run in this public repository, by design.

Rebased onto `origin/main` after pipeline-runs-when-a-pull-request-is-ready, paperwork-pull-request-runs-one-job and paperwork-lands-once-a-day-unless-work-waits merged: their FW-103 and FW-104 took the next numbers, and paperwork-lands-once-a-day-unless-work-waits then took FW-105, so the decision this plan calls FW-103 landed as **FW-106**, and the release note says FW-106. The plan job now has their `gate` step before this plan's `runner` step, and the step-order assertion lists both. Both conflicts were resolved mechanically, keeping both sides.

### Outstanding disposition

- The handover's Outstanding (move to shipped, merge): done here.
- Criterion 1 in a real private project with a runner of its own: observed by a project after a release carrying this is installed; nothing in this repository can run it.

### Learnings routed

Not routed as a rule: a plan that lands a handover heading in its claim makes `catalog-drift` read the plan as executed while its item is `building` (hit at this claim, fixed by leaving the heading for the executor to append); the planning rule already says the executor appends the report. `ci-minutes.mjs` counts every job as billed, so once a project runs jobs on its own runner it over-reports its cost: worth a backlog idea, proposed to the developer in this thread's report rather than added here.

### Merged because

Every job of the four shipped workflows reads the variable through one expression a guard pins and a re-break turns red, the expression's evaluation was probed on GitHub, and the guards and the self-check pass.
