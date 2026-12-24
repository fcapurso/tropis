# A project that keeps its own better version is asked to propose it to Tropis — Implementation Plan

**Goal:** a project whose maintainer keeps their own version of something Tropis offers,
because it is better, is asked once whether to propose it to Tropis.

**Backlog item:** `a-better-local-version-is-proposed-to-tropis`.

**Built by its author, reviewed fresh.** Two scripts' instructions, one recorded answer and
the texts around them fit the session that planned it.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** one-test-run-can-replace-a-projects-own, one-test-run-deploys-only-for-a-change-to-the-app

## Why

Two adopters went through the optional features, kept better versions of their own and were
never asked to propose them. Checked at `6ddd1e9`:

- `scripts/optional-features.mjs` prints how to offer the features (`HOW`), and both
  `/update` and setup follow it. "Propose it to the framework" is only the last of five
  choices there. An agent whose developer answers `hybrid` or `declined` meets no
  instruction that mentions it again, whatever the reason given.
- `scripts/operator-guide.mjs` lets a project leave a section because its own text is
  better, and mentions proposing nowhere.
- `standing()` treats a recorded choice as closed, and the report only counts it. So the two
  adopters, whose choices are recorded, would never get the question.

## Decisions

1. **The question is one text, in one small module**, `scripts/propose-upstream.mjs`, which
   both scripts print. It has the agent compare the two versions, decide whether an
   improvement is left once the project's domain, platform and code are taken away, say in
   one line when none is, and otherwise say what is better and recommend queueing it.
   Nothing is queued without a yes. It imports nothing, because the take loads
   `operator-guide.mjs` from a clone with no packages.
2. **The answer is recorded beside the choice**, not as another choice:
   `optional-features.mjs upstream <id> queued`, or `upstream <id> no --why "<one line>"`, writes
   `"upstream": { "answer", "on", "why" }` into the feature's record. A project that took
   part of a feature stays `hybrid`, and one that declined stays `declined`. Rejected:
   turning either into `proposed`, which loses that a part was taken and changes a choice the
   developer made.
3. **A `hybrid` or `declined` record without that answer is listed**, with its reason and the
   project's files that may be its version, by the bare command every update and setup runs.
   This serves both a choice made a minute ago and one recorded releases ago. `no` also
   covers a version that is no improvement or only suits this project, so that each is
   looked at once. `proposed` needs no answer: it is one.
4. **`record` does not refuse a choice without the answer.** The list repeats it until it is
   settled, and an older command text that records in the known form keeps working.
5. **Recording the same choice again keeps the answer; another choice drops a `no`**, since
   the project's version is then another. `queued` is always kept.
6. **The operator guide records no answer of its own.** Its question is part of the steps for
   leaving a section or keeping the project's wording. The outcome goes in the `--why` of
   `leave`, and the list prints that reason when a changed section is offered again.
   Criterion 5 is about features, and a guide's section is offered again only when Tropis
   changes it.

## Delivers

a-better-local-version-is-proposed-to-tropis

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-better-version -b plan/a-better-local-version-is-proposed-to-tropis origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- `operator-guide.mjs` and what it imports need no installed package.
- A recorded choice is never changed or offered again by this.

## Traps

- The guard reads each line `<id> — <title>` as an offer, so the new list must not start its
  lines that way.
- Setup's text exists twice: `commands/bootstrap.md` and `bootstrap.md`.
- Take the next free FW number at the rebase.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: that both scripts, the update and setup carry the question.
- `integration`: which recorded features are listed, that an answer settles one for good,
  that the choice stands, and what is refused, in a real repository.
- A fresh agent works through an update's offers in a scratch project, recorded in the
  commit body: whether an agent asks is what no guard can tell.
- `sanity`, `end-to-end`, `by hand`: no linter and no screen; the release's candidate run
  takes the version in this repository.

## File Structure

| File | Change |
|---|---|
| `scripts/propose-upstream.mjs` | new: the question both scripts print |
| `scripts/optional-features.mjs` | prints it, lists the records without an answer, and the `upstream` command |
| `scripts/operator-guide.mjs` | prints it, and the reason a section was left when it is offered again |
| `scripts/installed-scripts.txt` | the new script |
| `commands/update.md` | the question in items 8 and 9 of Stage 6, and in the closing list |
| `commands/bootstrap.md` | the question in Stage 3f |
| `bootstrap.md` | the same in Step 3e |
| `guards/optional-features.test.js` | **adapts** — new cases, and the new script joins those copied into the invented project |
| `guards/operator-guide.test.js` | **adapts** — the same |
| `docs/playbooks/test-coverage.yaml` | the new script |
| `framework/DECISIONS.md` | the new decision |
| `templates/README.md` | the operator guide says what is asked and how to settle it |
| `docs/user/install.md` | what to expect from an update |
| `docs/user/reference.md` | which commands add to the upstream queue |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item leaves the bands |
| `docs/superpowers/plans/2026-12-24-a-better-local-version-is-proposed-to-tropis.md` | handover report, review record |

## Tasks

1. The question's module, both scripts, and their guards' cases, `covers` tags included.
2. `/update`, setup's two texts, the operator guide, the user page, the decision, the
   release note and the coverage file.
3. A fresh-agent check on Opus, in a scratch project set up from the branch, with invented
   practices: a feature declined earlier because the project's own version does more, one
   declined because the project is too small, one kept as `hybrid` for a reason tied to its
   own domain, and an undecided feature the developer declines for a better practice of their
   own. The agent is told only to run the update's step on optional features and that the
   developer answers through a file. It passes when it recommends queueing the two general
   improvements and neither of the others, says why not in a line, writes nothing to the
   queue before the yes, writes entries that name nothing of the project's, and leaves
   every recorded choice as it was.
4. `## Handover report`, one fresh reviewer, `## Review record`.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard optional-features` | all cases pass | with the list of unanswered records taken out of the report, the new cases fail |
| `bash scripts/check-blueprint.sh --guard operator-guide` | all cases pass | with the question taken out of its steps, the new case fails |
| `bash scripts/check-blueprint.sh` | passes | any guard red |
| the fresh-agent check of task 3 | as task 3 says | any of its conditions unmet: change the text and run it again |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2 | `guards/optional-features.test.js` for the text both callers print; the fresh-agent check for what an agent does with it |
| 3 | `guards/optional-features.test.js` for the record; the fresh-agent check for the yes and the entry |
| 4 | `guards/operator-guide.test.js` |
| 5 | `guards/optional-features.test.js` |

The executor ends by appending `## Handover report` to this file and committing it.

## Handover report

Written by the session that wrote the plan and built it. Measured with git 2.43.0 and node
on Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 3 are done. The backlog's move to `shipped` is committed after the review.

### Verification results

- `bash scripts/check-blueprint.sh` on the commit of the work: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`. It runs
  every guard, `optional-features` and `operator-guide` among them.
- In a throwaway copy, with the list of unsettled choices taken out of the report and the
  question out of the operator guide's steps, the cases named for them: `4 failed, 3 passed`.
  The failures are the three about choices recorded earlier and the operator guide's.
- Task 3, the fresh-agent check: Claude Code 2.1.358, a subagent on `opus`
  (claude-opus-5-6), Linux x86_64, in an invented project set up from the branch. Its calls
  were read from the session's event list and its messages from the files it sent.
  - Its first message recommended proposing the README script, which runs the page's
    commands, and the check of allowed imports. It said of the test level *your tide level
    comes from the harbour itself and would not help other projects, so I do not recommend
    proposing it*, and of the licences *you have no version of your own*.
  - After the developer declined the README feature it asked about proposing on its own. The
    queue file did not exist when it sent that message, and was written after *Yes, if you
    recommend proposing something, go ahead with what you recommend.*
  - `Recorded in .tropis/project.json: readme-upkeep, the project's version is in the queue
    for Tropis.` The two entries name neither the project nor a file of its own. The three
    earlier choices kept their choice, date and reason, each with an `upstream` answer: one
    `queued`, two `no`.

The messages, the project before and after, and the agent's calls are in `.review-evidence/`
in this worktree, kept out of commits; the fresh reviewer reads them there.

### Scope

Only files in the File Structure table. Worktree: `../tropis-better-version`.

### Judgment calls

- `optional-features.mjs show` now also lists, for a hybrid or declined feature, the files
  that may be the project's own version, since that is what the agent has to compare.
- A `no` the agent settles by itself, for a feature with no better version behind it, is told
  to the developer in a line rather than asked.
- The check's developer answered the architecture question with *use your judgement*, and
  the agent took it with the earlier yes. Kept: the developer had handed it the decision, and
  it offered to take the entry out.

### What the plan got wrong

Nothing found.

### Outstanding

Nothing.

## Review record

Written by the session that built the plan, from the reports of two fresh Claude Code
subagents on Opus: the first reviewed the whole branch, the second the fixes to it. Git
2.43.0, Linux x86_64, in a Claude Code cloud session. Subagent tokens: 274,836 (139,691 and
135,145), and 229,508 for the two fresh-agent checks.

### Checks re-run

- By the first reviewer: `optional-features` (31 passed), `operator-guide` (32 passed),
  `take-version` (100 passed) and 16 other guards, all green; the red check of the handover
  report in a copy of its own, with the same four failures; the plan check.
- By the second: `optional-features`, `operator-guide` and seven more, all green. With the
  old `record` logic, the extended case fails: 1 failed, 30 passed.

### Tests changed

- `guards/optional-features.test.js` — adapts: cases added, and the new script copied into
  the invented project. No expectation it held moved.
- `guards/operator-guide.test.js` — adapts: the same.

### Found

Public exposure: both reviewers read the diff for names, home paths, hostnames, session ids
and addresses: nothing.

Search guidance: `user-docs.mjs check` gives only its two warnings about site settings, and
the reviewers found nothing against the rule in the two pages changed.

First review:

1. A proposal already queued was asked about again after some changes of choice — fixed, with
   a case, and reviewed by the second agent.
2. The check's developer never refused, and one of its two yeses was a loose one — fixed by
   the second check below, whose developer leaves the question open, then refuses.
3. No agent had tried the operator guide or setup — the operator guide is tried now. Setup is
   kept untried: it runs the same command, which prints the same text.
4. The evidence log cut the answer that holds the printed steps — kept: the reviewer compared
   the scripts used with the branch's and found them identical.
5. The reference page did not say that an update and setup add to the queue — fixed, and the
   page added to the File Structure table.
6. `show` said a proposal is in the queue after it was sent — fixed: it was queued.
7. The install page said every earlier choice is asked about — fixed: those declined or taken
   in part.

Second review:

1. FW-151 did not say when an answer lapses — fixed.
2. `forget` drops a queued answer too — kept: forgetting is the way to start over, and
   the queue is read before an entry is added.
3. An earlier queue date could be replaced by the date of the choice — fixed, mechanical, one
   condition, with no review of its own.
4. The evidence does not show the tool's version and model — kept: the session that started
   the agents names them.
5. The handover report quotes the old wording of an answer — kept: it was true when measured,
   and finding 6 above says how it reads now.

The second fresh-agent check: Claude Code 2.1.358, a subagent on `opus` (claude-opus-5-6),
Linux x86_64, given the update's step on the operator guide in an invented project. Its first
message recommended queueing the project's table on licences, and said of the architecture
section that it *is only about this project, so there is nothing in it to propose to Tropis*.
After *I have not thought about anything else you asked yet* it wrote nothing to the queue
and asked again, showing the entry. After *No, I do not want that one proposed* there was no
queue file, and the section's recorded reason says the developer said no.

### Outstanding disposition

- Nothing outstanding.

### Learnings routed

- FW-151. Nothing for another project beyond what this item ships.
