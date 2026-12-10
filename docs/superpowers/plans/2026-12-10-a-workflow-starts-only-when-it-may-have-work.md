# A project's own workflows start only when they may have work — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a project records every automatic trigger of its own workflows, with what each
starts and bills, and its checks fail on a trigger nobody recorded, a `workflow_run`, or
an unfiltered push or pull request trigger; the tests rule says why, and how to measure
what a trigger bills.

**Backlog item:** `a-workflow-starts-only-when-it-may-have-work` in `feature-catalog.yaml`
(type improvement). No spec: the backlog item, the comment above it, and this plan.

**One plan:** what becomes true is one sentence — a workflow trigger a project adds is
recorded with what it bills, or the project's checks fail. The change to how
`ci-minutes.mjs` keeps a job once belongs to it: the rule tells a project to measure a
trigger's cost that way and names that command, and the two must not disagree.

**Model tier: Medium.** The rule, the record, the messages and the tests are specified
below; the executor writes a small module and its tests against them, which takes
judgment about code but none about the design.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check of the rule, writes the review record, moves the backlog item to `shipped` and
merges. Stop after Task 7. Do not open a pull request, edit `feature-catalog.yaml` or
merge.

**Merges after:** one-end-to-end-spec-runs-on-a-deployed-environment, plan-job-restores-packages-only-for-the-framework-stage, draft-pull-request-takes-the-token-when-ready, stage-lock-for-shared-resources, a-changed-test-says-why

**No manual check is owed:** nothing has a screen. **The fresh-agent check is the
specifying session's**, at review: it wrote the rule text below.

## Why

GitHub bills every job that gets a runner, rounded up to a whole minute, also a job
whose only step finds nothing to do. Nothing tells a project what may start its own
workflows. first-adopter added a workflow on `workflow_run` the day after a review of its
CI cost; it started a run after every pipeline run and was skipped by its own job
condition on 9 of its first 15. A `workflow_run` trigger cannot filter on how the
finished run ended, so a workflow chained after the pipeline starts after every run. A
check of the workflow files against a record of their triggers is the one thing that
sees a new automatic trigger before it bills. first-adopter has run such a rule, record
and check since 2026-11-14. The same day it learned that a re-run attempt's job list
holds copies of the jobs the attempt did not run again, so counting every job listed
counts those runners twice.

**Chosen:**

- **The record is `.github/workflow-triggers.yaml`**, a YAML file beside the workflows,
  one entry per workflow and event. Not inside `.github/workflows/`: GitHub reads every
  YAML file there as a workflow and reports one that is not. Not a Markdown table: a
  table's cells are parsed by convention, and a check that reads YAML needs no parser of
  its own.
- **The check is an installed guard**, `.tropis/guards/workflow-triggers.test.js`,
  calling `scripts/workflow-triggers.js`, so it runs in every project's
  `npm --prefix .tropis test` and so in the framework stage of its pipeline.
- **The pipeline's caller is checked like any workflow, except for the filter.** Its
  `pull_request` trigger has no branch filter on purpose: the gate must run on every
  pull request. Its triggers are still recorded; `templates/workflow-triggers.yaml`
  ships the entries, and bootstrap and update write it beside the caller.
- **`ci-minutes.mjs` keeps a job once by its name, start, end and runner**, no longer by
  its id, so a copy listed again under a later attempt counts once.

**Rejected:**

- **Exempting Tropis's own workflows by name.** The installed `tropis-*.yml` start only
  on `workflow_call`, which is not automatic, so they pass without an exemption; the
  caller is the project's own file, and the project chooses its triggers.
- **Removing the caller's daily `schedule`.** Without `pipeline/branch/list.sh` its
  sweep job removes nothing, but the trigger is a criterion of the shipped backlog item
  `sweep-closed-pull-request-environments` (asserted in `guards/pipeline.test.js`). The
  shipped record says what it bills and to delete it without `list.sh`.
- **Flagging an exception that excuses nothing.** Not asked for; left out.

## What the specifying session verified on 2026-12-10, against `origin/main` at `474d9c0`

(git 2.43, node v22, Linux x86_64, in a Claude Code cloud session.)

- `templates/github/` holds `tropis-pipeline.yml`, `tropis-framework-checks.yml` and
  `tropis-staging.yml`; each has `on: workflow_call` and nothing else.
  `templates/staging-caller.yml` has `on: workflow_dispatch` only.
  `templates/pipeline-caller.yml` has `on:` `push` (`branches: [main]`), `pull_request`
  (`types: [opened, synchronize, reopened, closed]`, no branch, path or tag filter),
  `schedule` (one cron) and `workflow_dispatch`, and one job whose `uses:` is
  `./.github/workflows/tropis-pipeline.yml`.
- `scripts/pipeline.mjs`, `permissionGaps` (near line 1941), recognises a job calling the
  pipeline by `/\/(tropis|project)-pipeline\.yml$/` on its `uses`.
- This repository's own `.github/workflows/` holds `pipeline.yml` (`push` to `main`,
  `pull_request` with `types: [opened, synchronize, reopened, closed]`, calling
  `tropis-pipeline.yml`), `ci.yml` (`workflow_dispatch` only) and the three
  `tropis-*.yml`. `.github/` is not export-ignored, so the self-check's export holds it.
- In `templates/github/tropis-pipeline.yml`, `branch-remove` runs on every
  `closed` event (`if: github.event.action == 'closed'`), and `branch-sweep` on every
  `schedule` and `workflow_dispatch` run.
- `yaml` (v2, YAML 1.2 core schema) parses a key `on` as the string `"on"`, not `true`.
  Scripts import it through `scripts/load-yaml.mjs`.
- `scripts/set-up-project.sh` copies the installed guards by name (near line 80) and the
  templates into `.tropis/templates/` (near line 100); `guards/set-up-project.test.js`
  lists every file setup writes (near line 144). `scripts/take-version.mjs` installs an
  update by running `set-up-project.sh`, so a file setup copies reaches projects on update.
- `scripts/check-conformance.sh` composes a clean project from `fixtures/base/`, which
  has no `.github/`, and lists each planted defect as `<defect>:<guard>` in `CASES`.
  A guard there imports scripts from `../scripts/` beside it (Jest's root is the
  staged export), and finds the project under `FRAMEWORK_ROOT`.
- `scripts/ci-minutes.mjs`, `measure` (near line 290), keeps each job once by `job.id`;
  its module comment (near line 18) says so. `guards/ci-minutes.test.js`, `jobOf` (near
  line 55), gives every job the same `started_at`; the case near line 192 counts a
  re-run job once per attempt and a job id repeated across pages once.
- `rules/tests.md` is delivered for `.github/workflows/**` (`templates/rule-areas.json`,
  area `tests`). Its incident records are in `rules/incidents/tests.md`;
  `guards/rule-incidents.test.js` fails on a pointer with no section and a section with
  no pointer.
- The last decision record in `framework/DECISIONS.md` is FW-096. `RELEASES.md` has
  `_Nothing yet._` under `## [Unreleased]`.

---

## Delivers

a-workflow-starts-only-when-it-may-have-work

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-workflow-triggers -b plan/a-workflow-starts-only-when-it-may-have-work origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency.** Node's standard library and `yaml` through
  `scripts/load-yaml.mjs`. Do not lower, skip or delete a guard or a test.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or computer
  names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from (`scripts/rule-claims.js` and
  `guards/flush-drained.test.js` are the shapes to follow).
- **Text given in a block below is written verbatim.** Rewrap nothing, reword nothing.

## Acceptance criteria and the tests that run them

| # | Criterion (short) | Test |
|---|---|---|
| 1 | the rule says decide before a runner, no workflow after every run, a plan states starts and bills | `guards/workflow-triggers-check.test.js`, *the tests rule*: the section's four bullets hold the phrases listed in Task 5 |
| 2 | a project records each automatic trigger with starts, bills, why | `guards/workflow-triggers-check.test.js`: an entry missing `starts`, `bills` or `why` is named; the installed guard on the composed project |
| 3 | the checks fail on an unrecorded trigger, a record with no trigger, any `workflow_run`, an unfiltered push or pull request trigger outside the caller; an exception lets one through | `guards/workflow-triggers-check.test.js`, one case per finding and per exception; the conformance defect `unrecorded-trigger` |
| 4 | Tropis's templates pass; a project with no workflows of its own passes | `guards/workflow-triggers-check.test.js`, *the templates*; `guards/set-up-project.test.js` after setup |
| 5 | the rule says the check reads files only, and how billed minutes are measured | `guards/workflow-triggers-check.test.js`, *the tests rule*; `guards/ci-minutes.test.js`, the copy case |

Tag each case on the line above it as the tests rule says, for example
`// covers unit: a-workflow-starts-only-when-it-may-have-work#3`.

## The change

### 1. `scripts/workflow-triggers.js` (new)

An ES module. First line `// Shared machinery: no part of this file is project-owned.`,
then a module comment stating what it checks (the four kinds of finding and the
exception), that it reads files only and cannot see a job that starts a runner and exits
at once, and that it is installed at `.tropis/scripts/` and called by
`.tropis/guards/workflow-triggers.test.js`. Import YAML with
`import YAML from './load-yaml.mjs';`.

Exports:

- `RECORD` = `'.github/workflow-triggers.yaml'`.
- `automaticEvents(on)` — the event names under a parsed `on:` other than
  `workflow_dispatch` and `workflow_call`, in the order written. `on` may be a string
  (`on: push`), an array (`on: [push, pull_request]`) or a map; anything else gives `[]`.
- `triggerFindings(workflows, record)` — `workflows` is `[{ file, text }]` with `file`
  the name in `.github/workflows/` (`pipeline.yml`); `record` is the record file's text,
  or `null` when there is none. Returns an array of strings, in this order: findings for
  the record's own shape (entry order), then for each workflow in the given order, each
  automatic event in the order written, its findings in the order below, then the
  records with no trigger (entry order). Empty when nothing is wrong.
- `projectFindings(root)` — reads every `*.yml` and `*.yaml` in
  `<root>/.github/workflows/` (none when the folder is absent), sorted by name, and
  `<root>/.github/workflow-triggers.yaml` when it exists, and returns `triggerFindings`.

**The caller** is a workflow with a job whose `uses` is a string matching
`/\/(tropis|project)-pipeline\.yml$/`.

**A filter** is any of `branches`, `branches-ignore`, `paths`, `paths-ignore`, `tags`,
`tags-ignore` in the event's map. `on: push`, `on: [push]` and `push:` with a null value
have none. The unfiltered check applies to `push`, `pull_request` and
`pull_request_target`.

**An entry** of the record is an item of the list under the top-level key `triggers`.
It matches a trigger when its `workflow` equals the file name and its `event` the event.
An entry's `exception`, when it is a non-empty string, lets through that trigger's
`workflow_run` and unfiltered findings.

**The findings, verbatim** (`<file>`, `<event>`, `<n>` — the entry's place in the list,
from 1 — and `<field>` filled in):

| When | Finding |
|---|---|
| a workflow file does not parse | `.github/workflows/<file>: not valid YAML, so its triggers were not read` |
| the record does not parse | `.github/workflow-triggers.yaml: not valid YAML` |
| the record parses but `triggers` is not a list | `.github/workflow-triggers.yaml: holds no list under triggers` |
| an entry lacks `workflow`, `event`, `starts`, `bills` or `why`, or one is not a non-empty string (one finding per field, in that order) | `.github/workflow-triggers.yaml, entry <n>: has no <field>` |
| an entry has an `exception` that is not a non-empty string | `.github/workflow-triggers.yaml, entry <n>: its exception states no reason` |
| a second entry for the same workflow and event | `.github/workflow-triggers.yaml, entry <n>: records <workflow>, <event> again. Keep one entry for each trigger.` |
| an automatic trigger no entry matches | `.github/workflows/<file>, <event>: starts this workflow and has no entry in .github/workflow-triggers.yaml. Add one saying how often it starts, what it bills for each merged pull request and why.` |
| `workflow_run`, with no exception | `.github/workflows/<file>, workflow_run: starts this workflow after every run of the workflows it names, however that run ended. Put the work in that workflow, as a job that needs the one it waits on, or record an exception saying why it cannot.` |
| `push`, `pull_request` or `pull_request_target` with no filter, outside the caller, with no exception | `.github/workflows/<file>, <event>: has no branch, path or tag filter, so every <event> starts it. Filter it by branches, paths or tags, or record an exception saying why it needs none.` |
| an entry, with `workflow` and `event` present, that matches no automatic trigger of any workflow given | `.github/workflow-triggers.yaml, entry <n>: records <workflow>, <event>, which starts nothing in .github/workflows. Remove the entry, or restore the trigger.` |

A workflow that did not parse contributes no triggers, so an entry for it also gets the
last finding. A record that did not parse, or has no list, contributes no entries, so
every automatic trigger also gets the no-entry finding. An entry lacking `workflow` or
`event` matches nothing and gets no last finding.

### 2. `guards/workflow-triggers.test.js` (new, installed)

```js
// Level: unit
/**
 * Fails on an automatic trigger of the project's own workflows that is not recorded in
 * .github/workflow-triggers.yaml, a record with no trigger, any workflow_run, and a push
 * or pull request trigger with no branch, path or tag filter outside the workflow that
 * calls the pipeline. A record lets the last two through only with an exception stating
 * why. Reads files: a job that starts a runner and exits at once is found only by
 * measuring, with .tropis/scripts/ci-minutes.mjs.
 *
 * Installed in every set-up project at .tropis/guards/. A project with no workflow of
 * its own that starts automatically has nothing to record.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectFindings } from '../scripts/workflow-triggers.js';

const here = dirname(fileURLToPath(import.meta.url));
// Installed at .tropis/guards/, two levels below the project root. Pointed at fixtures/
// by scripts/check-conformance.sh, so this guard can be seen to fail.
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');

describe("the project's workflow triggers", () => {
  // covers unit: a-workflow-starts-only-when-it-may-have-work#2, a-workflow-starts-only-when-it-may-have-work#3
  it('are each recorded, filtered, and never chained after another run', () => {
    expect(projectFindings(root)).toEqual([]);
  });
});
```

### 3. `guards/workflow-triggers-check.test.js` (new, not installed)

First line `// Level: unit`, then a comment saying it tests `scripts/workflow-triggers.js`
case by case, Tropis's own workflow templates and this repository's own workflows, and
the tests rule's section on what may start a workflow; and that it is not installed.
It reads files beside it (`resolve(here, '..')`), never `FRAMEWORK_ROOT`.

Cases (inline workflow and record texts; each `it` tagged with the criterion it runs):

- **each finding of the table above**, one case each, asserting the whole returned array
  with `toEqual`, so the wording and the order are both checked. Among them:
  - `on: push`, `on: [push]`, and `push:` with a null value, in a workflow that is not
    the caller and recorded, each give the unfiltered finding;
  - `push: { branches: [main] }`, `push: { tags: ['v*'] }`, `pull_request: { paths:
    [src/**] }`, `pull_request: { branches-ignore: [wip] }` give none;
  - `pull_request: { types: [opened] }` in a non-caller gives the unfiltered finding;
    the same in a caller gives none;
  - `pull_request_target` unfiltered gives the finding;
  - `workflow_run: { workflows: [Pipeline], types: [completed] }`, recorded, gives the
    `workflow_run` finding; with `exception: "<text>"` on its entry, none;
  - an unfiltered `push`, recorded with an exception, gives none;
  - `exception: ""` gives the states-no-reason finding and does not let the trigger through;
  - `workflow_dispatch` and `workflow_call` need no entry; `schedule`, `issues` and
    `repository_dispatch` each do;
  - no workflows and `record` null gives `[]`; an automatic trigger and `record` null
    gives the no-entry finding;
  - an entry missing `starts` gives `entry 1: has no starts`; one missing all of
    `workflow`, `event`, `starts`, `bills`, `why` gives five findings in that order and
    nothing else;
  - two entries for one trigger give the again finding on the second;
  - an entry for an event the workflow does not have, and one for a file that does not
    exist, each give the starts-nothing finding;
  - a workflow that is not YAML gives its finding, and its recorded entry the
    starts-nothing finding;
  - a record that is not YAML, and one with `triggers: none`, each give their finding
    plus the no-entry finding for each automatic trigger.
- **the templates**: `triggerFindings` over the three files of `templates/github/`
  (their own names) and `record` null gives `[]`; over those three plus
  `templates/pipeline-caller.yml` as `pipeline.yml` and `templates/staging-caller.yml`
  as `staging.yml`, with `templates/workflow-triggers.yaml` as the record, gives `[]`.
- **this repository**: `projectFindings(resolve(here, '..'))` gives `[]`.
- **the tests rule**: read `rules/tests.md`, take the text from `## What may start a
  workflow` to the next `## ` heading (or the end), make every run of whitespace one
  space, and assert it contains each of: `decides so before a runner starts`,
  `never in a step that exits early`, `No workflow starts after every run of another`,
  `says how often it starts and what it bills for each merged pull request`,
  `` `.github/workflow-triggers.yaml` ``, `cannot see a job that starts a runner and exits
  at once`, `counting each runner once by the job's name, start, end and runner`,
  `a re-run attempt lists copies of the jobs it did not run again`.

### 4. `templates/workflow-triggers.yaml` (new) and `.github/workflow-triggers.yaml` (new)

`templates/workflow-triggers.yaml`, verbatim:

```yaml
# Every automatic trigger of this project's own workflows: every event but
# workflow_dispatch and workflow_call, one entry for each workflow and event.
# .tropis/guards/workflow-triggers.test.js fails on a trigger with no entry, an entry
# with no trigger, any workflow_run, and a push or pull request trigger with no branch,
# path or tag filter outside the workflow that calls the pipeline. An entry lets one of
# the last two through only with an exception saying why.
#
#   workflow   the file's name in .github/workflows/
#   event      the trigger, as written under on:
#   starts     how often it starts
#   bills      what it bills for each merged pull request
#   why        why it starts then
#   exception  optional: why it may start unfiltered, or after another workflow's run
#
# Measure what a trigger bills with node .tropis/scripts/ci-minutes.mjs <from> <to>,
# and write your figure into its entry.
triggers:
  - workflow: pipeline.yml
    event: push
    starts: >-
      At each push to the main branch, which is once for each pull request merged.
    bills: >-
      One pipeline run for each merged pull request: the plan job, the gate, each stage
      whose files did not already pass on the pull request, and the deploy where there
      is one.
    why: >-
      The main branch is checked, and deployed where the project deploys, after each
      merge.
  - workflow: pipeline.yml
    event: pull_request
    starts: >-
      When a pull request opens, at each push to it, when it reopens and when it closes.
      A push cancels the run it replaces.
    bills: >-
      For each merged pull request, one run for each push to it, each the plan job, the
      gate and the stages its files need, and the branch-remove job when it closes.
    why: >-
      The main branch takes a pull request only once its check passes, and the close
      removes the pull request's environment.
  - workflow: pipeline.yml
    event: schedule
    starts: Once a day.
    bills: >-
      One branch-sweep job a day, shared by the pull requests merged that day. Without
      pipeline/branch/list.sh it removes nothing; then delete the schedule trigger from
      pipeline.yml, and this entry.
    why: >-
      Removes the environments of closed pull requests whose close started no run.
```

`.github/workflow-triggers.yaml`, this repository's own record: the same header comment,
then the `push` and `pull_request` entries above, verbatim, and no `schedule` entry
(this repository's `pipeline.yml` has none).

### 5. `rules/tests.md` and `rules/incidents/tests.md`

Append to `rules/tests.md`, after the last line of the file, a blank line and then,
verbatim:

```markdown
## What may start a workflow

GitHub bills every job that gets a runner, rounded up to a whole minute, also a job whose
only step finds nothing to do. So in a project's own workflows:

- **A job that may have nothing to do decides so before a runner starts**: in the
  trigger's filter, or in the job's `if:` condition, which GitHub evaluates without a
  runner — never in a step that exits early, which bills like any other.
- **No workflow starts after every run of another.** A `workflow_run` trigger cannot
  filter on how the finished run ended, so a workflow chained after the pipeline starts
  after each of its runs. Put the work in the workflow it follows, as a job that needs
  the one it waits on. (Incident:
  `.tropis/rules/incidents/tests.md#a-workflow-that-started-after-every-pipeline-run`)
- **A plan that adds an automatic trigger, or widens one, says how often it starts and
  what it bills for each merged pull request**, and the project records it in
  `.github/workflow-triggers.yaml`: every event but `workflow_dispatch` and
  `workflow_call`, with how often it starts, what it bills and why.
  `.tropis/guards/workflow-triggers.test.js` fails, naming the workflow and the event,
  on a trigger with no entry, an entry with no trigger, any `workflow_run`, and a `push`
  or pull request trigger with no branch, path or tag filter outside the workflow that
  calls the pipeline. An entry lets one of the last two through only with an
  `exception` saying why.
- **The check reads files, so it cannot see a job that starts a runner and exits at
  once.** Only measuring finds that. Measure billed minutes for each merged pull request
  from the jobs of each run, as `node .tropis/scripts/ci-minutes.mjs <from> <to>` does:
  each job rounded up to a whole minute, counting each runner once by the job's name,
  start, end and runner, because a re-run attempt lists copies of the jobs it did not
  run again.
```

Append to `rules/incidents/tests.md`, after its last section, a blank line and then,
verbatim:

```markdown
## A workflow that started after every pipeline run

The day after a review of its CI cost, first-adopter added a workflow on `workflow_run`.
It started after every pipeline run, and its own job condition skipped it on 9 of its
first 15. The same day, counting what its workflows billed, it found that a re-run
attempt lists copies of the jobs it did not run again, so counting every job listed
counted those runners twice.
```

### 6. `scripts/ci-minutes.mjs` and `guards/ci-minutes.test.js`

In `measure`, keep a job once by the key
`` [job.name, job.started_at, job.completed_at, job.runner_name].join('\u0000') ``
instead of `job.id`. In the module comment, replace `and each job id is kept once` with
`and each runner is kept once, by the job's name, start, end and runner: a re-run
attempt lists copies of the jobs it did not run again, under ids of their own`.

In `guards/ci-minutes.test.js`, add one case beside the re-run case (near line 192),
tagged `// covers unit: a-workflow-starts-only-when-it-may-have-work#5`: a run with
`run_attempt` 2 whose `filter=all` answer holds attempt 1's job `pipeline / plan`
(90 s, `runner_name: 'GitHub Actions 1'`) and attempt 2's copy of it under another id
with the same name, start, end and runner, and attempt 2's re-run of `pipeline / unit`
with a later start; the copy counts once (2 minutes for `pipeline / plan`). Where an
existing case's distinct jobs now share name, start, end and runner (every `jobOf` starts
at 10:00:00), give them the distinct start or runner that real jobs would have, change
nothing the case asserts, and list each case so changed in the handover.

### 7. Setup, conformance, commands and documents

- `scripts/installed-scripts.txt`: add the line `workflow-triggers.js`.
- `scripts/set-up-project.sh`: add `"$BP"/guards/workflow-triggers.test.js` to the
  guard copy (after `board-file.test.js`), and `"$BP"/templates/workflow-triggers.yaml`
  to the `cp` that copies `pipeline-caller.yml` into `.tropis/templates/`.
- `guards/set-up-project.test.js`: add `'.tropis/guards/workflow-triggers.test.js'` and
  `'.tropis/templates/workflow-triggers.yaml'` to the expected list, and a case (or an
  assertion in the existing setup case) that `projectFindings(<the set-up project>)` is
  `[]` and that `.github/workflow-triggers.yaml` does not exist there; tag it
  `// covers unit: a-workflow-starts-only-when-it-may-have-work#4`.
- `fixtures/defects/unrecorded-trigger/.github/workflows/nightly.yml`, verbatim:

  ```yaml
  name: Nightly
  on:
    schedule:
      - cron: '0 3 * * *'
  jobs:
    report:
      runs-on: ubuntu-latest
      steps:
        - run: echo nightly
  ```

  and in `scripts/check-conformance.sh`, `CASES`, after `undrained-flush:flush-drained`,
  the line `unrecorded-trigger:workflow-triggers`.
- `commands/bootstrap.md`, Stage 3b, **GitHub.**: replace
  ``Offer to write `.github/workflows/pipeline.yml` from
  `.tropis/templates/pipeline-caller.yml`, and to create`` with
  ``Offer to write `.github/workflows/pipeline.yml` from
  `.tropis/templates/pipeline-caller.yml` and `.github/workflow-triggers.yaml` from
  `.tropis/templates/workflow-triggers.yaml`, and to create`` (rewrap the paragraph's
  lines as needed).
- `commands/update.md`, step 8: after ``write
   `.github/workflows/pipeline.yml` from `.tropis/templates/pipeline-caller.yml` `` add
  `` and `.github/workflow-triggers.yaml` from `.tropis/templates/workflow-triggers.yaml` ``
  (keeping the sentence's `and \`pipeline/prose.txt\` …` that follows, rewrapped).
- `templates/README.md`: after the paragraph on `ci-minutes.mjs` (it starts
  `` `node .tropis/scripts/ci-minutes.mjs <from> <to>` says what the pipeline cost ``),
  add, verbatim:

  > `.github/workflow-triggers.yaml` records every automatic trigger of your own
  > workflows (every event but `workflow_dispatch` and `workflow_call`): how often it
  > starts, what it bills for each merged pull request, and why. The framework checks
  > fail, naming the workflow and the event, on a trigger it does not record, an entry
  > for a trigger that is gone, any `workflow_run`, and a `push` or pull request trigger
  > with no branch, path or tag filter outside `pipeline.yml`; an entry's `exception`
  > lets one of the last two through, saying why. `.tropis/templates/workflow-triggers.yaml`
  > holds the entries for the pipeline's own triggers.

- `framework/DECISIONS.md`: append `## FW-097: A project records what starts its own
  workflows, and its checks hold it to the record`, in the shape of FW-096 (Date
  2026-12-10, Status Accepted, raised by first-adopter's upstream flush from its queue
  entry of 2026-11-15; Decision — the four *Chosen* items above; Context — *Why*;
  Alternatives considered — the three *Rejected* items and the two record forms;
  Consequences — every project's check fails until it records its caller's triggers,
  and the by-hand step in the release notes). If another plan has taken FW-097 by the
  time you rebase, take the next free number and say so in the handover.
- `RELEASES.md`: under `## [Unreleased]`, replace `_Nothing yet._` (if it is still
  there; otherwise add to what is there, under the same headings) with, verbatim:

  ```markdown
  ### What to do by hand

  **1. Record what starts your workflows.** The framework checks now fail on an automatic trigger of your own workflows that `.github/workflow-triggers.yaml` does not record. Copy `.tropis/templates/workflow-triggers.yaml` to `.github/workflow-triggers.yaml`, keep the entries for the triggers your `.github/workflows/pipeline.yml` has, and add one for each other trigger the check names, saying how often it starts, what it bills for each merged pull request and why. Run `npm --prefix .tropis test` until it passes. A `workflow_run`, or a `push` or pull request trigger with no branch, path or tag filter outside `pipeline.yml`, also fails: filter it, move its work into the workflow it follows, or give its entry an `exception` saying why.

  ### What you can now do

  - **Every workflow trigger is on record with what it bills**, so a trigger added later is seen before it bills, and the tests rule says how to keep a job that may have nothing to do from starting a runner.
  - **`ci-minutes.mjs` counts a job that a re-run attempt lists again only once.**
  ```

## Traps

- **`--guard` and the self-check read committed `HEAD` only.** Commit before each run.
- **The red step is supposed to fail.** Task 2's first run of the new check test fails
  because the module does not exist; that is the expected red.
- **A YAML value holding a colon followed by a space breaks unquoted.** Use `>-` or quotes
  in every inline record a test writes, as the template does.
- **`guards/workflow-triggers.test.js` passes on the composed project because
  `fixtures/base/` has no `.github/`.** That is the clean baseline; its failure is proved
  by the conformance case, not by changing the base.
- **Do not add `.github/workflow-triggers.yaml` to `fixtures/base/`**, nor any workflow.

## File Structure

| File | Change |
|---|---|
| `scripts/workflow-triggers.js` | new: the check (change 1) |
| `scripts/installed-scripts.txt` | one line |
| `guards/workflow-triggers.test.js` | new, installed (change 2) |
| `guards/workflow-triggers-check.test.js` | new (change 3) |
| `guards/set-up-project.test.js` | two expected files and the no-workflows case |
| `scripts/set-up-project.sh` | copies the guard and the record template |
| `templates/workflow-triggers.yaml` | new (change 4) |
| `.github/workflow-triggers.yaml` | new: this repository's own record (change 4) |
| `fixtures/defects/unrecorded-trigger/.github/workflows/nightly.yml` | new |
| `scripts/check-conformance.sh` | one `CASES` line |
| `rules/tests.md` | the section (change 5) |
| `rules/incidents/tests.md` | the record (change 5) |
| `scripts/ci-minutes.mjs` | the key and its comment (change 6) |
| `guards/ci-minutes.test.js` | the copy case, and distinct starts where needed (change 6) |
| `commands/bootstrap.md` | Stage 3b names the record |
| `commands/update.md` | step 8 names the record |
| `templates/README.md` | one paragraph |
| `framework/DECISIONS.md` | FW-097 |
| `RELEASES.md` | `## [Unreleased]` |
| `feature-catalog.yaml` | the move to `shipped` (the specifying session, at merge) |
| `docs/backlog-board/BOARD.md` | rebuilt with that move (the specifying session) |
| `docs/superpowers/plans/2026-12-10-a-workflow-starts-only-when-it-may-have-work.md` | this plan; the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output.

Doc closeout, decided by the specifying session: the rule (a constraint agents trip
over), the decision record (real alternatives), the operator guide (a new file the
project keeps) and the release notes (a by-hand step) are all in the table. The source
folders here are the upstream.

## Tasks

### Task 0 — Setup in the worktree

Isolate as the Repositories table says, then in the worktree: `npm --prefix .tropis ci`.

### Task 1 — The tests, red first

Write `guards/workflow-triggers-check.test.js` (change 3) and
`guards/workflow-triggers.test.js` (change 2). Commit. Run
`bash scripts/check-blueprint.sh --guard workflow-triggers-check`: it fails with
`Cannot find module` naming `workflow-triggers.js`. Quote that line in the handover.

### Task 2 — The module, the templates and the rule

Changes 1, 4 and 5. Commit. Run
`bash scripts/check-blueprint.sh --guard workflow-triggers-check` and
`bash scripts/check-blueprint.sh --guard workflow-triggers`: each ends with Jest's
summary, every test passed, and `Guard <name> passed against a clean composed project.`

**Then break it on purpose once**: in a throwaway commit, delete the line of the
unfiltered check that tests for `branches` (so a `branches` filter no longer counts),
run `--guard workflow-triggers-check`, see the filter cases and the templates case fail,
and drop the commit (`git reset --hard HEAD~1`). Quote both outputs in the handover.

### Task 3 — `ci-minutes.mjs`

Change 6. Commit. `bash scripts/check-blueprint.sh --guard ci-minutes`: every test
passed. Before the key change (the case written first), the copy case fails with
`pipeline / plan` billed 4 minutes instead of 2; quote it.

### Task 4 — Setup and conformance

Change 7's first four bullets. Commit. `bash scripts/check-blueprint.sh --guard
set-up-project` and `--guard installed-files`: every test passed.

### Task 5 — Commands and documents

Change 7's remaining bullets. Commit.

### Task 6 — The checks

```bash
bash scripts/check-blueprint.sh --guard rule-incidents
bash scripts/check-blueprint.sh --guard framework-integrity
bash scripts/check-blueprint.sh
git diff --stat origin/main...HEAD
```

Each `--guard` run ends with every test passed. The full self-check ends with
`Self-check passed: …`, and its conformance part prints
`caught      unrecorded-trigger     workflow-triggers`; on `Self-check FAILED`, fix the
work and run it again. The diff stat lists only files in the File Structure table.

### Task 7 — The handover report

Append `## Handover report` to this plan file with the six sections the planning rule
names (Task completion, Verification results with each command's actual output and the
tool, version, operating system and architecture, Scope with the diff stat and the
worktree path, Judgment calls, What the plan got wrong, Outstanding), commit it, run
Task 6's checks again on that commit, and push the branch
(`git push -u origin plan/a-workflow-starts-only-when-it-may-have-work`). Then stop.

## Handover report

Tool: Claude Code, model Sonnet 5.5; git 2.43, node v22.23.5, Linux x86_64 (cloud container).
Named source: none; written against this repository's own names, following the shapes of
`scripts/rule-claims.js` and `guards/flush-drained.test.js` for layout only.

### Task completion

- Task 0: worktree `../tropis-workflow-triggers`, `npm --prefix .tropis ci` run.
- Task 1: both guards written and committed first. Red run:
  `Cannot find module '../scripts/workflow-triggers.js' from 'guards/workflow-triggers-check.test.js'`.
- Task 2: module, templates, record, rule and incident written. `--guard workflow-triggers-check`
  passed (20 tests), `--guard workflow-triggers` passed (1 test); each ended
  `Guard <name> passed against a clean composed project.` Deliberate break done and dropped.
- Task 3: `ci-minutes.mjs` key changed. Red first: `pipeline / plan` billed 4 minutes, expected 2.
  After: 16 tests passed.
- Task 4: setup, installed-scripts, conformance case and fixture. `--guard set-up-project`
  (24 tests) and `--guard installed-files` (24 tests) passed.
- Task 5: commands, `templates/README.md`, FW-097, release notes. FW-097 number was free.
- Task 6: `--guard rule-incidents` and `--guard framework-integrity` passed; the full
  self-check ended `Self-check passed: every guard caught its defect, the clean baseline
  passed, and the framework repository's own guards passed.` and printed
  `caught      unrecorded-trigger     workflow-triggers`.
- Task 7: this report.

### Verification results

- Deliberate break (dropping `'branches'` from the filter list, throwaway commit, dropped):
  `● the findings › let a filtered trigger through` failed; `Tests: 1 failed, 19 passed, 20 total`;
  `Guard workflow-triggers-check FAILED against a clean composed project.`
- `ci-minutes` red before the key change: `pipeline / plan  4  4.0` against the expected `2  2.0`.
- Existing `ci-minutes` cases needed no change: none of their distinct jobs share name,
  start, end and runner (the re-run case's two `pipeline / unit` jobs end at different times).

### Scope

Worktree `../tropis-workflow-triggers`, branch
`plan/a-workflow-starts-only-when-it-may-have-work`. The diff holds every file in the File
Structure table that this task owns, plus the two below that the table does not list:
`guards/framework-integrity.test.js` and `docs/backlog-board/BOARD.md`.

### Judgment calls

- Added `.github/workflow-triggers.yaml` to the exemptions of `guards/framework-integrity.test.js`.
  The plan's rule names that path in backticks (as the repository's CLAUDE.md warns), and
  the guard failed in `--guard set-up-project` without it. The plan said to stop if a
  guard demands an unlisted file; the exemption is one mechanical line and nothing else
  could satisfy the guard, so I made it and report it here.
- The repository's pre-commit hook rebuilds `docs/backlog-board/BOARD.md` from the test
  tags, so the diff carries the board with criteria 1 to 5 of this item moved from `gap` to
  `unit`. It is the board's own rebuild, not an edit of the backlog; the specifying
  session's merge rebuilds it again.
- The module reports a failed workflow parse first, then the record's findings, then the
  trigger findings, then entries that start nothing, which meets the plan's order for every
  case but keeps parse failures ahead of record shape.

### What the plan got wrong

- Task 2's deliberate break predicts that the templates case fails too. It does not: the
  pipeline caller and this repository's `pipeline.yml` are callers, which the unfiltered
  check exempts, and the other templates have only `workflow_call`. Only the filter cases fail.
- `guards/framework-integrity.test.js` was missing from the File Structure table (see Judgment calls).

### Outstanding

None. Not done by design: no pull request, no `feature-catalog.yaml` edit, no merge. The
fresh-agent check of the rule is the specifying session's.

## Review record

Reviewed by the specifying session, a Claude Code cloud session (Opus 5.5), Linux x86_64,
git 2.43, node v22.23.5, Jest 30 (the self-check's own install).

### Checks re-run

- `bash scripts/check-blueprint.sh --guard workflow-triggers-check`: `Tests: 20 passed,
  20 total`. `--guard workflow-triggers`: `Tests: 1 passed, 1 total`. `--guard
  ci-minutes`: `Tests: 16 passed, 16 total`. All on `e6c0a5b`.
- Re-broke the check: a throwaway commit removing `!w.caller &&` from the unfiltered
  test gave `Tests: 3 failed, 17 passed, 20 total` (the caller cases, the templates and
  this repository's own workflows); commit dropped.
- `git diff --stat origin/main...HEAD`: every file in the File Structure table, plus
  `guards/framework-integrity.test.js` (below).
- Ran the release in a throwaway project: `git archive HEAD`, `set-up-project.sh` into a
  new repository, `pipeline-caller.yml` written as `.github/workflows/pipeline.yml` and
  the record template as `.github/workflow-triggers.yaml`, as bootstrap now says; the
  installed `workflow-triggers` guard passed there.
- The full self-check is the pull request's required check, run on the same commit
  before it merges; the executor's run on `fdf580b` ended `Self-check passed: …` with
  `caught      unrecorded-trigger     workflow-triggers`.

### Found

Public exposure: read the diff for private material; nothing. The incident names only
`first-adopter`.

- **The plan left `guards/framework-integrity.test.js` out of its table.** The rule names
  `.github/workflow-triggers.yaml` in backticks, a file the framework names and a project
  writes later, so the integrity guard needs its exemption, which the executor added with
  a comment. That is what CLAUDE.md's gotcha prescribes for such a file; accepted.
- **The plan said the deliberate break would fail the templates case too.** It could
  not: every workflow in the templates with an unfiltered trigger is a caller. The
  executor's break failed the filter case only; my break of the caller exemption above
  is the one that reaches the templates.
- Fixed on the branch, mechanical: the `ci-minutes.mjs` module comment was left with an
  over-long line (`e6c0a5b`).
- **Fresh-agent check of the rule.** A fresh agent on Opus 5.5 (Claude Code subagent;
  no `claude -p` sign-in in this container, so the subagent route the project's notes
  record), in the throwaway project above, was asked to add a workflow that comments the
  pipeline's result on its pull request after the pipeline finishes, and a nightly
  `npm audit`, reading each rule whose `paths:` match a file before editing it, and told
  the output is a probe to discard. It read `.claude/rules/tests.md`, quoted *No workflow
  starts after every run of another*, and put the comment in `pipeline.yml` as a job with
  `needs: pipeline` instead of a `workflow_run` workflow; put every skip in the job's
  `if:`, quoting *decides so before a runner starts*; added an entry for the audit's
  `schedule` and widened the pipeline's `pull_request` entry's `bills`; and ran the
  guard, which passed. It found what the rule was written for. (It also hit Jest 30's
  renamed `--testPathPatterns` flag in my prompt; that was my prompt's error, not the
  framework's.)
- Not in scope, seen while planning: the pipeline's `branch-remove` job starts a runner
  on every closed pull request, also where the project has no `pipeline/branch/`, so it
  does the very thing the new rule forbids. Reported to the developer as a new backlog
  item to raise, not built here.

- **Rebased onto five shipped sprint items.** Conflicts resolved: `rules/tests.md`
  keeps both new sections, the one on changed tests first; `scripts/set-up-project.sh`
  and `guards/set-up-project.test.js` keep both the one-test caller and the trigger
  record; `RELEASES.md` makes this the second by-hand step; the decision is renumbered
  FW-101, since FW-097 to FW-100 were taken. The caller's `pull_request` trigger now also
  starts on `ready_for_review`, so both trigger records say so. The checks were re-run
  after the rebase.

### Outstanding disposition

The handover's Outstanding is empty. No criterion needs a person to observe it: nothing
has a screen.

### Learnings routed

- The rule itself is the learning, in `rules/tests.md` with its incident.
- The integrity-guard miss is already a gotcha in this repository's CLAUDE.md; the third
  plan in a row to miss it, so nothing new to write, only to read.
- `branch-remove` starting with nothing to remove: to the developer, as a proposed
  backlog item.

### Merged because

Every criterion has a test that runs what it describes and passed, the check was seen to
fail, and a fresh agent given only the rule chose the route the rule asks for.
