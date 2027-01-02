# The test tools Tropis installs are clear of the new advisories — Implementation Plan

**Goal:** `templates/package-lock.json`, which setup and every update copy into a project's
`.tropis/`, pins no package with a known advisory.

**Backlog item:** `shipped-test-tools-are-clear-of-new-advisories`.

**Built by its author, reviewed fresh.** The deliverable is a regenerated lockfile, whose content
only npm can say.

**Merge authority: self-merge**, after the fresh review.

## Why

Checked on 2027-01-02 at `6d8ab98` (npm 10.9.9, node v22.24.0, Linux x86_64, a Claude Code cloud
session).

- `npm audit` on a copy of the template pair reports `20 vulnerabilities (19 moderate, 1 high)`,
  which counts affected packages. The advisories behind them are in glob below 15.0.14, minimatch
  below 11.0.25, `@isaacs/nonrecursive-glob-match` and js-yaml 3.15.2 (high). All are reached only
  through Jest.
- In that copy, glob overridden to `^15.0.14` and minimatch to `^11.0.25`, then
  `npm install --package-lock-only --ignore-scripts` and
  `npm audit fix --package-lock-only --ignore-scripts`, gives `found 0 vulnerabilities`, with glob
  15.0.21, minimatch 11.0.33, js-yaml 3.16.1 and Jest still 30.5.2. Jest was not run on it.
- glob 15 asks for Node.js `20 || >=22`, which minimatch 11 already asks for, so the prerequisite
  of FW-073 stands.
- `templates/docs-site/package-lock.json` already audits clean.
- `jest-config` asks for glob `^13`, so the override now lifts Jest's glob two majors. Jest calls
  `glob.sync` (jest-config for `projects`, jest-runtime for module paths, `@jest/reporters` for
  per-path coverage thresholds), and test-exclude calls glob when coverage is collected.

## Decisions

1. Raise the two overrides, and refresh the rest only within the ranges dependents ask for.
2. **A test holds the calls.** A new case in `guards/dependency-overrides.test.js` calls the
   installed glob as `jest-config` resolves it, since the override goes past what Jest was
   written for and most projects' runs never reach those calls.
3. **No check runs `npm audit`**, as FW-073 already says.
4. One sentence in FW-073's consequences, one line in the release notes. A project does nothing by
   hand.

## Delivers

shipped-test-tools-are-clear-of-new-advisories

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-new-advisories -b plan/shipped-test-tools-are-clear-of-new-advisories origin/main` |

## Global Constraints

- Edit nothing under `.claude/`, `.tropis/` or `.github/`.
- Add no dependency; do not lower, skip or delete a guard.
- This repository is public: no home paths, hostnames, personal names or other projects' names.

## Traps

- `npm ci` refuses a lockfile that no longer matches `templates/package.json`: regenerate it with
  npm from a copy, never by hand.
- The self-check reads committed content only, and reinstalls `.self-check/` when the lockfile
  changes.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: `guards/dependency-overrides.test.js`, with the new case.
- `integration`: the full self-check installs its tools from the new lockfile and runs every guard
  on them; the pull request's `pipeline / gate` runs it. A run of Jest on the new tools with
  coverage, a per-path threshold and a `projects` pattern, once, in a scratch folder.
- `end-to-end`, `sanity`, `by hand`: none. Nothing is deployed and nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `templates/package.json` | overrides glob `^15.0.14`, minimatch `^11.0.25` |
| `templates/package-lock.json` | regenerated |
| `guards/dependency-overrides.test.js` | **adapts** — the glob and minimatch reasons, a new case for the calls Jest makes, `covers` tags; no expectation moves |
| `framework/DECISIONS.md` | one sentence in FW-073's consequences |
| `RELEASES.md` | one entry under `## [Unreleased]` |
| `feature-catalog.yaml` | the item's move to shipped, with its modules |
| `docs/backlog-board/bands.yaml` | the item's seen status |
| `docs/superpowers/plans/2027-01-02-shipped-test-tools-are-clear-of-new-advisories.md` | this plan, the handover report, the review record |

## Tasks

1. Regenerate the pair from a copy as *Why* says. `npm audit` on the copy prints
   `found 0 vulnerabilities`. Commit.
2. The guard's reasons and new case, FW-073's sentence, the release note. Commit.
3. `bash scripts/check-blueprint.sh --guard dependency-overrides` passes; break the new case once
   (a glob without `sync`) to see it fail. Run the Jest smoke run. Run the full self-check. Write
   the handover report.
4. Fresh review.
