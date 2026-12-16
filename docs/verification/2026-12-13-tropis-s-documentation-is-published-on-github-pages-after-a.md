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
