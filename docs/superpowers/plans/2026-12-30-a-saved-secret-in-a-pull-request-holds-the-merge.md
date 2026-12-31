# A saved secret in a pull request holds the merge — Implementation Plan

**Goal:** a pull request that contains one of the project's saved secrets cannot merge.

**Backlog item:** `a-saved-secret-in-a-pull-request-holds-the-merge`.

**Built by its author, reviewed fresh.** One workflow, one script, and what makes them work
in a project that takes the release.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

**Merges after:** pictures-of-a-test-are-checked-as-they-are-taken, stage-output-is-cleaned-before-it-reaches-the-log, a-commit-that-adds-a-password-is-refused

## Why

The search for keys with a recognisable form (FW-157) cannot find an ordinary password: only
the value itself can tell. GitHub gives a workflow the values, but a workflow on
`pull_request` is the pull request's own copy, so a check that holds every secret there
could be changed by what it judges. `pull_request_target` takes the workflow from the
default branch.

Read on 2026-12-30 in GitHub's documentation, *Events that trigger workflows*, *Securely
using pull_request_target* and *Dependabot on GitHub Actions*:

- The event runs the default branch's workflow, with `GITHUB_SHA` the default branch's last
  commit. It also runs for drafts and for pull requests in conflict.
- It is blocked by default in public repositories, and not in private or internal ones.
- A fork's pull request gets the secrets too, so leaving forks out is this check's job.
- A pull request whose base branch Dependabot created gets no secrets and a read-only token.

## Decisions

1. **`templates/github/tropis-saved-secrets.yml` is installed like the other shipped
   workflows**, by setup and by an update, and starts by itself. It is no optional feature:
   the criteria have the update record its trigger, and a project that wants none deletes
   the file, which later updates respect. The guide gives its cost.
2. **The result is a commit status on the pull request's head commit, called
   `saved secrets`**, set with `statuses: write`, the one write the token has. The
   documentation gives the run the default branch's commit and does not say where its job's
   own check is shown, and a required check has to be on the head. The status is `pending`
   first, then `success`, `failure`, or `error` for a check that did not finish. A status
   that cannot be set leaves the required check missing, which holds the merge, so the run
   only warns.
3. **One job, four steps.** Checkout, at an exact commit, of the default branch with its
   history and no saved token. `prepare`: decides from the event file whether to compare,
   says why not, and fetches the pull request's commits when the checkout lacks them.
   `compare`: the only step with the secret values. `report`: sets the status, also after a
   failure or a cancellation. No step has both the values and the token by name.
   No value of the event stands in a `run` line.
4. **The job is never skipped by an `if`**: GitHub counts a skipped check as passing.
   Leaving out is a step's choice and is said in the run.
5. **It compares nothing for a pull request from a fork, in a public repository, or where
   GitHub gave no secrets**, and the status passes, saying "not compared". The compare step
   is not started in the first two.
6. **`scripts/saved-secrets.mjs` reuses what is there.** `known-keys.mjs` reads the commits:
   those neither the base nor the default branch holds, each commit's added lines, merges
   and messages; that reading is exported with no change to what it finds. `find-secrets.mjs`
   gives the written forms, and gains a search for the given values only. The names marked as not a password
   are those of `.tropis/project.json` on the default branch.
7. **Added lines next to each other are compared as one text**, so a value over several
   lines is found, read as UTF-8, and as written where they are not UTF-8. The name of
   a file with added lines is compared too, and one that holds a value is never printed.
8. **The secrets leave the environment before git is started**, and no error's own message
   is printed: only its type.
9. **Names left out are said:** those marked as not a password, those shorter than the
   evidence check searches for, and those `pipeline/secrets.txt` names that GitHub did not
   give, which only a GitHub environment holds or nobody has set. `github_token` is made for
   the run and is not compared.
10. **The trigger's entry in `.github/workflow-triggers.yaml` comes from the shipped
    template.** `saved-secrets.mjs record` adds it, making the file where there is none; setup
    and `take-version.mjs` call it. A record it cannot safely add to is left alone, and the
    update prints the entry to add.
11. **`main-status.mjs` counts a commit status as a required check.** Today it reads check
    runs only, so once `saved secrets` is required it would stop, saying that nothing will
    start it.
12. **`auto-merge.mjs` waits for a required `saved secrets` to finish.** It tells that a
    pipeline run has started by the pull request reading blocked. This check runs on drafts
    too, so it can be what blocks, and a pull request whose run was lost would merge untested.
13. **A decision record says why this trigger is used here**, which FW-087 turned down for
    another job.

## Delivers

a-saved-secret-in-a-pull-request-holds-the-merge

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-saved-secret -b plan/a-saved-secret-in-a-pull-request-holds-the-merge origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- Every secret in a test is made up, and built at run time where it has a known key's form.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `JSON.parse` quotes its input in its error message, and an uncaught error prints it.
- Several guards list the shipped workflows by hand, and one says every shipped job reads
  `TROPIS_RUNS_ON` and ends by cleaning a self-hosted runner. This job does neither, on
  purpose.
- This repository is public, so the workflow, once installed here, compares nothing.
- The decision number is the next free one at the rebase.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the workflow's text, one protection at a time; what counts as a hit; what is left
  out and said; the messages.
- `integration`: on throwaway repositories with a bare origin, which commits are compared,
  what a run prints, and what setup and a version take write.
- `end-to-end`: the candidate try takes the release. The workflow itself runs only on
  GitHub, in a private repository, so no level here runs it.
- `by hand`: no screen changes.

## File Structure

| File | Change |
|---|---|
| `templates/github/tropis-saved-secrets.yml` | new: the workflow |
| `scripts/saved-secrets.mjs` | new: `prepare`, `compare`, `report`, `record` |
| `scripts/known-keys.mjs` | exports how it reads commits and the event |
| `scripts/find-secrets.mjs` | a search for the given values only, and which names were left out |
| `scripts/main-status.mjs` | a required check may be a commit status |
| `scripts/auto-merge.mjs` | waits for a required `saved secrets` |
| `scripts/installed-scripts.txt` | the new script |
| `scripts/installed-files.js` | the new workflow |
| `scripts/set-up-project.sh` | records the trigger |
| `scripts/take-version.mjs` | records the trigger, and says so |
| `templates/workflow-triggers.yaml` | the entry |
| `templates/optional-features.yaml` | taking the pipeline adds to the record that is there |
| `commands/bootstrap.md` | the same |
| `guards/saved-secrets.test.js` | new |
| `guards/find-secrets.test.js` | **adapts** — a case for the search for values only |
| `guards/main-status.test.js` | **adapts** — cases for a required commit status |
| `guards/auto-merge.test.js` | **adapts** — cases for a required `saved secrets` |
| `guards/installed-files.test.js` | **adapts** — the new workflow in the list |
| `guards/runner-choice.test.js` | **adapts** — the one job that never reads the variable |
| `guards/clean-job.test.js` | **adapts** — that job never runs on a self-hosted runner |
| `guards/workflow-triggers-check.test.js` | **adapts** — the new workflow beside its entry |
| `guards/set-up-project.test.js` | **changes** — stops holding: setup writes no `.github/workflow-triggers.yaml`; allowed by: criterion 10 |
| `guards/take-version.test.js` | **adapts** — cases for the record |
| `guards/framework-integrity.test.js` | **adapts** — the new workflow among the files only a project has |
| `docs/playbooks/test-coverage.yaml` | the new files |
| `templates/README.md` | the guide: what it compares, its cost, its limit, how to require it |
| `docs/user/data-and-security.md` | what is compared, and what is not |
| `docs/user/reference.md` | the workflow |
| `docs/user/troubleshooting.md` | the failure, and what to do |
| `framework/DECISIONS.md` | the decision |
| `RELEASES.md` | the step by hand, and one entry under what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2026-12-30-a-saved-secret-in-a-pull-request-holds-the-merge.md` | handover report, review record |

## Tasks

1. The exports, the search for values and the script, with the guard's cases.
2. The workflow, and a case for each protection.
3. The record: the template, setup, the version take.
4. `main-status.mjs` and `auto-merge.mjs`.
5. The guide, the user documentation, the decision and the release note.
6. Append the handover report, then one fresh reviewer, then the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard saved-secrets`, and the same for each guard named above | all cases pass | names the failing case |
| the first with one protection at a time taken out of the workflow, in a throwaway copy | the case for that protection fails | it passes |
| `node scripts/known-keys.mjs check --base <the repository's first commit> --head HEAD` | exit 0, as before | names a file |
| `bash scripts/check-blueprint.sh` | `Self-check passed` | `Self-check FAILED` |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | `saved-secrets` guard: a value added, added and removed, in a message, in each form; the event types |
| 2 | `saved-secrets` guard: the trigger, and the checkout of the default branch |
| 3 | `saved-secrets` guard: the checkout's inputs; a repository whose attributes name a diff program and a converter that must not run |
| 4 | `saved-secrets` guard: the only action and its commit; the script's imports |
| 5 | `saved-secrets` guard: which step has the values, and the permissions |
| 6 | `saved-secrets` guard: the output of a hit and of a crash holds no value, line or error message |
| 7 | `saved-secrets` guard: `runs-on`; the guide's sentence on cost |
| 8 | `saved-secrets` guard: a fork, a public repository |
| 9 | `saved-secrets` guard: each kind of name left out; no secrets given |
| 10 | `take-version` guard: the entry is recorded; the release note, read by the reviewer |
| 11 | `saved-secrets` guard: a mutation of the workflow for each protection, each refused |
| 12 | `saved-secrets` guard: the guide's sentence |

The plan ends with a handover report appended to this file and committed.

## Handover report

Written by the session that wrote the plan and built it. Measured with node v22.24.0 and
git 2.43.0 on Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 5 are done.

### Verification results

- The full self-check on the first commit failed two things. 62 cases of three guards
  that copy a list of scripts failed, because `auto-merge.mjs` imported `saved-secrets.mjs`; it no
  longer does. `decision-titles` refused the new decision's ninth topic; one went. Those guards,
  and the ones for the files changed, 218 cases, then passed. The full self-check was not run
  again before the review.
- `saved-secrets` guard: 55 cases, among them one for each of 22 changes to the
  workflow that each take one protection away; the guard names the one lost every time.
- `node scripts/known-keys.mjs check --base <the first commit> --head HEAD`: "add no
  recognisable key", exit 0.
- 60 commits of this repository compared with 40 made-up values: 0.6 seconds.

### Scope

Only files in the File Structure table. Worktree: `../tropis-saved-secret`.

### Judgment calls

- The status is set to `error`, not left at `pending`, when a comparison did not finish.
- `auto-merge.mjs` asks which checks are required only in a project that has the workflow.
- The job's name in the workflow is `saved-secrets`, and `main-status.mjs` leaves a check run of
  that name out when it judges whether the pipeline is testing the head: it runs on a draft too.
- The guide advises against requiring the status where there is a merge queue.

### What the plan got wrong

It did not foresee that `auto-merge.mjs` reads "blocked" as "the pipeline has started".
Decision 12 and two rows of the File Structure were added while building.

### Outstanding

The workflow has not run on GitHub. This repository is public, where the check compares
nothing, so its first real run is in a private project that takes the release. The tests run
each step's command with GitHub's API answered by a local server.

## Review record

Written by the session that built the plan, from the reports of fresh Claude Code subagents
on Opus (`opus`): one of the whole change, one of each of two rounds of fixes, and one of the
last fix and the rebase. Node
v22.24.0, git 2.43.0, Linux x86_64, in a Claude Code cloud session.

Subagent tokens: 177,285, 132,145, 112,115 and 164,277.

### Checks re-run

By the first reviewer, on the work and its handover report: the full self-check, "Self-check
passed"; 14 guards one by one, all passed; the search for known keys, none; three more changes
to the workflow, one of which showed a real gap in the guard.

By the second: `auto-merge`, `saved-secrets`, `main-status`, `paperwork` and `decision-titles`
passed. By the third: `auto-merge` and `saved-secrets` passed. Both undid parts of the fixes alone
and named what failed.

By the fourth, on the last fix and the rebase over three merged neighbours: ten guards passed, and
a line-by-line comparison of both sides found nothing lost.

By this session: the guards both sides touch, 486 cases, passed on the rebased work. The full
self-check on the merged commit is the pull request's required check.

### Tests changed

- `guards/set-up-project.test.js`: setup now writes `.github/workflow-triggers.yaml`, as
  criterion 10 asks. replay `guards/set-up-project.test.js`: fails — its main-branch version
  fails on this branch's code.

These gained cases or an entry in a list, and no expectation held on the main branch moved:

- `guards/find-secrets.test.js`
- `guards/main-status.test.js`
- `guards/auto-merge.test.js`
- `guards/installed-files.test.js`
- `guards/runner-choice.test.js`
- `guards/clean-job.test.js`
- `guards/workflow-triggers-check.test.js`
- `guards/take-version.test.js`
- `guards/framework-integrity.test.js`

### Found

Public exposure: each reviewer read its diff for private material: none.

Search guidance: `user-docs.mjs check` names no page. The three changed pages keep their
titles, descriptions, headings and links: nothing to fix.

1. `auto-merge.mjs` could set a pull request that only `saved secrets` blocked, when that check
   finished between two reads — fixed: `blocked` counts only when read after the check passed.
2. The guard missed a `defaults` on the workflow's job, which could have printed every secret —
   fixed: it allows only the keys the workflow, its job and its steps have today.
3. A pull request pointed at another branch is not compared again — kept, and said in the guide:
   the event that would start it also starts at every edit of a title.
4. The name of a file with no added line is not compared — kept, and said in the decision: the
   criterion asks for added lines.
5. The page on what stopped a merge named one of two spellings of the check — fixed.
6. A sentence in the record of triggers could pass for the entry — fixed for what a person would
   write. A folded text with a line that is the entry's own first line still does, and two rare
   ways to write a valid entry are missed: kept, since only a YAML parser could tell, and the
   framework checks then name it.
7. A status that cannot be read is reported as unfinished — kept: nothing is set, and running it
   again is the answer either way.
8. After the first fix, a failed check still let auto-merge be set, and a pull request whose
   pipeline run was lost could merge untested once the check passed — fixed: nothing is set.
9. A re-run of the check between the two reads was missed — fixed: its state is asked again.
10. The guide said a re-run compares with the new branch; it compares with the old — fixed. That a
    re-run keeps the first event is taken from GitHub's page on re-runs, not tried.
11. Rules that GitHub did not give were taken to require nothing — fixed: they are taken to
    require the check. The fourth review read this fix and saw its case fail without it.
12. No case held the last read at the end of the wait, or a commit that changed between two
    reads — added.
13. `auto-merge.mjs` asks only where the checkout has the workflow — kept, and said in its header.
14. One failed read of the rules is remembered for the whole wait, so a project that does not
    require the check can be told once that it has not finished — kept: nothing is set, and
    running it again works.
15. `auto-merge.mjs` does not see a check required by classic branch protection rather than a
    ruleset — kept: the guide says to use the ruleset, which is what Tropis ships.
16. The guide said that the hook and "the pull request's check" read one list of allowed
    findings; there are two such checks now — fixed, and the settings table names this one.

### Outstanding disposition

The workflow's first run on GitHub is in a private project that takes the release: this
repository is public.

### Learnings routed

No durable change beyond the decision record, which says how a check that runs on drafts
changes what "blocked" means to the merge scripts.

### Merged because

Four reviews reported, the last would merge, and each finding is answered above. What changed after it
is wording: the two sentences of finding 16 and this record.
