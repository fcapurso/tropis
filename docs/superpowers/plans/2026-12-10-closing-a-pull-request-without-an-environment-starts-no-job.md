# Closing a pull request that has no environment starts no job — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a pull request that never had an environment starts no job when it closes;
one that has an environment is removed as today, and one whose marker was lost is
removed by the sweep.

**Backlog item:** `closing-a-pull-request-without-an-environment-starts-no-job` in
`feature-catalog.yaml` (type improvement). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — the closing job starts only for a pull
request that the pipeline marked when it created its environment.

**Model tier: Medium.** The workflow and script changes are given verbatim; the tests
are specified case by case but are written against the guard's own helpers, which takes
some reading.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped` and merges. Stop after Task 5. Do not open a
pull request, edit `feature-catalog.yaml` or merge.

**Merges after:** one-end-to-end-spec-runs-on-a-deployed-environment, a-workflow-starts-only-when-it-may-have-work, stage-lock-for-shared-resources, a-changed-test-says-why

**Fresh-agent check owed:** none. Nothing under `framework/` or `rules/` changes what
an agent is told; the change is to the shipped workflow, a script and the operator
guide. **No manual check is owed before merge:** nothing has a screen. The label on a
real run is observed after a release carrying this is installed in a project with
`pipeline/branch/`, as the release notes ask.

## Why

Every closing pull request starts `branch-remove`, which checks out, installs Node,
restores packages and plans, only to find in most cases that there is nothing to remove:
a prose pull request never got an environment, and a project with no
`pipeline/branch/` has none at all. In a second project, 46 of 80 closing jobs in its
first days ran under 20 seconds; in the first adopter, 28 of 37. Each is a billed
minute. FW-078 already made the close start that one job alone; a decision taken in
another job would cost the same minute. So the decision must come from what a job's
`if` can read without a runner: the event payload, or the repository's settings.

**Chosen: a label on the pull request, `tropis-environment`.** `branch create
--if-open <number>`, once GitHub says the pull request is open and before it runs
`create.sh`, adds that label to the pull request. The `closed` event's payload carries
the pull request's labels, so `branch-remove` starts only when
`contains(github.event.pull_request.labels.*.name, 'tropis-environment')`. The label is
added *before* the environment is created, so a creation cut short by a cancel still
leaves the marker, and an environment never exists without one except when a person
removes the label. That case, and an environment created by a release before this one,
is what the sweep (`pipeline/branch/list.sh`) already removes: criterion 3. When the
label cannot be added, `branch create` exits 1 naming the permission and creates
nothing, so a project never gets an environment that its close will not remove.

Adding a label needs `pull-requests: write`. The caller template grants it; a project
whose own caller still grants `pull-requests: read` and has `pipeline/branch/` sees its
create fail with that message until it changes one word — the release notes say so.
A project without `pipeline/branch/` never runs `branch-create`, so it needs nothing.

**Rejected:**
- a repository variable (`vars.*`) saying the project has environments: it needs an
  admin to set it, and it cannot tell a prose pull request from another;
- a skip-marker on pull requests that have no environment: every pull request of a
  project without environments would carry a label, and the plan job, which never
  writes, would need write;
- the pull request's body or title as the marker: people edit them;
- leaving `branch-remove` as it is and only making it cheaper: it still bills a minute.

**Consequence, accepted:** the label stays on a pull request after its environment is
removed. A reopen re-adds it anyway (adding a label it has is a no-op), and a second
close only removes again, which `remove.sh` must already survive.

## What the specifying session verified on 2026-12-10, against `origin/main` at `bd0bafc`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- `templates/github/tropis-pipeline.yml`, job `branch-remove`: `if: ${{
  github.event.action == 'closed' }}`, and the comment above it starting `# A closed
  pull request starts this job alone.` Job `branch-create` runs `node
  .tropis/scripts/pipeline.mjs branch create "$HEAD_REF" --if-open "$PR_NUMBER"` with
  `GH_TOKEN: ${{ github.token }}`, `HEAD_REF`, `PR_NUMBER` and `TROPIS_SECRETS` in its
  env. `branch-create` declares no `permissions`, so it has what the caller grants.
- `templates/pipeline-caller.yml`: the job `pipeline` grants `actions: read`,
  `contents: read`, `pull-requests: read`, after a comment starting `# What the
  pipeline's token may do.` This repository's own `.github/workflows/pipeline.yml` grants
  the same and this repository has no `pipeline/branch/`: leave it unchanged.
- `scripts/pipeline.mjs`, `branchCommand` (near line 1077): with `--if-open`, it asks
  `askGitHub(['api', \`repos/${repository}/pulls/${openNumber}\`])`, returns 0 when the
  state is not `open`, and then runs `create.sh` through `runScript`. `askGitHub` is
  the module's helper that runs `gh` and returns `{ value }` or `{ error }`; read it
  before using it for a POST. `commandList()` (near line 2020) has the line
  `'# When a pull request closes, the plan says branch=filled and it does not say prose=yes.'`.
- `PIPELINE_PERMISSIONS` and `permissionGaps` accept `write` as a grant, so the caller
  template's change keeps `pipeline.mjs permissions` satisfied.
- GitHub's REST endpoint `POST /repos/{owner}/{repo}/issues/{number}/labels` with
  `labels[]` adds labels to a pull request and creates a label the repository lacks; a
  `GITHUB_TOKEN` needs `pull-requests: write` (or `issues: write`) for it. The `closed`
  webhook payload's `pull_request.labels` lists the labels as they stand at the close.
- `guards/pipeline.test.js`: `describe('branch create --if-open', …)` (near line 1928)
  has a stub `gh` that answers only `api repos/acme/app/pulls/7` and logs every call to
  `STUB_LOG`; its first test asserts the log is exactly that one call. Near line 3271,
  the test `starts only branch-remove on a closing pull request, and it decides and
  removes on its own` asserts `remove.if` equals `"${{ github.event.action == 'closed' }}"`.
  Near line 3387 a helper `holds(condition, event, action)` evaluates job conditions;
  read it to see whether it can evaluate a `contains(...labels...)` expression.
- `templates/README.md`: the paragraphs near lines 250-275 describe removal on close,
  the sweep and prose pull requests; near line 213 the three permissions the caller
  grants.

---

## Delivers

closing-a-pull-request-without-an-environment-starts-no-job

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-closing-env-exec -b plan/closing-a-pull-request-without-an-environment-starts-no-job origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Change an
  existing assertion only where a task says so, and list each one in the handover.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | `branch create --if-open` labels the pull request before `create.sh`; the command list's closing line |
| `templates/github/tropis-pipeline.yml` | `branch-remove` starts only for a labelled pull request; comments |
| `templates/pipeline-caller.yml` | `pull-requests: write`, with a comment saying why |
| `guards/pipeline.test.js` | the changed assertions and the new tests of Task 3 |
| `templates/README.md` | the marker, the permission, and the sweep as its net |
| `framework/DECISIONS.md` | the next free FW number |
| `RELEASES.md` | a by-hand step and a bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `building`, then `shipped` (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt with those moves (the specifying session) |
| `docs/superpowers/plans/2026-12-10-closing-a-pull-request-without-an-environment-starts-no-job.md` | this plan; the handover report; the review record (the specifying session) |

## Task 1 — `branch create` marks the pull request

In `scripts/pipeline.mjs`:

1. Add a module constant next to `BRANCH_ACTIONS`, with this comment:

   ```js
   /**
    * The label `branch create --if-open` puts on a pull request before it creates the
    * environment. The closing event's payload carries it, so the workflow starts the
    * job that removes an environment only for a pull request that has one.
    */
   export const ENVIRONMENT_LABEL = 'tropis-environment';
   ```

2. In `branchCommand`, after the `if (state !== 'open') { … return 0; }` block and
   before `const env = stageEnv();`, add the label with `gh api -X POST
   repos/<repository>/issues/<number>/labels -f labels[]=tropis-environment`, through
   `askGitHub` if it can send that call (read it first; if it cannot, run `gh` the way
   `askGitHub` does). On failure write to stderr, and return 1 without running
   `create.sh`:

   ```
   branch: could not label pull request #<n> tropis-environment, so its environment is not created: <why>
   The label is what starts the job that removes the environment when the pull request closes. Grant pull-requests: write to the job that calls the pipeline, as .tropis/templates/pipeline-caller.yml does.
   ```

   On success, write `branch: labelled pull request #<n> tropis-environment\n` to stdout.
   Without `--if-open` nothing changes: no label, no call.

3. Update the doc comment of `branchCommand` to say that `--if-open` labels the pull
   request before `create.sh` and exits 1, creating nothing, when it cannot.

4. In `commandList()`, replace the line
   `'# When a pull request closes, the plan says branch=filled and it does not say prose=yes.'`
   with
   `'# When a pull request labelled tropis-environment closes, the plan says branch=filled and it does not say prose=yes.'`
   and the create line's comment, `'# When the plan says create=run: …'`, gets at its
   end, before the closing quote: ` It labels the pull request tropis-environment first.`

## Task 2 — the workflows

1. `templates/github/tropis-pipeline.yml`, job `branch-remove`: replace its `if` with

   ```yaml
       if: ${{ github.event.action == 'closed' && contains(github.event.pull_request.labels.*.name, 'tropis-environment') }}
   ```

   and replace its three-line comment with

   ```yaml
     # A closed pull request labelled tropis-environment starts this job alone: branch
     # create labels a pull request before it creates its environment, so a pull
     # request that never had one, and every pull request of a project without
     # environments, starts no job when it closes. It decides whether the branch slot
     # is filled and whether the pull request was prose alone, and removes the
     # environment only when the slot is filled and it was not. A label removed by
     # hand, or an environment made before the label existed, is the sweep's.
   ```

2. Same file, the comment above `branch-create` (starting `# Opening or reopening a pull
   request that is not prose creates the environment,`): add a sentence after its first
   sentence: `It labels the pull request tropis-environment before it creates anything,
   which needs pull-requests: write.` Rewrap to the file's width.

3. `templates/pipeline-caller.yml`: change `      pull-requests: read` to
   `      pull-requests: write`, and in the comment above the `permissions:` block, after
   the sentence ending `to skip code that already passed.`, add: `It labels a pull
   request whose environment it creates, so that closing it removes the environment;
   that is the write.` Rewrap to the file's width.

## Task 3 — the guards

In `guards/pipeline.test.js`:

1. `describe('branch create --if-open', …)`: teach the stub `gh` to answer
   `api -X POST repos/acme/app/issues/7/labels -f labels[]=tropis-environment` (match
   whatever exact argument list Task 1 sends) with `[]` and exit
   `${STUB_LABEL_EXIT:-0}`, writing `$STUB_LABEL_ERR` to stderr. Then:
   - change the first test's expected log to the two calls, the pulls GET then the label
     POST, and expect stdout to contain `labelled pull request #7 tropis-environment`;
     list this changed assertion in the handover;
   - new: when the label call fails (`STUB_LABEL_EXIT=1`, `STUB_LABEL_ERR` `HTTP 403`),
     the status is 1, `create.sh` did not run (no marker file), and stderr contains
     `could not label pull request #7`, `HTTP 403` and `pull-requests: write`;
   - new: a closed pull request makes no label call (the log is the GET alone);
   - new: `branch create feature/x` without `--if-open` makes no `gh` call at all and
     runs `create.sh`.
2. The test near line 3271: change the expected `remove.if` to the new expression (list
   it in the handover). Add an assertion that the `branch-create` job's comment or step
   is unchanged in what it runs, so the label comes from the script and not a workflow
   step.
3. New test beside it: `the closing job starts only for a pull request labelled
   tropis-environment` — read `templates/github/tropis-pipeline.yml` and assert the
   `branch-remove` `if` contains both `github.event.action == 'closed'` and
   `contains(github.event.pull_request.labels.*.name, 'tropis-environment')`, and that
   the label string equals the `ENVIRONMENT_LABEL` the script exports (import it as the
   guard imports the module's other exports). If `holds()` near line 3387 evaluates job
   conditions for a `closed` event, extend it, or the call, so that `branch-remove`
   holds with the label in the payload and does not without it; if it cannot be extended
   simply, say so in the handover and keep the string assertions.
4. The caller template: assert `jobs.pipeline.permissions['pull-requests']` is `write`
   where the guard already reads the caller (near line 3242).

Run the guard after each change: commit, then `bash scripts/check-blueprint.sh --guard
pipeline` (see *Traps*).

## Task 4 — the documents

1. `templates/README.md`: in the paragraph near line 270 that starts `A pull request
   whose files are all prose or framework`, change `and closing it removes nothing` to
   `and closing it starts no job`. Before that paragraph, add one paragraph:

   > Creating a pull request's environment first labels the pull request
   > `tropis-environment`, and only a closing pull request with that label starts the
   > job that removes an environment, so a pull request that never had one costs nothing
   > when it closes. Labelling needs `pull-requests: write` in the workflow that calls
   > the pipeline, as `.tropis/templates/pipeline-caller.yml` grants; without it, the
   > environment is not created and the job says why. An environment whose pull request
   > lost the label, because someone removed it or it was created before the label
   > existed, is left to the sweep, so a project with `pipeline/branch/` wants
   > `list.sh`.

   Near line 213, the paragraph naming the three permissions the caller grants (`as
   .tropis/templates/pipeline-caller.yml does;`): change that clause to say the caller
   template grants `actions: read`, `contents: read` and `pull-requests: write`, the
   write being for the label described below, and that read is enough for a project
   without `pipeline/branch/`.

2. `framework/DECISIONS.md`: append a record with the next free number (FW-098 at the
   time of writing; take whatever is next at rebase), in the shape of the records
   before it: **Decision** (the label, added before creation, and the job's `if`),
   **Context** (the measurements in *Why*), **Alternatives considered** (the four in
   *Why*), **Consequences** (the caller's write permission and the by-hand step; the
   sweep as the net for a lost label; the label stays after removal). Status: Accepted;
   built by the backlog item `closing-a-pull-request-without-an-environment-starts-no-job`.

3. `RELEASES.md`, under `## [Unreleased]`:
   - under `### What to do by hand`, a numbered step after the existing ones:
     **Let your pipeline label pull requests that get an environment.** Only for a
     project with `pipeline/branch/`. `/update` never rewrites
     `.github/workflows/pipeline.yml`, which is yours. Change `pull-requests: read` to
     `pull-requests: write` in its job's `permissions`, as in
     `.tropis/templates/pipeline-caller.yml`. Until you do, opening a pull request fails
     its environment's creation with a message saying this. Pull requests already open
     with an environment carry no label: add `tropis-environment` to each by hand, or
     rely on the sweep, which needs `pipeline/branch/list.sh`.
   - under `### What you can now do` (or the section the file uses for savings; read
     it), a bullet: **Closing a pull request that never had an environment starts no
     job**, so a prose pull request, and every pull request of a project without
     environments, no longer bills a minute when it closes (FW-0xx).

## Task 5 — verification, then the handover report

1. Commit, then run `bash scripts/check-blueprint.sh --guard pipeline` and
   `bash scripts/check-blueprint.sh --guard framework-checks-workflow`; both pass.
2. Run `bash scripts/check-blueprint.sh` (the whole self-check); it passes.
3. `git diff --stat origin/main...HEAD` lists only files in *File Structure*.
4. Write the handover report under `## Handover report` at the end of this plan, with
   the sections `### Task completion`, `### Verification results` (each command and
   its last line), `### Scope`, `### Judgment calls`, `### What the plan got wrong`,
   `### Outstanding`. Commit it, push the branch, and stop.

## Traps

- **The self-check reads committed `HEAD` only.** Commit before each `--guard` run.
- **`pipeline.test.js` pins the order and contents of workflow steps** in several
  places. Adding no step to `branch-create` keeps those intact: the label is the
  script's job, not a new workflow step.
- **`.github/workflows/` is this repository's installed release and its own caller.**
  Do not touch it; this repository has no `pipeline/branch/`.
- **A colon followed by a space inside an unquoted YAML value breaks the parse**, in
  the workflow comments too if they sit inside a value: keep the new text in comments.
- **Another plan may take the next FW number before you merge.** Take the next free
  number at rebase.

## Handover report

### Task completion

Tasks 1 to 4 done as specified (script, workflows, guards, documents); FW-102 is the
decision number (the next free one after FW-098 on `origin/main`). Task 5 below.

### Verification results

Claude Code cloud session, Linux x86_64, node v22, git 2.43.

- `bash scripts/check-blueprint.sh --guard pipeline`: `Guard pipeline passed against a clean composed project.` (271 tests)
- `bash scripts/check-blueprint.sh --guard framework-checks-workflow`: `Guard framework-checks-workflow passed against a clean composed project.`
- `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- `git diff --stat origin/main...HEAD`: only files in *File Structure*, plus this plan.

### Scope

Files: `scripts/pipeline.mjs`, `templates/github/tropis-pipeline.yml`,
`templates/pipeline-caller.yml`, `guards/pipeline.test.js`, `templates/README.md`,
`framework/DECISIONS.md`, `RELEASES.md`, and this plan. Nothing under `.claude/`,
`.tropis/` or `.github/`. Named source: none; written against this repository's own
`askGitHub`, which sends the POST unchanged.

Existing assertions changed: the first `branch create --if-open` test (log is now the
pulls GET then the label POST); the `remove.if` expectation; the command-list line for a
closing pull request; the `NO_PERMISSIONS` regex (accepts `read` or `write`); the
comparison of `templates/pipeline-caller.yml` with this repository's own
`.github/workflows/pipeline.yml` (see below).

### Judgment calls

- `holds()` was extended with an optional `labels` argument that evaluates the
  `contains(...labels...)` expression, so `branch-remove` is shown to hold only with the
  label on a closed event.
- The caller template's explanation of the write sits at the end of the comment, as its own
  sentences, so the existing lines keep their wrapping.

### What the plan got wrong

- A guard (`GitHub workflow › declares token permissions…`) asserts that this
  repository's own `.github/workflows/pipeline.yml` equals the caller template apart from
  the sweep triggers. The plan said to leave `.github/` unchanged and did not list that
  guard, so the template change turned it red. Fixed in the guard: it now strips the
  new explanatory sentences and reads `write` as `read` in the template before comparing,
  and asserts the template does differ. Remove that normalisation once a release carrying
  this is installed here.
- Two other guards read the old wording (the command list's closing line, and the
  `NO_PERMISSIONS` regex ending in `pull-requests: read`); both are listed above.

### Outstanding

- Nothing was observed on a real GitHub run: the label on a live pull request, and the
  closing job not starting, are for after a release carrying this is installed in a project
  with `pipeline/branch/`, as the plan says.
- The guard's normalisation of this repository's own caller (above) should be dropped
  when this release is installed here.

## Review record

### Checks re-run

- `bash scripts/check-blueprint.sh --guard pipeline` on `02c64e4` (after the review's
  rewrap commit): `Guard pipeline passed against a clean composed project.` 271 tests.
  Claude Code cloud session, node v22, git 2.43.0, Linux x86_64.
- Re-broke the guard: a throwaway commit putting `branch-remove`'s `if` back to
  `${{ github.event.action == 'closed' }}` gave `Tests: 2 failed, 269 passed, 271
  total`; the commit was dropped.
- `git diff --stat origin/main...HEAD`: the eight files of *File Structure* (the plan,
  `RELEASES.md`, `framework/DECISIONS.md`, `guards/pipeline.test.js`,
  `scripts/pipeline.mjs`, `templates/README.md`, `templates/github/tropis-pipeline.yml`,
  `templates/pipeline-caller.yml`). The whole self-check is left to the pull request's
  required check, which runs it on the same commit.

### Found

Public exposure: read the diff for names, paths and hostnames; nothing.

- The plan was wrong that `.github/workflows/pipeline.yml` could stay untouched with no
  guard noticing: a guard compares it with the caller template. The executor normalised
  the comparison as the guard already does for the sweep triggers, which is the
  existing pattern for a caller change this repository takes only on install. Kept.
- Three comment lines ran past their file's width (the workflow, the doc comment of
  `branchCommand`, the README). Fixed on the branch by the reviewer, mechanically, in
  `02c64e4`.
- A pull request from a fork gets a read-only token, so its label, and with it its
  environment's creation, fails with the message naming the permission. Before this
  its creation ran without the stage's secrets. No change: the message says why.

- At the rebase onto the items this plan merged after: the decision became FW-102
  (FW-099 to FW-101 had landed), its release-notes step became 3, and
  `templates/workflow-triggers.yaml`, shipped meanwhile by
  `a-workflow-starts-only-when-it-may-have-work`, said every closing pull request
  bills a `branch-remove` job; its entry now says only one labelled
  `tropis-environment` does. A file outside *File Structure*, changed by the reviewer
  because it did not exist when the plan was written. The backlog item moved to
  `shipped` in this pull request.

### Outstanding disposition

- The label on a real pull request and the closing job not starting are observed only
  after a release carrying this is installed in a project with `pipeline/branch/`: the
  release notes' by-hand step names the permission, and the developer sees it on the
  first adopter's next pull request. No backlog item.
- The guard's normalisation of the caller comparison is dropped when a release carrying
  this is installed here, as the sweep-trigger one is: it fails then on its own
  `not.toBe` assertion, so it cannot be forgotten. No backlog item.

### Learnings routed

- A plan that changes `templates/pipeline-caller.yml` must list `guards/pipeline.test.js`
  for the comparison with this repository's own caller: saved to project memory for the
  sessions planning here; not a rule, since the guard names it on the first run.

### Merged because

Every criterion is met by the label added before creation and the job's `if`, each
pinned by a guard that goes red without it, and the self-check is green.
