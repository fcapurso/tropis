# The build says when an endpoint, a screen or a source path has no test watching it — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a project that keeps a coverage file, `docs/playbooks/test-coverage.yaml`,
listing its outside endpoints, its screens with their journeys and its source paths,
each marked automated, manual, planned or (a source path only) none, has its framework
checks fail on any difference between that file and what its readers find, naming the
entry to add or remove. Tropis ships the reader of source paths; the project names its
own endpoint and screen readers in `.tropis/project.json`.

**Backlog item:** `new-work-stays-on-the-test-strategy` in `feature-catalog.yaml` (type
feature, five criteria). It extends FW-120 (a project's test strategy is one page) in
`framework/DECISIONS.md`. The first adopter built three such guards of its own; this is
their portable shape, written here from the backlog item's criteria, not from that
project's code.

**One plan:** what becomes true is one sentence — a project's tests are listed against
what its code exposes, and the build says when they part. The file format, the check,
the readers and the guidance are sides of that one thing.

**Model tier: Medium.** The file format, every finding's words, the module's interface,
the reader contract and each file's change are decided below; the code and the tests
are written against them.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped` and merges. Stop after Task 5: no pull
request, no review record, no edit of `feature-catalog.yaml`,
`docs/backlog-board/bands.yaml` or `docs/backlog-board/BOARD.md` by hand, no merge.

**Merges after:** architecture-page-stays-true

**Manual check owed:** none. Nothing here has a screen; the behaviour is a script's
findings and a guard's result, covered by tests on invented projects.

**What the specifying session verified on 2026-12-17, against `origin/main` at `7f5ca38`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/workflow-runners.mjs` with `guards/own-workflow-runners.test.js` (installed)
  and `guards/workflow-runners-check.test.js` (not installed, the cases) is the shape to
  follow: a module at `.tropis/scripts/` listed in `scripts/installed-scripts.txt`, an
  installed guard reading `process.env.FRAMEWORK_ROOT ?? resolve(here, '../..')`, and
  the cases on temporary projects.
- `scripts/set-up-project.sh` copies installed guards in one `cp` list (lines 116–125)
  and templates to `.tropis/templates/` in another (lines 140–144);
  `guards/set-up-project.test.js` lists the expected `.tropis/templates/` files
  literally (lines 177–189) and builds the installed scripts from
  `installed-scripts.txt`.
- The self-check composes its clean project from `fixtures/base` with no `.git`, so a
  guard that runs git sees no checkout there. `fixtures/base` has a
  `feature-catalog.yaml` and no `.tropis/project.json`. A defect is a folder under
  `fixtures/defects/<name>/` copied over the base, with a line `<name>:<guard>` in
  `CASES` in `scripts/check-conformance.sh`; dot-folders in a fixture are exported
  (`.gitattributes` anchors its ignores to the root).
- `guards/framework-integrity.test.js` scans only `.claude/rules`, `.claude/framework`,
  `.claude/commands` and `AGENTS.md`. This plan writes no path into any of them, so it
  needs no exemption. The operator guide (`templates/README.md`) and templates are not
  scanned.
- Backlog statuses that end an item are `shipped` and `dropped`
  (`scripts/next-work.js` line 41). `feature-catalog.yaml` is a YAML list of entries
  with `id` and `status`.
- `yaml` is imported through `./load-yaml.mjs` in installed scripts.
- No guard pins the operator guide's *Your test strategy* section, and
  `guards/test-strategy.test.js` pins `templates/test-strategy.md`'s headings exactly,
  so this plan leaves that template alone and puts the guidance in the operator guide
  and in the coverage template's own header.
- The next free decision number is FW-125.

**Decided by the specifying session:**

1. **Opt-in by the file.** The check runs only where
   `docs/playbooks/test-coverage.yaml` exists. Setup does not create it: a new project
   with an empty file would fail on every tracked file at once. A project starts by
   copying `.tropis/templates/test-coverage.yaml` there, which the operator guide says.
   Without the file the guard passes and says so once.
2. **The file format.** A YAML map with three optional lists; an absent list reads as
   empty:

   ```yaml
   endpoints:
     - id: GET /api/items            # as the endpoint reader prints it
       automated: test/integration/items.test.js
   screens:
     - id: settings                  # as the screen reader prints it
       journeys:
         - journey: change the display name
           automated: e2e/settings.spec.ts
         - journey: read the help panel
           manual: how it reads is judged by hand, through /manual-check
   paths:
     - path: src/
       automated: test/unit/
     - path: src/legacy/export.js
       planned: export-is-rewritten
     - path: docs/
       none: prose; nothing the product runs reads it
   ```

   - An endpoint, and a journey of a screen, is marked with **exactly one** of
     `automated`, `manual`, `planned`. A paths entry with exactly one of those or
     `none`. Each mark's value is a non-empty string.
   - `automated` names the test that watches it: a path relative to the repository
     root, to a file or a folder, that exists. An absolute path or one with a `..`
     segment does not count as existing.
   - `manual` says why it is not automated; `none` (paths only) says why the path
     cannot affect the product's output.
   - `planned` names a backlog item in `feature-catalog.yaml` whose status is neither
     `shipped` nor `dropped`.
   - A screen has a non-empty `journeys` list, each item a map with a non-empty
     `journey` string and one mark. The screen itself carries no mark.
3. **Matching source paths.** A `path` is a pattern over the repository's tracked files,
   relative to the root, `/`-separated: `**` matches any number of whole segments,
   including none; `*` any characters but `/`; `?` one character but `/`; anything else
   itself. A pattern ending in `/` matches everything under that folder (as if `**`
   followed). A pattern with no wildcard and no trailing `/` matches that one file.
   Each tracked file belongs to the **first** entry, in file order, that matches it. A
   file no entry matches is one to add; an entry that is first for no file (it matches
   nothing, or only files an earlier entry took) is one to remove.
4. **Readers.** A reader is a shell command run from the repository root
   (`spawnSync(command, { shell: true, cwd: root, encoding: 'utf8', timeout: 120000 })`)
   that prints one id per line; lines are trimmed, empty ones dropped and duplicates
   kept once. It is named in `.tropis/project.json` as
   `"testCoverage": { "endpoints": "<command>", "screens": "<command>" }`; either may
   be absent. A command is language-neutral, so a project in any stack writes one. The
   source paths reader is Tropis's own: `git ls-files -z` run in the root, used only
   when `git rev-parse --show-toplevel` there prints the root itself (compare with
   `realpathSync`), so a folder inside another checkout does not borrow its files. A
   reader that exits non-zero, times out or cannot start is a finding, and its list is
   not compared.
5. **The findings**, in this order, `F` standing for `docs/playbooks/test-coverage.yaml`
   and `<kind>` for `endpoint` or `screen`:
   - A file that does not parse, or is not a map:
     `F: not valid YAML: <the parser's first error message>` or
     `F: must be a map with endpoints, screens and paths lists`; nothing else is
     checked.
   - A key present whose value is not a list: `F: <key> must be a list`; that list is
     then treated as empty.
   - Entry shape, per list in file order:
     - `F: endpoints entry <n> has no id` (n counted from 1; same for `screens`), and
       `F: paths entry <n> has no path`;
     - `F: <kind> <id> is listed twice` and `F: paths entry <path> is listed twice`,
       once per repeat;
     - `F: <kind> <id> must be marked with exactly one of automated, manual or planned`;
     - `F: screen <id> names no journey`; `F: screen <id> has a journey with no name`;
       `F: screen <id>, journey <journey> must be marked with exactly one of automated, manual or planned`;
     - `F: paths entry <path> must be marked with exactly one of automated, manual, planned or none`.
   - Mark values, where the shape is right (`<what>` is `endpoint <id>`,
     `screen <id>, journey <journey>` or `paths entry <path>`):
     - `F: <what>: <mark> must say <what the mark says>` for an empty value, where
       automated says `which test watches it`, manual `why it is not automated`,
       planned `which backlog item`, none `why it cannot affect the product's output`;
     - `F: <what> is automated by <value>, which does not exist`;
     - `F: <what> is planned in <value>, which is not a backlog item`;
     - `F: <what> is planned in <value>, which has shipped: mark it automated or manual`
       (`which was dropped` for dropped).
   - Readers: `F: the <kind> reader \`<command>\` failed: <exit code or signal or the
     spawn error>, <the first non-empty line of stderr, or "no output">`.
   - Comparison, for each kind whose list was read:
     - `F: <kind> <id> is found by the <kind> reader and not listed: add an entry for it`
       for each id read and not listed, in the reader's order;
     - `F: <kind> <id> is listed and the <kind> reader does not find it: remove its entry`
       for each listed id not read, in file order;
     - `F: <file> is tracked and no paths entry matches it: add an entry that does`, in
       `git ls-files` order;
     - `F: paths entry <path> matches no tracked file an earlier entry does not: remove it`,
       in file order.
6. **What is skipped**, each said once, as lines returned beside the findings:
   - `No docs/playbooks/test-coverage.yaml: test coverage is not checked. To start, copy .tropis/templates/test-coverage.yaml there (.tropis/README.md, Your test strategy).`
     and nothing else is read;
   - `Endpoints are not checked against the code: .tropis/project.json names no testCoverage.endpoints reader.`
     and the same for `Screens` / `testCoverage.screens`;
   - `Source paths are not checked: the repository root is not a git checkout.`
   A list whose reader is skipped still has its entries' shape and marks checked.
7. **The module: `scripts/test-coverage.mjs`**, installed, starting
   `// Shared machinery: no part of this file is project-owned.`, with a header saying
   what it checks, that it is installed at `.tropis/scripts/` and read by
   `.tropis/guards/test-coverage-file.test.js`, and that a reader is a command printing
   one id per line. Exports:
   - `export const COVERAGE_FILE = 'docs/playbooks/test-coverage.yaml';`
   - `export function pathPattern(pattern)`: the `RegExp` of decision 3, anchored at
     both ends.
   - `export function coverageFindings({ text, found, exists, backlog })`: pure. `text`
     is the file's content; `found` is `{ endpoints, screens, paths }`, each an array
     of ids or `null` when not read; `exists(path)` says whether a path exists;
     `backlog` is a `Map` of id to status. Returns the findings of decision 5 except
     the reader ones.
   - `export function projectCoverage(root)`: `{ findings, skipped }` for a project:
     reads the file, `.tropis/project.json` (absent or without `testCoverage`: no
     readers), runs the readers, reads `feature-catalog.yaml` (absent: empty backlog),
     and puts the reader findings after the shape and mark findings and before the
     comparison ones, as decision 5 orders them. `exists` resolves under `root` and
     refuses absolute paths and `..` segments.
   - Command line, `node .tropis/scripts/test-coverage.mjs` from the project root (root
     = `process.cwd()`): prints the skipped lines, then the findings, one per line;
     exits 1 when there are findings, else 0, printing
     `Test coverage: every listed entry matches what the readers find.` when the file
     exists and nothing was found. Detect running as a script as
     `scripts/workflow-runners.mjs` does.
8. **The guards.** `guards/test-coverage-file.test.js`, installed, shaped as
   `guards/own-workflow-runners.test.js`: `// Level: unit`, a header saying what it
   fails on and that it passes, saying so, where the project keeps no coverage file;
   one `it` that calls `projectCoverage(root)`, writes each skipped line with
   `console.log`, and expects `findings` to equal `[]`, with
   `// covers unit: new-work-stays-on-the-test-strategy#2`.
   `guards/test-coverage-check.test.js`, not installed, holds the cases (below). A
   conformance defect `fixtures/defects/unwatched-endpoint/` proves the installed guard
   can fail.
9. **The guidance** goes in the operator guide's *Your test strategy* section and in
   the coverage template's header comment. `templates/test-strategy.md` is not
   changed.
10. **The decision** is a new FW-125 in `framework/DECISIONS.md` (the reviewer
    renumbers at rebase if a parallel plan took it).

## Delivers

`new-work-stays-on-the-test-strategy`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-test-coverage -b plan/new-work-stays-on-the-test-strategy origin/main` |

## Global Constraints

- **Edit the source** only: the files in *File Structure*. Touch nothing under
  `.claude/`, `.cursor/`, `.tropis/` or `.github/`, nor `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** The existing
  test file this plan edits is marked below; keep to the mark.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
  Name the first adopter only as `first-adopter`.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria and the tests that run them

| # | Criterion (short) | Test |
|---|---|---|
| 1 | one coverage file lists endpoints, screens with journeys and source paths, each automated (naming the test), manual (with the reason) or planned (an unshipped backlog item) | `guards/test-coverage-check.test.js`, the shape and mark cases and the template case |
| 2 | a check fails the build on any difference, naming the entry to add or remove | `guards/test-coverage-check.test.js`, the comparison cases; `guards/test-coverage-file.test.js` installed; conformance defect `unwatched-endpoint` |
| 3 | Tropis ships the source paths reader, listing tracked files; the file says which paths can affect the output and which cannot | `guards/test-coverage-check.test.js`, the pattern, paths and git cases |
| 4 | readers named in the config; a reader takes the repository and returns ids; an unnamed one is skipped and said once | `guards/test-coverage-check.test.js`, the `projectCoverage` cases |
| 5 | the test-strategy guidance says how to add an entry and write a reader | `guards/test-coverage-check.test.js`, the guidance case |

## Test levels

There is no `docs/playbooks/test-strategy.md` in this repository; the levels come from
the stages the self-check fills.

- `unit`: `guards/test-coverage-check.test.js` proves every rule of decisions 2–7 on
  invented projects (temporary git repositories, readers that are `printf` commands),
  the command line, the template and the guidance; the conformance defect proves the
  installed guard fails on a project with an unlisted endpoint; the self-check's clean
  baseline proves it passes, saying so, on a project with no coverage file.
- `integration`, `end-to-end`, `sanity`: not needed. The module reads files and runs
  the project's own commands; no service is involved.
- `by hand`: none; nothing has a screen.

## The change

### `scripts/test-coverage.mjs` — new

As decisions 3–7.

### `scripts/installed-scripts.txt`

One line, `test-coverage.mjs`, at the end.

### `guards/test-coverage-file.test.js` — new, installed

As decision 8.

### `guards/test-coverage-check.test.js` — new

`// Level: unit`, a header like `guards/workflow-runners-check.test.js`'s (tests the
module case by case on invented projects; not installed; reads files beside it, never
`FRAMEWORK_ROOT`). Each case carries
`// covers unit: new-work-stays-on-the-test-strategy#<n>` with the criterion numbers
given. Temporary projects are made with `mkdtempSync` under `os.tmpdir()` and removed
after; a git one is `git init -q`, files written, `git add -A`, and a commit with
`-c user.name=t -c user.email=t@example.invalid`. Cases, each asserting exact arrays:

- (#3) `pathPattern`: `src/` matches `src/a.js` and `src/x/b.js`, not `srcx/a.js` or
  `src`; `**/*.test.js` matches `a.test.js` and `x/y/a.test.js`, not `a.test.jsx`;
  `*.md` matches `README.md`, not `docs/a.md`; `docs/**` matches `docs/a/b.md`;
  `package.json` matches only itself; `a?c` matches `abc`, not `a/c`; a `.` or `+`
  in a pattern is literal.
- (#1) shape: a text that does not parse, and one that is a list: the one finding of
  decision 5 each. `endpoints: 3`: its must-be-a-list finding. An endpoint with no id;
  an endpoint listed twice; an endpoint with no mark, one with two, and one marked
  `none`: the exactly-one finding each. A screen with no `journeys`, one with an empty
  list, a journey with no name, a journey with no mark: their findings. A paths entry
  with no path, one listed twice, one with no mark.
- (#1) marks: `automated` naming a path `exists` refuses; `planned` naming an unknown
  id, a shipped one, a dropped one, and a `building` one (no finding); `manual: ''` and
  `none: ''`: the must-say findings. All with `found` all `null`, so no comparison runs.
- (#2) comparison: endpoints read `['GET /a', 'GET /b']`, listed `GET /b` and
  `GET /c`: exactly the add finding for `GET /a` and the remove finding for `GET /c`.
  The same for screens. With `found.endpoints` `null`: no comparison finding, and a
  bad mark on an endpoint is still found.
- (#3) paths: tracked `['src/a.js', 'src/b.js', 'docs/x.md', 'README.md']`, entries
  `src/` (automated), `src/b.js` (manual), `docs/` (none), `lib/` (none): the add
  finding for `README.md`, then the remove findings for `src/b.js` (taken by `src/`)
  and `lib/`, in file order.
- (#4) `projectCoverage` on a git project with no coverage file: `findings` `[]`,
  `skipped` exactly the no-file line, and no reader is run (a reader configured as
  `exit 7` produces no finding).
- (#4) with the file and no `.tropis/project.json`: `skipped` exactly the two
  not-checked lines for endpoints and screens; paths compared (a tracked file left out
  gives its add finding).
- (#4) with `testCoverage.endpoints` `printf 'GET /a\nGET /a\n\n  GET /b  \n'` and the
  file listing only `GET /a`: the one add finding for `GET /b`; with the reader
  `echo nope >&2; exit 3`: exactly the reader finding naming `exit 3` and `nope`, and no
  endpoint comparison finding.
- (#3, #4) `projectCoverage` on a project that is not a git checkout (no `git init`):
  `skipped` includes the source-paths line, and a folder made inside another temporary
  git checkout is also not a checkout.
- (#1) `planned` read from a real `feature-catalog.yaml` in the project: a `shipped`
  item gives its finding through `projectCoverage`.
- (#2) the command line on a project with one finding: that line on stdout and exit 1;
  on a clean project: the all-match line and exit 0; on a project with no file: the
  no-file line and exit 0.
- (#1) `templates/test-coverage.yaml` parses to a map whose `endpoints`, `screens` and
  `paths` are lists, and `coverageFindings` over its text with `found` all `null`,
  `exists` always true and a backlog holding every `planned` id it names as `shaped`
  gives `[]`.
- (#5) the guidance: `templates/README.md` contains
  `docs/playbooks/test-coverage.yaml`, `.tropis/templates/test-coverage.yaml`,
  `"testCoverage"`, `one id per line`, `node .tropis/scripts/test-coverage.mjs`, and
  each of `automated`, `manual`, `planned` and `none`; the template's header comment
  contains `testCoverage` and `one id per line`.
- (#2) `scripts/set-up-project.sh` copies `guards/test-coverage-file.test.js` and
  `templates/test-coverage.yaml`.

### `fixtures/defects/unwatched-endpoint/` — new

`.tropis/project.json`: `{ "testCoverage": { "endpoints": "printf 'GET /items\\n'" } }`
(valid JSON; the reader prints `GET /items`). `docs/playbooks/test-coverage.yaml`:
`endpoints: []`. The composed project has no `.git`, so only the endpoint comparison
fails.

### `scripts/check-conformance.sh`

One line in `CASES`, after `disallowed-licence:dependency-licences`:
`unwatched-endpoint:test-coverage-file`.

### `scripts/set-up-project.sh` and `guards/set-up-project.test.js`

Copy `guards/test-coverage-file.test.js` in the installed guards' `cp` list, and
`templates/test-coverage.yaml` in the `.tropis/templates/` list beside
`test-strategy.md`. In `guards/set-up-project.test.js` — **adapts**: the expected
installed-file list gains `.tropis/guards/test-coverage-file.test.js` (where it names
the other installed guards, if it does) and `.tropis/templates/test-coverage.yaml`
after `.tropis/templates/test-strategy.md`; nothing it held stops holding. The script
reaches it through `installed-scripts.txt`; do not add it literally.

### `templates/test-coverage.yaml` — new

A header comment (plain `#` lines) saying: what the file is; that the framework checks
compare it with what the readers find and fail on a difference, naming the entry; the
four marks and what each value names (decision 2); how source paths match (decision 3,
in a sentence: first matching entry wins, a trailing `/` takes the folder); that the
endpoint and screen readers are commands named under `"testCoverage"` in
`.tropis/project.json`, run from the root, printing one id per line, and that an
unnamed one is skipped; and that `node .tropis/scripts/test-coverage.mjs` lists the
differences. Then `endpoints: []`, `screens: []` and a `paths:` list with one example
entry each of `automated`, `manual` and `none` under commented lines showing an
endpoint and a screen with journeys. Every value it holds must pass the template case
above; a `planned` example, if any, stays commented.

### `templates/README.md`

At the end of the *Your test strategy* section, add:

> **Keeping new work on the strategy.** To have the framework checks say when an
> endpoint, a screen or a source file has no test watching it, copy
> `.tropis/templates/test-coverage.yaml` to `docs/playbooks/test-coverage.yaml` and
> list them there. Each endpoint, each journey through a screen, and each source path
> is marked `automated` with the test that watches it, `manual` with why it is checked
> by hand, or `planned` with the backlog item that will test it, which must not have
> shipped; a source path that cannot change what the product does, such as prose, is
> marked `none` with why. Source paths are patterns over the files git tracks, and
> each file belongs to the first entry that matches it. The checks fail on a tracked
> file no entry matches, an entry that matches nothing, and an endpoint or screen the
> code has and the file does not list, or the other way round, naming the entry to add
> or remove. So a plan that adds an endpoint, a screen or a source file adds its entry
> in the same plan.
>
> Tropis lists the tracked files itself. Endpoints and screens it cannot find for you:
> write a command that prints them, one id per line, run from the repository root —
> for instance a script that reads your router's table — and name it in
> `.tropis/project.json`, as `"testCoverage": { "endpoints": "<command>", "screens":
> "<command>" }`. The ids in the file are what the command prints. Until a command is
> named, that list is not compared, and the checks say so once.
> `node .tropis/scripts/test-coverage.mjs` lists the differences.

Keep the file's wrapping width.

### `framework/DECISIONS.md`

Append a new decision in the file's format:

> ## FW-125: A project's tests are listed against what its code exposes, and the build says when they part
>
> Status, Date 2026-12-17, as the file's other decisions carry them.
>
> **Context.** FW-120 gave each project one test strategy page, and every plan names its
> test levels from it. Nothing said when a new endpoint, screen or source file joined no
> test: it did only if someone remembered. first-adopter built three guards of its own
> for this and uses them.
>
> **Decision.** A project that keeps `docs/playbooks/test-coverage.yaml` lists its
> outside endpoints, its screens with their journeys and its source paths there, each
> marked automated (naming the test), manual (why), planned (an unshipped backlog item)
> or, for a source path, none (why it cannot affect the product's output). An installed
> guard compares the file with what readers find and fails on any difference, naming
> the entry to add or remove. Tropis reads the source paths itself, from the files git
> tracks, matched by pattern with the first matching entry winning; the endpoint and
> screen readers are commands the project names in `.tropis/project.json`, printing
> one id per line, and an unnamed one is skipped and said once.
>
> **Consequences.** The check is opt-in by the file: setup does not create it, since an
> empty file would fail on every tracked file of a new project. A reader is a shell
> command rather than a module so a project in any language can write one. A path
> marked `none` is the project's own claim; nothing checks that it really cannot affect
> the output. Rejected: Tropis shipping endpoint and screen readers for given
> frameworks, which would tie the framework to stacks; listing every tracked file one
> by one, which no project would keep up; a warning instead of a failure, which is
> what nobody reads.

Match the heading depth, the status and date lines and the bold labels of FW-124
exactly.

### `RELEASES.md`

Under `## [Unreleased]`, `### What you can now do`, add at the end:

```
- **Have the build say when new code has no test watching it.** Copy
  `.tropis/templates/test-coverage.yaml` to `docs/playbooks/test-coverage.yaml` and
  list your endpoints, screens and source paths, each with the test that watches it,
  why it is checked by hand, or the backlog item that will test it. The framework
  checks then fail, naming the entry, when the code and the file part; name commands
  that print your endpoints and screens in `.tropis/project.json` to have those
  compared too. `node .tropis/scripts/test-coverage.mjs` lists the differences.
```

## Traps

- **The self-check runs committed `HEAD` only:** commit before every `--guard` run.
  `bash scripts/check-blueprint.sh --guard <name>` runs one guard.
- **`npm --prefix .tropis test` runs the installed release, not this source.**
- **A git command in a case must not see this repository.** Run git with `cwd` set to
  the temporary project, and for the not-a-checkout case rely on the
  `--show-toplevel` comparison: `os.tmpdir()` is not inside a checkout here, but the
  case that nests a folder inside a temporary checkout proves the comparison.
  `realpathSync` both sides: `os.tmpdir()` may be a symlink.
- **`git ls-files` quotes unusual names** unless `-z` is used: use `-z` and split on
  `\0`.
- **`spawnSync` blocks Jest's timeout:** every reader in a case is a quick `printf`,
  `echo` or `exit`, never one that waits.
- **The yaml parser** returns errors on `parseDocument(text).errors` rather than
  throwing; use `YAML.parseDocument` and treat any error as not valid YAML, its
  first error's `message` in the finding.
- **The conformance fixture's reader runs in the composed project**, where `printf`
  is the shell's; the JSON string needs `\\n` to give the shell `\n`.
- `guards/framework-integrity.test.js` does not scan the files this plan writes to;
  run `--guard framework-integrity` after Task 4 anyway, and say so if it fails.
- **Another plan may add to `RELEASES.md` and `framework/DECISIONS.md` meanwhile**;
  those are files every plan touches, resolved at rebase by the reviewer.

## File Structure

| File | Change |
|---|---|
| `scripts/test-coverage.mjs` | new: the module and command line (decisions 3–7) |
| `scripts/installed-scripts.txt` | one line |
| `guards/test-coverage-file.test.js` | new, installed (decision 8) |
| `guards/test-coverage-check.test.js` | new: the cases |
| `guards/set-up-project.test.js` | **adapts**: two expected installed files |
| `scripts/set-up-project.sh` | copies the guard and the template |
| `scripts/check-conformance.sh` | one `CASES` line |
| `fixtures/defects/unwatched-endpoint/.tropis/project.json` | new: the defect's reader |
| `fixtures/defects/unwatched-endpoint/docs/playbooks/test-coverage.yaml` | new: the defect's file |
| `templates/test-coverage.yaml` | new: the template |
| `templates/README.md` | two paragraphs in *Your test strategy* |
| `framework/DECISIONS.md` | FW-125 |
| `RELEASES.md` | the Unreleased line |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when `covers` lines land |
| `docs/superpowers/plans/2026-12-17-new-work-stays-on-the-test-strategy.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

Doc closeout, decided by the specifying session: the decision, the operator guide
paragraphs, the template and the release notes are the closeout. No rule, framework
document or command changes, so no fresh-agent check is owed.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing, or `docs/backlog-board/BOARD.md` rebuilt by the board hooks; if so, commit it
with Task 1). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — Tests first

Write `guards/test-coverage-check.test.js` and `guards/test-coverage-file.test.js`, and
adapt `guards/set-up-project.test.js`. Commit.
`bash scripts/check-blueprint.sh --guard test-coverage-check`: red (the module does not
exist); paste the `Tests:` line or the error.

### Task 2 — The module and its installation

`scripts/test-coverage.mjs`, `scripts/installed-scripts.txt`,
`scripts/set-up-project.sh`. Commit. `--guard test-coverage-check` (every case but the
template, guidance and setup ones green), `--guard test-coverage-file` (green, the
no-file line printed) and `--guard set-up-project` (red only on the template line, or
green if the template is already copied); paste each `Tests:` line.

### Task 3 — The template and the defect

`templates/test-coverage.yaml`, the fixture, the `CASES` line. Commit.
`--guard test-coverage-check` and `--guard set-up-project` green; paste.

### Task 4 — The words

`templates/README.md`, `framework/DECISIONS.md`, `RELEASES.md`. Commit.
`--guard test-coverage-check`, `--guard framework-integrity`, `--guard host-neutral`,
`--guard operator-page-closeout` (each if it exists; else say so); paste.

### Task 5 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` in the background (about 8
   minutes; paste the last lines, and the `unwatched-endpoint` line), then
   `git diff --stat origin/main...HEAD` (paste; every file in *File Structure*).
2. Append a handover report under a level-2 heading named Handover report, with six
   sections: Task completion; Verification results, each command, its output, and the
   tool, version, operating system and architecture, never the computer's name; Scope,
   with the worktree path; Judgment calls; What the plan got wrong; Outstanding (the
   review record and the move to `shipped` are the specifying session's). Commit and
   `git push -u origin plan/new-work-stays-on-the-test-strategy`. Do not open a pull
   request.
