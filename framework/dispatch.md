# Dispatching a plan
<!-- layer: framework -->

**Most plans are not dispatched.** The session that writes a plan builds it, and hands it
over only when the work is too large for its own context or mechanical enough for a
smaller model (`workflow.md`, *Who does what*). The plan check is made of every plan
either way: *Checking a plan* below.

A plan that is handed over goes with the **thin prompt `/dispatch` prints**, not a prompt
written by hand and stored with the plan. Never dispatch by saying "execute this plan"
and leaving the agent to infer the rest, and never by writing a reading list from memory.

A prompt written by hand is a second copy of what the plan says, and two copies drift:
the plan is corrected during review, the stored prompt is not, and the executor reads the
prompt first. The plan is self-contained, so the prompt points at it and carries only
what the plan cannot.

## Prompts are vendor-agnostic

**State the capability a plan needs, never the vendor.** Tool access and whether a human
must be available are legitimate requirements. "Use Claude" is not,
except in the one case below.

You will not always know which tool ends up running a prompt, and the mechanisms that
deliver context differ between them — how rules are loaded, entry-file names, and slash
commands are all tool-specific, and **they fail silently**. So the prompt tells the
executor to read the whole plan before starting, rather than relying on anything to
inject it.

**The one legitimate exception:** verifying tool-specific behaviour — does the hook fire,
does a fresh session in *this* tool orient correctly. That is a review activity and
belongs with the parent session. It is never a constraint on the executor.

## What the prompt carries

- **The dispatch header:** what the plan requires and its merge authority, then a Model
  line. Each field is read to the end of its paragraph, and a field that is there but
  reads empty stops the dispatch, naming its line. A plan's `Merges after` field is read
  and refused the same way; the prompt does not carry it, since the executor does not
  merge. A plan carries no model: the dispatching session chooses one by the workflow's
  sentence (`workflow.md`, *Who does what*) and passes it with `--model <name>`, by its
  name in `.claude/framework/included-models.md` or its command-line name. The Model
  line then names it, the tool to run it in and the subscription that includes it. A
  model no subscription recorded on this machine includes is refused, and nothing is
  printed to paste (FW-053). Without `--model` the line lists the included models, most
  capable first; where none can be named — no list, no subscription recorded, or none
  included — it says to start on the tool's default model, and why. A plan written
  while plans named a model tier still dispatches; the field is not read.
- **The plan and its checkouts:** which plan, and which checkouts it may edit.
- **Attaching the other checkouts:** when the plan isolates in more than one checkout, a
  step before isolating tells an executor whose session started with only this one — a
  cloud session does — to attach and clone each other checkout beside it under the
  directory name the table gives.
- **Isolation:** one command that creates every worktree the plan's Repositories table
  names, each in the checkout its row names. It refuses to cut a worktree of this
  checkout from a commit that does not hold the plan, and notes one that is not on the
  remote's main branch. The raw commands are listed beneath it, labelled as not to be
  run by hand — from one checkout they would all land in that one.
  Then what each worktree needs before its suite can run: the commands in that
  checkout's `.tropis/worktree-setup.txt`, in order, or `npm --prefix .tropis ci` where
  the checkout has no such file. The file is the project's — one command per line, `#`
  for a comment — and an update moves one from `.claude/`, where releases
  before this one kept it, and otherwise never touches it. It replaces the framework's install
  rather than adding to it, so list that install in it too when the checkout needs it.
- **Verification in every checkout,** when the plan edits more than one.
- **An instruction to read the whole plan first.**

Everything else — traps, prohibitions, what to report, how to merge — is on the plan,
under its headings, and is not repeated.

## Checking a plan

`node .tropis/scripts/dispatch.mjs --check <plan-path>` makes every check a dispatch would
and prints no prompt. Run it on every plan before its claim, whoever builds it. It exits 0
with `The plan passes`, or exits 1 naming every problem. Where `origin/main` cannot be
read it cannot tell an existing test from a new one, and the line says so: fetch it and
run the check again. The framework checks hold a plan to the same from its claim to its
handover report.

## Handing over in chat

From the project root, run `npm --prefix .tropis run dispatch -- <plan-path> --model <name>`
and paste what it prints into a **new** session.

**If it exits non-zero, the plan is not dispatchable.** It prints nothing to paste and
names each problem — a missing heading, a header field that reads empty, no checkout
anyone may edit, isolation that is not a sibling worktree, an existing test left
unmarked, or a rule source listed without its generated file. Fix the plan; do not write
a prompt by hand instead. The rules it
applies live in one module, `plan-binding.js`, which the plan-dispatchable guard reads
too, so a plan the guard accepts is a plan the command accepts. A model the developer's
subscriptions do not include exits non-zero too, its refusal naming those they do.

## Rules

- **A dispatched plan states which backlog items it completes** (`## Delivers`), or
  `None.`
- **Name the traps on the plan,** under its **Traps** heading. A deliberately-failing
  intermediate step, a guard that must be observed failing, a step needing the developer
  — say so, or the agent will "fix" it.
- **A verification step must test every claim the plan retains, not a sample.** One plan
  kept three rules and verified two of them; both untested claims turned out false. The
  agent ticked the box honestly, because the check as written passed. An incomplete
  verification is worse than none — it manufactures confidence.
- **Say what to report, not just that it failed or passed.** A parent-review handover is
  only useful if it carries the evidence the review needs.
- **Re-run the full merge criteria after rebasing**, never just the suite. A clean rebase
  can still invalidate a criterion — new files move coverage figures and can turn another
  plan's guard red.
- **Put the prohibitions under Global Constraints.** Anything the plan rules out —
  lowering a threshold, adding a dependency, touching files outside the repository —
  goes there, where the prompt's instruction to read the whole plan reaches it.
