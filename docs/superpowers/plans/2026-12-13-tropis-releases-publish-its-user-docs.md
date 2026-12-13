# Each Tropis release publishes its user documentation — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a release of Tropis, once tagged, builds its `docs/user/` pages through the
shipped `tropis-docs.yml` and publishes them to the `gh-pages` branch beside every
earlier version, where GitHub Pages serves them at `https://fcapurso.github.io/tropis/`;
for that, the documentation build learns to serve a site from a path below the domain
root, which a GitHub Pages project site is.

**Backlog item:** `tropis-releases-publish-its-user-docs` in `feature-catalog.yaml`
(type chore, five criteria). It builds on FW-108 and FW-109
(`product-docs-are-published-per-release`): read both in `framework/DECISIONS.md`. The
developer chose GitHub Pages from a `gh-pages` branch on 2026-12-13.

**One plan:** what becomes true is one sentence — each Tropis release publishes its user
documentation on GitHub Pages. The site-root setting exists only to serve that: without
it, a GitHub Pages project site shows no working page.

**Model tier: Medium.** Interfaces, file contents and decisions are given; the code and
its tests are written against the repository's own.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped` and merges. Stop after Task 6: no pull
request, no review record, no edit of `feature-catalog.yaml` or
`docs/backlog-board/bands.yaml`, no merge.

**Manual check owed:** criterion 5, by the developer, after the first release that
publishes. It is written to `docs/verification-log.md` as `pending` by the specifying
session at merge (decision 6).

**What the specifying session verified on 2026-12-13, against `origin/main` at `6047fd6`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/user-docs.mjs` builds every page with VitePress `base` set to `/<version>/`
  and `/latest/` (function `main`, the `builds` list), writes `index.html` redirecting
  to `/latest/`, and the shipped theme in `templates/docs-site/theme/` fetches
  `/versions.json` (`versions.mjs`), sends the picker to `` `/${v}/` ``
  (`VersionPicker.vue`), and links and redirects to `/${latest}/` and
  `/latest/release-notes.html` (`NewerVersion.vue`, which also compares
  `site.value.base !== '/latest/'`). Every one of these assumes the site is served at
  the domain root. GitHub Pages serves this repository's site at
  `https://fcapurso.github.io/tropis/`, so each would point outside it.
- `settingsOf(text)` in `scripts/user-docs.mjs` reads `userDocs.off` and ignores any
  other key of `userDocs`, so the installed v0.14.0 script accepts a `root` key and does
  nothing with it. `scripts/take-version.mjs` calls `settingsOf` and reads only `.off`.
  `guards/user-docs.test.js` compares `settingsOf(...)` with `{ off: [...] }` by
  `toEqual` (lines 89, 90, 96), so the root is read by a function of its own and
  `settingsOf` keeps its shape.
- `.github/workflows/tropis-docs.yml` (installed copy of `templates/github/tropis-docs.yml`)
  checks out `inputs.commit` and runs `node .tropis/scripts/user-docs.mjs` from it: the
  **installed** release at the tagged commit, never the source. At a commit tagged
  `v0.15.0`, `.tropis/` still holds v0.14.0 (`.tropis/installed.json`), which has no
  site root and fails to render the release notes page on `RELEASES.md`'s `${{ … }}`
  line (fixed in source by PR 519, `shownAsWritten`).
- `user-docs.mjs publish` runs `pipeline/docs/publish.sh <absolute built folder>` from
  the project root, with the repository's secrets in its environment. The checkout in
  `tropis-docs.yml` keeps its credentials (actions/checkout default), and a job called
  with `uses:` gets the `GITHUB_TOKEN` permissions its caller job grants.
- `actions/checkout` v6 and later keep credentials in a file included from the
  repository's `.git/config` by gitdir; support for worktrees came only in v6.0.1. So
  `publish.sh` pushes from the project root, never from a worktree.
- GitHub's documentation says a push made with `GITHUB_TOKEN` does not start a Pages
  build; `peaceiris/actions-gh-pages`, widely used, says it does once the branch is
  chosen in the repository's Pages settings. Decision 5 covers both.
- `.github/workflows/ci.yml` has one job, `release`; `guards/release.test.js`, describe
  `the release job`, asserts `Object.keys(workflow.jobs)` is `['release']` and that no
  step after setup-node has an `if`.
- `v0.14.0`'s tree holds no `docs/user/index.md`, so the first published version is the
  first release tagged after this merges; `publishedVersions` lists nothing older.

**Decided by the specifying session:**

1. **The site root is a project setting**, `"userDocs": { "root": "/tropis/" }` in
   `.tropis/project.json`, default `/`. It must start and end with `/` and hold only
   letters, digits, `.`, `_`, `~`, `-` and `/`, with no `..` segment; anything else is
   refused by a new `rootOf`, as a bad `off` is by `settingsOf`. Rejected: an input of `tropis-docs.yml`,
   which every caller would have to pass and which `preview` and `build` run by hand
   would not see.
2. **The build passes the root to the theme** as `themeConfig.tropisRoot`; the theme
   reads `theme.value.tropisRoot ?? '/'` and prefixes every site-root path with it.
   VitePress bases become `<root><version>/` and `<root>latest/`; `index.html`
   redirects to `<root>latest/`. `preview` keeps base `/` and root `/`.
3. **`ci.yml` calls the shipped `tropis-docs.yml`** in a `docs` job after `release`, as
   an adopter's promote pipeline does, with `permissions: contents: write` and
   `secrets: inherit`.
4. **The docs job runs only when the installed release at the tagged commit honours the
   configured root.** The `release` job's last step, after the tag is pushed, runs
   `node .github/scripts/release.mjs docs-ready`, which writes `publish=true` or
   `publish=false` to `GITHUB_OUTPUT` and, when false, a line to `GITHUB_STEP_SUMMARY`
   saying why. Ready means: `.tropis/scripts/user-docs.mjs` exists, and either no root
   other than `/` is set, or importing it finds an exported `rootOf` and
   `rootOf(<the project.json text>).root` is that same root. So v0.15.0, tagged
   with v0.14.0 installed, says the documentation was not built and why, rather than
   failing red after its tag or publishing pages whose links all miss; the first
   release tagged with a release carrying this plan installed publishes.
5. **`pipeline/docs/publish.sh` writes the `gh-pages` branch with git alone**: it
   replaces the built version folders, `latest/`, `index.html` and `versions.json`,
   keeps every other path, adds `.nojekyll`, makes one commit whose parent is the
   branch's tip (none when the branch does not exist), and pushes it from the project
   root. It requests no Pages build: the developer turns Pages on for `gh-pages` once,
   after the first publish, which builds it; if later pushes turn out not to start a
   build, that is a finding for the publication check.
6. **The backlog item ships at merge, with criterion 5 written as a `pending` check**
   in `docs/verification-log.md` for the developer to run after the first release that
   publishes. Criterion 5 cannot be observed before a release, and a merged plan's
   item must be `shipped` or `catalog-drift` turns `main` red.

## Delivers

`tropis-releases-publish-its-user-docs`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-pages -b plan/tropis-releases-publish-its-user-docs origin/main` |

## Global Constraints

- **Edit the source**, plus this repository's own `.github/workflows/ci.yml`,
  `.github/scripts/release.mjs`, `pipeline/docs/publish.sh` and the one `root` key in
  `.tropis/project.json`. Touch nothing else under `.claude/`, `.cursor/`, `.tropis/`
  or `.github/`, nor `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Every existing
  test file this plan edits is marked below; keep to the mark.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
  Test commits use `tropis-docs` / `docs@example.com`.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the backlog item sets them)

1. ci.yml's release job, once it has pushed the tag, calls tropis-docs.yml with the
   tagged commit, and the run's summary says the documentation was published.
2. pipeline/docs/publish.sh publishes the built folder to the gh-pages branch,
   replacing that version's folder, latest/, index.html and versions.json and keeping
   every other version's folder; a test runs it against a local bare repository
   holding an earlier version.
3. A pull request or a push to main builds no documentation.
4. README.md links to the published address, and the release notes' by-hand steps tell
   the maintainer to turn GitHub Pages on for the gh-pages branch once.
5. After the first release that carries it, the published address shows that release's
   pages with the version picker listing it, recorded as a pass in
   docs/verification-log.md.

## The change

### `scripts/user-docs.mjs`

- `settingsOf` is unchanged. Add `export function rootOf(text)` returning
  `{ root }` or `{ error }`: `null` text, unparseable JSON (leave that error to
  `settingsOf`: return `{ root: '/' }`), no `userDocs` or no `root` → `{ root: '/' }`.
  Validate per decision 1 with the regex `^\/(?:[A-Za-z0-9._~-]+\/)*$` plus a check
  that no segment is `..` or `.`. Error text: `"userDocs.root" in .tropis/project.json
  must be a path such as "/" or "/docs/": it starts and ends with "/".` `main` calls it
  after `settingsOf` and refuses its error the same way.
- Export `sitePaths(root, version, isLatest)` returning
  `{ builds: [[base, dir], …], redirect }`: `builds` is
  `[[`${root}${version}/`, version]]` plus `[`${root}latest/`, 'latest']` when
  `isLatest`; `redirect` is `${root}latest/`. Use it in `main`'s build branch and for
  `index.html` (both the `url=` and the `href`).
- `stage` takes `root` and writes `themeConfig.tropisRoot: root`. `preview` passes
  `root: '/'`.
- The header comment: one sentence that `userDocs.root` names the path the site is
  served under, such as `/tropis/` for a GitHub Pages project site, default `/`.

### `templates/docs-site/theme/versions.mjs`, `VersionPicker.vue`, `NewerVersion.vue`

- `versions.mjs`: `read(root)` fetches `` `${root}versions.json` ``; `useVersions()`
  also returns `root = theme.value.tropisRoot ?? '/'`. The comment says the list is
  read from `versions.json` at the site's root.
- `VersionPicker.vue`: `` window.location.href = `${root}${event.target.value}/` ``.
- `NewerVersion.vue`: the link is `` `${root}${latest}/` ``; the redirect goes to
  `` `${root}latest/release-notes.html` `` and its guard compares
  `site.value.base !== `${root}latest/``.

### `.github/scripts/release.mjs`

Add `export async function docsReady(dir)`, `dir` the project directory, returning
`{ publish: boolean, why: string }`:

- no `.tropis/scripts/user-docs.mjs` → `{ publish: false, why: 'the installed release has no user-docs.mjs' }`;
- read `.tropis/project.json` (absent → `null`); parse `userDocs.root` yourself
  (missing, or not a string → `'/'`); `'/'` → `{ publish: true, why: '' }`;
- otherwise run the check below; true → publish true, else
  `{ publish: false, why: `the installed release, ${version}, cannot build the site under ${root}` }`,
  `version` from `.tropis/installed.json`'s `version` (or `an older release`).
- the check itself: `import()` the script by file URL; publish is true when it exports
  a function `rootOf` and `rootOf(text).root === <configured root>`.

Add the CLI command `docs-ready` (no arguments, project root = `process.cwd()`): append
`publish=true|false\n` to the file `GITHUB_OUTPUT` names (stdout when unset); when
false, append to `GITHUB_STEP_SUMMARY` (when set) and print:
`The documentation was not built: <why>. The first release tagged with a newer release installed publishes it.`
Exit 0 either way.

### `.github/workflows/ci.yml`

- Header comment: one sentence that after the tag the `docs` job publishes the release's
  documentation to `gh-pages` through `tropis-docs.yml`, when the installed release can.
- `release` job: `outputs: { docs: ${{ steps.docs.outputs.publish }} }`, and a last step
  after the tag push:

  ```yaml
      # Whether the installed release at the tagged commit builds the site under
      # userDocs.root: v0.14.0 cannot, so the release tagged with it publishes nothing.
      - name: Whether this release's documentation can be published
        id: docs
        run: node .github/scripts/release.mjs docs-ready
  ```
- New job:

  ```yaml
    docs:
      needs: release
      if: needs.release.outputs.docs == 'true'
      permissions:
        contents: write
      uses: ./.github/workflows/tropis-docs.yml
      with:
        commit: ${{ inputs.commit }}
      secrets: inherit
  ```

### `pipeline/docs/publish.sh` (new, mode 755)

Project-owned. Its header comment says it is Tropis's own upload for
`user-docs.mjs publish`, what it keeps, and that the remote is `origin` unless
`TROPIS_DOCS_REMOTE` names another (for the test). Behaviour, `set -euo pipefail`:

1. `src="${1:?…}"`, the built folder; refuse when it holds no `versions.json`.
2. `remote=${TROPIS_DOCS_REMOTE:-origin}`; `git fetch -q "$remote" refs/heads/gh-pages`
   — on success `base=$(git rev-parse FETCH_HEAD)`, otherwise `base=` (no branch yet).
3. A detached scratch worktree of the project repository at `$site` (a new temporary
   directory), checked out at `$base`, or at `HEAD` when there is no base, and removed
   (`git worktree remove --force`) by an `EXIT` trap.
   Without a base, empty it: `git -C "$site" rm -rqf --ignore-unmatch .` and delete
   anything left except `.git`.
4. For each top-level entry of `$src` (version folders, `latest`, `index.html`,
   `versions.json`): `rm -rf "$site/<entry>"`, then `cp -R "$src/<entry>" "$site/"`.
   `touch "$site/.nojekyll"`.
5. `git -C "$site" add -A`; `tree=$(git -C "$site" write-tree)`. If `base` is set and
   `tree` equals `git rev-parse "$base^{tree}"`, print `publish.sh: gh-pages already
   holds this documentation.` and exit 0.
6. `commit=$(git commit-tree "$tree" ${base:+-p "$base"} -m "docs: publish <entries,
   comma-separated>")`, with `GIT_AUTHOR_NAME`/`GIT_COMMITTER_NAME`
   `github-actions[bot]` and email `41898282+github-actions[bot]@users.noreply.github.com`
   unless already set in the environment.
7. From the project root: `git push -q "$remote" "$commit:refs/heads/gh-pages"`; print
   `publish.sh: pushed <short commit> to gh-pages: <entries>.`

### `guards/release.test.js` — **changes** the `it` `commits nothing, pushes only the tag, and checks before it tags` in describe `the release job`: stops holding: `Object.keys(workflow.jobs)` equals `['release']`; allowed by: criterion 1

Now `['release', 'docs']`. Add (each with a `// covers unit: tropis-releases-publish-its-user-docs#<n>` line):

- describe `the docs job` (#1, #3): `docs.needs` is `release`, its `if` reads
  `needs.release.outputs.docs == 'true'`, `uses` is `./.github/workflows/tropis-docs.yml`,
  `with.commit` is `${{ inputs.commit }}`, `secrets` is `inherit`,
  `permissions.contents` is `write`; the `release` job's last step has `id: docs` and
  runs `release.mjs docs-ready`, after the tag step; `workflow.on` has only
  `workflow_dispatch`, and `.github/workflows/pipeline.yml` contains no
  `tropis-docs.yml` and no `user-docs.mjs` (#3).
- describe `docsReady` (#1): in scratch project folders — no script → false; script and
  no root → true; root `/tropis/` with a stub `user-docs.mjs` that
  exports only `settingsOf` → false with `why` naming `v0.14.0` from a stub
  `installed.json`; with the source `scripts/user-docs.mjs` copied in → true; and the
  CLI writing `publish=false` to a `GITHUB_OUTPUT` file and the line to a
  `GITHUB_STEP_SUMMARY` file.
- describe `the gh-pages publish script` (#2): a bare `origin.git`; a project clone
  holding `pipeline/docs/publish.sh` copied from this repository; `gh-pages` seeded with
  `0.15/a.html`, `latest/a.html`, `latest/old.html`, `index.html`, `versions.json`;
  a built folder holding `0.16/b.html`, `latest/b.html`, `index.html`,
  `versions.json` (new contents). Run it with `TROPIS_DOCS_REMOTE` unset (the clone's
  `origin` is the bare repository). Then on `origin`'s `gh-pages`: `0.15/a.html`
  kept, `0.16/b.html` added, `latest/old.html` and `latest/a.html` gone,
  `latest/b.html`, `index.html` and `versions.json` the new ones, `.nojekyll` present,
  the commit's parent the seeded tip; the clone's `git worktree list` shows only the
  main worktree. A second case: no `gh-pages` yet → created with no parent, holding
  only the built entries and `.nojekyll`. A third: run twice with the same folder → the
  second prints `already holds` and `gh-pages` does not move. A fourth: a stale file
  inside the rebuilt version folder (`0.16/stale.html` seeded) is gone.

### `guards/user-docs.test.js` — **adapts**: cases added in describe `the settings`; no existing expectation moves

Add (covers `tropis-releases-publish-its-user-docs#1`): `rootOf` returns
`{ root: '/' }` for `null`, for `{}` and without the key, and `'/tropis/'` with it; refuses `'tropis/'`, `'/tropis'`,
`'/a/../b/'`, `'/a b/'` and a number. `sitePaths('/tropis/', '0.16', true)` gives
bases `/tropis/0.16/` and `/tropis/latest/` and redirect `/tropis/latest/`;
`sitePaths('/', '0.16', false)` gives only `/0.16/`. And a theme check: each of the
three theme files contains `tropisRoot` or `root` in every site-root path — assert no
`'/versions.json'`, `` `/${ ``, `'/latest/` or `` `/latest/ `` literal remains in them.

### `.tropis/project.json`

Add `"userDocs": { "root": "/tropis/" }`.

### `templates/README.md`

In the user documentation section, after the `build` paragraph: a short paragraph
saying that a site served under a path, such as a GitHub Pages project site at
`https://<owner>.github.io/<repository>/`, sets `"userDocs": { "root": "/<repository>/" }`
in `.tropis/project.json`, so every link, the version picker and the `index.html`
redirect stay inside it; default `/`.

### `framework/DECISIONS.md`

`## FW-119: The user documentation is served from a path the project sets` (take the
next free number at rebase): context (GitHub Pages project sites serve under
`/<repository>/`; every path assumed the domain root), decision (decisions 1 and 2),
alternatives (a workflow input; relative links, which VitePress's `base` does not
support across version folders), consequences (one key; an installed release before
this one ignores it, so this repository's release job publishes only once a release
carrying it is installed — decision 4). Built by
`tropis-releases-publish-its-user-docs`.

### `README.md`

Replace the *Where to go next* Documentation bullet with
`- **Documentation:** [fcapurso.github.io/tropis](https://fcapurso.github.io/tropis/),
  for each version, from getting started to troubleshooting; its source is
  [docs/user](docs/user/index.md).` Change nothing else.

### `RELEASES.md`

Under `## [Unreleased]`:

- *What to do by hand*, next number: `**Serve your documentation under a path, if your
  host does.** A GitHub Pages project site serves it under /<repository>/: set
  "userDocs": { "root": "/<repository>/" } in .tropis/project.json, or every link of
  the published site points outside it.` (backticks around the paths and JSON).
- *What you can now do*: `- Tropis's own documentation is published at
  https://fcapurso.github.io/tropis/, one folder per version, from the first release
  tagged with this one installed.` Then, as a by-hand step for this repository's
  maintainer, keep it short: `**Tropis maintainers: turn GitHub Pages on once.** After
  the first release whose documentation is published, set the repository's Pages
  source to the gh-pages branch, root folder.`

## Traps

- **Do not test the theme by building VitePress in a guard** — the existing suite
  does not, and it needs a network install. Text checks on the theme files suffice.
- **`publish.sh` must not leave a worktree behind**, even when the push fails: the
  `EXIT` trap removes it. Its `git` calls run from the project root (the script's
  working directory, which `user-docs.mjs publish` sets) except those given `-C "$site"`.
- **`git fetch` of a missing branch exits non-zero**: treat it as "no branch", not as
  failure, and silence its stderr.
- **The self-check runs committed `HEAD` only:** commit before every `--guard` run.
- **`guards/release.test.js` imports from `.github/scripts/release.mjs`**; it runs in
  the export, which holds `.github/` and `pipeline/` but not `.tropis/`: the
  `docsReady` and publish tests build their own scratch folders.
- **`settingsOf` callers:** `scripts/take-version.mjs` reads only `.off`; do not change it.

## File Structure

| File | Change |
|---|---|
| `scripts/user-docs.mjs` | `rootOf`, `sitePaths`, `tropisRoot` |
| `templates/docs-site/theme/versions.mjs` | root-relative `versions.json` |
| `templates/docs-site/theme/VersionPicker.vue` | root-relative picker |
| `templates/docs-site/theme/NewerVersion.vue` | root-relative links and redirect |
| `.github/scripts/release.mjs` | `docsReady`, `docs-ready` |
| `.github/workflows/ci.yml` | the `docs` job and the readiness step |
| `pipeline/docs/publish.sh` | new: the gh-pages upload |
| `.tropis/project.json` | `userDocs.root` |
| `guards/release.test.js` | **changes** — stops holding: `Object.keys(workflow.jobs)` equals `['release']`; allowed by: criterion 1. Plus the docs job, `docsReady` and publish script cases |
| `guards/user-docs.test.js` | **adapts** — cases added in describe `the settings`; no existing expectation moves |
| `templates/README.md` | the `userDocs.root` paragraph |
| `framework/DECISIONS.md` | FW-119 |
| `README.md` | the published address |
| `RELEASES.md` | by-hand steps and one bullet |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when `covers` lines land |
| `docs/superpowers/plans/2026-12-13-tropis-releases-publish-its-user-docs.md` | this plan; the handover report; the review record (the specifying session) |
| `docs/verification-log.md` | the pending publication check (the specifying session, at merge) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

Doc closeout, decided by the specifying session: the decision record, the
operator-guide paragraph, the README link and the release notes are the closeout. No
rule or framework document changes, so no fresh-agent check is owed.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The site root, test first

Add the `guards/user-docs.test.js` cases. Commit. `bash scripts/check-blueprint.sh
--guard user-docs`: red on the new cases; paste the `Tests:` line. Change
`scripts/user-docs.mjs` and the three theme files. Commit. `--guard user-docs`: green;
paste.

### Task 2 — The publish script, test first

Add describe `the gh-pages publish script` to `guards/release.test.js`. Commit.
`--guard release`: red (no script); paste. Write `pipeline/docs/publish.sh`
(`git add --chmod=+x`). Commit. `--guard release`: green; paste.

### Task 3 — The release job, test first

Change the `the release job` case and add describes `the docs job` and `docsReady`.
Commit. `--guard release`: red on those; paste. Change `.github/scripts/release.mjs`
and `.github/workflows/ci.yml`. Commit. `--guard release`: green; paste.

### Task 4 — This repository's setting and the words

`.tropis/project.json`, `templates/README.md`, `framework/DECISIONS.md`, `README.md`,
`RELEASES.md`. Commit. `--guard operator-page-closeout`, `--guard framework-integrity`
and `--guard user-docs`; paste. Then, from the worktree,
`node .github/scripts/release.mjs docs-ready` with `GITHUB_OUTPUT` unset: expected
`publish=false` and the line naming v0.14.0 (the installed release ignores the root);
paste.

### Task 5 — A real build under the root

From a scratch folder outside the repository: copy the worktree's committed tree
(`git archive HEAD | tar -x -C <scratch>`), copy `scripts/user-docs.mjs` to
`<scratch>/.tropis/scripts/` and `templates/docs-site/` to `<scratch>/.tropis/docs-site/`,
copy `.tropis/project.json`, `git init`, commit, tag `v0.15.0`, and run
`node .tropis/scripts/user-docs.mjs build --out <scratch>/out`. Expected: exit 0,
`out/0.15/`, `out/latest/`, `out/index.html` redirecting to `/tropis/latest/`, and
`grep -l '/tropis/0.15/assets' out/0.15/index.html` finds the file. Then run
`TROPIS_DOCS_REMOTE=<a scratch bare repo> bash pipeline/docs/publish.sh <scratch>/out`
from `<scratch>` (copy the script in): expected a `pushed … to gh-pages` line. Paste
both outputs. If the npm install cannot reach the registry, say so and skip.

### Task 6 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` (paste the last line),
   `npm --prefix .tropis test` (paste the `Tests:` line), `git diff --stat
   origin/main...HEAD` (paste; every file in *File Structure*).
2. `node .tropis/scripts/replay-tests.mjs docs/superpowers/plans/2026-12-13-tropis-releases-publish-its-user-docs.md`
   if that script exists (else `node scripts/replay-tests.mjs …`): the old
   `guards/release.test.js` must fail on the jobs list. Paste the summary line.
3. Append `## Handover report` with the six sections the planning rule names (Task
   completion; Verification results, each command, its output, and the tool, version,
   operating system and architecture, never the computer's name; Scope, with the
   worktree path; Judgment calls; What the plan got wrong; Outstanding: the publication
   check after the first release that publishes, the review record and the move to
   `shipped` are the specifying session's). Commit, run the self-check again on that
   commit, and `git push -u origin plan/tropis-releases-publish-its-user-docs`. Do not
   open a pull request.

## Handover report

Executed in a Claude Code cloud session (Opus 5.5), git 2.43.0, node v22.23.5, Linux
x86_64.

### Task completion

- **Task 0** done: `npm --prefix .tropis ci` exit 0; `git status --porcelain` printed nothing.
- **Task 1** done: test commit, red; `rootOf`, `sitePaths`, `tropisRoot` and the three theme
  files; green.
- **Task 2** done: test commit, red; `pipeline/docs/publish.sh` added with mode 100755; green
  after one test fix (below).
- **Task 3** done: test commit, red; `docsReady`, `docs-ready`, the `docs` job and the
  readiness step; green.
- **Task 4** done: `.tropis/project.json`, `templates/README.md`, FW-119, `README.md`,
  `RELEASES.md`.
- **Task 5** done: a real VitePress build under `/tropis/` and a publish to a scratch bare
  repository (the npm registry was reachable).
- **Task 6** done: this report; branch pushed, no pull request.

### Verification results

- Task 1 red, `bash scripts/check-blueprint.sh --guard user-docs` at the test commit:
  `FAIL guards/user-docs.test.js` / `Tests:       0 total` (the suite cannot import
  `rootOf`, so no case runs). Green after the change: `Tests:       29 passed, 29 total`,
  `Guard user-docs passed against a clean composed project.`
- Task 2 red, `--guard release`: `Tests:       4 failed, 2 skipped, 106 passed, 112 total`.
  After the script: `Tests:       1 failed, 2 skipped, 109 passed, 112 total` — the first
  push to an empty `gh-pages` wrote `fatal: expected 'acknowledgments', received 'packfile'`
  / `warning: push negotiation failed; proceeding anyway with push` to stderr with exit 0,
  because this container's global git config sets `push.negotiate=true`. The case now
  reads stderr only when the script fails. Green:
  `Tests:       2 skipped, 110 passed, 112 total`.
- Task 3 red, `--guard release`: `● Test suite failed to run` / `Tests:       0 total`
  (cannot import `docsReady`). Green: `Tests:       2 skipped, 114 passed, 116 total`,
  `Guard release passed against a clean composed project.`
- Task 4: `--guard operator-page-closeout` `Tests:       5 passed, 5 total`;
  `--guard framework-integrity` `Tests:       1 passed, 1 total`; `--guard user-docs`
  `Tests:       29 passed, 29 total`. `node .github/scripts/release.mjs docs-ready` with
  `GITHUB_OUTPUT` unset, exit 0:
  ```
  publish=false
  The documentation was not built: the installed release, v0.14.0, cannot build the site under /tropis/. The first release tagged with a newer release installed publishes it.
  ```
- Task 5, from a scratch folder built as the plan says, tagged `v0.15.0`:
  `node .tropis/scripts/user-docs.mjs build --out <scratch>/out` exit 0,
  `user-docs: built version 0.15 into <scratch>/out: 0.15/ and latest/, and versions.json (0.15).`
  `out/` holds `0.15 index.html latest versions.json`; `index.html` has
  `url=/tropis/latest/` and `href="/tropis/latest/"`; `grep -l '/tropis/0.15/assets'
  out/0.15/index.html` printed the file (and `/tropis/latest/assets` in
  `out/latest/index.html`); the page data carries `"tropisRoot":"/tropis/"`.
  `TROPIS_DOCS_REMOTE=<scratch bare> bash pipeline/docs/publish.sh <scratch>/out` exit 0:
  `publish.sh: pushed 6e4d235 to gh-pages: 0.15, index.html, latest, versions.json.`
  (preceded by the same `push.negotiate` warning); `gh-pages` holds `.nojekyll 0.15
  index.html latest versions.json`; `git worktree list` shows the main worktree only.
- Task 6: `bash scripts/check-blueprint.sh` last line: `Self-check passed: every guard
  caught its defect, the clean baseline passed, and the framework repository's own guards
  passed.` `npm --prefix .tropis test`: `Tests:       298 passed, 298 total`.
  `node scripts/replay-tests.mjs <this plan>` (`.tropis/scripts/replay-tests.mjs` does not
  exist in v0.14.0): `replay `guards/release.test.js`: fails — its main-branch version
  fails on this branch's code (exit 1)`, failing at line 145, the jobs list.

### Scope

Worktree: `/home/user/tropis-pages`, branch `plan/tropis-releases-publish-its-user-docs`.
`git diff --stat origin/main...HEAD` before this report:

```
 .github/scripts/release.mjs                 |  50 +++++-
 .github/workflows/ci.yml                    |  22 ++-
 .tropis/project.json                        |   5 +-
 README.md                                   |   5 +-
 RELEASES.md                                 |  10 ++
 docs/backlog-board/BOARD.md                 |   8 +-
 framework/DECISIONS.md                      |  30 ++++
 guards/release.test.js                      | 240 +++++++++++++++++++++++++++-
 guards/user-docs.test.js                    |  37 ++++-
 pipeline/docs/publish.sh                    |  65 ++++++++
 scripts/user-docs.mjs                       |  59 ++++++-
 templates/README.md                         |   5 +
 templates/docs-site/theme/NewerVersion.vue  |  10 +-
 templates/docs-site/theme/VersionPicker.vue |   6 +-
 templates/docs-site/theme/versions.mjs      |  14 +-
 15 files changed, 529 insertions(+), 37 deletions(-)
```

Every file is in the File Structure table; this report adds the plan file, also listed.

### Judgment calls

- **`stage` takes `siteRoot`, not `root`.** `stage` already has a `root` parameter, the
  project directory, so the site root is `siteRoot` and the config line is
  `tropisRoot: siteRoot`; the user-docs case checks that line.
- **The existing release-job simulation in `guards/release.test.js` gives each step its
  own `GITHUB_OUTPUT` and `GITHUB_STEP_SUMMARY` in its scratch folder.** The new last step,
  `docs-ready`, runs there; without this, a self-check inside a GitHub Actions run would
  append `publish=false` and a "documentation was not built" line to that run's real
  output and summary. It moves no expectation (an adapt outside the marked `it`).
- **Publish script cases:** the plan's fourth case (a stale `0.16/stale.html`) is seeded in
  the first case and checked by its exact file list; one more case covers a folder with
  no `versions.json` refused, and a failing push leaving no worktree (the *Traps* item).
  The test passes `TROPIS_DOCS_REMOTE: ''`, which the script's `${…:-origin}` reads as
  unset, so an inherited value cannot leak in.
- `publish.sh` also copies dotfiles of the built folder, runs `git worktree prune` in its
  trap, and its `EXIT` trap falls back to `rm -rf` if `worktree remove` fails.
- `docsReady` treats a `user-docs.mjs` that cannot be imported as not ready.
- `RELEASES.md`: the maintainers' step sits under *What to do by hand*, unnumbered, after
  step 2, since it is for this repository's maintainer, not adopters.
- Source: written against this repository's own code; no named outside source was used.

### What the plan got wrong

- Tasks 1 and 3 expected "red on the new cases"; both red runs fail the whole suite
  instead (`Tests: 0 total`), because the new cases import a not-yet-existing export at the
  top of the file. Still red for the right reason, but no per-case output exists to paste.
- `stage` "takes `root`" collides with its existing `root` parameter (above).
- Not a plan defect but an environment one: this cloud container's global git config has
  `push.negotiate=true`, which makes a first push to an empty branch print a `fatal:` line
  on stderr while succeeding. Anything asserting empty stderr from a push fails here.

### Outstanding

- Criterion 5: the publication check after the first release that publishes (the first
  release tagged with a release carrying this plan installed), and turning GitHub Pages on
  for `gh-pages` once — the developer's, written as `pending` by the specifying session.
- The review record, the move to `shipped` in `feature-catalog.yaml` and
  `docs/backlog-board/bands.yaml`, and the merge: the specifying session's.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22.23.5 on Linux x86_64, in a Claude Code
cloud session, on the executor's handover commit `53420da`:

- `bash scripts/check-blueprint.sh --guard release`: `Tests: 2 skipped, 114 passed, 116
  total`, `Guard release passed against a clean composed project.`
- `bash scripts/check-blueprint.sh --guard user-docs`: `Tests: 29 passed, 29 total`.
- Re-broken with one throwaway commit that made `publish.sh` empty the branch before
  copying (dropping every earlier version) and made `versions.mjs` fetch `/versions.json`
  again: `--guard release` `Tests: 1 failed, 2 skipped, 113 passed, 116 total`;
  `--guard user-docs` `Tests: 1 failed, 28 passed, 29 total`. Dropped.
- The diffs of `pipeline/docs/publish.sh`, `.github/scripts/release.mjs`,
  `.github/workflows/ci.yml`, `scripts/user-docs.mjs` and the three theme files read
  against *The change*: the push is made from the project root, the worktree is removed
  on every exit, the docs job runs only on `publish=true`, and every site-root path in
  the theme starts with `tropisRoot`.
- After the move to `shipped`: the full self-check and `npm --prefix .tropis test`, run
  before the pull request opened; their results are in the pull request's description,
  and the host's required check runs the self-check again on the same commit.

### Found

Public exposure: the diff was read for private material; nothing found. The published
address names the repository's public owner, as the README already did.

The executor's judgment calls are accepted: the release-job simulation now gives each
step its own scratch `GITHUB_OUTPUT` and `GITHUB_STEP_SUMMARY`, so the new step cannot
write into the summary of the Actions run the self-check runs in, and no expectation
moved; the stale-file case folded into the first publish case; the parameter named
`siteRoot` because `stage` already took the project directory as `root`.

### Outstanding disposition

- Criterion 5, the published site after the first release that publishes, is the
  developer's to observe: written to `docs/verification-log.md` as `pending`, with the
  one-off step of turning GitHub Pages on for `gh-pages`. Per decision 6 the item ships at
  merge with that check pending.

### Learnings routed

- A documentation site served under a path (a GitHub Pages project site) needs its root
  set: routed as FW-119, the operator-guide paragraph and the release notes' by-hand
  step, which reach every project.
- This repository's release jobs run the installed release at the tagged commit, so a
  change to how its own release builds anything takes effect one release later: written
  into FW-119's consequences; nothing further generalises.
- The container's `push.negotiate=true` writing to stderr on a push to an empty bare
  repository is specific to this cloud image: not routed.

### Merged because

Each criterion that can be observed before a release holds and is tested, each new guard
goes red when its behaviour is broken, and the one that needs a release is recorded as a
pending check.

### Tests changed

- `guards/release.test.js` — **changes**: the case `commits nothing, pushes only the tag,
  and checks before it tags` no longer holds `Object.keys(workflow.jobs)` equal to
  `['release']`; it is `['release', 'docs']`, allowed by criterion 1. The replay ran the
  main-branch version on this branch and it failed on that line, as the handover
  reports. The release-job simulation's scratch output files are an adaptation and move
  no expectation.
- `guards/user-docs.test.js` — **adapts**: read on its own, the diff adds cases for
  `rootOf`, `sitePaths` and the theme files, and moves no existing expectation.
