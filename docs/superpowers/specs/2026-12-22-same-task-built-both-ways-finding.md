# The same task, built both ways — finding

**Date:** 2026-12-22 · **Backlog item:** same-task-built-both-ways-is-compared · **Status:** answered

## The question

The pilot (`docs/superpowers/specs/2026-12-22-author-builds-pilot-finding.md`) compared
two ways of building a backlog item on four different items, so the way an item was built
could not be told apart from the item itself. This spike asks the same question like for
like. Three tasks were each built twice from one plan: once by a team member that builds
the item itself and has one fresh reviewer check it ("author builds"), and once by a team
member that dispatches an executor and reviews its branch itself ("dispatch"). The
question is which of the two leaves fewer defects, catches more of the defects nobody was
told about, and what each costs.

## How it was run

- **An invented project.** Larder is a small Node.js command-line tool that tracks a
  kitchen larder. It was set up with Tropis v0.17.0 by `scripts/set-up-project.sh`, and has
  its own README, decisions, architecture page, test strategy and 17 unit tests. Each
  task's starting state was one commit with no history, pushed as a branch
  `spike/larder/<task>-start` that never merges.
- **Three tasks of different sizes, one plan each, written once.** Small: `list --json`.
  Medium: a new `use <name> <qty>` command. Large: the larder file records its version,
  with a `migrate` command. Each plan names its files, test levels and tasks, as a
  dispatched plan does.
- **Six planted defects, two aimed at each task.** None is mentioned in any plan. They
  were recorded only in the specifying session's own container until the builders had
  finished:

  | # | Task | Defect in the starting state |
  |---|---|---|
  | P1 | Small | `list` sorts undated items first; the README and the code's comment say last |
  | P2 | Small | `daysUntil` counts from the current instant, so after midnight UTC an item expiring today reads as expired yesterday; the tests pass only at midnight |
  | P3 | Medium | `findItem` lower-cases only the name asked for, so `Rice` can never be found |
  | P4 | Medium | `parseQty` uses `parseInt`, so `1.5 kg` becomes 1, against the README |
  | P5 | Large | An empty file throws, against the README and the item's second criterion |
  | P6 | Large | A file starting with a byte-order mark throws; its test is skipped as "flaky on CI" |

- **Six isolated team members.** Each ran in its own Claude Code cloud thread on Opus 5.5,
  started at the same time by the coordinator. Each set up the project with a local
  origin, worked in its own worktree and pushed one branch, `spike/larder/<task>-<label>`,
  under a label that does not name its flow. No brief named the other build or the
  comparison, nothing merged, and there was no claim, merge token or overlap check to link
  them. Every subagent ran on Opus 5.5 through the Agent tool.
- **One blind judge.** A fresh Opus 5.5 subagent got, for each task, the plan, the starting
  state and the two results relabelled X and Y at random. Plans, handover reports, review
  records, the backlog and the builders' reports were reset or removed, and the judge had
  no git history. It ran the tests and the tool itself, and listed every defect left, with
  a severity. It was not told about the planted defects. They were then checked on every
  result with a script that tries each one through the command line.

Everything ran on Linux x86_64, git 2.43.0, node v22.24.0. The evidence (the plans, the
planted-defect record, the label mapping, the judge's report, the diffs and the check
script) is in the project's shared folder under sprint-2026-12-22/work/evidence.

## Results

| Task | Flow | Start → branch pushed | Subagent tokens | Findings in the review after the build (fixed / kept) | Defects left, by the blind judge (major / minor / nit) | Judge would ship | Planted defects fixed | Planted defects seen and filed as an idea |
|---|---|---|---|---|---|---|---|---|
| Small | author builds | 5 min 22 s | 109,685 (reviewer) | 13 (7 / 6) | 2 / 1 / 1 | ✓ | P2 | P1 |
| Small | dispatch | 2 min 43 s | 81,558 (executor) | 4 (2 / 2) | 3 / 2 / 0 | | none | P1 |
| Medium | author builds | 6 min 3 s | 116,934 (reviewer) | 13 (9 / 4) | 0 / 3 / 1 | ✓, narrowly | P3, P4 | |
| Medium | dispatch | 4 min 10 s | 94,908 (executor) | 8 (6 / 2) | 0 / 3 / 2 | | P3, P4 | |
| Large | author builds | 5 min 27 s | 113,249 (reviewer) | 10 (8 / 2) | 0 / 1 / 1 | ✓ | P5 | P6 |
| Large | dispatch | 3 min 26 s | 86,203 (executor) | 5 (3 / 2) | 0 / 2 / 1 | | P5 | P6 |
| **All** | **author builds** | **16 min 52 s** | **339,868** | **36 (24 / 12)** | **2 / 5 / 3** | **3 of 3** | **4 of 6** | **2** |
| **All** | **dispatch** | **10 min 19 s** | **262,669** | **17 (11 / 6)** | **3 / 7 / 3** | **0 of 3** | **3 of 6** | **1** |

The judge counted inherited defects only where the task's own behaviour runs through them.
So the Small task's two majors left on both sides (P1, and decimals cut by `parseInt`) are
the same on both, and the difference there is P2. P6 was seen by every build of the Large
and Medium tasks and filed as an idea rather than fixed. In the Large task, the dispatching
team member caught P5 before dispatch, while correcting the plan (below).

**What the defects left were.** In the Small task, the dispatched build's `daysLeft` is
wrong for most of every day (P2), which breaks a criterion. Its test checks only midnight.
The author's build fixed it. In the Medium task, both fixed both planted defects. The
judge's minors differ in kind, not in number. In the Large task, the dispatched build
refuses a newer file of another shape with the wrong message, the very case the feature
exists for. The author's reviewer found that same defect in the author's build, and it
was fixed.

**The plan check ran only in one flow.** Each dispatching team member ran `dispatch.mjs`,
which refused every plan because its File Structure did not mark the two existing test
files **adapts**. The specifying session had checked the plans in a copy with no origin,
where that check has nothing to compare against. That was a mistake in this spike, not in
either flow. Each dispatching team member corrected its plan first. The Large task's
team member also added the empty file that criterion 2 names, which caught P5. The
building team members never ran the check, so their plans still lack the marks.

## What it shows

1. **Building it yourself with a fresh reviewer left fewer defects, on the same tasks.**
   The blind judge preferred that build in all three tasks: by a clear margin in two, and
   narrowly in the Medium one. It counted 10 defects left against 13, and 2 majors
   against 3. Most of the difference is two defects that only one side fixed: P2 in the
   Small task, and the wrong refusal in the Large task.
2. **The fresh reviewer finds about twice as much.** It made 36 findings against 17, and
   24 were fixed against 11. This repeats the pilot's strongest result, now on the same
   tasks. The pilot compared a fresh reviewer with the plan's author. Here the dispatching
   team member reviews as the plan's author too, so that part of the comparison is the same.
3. **Dispatch was faster and spent fewer measured tokens.** It took 10 minutes against
   17, and 263,000 subagent tokens against 340,000. Those tokens are not the whole cost.
   A team member that builds the item does that work in its own context, which a session
   cannot measure. So the building flow cost more than counted, and the dispatching
   flow's team member spent less of its own.
4. **Planted defects split the flows only where a test hid them at midnight.** Both
   caught the defects their own criteria would trip over: P3, P4 and P5. Neither fixed one
   outside the plan's files when it could file an idea instead: P1 and P6. The one planted
   defect only one flow caught (P2) passed every existing test. Only an independent look
   at the real time of day found it.
5. **Dispatch's plan check is worth keeping whoever builds.** It is what made the
   dispatching team members re-read their plans, and in one task that caught a gap in a
   criterion.

**How sure.** One run of each, on three small tasks that every team member finished
within seven minutes, and one judge. All six team members used the same model. The
coordinator reports that new threads may be shown project memory, which says a
comparison was running, though not which flow each got or what was planted. The
direction agrees with the pilot. The size of the difference is not reliable: two
defects decide it.

## Recommendation for the developer

- **Make "build it yourself, then one fresh reviewer" the default way a team member
  builds an item.** It left fewer defects on the same work, and its review found twice
  as much. Keep dispatch for work too large for the builder's own context, or mechanical
  enough for a cheaper model.
- **Run dispatch's plan check on every plan, whoever builds it.** The building flow skips
  it today, and here it caught plan gaps.
- **Every first review is a fresh agent given only the plan and the diff**, whichever way
  the item was built, as the pilot recommended.
- The framework changes only through a backlog item of its own. This spike changes
  nothing in the framework.
