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

## Handover report

Built by the specifying session, a Claude Code 2.1.348 cloud session (Claude Opus 5.5);
git 2.43.0, node v22.23.5, Linux x86_64. Source worked from: none in particular. The
template's principles follow `rules/tests.md`, *Which level a test belongs at*, and the
backlog item's criteria; the command text follows this repository's own commands.

### Task completion

- Task 1: done. `guards/test-strategy.test.js` (10 cases, tagged `covers unit:` for
  criteria 1 to 4) and one more installed template in `guards/set-up-project.test.js`.
  Run before the work, the new guard failed: `ENOENT` reading `templates/test-strategy.md`,
  `Guard test-strategy FAILED against a clean composed project.`
- Task 2: done. The template, `templates/AGENTS.md`, `templates/README.md`,
  `scripts/set-up-project.sh`, `commands/bootstrap.md` Stage 3c, `bootstrap.md` Step 3b
  and its checklist line, `commands/update.md` Stage 6 step 11, `rules/planning.md`,
  `docs/user/getting-started.md`, FW-120, `RELEASES.md`.
- Task 3: done, passed; recorded in the commit body of `feat(planning): …`.
- Task 4: done: the item is `shipped` with its modules and a comment mapping criteria to
  evidence, `bands.yaml` follows, the board rebuilt.
- Task 5: the fresh reviewer's record follows.

### Verification results

Each `bash scripts/check-blueprint.sh --guard <name>` on the built commit:

```
test-strategy:            Tests: 10 passed, 10 total  — passed against a clean composed project
set-up-project:           Tests: 29 passed, 29 total  — passed against a clean composed project
take-version:             Tests: 68 passed, 68 total
installed-files:          Tests: 24 passed, 24 total
framework-integrity:      Tests: 1 passed, 1 total
rule-delivery:            Tests: 203 passed, 203 total
rules-generated:          Tests: 19 passed, 19 total
rule-claims:              Tests: 1 passed, 1 total
rule-incidents:           Tests: 8 passed, 8 total   — against the export of HEAD
backlog-words:            Tests: 9 passed, 9 total   — against the export of HEAD
operator-page-closeout:   Tests: 5 passed, 5 total   — against the export of HEAD
user-docs-repeats:        Tests: 4 passed, 4 total   — against the export of HEAD
private-material:         Tests: 30 passed, 30 total — against the full copy of HEAD
tests-rule-names-the-covers-tag: Tests: 2 passed, 2 total
doc-currency:             Tests: 2 passed, 2 total
coverage:                 Tests: 11 passed, 11 total
```

The full self-check is left to the pull request's required check, which runs it on the
same commit before anything merges.

**Fresh-agent check** (evidence for the reviewer in `.review-evidence/`, excluded from
commits): a scratch project set up from this branch with `scripts/set-up-project.sh`,
`npm --prefix .tropis ci` and `run rules`, holding a three-file invoicing app,
`pipeline/sanity.sh`, `unit.sh`, `end-to-end.sh` and a filled
`docs/playbooks/test-strategy.md` (`.review-evidence/test-strategy.md`). A fresh
subagent on Claude Opus 5.5 was told to read each rule whose `paths:` header matches a
file before creating or editing it, and to write a plan for an invented CSV export to the
customer's object storage with an Export button. It read `.claude/rules/planning.md`
whole before creating the plan, then the page. Its plan
(`.review-evidence/2026-12-16-invoices-csv-export.md`) carries `## Test levels`, opening
"From `docs/playbooks/test-strategy.md`. This change is two kinds", names `unit`,
`integration` and `sanity` with what each proves for the change, and gives
`end-to-end` and `by hand` each as "left out, and why". It also found a contradiction in
the probe's own page (no paid calls, yet a real test bucket) and raised it. Limitation:
rule delivery by path was simulated by the instruction, not observed, since the `claude`
CLI is not signed in here.

### Scope

Worktree `/home/user/tropis-test-strategy`, branch `plan/test-strategy-page-is-drafted`.
`git diff --stat origin/main...HEAD` before this report: the 13 files of the File
Structure table other than the backlog, bands, board and this plan, which this report's
commit adds. Every file is in the table.

### Judgment calls

- `bootstrap.md` has no pipeline step (its steps go 3, 3a, 4), so its drafting step is
  *Step 3b* while `commands/bootstrap.md`'s is *Stage 3c*, after its Stage 3b pipeline.
  The guard checks each under its own heading.
- The template's principles add "No test makes a paid call" and "A test that cannot be
  made deterministic is not written", which `rules/tests.md` already holds, beside the
  four the criterion names.
- The `by hand` row is filled, not a placeholder: it is the same in every project.
- No refusal in the plan check for a missing `## Test levels` (decision 5).

### What the plan got wrong

- It named *bootstrap Stage 3c, by-hand Step 3c*; the by-hand text has no Step 3b, so its
  step is 3b (above).

### Outstanding

- This repository has no `docs/playbooks/test-strategy.md` of its own. Not part of the
  item; Tropis gets the update's offer when it installs the release carrying this.

## Review record

Reviewed by a fresh reviewer: Claude Opus 5.5 as a subagent of a Claude Code 2.1.348
cloud session, with only the repository and the branch, on 2026-12-16. Reviewed
`git diff origin/main...HEAD` at `2b9643f` (base `8631225`) against the plan and the
backlog item's four acceptance criteria.

### Checks re-run

Each `bash scripts/check-blueprint.sh --guard <name>` on committed `HEAD` (`2b9643f`),
Claude Code 2.1.348, git 2.43.0, node v22.23.5, Jest 30.5.2, Linux x86_64:

```
test-strategy:          Tests: 10 passed, 10 total   — passed against a clean composed project
set-up-project:         Tests: 29 passed, 29 total   — passed against a clean composed project
take-version:           Tests: 68 passed, 68 total   — passed against a clean composed project
framework-integrity:    Tests: 1 passed, 1 total     — passed against a clean composed project
backlog-words:          Tests: 9 passed, 9 total     — passed against the export of HEAD
rule-claims:            Tests: 1 passed, 1 total     — passed against a clean composed project
rule-delivery:          Tests: 203 passed, 203 total — passed against a clean composed project
private-material:       Tests: 30 passed, 30 total   — passed against the full copy of HEAD
operator-page-closeout: Tests: 5 passed, 5 total     — passed against the export of HEAD
```

The figures match the handover's for every guard both ran.

The guard can fail. Two throwaway commits, each reset with `git reset --hard HEAD~1`
afterwards:

- `end-to-end` renamed to `e2e` in the template's *Test levels* table:
  `Tests: 1 failed, 9 passed, 10 total`, `Guard test-strategy FAILED against a clean
  composed project.`, the failing case `the test strategy template › has one row per
  level the coverage counts, in its order, with what, when, blocking and where`.
- `commands/update.md` step 11's heading reworded: `Tests: 1 failed, 9 passed, 10 total`,
  `Guard test-strategy FAILED against a clean composed project.`

Diagnoses re-checked: `bootstrap.md`'s headings on `origin/main` go Step 3, 3a, 4
(`grep -n '^## ' bootstrap.md`), so the handover's *What the plan got wrong* holds; the
by-hand text has no pipeline step at all, and its new Step 3b asks the developer for a
level with no stage script, which covers that. `LEVELS` and `levelName` in
`scripts/coverage.js` give `sanity`, `unit`, `integration`, `end-to-end`, `by hand`,
the order of the template's rows and of the rule's list. FW-120 is still free on
`origin/main` at `d40ece5`; the four plans claimed since all carry `Merges after:
test-strategy-page-is-drafted`, so this plan merges first and keeps FW-120.

The fresh-agent check, from `.review-evidence/`: the scratch project's
`.claude/rules/planning.md` carries the new clause (line 149), the probe's prompt says
the output is a probe and will be discarded, and its plan carries `## Test levels`
opening "From `docs/playbooks/test-strategy.md`", naming `unit`, `integration` and
`sanity` with what each proves for the change and `end-to-end` and `by hand` as "left
out, and why". That is what the clause intends; the commit body's account of it is
accurate. Its stated limitation stands: delivery by path was simulated by the prompt,
not observed.

The full self-check was not run here: it is left to the pull request's required check,
`pipeline / gate`, which runs it on the merged commit before anything lands.

### Found

Public exposure: the diff was read for people's names, customers, other projects' names
or internals, home paths and hostnames. Nothing: the only project named is
`adopter-053214`, a pseudonym already on `main`; the only path is `/home/user/...`, the
generic cloud home.

1. **The template contradicts its own second principle, and `rules/tests.md`, about the
   `integration` level. Needs judgment; not fixed here.** The *Principles* say outside
   services are "checked on a schedule, never blocking a merge" and "A merge waits only
   on the project's own code". But the shipped text then says, outside any placeholder:
   principle 1, "that the code and a real service agree is an integration test"; the
   *Test levels* row for `integration`, "That the code and a real outside service
   agree", with *Blocks a merge* `Yes`; and the change table, "Code that talks to a
   service outside it … `integration` for the agreement with the service". Read
   together, a project is told that a merge-blocking stage checks a real outside
   service, which is what principle 2 forbids. `rules/tests.md`, *Which level a test
   belongs at*, defines the integration stage as "Output compared with approved
   results" and puts the watch of outside services in a scheduled workflow outside the
   pipeline. The probe shows the effect: the author's own filled page, modelled on the
   template, made `integration` run "against a test bucket" and block a merge, and the
   probe raised that as a contradiction. The commit body attributes it to the probe's
   page; its cause is the template's wording. Criterion 1's principle is stated, but
   the page a project drafts from this template contradicts it, so I do not count
   criterion 1 met. The fix needs a decision I could be wrong about — whether
   `integration` means approved results only, as `rules/tests.md` says, or may also
   reach a free, local stand-in for a service such as a database in a container — and
   it touches principle 1, the `integration` row and the change table together.
2. **The `feat(planning)` commit body names no Claude Code version for the fresh-agent
   check** ("a Claude Code cloud session"), which the workflow's *Branching* requires;
   the handover names 2.1.348. Mechanical, and the branch commits are replaced by the
   squash: the squash body should say "Claude Code 2.1.348". Not fixed on the branch,
   since rewriting the author's commit buys nothing the squash does not.
3. Criteria 2, 3 and 4 are met. `commands/bootstrap.md` Stage 3c and `bootstrap.md`
   Step 3b draft the page from `pipeline/<stage>.sh`, ask the developer to confirm each
   row and the *not covered* section, and leave an existing page alone;
   `commands/update.md` Stage 6 step 11 offers it only on the take whose Added list
   carries the template, which `take-version` lists once. The rule's new section agrees
   with `rules/tests.md`'s `covers` levels and with the plan's own decision 5 (no
   refusal in the plan check). This plan has no `## Test levels` itself, which decision
   5 allows for plans written before the rule, and Tropis has no page.
4. `guards/test-strategy.test.js` tests what its `covers unit:` tags claim: #1 and #4 on
   the template's sections, principles, levels and change table; #2 on the setup copy,
   both bootstrap texts and update step 11; #3 and #4 on the rule's clause. It checks
   that the texts say the right things, not that a session follows them; the probe is
   the evidence for that.

### Outstanding disposition

- *This repository has no `docs/playbooks/test-strategy.md` of its own.* Dropped: no
  backlog item. Installing the release that carries this brings the template on the
  take's Added list, and `/update` step 11 then offers to draft the page; that is the
  mechanism this plan built, and a separate item would duplicate it.
- *Found 1*, the `integration` contradiction: holds this merge. Decided by the
  specifying session, and fixed on this branch by its author with a fresh review of the
  fix, since the wording is the deliverable (*Shape*). Should the developer prefer to
  ship as is, it becomes a backlog item of its own before the merge, not after.

### Learnings routed

None written. Found 1 is a defect in this plan's deliverable, not a lesson about the
framework. One candidate is not routed: when a probe raises a problem with its own
fixture, check whether the shipped artefact the fixture was modelled on seeded it. It
is one instance; the specifying session may capture it with `/capture-learning` if it
recurs.

### Merged because

Held at `2b9643f` on Found 1; the hold is lifted by the fix at `4803884`, reviewed in
*Review of the fix* below. Every guard is green and criteria 1 to 4 are met. The squash
body names Claude Code 2.1.348 for the fresh-agent check (Found 2).

### Tests changed

- `guards/set-up-project.test.js` — **adapts**. I read its diff on its own: one line,
  `'.tropis/templates/test-strategy.md',` added to the list of installed files the case
  checks as a subset. No expectation moves; the mark is right.

### Review of the fix

Reviewed by a second fresh reviewer: Claude Opus 5.5 as a subagent of a Claude Code
2.1.348 cloud session, Linux x86_64, on 2026-12-16. Reviewed `git show 4803884`, the fix
for Found 1, against `rules/tests.md`, *Which level a test belongs at*, this record, and
the whole of `templates/test-strategy.md` at `4803884`.

Commands, on committed `HEAD` (`4803884`), node v22.23.5:

```
bash scripts/check-blueprint.sh --guard test-strategy
  Tests: 10 passed, 10 total
  Guard test-strategy passed against a clean composed project.
bash scripts/check-blueprint.sh --guard backlog-words
  Tests: 9 passed, 9 total
  Guard backlog-words passed against the export of HEAD.
```

Found:

1. **The contradiction is gone.** All three places Found 1 named now say one thing:
   principle 1 makes an integration test "what the code sends to a service and how it
   reads the answer, compared with approved results"; the `integration` row, still
   blocking a merge, runs "against recorded answers or a local stand-in such as a
   database in a container"; the change table sends the real service to the schedule,
   "outside these levels". Principle 2 now says the same from its side: a test that
   blocks a merge "talks to recorded answers or a local stand-in that costs nothing,
   never to the real service". No sentence of the template has a merge-blocking level
   reach a real outside service.
2. **It agrees with `rules/tests.md`.** The rule's integration stage is "Output compared
   with approved results", and its watch of outside services is a scheduled workflow
   outside the pipeline; the template says both. The free local stand-in is the
   specifying session's choice on the question Found 1 left open; it is still compared
   with approved results, makes no paid call and can be deterministic, so it breaks none
   of the rule's five principles.
3. **The fix changed nothing else.** One file, `templates/test-strategy.md`, 8 lines in
   and 6 out, all in principles 1 and 2, the `integration` row and the change table's
   service row. Level names, row order, columns, headings and every other row are as
   reviewed at `2b9643f`, which is why `test-strategy` passes unchanged. No other file on
   the branch says a merge-blocking test reaches a real service (`git diff 8631225 HEAD`
   searched for it in `rules/`, `commands/`, `bootstrap.md`, `framework/`,
   `RELEASES.md`, `docs/user/` and `feature-catalog.yaml`).
4. **Private material: none.** The diff names no person, project, path, host or
   customer; the commit body names only `rules/tests.md`.
5. Not blocking, and not from the fix: the `integration` row's *Where* placeholder, "One
   top-level folder named for the kind", echoes the rule's sentence about tests that
   reach a real outside service, which on this page are now the scheduled watch, a
   placeholder a project fills either way. Left as it is.

Found 2 stands as recorded: the `feat(planning)` commit body names no Claude Code
version, and the squash commit's body will carry Claude Code 2.1.348 for the fresh-agent
check.

The earlier hold is lifted: the template now reads consistently with itself and with
`rules/tests.md`, criterion 1 is met, and the plan is fit to merge.
