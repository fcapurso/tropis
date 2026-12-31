# Tropis

Tropis governs a codebase that AI agents do most of the work in. It gives the project a
development workflow, rules that reach an agent at the moment they apply, a routine for
recording what each change taught, and documents that cannot quietly go stale. You set it
up inside your project's own repository, and every session after that starts from it.

## What is Tropis?

Tropis is the word for the ship's keel, in Ancient Greek (τρόπις). A shipwright lays it
first, before a single plank, and everything else is built along it. Once the ship is
afloat you never see it again, but it is what keeps the hull true, and what holds the
boat on its course when the wind pushes it sideways.

Tropis does that job in a project where agents write most of the code. You set it up
first, and from then on every change follows the same line. An idea becomes a backlog
entry. One session plans it and builds it. A fresh reviewer, who has seen none of the
work, checks the result before it merges, and what the change taught is written where the
next agent will meet it. The agents change from one session to the next, and so do the tools they run
in; the keel stays. What you keep is a project that holds its shape: rules in front of
the agent when they apply, documents that cannot quietly go stale, and a record of why
things are the way they are.

## What it does for you

- **Sprints that deliver themselves.** You agree a sprint, and a team of agent sessions
  takes each backlog item from idea to merged change: planned and built by
  one session, reviewed by a fresh agent and merged, stopping only when it needs you.
- **You always know what to do next.** Ask in your own words, such as "what's next" or
  "show me the board", and the agent starts the right command: `/next`, and a backlog
  board, a page built on demand to open in a browser, show what is in flight, ready and
  blocked, ranked by value over effort.
- **Rules and lessons reach the agent when they apply.** A rule arrives when the agent
  touches its area, and what a change taught is written where the next agent will meet
  it.
- **Records that cannot quietly go stale.** Your project's own checks fail on a backlog,
  plan, rule or architecture page that has drifted from what is true, or on new code no
  test watches, and in a public project the agent reads what it commits for private
  material.
- **A main branch that takes only checked changes, cheaply.** One pipeline for every
  project, which runs only what a change needs and reports what it costs, a host that
  refuses a merge whose checks have not passed, a search for passwords and keys in commits
  and test evidence, dependencies held to the licences you allow, and agents that see each
  merge through to a green main branch.
- **Releases you can take safely.** `/update` runs your project's own checks against a
  release before you take it, and its notes say briefly what changed and in full what
  you must do. Each of your own releases can publish your product's user documentation
  for that version, in the languages you write it in and set up to be found by search.

## Getting started

1. Clone this repository anywhere outside your project and check out its newest `v…`
   tag. [RELEASES.md](RELEASES.md) says what each release changed.
2. In your project, run **`/bootstrap`**. It installs Tropis, holds a short conversation
   that writes the project brief and first backlog, drafts the project's instruction
   file and first rules for you to confirm, and checks that everything passes.
3. Run `/sprint` to agree your first sprint.

If your tool cannot run `/bootstrap`, follow [bootstrap.md](bootstrap.md) by hand. What
your machine needs, and the same path in full, are in the [documentation](docs/user/index.md).

## Where to go next

- **Documentation:** [fcapurso.github.io/tropis](https://fcapurso.github.io/tropis/),
  for each version, from getting started to troubleshooting; its source is
  [docs/user](docs/user/index.md).
- [`framework/workflow.md`](framework/workflow.md), the development workflow, and
  [`framework/DECISIONS.md`](framework/DECISIONS.md), why it works the way it does.
- [RELEASES.md](RELEASES.md): what each release changed.
- **Contributing:** [`CONTRIBUTING.md`](CONTRIBUTING.md).
- **Licence:** MIT, in [`LICENSE`](LICENSE).
