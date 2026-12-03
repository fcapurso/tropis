# A pull request's environment is removed even when its close started no run — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `node .tropis/scripts/pipeline.mjs branch sweep` removes every branch
environment that a project lists as existing, that a closed pull request of the
repository names, and that no open pull request names. The pipeline runs it on every
push to the main branch, and on a schedule and by hand where the calling workflow lists
those triggers, as the caller template will.

**Backlog item:** `sweep-closed-pull-request-environments` in `feature-catalog.yaml`
(type improvement). No spec: the backlog item, its comment, and this plan.

**One plan:** what becomes true is one sentence — a pull request's environment is
removed even when its close started no run.

**Model tier: Medium.** The behaviour is fixed below to a decision table, the command's
lines and the workflow's conditions; the code is not given verbatim, and changing the
conditions of the pipeline's `plan` and `gate` jobs without changing what a push or a
pull request runs needs care.

**Merge authority: parent review.** The specifying session reviews, opens the pull
request, moves the backlog item to `shipped` and merges. Stop after Task 5. Do not open
a pull request, write a review record, edit `feature-catalog.yaml` or merge.

**No fresh-agent check is owed:** the plan changes no rule and no framework document
that instructs an agent (`framework/DECISIONS.md` gains a record, which instructs
nobody). **No manual check is owed:** nothing has a screen, and the guard runs the
command against a fake `gh` and real scripts. Whether a real sweep removes a real
leftover is seen once a project that fills `list.sh` takes the release; that is the
project's work, not this plan's.

## Why

GitHub starts no `pull_request` workflow for a pull request that has a merge conflict
("Workflows will not run on `pull_request` activity if the pull request has a merge
conflict", GitHub's documentation of the `pull_request` event; this repository's own
`rules/planning.md` already says *A pull request in merge conflict starts no run on
GitHub*). That includes the `closed` action. So a pull request closed while in conflict
never runs the `branch-remove` job of `templates/github/tropis-pipeline.yml`, and its
environment stays. Seen on 2026-12-03 in a project that fills `pipeline/branch/`: a
pull request closed with `mergeable_state` `dirty` started no run, and its test build
stayed installed on the project's test site, visible to the people using it.

Rejected, with the developer's agreement on the long-term fix:

- **Handling `closed` under `pull_request_target`**, which GitHub runs whatever the
  conflict state. GitHub's changelog of 2026-11 announced `pull_request_target` blocked
  by default in public repositories from 2026-12-02, it runs with the repository's
  secrets on events a fork can cause, and it fixes only this one cause.
- **Refusing to close a pull request in conflict.** Nothing on GitHub can enforce it.

A sweep fixes this cause and also a lost event and a removal that failed.

## What the specifying session verified on 2026-12-03, against `origin/main` at `4dd24e9`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- **The branch slot.** `scripts/pipeline.mjs` has `BRANCH_ACTIONS = ['create', 'deploy',
  'remove']` (~line 467); `branchSlot(root)` is `filled` when `pipeline/branch/` has all
  three scripts, `empty` with none, an error otherwise. `branchCommand(root, action,
  branch, rest)` (~line 852) refuses an unknown action with status 2 and the line
  `branch: action must be create, deploy or remove`, prints
  `branch: empty — no pipeline/branch/` and exits 0 for an empty slot, refuses a
  permanent environment through `permanentRefusal(root, branch)`, resolves the name with
  `resolveEnvironment`, and runs the script through `runScript` with `stageEnv()` plus
  `TROPIS_ENVIRONMENT` and `TROPIS_BRANCH`.
- **Names.** `environmentName(branch)` (exported, ~line 47) throws for a branch of only
  symbols. The permanent list is `pipeline/branch/permanent.txt` when it exists (names
  lowercased, blank and `#` lines dropped), otherwise `PERMANENT_DEFAULT` =
  `production`, `staging`, `development`; `permanentRefusal` reads it inline today.
- **GitHub.** `askGitHub(args)` (~line 1166) runs `gh` and returns `{ value }` or
  `{ error }`. `branch create --if-open` reads `GITHUB_REPOSITORY` and asks
  `repos/<repo>/pulls/<n>`. The guard fakes `gh` for it in
  `describe('branch create --if-open')` (`guards/pipeline.test.js`, ~line 1822): reuse
  that fake's approach.
- **The contract** in `templates/README.md` (~line 214): `create.sh` and `remove.sh`
  receive `TROPIS_ENVIRONMENT` and `TROPIS_BRANCH` and must succeed when run again.
- **The workflow.** In `templates/github/tropis-pipeline.yml`, `plan` runs
  `if: ${{ github.event.action != 'closed' }}`; `gate` runs
  `if: ${{ always() && github.event.action != 'closed' }}`; every stage job and
  `branch-create`, `end-to-end-deployed` and `deploy` depend on `plan`'s outputs being
  set; `branch-remove` runs only on `closed`. Today a `schedule` or `workflow_dispatch`
  event would run `plan` and `gate`, which assume a push or a pull request.
- **The caller.** `templates/pipeline-caller.yml` lists `push` to `main` and
  `pull_request` with `[opened, synchronize, reopened, closed]`, and grants
  `actions: read`, `contents: read`, `pull-requests: read`. `guards/pipeline.test.js`
  reads it (~lines 2657, 2756, 2839, 2995).
- **The main branch's status.** `scripts/main-status.mjs` judges a push run by the run's
  `conclusion`. A job with `continue-on-error: true` that fails leaves the run's
  conclusion `success` (GitHub's documentation of `jobs.<job_id>.continue-on-error`).
- **The last decision record** is FW-086; this plan adds FW-087.

---

## Delivers

sweep-closed-pull-request-environments

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-sweep -b plan/sweep-closed-pull-request-environments origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Change an
  existing assertion only where Task 3 says so, and list each one in the handover.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover; the project where this was
  seen is "a project", never named.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.
- **No Forge, no real environment.** Nothing in this plan deploys or removes anything
  real; the guard uses scripts that write to a file.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | `branch sweep [--dry-run]`; an exported pure decision function; the permanent list read by one helper; doc comments; usage text |
| `guards/pipeline.test.js` | the cases of Task 3; the workflow and caller assertions Task 3 names |
| `templates/github/tropis-pipeline.yml` | the `branch-sweep` job; `plan` and `gate` run only for a push or an open pull request's event |
| `templates/pipeline-caller.yml` | `schedule` and `workflow_dispatch` triggers, with a comment |
| `templates/README.md` | the paragraph on `list.sh` and the sweep |
| `framework/DECISIONS.md` | FW-087 |
| `RELEASES.md` | one bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/superpowers/plans/2026-12-03-sweep-closed-pull-request-environments.md` | this plan; the handover report |

## Task 1 — the decision

Add to `scripts/pipeline.mjs` an exported pure function, with a doc comment:

```js
export function sweepDecisions({ listed, permanent, open, closed, now, graceMinutes = 60 })
```

- `listed`: the names `list.sh` printed, already trimmed, lowercased, without blanks,
  `#` lines or duplicates, in the order printed.
- `permanent`: the permanent names (lowercase).
- `open`, `closed`: pull requests as GitHub's REST API returns them; read only
  `number`, `head.ref`, and for closed ones `closed_at`.
- `now`: a `Date`.

It returns one entry per listed name, in order: `{ name, action: 'keep' | 'remove',
reason, number?, branch? }`. For each name, the first row that applies decides:

| # | When | action | reason (exactly) |
|---|---|---|---|
| 1 | the name is in `permanent` | keep | `permanent` |
| 2 | an open pull request's head ref names it | keep | `pull request #<n> is open` (lowest such number) |
| 3 | no closed pull request's head ref names it | keep | `no closed pull request names it` |
| 4 | the most recently closed one that names it closed less than `graceMinutes` before `now` | keep | `pull request #<n> closed less than 60 minutes ago; its own run removes it` (the figure is `graceMinutes`) |
| 5 | otherwise | remove | `pull request #<n> is closed`, with `number` and `branch` = that most recently closed pull request's number and head ref |

"Names it" means `environmentName(head.ref) === name`; a head ref `environmentName`
throws on names nothing. Row 3 is what keeps a developer's own environment, or one the
project made outside the branch slot, from being removed.

## Task 2 — the command

`branch sweep` is a fourth word after `branch`, not a fourth script: `BRANCH_ACTIONS`
stays the three scripts the slot requires, and the error for an unknown action becomes
`branch: action must be create, deploy, remove or sweep`. `sweep` takes no branch.
Its only argument is an optional `--dry-run`; anything else exits 2 with
`branch: unknown argument <arg>`.

In order:

1. Slot error → print it, exit 1. Empty slot → `branch: empty — no pipeline/branch/`,
   exit 0 (as today).
2. No `pipeline/branch/list.sh` → print
   `branch sweep: no pipeline/branch/list.sh, so nothing is swept — fill it to remove the environments of closed pull requests`
   and exit 0.
3. No `GITHUB_REPOSITORY` → `branch sweep: needs GITHUB_REPOSITORY`, exit 1.
4. `stageEnv()` (null → exit 1). Run `bash pipeline/branch/list.sh` from the root with
   that environment, stdout captured, stderr passed through. A non-zero exit →
   `branch sweep: pipeline/branch/list.sh exited <n>, so nothing is removed`, exit 1.
   Normalise its lines as Task 1 says.
5. Open pull requests: `gh api 'repos/<repo>/pulls?state=open&per_page=100&page=<n>'`
   from page 1 until a page holds fewer than 100. Closed:
   `gh api 'repos/<repo>/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=<n>'`,
   the same way, at most 10 pages. Never `--paginate`. Any error, or an answer that is
   not an array → `branch sweep: could not list pull requests, so nothing is removed: <why>`,
   exit 1. **Ask GitHub after running `list.sh`**, so a pull request opened meanwhile
   is seen as open.
6. The permanent names: move the reading of `permanent.txt` (or the default) out of
   `permanentRefusal` into one helper both use.
7. `sweepDecisions({ …, now: new Date() })`. Print one line per entry:
   - keep: `branch sweep: <name> kept — <reason>`
   - remove, with `--dry-run`: `branch sweep: <name> would be removed — <reason>`
   - remove: run `pipeline/branch/remove.sh` through `runScript` with `stageEnv()`,
     `TROPIS_ENVIRONMENT=<name>` and `TROPIS_BRANCH=<branch>`; then
     `branch sweep: <name> removed — <reason>`, or on a non-zero exit
     `branch sweep: <name> not removed — remove.sh exited <n>`, and go on to the next.
8. Exit 1 when any removal failed, else 0. A listed name with nothing listed prints
   `branch sweep: list.sh listed no environments` and exits 0.

Update the module's top doc comment and the `branch` usage text wherever the command's
actions are listed (search `create, deploy or remove`).

## Task 3 — the guard

In `guards/pipeline.test.js`:

1. `describe('sweepDecisions')`: one case per row of Task 1's table, each asserting
   `action` and the exact `reason`; a case where two closed pull requests name the same
   environment and the newer decides; a head ref of only symbols names nothing; the order
   of the result is the order of `listed`.
2. `describe('branch sweep')`, against a project whose `pipeline/branch/` has
   `create.sh`, `deploy.sh`, a `remove.sh` that appends
   `$TROPIS_ENVIRONMENT $TROPIS_BRANCH` to a file, and a `list.sh` that prints fixed
   names, with a fake `gh` as the `--if-open` cases use, answering the open and closed
   pages:
   - removes exactly the environment of a closed pull request and keeps one an open pull
     request names, a permanent one and one no pull request names; the file holds one
     line, `<name> <branch>`; stdout has each line of Task 2 step 7;
   - `--dry-run` prints `would be removed` and the file stays empty;
   - with no `list.sh`: the step 2 line, exit 0, `gh` never called;
   - `list.sh` exiting 3: the step 4 line, exit 1, nothing removed;
   - `gh` failing on the closed list: the step 5 line, exit 1, nothing removed;
   - a `remove.sh` failing for the first of two names still runs for the second, and the
     command exits 1;
   - pages: 100 open pull requests on page 1 makes it ask page 2;
   - `branch sweep extra`: exit 2, `branch: unknown argument extra`.
3. The workflow (where the guard reads `tropis-pipeline.yml`):
   - `branch-sweep` exists, has `continue-on-error` true on a push, concurrency group
     `tropis-branch-sweep-${{ github.repository }}` with `cancel-in-progress: false`, and
     a step running `node .tropis/scripts/pipeline.mjs branch sweep` with `GH_TOKEN` and
     `TROPIS_SECRETS` set;
   - its `if` runs it for `schedule`, `workflow_dispatch`, and `push`, and not for
     `pull_request`;
   - `plan` and `gate` do not run for `schedule` or `workflow_dispatch`.
   Changing an existing assertion on the exact `if` of `plan` or `gate`, or on the exact
   `on:` of the caller, is allowed; list each one in the handover.
4. The caller: `on` holds `schedule` (one cron entry) and `workflow_dispatch`, besides
   what it holds today.

Run `bash scripts/check-blueprint.sh --guard pipeline` after committing (it reads
`HEAD`). Each new case must fail before its code exists: write the case, commit, see it
red, then implement. Record one such red run in the handover.

## Task 4 — the workflow, the caller and the documents

1. `templates/github/tropis-pipeline.yml`:
   - `plan`: `if: ${{ github.event_name == 'push' || (github.event_name == 'pull_request' && github.event.action != 'closed') }}`.
   - `gate`: `if: ${{ always() && (github.event_name == 'push' || (github.event_name == 'pull_request' && github.event.action != 'closed')) }}`.
     Check every other job's condition still leaves it skipped when `plan` is skipped,
     and say so in the handover.
   - A job `branch-sweep` after `branch-remove`, with a comment saying why it exists
     (a pull request closed in conflict starts no run; a lost event; a failed removal)
     and that a failure on a push does not turn the main branch red:
     `if: ${{ github.event_name == 'schedule' || github.event_name == 'workflow_dispatch' || github.event_name == 'push' }}`,
     `continue-on-error: ${{ github.event_name == 'push' }}`, the concurrency above,
     checkout and setup-node exactly as `branch-remove` has them, and one step
     `run: node .tropis/scripts/pipeline.mjs branch sweep` with
     `GH_TOKEN: ${{ github.token }}` and `TROPIS_SECRETS: ${{ toJSON(secrets) }}`.
2. `templates/pipeline-caller.yml`: after the `pull_request` trigger,
   ```yaml
     # A daily sweep, and one by hand, removes the environments of closed pull
     # requests whose close started no run. Only with pipeline/branch/list.sh.
     schedule:
       - cron: '23 4 * * *'
     workflow_dispatch:
   ```
3. `templates/README.md`, after the paragraph that ends "`closed` listed in the
   `pull_request` types of `.github/workflows/pipeline.yml`.", a paragraph that says:
   GitHub starts no run for a pull request closed while in merge conflict, so its
   environment would stay; to have such environments removed, add
   `pipeline/branch/list.sh`, which prints the name of each environment that exists,
   one per line (it receives the stage's secrets, as the other scripts do); the pipeline
   then sweeps on every push to the main branch, and daily and by hand when
   `.github/workflows/pipeline.yml` lists `schedule` and `workflow_dispatch` as the
   caller template does; the sweep removes, through `remove.sh`, each listed environment
   a closed pull request of the repository names and no open one does, never a permanent
   one, one no pull request names, or one whose pull request closed less than an hour
   ago; `node .tropis/scripts/pipeline.mjs branch sweep --dry-run` shows what it would
   remove (it needs `GITHUB_REPOSITORY` and a signed-in `gh`); a failed sweep on a push
   does not turn the main branch red, and shows on the run.
4. `framework/DECISIONS.md`: FW-087, *A branch's environment is swept when its pull
   request closed without a run*, in the format of FW-086 (Date 2026-12-03, Status
   Accepted, built by the backlog item; Decision; Context from *Why*; Alternatives
   considered from *Why*; Consequences: a project must add `list.sh` to benefit, an
   existing project adds the two triggers by hand, the sweep asks GitHub for at most
   1,000 closed pull requests, and an environment whose pull request is older than that
   is kept as named by none). It amends FW-029.
5. `RELEASES.md`, under `## [Unreleased]`, `### What you can now do`, a bullet in the
   voice of the others: a pull request closed while in merge conflict no longer leaves
   its environment behind, once you add `pipeline/branch/list.sh`; to sweep daily and by
   hand, add the `schedule` and `workflow_dispatch` triggers from
   `.tropis/templates/pipeline-caller.yml` to `.github/workflows/pipeline.yml` (FW-087).

## Task 5 — verification, then the handover report

1. `git diff --stat origin/main...HEAD` lists only the files in *File Structure*, less
   `feature-catalog.yaml`.
2. `bash scripts/check-blueprint.sh --guard pipeline` passes, from committed `HEAD`,
   every case including the new ones.
3. `bash scripts/check-blueprint.sh` passes, on committed content.
4. `npm --prefix .tropis test` passes (run `npm --prefix .tropis ci` first in a fresh
   worktree).
5. `grep -n "create, deploy or remove" scripts/pipeline.mjs` prints nothing.
6. Append to this plan a `## Handover report` with the subsections `### Task completion`,
   `### Verification results`, `### Scope`, `### Judgment calls`,
   `### What the plan got wrong` and `### Outstanding`, filled in; commit it, run checks
   2 and 3 again on that commit, and push the branch. Stop. (The heading is not in the
   plan until then: the backlog guard reads a plan carrying it as executed.)

## Traps

- **`plan` and `gate` must still run for every push and every open pull request event.**
  The gate is the main branch's required check. A condition that skips it on a pull
  request leaves every pull request unmergeable; read your `if` against `opened`,
  `synchronize`, `reopened` and `push` before committing.
- **Do not route `closed` through the sweep.** `branch-remove` stays as it is: it
  removes at once, and the sweep is the net under it. The sweep's hour of grace is what
  stops the two removing the same environment at once.
- **The sweep never decides from the branches on `origin`.** A branch deleted after its
  pull request closed is the normal case; the closed pull request's head ref is the
  record.
- **`check-blueprint.sh --guard` reads committed `HEAD`:** commit before running it.
- **A plan that needs a run on the host rebases first** (`rules/planning.md`); this
  plan does not need one, and its executor opens no pull request.
