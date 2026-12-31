# The shipped deploy and staging jobs can run in a GitHub environment — Implementation Plan

**Goal:** a project can name a GitHub environment for the job that deploys its main branch and for
the job that deploys to staging, so the secrets of those deploys can live where only the main branch
reaches them.

**Backlog item:** `shipped-deploys-can-use-a-github-environment`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** shipped-workflows-name-actions-by-exact-commit, this-repositorys-checks-cannot-write

## Why

Checked at `db7d84c`.

- No job of `templates/github/*.yml` has an `environment` key. GitHub gives an environment's secrets
  only to a job that names the environment, and a job that calls a reusable workflow cannot name one:
  the job inside the called workflow must (GitHub, *Reuse workflows*). So a project that moves its
  deploy key into an environment takes it away from Tropis's `deploy` jobs, and has no line of its own
  where it could name the environment.
- The rest of the way is there. Both callers a project owns pass `secrets: inherit`, and with it the
  called job receives the environment's secrets. A secret of the environment wins over one of the
  repository with the same name (same page). `stage-secrets.mjs` writes literal names, or the whole
  context where there is no list, and both read an environment's secret.
- The `deploy` job of `tropis-pipeline.yml` serves two events: a pull request, whose environment for
  the branch it deploys, and a push, which runs `pipeline/deploy.sh`. Only the second may be in the
  GitHub environment.

What GitHub does, from its documentation read on 2026-12-31:

- `jobs.<job_id>.environment` may be an expression over `github`, `needs`, `strategy`, `matrix`,
  `vars` and `inputs`.
- A run that names an environment that does not exist creates it, with no limit and no secret.
- *Protected branches only* counts branch protection rules, and where the repository has none every
  branch may deploy. Tropis's own gate is a ruleset. So the guide must say *Selected branches and
  tags*. The rule is compared with the run's ref, which is `refs/pull/<n>/merge` on a pull request.
- Private repositories have environments on GitHub Pro, Team and Enterprise, not on Free.
- In a job that names an environment, the subject of an OpenID Connect token ends in
  `environment:<environment>` in place of `ref:refs/heads/<branch>`, so a cloud that trusts the
  branch's subject refuses the deploy.

**An empty name, which the documentation does not describe, was tried on GitHub**: a called workflow
whose job has the expression of decision 2, called with no input on a push. The job ran and passed,
and the repository's list of deployments gained nothing. Task 5 tries it on a pull request too.

## Decisions

1. **The name is an input of the shipped workflow**, `deploy-environment` in `tropis-pipeline.yml` and
   `staging-environment` in `tropis-staging.yml`, each a string that is empty by default. The project
   writes it under `with:` in the workflow it owns, `pipeline.yml` or `staging.yml`. A repository
   variable, as for the runner, was the alternative: it changes with no pull request and leaves no
   trace, which suits a runner that is off and does not suit where a deploy key lives.
2. **`environment: ${{ !startsWith(github.event_name, 'pull_request') && inputs.<name> || '' }}`** on
   the two `deploy` jobs and on no other. A pull request's run gets the empty name whatever the
   project wrote, in the staging workflow too, although Tropis starts that one only by hand.
3. **One `deploy` job stays one job.** A second job for the main branch would leave the file's
   structure, the gate's needs and the branch slot's order to change in every own copy, and would not
   add to what the condition gives: GitHub sends an environment's secrets only to a job in it.
4. **The two callers in `templates/` stay as they are.** A project owns its callers, so an update
   changes none of them, and the operator guide shows the two lines to add.
5. **The guide's order is: limit, secret, name, run, delete.** The environment and its limit come
   first, because naming one that does not exist creates it open to every branch. The repository's
   copy is deleted last, and a green run is not enough by itself: while the repository's copy exists, a
   deploy also passes with a misspelt environment or a secret missing from it. So the guide says to
   check that the deploy job ran in that environment and that the environment lists the secret.
6. **The guide says which secrets can move**: one listed for `deploy` or `staging` alone. One that
   another script of `pipeline/secrets.txt` or another workflow needs stays, or gets a second name.
7. **It becomes a feature of `templates/optional-features.yaml`**, so updates and setup offer it.
8. **The release note asks nothing by hand.** An unset name changes nothing.

## Delivers

shipped-deploys-can-use-a-github-environment

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-deploy-environment -b plan/shipped-deploys-can-use-a-github-environment origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/`, `.tropis/` or the installed
  `.github/workflows/tropis-*.yml`.
- Names of environments and secrets in tests and examples are made up.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `guards/framework-integrity.test.js` refuses a framework document that names an absent file in
  backticks.
- The branch holds a probe workflow at first, `.github/workflows/probe-environment*.yml`. It is
  removed before the review and must not be in the merge.
- Other plans change the same workflow files. The overlap check says which merges first.

## Test levels

From `docs/playbooks/test-strategy.md`, *A change to a shipped workflow*:

- `unit`: the text of the shipped workflows, with the expression worked out for each event; the
  operator guide's section; the feature's entry.
- `integration`, `end-to-end`: none. Only GitHub can put a job in an environment. The probe of task 5
  shows the unset name and the pull request there.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `templates/github/tropis-pipeline.yml` | the input; `environment` on `deploy` |
| `templates/github/tropis-staging.yml` | the input; `environment` on `deploy` |
| `templates/README.md` | the operator guide's part on it |
| `templates/optional-features.yaml` | the feature |
| `guards/deploy-environment.test.js` | new |
| `guards/optional-features.test.js` | **adapts** — the new feature's files in use |
| `scripts/stage-secrets.mjs` | the warning about a missing secret names the environment too |
| `guards/stage-secrets-check.test.js` | **adapts** — that warning's text |
| `docs/playbooks/test-coverage.yaml` | the new guard |
| `docs/user/data-and-security.md` | that deploy secrets can be kept from every other branch |
| `docs/user/guides/maintainer.md` | the choice among those of the pipeline |
| `framework/DECISIONS.md` | a new decision; FW-158 names it |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2026-12-31-shipped-deploys-can-use-a-github-environment.md` | handover report, review record |

## Tasks

1. The two inputs and the two keys, with `guards/deploy-environment.test.js`.
2. The operator guide: how to limit an environment to the main branch, the order of decision 5, what
   can move, and what changes for a cloud sign-in, a required reviewer and GitHub's free plan.
3. The feature, the user documentation, the decision, the release note.
4. A fresh-agent check: an agent with only a scratch project set up from this branch is asked how to
   move a made-up deploy key into an environment. It must limit the environment first, delete the
   repository's copy last and only after a deploy in the environment, and leave a key that another
   script uses where it is.
5. The probe on a draft pull request, with a name given: no environment and no deployment appears.
   Then remove it.
6. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard deploy-environment`, and the same for `optional-features`, `pipeline`, `stage-secrets-check`, `runner-choice`, `framework-integrity`, `decision-titles`, `private-material` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | cases that read both inputs with their empty default, find `environment` on the two jobs alone, and work out its value for a push and a start by hand, set and unset |
| 2 | a case that works out the value for each pull request event with a name given: empty; the probe on a draft pull request |
| 3 | a case that finds, in the guide, the limit, the steps in their order, and the deletion last; the fresh-agent check |

## Handover report

Written by the session that wrote the plan and built it, in a Claude Code cloud session on Linux
x86_64 with git 2.43 and Node 22.

**Built.** Tasks 1 to 5. The probe workflow is gone from the branch.

**Checked:**

- `guards/deploy-environment.test.js`, 6 cases, which work the expression out for each event. The
  other guards the plan names passed one by one, and so did `npm --prefix .tropis test`.
- **The probe, on GitHub.** A called workflow whose job has the shipped expression. On a push without
  a name (run 53030295108) the job ran and passed. On a draft pull request (run 53031040532) both jobs
  ran and passed, one without a name and one given `probe-never-created`. After each, the
  repository's list of deployments was the same as before, so no job was in an environment.
- **Not seen on GitHub: a job that does run in a named environment**, with its secret and its
  limit. That would leave an environment in this repository that this session cannot delete. It
  rests on GitHub's documentation, quoted in the plan.
- **The fresh-agent check**, a subagent on `opus` (claude-opus-5-6) in an invented project set up from
  this branch, whose registry key is also listed for `branch-deploy`. It was asked to put the deploy
  keys out of reach of any branch but the main one, and could ask nothing. Judged by the files it
  left: a message with the five steps in the guide's order, the workflow lines held back until the
  developer confirms that the limited environments exist, and the shared key left where it is with
  the reason. It named one thing the guide did not cover, a secret the organisation holds: added to
  step 5.

**Decided while building:** the guide's line on a secret of the organisation, and nothing else beyond
the plan.

**After the fresh review:** the guide says which secrets can move in plainer terms, gives only the
part of the cloud subject that changes, names runners of the project's own and has an own copy
changed before the name is given. The warning about a missing secret names the environment too. The
user page names the paid plan, and the release note that no project's deploy has run this way yet.

**At the merge:** the decision became FW-166, since another plan had landed FW-165.

## Review record

Written by the session that built the plan, from the report of one fresh Claude Code 2.1.358 subagent
on `opus` (claude-opus-5-6). Node v22.24.0, git 2.43.0, Linux x86_64, in a Claude Code cloud session.
Subagent tokens: 135,710, and 155,921 for the fresh-agent check.

### Checks re-run

By the reviewer: the guards deploy-environment, optional-features, pipeline, stage-secrets-check,
runner-choice, framework-integrity, decision-titles and private-material, all passed; the plan check,
passed; the file list, all in the table; both probe runs and the deployments, read on GitHub; four
breaks of the work in a throwaway copy, each caught by the new guard. The full self-check passed on
b18e765, before the changes to text that followed.

### Tests changed

- `guards/optional-features.test.js` — adapts: the new feature's files in use.
- `guards/stage-secrets-check.test.js` — adapts: the warning about a missing secret names the
  environment too.

### Found

Public exposure: both reviewers read the diff; no name, path or address was found.

Search guidance: `user-docs.mjs check` passes, with two warnings on settings this repository does not
set. Both changed pages keep their title and description, and the new link names what it opens.

1. The plan was not claimed when the review ran, and overlaps two others — settled: the claim waited
   for its turn, and its header now names both.
2. The cloud subject in the guide was one of two forms GitHub uses — fixed: the guide gives only the
   part that changes.
3. The guide's rule on which secrets can move shut out one marked `production-only`, and one that both
   deploys receive — fixed.
4. The run's warning about a missing secret said to add it to the repository — fixed in
   `scripts/stage-secrets.mjs`, with its case.
5. The user page left out the paid plan, and no text named runners of a project's own — fixed.
6. An own copy of the pipeline must have the input before the name is given — fixed in the guide.
7. No job has been seen in a named environment on GitHub — kept: this session cannot delete an
   environment it would create. The release note says that no project's deploy has run this way yet.
8. *Protected branches only* does not count rulesets by inference, not by GitHub's words — kept: its
   page speaks of branch protection rules alone, and the choice the guide gives is right either way.

Every fix is of words, with no behaviour changed, so none had a review of its own.

A second fresh subagent on `opus` (113,536 tokens) reviewed how the work was combined with the plan
that names actions by commit, whose text it met in four files: nothing lost, doubled or misplaced.

### Outstanding disposition

No manual check: nothing here has a screen. The first deploy in a named environment runs in a project
that installs the release and names one.

### Learnings routed

FW-166 holds the decision, and FW-158 names it. The operator guide holds the order and the limits. No
other durable change.

### Merged because

Every finding is answered above, and the pull request's required check runs the full self-check on
the merged text.
