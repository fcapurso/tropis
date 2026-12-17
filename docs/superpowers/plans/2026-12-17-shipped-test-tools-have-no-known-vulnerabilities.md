# The test tools Tropis installs have no known vulnerabilities — Implementation Plan

> **For agentic workers:** this plan is built by its author, not dispatched. Read
> *Shape* first.

**Goal:** `templates/package-lock.json`, which setup and every update copy into a
project's `.tropis/`, pins no package with a known advisory: `npm audit` on it prints
`found 0 vulnerabilities`, and a project that takes the next release sees the seven
Dependabot alerts Tropis's Jest dependencies gave its `.tropis/package-lock.json` close.

**Backlog item:** `shipped-test-tools-have-no-known-vulnerabilities` in
`feature-catalog.yaml` (type chore, four criteria).

**One plan:** what becomes true is one sentence: the lockfile every project installs has
no known advisory.

**Shape: built by its author and sent to a fresh reviewer** (`.claude/rules/planning.md`,
*Do not rehearse the work to write its plan*). The deliverable is a regenerated lockfile,
whose content can be stated only by producing it: npm picks the versions. Describing it
for an executor would mean regenerating it here to write the expected versions, then
paying for it again. So the specifying session builds it on the plan's branch, and an
agent with only the repository, on the model `node .tropis/scripts/dispatch.mjs --tier
Large` names, reviews it and its evidence and writes the review record.

**Model tier: Small** (for the record; nothing is dispatched to build it).

**Merge authority: self-merge** once the fresh reviewer's record finds no defect: every
criterion is checked mechanically (`npm audit`, the guards, the self-check).

**Manual check owed:** none. Nothing has a screen.

**What the specifying session verified on 2026-12-17, against `origin/main` at `1962eda`
(npm 10, node v22, Linux x86_64, in a Claude Code cloud session):**

- `npm audit` on a copy of `templates/package.json` and `templates/package-lock.json`
  prints `14 vulnerabilities (12 moderate, 1 high, 1 critical)`: cross-spawn 7.0.6
  (GHSA-ghv9-86vm-4v8m critical and two high, fixed in 7.1.1), minimatch 11.0.4
  (GHSA-cf2h-pxjq-68xw high, GHSA-c859-jr93-m5j4 and GHSA-hqmv-qgp3-jx75 moderate,
  fixed by 11.0.8), glob 14.0.3 (two moderate, fixed in 14.0.6), and semver 6.3.1 and
  7.x up to 7.8.5 (GHSA-rfgr-cjwv-66j6 moderate), all reached only through Jest.
- In that copy, raising the overrides to glob `^14.0.6` and minimatch `^11.0.8`, then
  `npm install --package-lock-only --ignore-scripts` and
  `npm update cross-spawn semver --package-lock-only --ignore-scripts`, gives glob
  14.0.9, minimatch 11.0.13, cross-spawn 7.1.2, semver 6.3.2 and 7.8.6, Jest still
  30.5.2, the same set of package paths as before, and `found 0 vulnerabilities`.
  cross-spawn and semver need no override: their new releases are inside the ranges
  their dependents ask for.
- The engines are unchanged: minimatch still asks for Node.js `20 || >=22`, glob
  `18 || 20 || >=22`, so FW-073's prerequisite stands.
- `templates/docs-site/package-lock.json` already audits clean.
- `.tropis/package-lock.json` is the installed release: it changes only when a release
  carrying this lockfile is installed here, which is when this repository's own alerts
  on it close.

**Decided by the specifying session:**

1. **No new check runs `npm audit`.** An audit in the self-check or the pipeline would
   turn every unrelated change red on the day an advisory is published, and needs the
   registry's network. Dependabot already raises each new advisory on this repository's
   `templates/package-lock.json`, which is how this one was found. One sentence in
   FW-073's consequences says so.
2. **The override reasons name what the overrides now keep out**, in
   `guards/dependency-overrides.test.js`; their `via` packages are unchanged, so the
   guard's staleness test is unchanged.

## Delivers

shipped-test-tools-have-no-known-vulnerabilities

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-test-tools -b plan/shipped-test-tools-have-no-known-vulnerabilities origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.tropis/`, `.github/`,
  `CLAUDE.md` or `AGENTS.md` of this repository.
- **Add no dependency and no override; do not lower, skip or delete a guard.**
- **This repository is public.** No home paths, hostnames, personal or computer names.

## Test levels

- `unit`: `guards/dependency-overrides.test.js` still passes against the tools the new
  lockfile installs.
- `integration`: the full self-check, `bash scripts/check-blueprint.sh`, installs its
  tools from the new lockfile and runs every guard on them; the pull request's
  `pipeline / gate` runs it.
- `end-to-end`, `sanity`, `by hand`: none; nothing is deployed and nothing has a screen.

## Traps

- `npm ci` refuses a lockfile that no longer matches `templates/package.json`: regenerate
  it with `npm install --package-lock-only --ignore-scripts` from a copy, never by hand.
- The self-check reinstalls `.self-check/` when the lockfile changes; a stale
  `NODE_MODULES` would hide the new versions.

## File Structure

| File | Change |
|---|---|
| `templates/package.json` | overrides glob `^14.0.6`, minimatch `^11.0.8` |
| `templates/package-lock.json` | regenerated; cross-spawn and semver updated within range |
| `guards/dependency-overrides.test.js` | **adapts** — only the `why` text of the glob and minimatch entries; no expectation moves |
| `framework/DECISIONS.md` | one sentence in FW-073's consequences |
| `RELEASES.md` | one line under `## [Unreleased]` |
| `feature-catalog.yaml` | the item's move to shipped, with its modules |
| `docs/backlog-board/bands.yaml` | the item's seen status |
| `docs/backlog-board/BOARD.md` | rebuilt |
| `docs/superpowers/plans/2026-12-17-shipped-test-tools-have-no-known-vulnerabilities.md` | this plan; the handover report; the review record |

Doc closeout: the decision sentence and the release note. No rule or framework document
changes, so no fresh-agent check of the instruction layer is owed; the fresh reviewer is
owed by the shape.

## Tasks

### Task 1 — Regenerate

Raise the two overrides, regenerate the lockfile from a copy as *Traps* says, run
`npm update cross-spawn semver --package-lock-only --ignore-scripts`, copy both files
back. `npm audit` on the copy: `found 0 vulnerabilities`. Commit.

### Task 2 — Reasons and words

Update the two `why` texts, FW-073's sentence and the release note line. Commit.

### Task 3 — Checks

`bash scripts/check-blueprint.sh --guard dependency-overrides` from committed `HEAD`,
then the full self-check in the background. Write the handover report.

### Task 4 — Fresh review

Copy the audit outputs into an excluded evidence folder in the worktree and start the
fresh reviewer with only the repository, the folder and the commands it re-runs.

## Handover report

Built by the specifying session (the plan's shape), in a Claude Code cloud session:
npm 10.9.9, node v22.23.5, git 2.43.0, Linux x86_64.

### Task completion

- Task 1 — done. Overrides raised to glob `^14.0.6` and minimatch `^11.0.8`; lockfile
  regenerated from a copy with `npm install --package-lock-only --ignore-scripts`, then
  `npm update cross-spawn semver --package-lock-only --ignore-scripts`.
- Task 2 — done. The two `why` texts, one paragraph in FW-073's consequences, one line
  under `## [Unreleased]`.
- Task 3 — done. Guard alone and full self-check, below.
- Task 4 — the evidence folder is `review-evidence/` in the worktree, kept out of commits
  by the repository's `info/exclude`.

### Verification results

- `npm audit` on a copy of the old `templates/package.json` and lockfile:
  `14 vulnerabilities (12 moderate, 1 high, 1 critical)` (`review-evidence/audit-before.txt`).
- `npm audit` on a copy of the new pair: `found 0 vulnerabilities`
  (`review-evidence/audit-after.txt`).
- Versions in the new lockfile: jest 30.5.2 (unchanged), glob 14.0.9, minimatch 11.0.13,
  cross-spawn 7.1.2, semver 6.3.2 and 7.8.6 (three nested copies), brace-expansion
  5.1.6 (was 5.0.12, pulled in by minimatch). The set of package paths is unchanged.
- The self-check's tools installed from it: `jest 30.5.2`, `minimatch 11.0.13`,
  `glob 14.0.9`, `cross-spawn 7.1.2`, read from `.self-check/node_modules/*/package.json`.
- `bash scripts/check-blueprint.sh --guard dependency-overrides`:
  `Tests: 7 passed, 7 total` / `Guard dependency-overrides passed against the export of HEAD.`
- `bash scripts/check-blueprint.sh` on the build commit: `Self-check passed: every guard
  caught its defect, the clean baseline passed, and the framework repository's own guards
  passed.` (`review-evidence/selfcheck.txt`).

### Scope

`git diff --stat origin/main...HEAD` before this report: `RELEASES.md`,
`framework/DECISIONS.md`, `guards/dependency-overrides.test.js`,
`templates/package-lock.json`, `templates/package.json` — 5 files, all in the File
Structure table. Worktree: `../tropis-test-tools`.

### Judgment calls

- brace-expansion moved from 5.0.12 to 5.1.6 as minimatch 11.0.13's dependency; it is
  inside the range minimatch asks for and adds no package.
- The release note goes under *Smaller corrections*, since a project does nothing by hand.

### What the plan got wrong

Nothing found.

### Outstanding

- This repository's own alerts on `.tropis/package-lock.json` close only when a release
  carrying this lockfile is installed here.

## Review record

Reviewed by a fresh agent with only the repository and the evidence folder: a Claude
Code subagent of the specifying session, on the Large tier model (claude-fable-5-2), in a
Claude Code 2.1.351 cloud session. npm 10.9.9, node v22.23.5, git 2.43.0, gh for the one read of
GitHub, Linux x86_64. Reviewed at `57a5508`.

### Checks re-run

- `git diff --stat origin/main...HEAD`: `6 files changed, 97 insertions(+), 33
  deletions(-)` — `RELEASES.md`, `framework/DECISIONS.md`,
  `guards/dependency-overrides.test.js`, `templates/package-lock.json`,
  `templates/package.json` and this plan. Each is in the File Structure table. The
  table's other three rows (`feature-catalog.yaml`, `docs/backlog-board/bands.yaml`,
  `docs/backlog-board/BOARD.md`) are not in the diff yet: the item is still `building`,
  and its move to `shipped` is owed on the branch before the merge. The full diff was
  read.
- `npm audit` on a copy of the old pair, taken with `git show origin/main:templates/…`:
  `14 vulnerabilities (12 moderate, 1 high, 1 critical)`, exit 1, and identical to
  `review-evidence/audit-before.txt` (`diff` printed nothing). It names nine advisories:
  cross-spawn GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f; glob
  GHSA-qxr8-q827-836c, GHSA-c6wh-w8c3-cv3g (`glob <=14.0.5`); minimatch
  GHSA-cf2h-pxjq-68xw, GHSA-c859-jr93-m5j4, GHSA-hqmv-qgp3-jx75 (`minimatch 7.4.0 -
  11.0.7`); semver GHSA-rfgr-cjwv-66j6 (`6.0.0 - 6.3.1 || 7.0.0 - 7.8.5`). The 14 is
  npm's count of affected packages, Jest's own packages that depend on glob included.
- `npm audit` on a copy of the new pair: `found 0 vulnerabilities`, exit 0.
- `npm ci --ignore-scripts` on the new pair: `added 260 packages, and audited 261
  packages in 2s` / `found 0 vulnerabilities`, exit 0, so the lockfile matches the
  package file. Installed, read from each `node_modules/<name>/package.json`: jest
  30.5.2, glob 14.0.9, minimatch 11.0.13, cross-spawn 7.1.2, semver 6.3.2 at the top and
  7.8.6 in its three nested copies (under istanbul-lib-instrument, jest-snapshot,
  make-dir), brace-expansion 5.1.6, @isaacs/nonrecursive-glob-match 1.1.0 (which
  minimatch 11.0.13 now asks for as `^1.1.0`, and the lockfile already held).
- Engines, from the installed packages: minimatch `20 || >=22`, glob `18 || 20 || >=22`,
  as the plan says.
- The set of package paths in the lockfile, old against new: `diff` of the two key lists
  printed nothing.
- `bash scripts/check-blueprint.sh --guard dependency-overrides`: `Checking 57a5508 …`,
  `Tests:       7 passed, 7 total`, `Guard dependency-overrides passed against the
  export of HEAD.`
- The full self-check was not re-run: it is left to the pull request's required check
  `pipeline / gate`. `review-evidence/selfcheck.txt` ends `Self-check passed: every
  guard caught its defect, the clean baseline passed, and the framework repository's own
  guards passed.` / `exit=0`; that is the author's run, read and not repeated.
- The open Dependabot alerts of this repository, read with `gh api
  'repos/{owner}/{repo}/dependabot/alerts?state=open&per_page=100'`: 14 alerts, seven on
  `templates/package-lock.json` and the same seven on `.tropis/package-lock.json` —
  cross-spawn GHSA-ghv9-86vm-4v8m (critical), GHSA-m6qr-m48x-3xhh and
  GHSA-w3gc-668g-rf8f (high); minimatch GHSA-cf2h-pxjq-68xw (high) and
  GHSA-c859-jr93-m5j4 (medium); glob GHSA-qxr8-q827-836c and GHSA-c6wh-w8c3-cv3g
  (medium). None for semver GHSA-rfgr-cjwv-66j6 or minimatch GHSA-hqmv-qgp3-jx75.

### Found

Public exposure: the diff was read line by line and its added lines searched for home
paths, hostnames, email addresses and session ids: nothing. It names no person, customer
or other project.

1. **Defect, not fixed: the release note's count is wrong for the reader it addresses.**
   `RELEASES.md` says taking the release "closes the 14 Dependabot alerts, one of them
   critical, that Tropis's Jest dependencies raised on your repository". The 14 are this
   repository's, and it has two copies of the lockfile: seven alerts on
   `templates/package-lock.json` and the same seven on `.tropis/package-lock.json`, two
   of the 14 critical (the read above; the catalog comment above the item says the
   same, "each flagged in both"). A project has only `.tropis/package-lock.json`, so it
   holds seven alerts, one of them critical. The same figure is in this plan's Goal
   ("sees the 14 Dependabot alerts … close") and in the item's `value` in
   `feature-catalog.yaml` ("every project inherits 14 alerts"). That 14 equals the
   package count `npm audit` prints is a coincidence. The fix is the number, in the
   release note at least; it is the author's to make.
2. **Inaccuracy for the author to weigh: FW-073's new sentence says Dependabot "already
   raises each one".** Measured today it has raised seven of the nine advisories `npm
   audit` reports on the old lockfile: not semver GHSA-rfgr-cjwv-66j6 and not minimatch
   GHSA-hqmv-qgp3-jx75. The catalog comment itself records the semver one as "not yet
   raised by Dependabot". Both were found here by running `npm audit` by hand, which is
   what the decision says no check needs to do. The decision not to run an audit in the
   self-check can stand on its first reason; the second is stated more strongly than
   the evidence supports.
Both fixed on the branch after this review by the specifying session, as prose fixes with
no doubt about the right answer: the release note and this plan's Goal now say seven
alerts, one critical, on `.tropis/package-lock.json`, and so does the item's `value` in
`feature-catalog.yaml` in the shipping commit; FW-073's sentence now says Dependabot
raises most advisories, not all, and that a refresh runs `npm audit` by hand.

3. Everything else measured as written: the advisory ids and floors in the guard's two
   reasons (glob fixed from 14.0.6, minimatch from 11.0.8), the versions in the handover,
   the unchanged package paths, the engines, and the handover's figures.

### Outstanding disposition

- *This repository's own alerts on `.tropis/package-lock.json` close only when a release
  carrying this lockfile is installed here* — dropped, no backlog item: nothing is left
  to build. The installed release changes only by installing one, the next `/release`
  and its install do it, and the seven open alerts on that file stay visible on GitHub
  until then, so nothing is forgotten by not tracking it.

### Learnings routed

None written anywhere by this review. Finding 1 is particular to this note. Finding 2
may generalise (Dependabot does not raise everything `npm audit` reports), but one
day's reading of two advisories is not a verified cause, so it is left to the author
with the decision sentence and not routed as a rule.

### Merged because

The lockfile audits clean, installs the same packages with Jest 30.5.2, and passes the
guard and the self-check; the reviewer withheld approval at `57a5508` only for findings 1
and 2, both prose, which the specifying session then fixed on the branch as *Found* says.

### Tests changed

- `guards/dependency-overrides.test.js` — **adapts**. Its diff was read on its own: it
  changes only the `why` strings of the `glob` and `minimatch` entries in `OVERRIDES`.
  No `via`, no key, no test and no assertion changes, and the suite still runs 7 tests,
  all passing. It moves no expectation.
