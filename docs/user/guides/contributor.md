---
description: >-
  Send a lesson, a fix or a script your project built back to Tropis, and see what stays private to your project.
---
# The contributor's guide

Every project that uses Tropis learns things that would help the others: a lesson an
agent kept tripping over, a defect in a script Tropis ships, a check or command your
project built that any project would want. This guide is about sending those back.

## What travels, and what stays

A contribution travels when it would be true in any project. A defect in a script Tropis
ships travels; your project's own settings, names and marker folders do not, because
they are meant to differ. When you are unsure, the session that records it asks, and
`/flush-upstream` asks again before anything leaves.

## How it travels

1. **It is queued as it happens.** When a session finishes a change, its closeout asks
   whether the change taught or built something portable. If so, `/capture-learning`
   adds an entry to your project's upstream queue, `docs/BLUEPRINT-UPSTREAM.md`. You can
   also ask for one yourself.
2. **You flush the queue in one sitting.** `/flush-upstream` puts each entry to you with
   everything it would send. For each, you send it, keep it for later or drop it. A
   lesson goes as the edit it proposes; a new capability goes as a backlog item for
   Tropis, already shaped. You see each one exactly as it will leave, with your project's
   own details taken out, and nothing goes without your yes.
3. **Each entry becomes a pull request to Tropis**, opened only after Tropis's own
   self-check passes on it.
4. **Tropis's maintainer decides each one**, a group of related ones at a time: taken,
   taken with a stated change, or declined with a reason. A taken one lands with you as
   its author, and your pull request is closed with a comment saying where it landed or
   why it was declined. A declined lesson stays applied in your own project.

`/next` reminds you when the queue is worth flushing: three entries waiting, or one
waiting for more than 14 days.

## What you need

The `gh` command, signed in to GitHub as you, and your project's `.tropis/README.md`
naming Tropis's repository, which `/bootstrap` fills in. `/flush-upstream` checks both
before it starts.

## Changing Tropis itself

To work on Tropis in its own repository rather than through a project, and for the
details of how contributions are taken in, read
[CONTRIBUTING.md](https://github.com/fcapurso/tropis/blob/main/CONTRIBUTING.md).
