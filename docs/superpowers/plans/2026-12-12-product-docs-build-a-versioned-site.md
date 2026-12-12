# A project's user documentation builds into a versioned site — Implementation Plan

> **Shape: built by its author, reviewed by a fresh agent** (`rules/planning.md`, *Do not
> rehearse the work to write its plan*). What the site looks like and how the picker,
> the newer-version line and the search behave could be stated only by building it, so
> the specifying session built it on this branch and a fresh reviewer, with only the
> repository and the evidence folder named below, reviews it as a reviewing session
> reviews a plan's work and writes the review record.

**Goal:** a project set up with Tropis has a skeleton of its user documentation in
`docs/user/`, opens it on the developer's machine with `npm --prefix .tropis run docs`,
and builds a release's version of it with `node .tropis/scripts/user-docs.mjs build`
into its own folder, with a version picker, a line on older versions linking the newest,
search within the version, and release notes made from the notes file.

**Backlog item:** `product-docs-are-published-per-release` in `feature-catalog.yaml`. No
spec: the backlog item, FW-108 and this plan.

**One plan:** what becomes true is one sentence — a project's user documentation lives
in `docs/user/` and builds into a versioned site with one command. Two further plans
finish the backlog item: the release publishes the build through the project's own
upload step (criteria 3 and 9), and `/update` adds the skeleton and files migration
items in a project that already exists (criterion 7, and criterion 1 for updated
projects). The settings already name `publishing` and `migration`, which those plans
honour; nothing reads them yet.

**Model tier: Large** for the review, as the rule sets for a fresh reviewer.

**Merge authority: parent review** — the fresh reviewer's record, then the specifying
session merges.

**A manual check is owed:** the site has a screen. Filippo opens a built site with two
versions and judges how the picker and the newer-version line look and read, through
`/manual-check`, before the backlog item ships (it ships with the third plan).

## What the specifying session verified on 2026-12-12

(Node v22, npm 10, git 2.43, Chromium through Playwright, Linux x86_64, in a Claude Code
cloud session.)

- Generator comparison, two-page site, fresh install: VitePress 1.6.4 installed in about
  10 s into 103 MB and built in 3.8 s; Astro 7.5.1 with Starlight 0.43.3 installed in
  about 18 s into 204 MB and built in 3.3 s. Filippo chose VitePress on that and on
  plain Markdown moving in unchanged.
- `npm audit` on VitePress 1.6.4's lock: 3 advisories (high on Vite <= 6.4.3, moderate
  on esbuild <= 0.24.2), all on the development server. With `"overrides": { "vite":
  "^6.4.6" }` the lock resolves Vite 6.4.6 and `npm audit` reports 0, and the build and
  the preview both work.
- A project set up from this branch with `scripts/set-up-project.sh`, tagged `v1.0.0`,
  built with `node .tropis/scripts/user-docs.mjs build --out <site>` in 13.9 s,
  generator install included; a second build at `v1.1.0` into the same folder added
  `1.1/`, replaced `latest/` and `versions.json`, and left `1.0/` as it was. Served from
  that folder, Playwright found: on `/1.0/getting-started.html` the line "This is the
  documentation for version 1.0. Version 1.1 is the newest: read the documentation for
  1.1."; picker options `1.1 (latest)` and `1.0`; a word added only in 1.1 found by
  search on 1.1 (1 result) and not on 1.0 (0); `/1.0/release-notes.html` opening
  `/latest/release-notes.html`; `/` opening `/latest/`; choosing 1.1 in the picker
  opening `/1.1/`. The 1.0 release notes page held `First.` and neither the
  `## [Unreleased]` entry nor `Checked on staging`.
- VitePress rendered pages from a source folder outside the generator's own folder only
  once `vue` and `vue/server-renderer` were aliased to the generator's `node_modules`:
  without it, Rollup failed to resolve `vue/server-renderer` from the first page.
- `bash scripts/check-blueprint.sh --guard <name>` passed for `set-up-project` (29),
  `installed-files` (24), `update` (16), `fresh-clone` (3), `framework-integrity` (1)
  and `user-docs` (12) on this branch.

## Delivers

None.

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-user-docs -b plan/product-docs-build-a-versioned-site origin/main` |

## Traps

- **The build needs the repository's tags.** A clone without them lists only the version
  being built in `versions.json`; the publishing plan fetches them.
- **The guards never run VitePress.** It is installed only on first use, so the build and
  the browser check are recorded by hand, in *What the specifying session verified*.

## Global Constraints

- **Edit the source, never the installed release.** Nothing under `.claude/`,
  `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md` changes.
- **The generator is installed only to build or preview.** Nothing adds it to
  `templates/package.json`'s dependencies, so `npm --prefix .tropis ci` and every
  pipeline job stay as they were.
- **No page of the skeleton names a platform**, and nothing names a host.
- **Written against this repository's names.** No named source was copied; the theme
  uses VitePress's documented layout slots `nav-bar-content-after` and `layout-top` and
  its CSS variable `--vp-layout-top-height`.

## File Structure

| File | Change |
|---|---|
| `scripts/user-docs.mjs` | new: `preview` and `build`; settings, published versions, notes, sidebar |
| `scripts/installed-scripts.txt` | ships `user-docs.mjs` |
| `scripts/set-up-project.sh` | installs `.tropis/docs-site/`, writes the skeleton into `docs/user/` unless it exists, ignores the generator's `node_modules` |
| `scripts/installed-files.js` | leaves `.tropis/docs-site/node_modules` out of a release |
| `templates/docs-site/package.json`, `templates/docs-site/package-lock.json` | new: VitePress 1.6.4, Vite overridden to 6.4.6 |
| `templates/docs-site/theme/index.mjs`, `templates/docs-site/theme/versions.mjs`, `templates/docs-site/theme/VersionPicker.vue`, `templates/docs-site/theme/NewerVersion.vue` | new: the theme |
| `templates/user-docs/index.md`, `templates/user-docs/getting-started.md`, `templates/user-docs/install.md`, `templates/user-docs/guides/index.md`, `templates/user-docs/reference.md`, `templates/user-docs/troubleshooting.md`, `templates/user-docs/data-and-security.md`, `templates/user-docs/release-notes.md` | new: the skeleton |
| `templates/package.json` | the `docs` script |
| `templates/README.md` | the operator guide's section on the user documentation |
| `guards/user-docs.test.js` | new |
| `framework/workflow.md` | the doc closeout row for the user documentation, beside the README's |
| `.gitignore` | the line setup writes for the generator's `node_modules`, which `guards/take-version.test.js` requires this repository's own ignore file to carry |
| `framework/DECISIONS.md` | FW-108 |
| `RELEASES.md` | the note under `## [Unreleased]` |
| `docs/superpowers/plans/2026-12-12-product-docs-build-a-versioned-site.md` | this plan; the handover report; the review record |

No existing test changes.

## Criteria mapped to tests

| Criterion | Test |
|---|---|
| 1 (skeleton, setup) | `guards/user-docs.test.js`, describes `the skeleton` and `the sidebar` |
| 4 (picker, newer version, search) | `the published versions`; the browser check above and the manual check |
| 5 (release notes) | `the release notes as published`; the browser check above |
| 6 (one command on the developer's machine) | by hand: `npm --prefix .tropis run docs` |
| 8 (opt-out) | `the settings` |
| 10 (DECISIONS) | FW-108 |
| 2 (closeout row) | `framework/workflow.md`, checked by the fresh-agent check |

## Evidence for the reviewer

In the worktree, `.review-evidence/` (excluded through `info/exclude`, never
committed): `demo/`, the set-up project with tags `v1.0.0` and `v1.1.0`; `site/`, its
two builds; `check.cjs`, the Playwright check; `v10.png`, the 1.0 page it captured.
Re-run: `python3 -m http.server 8766 -d .review-evidence/site` in the background, then
`node .review-evidence/check.cjs`, and `bash scripts/check-blueprint.sh --guard
user-docs`.

## Merge criteria

- `bash scripts/check-blueprint.sh` passes on the branch's head.
- Each test in `guards/user-docs.test.js` fails with the code it checks reverted.
- The diff holds exactly the files above.
- The fresh-agent check of the closeout row is recorded in the commit body that lands
  it.
