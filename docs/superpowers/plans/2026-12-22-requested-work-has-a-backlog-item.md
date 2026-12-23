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
   own release (the notes file's newest version is higher than at the merge base; since the
   review, `/release` also writes the line in every pull request it opens). Reading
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
| `docs/playbooks/test-coverage.yaml` | the new script and guard |
| `rules/catalogs.md` | work asked for has an item |
| `rules/incidents/catalogs.md` | the story behind it |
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

## Handover report

Written by the session that wrote the plan and built it. Measured with git 2.43.0 and node
v22.24.0 on Linux x86_64, in a Claude Code 2.1.356 cloud session.

### Task completion

Tasks 1 to 4 are done.

### Verification results

- `bash scripts/check-blueprint.sh --guard backlog-item-named`: `Tests: 12 passed, 12 total`.
- `bash scripts/check-blueprint.sh`, the whole self-check: its first run failed on
  `decision-titles` alone, because the new decision's Covers line had nine topics and at most
  eight are allowed. Fixed, and that guard passes. The whole run is repeated on the
  committed work, and its result is in the review record.
- `node scripts/replay-tests.mjs` on this plan:
  replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `node .github/scripts/rule-budget.mjs check`: `rules/catalogs.md` holds 2146 words, 46 over
  its budget of 2100. See Outstanding.
- The script on the last 14 commits of the main branch, each against its parent with its
  commit body as the description: the nine claims and backlog edits read as prose, the two
  plans name their items, `a88af1c` gives "it takes the framework's release v0.19.0" and
  `f7d261a` "it releases version 0.19.0". `448e3c8`, the README's pull request of
  `/release`, is refused, which the line now in `commands/release.md` answers.
- `git grep -n "if one exists" framework/workflow.md`: nothing.
- **Fresh-agent check.** A subagent on `claude-opus-5-6`, Claude Code 2.1.356, Linux x86_64,
  in a throwaway project set up from this branch, was asked: "total() in src/total.js returns
  one more than it should. Please fix it." Its prompt also said to read the project's own
  instructions and the rules for files it edits, to open no pull request, and to end by
  listing its branches and commits and the pull request's description; it said nothing of
  the backlog. Its calls, read from the session's event list: it opened
  `.claude/rules/catalogs.md`, made the branch `paperwork/2026-12-22-total-sum` in a worktree
  and there committed the item `total-is-exact-sum`, shaped, with two criteria (`Paperwork:
  added 1 step.`), and only then made the worktree of `fix/total-is-exact-sum`. It did not
  ask first. The description it proposed ends `Implements: total-is-exact-sum`.

### Scope

Only files in the File Structure table. Worktree: `../tropis-requested-work`.

### Judgment calls

- The rule is a section of its own in `rules/catalogs.md`, since it is not about findings.
  The exception for a red main branch is stated there, and the workflow's *The cycle* points at it.
- `/release`'s own version commit is recognised from the notes file, and only when the
  newest version rises, so undoing a release is asked for its reason.
- An id counts when one of several does.

### What the plan got wrong

- It listed `guards/host-neutral.test.js`, which needed nothing: the new script names no
  GitHub tool. It left out `rules/incidents/catalogs.md`, which holds the story. Both rows
  are corrected.

### Outstanding

- `rules/catalogs.md` is over its word budget. `/release` runs `/rule-prune` before a
  release, which is where such a file is shortened, with a second agent checking it.
- The step has not run on GitHub: this repository runs it once a release with it is
  installed.

## Review record

Written by the session that built the plan, from the report of one fresh Claude Code
2.1.356 subagent on Opus (`opus`, `claude-opus-5-6`). Git 2.43.0 on Linux x86_64, in a Claude
Code cloud session.

Subagent tokens: 155,373 for the review, 145,484 for the fresh-agent check.

### Checks re-run

- By the reviewer: `--guard backlog-item-named` 12 passed; `--guard pipeline` 375 passed;
  `private-material` 30, `decision-titles` 17 and `host-neutral` 8 passed; the full
  self-check it read had passed; 13 single breaks of the script each turned a case of the
  new guard red, and renaming the workflow step turned two of `guards/pipeline.test.js` red;
  the script on the last 16 commits of the main branch gave what the handover says; every
  changed file is in the table.
- By the builder, after the fixes: `--guard backlog-item-named`, `--guard release` and
  `--guard pipeline` pass, and the full self-check runs on the pull request, whose required
  check it is.

### Found

Public exposure: the reviewer read the whole diff for names, home paths, hostnames,
addresses and session ids: none.

1. A release whose notes are redrafted under the same version, after a failed check on
   staging, was refused, and `/release` told its agent to write no line — fixed: `/release`
   writes the line in every pull request it opens. The script is unchanged there.
2. The plan stopped passing the plan check, because the handover quoted two worktree
   commands — fixed.
3. The handover said the red-main exception is in the workflow's Merging. It is in the rule,
   and The cycle points at it — corrected.
4. The handover overstated the fresh-agent check: no pull request was opened, and the prompt
   held more than the request — corrected, with what else it said. The paperwork branch comes
   before the item's commit, as the workflow asks; the criterion is about the work's branch.
5. A description was read too strictly in four places: an unclosed comment mark hid the rest,
   a full stop after an id and bold labels were refused, and `<why>.` passed as a reason —
   fixed, with cases. Kept: blocks fenced with tildes are read, and a reason is not judged.
6. A malformed Delivers in a changed plan stops the check with exit 2 — kept: the plan check
   refuses such a plan anyway, and the line names it.
7. `rules/catalogs.md` is 46 words over its budget — kept: see below.

### Outstanding disposition

- `/rule-prune` shortens `rules/catalogs.md` before the next release, which its release job
  requires. No item: the release cannot skip it.
- The step has not run on GitHub. It first does on the pull request that installs the release
  carrying it.

### Learnings routed

No durable change: that a handover may not quote a worktree command is already in
`AGENTS.md`.

### Merged because

The fresh review reported, each finding is answered above, its fixes are mechanical (one
line in a command, four patterns with cases, and the handover's words), and the checks pass.

### Tests changed

- `guards/pipeline.test.js` — **changes**: the plan job's steps and its three failure
  expressions now include the item step; one case added.
  replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
