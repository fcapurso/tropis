### 2026-10-15 — Cursor receives generated rules, single-file and `*` globs included (Setup)

- **Change:** `plan/rule-areas-are-project-data` at `HEAD` of that branch, on the developer's Mac in Cursor
- **Pre-conditions:** scratch project `/private/tmp/claude-501/-Users-dev-src-claude-project-framework/<session>/scratchpad/proj7` exists (set up from this branch, rules generated, each rule's text carrying a `MARKER-…` sentence; shipped markers `MARKER-<NAME>-9x4m`, own rule `MARKER-APP-7k2q`).

| # | Step | Expected |
|---|---|---|
| 1 | Open `proj7` as its own workspace in Cursor (File → Open Folder). Start a new Agent chat and paste the prompt below. | The agent starts. |
| 2 | Before any tool, the agent lists every `MARKER-` string it was given. | None (or only always-applied ones; no area rule). |
| 3 | It reads `feature-catalog.yaml` (single-file glob), then lists markers received and files it opened. | `MARKER-CATALOGS-9x4m` attached. |
| 4 | It reads `src/a.test.js` (glob beginning with `*`). | `MARKER-TESTS-9x4m` attached. |
| 5 | It reads `docs/superpowers/plans/x.md` (comma-separated globs). | `MARKER-PLANNING-9x4m` attached. |
| 6 | It reads `src/app.js` (own rule). | `MARKER-APP-7k2q` attached. |
| 7 | `cursor-check.md` exists in `proj7`, first line `Cursor version: <version>`. | Present, with a per-step report. |

Prompt to paste: "Do these in order. Before using any tool, list every string starting with MARKER- you were given. Then read feature-catalog.yaml, then src/a.test.js, then docs/superpowers/plans/x.md, then src/app.js. After each read, list any MARKER- string you received and which files you opened. Do not search for markers. Write the whole report to cursor-check.md in the project root; its first line must be `Cursor version: <version>`."

- **Result:** pass
- **Notes:** observed by the developer, Cursor 3.24.12, the developer's MacBook Pro. No marker before any read; each of the four reads attached its rule (`catalogs`, `tests`, `planning`, `app`), as the agent reported in `cursor-check.md`:

```
Cursor version: 3.24.12

# Marker delivery report

## Before any tool

MARKER- strings given in the prompt/context: none.

## 1. feature-catalog.yaml

MARKER- strings received:
- MARKER-CATALOGS-9x4m

Files opened / attached:
- feature-catalog.yaml
- .cursor/rules/catalogs.mdc (injected as relevant rule)

## 2. src/a.test.js

MARKER- strings received:
- MARKER-TESTS-9x4m

Files opened / attached:
- src/a.test.js
- .cursor/rules/tests.mdc (injected as relevant rule)

## 3. docs/superpowers/plans/x.md

MARKER- strings received:
- MARKER-PLANNING-9x4m

Files opened / attached:
- docs/superpowers/plans/x.md
- .cursor/rules/planning.mdc (injected as relevant rule)

## 4. src/app.js

MARKER- strings received:
- MARKER-APP-7k2q

Files opened / attached:
- src/app.js
- .cursor/rules/app.mdc (injected as relevant rule)

## Summary of all MARKER- strings observed

1. MARKER-CATALOGS-9x4m
2. MARKER-TESTS-9x4m
3. MARKER-PLANNING-9x4m
4. MARKER-APP-7k2q
```
- **Closes:** `rule-areas-are-project-data` — "Cursor: generated rule on a read, single-file glob and `*` glob included"
