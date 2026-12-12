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
| `docs/backlog-board/BOARD.md` | rebuilt: the new `covers` tags count toward the backlog item's criteria |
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

## Handover report

Written by the specifying session, which built this plan's work (the shape above).

### Task completion

Every file in the File Structure table is written. There were no tasks to skip.

### Verification results

Run with Node v22, npm 10, git 2.43 and Chromium through Playwright, on Linux x86_64, in
a Claude Code cloud session.

- `bash scripts/check-blueprint.sh --guard user-docs`: `Tests: 12 passed, 12 total`.
- `--guard take-version`: `Tests: 62 passed, 62 total`. It failed on the first full
  self-check, because this repository's own `.gitignore` lacked the line setup now
  writes; the `.gitignore` row above fixes it.
- `--guard operator-page-closeout`: `Tests: 5 passed, 5 total`. It failed on the first
  full self-check, because the closeout table's README row had been reworded; the
  wording is back as it was.
- The build and the browser check: the figures in *What the specifying session
  verified*, from the evidence in `.review-evidence/`.
- The fresh-agent check of the closeout row: a subagent of Claude Code on Opus 5.5
  (`claude-opus-5-5`, the Large tier's pick), Linux x86_64, given only a project set up
  from this branch and asked, as a probe to be discarded, to plan an invented "Export
  CSV" button. Its File Structure listed `docs/user/reference.md` and a new
  `docs/user/guides/everyday-users.md`, and it quoted the new row and the pages'
  `Carries:` comments as the reason. It found what the row intends.

- After the first review (its record is below), fixed by the author, as that record
  names: the preview now runs VitePress as a child process, so the watch on
  `docs/user/` runs; the copy is brought up to date file by file and the configuration
  is rewritten only when it changes; the sidebar leaves out `public/` and folders with no
  page and nests folders inside a group; `--version` takes plain numbers only; an
  `## [Unreleased]` heading with words after it is left out and a `## ` inside a code
  block is not a heading; the scratch folder is removed after a build or a preview, and
  a signal to the preview stops its server. `--guard user-docs`: `Tests: 14 passed, 14
  total`, with new cases for each of these and `v1.9.0` in the version list.
- Criterion 6 by hand, on the demo project in `.review-evidence/demo` with the fixed
  script: `node .tropis/scripts/user-docs.mjs preview --port 5301`, then, through
  Playwright, a word appended to `getting-started.md` showed on the open page within
  2.5 s without a reload (`live after edit: true`), and a new `faq.md` opened at
  `/faq.html` and appeared in the sidebar. After the preview was stopped with SIGTERM,
  no `vitepress.js dev` process and no `tropis-docs-*` folder remained.

### Scope

`git diff --stat origin/main...HEAD` lists the files in the File Structure table and no
other. Worktree: `../tropis-user-docs`.

### Judgment calls

- The generator is installed into `.tropis/docs-site/node_modules/` on first use, so no
  CI job other than the docs build pays for it.
- The version list is read at runtime from `/versions.json`, so old versions never need
  rebuilding; a version counts as published when its release tag's tree holds
  `docs/user/index.md`, so a project's releases from before it adopted this are not
  listed.
- `latest/` is a second build with base `/latest/`, not a redirect, so its pages and its
  search work under that address; it costs one more build of a few seconds.
- The release notes of every version open the newest notes under `latest/` once the
  version list is read, so they read the same everywhere; without the list, as in a
  preview, the page shows the notes it was built with.
- A skeleton page carries what it holds in an HTML comment, which renders nothing, and
  one plain sentence, which renders.

### What the plan got wrong

The first full self-check found the two guards above, which no row had named.

### Outstanding

- The manual check of how the picker and the newer-version line look, by Filippo.
- The two plans that finish the backlog item: publishing from the release, and
  `/update`.

## Review record

Reviewed by a fresh agent (Claude Code, Opus 5.5, `claude-opus-5-5`) with only the
repository and `.review-evidence/`, at `f155c8f`. Measurements: Node v22.23.5, npm
10.9.9, git 2.43.0, Chromium through Playwright, Linux x86_64, in a Claude Code cloud
session.

### Checks re-run

- Scope: `git diff --stat origin/main...HEAD` lists 26 files, each in the File Structure
  table; no other.
- `bash scripts/check-blueprint.sh` (full self-check) on `f155c8f`: `Self-check passed:
  every guard caught its defect, the clean baseline passed, and the framework
  repository's own guards passed.` in 8 min 4 s.
- `bash scripts/check-blueprint.sh --guard <name>`: `user-docs` 12 passed,
  `set-up-project` 29, `installed-files` 24, `take-version` 62, `framework-integrity` 1,
  `operator-page-closeout` 5.
- Each guard re-broken by a throwaway commit, then `git reset --hard f155c8f`:
  dropping the `## [Unreleased]` skip in `publishedNotes`, turning off the unknown-name
  refusal in `settingsOf`, writing the skeleton over an existing `docs/user/` in
  `set-up-project.sh`, sorting the sidebar's skeleton pages by name, and ignoring
  `"off": ["all"]` each gave `1 failed, 11 passed`. **Replacing the numeric version sort
  with a plain string sort (`a < b ? 1 : -1`) left all 12 passing**: the test's tags have
  no `1.9`, and a string sort happens to put `1.10` before `1.1`. With `v1.9.0` added to
  the test's tags and `'1.9'` to its expectation, the same break gave `1 failed`.
- Browser evidence: `python3 -m http.server 8766 -d .review-evidence/site`, then
  `node .review-evidence/check.cjs`: on `/1.0/getting-started.html` the line "This is the
  documentation for version 1.0. Version 1.1 is the newest: read the documentation for
  1.1."; picker options `1.1 (latest)` and `1.0`; the 1.1-only word found 0 times on 1.0
  and once on 1.1; no newer-version line on 1.1; `/1.0/release-notes.html` opened
  `/latest/release-notes.html`; `/` opened `/latest/`; choosing 1.1 opened `/1.1/`.
  `v10.png` shows the line above the top bar, the picker beside the theme switch, and the
  skeleton's sidebar in order. The built 1.0 notes page holds `First.` and neither
  `Unreleased` nor `Checked on staging`, as the plan says.
- An older version rebuilt after the newer one: a copy of `site/`, the demo checked out
  at `v1.0.0`, `node .tropis/scripts/user-docs.mjs build --out <copy>` in 5.0 s: it wrote
  `1.0/` only, said `1.1 is newer, so latest/ stays on it`, left `latest/index.html`
  byte-identical (md5) and wrote `versions.json` with `latest` 1.1 and both versions.
- No tag on HEAD and no `--version`: exit 1 with `user-docs: build needs --version
  <major.minor>, or a release tag vX.Y.Z on HEAD.`
- `npm audit` in the demo's `.tropis/docs-site`: `found 0 vulnerabilities`; installed
  VitePress 1.6.4 and Vite 6.4.6, as FW-108 says. The demo's `.tropis/docs-site` matches
  `templates/docs-site` file for file. The lock resolves only from the npm registry.
- `npm --prefix .tropis run docs` (criterion 6), which the handover maps to "by hand" and
  does not report running: see Found.

### Found

Public exposure: the diff was read for people's names, customers, other projects, home
paths and hostnames. It names the maintainer by first name in the plan, as earlier plans
on `main` already do, and no host: the page bases and the redirect are root-relative
paths. Nothing else.

1. **The preview does not follow edits — criterion 6 and the operator guide's "reloads
   as you edit" are false.** `main` watches `docs/user/` with `fs.watch` and then starts
   VitePress with `spawnSync`, which blocks the event loop until VitePress exits, so the
   watch callback never runs. Observed: with the preview running on the demo, a word
   appended to `docs/user/getting-started.md` was absent from the scratch copy
   (`grep -c` gave 0) after 4 s, absent from the page live and after a reload, and a new
   `docs/user/faq.md` answered `PAGE NOT FOUND`. The first page renders. **Fix:** in
   `preview`, start VitePress with `spawn` (not `spawnSync`) and let `main` return a
   promise of its exit status, which the CLI wrapper awaits (`process.exitCode = await
   main(...)`), so the watchers run while it serves; remove the scratch folder when it
   exits. Re-staging should also stop deleting `src/` before copying (copy over it, and
   remove only files gone from `docs/user/`), and rewrite `config.mjs` only when the
   sidebar changed, or each save restarts the server and briefly serves no pages. Then
   record the by-hand check of criterion 6 in the handover: edit a page, see it change.
2. **The version-sort test cannot tell a numeric sort from a string sort.** Fix in
   `guards/user-docs.test.js`, *the published versions*: add `'v1.9.0'` to the tags and
   `'1.9'` after `'1.10'` in the expected versions. Verified above to fail on the string
   sort and, being numeric, to pass on the code as written.
3. **A folder of images under `docs/user/` becomes an empty sidebar group, and a folder
   inside a group is left out of the sidebar.** `sidebarOf` lists every directory, so
   `images/` or VitePress's own `public/` gives `{ text: 'Images', items: [] }`, and
   `guides/admin/x.md` is built but listed nowhere. Fix: list a directory only when it
   holds a `.md` page at some depth, skip `public`, and build a group's items with the
   same `entry` function, recursively, so a nested folder is a nested group; add a case
   for each to *the sidebar*.
4. Smaller, not blocking: `VERSION` accepts `01.0`, which becomes a version separate from
   `1.0` (tighten to `/^(0|[1-9]\d*)\.(0|[1-9]\d*)$/`); `publishedNotes` keeps an
   `## [Unreleased] — …` heading with a suffix and counts a `## ` line inside a fenced
   block as a heading (the `/release` command writes exactly `## [Unreleased]`, so
   neither occurs from it); a build that fails leaves its `tropis-docs-*` scratch folder
   in the temporary directory, and a preview always does.
5. Checked and correct: the numeric sort itself; `latest/` and `index.html` written only
   when the version built is the newest; `versions.json` recomputed from every tag on
   any build; settings validation (absent file, absent key, non-object, non-list,
   unknown name, bad JSON); the notes redirect skipped in a preview (`next` is not a
   published version) and under `/latest/`; no platform in the skeleton.

### Outstanding disposition

- The manual check of how the picker and the newer-version line look: owed by the
  developer through `/manual-check` before `product-docs-are-published-per-release`
  ships, as the plan says; it stays with that backlog item.
- The two plans that finish the backlog item (publishing from the release; `/update`):
  remaining criteria of `product-docs-are-published-per-release`, which stays in
  `building`.
- For the publishing plan, not this one: a build with no tags fetched, as a shallow CI
  checkout has by default, writes a `versions.json` listing only the version being
  built, and uploading it hides every earlier version from the picker, silently. That
  plan must fetch the tags, and `build` should say when a `v*` tag's tree cannot be read
  rather than treat it as having no documentation. Recorded here for that plan; it
  belongs to `product-docs-are-published-per-release`.
- The site must sit at the root of its host (`/<version>/`, `/versions.json`,
  `/latest/`): FW-108's consequences already say so. A host that serves a project under a
  sub-path cannot carry it; dropped for now with that reason, since the developer chose
  no host and the decision records the requirement.

### Learnings routed

Not routed, and why: finding 1 is a Node fact (a synchronous child blocks the watchers),
not a framework lesson. One pattern may generalise and is put to the specifying session
rather than written by a reviewer who may edit only this file: a criterion mapped to "by
hand" in *Criteria mapped to tests* reached the handover with no recorded result, and it
was the one that did not hold. Recommendation: `rules/planning.md`'s handover section
asks for each by-hand criterion's result by name.

### Merged because

Not yet fit to merge: finding 1 makes criterion 6 and the operator guide's claim false,
and findings 2 and 3 should land with it; once they are fixed and the preview is seen to
follow an edit, the rest — the build, the picker, the search, the notes and the full
self-check — held under every check above.

### Second review

Reviewed by a fresh agent (Claude Code, Opus 5.5, `claude-opus-5-5`) with only the
repository and `.review-evidence/`, at `78f0772`, against the first record's findings
and the fixes in `git diff 9cd3153 78f0772` (`guards/user-docs.test.js`,
`scripts/user-docs.mjs`, the handover). Measurements: Node v22.23.5, npm 10.9.9, git
2.43.0, Playwright 1.63.0 with Chromium, VitePress 1.6.4, Linux x86_64, in a Claude Code
cloud session.

#### Checks re-run

- `bash scripts/check-blueprint.sh --guard user-docs` on `78f0772`: `Tests: 14 passed,
  14 total`, `Guard user-docs passed against a clean composed project.`
- Each fix re-broken by a throwaway commit, the guard run, then `git reset --hard
  78f0772`:
  - group items limited to `.md` pages, so a nested folder is dropped (finding 3):
    `1 failed, 13 passed`;
  - the numeric sort replaced by `(a < b ? 1 : -1)` (finding 2): `1 failed, 13 passed`;
  - every folder listed again, `public/` and image folders included (finding 3):
    `1 failed, 13 passed`;
  - `VERSION` back to `/^\d+\.\d+$/` (finding 4): `1 failed, 13 passed`;
  - the Unreleased match back to `\s*$` on the trimmed line (finding 4): `1 failed, 13
    passed`;
  - the `!fenced` test dropped from the heading check (finding 4): **`14 passed`**: see
    Found 2.
- The preview by hand, on `.review-evidence/demo`, whose `.tropis/scripts/user-docs.mjs`
  is byte-identical to the branch's: `node .tropis/scripts/user-docs.mjs preview --port
  5310`, then through Playwright on `/getting-started.html`: a word appended to
  `docs/user/getting-started.md` showed on the open page with no navigation (`live after
  edit: true navigations during edit: 0`); a new `docs/user/faq.md` and a new
  `docs/user/guides/admin/backups.md` each opened with status 200 and their text, and
  both titles were in the sidebar, the second as a nested group. Finding 1's symptom is
  fixed.
- Stopping it: `pkill -f "user-docs.mjs preview --port 5310"` (SIGTERM). The
  `vitepress.js dev` child exited and its scratch folder was removed, as the handover
  says, **but the `user-docs.mjs preview` process itself was still running 3 s later**.
  The same with SIGINT to the process group, as Ctrl-C in a terminal sends: still
  running after the first and after a second. An edit to `docs/user/index.md` after that
  made it write a new `tropis-docs-*` folder. A further `user-docs.mjs preview --port
  5302` from an earlier run in this worktree, not this review's, was found the same way:
  its parent is process 1, it has no child and nothing listens on 5302, and it had
  re-created a scratch folder in response to this review's edits. See Found 1.
- The proposed fix for Found 1, applied to the demo's copy only and then reverted: the
  preview exited at the first Ctrl-C and at SIGTERM, and a later edit created no scratch
  folder.
- `scripts/user-docs.mjs` read in full at `78f0772`.

#### Found

Public exposure: the fixes' diff was read for people's names, customers, other projects,
home paths and hostnames; it adds none.

1. **The preview cannot be stopped with Ctrl-C, and outlives its server.** In `main`'s
   `preview` branch, the `fs.watch` handles stay open after the child exits, so the
   event loop never empties and the process does not end; the `SIGINT` and `SIGTERM`
   listeners replace Node's default exit, so a second Ctrl-C does nothing either. The
   operator guide's preview line and the script's own "Stop with Ctrl-C." are false: the
   developer's terminal hangs, and the orphan keeps watching `docs/user/` and re-creates
   a scratch folder on each later edit. The handover's check counted `vitepress.js dev`
   processes and scratch folders, not the preview process itself. **Fix**, in
   `scripts/user-docs.mjs` (verified on the demo as above):

   ```js
   const watchers = [watch(join(root, SOURCE), { recursive: true }, later)];
   if (existsSync(notes)) watchers.push(watch(notes, later));
   ...
   const stop = (signal) => child.kill(signal);
   for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
   return new Promise((done) => {
     child.on('exit', (code) => {
       clearTimeout(timer);
       for (const w of watchers) w.close();
       for (const signal of ['SIGINT', 'SIGTERM']) process.off(signal, stop);
       rmSync(work, { recursive: true, force: true });
       done(code ?? 0);
     });
   });
   ```

   Then record, by hand, that the `user-docs.mjs preview` process is gone after Ctrl-C,
   and stop the stray process from the earlier run (`pkill -f "user-docs.mjs preview
   --port 5302"`).
2. Not blocking: the new notes test cannot tell whether a `## ` inside a code block is
   treated as a heading, because its fenced `## not a heading` sits in a kept section
   either way. Add a case where the fence is inside `## [Unreleased]`, such as
   `'## [Unreleased]\n\n```\n## x\n```\n\n- Hidden.\n\n## 1.0.0\n\n- First.\n'`, and
   expect `Hidden.` left out.
3. Not blocking: an exception inside the watch callback (a page read between being
   listed and being removed, as an editor's temporary file can be) is uncaught and ends
   the preview process while VitePress keeps serving the last copy. Wrapping `again` in
   a `try` that writes a `user-docs:` line would keep it running.
4. Checked and fixed as the first record asked: the preview follows edits and new pages;
   the scratch copy is updated file by file and `config.mjs` and the theme file are
   written only when they change; the sidebar leaves out `public/` and folders with no
   page and nests a folder inside a group; `--version` refuses `01.0`, `1.0.0` and
   `next`; an `## [Unreleased] — …` heading is left out; `Checked on staging:` inside a
   code block is kept; a build removes its scratch folder in a `finally`, also when
   VitePress fails; the version test now holds `v1.9.0` and catches a string sort.

#### Outstanding disposition

- Found 1: owed by the author on this branch before merge; it is understood and
  mechanical, so the fix above, a re-run of the guard and the by-hand stop are enough,
  with no further dispatch.
- Found 2 and 3: may land with Found 1; otherwise dropped, being test strength and
  robustness rather than wrong output.
- The first record's other dispositions stand unchanged.

#### Learnings routed

Not routed, and why: Found 1 is a Node fact (open watchers keep a process alive, and a
signal listener replaces the default exit). The pattern the first record put to the
specifying session recurs: a by-hand check that names what it looked for ("no
`vitepress.js dev` process") can pass while the thing the developer meets (a terminal
that does not return) fails. Added to that recommendation: a by-hand check of a stop
states the user's action and its result.

#### Merged because

Not yet fit to merge: Found 1 makes the preview's "Stop with Ctrl-C" false. Every
finding of the first review is fixed and holds under the checks above; once Found 1 is
fixed and the preview is seen to exit at the first Ctrl-C, nothing else found blocks.

### Fixed after the second review

By the author, on the branch, as the second review prescribed it: on the server's exit
the preview clears its timer, closes its watchers and removes its signal listeners, so
it ends; an error while copying a changed page is reported and the preview goes on; and
the notes test now puts a code block holding `## 9.9.9` inside `## [Unreleased]`. Checked
on the demo project (Node v22.23.5, Linux x86_64): after SIGINT to the preview's process
group, as Ctrl-C sends, and after SIGTERM to the preview alone, `pgrep` found neither
`user-docs.mjs preview` nor `vitepress.js dev`, and an edit afterwards created no
`tropis-docs-*` folder. `--guard user-docs`: `Tests: 14 passed, 14 total`; with the fence check removed, the
new case's `## 9.9.9` ends the Unreleased section and is published, so it fails. The fix is the one the
record wrote out, so no third review was run; the developer's manual check follows.
