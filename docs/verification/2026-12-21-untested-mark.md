### 2026-12-21 — A criterion untested by choice (board and testing page look)

- **Change:** `plan/item-ships-only-with-every-criterion-covered`, the board and the
  testing page built from the branch's scripts and templates over a scratch project
  whose building item has one criterion covered by a unit test, one with a reason
  under `untested`, and one with neither, beside a shipped item whose one criterion a
  unit test covers (so new work counts 4 criteria, 2 covered)
- **Pre-conditions:** the two screenshots the reviewing session attaches (Chromium
  through Playwright, Linux x86_64), the board with the item opened and the testing page
  with its item opened. What each page holds is checked by
  `guards/backlog-board.test.js` and `guards/testing-page.test.js` and is not asked here.

| # | Step | Expected |
|---|---|---|
| 1 | On the board, read the line at the top right, then the opened item's criteria | The line reads `New work: 2 of 4 criteria covered · 1 untested by choice · 1 gap owed · Legacy: …`; criterion 2 shows a grey `untested` followed by its reason, clearly apart from the red `gap` on criterion 3 |
| 2 | On the testing page, read the figures at the top, then the opened item | A grey figure `1 untested by choice, each says why` stands beside the gaps owed; the item's chips read `1 unit · 2 untested · 3 gap`, and criterion 2 shows `untested` and its reason |

- **Result:** pass
- **Notes:** observed by the developer on 2026-12-21 from the two screenshots; answered "look check OK".
- **Closes:** `item-ships-only-with-every-criterion-covered` — "An item can record, per criterion, why it is not tested, and the catalog check refuses a reason for a criterion the item does not have; such a criterion passes, is not counted as a gap owed, and reads as deliberately untested, with its reason, on the board and the testing page."
