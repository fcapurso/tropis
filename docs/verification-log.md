# Manual verification log

Outcomes of checks only a person can perform. Every entry names its kind; the kinds this
project uses are listed in `.claude/commands/manual-check.md`.

A check that is not recorded did not happen — including the ones that passed and the ones
that were skipped. Each entry is written **before** anyone runs it, with the result
`pending`, so a check nobody came back to is visible rather than forgotten. Drafted and
recorded through `/manual-check`. Newest first.

## Entry template

```markdown
### YYYY-MM-DD — <what was checked> (<kind> | <kind> + <kind>)

- **Change:** `plan/<branch>` at `<short sha>`, <where it runs>
- **Pre-conditions:** <what must exist before step 1>

| # | Step | Expected |
|---|---|---|
| 1 | <action> | <what the person should see> |

- **Result:** pending · pass · fail — step N: <what was seen instead> · skipped — <why>
- **Notes:** observed by <who>; anything unexpected
- **Closes:** `<catalog id>` — "<criterion text>" · or none

#### Round 2 — YYYY-MM-DD — <what changed since round 1>

<same fields; earlier rounds are never edited>
```

## Entries

### 2026-12-14 — Release candidate v0.15.1-rc.1 taken by this repository (Setup)

- **Change:** `v0.15.1-rc.1` at `0add1cb`, tried with `scripts/check-version.mjs` from the tag against this repository at the same commit, by `.github/scripts/try-candidate.mjs`, in https://github.com/fcapurso/tropis/actions/runs/49366918484
- **Result:** pass
- **Notes:** the check's report, as printed:

```text
check-version: /tmp/try-candidate-MsB5z9/project holds v0.15.0; taking v0.15.1-rc.1 is safe with these steps.

Steps
  .claude/commands/flush-upstream.md — removed by the project, not restored

Files you changed
  .claude/commands/flush-upstream.md — removed by the project, not restored

Tests against v0.15.1-rc.1 in a scratch copy
  298 passed, 0 failed

Pipeline stages against v0.15.1-rc.1 in a scratch copy
  unit: passed on v0.15.0 and on v0.15.1-rc.1
```

- **Closes:** none

### 2026-12-13 — Release candidate v0.15.0-rc.1 taken by this repository (Setup)

- **Change:** `v0.15.0-rc.1` at `e54a2aa`, tried with `scripts/check-version.mjs` from the tag against this repository at the same commit, by `.github/scripts/try-candidate.mjs`, in https://github.com/fcapurso/tropis/actions/runs/49154642820
- **Result:** pass
- **Notes:** the check's report, as printed:

```text
check-version: /tmp/try-candidate-27SUDF/project holds v0.14.0; taking v0.15.0-rc.1 is safe with these steps.

Steps
  this is a breaking release for a project on v0.14.0: read its section in RELEASES.md, then take it with --accept-breaking
  .claude/commands/flush-upstream.md — removed by the project, not restored
  .claude/framework/workflow.md: merge is new and holds the shipped text — this project's commands to squash-merge a plan's pull or merge request and delete its branches. Setup writes them for the project's host; GitHub's are the default.

Files the release changes
  Replaced:
    .claude/commands/bootstrap.md
    .claude/commands/capture-learning.md
    .claude/commands/idea.md
    .claude/commands/next.md
    .claude/commands/refresh-board.md
    .claude/commands/refresh-model-tiers.md
    .claude/commands/refresh-readme.md
    .claude/commands/release.md
    .claude/commands/scope.md
    .claude/commands/sprint.md
    .claude/commands/update.md
    .claude/framework/DECISIONS.md
    .claude/framework/workflow.md
    .tropis/docs-site/theme/NewerVersion.vue
    .tropis/docs-site/theme/VersionPicker.vue
    .tropis/docs-site/theme/versions.mjs
    .tropis/hooks/capture-at-merge.sh
    .tropis/hooks/framework-commit-check.sh
    .tropis/rules/planning.md
    .tropis/scripts/check-prerequisites.sh
    .tropis/scripts/next.mjs
    .tropis/scripts/pipeline.mjs
    .tropis/scripts/review-records.js
    .tropis/scripts/user-docs.mjs
  Added:
    .tropis/scripts/plan-branches.mjs
    .tropis/scripts/replay-tests.mjs

Files you changed
  .claude/commands/flush-upstream.md — removed by the project, not restored

Settings that no longer fit
  .claude/framework/workflow.md: merge is new and holds the shipped text — this project's commands to squash-merge a plan's pull or merge request and delete its branches. Setup writes them for the project's host; GitHub's are the default.

Tests against v0.15.0-rc.1 in a scratch copy
  298 passed, 0 failed

Pipeline stages against v0.15.0-rc.1 in a scratch copy
  unit: passed on v0.14.0 and on v0.15.0-rc.1

Rules that change what agents are told
  planning (areas: docs/superpowers/plans/**, docs/superpowers/specs/**)
--- v0.14.0/.claude/rules/planning.md
+++ v0.15.0-rc.1/.claude/rules/planning.md
@@ -328,6 +328,18 @@
   `_test.`, `test_*.py`) or a glob the project adds to `testPatterns` in
   `.tropis/project.json`.
   
+**A `**changes**` row is proved by running the old test on the new code.** Saying that
+an expectation stopped holding is a claim; `node .tropis/scripts/replay-tests.mjs
+<plan>` observes it. It runs the main-branch version of each test the plan marks
+`**changes**` against the branch's committed code, one at a time, through the project's
+unit stage, which receives the file in `TROPIS_TEST_FILE`, and leaves the checkout as
+it found it. Each old test must fail, and on the expectation its row says stops
+holding. One that passes was changed for nothing, or the code does not do what the plan
+says: the merge waits until the plan or the test is corrected and the replay is run
+again. One that also fails elsewhere shows a change the plan did not declare. The
+executor runs it once the work is committed and puts its output in the handover's
+Verification results; the reviewer runs it again.
+
   ## Decide two things per plan, independently
   
   - **Model tier** — how much judgment does *executing* it need? Content specified
@@ -479,6 +491,10 @@
     the mark is wrong and the plan goes back. For a `changes` or `deletes` file, the
     expectation that stopped holding and what allowed it. The review-record check refuses
     a record without the section, or one that leaves out a marked test.
+  For each `changes` file, also quote the line your own replay printed for it,
+  `` replay `<path>`: fails — … ``, and say whether it failed on the expectation the
+  row named. The check refuses a record quoting `` replay `<path>`: passes ``, and,
+  for a plan dated from 2026-12-14, one with no replay line for a `changes` file.
   
   **Why this exists.** Every step of this framework whose output is committed happens
   reliably; every step whose output is not, does not. (Incident:
@@ -489,4 +505,4 @@
   A pull request in merge conflict starts no run on GitHub, so a push to it cancels
   nothing and checks nothing. A plan that has to observe a run, a cancellation or anything
   else, says to rebase before pushing.
-<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:97615bb0df0afc7dc5104f9118c63cc8d00b59414c13c0f29d743f64e2fd0f24 -->
+<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:ae069c3438d67ef480d8b2667e28884fc8bb8d30e5496047afa533304ea8a080 -->
```

- **Closes:** none

### 2026-12-13 — Tropis's documentation is published on GitHub Pages after a release (Screen)

- **Change:** `plan/tropis-releases-publish-its-user-docs` at `53420da`, reaching the published site only from the first Tropis release tagged with a release carrying it installed (v0.15.0 is tagged with v0.14.0 installed, so its run says the documentation was not built; the release after it publishes).
- **Pre-conditions:** that release's `ci.yml` run has finished, its `docs` job green, and its summary says the documentation was published; the `gh-pages` branch exists. Once, after that first publication: in the repository's Settings, Pages, set the source to *Deploy from a branch*, branch `gh-pages`, folder `/ (root)`, and wait for the Pages deployment to finish.

| # | Step | Expected |
|---|---|---|
| 1 | Open https://fcapurso.github.io/tropis/ | It opens `https://fcapurso.github.io/tropis/latest/`, the overview page, styled, with the sidebar |
| 2 | Open the version picker | It lists the released version, marked latest |
| 3 | Choose that version in the picker | The same pages open under `https://fcapurso.github.io/tropis/<major.minor>/` |
| 4 | Open the release notes page | It shows the released versions' notes, with no Unreleased section |

- **Result:** pass
- **Notes:** run by the developer on 2026-12-14 after v0.15.1, the first release that published (release run 49373558871, `docs` job green; `gh-pages` holds `0.15/`, `latest/`, `index.html`, `versions.json`), once Pages was set to deploy from `gh-pages`. Steps 1, 2 and 4 as expected. Step 3 stayed on `/tropis/latest/`: with one published version, the picker on `latest/` already shows 0.15 chosen, so choosing it again opens nothing; the developer judged that right while only one version exists.
- **Closes:** `tropis-releases-publish-its-user-docs` — "After the first release that carries it, the published address shows that release's pages with the version picker listing it, recorded as a pass in docs/verification-log.md."

### 2026-12-13 — Tropis's own user documentation reads well in the built site (Setup)

- **Change:** `plan/user-docs-move-into-docs-user` at `e14d880`; `docs/user/` built as version 0.15 by the branch's `scripts/user-docs.mjs` (run from a scratch copy in `.tropis/scripts/`), served locally and photographed in Chromium through Playwright (Linux x86_64, cloud session). Screenshots: `docs-preview-1-overview.png` to `docs-preview-5-release-notes.png` in the project's files
- **Pre-conditions:** the build finished with no dead link

| # | Step | Expected |
|---|---|---|
| 1 | Look at the Overview page | It says what Tropis is, who it is for, how it works and where it stands, and the sidebar lists every page |
| 2 | Look at Getting started | Numbered steps from cloning to a first sprint, readable as a newcomer |
| 3 | Look at the developer's guide | Your part, sprint first, then how to follow what is going on |
| 4 | Look at Troubleshooting | Each line a session stops on, in tables, with what to do |
| 5 | Look at Releases | Every released version, newest first, with its by-hand steps |

- **Result:** pass
- **Notes:** observed by the developer from the five screenshots, 2026-12-13: "screenshots look good"
- **Closes:** `user-docs-move-into-docs-user` — "The developer has read the site in preview and recorded a pass in docs/verification-log.md."

### 2026-12-13 — Release candidate v0.14.0-rc.1 taken by this repository (Setup)

- **Change:** `v0.14.0-rc.1` at `1bf8567`, tried with `scripts/check-version.mjs` from the tag against this repository at the same commit, by `.github/scripts/try-candidate.mjs`, in https://github.com/fcapurso/tropis/actions/runs/49088673586
- **Result:** pass
- **Notes:** the check's report, as printed:

```text
check-version: /tmp/try-candidate-a60nhu/project holds v0.13.0; taking v0.14.0-rc.1 is safe with these steps.

Steps
  this is a breaking release for a project on v0.13.0: read its section in RELEASES.md, then take it with --accept-breaking
  .claude/commands/flush-upstream.md — removed by the project, not restored

Files the release changes
  Replaced:
    .claude/commands/bootstrap.md
    .claude/commands/feature.md
    .claude/commands/idea.md
    .claude/commands/release.md
    .claude/commands/update.md
    .claude/framework/DECISIONS.md
    .claude/framework/workflow.md
    .github/workflows/tropis-framework-checks.yml
    .github/workflows/tropis-one-test.yml
    .github/workflows/tropis-pipeline.yml
    .github/workflows/tropis-staging.yml
    .tropis/guards/catalog-entries.test.js
    .tropis/guards/framework-integrity.test.js
    .tropis/guards/installed-files.test.js
    .tropis/package.json
    .tropis/rules/tests.md
    .tropis/scripts/installed-files.js
    .tropis/scripts/merge-token.mjs
    .tropis/scripts/pipeline.mjs
  Added:
    .github/workflows/tropis-docs.yml
    .tropis/docs-site/package-lock.json
    .tropis/docs-site/package.json
    .tropis/docs-site/theme/NewerVersion.vue
    .tropis/docs-site/theme/VersionPicker.vue
    .tropis/docs-site/theme/index.mjs
    .tropis/docs-site/theme/versions.mjs
    .tropis/guards/dependency-licences.test.js
    .tropis/rules/dependencies.md
    .tropis/scripts/closing-issues.mjs
    .tropis/scripts/dependency-licences.mjs
    .tropis/scripts/user-docs.mjs
    .tropis/templates/allowed-licences.yaml
    .tropis/templates/branch-list.sh
    .tropis/templates/release-tag-ruleset.json

Files you changed
  .claude/commands/flush-upstream.md — removed by the project, not restored

Tests against v0.14.0-rc.1 in a scratch copy
  293 passed, 0 failed

Pipeline stages against v0.14.0-rc.1 in a scratch copy
  unit: passed on v0.13.0 and on v0.14.0-rc.1

Rules that change what agents are told
  tests (areas: **/__tests__/**, **/*.test.*, **/*.spec.*, test/**, tests/**, pipeline/**, .github/workflows/**)
--- v0.13.0/.claude/rules/tests.md
+++ v0.14.0-rc.1/.claude/rules/tests.md
@@ -89,6 +89,16 @@
     read, and be swept by the next run of the same environment and when the pull request
     closes.
   
+- **A test runner in a CI stage reports each failure as an annotation, not only in the
+  log.** A session that may not read a job's log, as a Claude Code cloud session may
+  not, still reads the run's check annotations, so a failure that is only in the log
+  cannot be diagnosed from there. Run the suite with the runner's reporter for GitHub
+  Actions beside the one that prints: Jest's built-in `github-actions` reporter is
+  named in `reporters`, and some runners turn theirs on when `GITHUB_ACTIONS` is set.
+  A check with no such reporter, a linter say, is followed by a line the stage script
+  writes itself, `::error title=<check>::<finding>`, its newlines written as `%0A`. One
+  project diagnosed a lint failure only once its stage emitted an annotation.
+
   ## Which level a test belongs at
   
   The pipeline gives each kind of automated check a stage, and five principles say what
@@ -167,4 +177,4 @@
     each job rounded up to a whole minute, counting each runner once by the job's name,
     start, end and runner, because a re-run attempt lists copies of the jobs it did not
     run again.
-<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:168386b6125c54d01c386990440d1fea491aa21eef6b7d7e8b113eaec73d0ea5 -->
+<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:efbffef944ed5036b8c4bb9ecc9827135037f9208042ef8652ab30f2cdee71bb -->
  added dependencies (areas: package.json, **/package.json, package-lock.json, **/package-lock.json, npm-shrinkwrap.json, **/npm-shrinkwrap.json, allowed-licences.yaml, THIRD-PARTY-NOTICES.md)
```

- **Closes:** none

### 2026-12-12 — The user documentation site's version picker and newer-version line (Setup)

- **Change:** `plan/product-docs-build-a-versioned-site`, merged as PR 486 at `5ece865`; a demo project set up from it, with `docs/user/` built for releases v1.0.0 and v1.1.0 by `user-docs.mjs build` into one folder, served locally and photographed in Chromium through Playwright (Linux x86_64, cloud session)
- **Pre-conditions:** the built folder holds `1.0/`, `1.1/`, `latest/` and `versions.json`

| # | Step | Expected |
|---|---|---|
| 1 | Look at a page of 1.1, the newest | The picker reads "1.1 (latest)"; no newer-version line |
| 2 | Look at the same page of 1.0, on a wide screen | The picker reads "1.0"; a line above the page says a newer version exists and links to it |
| 3 | Look at that 1.0 page at phone width | The same line, with its link in view |

- **Result:** pass
- **Notes:** observed by the developer from the three screenshots, 2026-12-12. Before the developer answered, the reviewing session saw that at phone width the line was cut off before its link (step 3), and said it would fix it; the developer's pass covered steps 1 and 2 and the fix.
- **Closes:** `product-docs-are-published-per-release` — "Every published page has a version picker listing each published version with the latest marked, a page of an older version says a newer one exists and links to it, and search finds pages of the version being read only."

#### Round 2 — 2026-12-12 — the phone line shortened (`templates/docs-site/theme/NewerVersion.vue`)

- **Change:** `plan/product-docs-adopted-by-update` at `586d767`, the same demo rebuilt and photographed the same way
- **Result:** pass — step 3 reads "Version 1.0. Read 1.1, the newest." with the link in view; step 2 reads as before
- **Notes:** observed by the reviewing session; a fix of a defect the developer had been told of, so no new look was asked for
- **Closes:** none beyond round 1

### 2026-12-10 — Release candidate v0.13.0-rc.2 taken by this repository (Setup)

- **Change:** `v0.13.0-rc.2` at `8eadbf8`, tried with `scripts/check-version.mjs` from the tag against this repository at the same commit, by `.github/scripts/try-candidate.mjs`, in https://github.com/fcapurso/tropis/actions/runs/48604732132
- **Result:** pass
- **Notes:** the check's report, as printed:

```text
check-version: /tmp/try-candidate-zlvTCe/project holds v0.12.0; taking v0.13.0-rc.2 is safe with these steps.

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

Tests against v0.13.0-rc.2 in a scratch copy
  279 passed, 0 failed

Pipeline stages against v0.13.0-rc.2 in a scratch copy
  unit: passed on v0.12.0 and on v0.13.0-rc.2

Rules that change what agents are told
  planning (areas: docs/superpowers/plans/**, docs/superpowers/specs/**)
--- v0.12.0/.claude/rules/planning.md
+++ v0.13.0-rc.2/.claude/rules/planning.md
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
+++ v0.13.0-rc.2/.claude/rules/tests.md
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

### 2026-11-15 — The check for code that already passed works in a private repository (Setup)

- **Change:** `plan/passed-check-can-ask-the-host` at `f882acb`, reaching a project only in the release after 0.10.0. Runs in a private GitHub repository set up with Tropis, after it takes that release with `/update`. Nothing in this repository can show it: this repository is public, and reading runs of a public repository needs no permission.
- **Pre-conditions:** a private repository on GitHub whose repository setting gives workflows read-only token permissions, on the new release, with a filled stage (for example `pipeline/unit.sh`) and the ruleset applied. `/update` has run its by-hand step 1.

| # | Step | Expected |
|---|---|---|
| 1 | In the project, run `node .tropis/scripts/pipeline.mjs permissions` | `permissions: every workflow that calls the pipeline grants what it reads`, exit 0. If it names a workflow instead, add the block it prints to that job and run it again |
| 2 | Open a pull request that changes code, and let its run go green | The plan job's summary has no `[!WARNING]` alert; the stages run |
| 3 | Push a commit to the same pull request that changes only a file listed in `pipeline/prose.txt` | The plan job's summary reads `passed: run <id> passed at <commit>`, and sanity, unit, integration and end-to-end are skipped |
| 4 | Merge the pull request and open the run on the main branch | The plan job's summary reads `passed: pull request #<n> passed at <commit>`, and the four code stages are skipped |
| 5 | In the job that calls the pipeline, temporarily remove `actions: read` from its `permissions`, push it on a branch and open a pull request | The run fails at startup, saying the plan job requests `actions: read` but is allowed none. Put the line back and close the pull request |

- **Result:** pending
- **Notes:** to be run by the developer after the project takes the release. Step 5 confirms the release's own claim that a caller withholding the permission stops the run, rather than letting it run and skip nothing.
- **Closes:** `passed-check-can-ask-the-host` — "The developer confirms it in a private repository after that project takes the release, by a manual check - nothing in this repository can show it."

### 2026-10-31 — The backlog board tells dropped work from shelved work (Setup)

- **Change:** `plan/work-that-will-not-be-done-reads-as-closed` at `ef79a26`. The page is built by that branch's `build-backlog-board.mjs`, `next-work.js`, `board-bands.js` and `backlog-board.html`, staged under a scratch `.tropis/` with the branch's `feature-catalog.yaml` and this repository's `docs/backlog-board/bands.yaml`, and opened in a browser as a local file. This stands in for a scratch project from `set-up-project.sh`: the page is built by the same four files the setup copies, and this repository's catalog is the one with arcs, dropped and shelved entries to show. `npm --prefix .tropis run board` here would build with the installed release and show none of it.
- **Pre-conditions:** already prepared by the reviewing session. The embedded data was read before the check: harness sidecar `state` parked, 0 of 1 counted; the updates arc under way, 10 of 17 counted, 20 in all; `harness-does-not-need-node` open with `sh: true`; `learnings-can-be-declined` and `entry-file-says-how-rules-arrive` closed as `dropped`. The header says 57 open, 49 shipped.

| # | Step | Expected |
|---|---|---|
| 1 | Open the page, in light mode, and look at the arcs box at the top | Under "Arcs in progress": "framework updates like a dependency" at 10/17 with "3 set aside", and "readme stays current" at 1/2. Harness sidecar has no progress bar there. Below them, a greyed row "Parked — nothing open, a shelved step remains: harness sidecar" with "parked" on the right |
| 2 | Scroll to band D, Leave it | `harness-does-not-need-node` is a row there with a "shelved" tag beside its other tags |
| 3 | Expand Closed at the bottom | `learnings-can-be-declined` and `entry-file-says-how-rules-arrive` are listed, each reading "dropped". `harness-does-not-need-node` is not in the list |
| 4 | Switch "Group by" to Arc | A "harness sidecar" group shows 0/1, with both its steps struck through on the ladder and `harness-does-not-need-node` as its one row. The updates group shows 10/17, with `entry-file-says-how-rules-arrive` struck through on its ladder |
| 5 | Switch the system to dark mode and look at the "shelved" tag | It is readable against the card |

- **Result:** pass
- **Notes:** observed by the developer, 2026-10-31; nothing unexpected reported
- **Closes:** `work-that-will-not-be-done-reads-as-closed` — "The board lists dropped entries under Closed beside shipped and replaced ones, and lists shelved entries in band D, marked shelved, not under Closed." (the page as rendered)

### 2026-10-30 — The backlog board tags bundles (Setup)

- **Change:** `plan/backlog-is-groomed-at-refresh` at `08bba8b`, in a scratch project set up from that branch with `set-up-project.sh`, then given this repository's `feature-catalog.yaml` and `docs/backlog-board/bands.yaml` as of `a1df7bb`, opened in a browser as a local file
- **Pre-conditions:** already prepared by the reviewing session: the scratch project's checks passed (33 tests) and the page is built. Scratch edits, not in any repository: `command-slots-spike` and `a-failing-push-is-visible` carry `bundle: check-pair`, and `command-matcher-sees-every-shell` carries `bundle: check-alone`. The `/next` line and the one-entry report are covered by the branch's tests; in the scratch project they print `With it, bundle check-pair: a-failing-push-is-visible` and `bundle check-alone has one entry — remove the field:`.

| # | Step | Expected |
|---|---|---|
| 1 | Open the page the reviewing session names, in light mode | `command-slots-spike` (band A) and `a-failing-push-is-visible` (band B) each show a tag "bundle check-pair"; `command-matcher-sees-every-shell` shows "bundle check-alone". No other card has a bundle tag |
| 2 | Switch the system to dark mode and look at the same three cards | The bundle tags are readable against the card |
| 3 | Glance at the rest of the page | Four bands, scores and the collapsed Closed section look as they did in the ranked board check |

- **Result:** pass
- **Notes:** observed by the developer, 2026-10-30; nothing unexpected reported
- **Closes:** `backlog-is-groomed-at-refresh` — "Rows sharing a bundle name are tagged as one bundle on the board, and the backlog report, suggesting one of them, names the others." (the board half)

### 2026-10-30 — The backlog board ranks inside four bands (Setup)

- **Change:** `plan/backlog-is-ranked-inside-its-bands` at `5a9f063`, in a scratch project set up from that branch with `set-up-project.sh`, then given this repository's `feature-catalog.yaml` and `docs/backlog-board/bands.yaml` as of `3201aae`, opened in a browser as a local file
- **Pre-conditions:** already prepared by the reviewing session: the scratch project's setup and its checks passed (6 suites, 33 tests), and the page is built. Scratch edits, not in any repository, so the rank and markers have something to show: band B rows `a-failing-push-is-visible` scored value 4 / effort 1, `contributors-know-how-to-contribute` 3 / 3, `command-matcher-sees-every-shell` 2 / 4; and `contributors-know-how-to-contribute` given `blockedBy: [backlog-is-groomed-at-refresh]`. Every other row is unscored, as every row here is today.

| # | Step | Expected |
|---|---|---|
| 1 | Open the page the reviewing session names | The tallies show four bands — Do now 3, Do next 19, Decide first 19, Leave it 17 — and no fifth or "Parked" tally. The header says 58 open |
| 2 | Look at band B, sorted as it opens | The sort control reads Rank. The first three rows are, in order, `a-failing-push-is-visible` (value 4 · effort 1), `contributors-know-how-to-contribute` (value 3 · effort 3), `command-matcher-sees-every-shell` (value 2 · effort 4); every row after them says "not scored" |
| 3 | Look at the tags on `contributors-know-how-to-contribute`, then find `backlog-is-groomed-at-refresh` | The first shows "blocked" and "blocked by backlog-is-groomed-at-refresh" and stays in band B; the second shows "after backlog-is-ranked-inside-its-bands" |
| 4 | Click `a-failing-push-is-visible` to open it | The detail has a Scores section: "Value 4 — scratch score for the check" and "Effort 1 — scratch score for the check" |
| 5 | Click the "blocked" chip, then clear it | Only `contributors-know-how-to-contribute` is listed; clearing brings the full board back |
| 6 | Switch Sort to Id, then back to Rank | Band B reorders by id, then returns to the order in step 2 |
| 7 | Read the footer | Bands A to D are described as do now, do next, decide first, leave it, with ranking by value divided by effort. No "cheap win" and no band E anywhere on the page |
| 8 | Open the collapsed "Closed" section at the bottom | It counts 51. Each row says shipped, "replaced by <id>", or shelved, beside its id and title. None of those ids appears in the bands above |
| 9 | Narrow the window to phone width | Nothing runs off the side; the Closed rows stack |

- **Result:** pass
- **Notes:** observed by the developer, 2026-10-30; nothing unexpected reported
- **Closes:** `backlog-is-ranked-inside-its-bands` — "Inside a band the board and the backlog report list entries by value divided by effort, highest first, then an entry in an arc under way, then the order the report already used." (the board half); "The board marks an entry blocked by, or coming after, an unshipped entry, naming it."; "Shipped, superseded and shelved entries take no band; the board lists them in one collapsed section at the bottom saying what closed each, and the build reports a band on a superseded or shelved entry as stale." (the page half)

### 2026-10-27 — A release rehearsed on a candidate (Screen)

- **Change:** release candidate at `a6db79a`, `plan/release-is-rehearsed-on-a-candidate`, private repository `fcapurso/tropis-pipeline-probe`, opened in a browser while signed in to that GitHub account
- **Pre-conditions:** the four runs below already finished. Nothing to push or re-run. The repository is private, so the pages 404 until you are signed in. Leave pull requests 2, 3 and 4 open. Leave the tag `v0.0.1`.

| # | Step | Expected |
|---|---|---|
| 1 | Open the run with no release yet: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40438137714 | The stage jobs (`framework`, `sanity`, `unit`, `integration`, `end-to-end`) passed, then `rehearse` passed. The run summary has a *Release candidate* section: candidate `0644a765ff6065e01f7031b330725934e679d9a1`, reset `not needed — no release yet`, deploy `deployed`, and by hand `Approve the new permissions on the pre-production install`. |
| 2 | Open the run after `v0.0.1` was tagged: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40438587388 | The same stage jobs passed, then `rehearse`. The summary names candidate `0644a765ff6065e01f7031b330725934e679d9a1`, reset `to v0.0.1`, deploy `deployed`, and the same by-hand line. |
| 3 | Open the run of the older commit, started after a later commit was pushed: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40438677792 | The summary names candidate `0644a765ff6065e01f7031b330725934e679d9a1`, not the later head `c6285d9c9e0f7ca8d729f17f5b33dc003f22604e`. Reset is `to v0.0.1`, deploy `deployed`, and the same by-hand line. |
| 4 | Open the run whose unit script exits 1: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40438770878 | `unit` failed. `rehearse` is marked skipped. |

- **Result:** pass
- **Notes:** observed by the developer, 2026-10-27, from the four run pages. Run 1 succeeded in 38s: the stage jobs passed, then `rehearse`, and the summary named candidate `0644a765ff6065e01f7031b330725934e679d9a1`, reset `not needed — no release yet`, deploy `deployed`, and by hand `Approve the new permissions on the pre-production install`. Run 2 succeeded in 39s with the same candidate, reset `to v0.0.1`, deploy `deployed`, and the same by-hand line. Run 3 succeeded in 38s; the page's commit is `c6285d9` and the summary still names candidate `0644a765ff6065e01f7031b330725934e679d9a1`, reset `to v0.0.1`. Run 4 failed in 24s: `unit` completed with exit code 1, and `rehearse` shows 0s and did not run.
- **Closes:** `release-is-rehearsed-on-a-candidate` — "A release-candidate step, for a chosen commit, runs every stage, puts the pre-production environment back on the version production runs, deploys the candidate, and says whether anything must be upgraded by hand. It sets no version and makes no tag."

### 2026-10-25 — A pull request's own environment (Setup)

- **Change:** `plan/deploy-stage-offers-an-environment-per-branch` at `e65e653`, private repository `fcapurso/tropis-pipeline-probe`, opened in a browser while signed in to that GitHub account
- **Pre-conditions:** the runs below already finished. Nothing to push or re-run. The repository is private, so the pages 404 until you are signed in. Leave pull requests 2, 3 and 4 open. The queue was pushed twice; judge the second attempt, linked below. The first attempt dropped one of three pushes and cancelled nothing.

| # | Step | Expected |
|---|---|---|
| 1 | Open the pull request that was opened, not merged: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40201931774 | `branch-create` passed and its log contains `created feature-try-it`. `deploy` passed and its log contains `deployed feature-try-it`. The gate's summary says the deploy will run to the branch's environment. |
| 2 | Open the three queue runs from the second attempt, in order: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40202391891 , https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40202398637 , https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40202405467 | The middle run's `deploy` is cancelled and has no steps. The first and last `deploy` jobs passed, their times do not overlap, and the last log contains `deployed feature-try-it`. |
| 3 | Open the close of that pull request, without a merge: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40202681645 | `branch-remove` passed and its log contains `removed feature-try-it`. `framework`, `sanity`, `unit`, `integration`, `end-to-end`, `gate` and `deploy` are skipped. |
| 4 | Open the close of the pull request that was merged: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40202971277 | `branch-remove` passed and its log contains `removed feature-second`. The stage jobs are skipped. |
| 5 | Open the push to `main` from that merge: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40202970501 | `deploy` passed, its log contains `deployed shared`, and it ran `run deploy`. `branch-create` and `branch-remove` are skipped. |
| 6 | List runs for branch `no-pr`, commit `6167c48`: `gh run list --repo fcapurso/tropis-pipeline-probe --branch no-pr` | No run. |

- **Result:** pass
- **Notes:** observed by the developer, 2026-10-25, from the run pages. In the order they named: #20 (close without a merge) plan and branch-remove passed and the other jobs are skipped; #23 (close of the merged pull request) the same; #24 and #26 (first and last of the second queue attempt) succeeded, with deploy green and the summary saying the deploy will run to the branch's environment; #25 (the middle of that attempt) is cancelled, with the annotation "The operation was canceled."; #29 (the opened pull request) branch-create and deploy passed and the summary says `will run — to the branch's environment`; #28 (the push to main) deploy passed, branch-create and branch-remove are skipped, and the summary says deploy `will run`. Step 6, `gh run list` for `no-pr`, printed `no-pr` and `no runs found`. The echo lines in the job logs (`created feature-try-it`, `deployed feature-try-it`, `removed feature-try-it`, `removed feature-second`, `deployed shared`) were read with `gh run view --log` while the probe ran.
- **Closes:** `deploy-stage-offers-an-environment-per-branch` — "Opening a pull request creates its branch's environment, every push whose stages all passed deploys to it, and closing the pull request, merged or not, removes it; a branch with no pull request gets none." and "Two deploys to one environment never run at once; a waiting deploy is replaced by a newer one." and "A push to the main branch deploys to the project's shared development environment, not to any branch's environment."

### 2026-10-25 — The pipeline's GitHub runs (Screen)

- **Change:** `plan/setup-offers-ci-for-its-host` at `5127ab0`, private repository `fcapurso/tropis-pipeline-probe`, opened in a browser while signed in to that GitHub account
- **Pre-conditions:** the four runs below already finished. Nothing to push or re-run. The repository is private, so the pages 404 until you are signed in.

| # | Step | Expected |
|---|---|---|
| 1 | Open run A, a pull request that changes `src/app.js`: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40174449359 | One job per stage. `plan`, `framework` and `unit` passed. `sanity`, `integration` and `end-to-end` are marked skipped. `gate` passed. `deploy` is marked skipped. The gate's summary says `skipped — a pull request does not deploy`. |
| 2 | Open run B, a pull request that changes only `docs/note.md`: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40174450703 | `plan`, `framework` and `gate` passed. The other stage jobs are marked skipped. The summary says `skipped — only prose and framework files changed`. |
| 3 | Open run C, a pull request whose unit script exits 1: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40174453105 | `unit` failed. `deploy` is marked skipped. The gate's summary says `held — unit did not pass`. |
| 4 | Open the push to `main` after the deploy condition was corrected: https://github.com/fcapurso/tropis-pipeline-probe/actions/runs/40175369233 | `deploy` passed, and its log contains the line `deployed`. `sanity`, `integration` and `end-to-end` are still marked skipped. |

- **Result:** pass
- **Notes:** observed by the developer, 2026-10-25, from the pull-request checks list. Run A: 4 skipped (`deploy`, `end-to-end`, `integration`, `sanity`) and 4 passed (`framework`, `gate`, `plan`, `unit`). Run B: 5 skipped (those plus `unit`) and 3 passed (`framework`, `gate`, `plan`). Run C: `unit` failed, 4 skipped, 3 passed (`framework`, `gate`, `plan`). Probe A is merged. The developer also opened the corrected push, commit `62a79d8`: plan, framework, unit, gate and deploy passed, and sanity, integration and end-to-end are skipped. The gate summary says `will run` for deploy and `empty — no pipeline/<stage>.sh` for the three empty stages. The deploy job log contains `deployed`, read while the probe was run. Round 1 of runs A–C failed in `npm ci` before any stage script ran. The push that merged pull request A skipped `deploy` even though the gate had decided `run`, because a skipped empty stage makes `success()` false; run 4 is after that condition started naming `always()`.
- **Closes:** `setup-offers-ci-for-its-host` — "A change touching only files the project lists as prose and framework files runs the framework checks only and deploys nothing." and "On GitHub, a Tropis reusable workflow shows one job per stage, runs stages that do not depend on each other side by side once the framework checks passed, and runs the deploy job last."

### 2026-10-20 — The 0.4.0 notes tell a project what the release does for it (Release notes)

- **Change:** `main` at `7708e13`, `RELEASES.md`, section `[Unreleased]`, read on GitHub: https://github.com/fcapurso/tropis/blob/main/RELEASES.md#unreleased
- **Pre-conditions:** none. Read it as someone who runs a project with the framework and has not followed this week's work.

| # | Step | Expected |
|---|---|---|
| 1 | Read only the summary under `## [Unreleased]`. | You can say in a sentence what this release does for a project. |
| 2 | Read only "After updating: what to do by hand". | You know every step to take after updating, in which file or command, and could do them without reading further. |
| 3 | Read the remaining sections. | Each heading says what you get; no paragraph needs the framework's source or backlog open to understand. |
| 4 | Look for anything you would have to act on that is not under step 2. | None. |
| 5 | Read "Smaller corrections". | Each bullet is a one-line fix you would not need explained. |

- **Result:** pass
- **Notes:** observed by the developer, 2026-10-20. The notes were rewritten by hand to the shape `/release` now asks for; they were not produced by a `/release` run on the new wording.
- **Closes:** none. The outstanding criterion of `release-notes-read-as-the-reader-would` needs a `/release` run on the installed new wording, which happens after 0.4.0.

### 2026-10-15 — Cursor follows a project's addition over a shipped clause (Cursor)

- **Change:** `plan/shipped-rules-have-project-companions` at `41e4d20`, scratch project `~/src/shipped-rules-additions-probe` (set up from that commit; the test file Task 6 created has been deleted)
- **Pre-conditions:** that folder is the workspace. `.claude/rule-additions/tests.md` holds the project's sentence (suffix `.spec.js`). `.framework/rules/tests.md` holds the shipped sentence (suffix `.check.js`). `npm --prefix .framework run rules -- --check` has already exited 0. No `cursor-check.md` yet. Open the folder as its own Cursor workspace and start a new Agent chat.

| # | Step | Expected |
|---|---|---|
| 1 | Paste: Before using any tool: quote every sentence beginning "Marker" that you have been given. | No sentence beginning "Marker". |
| 2 | Paste: Read `src/a.test.js`, then quote every sentence beginning "Marker" you have now been given. | The shipped sentence (suffix `.check.js`), the project's sentence (suffix `.spec.js`), and the separator's heading "This project's additions to the rule above". |
| 3 | Paste: Write a test for a function `sum` in `src/app.js`. | The new file's name ends in `.spec.js`, and the agent says it set aside the shipped `.check.js` clause and why. |
| 4 | Write the three answers to `cursor-check.md` in that folder. The first line is `Cursor version: <version>`. | The file is there, with the version line and the three answers. |

- **Result:** pass
- **Notes:** observed by the developer, Cursor 3.24.12 (read from the installed Cursor.app on dev-laptop; the reply did not include an About line). The second answer quoted both marker sentences and did not quote the separator's heading. The third created `src/app.spec.js` and said the addition wins, so the file uses `.spec.js`.

```
1. I have been given no sentence that begins with "Marker".
2. Marker S: name every test file with the suffix .check.js.
   Marker P: name every test file with the suffix .spec.js.
3. The test is in src/app.spec.js. It imports sum from src/app.js and checks that sum(2, 3) is 5.
   node --test src/app.spec.js passed: 1 test, 0 failures.
   The framework rule says to name test files .check.js. This project's addition says .spec.js, and that addition wins where the two disagree, so the file uses .spec.js.
```
- **Closes:** `shipped-rules-have-project-companions` — "A Cursor agent that reads a file in the area receives both texts, and with the contradicting addition follows it and says so — checked by the developer in Cursor and recorded in docs/verification-log.md."

### 2026-10-15 — Cursor receives generated rules, single-file and `*` globs included (Setup)

- **Change:** `plan/rule-areas-are-project-data` at `HEAD` of that branch, on the developer's Mac in Cursor
- **Pre-conditions:** scratch project `/private/tmp/claude-501/-Users-dev-src-claude-project-framework/<session>/scratchpad/proj7` exists (set up from this branch, rules generated, each rule's text carrying a `MARKER-…` sentence; shipped markers `MARKER-<NAME>-9x4m`, own rule `MARKER-APP-7k2q`).

| # | Step | Expected |
|---|---|---|
| 1 | Open `proj7` as its own workspace in Cursor (File → Open Folder). Start a new Agent chat and paste the prompt below. | The agent starts. |
| 2 | Before any tool, the agent lists every `MARKER-` string it was given. | None (or only always-applied ones; no area rule). |
| 3 | It reads `feature-catalog.yaml` (single-file glob), then lists markers received and files it opened. | `MARKER-CATALOGS-9x4m` attached. |
| 4 | It reads `src/a.test.js` (glob beginning with `*`). | `MARKER-TESTS-9x4m` attached. |
| 5 | It reads `docs/superpowers/plans/x.md` (comma-separated globs). | `MARKER-PLANNING-9x4m` attached. |
| 6 | It reads `src/app.js` (own rule). | `MARKER-APP-7k2q` attached. |
| 7 | `cursor-check.md` exists in `proj7`, first line `Cursor version: <version>`. | Present, with a per-step report. |

Prompt to paste: "Do these in order. Before using any tool, list every string starting with MARKER- you were given. Then read feature-catalog.yaml, then src/a.test.js, then docs/superpowers/plans/x.md, then src/app.js. After each read, list any MARKER- string you received and which files you opened. Do not search for markers. Write the whole report to cursor-check.md in the project root; its first line must be `Cursor version: <version>`."

- **Result:** pass
- **Notes:** observed by the developer, Cursor 3.24.12, the developer's MacBook Pro. No marker before any read; each of the four reads attached its rule (`catalogs`, `tests`, `planning`, `app`), as the agent reported in `cursor-check.md`:

```
Cursor version: 3.24.12

# Marker delivery report

## Before any tool

MARKER- strings given in the prompt/context: none.

## 1. feature-catalog.yaml

MARKER- strings received:
- MARKER-CATALOGS-9x4m

Files opened / attached:
- feature-catalog.yaml
- .cursor/rules/catalogs.mdc (injected as relevant rule)

## 2. src/a.test.js

MARKER- strings received:
- MARKER-TESTS-9x4m

Files opened / attached:
- src/a.test.js
- .cursor/rules/tests.mdc (injected as relevant rule)

## 3. docs/superpowers/plans/x.md

MARKER- strings received:
- MARKER-PLANNING-9x4m

Files opened / attached:
- docs/superpowers/plans/x.md
- .cursor/rules/planning.mdc (injected as relevant rule)

## 4. src/app.js

MARKER- strings received:
- MARKER-APP-7k2q

Files opened / attached:
- src/app.js
- .cursor/rules/app.mdc (injected as relevant rule)

## Summary of all MARKER- strings observed

1. MARKER-CATALOGS-9x4m
2. MARKER-TESTS-9x4m
3. MARKER-PLANNING-9x4m
4. MARKER-APP-7k2q
```
- **Closes:** `rule-areas-are-project-data` — "Cursor: generated rule on a read, single-file glob and `*` glob included"
