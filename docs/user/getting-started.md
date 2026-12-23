---
description: >-
  Set Tropis up in an empty folder and have a team of agent sessions deliver the first backlog item, in about an hour.
---
# Getting started

This page takes you from an empty folder to a first backlog item delivered by a team of
agent sessions. Allow about an hour, most of it spent answering questions about your
project. Check first that your machine has what [Install and update](install.md#what-it-needs)
lists.

## 1. Get Tropis

Clone the Tropis repository somewhere outside your project, and check out the newest
release tag, a tag of the form `vX.Y.Z`. A tag such as `v0.14.0-rc.1` is not a release,
and git sorts it above the release it precedes, so the command keeps only `vX.Y.Z`:

```bash
git clone https://github.com/fcapurso/tropis.git
cd tropis
git checkout "$(git tag --list 'v*' --sort=-v:refname | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | head -n 1)"
```

The clone is only where Tropis is installed from. Your project never refers to it by
path, and you can delete it once the project is set up.

## 2. Set your project up

Open your agent tool at the root of your project's repository and run `/bootstrap`. Where your tool does not yet have the command, point it at the clone's
`bootstrap.md` and ask it to follow that file. The session then:

1. checks the tools Tropis needs are on your machine;
2. asks for the project's display name and where Tropis comes from;
3. installs Tropis into the project: `.claude/`, `.tropis/`, an `AGENTS.md` entry
   file and an empty backlog;
4. runs `/scope`, a conversation about what the project is for and who uses it, which
   writes the project brief and the first backlog items;
5. asks how Tropis should keep your README, sets up the pipeline, and drafts your test
   strategy page, which says what is tested where, and your architecture page, which
   shows how the project is built and lists what exists from the code, for you to
   confirm;
6. drafts the project's own instructions and first rules for you to confirm;
7. installs Tropis's checks, runs them and commits everything it wrote.

It ends with a report of what it set up and what it left empty on purpose.

If the repository is on GitHub, the maintainer's guide says how to
[turn on the gate](guides/maintainer.md#gate-the-main-branch) that makes the host refuse
unchecked merges. Do it before the first sprint: a session treats the main branch as
gated unless the project records why it is not.

## 3. Prepare a working copy

Every clone of the project, and every worktree a session creates, needs Tropis's own
packages before its checks can run:

```bash
npm --prefix .tropis ci
```

## 4. See what is ready

Run `/next`. It reports what is being built, what is ready to build and what is blocked,
and ranks the ready items by value over effort. The same picture is on the backlog
board, a page to open in a browser: `npm --prefix .tropis run board` builds it and prints
its path, and every commit rebuilds it. If `/scope` gave you more ideas
than items, add each with `/idea`; you do not have to shape them yet.

## 5. Run a first sprint

Run `/sprint`. It proposes about 20 effort points from the top of the ranking. Take
fewer for a first sprint, one or two small items, so you see the whole path once. Say
start when the list is right.

Each team member is an agent session that takes one item from shaping to merged. You
will hear from one only when it needs you, for one of three reasons:

- **a decision only you can make**, put to you with a recommendation;
- **a check only a person can do**, such as looking at a screen, set out as numbered
  steps that `/manual-check` records as a file in `docs/verification/`;
- **work outside what you agreed**, which it will not start without you.

Ask `/sprint` where things stand at any time. When an item merges, its pull request is
squashed into one commit on the main branch that says what is now true, and the backlog
item moves to `shipped`.

## Next

- [The developer's guide](guides/developer.md) for everyday work.
- [The maintainer's guide](guides/maintainer.md) to fill in the pipeline and prepare
  releases.
- Your project's own `.tropis/README.md`, the operator guide, for every command and
  setting as your installed version has them.
