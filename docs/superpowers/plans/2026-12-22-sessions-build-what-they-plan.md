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

- `unit`: `--check`'s answers, the claimed plan without checkouts, the report's words.
- The fresh-agent check, recorded in the commit body: the workflow, rule and command text
  reach a session told to deliver a backlog item. Criteria 1 and 2 rest on it, and are
  recorded under `untested`, since no test can tell what an agent will do.
- `integration`, `end-to-end`: nothing here writes to a repository or changes a take.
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
