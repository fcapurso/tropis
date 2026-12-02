# What a failed integration stage produced can be downloaded — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** when the integration job of Tropis's pipeline fails on GitHub, whatever the
stage wrote to `integration-evidence/` is uploaded as an artifact, as the deployed
end-to-end job already does for `end-to-end-evidence/`.

**Backlog item:** `integration-stage-keeps-its-evidence` in `feature-catalog.yaml` (type
improvement).

**One plan:** what becomes true is one sentence — a failed integration job keeps what
its stage wrote to `integration-evidence/` as a downloadable artifact for 7 days.

**Model tier: Small.** Every change is given verbatim below.

**Merge authority: parent review.** The specifying session reviews and merges. Stop
after Task 4; do not open a pull request, write a review record or merge.

**Merges after:** backlog-board-online-without-a-checkout

**What the specifying session verified on 2026-12-02, against `origin/main` at `92a11fe`
(git 2.43.0, node v22.23.5, Linux x86_64, in a Claude Code cloud session):**

- In `templates/github/tropis-pipeline.yml`, job `integration` has three steps:
  `actions/checkout@v7`, `actions/setup-node@v7` (with the npm cache lines), and
  `- run: node .tropis/scripts/pipeline.mjs run integration` with
  `env: TROPIS_SECRETS: ${{ toJSON(secrets) }}`. It has no upload step.
- Job `end-to-end-deployed` in the same file ends with this step, which is the model:

  ```yaml
      - if: failure()
        uses: actions/upload-artifact@v7
        with:
          name: end-to-end-evidence
          path: end-to-end-evidence/
          retention-days: 7
          if-no-files-found: ignore
  ```

  `guards/pipeline.test.js`, in `describe('GitHub workflow')`, the case
  `tests the pull request's own deployed commit in a job of its own, which the gate waits for`,
  asserts that step exactly. No guard asserts the integration job's step count or its
  last step, so adding a step breaks no existing case.
- `scripts/pipeline.mjs` runs a stage script with `cwd: root`, the checkout's root, so a
  folder the script writes as `integration-evidence/` is at the path the upload reads.
- `templates/README.md` is the operator guide projects receive as `.tropis/README.md`.
  Its section `## The pipeline` opens with the paragraph naming the stages, then the
  paragraph starting `You own \`pipeline/\` at the project root.` — the place a project
  reads how to fill a stage. It mentions `end-to-end-evidence/` once, further down, and
  nothing about the integration stage's files.
- `.github/workflows/tropis-pipeline.yml` is this repository's installed copy and is
  identical to the template today; it changes only when a release is installed.

**Decided by the specifying session:**

1. **Name `integration-evidence/`, artifact `integration-evidence`, kept 7 days,
   `if-no-files-found: ignore`** — the end-to-end job's shape with the stage's name, so a
   project learns one convention. `ignore` is what makes a run with no folder upload
   nothing and fail nothing (criterion 2).
2. **Only the pipeline's `integration` job.** The staging workflow's `stages` matrix and
   the runner `end-to-end` job are left as they are: the backlog item names the
   integration job, and widening it is a separate decision.
3. **No decision record.** No alternative was weighed; it repeats FW-074's upload for
   another stage. The operator guide paragraph and the guard are the closeout.

---

## Delivers

integration-stage-keeps-its-evidence

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-integration-evidence -b plan/integration-stage-keeps-its-evidence origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the backlog item states them)

1. When the integration job fails, what the stage left in its evidence folder is
   uploaded as an artifact, as the deployed end-to-end job does for its own.
2. A run that leaves no such folder uploads nothing and fails nothing.
3. The folder's name and how long the artifact is kept are written where a project
   fills the stage.

## The change

### The workflow

In `templates/github/tropis-pipeline.yml`, job `integration`, after the step

```yaml
      - run: node .tropis/scripts/pipeline.mjs run integration
        env:
          TROPIS_SECRETS: ${{ toJSON(secrets) }}
```

add, as the job's last step:

```yaml
      - if: failure()
        uses: actions/upload-artifact@v7
        with:
          name: integration-evidence
          path: integration-evidence/
          retention-days: 7
          if-no-files-found: ignore
```

Nothing else in the file changes.

### The operator guide

In `templates/README.md`, section `## The pipeline`, directly after the paragraph that
starts `You own \`pipeline/\` at the project root.` and ends
`including why a deploy was held or skipped.`, add this paragraph (a blank line before
and after):

```markdown
If the integration stage fails on GitHub, whatever `pipeline/integration.sh` wrote to
`integration-evidence/` at the project root is kept as an artifact named
`integration-evidence` for 7 days: a log, a response, a dump of the service it talked
to. A run that writes no such folder uploads nothing, and fails nothing for it.
```

### The guard

In `guards/pipeline.test.js`, inside `describe('GitHub workflow', …)`, directly after
the case `tests the pull request's own deployed commit in a job of its own, which the gate waits for`
(it ends with the line `expect(gateRun).toContain('end-to-end-deployed=$END_TO_END_DEPLOYED');`
and `});`), add:

```js
  it('keeps what a failed integration stage wrote, and tells the project where to write it', () => {
    const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
    const steps = jobs.integration.steps;
    const run = steps.findIndex((step) => step.run === 'node .tropis/scripts/pipeline.mjs run integration');
    expect(run).toBeGreaterThan(-1);
    const upload = steps.at(-1);
    expect(steps.indexOf(upload)).toBeGreaterThan(run);
    expect(upload.if).toBe('failure()');
    expect(upload.uses).toBe('actions/upload-artifact@v7');
    expect(upload.with).toEqual({
      name: 'integration-evidence',
      path: 'integration-evidence/',
      'retention-days': 7,
      'if-no-files-found': 'ignore',
    });
    const guide = readFileSync(join(blueprint, 'templates/README.md'), 'utf8').replace(/\s+/g, ' ');
    expect(guide).toContain('wrote to `integration-evidence/` at the project root is kept as an artifact named `integration-evidence` for 7 days');
    expect(guide).toContain('A run that writes no such folder uploads nothing');
  });
```

`readFileSync`, `join`, `blueprint` and `YAML` are already in scope in that file; add
nothing to the imports.

## Traps

- **The self-check reads `HEAD` only.** Commit before each run.
- **`npm --prefix .tropis test` runs the installed release's checks, not this source.**
  It must stay green; it shows nothing of this change.
- **Run the guard alone the way the self-check stages it.** Run
  `bash scripts/check-blueprint.sh` once first so `.self-check/` exists. Then build a
  stage: `S=$(mktemp -d) && git archive HEAD | tar -x -C $S && echo '{"type":"module"}' > $S/package.json && cp $S/templates/framework-jest.config.js $S/jest.config.js && ln -s "$PWD/.self-check/node_modules" $S/node_modules`,
  and from `$S`:
  `node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/pipeline.test.js -t "GitHub workflow"`.
  Rebuild the stage after each commit.
- **Do not edit `.github/workflows/`.** It is this repository's installed copy.
- **The guard joins the README's whitespace into single spaces** before searching,
  because the paragraph wraps across lines. Keep the paragraph's words exactly as in
  *The operator guide*; a rewording breaks the guard on purpose.
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*.

## File Structure

| File | Change |
|---|---|
| `templates/github/tropis-pipeline.yml` | one upload step at the end of job `integration` |
| `templates/README.md` | one paragraph in *The pipeline* |
| `guards/pipeline.test.js` | one case in *GitHub workflow* |
| `feature-catalog.yaml` | the item to `shipped`, with a comment mapping criteria to evidence (Task 3) |
| `docs/backlog-board/bands.yaml` | the item's block removed (Task 3) |
| `docs/backlog-board/index.html` | only if the board's hook rebuilt and staged it |
| `docs/superpowers/plans/2026-12-02-integration-stage-keeps-its-evidence.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output.

Doc closeout, decided by the specifying session: the operator guide paragraph is the
closeout. No decision record, no rule. A release-note line is the developer's at
`/release`.

## Tasks

### Task 0 — Setup in the worktree

`npm --prefix .tropis ci`, then `git status --porcelain` (expected: nothing), then
`bash scripts/check-blueprint.sh` (expected: last line starts `Self-check passed`).
Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The guard, red before the change

Add the case from *The guard*. Commit. Build a stage and run the *GitHub workflow* cases
alone (*Traps*). Expected: the new case fails, and every other case in *GitHub workflow*
passes. The new case's failure is at `expect(upload.if).toBe('failure()')`, received
`undefined` (the integration job's last step today is the run step, which has no `if`).
Paste the `Tests:` line and the failing expectation. If it fails any other way, fix the
case to match *The guard* and run it again.

### Task 2 — The change

Make the changes under *The workflow* and *The operator guide*. Commit. Rebuild the
stage and run the *GitHub workflow* cases: all pass. Paste the `Tests:` line.

Then two red checks, each in a scratch copy of the stage (not the worktree), discarded
after:

1. In `templates/github/tropis-pipeline.yml`, change the new step's
   `if-no-files-found: ignore` to `if-no-files-found: error`. The new case fails at the
   `upload.with` comparison. Paste the line naming `if-no-files-found`.
2. In `templates/README.md`, change `for 7 days` in the new paragraph to `for 5 days`.
   The new case fails at the first `toContain` on the guide. Paste the line.

### Task 3 — The backlog and the board

1. In `feature-catalog.yaml`, on `integration-stage-keeps-its-evidence`: set
   `status: shipped` (if it does not read `building`, set `shipped` anyway and say so);
   leave `acceptanceCriteria` as they are; set `modules` to
   `templates/github/tropis-pipeline.yml`, `templates/README.md` and
   `guards/pipeline.test.js`; make sure `refs` holds
   `docs/superpowers/plans/2026-12-02-integration-stage-keeps-its-evidence.md`. Add,
   directly above `- id: integration-stage-keeps-its-evidence` (below any comment lines
   already there):
   ```
   # Shipped by docs/superpowers/plans/2026-12-02-integration-stage-keeps-its-evidence.md.
   # Criteria 1 and 2, configuration, and criterion 3: guards/pipeline.test.js, the case
   # keeps what a failed integration stage wrote. Criteria 1 and 2 on a real run: observed
   # on the first failed integration run after a release carrying this is installed in a
   # project whose stage writes the folder.
   ```
2. In `docs/backlog-board/bands.yaml`, delete the block that starts
   `integration-stage-keeps-its-evidence:` (through its `blockers: []` line), nothing
   else.
3. Commit. Run `npm --prefix .tropis test` and paste the `Tests:` line.

### Task 4 — Verification and handover

1. Everything committed: `npm --prefix .tropis test` (paste the `Tests:` line),
   `bash scripts/check-blueprint.sh` (paste the last line), and
   `git diff --stat origin/main...HEAD` (paste it; every file in *File Structure*).
2. Append `## Handover report` to this plan with the six sections the planning rule
   names: Task completion, Verification results (each command, its output, and the tool,
   version, operating system and architecture — never the computer's name), Scope,
   Judgment calls, What the plan got wrong, Outstanding (say the change has no screen,
   so there is no developer check, and that an upload on a real failed run is observed
   after a release is installed). Commit, and run the self-check again on that commit.
3. `git push -u origin plan/integration-stage-keeps-its-evidence`. **Do not open a pull
   request**, write a review record, set auto-merge or merge. Leave the worktree in
   place.
