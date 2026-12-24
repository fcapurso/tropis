---
description: >-
  What your machine and repository need before you set Tropis up, and how to take a newer release.
---
# Install and update

## What it needs

| What | Required? | Without it |
|---|---|---|
| `git` and `bash` | required | nothing runs |
| `python3` | required | the hooks that check commands before they run cannot work |
| `node` 20, 22, or 24 and later | required | the checks, the board and every script under `.tropis/` cannot run. Setup's check refuses 18 and 21, and the test runner the checks use refuses 21 and 23 |
| an agent tool that runs a hook before each command and reads an instruction file in the project | required | Claude Code is the one supported today |
| a repository on GitHub | optional | the repository can live on any git host: `/bootstrap` writes the merge commands for GitHub, GitLab or a host where you merge on the website. Elsewhere the pipeline does not run as CI by itself, and the host refuses an unchecked merge only if you set it to. You copy the pipeline's commands into your own host's CI |
| the `gh` command, signed in | optional | on GitHub, the merge steps and the main branch's pipeline status cannot reach it, and `/flush-upstream` cannot open its pull requests on any host. Git alone runs everything else, `/next`'s list of plans in flight included |

None of these become dependencies of your product. Why Tropis keeps to these four
tools is recorded in its decision record, FW-005.

`bash .tropis/scripts/check-prerequisites.sh`, run in a set-up project, says which are
present. `/bootstrap` runs the same check before it changes anything.

## Install

Tropis is installed into a project once, by `/bootstrap`, from a clone of Tropis checked
out at a release tag. [Getting started](getting-started.md) walks through it. Two things
to know before you start:

- The project must be the root of a git repository.
- Setup refuses to overwrite a file it would write, most often an existing `CLAUDE.md`.
  Move such a file aside, run `/bootstrap`, then merge its content into the new
  `AGENTS.md`.

Setup records which release the project holds and where it came from, so that `/update`
can later find the next one. When it cannot tell, the session asks you for both before
going on.

On GitHub, finish by turning on the gate, as the
[maintainer's guide](guides/maintainer.md#gate-the-main-branch) says.

## Update

Run `/update` in the project, with a clean working tree. It finds the newest release
(or the one you name, as in `/update v0.14.0`), and before changing anything it runs a
check that gives one of three verdicts:

- **safe**: nothing in the release breaks your project's checks;
- **safe with these steps**: it is safe once you do what the listed steps say, each
  marked required or optional;
- **not now**: something in the release turns one of your checks, or one of your
  pipeline's stages that need no running instance, from green to red. Checks that were
  already red are listed apart and do not count. Neither does a check that fails only
  because one of your documents names a file the release removes: that line is listed as a
  step, and the update proposes its correction.

It shows the verdict, the steps the release notes ask of you, and whether the release is
breaking, then asks whether to go on. On yes, it takes the release on a branch of its
own, `update/<version>`, in a worktree beside your project, finishes what the take left
for it, runs the checks again and commits. On the way it goes through each optional feature
you neither use nor have decided on, says what your project already has that does the same
job, and asks whether to take it, move your practice into it, keep some of both, decline it,
or propose your practice to Tropis. It records your answer and does not ask again. When you
keep your own version because it is better, the agent recommends proposing it to Tropis, if
other projects could use it, and does so only on your yes. It asks this once, also about
features you declined or took in part in an earlier update. You
then merge that branch as you would any other. Answering no, or any failure on the way,
leaves the project exactly as it was.

What to expect in the result:

- **A `.new` file** sits beside a file you had changed that the release also changed.
  Merge what you want from it into the file beside it, then delete it; the
  installed-files check stays red until you do.
- **Your own settings and additions are kept**: hook entries you added, your
  `.tropis/project.json`, your `pipeline/` scripts and your rule additions. A rule you
  had edited that the release no longer ships stays as a rule of your own.
- **You are told which documents name what is gone.** `/update` lists the lines of your
  entry files, README, operator guide and `docs/` that name a file, command or script option
  the release removed, and proposes a correction for each. The ones you accept are in the
  update's commit.
- **Your operator guide is brought up to date with you.** `.tropis/README.md` is yours, and no
  update rewrites it. `/update` tells you, section by section, what the current guide says and
  yours does not, and adds what you choose. What you wrote yourself is kept, and where it is
  better than Tropis's and useful to other projects, the agent asks whether to propose it. A
  section you leave out is not offered again until Tropis changes it.
- **A breaking release** asks for your yes only after its steps have been shown.

The commands `/update` runs, `check-version.mjs` and `take-version.mjs`, can also be run
by hand from a Tropis clone; your project's `.tropis/README.md`, under *Where the
framework lives*, says how.

Each release's notes are on the [release notes](release-notes.md) page. A release that
needs you to do something by hand says so in a section of its own, and raises the middle
number of the version.
