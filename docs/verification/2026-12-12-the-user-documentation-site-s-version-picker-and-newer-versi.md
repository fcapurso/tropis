### 2026-12-12 — The user documentation site's version picker and newer-version line (Setup)

- **Change:** `plan/product-docs-build-a-versioned-site`, merged as PR 486 at `5ece865`; a demo project set up from it, with `docs/user/` built for releases v1.0.0 and v1.1.0 by `user-docs.mjs build` into one folder, served locally and photographed in Chromium through Playwright (Linux x86_64, cloud session)
- **Pre-conditions:** the built folder holds `1.0/`, `1.1/`, `latest/` and `versions.json`

| # | Step | Expected |
|---|---|---|
| 1 | Look at a page of 1.1, the newest | The picker reads "1.1 (latest)"; no newer-version line |
| 2 | Look at the same page of 1.0, on a wide screen | The picker reads "1.0"; a line above the page says a newer version exists and links to it |
| 3 | Look at that 1.0 page at phone width | The same line, with its link in view |

- **Result:** pass
- **Notes:** observed by the developer from the three screenshots, 2026-12-12. Before the developer answered, the reviewing session saw that at phone width the line was cut off before its link (step 3), and said it would fix it; the developer's pass covered steps 1 and 2 and the fix.
- **Closes:** `product-docs-are-published-per-release` — "Every published page has a version picker listing each published version with the latest marked, a page of an older version says a newer one exists and links to it, and search finds pages of the version being read only."

#### Round 2 — 2026-12-12 — the phone line shortened (`templates/docs-site/theme/NewerVersion.vue`)

- **Change:** `plan/product-docs-adopted-by-update` at `586d767`, the same demo rebuilt and photographed the same way
- **Result:** pass — step 3 reads "Version 1.0. Read 1.1, the newest." with the link in view; step 2 reads as before
- **Notes:** observed by the reviewing session; a fix of a defect the developer had been told of, so no new look was asked for
- **Closes:** none beyond round 1
