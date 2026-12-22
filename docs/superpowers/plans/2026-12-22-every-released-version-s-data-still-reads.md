# Every released version's stored data has a sample the new version reads — Implementation Plan

**Goal:** a project whose product keeps data between versions holds a sample of what each
released version stored, `/release` adds the new version's before it is tagged, and the
framework checks fail while a released version has none.

**Backlog item:** `every-released-version-s-data-still-reads`.

**Built by its author, reviewed fresh.** One small script, one installed check and the
words that lead to them. The session that wrote the plan builds it and one fresh agent
reviews it.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

## Why

The only proof of an upgrade today is the check on staging: one version back, by hand, on
what a person looks at. `templates/test-strategy.md` names a database migration only as an
example of a row a project may add. Nothing asks whether the product keeps data, and
nothing notices that a release left no sample behind.

Checked at `435d7a9`:

- `commands/release.md` Stage 4 confirms the version before Stage 5 commits the notes, on
  a filled staging slot and on an empty one. So the sample can be named for its version
  and committed with the notes, which puts it in the staged commit.
- On a filled slot the promotion pull request may change only the notes and the version
  files (`pipeline.mjs promote check --allow`), so a sample first added there is refused.
- The framework stage checks out with `fetch-depth: 0`, which brings the tags.
- The adopter's own page may be months old and has no place for the answer.

## Decisions

1. **The page holds the answer in a fixed section**, `## Data kept between versions`, of
   four labelled lines: *Keeps data between versions* (yes or no, and what), *Fixtures*
   (the folder), *How a sample is made*, *Versions with no sample*. A person reads it and
   the script reads the same words, so there is no second copy in `.tropis/project.json`.
2. **A released version is one this commit contains:** a `vX.Y.Z` tag merged into `HEAD`,
   or a `## [X.Y.Z]` heading of `RELEASES.md`. The heading catches a version before its
   tag exists, on the pull request that promotes its notes. Only merged tags count, so an
   older branch does not fail for a release made after it was cut.
3. **A fixture is a tracked, non-empty file** in the folder named for its version, such as
   `v1.2.0.json`, or any such file in a subfolder named for it, with or without the `v`.
   An untracked file would pass on one machine and fail in CI.
4. **A version whose sample can no longer be made may be named on the page with why**
   (`v1.0.0` alone, or `before v1.4.0`). This changes criterion 4. Without it a project
   with years of releases could turn the check green only by inventing samples or by
   writing that it stores nothing. A line with no reason is a finding.
5. **A project with no strategy page passes, saying so**, like the coverage file's check.
   A page with no answer fails only once a version has been released.
6. **The first take that brings this asks through the release notes' by-hand step**, which
   `/update` does as a required step. No step is added to `/update` or `take-version.mjs`.
7. **Tropis's own page says no.** It runs nowhere and holds no data: what it leaves in a
   project is files in that project's repository, and an update moves the ones whose shape
   changed. The page also says what that leaves untested.

## Delivers

every-released-version-s-data-still-reads

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-stored-data -b plan/every-released-version-s-data-still-reads origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- A sample is made-up data, never copied from a real installation: every text that asks
  for one says so.

## Behaviour

`scripts/stored-data.mjs` exports `storedData(root, { version })`, returning
`{ findings, skipped, keeps, folder }`, and runs as
`node .tropis/scripts/stored-data.mjs [--version X.Y.Z]`: it prints each line, exit 1 on a
finding, 2 on a bad argument. `--version` counts that version as released.

- No page: skipped. No section or no answer, or an answer still a `<placeholder>`: a
  finding where a version has been released, skipped otherwise.
- `no`: nothing more is asked.
- `yes` with no folder in backticks, or one outside the project: a finding.
- `yes`: one finding for each released version with neither a fixture nor a reason.
- Where the root is not a checkout's top level, versions come from the notes alone and
  files from the disk.

`guards/stored-data-file.test.js` is installed and runs it on the project.
`guards/stored-data-check.test.js` holds the cases and is not installed.

`/release`: Stage 1 runs the script and stops on a finding. Stage 5 makes the sample as
the page says, commits it with the notes and runs the script with `--version`. A return to
staging for a newer commit makes the sample again, since what merged may store something
else. Stage 7 keeps the version the sample is named for.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `docs/playbooks/test-strategy.md` in backticks is allowed by framework-integrity, the
  fixtures' folder is not: name it only as an example outside `docs/`, `scripts/` and
  `.claude/`.
- A release tag such as `v1.2.0-rc.1` is not a release, and its file is not v1.2.0's.
- A test repository's git must ignore the environment a calling hook sets.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the page's section read, the versions and names matched, the texts of the
  template, both setup texts and `/release`.
- `integration`: the script against real repositories with tags, tracked and untracked
  files.
- the fresh-agent check: `/release` and the setup text, each followed by an agent with
  only the repository, on an invented project.
- `end-to-end`: the candidate try installs the new check, unchanged.
- `by hand`: no screen.

## File Structure

| File | Change |
|---|---|
| `scripts/stored-data.mjs` | new: the check and its command line |
| `scripts/installed-scripts.txt` | lists it |
| `scripts/set-up-project.sh` | installs the guard |
| `scripts/check-conformance.sh` | the planted defect's case |
| `fixtures/defects/unsampled-release/RELEASES.md` | new: a released version |
| `fixtures/defects/unsampled-release/docs/playbooks/test-strategy.md` | new: a page that keeps data and has no fixture |
| `guards/stored-data-file.test.js` | new: the installed check |
| `guards/stored-data-check.test.js` | new: the cases |
| `guards/test-strategy.test.js` | **changes** — stops holding: the template has exactly five sections; allowed by: decision 1 |
| `guards/set-up-project.test.js` | **adapts** — the installed list gains the guard |
| `templates/test-strategy.md` | the principle, the row, the section |
| `templates/README.md` | the operator guide: what the section is for |
| `commands/release.md` | the sample's steps |
| `commands/bootstrap.md` | the question |
| `bootstrap.md` | the question |
| `docs/playbooks/test-strategy.md` | Tropis's own answer |
| `docs/playbooks/test-coverage.yaml` | the new script and guards |
| `docs/user/guides/maintainer.md` | releasing a product that keeps data |
| `framework/DECISIONS.md` | the decision |
| `RELEASES.md` | the by-hand step and what one can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-22-every-released-version-s-data-still-reads.md` | handover report, review record |

## Tasks

1. The cases, seen to fail, then the script and the installed check.
2. The planted defect.
3. The template, the setup texts, `/release`, the guide and the user page, with the cases
   that read them.
4. Tropis's own page, the decision and the release notes.
5. The fresh-agent check, `## Handover report`, one fresh reviewer, `## Review record`.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard stored-data-check` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | every guard caught its defect | names what was not caught |
| `npm --prefix .tropis test` | all pass | names the failing check |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2, 3 | `guards/stored-data-check.test.js`, reading the texts, and the fresh-agent check |
| 4 | `guards/stored-data-check.test.js`, `guards/stored-data-file.test.js` and the planted defect |

## Handover report

Written by the session that wrote the plan and built it. Measured with git 2.43.0 and
Claude Code 2.1.355 on Linux x86_64, in a Claude Code cloud session.

### Task completion

All tasks up to the fresh review are done.

### Verification results

- `bash scripts/check-blueprint.sh --guard stored-data-check`: `Tests: 15 passed, 15
  total` when this was written, 17 after the reviews.
- Each rule undone alone in a throwaway copy, `guards/stored-data-check.test.js` failing
  each time: `--merged HEAD` dropped, the notes' headings ignored, the empty-file test
  dropped, untracked files read from the disk, a release candidate's file accepted, a
  version excused with no reason, `--version` ignored.
- `npm --prefix .tropis test`: `Tests: 334 passed, 334 total`.
- The full `bash scripts/check-blueprint.sh` was still running when this was written; its
  result is in the review record.

**Fresh-agent check**, two subagents on Opus (claude-opus-5-6) in invented projects set up
from this branch, their calls read from the session's event list:

- `/release` on a project that keeps data, with no staging: before the draft it ran
  `node .tropis/scripts/stored-data.mjs`; after it, `npm run sample -- tests/stored/v1.1.0.json
  && … git add tests/stored/v1.1.0.json && node .tropis/scripts/stored-data.mjs --version
  1.1.0`, then the test that reads the samples. Its one commit holds the notes, the
  version file and `tests/stored/v1.1.0.json`.
- Setup's test strategy stage on a project whose code writes a JSON file and has two
  release tags: it asked whether the product keeps data, wrote the section, made each
  tag's sample from a scratch worktree with made-up data, and wrote the test that reads
  them. The check then printed `every released version has its sample`.
- It showed one gap: the invented project's own test only checked that a sample loads, and
  the first agent said a broken upgrade would pass. The template's *Fixtures* line now asks
  the test to check what each sample becomes. That sentence was added after the check.
- Not exercised: a project with staging, and going back to staging for a newer commit.

### Scope

Only files in the File Structure table. Worktree: `../tropis-stored-data`.

### Judgment calls

- The check does not tell whether a test reads the samples; `/release` stops when none
  does.

### What the plan got wrong

It did not name `guards/release.test.js` as a trap: that guard counts the places
that send `/release` back to staging: the first wording of Stage 7 broke it, and the full
self-check failed. The wording changed, not the guard.

### Outstanding

None.

## Review record

Written by the session that built the plan, from the reports of three fresh Claude Code
subagents on Opus: the first on the whole branch, the second and third each on the commit
that fixed the review before. Git 2.43.0, Linux x86_64, in a Claude Code cloud session.

Subagent tokens: 422,681 (157,028, 136,389 and 129,288).

### Checks re-run

- First reviewer: the full `bash scripts/check-blueprint.sh`, exit 1 (finding 1);
  `--guard stored-data-check` 15 passed; `npm --prefix .tropis test` 334 passed; the
  handover's seven mutations, each failing a case; `check-version.mjs` on a project taken
  from v0.18.0; every file of the diff in the File Structure table.
- Second and third reviewers: `--guard` for `stored-data-check` 17 passed, `release` 118
  passed, `private-material` 30 passed, `test-strategy` 10 passed, and six more mutations.
- By the builder, after the last fix: the guards `stored-data-check`, `release` and
  `test-strategy`, and `npm --prefix .tropis test`. The pull request's required check runs
  the full self-check on the merged code.

### Found

Public exposure: each reviewer read the diff for names, home paths, hostnames and
addresses: nothing.

First review:

1. Stage 7's wording broke a guard that counts the ways back to staging, and the full
   self-check failed — fixed: reworded.
2. `/update` says "not now" to a project whose page does not answer yet — kept: it is how
   every new check that asks a project to act reads. The release notes now say to go on.
3. A version changed after staging came back to the old one — fixed, twice (9 and 14).
4. A list of versions with a reason each was misread — fixed, with a case. Ranges are not
   read: the template says only `before` covers several.
5. `.7z` was refused as an extension, and the finding did not say the name must be exact —
   fixed.
6. The first backticked text of the Fixtures line is the folder — fixed in the template,
   which says it comes first.
7. Five behaviours had no case — fixed, a case for each.
8. A version heading in a comment counted — fixed.

Second review:

9. The new Stage 7 text reached products that keep no data, and a version no single bump
   gives still looped — fixed: the version proposed is the staged sample's, and another
   goes back to Stage 4.
10. A resumed run did not know whether the product keeps data — fixed: it asks the script.
11. A redraft that raised the version was stopped by Stage 5's own limit on files — fixed.
12. A blank line before the list, a numbered list, and a list inside a reason were
    misread — fixed, with a case.
13. An unclosed comment mark in the notes hides the versions below it — kept: rare, and
    merged tags still count.

Third review:

14. Changing the version could leave the earlier draft's sample behind — fixed as the
    reviewer proposed: Stage 5 removes it, and Stage 7 names the sample it means.
15. On resuming, a page that does not answer read as keeping data — fixed as proposed.
16. "before version", a bold yes, and a notes heading holding a link were misread — fixed,
    with a case for each. A list that is not indented is still not read — kept: the check
    fails and names the versions.
17. `release/<version>` cannot be created twice, older than this branch — fixed in one
    clause: Stage 5 deletes the local branch with its worktree.

The fixes to 14 to 17 are the reviewer's own proposals, mechanical, and got no fourth
review.

### Outstanding disposition

`/release` with staging was walked through on paper by two reviewers and not run by an
agent. The claimed item `staging-checks-a-tagged-release-candidate` rewrites that path and
is told what this one added to it.

### Learnings routed

No durable change: that a guard counts phrases of `/release` is found by running the
self-check before the review, which the plan already asked for.

### Merged because

Every finding of the three fresh reviews is answered above, and the checks pass.

### Tests changed

- `guards/test-strategy.test.js` — **changes**: the template's list of sections gains
  *Data kept between versions* (decision 1).
  replay `guards/test-strategy.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/set-up-project.test.js` — **adapts**: the installed list gains the new guard.
