---
description: >-
  Run a Tropis project day to day: note ideas, agree a sprint, answer the agent sessions and check by hand what only a person can.
---
# The developer's guide

Once Tropis is set up, your part is small: you decide what is worth doing and you judge
what only a person can. Agent sessions do the rest, each taking one backlog item from
shaping to merged.

## Your part, in order of how often you do it

1. **Agree a sprint.** `/sprint` proposes one from the top of the ranking, about 20
   effort points. Add, drop, reorder or resize items, then say start. The whole team
   starts at once, one session per item or per bundle of small items. Ask `/sprint` again
   at any time to see where each one stands: sessions waiting on you come first, then any
   that has not moved for an hour.
2. **Answer when a session asks.** A session stops only for a decision that is yours,
   for a check only a person can do, or for work you did not agree. A decision comes
   with the options and a recommendation; your answer decides only what was asked.
3. **Check by hand what has a screen.** A session sets the check out with
   `/manual-check`: numbered steps, written as a file of `docs/verification/` as
   `pending` before you start. You look, take a screenshot of each step, and say pass or what you
   saw instead. You are asked only what a person alone can judge, how a screen looks and
   reads; anything a test can do is the session's job.
4. **Capture ideas as they come.** `/idea` adds one to the backlog as it stands, without
   shaping it. Banding and ranking happen later, with `/refresh-board`.
5. **Release and update.** `/release` drafts the notes and takes you through the
   release's steps, and `/update` takes a newer Tropis. Both are described in the
   [maintainer's guide](maintainer.md).

## One item without a sprint

The same path works for a single item, in a session you start yourself. Name the item
and ask the session to deliver it; it follows the workflow's *Delivering a backlog item*
from shaping to merge, stopping for the same three reasons. A sprint is the same thing
run for several items at once.

## Knowing what is going on

- `/next` is a report: what is being built, what is ready and blocked, in two streams,
  product work and framework work, with the next step for each. Its first line says
  whether the main branch's last pipeline run passed, and its second who holds the
  merge token.
- The backlog board is the backlog as a page to open in a browser, rebuilt by every
  commit; `npm --prefix .tropis run board` builds it and prints its path. Each item
  opens to its acceptance criteria and which test levels cover each, so a gap in
  testing shows before it ships.
- A merged item is one commit on the main branch whose message says what is now true,
  with the plan it came from.

## What sessions do without you

You will see these in the history, but you never run them: `/feature` moves an item
through its statuses, and `/capture-learning` records what a change taught. The session
that plans an item builds it, and a fresh agent that has seen none of the work reviews
it before it merges; only work too large for one session, or mechanical enough for a
smaller model, is handed to another with `/dispatch`. Sessions also wait for each other
on their own: for an item they depend on, for a plan that touches the same files, and
for the merge token that lets one pull request merge at a time.

If a session ends on a line beginning `STOPPED` or `PARKED`, the
[troubleshooting](../troubleshooting.md) page says what it means and what to do.

## Where the details are

Every command and script named here, with its options, is described in your project's
`.tropis/README.md`, under *What to type*. The full workflow the sessions follow is in
`.claude/framework/workflow.md` in your project.
