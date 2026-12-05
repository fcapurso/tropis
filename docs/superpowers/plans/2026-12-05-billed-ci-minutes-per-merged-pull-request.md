# One command reports what the pipeline cost per merged pull request — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `node .tropis/scripts/ci-minutes.mjs <from> <to> [--compare <from> <to>]`
prints, for a window of dates, the billed GitHub Actions minutes of the repository's runs
per pull request merged in that window, split by workflow and by job, with the total, and
the same for a second window beside it when asked.

**Backlog item:** `billed-ci-minutes-per-merged-pull-request` in `feature-catalog.yaml`
(type feature). No spec: the backlog item, its comment, and this plan.

**One plan:** what becomes true is one sentence — a project measures what its pipeline
costs per merged pull request with one command.

**Model tier: Medium.** The design, the output and the tests are specified below; the
executor writes the script and its guard against them, which takes judgment about code
but none about the design.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped`, opens the pull request and merges. Stop after
Task 5. Do not open a pull request, edit `feature-catalog.yaml` or merge.

**Merges after:** sprint-status-shows-an-idle-team-member, deciding-and-framework-checks-share-one-job

**No fresh-agent check is owed:** the plan changes no rule and no framework document that
instructs an agent (`framework/DECISIONS.md` gains a record, which instructs nobody;
`templates/README.md` is the operator guide, read by people). **No manual check is
owed:** nothing has a screen; the guard runs the script against a stub `gh`.

## Why

Every saving argued for the pipeline so far (FW-076, FW-078, FW-088, FW-089 and four
flush entries) rests on minutes someone counted by hand, each time re-deriving how GitHub
rounds and what to count. FW-078's evidence: "GitHub bills each job rounded up to a
minute. In first-adopter, 60 runs over two days billed 651 minutes, 169 of them on jobs
that ran 20 seconds or less."

**Chosen: per merged pull request means the window's billed minutes divided by the pull
requests merged in it.** Every run created in the window counts — pull request runs,
pushes to the main branch, closes, schedules, runs started by hand — and the divisor is the
number of pull requests into the default branch whose `merged_at` falls in the window.
That is the cost of landing work, including the runs of pull requests that never merged.

**Rejected:**

- **Attributing each run to a pull request** (by `pull_requests` on the run, by head
  branch, by merge commit). A run from a fork carries no `pull_requests`, a push run on
  the main branch names a commit rather than a pull request, a branch name can be reused,
  and a scheduled run belongs to none. Each rule would need its own exception and would
  still leave runs unattributed.
- **GitHub's billing endpoints** (`settings/billing/usage`). They need an owner's admin
  scope that an agent's `gh` usually lacks, report a whole account rather than a
  repository, and give nothing on a public repository — the one case the backlog item
  asks the command to label.
- **The search API** for merged pull requests (`is:pr is:merged merged:a..b`). It is
  limited to 30 requests a minute and 1,000 results; the pulls list read page by page has
  neither limit.
- **Applying the runner multipliers** (2 for Windows, 10 for macOS). The backlog item asks
  for each job's time rounded up; the command says in its header and in the operator
  guide that minutes are counted as on a Linux runner. Left for a backlog item if a
  project on other runners needs it.

## What the specifying session verified on 2026-12-05, against `origin/main` at `8933312`

(gh against `fcapurso/tropis`, node v22, Linux x86_64, a Claude Code cloud session.)

- `gh api 'repos/{owner}/{repo}/actions/runs?created=2026-12-04&per_page=3&page=1'`
  answered `total_count` 34 and runs with `id`, `name` (the workflow's name, `Pipeline`),
  `event`, `run_attempt`, `created_at`, `head_branch`. GitHub's documentation of *List
  workflow runs for a repository* says the endpoint returns at most 1,000 results for a
  query using `created`, so the command asks one day at a time.
- `gh api 'repos/{owner}/{repo}/actions/runs/47441559727/jobs?filter=all&per_page=5'`
  answered jobs with `id`, `name` (`pipeline / plan`, `pipeline / framework / checks`),
  `run_attempt`, `started_at`, `completed_at`, `conclusion`. A skipped job had
  `completed_at` one second **before** `started_at` (`22:49:27Z` → `22:49:26Z`): a job's
  time is not always positive. GitHub's documentation says `filter=all` returns the jobs
  of every attempt of the run; no re-run run existed in the last 500 runs here to observe
  it, so the command also keeps each job id once (Task 1), which is right whether a later
  attempt repeats an earlier attempt's job under the same id or not.
- `gh api 'repos/{owner}/{repo}'` answered `private` false, `visibility` `public`,
  `default_branch` `main`.
- `scripts/main-status.mjs` exports `originOnGitHub(root, env)` (`{}` or `{ error }`,
  runs git only), and runs `gh` with `{owner}/{repo}` placeholders, which `gh api` fills
  from the repository's remote. Its guard `guards/main-status.test.js` runs the script
  against a stub `gh` placed first on `PATH` (`STUB_GH`, ~line 30), with an origin set to
  a GitHub address so `originOnGitHub` passes and the stub answers.
- A Claude Code cloud session refuses `gh api --paginate` (`workflow.md`, *Merge and
  clean up*: "A list is read page by page, never with `--paginate`").
- `scripts/installed-scripts.txt` lists the scripts a project receives in
  `.tropis/scripts/`; `guards/set-up-project.test.js` (~line 153) and
  `scripts/check-conformance.sh` (~line 138) read it, so adding a line is all an install
  needs.
- The last decision record in `framework/DECISIONS.md` is FW-089.
- `templates/README.md` is installed as a project's `.tropis/README.md`
  (`scripts/set-up-project.sh` ~line 94); its paragraphs on `main-status.mjs` and
  `auto-merge.mjs` are at ~lines 95–115.

---

## Delivers

billed-ci-minutes-per-merged-pull-request

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-ci-minutes -b plan/billed-ci-minutes-per-merged-pull-request origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency.** Node's standard library and `gh` only. Do not lower, skip or
  delete a guard or a test.
- **Never `gh api --paginate`.** Every list is read with `per_page=100&page=N`.
- **Nothing in the guard reaches GitHub.** It runs against a stub `gh` on `PATH`, as
  `guards/main-status.test.js` does.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or computer
  names in anything committed or in the handover. Fixture repositories are
  `acme/example`.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from (`main-status.mjs` and its guard
  are the patterns to follow).

## File Structure

| File | Change |
|---|---|
| `scripts/ci-minutes.mjs` | new: the command (Task 1) |
| `scripts/installed-scripts.txt` | one line, `ci-minutes.mjs` |
| `guards/ci-minutes.test.js` | new: the guard (Task 2) |
| `templates/README.md` | one paragraph (Task 3) |
| `framework/DECISIONS.md` | FW-090 (Task 3) |
| `RELEASES.md` | one bullet under `## [Unreleased]` (Task 3) |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/backlog-board/BOARD.md` | rebuilt with the move to `shipped` (the specifying session, at merge) |
| `docs/superpowers/plans/2026-12-05-billed-ci-minutes-per-merged-pull-request.md` | this plan; the handover report |

## Task 1 — `scripts/ci-minutes.mjs`

A Node ES module, executable (`#!/usr/bin/env node`, mode 755 like its neighbours), whose
second line is `// Shared machinery: no part of this file is project-owned.`, followed by
a module comment that states the usage, the method below (including *Chosen* and the
Linux-minute note from *Why*) and the exits. Model its shape on `scripts/main-status.mjs`:
exported pure functions the guard can call, and a `main` that runs only when the file is
executed directly (copy how `main-status.mjs` detects that).

### Command line

```
node .tropis/scripts/ci-minutes.mjs <from> <to> [--compare <from> <to>]
```

Dates are `YYYY-MM-DD`, in UTC, both ends included. `from` after `to`, a date that is not
a real calendar date, a missing date or any other argument is a command line it does not
understand: it prints the usage to stderr and exits 2. Export
`parseArgs(argv)` returning `{ windows: [{ from, to }, …] }` (one or two windows) or `null`.

### Method

1. `originOnGitHub(root, env)` from `./main-status.mjs`; on `{ error }`, print the
   could-not-tell line (below) and exit 1, without running `gh`.
2. `gh api 'repos/{owner}/{repo}'` → `default_branch`, `private`, `full_name`.
3. **Runs**, for each day `d` of the window: `gh api
   'repos/{owner}/{repo}/actions/runs?created=<d>&per_page=100&page=<n>'`, from page 1
   while the page held 100 runs. Keep each run id once.
4. **Jobs**, for each run: `gh api
   'repos/{owner}/{repo}/actions/runs/<id>/jobs?filter=all&per_page=100&page=<n>'`, page
   by page the same way. Keep each job id once across all pages and attempts. Up to 8 of
   these calls may run at a time (use `child_process.execFile` or `spawn` with promises,
   not `spawnSync`, for this step); the other calls may run one at a time.
5. **Merged pull requests:** `gh api
   'repos/{owner}/{repo}/pulls?state=closed&base=<default_branch>&sort=updated&direction=desc&per_page=100&page=<n>'`,
   page by page, stopping after a page that held fewer than 100 or whose last pull
   request's `updated_at` is before `<from>T00:00:00Z` (a pull request is updated when it
   merges, so none further on merged in the window). Count those whose `merged_at` is at or
   after `<from>T00:00:00Z` and before the day after `<to>`, at `T00:00:00Z`.
6. **Billed minutes of a job** — export `billedMinutes(job)`: when `started_at` and
   `completed_at` are both present and `completed_at` is later, `Math.ceil` of the
   difference in minutes; otherwise 0. So a job of 1 second bills 1, of 60 seconds 1, of
   61 seconds 2, a skipped job whose completion precedes its start 0, and a job not yet
   finished 0.
7. Sum per workflow (the run's `name`) and per job (the workflow's name and the job's
   `name`), and in total. Export `summarise(runs, jobsByRun, merged)` (or a shape of your
   choosing that the guard can call with plain objects) so the counting is tested without
   `gh`.

For a second window, steps 3–7 run again for it; steps 1–2 once.

### Retries

Every `gh` call is tried up to 3 times. A try that exits non-zero, times out (30 seconds),
or answers something that is not JSON is repeated after a pause of 2 seconds, then 4.
After the third failure the command prints the could-not-tell line naming the call's path
and `gh`'s first stderr line, and exits 1. The pause is read from the environment variable
`CI_MINUTES_RETRY_MS` when set (the first pause, the second double it), so the guard can
set it to 0; say so in the module comment. `gh` not installed (ENOENT) is not retried.

### Output

One window (figures illustrative):

```
CI minutes for acme/example, 2026-11-01 to 2026-11-30: 2210 billed minutes over 412 runs, 57 pull requests merged, 38.8 minutes per merged pull request.

Workflow / job                         Minutes  Per merged pull request
Pipeline                                  1900                     33.3
  pipeline / plan                          412                      7.2
  pipeline / framework / checks            380                      6.7
Nightly                                    310                      5.4
  sweep                                    310                      5.4
Total                                     2210                     38.8
```

- Workflows in descending order of minutes, each followed by its jobs in descending order
  of minutes; ties by name. A job that billed 0 minutes is left out; a workflow whose jobs
  all billed 0 is left out.
- Per merged pull request is to one decimal. With no pull request merged in the window,
  the header says `no pull request merged` instead of the per-pull-request figure, and the
  column shows `-`.
- When some runs had not finished, a line after the header:
  `<n> runs had not finished; only their finished jobs are counted.`
- **On a public repository** (`private` false), a line after the header:
  `This repository is public, so GitHub bills none of this: the figures are what the same runs would bill on a private repository.`

With `--compare`, the header line is printed once per window, then one table whose
columns are `Minutes` and `Per merged pull request` for the first window, the same for the
second, and `Change per merged pull request` (second minus first, signed to one decimal,
`-` where either side is `-`). Rows are every workflow and job that billed in either
window, ordered by the second window's minutes.

**Could-not-tell line:** `CI minutes: could not tell — <reason>.`, on stdout, exit 1.

Exits: 0 printed, 1 could not tell, 2 command line not understood.

### Check

`node scripts/ci-minutes.mjs` prints the usage and exits 2;
`node scripts/ci-minutes.mjs 2026-11-02 2026-11-01` exits 2; before Task 1 the file is
missing and both fail with `Cannot find module`.

## Task 2 — `guards/ci-minutes.test.js`

First line `// Level: unit`, then a comment saying what it checks and that it runs the
script against a stub `gh` first on `PATH` in a throwaway repository whose origin is a
GitHub address, as `guards/main-status.test.js` does. The stub answers by path from JSON
files the test writes (a per-path file, plus a per-path counter for calls that fail the
first k times). Set `CI_MINUTES_RETRY_MS=0`.

Each criterion of the backlog item gets at least one case that runs what it describes,
tagged on the line above the case as the tests rule says, for example
`// covers unit: billed-ci-minutes-per-merged-pull-request#2`:

| # | Criterion | Case |
|---|---|---|
| 1 | per merged pull request, by workflow and job, and total | two days, runs of two workflows, four closed pull requests on the pulls page (two merged in the window, one merged the day before it, one closed without merging; only the two count): the script's stdout has the header with the total, the merged count and the per-pull-request figure, each workflow and job row with its minutes and per-pull-request figure, and the `Total` row |
| 2 | rounding, no time, re-run attempts | `billedMinutes` on 1 s, 60 s, 61 s, no `completed_at`, completion before start; and through the script: a run with `run_attempt` 2 whose `filter=all` answer holds attempt 1's three jobs and attempt 2's re-run of one of them (a different id) and repeats one job id twice across pages — the re-run job counts twice (once per attempt), the repeated id once |
| 3 | retry and paging | a jobs call that fails twice then answers succeeds and the figures are right; a call that fails three times gives the could-not-tell line naming the path and exit 1; runs answered as a page of 100 then a page of 1 are all counted and page 3 is never asked (the stub's log shows it); the stub's log shows no `--paginate` |
| 4 | comparing two windows | `--compare` prints both headers and the change column, signed, for a job present in only one window as well |
| 5 | public repository | `private: true` prints no public line; `private: false` prints it |

Also: an origin not on GitHub prints `CI minutes: could not tell — origin is not on
GitHub.`, exits 1, and the stub's log is empty; and `parseArgs` refuses the command lines
Task 1 lists.

Run it: `bash scripts/check-blueprint.sh --guard ci-minutes` (commit first; it runs from
`HEAD`). Before Task 2 it fails because the guard file does not exist; after, it prints
the Jest summary with every case passed. **Then break it on purpose once**: change
`Math.ceil` to `Math.round` in a throwaway commit, run the guard, see the rounding case
fail, and drop the commit (`git reset --hard HEAD~1`). Quote both outputs in the handover.

## Task 3 — the operator guide, the decision and the release note

1. `templates/README.md`: after the paragraph on `auto-merge.mjs` (the one ending in
   `--rebase` … ), add one paragraph, in that page's plain register:

   > `node .tropis/scripts/ci-minutes.mjs <from> <to>` says what the pipeline cost per
   > merged pull request between two dates: the billed minutes of every run created in
   > those days, each job rounded up to a whole minute as GitHub bills it, divided by the
   > pull requests merged into the main branch in the same days, split by workflow and by
   > job. Add `--compare <from> <to>` to see a second window beside the first, for
   > example the month before and after a change. Minutes are counted as on a Linux
   > runner. On a public repository nothing is billed, and it says the figures are what
   > the runs would cost. It asks GitHub through `gh`, page by page, and tries each call
   > three times before it says it could not tell.

2. `framework/DECISIONS.md`: append `## FW-090: Pipeline cost is measured per merged
   pull request by one command`, in the shape of FW-089 (Date 2026-12-05, Status
   Accepted, raised by first-adopter's upstream flush; Decision; Context; Alternatives
   considered — the four *Rejected* items above; Consequences). If another plan has taken
   FW-090 by the time you rebase, take the next free number and say so in the handover.

3. `RELEASES.md`: under `## [Unreleased]`, replace `_Nothing yet._` (if it is still
   there) with one bullet, or add one bullet under the bullets already there:

   > - `node .tropis/scripts/ci-minutes.mjs <from> <to>` reports what your pipeline cost
   >   per merged pull request between two dates, by workflow and by job, and
   >   `--compare <from> <to>` puts a second window beside it, so you can see whether a
   >   change made it cheaper.

## Task 4 — the checks

Commit, then run from the worktree:

```bash
bash scripts/check-blueprint.sh --guard ci-minutes
bash scripts/check-blueprint.sh --guard set-up-project
bash scripts/check-blueprint.sh --guard installed-files
bash scripts/check-blueprint.sh
```

Each `--guard` run ends with Jest's summary, every test passed. The full self-check ends
with `Self-check passed: …`; on `Self-check FAILED`, fix the work and run it again. Also
`node scripts/ci-minutes.mjs` (usage, exit 2) and `git diff --stat origin/main...HEAD`
(only files in the File Structure table).

## Task 5 — the handover report

Append `## Handover report` to this plan file with the six sections the planning rule
names (Task completion, Verification results with each command's actual output and the
tool, version, operating system and architecture, Scope with the diff stat and the
worktree path, Judgment calls, What the plan got wrong, Outstanding), commit it, run
Task 4's checks again on that commit, and push the branch
(`git push -u origin plan/billed-ci-minutes-per-merged-pull-request`). Then stop.

## Traps

- **Task 2's deliberate break is supposed to fail.** Drop the throwaway commit after;
  never push it.
- **`--guard` and the self-check read committed `HEAD` only.** Commit before each run.
- **`{owner}` and `{repo}` stay literal in the `gh api` path**; `gh` fills them. The stub
  matches on the rest of the path.
- **The stub must answer `repos/{owner}/{repo}` exactly** (no further path) with the
  repository object, and every other path by its own rule; an unexpected call exits 99 and
  writes to stderr, as in `main-status.test.js`, so a call the plan did not foresee shows.
- **A skipped job's completion precedes its start** on GitHub: 0 minutes, not an error.
