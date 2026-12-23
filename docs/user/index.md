---
description: >-
  What Tropis does and who it is for: a framework in your project's own repository that lets AI agents do most of the work without the project losing its shape.
---
# Overview

Tropis is a framework you install inside a project's own repository so that AI agents
can do most of its work without the project losing its shape. It brings a workflow every
change follows, rules that reach an agent when it touches the part of the code they are
about, and checks that fail when a record has drifted from what is true. These pages
describe the version of Tropis named in the picker at the top.

## Who it is for

Tropis fits a developer whose project is mostly written by agents, working in sessions
that come and go, where the costly mistakes are the ones nobody notices: a convention
that was not in front of the agent when it mattered, a document describing code that was
deleted, a rule applied in a project whose assumptions it does not fit. If you want a
record of why each change was made and a main branch that only takes checked work,
it is meant for you.

It suits you less if a person writes most of the code and reviews it in the usual way, or
if the project has no repository of its own. Tropis does not read your code, so the
language and platform make no difference to it.

## How it works

Everything Tropis needs is committed to your repository. The rules, commands and hook
settings your agent tool reads sit in `.claude/`;
Tropis's own scripts and checks sit in `.tropis/`; your backlog, specs, plans and
verification log sit beside your code. Cloning the repository gives the next session
everything the last one had.

A change starts as an item in the backlog. A session shapes it, giving it acceptance
criteria, and writes a plan that someone with only the repository could carry out. The
same session builds the plan on a branch in a worktree of its own. A fresh agent that has
seen none of the work reviews it, and the session answers each finding, runs the checks
and merges it through a pull request. If the change has a screen, you look at it before it merges. Whatever the
change taught is written where the next agent will meet it: a rule for its area, a
decision record, or the backlog.

Rules are delivered by area. Each rule names the files it applies to, and the agent tool
loads it when the agent first touches one of them, so an agent working on tests reads
the testing rules and not the release rules. The full development workflow, and the
record of why it works as it does, are in the framework's
[workflow](https://github.com/fcapurso/tropis/blob/main/framework/workflow.md) and
[decision record](https://github.com/fcapurso/tropis/blob/main/framework/DECISIONS.md).

## Where it stands

- It works in Claude Code, on your own machine or in a cloud session.
- It is before version 1.0. A release that asks you to do something by hand raises the
  middle number of the version, and its notes list what to do before anything else.
- It was drawn from two real projects, which share a language, a platform and a
  developer. What that evidence does not cover is set out in the
  [portability notes](https://github.com/fcapurso/tropis/blob/main/docs/history/PORTABILITY-NOTES.md).
- It does not yet run without `node`.

## What to read

| If you want to | Read |
|---|---|
| know what it needs, install it, or take a newer release | [Install and update](install.md) |
| set Tropis up in a project and reach a first result | [Getting started](getting-started.md) |
| work in a project day to day | [The developer's guide](guides/developer.md) |
| look after a project's host, pipeline and releases | [The maintainer's guide](guides/maintainer.md) |
| send what your project learnt back to Tropis | [The contributor's guide](guides/contributor.md) |
| look up a command, a script or where a file lives | [Reference](reference.md) |
| understand a line a session stopped on | [Troubleshooting](troubleshooting.md) |
| know what Tropis reads, writes and sends | [Data and security](data-and-security.md) |
| see what each release changed | [Release notes](release-notes.md) |
