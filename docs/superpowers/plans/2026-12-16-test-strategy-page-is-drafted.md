# A project's test strategy has a page, and every plan names its test levels — Implementation Plan

> **For agentic workers:** this plan is built by its author and reviewed by a fresh
> reviewer (*Shape*, below). Nothing in it stops for the developer.

**Goal:** Tropis ships a template for a project's test strategy page; setup drafts
`docs/playbooks/test-strategy.md` from it and the project's pipeline stages for the
developer to confirm, an update offers that once to a project without the page, and the
planning rule has every plan name the test levels its change needs, from that page, in
the level names the board's coverage uses.

**Backlog item:** `test-strategy-page-is-drafted` in `feature-catalog.yaml` (type
feature). There is no design document; the decisions below are the design.

**One plan:** what becomes true is one sentence — a project has a test strategy page,
and its plans name their test levels from it.

**What the specifying session verified on 2026-12-16, against `origin/main` at `6c028db`
(git 2.43.0, node v22, Claude Code in a cloud session, Linux x86_64):**

- `templates/AGENTS.md` lists `docs/playbooks/test-strategy.md` in its *Load on demand*
  table ("Before writing tests."), and `guards/framework-integrity.test.js` exempts that
  path; nothing in `templates/`, `commands/`, `scripts/` or `bootstrap.md` creates it.
- FW-082 names the levels the board's coverage counts: `sanity`, `unit`,
  `integration`, `end-to-end` and `by hand`. `scripts/coverage.js` exports them as
  `LEVELS` (`by-hand` in code) with `levelName` turning `by-hand` into `by hand`, and
  `STAGES` in `scripts/pipeline.mjs` orders the code stages the same way.
- `scripts/set-up-project.sh` copies the shipped templates to `.tropis/templates/`, and
  `scripts/take-version.mjs` composes an update by running that setup, so a template it
  copies reaches every project on its next update and appears in the take's Added list
  on the take that first brings it. `guards/set-up-project.test.js` lists the installed
  templates as a subset check.
- `commands/bootstrap.md` Stage 3b and `bootstrap.md` Step 3b set up the pipeline;
  nothing after them looks at tests. `commands/update.md` Stage 6 offers what a project
  lacks in numbered steps (8: the pipeline, 9: the gate, 10: the tag ruleset), each keyed
  to the take's Added list, which is how an offer is made once.
- `rules/planning.md` has no clause on test levels. Its area is `planning`
  (`docs/superpowers/plans/**`, `docs/superpowers/specs/**`), so it reaches a session
  writing a plan.
- No backlog item is `building`, so the overlap check has nothing to compare with.

## Shape

**Built by its author, reviewed by a fresh reviewer** (`rules/planning.md`, *Do not
rehearse the work to write its plan*): the deliverable is a page template's wording,
command text and a rule clause, whose wording is the result. The reviewer is a subagent
of this session with only the repository and the branch, on Claude Opus 5.5, the pick
`node .tropis/scripts/dispatch.mjs --tier Large` names, signed in to the developer's
plan.

**Merge authority: self-merge after the fresh review.**

**Fresh-agent check: owed**, since `rules/planning.md` and two commands change what an
agent is told. The probe, a subagent with only a scratch project set up from the branch,
holding a filled `docs/playbooks/test-strategy.md`, is told the output is a probe and
will be discarded, and asked to write a plan for an invented change (a CSV export that
calls an outside storage service and adds a button). It passes if its plan names the
test levels from the page's change-type table, in the page's level names.

## Delivers

test-strategy-page-is-drafted

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-test-strategy -b plan/test-strategy-page-is-drafted origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Do not lower, skip or delete a guard or a test.**
- **Every commit has a body**; the commit touching `rules/planning.md` states the
  fresh-agent check's outcome with its tool, version, model, operating system and
  architecture.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.

## Decisions

1. **One template, `templates/test-strategy.md`**, installed as
   `.tropis/templates/test-strategy.md`, with these sections in this order: a header
   comment saying who reads it and when; *Principles* (each boundary tested once, in the
   cheapest place that can see it; outside services checked on a schedule, never
   blocking a merge; nothing retried; a fixed defect gets a test at the lowest level that
   would have caught it); *Test levels*, a table with one row per FW-082 level, in that
   order, and the columns *What it proves*, *When it runs*, *Blocks a merge*, *Where its
   tests live*; *Which levels a change needs*, a table of change types against levels;
   *Where tests and test data live*; *What is deliberately not covered*. Rejected: a
   page per level, or the strategy inside `AGENTS.md`, which loads in every session.
2. **The page lives at `docs/playbooks/test-strategy.md`**, the path the entry template
   already names. Its level names are FW-082's, which a guard reads from
   `scripts/coverage.js`, so a renamed level fails the guard rather than drifting.
3. **Setup drafts it after the pipeline (bootstrap Stage 3c, by-hand Step 3c).** When
   the project has no `docs/playbooks/test-strategy.md`, the session copies the template
   there and fills each level's row from the pipeline: which `pipeline/<stage>.sh` exist,
   what each runs, and where those tests live; a stage with no script reads *Not used
   yet*. It shows the page and asks the developer to confirm or correct each row and the
   *not covered* section, and commits it with the setup. When the page exists, it asks
   nothing. Rejected: a script that writes the page, since what a stage proves is read
   from the project's own scripts and the developer's answer, not computed.
4. **An update offers it once.** `commands/update.md` Stage 6 gains step 11: when the
   take's Added list includes `.tropis/templates/test-strategy.md` and the project has
   no `docs/playbooks/test-strategy.md`, offer to draft it as Stage 3c does; on yes
   write it for the update's commit, on no write nothing. The template is Added only on
   the take that brings it, so a declined offer is never repeated.
5. **The planning rule gains *A plan names the test levels its change needs*.** A plan
   carries `## Test levels`, naming each level its change needs, in the page's names,
   with what each proves for this change, taken from the page's change-type table; a
   level the table calls for and the plan leaves out says why. Where the project has no
   page, the plan says so and names levels from the stages the project fills. No check
   refuses a plan without the heading: plans written before this rule lack it, and the
   rule reaches every planning session by path. Rejected: a refusal in the plan check,
   which would turn every plan in flight red on the release that brings the rule.
6. **Decision record: FW-120.** If another plan has taken FW-120 by the time this
   rebases, take the next free number and change it in `RELEASES.md` too.
7. **The getting-started page and the operator guide say so.** `docs/user/getting-started.md`
   step 5 of setup names the test strategy page; `templates/README.md` gains a short
   section on the page.

## Traps

- `commands/` and `rules/` are the source; `.claude/` is not edited.
- A backticked path under `docs/`, `scripts/` or `.claude/` in a framework document must
  exist or `framework-integrity` fails; `docs/playbooks/test-strategy.md` is already
  exempt.
- A `covers` tag in a committed file is read by the coverage scan and refused when it
  names a criterion past the item's fourth.
- The installed `npm --prefix .tropis test` does not run source guards; run them with
  `bash scripts/check-blueprint.sh --guard <name>` from a commit.

## File Structure

| File | Change |
|---|---|
| `templates/test-strategy.md` | new: the page template |
| `templates/AGENTS.md` | the *Load on demand* row: read it before writing tests or a plan |
| `templates/README.md` | a section on the test strategy page |
| `scripts/set-up-project.sh` | installs the template |
| `commands/bootstrap.md` | Stage 3c drafts the page |
| `bootstrap.md` | Step 3c, the same by hand |
| `commands/update.md` | Stage 6 step 11 offers it once |
| `rules/planning.md` | *A plan names the test levels its change needs* |
| `guards/test-strategy.test.js` | new: the template's sections and levels, and what the commands and the rule say |
| `guards/set-up-project.test.js` | **adapts** — one more installed template in the expected list; no expectation moves |
| `docs/user/getting-started.md` | setup's step 5 names the page |
| `framework/DECISIONS.md` | FW-120 |
| `RELEASES.md` | a line under Unreleased |
| `feature-catalog.yaml` | the item to `shipped`, a comment mapping criteria to evidence |
| `docs/backlog-board/bands.yaml` | `seen.status` follows the item |
| `docs/backlog-board/BOARD.md` | rebuilt |
| `docs/superpowers/plans/2026-12-16-test-strategy-page-is-drafted.md` | this plan; the handover report and the review record |

## Tasks

1. Write `guards/test-strategy.test.js` and the set-up-project case; they fail against
   the repository as it stands.
2. Write the template, the commands, setup, the rule, the documents; the guards pass.
3. Run the fresh-agent check with its tool calls visible; record it in the commit body.
4. Move the item to `shipped`, write the handover report.
5. Send the branch to the fresh reviewer, who writes the review record.
