# The user documentation reads as finished — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a product's published user documentation reads as finished: its release notes
start at the first release, its sidebar lists Install before Getting started, a project
can add its own stylesheet to it, and a link to it previews with the product's
description and picture.

**Backlog items:** `published-notes-drop-the-maintainer-intro` (bug, three criteria),
`user-docs-list-install-before-getting-started` (improvement, two),
`user-docs-take-a-project-stylesheet` (improvement, three) and
`user-docs-have-a-description-and-link-preview` (feature, six), in `feature-catalog.yaml`.
All four were raised by one adopter's upstream flush; the sprint bundles them. No spec:
the backlog items and this plan.

**One plan:** what becomes true is one sentence — the site `user-docs.mjs` builds reads
as a finished product's documentation. All four change the same script and its guard.

**Model tier: Medium.** Settings, names, messages and tags are decided below; the code
and tests are written against the repository's own.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check of the command changes, writes the review record, moves the four
backlog items to `shipped` and merges. Stop after Task 7: no pull request, no review
record, no edit of `feature-catalog.yaml` or `docs/backlog-board/bands.yaml`, no merge.

**Merges after:** plans-never-wait-for-each-other

**Manual check owed:** none. Everything this plan changes is in the HTML and
configuration the build writes, which the tests and Task 6's real build read; this
repository's own site changes only when a release carrying this is installed.

**What the specifying session verified on 2026-12-17, against `origin/main` at `1962eda`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/user-docs.mjs` (593 lines) builds `docs/user/` with VitePress 1.6.4. `stage()`
  mirrors `docs/user/` into a scratch `work/src/` (every file, not only pages), writes
  `work/.vitepress/config.mjs` from a config object (`title`, `base`, `srcDir`,
  `themeConfig`…, no `description`, no `head`) and
  `work/.vitepress/theme/index.mjs` as one line re-exporting
  `.tropis/docs-site/theme/index.mjs`. VitePress writes its default description,
  "A VitePress site", when the config has none.
- `SKELETON` lists `overview`, `getting-started`, `install`, `guides`, … in that order;
  `sidebarOf` lists the skeleton's pages in that order. The section names are listed
  again, in that order, in `templates/README.md` (line ~241). This repository's own
  `docs/user/index.md` *What to read* table lists Getting started before Install and
  install. No guard asserts the order: the sidebar case in `guards/user-docs.test.js`
  has no `getting-started.md` page. `guards/user-docs-repeats.test.js` `PAGES` is a set,
  not an order.
- `publishedNotes(text)` drops `## [Unreleased]` and the `Checked on …:` lines and adds
  `# Release notes` when the file has no first-level heading. It keeps whatever sits
  between the title and the first release, such as this repository's own `RELEASES.md`
  introduction and its `---` line. Its three cases in `guards/user-docs.test.js` have no
  introduction.
- `.tropis/project.json`'s `userDocs` holds `off` (read by `settingsOf`) and `root`
  (read by `rootOf`, and by `.github/scripts/release.mjs`). Each reader ignores keys it
  does not know, so a new key does not upset the installed 0.15.x scripts.
- `.tropis/docs-site/` is shipped from `templates/docs-site/` and replaced on every
  update (`scripts/set-up-project.sh` line ~149; `scripts/take-version.mjs` installs it
  like any shipped file). `docs/user/` is the project's: setup writes the skeleton only
  where the folder is absent, and a take writes it only on the take that brings
  `user-docs.mjs`, and only where the folder is absent.
- Setup asks its questions in `bootstrap.md` (Steps 3a, 3b) and `commands/bootstrap.md`
  (Stages 3a–3c), which say the same things; the update asks in `commands/update.md`
  Stage 6, items 8–11.
- `guards/framework-integrity.test.js` fails the self-check on a backticked path under
  `docs/`, `scripts/` or `.claude/` in a rule, framework document or command that the
  composed project lacks. A project has no `docs/user/theme.css` or
  `docs/user/public/`.
- `RELEASES.md`'s `## [Unreleased]` reads `_Nothing yet._`. The highest decision in
  `framework/DECISIONS.md` is FW-123; sibling sprint plans may take FW-124 first.

**Decided by the specifying session:**

1. **The release notes start at the first release.** `publishedNotes` keeps, of what
   precedes the first `## ` heading outside a code fence (after `## [Unreleased]` is
   dropped), only the first-level title line; everything else before that heading goes,
   front matter, paragraphs and `---` lines included. With no first-level title, the
   `# Release notes` title is added as today. A file with no `## ` heading left is
   published as today, introduction and all: there is no release to start at.
2. **Install comes before Getting started** in `SKELETON`, and so in the sidebar, in the
   operator guide's list of section names, and in this repository's own
   `docs/user/index.md` *What to read* table. The skeleton pages themselves name no order.
3. **The project's stylesheet is `docs/user/theme.css`.** It is the project's own file,
   beside its pages, so an update that replaces `.tropis/docs-site/` never touches it.
   When it exists, the theme entry `stage()` writes imports the copy under `work/src/`
   (so a preview reloads it) before re-exporting the shipped theme; when it does not,
   the entry is byte-for-byte what it is today. Nothing else reads it: the sidebar lists
   only pages, and VitePress publishes only what a page or the theme imports. Export
   `themeEntry(sharedTheme, stylesheet)` — `stylesheet` an absolute path or `null` — and
   build the line from it.
4. **Three new settings under `userDocs`.**
   - `description`: a non-empty string, one sentence saying what the product does.
   - `image`: a picture for link previews, either an `http://` or `https://` address used
     as it is, or a path under `docs/user/public/`, such as `preview.png` (letters,
     digits, `.`, `_`, `~`, `-` and `/`; no leading `/`; no `.` or `..` segment).
   - `address`: the full address the site's root is published at, such as
     `https://fcapurso.github.io/tropis/`: `http://` or `https://`, a host, and a path
     ending in `/` that equals `userDocs.root` (default `/`).
   Export `previewOf(text)` reading them from the settings text, like `rootOf`: absent
   file or keys give `null`s; JSON that does not parse gives all `null` (`settingsOf`
   refuses it); a wrong value gives `{ error }` with one sentence naming the key and the
   form it takes; an `address` whose path is not the root gives
   `"userDocs.address" in .tropis/project.json ends in <path>, but the site is served under <root> ("userDocs.root"): the two must name the same path.`
   `main` refuses on an error, as for `root`.
5. **Every built page carries the tags.** Export `metaOf({ title, preview, base })`,
   returning `{ description, head }` added to the config: `description` (VitePress then
   writes `<meta name="description">` on every page) when set, and `head` holding, in
   this order, `og:type` = `website`, `og:site_name` = title, `og:title` = title,
   `og:description`, `og:image`, `twitter:card` = `summary_large_image`
   (`summary` when there is no image), `twitter:title`, `twitter:description`,
   `twitter:image` — Open Graph tags as `['meta', { property, content }]`, Twitter tags
   as `['meta', { name, content }]` — leaving out each tag whose value is not set. The
   image's address is the `image` setting itself when it is an address, and otherwise
   `new URL(base + image, address).href`, where `base` is the build's VitePress base
   (`/tropis/0.16/`, `/tropis/latest/`): absolute, under the version's own folder, where
   VitePress copies `docs/user/public/`. Without `address`, a path `image` writes no
   image tag. The preview passes `base` `/` and `address` `null`, so it writes no image
   tag.
6. **The build warns while they are not set.** Export `previewWarning(preview, root)`,
   returning `null` when `description`, `image` and `address` are set and a path
   `image` names a file that exists under `docs/user/public/`, and otherwise one line,
   printed by `build` and `preview` to stderr, not failing:
   `user-docs: warning: <what is missing>, so a link to the documentation previews without <what it lacks>. Set it in .tropis/project.json: "userDocs": { "description": "<one sentence on what the product does>", "image": "<a picture in docs/user/public/, such as preview.png>", "address": "<where the site is published, such as https://docs.example.com/>" }.`
   naming only the keys that are missing, plus, for a path `image` whose file is
   absent, `docs/user/public/<image> does not exist`. `address` is not needed when the
   `image` is itself an address. Under `GITHUB_ACTIONS=true`, `build` also prints it as
   `::warning::<line>` to stdout, so the release run shows it.
7. **Setup and the update ask.** Setup (`bootstrap.md`, a new *Step 3c*;
   `commands/bootstrap.md`, a new *Stage 3d*), unless `.tropis/project.json` turns the
   user documentation `off` with `all`: ask for the product's description in one
   sentence, for a picture to show in link previews (saved in docs/user/public/), and
   for the address the site will be published at; write each answer given into
   `userDocs` in `.tropis/project.json`, keeping every key already there, and leave out
   any the developer cannot give yet, saying the build will warn until it is set. The
   update (`commands/update.md` Stage 6, a new item 12): when the project has
   `docs/user/`, its user documentation is not `off` with `all`, and `userDocs` lacks
   `description` or `image`, ask the same questions for the missing keys, write the
   answers, and on no write nothing. It asks again on later updates while they stay
   unset: the build's warning says the same every release, so asking is no new noise,
   and recording a refusal would need a fourth key. In the commands, write
   `docs/user/public/` and `docs/user/theme.css` in plain text, never in backticks (the
   integrity guard).
8. **Words.** `templates/README.md` (the operator guide): the order of the section names;
   a paragraph after the `userDocs.root` one on `description`, `image`, `address`, the
   tags and the warning; a paragraph on `docs/user/theme.css` (an example of what it is
   for: framing screenshots, dimming them in dark mode with `.dark`); and the setup
   steps' examples. This repository's own `docs/user/guides/maintainer.md`, *Publish your
   product's user documentation*: one sentence each that a project can set a description
   and preview picture and add `docs/user/theme.css`. `docs/user/reference.md`'s file
   table: a row for `docs/user/theme.css`.
9. **One decision record**, the next free FW number, for decisions 3 to 7, amending
   FW-108 (the theme takes no project styles) and FW-119 (settings under `userDocs`).
10. **`RELEASES.md` `## [Unreleased]`:** replace `_Nothing yet._` (or add beside what a
   sibling plan added) with a `### What you can now do` bullet for the description and
   picture and the stylesheet, and a `### Smaller corrections` bullet each for the notes
   and the order; and, under `### By hand`, that the update asks for the description,
   picture and address, which the developer may set later in `.tropis/project.json`.

## Delivers

- published-notes-drop-the-maintainer-intro
- user-docs-list-install-before-getting-started
- user-docs-take-a-project-stylesheet
- user-docs-have-a-description-and-link-preview

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-udp -b plan/user-docs-polish origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/`, `.tropis/`,
  `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Every existing
  test file this plan edits is marked below; keep to the mark.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as the backlog items set them)

`published-notes-drop-the-maintainer-intro`:
1. The published release notes page keeps the notes file's first-level title and starts
   its body at the first release heading, dropping everything between them.
2. A notes file without an introduction publishes as before.
3. A test with an introduction paragraph proves it.

`user-docs-list-install-before-getting-started`:
1. The skeleton's page order puts Install before Getting started, in the sidebar and
   everywhere else the order is read.
2. The test that holds the order changes with it.

`user-docs-take-a-project-stylesheet`:
1. The user documentation theme loads a stylesheet from the project's user documentation
   folder when the file exists, and builds exactly as before when it does not.
2. An update that replaces the shipped theme leaves the project's stylesheet in place.
3. A test covers a build with and without the stylesheet.

`user-docs-have-a-description-and-link-preview`:
1. A project can set a description and a preview image in its framework settings.
2. Every built page carries that description as its meta description, and Open Graph and
   Twitter card tags with the site title, the description and the image.
3. The image address in those tags is absolute, built from the site's published address.
4. Setup and the update that brings this ask the developer for the description and the
   image when user documentation is on.
5. The docs build warns, and says how to set them, while the description or the image is
   not set.
6. Tests cover the tags written with both set, and the warning with neither.

Mapping: notes 1–3 — decision 1, the new notes case. Order 1 — decision 2; order 2 — the
new sidebar case (no existing test held the order, so a new case holds it). Stylesheet 1
and 3 — decision 3, the theme-entry and stage cases and Task 6's build; stylesheet 2 —
the new take-version case. Preview 1 — decision 4; 2 and 3 — decision 5, the meta cases
and Task 6's build; 4 — decision 7; 5 — decision 6; 6 — the meta and warning cases. Tag
each new test with `// covers unit: <id>#<n>`.

## Test levels

There is no `docs/playbooks/test-strategy.md` in this repository yet; the levels are the
board's.

- `unit`: new cases in `guards/user-docs.test.js` (notes, order, theme entry, settings,
  tags, warning) and `guards/take-version.test.js` (the stylesheet survives an update).
- `integration`: Task 6 builds a scratch project with the real generator, once with and
  once without the stylesheet and settings, and reads the HTML; recorded in the handover,
  not a guard, as for the plan that added the build (the guards do not install
  VitePress).
- `end-to-end`, `sanity`: not needed; nothing is deployed by this plan.
- `by hand`: none (above).

## Traps

- **`work/src/` holds every file of `docs/user/`**, `theme.css` included. Import it from
  there, not from `docs/user/`: the preview watches `docs/user/` and re-mirrors, and Vite
  then reloads the copy.
- **The theme entry must be unchanged without a stylesheet** — the criterion says
  "exactly as before". Test it against today's exact text.
- **`previewOf` must not reject what the installed release wrote.** A project file with
  only `off` and `root` reads as all `null`s.
- **Do not backtick `docs/user/theme.css` or `docs/user/public/` in `commands/`,
  `framework/` or `rules/`.** The integrity guard fails the self-check on a path the
  composed project lacks. `templates/README.md` and `docs/user/` pages are not checked
  by it; run `--guard framework-integrity` anyway.
- **`DECISIONS.md` numbers race** with sibling sprint plans; take the next free number at
  the time you write it. The reviewer renumbers at rebase if needed.
- **The release notes case must keep the existing three passing unchanged.**
- **One guard at a time:** `bash scripts/check-blueprint.sh --guard <name>` runs it from
  committed `HEAD`. Commit first.

## File Structure

| File | Change |
|---|---|
| `scripts/user-docs.mjs` | notes start at the first release; `SKELETON` order; `themeEntry`; `previewOf`, `metaOf`, `previewWarning`; `stage` and `main` use them; header comment names the new settings and `docs/user/theme.css` |
| `guards/user-docs.test.js` | **adapts** — new cases for the notes' introduction, the order, the theme entry, the settings, the tags and the warning; no existing expectation moves |
| `guards/take-version.test.js` | **adapts** — one new case: a take that changes the shipped theme leaves `docs/user/theme.css` byte-identical; no existing expectation moves |
| `templates/README.md` | section order; the preview settings; the stylesheet |
| `bootstrap.md` | Step 3c asks for the description, picture and address |
| `commands/bootstrap.md` | Stage 3d, the same |
| `commands/update.md` | Stage 6 item 12 |
| `docs/user/index.md` | *What to read*: Install before Getting started |
| `docs/user/guides/maintainer.md` | two sentences |
| `docs/user/reference.md` | a row for `docs/user/theme.css` |
| `framework/DECISIONS.md` | the next free FW number |
| `RELEASES.md` | `## [Unreleased]` lines |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when `covers` lines land |
| `docs/superpowers/plans/2026-12-17-user-docs-polish.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the moves to `shipped` (the specifying session, at merge) |

Doc closeout, decided by the specifying session: the operator guide, the user pages, the
commands, the decision record and the release note are the closeout. The fresh-agent
check the command changes owe is the specifying session's, at review.

## Tasks

### Task 0 — Setup

Create the worktree (Repositories). In it: `npm --prefix .tropis ci`, then
`git status --porcelain` (expected: nothing). Record `git --version`, `node --version`
and `uname -sm`.

### Task 1 — Notes and order, test first

Add the notes case (a file with a title, an introduction paragraph, a `---` line,
`## [Unreleased]` and two releases publishes as the title then the first release) and a
no-title-with-introduction case; add a sidebar case with every skeleton page present,
asserting the order `overview`, `install`, `getting-started`, `guides`, …. Commit;
`--guard user-docs`: red, paste the `Tests:` line. Change `publishedNotes` and
`SKELETON`. Commit; green, paste.

### Task 2 — The stylesheet, test first

Cases: `themeEntry(shared, null)` equals today's line exactly; `themeEntry(shared, css)`
imports `css` first, then re-exports. Export `stage` (or a function it calls that writes
the theme entry from the source folder) and add a case: a scratch `docs/user/` with and
without `theme.css` gives the two entries. Add the take-version case. Commit, red, write,
commit, green, paste both.

### Task 3 — The settings, tags and warning, test first

Cases for `previewOf` (absent, each valid form, each invalid form and its sentence, the
root mismatch), `metaOf` with all set (the exact `description` and `head` for base
`/tropis/0.16/` and address `https://example.org/tropis/`, image `preview.png` →
`https://example.org/tropis/0.16/preview.png`; and an image given as an address used as
it is), `metaOf` with none set (no description key, `head` with `og:type`,
`og:site_name`, `og:title`, `twitter:card` `summary`, `twitter:title` only), and
`previewWarning` with none set (the whole line) and with all set and the file present
(`null`). Commit, red, write, wire into `stage` and `main`, commit, green, paste.

### Task 4 — Setup and the update

Write `bootstrap.md` Step 3c, `commands/bootstrap.md` Stage 3d and `commands/update.md`
item 12 as decision 7 says. Commit. Run `--guard framework-integrity` and
`--guard commands` if it exists (`ls guards | grep -i command`); paste.

### Task 5 — The words

`templates/README.md`, the three `docs/user/` pages, the decision record and
`RELEASES.md`, as decisions 2, 8, 9 and 10 say. Commit.

### Task 6 — A real build

In a scratch folder outside the repository: make a git repository whose
`.tropis/docs-site/` is a copy of this branch's `templates/docs-site/`, whose
`.tropis/scripts/` holds this branch's `scripts/user-docs.mjs`, and whose `docs/user/`
is `templates/user-docs/` plus `public/preview.png` (any small PNG) and a `theme.css`
holding `.vp-doc img { border: 1px solid red; }`. Its `.tropis/project.json` sets `name`,
`root` `/docs/`, `description`, `image` `preview.png` and `address`
`https://example.org/docs/`. Commit, then `node .tropis/scripts/user-docs.mjs build --out
<out> --version 1.0` (the first run installs VitePress from npm). Paste: the exit status;
the stderr (no warning expected); the `<meta>` lines of `<out>/1.0/index.html` and
`<out>/latest/install.html`; whether a CSS file under `<out>/1.0/assets/` contains
`1px solid red`; the sidebar's first three links. Then remove `theme.css` and the three
settings, commit, build again, and paste the warning and that no CSS holds the rule.
Delete the scratch folder.

### Task 7 — Verification and handover

Run `--guard user-docs`, `--guard take-version`, `--guard user-docs-repeats`,
`--guard framework-integrity` and `--guard private-material`; paste each `Tests:` line.
Do not run the full self-check (it takes about 8 minutes; the pull request's check runs
it). Append `## Handover report` to this plan with *Task completion*, *Verification
results* (the pasted lines), *Scope* (`git diff --stat origin/main...HEAD`, each file in
the table above), *Judgment calls*, *What the plan got wrong* and *Outstanding*. Commit
and push the branch (`git push -u origin plan/user-docs-polish`). Stop.

## Handover report

Executed on 2026-12-17 in `../tropis-udp`, branch `plan/user-docs-polish` from `origin/main`
(`f8e8bb2`), with git 2.43.0, node v22.23.5, Linux x86_64. Named source: none; the code is
written against this repository's own `user-docs.mjs` and VitePress's documented `head`,
`description` and `base` options.

### Task completion

- Task 0: worktree, `npm --prefix .tropis ci`. The install's commit hook regenerated
  `docs/backlog-board/BOARD.md` in the worktree; I discarded that once before the first
  commit, and the board hook then rewrote it again on the first commits (see Scope).
- Task 1: notes and order, test first. Red `Tests: 3 failed, 30 passed, 33 total`; green
  `Tests: 33 passed, 33 total`.
- Task 2: stylesheet, test first. `user-docs` red (the import of `stage` and `themeEntry`
  failed, `Tests: 0 total`); green with 36 passed. The take-version case passed on its first
  run, since taking never touched `docs/user/` beyond the skeleton: it pins the criterion,
  it was never red.
- Task 3: settings, tags, warning, test first. Red (`Tests: 0 total`, import failure);
  green after one fix, `Tests: 44 passed, 44 total`.
- Task 4: `bootstrap.md` Step 3c, `commands/bootstrap.md` Stage 3d, `commands/update.md`
  Stage 6 item 12. No `commands` guard exists; `framework-integrity` and `test-strategy`
  were green at that commit.
- Task 5: operator guide, three `docs/user/` pages, FW-124, `RELEASES.md`.
- Task 6: real build, below.
- Task 7: guards, below.

### Verification results

Real build (Task 6), VitePress 1.6.4 installed from npm, scratch project with root `/docs/`:

- With `theme.css` and the settings: exit 0, no warning on stderr. `1.0/index.html` has
  `<meta name="description" content="Tracks orders for small shops.">`, `og:type`,
  `og:site_name`, `og:title`, `og:description`, `og:image` =
  `https://example.org/docs/1.0/preview.png`, `twitter:card` = `summary_large_image`,
  `twitter:title`, `twitter:description`, `twitter:image` (same address).
  `latest/install.html` has the description and `og:image` =
  `https://example.org/docs/latest/preview.png`. `1.0/assets/style.*.css` contains
  `1px solid red`. The sidebar's first links: `/docs/1.0/`, `/docs/1.0/install.html`,
  `/docs/1.0/getting-started.html`, then `/docs/1.0/guides/`. The release notes page
  does not contain the introduction text.
- Without `theme.css` and the three settings: exit 0; stderr carries the warning
  (`user-docs: warning: userDocs.description is not set, userDocs.image is not set and
  userDocs.address is not set, so a link to the documentation previews without a
  description and a picture. Set it in .tropis/project.json: ...`); with
  `GITHUB_ACTIONS=true` stdout also carries `::warning::user-docs: warning: ...`; no CSS
  holds the rule; the page has VitePress's default description `A VitePress site` and
  `og:type`, `og:site_name`, `og:title`, `twitter:card` = `summary`, `twitter:title` only.
  Scratch folder deleted.

Guards, run from committed `HEAD` after the last commit (before the handover commit; re-run
after it, see Outstanding):

- user-docs: `Tests:       44 passed, 44 total`
- take-version: `Tests:       71 passed, 71 total`
- user-docs-repeats: `Tests:       4 passed, 4 total`
- framework-integrity: `Tests:       1 passed, 1 total` (it failed once on a backticked
  `docs/user/theme.css` in FW-124; fixed to plain text in its own commit)
- private-material: `Tests:       30 passed, 30 total`

### Scope

`git diff --stat origin/main...HEAD` lists: `RELEASES.md`, `bootstrap.md`,
`commands/bootstrap.md`, `commands/update.md`, `docs/backlog-board/BOARD.md` (regenerated
by the commit hook, in the table), `docs/user/guides/maintainer.md`, `docs/user/index.md`,
`docs/user/reference.md`, `framework/DECISIONS.md`, `guards/take-version.test.js`,
`guards/user-docs.test.js`, `scripts/user-docs.mjs`, `templates/README.md` and this plan.
Every file is in the plan's table.

### Judgment calls

- `stage` is exported and takes an optional `preview`, defaulting to all null; the preview
  passes its settings with `address` nulled, as the plan says (no picture tag from a path).
- `previewWarning` words: clauses `userDocs.<key> is not set` and
  `docs/user/public/<image> does not exist`, joined with commas and `and`; what it lacks is
  `a description` and/or `a picture`, de-duplicated. A missing `address` counts only when
  the image is unset or a path.
- Address and image forms: `https?://` plus a host with no `?`/`#`/space; the address's
  path must end in `/` (a bare `https://host` is refused as wrongly formed); the image path
  uses the `root` character set with no `.`/`..` segments, no leading `/`, no trailing `/`.
- `description` is stored trimmed.
- The preview and the build print the warning once, before building, not per stage.
- `FW-124` is the number taken; the reviewer renumbers on a race.
- The `RELEASES.md` section for hand work is headed `### What to do by hand`, the heading
  every earlier release uses, not `### By hand`.

### What the plan got wrong

- `### By hand` is not a heading in `RELEASES.md`; its existing one is `### What to do by
  hand` (used).
- The Task 2 take-version case cannot be red first: nothing in a take touches
  `docs/user/theme.css`, so it passes before and after the script change.
- The plan lists the commit hook's `BOARD.md` regeneration only as "when `covers` lines
  land"; it was rewritten on the first commit that added `covers` tags, which the diff shows
  (140 lines, board ordering and coverage).
- No file outside the plan's table was needed.

### Outstanding

- The fresh-agent check of the command changes (bootstrap Step 3c, Stage 3d, update item
  12) is the specifying session's, as the plan says.
- A real preview (`preview` command with a running dev server) was not exercised, only its
  `stage` call through the unit case and the code path that passes `address: null`.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22.23.5 on Linux x86_64, in a Claude Code
cloud session, on the executor's head `dab0a26`:

- `bash scripts/check-blueprint.sh --guard <name>`: `user-docs` `Tests: 44 passed, 44
  total`; `take-version` `Tests: 71 passed, 71 total`; `user-docs-repeats` `Tests: 4
  passed, 4 total`; `framework-integrity` `Tests: 1 passed, 1 total`;
  `private-material` `Tests: 30 passed, 30 total`.
- Re-broken: a throwaway commit that turned off the introduction cut in
  `publishedNotes` and always passed `null` as the stylesheet gave `user-docs`
  `Tests: 3 failed, 41 passed, 44 total`; the commit was dropped.
- The diff of `scripts/user-docs.mjs` read against decisions 1 to 6; it does what they
  say. Task 6's real build is taken from the handover (VitePress 1.6.4), not re-run:
  its unit cases cover the config and theme entry the build is given.
- After the rebase on `origin/main` (which brought plans-never-wait-for-each-other and
  two other sprint plans), the same five guards were run again before pushing; the full
  self-check is left to the pull request's required check, which runs it on the merged
  commit.

**Fresh-agent check (the update's item 12, with bootstrap's Stage 3d it points to).**
The `claude` CLI (Claude Code 2.1.351) is not signed in inside this container, so the
probe ran as a subagent of this session on Claude Opus 5.5, the Large tier's model,
read-only in the branch's worktree. The prompt said it was a probe to be discarded and
gave an invented project with `docs/user/`, a `description` and a `root` but no `image`
or `address`, and a take whose Added list held one unrelated file. It read
`commands/update.md` item 12 and `bootstrap.md` Step 3c and answered that it would ask
only for the picture and the address (the description being set), write `"image":
"card.png"` and the address into `userDocs` keeping the other keys, write nothing on
"not now", and that `build` would then warn naming `userDocs.image` and
`userDocs.address`, with `::warning::` under GitHub Actions, quoting
`scripts/user-docs.mjs`. The clause reached it and was followed.

### Found

Public exposure: the diff was read for private material; nothing found (the examples
use example.org, example.com and `<owner>` placeholders).

Nothing the handover did not report. The plan named a `### By hand` heading that
`RELEASES.md` does not use; the executor used `### What to do by hand`, which is right.
At the rebase, `RELEASES.md` conflicted with plans-never-wait-for-each-other and
plan-tier-is-chosen-against-the-tiers: both sides' lines were kept under each heading,
and `BOARD.md` was rebuilt. FW-124 was still free.

### Tests changed

- `guards/user-docs.test.js` — **adapts**. Read on its own, its diff adds cases and
  widens the import line; no existing expectation moves.
- `guards/take-version.test.js` — **adapts**. Its diff adds one case; no expectation
  moves.

### Outstanding disposition

- The fresh-agent check: done, above.
- The interactive `preview` server was not run: dropped, since `preview` calls the same
  `stage` the unit case covers, with `address` set to null, and a dev server needs a
  browser nobody watches here.
- Tropis's own `.tropis/project.json` has no description, picture or address; its
  update to the release carrying this asks for them, so nothing is filed.
- Nothing has a screen that changes for anyone before a release, so there is no
  developer check.

### Learnings routed

Nothing generalises beyond the plan: the integrity guard's backticked-path trap the
executor met is already in this repository's Gotchas.

### Merged because

The published notes start at the first release, Install leads Getting started, a
project's `docs/user/theme.css` reaches the built site, and every page carries a
description and absolute link-preview tags or the build says how to set them, each held
by a test that was seen red.
