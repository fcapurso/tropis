# Tropis's own coverage counts the scripts its guards start, and Tropis keeps its own coverage file — Implementation Plan

**Goal:** The unit stage's line and branch report of this repository, `coverage/unit/lcov.info`,
counts the scripts that guards run as child processes, using Node's own coverage
collection, and `docs/playbooks/test-coverage.yaml` lists every tracked path of this
repository so the installed check refuses a new script or guard that nothing marks.

**Backlog items:** `tropis-coverage-counts-child-processes` (improvement, two criteria) and
`tropis-keeps-its-own-coverage-file` (chore, one criterion), one bundle, one team member.

**One plan:** what becomes true is one sentence: this repository measures itself the way it
asks an adopter to, honestly and with every path marked.

**Model tier: Small.** Built, not dispatched: this is the one exception the workflow allows,
a change whose result can be stated only by producing it. The specifying session measured
the approach on this repository's guards before writing a line of the plan (below), built
it, and sends it to a fresh agent to review.

**Merge authority: parent review.** The specifying session writes the review record, moves
both items to `shipped` and merges, after the fresh reviewer.

**Manual check owed:** none. Nothing here has a screen.

**What the specifying session verified on 2026-12-21, against `origin/main` at `cb91f29`
(git 2.43.0, node v22.23.5, Linux x86_64, in a Claude Code cloud session):**

- `pipeline/unit.sh` runs `scripts/check-blueprint.sh` with `COVERAGE` set, and
  `scripts/check-conformance.sh` then asked Jest for `--coverage --coverageProvider=v8`
  on the clean baseline only. The report held two files for one guard run, because the
  guards import `scripts/` from Jest's root folder and run the shipped copies, in
  `.tropis/scripts/` of a temporary project, as child processes.
- Node writes raw V8 coverage for every process, children included, into the folder
  `NODE_V8_COVERAGE` names. For one guard (`merge-token`), 188 files were written, the
  child copies at `.../.tropis/scripts/<name>` and the guard's own loads at
  `<root>/scripts/<name>`.
- Merging those with `@bcoe/v8-coverage` and converting with `v8-to-istanbul` gave
  `merge-token.mjs` 580 of 599 lines, against 421 of 599 from Jest alone.
- Both libraries, `istanbul-lib-coverage`, `istanbul-lib-report` and `istanbul-reports` are
  already in the test tools the self-check installs from `templates/package-lock.json`
  (Jest depends on them), so no dependency is added to the tools every project installs.
- The whole self-check with the change: `COVERAGE=$PWD/coverage/unit bash pipeline/unit.sh`
  ended `Self-check passed: …`; the converter printed `44 files, 8453 entries from 2237
  processes, 25 skipped`. The 25 are copies a planted defect changes, skipped on purpose.
- `scripts/check-conformance.sh` is not in `scripts/installed-scripts.txt`: it is not
  shipped, so no project is told about the change.
- The installed check `.tropis/scripts/test-coverage.mjs`, run from the root with an empty
  `paths` list, named 785 tracked files with no entry; the file below lists them with
  folder patterns and it then prints `every listed entry matches what the readers find`.
  The pipeline's framework stage runs `npm --prefix .tropis test`, which includes the
  installed guard `test-coverage-file` that runs this check on every run.

**Decided by the specifying session:**

1. **Node's collection, Jest's libraries.** Jest's `--coverage` is dropped from the
   baseline; the report is written by `istanbul-reports`' LCOV writer from the raw files,
   which is what Jest's own reporter does. It is still an LCOV file, in `coverage/unit/`,
   kept as the run's artifact. (Criterion 2 read this way; the alternative, merging Jest's
   LCOV with the children's, was rejected in FW-134.)
2. **The converter is this repository's, in `.github/scripts/`,** next to `rule-budget.mjs`,
   not under `scripts/`: nothing ships to projects.
3. **A copy that differs from the source is skipped and named,** never mapped onto source
   it does not match: the module's whole-file range must be as long as the source.
4. **Files nothing loaded are listed with every line uncovered,** as Jest listed them.
5. **Test coverage file marks:** installed release folders `none` (they change only by
   installing a release); `scripts/` and `.github/scripts/` `automated: guards/`; rules,
   framework documents and commands `manual` (the fresh-agent check, as the test strategy
   page says); shipped workflows `manual` (they run for real only on GitHub).
6. **No release note and no user documentation:** adopters are unaffected.

## Delivers

tropis-coverage-counts-child-processes
tropis-keeps-its-own-coverage-file

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-coverage -b plan/tropis-coverage-counts-child-processes origin/main` |

## Global Constraints

- **Edit only the files the File Structure table names.** Touch nothing under `.claude/`
  or `.tropis/`.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Nothing is shipped.** `scripts/installed-scripts.txt` and `templates/` do not change.

## Traps

- A guard that runs a shipped script runs a copy in a temporary project, so a raw entry's
  path is not the source file's: the converter maps by folder (`scripts` or `hooks`) and
  name, and checks the length.
- `NODE_V8_COVERAGE` set to an empty string is not the same as unset: the baseline passes
  it only when `COVERAGE` is set.
- The converter takes its libraries from the self-check's test tools (`--tools`, the
  current folder's `node_modules` by default); a guard run from a folder without them
  fails to load.
- A passing `--guard` run does not prove the report: run `COVERAGE=$PWD/coverage/unit bash
  pipeline/unit.sh` once and read `coverage/unit/lcov.info`.

## Test levels

- `unit`: `guards/v8-coverage-lcov.test.js` proves the converter on invented scripts: a child
  copy is counted, several runs add up, a differing copy is skipped, an unloaded file is
  listed uncovered, and the command line writes `lcov.info`. The installed guard
  `test-coverage-file` checks the coverage file on every run of the framework stage.
- `integration`: `pipeline/unit.sh` itself, run with `COVERAGE` set, which is how the
  report in the pull request's run was produced.
- `sanity`, `end-to-end`, `by hand`: none; nothing is deployed and nothing has a screen.

| Criterion | Test |
|---|---|
| Child processes' scripts are in the report (item 1, 1) | `guards/v8-coverage-lcov.test.js`, `counts a script a guard ran as a child process, from its copy in a project` |
| The report stays an LCOV file in `coverage/unit/` (item 1, 2) | the same file, `the command line prints what it counted…`, and the unchanged artifact upload in `.github/workflows/tropis-pipeline.yml` |
| The coverage file lists every tracked path and the installed check passes (item 2, 1) | the installed guard `test-coverage-file`, run by `npm --prefix .tropis test` in every pipeline run |

## File Structure

| File | Change |
|---|---|
| `.github/scripts/v8-coverage-lcov.mjs` | new: raw V8 coverage to `lcov.info` |
| `guards/v8-coverage-lcov.test.js` | new: six cases |
| `scripts/check-conformance.sh` | the clean baseline writes raw V8 coverage and calls the converter, in place of Jest's coverage options |
| `pipeline/unit.sh` | its comment says what the report counts |
| `docs/playbooks/test-coverage.yaml` | new: every tracked path marked |
| `docs/playbooks/test-strategy.md` | one paragraph on the unit report |
| `framework/DECISIONS.md` | FW-134, and FW-084 marked amended |
| `feature-catalog.yaml` | both items move to shipped (the specifying session) |
| `docs/backlog-board/bands.yaml` | both items leave the bands (the specifying session) |
| `docs/superpowers/plans/2026-12-21-tropis-coverage-counts-child-processes.md` | this plan, the handover report and the review record |

Doc closeout: the decision record and the test strategy page change in this plan. The
operator guide, the user documentation and the release notes do not: no project is told
anything new. No rule, framework document or command changes, so no fresh-agent check of
instructions is owed; the fresh reviewer reads the code.

## Handover report

Built by the specifying session; there was no executor.

Tools: git 2.43.0, node v22.23.5, Linux x86_64.

### Task completion

Converter, its guard, the baseline's change, the coverage file, decision FW-134 and one
paragraph in the test strategy page, each as the File Structure table lists.

### Verification results

- `bash scripts/check-blueprint.sh --guard v8-coverage-lcov`: 8 tests passed.
- `COVERAGE=$PWD/coverage/unit bash pipeline/unit.sh`: the whole self-check passed and the
  converter printed `44 files, 8453 entries from 2237 processes, 25 skipped` (before the
  shebang fix; the number skipped falls by the shebang scripts).
- `node .tropis/scripts/test-coverage.mjs`: `Test coverage: every listed entry matches what
  the readers find.`; with an untested script and a top-level file added, it names both.

### Scope

The files of the File Structure table.

### Judgment calls

See *Decided by the specifying session*, 1 to 6, and the review's changes below.

### What the plan got wrong

The plan said the coverage file's folder patterns would catch a new script; they did not.
Scripts, guards and top-level files are now listed by name.

### Outstanding

Nothing.

## Review record

Pilot: dispatched
First review at: none; no executor pushed anything. The specifying session built the
change itself, as the plan's header says, because the approach had to be measured on the
guards to be written down, and a fresh agent reviewed it at `1253d7a`.
Findings at first review: 6, one line each below.
Subagent tokens: 116217 (one reviewer, Claude Code subagent on Opus)

Reviewed by a fresh subagent, then fixed and re-checked by the specifying session, in a
Claude Code cloud session: git 2.43.0, node v22.23.5, Linux x86_64.

### Checks re-run

- `bash scripts/check-blueprint.sh`, whole, at the fixed commit: `Self-check passed:
  every guard caught its defect, the clean baseline passed, and the framework repository's
  own guards passed.`
- `bash scripts/check-blueprint.sh --guard v8-coverage-lcov`: 8 tests passed, including the
  shebang case and the nothing-counted case the review asked for.
- `COVERAGE=$PWD/coverage/unit bash pipeline/unit.sh` at the first commit: the report held
  44 files and `merge-token.mjs` read 580 of 599 lines, against 421 from Jest alone.
- `node .tropis/scripts/test-coverage.mjs`: passes; with an untested script and a new
  top-level file added it names both.
- Public exposure: the diff was read for private material; nothing found.

### Found

1. Defect, fixed: FW-134 named paths in backticks that do not exist in a composed project,
   so `framework-integrity` failed on the clean baseline. Named in plain text now.
2. Defect, fixed: guards' own in-process coverage of scripts with a shebang line was skipped
   as differing, because Jest strips the line. The converter now accepts an entry short by
   that line and moves its offsets; a guard case feeds it one.
3. Defect, fixed: the coverage file's folder patterns and `**` meant a new script or guard
   was never refused. Scripts, guards and top-level files are listed by name and `**` is
   gone; checked by adding an untested script and file.
4. Worth fixing, fixed: marks that named a test which did not watch the path (the catalog,
   the test strategy page, user docs, `pipeline/`, the README folder) now name the one that
   does or say `manual` with the reason.
5. Worth fixing, fixed: a run that collected nothing read as an all-zero report. The command
   exits 1 when it counts nothing, and the baseline counts a failed `mktemp`.
6. Nit, not fixed: a copy of the same length as the source with other text is counted. No
   guard changes a copy that way; FW-134 says only length is compared.

### Tests changed

None. No existing test was edited; `guards/v8-coverage-lcov.test.js` is new.

### Learnings routed

None to a rule. For the delivery notes: a guard that reads a framework document's paths
(`framework-integrity`) only shows its failure in the whole self-check, since `--guard` runs
it against the composed project's installed copy; run the whole check when a decision names
a path.
