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
  per-path coverage thresholds). test-exclude depends on glob too, though no call to it was found on Jest's coverage path.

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

## Handover report

Built by the specifying session in a Claude Code cloud session: npm 10.9.9, node v22.24.0,
Linux x86_64.

- `npm audit` on a copy of the old pair: `20 vulnerabilities (19 moderate, 1 high)`
  (`review-evidence/audit-before.txt`). On the new pair: `found 0 vulnerabilities`
  (`review-evidence/audit-after.txt`).
- Lockfile: glob 15.0.21, minimatch 11.0.33, js-yaml 3.16.1, path-scurry 4.1.8,
  `@isaacs/nonrecursive-glob-match` 1.1.15, Jest still 30.5.2. Two packages fall away
  (`minipass`, and path-scurry's own `lru-cache`); none is added.
- `--guard dependency-overrides`: 8 passed. The new case failed when the installed glob's
  `sync` was replaced by one that finds nothing (`1 failed, 7 passed`).
- Jest smoke run in a scratch folder, on the new pair, with `--coverage`, a `projects` pattern
  and a per-path threshold: the test ran and the threshold was applied to the file the pattern
  names, on node v22.24.0 and on node v20.20.2.
- Full self-check: `Self-check passed` (`review-evidence/selfcheck.txt`).
- `npm --prefix .tropis test`: 375 passed.

**What the plan got wrong.** Nothing found. Worth knowing: glob 15 offers a `module-sync`
build, which Node.js 22 loads natively and Jest's own module loader, the guard's included,
does not. So the guard's case runs the CommonJS build and the smoke run the other.

**Outstanding.** This repository's own alerts on `.tropis/package-lock.json` close when a
release with this lockfile is installed here.

## Review record

Reviewed by a fresh agent with only the repository and the evidence folder: a Claude Code subagent
of the building session, on `opus`, in a Claude Code cloud session (node v22.24.0 and v20.20.2,
Linux x86_64). Reviewed at the branch before its last commit.

### Checks re-run

`npm audit` on the old pair (`20 vulnerabilities (19 moderate, 1 high)`) and on the new one
(`found 0 vulnerabilities`), `npm ci` on the new pair, the installed versions, the docs site's
lockfile (audits clean), `--guard dependency-overrides` and `--guard private-material` (passed),
`npm --prefix .tropis test`, the plan check, the guard broken two ways in a throwaway clone, and a
Jest run with a `projects` pattern and a per-path threshold on both Node versions. The full
self-check was left to the pull request's required check.

Public exposure: the whole diff was read; no other project or person, no path, hostname, address or
secret, and no hint of any leak. Search guidance: not applicable, `docs/user/` is unchanged.

### Found

1. **Fixed.** The guard's new case passed `absolute` and `cwd` to glob for `projects`, which
   jest-config does not. It now passes the absolute pattern with `windowsPathsNoEscape` alone. The
   case was broken again afterwards and failed.
2. **Kept.** The guard tagged for criterion 3 holds that each override has an entry, not that its
   reason names an advisory. Read by hand: the glob and minimatch reasons name each advisory
   `npm audit` lists for them. `test-exclude`'s reason, older than this change, is a deprecated
   release and no advisory.
3. **Fixed.** The plan said test-exclude calls glob when coverage is collected; no such call was
   found on Jest's path.
4. **Kept.** glob 15.0.21 and minimatch 11.0.33 are days old. They are the newest releases in the
   ranges, the reviewer found no new install script, and the patched floors date from 2026-12-25.

### Outstanding disposition

This repository's own alerts on `.tropis/package-lock.json`: no backlog item. Installing the next
release closes them.

### Learnings routed

None: nothing here holds beyond this change.

### Merged because

The lockfile audits clean on the day of the merge and the checks above pass.

### Tests changed

- `guards/dependency-overrides.test.js` — **adapts**: two reasons, one new case and two `covers`
  tags. No expectation moves.
