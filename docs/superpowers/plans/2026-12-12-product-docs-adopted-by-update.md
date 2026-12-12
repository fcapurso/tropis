# Taking the release that brings user documentation adds it to a project — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** when a project takes the Tropis release that first ships
`.tropis/scripts/user-docs.mjs`, `take-version.mjs` (which `/update` runs) writes the
`docs/user/` skeleton where the project has no such folder, and files backlog items in
the project's own `feature-catalog.yaml`: one to move the user documentation it already
has into `docs/user/`, naming the files it found, and one to retire each other place
that builds or publishes documentation, naming that file. It honours `userDocs.off` in
`.tropis/project.json` and says in its report which parts are off. It does all of this
once, on that release only: a later update files nothing again.

**Backlog item:** `product-docs-are-published-per-release` in `feature-catalog.yaml`,
criteria 1 (a project *updated* with Tropis has the skeleton), 7 and 8 (/update's part).
The first two plans,
`docs/superpowers/plans/2026-12-12-product-docs-build-a-versioned-site.md` (PR 486) and
`docs/superpowers/plans/2026-12-12-product-docs-published-by-the-release.md` (PR 488),
built and publish the site; FW-108 and FW-109 record them. This plan adds FW-110.

**One plan:** what becomes true is one sentence: taking the release that brings user
documentation adds its skeleton and files the project's migration items, once.

**Model tier: Medium.** The behaviour and the checks are specified; the executor writes
the code against `take-version.mjs` and `user-docs.mjs` as they stand.

**Merge authority: parent review** by the specifying session. The executor stops after
Task 5: no pull request, no edit of `feature-catalog.yaml` or
`docs/backlog-board/bands.yaml`, no merge.

**No manual check is owed by this plan:** nothing in it has a screen. The developer's
look check of the site from the first plan is owed before the backlog item ships; the
specifying session moves the item to `shipped` on this plan's branch at merge, once it
has passed.

## What the specifying session verified on 2026-12-12, against `origin/main` at `1150fa9`

(git 2.43, Node v22.23.5, Linux x86_64, in a Claude Code cloud session.)

- `scripts/take-version.mjs` runs from a Tropis clone against a project. `takeVersion()`
  does every refusal before any write, then `apply(input)` writes the files, merges the
  settings, rule areas and ignore files, runs the project's `generate-rules.mjs`, writes
  `.tropis/installed.json` and builds the report as `lines`, with `list(title, items)`
  for each section, then `Needs a decision`, then `Next:`. `apply` keeps an `added`
  array of every shipped path it wrote that the baseline (what the project was given)
  did not list. The constant `tropis` is the clone's root.
- `scripts/user-docs.mjs` exports `PARTS` (`all`, `publishing`, `migration`,
  `closeout`), `SKELETON` (`{ name, path }` for overview `index.md`, getting-started,
  install, guides (a folder), reference, troubleshooting, data-and-security,
  release-notes) and `settingsOf(text)`, which returns `{ off }` or `{ error }`. Its CLI
  runs only when it is the program, so importing it runs nothing.
- `templates/user-docs/` holds the skeleton pages, `guides/index.md` among them.
  `scripts/set-up-project.sh` copies it to `docs/user/` only when that folder is absent.
  It is not installed into `.tropis/`, so only the clone has it at update time.
- `.tropis/scripts/user-docs.mjs` is in `scripts/installed-scripts.txt`: it is a shipped
  path, so for a project on 0.13.0 or earlier it lands in `added` on the take that
  brings it.
- A project's backlog is `feature-catalog.yaml` at its root, a YAML list whose items
  start `- id: ` at column 0 (`templates/catalog.yaml` gives the shape). An `idea` may
  have `acceptanceCriteria: []`. A JSON string is valid YAML for `value`.
- `guards/take-version.test.js` builds a scratch Tropis tagged `v0.2.0` from this
  repository's source folders, sets a project up from it and commits, then tags a later
  release with `w.release(tag, change)` and runs the take with `w.take(tag)`. Each case
  is slow (`SLOW` = 120 s). A project set up from today's source already has
  `.tropis/scripts/user-docs.mjs` and `docs/user/`.
- `commands/update.md` Stage 8 prints what the take left for the developer; Stage 4
  shows the steps before asking.

## Delivers

- `product-docs-are-published-per-release`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-docs-adoption -b plan/product-docs-adopted-by-update origin/main` |

## Traps

- **Run each guard with `bash scripts/check-blueprint.sh --guard <name>`**, which reads
  committed `HEAD`: commit before running it. `take-version` takes several minutes.
- **The trigger is the take's `added` list, not the absence of `docs/user/`.** A project
  that deleted `docs/user/` on purpose, or turned the feature off later, must not get it
  back or be filed items again on its next update. Only a take whose `added` includes
  `.tropis/scripts/user-docs.mjs` does any of this.
- **To make a test project that predates the feature**, remove from the committed
  project `docs/user/`, `.tropis/scripts/user-docs.mjs`, and that path's entry in
  `.tropis/installed.json` (its `files` map), then commit, before taking the later tag.
- **Refuse a broken `userDocs` before any write.** `takeVersion()` refuses everything
  before it writes; a malformed `.tropis/project.json` `userDocs` must be refused there
  too, with `settingsOf`'s message, and change nothing.
- **A colon followed by a space inside an unquoted YAML value breaks it.** Write each
  `value` as a JSON string (`JSON.stringify`), and the `title` without `: `.
- **Name no project.** The scan's word list and the tests must not name any real
  product, customer or adopter; use invented file names.

## Global Constraints

- **Edit the source, never the installed release.** Nothing under `.claude/`,
  `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md` changes.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer, project
  or computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `scripts/user-docs.mjs` | new export `adoptionFindings(root)` |
| `scripts/take-version.mjs` | writes the skeleton and files the items on the take that brings `user-docs.mjs`; refuses a malformed `userDocs` before writing; a `User documentation` report section |
| `guards/user-docs.test.js` | **adapts**: new describe for `adoptionFindings`; no existing expectation moves |
| `guards/take-version.test.js` | **adapts**: new cases for the adoption; no existing expectation moves |
| `commands/update.md` | Stage 4 and Stage 8 show the take's `User documentation` section |
| `templates/README.md` | the operator guide's user-documentation section: what an update adds |
| `framework/DECISIONS.md` | FW-110 |
| `RELEASES.md` | the note under `## [Unreleased]` |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when new `covers` tags land, or with `node .tropis/scripts/build-backlog-board.mjs --file-only` |
| `docs/superpowers/plans/2026-12-12-product-docs-adopted-by-update.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the item moves to `shipped` (the specifying session, at merge) |
| `templates/docs-site/theme/NewerVersion.vue` | added in review: on a phone the newer-version line is shortened so its link stays in view (the developer's look check) |
| `docs/verification-log.md` | added in review: the developer's look check of the site |

## Criteria mapped to tests

| Criterion | Test |
|---|---|
| 1 (a project updated with Tropis has the skeleton) | `guards/take-version.test.js`, the adoption case |
| 7 (/update files the items, naming the files found) | `guards/user-docs.test.js` describe `adoptionFindings`; `guards/take-version.test.js` adoption cases |
| 8 (/update honours the settings and says which parts are off) | `guards/take-version.test.js` cases with `migration`, a section and `all` off, and the malformed case |

## Task 1 — `adoptionFindings`

In `scripts/user-docs.mjs`, export `adoptionFindings(root)`, which reads the project's
tracked files with `git ls-files` (from `root`) and returns `{ docs, paths }`, each a
sorted list of paths relative to `root`:

- **`docs`: user documentation the project already has.** Tracked `.md` and `.mdx`
  files, leaving out: anything under `docs/user/`, `docs/superpowers/`,
  `docs/backlog-board/`, `docs/history/`, `docs/readme/`, `.claude/`, `.cursor/`,
  `.tropis/`, `.github/`, or any `node_modules/`; `docs/verification-log.md` and
  `docs/model-picks.md`; and at the root `README*`, `AGENTS.md`, `CLAUDE.md`,
  `RELEASES.md`, `CHANGELOG*`, `CONTRIBUTING*`, `CODE_OF_CONDUCT*`, `SECURITY*`,
  `LICENSE*`. Of the rest, a file is user documentation when its path, lower-cased,
  matches `/(user|guide|manual|handbook|help|faq|getting[-_ ]?started|tutorial|how[-_]?to|privacy|terms|licen[cs]e|install|troubleshoot|support)/`
  or its first `# ` heading does, case-insensitively.
- **`paths`: other places that build or publish documentation.** Tracked files named
  `mkdocs.yml`, `mkdocs.yaml`, `book.toml`, `antora.yml`, `antora-playbook.yml`,
  `hugo.toml`, `_config.yml`, `.readthedocs.yml`, `.readthedocs.yaml`,
  `docusaurus.config.*`, `conf.py` under a folder named `docs`, and `.vitepress/config.*`
  outside `.tropis/`; and each workflow under `.github/workflows/` whose name does not
  start `tropis-` and whose text matches
  `/actions\/deploy-pages|actions-gh-pages|gh-pages|mkdocs gh-deploy|docusaurus deploy|readthedocs/i`.

Add `describe('adoptionFindings', …)` to `guards/user-docs.test.js`, each case a
throwaway git repository under the system temp folder with invented files, tagged
`// covers unit: product-docs-are-published-per-release#7`:

- Finds `docs/user-guide.md`, `docs/privacy.md`, and `docs/notes.md` whose first heading
  is `# Getting started`; leaves out `docs/architecture.md`, `README.md`,
  `RELEASES.md`, `docs/user/index.md`, `docs/superpowers/plans/x.md`, and an untracked
  `docs/help.md`.
- Finds `mkdocs.yml`, `docs/conf.py` and `.github/workflows/site.yml` that uses
  `actions/deploy-pages`; leaves out `.github/workflows/tropis-docs.yml` and
  `.github/workflows/ci.yml` that mentions none of the words.

Commit: `feat(docs): user-docs finds the user documentation a project already has`.

## Task 2 — the take adds the skeleton and files the items

In `scripts/take-version.mjs`, importing `SKELETON`, `settingsOf` and
`adoptionFindings` from `./user-docs.mjs`:

1. **In `takeVersion()`, before any write**, read the project's
   `.tropis/project.json` (absent is fine) with `settingsOf`; on `{ error }`, refuse
   with that message.
2. **In `apply`, after the ignore files are merged and before `entryFiles`**, when
   `added` includes `.tropis/scripts/user-docs.mjs`, adopt, collecting report lines:
   - With `all` off: write nothing, and say `the user documentation is off ("all" in
     userDocs.off in .tropis/project.json): no docs/user/ and no backlog items.`
   - Otherwise, when `docs/user` does not exist in the project, copy each `SKELETON`
     entry not named in `off` from the clone's `templates/user-docs/` (a folder entry
     with its contents), and say which pages it wrote and which sections were off.
     When `docs/user` exists, leave it and say so.
   - With `migration` off: file nothing, and say so.
   - Otherwise run `adoptionFindings(project)` and append to the project's
     `feature-catalog.yaml`, after a blank line, each item whose id is not already in it
     (a line `- id: <id>`):
     - When `docs` is not empty, `user-docs-move-into-docs-user`, title `Move the
       product's existing user documentation into docs/user`, naming every file in
       `docs` in its `value`: each page for the product's users moves into the section
       of `docs/user/` that carries it, so one build publishes it per version, and any
       such page the list missed moves too.
     - For each path in `paths`, `user-docs-retire-<slug>` (the path lower-cased, each
       run of characters outside `a-z0-9` as one `-`, trimmed), title `Retire <path> as
       a way to deliver user documentation`, whose `value` says that only `docs/user/`
       publishes the product's user documentation, that `<path>` builds or publishes
       documentation another way, and that once its pages are in `docs/user/` it is
       removed, or the item says why it stays.
     Each item: `status: idea`, `value` as a JSON string, `acceptanceCriteria: []`,
     `type: chore`, `layer: product`, `modules: []`, `refs: []`, with a comment above it
     saying it was filed by /update on the day's date (`YYYY-MM-DD`), taking the Tropis
     release that brings versioned user documentation, and that `"migration"` in
     `userDocs.off` stops it. Say which ids were filed, or that nothing was found.
   - Name the parts that are off, when any are, in one line.
3. **Report** the lines under `User documentation:` after `Moved` and before
   `Fill-ins`, with `list`. Add the written pages to nothing else: they are the
   project's files, not shipped ones, and `installed.json` does not list them.
4. **Module comment:** one sentence saying what the take adds on the release that brings
   user documentation.

Add to `guards/take-version.test.js`, each case starting from a project made to predate
the feature as *Traps* says, taking a later tag (`w.release('v0.3.0', () => {})` is
enough, since the scratch Tropis already ships `user-docs.mjs`):

- **The adoption** (`// covers integration: product-docs-are-published-per-release#1,
  product-docs-are-published-per-release#7`): with `docs/user-guide.md` and
  `mkdocs.yml` committed in the project, the take exits 0; `docs/user/` holds every
  skeleton page; `feature-catalog.yaml` parses as YAML and holds
  `user-docs-move-into-docs-user` whose value names `docs/user-guide.md`, and
  `user-docs-retire-mkdocs-yml` whose value names `mkdocs.yml`, each `status: idea`;
  the report has a `User documentation:` section naming both ids. Then commit, tag
  `v0.4.0`, take it: `feature-catalog.yaml` is unchanged and the report has no `User
  documentation:` section.
- **Sections and migration off** (`#8`): with `"userDocs": {"off": ["migration",
  "troubleshooting"]}` in `.tropis/project.json`, `docs/user/` has no
  `troubleshooting.md`, the catalog gains no item, and the report names both parts as
  off.
- **All off** (`#8`): with `"off": ["all"]`, no `docs/user/`, no item, and the report
  says the documentation is off.
- **An existing `docs/user/`** (`#1`): a project that has its own `docs/user/index.md`
  keeps it unchanged and gets no other skeleton page.
- **A malformed `userDocs`** (`#8`): `"userDocs": {"off": ["nonsense"]}` refuses, exit 1
  with `settingsOf`'s message on stderr, and the project's files are as they were
  (compare a snapshot, as the existing refusal cases do).

Commit: `feat(update): taking the release that brings user documentation adds the skeleton and files the migration items`.

## Task 3 — what the developer is told

1. `commands/update.md`:
   - Stage 4, after the steps: when the target is the release that first ships
     `.tropis/scripts/user-docs.mjs` (the project has no `.tropis/scripts/user-docs.mjs`),
     say that the take will add `docs/user/` where the project has none and file backlog
     items to move the existing user documentation and retire other ways of delivering
     it, honouring `userDocs.off` in `.tropis/project.json`.
   - Stage 8, in the printed list: the take's `User documentation:` section, as it
     printed it.
2. `templates/README.md`, in `## The product's user documentation`: a paragraph saying
   that a project that took the release that brings this got the skeleton where it had
   no `docs/user/`, and backlog items, filed once, to move what it had and retire other
   delivery paths; and that `"userDocs": { "off": [...] }` in `.tropis/project.json`
   takes `all`, `publishing`, `migration`, `closeout` or a section's name, listing the
   section names.
3. `framework/DECISIONS.md`: FW-110, *Taking the release that brings user documentation
   adds its skeleton and files migration items once*, with the alternatives: a sweep on
   every update (rejected: the developer asked for one-off items, and a sweep would file
   items again for paths a project chose to keep), and filing nothing and only
   documenting the move (rejected: the developer asked that adoption leave one way to
   deliver the documentation). Say the trigger is the take's added list, and why not
   the absence of `docs/user/`.
4. `RELEASES.md`, under `## [Unreleased]`: a bullet saying that taking this release adds
   `docs/user/` where a project has none and files backlog items to move the project's
   existing user documentation there and retire other ways of delivering it, which
   `"migration"` in `userDocs.off` turns off.

Commit: `docs(update): the update and the operator guide say what taking user documentation adds`.

## Task 4 — the whole check

Run `bash scripts/check-blueprint.sh` (about 8 minutes) on the committed head. It must
end `Self-check passed`. On a failure, read the log it names, fix, commit, and run the
failing guard alone, then the whole check once more. Then run
`node .tropis/scripts/build-backlog-board.mjs --file-only` after
`npm --prefix .tropis ci`; if `docs/backlog-board/BOARD.md` changed, commit it.

## Task 5 — handover report

Append `## Handover report` to this plan file with the six sections
`rules/planning.md` names (Task completion, Verification results with each command and
its output and the tool, version, OS and architecture, Scope with `git diff --stat
origin/main...HEAD` and the worktree path, Judgment calls, What the plan got wrong,
Outstanding), commit it, and run `bash scripts/check-blueprint.sh --guard user-docs` once
more on that commit. Stop there.

## Handover report

Executed in the worktree `/home/user/tropis-docs-adoption`, branch
`plan/product-docs-adopted-by-update`, from `origin/main` at `a6ffb6d`. Tools: git
2.43.0, Node v22.23.5, Linux x86_64, in a Claude Code cloud session.

### Task completion

- **Task 1** — done (`d388124`). `adoptionFindings(root)` in `scripts/user-docs.mjs`,
  and `describe('adoptionFindings')` with the two cases the plan lists in
  `guards/user-docs.test.js`.
- **Task 2** — done (`d5b1626`). `takeVersion()` reads `userDocs` with `settingsOf` and
  refuses before any write; `apply` calls `adoptUserDocs` after the ignore files and
  before `entryFiles` when `added` includes `.tropis/scripts/user-docs.mjs`; the report
  lists its lines under `User documentation:` between `Moved` and `Fill-ins`; module
  comment added. Five cases in a new describe in `guards/take-version.test.js`.
- **Task 3** — done (`3f0f475`). `commands/update.md` Stage 4 and Stage 8,
  `templates/README.md`, FW-110, the `RELEASES.md` bullet.
- **Task 4** — done. The first full self-check failed (below); fixed in `5307093`, then
  passed. The board build changed nothing beyond what the commit hook had already
  regenerated into `docs/backlog-board/BOARD.md`.
- **Task 5** — this report.

### Verification results

- `bash scripts/check-blueprint.sh --guard user-docs` on `d388124`:
  `Tests: 25 passed, 25 total` … `Guard user-docs passed against a clean composed project.`
- `bash scripts/check-blueprint.sh --guard take-version` on `d5b1626` (148 s):
  `Tests: 67 passed, 67 total` (62 before this plan, 5 added) …
  `Guard take-version passed against a clean composed project.`
- `bash scripts/check-blueprint.sh` on `3f0f475`: exit 1, `FAILED clean baseline`; the
  log showed `set-up-project.sh › asks for no edit on adoption outside a block` failing
  on `.tropis/scripts/user-docs.mjs:214: export function adoptionFindings(root) {` —
  the guard's `/on adoption/i` matches "functi**on adoption**Findings".
- After the fix, `bash scripts/check-blueprint.sh --guard set-up-project` on `5307093`:
  `Tests: 29 passed, 29 total`; `--guard user-docs`: passed.
- `bash scripts/check-blueprint.sh` on `5307093` (about 8 minutes): exit 0, ending
  `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- `node .tropis/scripts/build-backlog-board.mjs --file-only` after
  `npm --prefix .tropis ci`: `git status --porcelain` printed nothing.
- `bash scripts/check-blueprint.sh --guard user-docs` on this report's commit: see the
  reply to the dispatching session (run after this commit).

### Scope

`git diff --stat origin/main...HEAD` before this report:

```
 RELEASES.md                 |   1 +
 commands/update.md          |   7 +++
 docs/backlog-board/BOARD.md |   6 +--
 framework/DECISIONS.md      |  34 ++++++++++++
 guards/take-version.test.js | 129 ++++++++++++++++++++++++++++++++++++++++++++
 guards/user-docs.test.js    |  48 ++++++++++++++++-
 scripts/take-version.mjs    | 106 +++++++++++++++++++++++++++++++++++-
 scripts/user-docs.mjs       |  43 +++++++++++++++
 templates/README.md         |   9 +++-
 9 files changed, 376 insertions(+), 7 deletions(-)
```

Every file is in the File Structure table, and this plan file with this report.
`BOARD.md` was regenerated by the commit hook from the new `covers` tags.
`feature-catalog.yaml` and `bands.yaml` are untouched.

### Judgment calls

- **The settings read for `userDocs`** are those the take leaves in place: where the take
  moves `.claude/project.json` into `.tropis/project.json`, the merged object; otherwise
  `.tropis/project.json`. Read after `settingsToMove`, still before any write.
- **`adoptionFindings` is declared `export const adoptionFindings = (root) => { … }`**,
  not `export function`, because the installed-text guard in `set-up-project.test.js`
  refuses any line matching `/on adoption/i` outside a project-owned block. The name and
  behaviour are the plan's.
- **The tests' later releases change a file** (`bumpNext`, and another line in
  `commands/next.md` for `v0.4.0`): `w.release(tag, () => {})` commits nothing, and the
  helper's `git commit` fails on an empty commit.
- **The tests pass `--accept-breaking`**: `v0.3.0` and `v0.4.0` are breaking for a
  project on `v0.2.0`/`v0.3.0` under 0.x rules.
- **The adoption case's timeout is `SLOW * 2`**: it takes twice.
- **Report wording.** Lines read `wrote the docs/user/ skeleton: …`,
  `sections off, not written: …`, `docs/user/ already exists, so it was left as it is.`,
  `filed no backlog items: "migration" is in userDocs.off in .tropis/project.json.`,
  `filed in feature-catalog.yaml: <ids>`, `found no user documentation to move …`, and
  `off (userDocs.off in .tropis/project.json): <names>`. One case the plan did not name:
  every finding's id already in the catalog prints `filed no backlog items:
  feature-catalog.yaml already holds each one.`
- **A missing `feature-catalog.yaml`** is created holding the items, with no leading
  blank line.
- **The `docs` scan** matches the root-only exclusions (`README*`, `LICENSE*` …) only at
  the root, and reads a file's first `# ` heading anywhere in the file (as the plan's
  `docs/notes.md` case needs).
- Source: written against this repository's own `take-version.mjs` and `user-docs.mjs`;
  no outside source.

### What the plan got wrong

- `w.release('v0.3.0', () => {})` "is enough": it fails, since the helper commits and
  git refuses an empty commit.
- The plan did not foresee that the export's name, in a `function` declaration, trips
  `set-up-project`'s forbidden-words check ("functi**on adoption**…").
- The tests need `--accept-breaking` for `v0.3.0`, which the plan did not say.

### Outstanding

- Nothing from the plan. The red check of each new test (re-breaking the trigger) is
  left to the reviewing session, as the plan's merge authority says.

## Review record

Reviewed by the specifying session (Claude Code, Opus 5.5, `claude-opus-5-5`), as the
plan's merge authority says, at `f1af606`. Git 2.43.0, Node v22.23.5, Linux x86_64, in a
Claude Code cloud session.

### Checks re-run

- Scope: `git diff --stat origin/main...HEAD` lists the plan's files and the two rows
  added in review below; no other.
- Red check of the trigger: a throwaway commit running the adoption on every take
  (`const userDocs = true`), then `bash scripts/check-blueprint.sh --guard take-version`:
  `Tests: 1 failed, 66 passed, 67 total` (the adoption case's second take, which must
  file nothing). Dropped with `git reset --hard HEAD~1`.
- The executor's full self-check on `5307093` passed; the review's own changes touch no
  code a guard runs except the theme file, checked by building and looking (below), and
  the backlog files, checked by `npm --prefix .tropis test` before the push.

### Found

- Public exposure: the diff was read for private material. The scan's word list and the
  tests' files are invented; nothing names a person, product or customer.
- The developer's look check (`docs/verification-log.md`, 2026-12-12) found, through
  the reviewing session, that at phone width the newer-version line of plan 1's theme
  was cut off before its link: a defect against criterion 4, understood and mechanical.
  Fixed on this branch in `templates/docs-site/theme/NewerVersion.vue`: below 640px the
  line reads "Version 1.0. Read 1.1, the newest." Rebuilt the demo site with it and
  photographed it at 390 and 1280 pixels wide; both read whole. Recorded as round 2 of
  the log entry. The plan's File Structure gained the two rows for it.
- The handover's diagnosis of the `set-up-project` failure checked out: the guard
  refuses the words "on adoption" in installed text, and `function adoptionFindings`
  contains them.

### Tests changed

- `guards/user-docs.test.js` adapts: read alone, its diff adds the `adoptionFindings`
  describe and one import; no expectation moves.
- `guards/take-version.test.js` adapts: read alone, its diff adds five cases; no
  expectation moves.

### Outstanding disposition

- None from the handover. The backlog item's criteria are met: this plan delivers it,
  and it moves to `shipped` here.

### Learnings routed

- `plan-overlap.mjs --claim` wrote a `Merges after` naming the plan's own backlog item
  for the second plan, whose sibling plan had merged, and then not for this one, which
  delivers the item. Reported to the developer; not filed here, since one occurrence
  under one reading of the tool does not yet say what is wrong.

### Merged because

Every criterion of `product-docs-are-published-per-release` is met across the three
plans, the developer's look check passed, and the one defect it found was mechanical and
fixed on the branch.
