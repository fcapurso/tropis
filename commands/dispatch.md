---
description: Print the thin kick-off prompt for a plan
---

Hand a plan over only when it is too large for this session's own context or mechanical
enough for a smaller model. Otherwise build it here and have a fresh agent review it
(`workflow.md`, *Who does what*). To check a plan without handing it over, run
`node .tropis/scripts/dispatch.mjs --check <plan-path>`.

Choose the executor's model first, as a Claude Code model alias by its purpose
(`workflow.md`, *Who does what*): `opus` by default, `sonnet` for a well-scoped plan,
`haiku` for a simple one, and `fable` only when the developer names it for this item.
Then, from the project root, run
`npm --prefix .tropis run dispatch -- <plan-path> --model <name>` and paste what it
prints into a **new** session started on that model. Without `--model` the prompt names
`opus`.

The executor starts from `origin/main`. If the plan, or its claim, is still in the
paperwork queue (workflow.md, *Branching*), land the queue first, without asking, and
dispatch once it has landed.

If it exits non-zero, the plan is not dispatchable, and stderr names each problem — a
missing heading, a header field that reads empty, no checkout anyone may edit, or
isolation that is not a sibling worktree. Fix the plan. Do not write a prompt by hand instead.

The command does not start a session, and it does not choose a model: it passes on the
name you give, as you give it.
