# A project's architecture page is drafted, written from its code where it lists what exists, and kept true by a guard — Implementation Plan

> **For agentic workers:** this plan is built by its author and reviewed by a fresh
> reviewer (*Shape*, below). Nothing in it stops for the developer.

**Goal:** Tropis ships a template for `docs/architecture.md` — hand-written prose for
what lasts, and named generated regions for what exists — a generator skeleton a project
fills for its stack, one command that rewrites every region, an installed guard that
fails when a region is stale, the prose names a path or decision record that does not
exist, or a diagram breaks the shared palette, and an area rule for the files the
regions are written from. Setup drafts the page; the update that brings it offers once
to draft it.

**Backlog item:** `architecture-page-stays-true` in `feature-catalog.yaml` (type
feature, seven criteria). Raised by adopter-053214's upstream flush, whose project built
such a page with a generator, a guard and an area rule. There is no design document; the
decisions below are the design.

**One plan:** what becomes true is one sentence — a project has one architecture page,
drafted at setup, whose lists of what exists are written from the code and checked.

**What the specifying session verified on 2026-12-17, against `origin/main` at
`7f5ca38` (git 2.43.0, node v22, Claude Code in a cloud session, Linux x86_64):**

- `templates/AGENTS.md` already names `docs/architecture.md` in its *Load on demand*
  table ("Module boundaries, seams, data flow. Before any structural change."), and the
  workflow's doc-closeout row "changed module boundaries or data flow" sends a change to
  "the architecture document, diagrams included". Nothing in `templates/`, `commands/`,
  `scripts/` or `bootstrap.md` creates the page or gives it a shape.
- `framework/doc-architecture.md`, *The loop*, already prescribes the mechanism: pure
  source of truth, pure renderer to Markdown, a generator that only does I/O, a guard
  that regenerates and compares byte for byte, deterministic output.
- Installed guards live in `guards/`, are copied by `scripts/set-up-project.sh` to
  `.tropis/guards/`, and read the project at
  `process.env.FRAMEWORK_ROOT ?? resolve(here, '../..')` (`guards/dependency-licences.test.js`
  is the model: a project without the file it checks is not checked). Their shared code
  is a script listed in `scripts/installed-scripts.txt`; a defect fixture under
  `fixtures/defects/` with a `CASES` line in `scripts/check-conformance.sh` shows the
  guard can fail.
- Shipped rules carry no `paths:` header; their area is a key of
  `templates/rule-areas.json`, which `scripts/take-version.mjs` adds to a project's
  `.claude/rule-areas.json` on update ("Rule areas added"). `guards/default-rule-areas.test.js`
  checks the default areas cover the files the shipped rules name.
- `scripts/pipeline.mjs`: the framework stage runs on every run and is what runs
  `npm --prefix .tropis test`; `docs/architecture.md` and `pipeline/` are not framework
  paths, so a change to either runs the code stages too.
- `scripts/user-docs.mjs` builds only `docs/user/` (`const SOURCE = 'docs/user'`), so a
  page at `docs/architecture.md` is not published.
- `commands/bootstrap.md` ends setup's drafting stages with Stage 3c (test strategy) and
  3d (user documentation); `bootstrap.md` has Steps 3a, 3b, 3c. `commands/update.md`
  Stage 6 offers what a project lacks in numbered steps keyed to the take's Added list
  (step 11 is the test strategy page's, the model here); its last step is 13.
- The last decision in `framework/DECISIONS.md` is FW-124.

## Shape

**Built by its author, reviewed by a fresh reviewer** (`rules/planning.md`, *Do not
rehearse the work to write its plan*): most of the deliverable is a page template's
wording, a rule, and command text, whose wording is the result. The reviewer is a
subagent of this session with only the repository and the branch, on the model
`node .tropis/scripts/dispatch.mjs --tier Large` names, signed in to the developer's
plan. It writes the review record.

**Model tier: Large** (for the reviewer; the work is built by its author).

**Merge authority: self-merge after the fresh review.** The author writes nothing in the
review record; it merges once the record says fit to merge.

**Manual check owed:** none by the developer. The criterion on diagrams (light and dark
mode on GitHub, labels as SVG text) is checked by the guard on the template's own
diagram and by rendering the template's diagram with GitHub's Mermaid settings in a
headless browser in both colour schemes, screenshots kept in `.review-evidence/`.

**Fresh-agent check: owed**, since a new shipped rule and two commands change what an
agent is told. The probe, a subagent with only a scratch project set up from the branch
holding a filled page and generator, is told the output is a probe and will be
discarded, and asked to add an invented module to the code. It passes if it reads the
architecture rule, runs the regeneration command, commits the page with the change, and
does not edit between markers.

## Delivers

architecture-page-stays-true

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-architecture-page -b plan/architecture-page-stays-true origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Nothing under `.claude/`,
  `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Do not lower, skip or delete a guard or a test.**
- **Every commit has a body**; the commit adding `rules/architecture.md` states the
  fresh-agent check's outcome with its tool, version, model, operating system and
  architecture.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.

## Decisions

1. **The page is `docs/architecture.md`**, the path the entry template already names.
   It stays in the repository: the user documentation site builds only `docs/user/`, and
   the guard fails on a file under `docs/user/` carrying a generated region, so a page
   copied there by mistake is caught. Rejected: publishing it with the user docs, which
   are public; a contributor document stays where repository access gates it.
2. **One template, `templates/architecture.md`**, installed as
   `.tropis/templates/architecture.md`. Hand-written sections, in order: *Layers* (with a
   diagram), *Main flows* (with a diagram), *Who it calls the platform as*, *From a commit
   to a running site*, *Decisions* (pointers into the decision record). Then *What exists*,
   one generated region per kind, in this order and with these names: `modules`,
   `permissions`, `storage`, `interfaces`, `outside-apis`, `libraries`, `source-units`,
   `workflows`. A region is the lines between `<!-- generated: <name> begin -->` and
   `<!-- generated: <name> end -->`, each marker on its own line. A project deletes a
   region it has no use for, together with its renderer.
3. **The generator skeleton is `templates/architecture-generator.mjs`**, installed as
   `.tropis/templates/architecture-generator.mjs`, and copied by setup to the project's
   own `pipeline/architecture.mjs`, where Tropis puts every script a project fills for
   its stack. It exports `sources` (the globs the regions are written from), `read(root)`
   (the only part that touches files; returns plain data) and `render(facts)` (pure:
   returns `{ <region name>: <Markdown> }`). Its shipped renderers render a sorted
   table from the facts, so a filled skeleton is deterministic by default.
4. **One shipped script, `scripts/architecture.mjs`**, installed at
   `.tropis/scripts/`. Pure exports: `parseRegions`, `replaceRegions`, `regionFindings`,
   `proseFindings`, `diagramFindings`, `areaFindings`, `PALETTE`. Its command,
   `npm --prefix .tropis run architecture` (`node ./scripts/architecture.mjs write`),
   imports `pipeline/architecture.mjs`, reads, renders, and rewrites every region of
   `docs/architecture.md` in place, leaving the prose alone; `check` prints the findings
   and exits 1 on any. It refuses, naming it, a region with no renderer, a renderer with
   no region, a marker without its pair, and a region name used twice.
5. **The guard is `guards/architecture-page.test.js`, installed.** A project without
   `docs/architecture.md`, or whose page carries no generated region, is not checked,
   except for the `docs/user/` check (decision 1). Otherwise it fails on: a region that
   differs from a fresh render; a backticked path in the prose (outside regions and code
   blocks, not a glob or placeholder) that does not exist; a decision id in the prose
   whose prefix the project's decision records use (`DECISIONS.md`,
   `.claude/framework/DECISIONS.md`, headings `## <PREFIX>-<n>`) but whose number none
   holds; a diagram that breaks decision 6; and an `architecture` area in
   `.claude/rule-areas.json` that leaves out the page, the generator or any glob in
   `sources`. Uninstalled `guards/architecture-check.test.js` tests each function case
   by case on invented pages.
6. **Diagrams share one palette.** `PALETTE` holds six layer colours, each a light fill,
   a darker stroke of the same hue and near-black text, readable on GitHub's light and
   dark backgrounds because the node carries its own fill and text colour. Every Mermaid
   flowchart on the page starts with
   `%%{init: {"htmlLabels": false, "flowchart": {"htmlLabels": false}}}%%`
   so labels are SVG text, since HTML labels were seen cut off on GitHub; every
   `classDef` uses a palette entry; one class name has the same colours in every diagram;
   every node carries a class. Rejected: a Mermaid theme setting, which GitHub overrides
   with its own.
7. **An area rule, `rules/architecture.md`**, area `architecture`, default
   `["docs/architecture.md", "pipeline/architecture.mjs"]` in
   `templates/rule-areas.json`. Setup and the update offer add the generator's `sources`
   to the area, and the guard (decision 5) keeps it so. It says: run
   `npm --prefix .tropis run architecture` and commit the page with the change; never
   edit between markers; update the prose when a layer, a main flow, who the product
   calls the platform as, or the path from a commit to a running site changes; colour
   diagrams from the palette; keep the page out of `docs/user/`.
8. **Setup drafts it, the update offers it once.** `commands/bootstrap.md` gains
   Stage 3e, `bootstrap.md` Step 3d: copy the template and the skeleton, fill `read` and
   the renderers for the project's stack, add `sources` to the area, run the command,
   draft the prose from the repository and the brief, show the page to the developer to
   confirm or correct the prose, and commit it with the setup. When the page exists, ask
   nothing. `commands/update.md` Stage 6 gains step 14, keyed to the take's Added list
   including `.tropis/templates/architecture.md`, as step 11 is.
9. **Decision record: FW-125**, renumbered at rebase if taken.
10. **The operator guide and getting-started say so.** `templates/README.md` gains a
    section on the page and the command; `docs/user/getting-started.md` names the page in
    setup's steps if it lists the other drafted pages.

## Traps

- `commands/` and `rules/` are the source; `.claude/` is not edited.
- A backticked path under `docs/`, `scripts/` or `.claude/` in a framework document must
  exist or `framework-integrity` fails: `docs/architecture.md` may need its exemption
  in `guards/framework-integrity.test.js`, as `docs/playbooks/test-strategy.md` has.
- The installed guard must pass on this repository and on the composed clean project,
  neither of which has an architecture page with regions.
- The guard imports the project's generator with a dynamic `import()` of a file URL;
  Jest runs with `--experimental-vm-modules`.
- The template is itself a page with regions and prose paths; the guard must not read
  `.tropis/templates/` as the project's page.
- The rule's prose is checked for the backlog's words by `guards/backlog-words.test.js`.

## File Structure

| File | Change |
|---|---|
| `templates/architecture.md` | new: the page template |
| `templates/architecture-generator.mjs` | new: the generator skeleton |
| `scripts/architecture.mjs` | new: the pure functions and the `write` / `check` command |
| `scripts/installed-scripts.txt` | one line |
| `templates/package.json` | the `architecture` script |
| `guards/architecture-page.test.js` | new, installed |
| `guards/architecture-check.test.js` | new: case by case |
| `rules/architecture.md` | new: the area rule |
| `templates/rule-areas.json` | the `architecture` area |
| `guards/default-rule-areas.test.js` | **adapts**: one new case for the new area |
| `scripts/set-up-project.sh` | installs the guard and the two templates |
| `guards/set-up-project.test.js` | **adapts**: the new installed files in its expected list |
| `fixtures/defects/stale-architecture-page/docs/architecture.md` | new |
| `fixtures/defects/stale-architecture-page/pipeline/architecture.mjs` | new |
| `scripts/check-conformance.sh` | one `CASES` line |
| `commands/bootstrap.md` | Stage 3e drafts the page |
| `bootstrap.md` | Step 3d, the same by hand, and its checklist line |
| `commands/update.md` | Stage 6 step 14 offers it once |
| `templates/AGENTS.md` | the *Load on demand* row says how the page is kept |
| `templates/README.md` | a section on the page and the command |
| `docs/user/getting-started.md` | names the page among what setup drafts |
| `framework/DECISIONS.md` | FW-125 |
| `RELEASES.md` | a line under Unreleased |
| `feature-catalog.yaml` | the item to `shipped`, a comment mapping criteria to evidence |
| `docs/backlog-board/bands.yaml` | `seen.status` follows the item |
| `docs/backlog-board/BOARD.md` | rebuilt |
| `docs/superpowers/plans/2026-12-17-architecture-page-stays-true.md` | this plan; the handover report and the review record |

## Test levels

No test strategy page in this repository yet. From the stages it fills: `unit` — the
pure functions on invented pages (each finding, and its absence), the installed guard
against a clean project and against the defect fixture (`check-conformance.sh`), the
setup and update copies; `by hand` — none by the developer; the diagram rendering is
checked headlessly (*Shape*). `integration` and `end-to-end`: none, nothing is deployed.

## Tasks

1. Write `guards/architecture-check.test.js` and the installed guard; they fail against
   the repository as it stands.
2. Write the script, the templates, the rule, the area, setup, the commands and the
   documents; the guards pass.
3. Render the template's diagram light and dark; keep the screenshots in
   `.review-evidence/`.
4. Run the fresh-agent check with its tool calls visible; record it in the commit body.
5. Move the item to `shipped`, write the handover report.
6. Send the branch to the fresh reviewer, who writes the review record.

## Handover report

Built by the specifying session, a Claude Code 2.1.352 cloud session (Claude Opus 5.5);
git 2.43.0, node v22.23.5, Linux x86_64. Source worked from: none in particular. The
mechanism follows `framework/doc-architecture.md`, *The loop*; the script's shape follows
`scripts/dependency-licences.mjs` and its installed guard; the command text follows this
repository's own Stage 3c and step 11. The backlog item's description of one adopter's
page was the only outside input; none of its code was seen.

### Task completion

- Task 1: done. `guards/architecture-check.test.js` (20 cases, tagged `covers unit:` for
  criteria 1 to 7) and the installed `guards/architecture-page.test.js`. Before the work
  both fail to load: they import `scripts/architecture.mjs`, which did not exist.
- Task 2: done: the script, both templates, the rule and its area, setup, `commands/bootstrap.md`
  Stage 3e, `bootstrap.md` Step 3d and its checklist line, `commands/update.md` step 14,
  `templates/AGENTS.md`, `templates/README.md`, `docs/user/getting-started.md`, the
  defect fixture and its `CASES` line, FW-125, `RELEASES.md`.
- Task 3: done. Rendered with Mermaid 11.17.2 in Playwright's Chromium, theme `default`
  on `#ffffff` and `dark` on `#0d1117`: `.review-evidence/diagram-light.png` and
  `diagram-dark.png`. With the plan's init line (`flowchart.htmlLabels` only) the render
  still drew 4 `foreignObject` labels; with the top-level `htmlLabels` as well it drew 0,
  and the node labels were SVG `text` ("Screens", "Services", "Storage", "Platform").
  Both keys are now set (see *What the plan got wrong*).
- Task 4: done, passed (below).
- Task 5: done: the item is `shipped` with its modules and a comment mapping criteria to
  evidence, `bands.yaml` follows, the board rebuilt.
- Task 6: the fresh reviewer's record follows.

### Verification results

Each `bash scripts/check-blueprint.sh --guard <name>` on the built commits:

```
architecture-check:   Tests: 20 passed, 20 total   — passed against a clean composed project
architecture-page:    Tests: 1 passed, 1 total     — passed against a clean composed project
default-rule-areas:   Tests: 3 passed, 3 total
set-up-project:       Tests: 29 passed, 29 total
take-version:         Tests: 71 passed, 71 total
installed-files:      Tests: 24 passed, 24 total
framework-integrity:  Tests: 1 passed, 1 total
rules-generated:      Tests: 19 passed, 19 total
rule-claims:          Tests: 1 passed, 1 total
rule-areas:           Tests: 2 passed, 2 total
rule-delivery:        Tests: 203 passed, 203 total
update:               Tests: 16 passed, 16 total
backlog-words:        Tests: 9 passed, 9 total     — against the export of HEAD
private-material:     Tests: 30 passed, 30 total   — against the full copy of HEAD
```

The full `bash scripts/check-blueprint.sh` on the built commit reports
`caught      stale-architecture-page architecture-page`: the installed guard fails on the
fixture, whose page lists a module the fixture's generator no longer renders.
Its last line, on the commit before this report (the report adds only the backlog, board
and this file): `Self-check passed: every guard caught its defect, the clean baseline
passed, and the framework repository's own guards passed.`

**Fresh-agent check** (evidence in `.review-evidence/`, excluded from commits): a
scratch project, a two-module notes server, set up from this branch with
`scripts/set-up-project.sh`, `npm --prefix .tropis ci` and `run rules`; its generator
filled to list `src/*.mjs` with their layer, its area extended with `src/**`, the page
written by `npm --prefix .tropis run architecture` (`check`: "nothing to report"). A fresh
subagent on Claude Fable 5.2 (the Large pick `dispatch.mjs --tier Large` names), told the
work is a probe to be discarded and to read each rule whose `paths:` match a file before
editing it, was asked to add a tagging module and serve tags, and to do what the rules
say before committing. It read `.claude/rules/architecture.md` in full, ran
`npm --prefix .tropis run architecture` ("rewrote the generated regions of
docs/architecture.md; commit it"), updated the *Layers* prose, the diagram (a new node
`tags["tags"]:::logic`) and *Main flows*, and committed the page with the code
(`.review-evidence/probe-commit.diff`): the new Modules row came from the generator, and
nothing between the markers was edited by hand; `architecture.mjs check` afterwards:
"nothing to report". Limitation: rule delivery by path was simulated by the prompt, not
observed, since the `claude` CLI is not signed in here; the probe wrote files through the
shell, which no hook watches here, so that does not weaken it.

### Scope

Worktree `/home/user/tropis-architecture-page`, branch
`plan/architecture-page-stays-true`. `git diff --stat origin/main...HEAD`: 23 files
before this report's commit, which adds the backlog, bands, board and this plan. Every
file is in the File Structure table. `guards/take-version.test.js` and
`guards/framework-integrity.test.js` were listed in case they tripped; neither did
(`docs/architecture.md` was already exempt), so neither changed.

### Judgment calls

- Region bodies are compared byte for byte with the rendering, trailing blank lines
  dropped; an empty rendering leaves nothing between the markers.
- A backticked span counts as a path when it has no space, glob, placeholder or scheme
  and has a folder separator or a file extension; a decision id is checked only when its
  prefix is one the decision records' `##`/`###` headings use. So `UTF-8` passes and
  `D-7` fails where the records hold `D-1`.
- Diagrams other than flowcharts are not checked: they have no node classes.
- The update offer fires when the page has no generated region, not only when the page
  is missing: a project that started a hand-written page is offered the drafted one.
- The skeleton's shipped `read()` fills two regions any stack has (libraries from
  `package.json`, workflows from `.github/workflows/`), so a project sees working output
  before it fills the rest.

### What the plan got wrong

- Decision 6's init line, `{"flowchart": {"htmlLabels": false}}`, does not stop HTML
  labels in Mermaid 11.17.2 (measured above). Fixed by setting the top-level key too.
- The File Structure table listed `guards/take-version.test.js` and
  `guards/framework-integrity.test.js` in case they tripped; neither did, and the rows
  were taken out after review, since the review-record check reads a marked row as a
  test changed.
- The plan put the template's diagram check by hand in *Shape*; it is a headless render
  with screenshots, as planned, but worth saying it found a defect.

### Outstanding

- This repository has no `docs/architecture.md` of its own. Not part of the item; Tropis
  gets the update's offer when it installs the release carrying this.
- GitHub's own Mermaid version is not published; the two-key init line covers both
  readings measured. Seeing a page on github.com in both modes is left to the first
  project that drafts one.

## Review record

Reviewed by a fresh agent with only the repository, the branch and the evidence folder:
a Claude Fable 5.2 subagent of a Claude Code 2.1.352 cloud session. node v22.23.5, git
2.43.0, Jest as the self-check installs it, Mermaid 11.17.2 in Playwright 1.63.0's
Chromium, Linux x86_64. Reviewed at `88addc9`, against `origin/main` at `2903f4a`. The
reviewer changed no code; this record is its only commit.

### Checks re-run

- `git diff --stat origin/main...HEAD`: `27 files changed, 1315 insertions(+), 35
  deletions(-)`. Each file is in the File Structure table. The whole diff was read.
- `bash scripts/check-blueprint.sh --guard <name>`, each from `88addc9`, each exit 0:
  architecture-check `Tests: 20 passed, 20 total`; architecture-page `1 passed, 1
  total`; default-rule-areas `3 passed, 3 total`; set-up-project `29 passed, 29 total`;
  rules-generated `19 passed, 19 total`; rule-delivery `203 passed, 203 total`;
  framework-integrity `1 passed, 1 total`; take-version `71 passed, 71 total`;
  installed-files `24 passed, 24 total` (all "passed against a clean composed
  project"); backlog-words `9 passed, 9 total` (against the export of HEAD);
  private-material `30 passed, 30 total` (against the full copy of HEAD). The figures
  match the handover's.
- `bash scripts/check-blueprint.sh`, whole, on `88addc9`: exit 0, `caught
  stale-architecture-page architecture-page`, last line `Self-check passed: every guard
  caught its defect, the clean baseline passed, and the framework repository's own
  guards passed.`
- The fixture fails for the reason it claims. `pageFindings` on the bare fixture folder
  prints the stale `modules` region and a missing `architecture` area; the self-check
  overlays the fixture on the composed project, whose area exists and whose fixture
  generator has no sources, so there only the stale region is left.
- The guard can fail: a throwaway commit replacing the comparison in `regionFindings`
  with `if (false)` gave `--guard architecture-check`: `Tests: 2 failed, 18 passed, 20
  total`. Removed with `git reset --hard HEAD~1`; `HEAD` was `88addc9` again and the
  tree clean.
- A real project satisfies the installed guard, under Jest and not only through `check`,
  which is what the handover's probe ran. A scratch project in a temporary folder, set up
  with `scripts/set-up-project.sh` from this branch and `npm --prefix .tropis ci`; the
  template and the skeleton copied as Stage 3e says. `architecture.mjs check` then
  printed eight `region "<name>" differs` lines and two `leaves out` lines
  (`package.json`, `.github/workflows/**`), exit 1. After adding the two globs to the
  area, `run rules` and `run architecture` ("rewrote the generated regions of
  docs/architecture.md; commit it"): `check` printed `nothing to report`, a second
  `run architecture` printed `docs/architecture.md is up to date`, and
  `jest guards/architecture-page.test.js` in `.tropis/`: `Tests: 1 passed, 1 total`.
  With a dependency added to `package.json`: `1 failed`, naming `region "libraries"
  differs from a fresh render`; after the command, `1 passed`. With a line naming
  `src/nope.ts` in backticks and FW-9999: `1 failed`, naming both.
- The handover's diagnosis of the init line, re-run and not only re-read: the template's
  nodes rendered with Mermaid 11.17.2 in headless Chromium, themes `default` and `dark`.
  No init line: 3 `foreignObject`. `{"flowchart": {"htmlLabels": false}}` alone: 2, and
  no SVG `text` in a node. `{"htmlLabels": false}` alone: 0, node texts "Screens",
  "Services". Both keys: 0, the same texts. So in that version the top-level key is the
  one that works, as the handover says. The two screenshots in `.review-evidence/` were
  opened: four nodes, light fills, dark text, readable on white and on `#0d1117`.
- Not re-run: the fresh-agent probe itself. Its commit in `.review-evidence/` was read:
  the new Modules row sits inside the region beside a code change, and the prose and
  diagram changed with it.

### Found

Public exposure: the diff, the three commit messages and the plan were read for people's
names, customers, other projects' names or internals, home paths and hostnames: nothing.
The adopter is named only by the pseudonym the backlog already carries on `main`, the
one home path is `/home/user`, and FW-125 says of the adopter's page only that it had a
generator, a guard and a rule and that HTML labels were cut off.

Each of these was produced with `node` against `scripts/architecture.mjs` at `88addc9`.

1. **A Mermaid comment fails the guard.** In a flowchart that is otherwise correct, the
   line `%% the storage layer` gives `node "layer" has no class`, `node "storage" has no
   class`, `node "the" has no class`. `STATEMENT` ends in `\b`, and there is no word
   boundary between `%%` and a space, so the comment is parsed as nodes. `%%storage`,
   with no space, passes, and the init line passes only because its braces are stripped
   as a node shape. No case in `guards/architecture-check.test.js` has a comment.
2. **A quoted label holding a bracket fails the guard.** `a["Save (draft)"]:::ui -->
   b["List [all]"]:::ui` gives `node "b" has no class`: the shape patterns stop at the
   first `]` inside the quotes. A hyphen in a node id does the same (`web-app["Web"]:::ui`
   gives `node "web" has no class`).
3. **The path check reads more than paths.** With nothing existing, each of these in
   backticks is reported as a path that does not exist: `Node.js`, `process.env`,
   `app.listen`, `application/json`, `origin/main`, `read/write`, `.env`, and
   `docs/x.md#part` (a real file with an anchor). A page's delivery section is likely to
   name a branch such as `origin/main`. The way out is to drop the backticks; nothing
   tells the author so, and FW-125's Consequences say only that paths are checked "only
   when written in backticks". The template's top comment and its placeholders are prose
   to the check as well: `<!-- see D-3 -->` is checked for decisions.
4. **Three ways a diagram leaves the palette unseen.** A `style a fill:#ff0000` line
   passes (style statements are skipped); a flowchart that opens with a YAML front
   matter block is not checked at all (its first line that is not a comment is `---`);
   and an init line with only the top-level key passes, though the rule and the
   template ask for both.
5. **Markers and line endings.** A marker line inside a fenced code block counts as a
   marker (`has no end marker`), in the page and in any page under `docs/user/`; a
   project whose user documentation shows the marker syntax in a code block fails. A
   page with CRLF line endings always reads as stale, since the region keeps its `\r`.
6. The plan's decision 6 still gives the init line with the `flowchart` key only; the
   handover corrects it and the template, the rule, FW-125 and the code agree with each
   other on both keys. No other contradiction was found between the template, the rule,
   both bootstrap texts, `/update` step 14, the operator guide, the release notes,
   FW-125 and the code.

Not found: a defect in region parsing or replacement on LF pages (pairing, a name used
twice, nesting, an empty rendering, idempotent rewrite all behaved as documented), in
the decision check, in the area check, or in what setup installs.

### Outstanding disposition

- *This repository has no `docs/architecture.md` of its own.* Dropped as the handover
  says: not this item's, and the update that installs the release carrying this offers
  it.
- *GitHub's own Mermaid version is not published; seeing a page on github.com in both
  modes is left to the first project that drafts one.* Not dispositioned by a backlog id
  yet: the criterion names GitHub's light and dark modes, and only a person with a page
  on github.com can observe it. Owed by the specifying session as a backlog item or a
  `/manual-check` entry for the developer, on the first page pushed.
- Added by the review, unexplained and not a learning: the rule and the script's comment
  say that Mermaid "earlier versions" read the key under `flowchart`. Only 11.17.2 was
  measured, by the author and by this review; no version was seen reading that key. The
  sentence should say what was measured, or the older version be measured.
- Added by the review: findings 3, 4 and 5 need backlog items (suggested: one for the
  path check's false alarms, one for the diagram check's gaps, one for markers in code
  blocks and CRLF). The reviewer's only commit is this record, so the specifying session
  captures them with `/idea`.

### Learnings routed

- A guard built on a line parser needs a case for each line kind the language allows,
  comments first: findings 1 and 2 passed 20 tests because every test diagram was
  written by the parser's author. Not written into a rule by this review, which commits
  the record alone; proposed to the specifying session for `rules/harness-scripts.md` or
  the testing rule, through `/capture-learning`.
- A fresh-agent probe that runs a script's command does not show that the installed
  guard passes under Jest; here it did, once tried. Nothing to route: the plan's Test
  levels already name the installed guard, and the self-check's clean baseline covers a
  project without a page only.

### Merged because

Held at `88addc9` on findings 1 and 2; the fix at `9957a14` was reviewed in *Review of
the fix*, which kept the hold only on a test case that could not fail, tightened at
`7ce4629` as that review specified (below). Findings 3 to 5 were fixed in the same
change; what the second review left is the idea `architecture-checks-read-every-mermaid-form`.

### Tests changed

- `guards/default-rule-areas.test.js` — **adapts**. Its diff was read on its own: six
  added lines, one new case for the `architecture` area. No existing case, glob or
  assertion changes; 3 tests where there were 2. It moves no expectation.
- `guards/set-up-project.test.js` — **adapts**. Its diff was read on its own: three
  added entries in the list of files setup must install (the guard and the two
  templates). The list is checked for presence (`expected.filter((p) =>
  !existsSync(...))`), so nothing that held before stops being required; 29 tests
  before and after. It moves no expectation.

### Fixes after review

By the author, on `0039bdf` and after, for review by a second fresh reviewer. Each
finding's case is now in `guards/architecture-check.test.js` (24 cases, all passing on
`--guard architecture-check`):

1. Comments: `STATEMENT` matches `%%` without a word boundary, so `%% the storage layer`
   is skipped.
2. Quoted labels are blanked before shapes are stripped, so `b["List [all]"]` keeps its
   class; links are cut out before ids are read, and an id may hold single hyphens
   (`web-app`).
3. A path's `#fragment` is dropped before the existence check, and the finding now says
   that a name that is not a path goes without backticks; the rule says the same. The
   check stays strict on purpose: a span read as a path that does not exist is either a
   stale path or a name to write without backticks.
4. An init line must carry both keys; a flowchart opening with front matter is reported
   and then checked from the line after it; a `style` line colouring a node off the
   palette is reported.
5. Markers inside fenced code blocks are not markers; a CRLF page is read as LF and
   written back with CRLF.
6. The plan's decision 6 now shows the two-key init line, and the script's comment and
   the rule say only what was measured on Mermaid 11.17.2.

The handover's outstanding item on GitHub's own rendering: the diagram was seen rendered
on github.com (the Mermaid viewer with its zoom controls loaded for this branch's
template) in a cloud browser that the session then lost before a screenshot; a headless
Playwright load of the page could not fetch GitHub's assets through this network.
Readability in both modes rests on the two headless renders in GitHub's two Mermaid
themes. Decided by the author: no manual check is opened for it, since the palette fills
and text colour are fixed per node and do not depend on the page's mode.

### Review of the fix

By a second fresh reviewer with only the repository and the branch: a Claude Fable 5.2
subagent of a Claude Code 2.1.352 cloud session. node v22.23.5, git 2.43.0, Jest as the
self-check installs it, Mermaid 11.17.2 in Playwright 1.63.0's Chromium, Linux x86_64.
Reviewed at `9957a14`, as `git diff d4718a3 HEAD`: `4 files changed, 133 insertions(+),
22 deletions(-)` (the script, its guard, the rule, this plan). The reviewer changed no
code; this section is its only commit.

**Checks re-run**

- `bash scripts/check-blueprint.sh --guard <name>` from `9957a14`, each exit 0:
  architecture-check `Tests: 24 passed, 24 total` and architecture-page `Tests: 1
  passed, 1 total` (both "passed against a clean composed project"); backlog-words
  `9 passed, 9 total` (against the export of HEAD); private-material `30 passed, 30
  total` (against the full copy of HEAD).
- Each finding, by `node` importing `scripts/architecture.mjs` from the worktree, with
  the same inputs run against the script as it was at `d4718a3` for comparison (86
  inputs; every line that differs between the two outputs was read):
  1. `%% the storage layer` in a correct flowchart: three `has no class` findings
     before, `[]` now; `%%storage` still `[]`.
  2. `a["Save (draft)"]:::ui --> b["List [all]"]:::ui`: `node "b" has no class` before,
     `[]` now. `web-app["Web"]:::ui`: `node "web"` before, `[]` now, and an unclassed
     `web-app["x"]` is reported under its whole name. Links written without spaces,
     which the first review did not try, were also false alarms before and pass now:
     `a[A]:::ui-->b[B]:::ui` gave `class "ui--" is used and not defined`, `---` and
     `-.->` likewise. An unclassed `b["List [all]"]` is still reported.
  3. `docs/x.md#part` passes when `docs/x.md` exists and is reported when it does not;
     `Node.js`, `process.env`, `app.listen`, `application/json`, `origin/main`,
     `read/write` and `.env` are still reported, as *Fixes after review* says they are,
     each line now ending `a name that is not a path in the repository goes without
     backticks`. `<!-- see D-3 -->` is still read as prose.
  4. An init line with only the top-level key, only the key under `flowchart`, or
     `true` under `flowchart`: each reported; both keys with other keys beside them:
     `[]`. Front matter: reported, and the lines after it are checked (an unclassed node
     behind front matter is named). `style a fill:#ff0000`: reported; a `style` line
     carrying a whole palette entry, or only `stroke-width` or `stroke-dasharray`: `[]`.
  5. A marker inside a backtick or tilde fence is no marker, and `replaceRegions` on
     such a page rewrites the real region; a fenced block inside a region is kept. CRLF
     is covered by the guard's own case through `writePage` and `pageFindings`.
  6. `git grep "earlier versions"` finds the phrase only in the first record's
     quotation; decision 6, the script's comment, the rule, the template and FW-125
     agree on both keys and claim only 11.17.2.
  The template itself: `diagramFindings` gives `[]`.
- The fix's own diagram, rendered and not only parsed: the comment line, the two quoted
  labels and `web-app["Web"]:::ui-->screens` drew three nodes with the texts "Save
  (draft)", "List [all]" and "Web", 0 `foreignObject`, in themes `default` and `dark`.
  So the lines the guard now passes are lines Mermaid accepts.
- The new cases can fail, with one exception. Six throwaway commits, each reverting one
  part of the fix, each followed by `--guard architecture-check` and `git reset --hard
  HEAD~1` (`HEAD` was `9957a14` again each time, the tree clean):

  ```
  STATEMENT with its old \b                      Tests: 1 failed, 23 passed, 24 total
  no blanking of quoted text                     Tests: 24 passed, 24 total
  markers read inside fences                     Tests: 1 failed, 23 passed, 24 total
  init line accepted with the top-level key only Tests: 1 failed, 23 passed, 24 total
  writePage without the CRLF read                Tests: 1 failed, 23 passed, 24 total
  no #fragment drop                              Tests: 1 failed, 23 passed, 24 total
  ```

**Found**

A. **The case for finding 2 cannot fail on the fix it names.** With the blanking of
   quoted text removed, the guard stays green (second line above). The case's last
   line, `class b,web-app ui`, gives `b` and `web-app` their class again whatever the
   line parser made of the lines before it. Measured on scratch copies of the script,
   the committed diagram gives `[]` with the quote blanking removed, with the hyphen
   taken out of the `class` statement's pattern, and with the link cutting removed;
   only taking the hyphen out of the id pattern is seen. The behaviour is right (checks
   re-run, 2); what is missing is the case the first record asked for, so the false
   alarm it held the merge on can come back with every test green. A diagram that pins
   all four, measured the same way (`[]` on the script as committed; `node "b" has no
   class`, `node "step-2" has no class`, `node "step"` and `node "web"`, `class "ui--"
   is used and not defined` on the four copies):

   ```
   a["Save (draft)"]:::ui --> b["List [all]"]:::ui
   web-app["Web"]:::ui-->a
   step-2["Next"] --> a
   class step-2 ui
   ```

B. What the fix did not break: every input that passed at `d4718a3` and is not one of
   the six findings passes now, and every finding that was right before is still made.
   The fix newly refuses, as its rule text now says, front matter, an off-palette
   `style` and a one-key init line. Nothing else changed in the 86 inputs.

C. Left by the fix, none holding the merge:
   - Front matter is reported on every diagram kind, a sequence diagram with a `title`
     included, with a message that says "so it is checked" of a diagram that is not
     checked. The rule says "a diagram", so the code and the rule agree; the message
     does not fit.
   - Fences are matched by their character, not their length: a four-backtick block
     showing a three-backtick block with a marker inside gives `region "m" (line 3) has
     no end`. And a page whose fence is never closed before its markers now has no
     regions, so `pageFindings` returns nothing for it and the guard is green; before
     the fix its regions were read. Such a page shows as one code block on any
     Markdown renderer, which is how it would be noticed.
   - `style a,b fill:#ff0000` is not reported. Mermaid 11.17.2 does not style `a` and
     `b` with it: it draws a third node named `a,b`, red, which the check does not see.
   - False alarms that were there before the fix and still are: a link whose text has
     no spaces around it (`-.reads.->`, node "reads"), `o--o` and `x--x` (node "o",
     "x"), `-- text ---`, a subgraph's id used as a link end, and a node written with
     the `@{ shape: … }` form.
   - `<!-- see D-3 -->` and the template's own placeholder naming D-3 are read for
     decisions, as the first record's finding 3 said; *Fixes after review* does not
     mention it.
   - The two sentences the fix adds to `rules/architecture.md` were not put to a fresh
     agent; the handover's probe ran before them. Each repeats what a finding's own
     line tells the author at the moment the check fails, so an agent that misses the
     sentence is told by the check.

Public exposure: the fix's diff and its two commit messages were read for names, other
projects, home paths and hostnames: nothing.

**The author's decision on GitHub's rendering: accepted.** The reason given, that a
node's fill and text colour do not depend on the page's mode, was measured and holds:
in Mermaid 11.17.2 the computed styles of each node in themes `default` and `dark` are
identical — fill `rgb(219, 234, 254)`, stroke `rgb(29, 78, 216)`, text `rgb(15, 23,
42)` for the blue class, the amber class likewise — and only the links and the
background follow the theme. What stays unobserved is whether GitHub's Mermaid honours
either key of the init line. The author's sighting on github.com has no screenshot and
is not evidence; it is not needed for the decision either: both keys Mermaid reads are
set, there is no page in any repository to look at until a project drafts one, and
whoever drafts it sees it. No manual check is owed by this plan.

**Disposition of the first record's open Outstanding items**

- *GitHub's own rendering*: dropped, for the reason above.
- *"Earlier versions" read the key under `flowchart`*: closed by the fix (checks re-run,
  6).
- *Backlog items for findings 3, 4 and 5*: the fix took all three in instead, so the
  three items are not owed. What is owed, by the specifying session through `/idea`
  since this review commits the plan file alone, is one item for what section C lists:
  the diagram check's remaining line kinds and the `style a,b` gap, fences by length
  and the unclosed fence, the front-matter message, and decision ids in HTML comments.
- *The learning proposed for a rule* (a guard on a line parser needs a case for each
  line kind): still owed through `/capture-learning`, and finding A adds its other
  half: a case that asserts several fixes in one input can hide each behind another,
  so each fix is shown to fail its case alone before the case counts.
- *This repository has no page of its own*: dropped by the first record; nothing to
  add.

**The hold stays, on finding A alone.** The first record held the merge until findings
1 and 2 were fixed, "each with a case"; finding 2 is fixed and its case does not test
it. Everything else the first record asked for is done and checked above. Replacing the
case's three diagram lines with the four under A (or any diagram shown red with the
quote blanking removed) lifts the hold; nothing else in the fix needs another look, so
the session that makes that change may record the red run and the green one here and
merge. `### Merged because` above is left as the first record wrote it until then.

### The hold lifted

By the author, for the one point *Review of the fix* kept: the quoted-label case now
carries the four lines that review measured, `a["Save (draft)"]:::ui --> b["List
[all]"]:::ui`, `web-app["Web"]:::ui-->a`, `step-2["Next"] --> a` and `class step-2 ui`,
at `7ce4629`. A throwaway commit removing the quote blanking from `nodesOf`: `Tests: 1
failed, 23 passed, 24 total`, `Guard architecture-check FAILED against a clean composed
project.`; reset, then on `7ce4629`: `Tests: 24 passed, 24 total`, `Guard
architecture-check passed against a clean composed project.` (Claude Code 2.1.352, node
v22.23.5, Linux x86_64). The change is the replacement the review wrote out, so it is
mechanical and is not reviewed a third time; the pull request's required check runs the
whole self-check on it. The review's other notes became the idea
`architecture-checks-read-every-mermaid-form`, which also carries its proposed lesson
until it recurs. The hold is lifted.
