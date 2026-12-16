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
