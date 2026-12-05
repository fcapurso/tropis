# The update check runs the project's own checks, and a release is tried here first — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `scripts/check-version.mjs` runs the project's own pipeline stage scripts — the
ones that need no running instance — in its scratch copy, once on the version the project
holds and once with the release taken and committed there, and says "not now" when the
release makes one of them fail. A new script, `.github/scripts/try-candidate.mjs`, tags
the commit about to be released `vX.Y.Z-rc.N`, runs that check from the tag against this
repository, and writes the result to `docs/verification-log.md`; this repository's
`/release` runs it before the notes commit.

**Backlog item:** `update-check-runs-the-projects-own-checks` in `feature-catalog.yaml`.
Read its acceptance criteria and the comment block above it before starting: the comment
is the evidence. On 2026-10-25, taking v0.4.2 into this repository, check-version said
*safe* because the installed checks passed in its scratch copy, and this repository's
own self-check then failed on the result: check-version runs only
`npm --prefix .tropis test`. On 2026-11-03 the specifying session tried check-version
from a scratch clone tagged `v0.9.0-rc.1` against this repository: it took any tag
sitting on `HEAD`, gave a verdict, and ran 159 checks, with no code change.

**One plan:** what becomes true is one sentence — a release that breaks a project's own
checks is caught by the update check, and every release of Tropis has been put through
that check on this repository first. The second half is the first use of the first.

**Model tier: Medium.** Behaviour, output lines and command text are specified below; the
executor writes the code and its tests against existing guards.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
probe of the `/release` block, moves the backlog item to `shipped` and merges. Stop after
Task 6; do not open a pull request, write a review record, edit `feature-catalog.yaml` or
merge.

**Decided by the specifying session while shaping** (the developer left these to it):

1. **The stages run are the ones that need no running instance:** the project's own
   framework-stage script `pipeline/framework.sh`, then `pipeline/sanity.sh`,
   `pipeline/unit.sh` and `pipeline/integration.sh`, whichever exist, each with
   `bash pipeline/<stage>.sh` from the scratch copy's root. Never `end-to-end` or
   `deploy`: end-to-end commonly runs against a deployed environment and deploy writes
   remote state, and the check writes nothing outside its scratch copy. Where
   `pipeline/end-to-end.sh` exists the report says it was not run and why. The stage
   scripts are run with `bash` directly rather than through `pipeline.mjs run`, so the
   same command runs before and after the take whatever the held release's `pipeline.mjs`
   offers, and so the framework stage does not run the installed suite a second time.
2. **The take is committed in the scratch copy before anything runs on it.** A stage may
   read committed content only — this repository's `pipeline/unit.sh` is the self-check,
   which exports `HEAD` with `git archive` — and the 2026-10-25 failure came from lines
   the take wrote into `.gitattributes`. The commit is the scratch copy's alone; the
   project is never written.
3. **A stage counts against the release only when it passed on the held version.** Stage
   scripts report pass or fail, not test names, so a stage that already failed on the
   held version is reported and not counted, as the suite's already-failing tests are.
4. **The candidate is tagged and the tag pushed by the try script, run by `/release`.**
   The shipped `/release` says an agent never tags; an rc tag is not a release (the
   framework ignores every tag that is not `vX.Y.Z`), and the criterion asks for no step
   left to the developer. This repository's `/release` says so in its own block. `v*` tags
   here cannot be updated or deleted, so each try takes the next free `N`, and the tag
   stays as the record of what was tried; the verification log says whether it passed.
5. **The try runs at Stage 5, after the version is confirmed and before the notes
   commit**, on `origin/main`'s commit. The tagged release commit then differs from the
   candidate only by `RELEASES.md` and `docs/verification-log.md`.
6. **A decision record, FW-093**, in `framework/DECISIONS.md`.

## Delivers

- `update-check-runs-the-projects-own-checks`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-update-check -b plan/update-check-runs-the-projects-own-checks origin/main` |

## Global Constraints

- **Edit the source, never the installed release** — with one exception:
  `.claude/commands/release.md`, and in it only the `notes-file` project-owned block. That
  block is this repository's own fill-in, which an update keeps. Do not edit any other
  file under `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test**; change an
  existing assertion only where this plan changes what it asserts.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names, and
  no email address in anything committed or in the handover. Name the adopting project
  only as `first-adopter`.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Make no write to GitHub.** No push, no tag pushed to `origin`, no pull request. The
  try script's tests use a local bare repository as `origin`.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.
- **Run `npm --prefix .tropis ci` in the worktree first.**

## File Structure

| File | Change |
|---|---|
| `scripts/check-version.mjs` | runs the stage scripts before and after the take; commits the take in the scratch copy; new report section; verdict counts a stage the release broke |
| `guards/check-version.test.js` | two new tests (Task 2) |
| `commands/update.md` | Stage 3: one paragraph saying the check runs the project's stages |
| `.github/scripts/try-candidate.mjs` | new: tags, tries and logs a release candidate |
| `guards/release.test.js` | tests for `try-candidate.mjs` and for the `/release` block (Task 4) |
| `.claude/commands/release.md` | the `notes-file` block only (Task 5) |
| `framework/DECISIONS.md` | FW-093 appended |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/superpowers/plans/2026-12-05-update-check-runs-the-projects-own-checks.md` | this plan; the handover report |

## Task 1 — `scripts/check-version.mjs`

Read the whole file first. The changes, in the order the run meets them:

1. **A stage runner.** Add `const STAGE_SCRIPTS = ['framework', 'sanity', 'unit', 'integration'];`
   and a function `runStages(clone)` that, for each name whose `pipeline/<name>.sh` exists
   in `clone`, runs `bash pipeline/<name>.sh` with `cwd: clone`, `timeout: undefined`
   (a project's checks take as long as they take, as `runSuite` already says) and the same
   environment `runSuite` builds (FRAMEWORK_ROOT and every `JEST_*` variable removed —
   factor that into one helper both use). It returns
   `{ name, passed: status === 0, output: tail(stdout + '\n' + stderr) }` per stage run,
   in that order. `run` from `take-version.mjs` is what runs it; check its signature for
   how `timeout` and `env` are passed.
2. **Baseline.** After the baseline `runSuite` and the existing "left changes" check,
   run `runStages(clone)` with the `.tropis/node_modules` link still present — so move the
   `rmSync` of that link to after the stages. Then put the scratch copy back as a fresh
   checkout would have it before the take: remove the link, `git checkout -- .` and
   `git clean -fd` in the clone (not `-x`: ignored output such as coverage folders may
   stay, and the take only refuses tracked or untracked-unignored changes). Keep the
   existing refusal for changes the *suite* left; it runs before the stages, as now.
3. **Commit the take.** After `acceptNewFiles`, run in the clone `git add -A` and then
   `git commit -q --no-verify -m "check-version: take <target>"` with the environment
   variables `GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`, `GIT_COMMITTER_NAME` and
   `GIT_COMMITTER_EMAIL` all set to `check-version` on that one call only (added to
   `process.env`, never replacing it). Skip the commit when `git status --porcelain`
   prints nothing. A failed commit is a refusal: return
   `{ status: 1, text: 'check-version: could not commit the take in the scratch copy: <first line of stderr>\n' }`.
4. **After.** After the existing post-take `runSuite`, run `runStages(clone)` again.
5. **Verdict.** A stage is *broken by the release* when it ran after the take and failed,
   and either passed on the held version or did not exist then. A stage that failed on
   both is *already failing*. The verdict is `not now` when the tests failed (as now) or
   any stage is broken by the release; `why` gains one line per broken stage:
   `the project's pipeline stage <name> failed against the release`.
6. **Report.** A new section, after *Tests against …* and before *Rules that change …*,
   titled `Pipeline stages against <target> in a scratch copy`, with one line per stage
   that ran on either side, in `STAGE_SCRIPTS` order:
   - `<name>: passed on <held> and on <target>`
   - `<name>: passed on <held>, failed on <target>`, followed by the stage's output tail
     after the take, each line indented by two more spaces
   - `<name>: failed on <target>; it did not exist on <held>`, followed by the same tail
   - `<name>: failed on <held> too, not counted against the release`
   - `<name>: passed on <target>; it did not exist on <held>`
   and, where `pipeline/end-to-end.sh` exists in the clone after the take, a last line
   `end-to-end: not run — it needs a running instance, and the check writes nothing outside its scratch copy`.
   A project with no stage scripts and no end-to-end script gets no section. The
   section is passed through `render` like the others; add it to every `render` call
   (empty where the run stopped early).
7. **The header docstring** says the check also runs the project's own pipeline stages
   that need no running instance, before and after the take, and commits the take in the
   scratch copy. Keep it short.

## Task 2 — `guards/check-version.test.js`

Add two tests to `describe('check-version.mjs')`, in the style of the first test (use
`inWorld`, `kept`, `w.release`, `bumpNext`, `SLOW`). Write them first and see them fail
against the unchanged script, then make Task 1 pass them.

**Test A** — `runs the project's stages before and after the take, and counts only the
ones the release broke`. Before `w.release`, write into `w.project` and commit with
`w.commit()`:

- `pipeline/unit.sh`: `test -z "$(git status --porcelain)"` — passes on a clean tree, so
  it passes after the take only if the take was committed.
- `pipeline/sanity.sh`: `! grep -q 'A line from the next version' .claude/commands/next.md`
  — passes before, fails once the release's `next.md` is taken.
- `pipeline/integration.sh`: `echo already broken; exit 1`.
- `pipeline/end-to-end.sh`: `touch '<w.parent>/end-to-end-ran'` with the real path
  written into the file.

Each starts with `#!/usr/bin/env bash`. Then `w.release('v0.2.1', bumpNext)` and
`kept(w, () => w.check('v0.2.1'))`. Assert: exit 0; the first line ends `is not now.`;
the output contains `the project's pipeline stage sanity failed against the release`,
`unit: passed on v0.2.0 and on v0.2.1`, `sanity: passed on v0.2.0, failed on v0.2.1`,
`integration: failed on v0.2.0 too, not counted against the release` and
`end-to-end: not run`; it does not contain `the project's pipeline stage integration
failed`; and `<w.parent>/end-to-end-ran` does not exist. Put
`// covers unit: update-check-runs-the-projects-own-checks#1, update-check-runs-the-projects-own-checks#2, update-check-runs-the-projects-own-checks#3`
on the line above the `it`.

**Test B** — `says safe when every stage the project has passes with the release`. Only
`pipeline/unit.sh` as above. Assert exit 0, the first line matches
`/is safe( with these steps)?\.$/`, and `unit: passed on v0.2.0 and on v0.2.1`.

`kept` asserts the project's files, status and `HEAD` are unchanged — that is criterion 1's
"leaves the project's own files as they were".

## Task 3 — `commands/update.md`

In *Stage 3 — Check*, after "Show the whole report, uncut. …", add one paragraph:

> The check also runs the project's own pipeline stages that need no running instance —
> `pipeline/framework.sh`, `sanity.sh`, `unit.sh` and `integration.sh`, whichever exist —
> once on the version the project holds and once with the release taken, in its scratch
> copy. It can take as long as those stages take in CI. Run it in the background where a
> command may be stopped sooner. A stage the release breaks makes the verdict `not now`.

## Task 4 — `.github/scripts/try-candidate.mjs` and its tests

Usage: `node .github/scripts/try-candidate.mjs <X.Y.Z>`, run from a checkout of this
repository with a clean tree. First line of the file: a comment saying it is this
repository's own, not shipped, tested by `guards/release.test.js`, in the style of
`.github/scripts/release.mjs`'s header. Export the pure parts; run `main()` only when run
directly (as `release.mjs` does).

Exported:

- `nextCandidate(tags, version)` — `tags` an array of tag names; returns
  `v<version>-rc.<N>` with `N` one more than the highest `N` among tags exactly matching
  `v<version>-rc.<N>` (escape the dots), or `1` when there is none. `v1.2.3-rc.2` and
  `v1.2.30-rc.9` with version `1.2.3` give `v1.2.3-rc.3`.
- `passed(output, status)` — true when `status === 0` and the first line of `output`
  ends with `is safe.` or `is safe with these steps.`.
- `entry({ date, tag, commit, output, passed })` — the log entry, exactly:

  ~~~markdown
  ### <date> — Release candidate <tag> taken by this repository (Setup)

  - **Change:** `<tag>` at `<first 7 of commit>`, tried with `scripts/check-version.mjs` from the tag against this repository at the same commit, by `.github/scripts/try-candidate.mjs`
  - **Result:** pass · or · fail — <the first line of output, or "the check printed nothing">
  - **Notes:** the check's report, as printed:

  ```text
  <output, trimmed>
  ```

  - **Closes:** none
  ~~~

  with **Result** reading `pass` or `fail — …`, not both. The inner fence is a plain
  triple backtick fence with `text`; the report never contains a triple backtick.
- `insertEntry(logText, entryText)` — inserts the entry directly after the line
  `## Entries` and one blank line, before the newest existing entry, keeping exactly one
  blank line between entries. Throws `Error('the log has no "## Entries" heading')` when
  absent.

`main(argv)`:

1. Version must match `^\d+\.\d+\.\d+$`; otherwise print usage on stderr, exit 2.
2. Root is `git rev-parse --show-toplevel` of the working directory; refuse (exit 1, one
   line starting `try-candidate:`) when `git status --porcelain` prints anything.
3. `git fetch -q origin --tags`, then `commit = git rev-parse origin/main`. A failure of
   either: exit 1 with one line.
4. `tag = nextCandidate(git tag --list, version)`.
5. Create the annotated tag locally, `git tag -a <tag> <commit> -m "Release candidate <tag>, tried on this repository"`,
   and push it, `git push -q origin refs/tags/<tag>`. On a refused push, delete the local
   tag, print `try-candidate: could not push <tag>: <first stderr line>`, exit 1, and write
   nothing. The tag goes up before the try so it names what was tried even if the try
   dies.
6. In a `mkdtempSync(join(tmpdir(), 'try-candidate-'))` folder, clone the root twice with
   `git clone -q --no-hardlinks <root> <dir>`: `tropis` and `project`. In `tropis`,
   `git checkout -q --detach <commit>` and `git tag <tag> <commit>` (a local lightweight
   tag, so check-version finds a tag on `HEAD`). In `project`,
   `git checkout -q -B main <commit>`.
7. Run `node <tmp>/tropis/scripts/check-version.mjs <tmp>/project` with `cwd` the
   tmp folder, no timeout, output captured (stdout then stderr, joined). Print the whole
   captured report once it ends.
8. Write `insertEntry(log, entry({...}))` to `<root>/docs/verification-log.md`, date
   today in UTC as `YYYY-MM-DD`. Remove the tmp folder in a `finally`.
9. Print `try-candidate: <tag> passed on this repository; the entry is in docs/verification-log.md`
   or `… failed …`, and exit 0 on pass, 1 on fail. It commits nothing.

Tests, in a new `describe('try-candidate')` in `guards/release.test.js`:

- `nextCandidate`: none → `rc.1`; the example above; a tag of another version ignored.
- `passed`: both safe first lines true; `is not now.` false; status 1 with a safe line false.
- `insertEntry`: into a log with two entries, the new one sits first under `## Entries`;
  missing heading throws.
- **The sequence**, one test running the script as a child process (`// covers unit:
  update-check-runs-the-projects-own-checks#4, update-check-runs-the-projects-own-checks#5`
  on the line above it). In a scratch folder: a bare repository `origin.git`; a working
  repository `repo` with `docs/verification-log.md` holding the template's
  `## Entries` heading and one entry, and a fake `scripts/check-version.mjs` that writes
  `process.argv[2]` and the output of `git -C <its own checkout> tag --points-at HEAD` to
  a file whose absolute path is written into the fake, then prints
  `check-version: <path> holds v0.1.0; taking v0.2.0-rc.1 is safe.`; and a copy of
  `.github/scripts/try-candidate.mjs`. Give the scratch repositories their own identity
  with `-c user.name=t -c user.email=t@t` in the test's git calls and run the script with
  `GIT_CONFIG_GLOBAL` pointing at a file in the scratch folder that sets
  `user.name`/`user.email` (the rule in `.claude/rules/harness-scripts.md`: isolate in the
  test's environment, never in the script). Push `main` to `origin`, tag `v0.2.0-rc.1`
  there already, then run the script with version `0.2.0`. Assert: exit 0;
  `git ls-remote --tags origin` lists `refs/tags/v0.2.0-rc.2` pointing at `main`'s commit
  (the annotated tag's peeled `^{}` line); the fake saw `v0.2.0-rc.2` on its `HEAD` and
  was given a project path that is not `repo`; the log's first entry under `## Entries`
  names `v0.2.0-rc.2` with `**Result:** pass`; `repo` has no new commit. Then make the
  fake print `… is not now.` and exit 0, commit and push that change, run again, and
  assert exit 1, tag `v0.2.0-rc.3`, and a `fail —` entry above the first.

**The `/release` block**, a second new `describe('this repository\'s /release')`: read
`.claude/commands/release.md` only where it exists: declare the describe with
`const describeIf = existsSync(path) ? describe : describe.skip;`. Assert,
inside the `notes-file` block (use `blocks` from `scripts/installed-files.js` as the file
already does elsewhere, or a regex between its begin and end markers): it names
`.github/scripts/try-candidate.mjs`, `docs/verification-log.md` and
`Tried on this repository`, and `.github/scripts/try-candidate.mjs` exists. Put
`// covers unit: update-check-runs-the-projects-own-checks#4` above the `it`.

## Task 5 — `.claude/commands/release.md`, the `notes-file` block

Append to the end of the block's existing bullet, inside the block (it is wrapped at 88
columns like the rest; keep its two-space continuation indent), these sentences verbatim:

```
  Before the promote, once the version is worked out, try the candidate on this
  repository: `node .github/scripts/try-candidate.mjs <version>`, in the background,
  since it runs the self-check twice. It tags `origin/main`'s commit
  `v<version>-rc.<N>` and pushes that tag: the one tag this command makes, which marks
  what was tried and is never a release. It runs that tag's
  `scripts/check-version.mjs` against this repository at the same commit, and writes the
  result to `docs/verification-log.md` naming the tag. On exit 0, add the line
  `Tried on this repository: v<version>-rc.<N>, passed` directly above the
  `Checked on staging` line, and commit the log entry with the notes. On exit 1, show
  its report, commit the log entry alone with the subject
  `docs(verification): candidate v<version>-rc.<N> failed on this repository`, land it
  as Stage 1b lands a README commit, give the hold back, and stop: the release waits for
  a fix, and the next try takes the next number. On any other exit, show its line and
  stop.
```

## Task 6 — decision, notes, verification, then the handover report

**FW-093**, appended to `framework/DECISIONS.md` after FW-089, in its shape (Date line
`**Date:** 2026-12-05 · **Status:** Accepted.`, then Decision, Context, Alternatives
considered, Consequences). Title: `The update check runs the project's own stages, and a
release is tried on this repository first`. Decision: the five decisions numbered 1–5
above, in prose. Context: the 2026-10-25 evidence and the 2026-11-03 trial, from the top
of this plan. Alternatives considered: running the stages through `pipeline.mjs run`
(rejected: the framework stage would run the installed suite twice, and the held
release's script decides what runs); running end-to-end too (rejected: it needs a
running instance and may write to a deployed one); an untagged try (rejected, 2026-11-03:
a code change, and no lasting name for the commit tried); a sandbox project deployed from
`main` and an environment per pull request (rejected while shaping: synthetic and kept
up by someone; a real adopter beats it). Name no file under `docs/` in backticks.

**RELEASES.md**: under `## [Unreleased]`, replace `_Nothing yet._` with a heading
`### What you can now do` and one bullet, two sentences at most, saying that before you
take an update its check now also runs your own pipeline stages (`pipeline/framework.sh`,
`sanity.sh`, `unit.sh`, `integration.sh`) on your current version and on the new one, and
says "not now" when the new release makes one fail. The release drafts the summary later.

Run each check from the worktree, after committing. Paste each command and its output into
the handover, with the tool versions and `uname -sm`.

1. The two guards alone, each with `bash scripts/check-blueprint.sh --guard check-version`
   and `bash scripts/check-blueprint.sh --guard release`. Passes: every test passes, the
   new ones among them. Fails: any failing test — fix and run again. The `/release`
   describe is skipped there, since the export has no `.claude/`; so also run
   `node --experimental-vm-modules .tropis/node_modules/.bin/jest --rootDir . --config templates/framework-jest.config.js guards/release.test.js`
   from the worktree, or whatever form of that runs it from the full checkout, and
   report the command you used. Passes: the `/release` describe runs and passes.
2. `bash scripts/check-blueprint.sh`. Passes: it ends reporting success with exit 0.
   Fails: it names a failing guard — fix and run again; a failure you cannot attribute to
   this plan's files, report under Outstanding and stop.
3. `npm --prefix .tropis test`. Passes: exit 0.
4. Scope: `git diff --stat origin/main...HEAD` lists only files in the File Structure
   table, `feature-catalog.yaml` not among them.
5. A red check: revert your `scripts/check-version.mjs` commit in a throwaway commit
   (`git revert --no-edit <the commit>`), run the check-version guard as in check 1, see
   Tests A and B fail, then `git reset --hard HEAD~1`. Quote the failing test names.
6. One real run, by hand, to show the stages run on this repository: from a scratch
   clone of the worktree's `HEAD`, tagged locally `v0.12.1-rc.1`, run
   `node <scratch>/scripts/check-version.mjs <a second scratch clone of HEAD>`. This
   runs the self-check twice and can take 20 minutes or more: run it in the background.
   Quote its first line and its *Pipeline stages* section. Passes: the section shows
   `unit: passed on v0.12.0 and on v0.12.1-rc.1`. A different result is a finding for the
   handover, not a reason to change code beyond this plan; report it under Outstanding.
   Never push that tag.

Then append `## Handover report` to this plan with the six sections `rules/planning.md`
names (Task completion, Verification results, Scope — with the worktree path —, Judgment
calls, What the plan got wrong, Outstanding), commit it, and run checks 1 to 4 again on
that commit, recording the second run too.

## Traps

- **`.claude/commands/release.md` is under `.claude/`**, which every other plan forbids.
  It is the one exception here, and only its `notes-file` block. `framework-commit-check.sh`
  may speak on the commit, saying a command edit needs a commit body: give it one.
- **The check-version tests are slow** (each world runs the suite twice); keep the new
  stage scripts to one line each so they add seconds, not minutes, and keep `SLOW`.
- **The scratch copy's commit must not need the developer's identity**, and the script
  must not set `GIT_CONFIG_*` or `HOME` on its own git calls (harness-scripts rule). The
  four `GIT_*_NAME`/`EMAIL` variables on the one commit call add an identity and switch
  nothing off. Their value is `check-version`, not an address: the private-material guard
  refuses unlisted email addresses in committed files.
- **The baseline's cleanup runs after the stages and before the take.** A stage that
  writes into a tracked file or leaves an untracked unignored file would otherwise make
  the take refuse a dirty tree.
- **`framework-integrity`** fails the self-check on a backticked path under `docs/`,
  `scripts/` or `.claude/` in a framework document that does not exist. FW-093 is in a
  framework document: every such path it names must exist.
- **A colon followed by a space inside an unquoted backlog value breaks the YAML** — not
  yours to edit here, but do not copy criterion text into YAML anywhere.

## Handover report

### Task completion

- **Task 1** — done, `scripts/check-version.mjs` (commit `2466fde`).
- **Task 2** — done, Tests A and B in `guards/check-version.test.js`, committed first
  (`5d35df9`) and seen red against the unchanged script before Task 1.
- **Task 3** — done, `commands/update.md` (`7410cd4`).
- **Task 4** — done, `.github/scripts/try-candidate.mjs` and the two new describes in
  `guards/release.test.js` (`d0c683b`).
- **Task 5** — done, the `notes-file` block of `.claude/commands/release.md` only,
  verbatim (`d11d89d`).
- **Task 6** — FW-093 and the release-notes bullet (`862e887`), the checks below, and
  this report.

### Verification results

Run with Node v22.23.5, npm 10.9.9, Jest 30.5.2 (the self-check's), git 2.43.0, on Linux
x86_64. First run on `862e887`; the second run, on this report's commit, is recorded at
the end of this section.

1. **The two guards alone.**
   `bash scripts/check-blueprint.sh --guard check-version` →
   `Tests: 19 passed, 19 total` / `Guard check-version passed against a clean composed project.`
   (exit 0; the two new tests among the 19).
   `bash scripts/check-blueprint.sh --guard release` →
   `Tests: 1 skipped, 102 passed, 103 total` / `Guard release passed against a clean composed project.`
   The skipped one is the `/release` describe: the export has no `.claude/`.
   The command the plan gave for the full checkout,
   `node --experimental-vm-modules .tropis/node_modules/.bin/jest --rootDir . --config templates/framework-jest.config.js guards/release.test.js`,
   does not run here: Jest stops with `Could not find a config file based on provided
   values`, and from a folder that does find the config the guards fail to load as
   ES modules, since the repository root has no `package.json` saying `"type":"module"`.
   So it ran the way the self-check stages its full copy: a scratch script that
   checks HEAD out with `git read-tree` and `git checkout-index -a` into a temporary
   folder (`.claude/` included), writes `{"type":"module"}` as its `package.json`, copies
   `templates/framework-jest.config.js` to `jest.config.js`, links `.self-check/node_modules`,
   and runs `node --experimental-vm-modules node_modules/.bin/jest --config <copy>/jest.config.js guards/release.test.js -t "try-candidate|this repository"`
   → `Tests: 98 skipped, 5 passed, 103 total`: the four `try-candidate` tests and the
   `/release` describe ran and passed.
2. **Self-check.** `bash scripts/check-blueprint.sh` → exit 0 in 7 min 48 s, ending
   `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
3. **Installed checks.** `npm --prefix .tropis test` → exit 0,
   `Test Suites: 14 passed, 14 total`, `Tests: 247 passed, 247 total`.
4. **Scope.** `git diff --stat origin/main...HEAD`:

   ```text
    .claude/commands/release.md       |  14 ++++
    .github/scripts/try-candidate.mjs | 151 ++++++++++++++++++++++++++++++++++++++
    RELEASES.md                       |   4 +-
    commands/update.md                |   6 ++
    docs/backlog-board/BOARD.md       |  12 +--
    framework/DECISIONS.md            |  43 +++++++++++
    guards/check-version.test.js      |  33 +++++++++
    guards/release.test.js            | 132 +++++++++++++++++++++++++++++++++
    scripts/check-version.mjs         | 130 +++++++++++++++++++++++++++++---
    9 files changed, 506 insertions(+), 19 deletions(-)
   ```

   plus this plan file once the report is committed. `feature-catalog.yaml` is not among
   them. `docs/backlog-board/BOARD.md` is not in the File Structure table: see *What the
   plan got wrong*.
5. **Red check.** `git revert --no-edit 2466fde`, then
   `bash scripts/check-blueprint.sh --guard check-version` → exit 1,
   `Tests: 2 failed, 17 passed, 19 total`, failing:
   - `check-version.mjs › runs the project's stages before and after the take, and counts only the ones the release broke`
   - `check-version.mjs › says safe when every stage the project has passes with the release`

   then `git reset --hard HEAD~1`. The same two failed, and only they, when the tests were
   first committed against the unchanged script (`5d35df9`).
6. **One real run.** Two `git clone --no-hardlinks` of the worktree at `862e887` in a
   scratch folder, the first tagged locally `v0.12.1-rc.1` (never pushed); then
   `node <scratch>/tropis/scripts/check-version.mjs <scratch>/project`, in the
   background: exit 0 after 16 min 58 s. First line, and the stages section:

   ```text
   check-version: <scratch>/project holds v0.12.0; taking v0.12.1-rc.1 is safe with these steps.

   Pipeline stages against v0.12.1-rc.1 in a scratch copy
     unit: passed on v0.12.0 and on v0.12.1-rc.1
   ```

   Its tests section read `247 passed, 0 failed`. The one step it named,
   `.claude/commands/flush-upstream.md — removed by the project, not restored`, comes from
   this repository having no `/flush-upstream` (the project config says why), not from this
   plan.

**Second run, on the report's commit `b468d05`**, same tools and platform:

```text
--guard check-version: exit 0 — Tests: 19 passed, 19 total
--guard release: exit 0 — Tests: 1 skipped, 102 passed, 103 total
release.test.js on the full copy, -t "try-candidate|this repository": Tests: 98 skipped, 5 passed, 103 total
bash scripts/check-blueprint.sh: exit 0 — Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.
npm --prefix .tropis test: exit 0 — Test Suites: 14 passed, 14 total; Tests: 247 passed, 247 total
git diff --stat origin/main...HEAD: 10 files changed, 650 insertions(+), 19 deletions(-) — the nine above and this plan
```

The commit that adds this record changes only this plan file; `--guard private-material`
was run on it (result in the commit body).

### Scope

The diff stat is under check 4. Every file is in the File Structure table except
`docs/backlog-board/BOARD.md`, which the commit hook rebuilt. Worktree used:
`../tropis-update-check` (created by `isolate-for-plan.sh` with the plan's own
`git worktree add`), on `plan/update-check-runs-the-projects-own-checks` from
`origin/main` at `947e269`. No other checkout was touched.

### Judgment calls

- **The dependency link is excluded in the scratch copy's `.git/info/exclude`.** The
  check links the project's `.tropis/node_modules` into the clone, and the setup's ignore
  line `.tropis/node_modules/` matches a directory, not a symlink, so every stage that
  reads `git status` (Test A's `unit.sh`, and the self-check) saw it as an untracked
  change, and Test A's `unit` could not pass on either side. `dependencyLink` now adds
  `.tropis/node_modules` to the clone's own exclude file when it links. That file is in
  the scratch copy's `.git` and never in the project. The baseline's "left changes"
  refusal also ignores a `?? .tropis/node_modules` line, since the link is now removed
  after the stages rather than before that refusal.
- **Two stage lines the plan did not list**, for cases it did not cover:
  `<name>: failed on <held>, passed on <target>` and
  `<name>: passed|failed on <held>; it does not exist on <target>`. Neither counts against
  the release.
- **`git clean -fdq`** rather than `-fd`: the same cleaning, without git's list of what
  it removed going to the captured output.
- **`try-candidate.mjs` refuses with exit 1 when a clone fails** and writes no log entry,
  a case the plan's step list did not name; a failed tag (before the push) also exits 1.
- **The sequence test commits the first log entry together with the "not now" fake**
  before the second run, so the second entry can be shown above the first: the script
  refuses a dirty tree, and the plan asks for a `fail —` entry above the first.
- **Commits are one per task** (tests first), so check 5 could revert the script alone.
- Worked from no outside source; the code is written against this repository's own
  `take-version.mjs`, `installed-files.js` and `.github/scripts/release.mjs`.

### What the plan got wrong

- **Check 1's full-checkout command cannot run as written** (see check 1): Jest finds no
  config, and the guards need a `"type":"module"` package file the repository root does
  not have. The command used instead is quoted there.
- **Test A could not pass with Task 1 as specified**: `test -z "$(git status --porcelain)"`
  fails on the baseline while the dependency symlink sits untracked in the clone. Fixed by
  the exclude line above, within `scripts/check-version.mjs`.
- **The File Structure table leaves out `docs/backlog-board/BOARD.md`**, which the commit
  hook rebuilds on every commit: the five criteria now show `unit` coverage there.

### Outstanding

- Per the plan: the specifying session's review, the fresh-agent probe of the `/release`
  block, the move of the backlog item to `shipped` in `feature-catalog.yaml`, the pull
  request and the merge.
- `try-candidate.mjs` has never pushed a tag to the real `origin`; only the local bare
  repository in its test. Its first real use is the next `/release`.
- The executor's own session slip, recorded so the reviewer can check it: one mistyped
  `git revert` during check 5 failed while the following `git reset --hard HEAD~1` still
  ran, dropping `862e887`; it was restored at once with `git reset --hard 862e887`, and
  the branch's history is as listed under Task completion.

## Review record

Reviewed by the specifying session, in a Claude Code cloud session (Claude Code 2.1.337,
node 22, git 2.43.0, Linux x86_64).

### Checks re-run

- `bash scripts/check-blueprint.sh --guard release` on `ae1bcc0`'s parent tree after the
  fixes below: `Tests: 1 skipped, 102 passed, 103 total` (the skip is the `/release`
  describe, which the export cannot see; the full copy runs it, below).
- `bash scripts/check-blueprint.sh` on `ae1bcc0`, the last code commit: exit 0, with
  `passed      release on the full copy of HEAD` and `Self-check passed: every guard
  caught its defect, the clean baseline passed, and the framework repository's own guards
  passed.`
- `npm --prefix .tropis test` on `9f290eb`, with the move to `shipped`:
  `Tests: 247 passed, 247 total`.
- Not re-run: the executor's 17-minute real check-version run on this repository (check 6).
  Its result, `unit: passed on v0.12.0 and on v0.12.1-rc.1`, is quoted in the handover; the
  reviewer's changes do not touch `scripts/check-version.mjs`.

### Found

Public exposure: read every added line for names, home paths, hostnames, email addresses,
session ids and other projects; found none. The scratch commit's identity is
`check-version`, not an address.

- **`try-candidate.mjs` ignored failures in its scratch copies, and one step always
  failed.** The checkout and local tag calls had their status dropped. Checking them
  showed the plan's local lightweight tag could never succeed: the clones already carry
  the annotated candidate tag made in the checkout. The tropis clone now checks the tag
  out, and a failed checkout stops the try with one line. A plan defect, carried
  silently by the executor's code; the test passed throughout because the tag was on
  `HEAD` either way. Fixed by the reviewer, mechanical.
- **The `/release` describe ran in no check.** It read the command beside itself, and
  `.claude/` is export-ignored, the trap the absorb-flush review found. The guard now reads
  the command under `FRAMEWORK_ROOT`, runs only where that tree has this repository's own
  `.github/scripts/release.mjs` (a composed project has an unfilled `/release`), and
  `scripts/check-blueprint.sh` runs the release guard again on its full copy of HEAD.
  Added to the plan's file list at review. Fixed by the reviewer, mechanical.
- **Fresh-agent checks of the `/release` block, two runs.** Claude Code 2.1.337, model
  claude-opus-5-5 (the Large pick `dispatch.mjs --tier Large` names), in this cloud
  session, with Bash, Edit, Write and Agent denied, so it could only read. Run 1, asked
  for every command from the confirmed version to the notes commit: it placed
  `try-candidate.mjs` before the promote, made only the rc tag, added the *Tried on*
  line on exit 0, and took the log-only commit, hold release and stop on exit 1. It
  raised three gaps: no checkout named for the try, Stage 5's stop on files other than
  the notes refusing the log entry, and the rc tag reading as a clash with "you never
  tag". Run 2, after those were fixed in the block, ran the try in the release worktree
  before writing the notes and committed the log entry with them. It raised one more
  gap: the hold was taken only after the try. The block now takes the hold before the
  try. Each finding is recorded in its own commit body.
- Points run 2 raised that stay as they are: the shipped Stage 5 text still names only the
  notes and version files, and the fill-in carries the exception (fill-ins add what this
  project does); and `.github/scripts/release.mjs`'s `(ask)` refusal still says
  "Checked on the release candidate", which is older than this plan and outside it.

### Outstanding disposition

- Review, probe, move to `shipped`, pull request and merge: done by the reviewer here.
- `try-candidate.mjs` has never pushed to the real `origin`: true, and accepted. Its first
  real use is the next `/release`, where a refused push exits 1 with nothing written.
- The executor's dropped-and-restored commit during check 5: the branch history matches the
  handover's list; nothing lost.

### Learnings routed

- A guard that reads this repository's own `.claude/` file must read it under
  `FRAMEWORK_ROOT` and be run on the full copy. It was missed twice now, in this plan and
  absorb-flush's. Routed at review to the *Gotchas* in `AGENTS.md`, which `CLAUDE.md`
  imports, in this pull request.
- No other durable change: FW-093 records the decisions.

### Merged because

Every criterion has a test that runs in the self-check, and the reviewer's fixes are small,
declared above and covered by the release guard.

**At rebase:** FW-090 to FW-092 had landed meanwhile, so the decision is FW-093, and the
plan's references say so. The `RELEASES.md` bullet sits with the other plans' bullets
under `## [Unreleased]`. The board was rebuilt at each conflicting step.
