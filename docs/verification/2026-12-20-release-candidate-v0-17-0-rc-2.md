### 2026-12-20 — Release candidate v0.17.0-rc.2 taken by this repository (Setup)

- **Change:** `v0.17.0-rc.2` at `697e366`, tried with `scripts/check-version.mjs` from the tag against this repository at the same commit, by `.github/scripts/try-candidate.mjs`, in https://github.com/fcapurso/tropis/actions/runs/50656829742
- **Result:** fail — check-version: /tmp/try-candidate-2KDkTL/project holds v0.16.1; taking v0.17.0-rc.2 is not now.
- **Notes:** the check's report, as printed:

```text
check-version: /tmp/try-candidate-2KDkTL/project holds v0.16.1; taking v0.17.0-rc.2 is not now.

Why not now
  the project's checks failed against the release

Steps
  this is a breaking release for a project on v0.16.1: read its section in RELEASES.md, then take it with --accept-breaking
  .claude/commands/flush-upstream.md — removed by the project, not restored

Files the release changes
  Replaced:
    .claude/commands/bootstrap.md
    .claude/commands/capture-learning.md
    .claude/commands/dispatch.md
    .claude/commands/refresh-board.md
    .claude/commands/release.md
    .claude/commands/sprint.md
    .claude/commands/update.md
    .claude/framework/DECISIONS.md
    .claude/framework/dispatch.md
    .claude/framework/rule-delivery.md
    .claude/framework/workflow.md
    .tropis/guards/doc-currency.test.js
    .tropis/guards/framework-integrity.test.js
    .tropis/guards/installed-files.test.js
    .tropis/guards/plan-dispatchable.test.js
    .tropis/guards/rules-generated.test.js
    .tropis/hooks/branch-in-worktree.sh
    .tropis/hooks/capture-at-merge.sh
    .tropis/hooks/capture-at-write.sh
    .tropis/hooks/framework-commit-check.sh
    .tropis/hooks/hook-reply.sh
    .tropis/hooks/own-session-guard.sh
    .tropis/hooks/public-exposure-check.sh
    .tropis/rules/harness-scripts.md
    .tropis/rules/incidents/harness-scripts.md
    .tropis/rules/learnings.md
    .tropis/rules/planning.md
    .tropis/scripts/build-backlog-board.mjs
    .tropis/scripts/dependency-licences.mjs
    .tropis/scripts/dispatch.mjs
    .tropis/scripts/generate-rules.mjs
    .tropis/scripts/install-board-hooks.mjs
    .tropis/scripts/pipeline.mjs
    .tropis/scripts/plan-binding.js
    .tropis/scripts/plan-overlap.mjs
    .tropis/scripts/probe-hook-channels.sh
    .tropis/scripts/projections.js
    .tropis/scripts/replay-tests.mjs
    .tropis/scripts/review-records.js
    .tropis/scripts/rule-areas.js
    .tropis/scripts/sprint.mjs
    .tropis/scripts/user-docs.mjs
    .tropis/templates/allowed-licences.yaml
    .tropis/templates/backlog-board.html
  Added:
    .claude/framework/included-models.md
    .claude/framework/workflow-background.md
    .tropis/scripts/included-models.js
    .tropis/templates/prose.txt
  Deleted:
    .claude/commands/refresh-model-tiers.md
    .claude/framework/model-tiers.md
    .tropis/guards/board-file.test.js
    .tropis/scripts/board-markdown.js
    .tropis/scripts/team-member-cli.mjs
    docs/backlog-board/BOARD.md — the Markdown board is no longer built; docs/backlog-board/index.html is the board
    docs/model-picks.md — model picks are no longer kept; .claude/framework/included-models.md lists the models each subscription includes
    .cursor/rules/ — 8 generated rule files; Tropis writes its rules for Claude Code only

Files you changed
  .claude/commands/flush-upstream.md — removed by the project, not restored

Tests against v0.17.0-rc.2 in a scratch copy
  320 passed, 1 failed
  failing because of the release:
    catalog invariants finds every shipped entry's modules

Pipeline stages against v0.17.0-rc.2 in a scratch copy
  unit: passed on v0.16.1 and on v0.17.0-rc.2

Rules that change what agents are told
  harness-scripts (areas: .tropis/**, scripts/**, guards/**)
--- v0.16.1/.claude/rules/harness-scripts.md
+++ v0.17.0-rc.2/.claude/rules/harness-scripts.md
@@ -27,41 +27,39 @@
     repository stays an absolute path and matches nothing, which is right: another
     repository's files are not this project's to advise on.
   - **Exit 0 and stay quiet when a hook does not apply to the payload that fired it.** A
-  hook wired on several matchers sees payloads it has no business with, and Cursor
-  ignores `settings.json`'s `if`, so it runs every Bash hook on every shell command. Every
-  hook checks the command or path itself, before anything slow, and says nothing
-  otherwise.
+  hook wired on several matchers sees payloads it has no business with. Every hook checks
+  the command or path itself, before anything slow, and says nothing otherwise.
   - **A hook speaks through `hook-reply.sh`, and only through it.** Source it and call
     `reply_on_exit`; then print as usual. Plain stdout reaches no agent: Claude Code drops
-  it and Cursor refuses the call. **Never gate a hook by which tool runs it, and never
-  reply with a permission key** — Cursor reads `"allow"` as the hook approving the call.
-  The table comes from `.tropis/scripts/probe-hook-channels.sh`; re-run it when either
-  tool changes version, and update the table. (Incident:
+  it. **Never gate a hook by which tool runs it** — one reply shape is written in one
+  place — **and never reply with a permission key**: a hook that answers `"allow"` has
+  approved the call. The table comes from `.tropis/scripts/probe-hook-channels.sh`;
+  re-run it when Claude Code changes version, and update the table. (Incident:
     `.tropis/rules/incidents/harness-scripts.md#where-the-hook-reply-table-was-measured`)
   
-  | Reply | Claude Code 2.1.260, 2.1.289, 2.1.295 | Cursor 3.23.12 (real folders) |
-  |---|---|---|
-  | plain stdout, exit 0 | not heard | **call refused** ("returned invalid JSON") |
-  | `hookSpecificOutput.additionalContext` (what `hook-reply.sh` sends) | heard, Read and Bash | heard, Read and Shell |
-  | `agent_message`, `permission` keys | ignored | ignored |
-  | stderr, exit 2 | call refused, stderr shown to agent | call refused, message shown to agent |
-  | `if` on a Bash hook | honoured | **ignored** — every Bash hook runs on every shell command |
+  | Reply | Claude Code 2.1.260, 2.1.289, 2.1.295 |
+  |---|---|
+  | plain stdout, exit 0 | not heard |
+  | `hookSpecificOutput.additionalContext` (what `hook-reply.sh` sends) | heard, Read and Bash |
+  | `agent_message`, `permission` keys | ignored |
+  | stderr, exit 2 | call refused, stderr shown to agent |
+  | `if` on a Bash hook | honoured |
   
     **Rules are not a hook's to deliver.** Claude Code loads each rule by its `paths:`
     header by itself (FW-009); a hook printing rules would deliver them twice (FW-008).
   - **A hook that must stop a call exits 2, with its message on stderr.** It is the one
-  reply measured to stop the call and reach the agent in both tools (the table above). A
-  permission key does not refuse the call in either tool (the table above), and an
-  author reaching for a refusal tries one first.
+  reply measured to stop the call and reach the agent (the table above). A permission
+  key does not refuse the call (the table above), and an author reaching for a refusal
+  tries one first.
   - **A hook change reaches only sessions started after it, and a subagent counts as
     one**, because it loads its own start. So check a hook in a fresh session — for
     Claude Code, `claude -p` — with its version recorded, never in the session that edited
     it. (Incident:
     `.tropis/rules/incidents/harness-scripts.md#a-hook-change-measured-in-a-subagent`)
   - **Wire a hook once, and let the script do the filtering — at command position.**
-  Cursor ignores a hook's `if` entirely, and Claude Code runs every if-gated Bash hook
-  on some commands it cannot parse, such as a heredoc followed by another command: a
-  script wired under several `if`s then runs once for each wiring. So wire once. With
+  Claude Code runs every if-gated Bash hook on some commands it cannot parse, such as a
+  heredoc followed by another command: a script wired under several `if`s then runs once
+  for each wiring. So wire once. With
     no `if` the script sees every Bash command, and a substring match then fires on any
     command that merely mentions its subject — a search, a commit message. Match where a
     command begins, never inside quoted text. The framework ships the matcher: pipe the
@@ -77,8 +75,7 @@
     each other's output. A name `mktemp` makes unique needs no prefix.
   - **Change a shared script only inside its project-owned regions.** Each script says on
     its second line which parts a project owns — like the blocks commands such as
-  `release.md` mark; framework-commit-check.sh has one, for the paths that may go
-  straight to main — and marks them `project-owned: begin` / `project-owned: end`.
+  `release.md` mark — and marks them `project-owned: begin` / `project-owned: end`.
     Anything else is shared machinery: a fix there is a fix every project needs, and
     `check-drift.sh`, run from the blueprint against the project, reports it as drift
     until it reaches the blueprint.
@@ -106,4 +103,4 @@
     the hook's PATH collapses into an empty variable if the call is wrapped in
     `2>/dev/null || echo ""`. Robustness and silence are often the same line; write the
     test that distinguishes them.
-<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:beb1cdaa828bf294bd30b493f9e7c195b1259acc1520e24b90d336709e9a8abd -->
+<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:43f61052cf8db25f402f0ba20eb2d3e7f329185b39fc7def183c2190e44700ae -->
  learnings (areas: DECISIONS.md, .claude/framework/**, .claude/rules/**, .claude/commands/**, rules/**, framework/**, commands/**)
--- v0.16.1/.claude/rules/learnings.md
+++ v0.17.0-rc.2/.claude/rules/learnings.md
@@ -15,8 +15,8 @@
   `.claude/rule-areas.json`, never in its text or its generated files. A project's
   addition to a shipped rule goes in `.claude/rule-additions/<name>.md` — plain text,
   no header, named after the shipped rule. Then run `npm --prefix .tropis run rules`.
-The additions follow the shipped text in the one rule each tool loads, and win where
-they contradict. Never edit the shipped text in `.tropis/rules/` or a generated file.
+The additions follow the shipped text in the one generated rule, and win where they
+contradict. Never edit the shipped text in `.tropis/rules/` or a generated file.
   
   Full routing in `.claude/commands/capture-learning.md`.
   
@@ -68,8 +68,8 @@
   only copy of the questions; the hook extracts them. `/capture-learning` still works
   by hand.
   
-All three reply through `.tropis/hooks/hook-reply.sh`, the one shape both Claude Code
-and Cursor pass to the agent.
+All three reply through `.tropis/hooks/hook-reply.sh`, the one shape the agent
+receives.
   
   ## A rule that was skipped needs evidence, not a second copy
   
@@ -122,4 +122,4 @@
   however exactly the rule describes that file. When a rule names a file or a folder,
   check that its area covers it. (Incident:
   `.tropis/rules/incidents/learnings.md#a-rule-delivered-only-for-the-workflow-files`)
-<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:9ffe445eb58099a0e3f923341f02ff0dd8e2e47ab4daa33e55f27e86cb0df80b -->
+<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:03afb00af406e76291e8054813c3c53974977a7e74f9056f4cac91bfb985a4e9 -->
  planning (areas: docs/superpowers/plans/**, docs/superpowers/specs/**)
--- v0.16.1/.claude/rules/planning.md
+++ v0.17.0-rc.2/.claude/rules/planning.md
@@ -72,10 +72,10 @@
     the work twice. Where the result can be stated only by producing it — prose whose
     wording is the deliverable, output nobody can predict before it is generated — choose
     one of two shapes while writing the plan, never both. **Describe it for an executor**:
-  state what the result must satisfy as checks, and give the judgment it needs a higher
-  model tier. Or **build it yourself and send it to a fresh reviewer**: an agent with
-  only the repository, run on the model `node .tropis/scripts/dispatch.mjs --tier Large`
-  names, reviews it as a reviewing session reviews a plan's work and writes
+  state what the result must satisfy as checks, and give the judgment it needs a more
+  capable model. Or **build it yourself and send it to a fresh reviewer**: an agent with
+  only the repository, run on the most capable model `node .tropis/scripts/dispatch.mjs
+  --models` lists, reviews it as a reviewing session reviews a plan's work and writes
     the review record, and the plan, or the pull request where there is no plan, says this
     shape was chosen and why. The sign that the choice is due is an expected output you can
     fill in only by making the change. (Incident:
@@ -276,14 +276,13 @@
     executor kept to the table cannot update it. (Incident:
     `.tropis/rules/incidents/planning.md#an-architecture-document-left-stale`)
   - **A rule's source and the files written from it are one edit.** `npm --prefix
-  .tropis run rules` writes `.cursor/rules/<area>.mdc` from a project's own
-  `.claude/rules/<area>.md`; from a shipped text in `.tropis/rules/<area>.md` it writes
-  both `.claude/rules/<area>.md` and the `.mdc`; and a change to
-  `.claude/rule-areas.json` rewrites both files of every shipped rule it touches;
-  `.claude/rule-additions/<name>.md` — plain text, no header, named after the shipped
-  rule — is a source of that rule's `.claude/rules/<name>.md` and
-  `.cursor/rules/<name>.mdc`. The additions follow the shipped text in the one rule
-  each tool loads, and win where they contradict. Never edit the shipped text in
+  .tropis run rules` writes `.claude/rules/<area>.md` from a shipped text in
+  `.tropis/rules/<area>.md`, and nothing from a project's own rule in
+  `.claude/rules/`; a change to `.claude/rule-areas.json` rewrites the generated rule
+  of every shipped rule it touches; `.claude/rule-additions/<name>.md` — plain text, no
+  header, named after the shipped rule — is a source of that rule's
+  `.claude/rules/<name>.md`. The additions follow the shipped text in the one
+  generated rule, and win where they contradict. Never edit the shipped text in
     `.tropis/rules/` or a generated file; write the additions file and run the command.
     `rules-generated.test.js` fails while they are out of date, so a plan changing a source
     must list **everything written from it**. Listing only the source forbids the
@@ -308,11 +307,10 @@
      it, including commands and generators, not only imports. Where the change adds an
      import, search for the tests that fake the module you now depend on.
   3. Check the doc-closeout table for what this kind of change owes.
-4. If the plan edits a rule's source — a project's own rule in `.claude/rules/`, a shipped
-   text in `.tropis/rules/`, an additions file in `.claude/rule-additions/<name>.md`,
-   or `.claude/rule-areas.json` — add the files the rules command writes from it: the
-   `.cursor/rules/*.mdc`, and for a shipped rule or its additions file its
-   `.claude/rules/*.md` too.
+4. If the plan edits a shipped text in `.tropis/rules/`, an additions file in
+   `.claude/rule-additions/<name>.md`, or `.claude/rule-areas.json`, add the
+   `.claude/rules/*.md` the rules command writes from it. A project's own rule in
+   `.claude/rules/` writes nothing.
   5. If the plan changes what someone developing the project is told about working with
      the framework, add the operator guide from the doc-closeout table. A plan does not
      patch the product's README; `/refresh-readme` keeps it current. The one exception: a
@@ -357,18 +355,17 @@
   executor runs it once the work is committed and puts its output in the handover's
   Verification results; the reviewer runs it again.
   
-## Decide two things per plan, independently
+## Decide the merge authority per plan
   
-- **Model tier** — how much judgment does *executing* it need? Choose one of the five
-  tiers against what `.claude/framework/model-tiers.md`, *What the tiers mean*, says
-  each can be trusted with, and write its name in the plan's **Model tier** field:
-  Small, Small–medium, Medium, Medium–large or Large. `/dispatch` refuses any other
-  name, and a plan that names none. Content specified verbatim can run on a small
-  model however much thought went into writing it.
   - **Merge authority** — self-merge when the criteria are mechanically checkable; parent
     review when correctness depends on context this session holds, or when the change is
     hard to reverse.
   
+A plan carries no model. The dispatcher chooses it by the workflow's sentence
+(`.claude/framework/workflow.md`, *Who does what*) and passes it to `/dispatch`.
+Content specified verbatim can run on a smaller model however much thought went into
+writing it.
+
   ## Every plan ends with a handover report
   
   The plan must instruct its executor to append `## Handover report` to the plan file and
@@ -517,7 +514,11 @@
     row named. The check refuses a record quoting `` replay `<path>`: passes ``, and,
     for a plan dated from the day the project took the release that brings the replay, one
     with no replay line for a `changes` file. That day is `replayFrom` in
-  `.tropis/installed.json`; without it, 2026-12-14.
+  `.tropis/installed.json`; without it, 2026-12-14. For a `changes` test another stage
+  runs, listed in that stage's `pipeline/<stage>-tests.txt`, the replay prints
+  `` replay `<path>`: not replayable here — … `` and runs nothing: quote it, and under
+  it write `` run `<path>`: fails — <address or id> ``, naming a run of that stage in
+  which the old test failed on the new code. The check refuses the line without it.
   
   **Why this exists.** Every step of this framework whose output is committed happens
   reliably; every step whose output is not, does not. (Incident:
@@ -528,4 +529,4 @@
   A pull request in merge conflict starts no run on GitHub, so a push to it cancels
   nothing and checks nothing. A plan that has to observe a run, a cancellation or anything
   else, says to rebase before pushing.
-<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:78962ffc704fbab602e133b9acd75eb268caa09867fe77333b549edfbce8e4b5 -->
+<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:65c98667255d1f13b6fd63a7e4425c21d41d2d62544f4866cb99fddf0103c8e7 -->
```

- **Closes:** none
