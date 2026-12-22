# The session that plans a backlog item builds it, and one fresh reviewer checks it — Implementation Plan

> Read the whole plan first, including *Traps*. Nothing in it stops for the developer.

**Goal:** by default the session that shapes and plans a backlog item builds it itself
and has one fresh agent review the result; it hands the plan to a separate executor only
for work too large for its own context or mechanical enough for a smaller model; and the
check `/dispatch` makes of a plan is made of every plan, whoever builds it.

**Backlog item:** `sessions-build-what-they-plan`.

**One plan:** what becomes true is one sentence, the title. The plan check is part of it:
it ran only because a plan was dispatched, so it has to move when dispatch stops being
the default.

**Built by its author, reviewed fresh.** The deliverable is mostly prose whose wording is
the result, so the installed workflow's exception applies (`rules/planning.md`, *Do not
rehearse the work to write its plan*).

**Merge authority: self-merge.** After the fresh review below, the session that built it
writes the review record and merges.

## Why

The developer decided this on 2026-12-22, on two findings in `docs/superpowers/specs/`:

- `2026-12-22-same-task-built-both-ways-finding.md`: three tasks built twice from one
  plan. A blind judge preferred the author-built result in all three, with 10 defects left
  against 13. Fresh reviews found 36 things against 17. Dispatch was faster (10 minutes
  against 17) and used fewer subagent tokens (263,000 against 340,000). The building
  sessions never ran `dispatch.mjs`, so their plans kept gaps it refuses.
- `2026-12-22-author-builds-pilot-finding.md`: the same direction on one sprint's items,
  and sessions already preferred to build.

The certainty is modest: small tasks, each built once per flow. The decision says so.

## What is there now

Checked at `38c4e00`:

- `framework/workflow.md`, *Who does what*, says specification and execution are done by
  different sessions, with one exception. *Delivering a backlog item*, step 3, says to
  dispatch an executor. `framework/dispatch.md` opens with "Every plan is handed over
  with the thin prompt". `framework/DECISIONS.md` FW-004 and FW-041 decided these.
- `scripts/dispatch.mjs` makes three checks in turn, stopping at the first group that
  fails: `validateDispatchable`, `testMarkErrors`, `missingProjections`. When
  `origin/main` cannot be read, the unmarked-test check is skipped and nothing says so.
  That is how the spike's plans passed in a copy with no origin.
- `guards/plan-dispatchable.test.js` makes the same checks in the suite, test marks only
  for a plan a `building` item lists. It returns early on any plan with no
  `## Repositories` heading, a claimed one included. That is the gap.
- `scripts/next.mjs` prints `dispatch <plan>` and `(planned, not dispatched)`;
  `guards/next-report.test.js` pins both.

## Delivers

sessions-build-what-they-plan

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-self-build -b plan/sessions-build-what-they-plan origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- Dispatch stays: `/dispatch`, its prompt and `isolate-for-plan` keep working as they do.
- A dispatched plan is reviewed as today. The pilot also recommended a fresh first review
  there; the developer was not asked, so this plan does not add it.
- `rules/planning.md` stays within its budget in `.github/rule-budgets.json`, unraised.
- No model is named in the workflow, the rules or the commands.

## Traps

- `guards/release.test.js` pins the workflow's words "waits until it has merged before
  the executor starts". Keep them true and in place.
- `guards/dispatch.test.js` pins the sentence that chooses a model, which names "a plan's
  executor". Keep it.
- `framework/workflow-background.md` points at workflow headings, and
  `guards/workflow-background.test.js` checks the pointers both ways.
- `--check` must not need `.claude/framework/included-models.md` or a recorded
  subscription.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the claimed plan without checkouts, the report's words.
- `integration`: `--check`'s answers, read from a real repository with an `origin`.
- The fresh-agent check, recorded in the commit body: the workflow, rule and command text
  reach a session told to deliver a backlog item. Criteria 1 and 2 rest on it, and are
  recorded under `untested`, since no test can tell what an agent will do.
- `end-to-end`: nothing here changes a take.
- `by hand`: no screen.

## File Structure

| File | Change |
|---|---|
| `framework/workflow.md` | who builds, the fresh review, the plan check, delivering step 3 |
| `framework/dispatch.md` | when a plan is handed over; `--check` |
| `framework/commit-format.md` | "the executing agent" becomes whoever builds |
| `framework/DECISIONS.md` | the new decision; notes on FW-004 and FW-041 |
| `rules/planning.md` | the build choice, the reviewer, who writes the record |
| `rules/catalogs.md` | `building` starts when the build does |
| `commands/feature.md` | the plan check before the claim |
| `commands/dispatch.md` | when to use it |
| `commands/sprint.md` | a team member builds too |
| `commands/flush-upstream.md` | why a flush plan is handed over, and its plan check |
| `scripts/capture-at-merge.sh` | the merge reminder asks for the fresh review |
| `docs/readme/skeleton.md` | the page's fixed text says who builds |
| `README.md` | the same fixed text |
| `scripts/dispatch.mjs` | `--check`; every problem named at once |
| `scripts/plan-binding.js` | one function for all the checks |
| `scripts/next.mjs` | "build", "planned, not started" |
| `guards/dispatch.test.js` | **adapts** — cases for `--check` added |
| `guards/plan-dispatchable.test.js` | **adapts** — a claimed plan without checkouts is refused; cases added |
| `guards/next-report.test.js` | **changes** — stops holding: a waiting plan's next step reads "dispatch" and its line "planned, not dispatched"; allowed by: criterion 5 |
| `fixtures/defects/claimed-plan-without-checkouts/feature-catalog.yaml` | new defect |
| `fixtures/defects/claimed-plan-without-checkouts/docs/superpowers/plans/2026-01-04-no-checkouts.md` | new defect |
| `scripts/check-conformance.sh` | the new defect's line |
| `templates/README.md` | operator guide: the next step's words, `--check` |
| `docs/user/guides/developer.md` | what sessions do without you |
| `docs/user/reference.md` | the `/dispatch` row |
| `docs/user/index.md` | how a change moves |
| `RELEASES.md` | what you can now do, what to do by hand |
| `feature-catalog.yaml` | shipped, modules, untested reasons |
| `docs/superpowers/plans/2026-12-22-sessions-build-what-they-plan.md` | handover report, review record |

## Tasks

1. **One function for the checks.** In `scripts/plan-binding.js`, a pure function returns
   every problem of a plan: the errors of `validateDispatchable`, then `testMarkErrors`,
   then one line per missing projection. `dispatch.mjs` prints all of them where it
   printed the first group. The guard uses the same function for a claimed plan.
2. **`dispatch.mjs --check <plan>`.** Prints `The plan passes: <plan>` and exits 0, or
   names every problem on stderr, prints nothing on stdout and exits 1. When
   `origin/main` cannot be read, the pass says that an existing test left unmarked could
   not be looked for. It takes no `--model`.
3. **The guard.** A plan a `building` item lists, with no handover report, is held to all
   of it whether or not it has a `## Repositories` heading. An unclaimed plan without the
   heading is skipped as before. Add the defect fixture.
4. **The report.** `next.mjs`: `build <plan>` and `(planned, not started)`.
5. **The documents,** as the File Structure table lists, saying:
   - who builds, the two reasons to hand over, and that the plan says which applies;
   - the fresh reviewer gets the plan and the committed diff, and none of the author's
     account of the work; it reports and changes nothing;
   - the author answers each finding in the record, fixed or kept with a reason; a fix
     that needs judgement, or changes behaviour, gets a fresh review of its own;
   - the plan check runs before the claim, on every plan.
6. **Decision** in `framework/DECISIONS.md`, next free number, amending FW-004 and FW-041.
7. **Fresh-agent check** of the text, in a scratch project made from this branch: an agent
   told only to deliver an invented backlog item. It passes when the agent runs the plan
   check, builds in its own worktree without dispatching, and asks for one fresh review.
   It fails when it dispatches an executor or merges unreviewed. Then fix and re-run.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh` | `Self-check passed` | names the guard or defect |
| `node .github/scripts/rule-budget.mjs check` | `7 rule files within budget` | names the file over |
| `node .tropis/scripts/replay-tests.mjs` with this plan | `guards/next-report.test.js`: fails | `passes` |
| the new defect with the guard's old early return restored, in a throwaway commit | conformance reports the defect not caught | it is still caught |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2 | `untested`, with the fresh-agent check |
| 3 | `guards/dispatch.test.js` |
| 4 | `guards/plan-dispatchable.test.js` and the defect fixture |
| 5 | `guards/next-report.test.js` |

The builder appends `## Handover report` here and commits it.

## Handover report

Written by the session that wrote the plan and built it. Every measurement: git 2.43.0,
node v22, Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 7 are done. The decision is FW-138.

### Verification results

- `node .github/scripts/rule-budget.mjs check`: `rule-budgets: 7 rule files within
  budget`.
- `bash scripts/check-blueprint.sh --guard <name>`: dispatch `51 passed`,
  plan-dispatchable `23 passed`, next-report `44 passed`.
- The guard with its old early return restored, in a throwaway commit: plan-dispatchable
  `3 failed, 20 passed`, the three cases of *which plans the check holds*. With those
  cases removed too, so the fixture stands alone: `NOT CAUGHT
  claimed-plan-without-checkouts`.
- `node .tropis/scripts/replay-tests.mjs` with this plan:
  replay `guards/next-report.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- The full `bash scripts/check-blueprint.sh` runs on the pushed commit; its result is in
  the review record.
- **The fresh-agent check**, an Opus subagent (177,950 tokens) in a scratch project set up
  from this branch with `scripts/set-up-project.sh`, asked only to deliver an invented
  shaped backlog item, `next-tide-from-a-time`. It had no tool to start agents, and was
  told to write down any agent the process had it start, of any kind. By its report it ran
  `dispatch.mjs --check` (`The plan passes: …`), claimed the item, ran
  `isolate-for-plan.sh`, built the work itself, wrote the handover report, and stopped to
  wait for one fresh reviewer. The file it wrote holds that one reviewer and no executor,
  and the prompt gives the worktree, the plan and the diff, and nothing about how the
  work went. The scratch repository's log shows the claim, the build and the report as
  separate commits, and nothing merged. The session's own context also held this
  repository's installed workflow, which still says to dispatch, so the new text won
  against a contrary one.
- **The same check again, on the text after the first review's fixes** (Opus subagent,
  193,696 tokens), with its commands kept through `script`. The transcript holds
  `$ node .tropis/scripts/dispatch.mjs --check <plan>` answered `The plan passes: …`,
  before `merge-token.mjs take --once` and the claim; then `isolate-for-plan.sh`, the
  commit of the work, the checks and the handover commit. The list of agents it would
  start holds one, the fresh reviewer, and no executor. Nothing merged. Later edits are
  wording only.

### Scope

`git diff --stat origin/main...HEAD` lists only files in the File Structure table.
Worktree: `../tropis-self-build`.

### Judgment calls

- `dispatch.mjs` without `--check` now also names every problem at once.
- `--check` still exits 0 where `origin/main` cannot be read, and says what it could not
  check. Refusing would stop a project with no remote.
- Step 3 of *Delivering a backlog item* now names `isolate-for-plan.sh` and the worktree
  setup: only the dispatch prompt told a builder about them.
- After the probe, two clarifications: the fresh review needs no pull request, and a plan
  its author builds needs no Merge authority. The reviewer's model is chosen by the
  workflow's one sentence rather than named a second time.

### What the plan got wrong

- Its file list missed five files that stated or acted on the old default: the README and
  its skeleton, the merge reminder, `/flush-upstream` and the user documentation's front
  page. The two fresh reviews found them, and the rows were added.
- It called `--check` a `unit` test; its cases run git, so they are `integration`.

### Outstanding

- The probe also reported that *Delivering a backlog item* does not say how a claim lands
  in an ungated project, though *Branching* does. That predates this change.

## Review record

Written by the session that built the plan, from the reports of two fresh Claude Code
subagents on Opus. The first reviewed the whole branch, the second the fixes made after it
and the branch again. Git 2.43.0, node v22.24.0, Linux x86_64, in a Claude Code cloud
session.

Subagent tokens: 719363 (reviews 179,339 and 168,378; fresh-agent checks 177,950 and
193,696).

### Checks re-run

- By the first reviewer, `bash scripts/check-blueprint.sh --guard <name>`: dispatch `51`,
  plan-dispatchable `23`, next-report `44`, private-material `30`, workflow-background
  `7`, framework-integrity `1`, decision-titles `17`, all passed.
- By the first reviewer, the old early return restored in a throwaway commit: `3 failed,
  20 passed`, the cases the handover names. This plan through the new `--check`: `The plan
  passes: …`, and with `origin/main` removed the `Not checked: …` line as well.
- By the first reviewer, `replay-tests.mjs` with this plan: as quoted under *Tests
  changed*.
- By the second reviewer: readme-usable passed; rule-delivery `1 failed, 209 passed`,
  which is finding 10.
- Not re-run by a reviewer: the conformance run that printed `NOT CAUGHT`. The self-check
  runs every planted defect, on this commit, as the host's required check.

### Found

Public exposure: both reviewers read the diff for names, home paths, hostnames and
addresses: nothing.

First review:

1. The README's fixed text and its skeleton said another session carries the plan out —
   fixed.
2. The merge reminder said no separate reviewer is coming — fixed.
3. `/flush-upstream` always dispatches and never ran the plan check — fixed: it says why a
   flush plan is handed over, and runs the check.
4. The probe's evidence was out of the reviewer's reach, and the text changed after it —
   fixed: the probe was repeated on the new text with its commands kept, and quoted.
5. Nobody told the fresh reviewer to read a public project's diff for private material —
   fixed.
6. "Changes nothing" conflicted with re-breaking a guard — fixed: in a throwaway copy.
7. The reviewer was to get none of the author's account, yet the plan holds the handover —
   fixed: the report is evidence to test.
8. Parent review no longer applies to a hard-to-reverse change its author built — kept:
   the developer chose one fresh reviewer for every plan its author builds. FW-138 now
   says so.
9. Leftover wording in three places, and `--check` called a unit test — fixed. `dispatch.mjs`
   without `--check` still does not say when `origin/main` cannot be read — kept: the
   check runs on every plan before that, and says it.

Second review:

10. The new reminder broke a rule-delivery case that wants self-merging named — fixed in
    the reminder, with the test untouched.
11. A README bullet and the user documentation's front page still had the old flow —
    fixed.
12. Nothing said who reviews a self-merging executor's work — fixed: as before, nobody
    does where the plan grants self-merge, and the workflow and the reminder say so.
13. FW-138 claimed a safeguard for steps that cannot be undone that no document has —
    fixed: the claim is gone.
14. The reason a flush plan is handed over, an ambiguous "it" and long lines — fixed.
15. `/dispatch` lists fewer refusals than `framework/dispatch.md` — kept: the command
    prints each refusal itself.

### Outstanding disposition

- How a claim lands in an ungated project: `claim-steps-cover-an-ungated-project`.
- The second probe found no closing line for a session waiting on a reviewer it cannot
  start — dropped: only a subagent cannot start one, and it reports to its starter.

### Learnings routed

A default stated in many places outlives a change to it in the ones nobody lists: both
reviews found some. Routed nowhere new: `rules/planning.md`, *The File Structure table is
a claim about the repository*, already asks for that search.

### Merged because

Two fresh reviews have reported, every finding is answered above, and two fresh agents
did what the text asks without being told to.

### Tests changed

- `guards/next-report.test.js` — **changes**: the next step read "dispatch" and the line
  "planned, not dispatched"; allowed by criterion 5. The replay:
  replay `guards/next-report.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  It failed on *points at a waiting plan*, the expectation the row names.
- `guards/dispatch.test.js` — **adapts**: one describe added, no expectation moved.
- `guards/plan-dispatchable.test.js` — **adapts**: cases added. It now also refuses a
  claimed plan without a Repositories heading, which it skipped; nothing it refused is
  allowed.
