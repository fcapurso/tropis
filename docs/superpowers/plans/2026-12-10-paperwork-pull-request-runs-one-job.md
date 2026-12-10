# A paperwork-only pull request is checked in one short job — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a pipeline run whose plan starts no stage job and deploys nothing — a pull
request or push of prose and framework files only — decides its gate inside the plan
job, so it bills one job instead of two, and its gate job is skipped. Every other run
decides in its own gate job as today, and the merge stays exactly as strict.

**Backlog item:** `paperwork-pull-request-runs-one-job` in `feature-catalog.yaml` (type
feature). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a run with nothing to wait for but the
framework checks decides its gate in the plan job.

**Model tier: Medium.** The workflow and script changes are given verbatim; the tests are
specified case by case but are written against the guard's own helpers, which takes some
reading.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped` and merges. Stop after Task 5. Do not open a
pull request, edit `feature-catalog.yaml` or merge.

**Merges after:** pipeline-runs-when-a-pull-request-is-ready

**Fresh-agent check owed:** none. Nothing under `framework/` or `rules/` changes what an
agent is told: the change is to the shipped workflow, a script, the operator guide and the
decision record. **No manual check is owed before merge:** nothing has a screen. A real
run with one job is observed after a release carrying this is installed, as the backlog
item's comment says.

## Why

In the source today (`templates/github/tropis-pipeline.yml`, after FW-090), a run whose
plan says `framework=run` (or `skipped`) and every other stage `skipped` or `empty`
starts two jobs: `plan` (which also runs the framework checks) and `gate`. GitHub bills
each job rounded up to a whole minute, and the gate job does seconds of work: checkout,
setup-node, one call of `pipeline.mjs gate`. In one adopter, 159 such runs cost 447
minutes in 4 days (Dec 6 to 10, 2026), when they were still three jobs.

FW-090 rejected folding the gate into the plan job for two reasons, both answered here:

1. **The ruleset requires the check `pipeline / gate`.** GitHub's documentation,
   *Troubleshooting required status checks*
   (docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks),
   says: "Successful check statuses are `success`, `skipped`, and `neutral`", and a job
   skipped by a conditional "reports Success". So a gate job skipped by its own `if`
   satisfies the required check. That is safe only if the skip happens **only** when the
   plan job's own gate step passed: the gate job's `if` skips on an output that only a
   passing gate step writes, so a plan job that fails, is cut short, or never writes it
   leaves the gate job to run under `always()` and hold, as today.
2. **`pipeline.mjs passed` finds a green run by a job named `gate`** (`gateIsGreen` in
   `scripts/pipeline.mjs`). The jobs API it reads returns each job's `steps` with `name`
   and `conclusion` (seen on this repository's run 48542212203: the plan job's step
   `host` is listed by its `name`). So `gateIsGreen` also accepts a job named `plan` or
   ending in `/ plan` whose step named `gate` concluded `success`.

`main-status.mjs` treats only failing conclusions as red and looks for a check run by name
when the pipeline has finished; a skipped job still has a check run named
`pipeline / gate` (seen on run 48542347630, a closing pull request, whose gate is skipped
and listed), so it needs no change.

**Chosen:** a step `gate` in the plan job, after `framework` and before `host`, that runs
when the plan starts no stage job (`sanity`, `unit`, `integration`, `end-to-end` not
`run`, and `end-to-end-on` not `environment`) and the framework step did not fail. It
calls `pipeline.mjs gate` exactly as the gate job does, with every other stage's result
`skipped`, and writes `gated=yes` only when the gate passed and its decision is not
`deploy=run`: the deploy job reads the gate job's `deploy` output, so a run that deploys
keeps its gate job. The gate job gains `&& needs.plan.outputs.gated != 'yes'`.

**Rejected:**

- **Deciding eligibility in `pipeline.mjs plan`, as a new plan line.** The plan step
  already writes every stage's value to its outputs; a new line would change the plan's
  printed output, pinned by many tests, for nothing the workflow cannot read already.
- **Letting the deploy job read the plan job's decision.** It would make one inline path
  that deploys; a deploying run already has real stage work or a branch slot, and saving
  its gate job is not what this item is for.
- **Running the inline gate after a failed framework step.** It would only hold, a
  second time, what the gate job then holds anyway.

## What the specifying session verified on 2026-12-10, against `origin/main` at `1db10bd`

(git 2.43, node v22, Linux x86_64, in a Claude Code cloud session.)

- `templates/github/tropis-pipeline.yml`, job `plan`: steps in order are checkout,
  `sweep`, setup-node, `plan`, `keep`, `kept`, the unnamed ready step, `framework`,
  `host` (`name: host`, `if: ${{ !cancelled() }}`, last). Outputs include `framework`,
  `framework-result: ${{ steps.framework.outcome }}`, `lines`, `branch`,
  `end-to-end-on`, and every stage. The `plan` step appends every plan line to
  `$GITHUB_OUTPUT`, so `steps.plan.outputs.sanity` and the rest are readable in the job.
- Job `gate`: `needs: [plan, sanity, unit, integration, end-to-end, end-to-end-deployed]`,
  `if: ${{ always() && (github.event_name == 'push' || (github.event_name == 'pull_request' && github.event.action != 'closed')) }}`,
  steps checkout, setup-node (no cache), and step `id: gate` running
  `pipeline.mjs gate --plan - …` with `FRAMEWORK: ${{ needs.plan.outputs.framework-result }}`.
  Job `deploy` runs only when `needs.gate.outputs.deploy == 'run'`.
- `scripts/pipeline.mjs`: `gateDecision` returns `held` when a stage planned `run` did
  not succeed or any result is `failure`/`cancelled`; on a pull request it returns
  `skipped` when `plan.deploy === 'skipped'`, `run` when the branch slot is filled
  otherwise; on a push it returns `plan.deploy`. The `gate` command exits 1 when held and
  prints `deploy=<decision>`. `gateIsGreen(jobs)` (near line 1874) matches only a job
  named `gate` or ending in `/ gate` with `conclusion === 'success'`; `firstGreenRun` and
  the `passed` command use it, and the jobs come from
  `repos/<repo>/actions/runs/<id>/jobs?per_page=100`, unfiltered.
- `guards/pipeline.test.js`: the test `runs the framework checks in the plan job, between
  the plan and host steps` pins the plan job's step kinds (`id ?? name ?? uses`) as
  `['actions/checkout', 'sweep', 'actions/setup-node', 'plan', 'keep', 'kept',
  'undefined', 'framework', 'host']`; the test near line 3554 pins the gate job's `if` to
  start with `${{ always() &&` and contain `github.event.action != 'closed'`; the
  `holds(condition, event, action, outputs, labels)` helper near line 3642 evaluates a
  job `if`, replacing `needs.plan.outputs.<name>`; the test `judges a gate by name, not a
  run by its conclusion` covers `gateIsGreen`.
- `guards/framework-checks-workflow.test.js`: `PROJECT_SCRIPT` is
  `/pipeline\.mjs (run|branch|staging)\b/`, so a step running `pipeline.mjs gate` adds no
  restore requirement; the plan job's setup-node stays keyed on the framework's lock file.
- The next free decision number on `origin/main` is FW-103.
- Other backlog items of this sprint may also change `templates/github/tropis-pipeline.yml`;
  the claim's overlap check writes any `Merges after` line.

---

## Delivers

paperwork-pull-request-runs-one-job

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-paperwork-one-job-exec -b plan/paperwork-pull-request-runs-one-job origin/main` |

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
| `templates/github/tropis-pipeline.yml` | plan job: step `gate` and output `gated`; gate job's `if`; comments |
| `scripts/pipeline.mjs` | `gateIsGreen` also accepts a plan job whose step `gate` succeeded; its doc comment |
| `guards/pipeline.test.js` | the changed assertions and the new tests of Task 3 |
| `templates/README.md` | one sentence on the one-job run |
| `framework/DECISIONS.md` | the next free FW number |
| `RELEASES.md` | a bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `building`, then `shipped` (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt with those moves (the specifying session) |
| `docs/backlog-board/bands.yaml` | the item's seen status (the specifying session, at ship) |
| `docs/superpowers/plans/2026-12-10-paperwork-pull-request-runs-one-job.md` | this plan; the handover report; the review record (the specifying session) |

## Task 1 — the workflow

In `templates/github/tropis-pipeline.yml`:

1. In job `plan`, `outputs:`, add after `framework-result`:

   ```yaml
         gated: ${{ steps.gate.outputs.gated }}
   ```

2. In job `plan`, insert this step between the `framework` step and the `host` step
   (keep `host` last):

   ```yaml
      # The gate, in this job, when the plan starts no stage job: the run then bills
      # one job. It writes gated=yes only when the gate passed and deploys nothing, and
      # the gate job is then skipped, which the required check pipeline / gate counts
      # as passing. Anything else, a failed framework step included, leaves gated unset
      # and the gate job decides as it always did.
      - id: gate
        name: gate
        if: ${{ !cancelled() && steps.plan.outputs.branch != '' && steps.plan.outputs.sanity != 'run' && steps.plan.outputs.unit != 'run' && steps.plan.outputs.integration != 'run' && steps.plan.outputs.end-to-end != 'run' && steps.plan.outputs.end-to-end-on != 'environment' && steps.framework.outcome != 'failure' }}
        env:
          EVENT_NAME: ${{ github.event_name }}
          BRANCH: ${{ steps.plan.outputs.branch }}
          FRAMEWORK: ${{ steps.framework.outcome }}
          PLAN_LINES: ${{ steps.plan.outputs.lines }}
        run: |
          decision=$(printf '%s\n' "$PLAN_LINES" | node .tropis/scripts/pipeline.mjs gate \
            --plan - --event "$EVENT_NAME" --branch "$BRANCH" --summary "$GITHUB_STEP_SUMMARY" \
            "framework=$FRAMEWORK" "sanity=skipped" "unit=skipped" \
            "integration=skipped" "end-to-end=skipped" "end-to-end-deployed=skipped")
          if [ "$decision" != "deploy=run" ]; then
            echo "gated=yes" >> "$GITHUB_OUTPUT"
          fi
   ```

   `steps.framework.outcome` is `skipped` when the plan said `framework=skipped`, which
   the gate accepts as the gate job does today. A `decision=$(…)` whose command exits 1
   fails the step under the runner's `bash -e`, so a held gate never writes `gated`.

3. Job `gate`: change its `if` to

   ```yaml
       if: ${{ always() && (github.event_name == 'push' || (github.event_name == 'pull_request' && github.event.action != 'closed')) && needs.plan.outputs.gated != 'yes' }}
   ```

   and extend the comment above the job with one sentence: it is skipped when the plan
   job already decided the gate (`gated=yes`); a skipped job passes the required check,
   and `gated` is written only by a gate step that passed.

4. Update the comment on the host step if it names what runs before it; leave its `if`
   and position unchanged.

## Task 2 — `gateIsGreen`

In `scripts/pipeline.mjs`, change `gateIsGreen` so a run is also green when a job named
`plan`, or ending in `/ plan`, has a step whose `name` is `gate` and whose `conclusion` is
`success`:

```js
export function gateIsGreen(jobs) {
  const named = (job, name) => job.name === name || String(job.name).endsWith(`/ ${name}`);
  return jobs.some((job) => (named(job, 'gate') && job.conclusion === 'success')
    || (named(job, 'plan') && (job.steps ?? []).some((step) => step.name === 'gate' && step.conclusion === 'success')));
}
```

Rewrite its doc comment to say both, and why: the plan job decides the gate when the plan
starts no stage job, and its gate job is then skipped. Check that the jobs request
(`ask(\`repos/${repo}/actions/runs/${run.id}/jobs?per_page=100\`, …)`) keeps `steps`: it
passes no `--jq` that drops them; if it does, keep `steps` in what it returns.

## Task 3 — the guards

In `guards/pipeline.test.js`:

1. Test `runs the framework checks in the plan job, between the plan and host steps`:
   change the expected kinds to end `'framework', 'gate', 'host'` (an allowed change;
   list it in the handover). Add a mark `// covers unit: paperwork-pull-request-runs-one-job#1`
   above it.
2. A new test (mark `#1`), next to it: the plan job's `gate` step has `name: 'gate'`;
   its `if` contains `steps.framework.outcome != 'failure'` and, for each of `sanity`,
   `unit`, `integration`, `end-to-end`, `steps.plan.outputs.<stage> != 'run'`, and
   `steps.plan.outputs.end-to-end-on != 'environment'`; its `env.FRAMEWORK` is
   `${{ steps.framework.outcome }}`; its `run` passes `"framework=$FRAMEWORK"` and each of
   the five other results as `skipped`, and writes `gated=yes` only inside the
   `deploy=run` test; `jobs.plan.outputs.gated` is `${{ steps.gate.outputs.gated }}`.
3. A new test (marks `#2` and `#3`): with `holds`, the gate job's `if` is false for
   `gated: 'yes'` on a push and on each open pull request action, and true for `gated`
   `''` and for any other value, on the same events. Keep the existing tests on the gate
   job's `if` (`always()`, not on `closed`) unchanged; they must still pass.
4. A new test (marks `#1` and `#3`) that runs the gate step's own `run` text from the
   template, not a copy, in a shell against a temporary `GITHUB_OUTPUT` and
   `GITHUB_STEP_SUMMARY`, with `node .tropis/scripts/pipeline.mjs` resolving to the
   source script (use the helper the existing gate tests near lines 1160 and 2674 use to
   run `pipeline.mjs gate`, or point `PATH`/a symlinked `.tropis/scripts` in a temporary
   project at the source, whichever the file already does for similar tests). Cases:
   - push, plan `framework=run sanity=skipped unit=skipped integration=skipped
     end-to-end=skipped deploy=skipped branch=empty`, `FRAMEWORK=success`: exits 0,
     `GITHUB_OUTPUT` holds `gated=yes`.
   - the same with `deploy=run`: exits 0, `GITHUB_OUTPUT` has no `gated=` line.
   - pull request, `deploy=skipped`, `branch=filled`, `FRAMEWORK=success`: `gated=yes`.
   - pull request, `deploy=empty`, `branch=filled`: no `gated=` line (the gate decides
     `run`, a branch deploy).
   - `FRAMEWORK=failure`: exits non-zero, no `gated=` line.
   If running the template's text proves impractical in the guard, say why in the
   handover and test the same cases through `gateDecision` plus a string check of the
   `run` text; do not drop the cases.
5. Test `judges a gate by name, not a run by its conclusion`: add (mark `#4`) that
   `gateIsGreen` is true for `[{ name: 'pipeline / plan', conclusion: 'success', steps:
   [{ name: 'gate', conclusion: 'success' }] }]` and for the same with `conclusion:
   'failure'` on the job (the host step can fail the job after the gate passed, as a red
   host leaves today's gate job green); false for a plan job whose `gate` step is
   `skipped` or `failure`, for a plan job with no `steps`, and for a job named
   `pipeline / framework` with a `gate` step that succeeded.

In `guards/framework-checks-workflow.test.js` nothing should need to change; if a test
there fails, report why in the handover rather than loosening it.

## Task 4 — the documents

1. `templates/README.md`, in the paragraph near line 218 starting `On GitHub, a push to a
   pull request skips the four filled stages`, after the sentence ending `deploy to
   staging runs every stage.`, add: `When the plan starts no stage job and deploys
   nothing, as for a pull request of prose and framework files, the plan job also
   decides the gate and the run is one job: the gate job is skipped, which the required
   check pipeline / gate counts as passing, and it runs as before whenever the plan job
   did not pass its gate.` (Put `pipeline / gate` in backticks.)
2. `framework/DECISIONS.md`: append a record with the next free number (FW-103 at the
   time of writing; take whatever is next at rebase), in the shape of the records
   before it, built by the backlog item `paperwork-pull-request-runs-one-job`, amending
   FW-090's rejection of folding the gate into the plan job. **Decision:** the plan
   job's `gate` step and when it runs; `gated=yes` only from a passing gate that does
   not deploy; the gate job's `if`; `gateIsGreen` reads the plan job's `gate` step.
   **Evidence:** the GitHub documentation sentence quoted in *Why*, the 447 minutes, and
   a table of jobs a run starts, before and after, for a project that fills all five
   stages and no branch slot: a push to a pull request of prose and framework only,
   2 (plan, gate) → 1 (plan); a push to the main branch whose files passed on its pull
   request and deploys nothing, 2 → 1; a push to a pull request changing code, unchanged;
   a push to the main branch that deploys, unchanged. **Rejected:** the three in *Why*.
   **Consequences:** the merge is exactly as strict, because only a gate step that
   passed can skip the gate job; a project that owns its pipeline keeps its copy; a run
   with one job shows its gate in the plan job's summary; this holds on GitHub only once
   a release carrying it is installed, and this repository's own runs show it then.
3. `RELEASES.md`, under `## [Unreleased]`, `### What you can now do`, a bullet:
   **A pull request of prose and framework files only is checked in one job**: the plan
   job decides its gate too, so such a run bills about one minute instead of two, and
   the required check `pipeline / gate` passes as the skipped gate job's (FW-1xx).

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
- **`pipeline.test.js` pins the order and contents of the plan job's steps.** Only the
  kinds list in Task 3.1 changes; the `host` step stays last with `if: ${{ !cancelled() }}`.
- **The `holds` helper accepts only a small expression alphabet** (`[\s"'\w()|&!=]`).
  The gate job's `if` must stay within it: no `contains(...)` other than the labels
  form it already rewrites, no `fromJSON`.
- **`.github/workflows/` is this repository's installed release and its own caller.**
  Do not touch it.
- **A colon followed by a space inside an unquoted YAML value breaks the parse.** Keep
  explanations in comments; the step's `if` value above has none.
- **Another plan may take the next FW number before you merge.** Take the next free
  number at rebase.

## Handover report

### Task completion

Tasks 1 to 4 done as specified: the plan job's `gate` step and `gated` output, the gate job's
`if` and comment, `gateIsGreen` (the jobs request passes no `--jq`, so `steps` is kept), the
guards, `templates/README.md`, FW-103 in `framework/DECISIONS.md`, the `RELEASES.md` bullet.
The host step's comment named nothing that changed, so it is untouched.

### Verification results

- `bash scripts/check-blueprint.sh --guard pipeline`: `Guard pipeline passed against a clean composed project.` (300 tests)
- `bash scripts/check-blueprint.sh --guard framework-checks-workflow`: `Guard framework-checks-workflow passed against a clean composed project.`
- `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`

### Scope

`git diff --stat origin/main...HEAD` lists only files in *File Structure*, plus
`docs/backlog-board/BOARD.md`, whose coverage counts the repository regenerated when the new
`covers unit` marks were committed (listed in File Structure).

### Judgment calls

- Changed assertion: the plan job's step kinds now end `'framework', 'gate', 'host'`.
- The gate step's text is run from the template in `bash -e` through a temporary project whose
  `.tropis/scripts` is a symlink to the source scripts, so the cases test the real text.
- No named external source; written against this repository's own names and the plan's code.
- The FW number is FW-103; take the next free one at rebase.

### What the plan got wrong

Nothing found.

### Outstanding

Nothing. README sentence is one long line inside a wrapped paragraph, as the plan gave it.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (git 2.43.0, node v22.23.5,
Linux x86_64), on the executor's pushed head `c335eca`:

- `bash scripts/check-blueprint.sh --guard pipeline`: `Guard pipeline passed against a clean composed project.`
- Re-broken in a throwaway commit, dropping `&& needs.plan.outputs.gated != 'yes'` from the
  gate job's `if` and the `success` test from `gateIsGreen`'s plan-step branch:
  `--guard pipeline` printed `Tests: 2 failed, 298 passed, 300 total`, among them
  `passed › judges a gate by name, not a run by its conclusion`. Commit dropped.
- `npm --prefix .tropis test` on the ship commit: all pass.
- The whole self-check is the executor's figure, and the required check `pipeline / gate`
  runs it again on the merged commit.

### Found

Public exposure: the diff was read for private material; nothing (the adopter is not
named, the figures are counts).

The handover's verification results do not name the tool, version and platform that ran
them; the figures above do. Nothing else: the workflow step, the gate job's `if` and
`gateIsGreen` are as the plan gave them, and a failed framework step, a cut-short plan job
or a gate that deploys all leave the gate job to decide.

Rebased onto `pipeline-runs-when-a-pull-request-is-ready`, which conflicted in the gate
job's `if`: the specifying session kept its draft condition and appended
`&& needs.plan.outputs.gated != 'yes'`, a draft starting no plan job so no inline gate. The
decision record was renumbered FW-104, after that item's FW-103, and the release note with
it. `--guard pipeline`, the whole self-check and `npm --prefix .tropis test` passed again on
the rebased head.

### Outstanding disposition

The handover lists nothing outstanding. One criterion is observed only on GitHub: a real
paperwork run billing one job, with its pull request merging on the skipped
`pipeline / gate`. It shows on this repository's own runs once a release carrying this is
installed; the backlog item's comment says so.

### Learnings routed

None generalises beyond this plan: the GitHub rule that a skipped job passes a required
check is recorded in FW-103, where the next change to the gate will read it.

### Merged because

Every criterion is covered by a guard that goes red without the change, the merge stays as
strict as before by construction, and the self-check is green.
