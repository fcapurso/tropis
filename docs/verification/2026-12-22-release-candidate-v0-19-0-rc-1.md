### 2026-12-22 — Release candidate v0.19.0-rc.1 taken by this repository (Setup)

- **Change:** `v0.19.0-rc.1` at `448e3c8`, tried with `scripts/check-version.mjs` from the tag against this repository at the same commit, by `.github/scripts/try-candidate.mjs`, in https://github.com/fcapurso/tropis/actions/runs/51159284823
- **Result:** pass
- **Notes:** the check's report, as printed:

```text
check-version: /tmp/try-candidate-1fRgBb/project holds v0.18.0; taking v0.19.0-rc.1 is safe with these steps.

Steps
  this is a breaking release for a project on v0.18.0: read its section in RELEASES.md, then take it with --accept-breaking
  .claude/commands/flush-upstream.md — removed by the project, not restored
  .claude/commands/release.md: promote-trigger now asks for: the command that starts the project's promote pipeline, with <commit> and <version>. (was: the command that starts the project's promote pipeline, with <commit> and, where the project deploys to staging, <staged>.). Check that your text still answers it.
  .claude/commands/release.md: staging-trigger now asks for: where the project deploys to staging, the command that starts it, with <commit> and <version>. (was: where the project deploys to staging, the command that starts it, with <commit>.). Check that your text still answers it.

Files the release changes
  Replaced:
    .claude/commands/bootstrap.md
    .claude/commands/next.md
    .claude/commands/release.md
    .claude/commands/update.md
    .claude/framework/DECISIONS.md
    .claude/framework/workflow.md
    .github/workflows/tropis-staging.yml
    .tropis/scripts/next.mjs
    .tropis/scripts/pipeline.mjs
    .tropis/scripts/user-docs.mjs
    .tropis/templates/staging-caller.yml
    .tropis/templates/test-strategy.md
  Added:
    .tropis/guards/stored-data-file.test.js
    .tropis/scripts/optional-features.mjs
    .tropis/scripts/release-candidate.mjs
    .tropis/scripts/stored-data.mjs
    .tropis/templates/optional-features.yaml

Files you changed
  .claude/commands/flush-upstream.md — removed by the project, not restored

Settings that no longer fit
  .claude/commands/release.md: promote-trigger now asks for: the command that starts the project's promote pipeline, with <commit> and <version>. (was: the command that starts the project's promote pipeline, with <commit> and, where the project deploys to staging, <staged>.). Check that your text still answers it.
  .claude/commands/release.md: staging-trigger now asks for: where the project deploys to staging, the command that starts it, with <commit> and <version>. (was: where the project deploys to staging, the command that starts it, with <commit>.). Check that your text still answers it.

Tests against v0.19.0-rc.1 in a scratch copy
  338 passed, 0 failed

Pipeline stages against v0.19.0-rc.1 in a scratch copy
  unit: passed on v0.18.0 and on v0.19.0-rc.1
```

- **Closes:** none
