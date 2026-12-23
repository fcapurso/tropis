### 2026-12-22 — User documentation in several languages (page look)

- **Change:** `plan/user-docs-in-several-languages`, the documentation of an invented
  product in English, Dutch and French, with three versions, built by the branch's script
- **Pre-conditions:** the screenshots the reviewing session attaches (Chromium
  through Playwright, Linux x86_64, deviceScaleFactor 2). Where each link, switch, search
  and picture leads is checked by a script in the browser and by
  `guards/user-docs-languages.test.js`, and is not asked here.
- **Screens:** none

| # | Step | Expected |
|---|---|---|
| 1 | In *1-dutch-switcher*, read the top bar and the sidebar | The open menu lists Nederlands, English and Français, each in its own language; the sidebar and the page are Dutch |
| 2 | In *2-dutch-search* and *4-dutch-older-version*, read the words around the page | They are Dutch, and the line about version 1.1 reads as one sentence with its link |
| 3 | In *3-french-shared-picture*, read the page | The French page shows the English picture, and the words nobody has translated are English, without looking broken |
| 4 | In *5-dutch-release-notes*, read the page | A Dutch title over the English notes |
| 5 | In *6-phone* and *7-phone-menu*, look at the bars and the open menu | The yellow line, the bar and the menu sit under one another with no gap, the languages are easy to find, and the cross that closes the menu shows |

- **Result:** pass
- **Notes:** 2026-12-23, the developer, from the screenshots: "The screenshots look ok". They
  then asked for the words left in English to be translated, with VitePress used without
  any tweak. After the look, Tropis's own translations were added, so step 3's French page
  has French words, and on a phone the line about the older version moved from above the
  bars to above the page's text. The new pictures go with the merge's report.
- **Closes:** `user-docs-in-several-languages` — "Every page has a language switcher that opens the same page in another language, and each language has its own navigation labels, search index and page language attribute, on one site."
