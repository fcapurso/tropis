# A project set up from a copy without tags still records which Tropis it holds — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** setup never records a version or a source `/update` cannot use without saying
so, and takes both when it is told them; `/update` asks for the version a project holds
when its record says `unknown`, and for the source when the recorded one is a folder
that no longer exists, instead of refusing.

**Backlog item:** `setup-records-a-real-version-and-source` in `feature-catalog.yaml`
(type bug). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a project set up from a copy without
tags or a remote can still be updated, because setup and `/update` ask for what they
cannot find.

**Model tier: Medium.** Every option, exit code and printed line is given verbatim; the
executor writes the shell and JavaScript and the tests listed, against the existing
helpers.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check the command changes owe, moves the backlog item to `shipped` on this
branch and merges. Stop after Task 5. Do not open a pull request, edit
`feature-catalog.yaml` or merge.

**No manual check is owed:** nothing has a screen; the guards drive both scripts.

## Why

One adopter set its project up from a copy of Tropis that was not a git checkout.
`scripts/set-up-project.sh` then wrote `"version": "unknown"` and, for the source, the
copy's own folder, a temporary one. Its first `/update` stopped at once:
`update.mjs fetch` read `unknown` as a version and refused it (`held version "unknown"
is not a version like vX.Y.Z.`, exit 1, which `commands/update.md` treats as "show the
message and stop"). The version had to be worked out by comparing files and the record
fixed by hand. `take-version.mjs` and `check-version.mjs` already accept
`--from <version>` for a record with no usable version; nothing told `/update` to ask
for one and pass it.

## What the specifying session verified on 2026-12-10, against `origin/main` at `1db10bd`

- `scripts/set-up-project.sh` (168 lines) takes `<project-root> [<display name>]`,
  refuses before writing when anything it would write is present, and ends with:
  `version=$(git -C "$BP" describe --tags --always 2>/dev/null || true)`, `unknown`
  when empty; `framework_source` = `git -C "$BP" remote get-url origin`, else
  `$(cd "$BP" && pwd -P)`; then `node "$PROJECT/.tropis/scripts/record-installed.mjs"
  "$version" "$framework_source"`. `--always` makes a copy that is a git repository with
  no tag record a bare commit hash, which `/update` refuses just as it refuses `unknown`.
- `scripts/record-installed.mjs <version> [source]` writes `.tropis/installed.json`
  through `recordOf(root, version, source)` (`scripts/installed-files.js`), which omits
  `source` when it is `undefined` and keeps key order `version, source, files`.
- `scripts/update.mjs fetch [vX.Y.Z] [--source <s>]`: no source → exit 2 with
  `NO_SOURCE`; `parseVersion(record.version)` null → `fail(...)`, exit 1. It prints one
  JSON object `{ source, clone, held, target, breaking, steps, unread }`. No exit 3 is
  used.
- `scripts/take-version.mjs` and `scripts/check-version.mjs` take `--from <version>`
  and use it when the record holds no usable version (take-version around line 346).
- `commands/update.md` Stage 2 handles exit 2 by asking for the source; Stage 3 runs
  `node <clone>/scripts/check-version.mjs .`; Stage 5 runs
  `node <clone>/scripts/take-version.mjs . [--accept-breaking]`.
- `commands/bootstrap.md` Stage 2 and the root `bootstrap.md` Step 2 run
  `bash "$BP"/scripts/set-up-project.sh <project-root> "<display name>"`. Both Stage 1s
  already ask for the blueprint URL.
- `guards/set-up-project.test.js` has `records every shipped file at version unknown`
  (a copy with no `.git`; asserts keys `['version', 'source', 'files']`),
  `records the checkout origin as the source`, `records the checkout path when the
  checkout has no origin`, and a `blueprintCopy({ withGit })` helper.
  `guards/update.test.js` has `project({ version, source })`, `bareSource()`, `run(dir,
  ...args)` and `NO_SOURCE`.
- Callers that set up from a copy with no `.git` and must keep working:
  `take-version.mjs` `buildVersion` (a `git archive` extract) and the self-check's
  composed project. Setup must therefore never refuse for want of a version.

## Decided by the specifying session

- **Setup still succeeds when it cannot tell; it says so instead.** Refusing would break
  the two callers above. It records `unknown` as today (the record keeps its shape) and
  prints a line naming what to do. `/bootstrap` then asks the developer and records the
  answer with `record-installed.mjs` before anything is pruned, so the fingerprints are
  still the shipped ones.
- **A version is a tag `v*`, or nothing.** `git describe --tags --match 'v[0-9]*'`
  without `--always`: on a tagged release it prints the tag, past one it prints
  `vX.Y.Z-n-gHASH`, which `parseVersion` accepts (it sorts after vX.Y.Z). A bare hash is
  never recorded.
- **Setup suggests, never decides, a version.** Its line names the newest
  `## [x.y.z] — date` heading of the copy's `RELEASES.md` as the one the copy's notes
  last released. A copy taken between releases holds more than that, so the developer
  confirms it.
- **The source falls back to the copy's folder only when that folder is a git
  repository**, which `git ls-remote` can read. A folder that is not one is never
  recorded: the record then has no `source` key, and `/update` already asks (exit 2).
- **`/update` asks for the held version on a new exit 3**, run again with
  `--held vX.Y.Z`, and passes `--from <held>` to the check and the take. A recorded
  source that is a local path that no longer exists is treated as no source, exit 2, with
  its own line.
- **Options are flags on the existing commands**, not new commands: `set-up-project.sh
  ... --version vX.Y.Z --source <url or path>`, `update.mjs fetch ... --held vX.Y.Z`.
- **Wording, verbatim** (`<…>` filled in):
  - setup, refused before writing anything, exit 1:
    `set-up-project: --version <value> is not a version like vX.Y.Z.` and
    `set-up-project: --version needs a value.` / `set-up-project: --source needs a value.`
    and, for an unknown option, `set-up-project: unknown option <opt>.`
  - setup, no version found, on stderr, after the record is written, exit still 0:
    `set-up-project: no version recorded — <copy> has no release tag. Its release notes last released v<x.y.z>. Record the version it holds: node .tropis/scripts/record-installed.mjs <version> [<source>]`
    where the middle sentence is left out when `RELEASES.md` is absent or has no dated
    heading, and `<copy>` is `$BP`.
  - setup, no source found, on stderr, exit still 0:
    `set-up-project: no source recorded — <copy> is not a git repository and has no origin. Record where Tropis comes from: node .tropis/scripts/record-installed.mjs <version> <source>`
  - update, no usable held version and no `--held`, exit 3, stdout empty:
    `update: no version recorded (.tropis/installed.json says <JSON of record.version>). Run again with --held <the version this project holds, like vX.Y.Z>.`
  - update, `--held` not a version, exit 1: `update: --held <value> is not a version like vX.Y.Z.`
    and `update: --held needs a version.`
  - update, recorded source is a missing local path, exit 2, stdout empty:
    `update: the recorded source <source> no longer exists. Run again with --source <where Tropis comes from>.`

---

## Delivers

setup-records-a-real-version-and-source

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-setup-version -b plan/setup-records-a-real-version-and-source origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Change an
  existing test's expected text only where this plan changes the line it asserts.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan:** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as in the backlog item)

1. Setup records the version and source it is given with `--version` and `--source`,
   and refuses, changing nothing, a `--version` that is not like vX.Y.Z.
2. Setup from a copy with no release tag records no bare commit hash, and says on stderr
   that it recorded no version, naming the copy's last released version from its notes
   and the command that records one; from a copy that is not a git repository and has
   no origin, it records no source and says so.
3. `/update`'s helper asks for the held version (exit 3) when the record's version is
   unknown or not like vX.Y.Z, and goes on with `--held`; it asks for the source
   (exit 2) when the recorded source is a folder that no longer exists.
4. `/bootstrap` asks the developer for what setup could not find and records it, and
   `/update` asks for the held version and passes it to the check and the take.
5. Tests cover 1 to 3.

Tag each test that covers a criterion with a comment
`// covers unit: setup-records-a-real-version-and-source#<n>` (criteria 1–3; the setup
and update guards spawn real git and count as `integration` — use `integration` for
those). The catalog guard refuses a criterion number past 5.

## File Structure

| Path | Change |
|---|---|
| `scripts/set-up-project.sh` | Modify: `--version`/`--source` options, version by tag only, source fallback only for a git repository, the two stderr lines, usage comment |
| `guards/set-up-project.test.js` | Modify: the `unknown` case and new cases for Task 1 |
| `scripts/update.mjs` | Modify: `--held`, exit 3, missing local source, header comment |
| `guards/update.test.js` | Modify: cases for Task 2 |
| `commands/update.md` | Modify: Stage 2 exit 2 and exit 3, `--from` in Stages 3 and 5 |
| `commands/bootstrap.md` | Modify: Stage 2 |
| `bootstrap.md` | Modify: Step 2 |
| `RELEASES.md` | Modify: one line under Unreleased |

## Task 1 — setup takes, finds or asks

In `scripts/set-up-project.sh`:

1. Before `PROJECT=...`, parse the arguments: positional `<project-root>` and optional
   `<display name>` as today, plus `--version <v>` and `--source <s>` anywhere after the
   script name. Refuse (exit 1, wording above) a missing value, an unknown `--` option,
   and a `--version` not matching `^v[0-9]+\.[0-9]+\.[0-9]+$` — all before any check
   that reads the project, so nothing is written. Keep the `usage:` message for a
   missing project root. Update the usage comment and the header to name both options.
2. Version: the `--version` value; else
   `git -C "$BP" describe --tags --match 'v[0-9]*' 2>/dev/null` (no `--always`); else
   `unknown`.
3. Source: the `--source` value; else the origin URL; else `$(cd "$BP" && pwd -P)` only
   when `git -C "$BP" rev-parse --git-dir` succeeds **and** `$BP` is that repository's
   top level (a copy nested in another repository is not the copy's own repository);
   else none — call `record-installed.mjs` with the version alone.
4. After the record is written and before the closing `echo`s, print each stderr line
   above that applies. The "last released" version: the first line of `$BP/RELEASES.md`
   matching `^## \[[0-9]+\.[0-9]+\.[0-9]+\] — `, as `v` plus the bracketed numbers.

Tests in `guards/set-up-project.test.js`, using `repository`, `runSetup`,
`blueprintCopy` and `git` as the neighbouring tests do:

- Rename and change `records every shipped file at version unknown`: keys are now
  `['version', 'files']` (no source), stderr contains `no version recorded` and `no
  source recorded`, and the exit is 0. Keep its fingerprint assertions.
- a (#1): `runSetup(dir, '--version', 'v9.8.7', '--source', 'https://example.test/t.git')`
  → record version `v9.8.7`, source that URL. With a display name before the options as
  well, the name still reaches `.tropis/project.json`.
- b (#1): `--version 9.8.7` → exit 1, the exact refusal line, and `git status
  --porcelain` in the project prints nothing.
- c (#2): a `blueprintCopy()` (git, no tag) → version `unknown`, not a hash; stderr has
  the exact `no version recorded` line, including `Its release notes last released
  v<x.y.z>.` computed from the copy's `RELEASES.md` — `blueprintCopy` does not copy
  `RELEASES.md` today, so write a small one into the copy in this test
  (`## [Unreleased]` then `## [1.2.3] — 2026-01-01`) and expect `v1.2.3`.
- d (#2): the same copy tagged `v1.2.3` (an annotated or light tag on its commit) →
  version `v1.2.3` and no `no version recorded` line.
- Keep `records the checkout path when the checkout has no origin` passing unchanged.

## Task 2 — `/update`'s helper asks

In `scripts/update.mjs`:

1. `parseFetch` accepts `--held <v>`; refuse a missing value and a value `parseVersion`
   rejects, with the lines above (exit 1).
2. In `fetchRelease`, after the source is chosen and before the version check: when the
   source came from the record (not `--source`) and is a local path — it contains no
   `://` and does not match `/^[^/\\]+:/` (an scp-like `host:path`), except that a
   Windows drive path `/^[A-Za-z]:[\\/]/` is a local path — and
   `existsSync(resolve(root, source))` is false, exit 2 with the line above.
3. `held` is `--held` when given, else `record.version`. When it does not parse and no
   `--held` was given, exit 3 with the line above. Everything after is unchanged and the
   JSON's `held` is the chosen value.
4. Update the header comment's usage line and add one sentence on exits 2 and 3.

Tests in `guards/update.test.js`, with `project`, `bareSource`, `run`:

- e (#3): `project({ version: 'unknown', source: bare })` → `fetch` exits 3, stdout
  empty, stderr exactly the line with `"unknown"`.
- f (#3): the same with `--held v0.4.0` → exit 0, `held` `v0.4.0`, target the highest
  tag; discard the clone as the neighbours do.
- g (#3): `--held 0.4` → exit 1, the exact line.
- h (#3): `project({ version: 'v0.4.0', source: <a path under a fresh temp folder that
  does not exist> })` → exit 2, stdout empty, the exact line.
- i: a recorded source `git@example.test:t.git` is not treated as a path (the test only
  checks it does not exit 2 with the "no longer exists" line; it will fail listing tags,
  exit 1).

## Task 3 — the commands ask

1. `commands/update.md` Stage 2: rewrite the **Exit 2** paragraph to cover both cases
   (no source recorded, or the recorded one no longer exists): ask where the project's
   framework comes from, suggest the URL they cloned Tropis from, run again with
   `--source`, do not invent a source. Add an **Exit 3** paragraph: the record names no
   version the helper can use; ask the developer which Tropis version the project holds;
   if they do not know, suggest the newest `## [x.y.z]` heading of the release notes in
   the copy they set it up from, if they still have it, and say a copy taken between
   releases holds more than that; never guess one by comparing files yourself; run
   again with `--held <that version>` (with `--source` too if given). Then say that when
   the helper was run with `--held`, Stage 3 and Stage 5 pass `--from <held>`: show it
   in both code blocks as an optional part (`[--from <held>]`) with one sentence each.
2. `commands/bootstrap.md` Stage 2: show the command with
   `[--version vX.Y.Z] [--source <blueprint URL>]`, pass `--source` with the blueprint
   URL Stage 1 asked for when it is a URL. Add a paragraph: when setup prints `no
   version recorded` or `no source recorded`, ask the developer which version this copy
   is (suggesting the one setup names) and where Tropis comes from, then run
   `node .tropis/scripts/record-installed.mjs <version> <source>` from the project root
   before pruning or editing anything, because it fingerprints the installed files as
   they are. Do not invent either.
3. Root `bootstrap.md` Step 2: the same, in that file's own words and layout.

## Task 4 — release note

Under `## [Unreleased]` in `RELEASES.md`, add one line in the style of the lines there,
for the people who set up and update projects: setup takes `--version` and `--source`,
says when it could not tell either, and `/update` asks for the version a project holds
instead of refusing.

## Task 5 — check and hand over

1. `bash scripts/check-blueprint.sh --guard set-up-project` and `--guard update` from
   committed `HEAD` (commit first), then the full `bash scripts/check-blueprint.sh`.
   All green.
2. Write the handover report at
   `docs/superpowers/handovers/2026-12-10-setup-records-a-real-version-and-source.md`
   in the layout of the other files in that folder (read one first): what was done,
   each criterion with the test that covers it, the check runs, decisions taken, and the
   source worked from. Commit it. Push the branch. Stop.

## Traps

- `set -euo pipefail` is on: a `git describe` that finds nothing exits non-zero, so keep
  `|| true` on every probe whose failure is an answer.
- A display name may start with `--`? No: treat any argument starting `--` as an option.
  A display name is the second positional argument.
- `blueprintCopy` copies only `rules framework commands scripts guards templates`; the
  copied setup script reads `$BP/RELEASES.md`, so a missing file must not fail setup.
- The test for a missing project root exists; keep `usage:` in that message.
- `recordOf` drops `source` only when it is `undefined`: call `record-installed.mjs` with
  one argument, never with an empty string.
- Keep `guards/check-version.test.js` green: it edits `scripts/set-up-project.sh` text by
  pattern (`addOutputIgnore`, around line 155, and line 218). Read those before editing
  the script and keep the lines they match.

## Handover report

### Task completion

- Task 1: done. `scripts/set-up-project.sh` takes `--version` and `--source` anywhere after
  the script name, refuses before reading the project, records only a `v*` tag (no
  `--always`), records a source only from `--source`, the origin, or the copy's own folder
  when that folder is its repository's top level, and prints the two stderr lines. Tests a
  to d and the changed `unknown` case are in `guards/set-up-project.test.js`.
- Task 2: done. `scripts/update.mjs fetch` takes `--held`, exits 3 for an unusable held
  version, exits 2 for a recorded local source that no longer exists. Tests e to i are in
  `guards/update.test.js`.
- Task 3: done. `commands/update.md` (Stage 2 exit 2 and exit 3, `--from` in Stages 3 and
  5), `commands/bootstrap.md` Stage 2 and `bootstrap.md` Step 2.
- Task 4: done. One line under Unreleased in `RELEASES.md`.
- Task 5: done as corrected: this report is appended to the plan, not a separate file.

### Verification results

Tool: Node v22.23.5, git 2.43.0, GNU bash 5.2.21, on Linux x86_64.

- `bash scripts/check-blueprint.sh --guard set-up-project`: `Tests: 28 passed, 28 total`,
  `Guard set-up-project passed against a clean composed project.`
- `bash scripts/check-blueprint.sh --guard update`: `Tests: 16 passed, 16 total`,
  `Guard update passed against a clean composed project.`
- `bash scripts/check-blueprint.sh --guard check-version`: `Tests: 19 passed, 19 total`,
  `Guard check-version passed against a clean composed project.`
- Full `bash scripts/check-blueprint.sh`, run after the commit that adds this report: `Self-check passed: every guard caught
  its defect, the clean baseline passed, and the framework repository's own guards passed.`
  (exit 0).

### Scope

Every file in the File Structure table changed: `scripts/set-up-project.sh`,
`guards/set-up-project.test.js`, `scripts/update.mjs`, `guards/update.test.js`,
`commands/update.md`, `commands/bootstrap.md`, `bootstrap.md`, `RELEASES.md`. Beyond the
table: this plan file (the report), and `docs/backlog-board/BOARD.md`, which the repository's
commit hook regenerated because the new tests cover criteria 1 to 3 (generated, not edited
by hand). Worktree: `../tropis-setup-version`, branch
`plan/setup-records-a-real-version-and-source`. Diff stat against `origin/main`: 10 files
changed including this plan file.

### Judgment calls

- Two existing tests in `guards/set-up-project.test.js` (the display-name test and `sets a
  project up in its own repository`) asserted an empty stderr from a setup run. A setup from
  an export with no tags now prints the two notices, so they assert that stderr holds no
  refusal (`nothing changed`) instead. Not a lowering: what they guard is that setup did not
  refuse.
- The local-path test for an scp-like source treats `host:path` as remote, as the plan says;
  a Windows drive path counts as local.
- `--version` refusal uses `grep -E` on the value, so it needs no new dependency.
- Sources worked from: none beyond this repository's own scripts and the plan.

### What the plan got wrong

- It put the handover in `docs/superpowers/handovers/`; corrected by the specifying session.
- It did not say that two existing tests assert an empty stderr from setup (see above).
- Criterion 4 (the commands ask) has no test; the plan lists tests for 1 to 3 only, so the
  board shows 4 and 5 as gaps.

### Outstanding

- The fresh-agent check the command changes owe, the backlog move to `shipped`, the pull
  request and the merge are the specifying session's, as the plan says.

## Review record

### Checks re-run

- `bash scripts/check-blueprint.sh --guard set-up-project` on the reviewer's fix commit:
  `Tests: 29 passed, 29 total`. `--guard update` was 16 passed in the handover and its
  files are unchanged since. Claude Code cloud session, node v22, git 2.43.0, Linux x86_64.
- Re-broke both guards in one throwaway commit (exit 3 back to exit 1 in `update.mjs`,
  `--match 'v[0-9]*'` back to `--always` in setup): `--guard update` gave
  `Tests: 1 failed, 15 passed, 16 total`, `--guard set-up-project` gave
  `Tests: 1 failed, 28 passed, 29 total`. The commit was dropped.
- `git diff --stat origin/main...HEAD`: the eight files of *File Structure*, this plan,
  and the bookkeeping files (`feature-catalog.yaml`, `docs/backlog-board/bands.yaml`,
  `docs/backlog-board/BOARD.md`). The whole self-check ran green in the handover and is
  re-run by the pull request's required check on the same commit.

### Found

Public exposure: read the diff for names, paths and hostnames; nothing.

- Setup took the version and origin of any repository the copy sat inside: a non-git copy
  nested in an unrelated tagged repository would record that repository's tag and origin.
  Fixed on the branch by the reviewer, mechanically: both probes now run only when the copy
  is its own repository's top level, as the plan already required for the path fallback,
  with a test (`takes no version or source from a repository the copy merely sits inside`).
- Fresh-agent check of the two commands (Claude Code subagent, Claude Opus 5.5, cloud
  session, Linux x86_64; `dispatch.mjs --tier Large` names no model in the container). Given
  only the commands, it set a project up from a non-git copy of this branch: setup printed
  both notices, naming v0.12.1; it asked for the version and source and recorded them with
  `record-installed.mjs v0.12.1 https://github.com/fcapurso/tropis.git` before pruning.
  Then, with the record set to `unknown` and a vanished folder, `/update`'s helper exited
  2 (`the recorded source /nonexistent/tropis-copy no longer exists`), then 3 (`no version
  recorded (.tropis/installed.json says "unknown")`), then 0 with `held` v0.12.1, and it
  named `--from v0.12.1` for the check and the take. It found what the change intended.
- The probe noted that `commands/bootstrap.md` said "Prune" before the paragraph saying to
  record first. Fixed on the branch by the reviewer: the prune sentence now follows it.

### Outstanding disposition

- The handover's outstanding items (fresh-agent check, move to shipped, merge) are done
  here.
- The probe's other notes are dropped: asking for the source before the version costs one
  extra question only for a project with both missing, which setup now prevents; the
  helper not suggesting a version itself is by design (setup suggests one, `/update` tells
  the agent where to look and never to guess).

### Learnings routed

- None generalise beyond this plan: the nested-copy case is specific to how setup finds
  its own repository.

### Merged because

Every criterion is met and tested or probed (4 by the fresh agent), both guards go red
without the change, and the two review fixes are small and declared above.
