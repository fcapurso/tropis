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
