### 2026-12-10 — Release candidate v0.13.0-rc.1 taken by this repository (Setup)

- **Change:** `v0.13.0-rc.1` at `32e7d60`, tried with `scripts/check-version.mjs` from the tag against this repository at the same commit, by `.github/scripts/try-candidate.mjs`, in https://github.com/fcapurso/tropis/actions/runs/48597751252
- **Result:** fail — check-version: /tmp/try-candidate-Cl7V8p/project holds v0.12.0; taking v0.13.0-rc.1 is not now.
- **Notes:** the check's report, as printed:

```text
check-version: /tmp/try-candidate-Cl7V8p/project holds v0.12.0; taking v0.13.0-rc.1 is not now.

Why not now
  the project's checks failed against the release

Steps
  this is a breaking release for a project on v0.12.0: read its section in RELEASES.md, then take it with --accept-breaking
  .claude/commands/flush-upstream.md — removed by the project, not restored

Files the release changes
  Replaced:
    .claude/commands/bootstrap.md
    .claude/commands/dispatch.md
    .claude/commands/manual-check.md
    .claude/commands/refresh-board.md
    .claude/commands/sprint.md
    .claude/commands/update.md
    .claude/framework/DECISIONS.md
    .claude/framework/workflow.md
    .github/workflows/tropis-framework-checks.yml
    .github/workflows/tropis-pipeline.yml
    .github/workflows/tropis-staging.yml
    .tropis/guards/catalog-drift.test.js
    .tropis/guards/framework-integrity.test.js
    .tropis/guards/installed-files.test.js
    .tropis/guards/plan-dispatchable.test.js
    .tropis/guards/review-record.test.js
    .tropis/hooks/capture-at-merge.sh
    .tropis/rules/incidents/tests.md
    .tropis/rules/planning.md
    .tropis/rules/tests.md
    .tropis/scripts/auto-merge.mjs
    .tropis/scripts/dispatch.mjs
    .tropis/scripts/installed-files.js
    .tropis/scripts/merge-token.mjs
    .tropis/scripts/next-work.js
    .tropis/scripts/next.mjs
    .tropis/scripts/pipeline.mjs
    .tropis/scripts/plan-binding.js
    .tropis/scripts/plan-overlap.mjs
    .tropis/scripts/sprint.mjs
    .tropis/scripts/update.mjs
    .tropis/templates/pipeline-caller.yml
  Added:
    .github/workflows/tropis-one-test.yml
    .tropis/guards/workflow-triggers.test.js
    .tropis/scripts/ci-minutes.mjs
    .tropis/scripts/paperwork.mjs
    .tropis/scripts/review-records.js
    .tropis/scripts/stage-lock.mjs
    .tropis/scripts/workflow-triggers.js
    .tropis/templates/one-test-caller.yml
    .tropis/templates/workflow-triggers.yaml

Files you changed
  .claude/commands/flush-upstream.md — removed by the project, not restored

Tests against v0.13.0-rc.1 in a scratch copy
  278 passed, 1 failed
  failing because of the release:
    review and verification records lists every test the plan marks in a Tests changed section

Pipeline stages against v0.13.0-rc.1 in a scratch copy
  unit: passed on v0.12.0 and on v0.13.0-rc.1

Rules that change what agents are told
  planning (areas: docs/superpowers/plans/**, docs/superpowers/specs/**)
--- v0.12.0/.claude/rules/planning.md
+++ v0.13.0-rc.1/.claude/rules/planning.md
@@ -311,6 +311,23 @@
   
   All of these belong in the table, or the plan is asking for something it also forbids.
   
+**A row for a test that exists on the main branch says what the plan does to it.** A
+test changed in the same diff as the code it checks proves nothing about that change: it
+passes because it was changed to. So start the row's Change cell with a mark in bold:
+
+- `**adapts**` — the test follows the code, a rename, a moved import, a new case, and
+  no expectation it held moves.
+- `**changes**` — an expectation it held stops holding.
+- `**deletes**` — the test, or a case of it, goes.
+
+A `**changes**` or `**deletes**` row also says what stops holding and what allows it:
+`stops holding: <the old expectation>; allowed by: criterion <n>`, or `decision <n>`, or
+a decision id. The plan check refuses an existing test left unmarked, and a changes or
+deletes row that leaves either out. A new test file needs no mark. A path is a test when
+it matches the usual conventions (`__tests__/`, `test/`, `tests/`, `.test.`, `.spec.`,
+`_test.`, `test_*.py`) or a glob the project adds to `testPatterns` in
+`.tropis/project.json`.
+
   ## Decide two things per plan, independently
   
   - **Model tier** — how much judgment does *executing* it need? Content specified
@@ -387,14 +404,15 @@
   is no reviewing session, and the obligation does not disappear — it moves to the executor,
   who writes the record as part of merging.** Say so in the plan when granting self-merge.
   
-This is not ceremony for its own sake. `.tropis/guards/review-record.test.js` requires a record for any
-plan whose handover report is on `main`, so a self-merge without one leaves the main
-branch red — and not on the executor's own suite, which was green because its handover was
-still on a branch. It surfaces on the next branch to rebase, or is buried when that
-branch merges first. (Incident:
+This is not ceremony for its own sake. `.tropis/guards/review-record.test.js` requires
+a record for any plan whose handover report is on `main`, and, when the framework checks
+run on a pull request, for any plan with a handover report at all. So a pull request
+that delivers a plan without its record fails its own checks, naming the plan; the
+executor's own suite, run outside a pull request, stays green between its handover and
+the record. (Incident:
   `.tropis/rules/incidents/planning.md#a-self-merge-with-no-review-record`)
   
-Five sections:
+Five sections, and a sixth where the plan marks a test:
   
   - **Checks re-run** — which of the plan's own checks the reviewer executed independently,
     with the command, its output, and the tool and version that ran it, on which
@@ -455,6 +473,12 @@
     left in a commit message is saved and never read. If nothing generalises, say so.
     (Incident: `.tropis/rules/incidents/planning.md#a-learning-left-in-a-commit-message`)
   - **Merged because** — one sentence on why this was fit to merge, or what was fixed first.
+- **Tests changed** — only where the plan's File Structure marks a test: each existing
+  test the diff modifies or deletes, in backticks, with its mark. For an `adapts` file,
+  say that you read the test's diff on its own and it moves no expectation; if it does,
+  the mark is wrong and the plan goes back. For a `changes` or `deletes` file, the
+  expectation that stopped holding and what allowed it. The review-record check refuses
+  a record without the section, or one that leaves out a marked test.
   
   **Why this exists.** Every step of this framework whose output is committed happens
   reliably; every step whose output is not, does not. (Incident:
@@ -465,4 +489,4 @@
   A pull request in merge conflict starts no run on GitHub, so a push to it cancels
   nothing and checks nothing. A plan that has to observe a run, a cancellation or anything
   else, says to rebase before pushing.
-<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:69c119f8d488250230248436cef76ece42ef2bfa7cc306d1a53133fbf900a0e0 -->
+<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:97615bb0df0afc7dc5104f9118c63cc8d00b59414c13c0f29d743f64e2fd0f24 -->
  tests (areas: **/__tests__/**, **/*.test.*, **/*.spec.*, test/**, tests/**, pipeline/**, .github/workflows/**)
--- v0.12.0/.claude/rules/tests.md
+++ v0.13.0-rc.1/.claude/rules/tests.md
@@ -129,4 +129,42 @@
   runs the sequence the criterion describes: an untagged criterion shows on the board as a
   gap, which is true, and a tag on a test of one side of it hides that gap. A criterion
   checked by hand is counted from its entry in the verification log, never from a tag.
-<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:92e450db7596aa5b53abc8d65d68116e324d5dbae278b476facd253cccdabaf2 -->
+
+## A test changed with the code it checks
+
+**A test edited in the same change as the code it checks proves nothing about that
+change.** It passes because it was edited to, so a regression can pass review by
+quietly loosening the test that would have caught it. Before you edit an existing test,
+in a plan or not, say which of two things you are doing: the test **adapts** to the
+code — a rename, a moved import, a new case — and nothing it expected moves; or the test
+**changes** — an expectation it held stops holding, because a criterion or a decision
+says the behaviour should now differ. Say it where the change is reviewed: in a plan,
+the File Structure row's mark; otherwise, the commit body. When you cannot name what
+allows a changed expectation, the code is what is wrong, not the test.
+
+## What may start a workflow
+
+GitHub bills every job that gets a runner, rounded up to a whole minute, also a job whose
+only step finds nothing to do. So in a project's own workflows:
+
+- **No workflow starts after every run of another.** A `workflow_run` trigger cannot
+  filter on how the finished run ended, so a workflow chained after the pipeline starts
+  after each of its runs. Put the work in the workflow it follows, as a job that needs
+  the one it waits on. (Incident:
+  `.tropis/rules/incidents/tests.md#a-workflow-that-started-after-every-pipeline-run`)
+- **A plan that adds an automatic trigger, or widens one, says how often it starts and
+  what it bills for each merged pull request**, and the project records it in
+  `.github/workflow-triggers.yaml`: every event but `workflow_dispatch` and
+  `workflow_call`, with how often it starts, what it bills and why.
+  `.tropis/guards/workflow-triggers.test.js` fails, naming the workflow and the event,
+  on a trigger with no entry, an entry with no trigger, any `workflow_run`, and a `push`
+  or pull request trigger with no branch, path or tag filter outside the workflow that
+  calls the pipeline. An entry lets one of the last two through only with an
+  `exception` saying why.
+- **The check reads files, so it cannot see a job that starts a runner and exits at
+  once.** Only measuring finds that. Measure billed minutes for each merged pull request
+  from the jobs of each run, as `node .tropis/scripts/ci-minutes.mjs <from> <to>` does:
+  each job rounded up to a whole minute, counting each runner once by the job's name,
+  start, end and runner, because a re-run attempt lists copies of the jobs it did not
+  run again.
+<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:168386b6125c54d01c386990440d1fea491aa21eef6b7d7e8b113eaec73d0ea5 -->
```

- **Closes:** none
