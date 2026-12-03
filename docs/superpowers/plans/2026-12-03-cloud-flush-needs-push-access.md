# A flush from a cloud session says up front that it needs push access — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** in a Claude Code cloud session, `submit-upstream.sh preflight` refuses, with one
line saying what to do, unless GitHub says the signed-in account may push to the
framework, so `/flush-upstream` stops before drafting anything instead of failing at the
fork mid-flush; `open` never asks for a fork there; and the command's fallback for a
refused write names no fork.

**Backlog item:** `cloud-flush-needs-push-access` in `feature-catalog.yaml` (type bug).
Design: `docs/superpowers/specs/2026-12-02-first-cloud-flush-finding.md`, *Forking* and
*Recommendations*.

**One plan:** what becomes true is one sentence — a flush from a cloud session that
cannot push to the framework is refused at its preflight, saying what the session needs.

**Model tier: Small–medium.** The script change and the document wording are given
verbatim; the tests are described case by case against the existing stub.

**Merge authority: parent review.** The specifying session reviews, moves the backlog
item to `shipped`, opens the pull request and merges. Stop after Task 4; do not open a
pull request, write a review record, edit `feature-catalog.yaml` or merge.

**Fresh-agent check:** nothing under `framework/` or `rules/` changes.
`commands/flush-upstream.md` changes what an agent running a flush is told, so the
specifying session runs a probe of it at review and records it; the executor does not.

**What the specifying session verified on 2026-12-03, against `origin/main` at `2b1181b`
(Claude Code 2.1.335 cloud session, bash 5, git 2.43.0, Linux x86_64):**

- The finding measured, on 2026-12-02 in a cloud session, that
  `gh api -X POST repos/fcapurso/tropis/forks` answers 403 `Write access to this GitHub
  API path is not permitted through this proxy`: **a cloud session cannot fork.**
- `scripts/submit-upstream.sh` (208 lines): `preflight` checks gh, `gh api user`, and the
  README's framework address, and prints `OWNER/NAME`; it asks nothing about the
  framework repository itself. `open_pr` reads
  `can_push="$(gh api "repos/$up" -q .permissions.push)"` and, when that is not `true`,
  POSTs `repos/$up/forks` and pushes to `<login>/<NAME>`. `open_checks` (shared with
  `check-open`) never asks `.permissions.push`, and the `check-open` tests assert it
  does not (`nothingSent`).
- A Claude Code cloud session sets `CLAUDE_CODE_REMOTE=true` in the environment of every
  command it runs (seen in this session's `env`; Claude Code documents the variable for
  telling a cloud session apart). Nothing in `scripts/` reads it yet;
  `scripts/own-session-guard.sh` reads `CLAUDE_CODE_REMOTE_SESSION_ID` for another
  purpose.
- `guards/submit-upstream.test.js` builds the spawned script's environment from scratch
  (`env()`: `PATH`, `HOME`, `STUB_*`), so a `CLAUDE_CODE_REMOTE` in the environment the
  suite runs in does not reach the script unless a case sets it. Its stub gh answers
  `GET repos/<upstream>` with `-q .permissions.push` by printing `$STUB_CAN_PUSH`.
- `commands/flush-upstream.md` step 1 is the preflight; step 5's fallback bullet (the
  one starting "where `open` stops on a line from GitHub refusing the write") says the
  branch is pushed "or, where the account cannot push there, to its own fork, created
  with the session's tools". The finding found no such tools in a cloud session.
- `CONTRIBUTING.md`, *From a project*, has the bullets **Pull requests open.** (ending
  "The branch goes to the framework repository or, if you cannot push there, to your
  fork.") and **What you need.**
- `submit-upstream.sh` is listed in `scripts/installed-scripts.txt`: it ships, so the
  change reaches projects at the next release; `RELEASES.md` is drafted from the backlog
  by `/release`, not here.

**Decided by the specifying session:**

1. **Only a cloud session is asked about push access.** On a developer's computer a
   fork still works, so preflight there stays as it is and asks GitHub nothing more.
   Rejected: refusing everywhere without push access (it would break every adopter who
   flushes through a fork today).
2. **A cloud session is told apart by `CLAUDE_CODE_REMOTE=true`**, read once in a
   helper. Rejected: probing the proxy with a fork call (it writes), or guessing from
   `gh auth status` failing (other setups fail it too).
3. **Any answer but `true` refuses**, including a call the proxy refuses because the
   framework is not attached to the session: both need the same remedy, and the finding
   could not tell them apart from inside the session.
4. **`open` refuses the same way before it pushes**, so a flush whose preflight passed
   but whose access changed meanwhile still never asks for a fork.
5. **`check-open` is unchanged.** It runs only after `open` was refused, and its tests
   assert it asks nothing about push access.

---

## Delivers

cloud-flush-needs-push-access

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-push-access -b plan/cloud-flush-needs-push-access origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/` or `CLAUDE.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## The change — `scripts/submit-upstream.sh`

1. After `refuse()`, add:

   ```bash
   # A Claude Code cloud session sets CLAUDE_CODE_REMOTE=true for every command it runs.
   # Its proxy refuses POST repos/{owner}/{repo}/forks, so a flush from there can only
   # push to the framework itself.
   in_cloud_session() {
     [ "${CLAUDE_CODE_REMOTE:-}" = "true" ]
   }

   refuse_no_push() {
     local up="$1"
     refuse "a flush from a Claude Code cloud session pushes to $up itself, and GitHub did not say this session may: attach $up to the session with push access (the session's add_repo tool, or choose it when the session starts), signed in as an account that may push there. A cloud session cannot fork it."
   }

   # cloud_can_push <OWNER/NAME>: succeeds when GitHub answers that the signed-in account
   # may push there. A refused call counts as no.
   cloud_can_push() {
     local answer
     answer="$(gh api "repos/$1" -q .permissions.push 2>/dev/null)" || answer=""
     [ "$answer" = "true" ]
   }
   ```

2. In `preflight`, replace the `if [[ "$trimmed" =~ $re ]]; then … fi` block with:

   ```bash
   [[ "$trimmed" =~ $re ]] || refuse "the framework address is not a GitHub repository: $addr"
   local up="${BASH_REMATCH[2]}/${BASH_REMATCH[3]}"
   if in_cloud_session; then
     cloud_can_push "$up" || refuse_no_push "$up"
   fi
   echo "$up"
   ```

3. In `open_pr`, directly after `open_checks "$root" "$up" "$branch"`, add:

   ```bash
   if in_cloud_session; then
     cloud_can_push "$up" || refuse_no_push "$up"
   fi
   ```

   Leave the `can_push` lines and the fork branch below it as they are: in a cloud
   session they are reached only when `can_push` is `true`.

4. In the usage comment at the top, add to the `preflight` paragraph, after its last
   sentence: "In a Claude Code cloud session (CLAUDE_CODE_REMOTE=true) it also refuses
   unless gh api repos/OWNER/NAME answers that the account may push there, since a
   cloud session cannot fork the framework." Add to the `open` paragraph, after "Refuses
   a branch named main.": "In a Claude Code cloud session it refuses as preflight does
   before pushing, and never asks for a fork."

## Tests — `guards/submit-upstream.test.js`

1. **The stub.** In `STUB_GH`, in the `.permissions.push)` case, answer a refusal when
   `STUB_REPO_REFUSED=1`: print `HTTP 403: Write access to this GitHub API path is not
   permitted through this proxy` to stderr and exit 1, before echoing `$STUB_CAN_PUSH`.
   Nothing else in the stub changes.
2. **Preflight cases**, in `describe('preflight')`, with the address
   `https://github.com/acme/framework`:
   - `asks nothing about the framework repository outside a cloud session`: run with
     `env()`; status 0, stdout `acme/framework`, and no recorded call contains
     `.permissions.push`.
   - `passes in a cloud session whose account may push`: `env({ CLAUDE_CODE_REMOTE:
     'true', STUB_CAN_PUSH: 'true' })`; status 0, stdout `acme/framework`, and exactly one
     recorded call contains `repos/acme/framework` and `.permissions.push`.
   - `refuses in a cloud session whose account cannot push` (`STUB_CAN_PUSH: 'false'`)
     and `refuses in a cloud session that is refused the repository`
     (`STUB_REPO_REFUSED: '1'`), both with `CLAUDE_CODE_REMOTE: 'true'`: status 1,
     stdout empty, stderr one line that contains `acme/framework`, `push access` and
     `cannot fork`.
3. **Open cases**, in `describe('open')`:
   - `refuses in a cloud session that cannot push, and asks for no fork`:
     `open(env({ CLAUDE_CODE_REMOTE: 'true', STUB_CAN_PUSH: 'false' }))`; status 1,
     stdout empty, stderr's last line contains `push access`; `branches(upstream)` and
     `branches(fork)` both `''`; no recorded call contains `/forks`; no call is a pull
     request (`isPullRequest`).
   - `pushes to the framework from a cloud session that can push`: as the existing
     `pushes to the framework itself…` case, with `CLAUDE_CODE_REMOTE: 'true'` added:
     status 0, the branch on `upstream`, nothing on `fork`, no `/forks` call.
4. **The `check-open` cases stay as they are.** Add one: `asks nothing about push access
   in a cloud session` — `checkOpen(named('example'), BRANCH, env({ CLAUDE_CODE_REMOTE:
   'true' }))`, status 0 and `nothingSent()`.

## The command — `commands/flush-upstream.md`

1. In step 1, after the paragraph beginning "The preflight asks GitHub which account gh
   is signed in as", add this paragraph, indented as that one is:

   > In a Claude Code cloud session the preflight also asks GitHub whether that account
   > may push to the framework, and refuses unless it may. A cloud session cannot fork
   > the framework, so a flush from there pushes to the framework itself: the framework's
   > repository must be attached to the session with push access, and the account must
   > be one that may push there. The preflight's line says so; nothing is drafted until
   > it passes.

2. In step 5's fallback bullet, replace

   > pushes the branch with
   > `git push https://github.com/OWNER/NAME.git HEAD:refs/heads/<branch>`, or, where
   > the account cannot push there, to its own fork, created with the session's tools
   > (where `open` had already pushed it before GitHub refused the pull request, this
   > pushes the same commit again and changes nothing);

   with

   > pushes the branch with
   > `git push https://github.com/OWNER/NAME.git HEAD:refs/heads/<branch>` (where `open`
   > had already pushed it before GitHub refused the pull request, this pushes the same
   > commit again and changes nothing); where the account cannot push there, that entry
   > stops, since only `open` makes a fork, and never from a cloud session;

   Keep the line breaks the file uses (it wraps near 90 columns); the words are what
   matters. Nothing else in the file changes.

## The contribution page — `CONTRIBUTING.md`

In *From a project*, **Pull requests open.**, after "The branch goes to the framework
repository or, if you cannot push there, to your fork." add: "From a Claude Code cloud
session it goes to the framework repository only, since a cloud session cannot fork it,
so that session needs the framework's repository attached with push access." In **What
you need.**, after "says which of the two is missing" add ", and, in a cloud session,
whether you can push to the framework". Nothing else changes.

## Traps

- **The self-check reads committed content only.** Commit before
  `bash scripts/check-blueprint.sh`.
- **Run the guard alone** with `bash scripts/check-blueprint.sh --guard submit-upstream`
  (committed `HEAD`; commit first). To see the new cases red against the old script,
  commit the tests first (Task 1) and run it before Task 2.
- **This session's own `CLAUDE_CODE_REMOTE`** does not reach the script under test,
  because `env()` builds its environment from scratch. Keep it so: do not spread
  `process.env` into `env()`.
- **`npm --prefix .tropis test` checks this repository as a project with the installed
  release**, not the source script. Run it anyway.
- **A path in backticks under `docs/`, `scripts/` or `.claude/` in a command must
  exist**, or `framework-integrity` fails. The added command text names no path.
- **The refusal text contains a colon followed by a space.** It is in a shell string,
  not YAML; nothing here goes into `feature-catalog.yaml`.

## File Structure

| File | Change |
|---|---|
| `scripts/submit-upstream.sh` | `in_cloud_session`, `refuse_no_push`, `cloud_can_push`; preflight and open refuse in a cloud session without push access; usage comment |
| `guards/submit-upstream.test.js` | stub answers a refused repository; preflight, open and check-open cases |
| `commands/flush-upstream.md` | one paragraph in step 1; the fork removed from step 5's fallback |
| `CONTRIBUTING.md` | two sentences under *From a project* |
| `docs/superpowers/plans/2026-12-03-cloud-flush-needs-push-access.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output. The specifying session edits `feature-catalog.yaml` and
`docs/backlog-board/bands.yaml` at review, for the move to `shipped`.

Doc closeout, decided by the specifying session: `CONTRIBUTING.md` is updated, since
this changes how a contribution reaches the framework; no decision record, since the
choice follows FW-063 (a cloud session uses what its proxy allows) and the alternatives
are recorded above; no rule change; no upstream queue, this repository is the upstream;
`RELEASES.md` is drafted from the backlog by `/release`.

## Tasks

### Task 0 — Setup in the worktree

`npm --prefix .tropis ci`, then `git status --porcelain` (expected: nothing). Record
`git --version`, `node --version`, `bash --version | head -1` and `uname -sm`.

### Task 1 — The tests, red

Make every change under *Tests*. Commit. Run
`bash scripts/check-blueprint.sh --guard submit-upstream`. Expected: it fails, and the
failing cases include `refuses in a cloud session whose account cannot push`,
`refuses in a cloud session that is refused the repository`, `passes in a cloud session
whose account may push` and `refuses in a cloud session that cannot push, and asks for
no fork`; `asks nothing about the framework repository outside a cloud session` passes
already. Paste the failing case names and the `Tests:` line. If a case you expected red
passes, the case does not test the change: fix it before going on.

### Task 2 — The script

Make every change under *The change*. Commit. Run the guard alone again: every case
passes. Paste the `Tests:` line. Then `bash -n scripts/submit-upstream.sh` (expected: no
output).

### Task 3 — The documents

Make the changes under *The command* and *The contribution page*. Commit. Run
`grep -n "created with the session" commands/flush-upstream.md` (expected: no output;
before the change it prints one line) and
`grep -c "cannot fork" commands/flush-upstream.md CONTRIBUTING.md` (expected: 1 for
each file; before, 0).

### Task 4 — Verification and handover

1. Everything committed: `npm --prefix .tropis test` (paste the `Tests:` line),
   `bash scripts/check-blueprint.sh` (paste the last line, which starts `Self-check
   passed`), the guard alone (paste the `Tests:` line) and
   `git diff --stat origin/main...HEAD` (paste it; every file in *File Structure*).
2. Append `## Handover report` to this plan with the six sections the planning rule
   names: Task completion, Verification results (each command, its output, and the tool,
   version, operating system and architecture — never the computer's name), Scope (with
   the worktree path used), Judgment calls, What the plan got wrong, Outstanding (say the
   change has no screen, so there is no developer check). Commit, and run the self-check
   again on that commit.
3. `git push -u origin plan/cloud-flush-needs-push-access`. **Do not open a pull
   request**, write a review record, set auto-merge or merge. Leave the worktree in
   place.

### After Task 4 — the specifying session

Reviews the branch, re-breaks the change to see the cases go red, runs a probe of
`commands/flush-upstream.md` with a fresh agent (an invented flush from a cloud session
whose preflight refuses for push access: does it stop before drafting and tell the
operator to attach the framework with push access; and, for an `open` refused with HTTP
403 where the account cannot push, does it stop that entry rather than look for a
fork), moves the backlog item to `shipped`, writes the review record, and merges.
