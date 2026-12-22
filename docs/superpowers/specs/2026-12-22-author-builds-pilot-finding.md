# Does one session building, checked by a fresh reviewer, ship as well as dispatch — finding

**Date:** 2026-12-22 · **Backlog item:** author-builds-fresh-reviewer-checks-pilot · **Status:** answered

## The question

The workflow has the session that shapes and plans an item dispatch a separate executor
to build it, then review the executor's branch itself. The exception is a change whose
result can be stated only by producing it, which its author builds and sends to a fresh
reviewer. Anthropic now says that handing the same task to another agent does not
improve it, while a fresh reviewer does. The question was whether an item built by its
author and checked by a fresh reviewer ships as well as a dispatched one, and at what
cost, measured on one sprint's own items.

## How it was run

Sprint 2026-12-21, "Testing you can see", had four items that build something. On
2026-12-21 at 19:50 UTC, before any of them was built, they were split into two halves
of similar size:

- **Pilot (author builds):** the testing-page bundle (6 points) and
  item-ships-only-with-every-criterion-covered (3 points). The session that planned the
  item kept its plan passing dispatch's checks, built the item itself in its worktree,
  and wrote the plan's `## Handover report` as an executor would. It then pushed and
  started one fresh reviewer subagent on Opus, which was given only the plan and
  `git diff origin/main...HEAD`. That reviewer's report was the first review.
- **Dispatch (as today):** checks-by-hand-are-repeated-when-their-screen-changes
  (3 points) and the tropis-coverage bundle (5 points).

The shorter-workflow comparison was in neither half, because it measures something
rather than building it. Every review record carries the same four lines: `Pilot:`,
`First review at:`, `Findings at first review:` and `Subagent tokens:`. All of it ran in
Claude Code cloud sessions on Linux x86_64 (git 2.43.0, node v22.23.5). The team
members ran on Opus 5.5, except the coverage bundle on Sonnet. Every reviewer and the
one executor ran on Opus 5.5.

**The split did not hold.** The coverage bundle's session took the workflow's
"built, not dispatched" exception on its own, before it was told otherwise. The plan
says the approach had to be measured on the guards before it could be written down.
That left three author-built items and one dispatched item.

## Results

Claim is when the move to `building` landed on `main`. Merge is the pull request's
merge time. Times are UTC.

| Item | Points | Flow | Claim → merge | Findings at first review | Fixed / kept | Rework commits after first review | Failed runs or merges | Subagent tokens |
|---|---|---|---|---|---|---|---|---|
| testing-page bundle, PR 649 | 6 | author, fresh reviewer | 19:55 → 21:25, 90 min, look check included | 7, fresh reviewer | 5 / 2 | 1 | none | 140,069 (reviewer) |
| item-ships-only-with-every-criterion-covered, PR 652 | 3 | author, fresh reviewer | 21:50 → 22:40, 50 min, look check included | 9, fresh reviewer | 5 / 4 | not recoverable: squashed to one commit before the push | none | 207,400 (reviewer 127,805; `/feature` fresh-agent check 79,595) |
| tropis-coverage bundle, PR 648 | 5 | author, fresh reviewer (exception taken, not assigned) | 20:09 → 20:41, 32 min, no screen | 6, fresh reviewer | 5 / 1 nit | 1 | none | 116,217 (reviewer) |
| checks-by-hand-are-repeated-when-their-screen-changes, PR 654 | 3 | dispatched executor, author review | 22:47 → 00:04, 77 min, look check included | 3, the author reviewing the executor | 2 / 1 | 1 | none | 361,861 (executor 273,619; fresh-agent check of `/release` and `/manual-check` 88,242) |

For each pull request: one pipeline run passed, the run that merged it was skipped as
already passed, and the push run on `main` passed. No `main-status.mjs` stop, no failed
merge and no red `main`. One defect got past review all the same. PR 654's last commit,
which moved the item to shipped and added the review record after the scope check, also
committed a symlink, `.tropis/node_modules`, that pointed into the session's own
checkout. That commit was the reviewing session's, so it says nothing about who built
the item. It does show that the scope check has to run on the commit that is actually
pushed.

**What the first reviews found that was real.** In the author-built half, the fresh
reviewers found these defects, among others: a decision that named paths in backticks,
which turned `framework-integrity` red on a clean project; a coverage file whose
patterns could never refuse a new script; a `git diff` that detected renames where the
pipeline's own test does not; a missing by-hand line in the release notes; documents
saying a check reads uncommitted work; and missing test cases. Of 22 findings, 15 were
fixed and 7 were kept with a stated reason. In the dispatched item, the author's review
of the executor's branch found 3 things, two of them small: an out-of-date table row and
a comment's line wrap.

**Earlier dispatched items, for scale.** These numbers are not part of the measurement.
In sprint 2026-12-20b, five dispatched items took 18, 56, 78, 45 and 59 minutes from
claim to merge. The reviews of three of them each found about four defects, and in two
of those the reviewing session ran the whole self-check, which the executor had not.
On 2026-12-20, two Opus executors stopped at the usage limit partway through a plan. The
reviewing session then finished the work without a handover.

## What it shows

1. **Shipping quality did not differ.** All four items merged with a green pull request
   on the first run and left `main` green, with one rework commit at most. Four items
   cannot show a difference in failed merges, and none appeared.
2. **The fresh reviewer is what found the defects, not who built the item.** The three
   fresh reviews found 6, 7 and 9 things each. The one review by the session that wrote
   the plan, of an executor's branch, found 3. This does not compare one builder with
   the other. It compares a reviewer with no context against a reviewer who wrote the
   plan, and the reviewer with no context found two to three times as much.
3. **Dispatch cost the most measured tokens.** The executor alone used 273,619 tokens.
   A fresh reviewer used 116,000 to 140,000. The author's own building is not in these
   figures, because it runs in the session's context, and a session cannot read its own
   total. So the pilot's real cost is higher than what was counted. Still, it saves a
   second agent reading the plan and the repository from nothing, and it removes the
   executor's usage-limit failures that the earlier sprint hit.
4. **Time did not separate the flows.** Every item merged within 32 to 90 minutes of its
   claim. Items with a screen also waited for the developer's look check, which accounts
   for more of that spread than how the item was built.
5. **Sessions prefer to build items themselves.** Before the split reached it, one
   session of the dispatch half used an exception meant for "only by producing it"
   changes. In this sprint, three of the four build items were built by their author.
   Dispatching is no longer how sessions work by default, so the rule describes
   something other than what happens.
6. **Dispatch's plan checks and the handover heading held for every builder.** All three
   author-built plans passed `dispatch.mjs`, carry a `## Handover report` and passed the
   review-record checks. The trouble of 2026-11-04, a reviewer that could not reach the
   author's evidence, did not recur: each reviewer had the plan and the committed diff,
   and that was enough.

**How sure.** The numbers are thin: three items against one, and one item that moved
halves of its own accord. They answer "is author-building worse?" with "not in anything
measured here". They do not show that it is better. Finding 2 is the strongest result,
because it repeats on all three fresh reviews.

## Recommendation for the developer

- **Make author-builds-with-a-fresh-reviewer the default way a sprint item is built.**
  Keep dispatch for a plan too large to build in the author's own context, or for
  mechanical work worth running on a cheaper model. The framework would change through a
  backlog item of its own, so nothing changes here until the developer decides.
- **Whichever way an item is built, its first review is a fresh agent given only the
  plan and the diff.** The session that wrote the plan reviews after that, as today.
  This is the one finding these numbers support well, and it applies to dispatched items
  too.
- **Keep what held:** dispatch's plan checks, the `## Handover report` heading and
  `Subagent tokens:` in the review record, so a later sprint can measure the change.
- If the developer wants more evidence first, the next sprint can repeat the split with
  the dispatch half named in each item's brief. This time the split reached the threads
  only by message, and one of them had already chosen.
