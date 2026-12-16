# An update rewrites the old verification log path in what the project owns — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** when an update moves a project's `docs/verification-log.md` into
`docs/verification/`, it also replaces every backticked `docs/verification-log.md` in the
text the project owns — the project-owned blocks of `.claude/commands/*.md`, every
`.claude/rule-additions/*.md`, and `AGENTS.md` — with `docs/verification/`, and says so
in its report. Without it, the installed `framework-integrity` check fails in every
project that takes the release, on a file the update itself deleted.

**Backlog item:** none of its own. It completes the move that
`verification-log-entries-do-not-collide` (shipped, PR 551, decision FW-122) added.

**One plan:** what becomes true is one sentence — a project that takes the move still
passes its own framework check.

**Model tier: Medium.** What changes, where, and the report wording are decided below;
the code and test are written against the repository's own names.

**Merge authority: parent review.** The specifying session (the release thread) reviews,
writes the review record and merges. Stop after Task 3: no pull request, no review
record, no merge.

**No manual check is owed:** nothing has a screen.

**What the specifying session verified on 2026-12-16, against `origin/main` at `04685bd`
or later (git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- The release candidate `v0.15.2-rc.2`, tried on this repository by
  `.github/workflows/try-candidate.yml` (run 49903838974), failed with
  `302 passed, 1 failed` / `framework integrity references no file that does not exist`.
  Reproduced locally: `node scripts/take-version.mjs <a clone of this repository>` from a
  checkout of the tag, then `guards/framework-integrity` in that clone's `.tropis/`,
  printed `"feature.md → docs/verification-log.md"`.
- The cause: `commands/feature.md`'s fill-in `ship-requires` shipped, before this
  release, the text "a recorded entry in `docs/verification-log.md`". A fill-in is the
  project's: `carryFillIns` in `scripts/installed-files.js` keeps the project's body, so
  every set-up project keeps the old path. The take's move (`scripts/take-version.mjs`,
  `apply()`, the block that starts `const log = join(project, LEGACY_LOG);`, about line
  841) then deletes the log, and `guards/framework-integrity.test.js` (shipped to
  `.tropis/guards/`) refuses a backticked path in `.claude/commands/`, `.claude/rules/`,
  `.claude/framework/` or `AGENTS.md` that does not exist.
- A fill-in is delimited by `<!-- project-owned: begin <name> … -->` and
  `<!-- project-owned: end -->` on lines of their own. `scripts/installed-files.js`
  `allBlocks` already parses them; reuse it rather than writing another parser.
- `.claude/rules/*.md` are generated from `.tropis/rules/` and `.claude/rule-additions/`
  after `apply()` returns, so rewriting the additions is enough for the rules.
- The shipped text of the next release names `docs/verification-log.md` only where it
  means the not-yet-moved log (for example `commands/release.md`, *Resume at staging*,
  inside a longer backtick span). Shipped text outside fill-ins must not be rewritten.

**Decided by the specifying session:**

1. **Where:** in `apply()`, inside the existing `if (existsSync(log))` block, after the
   log is deleted. Only when that move happens, so a project with no log is untouched.
2. **What:** the exact text `` `docs/verification-log.md` `` (with its backticks) becomes
   `` `docs/verification/` ``. In `.claude/commands/*.md`, only inside fill-ins; in each
   `.claude/rule-additions/*.md` and in `AGENTS.md` at the project root, anywhere (the
   whole file is the project's). Nothing else is touched: not `.new` files, not other
   wording, not a mention without backticks.
3. **Report:** for each file changed, one more line under `Moved:`, after the move's own
   line: `` `docs/verification-log.md` → `docs/verification/` in <path relative to the
   project> `` — written without the backticks, as the existing line is:
   `docs/verification-log.md → docs/verification/ in .claude/commands/feature.md`.
4. **Words:** one sentence added to FW-122 in `framework/DECISIONS.md`, at the end of
   its paragraph on the move, saying the update also rewrites that path where the
   project owns the text, because a fill-in keeps the project's words and the old path
   would leave the project's framework check failing. And one sentence added to the
   bullet on the verification folder under `## [Unreleased]` in `RELEASES.md`: "It also
   points your own paragraphs that named the old log at the folder."

## Delivers

None.

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-oldpath plan/update-rewrites-the-old-log-path` |

The branch exists, pushed, with this plan as its first commit, and the worktree
`../tropis-oldpath` is already created on it: work there.

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/`, `.tropis/`,
  `.github/`, `CLAUDE.md` or `AGENTS.md` of this repository, nor
  `docs/verification-log.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** The one test
  file this plan edits only gains a case.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Test levels

- `unit`: a new case in `guards/take-version.test.js` proves the rewrite and its report
  line, and that shipped text outside a fill-in and a project with no log are untouched.
- `integration`, `end-to-end`, `sanity`: not needed; the take is a script with no
  service, and the specifying session re-runs the release candidate on this repository
  after merge, which is the whole-repository proof.
- `by hand`: none; nothing has a screen.

## Traps

- **Run one guard with `bash scripts/check-blueprint.sh --guard take-version` from
  committed `HEAD`** (commit first). `npm --prefix .tropis test` runs the installed
  0.15.0 checks on this repository and must stay green untouched.
- The existing case `moves docs/verification-log.md into docs/verification/, once`
  (about line 482 of `guards/take-version.test.js`, helper `inWorld`) shows how a world
  with a project and a log is built. Write the new case beside it the same way; give the
  world's project a command with a fill-in naming the old path (reuse how other cases in
  that file write a command file with a `project-owned` block, for example by searching
  the file for `project-owned: begin`).
- `apply()` may run where `.claude/rule-additions/` does not exist: check before reading.

## File Structure

| File | Change |
|---|---|
| `scripts/take-version.mjs` | the rewrite and its report lines, in the move block |
| `guards/take-version.test.js` | **adapts** — one case added; no existing expectation moves |
| `guards/release.test.js` | **changes** — stops holding: this repository's `/release` notes-file block names `docs/verification-log.md`; allowed by: decision — that block now names `docs/verification/` (PR 555, the first fix the 0.15.2 candidate needed). Added at review |
| `framework/DECISIONS.md` | one sentence in FW-122 |
| `RELEASES.md` | one sentence in the verification folder's bullet |
| `docs/superpowers/plans/2026-12-16-update-rewrites-the-old-log-path.md` | this plan; the handover report; the review record (the specifying session) |

Doc closeout, decided by the specifying session: the decision record and the release note
are the closeout. No rule or framework document changes, so no fresh-agent check is owed.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The case, test first

Add the case to `guards/take-version.test.js`, tagged
`// covers unit: verification-log-entries-do-not-collide#4`. It asserts: after the take,
the command's fill-in reads `` `docs/verification/` ``; a `.claude/rule-additions/x.md`
and `AGENTS.md` naming the old path are rewritten; a shipped line outside the fill-in
that names the old path is unchanged; the report holds the `Moved:` line for each
rewritten file; and a second take changes nothing. Commit. `--guard take-version`: red
on the new case; paste the `Tests:` line.

### Task 2 — The rewrite

Change `scripts/take-version.mjs` per decisions 1–3. Commit. `--guard take-version`,
`--guard installed-files`, `--guard framework-integrity`: green; paste.

### Task 3 — The words, and the handover

Decision 4. Commit. `--guard release`; paste. Then write the handover report below
(task completion, verification results with each pasted line, scope —
`git diff --stat origin/main...HEAD`, judgment calls, what the plan got wrong) and commit
it. Push the branch: `git push -u origin plan/update-rewrites-the-old-log-path`. Stop.

## Handover report

### Task completion

- Task 0: done. `npm --prefix .tropis ci` skipped: `.tropis/node_modules` is a symlink already present. `git status --porcelain` printed only `?? .tropis/node_modules` (the symlink).
- Task 1: done. New case `points the old log path at the folder in the text the project owns, once` in `guards/take-version.test.js`, tagged `// covers unit: verification-log-entries-do-not-collide#4`, committed first; the guard was red on that case only (`Tests: 1 failed, 69 passed, 70 total`, failing at the fill-in assertion).
- Task 2: done. `pointLogAtFolder` in `scripts/take-version.mjs`, called in the move block after the log is deleted.
- Task 3: done. One sentence in FW-122, one in the `RELEASES.md` bullet. Handover written. Pushed. No pull request, review record, merge or token, as told.

### Verification results

Tools: git 2.43.0, node v22.23.5, Linux x86_64 (`uname -sm`).

- `bash scripts/check-blueprint.sh --guard take-version` before the change: `Tests:       1 failed, 69 passed, 70 total`
- after the change: `Tests:       70 passed, 70 total`
- `--guard installed-files`: `Tests:       24 passed, 24 total`
- `--guard framework-integrity`: `Tests:       1 passed, 1 total`
- `--guard release`: `Tests:       2 skipped, 115 passed, 117 total`
- `npm --prefix .tropis test`: `Tests: 2 failed, 302 passed, 304 total`, both in `guards/review-record.test.js` (`gives every review record a Learnings routed section`, `lists every test the plan marks in a Tests changed section`): this plan has no review record yet, which the specifying session writes. Not caused by the change; the plan said the run must stay green, so the reviewer should see it go green once the record exists.

### Scope

`git diff --stat origin/main...HEAD`:

```
 RELEASES.md                                        |   3 +-
 .../2026-12-16-update-rewrites-the-old-log-path.md | 169 +++++++++++++++++++++ (before this report)
 framework/DECISIONS.md                             |   5 +-
 guards/take-version.test.js                        |  34 +++++
 scripts/take-version.mjs                           |  45 +++++-
```

Every file is in the plan's File Structure table. Worktree used: `/home/user/tropis-oldpath`. Named source: none; written against this repository's own `carryBlocks` and `blocks`.

### Judgment calls

- `allBlocks` is not exported from `scripts/installed-files.js`, and that file is not in the plan's file table. I did not edit it. I reused its exported `blocks` and `carryBlocks` instead: `inBlocks` in `take-version.mjs` builds a synthetic text of the swapped blocks and lets `carryBlocks` put them back into the original, so only text inside project-owned blocks changes.
- The rule-addition in the test is `.claude/rule-additions/planning.md`: an addition must be named after a shipped rule or the take fails generating rules (the first run of the red test failed for that reason; fixed before the red was recorded).
- The "shipped line outside the fill-in" is added by the next release's `commands/release.md`, so the take rewrites it from the new text, and the test asserts it still names the old path.
- Report lines are sorted by file name within commands, rule additions, then `AGENTS.md`.

### What the plan got wrong

- Nothing that blocked. The test sketch ("a `.claude/rule-additions/x.md`") would fail: an addition must be named after a shipped rule.
- The plan's "`npm --prefix .tropis test` must stay green" cannot hold while the plan has no review record (`review-record` guard).

### Outstanding

- The review record (specifying session), after which `review-record` should pass.
- Re-run the release candidate on this repository after merge, as the plan says.

## Review record

Reviewed by the specifying session, a Claude Code cloud session on Claude Opus 5.5; git
2.43.0, node v22.23.5, Linux x86_64.

### Checks re-run

- `bash scripts/check-blueprint.sh --guard take-version`: `Tests: 70 passed, 70 total`.
  Re-broken with a throwaway commit that drops the `pointLogAtFolder` call:
  `Tests: 1 failed, 69 passed, 70 total`; the commit was then dropped.
- `--guard installed-files`: `Tests: 24 passed, 24 total`. `--guard framework-integrity`:
  `Tests: 1 passed, 1 total`. `--guard release`: `Tests: 2 skipped, 115 passed, 117 total`.
- The whole-repository proof, before merge: from a scratch clone of this branch tagged
  locally, `node scripts/take-version.mjs` against a scratch clone of this repository
  printed under `Moved:` the log's move and `docs/verification-log.md →
  docs/verification/ in .claude/commands/feature.md` (and `release.md`); the installed
  `guards/framework-integrity` in that clone then printed `Tests: 1 passed, 1 total`,
  where on `v0.15.2-rc.2` it had named `feature.md → docs/verification-log.md`. The
  fill-in's diff changed that one path and nothing else, and the shipped line in
  `release.md` that names the old log in a longer span stayed.
- The handover's diagnosis of the two `review-record` failures in `npm --prefix .tropis
  test` was checked: both name this plan and the record's sections, which this record
  supplies.

### Found

Public exposure: the diff was read for private material; nothing.

- The doc comment for `pointLogAtFolder` sat above the `inBlocks` helper, and the FW-122
  sentence ran past the file's width. Fixed on the branch by the reviewer, a mechanical
  change, in `refactor(take-version): the rewrite's doc comment sits on its function`.

- The pull request's unit stage failed in `guards/release.test.js`, *tries the candidate
  on this repository in its notes-file block*: it expected this repository's `/release`
  notes-file block to name `docs/verification-log.md`, which PR 555 had repointed at the
  folder. That case runs only on the self-check's full copy, in the unit stage, which PR
  555 (a change under `.claude/` only) did not start, so main carried it unnoticed. Fixed
  on the branch by the reviewer, mechanically, in `test(release): this repository's
  /release block names the verification folder`, and added to the File Structure.

### Outstanding disposition

- Review record: this record.
- Re-run the release candidate on this repository after merge: done by the release
  thread as the next step of the 0.15.2 release; it is that release's check, not a
  backlog item.

### Learnings routed

- A fill-in keeps the project's words across an update, so a release that moves or
  renames a file a shipped fill-in default names must also repoint that default in each
  project. Recorded in FW-122 by this plan; no rule, since the candidate try on this
  repository is what caught it and catches the next one the same way.

### Merged because

The update now leaves a project that takes the move passing its own framework check,
proved on this repository's own text, with the guard's new case red without the change.

### Tests changed

- `guards/take-version.test.js` — **adapts**: read its diff on its own; it adds one case
  and removes or changes no line, so no expectation moves.
- `guards/release.test.js` — **changes**: the expectation that this repository's
  `/release` notes-file block names `docs/verification-log.md` stops holding, allowed by
  the decision of PR 555 that the block names `docs/verification/`. Replayed by hand, the
  main-branch version against this branch's committed code on a full copy
  (`FRAMEWORK_ROOT` set to the worktree, jest from `.tropis/`, `-t 'notes-file block'`):
  replay `guards/release.test.js`: fails — `Expected substring: "docs/verification-log.md"`,
  `Tests: 1 failed, 116 skipped, 117 total`, on the expectation the row names; the branch's
  version: `Tests: 116 skipped, 1 passed, 117 total`. The replay script itself runs the
  guard against a composed project, where this describe skips, so it could not observe the
  case.
