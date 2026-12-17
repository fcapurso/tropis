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
