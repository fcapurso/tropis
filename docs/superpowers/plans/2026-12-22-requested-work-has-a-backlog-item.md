# Work the developer asks for has a backlog item before it is built, and the pipeline holds it — Implementation Plan

**Goal:** work a developer asks for directly gets a backlog item with acceptance criteria
before its branch or plan, and the pipeline refuses a pull request that changes more than
prose and says neither which item it is for nor why it has none.

**Backlog item:** `requested-work-has-a-backlog-item`.

**Built by its author, reviewed fresh.** It fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** user-docs-in-several-languages

## Why

Checked at `6bbef58`:

- `rules/catalogs.md`, *What does not become a backlog item*, ends: "Work the developer asks
  for directly is not proposed by the agent, and neither paragraph applies to it." It was
  written to say a request needs no second go-ahead. It reads as: a request needs no item.
- `framework/workflow.md`, *The cycle*, step 1: "State the problem and, if one exists, the
  backlog item it relates to."
- `scripts/criteria-covered.mjs` prints `this change ships no backlog item` and exits 0, so
  a change with no item passes every check there is.
- `/release` already joins the history to the backlog by an `Implements: <id>` trailer
  (`commands/release.md`, Stage 2), and *Merging* in the workflow already puts one in the
  squash message. A pull request's description is that message, so the same line serves.

## Decisions

1. **One new script, `scripts/backlog-item-named.mjs`**, run by a plan job step after the
   criteria step, on pull requests only, like the two checks beside it. A separate script
   because the question is separate: `criteria-covered.mjs` judges items a change ships.
2. **Prose is what the pipeline says it is**: `planStages(base, head)` runs nothing but the
   framework stage. The step does not use the plan step's own answer, which skips the
   stages where the code already passed and would read as prose.
3. **An item is named** by the `## Delivers` of a plan file the pull request adds or
   changes, or by an `Implements: <id>` line in its description. A plan that already had a
   review record on the main branch is a finished one, so editing it names nothing. An id
   counts only when the catalog at the head holds it with at least one criterion. One that
   counts is enough. A status is not looked at: at the head, the item is usually shipped.
4. **The reason is a line `No backlog item: <why>`** in the description, printed by the step
   and repeated in the run's summary. HTML comments and fenced blocks are not read, so a
   template or a quoted example gives no reason, and an unfilled `<why>` is none.
5. **Two changes give their reason themselves**, read from the files: taking a release
   (`version` in `.tropis/installed.json` differs from the merge base) and the product's
   own release (the notes file's newest version is higher than at the merge base). Reading
   the files is what lets the update that brings this check pass it: the `/update` that
   makes that pull request is the older one, which writes no line. The other pull request
   `/release` opens, the README's, gets the line from the command.
6. **Nothing else is exempt.** The repair of a red main branch adds its item in its own pull
   request, which decision 3 already allows. A bot's pull request, Dependabot's for
   instance, and a revert made with GitHub's button have a line added to the description by
   whoever takes them, as an item or as a reason, and the run re-run.
7. **Commands that open pull requests to this repository write the line**: the flush's
   contributions, `/absorb-flush`'s group and `/rule-prune`'s pass.
8. **Reading the description** is `closing-issues.mjs`'s code, exported, not a third copy.

## Delivers

requested-work-has-a-backlog-item

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-requested-work -b plan/requested-work-has-a-backlog-item origin/main` |

## Global Constraints

- Edit the source folders, never the installed release under `.claude/` or `.tropis/`.
  `.claude/commands/absorb-flush.md` and `.claude/commands/rule-prune.md` are this
  repository's own commands, in no release, and are edited where they are.
- This repository's own pipeline runs the installed release, so the step reaches it only
  when a release with it is installed.
- This repository is public: no names, home paths, hostnames or session ids.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `guards/pipeline.test.js` pins the plan job's step order and the three expressions that
  count a failed step as the framework checks' failure. They change.
- A tag naming an invented backlog item in a guard fails the installed catalog check: build
  it from parts, as `guards/criteria-covered.test.js` does.
- The next decision number is taken at the rebase, since other plans add decisions too.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `integration`: the script on throwaway repositories, one case per decision 2 to 6.
- `unit`: the shipped workflow's text, the step and the three expressions.
- The fresh-agent check for the rule, the workflow document and the commands, in the commit
  body. A fresh agent, with a project set up from this branch, is asked for a small fix.
- `end-to-end`: nothing here changes a take beyond one more installed file.
- `by hand`: no screen.

## File Structure

| File | Change |
|---|---|
| `scripts/backlog-item-named.mjs` | new: the check |
| `scripts/closing-issues.mjs` | exports how it reads a description |
| `scripts/installed-scripts.txt` | the new script |
| `templates/github/tropis-pipeline.yml` | the new step, and its failure in three places |
| `guards/backlog-item-named.test.js` | new |
| `guards/pipeline.test.js` | **changes** — stops holding: the plan job's step list and its three failure expressions name only issues and criteria; allowed by: criterion 4 |
| `guards/host-neutral.test.js` | **adapts** — the new script, if it names GitHub's tool |
| `docs/playbooks/test-coverage.yaml` | the new script and guard |
| `rules/catalogs.md` | work asked for has an item |
| `framework/workflow.md` | The cycle, step 1; Branching; Merging |
| `commands/release.md` | the README's pull request says why it has no item |
| `commands/flush-upstream.md` | a contribution's description says why it has no item |
| `.claude/commands/absorb-flush.md` | the group's description says why it has no item |
| `.claude/commands/rule-prune.md` | the pass's description says why it has no item |
| `CONTRIBUTING.md` | what a contribution's description carries |
| `templates/README.md` | the operator guide's paragraph |
| `docs/user/reference.md` | the new command's row |
| `docs/user/troubleshooting.md` | the refusal and what to do |
| `framework/DECISIONS.md` | the new entry |
| `RELEASES.md` | what to do by hand, what you can now do |
| `feature-catalog.yaml` | shipped, modules, reasons for untested criteria |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-22-requested-work-has-a-backlog-item.md` | handover report, review record |

## Tasks

1. The script and its guard.
2. The workflow step and `guards/pipeline.test.js`.
3. The rule, the workflow document, the commands, the pages, the decision, the notes.
4. The fresh-agent check, recorded in the commit body.
5. Append the handover report, then one fresh reviewer, then the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard backlog-item-named` | all cases pass | names the case |
| `bash scripts/check-blueprint.sh --guard pipeline` | all cases pass | names the case |
| `bash scripts/check-blueprint.sh` | ends saying it passed | names the failing guard |
| `node scripts/replay-tests.mjs` on this plan | `guards/pipeline.test.js`: fails | it passes, so nothing changed |
| `node .github/scripts/rule-budget.mjs check` | every rule file within budget | names the file |
| the script on this repository's own last two releases, updates and claims | the release and update commits give their reason, the claims read as prose | any is refused |
| `git grep -n "if one exists" framework/workflow.md` | nothing | step 1 of The cycle |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2, 3 | text an agent follows; the fresh-agent check, in the review record |
| 4, 5, 6 | `guards/backlog-item-named.test.js`; the step itself in `guards/pipeline.test.js` |
| 7 | the fresh-agent check, in the review record |

The executor appends `## Handover report` to this file.
