### 2026-12-24 — Release candidate v0.21.0-rc.1 taken by this repository (Setup)

- **Change:** `v0.21.0-rc.1` at `60aabc0`, tried with `scripts/check-version.mjs` from the tag against this repository at the same commit, by `.github/scripts/try-candidate.mjs`, in https://github.com/fcapurso/tropis/actions/runs/51673115306
- **Result:** pass
- **Notes:** the check's report, as printed:

```text
check-version: /tmp/try-candidate-EJlxJq/project holds v0.20.0; taking v0.21.0-rc.1 is safe with these steps.

Steps
  this is a breaking release for a project on v0.20.0: read its section in RELEASES.md, then take it with --accept-breaking
  .claude/commands/flush-upstream.md — removed by the project, not restored

Files the release changes
  Replaced:
    .claude/commands/bootstrap.md
    .claude/commands/release.md
    .claude/commands/update.md
    .claude/framework/DECISIONS.md
    .claude/framework/workflow.md
    .github/workflows/tropis-one-test.yml
    .github/workflows/tropis-pipeline.yml
    .github/workflows/tropis-staging.yml
    .tropis/guards/catalog-entries.test.js
    .tropis/scripts/coverage.js
    .tropis/scripts/criteria-covered.mjs
    .tropis/scripts/criteria-history.mjs
    .tropis/scripts/main-status.mjs
    .tropis/scripts/operator-guide.mjs
    .tropis/scripts/optional-features.mjs
    .tropis/scripts/pipeline.mjs
    .tropis/scripts/release-candidate.mjs
    .tropis/templates/one-test-caller.yml
    .tropis/templates/operator-guide.md
    .tropis/templates/optional-features.yaml
    .tropis/templates/staging-caller.yml
  Added:
    .tropis/guards/end-to-end-reach.test.js
    .tropis/scripts/propose-upstream.mjs
    .tropis/templates/end-to-end-reach.txt

Files you changed
  .claude/commands/flush-upstream.md — removed by the project, not restored

Tests against v0.21.0-rc.1 in a scratch copy
  358 passed, 0 failed

Pipeline stages against v0.21.0-rc.1 in a scratch copy
  unit: passed on v0.20.0 and on v0.21.0-rc.1
```

- **Closes:** none
