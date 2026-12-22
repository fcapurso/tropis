# Every agent writing user documentation gets the project's writing style — Implementation Plan

**Goal:** an agent that touches customer-facing text is handed a shipped rule on how to
write it, with the project's own style after it, and setup and every update offer to write
that style down.

**Backlog item:** `user-docs-writing-reaches-every-agent`.

**Built by its author, reviewed fresh.** The work is one short rule, one list entry and
some prose, well within the author's context.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

## Why

Tropis ships `docs/user/` and a doc closeout row that has every plan update it, and no rule
for it. Checked at `a88af1c`: `templates/rule-areas.json` has seven areas (architecture,
catalogs, dependencies, harness-scripts, learnings, planning, tests) and none matches
`docs/user/`. So a style the developer agrees lives in one plan or a backlog comment and
the next agent writes without it. One adopter's developer corrected the same faults twice,
in the manual and in a video's narration.

What exists already carries most of it. `scripts/set-up-project.sh` copies every
`rules/*.md` and the areas file. `scripts/generate-rules.mjs` joins a project's
`.claude/rule-additions/<name>.md` after the shipped text, under a separator saying the
addition wins. `scripts/take-version.mjs` adds an area the project does not have and keeps
the globs of one it has. `scripts/optional-features.mjs`, run by setup (Stage 3f) and by
`/update` (Stage 6), offers every entry of `templates/optional-features.yaml` with no
recorded choice.

## Decisions

1. The rule is named `user-docs`, its area `docs/user/**` alone. `RELEASES.md` and other
   customer-facing text differ from project to project: the project adds their paths.
2. The project's style goes in its addition to this rule, not in a setting or a page of
   its own: the addition is already delivered with the rule and already wins.
3. The offer is one entry of the optional features list, `user-docs-style`, needing
   `user-docs`, in use when the additions file exists. No step is added to a command: the
   list is the one place an update makes offers (FW-143).
4. An agreed style reaches the addition from anywhere, so `/capture-learning` names it too:
   a developer correcting a video's narration may be in a session that never touched
   `docs/user/`.
5. A first write in an area is made before its rule arrives (`framework/rule-delivery.md`),
   and a new page is exactly that. So the rule tells the agent to reread what it has just
   written.
6. A project's own rule already called `user-docs` stops the rules command. The release
   notes say to move it into the addition first.

## Delivers

user-docs-writing-reaches-every-agent

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-docs-style -b plan/user-docs-writing-reaches-every-agent origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`. This repository gets the
  rule when it takes the release.
- The rule stays within its word budget in `.github/rule-budgets.json`, 400 words, counted
  by `node .github/scripts/rule-budget.mjs report`.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- A rule names the additions file in backticks and no fresh project has it, so
  `framework-integrity` needs the path in its exemptions.
- `user-docs-repeats` refuses a paragraph shared by the operator guide and `docs/user/`.
- The probe runs in a project built from the branch, not in this repository, whose
  installed release has no such rule.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the default area covers `docs/user/**`, and the list entry is well formed.
- `integration`: in a project the setup builds, the generated rule carries the default
  area, the shipped text and the project's addition, and a path the project adds; the
  feature is offered once the documentation is in use, and not once the addition exists.
- `end-to-end`: the release's own candidate try; nothing added.
- `by hand`: no screen.
- The fresh-agent check the strategy asks of a rule, a framework document or a command.

## File Structure

| File | Change |
|---|---|
| `rules/user-docs.md` | new: the baseline |
| `templates/rule-areas.json` | the area |
| `.github/rule-budgets.json` | the budget |
| `templates/optional-features.yaml` | the entry `user-docs-style` |
| `templates/README.md` | the operator guide: the style, and adding other paths |
| `commands/capture-learning.md` | where an agreed style goes |
| `docs/user/guides/maintainer.md` | one sentence for the people who set up projects |
| `framework/DECISIONS.md` | the decision |
| `RELEASES.md` | unreleased notes |
| `guards/default-rule-areas.test.js` | **adapts** — a case for the area |
| `guards/rule-additions.test.js` | **adapts** — a case for the generated rule |
| `guards/optional-features.test.js` | **adapts** — a case for the offer, and a check that a rule named by `broughtBy` ships |
| `guards/framework-integrity.test.js` | **adapts** — the additions file joins the exemptions |
| `feature-catalog.yaml` | shipped, modules, untested reasons |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-22-user-docs-writing-reaches-every-agent.md` | handover report, review record |

## Tasks

1. Add the failing cases to the three guards, tagged with the criteria they cover.
2. Write the rule, its area and its budget; add the exemption.
3. Add the list entry.
4. Write the operator guide, the maintainer page, `/capture-learning`, the decision and
   the release notes.
5. Run the fresh-agent check below and record it in the commit body.
6. Append `## Handover report`, then one fresh reviewer, then `## Review record`.

**The fresh-agent check.** In a scratch project built by `scripts/set-up-project.sh` from
the branch, with an invented product and an addition holding a style no agent would choose
by itself, a fresh agent on `opus` is asked to write a page under `docs/user/` and is told
nothing of the rule. It passes when the page follows both the baseline and the addition,
and its calls show the rule reaching it. A second agent is told of a wording preference
for customer emails and asked to keep it for later: it passes when the preference lands in
the addition and the emails' path in the area.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard default-rule-areas`, and the same for `rule-additions`, `optional-features`, `framework-integrity`, `rule-budget`, `user-docs-repeats`, `decision-titles` | `passed` for each | names the failing case |
| the new cases before tasks 2 and 3 | fail | pass |
| `node .github/scripts/rule-budget.mjs check` | exit 0 | names a file over budget |
| the pull request's required check | green | red |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | `guards/default-rule-areas.test.js`, `guards/rule-additions.test.js` |
| 2 | `untested`: the rule's words, read at review; the budget by `guards/rule-budget.test.js` |
| 3 | `guards/optional-features.test.js` for the offer, `guards/rule-additions.test.js` for which text wins |
| 4 | `guards/rule-additions.test.js` for the added path; the guide's words read at review |
| 5 | `untested`: the fresh-agent check, recorded in the commit body and the handover |

## Handover report

Written by the session that wrote the plan and built it. Measured with git 2.43.0 and
node v22 on Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 5 are done. The review and its record follow.

### Verification results

- The new cases before the rule existed: `default-rule-areas` 1 failed, 3 passed;
  `rule-additions` 1 failed, 7 passed; `optional-features` 1 failed, 23 passed.
- After: `default-rule-areas` 4 passed, `rule-additions` 8 passed, `optional-features`
  24 passed, `framework-integrity` 1 passed, `rule-budget` 42 passed, `user-docs-repeats`
  4 passed, `decision-titles` 17 passed. Also `host-neutral` 8, `private-material` 30,
  `rule-incidents` 8, `rules-generated` 14 and `set-up-project` 30 passed.
- A take from v0.19.0 of a project with its own `.claude/rules/user-docs.md` stopped at
  `a project rule with the name of the shipped rule "user-docs" — rename it`. With the file
  renamed first, as the release notes say, it finished, and moving the text into the
  addition afterwards wrote the rules.

### The fresh-agent check

Subagents of this session on `claude-opus-5-6`, Claude Code 2.1.356, Linux x86_64, in
scratch projects the setup built from the branch. Calls read from the session's event list.

1. **Asked for a page under `docs/user/guides/`.** The page followed the baseline and the
   addition, but the agent had opened the generated rule itself, so this run does not show
   delivery. It said the rule's one task per page disagreed with the shipped guides page,
   which asks for one page per role: the rule now says how the two fit.
2. **The same, told to open nothing under `.claude/` or `.tropis/`.** Its calls were three
   reads (`src/export.js`, `docs/user/index.md`, `docs/user/guides/index.md`) and one
   write. The page has one task, numbered steps, no source names, and ends
   `Fair winds: go to [Guides](index.md) to choose what to read next.`, which only the
   addition asks for. It reported that the rule arrived in a reminder after the reads.
   Passed.
3. **Told a wording preference for `emails/` to keep, by `/capture-learning`.** It wrote
   the line in `.claude/rule-additions/user-docs.md`, added `emails/**` to the area,
   ran the rules command and corrected the email. Passed. A first run of this one found no
   project, because its folder was made too late, and proves nothing.

### Scope

Only files in the File Structure table. Worktree: `../tropis-docs-style`.

### Judgment calls

- The rule's budget is 400 words.
- The step in the release notes for a project with its own `user-docs` rule is required,
  which makes the release one a project accepts as breaking.

### What the plan got wrong

`guards/optional-features.test.js` also keeps a sample project per feature, so the entry
needed one there. The file was already in the table.

### Outstanding

None.

## Review record

Written by the session that built the plan, from the report of one fresh Claude Code
subagent on `claude-opus-5-6`, Claude Code 2.1.356, Linux x86_64, in a cloud session.

Subagent tokens: 164,142 for the review. The four fresh-agent runs that found their
project took 403,030 more.

### Checks re-run

- By the reviewer: 13 guards passed, among them `default-rule-areas` 4, `rule-additions` 8,
  `optional-features` 24 and `rule-delivery` 210; seven breaks in throwaway clones each
  turned the matching case red; the take from v0.19.0 stopped and finished as the
  release notes say; the calls of the fresh-agent runs matched the handover.
- By the builder, after the fixes: `optional-features` 24, `framework-integrity` 1,
  `rule-delivery` 210 and `user-docs-repeats` 4 passed. The whole self-check runs on the
  pull request.

### Found

Public exposure: the reviewer read the whole diff for names, home paths, hostnames,
addresses and other projects' internals: nothing.

1. The offer named `invoices.md`, `milestones.md` and the documentation's own pages as
   possible style guides, and missed a style guide's folder — fixed: narrower patterns,
   and the case now holds such files.
2. `/capture-learning` named the addition only under its third branch, so a style chosen
   between alternatives stopped at the first and could miss it — fixed: the sentence is in
   the delivery question, which every branch reaches. Tried again with a fresh agent told
   of a tone chosen over another: it wrote the decision, the addition and the emails' path
   in the area.
3. The operator guide said the style is offered while there is none, also when declined —
   fixed.
4. The guide's next paragraph lost its subject to the new text — fixed.
5. The maintainer page left out the rules command and promised agents follow the style —
   fixed: it says they are given it.
6. The offer said to commit only what the command wrote — fixed.

The fixes are the reviewer's own suggestions, mechanical, and got no second review.

### Outstanding disposition

None.

### Learnings routed

- A probe of a rule's delivery must be told to open nothing under `.claude/`: the first run
  read the rule's file by itself and proved nothing about delivery. The workflow already
  says to close every route the clause does not watch; no change.
- The rest is in FW-145.

### Merged because

The fresh review found no defect in the mechanism, each finding is fixed, and the checks
pass.

### Tests changed

- `guards/default-rule-areas.test.js` — **adapts**: a case added.
- `guards/rule-additions.test.js` — **adapts**: a case added.
- `guards/optional-features.test.js` — **adapts**: a case, a sample project and a check of
  `broughtBy` added; no expectation moved.
- `guards/framework-integrity.test.js` — **adapts**: a path joins the exemptions.
