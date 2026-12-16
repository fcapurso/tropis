### 2026-12-13 — Tropis's own user documentation reads well in the built site (Setup)

- **Change:** `plan/user-docs-move-into-docs-user` at `e14d880`; `docs/user/` built as version 0.15 by the branch's `scripts/user-docs.mjs` (run from a scratch copy in `.tropis/scripts/`), served locally and photographed in Chromium through Playwright (Linux x86_64, cloud session). Screenshots: `docs-preview-1-overview.png` to `docs-preview-5-release-notes.png` in the project's files
- **Pre-conditions:** the build finished with no dead link

| # | Step | Expected |
|---|---|---|
| 1 | Look at the Overview page | It says what Tropis is, who it is for, how it works and where it stands, and the sidebar lists every page |
| 2 | Look at Getting started | Numbered steps from cloning to a first sprint, readable as a newcomer |
| 3 | Look at the developer's guide | Your part, sprint first, then how to follow what is going on |
| 4 | Look at Troubleshooting | Each line a session stops on, in tables, with what to do |
| 5 | Look at Releases | Every released version, newest first, with its by-hand steps |

- **Result:** pass
- **Notes:** observed by the developer from the five screenshots, 2026-12-13: "screenshots look good"
- **Closes:** `user-docs-move-into-docs-user` — "The developer has read the site in preview and recorded a pass in docs/verification-log.md."
