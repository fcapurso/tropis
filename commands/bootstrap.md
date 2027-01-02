---
description: Set the framework up in a project's own repository, shape the project, draft entry files, verify
---

Set this framework up inside a project's **own repository**, then shape the
project. Run from a session that can see the blueprint checkout. `bootstrap.md`
in the blueprint is the long form of every stage.

## Stage 0 — Preflight

Confirm: `git`, `bash`, `python3`, and `node` are on the path
(`bash "$BP"/scripts/check-prerequisites.sh`). Confirm the project path is
the root of a git repository. If it already holds a path the setup writes —
most often its own `CLAUDE.md` — move it aside first and merge it back
into `AGENTS.md` afterwards; the setup refuses, changing nothing, and lists what it found.

## Stage 1 — Name the project

Ask for: the project path, a display name, and the blueprint URL (remote or local
path the operator names). Confirm before creating anything. Take the display name
exactly as given — capitals, spaces and symbols included. Setup stores it in
`.tropis/project.json`, and the framework takes the project's name from there
wherever it writes one.

## Stage 2 — Set the framework up

```bash
bash "$BP"/scripts/set-up-project.sh <project-root> "<display name>" [--version vX.Y.Z] [--source <blueprint URL>]
```

Pass `--source` with the blueprint URL Stage 1 asked for when it is a URL. Pass
`--version` only when the developer told you which release the copy is.

Refuse to continue if that exits non-zero. It writes `.claude/`, `.tropis/`, the
entry file and the backlog into the project, and appends to its
`.gitignore` and `.gitattributes`. It does not commit. With the display name it also
writes `.tropis/project.json`, a file of the project's own that an update never
replaces, names the package after the name, and puts the name at the head of
`.tropis/README.md`.

When setup prints `no version recorded` or `no source recorded` on stderr, it could not
tell which release this copy is or where it comes from, and `/update` cannot work
without both. Ask the developer which version this copy is, suggesting the one setup
names, and where Tropis comes from. Then run
`node .tropis/scripts/record-installed.mjs <version> <source>` from the project root
**before pruning or editing anything**, because it fingerprints the installed files as
they are. Do not invent either.

Then prune what the project does not need, delete the `_comment` key from
`.claude/settings.json`, and confirm the file parses.

## Stage 3 — Shape

From the project root, run `/scope`. Do not invent the brief from inference —
the conversation is the source.

## Stage 3a — Choose how Tropis keeps the README

Ask which level the project wants: Tropis writes the README from its skeleton
(`writes`), Tropis only reports what is behind (`suggests`), or Tropis stays out of it
(`manual`). Recommend `writes` when the project had no `README.md` before the setup, and
`suggests` when it had one. Then run `/refresh-readme <level>`.

Unless the level is `manual` or `docs/readme/skeleton.md` already exists, in which case
do not ask and leave it, ask whether the product is open or closed-source. The
README of an open product is read by people deciding whether to use it; that of a
closed-source one by those who build, run, release or assess it. On closed-source, copy
`.tropis/templates/readme-skeleton-closed.md` to `docs/readme/skeleton.md` (create
`docs/readme/` if needed) and commit that file only. On open-source, or with no clear
answer, copy nothing: the installed default, `.tropis/templates/readme-skeleton.md`, is
the open product's skeleton, and a copy would stop later releases improving it.

## Stage 3b — The pipeline

Ask where the repository is hosted, and whether it is or will be public. On yes, write
`.tropis/project.json` holding `{ "public": true }`, keeping any key already there (setup
may have written the name). From then on the agent is told at
every `git commit` and `git push` to read what is going out for private material, a
review record says the diff was read, and `/release` lists anything private in the window
before drafting. On yes, also run `node .tropis/scripts/saved-secrets.mjs remove` and commit
what it changes with the setup: GitHub blocks the event that starts the workflow
`tropis-saved-secrets.yml` in a public repository, so every run of it would fail, and its
status must not be required there. On no, write nothing: a project whose `.tropis/project.json` holds no `"public": true` is
not public.

**The merge commands.** From the host's answer, write the project's merge commands into
the `merge` block of `.claude/framework/workflow.md` (*Merge and clean up*); later
updates keep them. On GitHub, leave the block as shipped. On GitLab, replace its
`gh pr merge …` lines with
`glab mr merge <N> --squash --remove-source-branch --yes --squash-message "<subject>"$'\n\n'"<body>"`,
and the last line with the command that waits for the project's CI, or none. glab sets
the merge request to merge itself while a pipeline is running, so the block pulls `main`
only once `glab mr view <N>` shows it merged. On a host
with no command-line tool, such as Bitbucket, replace the code block with one sentence:
`Merge on the website: choose squash, paste the subject and body, and tick the option
that deletes the source branch.` keeping its first two lines and `git checkout main &&
git pull origin main` as a code block before it. Show the block and commit it with the
setup.

**GitHub.** Offer to write `.github/workflows/pipeline.yml` from
`.tropis/templates/pipeline-caller.yml`, to add to `.github/workflow-triggers.yaml` the
entries of `.tropis/templates/workflow-triggers.yaml` it lacks, leaving out any for a workflow the
project does not have, and to create `pipeline/` holding a
`prose.txt` from `.tropis/templates/prose.txt` and a `secrets.txt` from
`.tropis/templates/stage-secrets.txt`, then run
`node .tropis/scripts/stage-secrets.mjs write`: no script receives a secret until
`secrets.txt` names it for that script. Every other stage starts empty.
A stage is filled by `pipeline/<stage>.sh`, run with `bash` from the project
root. `pipeline/framework.sh` is the project's own checks of framework files,
and it runs after Tropis's checks in the framework stage. After setup Tropis
only reads and runs what is under `pipeline/`, apart from the first `secrets.txt` an
older project's update writes with the developer.

A project that gives each pull request an environment fills `pipeline/branch/`, and
also `pipeline/branch/list.sh`, copied from `.tropis/templates/branch-list.sh`, so the
sweep can remove an environment its pull request's close did not. Once the slot is
filled, `node .tropis/scripts/pipeline.mjs branch check` says what it still lacks: run
it and show its lines.

**The gate.** Ask whether the host should refuse a merge that has not passed the
pipeline. On GitHub, print, with `<owner>/<name>` taken from `origin`:
`gh api repos/<owner>/<name>/rulesets -X POST --input .tropis/templates/main-branch-ruleset.json`,
and say to turn on *Allow auto-merge* and *Automatically delete head branches* under
Settings → General → Pull Requests, and, under *Allow squash merging* there, to set the
default commit message to *Pull request title and description*. The developer runs it;
never run it yourself. If the project ships versioned releases, also print
`gh api repos/<owner>/<name>/rulesets -X POST --input .tropis/templates/release-tag-ruleset.json`,
which stops anyone but a repository admin moving a release tag; it blocks neither
creating nor deleting one, since the promote pipeline creates the tag and its rollback
deletes it. Once the project has released, the `host` step fails until it is applied.
A private repository on GitHub's free plan cannot have rulesets.
If the developer will not or cannot apply it, or the host is not GitHub, ask why, and
write their reason into `.tropis/project.json` as `"ungated": "<reason>"`, keeping any key already there. Until
one of the two is done, the `host` step at the end of the pipeline's plan job fails every run, by design.

**The runner of the project's own workflows.** On GitHub, when the repository is not
public, read the variable that moves the shipped workflows' jobs:
`gh api repos/<owner>/<name>/actions/variables/TROPIS_RUNS_ON --jq .value`. A 404
means it is unset: say nothing about it. When it is set, run
`node .tropis/scripts/workflow-runners.mjs`, show its lines, and say that the
variable moves only the workflows Tropis ships. For each job it lists that has no
reason yet, propose one choice: a job started only by hand (`workflow_dispatch`)
reads the variable, as the operator guide's pipeline section says; a scheduled or
otherwise unattended job, or one that deploys to production or does anything else
that cannot be undone, keeps its runner with the comment
`# Stays on GitHub's runners: <why>` above its `runs-on`. Apply each choice on yes,
so it is committed with the setup. While the variable is set, the framework checks
fail on a job left with neither.

**Any other host.** Show the output of `node .tropis/scripts/pipeline.mjs commands`
and say that those are the commands to put in that host's CI.

## Stage 3c — The test strategy page

When `docs/playbooks/test-strategy.md` already exists, ask nothing and leave it.
Otherwise copy `.tropis/templates/test-strategy.md` there (create `docs/playbooks/` if
needed) and draft it from the pipeline. For each level of its *Test levels* table, look
for the stage script that runs it, `pipeline/<stage>.sh`: where there is one, read it
and fill the row with what it runs, when, and where those tests live; where there is
none, ask whether the project will have that level, and fill the row from the answer
or write "Not used yet" in it with the reason. Keep the level names and the
*Principles* as shipped. Fill *Where tests and test data live* from the repository, and
add the project's own kinds of change to *Which levels a change needs*.

**Data kept between versions.** Ask whether the product keeps data between versions:
stored records, settings, saved files, a database's rows, anything an installation still
has after it upgrades. Say what you found in the repository, and let the developer answer.
Write the answer in the page's *Data kept between versions* section. On no, keep its first
line only, saying no and why. On yes, fill the four lines: what it keeps; the folder for
the samples; how a sample is made, from made-up data; and, where versions are already
released, make each one's sample from its tag in a scratch worktree, or name the version
with why it cannot be made. Then say that the project needs a unit test that reads every
sample in that folder with the current code: write it now where there are samples, or
file it in the backlog. The framework checks fail once a version is released with no
answer here, or with no sample.

Then show the page and ask the developer to confirm or correct each row of the levels
table and *What is deliberately not covered*, which only they can answer: do not
invent what is left out. Apply their answers, delete the template's comment and any
placeholder still standing, and commit the page with the setup. Plans name their test
levels from this page, so a row nobody confirmed misleads every plan after it.

## Stage 3d — Describe the user documentation

When `.tropis/project.json` turns the user documentation `off` with `all`
(`"userDocs": { "off": ["all"] }`), ask nothing and skip this. Otherwise ask three
things, each answered in a sentence or not at all:

- **The product's description,** in one sentence: what the product does. It becomes the
  meta description of every page of the user documentation and the text a link to it
  previews with.
- **A picture to show in link previews.** Save the file in docs/user/public/ and note
  its name, such as `preview.png`; an `http://` or `https://` address to a picture also
  works.
- **The address the documentation will be published at,** in full, such as
  `https://docs.example.com/` (for a GitHub Pages project site,
  `https://<owner>.github.io/<repository>/`). Its path must be the same as
  `userDocs.root` in the same file, `/` by default. It makes the picture's address
  absolute, which link previews need.

Write each answer given into `userDocs` in `.tropis/project.json` as `description`,
`image` and `address`, keeping every key already there, and commit the file with the
setup. Leave out what the developer cannot give yet, and say that the documentation
build warns, release after release, until it is set: they can add it to
`.tropis/project.json` later.

## Stage 3e — The architecture page

When `docs/architecture.md` already carries generated regions, ask nothing and leave
it. Otherwise copy `.tropis/templates/architecture.md` there (keeping any prose the
existing page has, moved into the template's sections) and
`.tropis/templates/architecture-generator.mjs` to `pipeline/architecture.mjs`. Fill the
generator for the project's stack: make `read()` return each region's rows from the
code (modules from its source folders, permissions and storage from its manifest or
schema, interfaces from its routes, screens or commands, outside APIs from the hosts it
calls), delete from the page and from `COLUMNS` together a region the project has no
use for, and list in `sources` every glob `read()` reads. Add those globs to the
`architecture` area in `.claude/rule-areas.json`, run `npm --prefix .tropis run rules`,
then `npm --prefix .tropis run architecture`, which writes every region.

Draft the prose from the repository, the brief and the pipeline: the layers and what
each may call, the main flows, who the product calls the platform as, the path from a
commit to a running site, and pointers to decisions already recorded. Draw the layers
diagram with the template's palette, one class per layer. Then show the page and ask the
developer to confirm or correct the prose, which only they can vouch for; apply their
answers, delete the template's comment and every placeholder still standing, and commit
the page, the generator and the area with the setup. `npm --prefix .tropis test` fails
on a stale region, a path or decision the prose names that does not exist, or a diagram
off the palette (`.claude/rules/architecture.md`).

## Stage 3f — The optional features

Run `npm --prefix .tropis ci`. Then run `node .tropis/scripts/workflow-uploads.mjs record`: it
writes the steps of the project's own workflows that upload files today into
`allowedUploads` in `.tropis/project.json`, since the framework checks fail on one that is not
there. When it lists any, show them, and ask the developer whether what each uploads may leave the
project. On yes, write their reason in its entry; on no, take the step and its entry out.
Never write a reason for them: an entry they have not answered keeps the one it has.

Then run `node .tropis/scripts/optional-features.mjs`. It prints
each optional feature of Tropis with no recorded choice, with what the project already has
that may do the same job, and says how to offer them. Record first the choices the stages
above settled: adopted for what was drafted, declined with the developer's reason for what
they refused. Then offer the rest as it says, and raise, as it says, whether a
better version of the project's own is worth proposing to Tropis, for the choices already
settled too. Commit `.tropis/project.json` with the setup, and the upstream queue where it
has a new entry, so the first update asks only about what was left open.

## Stage 4 — Fill the operator guide

In `.tropis/README.md`, replace `{{BLUEPRINT_URL}}` from the Stage 1 answers.
Setup has already written the display name at its head.

## Stage 5 — Draft the entry point

Fill `AGENTS.md` from the brief's identity, and title it with the name in
`.tropis/project.json`. Leave `CLAUDE.md` as it is: the single line `@AGENTS.md`,
which Claude Code follows to `AGENTS.md`. **Ask for gotchas; do not accept
silence.** For a greenfield project, leave an explicit “expected to grow” note
rather than inventing three fake gotchas.

## Stage 6 — Draft the first rules

Propose compact rule files for areas the brief implies. Every rule opens
with a `paths:` header naming the files it governs — `rule-areas` fails one
without. Confirm each with the developer before writing. A guessed rule is
worse than an absent one. A shipped rule's area is set in `.claude/rule-areas.json`;
change it there if this project keeps those files elsewhere. To add clauses to a
shipped rule, write `.claude/rule-additions/<name>.md` — plain text, no header,
named after the shipped rule. Never edit the shipped text in `.tropis/rules/`
or a generated file. Then `npm --prefix .tropis run rules`: the additions follow
the shipped text in the one generated rule, and win where they contradict.

## Stage 7 — Install and verify

```bash
npm --prefix .tropis ci
npm --prefix .tropis test
bash .tropis/scripts/check-prerequisites.sh
```

Commit everything, including `.tropis/package-lock.json`. Then confirm
`git archive HEAD | tar -t | grep -E '^(\.claude|\.tropis)/'`
prints nothing — an exported copy carries none of the framework.

Report what was set up, what the conversation produced, and what is
deliberately still empty.
