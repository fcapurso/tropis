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
   flowchart on the page starts with `%%{init: {"flowchart": {"htmlLabels": false}}}%%`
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
| `guards/take-version.test.js` | **adapts**: expected Added lists, if they enumerate installed files |
| `guards/framework-integrity.test.js` | **adapts**: exempts `docs/architecture.md`, if it trips |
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
- The plan put the template's diagram check by hand in *Shape*; it is a headless render
  with screenshots, as planned, but worth saying it found a defect.

### Outstanding

- This repository has no `docs/architecture.md` of its own. Not part of the item; Tropis
  gets the update's offer when it installs the release carrying this.
- GitHub's own Mermaid version is not published; the two-key init line covers both
  readings measured. Seeing a page on github.com in both modes is left to the first
  project that drafts one.
