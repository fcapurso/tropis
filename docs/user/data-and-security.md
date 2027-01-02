---
description: >-
  What Tropis stores, where it stores it and what leaves your machine. It has no server, no account and no telemetry.
---
# Data and security

Tropis has no server, no account and no telemetry. Everything it keeps is a file in your
repository, and everything it does runs on your machine, in your agent tool's session, or
in your own CI.

## What it keeps, and where

All of it is committed to your repository, readable and reviewable like your code: the
backlog, plans, specs, decision records, the verification log, the upstream queue, the
rules and Tropis's own scripts. A pull request shows every change to any of it. When
your repository is exported, as `git archive` does, the framework and its planning
material are left out of the copy: `.claude/`, `.tropis/`, the entry files,
the backlog, plans, the board and the verification log.

A few things live on `origin` as branches rather than files on `main`. The merge token,
`tropis/merge-token`, holds who has it, since when and who waits. The agreed sprint,
`tropis/sprint`, holds its backlog items, their order and the reasons team members gave
for parking or stopping. The paperwork queue, `tropis/paperwork`, holds commits of
backlog, plan and record changes waiting to land, which become ordinary commits on
`main`.

## What it sends, and to whom

| To | When | What |
|---|---|---|
| your code host | when a session pushes, merges, or asks about pull requests and pipeline runs | what git sends, and on GitHub what the `gh` command sends, as you, with the access each was given |
| the npm registry | when `npm --prefix .tropis ci` installs Tropis's packages, or a build installs the documentation site's | package downloads |
| the source of Tropis you set up from | when `/update` fetches a newer release | a clone of that repository |
| Tropis's repository, as pull requests | only when you flush the upstream queue and approve each entry | the entry as shown to you, with your project's own details taken out |

Your agent tool itself sends your code and conversation to its model provider; that is
between you and the tool, and Tropis adds nothing to it.

## Public repositories

If your repository is public, or will be, say so in `.tropis/project.json` with
`"public": true`. The agent is then told at each commit and push to read what is going
out for private material, such as people's names, customers, another project's details,
home folders and machine names, and to ask you before going on if it finds any. Each
review record opens with what it found, and `/release` lists anything private in the
release before drafting its notes.

Two settings behave differently in a public repository. Jobs never run on runners of
your own there, whatever `TROPIS_RUNS_ON` says, because they would run code from any
fork's pull request on your machine. And a pull request from a first-time contributor's
fork should wait for your approval before its workflows run, which is a setting of the
repository on GitHub.

One check is for private repositories only: the one that compares a pull request with your
saved secrets, described below. GitHub blocks the event that starts it in a public repository.
Setup and updates leave it out of a project that says it is public, unless you edited its
workflow. If yours goes public later, run `node .tropis/scripts/saved-secrets.mjs remove`, and
take the status `saved secrets` out of the checks your main branch requires, if you required it.
If it becomes private later, the operator guide says how to get the check back, under *The
pipeline*.

## Secrets and permissions in CI

Each of your pipeline's scripts receives only the secrets `pipeline/secrets.txt` lists for
it, as environment variables. `pipeline/install.sh` runs in a step of its own first, so a
package's install script sees only what the list names for `install`; a stage that installs
packages itself shows them that stage's secrets, and the run warns. You can mark a secret
as production's, and the checks then fail if the list would give it to a pull request's
build. A project without that file gives every script every secret, and each run warns
until you add it. Someone who can change `pipeline/` or the list can change what a script
receives, so treat a change there as you would a change to the workflow itself. The
workflow that calls the pipeline asks for no more than it needs: to read runs and contents,
and to label pull requests where the project gives each one an environment.
`node .tropis/scripts/pipeline.mjs permissions` says what your workflow withholds.

The workflows Tropis ships name each action they use, such as GitHub's own for checking out
your code, by an exact commit. A version tag can be moved to other code; a commit cannot. So
these actions change only when you take a release of Tropis, and we look for newer versions
of them before each one. Your own workflows are left as you wrote them.

A secret saved in your repository on GitHub can be read by a workflow on any of its branches.
To keep the secrets of your deploys from all but the main branch, save them in a GitHub
environment limited to that branch, and name it for the job that deploys the main branch, the
one that deploys to staging, or both. A pull request's build never runs in either. Without a
name nothing changes. A private repository needs a paid GitHub plan for this. The operator
guide, under *The pipeline*, has the steps in the order in which no deploy loses its secret.

On GitHub, the pipeline searches the commits of each pull request, and of each push to your
main branch, for keys and tokens with a recognisable form, such as a GitHub token or a
private key, and holds the merge on one. It says where the key is and never prints it. It
does not find an ordinary password, and it does not search older commits: a key already in
your history still has to be replaced. The search runs in your own CI and sends nothing
anywhere.

A second check, in private repositories, compares what each pull request adds with the values
of the secrets you saved on GitHub, and reports it as the status `saved secrets`. It holds the
merge once you make that status required. Because this check is given every secret, it runs from
your main branch, where a pull request cannot change it, always on a new machine of GitHub's, and
it installs nothing. It names the file and the secret, never the value. For a pull request
from a fork it compares nothing and says so, since the answer would tell an outsider which
guess was right. A password that is not one of your saved
secrets is not found. It costs about one billed minute for each push to a pull request. How to
require it, and how to do without it, is in the operator guide under *The pipeline*.

What a stage leaves for a person to look at, its test evidence and its coverage report, is
searched before it is uploaded: for the value of each secret the stage received, for cookies,
sign-in headers and tokens, and for what a test typed into a password or code field. When
the search finds one, or cannot finish, nothing from that stage is uploaded and the stage
fails, naming the file and never the value. Browser traces and other recordings are left
out unless you choose to keep them.

A picture cannot be searched, so a new project keeps only those a helper in your tests took
with your secrets covered, and leaves out videos and PDFs you made no exception for. You
bring the helper; the guide says what it must do. In a project set up before this was the
default, you turn it on; until then the run keeps every picture and warns, so check that your
tests show no password in one. The details are in your project's operator guide,
`.tropis/README.md`, under *The pipeline*.

A session with Tropis's hooks looks earlier, before each commit it makes. It compares
what the commit adds with the values in your own `.env` files that git ignores, and
refuses it when it finds one of them or a recognisable key. It asks you first when the
commit gives a text to something whose name ends in password, secret or token. Short
values and plain words are not compared. It reads those files on your computer only, and
neither prints a value nor sends it anywhere. A commit you make outside such a session
is not read.

What your pipeline's scripts print is cleaned on its way to the job log, the run's
annotations and its summary page. The value of each secret the script's step received (six
characters or more, and not marked as no password), cookies, sign-in headers, tokens, and
what a test typed into a password or code field are replaced with `[removed]`, line by
line. It cannot remove a password that nothing marks as one, and it does not clean what
other steps of your workflows print.

Tests you run in a workflow of your own, outside the pipeline, get the same cleaned log and the
same search when the workflow runs them through Tropis's command `run-own` and names its
secrets and the folders it uploads there. Without the command they get neither. The operator
guide shows a whole job.

An upload in a workflow of your own is looked at by a person once. Tropis's checks fail on a
step that uploads files until `allowedUploads` in `.tropis/project.json` approves it with a
reason, and ask again when the step names other files. The uploads you had when the check
arrived are recorded for you to look at. The check holds the merge: a workflow that the pull
request itself starts has already run. It knows common upload actions and commands, not what a
script or somebody else's action does inside, nor a path set outside the step.

The main branch's ruleset refuses force pushes, deletion and any merge whose checks have
not passed, and lets nobody bypass it. The release tag ruleset stops a pushed tag being
moved by anyone but a repository administrator, so a version names the code that was
released.

## What a test run leaves behind

On a runner of your own, each job of the pipeline ends by deleting what it left in the
project's folder, such as evidence, test results and saved sign-ins, also when it failed.
List what your scripts write elsewhere on that machine in `pipeline/clean.txt`, and that is
deleted too. A job that is killed, or whose machine goes off, does not reach that step, and
the next job cleans the project's folder instead. GitHub keeps uploaded evidence for 7
days, and coverage reports for as long as your repository's own setting says.

Setup and updates add the evidence folders, `test-results/`, `.auth/` and `.env` files to
your `.gitignore`, so that nobody commits them by mistake. `.env.example` stays allowed,
and so does any other `.env` file a line of your own allows, such as `!.env.sample`. A file
you had already committed stays committed.

## Your dependencies

Tropis's own packages are installed into `.tropis/` and never become your product's
dependencies. Your product's dependencies can be held to a list of licences you allow,
and their notices written for you, as the
[maintainer's guide](guides/maintainer.md#hold-dependencies-to-the-licences-you-allow)
says.
