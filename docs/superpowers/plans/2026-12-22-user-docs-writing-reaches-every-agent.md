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
