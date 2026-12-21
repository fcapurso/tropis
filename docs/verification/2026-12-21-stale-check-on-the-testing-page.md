### 2026-12-21 — Stale check on the testing page (visual)

- **Change:** `plan/checks-by-hand-are-repeated-when-their-screen-changes`, the testing
  page built from the branch's scripts and template in a scratch project composed with
  `scripts/set-up-project.sh`, whose building item's first criterion is closed only by a
  passed check of the `settings` screen, after which three files behind that screen
  changed in a later commit
- **Pre-conditions:** the two screenshots the reviewing session attaches (Chromium
  through Playwright, Linux x86_64, deviceScaleFactor 2), the testing page's *Checks by
  hand* section and its item opened. What each page holds is checked by
  `guards/testing-page.test.js` and `guards/backlog-board.test.js` and is not asked here.
- **Screens:** none

| # | Step | Expected |
|---|---|---|
| 1 | In the *Checks by hand* screenshot, read the line under the heading, then the first row's *Result* cell | The line says a passed check whose screen has changed since is stale and no longer counts; under the green `pass`, a red line reads `stale: src/settings/options.ts, src/settings/page.ts, src/shared/form.ts changed since <hash>`, clearly a warning on that row and not on the row below |
| 2 | In the item screenshot, read the opened item's criteria | Criterion 1 shows the red `gap` chip, with no `by hand` chip, and the item's chips read `1 gap · 2 unit` |

- **Result:** pass
- **Notes:** observed by the developer on 2026-12-21 from the two screenshots; answered "look check OK".
- **Closes:** `checks-by-hand-are-repeated-when-their-screen-changes` — "A check by hand names the screens it looked at, and a screen in the project's coverage file lists the source paths behind it; a passed check reads as stale once one of those files changes after the newest passed check of that screen, and a stale check no longer counts as covering its criterion on the board and the testing page, which shows it as stale with the files that changed."
