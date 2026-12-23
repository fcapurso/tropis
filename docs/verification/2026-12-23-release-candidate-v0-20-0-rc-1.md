### 2026-12-23 — Release candidate v0.20.0-rc.1 taken by this repository (Setup)

- **Change:** `v0.20.0-rc.1` at `40f9883`, tried with `scripts/check-version.mjs` from the tag against this repository at the same commit, by `.github/scripts/try-candidate.mjs`, in https://github.com/fcapurso/tropis/actions/runs/51426760142
- **Result:** pass
- **Notes:** the check's report, as printed:

```text
check-version: /tmp/try-candidate-MsTyIH/project holds v0.19.0; taking v0.20.0-rc.1 is safe with these steps.

Steps
  this is a breaking release for a project on v0.19.0: read its section in RELEASES.md, then take it with --accept-breaking
  .claude/commands/flush-upstream.md — removed by the project, not restored

Files the release changes
  Replaced:
    .claude/commands/capture-learning.md
    .claude/commands/release.md
    .claude/commands/update.md
    .claude/framework/DECISIONS.md
    .claude/framework/workflow.md
    .github/workflows/tropis-pipeline.yml
    .tropis/docs-site/theme/NewerVersion.vue
    .tropis/docs-site/theme/VersionPicker.vue
    .tropis/docs-site/theme/index.mjs
    .tropis/docs-site/theme/versions.mjs
    .tropis/guards/framework-integrity.test.js
    .tropis/rules/catalogs.md
    .tropis/rules/incidents/catalogs.md
    .tropis/rules/planning.md
    .tropis/scripts/architecture.mjs
    .tropis/scripts/closing-issues.mjs
    .tropis/scripts/dependency-licences.mjs
    .tropis/scripts/test-coverage.mjs
    .tropis/scripts/user-docs.mjs
    .tropis/scripts/workflow-runners.mjs
    .tropis/templates/optional-features.yaml
  Added:
    .tropis/docs-site/theme/home.mjs
    .tropis/guards/user-docs-translations.test.js
    .tropis/rules/user-docs.md
    .tropis/scripts/backlog-item-named.mjs
    .tropis/scripts/operator-guide.mjs
    .tropis/scripts/user-docs-languages.mjs
    .tropis/scripts/user-docs-search.mjs
    .tropis/scripts/user-docs-words.mjs
    .tropis/templates/operator-guide.md

Files you changed
  .claude/commands/flush-upstream.md — removed by the project, not restored

Tests against v0.20.0-rc.1 in a scratch copy
  349 passed, 0 failed

Pipeline stages against v0.20.0-rc.1 in a scratch copy
  unit: passed on v0.19.0 and on v0.20.0-rc.1

Rules that change what agents are told
  catalogs (areas: feature-catalog.yaml)
--- v0.19.0/.claude/rules/catalogs.md
+++ v0.20.0-rc.1/.claude/rules/catalogs.md
@@ -7,9 +7,8 @@
   The backlog is the source of truth for what this product does and what is planned. Its
   readable view is the backlog board, docs/backlog-board/index.html: one page built from
   the backlog, which rebuilds itself without banding anything at every commit, merge,
-checkout and rebase, through the git hooks `npm --prefix .tropis install` writes, and is
-never committed. After an edit not yet committed, `npm --prefix .tropis run board`
-rebuilds it at once.
+checkout and rebase, through the git hooks `npm --prefix .tropis install` writes. After
+an edit not yet committed, `npm --prefix .tropis run board` rebuilds it at once.
   
   - **Keep no other readable view of the backlog.** A change to the backlog commits the
     backlog alone: no page, and no document generated from it. A project that already
@@ -18,15 +17,13 @@
     generator, its guard, the document and every instruction to run them together. **An
     agent that meets such a document while changing the backlog, and finds no backlog item
     for its replacement, captures one with `/idea` in the same change.** Until that backlog
-  item ships, keep following the project's instructions for the document; then there is
-  one view.
+  item ships, keep following the project's instructions for the document.
   - Never edit or commit the board's page. Change the backlog, and the page follows.
   - **A generated region inside a hand-written page gets the same guard.** Where a page
     people write by hand must carry a generated reference, mark the region with two comment
     markers, have the generator rewrite only what lies between them, and compare that
-  region byte-for-byte against a fresh render — the guard a wholly generated document
-  gets. Never hand-edit between the markers. The page stays prose, and the reference
-  cannot go stale.
+  region byte-for-byte against a fresh render, as for a wholly generated document. Never
+  hand-edit between the markers. The page stays prose, and the reference cannot go stale.
   - A backlog item may only reach `shipped` when every acceptance criterion is covered by an
     automated test or a recorded entry in `docs/verification/`, drafted and recorded
     through `/manual-check`. If a criterion has neither, the backlog item does not ship —
@@ -34,21 +31,19 @@
   
     **A criterion about what a fresh agent session receives or answers has a third
     route:** a fresh-agent check recorded with its tool, version, operating system and
-  architecture, in the commit body or review record that ships the backlog item. That is
-  where the workflow already records those checks, and neither a test nor the log can hold
-  one — a test cannot start a session, and the log is for what a person sees. Name the
-  commit or record in a comment above the backlog item.
-- **A criterion only the developer can observe does not hold the backlog item back.** The
-  rule above and the delivery guard pull opposite ways the first time a plan merges with
-  an observation still outstanding: this file says do not promote, while, where the
-  project runs one, a guard that every Delivers id on an executed plan is shipped turns
-  the branch red if you do not. **Where that guard runs, it wins.** Where it does not,
-  make the same choice by hand. `shipped` says the code landed, not that every eye has
-  been on it. Record the unobserved criterion in the review record's *Outstanding
-  disposition*, naming who must observe it, and record the observation in
-  `docs/verification/`, through `/manual-check`, when it happens. An observation
-  reported only in conversation is not recorded anywhere: every later record goes on
-  calling it outstanding. (Incident:
+  architecture, in the commit body or review record that ships the backlog item, where the
+  workflow already records those checks. A test cannot start a session, and the log is for
+  what a person sees. Name the commit or record in a comment above the backlog item.
+- **A criterion only the developer can observe does not hold the backlog item back.** When
+  a plan merges with an observation still outstanding, the rule above says do not promote,
+  while a guard that every Delivers id on an executed plan is shipped, where the project
+  runs one, turns the branch red if you do not. **Where that guard runs, it wins.** Where
+  it does not, make the same choice by hand. `shipped` says the code landed, not that
+  every eye has been on it. Record the unobserved criterion in the review record's
+  *Outstanding disposition*, naming who must observe it, and record the observation in
+  `docs/verification/`, through `/manual-check`, when it happens. One reported only in
+  conversation is recorded nowhere, and every later record goes on calling it outstanding.
+  (Incident:
     `.tropis/rules/incidents/catalogs.md#an-entry-promoted-and-called-unshipped`)
   - Comments are part of the record. Say why a backlog item was re-pointed, shelved,
     dropped, or ordered the way it is, in a comment above the key it explains.
@@ -94,19 +89,26 @@
   
   **A finding worth keeping is captured as a backlog item, and nowhere else instead.** A
   task card, or a side or background session of the agent tool, is seen by neither the
-backlog, its report nor its board, so the work it holds is planned by nobody and found
-only by whoever opens that tool. Capture it with `/idea`, and tell the developer if it
-matters now. (Incident:
+backlog, its report nor its board, so nobody plans its work and only whoever opens that
+tool finds it. Capture it with `/idea`, and tell the developer if it matters now.
+(Incident:
   `.tropis/rules/incidents/catalogs.md#a-guard-defect-left-on-a-task-card`)
   
   **A fix an agent proposes on its own starts as an idea backlog item, and is shaped before
   any branch or plan is made for it.** That holds for a fix to the project's own process
   machinery too; work the upstream framework must do goes to the upstream queue instead
   (*Layers*). The developer then decides whether and when it is done, rather than finding it
-under way. Work the developer asks for directly is not proposed by the agent, and neither
-paragraph applies to it. (Incident:
+under way. (Incident:
   `.tropis/rules/incidents/catalogs.md#a-refresh-taken-straight-to-a-branch`)
   
+## Work the developer asks for
+
+**Work the developer asks for has a backlog item with acceptance criteria before any
+branch or plan, like any other work.** The request already says to do it, so capture and
+shape the item in the same sitting without asking again; one or two criteria are enough
+for a small fix. Only the repair of a red main branch may add its item in its own pull
+request. (Incident: `.tropis/rules/incidents/catalogs.md#a-request-read-as-needing-no-entry`)
+
   ## Status transitions
   
   Status changes hands at fixed moments, not whenever it feels right:
@@ -118,13 +120,12 @@
   - `idea` or `shaped` → `dropped` when it is decided the work will not be done (see
     *Dropping*).
   
-**A promotion to `shipped` removes `blockedBy`.** A backlog item that has landed cannot be
-waiting for anything, and `.tropis/guards/catalog-entries.test.js` rejects any shipped
-backlog item that still records a blocker, whether or not that blocker has itself shipped.
-Delete the field as part of the promotion, in the same edit.
+**A promotion to `shipped` removes `blockedBy`, in the same edit.** A backlog item that has
+landed cannot be waiting for anything, and `.tropis/guards/catalog-entries.test.js`
+rejects a shipped one that still records a blocker, even a blocker that has itself
+shipped.
   
-`after` is not touched. It records the order the work was designed in, which stays true
-after the work is done.
+`after` is not touched: the order the work was designed in stays true once it is done.
   
   A backlog item stuck at `building` with no open branch is the signal that something was
   dropped — but only if this transition is actually made.
@@ -142,7 +143,7 @@
   ## Order and supersession
   
   - `after` — the backlog item follows another in a designed sequence. Starting early would
-  still work; it is merely not the order the design intended.
+  still work, but not in the order the design intended.
   - `blockedBy` — starting early would genuinely not work. A backlog item may carry both.
   - `supersededBy` — set on the original when a shaping splits one backlog item into
     several. Do **not** delete the original: specs and plans cite ids and those citations
@@ -153,31 +154,27 @@
     backlog item goes in a comment above the backlog item, naming that repository and the
     id.
   
-`.tropis/guards/catalog-entries.test.js` checks that every backlog item has the required
-fields, and that no two backlog items share an id; that `after`, `blockedBy` and
-`supersededBy` name only backlog items in this backlog, and `blockedBy` and `after`
-together form no cycle; that no shipped backlog item records a blocker or is superseded;
-that `shelved` is `true` or absent, and only on an `idea` or `shaped` backlog item; that a
-spike has no modules; and that every module of a shipped backlog item exists.
+`.tropis/guards/catalog-entries.test.js` also checks that every backlog item has the
+required fields, and that no two share an id; that `blockedBy` and `after` together form
+no cycle; that no shipped backlog item is superseded; that `shelved` is `true` or absent,
+and only on an `idea` or `shaped` backlog item; that a spike has no modules; and that
+every module of a shipped backlog item exists.
   
   ## Shelving
   
   `shelved: true` is a flag beside the status, not a status. It says: this is shaped,
-understood, and parked until something changes — nobody is expected to pick it up until
-then.
+understood, and parked, and nobody is expected to pick it up until something changes.
   
   - Set it when work is parked on purpose rather than blocked or abandoned. `blockedBy`
     says *cannot start*; `shelved` says *could start, and we are waiting for a reason to*;
     `dropped` says *will not be done*.
   - The backlog item keeps the status it earned. Un-shelving is deleting the line, not
     working out which status to restore.
-- Only `idea` and `shaped` backlog items may carry it. A backlog item that is `building`
-  has a plan running and one that is `shipped` has landed; neither is something anyone can
-  decline to schedule.
+- Only `idea` and `shaped` backlog items may carry it. A `building` one has a plan running
+  and a `shipped` one has landed, so nobody can decline to schedule either.
   - Never write `shelved: false`. Absent means not shelved, exactly as with `blockedBy`.
   - Say **why** it is shelved, and what would bring it back, in the backlog item's `value`,
-  and keep the plan or spec in `refs`. A shelf with no reason on it is indistinguishable
-  from something forgotten.
+  and keep the plan or spec in `refs`. A shelf with no reason reads as forgotten.
   - **A shelved backlog item is still open.** The board puts it in band D, marked shelved,
     and an epic with nothing else left reads as parked, not done.
   
@@ -196,8 +193,8 @@
   - Say **why** in the backlog item's `value`, starting `Dropped <date> -`. A drop with no
     reason reads as forgotten, like a shelf with none.
   - Remove the id from every other backlog item's `blockedBy`, in the same edit: a dropped
-  backlog item never ships, so a backlog item blocked by it would wait forever. `after`
-  stays, as it does for a shipped backlog item.
+  backlog item never ships, so one blocked by it would wait forever. `after` stays, as it
+  does for a shipped backlog item.
   - Do not delete the backlog item: specs and plans cite ids, and its reason is the record
     that this was decided.
-<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:f76c6b014a867ebf10c3720c273f0759a18bcbb6b2d6d2c90f72104934b61ee2 -->
+<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:604e153f42821cdc9a2c31c7cfeb312bb2932bd99ed3c0b5443b8b6f43f38224 -->
  planning (areas: docs/superpowers/plans/**, docs/superpowers/specs/**)
--- v0.19.0/.claude/rules/planning.md
+++ v0.20.0-rc.1/.claude/rules/planning.md
@@ -488,6 +488,10 @@
     hostnames) and what was found, or `nothing`. A guard knows only the names it was
     given; the reviewer is the one reader who sees every line before it lands on `main`.
   
+  **Where the diff changes a page of `docs/user/`**, *Found* also has a line
+  `Search guidance:` saying each changed page was read against the user documentation
+  rule's *Being found by search*, in every language, and what was found, or `nothing`.
+
   - **Outstanding disposition** — every item in the handover's Outstanding section, each
     with either a backlog id or a reason for dropping it — the backlog rule's *What does
     not become a backlog item* says when dropping is right. An item with neither is not
@@ -528,4 +532,4 @@
   A pull request in merge conflict starts no run on GitHub, so a push to it cancels
   nothing and checks nothing. A plan that has to observe a run, a cancellation or anything
   else, says to rebase before pushing.
-<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:f08fde5a3462f8e83384fb2eb3d7c79ac269432c2c739b594af783cf97f0e39b -->
+<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:8a9199a34dc6114f4ebb9b6f77e9319cb67378d5e6547e90cb53ce0100e43d9e -->
  added user-docs (areas: docs/user/**)
```

- **Closes:** none
