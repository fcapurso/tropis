# The test tools Tropis installs have no known vulnerabilities — Implementation Plan

> **For agentic workers:** this plan is built by its author, not dispatched. Read
> *Shape* first.

**Goal:** `templates/package-lock.json`, which setup and every update copy into a
project's `.tropis/`, pins no package with a known advisory: `npm audit` on it prints
`found 0 vulnerabilities`, and a project that takes the next release sees the 14
Dependabot alerts Tropis's Jest dependencies gave it close.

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
