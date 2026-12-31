---
description: >-
  Set up and look after a Tropis project: the main branch's gate, the pipeline, releases, published documentation, updates and what they cost.
---
# The maintainer's guide

The maintainer looks after what every session relies on: the host that refuses
unchecked merges, the pipeline that checks each change, releases, updates, and what all
of it costs. Each section below says what to decide and do; the exact files, variables
and commands are in your project's `.tropis/README.md`, under the section named.

## Gate the main branch

On GitHub, apply the ruleset Tropis ships so the main branch takes changes only through
a pull request whose pipeline check has passed, on a branch up to date with it. Then, in
the repository's settings, allow auto-merge, have merged branches deleted, and set the
default squash message to the pull request's title and description. Sessions merge by
setting their pull request to merge itself, so without auto-merge nothing lands.

Where a gate is not possible, for example a private repository on GitHub's free plan,
record why in `.tropis/project.json` as `"ungated"`, and write in your project's
`AGENTS.md` that nothing refuses a push or a red merge. Until one or the other is done,
every pipeline run fails its host check on purpose.

A project that tags releases also applies the release tag ruleset, so that a pushed tag
can be moved by nobody but a repository administrator.

Details: *The pipeline*, the paragraphs on the host's rulesets.

## Fill the pipeline

Tropis ships one pipeline with six stages: framework checks, sanity checks, unit and
seam tests, integration tests, end-to-end tests, and deploy. You fill a stage by writing
its script under `pipeline/`; a stage with no script passes. Put the install of your
product's dependencies in `pipeline/install.sh`, once, rather than in each stage.

The pipeline runs only what a change needs. A pull request that touches only prose and
framework files skips the four filled stages, and one already green skips them again on
the merge. The one exception is a project that runs only some of its end-to-end tests on a
pull request (below): the main branch then runs the others, on any later push too, until
they pass.
A draft pull request starts nothing until it is marked ready.

Choices you can make later, each in *The pipeline*:

- an environment of its own for each open pull request, created and removed by scripts
  you write under `pipeline/branch/`;
- running only the end-to-end tests a change can reach on a pull request, from a list you
  keep in `pipeline/end-to-end-reach.txt`, and the others on the main branch after the
  merge;
- a deploy to staging before each release, under `pipeline/staging/`;
- a GitHub environment for the deploy of the main branch and the one to staging, so that
  [no other branch reaches their secrets](../data-and-security.md#secrets-and-permissions-in-ci);
- keeping what your end-to-end or integration stage wrote as evidence for a person to
  look at, once the pipeline has [searched it for secrets](../data-and-security.md#secrets-and-permissions-in-ci);
- running the jobs on machines of your own, through the repository variable
  `TROPIS_RUNS_ON`, so that a private repository's jobs stop counting against GitHub's
  billed minutes;
- owning a copy of the pipeline instead of the one Tropis replaces on each update.

## Know what CI costs

`node .tropis/scripts/ci-minutes.mjs <from> <to>` says what the pipeline billed per
merged pull request between two dates, by workflow and by job, and with `--compare` sets
two periods side by side. Every automatic trigger of your own workflows is recorded, with
what it costs, in `.github/workflow-triggers.yaml`, and the checks fail on one that is
not. Details: *What to type*. In the same way, each step of your own workflows that uploads
files is approved once, with a reason, as
[Secrets and permissions in CI](../data-and-security.md#secrets-and-permissions-in-ci) explains.

## Release your product

`/release` drafts the release notes from what shipped, for the people who use your
product, puts the new version and its notes on the main branch, and carries you through two
steps, printing the command that starts each:

1. **Deploy to staging**, where the project has a staging environment. Staging is put
   back on the version production runs, then upgraded to the new version, the same
   upgrade production will receive. What it gets is a release candidate, tagged such as
   `v1.5.0-rc.1`, and staging can show that name. You check it by hand, and `/release`
   records the result. If something is wrong, the fix gets the next candidate,
   `v1.5.0-rc.2`.
2. **Promote to production**, through a pipeline of your own, which tags the very commit
   you checked `v1.5.0`, deploys it and publishes the notes. It refuses a version whose last
   candidate has no passed check, and it never commits to the main branch.

If your pull requests run only some of the end-to-end tests, a release also waits for the
rest: `/release` and both steps refuse a version while a test your main branch still has to
pass has failed or not finished, and name it.

A version waiting on staging shows in `/next` until you release it. One you drop keeps its
number for the next attempt.

Where your test strategy page says the product keeps data between versions, `/release`
also saves a sample of what the new version stores, and the checks fail for a released
version that left none. A test of yours reads every sample, so a customer who skipped
versions can still upgrade. Details: *Your test strategy*, the paragraph on data kept
between versions.

No agent starts either step; you do. While a release runs, `/release` holds the merge
token in your name so that no session merges meanwhile. Details: *The pipeline*, the
paragraphs on releases, and `.claude/framework/workflow.md`, *Optional — release*.

## Publish your product's user documentation

Your product's own documentation lives in `docs/user/`, one Markdown page per section, and
each release can build it into a site with a version picker and publish it to the host you
choose. Tropis names no host: you write `pipeline/docs/publish.sh`. Any part of it can be
turned off in `.tropis/project.json`. You can also set a description and a preview picture
there, so a link to the documentation previews with them, and add a `docs/user/theme.css`
of your own styles. To publish it in another language too, put the translated pages in a
folder named for the language, such as `docs/user/nl-NL/`: a pull request that leaves a
page out of one language fails its checks, and `/release` tells you which translations are
older than their page before it drafts anything. So that people find it by
search, set the site's address there too and give search engines the address of the sitemap
each release prints; `node .tropis/scripts/user-docs.mjs check` names pages that lack a
description, and pictures and links that say too little. Details: *The product's user
documentation*.

Say once how that text should read, in `.claude/rule-additions/user-docs.md`, and run
`npm --prefix .tropis run rules`: every agent that writes a page is then given it.

## Hold dependencies to the licences you allow

List the licences your product may ship in `allowed-licences.yaml` at the root, and the
checks fail on a production dependency outside the list or declaring none. Which
licences to allow is your decision; an agent never adds one. Details: *Your dependencies'
licences*.

## Keep Tropis current

Take each new release with `/update`, as [Install and update](../install.md#update)
describes. Now and then:

- `/refresh-readme` brings the README up to date as a whole page, at the level of
  involvement you chose at setup: it writes, it suggests, or you write it yourself.
- Agents run on the Claude Code model alias that fits their work: `opus` by default,
  `sonnet` for a well-scoped item, `haiku` for a simple one. Aliases move to newer
  models over time, so there is nothing to keep up to date. No agent runs on `fable` unless
  you name it for an item.
- `/refresh-board` bands and ranks the ideas that arrived since the last time.
- `/flush-upstream` sends what your project learnt to Tropis, as the
  [contributor's guide](contributor.md) describes. `/next` says when the queue is due.
