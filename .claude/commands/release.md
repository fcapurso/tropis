---
description: Draft the release notes, guide deploy to staging and promote to production, and print each trigger. Does not run them.
when_to_use: When the developer asks to ship a new version, such as "release", "cut a release" or "ship a new version".
---

You are running `/release`. A release is two steps: **step 1, deploy to staging** — every
stage runs on one commit of the main branch, staging is put back on production's version,
that commit is deployed there, and the developer checks it by hand — and **step 2,
promote to production** — the project's promote pipeline tags a commit the main branch
holds and deploys the tag to production. A project whose `pipeline/staging/` is empty
has only step 2. This command drafts the notes, carries the developer through both
steps, and picks up where the last run stopped. **You never run a trigger, deploy, or
tag** — the person releasing starts each step, after reading what you drafted.

**Where to start.** Read `## [Unreleased]` in the notes file and the version sections
below it before anything else:

- It ends with `Checked on staging: (after staging)`, or with the line an earlier
  release of this command wrote,
  `Checked on the release candidate: (after the candidate)`:
  the notes are drafted and committed. Go to *Resume at staging*.
- The newest version's section ends with `Checked on staging: yes`, or the earlier
  `Checked on the release candidate: yes`, and `git tag --list v<version>` prints
  nothing: the promotion has merged and nothing is tagged yet. Go to *Step 2*, with
  `<commit>` the commit on `origin/main` that last changed the notes file
  (`git log -1 --format=%H origin/main -- <notes file>`), and `<staged>` the staged
  commit read as *Resume at staging* says. Where the section instead ends with
  `Checked on staging: no — this project does not deploy to staging` and no tag names
  it, go to *Step 2* the same way, with no `<staged>`.
- Otherwise start at Stage 1.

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
<!-- project-owned: begin promote-trigger (was trigger, release-trigger) — the command that starts the project's promote pipeline, with <commit> and, where the project deploys to staging, <staged>. -->
- Trigger: `gh workflow run ci.yml --ref main -f version=<version> -f commit=<commit>`,
  once the notes are on main. `<commit>` is the full hash of the commit that carries the
  promoted notes: where the notes went through a pull request, its merge commit,
  `gh pr view <N> --json mergeCommit -q .mergeCommit.oid`; otherwise the notes commit
  Stage 5 pushed. Never `origin/main`'s head, which may already hold later work. The job
  tags that commit, refusing one not on main or whose notes do not name the version, and
  pushes only the tag; anything merged after it waits for the next release.
<!-- project-owned: end -->
<!-- project-owned: begin staging-trigger (was candidate-trigger) — where the project deploys to staging, the command that starts it, with <commit>. -->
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
before the first push to `main`. Keep it through *Step 1* and Stage 6, so nothing
merges between the staged commit and the promotion. Give it back with
`node .tropis/scripts/merge-token.mjs release --hold` once the last pull request has
reported — Stage 7's, or Stage 5's on an empty slot — and whenever this command stops
on a failure or a refusal, so a fix can merge. On *Resume at staging*, take it again
first. Say each take and release in your report.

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
  prints its number, `<N>`.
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

If `## [Unreleased]` already has content other than its placeholder, it was most likely
written change by change as each landed, in the voice of whoever built it. Keep its facts,
fill the gaps, and rewrite the whole section to the shape above; otherwise replace
the placeholder. End the draft with the line
`Checked on staging: no — this project does not deploy to staging` when the slot is
empty, and `Checked on staging: (after staging)` when it is filled; once the check on
staging has passed, the promotion pull request replaces that with
`Checked on staging: yes`. That line is the developer's record, not part of the notes:
it stays as the last line of the version's section, and the promote pipeline leaves it
out of anything it publishes.

<!-- project-owned: begin notes-also — anything else this project's notes carry. -->
<!-- project-owned: end -->

## Stage 4 — Confirm

Work out the version: take the last release from Stage 2 and apply the bump by semantic
versioning — from 1.0, major raises the first number, minor the second, patch the third;
below 1.0 a breaking change raises the middle number and anything else the last. With no
previous release there is nothing to count from: ask the developer for the first version,
unless the first-release fill-in names it.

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
<the full [Unreleased] body>
─────────────────────────────────────
```

Ask the developer to confirm or adjust the bump, the version and the notes. Stop and
wait. Do not treat silence as confirmation. Loop until they confirm.

## Stage 5 — Commit the notes

Stop if `(ask)` is still in the draft: the section is promoted as written, and a
placeholder would become the permanent record.

The main branch is gated unless `.tropis/project.json` records `"ungated"` (workflow.md,
*Branching*). Where it is gated, every commit below goes on a branch in a worktree of
its own —
`git worktree add ../<repo>-release-<version> -b release/<version> origin/main` — is
pushed, gets a pull request set so it merges itself with the commit's subject and body
(*Pull requests*), then `node .tropis/scripts/main-status.mjs --pull-request <N>`; go on only once
it reports the main branch green, and on any other line show it and stop. The commit
the next step names is then the one the merge made on `main`
(*Pull requests*). Remove the worktree after.
Where it is not gated, commit on `main` and push.

**Empty slot — one commit, then step 2.** Set the version in every version file;
replace `## [Unreleased]` and its body with a fresh `## [Unreleased]` holding
`_Nothing yet._`, above `## [<version>] — <date>` holding the confirmed draft, its last
line `Checked on staging: no — this project does not deploy to staging`. Commit with
`chore(release): <version>`. Stop if the commit would touch any file other than the
notes file and the version files. Before *Step 2*, run
`node .tropis/scripts/stale-checks.mjs` (with `--all` where the test strategy page says
every screen is re-checked at each release) and list what it prints in your report,
the steps it names as asking more included, each offered as a backlog idea through
`/idea`: with no staging there is no check to repeat them in, so the stale checks stay
stale, and say so. Then go to *Step 2*, with `<commit>` the commit that landed on
`main` and no `<staged>`.

**Filled slot — the notes alone, then step 1.** Replace the body of `## [Unreleased]`
with the confirmed draft, keeping the heading, its last line
`Checked on staging: (after staging)`. Stop if the commit would include any file other
than the notes file. Commit with `docs(release): draft notes for the next release` and
a body line `Bump: <bump>`. Then go to *Step 1*, with `<commit>` the commit that landed
on `main`.

## Step 1 — Deploy to staging

Print:

```
Step 1 of 2 — deploy to staging
<the staging trigger, with the full hash of <commit>>
Watch it at: <where the run is watched>
```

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
the commit, the reset, the deploy, and the **By hand** list, numbered.

**A failed run** — `gh run watch` exits non-zero, or the block says something failed:
write an entry for this commit as a file of its own in `docs/verification/`, named as
`docs/verification/README.md` says, its *Change* line
``staging deploy at `<short hash>` ``, *Result* `fail — <what the summary says failed>`,
naming the run's URL. The notes stay. Say that once a fix has merged, `/release` goes
*Back to staging for a newer commit*, and from there to step 1. Stop.

## Stage 6 — The check on staging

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
``staging deploy at `<short hash>` ``. The run's *By hand* list comes first in the
steps: what must be upgraded or approved before anything else can be judged.

On `fail`, the entry records it; stop as for a failed run. On `pass`, go to Stage 7.

## Resume at staging

1. `git status --porcelain` must print nothing, then `git fetch origin`.
2. Find the newest entry whose *Change* line names `staging deploy at`, or `release
   candidate at` as an earlier release of this command wrote it, among the files of
   `docs/verification/` and in a verification log an update has not yet moved there:
   `grep -l -e "staging deploy at" -e "release candidate at" docs/verification/*.md
   docs/verification-log.md 2>/dev/null`. The newest is the one with the latest date, in
   its file's name or, in the old log, its heading; between files of one date, the one
   git added last (`git log -1 --format=%ct -- <file>`, the larger number). Read its
   short hash — the staged commit; resolve it to the full hash with
   `git rev-parse <short hash>^{commit}` — and its latest round's *Result*.
3. No such entry: go to *Step 1*, with `<commit>` the commit on `origin/main` that last
   changed the notes file (`git log -1 --format=%H origin/main -- <notes file>`).
4. `pending`: the check was started and not finished. Resume Stage 6 on that entry.
5. `fail`: say what it reported. Once the developer says the fix has merged, go *Back
   to staging for a newer commit*.
6. `pass`: go to Stage 7, with `<staged>` that full hash.

## Back to staging for a newer commit

Every path that sends the developer back to staging for a newer commit comes here
first: a failed run or check whose fix has since merged, and Stage 7 finding that
something merged after staging was checked. The notes were drafted for an earlier
commit, so anything merged since is in the release and not yet in its notes.

1. **List what merged since the notes were drafted.** The notes commit is
   `git log -1 --format=%H origin/main -- <notes file>`. Then:

   ```bash
   git log <notes commit>..origin/main --format='%h|%s|%(trailers:key=Implements,valueonly)'
   ```

   Map it onto the backlog as Stage 2 does, residue included. In a public project, read
   `git diff <notes commit>..origin/main` for private material first, as Stage 3 says.
2. **Nothing in it changes anything for the notes' readers** (Stage 3's test) — a fix
   for the check that failed often does not: say so, naming each commit and why, keep
   the notes, and go to *Step 1* with `<commit>` the head of `origin/main`.
3. **Otherwise redraft.** Write those changes into the body of `## [Unreleased]` to
   Stage 3's shape, keeping the facts already there and its last line. Work the bump
   out again over the whole window, `<last-tag>..origin/main` with the last release as
   Stage 2 finds it: a `feat:` merged after a draft of fixes raises it. Confirm with the developer as Stage 4 does, with
   `Dropped:` covering the new commits too, and wait. Commit it as Stage 5's filled
   slot does, with a fresh `Bump:` line, and go to *Step 1* with `<commit>` the commit
   that landed the redraft on `main`. Where this command gave the merge token back on
   the failure, take it again before that pull request.

## Stage 7 — The promotion pull request

**First, compare with the staged commit:**

```bash
git diff --name-only <staged> origin/main
```

If it names anything but the notes file and the version files, something merged after
staging was checked, and production would get code nobody checked. Say which paths, do
not prepare the pull request, and go *Back to staging for a newer commit*: staging
must be deployed and checked again. Production waits.

**Otherwise**, read the bump from the newest `Bump:` line in
`git log <staged> --format=%b`, work out the version as Stage 4 does, and ask the
developer to confirm it; wait. Then, where the main branch is gated, in a worktree of
its own:

```bash
git worktree add ../<repo>-release-<version> -b release/<version> origin/main
```

There, set the version in every version file; replace `## [Unreleased]` and its body
with a fresh `## [Unreleased]` holding `_Nothing yet._`, above `## [<version>] — <date>`
holding that body, with its last line replaced by `Checked on staging: yes`. Commit with
`chore(release): <version>`, then check again:

```bash
git diff --name-only <staged> HEAD
```

If it names anything but the notes file and the version files, refuse: something merged
since staging was checked. Say so, remove the worktree and the branch, and go *Back
to staging for a newer commit*.

Then push, open the pull request, set it so it merges itself with that subject
and the commit's body (*Pull requests*), then `node .tropis/scripts/main-status.mjs --pull-request <N>`, and go on only
once it reports the main branch green; on any other line, show it and stop. Remove the
worktree. Where the main branch is not gated, make the same commit on `main`, run the
same check, and push.

## Step 2 — Promote to production

Print:

```
Step 2 of 2 — promote to production
<the promote trigger, with <commit> and, where the project deploys to staging, <staged>>
Watch it at: <where the run is watched>
```

`<commit>` is the full hash of the commit the promotion put on `main` —
read as *Pull requests* says, or the pushed commit — and
`<staged>` the staged commit's full hash. Say what the promote pipeline does: it runs
`node .tropis/scripts/pipeline.mjs promote check` first and stops on a refusal, tags
`<commit>`, pushes only the tag, and deploys the tag to production. It then publishes
the user documentation through `.github/workflows/tropis-docs.yml`. Anything merged
after `<commit>` waits for the next release.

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
