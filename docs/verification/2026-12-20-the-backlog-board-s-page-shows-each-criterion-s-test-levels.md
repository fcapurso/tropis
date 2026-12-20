### 2026-12-20 — The backlog board's page shows each criterion's test levels (page look)

- **Change:** `plan/board-has-no-markdown-file` at `98bfb36`, the page built from the
  branch's scripts and template over this repository's backlog, opened in a browser
- **Pre-conditions:** the built page, which the reviewing session attaches with three
  screenshots of it (Chromium through Playwright, Linux x86_64). Nothing to install. The
  Setup kind's own steps, what setup writes and that a set-up project's checks pass, are
  run by `guards/set-up-project.test.js` and are not asked here.

| # | Step | Expected |
|---|---|---|
| 1 | Open the page and read the figures at the top right | A line reads `217 of 1065 criteria covered · 848 gaps`, between the product and framework counts and the build date, and it is clear what it counts |
| 2 | Under *A — Do now*, open `board-has-no-markdown-file` | Its acceptance criteria are numbered, and each ends with the levels that cover it in green, such as `unit`, or a red `gap`; the marks are easy to tell apart and do not crowd the text |
| 3 | At the bottom, open *Closed*, then click the row `rule-tooling-spike` | The row opens in place to its acceptance criteria with the same marks, and closes again on a second click |

- **Result:** pass
- **Notes:** observed by the developer on 2026-12-20, on the attached page and its three screenshots; in their words, "this is good". Nothing unexpected.
- **Closes:** `board-has-no-markdown-file` — "The page shows, for each acceptance criterion, the test levels that cover it, and marks a criterion of a building or shipped item that nothing covers as a gap."
