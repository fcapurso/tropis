### 2027-01-01 — Release candidate v0.23.0-rc.1 taken by this repository (Setup)

- **Change:** `v0.23.0-rc.1` at `aea13d5`, tried with `scripts/check-version.mjs` from the tag against this repository at the same commit, by `.github/scripts/try-candidate.mjs`, in https://github.com/fcapurso/tropis/actions/runs/53169505360
- **Result:** pass
- **Notes:** the check's report, as printed:

```text
check-version: /tmp/try-candidate-9RyxIA/project holds v0.22.0; taking v0.23.0-rc.1 is safe with these steps.

Steps
  this is a breaking release for a project on v0.22.0: read its section in RELEASES.md, then take it with --accept-breaking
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
    .github/workflows/tropis-saved-secrets.yml
    .github/workflows/tropis-staging.yml
    .tropis/scripts/stage-secrets.mjs
    .tropis/templates/operator-guide.md
    .tropis/templates/optional-features.yaml
  Added:
    .tropis/guards/own-workflow-uploads.test.js
    .tropis/scripts/workflow-uploads.mjs

Files you changed
  .claude/commands/flush-upstream.md — removed by the project, not restored

Tests against v0.23.0-rc.1 in a scratch copy
  373 passed, 0 failed

Pipeline stages against v0.23.0-rc.1 in a scratch copy
  unit: passed on v0.22.0 and on v0.23.0-rc.1
```

- **Closes:** none
