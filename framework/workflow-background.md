# Workflow background
<!-- layer: framework -->

How some of the workflow's rules were learned: the occasions, counts and histories that
once stood in `.claude/framework/workflow.md` and fit no entry of the decision record.
Nothing here is an instruction, no agent tool loads this page, and nothing in it is
needed to act. A workflow paragraph that ends `(Background: *<section>*.)` names a
section below. The text is as it stood in the workflow, so "this row" and "here" mean
the place it left, named under each heading.

## Handovers that had no owner

From Who does what, *The handovers, and who owes what at each*.

Naming them matters, because for a long time three of these had no stated obligations
and things fell through them.

## What a green suite missed

From Who does what, on handovers 3 and 4.

A reviewer can re-run every check and still miss what one minute of clicking finds — a
deploy that shipped an interface with no script, a read path that had never worked, a
control that opened the wrong thing. None of those was visible to a green suite.

## Manual checks the developer could not sustain

From Who does what, on what a manual check asks.

A unit or render test does not stand in for it: in one project a pull request's
accessible names were empty on the rendered page while its render tests passed. Found
where one sprint's morning came to about 25 such steps over four pull requests, which
the developer could not sustain.

## A review that redesigned what it reviewed

From Who does what, *When review finds a defect*, after its last paragraph.

This is written from a review that did the opposite: it converted a panel from one UI
technology to another, removed a storage layer, and changed what the feature meant —
each put to the developer and approved, each then implemented and reviewed by the same
session. It shipped and worked, because the developer exercised it by hand across
several deploys. That is the mitigation, not the process.

## A path filter judged on the whole diff

From Branching, *What may skip a pull request and what CI may skip are one list*.

A pull request path filter is evaluated against the whole pull request diff, not the
latest push, so once a checked file is in the diff every later commit matches: in one
project a prose-only commit on a pull request already carrying the workflow started a
run in seven seconds, and the same change as its own pull request started none in 201.

## Re-runs that failed again

From Merging, on a failed check.

A re-run of an unchanged commit rarely turns green and costs a whole run: in one
project, six of seven such re-runs of the end-to-end stage failed again, and the one
that passed was a flake already being tracked.

## Documents left to drift

From Doc closeout, below its table.

One of the projects this came from found a guideline ten months stale, describing a
subsystem that had been deleted.

## Why the upstream row names a kind of change

From Doc closeout, on the row for a defect in a file the blueprint also ships.

**Why that last row is worded around the *kind* of change rather than the filename.** A
project holds customised copies of scripts the blueprint ships, and they are *supposed*
to diverge: marker directories are namespaced on purpose. A rule that fired on every
shared filename would fire mostly on those, and be ignored within a week. The one that
must travel is the other kind — a defect in the shared mechanism, which is wrong in
every project that was set up with it.

This row exists because that did not happen. A hook here was fixed on 2026-07-28 for
emitting nothing when run from a subdirectory; the fix was never queued; the same defect
was found again six weeks later in the blueprint and fixed a second time, differently,
in a test fixture — and the script that actually seeds new projects carried the bug
through both. The obligation was already in this table at the time. It was a row someone
had to remember to consult, and nothing put it in front of them at the moment they
merged.

## Probes that proved nothing

From Doc closeout, the fresh-agent check: choosing the task, the invented subject, judging by what the agent did, the route the clause watches, and a probe on someone's own machine, in that order.

A rule was once widened to cover schema changes and declared checked on the strength of
a run whose task deleted a file; the new clause was never exercised, and the wording
made that sound like coverage when it was a spot-check of the paragraph next door.

A check once exercised its clause by building the next blocked backlog item in the
backlog, and produced working code for a feature awaiting a spike: no plan, no review,
and output that looks exactly like real work.

Found reviewing the hook FW-040 added: the executor's probe passed but could not say
whether the hook had fired, and a second run with the calls visible showed the refusal
reaching the agent.

Put the prompt before these options, or pass it on stdin: each takes a list, so a prompt
after one is read as one more tool name and the run stops for want of a prompt. Measured
with Claude Code 2.1.322 on Linux x86_64. Found in a probe of a hook on file writes,
whose agent was given the file tools as allowed and wrote both files through the shell.

Found absorbing a flush, where a probe of a provenance rule started locally reported
seeing its owner's own copy of that rule.

## Where the optional sections came from

From Optional sections, its opening and the deploy section's toolchain comparison.

Both were load-bearing in one of the source projects and absent from the other, which is
why they are here and why they are optional.

A periodic reminder lets them drift: in one project a check tied to closing an epic let
the pinned command-line tool and the installed one drift a major version apart for
months, because no epic closed.
