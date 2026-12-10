# Stages that share one resource take turns, and a wait bills no runner — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a stage script can run a command under a lock on `origin` named for the
resource it shares, so two pipeline runs that use one test account or one site take
turns; a run that cannot have the lock soon gives up instead of holding a billed runner,
and whoever releases the lock re-runs it.

**Backlog item:** `stage-lock-for-shared-resources` in `feature-catalog.yaml` (type
feature).

**One plan:** what becomes true is one sentence — a stage that shares a resource with
other runs takes turns with them under a lock on `origin`, without a billed wait.

**Model tier: Large.** The script is specified as behaviour, messages and exit codes, not
verbatim: it is concurrent code against a remote, and its tests need judgment about
races and time. The operator-guide text and the decision record are given verbatim.

**Merge authority: parent review.** The specifying session reviews and merges. Stop
after Task 5; do not open a pull request, write a review record or merge.

**Merges after:** plan-job-restores-packages-only-for-the-framework-stage, draft-pull-request-takes-the-token-when-ready

**What the specifying session verified on 2026-12-10, against `origin/main` at `c42a400`
(git 2.43.0, Node v22.23.5, Linux x86_64, in a Claude Code cloud session):**

- `scripts/merge-token.mjs` is the pattern this backlog item names: a branch on `origin`
  whose last commit sits on the empty tree and whose message carries the state, read
  with `ls-remote` and `fetch`, and written only by
  `git push --force-with-lease=<ref>:<sha-read>` of a new commit (`readMarker`,
  `emptyTree`, `pushMarker`, near lines 175-217). A push that lost the lease is told
  apart from any other refusal by its output (`stale info|already exists|fetch first`).
  Its tests, `guards/merge-token.test.js`, run against a local bare repository as
  `origin`, and stub `gh` with a script first on `PATH` that logs each call
  (near lines 544-620).
- Stage scripts run through `runScript` in `scripts/pipeline.mjs` (near line 1289) as
  `bash pipeline/<stage>.sh` from the project root. Stage steps in
  `templates/github/tropis-pipeline.yml` pass `TROPIS_SECRETS: ${{ toJSON(secrets) }}`,
  which `pipeline.mjs` (near line 1146) exports as one environment variable per secret,
  so `GITHUB_TOKEN` reaches the stage, and `gh` reads `GITHUB_TOKEN`. The checkout step
  leaves its token configured for `origin`, so a stage's `git push` carries whatever
  `contents` permission the job has. Stage jobs run `node .tropis/scripts/...` without
  installing `.tropis/`'s packages, so a script a stage calls imports only Node
  built-ins.
- `templates/pipeline-caller.yml` grants the pipeline `actions: read`,
  `contents: read`, `pull-requests: read`, and says a stage that needs more adds it
  there. Jobs in `tropis-pipeline.yml` other than `plan` list no permissions and so
  have the caller's.
- A job-level `concurrency` group with `cancel-in-progress: false` keeps at most one
  running and one pending job per group; a newer pending job cancels the older pending
  one (GitHub Actions documentation, *Using concurrency*; the comment above
  `branch-create` in `tropis-pipeline.yml` says the same). So a third run that queues on
  a group cancels the second's job: a group serializes at most two runs.
- `POST /repos/{owner}/{repo}/actions/runs/{run_id}/rerun-failed-jobs` re-runs a
  finished run's failed jobs and the jobs that depend on them, and needs `actions: write`
  for `GITHUB_TOKEN`; GitHub refuses it while the run is still in progress.
- `scripts/installed-scripts.txt` lists the scripts installed into a project's
  `.tropis/scripts/`; `guards/sprint.test.js` and `guards/team-member-cli.test.js` list
  some of them by name for their own reasons and need nothing here.
- The last decision on `origin/main` is FW-096. Other sprint plans may take FW-097 before
  this one merges.
- No backlog item was in `building` when this plan was written.

**Decided by the specifying session:**

1. **A script of its own, `scripts/stage-lock.mjs`**, installed into `.tropis/scripts/`,
   rather than a `pipeline.mjs` option. A stage wraps the commands that use the
   resource: `node .tropis/scripts/stage-lock.mjs run <name> -- <command> [args...]`. A
   wrapper owns the heartbeat for exactly as long as the command runs, and a stage
   locks only the part of its work that uses the resource, not its install or build.
2. **The lock for `<name>` is the branch `tropis/stage-lock/<name>` on `origin`.**
   `<name>` is lower-case letters, digits and hyphens, starting with a letter, at most 40
   characters; anything else is refused with exit 2 before any git command. Every
   write is a new commit on the empty tree pushed with `--force-with-lease` on the
   commit that was read (empty when the branch does not exist), as `merge-token.mjs`
   does. The branch is never deleted. The marker's message:

   ```
   stage lock <name>

   holder: <holder>
   taken: <ISO 8601 UTC, seconds>
   heartbeat: <ISO 8601 UTC, seconds>
   gave-up: <run id>
   ```

   with zero or more `gave-up:` lines, oldest first. Free is `holder: none`, with no
   `taken` or `heartbeat`, and its `gave-up:` lines. A branch that does not exist is
   free with an empty list. A message that names no holder reads as held by
   `(unknown)` with no heartbeat, which counts as stale.
3. **The holder** is `--holder <name>` when given; else, where `GITHUB_RUN_ID` is set,
   `run <GITHUB_RUN_ID> attempt <GITHUB_RUN_ATTEMPT> job <GITHUB_JOB>`; else
   `local <pid>`. `none` is refused as a holder.
4. **Taking.** `run` reads the lock every `--interval` seconds (default 15). Free: push
   a marker naming itself, keeping the list; a lost lease reads again at once. Held with
   a heartbeat less than five minutes old: wait. Held with a heartbeat five minutes old
   or older, or none: break it, by pushing its own marker with the lease on the stale
   commit, keeping the list, and print
   `Stage lock <name>: broke the lock held by <holder>, whose heartbeat is <n> minutes old.`
   on stderr. The five minutes are fixed (`STALE_MINUTES = 5`): a cancelled job's
   processes are killed without running any cleanup, so only the missing heartbeat
   says the holder is gone.
5. **Holding.** Once taken, `run` starts the command (`spawn`, `stdio: 'inherit'`, the
   environment unchanged, the working directory unchanged) and pushes a new marker every
   minute (`HEARTBEAT_SECONDS = 60`) with `heartbeat` set to now, the rest as read. A
   lost lease reads again: if it still names this holder (a waiter added itself to the
   list), push again on the new commit; if it names another holder, the lock was broken
   under it: send the command `SIGTERM`, print
   `Stage lock <name>: the lock was broken by <holder> while the command ran; stopped it.`
   and exit 4 once the command has exited. A heartbeat push that fails for any other
   reason is retried on the next beat, and three failures in a row are reported on
   stderr each time but never stop the command.
6. **Giving up, which keeps the wait unbilled.** `--wait <minutes>` (default 2; `0`
   allowed) bounds the wait. When it passes with the lock still held and fresh, `run`
   adds `gave-up: <GITHUB_RUN_ID>` to the lock's list (once: a run already listed is
   not listed again) with a lease push, re-reading on a lost lease, and exits 3 with
   `Stage lock <name>: gave up after <m> minutes; held by <holder>. Run <id> is listed on the lock, and whoever releases it re-runs this run's failed jobs.`
   Without `GITHUB_RUN_ID` nothing is listed, and the line ends
   `held by <holder>. Nothing is listed: no GITHUB_RUN_ID.` A wait never breaks a fresh
   lock, however long it has been held.
7. **Releasing.** When the command exits, whatever its status, `run` first re-runs the
   listed runs, then releases. For each listed run id, in order, it calls
   `gh api -X POST repos/<GITHUB_REPOSITORY>/actions/runs/<id>/rerun-failed-jobs`. A run
   re-run, or one GitHub answers 404 for, leaves the list; one refused for any other
   reason stays listed for the next release, and `run` prints on stderr
   `Stage lock <name>: could not re-run run <id>: <gh's first error line>. It stays listed; re-running it needs actions: write.`
   Without `GITHUB_REPOSITORY`, or without `gh` on `PATH`, nothing is re-run, every entry
   stays, and one line says why. Then it pushes the free marker carrying the entries that
   stay, with the lease on its own last marker; a lost lease re-reads, and if the lock
   still names this holder it releases again on the new commit, merging any entries a
   waiter added meanwhile, and otherwise leaves the lock alone. `run` then exits with
   the command's status (a signal-killed command: 128 plus the signal number). A
   release that cannot be pushed is reported on stderr and does not change the exit
   status: the next waiter breaks the lock after five minutes.
8. **A signal to `run` itself** (`SIGINT`, `SIGTERM`) is passed to the command, and the
   release above still runs when the command exits. This is best effort; nothing relies
   on it.
9. **Could not reach the lock.** A read or a push refused for any reason other than a
   lost lease, while taking: exit 2 without running the command, with
   `Stage lock <name>: could not reach the lock: <git's first error line>. A stage that takes a lock needs contents: write from the workflow that calls the pipeline.`
   The command never runs without the lock.
10. **`status <name>`** prints one line, exit 0:
    `Stage lock <name>: free.` or
    `Stage lock <name>: held by <holder> since <taken>, heartbeat <n> minutes ago.` with
    `, stale` appended when five minutes or older, and in both cases
    ` Listed to re-run: <ids>.` appended when the list is not empty. Exit 2 when it
    cannot be read.
11. **Options for tests only**, said so in the usage comment: `--heartbeat <seconds>`
    and `--stale <seconds>` replace 60 and 300. `--interval` and `--wait` are real
    options. A refused option or a missing `--` before the command exits 2 with a usage
    line.
12. **The commit identity is fixed**, passed to `commit-tree` with `-c user.name=...`
    and `-c user.email=...`, so a runner with no git identity configured can write the
    lock. Use a name and an address that name nobody and pass
    `guards/private-material.test.js` (e.g. `Tropis stage lock` and an address at
    `example.invalid`; if the guard refuses it, pick one it allows and say so).
13. **No change to the shipped workflows or the caller template.** A project that locks
    a stage grants `contents: write`, and `actions: write` for the re-runs, in its own
    `.github/workflows/pipeline.yml`; the guide says so. Granting them to every project
    would give every stage write access it does not need.
14. **Decision record** FW-097, or the next free number at rebase (Task 4).

---

## Delivers

stage-lock-for-shared-resources

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-stage-lock -b plan/stage-lock-for-shared-resources origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency, and no import of a package in `scripts/stage-lock.mjs`**: Node
  built-ins only. Do not lower, skip or delete a guard or a test.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from. `merge-token.mjs` is this
  repository's own and may be followed closely; import from it only what it already
  exports, or copy the few helpers you need.

## Acceptance criteria (as the claim set them)

1. Tropis ships a stage helper for a lock on `origin`, a branch changed only by
   `git push --force-with-lease`, with a heartbeat every minute, broken by a waiter
   once the heartbeat is five minutes old, since a cancelled job's scripts never hear
   the cancel.
2. A run that waits longer than a set time gives up and is listed on the lock, and
   whoever releases the lock re-runs the failed jobs of the listed runs, which needs
   `actions: write`.
3. The pipeline's documentation says when a stage needs the lock, why a concurrency
   group does not do it, and that the caller grants `contents: write`.

| Criterion | Evidence this plan produces |
|---|---|
| 1 | `guards/stage-lock.test.js`: two simultaneous `run`s never overlap their commands; a heartbeat moves while the command runs; a stale lock is broken and a fresh one is not; the holder whose lock was broken stops its command; every write is a lease push (a stale-lease push is lost, never forced). `scripts/installed-scripts.txt` lists the script. |
| 2 | `guards/stage-lock.test.js`: a wait past `--wait` exits 3 and lists the run once; the release calls `rerun-failed-jobs` for each listed run, drops the re-run and 404 entries, and keeps a refused one with its line. |
| 3 | `templates/README.md`, *The pipeline*, the paragraphs given in *3. The operator guide*. |

## The change

### 1. `scripts/stage-lock.mjs`

New, executable, `#!/usr/bin/env node`, first comment line
`// Shared machinery: no part of this file is project-owned.` (as `merge-token.mjs`),
then a usage comment in the style of `merge-token.mjs`'s: what the lock is, the marker
format, the commands, options and exit codes (0 or the command's status, 2 refused or
unreachable, 3 gave up, 4 broken under it). Behaviour: *Decided* 2-12. The project root
is the git top level of the working directory; outside a repository, or with no remote
named `origin`, exit 2 naming which.

Export what the tests need to read and build markers (for example `lockRef(name)`,
`parseLock(message)`, `lockMessage({...})`, `STALE_MINUTES`, `HEARTBEAT_SECONDS`), and
run the CLI only when the file is the entry point, as `merge-token.mjs` does.

### 2. `guards/stage-lock.test.js`

Jest, ES modules, in the style of `guards/merge-token.test.js`: each case makes a bare
repository as `origin` and a clone, runs the CLI as a child process with an environment
built explicitly (delete `GITHUB_RUN_ID`, `GITHUB_RUN_ATTEMPT`, `GITHUB_JOB`,
`GITHUB_REPOSITORY`, `GITHUB_TOKEN` and `GH_TOKEN` unless the case sets them: the
self-check may itself run in Actions), and a stub `gh` first on `PATH` that logs every
call and answers from a per-case file. Short `--interval`, `--heartbeat` and `--stale`
keep it fast; no case should take more than ~15 seconds. At least:

1. `run` on a free lock runs the command, exits with its status (0 and a non-zero one),
   and leaves the lock free (`holder: none`).
2. Two `run`s started together on one name, each command appending `start`/`end` with
   its pid to a shared file and sleeping briefly: the file never shows two `start`s
   without an `end` between them, and both exit 0. Repeat three rounds.
3. While the command runs (sleep longer than two `--heartbeat 1` beats), the lock's
   `heartbeat` advances and `holder` is this run's.
4. A lock whose marker was written directly with a `heartbeat` older than `--stale` is
   broken: the command runs and stderr has the `broke the lock held by` line. One with a
   fresh heartbeat and `--wait 0` is not broken: exit 3 and the command never ran.
5. Giving up with `GITHUB_RUN_ID=111`: exit 3, the `gave up after` line, and the lock
   lists `gave-up: 111`; a second give-up with the same id does not list it twice; the
   holder's fields are unchanged.
6. Release re-runs: the lock written with `gave-up: 111`, `112`, `113`, stub `gh`
   answering 111 success, 112 HTTP 404, 113 HTTP 403; `run` with
   `GITHUB_REPOSITORY=owner/repo` calls
   `api -X POST repos/owner/repo/actions/runs/<id>/rerun-failed-jobs` for each in
   order, leaves the lock free listing only `113`, and prints the `could not re-run run 113`
   line. Without `GITHUB_REPOSITORY`: no `gh` call, all three stay.
7. A waiter that lists itself while the holder runs does not stop the holder: the
   holder's next heartbeat keeps the `gave-up` line, and the release re-runs it.
8. Broken under it: while a holder runs a long command, the test pushes (with a lease) a
   marker naming another holder; the holder exits 4 with the `broken by` line and its
   command was stopped (it never wrote its `end`).
9. Refusals, exit 2 and no git write: a bad name (`Bad_Name`, a name of 41 characters),
   `--holder none`, no `--`, an unknown option, a clone whose `origin` refuses pushes
   (point `origin`'s push URL at a missing path) with the `contents: write` line and
   the command not run.
10. `status`: free; held with heartbeat age; `, stale`; the re-run list.

### 3. The operator guide

In `templates/README.md`, *The pipeline*, insert after the paragraph that begins
"A push to an open pull request cancels that pull request's run" these paragraphs,
verbatim:

```markdown
A stage that uses something every run shares, such as one test account or one site,
fails at random when two pull requests run at once. Give it the stage lock: in its
script, run the commands that use the shared thing as
`node .tropis/scripts/stage-lock.mjs run <name> -- <command>`, with one name per shared
thing, such as `test-account`. Runs then take turns. A stage that uses only its own
environment, or nothing shared, needs no lock. A `concurrency` group does not do it:
GitHub keeps one running and one pending job per group, and a third run's job cancels
the pending one instead of queueing behind it.

The lock is the branch `tropis/stage-lock/<name>` on `origin`, so the workflow that calls
the pipeline must grant `contents: write`, and `actions: write` for the re-runs below:
add them to the permissions in `.github/workflows/pipeline.yml`. While the command runs,
the lock records a heartbeat every minute. A job that is cancelled stops without a word
to its scripts, so a run that finds the heartbeat five minutes old breaks the lock and
takes it. A run that cannot have the lock within two minutes (`--wait <minutes>` changes
it) does not hold a billed runner waiting: it fails, listed on the lock, and whoever
releases the lock re-runs that run's failed jobs. A re-run GitHub refuses stays listed
for the next release. `node .tropis/scripts/stage-lock.mjs status <name>` says who holds
the lock and which runs wait for a re-run.
```

### 4. The decision record

Append to `framework/DECISIONS.md`, with the next free number (FW-097 unless another
plan took it):

```markdown
## FW-097: A stage that shares a resource takes turns under a lock on origin

**Context:** A stage that uses something every run shares, one test account or one site,
fails at random when two pull requests run at once. A job `concurrency` group does not
serialize them: GitHub keeps one running and one pending job per group and cancels the
older pending one, so a third run cancels the second's job. One project built a lock on
the merge token's pattern and later stopped billing the wait.

**Decision:** `stage-lock.mjs run <name> -- <command>` runs the command under the branch
`tropis/stage-lock/<name>` on `origin`, written only by lease pushes of commits on the
empty tree, as the merge token is. The holder records a heartbeat every minute, and a
waiter breaks a lock whose heartbeat is five minutes old, because a cancelled job's
scripts are killed without cleanup. A run that cannot have the lock within a set wait,
two minutes by default, fails and lists its run on the lock, and the release re-runs the
failed jobs of the listed runs. A wrapper rather than take and release commands, so the
heartbeat lives exactly as long as the command. The shipped workflows grant nothing
more: a project that locks a stage grants `contents: write` and `actions: write` itself.

**Rejected:** a `concurrency` group, which cancels instead of queueing; waiting on the
runner until the lock frees, which bills every minute of the wait; a lock that expires
after a fixed time, which a long test outlives; granting write permissions in the
shipped caller, which every stage of every project would then hold.

**Consequences:** A run that gives up pays one job's setup again when re-run. A re-run
GitHub refuses, because the listed run is still in progress or the token lacks
`actions: write`, stays listed for the next release, so a run can wait for the next use
of the lock. A holder that dies leaves the lock for up to five minutes.
```

### 5. Installed

Add `stage-lock.mjs` to `scripts/installed-scripts.txt`, after `merge-token.mjs`. If a
guard then requires another change (an installed-files list, an update fixture), make
it only if that file is in *File Structure*; otherwise stop and hand back with the
guard's output.

## Traps

- **The self-check reads `HEAD` only.** Commit before each run.
- **Run one guard alone with `bash scripts/check-blueprint.sh --guard <name>`**, from
  committed `HEAD`, e.g. `--guard stage-lock`. It may run the guard in the composed
  project rather than the export; the guard needs only git, node and its own stub, so
  either works.
- **`npm --prefix .tropis test` runs the installed release's checks, not this source.**
  It must stay green; it shows nothing of this change.
- **Do not edit `.github/workflows/`.** Those are this repository's installed copies.
- **Races in tests.** Two child processes pushing to one bare repository: one lease push
  loses, and the loser must re-read, never fail. A test that passes on a rerun with
  nothing changed is a bug (workflow, *Merging*): run the guard three times and paste
  each `Tests:` line.
- **Timers keep the process alive.** Clear the heartbeat interval before the release, or
  `run` never exits.
- **`git push --porcelain` exits non-zero on a lost lease.** Tell a lost lease from a
  refusal by its output, as `merge-token.mjs` `pushMarker` does, and test the refusal
  path (case 9) so the two are not confused.
- **A shallow checkout.** In a stage the clone is shallow; `ls-remote` and `fetch` of
  the lock branch alone work there, as the merge token's do. Do not rely on history.
- **The framework-integrity guard.** A path in backticks under `docs/`, `scripts/` or
  `.claude/` in a framework document must exist. The guide names
  `.tropis/scripts/stage-lock.mjs`, which that guard does not check; do not add a
  backticked `scripts/...` path to a framework document.
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*.

## File Structure

| File | Change |
|---|---|
| `scripts/stage-lock.mjs` | new: the stage lock |
| `guards/stage-lock.test.js` | new: its cases |
| `scripts/installed-scripts.txt` | one line |
| `templates/README.md` | *The pipeline*: two paragraphs |
| `framework/DECISIONS.md` | FW-097 |
| `docs/superpowers/plans/2026-12-10-stage-lock-for-shared-resources.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output. The backlog item's move to `shipped` is the reviewing session's (FW-089).

Doc closeout, decided by the specifying session: the operator guide and the decision
record are the closeout. No rule: the guide is where a project author reads what goes in
`pipeline/`. The product README is refreshed at `/release`. A release-note line is the
developer's at `/release`.

## Tasks

### Task 0 — Setup in the worktree

`npm --prefix .tropis ci`, then `git status --porcelain` (expected: nothing), then
`bash scripts/check-blueprint.sh` (expected: last line starts `Self-check passed`).
Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — Tests, red first

Write *2. `guards/stage-lock.test.js`*. Commit. Run
`bash scripts/check-blueprint.sh --guard stage-lock`: it fails because the script does
not exist. Paste the `Tests:` line.

### Task 2 — The script

Write *1. `scripts/stage-lock.mjs`*, `chmod +x`. Commit. Run `--guard stage-lock` three
times: all pass each time. Paste each `Tests:` line.

Red check, in a throwaway commit dropped after (`git reset --hard HEAD~1`): make the
take push with `--force` instead of the lease. Case 2 (or another) must fail. Paste the
line, and say which case caught it.

### Task 3 — Installed

Make *5*. Commit. Run the full self-check, `bash scripts/check-blueprint.sh`. Paste the
last line.

### Task 4 — Guide and decision

Make *3* and *4*. Commit.

### Task 5 — Verification and handover

1. Everything committed: `npm --prefix .tropis test` (paste the `Tests:` line),
   `bash scripts/check-blueprint.sh` (paste the last line), and
   `git diff --stat origin/main...HEAD` (paste it; every file in *File Structure*).
2. Read your own diff for private material (names, home paths outside `/home/user`,
   hostnames).
3. Append `## Handover report` to this plan with the six sections the planning rule
   names: Task completion, Verification results (each command, its output, and the tool,
   version, operating system and architecture — never the computer's name), Scope,
   Judgment calls, What the plan got wrong, Outstanding (say the change has no screen,
   so there is no developer check, and that the lock on a real pipeline run, its
   re-run with `actions: write` and `GITHUB_TOKEN` reaching the stage through
   `TROPIS_SECRETS`, are observed after a release carrying this is installed in a
   project that locks a stage). Commit, and run the self-check again on that commit.
4. `git push -u origin plan/stage-lock-for-shared-resources`. **Do not open a pull
   request**, write a review record, set auto-merge or merge. Leave the worktree in
   place.

## Handover report

### Task completion

- **Task 0** done: `npm --prefix .tropis ci` exit 0, `git status --porcelain` printed
  nothing, the self-check's last line was `Self-check passed: every guard caught its
  defect, the clean baseline passed, and the framework repository's own guards passed.`
  Run with git 2.43.0, Node v22.23.5, on Linux x86_64, in a Claude Code cloud session.
- **Task 1** done: the guard committed alone; `--guard stage-lock` failed with
  `Cannot find module '../scripts/stage-lock.mjs'` and `Tests:       0 total`.
- **Task 2** done: `scripts/stage-lock.mjs`, executable. Its first runs showed two
  defects of mine, fixed before the commit that landed (the working commits were squashed
  into it): `jest.setTimeout` is undefined under ES modules, so each case takes its
  timeout as `it`'s third argument; and case 2 failed with exit 2 (see *Judgment calls*,
  the remote's ref race). Red check done in a throwaway commit, dropped.
- **Task 3** done: `stage-lock.mjs` after `merge-token.mjs` in
  `scripts/installed-scripts.txt`. No guard asked for another file.
- **Task 4** done: the two paragraphs verbatim in `templates/README.md`, *The pipeline*,
  after the paragraph on cancelling a pull request's run; FW-097 (still free on
  `origin/main` at `b64d46f`) appended verbatim to `framework/DECISIONS.md`.
- **Task 5** done: below. Branch pushed; no pull request, review record, auto-merge or
  merge token.

### Verification results

All with git 2.43.0, Node v22.23.5, Jest from the self-check's `templates/package-lock.json`,
on Linux x86_64.

- `bash scripts/check-blueprint.sh --guard stage-lock`, three runs on the script's commit:
  `Tests:       16 passed, 16 total` each time (and five earlier runs of the same code,
  each `16 passed`, about 18 s a run).
- Red check, `--force-with-lease=...` replaced with `--force` in `pushLock` (every write,
  the take's included), throwaway commit: `Tests:       2 failed, 14 passed, 16 total`.
  Failing: `7. a waiter that lists itself does not stop the holder, whose release re-runs it`
  (the holder's forced heartbeat erased the waiter's `gave-up` line) and
  `8. stops its command and exits 4 when the lock is broken under it` (the forced
  heartbeat overwrote the breaker's marker, so the holder never noticed). Case 2 did not
  catch it: its two runs rarely read the free lock in the same instant.
- Self-check after Task 3: `Self-check passed: every guard caught its defect, the clean
  baseline passed, and the framework repository's own guards passed.`
- After Task 4, `npm --prefix .tropis test`: `Test Suites: 14 passed, 14 total`,
  `Tests:       254 passed, 254 total`.
- After Task 4, `bash scripts/check-blueprint.sh`: exit 0, last line `Self-check passed:
  every guard caught its defect, the clean baseline passed, and the framework repository's
  own guards passed.`
- The self-check runs again on this report's commit; its result is in the reply to the
  dispatching session, since this report cannot contain the run of its own commit.

### Scope

`git diff --stat origin/main...HEAD` before this report:

```
 docs/backlog-board/BOARD.md   |   6 +-
 framework/DECISIONS.md        |  28 +++
 guards/stage-lock.test.js     | 435 ++++++++++++++++++++++++++++++++++++++++
 scripts/installed-scripts.txt |   1 +
 scripts/stage-lock.mjs        | 452 ++++++++++++++++++++++++++++++++++++++++++
 templates/README.md           |  20 ++
 6 files changed, 939 insertions(+), 3 deletions(-)
```

plus this plan file. Every file is in *File Structure* except
`docs/backlog-board/BOARD.md`: the installed pre-commit hook rebuilt it on the Task 1
commit, because the guard's `covers unit: stage-lock-for-shared-resources#1` / `#2` tags
(required by the tests rule) turn criteria 1 and 2 from `gap` to `unit`. The board guard
(`.tropis/guards/board-file.test.js`) requires the board current, so reverting it would
turn `npm --prefix .tropis test` red. It is the generated board the workflow lists among
the files every plan touches. Worktree used: `../tropis-stage-lock`, branch
`plan/stage-lock-for-shared-resources`, from `origin/main` at `465a6f5`.

### Judgment calls

- **A push that loses the race on the remote's ref update is a lost lease.** Two runs
  that both passed the client-side lease check race in the receiving repository, and the
  loser's push fails with `remote: error: cannot lock ref '<ref>': is at <sha> but
  expected <sha>`. `merge-token.mjs`'s pattern (`stale info|already exists|fetch first`)
  does not match it, so case 2 failed with exit 2 in three runs out of three until
  `pushLock` also matched `is at <sha> but expected`. The same gap exists in
  `merge-token.mjs` `pushMarker`, which would report a lost race as an error; not changed
  here (outside the table).
- Commit identity `Tropis stage lock` / `stage-lock@example.com`: an address at
  `example.invalid`, the plan's example, is refused by `guards/private-material.test.js`
  (its allowlist is `example.com|org|net|test` and `*.example`).
- Every message of `run` goes to stderr, so the command's stdout stays its own; `status`
  prints on stdout.
- A lock with no heartbeat (a message naming no holder) is broken with
  `broke the lock held by (unknown), which records no heartbeat.`, and `status` says
  `held by (unknown) since an unknown time, no heartbeat, stale.`
- A lock broken under its holder is not released and its list is not re-run: it belongs
  to the breaker.
- A give-up whose lease is lost reads again from the top of the take loop, so a lock that
  freed meanwhile is taken rather than given up on. A give-up push refused for another
  reason exits 2 with the `contents: write` line.
- On a release whose lease is lost, entries a waiter added are kept listed, not re-run
  (the plan's "merging"); they are re-run at the next release.
- Heartbeat failures: from the third in a row, each is reported on stderr; the command
  goes on. A command that cannot be started exits 127 after the release.
- `--stale` is accepted by `status` too, for tests; `--holder` must be one non-empty line.
- Extra cases beyond the plan's ten: the message round-trip, a no-holder marker broken
  (4b), and refusal outside a repository and without `origin` (9b).
- Written from `scripts/merge-token.mjs` (this repository's own), whose helpers
  (`readMarker`, `pushMarker`, `firstLine`, `isoSeconds`, the entry-point check) were
  copied and adapted; no other source.

### What the plan got wrong

- *File Structure* omits `docs/backlog-board/BOARD.md`, which the pre-commit hook rebuilds
  once the guard carries coverage tags (see *Scope*).
- `example.invalid` is refused by the private-material guard, as the plan allowed for.
- The lease-loss pattern the plan pointed to (`merge-token.mjs`) misses the remote's
  ref-update race; following it exactly made case 2 fail every time.
- The red check's "Case 2 (or another)": case 2 does not catch a forced take; cases 7 and
  8 do.

### Outstanding

- The change has no screen, so there is no developer check.
- The lock on a real pipeline run, its re-run with `actions: write`, and `GITHUB_TOKEN`
  reaching the stage through `TROPIS_SECRETS` are observed only after a release carrying
  this is installed in a project that locks a stage.
- Whether GitHub's remote reports a lost ref-update race in the same words as local git
  (`is at <sha> but expected <sha>`) is not observed; a different wording there would
  read as an error (exit 2) for the run that lost the race.
- `merge-token.mjs` `pushMarker` has the same unmatched race (see *Judgment calls*); a
  candidate backlog item for the reviewing session.

## Review record

### Checks re-run

All with git 2.43.0 and Node v22.23.5 on Linux x86_64, in a Claude Code cloud session,
on `49959f7`.

- `bash scripts/check-blueprint.sh --guard stage-lock`: `Tests:       16 passed, 16 total`.
- Red check, in a throwaway commit dropped after: the lock pushed with `--force` instead
  of the lease. `Tests:       3 failed, 13 passed, 16 total`.
- The full self-check and `npm --prefix .tropis test` are re-run after the rebase onto
  `origin/main`, before the pull request opens; the host's required check runs the
  self-check again on the merge.

### Found

Public exposure: the diff was read for private material; nothing found. The commit
identity is `Tropis stage lock` with an `example.com` address, which names nobody.

- Read `scripts/stage-lock.mjs` against *Decided* 2-12: the take, break, give-up, heartbeat,
  release and re-run paths match; a broken holder neither releases nor re-runs, which
  is right, since the lock is no longer its own.
- The executor's diagnosis of the extra lost-lease wording is plausible and its
  evidence is the case 2 failure it reports; it is the wording local git prints when
  two lease pushes race on the remote's ref update. Whether GitHub words it the same
  way is not known: see below.
- `docs/backlog-board/BOARD.md` is outside *File Structure*. The installed board hook
  rebuilt it from the guard's covers tags; it is the generated board every plan
  touches, and keeping it current is what `board-file` requires. Accepted.

### Outstanding disposition

- `merge-token.mjs` `pushMarker` reads the same remote ref-update race as an error rather
  than a lost lease: a new backlog item, `merge-token-reads-a-raced-lease-as-lost`, to be
  captured with `/idea` after this merges, since the backlog edit belongs to its own
  pull request.
- GitHub's wording of a lost race, the lock on a real pipeline run, the re-run with
  `actions: write`, and `GITHUB_TOKEN` reaching the stage through `TROPIS_SECRETS`: observed
  only once a release carrying this is installed in a project that locks a stage. The
  developer of that project observes them; until then a raced push on GitHub that is
  worded otherwise exits 2, which fails the stage visibly rather than silently.
- No screen, so no developer check.

### Learnings routed

The race between two lease pushes that both pass the client's check generalises to the
merge token; routed as the backlog item above. Nothing else generalises.

### Merged because

Every acceptance criterion has its evidence: the guard covers criteria 1 and 2 and went
red with the lease removed, and the operator guide carries criterion 3.

Fixed in review, after the rebase onto `origin/main`: the draft-pull-request plan took
FW-097 first, so this decision is FW-098 and the script's and guard's references say so;
the operator guide keeps both plans' paragraphs, the draft paragraph first.
