# Paperwork waits in one queue and lands about once a day — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** on a gated main branch, every session's paperwork (prose steps) waits in one
queue on `origin` and reaches the main branch through one rebase-merged pull request
about once a day, or at once when something needs it there, without asking the
developer.

**Backlog item:** `paperwork-lands-once-a-day-unless-work-waits` in
`feature-catalog.yaml` (type feature). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — paperwork from every session lands
together from one queue, about once a day or at once when work waits on it.

**Model tier: Large.** The script races other sessions through git leases and must keep
every step exactly once; its contract and the workflow text are given, the code and
tests are the executor's.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check, writes the review record, moves the backlog item to `shipped` and
merges. Stop after Task 7. Do not open a pull request, edit `feature-catalog.yaml` or
merge.

**Merges after:** paperwork-pull-request-runs-one-job, pipeline-runs-when-a-pull-request-is-ready

**Fresh-agent check owed:** `framework/workflow.md` changes how every session lands
paperwork. The specifying session runs it at review. **No manual check is owed:**
nothing has a screen.

## Why

FW-076 has each session collect its prose steps on a branch of its own and land them
through one pull request opened on the developer's word, and a session with nobody to
give the word, a sprint's team member, lands each step as a pull request of its own. In
one project that meant about 60 paperwork pull requests in 4 days, and their pipeline
runs were a quarter of its billed minutes (Dec 6 to 10, 2026). Each pull request costs
a run when it opens, one when it merges and one on the push to the main branch.

**Chosen:**

1. **One queue for every session.** The branch `tropis/paperwork` on `origin` holds the
   paperwork not yet on the main branch: commits on top of a main-branch commit, one per
   step. A session makes each step in a worktree of its own and adds it with
   `paperwork.mjs add`, which cherry-picks the session's new steps onto the queue and
   pushes with a lease, retrying when another session got there first. A sprint's team
   member adds to it as any session does.
2. **Commands decide when it lands, not an agent's sense of urgency.** The queue lands
   at once before anything that needs a queued step on the main branch (a dispatch, a
   claim, adding an item to a running sprint, a release, a step another session must
   read there), when `add`, `status` or `/next` says it is due because its oldest step
   is a day old, and when the developer says so. Nothing asks the developer's word.
3. **Landing is a merge under the token.** `paperwork.mjs land` rebases the queue on
   `origin/main`, pushes it, opens its pull request (or finds the open one) and sets it
   to merge itself by rebase through `autoMerge` from `auto-merge.mjs`, which already
   refuses a pull request that is not prose. The session then waits with
   `main-status.mjs --pull-request <N>` and, when that stops because the branch is
   behind, runs `land` again.
4. **A claim enters the queue only under the merge token and lands at once**, so the
   overlap check still sees every earlier claim on the main branch.

**Rejected:** an agent judging urgency (the backlog item left it to shaping; a rule
tied to the commands that read the main branch is checkable, a judgement is not); a
scheduled workflow opening the pull request (a pull request opened with the workflow's
own token starts no workflow run on GitHub, so its checks would never start); keeping
one batch per session and dropping only the developer's word (each session still opens
its own pull request, and sprints run several sessions at once); a rebase of the
session's own branch onto the queue (a branch started from a newer main commit than the
queue's would replay main-branch commits onto the queue).

**Consequence, accepted:** paperwork sits on `origin` for up to a day before the main
branch has it; a session that needs it there sooner lands it. A push to the queue while
its pull request is open starts another run of that pull request.

## What the specifying session verified on 2026-12-10, against `origin/main` at `1db10bd`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- `framework/workflow.md`, *Branching*: the gated bullet starting `- **Where the main
  branch is gated, nothing goes directly to \`main\`.**` (near line 146), then the bullet
  `- **A session's prose lands as one pull request.**` with nine sub-bullets, ending with
  `- **A session with nobody to give the word does not batch.**` (near lines 170 to 221).
  Further mentions of the batch: *Merge and clean up* (near line 506, `a session's prose
  batch, *Branching*`), *Merging* (near line 579, `A session's batch of prose steps lands
  by rebase too`), *Delivering a backlog item* steps 2 and 4 (near lines 632 and 644).
  `grep -n "batch\|the word" framework/workflow.md` lists every one.
- `commands/dispatch.md` lines 8 to 11: the paragraph `The executor starts from
  \`origin/main\`. If the plan, or its claim, is still a step in this session's batch of
  prose …`.
- `templates/README.md` near line 118: `request is prose by the pipeline's own plan: a
  session's batch of prose steps lands this way (\`.claude/framework/workflow.md\`,
  *Branching*).`
- `scripts/auto-merge.mjs` exports `autoMerge(root, { number, rebase: true })`, which
  reads the pull request's base and head through `gh api`, refuses unless `planStages`
  says prose, and needs both commits present locally. Its header comment names
  *A session's prose lands as one pull request*.
- `scripts/pipeline.mjs` exports `planStages(root, { base, head })`; prose is
  `plan.reason === null` and every stage but `framework` `skipped` (as
  `refuseUnlessProse` in `auto-merge.mjs` reads it).
- `scripts/merge-token.mjs` is the model for a git-only ref on `origin`: `ls-remote`,
  a fetch, and a push with `--force-with-lease=<ref>:<sha or empty>`; `--ref` for tests;
  every stdout line starts with one fixed prefix; `next.mjs` imports `tokenStatus` and
  prints its `.line` (near line 41 of `scripts/next.mjs`).
- `guards/merge-token.test.js` builds a bare origin and clones with the script copied to
  `.tropis/scripts/`, and fakes an origin on GitHub with a git shim and a stub `gh`
  (its header comment says how). `guards/auto-merge.test.js` stubs `gh` for the pull
  request read and the merge.
- `guards/auto-merge.test.js` near line 272: `describe('the workflow tells a session how
  its prose lands', …)` asserts ten sentences of the batch text and one of
  `commands/dispatch.md`.
- `scripts/installed-scripts.txt` lists each shipped script, one per line.
- No workflow in `.github/workflows/` or `templates/github/` runs on a push to a branch
  other than `main`; the pipeline runs on `pull_request` for any head branch, and a
  pull request of prose alone gets no environment (FW-079).
- The last decision record in `framework/DECISIONS.md` is FW-102.

---

## Delivers

paperwork-lands-once-a-day-unless-work-waits

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-paperwork-exec -b plan/paperwork-lands-once-a-day origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Change an
  existing assertion only where a task says so, and list each one in the handover.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `scripts/paperwork.mjs` | new: `status`, `add`, `land` (Task 1) |
| `scripts/installed-scripts.txt` | `paperwork.mjs` added |
| `scripts/next.mjs` | prints the queue's line after the token's |
| `scripts/auto-merge.mjs` | header comment names the paperwork queue instead of the batch |
| `guards/paperwork.test.js` | new (Task 2) |
| `guards/auto-merge.test.js` | the workflow-text block asserts the new text (Task 4) |
| `framework/workflow.md` | the queue replaces the session's batch (Task 3) |
| `commands/dispatch.md` | dispatch lands the queue itself |
| `templates/README.md` | the rebase paragraph names the queue; a paragraph on `paperwork.mjs` |
| `framework/DECISIONS.md` | FW-103 |
| `RELEASES.md` | a bullet under `## [Unreleased]` |
| `feature-catalog.yaml` | the backlog item moves to `building`, then `shipped` (the specifying session) |
| `docs/backlog-board/bands.yaml` | the item's seen status (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt with those moves (the specifying session) |
| `docs/superpowers/plans/2026-12-10-paperwork-lands-once-a-day-unless-work-waits.md` | this plan; the handover report; the review record (the specifying session) |

If a guard you run names another file that must change (for example a guard that lists
the shipped scripts, or the integrity guard), change it, add it to this table in your
handover, and say why.

## Task 1 — `scripts/paperwork.mjs`

A Node ES module, first line `#!/usr/bin/env node`, second line
`// Shared machinery: no part of this file is project-owned.`, then a header comment in
the style of `merge-token.mjs` stating the contract below. Git through `spawnSync`;
`gh` only for the pull request, and only when `originOnGitHub` from `main-status.mjs`
says origin is on GitHub.

**The queue.** `QUEUE_REF = 'refs/heads/tropis/paperwork'` (export it), on the remote
`origin`. The queue's steps are the commits of the queue's tip not reachable from
`origin/main`, oldest first. `DUE_HOURS = 24` (export it). **A step's identity** is its
author email, author date (`%aI`) and subject: these survive a cherry-pick and a
GitHub rebase merge, which change the hash.

**Reading origin.** Every command first runs `git ls-remote origin <QUEUE_REF>
refs/heads/main`, then fetches `+refs/heads/main:refs/remotes/origin/main` and, when the
queue exists, `+<QUEUE_REF>:refs/remotes/origin/tropis/paperwork`; when it does not,
it deletes that remote-tracking ref if present. With `--ref <ref>` (tests only; a ref
under `refs/heads/`, never `refs/heads/main`) the queue is that ref, tracked at
`refs/remotes/origin/<the part after refs/heads/>`. No `origin` remote, or origin not
reachable: exit 2 with one line saying so.

**Commands.** Every stdout line starts `Paperwork:`. Usage errors print the usage to
stderr and exit 2.

- `paperwork.mjs [status]` — exit 0. One line: `Paperwork: nothing queued.`, or
  `Paperwork: <n> step(s) queued, the oldest written <age> ago.` with `<age>` in whole
  hours when an hour or more, otherwise whole minutes; when the oldest step's author
  date is `DUE_HOURS` or more ago, append ` Due: land it (paperwork.mjs land).`; when
  a pull request from the queue is open (asked only on GitHub; skip silently when `gh`
  cannot answer), append ` Pull request #<N> is open.` Export
  `paperworkStatus(root, { env, now, ref } = {})` returning `{ line }`, built so a
  failure to reach origin returns a line saying the queue could not be read and why,
  never throws (next.mjs prints it).
- `paperwork.mjs add` — puts the session's new steps on the queue.
  1. The working tree must be clean (`git status --porcelain` empty), else exit 2.
  2. Read origin. The target is the queue's tip, or `origin/main` when there is no
     queue.
  3. **The session's steps**: `git rev-list --reverse HEAD ^origin/main ^<target>`,
     minus every commit whose identity equals that of a commit in
     `<merge-base HEAD origin/main>..origin/main` or in `origin/main..<target>` (already
     landed, or already queued). None: print `Paperwork: nothing to add.` and the
     status line, exit 0.
  4. **Each step must be prose by itself**: `planStages(root, { base: <step>^, head:
     <step> })`, prose as `auto-merge.mjs` reads it. The first that is not: print
     `Paperwork: <short hash> "<subject>" is not prose: the pipeline's plan runs
     <stages> on it. Nothing was added.` and exit 1, pushing nothing.
  5. In a temporary detached worktree at the target (under `os.tmpdir()`, created with
     a detached worktree, always removed with `git worktree remove --force`
     afterwards, also on failure), `git cherry-pick` each step in order. A step that
     comes out empty is skipped (`--allow-empty` is not used; detect the empty
     cherry-pick, `git cherry-pick --skip`). A conflict: `git cherry-pick --abort`,
     print `Paperwork: <short hash> "<subject>" conflicts with the queue in <files,
     comma-separated>. Nothing was added; make the step again in a worktree started
     from origin/tropis/paperwork and add it from there.` and exit 3.
  6. Push the result: `git push origin <result>:<QUEUE_REF>
     --force-with-lease=<QUEUE_REF>:<the target's sha, or empty when there was no
     queue>`. Refused because the queue moved: start again at 2, at most 5 times, then
     exit 2 saying the queue kept moving.
  7. Print `Paperwork: added <k> step(s).` then the status line. Exit 0.
- `paperwork.mjs land` — brings the queue onto the main branch through its pull
  request. It does not take the merge token: the workflow has the session take it
  first.
  1. Read origin. No queue, or no step on it: print `Paperwork: nothing to land.`, exit
     0. Origin not on GitHub: exit 2, saying to open a pull request from
     `tropis/paperwork` to `main` by hand.
  2. Unless `origin/main` is an ancestor of the queue's tip: in a temporary detached
     worktree at the queue's tip, `git rebase origin/main` (git drops steps already
     applied there). A conflict: `git rebase --abort`, print `Paperwork: the queue
     conflicts with the main branch in <files>. Nothing was pushed.` followed by a
     second line giving the commands of the workflow's conflict bullet (Task 3) with
     the queue's tip filled in, and exit 3. Otherwise push with
     `--force-with-lease=<QUEUE_REF>:<the tip read>`; refused: start again at 1, at
     most 5 times. A rebase that leaves no step (all already on main): print
     `Paperwork: nothing to land.`, exit 0, pushing nothing.
  3. Find the open pull request whose head is `tropis/paperwork` and base `main`
     (`gh api 'repos/{owner}/{repo}/pulls?state=open&head=<owner>:tropis/paperwork&base=main'`,
     the owner read from `gh api 'repos/{owner}/{repo}' --jq .owner.login`). None: open
     it with `gh api -X POST 'repos/{owner}/{repo}/pulls' -f head=tropis/paperwork -f
     base=main -f title=<title> -f body=<body>`, title `paperwork: <n> step(s)` and body
     one line per step, `- <subject>`, oldest first. Only REST: never `gh pr`.
  4. `autoMerge(root, { number, rebase: true }, { env })`. Print its line. Then print
     `Paperwork: wait with main-status.mjs --pull-request <N>; when it stops because
     the branch is behind, run paperwork.mjs land again.` Exit 0 when set, 1 when not.

**Export** the pure parts you write (argument parsing, the step identity, the due
judgement, the status line) for the guard, and keep the command-line entry behind the
same `ranDirectly` check `auto-merge.mjs` uses.

Add `paperwork.mjs` to `scripts/installed-scripts.txt` after `merge-token.mjs`. In
`scripts/next.mjs`, import `paperworkStatus` and print its `.line` right after the
token's line, with the comment `// Then what paperwork waits to land: paperwork.mjs.`
In `scripts/auto-merge.mjs`'s header, replace `(workflow.md, *A session's prose lands as
one pull request*)` with `(workflow.md, *Paperwork waits in one queue and lands about
once a day*)`; change nothing else there.

## Task 2 — `guards/paperwork.test.js`

`// Level: unit` first, then a header comment like `guards/merge-token.test.js`'s. Build
a bare origin and clones with `paperwork.mjs`, `auto-merge.mjs`, `main-status.mjs`,
`pipeline.mjs` and whatever they import copied to `.tropis/scripts/`, and run the
script as a session would. Fake GitHub as `merge-token.test.js` does (a github.com
origin URL, a git shim first on `PATH` sending fetch, ls-remote and push to the bare
repository, a stub `gh` recording its calls and answering the reads). Nothing reaches
the network. The cases, each its own `it`:

1. `status` with no queue prints `Paperwork: nothing queued.`
2. `add` from a worktree with two prose commits (a file under `docs/`) creates the
   queue with both, in order, keeping their author dates; `status` then counts 2.
3. `add` run again with nothing new prints `Paperwork: nothing to add.` and pushes
   nothing (the queue's sha is unchanged).
4. A session that adds a third step after its first two were queued adds only the
   third.
5. Two clones, each with its own step, run `add` at the same time (two child processes
   started together); both steps end on the queue, each once.
6. A step that is not prose (a file the pipeline's plan treats as code in the fixture,
   for example `src/app.js` with a filled `pipeline/unit.sh`) exits 1, names the step,
   and the queue is unchanged.
7. A step that conflicts with a queued step (both change the same line of one file)
   exits 3, names the file, and the queue is unchanged.
8. Steps already on `origin/main` with new hashes (rebase-merged copies: same author
   date, email and subject) are not added again.
9. `status` says `Due:` when the oldest step's author date is 25 hours old
   (`GIT_AUTHOR_DATE`), and not at 23 hours.
10. `land` with a queue behind `origin/main` rebases it, pushes it, opens the pull
    request through `gh api -X POST …/pulls` with the title `paperwork: <n> step(s)`,
    and sets auto-merge by rebase (the stub records `pr merge <N> --auto --rebase`).
11. `land` with a pull request already open opens no second one.
12. `land` with nothing queued prints `Paperwork: nothing to land.` and calls no `gh`
    write.
13. `land` where the queue conflicts with the main branch exits 3, names the file, and
    the queue is unchanged.
14. Every temporary worktree is gone after each command, failures included
    (`git worktree list` shows only the clone's own).

## Task 3 — the workflow text

All edits in `framework/workflow.md`. Keep the line width of the surrounding text.

1. In the gated bullet of *Branching*, replace the sentence fragment
   `There every change, a backlog edit or a plan file included, reaches \`main\` through
   a pull request that merges itself once green:` with `There every change reaches
   \`main\` through a pull request: paperwork through the queue below, and anything
   else through a pull request of its own that merges itself once green:`. In the same
   bullet, replace `Dispatch's move of a backlog item to \`building\` is such a change:
   the dispatching session lands it through its pull request and waits until it has
   merged before the executor starts.` with `Dispatch's move of a backlog item to
   \`building\` is paperwork: the dispatching session lands it through the queue and
   waits until it has merged before the executor starts.`
2. Replace the whole bullet `- **A session's prose lands as one pull request.**` with
   all its sub-bullets, through the end of `- **A session with nobody to give the word
   does not batch.** … as the gated bullet above says.`, with:

```markdown
- **Paperwork waits in one queue and lands about once a day.** On a gated main branch
  each pull request starts the pipeline when it opens, again when it merges, and on the
  push to `main`. So paperwork — a backlog edit, a board refresh, a plan file, a claim,
  a verification record, any prose step — does not land through a pull request of its
  own. Every session, a sprint's team member included, adds it to one queue on
  `origin`, the branch `tropis/paperwork`, and the queue lands through one pull request
  that merges by rebase, so the main branch still keeps one commit per step.
  - **Prose is what the pipeline says it is.** A step is paperwork when
    `node .tropis/scripts/pipeline.mjs plan --base <step>^ --head <step>` prints
    `framework=run` and `skipped` for every other stage. Nothing else decides it, and
    `paperwork.mjs add` asks it of every step. A change under `.claude/`, `.tropis/` or
    the project's tooling that the pipeline counts as framework is paperwork too, and a
    step touching rules, rule additions, framework documents or commands still owes its
    fresh-agent check, written in that step's own commit body.
  - **Make each step in a worktree of your own**, on a branch
    `paperwork/<yyyy-mm-dd>-<slug>` in `../<repo>-paperwork-<slug>`, from `origin/main`
    like any branch. One commit per step, its message saying what the step makes true,
    as a squash message would: it is the commit the main branch will keep. The branch
    itself is never pushed.
  - **Add each step as soon as it is committed:** `node .tropis/scripts/paperwork.mjs
    add`. It puts on the queue every commit of the branch that the queue and the main
    branch do not already hold, and pushes it. A step not yet added is on this machine
    only, so a turn does not end with one.
  - **A step that is not prose leaves the worktree.** `add` refuses it and pushes
    nothing. Cherry-pick that commit onto a branch of its own from `origin/main`, in a
    worktree of its own, then `git reset --hard HEAD~1` in the paperwork worktree, and
    land the step as a plan or a change of its own. Never `git stash`: the stash is
    shared by every worktree of the repository, so another session can take it.
  - **A step that conflicts with the queue is made again on it.** `add` names the
    files and pushes nothing. Start a worktree from `origin/tropis/paperwork`, make the
    step again there, and add it from there.
  - **The queue lands when work waits on it, or once a day.** Land it at once, without
    asking, before anything that needs a queued step on the main branch: a dispatch,
    whose executor starts from `origin/main`; a claim; adding a backlog item to a
    running sprint; a release; a step another session has to read there. Land it too
    when `add`, `paperwork.mjs status` or `/next` says it is due, its oldest step a day
    old, and when the developer says to. Otherwise leave it: what waits lands with the
    next.
  - **Landing is a merge like any other.** Take the merge token (*The merge token*),
    then run `node .tropis/scripts/paperwork.mjs land`. It rebases the queue on
    `origin/main`, pushes it, opens its pull request or finds the one already open, and
    sets it to merge itself by rebase, refusing a pull request that is not prose. Wait
    with `main-status.mjs --pull-request <N>`; when that stops because the branch is
    behind, run `land` again and wait again. Release the token once the wait has
    reported.
  - **When the queue conflicts with the main branch, `land` names the files** and
    pushes nothing. Start a worktree from `origin/tropis/paperwork` on a branch of its
    own, run `git rebase origin/main`, and resolve: in the files every plan touches by
    keeping both sides' additions and rebuilding the board (*Plans that touch the same
    files*); in any other file, have the resolution reviewed. Push it back with
    `git push --force-with-lease=tropis/paperwork:<the commit you started from> origin
    HEAD:tropis/paperwork`, and run `land` again.
  - **A claim enters the queue only under the merge token, and lands at once.** Take
    the token, run the overlap check (*Plans that touch the same files*), commit the
    claim, add it, and land the queue, so every earlier claim is on `main` when the
    check runs.
  - **After it lands, check that it landed as steps.** Note `origin/main` before the
    merge. Afterwards `git log --merges <before>..origin/main` prints nothing, and each
    step's subject appears once in `git log --format=%s <before>..origin/main`. Commits
    other pull requests landed meanwhile appear there too and are not a fault. Once
    every step of a paperwork worktree has landed, remove the worktree and delete its
    branch, as *Merge and clean up* does.
```

3. *Merge and clean up*: replace `rebase — a session's prose batch, *Branching* — is
   never brought up to date that way` with `rebase — the paperwork queue, *Branching* —
   is never brought up to date that way`, and in the same passage replace `and the
   session rebases and pushes the branch and runs it again` with `and the session runs
   \`paperwork.mjs land\` again, which rebases and pushes it, and waits again`. If the
   wording around it differs, make the same two changes of meaning and say so in the
   handover.
4. *Merging*: replace `A session's batch of prose steps lands by rebase too, for the
   same reason, in every project (*Branching*, *A session's prose lands as one pull
   request*).` with `The paperwork queue lands by rebase too, for the same reason, in
   every project (*Branching*, *Paperwork waits in one queue and lands about once a
   day*).`
5. *Delivering a backlog item*, step 2: replace `land the plan, the shaping and the
   move to \`building\` through one pull request, under the merge token. A team member a
   sprint started lands it as its own pull request: it has nobody to give the word a
   batch waits for.` with `commit the plan, the shaping and the move to \`building\` as
   one step, add it to the paperwork queue and land the queue, under the merge token
   (*Branching*, *A claim enters the queue only under the merge token*).` Step 4:
   replace `goes in the session's prose batch, or, with nobody to give the word, in a
   pull request of its own, under the token kept for it.` with `is added to the
   paperwork queue.`
6. Then `grep -n "batch\|the word\|prose/" framework/workflow.md`: every remaining hit
   must be about something other than the old batch (for example *do not batch* in
   *The cycle*). Fix any that is not, in the queue's terms, and list it in the
   handover.

## Task 4 — the other texts and the guard on them

1. `commands/dispatch.md`: replace the paragraph `The executor starts from
   \`origin/main\`. If the plan, or its claim, …; dispatch once it has landed.` with:

   ```markdown
   The executor starts from `origin/main`. If the plan, or its claim, is still in the
   paperwork queue (workflow.md, *Branching*), land the queue first, without asking, and
   dispatch once it has landed.
   ```

2. `templates/README.md`: replace `a session's batch of prose steps lands this way` with
   `the paperwork queue lands this way`, and add after that paragraph:

   ```markdown
   `node .tropis/scripts/paperwork.mjs add` puts a session's paperwork steps, each a
   commit of prose by the pipeline's own plan, on one queue on `origin`, the branch
   `tropis/paperwork`; `paperwork.mjs land` rebases the queue on `main`, opens its pull
   request and sets it to merge itself by rebase; `paperwork.mjs` alone says how many
   steps wait and whether the oldest is a day old, when the queue is due to land
   (`.claude/framework/workflow.md`, *Branching*).
   ```

3. `guards/auto-merge.test.js`, `describe('the workflow tells a session how its prose
   lands', …)`: replace its table and the dispatch test so they assert the new text,
   with this table (the comment above it names the new backlog item as well):

   ```js
   ['the queue on origin', 'adds it to one queue on `origin`, the branch `tropis/paperwork`'],
   ['prose as the pipeline plan says', 'prints `framework=run` and `skipped` for every other stage. Nothing else decides it'],
   ['a worktree of its own', 'on a branch `paperwork/<yyyy-mm-dd>-<slug>` in `../<repo>-paperwork-<slug>`'],
   ['add as soon as committed', '**Add each step as soon as it is committed:**'],
   ['a step that is not prose, by cherry-pick', 'Cherry-pick that commit onto a branch of its own from `origin/main`'],
   ['never the stash', 'Never `git stash`'],
   ['when it lands', 'Land it at once, without asking, before anything that needs a queued step on the main branch'],
   ['once a day', 'its oldest step a day old'],
   ['landing under the token', 'Take the merge token (*The merge token*), then run `node .tropis/scripts/paperwork.mjs land`'],
   ['a claim under the token', '**A claim enters the queue only under the merge token, and lands at once.**'],
   ```

   and the dispatch test asserting `land the queue first, without asking, and dispatch
   once it has landed`. List both changes in the handover as changed assertions.

## Task 5 — the decision and the notes

1. `framework/DECISIONS.md`: append `## FW-103: Paperwork waits in one queue on origin
   and lands about once a day, or at once when work waits on it`, with **Date:**
   2026-12-10 · **Status:** Accepted; built by the backlog item
   `paperwork-lands-once-a-day-unless-work-waits`. Amends FW-076. Then **Decision**
   (the *Chosen* list of *Why*, in prose), **Evidence** (the measurement in the backlog
   item; first-adopter by pseudonym only), **Rejected** (the *Rejected* of *Why*) and
   **Consequences** (the *Consequence* of *Why*, and: a project on an older release
   keeps its sessions' batches until it updates; the queue and a session's own batch
   never meet, since both land prose by rebase). Under FW-076's header add the line
   `**Amended 2026-12-10** — the session's batch and the developer's word give way to
   one queue for every session; FW-103.` in the form its existing amendment line uses.
   If FW-103 is taken when you rebase, take the next number and change every reference.
2. `RELEASES.md`, under `## [Unreleased]`, in the section where workflow changes go
   (follow the file's form): one bullet saying that paperwork from every session,
   a sprint's team members included, now waits in one queue on `origin` and lands
   through one pull request about once a day, or at once before a dispatch, a claim or
   anything else that needs it on the main branch, without asking the developer, with
   `paperwork.mjs add`, `land` and `status`.

## Task 6 — run the checks

Commit, then run, from the worktree:

```bash
bash scripts/check-blueprint.sh --guard paperwork
bash scripts/check-blueprint.sh --guard auto-merge
bash scripts/check-blueprint.sh --guard framework-integrity
bash scripts/check-blueprint.sh --guard installed-files
bash scripts/check-blueprint.sh --guard next-report
bash scripts/check-blueprint.sh
```

All green. Fix what fails, commit again, rerun only what failed, then the whole
self-check once.

## Task 7 — the handover

Append `## Handover report` to this plan, on the branch, with: what was done per task;
every changed assertion; any file outside the File Structure table and why; the
self-check's last line; the named source you worked from, or none; anything you
decided that this plan did not. Commit it. Push the branch. Stop.

## Merge criteria

- `bash scripts/check-blueprint.sh` green on the branch's last commit.
- `git diff --stat origin/main...HEAD` lists only the File Structure table's files and
  those the handover names.
- The fourteen cases of Task 2 exist and pass.

## Traps

- **The self-check reads committed content only.** Commit before every run.
- **`--force-with-lease=<ref>:` with an empty value means "the ref must not exist".**
  That is what the first push of a queue needs; do not drop the lease to make a test
  pass.
- **A temporary worktree must not be left behind**, also when a command fails or the
  process is killed between steps: use `try`/`finally`, and prune stale ones at the
  start of each command (`git worktree prune`).
- **`git cherry-pick` of an empty step stops** with a message rather than failing;
  read its state rather than its exit code alone.
- **Two `add`s at once is the case the lease exists for.** Start the two child
  processes together and assert both steps on the queue; a test that runs them one
  after the other proves nothing.
- **The fixture's pipeline plan needs a filled stage** for a code file to count as
  code: copy how `guards/auto-merge.test.js` builds a commit the plan runs a stage on.
- **Do not touch `.tropis/`**: `npm --prefix .tropis run next` keeps showing the
  installed release's report until a release is installed. Check `next.mjs` by running
  the source from a scratch copy, or through `--guard next-report`.

## Handover report

Executed in the worktree `../tropis-paperwork-exec` on branch
`plan/paperwork-lands-once-a-day`, from `origin/main` at `28ca60c`. Checks ran on git
2.43.0, node v22.23.5, Linux x86_64.

### Task completion

- **Task 1 — done.** `scripts/paperwork.mjs` with `status`, `add` and `land` as the plan's
  contract says; it exports `QUEUE_REF`, `DUE_HOURS`, `MAX_ROUNDS`, `paperworkStatus`,
  `add`, `land`, and the pure parts `parseArgs`, `refRefusal`, `stepIdentity`, `isDue`,
  `ageText`, `statusLine`. `paperwork.mjs` added to `scripts/installed-scripts.txt`
  after `merge-token.mjs`; `scripts/next.mjs` prints `paperworkStatus(root).line` after
  the token's line with the comment the plan gives; the header of
  `scripts/auto-merge.mjs` names the new workflow bullet, nothing else changed there.
- **Task 2 — done.** `guards/paperwork.test.js`: the fourteen cases, each its own `it`
  numbered 1 to 14, plus three cases of the pure parts, one for `land` where origin is
  not on GitHub and one for no origin (19 in all). Case 5 starts both `add`s together
  with a half-second pre-receive hook on the bare origin, as the merge-token guard does.
  Case 8 was checked to fail with the identity filter removed (a throwaway commit, then
  dropped): `Tests: 1 failed, 18 passed`.
- **Task 3 — done**, the six edits of `framework/workflow.md`. The *Merge and clean up*
  and *Delivering a backlog item* passages matched the plan's wording. The step 6 grep
  leaves three hits, none about the old batch: line 125 (*"and also"*), 704 (*do not
  batch* in *The cycle*) and 775 (*was a*).
- **Task 4 — done.** `commands/dispatch.md`, `templates/README.md` and the workflow-text
  block of `guards/auto-merge.test.js` as given.
- **Task 5 — done.** FW-103 appended to `framework/DECISIONS.md` (the number was free),
  with the amendment line under FW-076; one bullet in `RELEASES.md` under
  *What you can now do*.
- **Task 6 — done**, results below.
- **Task 7 — this report.** Branch pushed; no pull request opened, `feature-catalog.yaml`
  untouched, nothing merged, the merge token not taken.

### Verification results

From the branch at `554e8bd`, before this report was committed:

```
$ bash scripts/check-blueprint.sh --guard paperwork
Tests:       19 passed, 19 total
Guard paperwork passed against a clean composed project.
$ bash scripts/check-blueprint.sh --guard auto-merge
Guard auto-merge passed against a clean composed project.
$ bash scripts/check-blueprint.sh --guard framework-integrity
Guard framework-integrity passed against a clean composed project.
$ bash scripts/check-blueprint.sh --guard installed-files
Guard installed-files passed against a clean composed project.
$ bash scripts/check-blueprint.sh --guard next-report
Tests:       40 passed, 40 total
Guard next-report passed against a clean composed project.
$ bash scripts/check-blueprint.sh --guard release
Guard release passed against a clean composed project.
$ bash scripts/check-blueprint.sh
Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.
```

The first full self-check, at `49302d1`, failed one case:
`guards/release.test.js` › *release and refresh-board use a pull request on a gated
main*, because my first rewording of `commands/refresh-board.md` dropped the words
`merges itself`. The rewording at `554e8bd` keeps them (the queue "lands through a pull
request that merges itself"), and the guard and the whole self-check then passed. The
self-check's result on this report's own commit is given in the executor's reply.

### Scope

```
 RELEASES.md                   |   1 +
 commands/dispatch.md          |   7 +-
 commands/refresh-board.md     |  12 +-
 docs/backlog-board/BOARD.md   |   8 +-
 framework/DECISIONS.md        |  47 ++++
 framework/workflow.md         | 149 +++++++------
 guards/auto-merge.test.js     |  27 +--
 guards/next-report.test.js    |  11 +-
 guards/paperwork.test.js      | 455 +++++++++++++++++++++++++++++++++++++++
 scripts/auto-merge.mjs        |   4 +-
 scripts/installed-scripts.txt |   1 +
 scripts/next.mjs              |   3 +
 scripts/paperwork.mjs         | 487 ++++++++++++++++++++++++++++++++++++++++++
 templates/README.md           |   9 +-
```

plus this plan file. Outside the File Structure table:

- `guards/next-report.test.js` — `next.mjs` now imports `paperwork.mjs`, which imports
  `auto-merge.mjs` and `pipeline.mjs`, so the staged report copies those three too, and
  the two expected reports gain the queue's line after the token's
  (`Paperwork: could not read the queue — no remote named origin.` with no origin;
  `Paperwork: nothing queued.` in the red-main case, whose git shim already sends
  ls-remote to an empty repository). **Changed assertions:** `EXPECTED_WITHOUT_BANDS`
  and the red-main case's first lines (`slice(0, 6)` became `slice(0, 7)`).
- `commands/refresh-board.md` — step 6 told a session to add `bands.yaml` "where this
  session is collecting its prose on one branch, as one more step on it", the batch the
  queue replaces. It now says the file is a step added to the paperwork queue on a gated
  main. Found by grepping the source for the batch beyond `workflow.md`.

`docs/backlog-board/BOARD.md` is in the table as the specifying session's: the
repository's commit hook rebuilt it when the guard gained its `covers unit:` tags, so
criteria 1 to 3 of the backlog item now read `unit` there. Left as the hook wrote it.

**Changed assertions in `guards/auto-merge.test.js`**, as Task 4 asked: the ten-row
table of the workflow-text block replaced by the plan's ten rows, and the dispatch test
(renamed *has dispatch land the queue first*) now asserts `land the queue first, without
asking, and dispatch once it has landed`. The comment above it names both backlog items.

### Judgment calls

- **"step(s)" is written as a plural**: `1 step`, `2 steps`, in the status line, the
  `added` line and the pull request title (`paperwork: 1 step`).
- **Ages** read `<n> h` or `<n> min`, as the merge token's line does.
- **`status` with no queue fetches nothing**: it reads `ls-remote` only, so `/next`
  costs one round trip when nothing is queued, and the red-main case of the next-report
  guard, whose shim rewrites only ls-remote, never reaches the network. `add` and `land`
  always fetch the main branch.
- **`status` exits 2** (with its line) when the queue cannot be read; `paperworkStatus`
  never throws and returns `state: 'unknown'` then.
- **The queue's steps** are counted less any whose identity the main branch carries since
  the two parted, so a queue branch left behind after a rebase merge (where head branches
  are not deleted automatically) does not count landed steps again. `land` relies on
  `git rebase` dropping those.
- **A merge commit among a session's steps is refused** with exit 1 (`is a merge commit,
  not a step`): cherry-picking it would need a mainline the contract does not give.
- **An empty step after cherry-pick** is detected by `CHERRY_PICK_HEAD` present with no
  unmerged files, then `git cherry-pick --skip`. When every step comes out empty, `add`
  prints `nothing to add` and pushes nothing.
- **The lease-lost detection** also accepts `non-fast-forward` besides the merge token's
  `stale info|already exists|fetch first`.
- **`land`'s conflict line** gives `git worktree add -b <branch> ../<repo>-paperwork-rebase
  origin/tropis/paperwork`, then the rebase, then
  `git push --force-with-lease=tropis/paperwork:<tip> origin HEAD:tropis/paperwork`,
  with the tip filled in.
- **Coverage tags**: `covers unit:` #1 on cases 5 and 6, #2 on cases 10 and 13, #3 on
  case 9 (the status half of that criterion). Criterion 4 and the workflow half of 3 are
  text, asserted by the auto-merge guard's block, and left untagged.
- **Source:** written against this repository's own `merge-token.mjs`, `auto-merge.mjs`
  and `guards/merge-token.test.js` (their lease, shim and stub patterns); no outside
  source.

### What the plan got wrong

- It listed no change to `guards/next-report.test.js`, which stages `next.mjs` with its
  imports and holds its exact output; adding the import makes both change (above).
- It missed `commands/refresh-board.md` step 6, which still named the session's batch.
- Nothing else: every passage it quoted matched the source.

### Outstanding

- The fresh-agent check of the workflow change, owed by the specifying session.
- A step pushed to the queue after GitHub has merged its pull request and before the
  head branch is deleted is lost from `origin` with the branch. It is still on the
  session's branch, and a later `add` from there puts it back, since `add` looks at every
  commit the main branch and the queue do not hold; the workflow does not say to run
  `add` again after a landing. Worth a sentence or a check in a later item if it is seen.
- Nothing was run against a real GitHub repository: every `gh` answer in the guard is a
  stub's.

## Review record

### Checks re-run

- `bash scripts/check-blueprint.sh` at `411fc88`: failed once in the clean baseline, on
  `stage-lock.mjs run › 2. two runs started together never overlap their commands`, with
  `could not reach the lock: fatal: bad object …` from one of the two runs. Nothing in
  this diff touches the stage lock; the run shared the machine with a fresh-agent probe.
  At `397c03c` (the reviewer's one-clause fix on top, no script changed) the whole
  self-check passed: `Self-check passed: every guard caught its defect, the clean
  baseline passed, and the framework repository's own guards passed.` (git 2.43, node
  v22, Linux x86_64, a Claude Code cloud session). A check that passes on a rerun is a
  bug: reported to the sprint for a backlog item of its own.
- Re-broken: a throwaway commit skipping the prose refusal in `add`:
  `bash scripts/check-blueprint.sh --guard paperwork` gave `Tests: 2 failed, 17 passed,
  19 total`; dropped, then `Tests: 19 passed, 19 total`. The executor re-broke the
  identity filter (case 8) the same way.
- Scope: `git diff --stat origin/main...HEAD` lists the File Structure table's files plus
  `guards/next-report.test.js` and `commands/refresh-board.md`, which the handover names
  and explains (the report now imports the queue's status; the bands step still named
  the old batch).
- Read `scripts/paperwork.mjs` whole: leases on every push, temporary worktrees removed
  in `finally`, REST only for GitHub, the rebase merge through `autoMerge`.

### Found

Public exposure: the diff was read for names, paths and hosts; nothing.

- Fresh-agent check of the new *Branching* bullets (a general-purpose subagent of Claude
  Code 2.1.341, Opus 5.5, the session model, since `dispatch.mjs --tier Large` names no
  pick in this container; Linux x86_64; given only a `git archive` export of `411fc88`
  without this plan, and an invented sprint session holding a backlog idea, a
  verification record and a claim to dispatch). It added both steps to the queue with
  `paperwork.mjs add`, opened no pull request of its own, took the token before the
  claim, landed the queue without asking before dispatching, and handled refusals and
  conflicts as the bullets say. It found that `plan-overlap.mjs --claim` reads the
  working tree, so a paperwork worktree made earlier in a sitting misses claims landed
  since. **Fixed by the reviewer** in `docs(workflow): a claim's overlap check runs on a
  worktree brought up to date with main`: one clause, understood and mechanical.
- The probe's other notes: the command files (`idea`, `manual-check`, `feature`) say
  "commit" without naming the queue, as they never named the batch, and defer to
  *Branching*; the sprint brief's "land your own pull requests" still holds for the
  plan's pull request. No change.
- The executor's gap: a step pushed to the queue in the moment between GitHub merging the
  queue's pull request and deleting its branch leaves origin with the branch. It stays on
  the session's paperwork branch, and that session's next `add` puts it back, since it
  is on neither the queue nor the main branch; the cleanup bullet removes a paperwork
  worktree only once every step has landed.

### Outstanding disposition

- Fresh-agent check: done, above.
- The stage-lock race seen once in the clean baseline: reported to the sprint to capture
  as a backlog item with both runs.
- The lost-step window: dropped, covered as above.
- Nothing ran against real GitHub: the first real landing through the queue is the live
  check, after a release installs it.
- Catalog and board moves: done by the reviewer in the merge.
- No manual check: nothing has a screen.

- On the pull request's runner case 2 failed: its git printed the author date as `Z`
  where git 2.43 prints `+00:00`. **Fixed by the reviewer** in `test(paperwork): compare
  a queued step's author date as an instant`; test-only and mechanical, the script
  compares dates from one git and parses them with `Date.parse`.
- At the merge's rebase FW-103 and FW-104 had been taken by sibling plans, so the
  decision is FW-105; its references in the decision record, the script header, the
  release notes and the catalog comment were renumbered. This plan's text keeps FW-103.

### Learnings routed

None beyond the workflow fix above, which is itself the routing: the gap was in the
clause this plan wrote.

### Merged because

Every criterion has its text or its test, the new guard goes red without the prose
refusal and the identity filter, and the fresh-agent check followed the new bullets once
the claim's base was named.
