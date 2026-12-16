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
