---
description: >-
  Look up Tropis's commands, scripts, files and folders, and who changes each of them.
---
# Reference

Tables to look things up in. Every setting, and every command's options, is described in
your project's own `.tropis/README.md`, the operator guide, which matches the version
your project has installed.

## Commands

Commands are typed in your agent tool, as `/name`.

| Command | Who runs it | What it does |
|---|---|---|
| `/bootstrap` | you, once | sets Tropis up in a project: installs it, shapes the project, drafts the entry file and first rules, checks it all |
| `/scope` | `/bootstrap`, or you | shapes a new project through conversation and writes its brief and first backlog |
| `/sprint` | you | plans a sprint with you, starts its team, and says where each member stands |
| `/idea` | you | adds an idea to the backlog without shaping it |
| `/next` | you | reports what is in flight, ready and blocked, and the state of the main branch |
| `/manual-check` | a session, for you | drafts a check only a person can do, logs it, waits for you and records the result |
| `/release` | you | drafts the release notes and walks you through staging and production, printing each trigger |
| `/update` | you | takes a newer Tropis release on a branch of its own, or leaves the project as it was |
| `/refresh-board` | you, now and then | rebuilds the backlog board and bands what is new |
| `/refresh-readme` | you or `/release` | brings the README up to date as a whole page, at the level you chose |
| `/flush-upstream` | you, when `/next` says | sends the queued lessons and capabilities to Tropis, with your approval for each |
| `/feature` | a session | moves a backlog item to its next status |
| `/dispatch` | a session | prints the short prompt that hands a plan to another agent to build, for the few plans the session that wrote them does not build itself |
| `/capture-learning` | a session | records a lesson, constraint or decision where the next agent will meet it |

## Scripts

Run from the project's root.

| Command | What it does |
|---|---|
| `npm --prefix .tropis ci` | installs Tropis's own packages; needed once in each clone and worktree |
| `npm --prefix .tropis test` | runs Tropis's checks on the project |
| `npm --prefix .tropis run next` | prints the `/next` report |
| `npm --prefix .tropis run board` | rebuilds the backlog board, a page to open in a browser, and prints its path; `-- --from main` builds it from origin's main branch and `-- --from queue` from the paperwork queue, from any checkout, and the page says which |
| `npm --prefix .tropis run testing` | builds the testing page, everything about testing apart from the board, and prints its path to open in a browser; `-- --offline` asks GitHub for no coverage report |
| `npm --prefix .tropis run rules` | regenerates the rules after a rule area or a rule addition changes |
| `npm --prefix .tropis run docs` | opens the product's user documentation as the next version, reloading as you edit |
| `npm --prefix .tropis run notices` | writes `THIRD-PARTY-NOTICES.md` for the product's dependencies |
| `node .tropis/scripts/main-status.mjs` | whether the main branch's last pipeline run passed; with `--pull-request <N>`, waits for a pull request to merge and the run after it |
| `node .tropis/scripts/criteria-covered.mjs check` | names each acceptance criterion of an item your branch's commits move to shipped that has no covers tag, no passed check by hand and no reason under `untested`, as the pipeline will when the pull request opens; it also names a tag it passed over in a hidden folder, and the setting that would count it |
| `node .tropis/scripts/backlog-item-named.mjs check --body-file <file>` | whether a pull request from your branch, with the description in that file, names its backlog item or says why it has none, as the pipeline will ask when it opens |
| `node .tropis/scripts/commit-secrets.mjs entries` | the entries for `allowedKeys` that let a commit through, one for each value in your changes that the commit hook takes for a secret; only for a value that may be public |
| `node .tropis/scripts/known-keys.mjs check` | whether your branch's commits add a recognisable key or token, as the pipeline will ask when the pull request opens; names the file, the line and the kind, never the value |
| `node .tropis/scripts/workflow-uploads.mjs list` | each step of your own workflows that uploads files, and whether you approved it |
| `node .tropis/scripts/merge-token.mjs` | who holds the merge token, and for how long |
| `node .tropis/scripts/sprint.mjs status` | where the agreed sprint stands |
| `node .tropis/scripts/paperwork.mjs` | how many paperwork steps wait to land, and whether they are due |
| `node .tropis/scripts/ci-minutes.mjs <from> <to>` | billed CI minutes per merged pull request between two dates |
| `node .tropis/scripts/pipeline.mjs run <stage>` | runs one pipeline stage on your machine |
| `bash .tropis/scripts/check-prerequisites.sh` | says which of the tools Tropis needs are present |

## Where things live in a project

| Path | What it holds | Who changes it |
|---|---|---|
| `AGENTS.md` (and `CLAUDE.md`, which points to it) | the project's own instructions to every agent | you and sessions |
| `.claude/` | rules, commands, hook settings, the framework documents | updates, and you for additions |
| `.claude/rule-additions/` | your own clauses added to a rule Tropis ships | you and sessions |
| `.tropis/` | Tropis's scripts, checks and templates | updates only |
| `.tropis/project.json` | the project's own settings | you; no update replaces it |
| `.tropis/README.md` | the operator guide | you; `/update` offers it the current guide's sections |
| `feature-catalog.yaml` | the backlog | sessions and `/idea` |
| `docs/backlog-board/` | the board and its bands | commits, `/refresh-board` |
| `docs/testing/` | the testing page and the coverage reports it downloaded; never committed | `npm --prefix .tropis run testing` |
| `docs/superpowers/` | specs and plans | sessions |
| `docs/verification/` | each check done by hand, and its result, one file each; an update moves an older project's verification log here | `/manual-check` |
| `docs/BLUEPRINT-UPSTREAM.md` | what waits to be sent to Tropis | `/capture-learning`, `/flush-upstream`; `/update` and `/bootstrap`, on your yes |
| `docs/user/` | your product's user documentation | you and sessions |
| `docs/user/theme.css` | your own styles for the user documentation, loaded after the shipped theme's | you |
| `docs/user/<language code>/` | the same pages in another language, such as `docs/user/nl-NL/`, with an optional `language.json` for the site's own words | you and sessions |
| `pipeline/` | your pipeline's stage scripts | you |
| `pipeline/prose.txt` | what counts as prose, and what may go straight to a main branch that is not gated | you |
| `pipeline/clean.txt` | the files outside the project's folder that a job on a runner of your own deletes when it ends | you |
| `pipeline/secrets.txt` | the secrets each of your pipeline's scripts receives | you; `/update` drafts the first one with you |
| `.github/workflows/` | the pipeline and its callers | updates, and you for your own |
| `.github/workflows/tropis-saved-secrets.yml` | the check that compares each pull request with your saved secrets; its status is `saved secrets`. A public repository does without it | updates only; `node .tropis/scripts/saved-secrets.mjs remove` takes it out |
| `.github/workflow-triggers.yaml` | what starts each workflow by itself, how often and at what cost | you; setup and updates add the entry of the check above |

## Settings

The project's settings, in `.tropis/project.json`, are each described in the operator
guide under *Setting up a working copy*: its display name, whether it is public, why it
is ungated, its time zone, extra test file patterns, which uploads of your own
workflows you approved, and which parts of the user documentation are turned off. Every other file you own to tailor Tropis, with what reads it and its
format, is listed in the operator guide's *The files you own*.
