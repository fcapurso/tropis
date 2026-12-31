---
description: Draft the release notes, guide deploy to staging and promote to production, and print each trigger. Does not run them.
when_to_use: When the developer asks to ship a new version, such as "release", "cut a release" or "ship a new version".
---

You are running `/release`. A release is two steps: **step 1, deploy to staging** — every
stage runs on one commit of the main branch that already carries the version and its
notes, staging is put back on production's version, the commit is tagged as a release
candidate, `v<version>-rc.<N>`, that candidate is deployed there, and the developer checks
it by hand — and **step 2, promote to production** — the project's promote pipeline tags
that same commit `v<version>` and deploys the tag to production. A project whose
`pipeline/staging/` is empty has only step 2. This command drafts the notes, carries the
developer through both steps, and picks up where the last run stopped. **You never run a
trigger, deploy, or tag** — the person releasing starts each step, after reading what you
drafted, and the workflow each trigger starts makes its tag.

**Where to start.** Run `git fetch origin --tags`, then read `## [Unreleased]` in the notes
file on `origin/main` and the version sections below it before anything else. A version is
released only when `git tag --list v<version>` prints it; a candidate tag such as
`v1.5.0-rc.2` never makes one.

- The newest version's section has no `v<version>` tag and ends with `Checked on staging
  before release; the tag v<version> holds the result.`: that release is under way. Go to
  *Resume at staging*.
- The same, ending with `Checked on staging: no — this project does not deploy to staging`:
  that release was never promoted. Where nothing has merged since its notes commit, go to
  *Step 2* with that commit as `<commit>`. Where anything has, such as the fix for a
  promotion that failed, list it and ask the developer: release the notes commit without
  it, by *Step 2*, or take it in, by *Back to staging for a newer commit*.
- `## [Unreleased]` ends with `Checked on staging: (after staging)` or `Checked on the
  release candidate: (after the candidate)`, or the newest version has no tag and its
  section ends with `Checked on staging: yes` or `Checked on the release candidate: yes`:
  an earlier version of this command started that release, and staging was given a commit
  that is not a candidate. Say so and start at Stage 1. What it drafted is the draft
  Stage 3 works from, without its last line.
- Otherwise start at Stage 1.

**The notes commit** of a version is the last one on `origin/main` that `/release` made for
it, whatever has edited the notes file since:
`git log -1 --format=%H --basic-regexp --grep='^chore(release): <version>' origin/main -- <notes file>`.
Where that prints nothing, it is the last commit that changed the version's section.

**A release dropped after a candidate keeps its version.** When the developer wants the
release under way drafted again rather than resumed, go *Back to staging for a newer
commit* and redraft there, by its step 3, whatever has merged: the notes are drafted again
under the same version, and the next candidate takes the next number.

**Delete this command if the project does not ship versioned releases.**

Each fill-in below holds one value this command reads, and the command calls it by
that name: *the notes file*, *the promote trigger*. A fill-in that holds only its
example comment is empty: where this command needs it, ask the developer, and suggest
filling it in here. The fill-ins further down add what this project does at that point;
an empty one adds nothing.

<!-- project-owned: begin run-from — where /release runs, and what else lives there. -->
- Run from: the root of this repository, where the backlog also lives.
<!-- project-owned: end -->
<!-- project-owned: begin notes-file — the notes file, with an `## [Unreleased]` section /release promotes. -->
- Notes file: `RELEASES.md` at the root. Here the notes reach main already promoted: at
  Stage 5, once the bump is confirmed, work out the version with
  `node .github/scripts/release.mjs version <bump> <last tag>`, then run
  `node .github/scripts/release.mjs promote RELEASES.md <version> <today, YYYY-MM-DD, UTC>`
  before committing. The release job only tags.
  Before the promote, once the version is worked out, try the candidate on this
  repository. Take the hold first (`node .tropis/scripts/merge-token.mjs take --hold`,
  unless Stage 1b already holds it), so nothing merges between the commit tried and the
  notes. Then start the try, which runs in CI because it pushes a tag and a cloud
  session's git connection refuses one:
  `gh workflow run try-candidate.yml --ref main -f version=<version> -f commit=<origin/main's full hash>`
  (where `gh workflow` is refused, `gh api -X POST repos/{owner}/{repo}/actions/workflows/try-candidate.yml/dispatches -f ref=main -f 'inputs[version]=<version>' -f 'inputs[commit]=<hash>'`).
  Starting it is the one trigger this command runs, an exception to "you never run a
  trigger" above: it tags the commit `v<version>-rc.<N>`, which marks what was tried
  and is never a release. Find its run: the one in
  `gh run list --workflow try-candidate.yml --event workflow_dispatch --limit 10 --json databaseId,url,displayTitle,createdAt`
  whose title is `Try v<version> on <hash>`, the newest if several. Wait for it, since it
  runs the self-check twice and takes 10 to 20 minutes: in the background with
  `gh run watch <id>`, or, where a session may not last, by reading
  `gh run view <id> --json status,conclusion` on a wake every 10 minutes. Then
  `gh run download <id> -n candidate-entry -D <a new temporary folder>`. In the
  checkout where Stage 5 makes the notes commit (its worktree, where the main branch is
  gated), before writing the notes there, run
  `node .github/scripts/try-candidate.mjs record <that folder>/candidate-entry.md`: it
  writes the run's entry as a file of its own in `docs/verification/`, or first in the
  old verification log where an update has not yet made that folder. On exit 0, add the line
  `Tried on this repository: v<version>-rc.<N>, passed` directly above the
  `Checked on staging` line, and commit the log entry with the notes: it is the one
  file besides the notes file that commit carries, and Stage 5's stop on any other file
  lets it through. On exit 1, show the entry's report, commit the log entry alone with
  the subject
  `docs(verification): candidate v<version>-rc.<N> failed on this repository`, land it
  as Stage 1b lands a README commit, give the hold back, and stop: the release waits for
  a fix, and the next try takes the next number. When the run has no artifact, or
  `record` exits otherwise, show the run's address and its failed step, give the hold
  back, and stop.
<!-- project-owned: end -->
<!-- project-owned: begin readers — who the notes are for, in their words. -->
- Readers: people who set up and run projects with the framework.
<!-- project-owned: end -->
<!-- project-owned: begin breaking — what forces a major version beyond a breaking commit. -->
- Breaking: as `RELEASES.md` defines it — a project taking the release must act by hand.
  Below 1.0 the release job raises the middle number only for `bump=major`, and `minor`
  raises the last one: so a breaking release is `bump=major` until 1.0.
<!-- project-owned: end -->
<!-- project-owned: begin version-files — each file that carries the version, and where in it. -->
- Version files: none. The version lives only in `RELEASES.md`'s headings and the tag.
<!-- project-owned: end -->
<!-- project-owned: begin first-release — the version a first release takes. -->
<!-- e.g. - First release: 1.0.0 -->
<!-- project-owned: end -->
<!-- project-owned: begin promote-trigger (was trigger, release-trigger) — the command that starts the project's promote pipeline, with <commit> and <version>. -->
- Trigger: `gh workflow run ci.yml --ref main -f version=<version> -f commit=<commit>`,
  once the notes are on main. `<commit>` is the full hash of the commit that carries the
  promoted notes: where the notes went through a pull request, its merge commit,
  `gh pr view <N> --json mergeCommit -q .mergeCommit.oid`; otherwise the notes commit
  Stage 5 pushed. Never `origin/main`'s head, which may already hold later work. The job
  tags that commit, refusing one not on main or whose notes do not name the version, and
  pushes only the tag; anything merged after it waits for the next release.
<!-- project-owned: end -->
<!-- project-owned: begin staging-trigger (was candidate-trigger) — where the project deploys to staging, the command that starts it, with <commit> and <version>. -->
<!-- e.g. - Staging trigger: gh workflow run staging.yml --ref main -f commit=<commit> -->
<!-- project-owned: end -->
<!-- project-owned: begin staging-workflow — the file name of the staging workflow. -->
<!-- e.g. - Staging workflow: staging.yml -->
<!-- project-owned: end -->
<!-- project-owned: begin runs-url (was where-the-run-is-watched) — the address where the pipeline's runs are watched. -->
- Where the run is watched: https://github.com/fcapurso/tropis/actions/workflows/ci.yml
<!-- project-owned: end -->

## The merge token

A release holds the merge token (workflow.md, *The merge token*) in the developer's
name: their running `/release` is their word for it. Take it with
`node .tropis/scripts/merge-token.mjs take --hold` right before the first pull request
this command opens, Stage 1b's or Stage 5's, or where the main branch is not gated,
before the first push to `main`. Keep it through *Step 1* and Stage 6, so that when the
check fails, the next candidate carries the fix and nothing else. Give it back with
`node .tropis/scripts/merge-token.mjs release --hold` once the last pull request has
reported — Stage 7's, or Stage 5's on an empty slot — before *Step 2* in any case, and
whenever this command stops on a failure or a refusal, so a fix can merge. On *Resume at
staging*, and on *Back to staging for a newer commit*, take it again first where it is not
held. Say each take and release in your report.

## Pull requests

Each pull request this command opens, and each question it asks GitHub about one, goes
through these commands. They answer on the developer's computer and in a Claude Code
cloud session alike: there, `gh pr` commands are refused, since they use GitHub's
GraphQL interface, while `gh api` and `gh run` answer.

- **List the open ones:**
  `gh api 'repos/{owner}/{repo}/pulls?state=open&per_page=100' --jq '.[] | "#\(.number) \(.head.ref) \(.title)"'`.
  Where 100 come back, ask for `&page=2` and so on, never `--paginate`.
- **Open one** from the pushed branch, with the commit's subject and body as its title
  and description:
  `gh api -X POST 'repos/{owner}/{repo}/pulls' -f title=<subject> -f body=<body> -f head=<branch> -f base=<main branch> --jq .number`
  prints its number, `<N>`. End every body with the line
  `No backlog item: /release makes this pull request`: the pipeline refuses a pull request
  that names neither an item nor a reason.
- **Set it so it merges itself** as a squash with that subject and body:
  `node .tropis/scripts/auto-merge.mjs <N> --subject <subject> --body <body>`. It runs
  `gh pr merge <N> --auto --squash`, and only where `gh` is refused GraphQL the cloud
  session's own route. On a non-zero exit, show its line and stop.
- **Wait for it:** `node .tropis/scripts/main-status.mjs --pull-request <N>`, which only
  reads, apart from bringing the branch up to date.
- **The commit the merge made on `main`:**
  `gh api 'repos/{owner}/{repo}/pulls/<N>' --jq .merge_commit_sha`.

`.claude/framework/workflow.md`, *Where `gh pr` is refused*, says the same for every
merge.

## Stage 1 — Pre-flight

<!-- project-owned: begin before-preflight — what this project does before the pre-flight. -->
- Rule budgets: before Stage 1, run `/rule-prune`. Go on to Stage 1 only once
  `node .github/scripts/rule-budget.mjs check` passes in the main checkout and, where a
  pass ran, its pull request has merged and the main branch is green. Where it
  shortened a rule file or removed an instruction, Stage 3's notes name them under the
  closing small-corrections heading.
- Shipped actions: before Stage 1, run `node .github/scripts/shipped-actions.mjs report`
  in the main checkout, once `git pull` has brought it up to date. On exit 0 go on, after
  capturing with `/idea` a new major version it names that the backlog does not hold yet.
  On exit 1 do what `CONTRIBUTING.md`, *The shipped workflows' actions*, says; a newer
  release taken reaches the main branch, green, before Stage 1, and one the backlog
  already says was left out, with the reason, does not hold the release. On exit 2 it could
  not tell: show its line and ask the developer whether to release without it.
- Trigger probe: before Stage 1, from a paperwork worktree of `origin/main`, run
  `node .github/scripts/trigger-probe.mjs run`, signed in to the developer's own plan,
  never a key billed per use, and only where the developer's own user-level
  instructions do not route these phrasings. It appends its result to
  `docs/trigger-probes.md`. For each `MISS`, reword that command's `when_to_use` in
  `commands/`, or take the phrasing out, and run it again with `--only <command>`; a
  miss kept is recorded with its reason under the run's entry. The rewording lands as a
  change of its own and the record through the paperwork queue, both before Stage 1.
  On exit 2 the agent did not run: show its line and ask the developer whether to skip
  the probe; a skip is recorded under a heading of its own with the reason.
<!-- project-owned: end -->

```bash
git status --porcelain
git fetch origin
git log HEAD..origin/main --oneline
git log origin/main..HEAD --oneline
git branch --show-current
```

Stop if the tree is dirty, if either log prints anything, or if the branch is not `main`:
the release is cut from exactly what the remote has. List any open pull requests against
`main` (*Pull requests*) and ask whether to continue without them.

```bash
node .tropis/scripts/pipeline.mjs staging slot
```

Stop on exit 1 and show its message: it names a missing script, or a layout an earlier
release used and the command that moves it. Remember whether it printed `filled` or
`empty`.

```bash
node .tropis/scripts/pipeline.mjs release-hold
```

Stop on exit 1, before any draft, and show its message: an end-to-end test the main branch
owes for this commit has failed or has not finished, or that could not be told. Both release
steps refuse such a commit too. It names the tests or the run, and what lets the commit go:
the developer runs `/release` again once a run of the main branch has passed them.

```bash
node .tropis/scripts/stored-data.mjs
```

It reads the *Data kept between versions* section of the project's test strategy page.
Stop on exit 1 and show its lines: a released version left no sample of the data it
stored, or the page does not say whether the product keeps any. Fixing that is a change of
its own, merged before the release. Where it exits 0 but says the page does not answer,
ask the developer the question now, and stop for the page to be changed the same way.
Remember whether the page says the product keeps data (*it keeps data* below).

Where docs/user/ holds pages outside any language's folder, and an index.md there or in one:

```bash
node .tropis/scripts/user-docs.mjs check
```

Stop on exit 1 and show its message: the documentation of this release could not be built,
because a page is missing in one language, say. Where it says the clone is shallow, run
`git fetch --unshallow` and the check again. Where it names translations older than their
page, show them and ask whether to release with them as they are. On no, stop: translating
them is a change of its own, merged before the release. Its other warnings stop nothing;
show them in one line.

## Stage 1b — The README

Only after pre-flight has passed, so `main` is clean and equal to `origin/main`. Read
`docs/readme/readme.yaml`. At `manual`, skip this stage. Otherwise — `writes`, `suggests`,
no file, or a level that is none of these — run `/refresh-readme` as its command says.

If it committed — a refreshed README, or the settings file recording a check that found
nothing to change — push it (`git push origin main`). Where the main
branch is gated (workflow.md, *Branching*), move that commit to a branch instead, open a
pull request, set it so it merges itself (*Pull requests*), then
`node .tropis/scripts/main-status.mjs --pull-request <N>`, and go on only once it
reports the main branch green; on any other line, show it and stop.
Pre-flight found nothing else unpushed, so the push carries only that commit.

If the refresh stopped before it could judge the page, say why. If the README is still
behind — at `writes` the developer said no, or otherwise it reported sections behind — list
those sections. In either case ask whether to release anyway. On no, stop. On yes, go on,
and remember what is behind for Stage 4.

## Stage 2 — Scope

```bash
git tag --list 'v*' --merged HEAD --sort=-v:refname | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | head -n 1 | grep . || echo "NO_PREVIOUS_TAG"
```

The last release is the highest tag of the form `vX.Y.Z` that this commit contains. Any
other tag, such as `v1.1.0-rc.1`, is not a release, and the window runs from the last
release however many such tags came after it.

**No previous tag:** every commit is in scope and the proposed bump is **major** — the
first release. Say so; the developer can still change it. Skip the backlog join; Stage 3
says what a first release covers.

**Otherwise** list the window and classify it: a breaking commit (`feat!:`,
`BREAKING CHANGE:`) → major; `feat:` → minor; anything else → patch. Then look at the
diff for whatever the project names as breaking above, and if it is there, propose
**major** whatever the commits say.

Then map the window onto the backlog. Squash commits are meant to carry an
`Implements: <id>` line:

```bash
git log <last-tag>..HEAD --format='%h|%s|%(trailers:key=Implements,valueonly)'
```

A commit with ids in the last field points at its backlog items. A commit without them is
the residue, read from its subject and body. **Nothing enforces that line, so assume some
squashes lack it:** match a residue subject against the titles of shipped backlog items
before calling it uncatalogued. Do both halves — the backlog says what a change means, the
log says what actually landed in the window, and neither alone is enough.

## Stage 3 — Draft the notes

**In a public project** — one whose `.tropis/project.json` says `"public": true` — first
read the release window's diff for private material: people's names other than public
authorship, customers or their sites, another project's name or internals, home paths,
hostnames or computer names, email addresses, and anything copied from a private source.

```bash
git diff <last-tag>..HEAD
```

With no previous tag the window is the whole repository: read every file `git ls-files`
names. List each finding with its file and line, and ask whether to release anyway. On
no, stop with nothing drafted. This is a backstop: the material has been public since it
was pushed, and the commit and push hook asked for the same reading then. It matters at
a release because a release copies its files into every project that takes it. When the
project is not public, or nothing is found, list nothing and ask nothing; go straight on.

Read the notes file. The notes are for the readers named above, and the test for every
line is whether one of them, who never saw the work, can tell from it what the release
does for them and what they must do. Never a list of commit subjects.

**Decide what goes in: draft from the backlog, then check against the log.** For each
backlog item Stage 2 found, read its `title` and `value`: most say what someone can now
do; turn any written as a defect ("Today X is broken…") into what is now true. Keep a
backlog item only if it changes what a reader can do or see — the `layer` field is not
that test: a backlog item about how the product is built or released changes nothing for
them. Then go through the residue and add what each commit changed for a reader, if
anything. Where the log and the backlog disagree about what shipped, the log decides
*whether* and the backlog *what it means* — say which you found.

**Then write it in this shape:**

1. **A summary of two or three sentences** under the `## [Unreleased]` heading: what
   this release does for the reader, in their words.
2. **What they must do by hand comes next, before the changes**, under its own
   heading — every breaking change, and any change that alters a default they may want
   back. Number the steps. Start a step a project may skip with "Optional:" inside its
   bold lead, as in **3. Optional: draft your test strategy page.**, and leave every other
   step unmarked: /update does each unmarked step, or asks the user about it. Leave the
   heading out when there is nothing to do.
   Each says in one sentence why it is needed, then exactly what to do and where, in the
   reader's terms: the file to open, the command to run, the line to delete. A reader
   who reads only this section updates safely. **These steps are written in full,
   however short the rest is:** they are followed literally, so nothing below shortens
   them.
<!-- project-owned: begin breaking-notes — what the by-hand section says for this project's readers when a release is breaking for them. -->
<!-- project-owned: end -->
3. **Each change that matters to them in one or two sentences** saying what they can
   now do, in their words, as a bullet under a heading such as "What you can now do":
   "Hooks warn only when they should", not the mechanism that achieves it. The how is
   one link away, in the document that holds it, never a paragraph here. **Two
   sentences at most, and a bold lead counts as one of them:** a detail such as a
   setting, a default or an edge case is left to that document, and a change that
   cannot be said in two sentences is said at the level of what it lets them do.
4. **A small correction only where someone taking the release would notice it** —
   something they saw go wrong, or that now behaves differently for them — as a
   one-line bullet under a closing heading such as "Smaller corrections". Leave every
   other fix out, and list it under `Dropped:` in Stage 4.

While writing:

- **Spell out every term a reader would need this project's internals to understand**,
  or replace it with plain words. A name from the backlog, a process step or an internal
  mechanism is not the reader's vocabulary.
- **Leave out a change that changes nothing for them**, even one an earlier draft
  carried, and say in Stage 4 that you dropped it.
- **Keep it readable in a minute or two.** Apart from the steps to do by hand, the
  notes are the summary and a sentence or two per change; when a draft runs longer,
  shorten the changes, never the steps.
- **Do not label each section breaking or not.** Everything a reader must act on is
  under step 2, so they find it all there. Whether the release is breaking is Stage 2's
  call, not the notes'.
- **Check every path and command the notes name against where the reader actually has
  it**, which may not be where it sits in this repository. The notes give the reader's
  path.

**A first release** has no window: the notes describe the product as it stands, from
every shipped backlog item that passes the test above, in the shape above, with no by-hand
section unless there is something to do.

If the newest version's section has a line starting `Checked on staging` or `Checked on the
release candidate` and no `v<version>` tag, that version was drafted and never released: its
text belongs to this draft too, and Stage 5 replaces the section. Without such a line it is
not this command's draft: a project that released before it tagged `v<version>` has such
sections. Leave it as it is, and never reuse its version.

If `## [Unreleased]` already has content other than its placeholder, it was most likely
written change by change as each landed, in the voice of whoever built it. Keep its facts,
fill the gaps, and rewrite the whole section to the shape above; otherwise replace
the placeholder. The draft's last line says how the release is checked, with the version
Stage 4 confirms:

- **Filled slot:** `Checked on staging before release; the tag v<version> holds the
  result.` It is part of the notes, and is published with them. It is true of every
  release there is, because the promote pipeline refuses to tag a version whose candidate
  has no passed check, and until that tag exists there is no release.
- **Empty slot:** `Checked on staging: no — this project does not deploy to staging`. It is
  the developer's record: it stays in the file, and is left out of anything published.

<!-- project-owned: begin notes-also — anything else this project's notes carry. -->
<!-- project-owned: end -->

## Stage 4 — Confirm

Work out the version: take the last release from Stage 2 and apply the bump by semantic
versioning — from 1.0, major raises the first number, minor the second, patch the third;
below 1.0 a breaking change raises the middle number and anything else the last. With no
previous release there is nothing to count from: ask the developer for the first version,
unless the first-release fill-in names it.

**A version drafted and never released, as Stage 3 tells it, is used again**, so that no
version number is skipped. Only where the bump over the whole window gives a higher
version than that one — a breaking change merged into what was a minor release — say so
and ask the developer whether to raise it.

Print, before any further tool call:

```
Last version: <current version, or none>
Bump: <patch|minor|major>
Version: <current> → <next>
Commits in scope: <count> since <last tag, or the first commit>
Breaking: yes / no / n/a — first release
Dropped: <each change left out of the notes, and why — or none>
README: <refreshed · up to date · behind, released anyway: <sections or why it could not run> · not kept by Tropis>
Staging: step 1, then promote · none — pipeline/staging/ is empty, promote only

Draft notes:
─────────────────────────────────────
<the full draft, its last line included>
─────────────────────────────────────
```

Ask the developer to confirm or adjust the bump, the version and the notes. Stop and
wait. Do not treat silence as confirmation. Loop until they confirm.

## Stage 5 — Commit the notes

Stop if `(ask)` is still in the draft: the section is promoted as written, and a
placeholder would become the permanent record.

**Where it keeps data, save this version's sample first**, so it is in the commit staging
runs and the release tag names. `git rm` any sample an earlier draft of this release
committed: the one named for the version whose section this commit replaces, whether or not
the version stays the same, and any whose version has neither a tag nor a section in the
notes file. In the checkout the commit below is made in, follow *How a sample is made* on
the test strategy page, with the code being released and made-up data, never a copy of a
real installation's. Save it in the folder its *Fixtures* line names, as `v<version>` with
the extension the earlier samples have, or as a subfolder of that name. Where the page does
not say how, or a step needs a person, ask the developer. Then `git add` it: it goes in the
same commit as the version and the notes, below, and is checked just before that commit.

The main branch is gated unless `.tropis/project.json` records `"ungated"` (workflow.md,
*Branching*). Where it is gated, every commit below goes on a branch in a worktree of its
own — `git worktree add ../<repo>-release-<version> -b release/<version> origin/main`,
once any worktree and local branch of that name an earlier stop left are removed, set up
with the commands in `.tropis/worktree-setup.txt` where that file exists — is pushed, gets
a pull request set so it merges itself with the commit's subject and body (*Pull
requests*), then `node .tropis/scripts/main-status.mjs --pull-request <N>`; go on only
once it reports the main branch green, and on any other line show it and stop. The commit
the next step names is then the one the merge made on `main` (*Pull requests*). Remove the
worktree and delete its local branch after, since a later step may use the name again.
Where it is not gated, commit on `main` and push.

**One commit, with the version and the notes.** Set the version in every version file;
replace `## [Unreleased]` and its body with a fresh `## [Unreleased]` holding
`_Nothing yet._`, above `## [<version>] — <date>` holding the confirmed draft with its last
line. Where the newest version was drafted and never released, whether this draft keeps its
version or raises it, replace that section instead of adding a second.

Where it keeps data, check the sample now, with the new section in place:

```bash
node .tropis/scripts/stored-data.mjs --version <version>
```

Stop on exit 1 and show its lines. Run the project's test that reads the samples, and stop
when it fails or there is none: say that nothing proves the new version reads them.

Commit with `chore(release): <version>` and a body line `Bump: <bump>`. Stop if the commit
would touch any file other than the notes file, the version files and this version's sample,
an earlier draft's sample it replaces included. `<commit>` is the commit that landed on
`main`.

**Filled slot — then step 1.** Go to *Step 1*.

**Empty slot — then step 2.** First run `node .tropis/scripts/stale-checks.mjs` (with
`--all` where the test strategy page says every screen is re-checked at each release) and
list what it prints in your report, the steps it names as asking more included, each
offered as a backlog idea through `/idea`: with no staging there is no check to repeat them
in, so the stale checks stay stale, and say so. Then go to *Step 2*.

## Step 1 — Deploy to staging

Print:

```
Step 1 of 2 — deploy to staging
<the staging trigger, with the full hash of <commit> and <version>>
Watch it at: <where the run is watched>
```

A staging trigger that does not pass `<version>` was written for an earlier release of this
command. Stop, and say what it must become: the trigger passes the version, and
`.github/workflows/staging.yml` takes it, as `.tropis/templates/staging-caller.yml` shows.
The run tags the commit; you do not.

Ask the developer to say when they have started it, and wait: silence is not a yes. If
they say a run for this commit has already finished, find that one instead.

**Find the run:**

```bash
gh run list --workflow <staging workflow> --event workflow_dispatch --limit 20 --json databaseId,displayTitle,status,conclusion,url,createdAt
```

The run is the one whose `displayTitle` contains the full hash. Where none does — a
caller without `run-name` — take the newest run created after the developer said they
started it, and say that is how it was found.

**Wait for it:** `gh run watch <id> --exit-status`. Where the tool stops long commands,
run it in the background, or run it again: each run waits for the same run.

**Read it:** `gh run view <id> --log`, and report its `### Deploy to staging` block —
the commit, the candidate, the reset, the deploy, and the **By hand** list, numbered. The
candidate is the tag the run gave the commit, such as `v1.5.0-rc.2`: `<candidate>` below.

**A failed run** — `gh run watch` exits non-zero, or the block says something failed:
write an entry for this commit as a file of its own in `docs/verification/`, named as
`docs/verification/README.md` says, its *Change* line
``staging deploy of `<candidate>` at `<short hash>` ``, *Result* `fail — <what the summary
says failed>`, naming the run's URL. A run that failed before it tagged a candidate gets no
entry: say what failed. Land the entry as paperwork (workflow.md, *Branching*). The version
and the notes stay. Say that once a fix has merged, `/release` goes
*Back to staging for a newer commit*, and from there to step 1. Where the run said the
commit `may not be released yet`, the main branch owes end-to-end tests for it: say too that
step 1 can be started again for the same commit once a run of the main branch on it has
passed them. Stop.

## Stage 6 — The check on staging

Run `git pull --ff-only` first, so that what follows reads the code staging runs.

**First, the checks by hand gone stale.** A passed check by hand that names a screen
goes stale once a file behind that screen changes (the screen's `sources` in
docs/playbooks/test-coverage.yaml), and the check on staging repeats it. Run

```bash
node .tropis/scripts/stale-checks.mjs
```

— with `--all` where the project's test strategy page, `docs/playbooks/test-strategy.md`,
says every screen is re-checked at each release — and report what it prints. Then:

- **Each stale check's steps go into the check on staging**, after the *By hand* list,
  under a line naming the entry they come from (its file and heading). The staging
  entry's `- **Screens:**` line names every screen they named, so its pass makes them
  current again.
- **Each step it names as asking more than how a screen looks** (`step <n> asks more
  …: turn it into an end-to-end test`) is reported to the developer as one to turn into
  an end-to-end test, and offered as a backlog idea through `/idea`. It stays in the
  check only as far as it asks how the screen looks.
- **Where the test strategy page says screenshots are compared in the end-to-end stage
  instead**, list the stale checks and add none of their steps.
- **An `unknown screen:` line** names a screen the coverage file does not list with
  sources: report it; that check cannot go stale until the screen lists them.

Then, in the same sitting, draft and record the check with the developer by following
`/manual-check`'s stages: it decides the kind, drafts the steps, writes the entry as
`pending` before anything is run, waits for the developer, and records what they found.
The check runs on staging. The entry's *Change* line reads
``staging deploy of `<candidate>` at `<short hash>` ``, exactly: the promote pipeline looks
for it. Each candidate gets an entry of its own, never a round on an earlier candidate's;
only a second check of the same candidate is a round. The run's *By hand* list comes first
in the steps: what must be upgraded or approved before anything else can be judged. The
next step is that staging shows the candidate, `<version>-rc.<N>`, wherever the product
shows its version, which is how the developer knows what they are checking.

On `fail`, the entry records it; stop as for a failed run. On `pass`, go to Stage 7.

## Resume at staging

`<version>` is the newest version in the notes.

1. `git status --porcelain` must print nothing except an entry in `docs/verification/` that
   an unfinished check left, and the checkout must be on the main branch. Then
   `git fetch origin --tags` and `git pull --ff-only`: what merged since is what the steps
   below read, and commit on. Run
   `node .tropis/scripts/stored-data.mjs`: unless it says that no data is kept between
   versions, or that there is no test strategy page, the product keeps data (*it keeps
   data* below). Where it says the page does not answer, ask and stop as Stage 1 does; stop
   on exit 1 too, showing its lines.
2. Find the last candidate, the one with the highest number:
   `git tag --list 'v<version>-rc.*' --sort=-v:refname | head -n 1`. Its commit is
   `git rev-parse <candidate>^{commit}`.
3. No candidate: step 1 was never started, or its run failed before it tagged one. Where
   nothing has merged since the version's notes commit, go to *Step 1* with it as
   `<commit>`. Where anything has, a fix for such a run among it, go *Back to staging for a
   newer commit*.
4. Find its entry: `grep -lF 'staging deploy of `<candidate>`' docs/verification/*.md` in
   this checkout, and the same text with `git grep -lF` in `docs/verification/` on
   `origin/main` and, where they exist, on `origin/tropis/paperwork`, where a failed run's
   entry can still be waiting, and on `origin/release/<version>-check`, where Stage 7's pull
   request did not finish: go on with that pull request then, and never repeat the check for
   it. Read its latest round's *Result*.
5. No entry, `pending`, or `skipped`: the candidate was tagged, which its run does before
   it deploys, so the run may have failed since or still be going. Find it as *Step 1*
   does, by the commit's hash, wait for it, and read it. Where it failed, do what *Step 1*
   says of a failed run; otherwise go to Stage 6, and carry on in the entry where there is
   one.
6. `fail`: say what it reported. Once the developer says the fix has merged, go *Back
   to staging for a newer commit*.
7. `pass`: go to Stage 7, or, where the entry is already on `origin/main`, to *Step 2*, with
   `<commit>` the candidate's commit. In the second case, where anything but the entry has
   merged since the candidate, such as the fix for a promotion that failed, list it and ask
   the developer first: release the candidate without it, or take it in, by *Back to staging
   for a newer commit*.

## Back to staging for a newer commit

Every path that sends the developer back to staging for a newer commit comes here first: a
failed run or check whose fix has since merged, and a release dropped after a candidate and
taken up again. So does a project with an empty slot whose release was not promoted: for
it, read *Step 2* wherever this section says *Step 1*. Do step 1 of *Resume at staging*
first, unless this run has just done it.

The notes were drafted for an earlier commit, so anything merged since is in the release and
not yet in its notes. The version stays, and staging's run gives the newer commit the next
candidate number. A version raised below starts again at `rc.1`; the lower one's candidates
stay as they are, and never ship.

1. **List what merged since the notes were drafted**, which is since the version's notes
   commit:

   ```bash
   git log <notes commit>..origin/main --format='%h|%s|%(trailers:key=Implements,valueonly)'
   ```

   Map it onto the backlog as Stage 2 does, residue included. Then run
   `node .tropis/scripts/pipeline.mjs release-hold origin/main`, and stop on exit 1 as
   Stage 1 does. In a public project, read `git diff <notes commit>..origin/main` for
   private material first, as Stage 3 says.
2. **Nothing in it changes anything for the notes' readers** (Stage 3's test) — a fix
   for the check that failed often does not, nor does one to something no release has had
   yet: say so, naming each commit and why, keep the notes, and go to *Step 1* with
   `<commit>` the head of `origin/main`. Not where the developer asked for a new draft: that
   is step 3.
3. **Otherwise redraft.** Write those changes into the version's section to Stage 3's
   shape, with anything `## [Unreleased]` has gained, keeping the facts already there and
   ending with Stage 3's last line for the version confirmed. Work the bump out again over
   the whole window, `<last-tag>..origin/main` with the last release as Stage 2 finds it,
   and settle the version as Stage 4 says: the same one, unless the window now needs a
   higher one and the developer raises it. Confirm with the developer as Stage 4 does,
   with `Dropped:` covering the new commits too, and wait. Commit it as Stage 5 does,
   replacing the section, with a fresh `Bump:` line and today's date, and go to *Step 1*
   with `<commit>` the commit that landed the redraft on `main`.

**Where it keeps data, this version's sample is made again** before *Step 1*, since what
merged may have changed what is stored. On a redraft, Stage 5 does it, in the redraft's own
commit. Where step 2 keeps the notes, make the sample again as Stage 5 says, under the same
version: where it comes out different, check it as Stage 5 does and land it alone, the way
Stage 5 lands the notes, with the subject `test(release): the sample of <version> is made
again`. That commit is then the head of `origin/main`, and so `<commit>`. Where it comes out
the same, there is nothing to land: remove the worktree it was made in.

## Stage 7 — Record the check on the main branch

The promote pipeline reads the check from the main branch, so its entry lands there first,
alone. It changes nothing in the release: the version and the notes are already in the
candidate, and the release is the candidate's own commit. **No pull request sets a version
or moves notes after the check.** Run `git fetch origin --tags` first: the candidate's tag
was made by the run.

Commit the entry with `docs(verification): <candidate> passed its check on staging`. Stop
if the commit would touch any file outside `docs/verification/`. Where the main branch is
gated, make it on a branch `release/<version>-check` in a worktree of its own from
`origin/main`, moving the file there so this checkout is left clean, push it, open the
pull request, set it so it merges itself (*Pull requests*), then
`node .tropis/scripts/main-status.mjs --pull-request <N>`, and go on only once it reports
the main branch green; on any other line, show it and stop. Remove the worktree and delete
its local branch, since a later candidate uses the name again. Where the main branch is
not gated, commit it on `main` and push.

What merged into the main branch after the candidate, this entry included, is not in the
release, and waits for the next one.

Then go to *Step 2*, with `<commit>` the candidate's commit:
`git rev-parse <candidate>^{commit}`.

## Step 2 — Promote to production

Give the merge token back first where this command still holds it. Then print:

```
Step 2 of 2 — promote to production
<the promote trigger, with <commit> and <version>>
Watch it at: <where the run is watched>
```

`<commit>` is a full hash: the last candidate's commit where the project deploys to staging,
and otherwise the commit this command landed the version on, or the later one *Back to
staging for a newer commit* chose. Where the project deploys to staging and
the promote trigger still asks for a staged commit, or passes no version, it was written for
an earlier release of this command: stop, and say that the promote pipeline must change as
the workflow's release section says.

Say what the promote pipeline does: from a checkout of the main branch it runs
`node .tropis/scripts/pipeline.mjs promote check <commit> --version <version> --message <file>`
first and stops on a refusal — a commit that is not the version's last candidate, or a
candidate with no passed check recorded on the main branch, or, with nothing in
`pipeline/staging/`, a commit the main branch still owes end-to-end tests for. It then checks out `<commit>`
and runs the full suite on it, tags it
`v<version>`, with that file as the tag's message, which says how staging was checked,
pushes only the tag, and deploys the tag to production, where the product shows
`<version>`. It then publishes the user documentation through
`.github/workflows/tropis-docs.yml`. Anything merged after `<commit>` waits for the next
release.

Before printing, read `userDocs.off` in `.tropis/project.json` and whether
`pipeline/docs/publish.sh` exists, and say which holds: the documentation will be
published; it will be built but not published, because the project has no
`pipeline/docs/publish.sh`, and adding one makes the next release publish it;
publishing is off; or the documentation is off. Where the promote pipeline (the promote
trigger's workflow, if it can be read) does not call `tropis-docs.yml`, say that it
must, as the operator guide's section on the product's user documentation shows. Stop.

<!-- project-owned: begin published — what this project's promote pipeline publishes besides the notes. -->
<!-- project-owned: end -->

Both steps are the developer's to start: an agent must not run a trigger. The promote
pipeline is the project's own; what it must do is stated in the workflow's release
section.
