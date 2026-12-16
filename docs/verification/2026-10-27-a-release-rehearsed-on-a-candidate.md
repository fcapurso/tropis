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
