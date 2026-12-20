# Included models
<!-- layer: framework -->

The models each subscription includes, most capable first. An agent Tropis starts runs
on one of these or on the tool's default model, never on a model that would cost extra
on the developer's plan (FW-053). `/dispatch` and `sprint.mjs` read this table and
refuse a model outside it; which model fits which work is the workflow's sentence
(`workflow.md`, *Who does what*).

| Model | Command-line name | Included on |
|---|---|---|
| Claude Fable 5.2 | Claude Code: claude-fable-5-2 | Claude Code: Max (up to 50% of the weekly limit), Ultra (up to 50% of the weekly limit), Team Premium (up to 50% of the weekly limit) |
| Claude Opus 5.5 | Claude Code: claude-opus-5-5 | Claude Code: Pro, Max, Ultra, Team Standard, Team Premium |
| Claude Sonnet 5.5 | Claude Code: claude-sonnet-5-5 | Claude Code: Pro, Max, Ultra, Team Standard, Team Premium |
| Claude Haiku 5.5 | Claude Code: claude-haiku-5-5 | Claude Code: Pro, Max, Ultra, Team Standard, Team Premium |

Read from Claude Code's model-configuration page and Anthropic's pricing page on
2026-12-17.

**The order is the ranking.** "The most capable included model" is the first row one of
the developer's subscriptions includes. Nothing else ranks the models: no benchmark, no
price, no usage figure.

**How a cell reads.** Each cell names a tool as `<tool>: <value>, <value>`, tools
separated by `;`. A note in brackets is ignored when a subscription is matched, so a
record saying `Claude Code: Max` matches `Max (up to 50% of the weekly limit)`.

**A tool whose pages could not be read has no models here.** An agent in that tool
starts on the tool's default model.

**Which subscriptions the developer holds is personal and never committed.** It is kept
in `tropis/subscriptions.txt` under the git directory every worktree shares, written by
`node .tropis/scripts/dispatch.mjs --subscriptions "<tool>: <subscription>"`. A session
in a fresh clone, such as a cloud session, has no such file and is told through the
environment variable `TROPIS_SUBSCRIPTIONS`, the same lines separated by `;`, set in that
environment's settings.

**The list changes with a release of Tropis**, when a vendor adds a model or moves one
between subscriptions. A project does not edit it: an update replaces it.
