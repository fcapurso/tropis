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
