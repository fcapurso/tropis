---
description: Show what is in flight, ready, and blocked
when_to_use: When the developer asks where the work stands, such as "what's next", "what's in flight" or "is main green".
---

<!-- project-owned: begin report-command — the command that prints this project's backlog report. -->
Run `npm --prefix .tropis run next` and report its output.
<!-- project-owned: end -->

Its first line says whether the main branch's last finished pipeline run passed or
failed, or that it could not tell and why. Report that line first, as it stands. A red
main branch comes before anything in the backlog: say so before suggesting any backlog
item, and that repairing it, through a pull request, is the next piece of work.

Its second line says who holds the merge token and for how long, or that it is free,
and who is waiting for it, first in line first
(`.claude/framework/workflow.md`, *The merge token*). Report it as it stands. A token
it marks stale is broken only on the developer's word, with the command the line names.

Its fourth line lists the plan branches on `origin`, read through git alone, so it
answers on any host. A plan branch whose backlog item is not `building` is the finding
below.

A line starting `Release:` follows only while a release is under way: the notes on the
main branch name a version `/release` drafted, newer than the last `vX.Y.Z` tag. Report it
as it stands, and say that `/release` picks that release up where it stopped.

Then — because the backlog cannot know these — also check:

```bash
git status
git worktree list
```

Report anything in flight in the repository — a plan branch, a worktree,
uncommitted work — that the backlog does not show.
A mismatch between the two is itself the finding: either a backlog item was left at
`building` after a merge, or real work is running without the status transition
`.claude/rules/catalogs.md` requires.
