### 2026-12-21 — Testing page (page look)

- **Change:** `plan/testing-page-shows-all-of-testing`, the testing page and the board
  built from the branch's scripts and templates over this repository's backlog and
  history, opened in a browser
- **Pre-conditions:** the built page, which the reviewing session attaches with
  screenshots of it (Chromium through Playwright, Linux x86_64). The cloud session cannot
  download GitHub's artifacts, so the unit stage's table shows the report of a local run
  of the self-check on the branch, under the run the page found for the code on main
  (run 50665295452); everything else is as the page builds it. What the page holds is
  checked by `guards/testing-page.test.js` and is not asked here.

| # | Step | Expected |
|---|---|---|
| 1 | Open the testing page and read the three figures at the top | New work's covered share, gaps owed and legacy criteria read clearly, and it is clear that legacy is not owed |
| 2 | Under *Acceptance criteria*, try the filters, then open an item | *Gaps owed* is on at first; the buttons combine and *All* clears them; an item opens to its criteria, each with its levels or a red `gap`, a legacy one with a grey `legacy` |
| 3 | Read *Covered criteria over time* and *Code coverage* | The line and its first and last day read well; each stage says measured or why not; the table's files run least covered first, with no total |
| 4 | Read *Coverage file*, *Test strategy* and *Checks by hand*, then follow *Backlog board* | Each reads well, or says plainly that it is not set up; the link opens the board, whose top right reads `New work: … · Legacy: …` and links back with *Testing* |

- **Result:** pass
- **Notes:** observed by the developer on the attached page and screenshots, 2026-12-21: "Looks good".
- **Closes:** `testing-page-shows-all-of-testing` — "It shows each acceptance criterion of building and shipped items with the levels that cover it, gaps highlighted, with filters for gaps, building, shipped and legacy, and a trend of covered criteria read from git history."
