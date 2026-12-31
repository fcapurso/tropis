### 2026-12-31 — Release candidate v0.22.0-rc.1 taken by this repository (Setup)

- **Change:** `v0.22.0-rc.1` at `4c35cb2`, tried with `scripts/check-version.mjs` from the tag against this repository at the same commit, by `.github/scripts/try-candidate.mjs`, in https://github.com/fcapurso/tropis/actions/runs/52986443345
- **Result:** pass
- **Notes:** the check's report, as printed:

```text
check-version: /tmp/try-candidate-WQ8sdM/project holds v0.21.0; taking v0.22.0-rc.1 is safe with these steps.

Steps
  this is a breaking release for a project on v0.21.0: read its section in RELEASES.md, then take it with --accept-breaking
  .claude/commands/flush-upstream.md — removed by the project, not restored

Files the release changes
  Replaced:
    .claude/commands/bootstrap.md
    .claude/commands/update.md
    .claude/framework/DECISIONS.md
    .github/workflows/tropis-docs.yml
    .github/workflows/tropis-framework-checks.yml
    .github/workflows/tropis-one-test.yml
    .github/workflows/tropis-pipeline.yml
    .github/workflows/tropis-staging.yml
    .tropis/guards/framework-integrity.test.js
    .tropis/guards/installed-files.test.js
    .tropis/hooks/command-at-position.py
    .tropis/hooks/hook-reply.sh
    .tropis/rules/harness-scripts.md
    .tropis/scripts/auto-merge.mjs
    .tropis/scripts/installed-files.js
    .tropis/scripts/main-status.mjs
    .tropis/scripts/pipeline.mjs
    .tropis/scripts/user-docs.mjs
    .tropis/templates/branch-list.sh
    .tropis/templates/operator-guide.md
    .tropis/templates/optional-features.yaml
    .tropis/templates/workflow-triggers.yaml
  Added:
    .github/workflows/tropis-saved-secrets.yml
    .tropis/guards/stage-secrets.test.js
    .tropis/hooks/git-calls.py
    .tropis/hooks/secrets-at-commit.sh
    .tropis/scripts/clean-job.mjs
    .tropis/scripts/commit-secrets.mjs
    .tropis/scripts/evidence-check.mjs
    .tropis/scripts/find-secrets.mjs
    .tropis/scripts/known-keys.mjs
    .tropis/scripts/log-filter.mjs
    .tropis/scripts/own-tests.mjs
    .tropis/scripts/picture-lists.mjs
    .tropis/scripts/read-archive.mjs
    .tropis/scripts/saved-secrets.mjs
    .tropis/scripts/stage-secrets.mjs
    .tropis/templates/stage-secrets.txt

Files you changed
  .claude/commands/flush-upstream.md — removed by the project, not restored

Tests against v0.22.0-rc.1 in a scratch copy
  368 passed, 0 failed

Pipeline stages against v0.22.0-rc.1 in a scratch copy
  unit: passed on v0.21.0 and on v0.22.0-rc.1

Rules that change what agents are told
  harness-scripts (areas: .tropis/**, scripts/**, guards/**)
--- v0.21.0/.claude/rules/harness-scripts.md
+++ v0.22.0-rc.1/.claude/rules/harness-scripts.md
@@ -32,8 +32,8 @@
   - **A hook speaks through `hook-reply.sh`, and only through it.** Source it and call
     `reply_on_exit`; then print as usual. Plain stdout reaches no agent: Claude Code drops
     it. **Never gate a hook by which tool runs it** — one reply shape is written in one
-  place — **and never reply with a permission key**: a hook that answers `"allow"` has
-  approved the call. The table comes from `.tropis/scripts/probe-hook-channels.sh`;
+  place — **and never answer `"allow"`**: a hook that does has approved the call. A hook
+  whose question only a person can answer calls `reply_ask` with it instead. The table comes from `.tropis/scripts/probe-hook-channels.sh`;
     re-run it when Claude Code changes version, and update the table. (Incident:
     `.tropis/rules/incidents/harness-scripts.md#where-the-hook-reply-table-was-measured`)
   
@@ -43,14 +43,14 @@
     | `hookSpecificOutput.additionalContext` (what `hook-reply.sh` sends) | heard, Read and Bash |
     | `agent_message`, `permission` keys | ignored |
     | stderr, exit 2 | call refused, stderr shown to agent |
+  | `permissionDecision: "ask"` (what `reply_ask` sends; measured on 2.1.358) | the person is asked; with nobody to ask, as in `claude -p`, call refused, reason shown to agent |
     | `if` on a Bash hook | honoured |
   
     **Rules are not a hook's to deliver.** Claude Code loads each rule by its `paths:`
     header by itself (FW-009); a hook printing rules would deliver them twice (FW-008).
   - **A hook that must stop a call exits 2, with its message on stderr.** It is the one
-  reply measured to stop the call and reach the agent (the table above). A permission
-  key does not refuse the call (the table above), and an author reaching for a refusal
-  tries one first.
+  reply that stops the call whoever is there (the table above). A `permission` key does
+  not refuse the call, and `"ask"` lets the person approve it.
   - **A hook change reaches only sessions started after it, and a subagent counts as
     one**, because it loads its own start. So check a hook in a fresh session — for
     Claude Code, `claude -p` — with its version recorded, never in the session that edited
@@ -103,4 +103,4 @@
     the hook's PATH collapses into an empty variable if the call is wrapped in
     `2>/dev/null || echo ""`. Robustness and silence are often the same line; write the
     test that distinguishes them.
-<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:43f61052cf8db25f402f0ba20eb2d3e7f329185b39fc7def183c2190e44700ae -->
+<!-- generated by .tropis/scripts/generate-rules.mjs · sha256:9fa132167995190d9acaced6d41652e9e8bb1e903c430dfdbb1d2f66f5a2bcf2 -->
```

- **Closes:** none
