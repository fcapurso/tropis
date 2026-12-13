# A project can keep its repository on any git host — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the workflow's core (the merge step, the reminder that fires before a merge,
the backlog report's view of work in flight, the prerequisite check) works on any git
host, and every part of Tropis that still needs GitHub is listed with why, in a guard
that fails when a new one appears unlisted.

**Backlog item:** `project-chooses-its-repository-host` in `feature-catalog.yaml` (type
feature). No spec: the backlog item and this plan. Its acceptance criteria were
rewritten at claim (below, *Why*); the catalog holds the rewritten ones.

**One plan:** what becomes true is one sentence — a project on a host other than GitHub
gets the core workflow, and what still needs GitHub is listed and checked.

**Model tier: Medium.** Text changes are given verbatim; code changes are specified by
behaviour against named functions, with the test cases spelled out.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped` and merges. Stop after Task 7. Do not open a
pull request, edit `feature-catalog.yaml` or merge.

**Merges after:** plain-english-requests-reach-the-right-command

**Fresh-agent check owed:** `framework/workflow.md` changes what an agent is told about
merging. The specifying session runs it at review. **No manual check is owed:** nothing
has a screen.

## Why

The item was shaped on 2026-10-17, when three places assumed GitHub: the workflow's
merge command, the merge-time hook (keyed on `gh pr merge`) and `/next`'s list of open
pull requests. Since then Tropis built its gated main branch, auto-merge, the merge
token's staleness check, the paperwork queue's pull request, `main-status.mjs` and the
pipeline on GitHub. Two criteria as shaped ("gh is named only by the commands that send
changes back to the framework"; "a wiring file for each host") would need all of that
rebuilt for a second host, several plans, with no GitLab project here to test against.

**Chosen (put to the developer as a decision card at claim, recommended option, work
continued on it):** a host-neutral core, plus a list. The merge step is described
without a host and its commands sit in a project-owned block that setup fills for the
project's host; the merge reminder fires on the merge token's `take`, which every merge
runs first on every host; `/next`'s report lists plan branches on `origin` through git;
the prerequisite check needs git and calls gh optional. Every other GitHub dependency is
listed in a new guard with the reason it is GitHub-only and what it does elsewhere, and
the guard fails on any shipped file that names `gh` unlisted. Wiring the pipeline for
GitLab becomes its own backlog item.

**The trigger is the merge token's `take`, not a git step.** The shaping proposed
`git worktree remove` or `git branch -D plan/…`, but in a cloud session the plan's
worktree is still in use while the pull request merges itself, and the merge sequence
there deletes no local branch before it. Every merge, on every host and from every
session, takes the token first (*The merge token*), so the reminder fires there. It
fires only for a plan's branch: a claim or the paperwork queue also takes the token,
and "what did this plan teach" is wrong for them.

**Rejected:** keeping `gh pr merge` as a second trigger (it double-fires on GitHub and
adds nothing the take does not); a `"host"` key in `.tropis/project.json` (nothing would
read it: the block holds the commands, and `main-status.mjs`, `paperwork.mjs` and
`sprint.mjs` already tell GitHub from `origin`'s URL); a GitLab CI wiring file written
here untested.

## What the specifying session verified on 2026-12-13, against `origin/main` at `5d9ec78`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- `scripts/capture-at-merge.sh` line 31 matches `gh pr merge` at command position with
  `command-at-position.py`; `templates/settings.json` wires it with
  `"if": "Bash(gh pr merge *)"`. `guards/take-version.test.js` line 699 asserts that `if`.
- `guards/rule-delivery.test.js` runs the hook installed at `.tropis/hooks/`, so it runs
  against the composed project (`check-blueprint.sh --guard rule-delivery`), and its
  `describe('capture-at-merge fires on a plan merge and stays silent otherwise')` and
  `describe('capture-at-merge lists the ids the plan delivers')` feed it `gh pr merge`
  commands. Line ~495 asserts the commit check's gated message contains
  `gh pr merge <N> --auto --squash`.
- `scripts/next.mjs` prints three status lines (`mainStatus`, `tokenStatus`,
  `paperworkStatus`) and needs no `gh` to run: `main-status.mjs` answers
  `gh is not installed` or `origin is not on GitHub` as "could not tell".
- `commands/next.md` asks the agent to run
  `gh api 'repos/{owner}/{repo}/pulls?state=open&per_page=100' …`.
- `scripts/check-prerequisites.sh` lines 72-76 report gh as "used by the merge steps".
- `scripts/framework-commit-check.sh` line 158 tells a gated project to run
  `gh pr merge <N> --auto --squash`.
- `commands/bootstrap.md` *Stage 3b — The pipeline* already asks where the repository
  is hosted.
- `scripts/take-version.mjs` carries `<!-- project-owned: begin <name> … -->` blocks in
  any shipped file (`carryFillIns`), not only commands, so a block in
  `framework/workflow.md` is kept across updates.
- `glab mr merge` (GitLab's CLI, its docs page `docs/source/mr/merge.md` on gitlab.com,
  read 2026-12-13) takes `--squash`, `--squash-message`, `--remove-source-branch`,
  `--auto-merge` (default true while a pipeline runs) and `--yes`.
- Shipped files that name `gh` as a word (`grep -rlP '\bgh\b(?![-.])'` over `scripts`,
  `commands`, `framework`, `rules`, `templates`, less `package-lock.json` files):
  `commands/{bootstrap,flush-upstream,next,release,update}.md`,
  `framework/{DECISIONS,workflow}.md`, `scripts/{auto-merge,ci-minutes,closing-issues,
  main-status,merge-token,paperwork,pipeline,sprint,stage-lock,team-member-cli}.mjs`,
  `scripts/{capture-at-merge,check-prerequisites,framework-commit-check,submit-upstream}.sh`,
  `templates/README.md`, `templates/one-test-caller.yml`, `templates/staging-caller.yml`,
  `templates/settings.json`. `templates/github/*` are GitHub Actions files.

## Delivers

project-chooses-its-repository-host

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-repo-host-exec -b plan/project-chooses-its-repository-host origin/main` |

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
- **Run the changed guard red first where a task says so**, and record the red run in
  the handover.

## File Structure

| File | Change |
|---|---|
| `scripts/capture-at-merge.sh` | fires on `merge-token.mjs take` for a plan branch, not on `gh pr merge` |
| `templates/settings.json` | the hook's `if` removed |
| `guards/rule-delivery.test.js` | **changes** the capture-at-merge cases to the take and adds the no-gh and claim cases, and the commit check's gated-message assertion; stops holding: the merge reminder fires on `gh pr merge`, and the gated commit message names `gh pr merge <N> --auto --squash`; allowed by: criterion 3 (and criterion 2 for the commit message) |
| `guards/take-version.test.js` | **changes** the one `if` assertion; stops holding: the capture-at-merge hook carries `if: Bash(gh pr merge *)`; allowed by: criterion 3 |
| `scripts/next.mjs` | a fourth status line: plan branches on `origin`, through git |
| `commands/next.md` | lists in-flight work with git, not `gh api` |
| `guards/next-report.test.js` | **changes**: adds the plan-branch cases, and the report's expected opening gains a fourth status line; stops holding: the report opens with three status lines; allowed by: criterion 4 (mark corrected at review from adapts) |
| `framework/workflow.md` | *Merge and clean up* host-neutral, its commands in a `merge` block, the GitHub specifics under `### On GitHub` |
| `commands/bootstrap.md` | Stage 3b writes the `merge` block for the project's host |
| `scripts/framework-commit-check.sh` | the gated message names no host command |
| `scripts/check-prerequisites.sh` | gh optional, for GitHub and the flush |
| `README.md` | the gh prerequisite line |
| `guards/host-neutral.test.js` | new: the GitHub-only list and the check on it |
| `scripts/plan-branches.mjs` | new: the plan-branches line, kept out of `next.mjs` (added at review: `next.mjs` may run no process) |
| `scripts/installed-scripts.txt` | ships `plan-branches.mjs` (added at review) |
| `guards/release.test.js` | **changes** the `/next` half of `lists open pull requests through the REST pulls route`; stops holding: `/next` lists open pull requests through `gh api`; allowed by: criterion 4 (added at review) |
| `guards/set-up-project.test.js` | **adapts**: lists `.claude/framework/workflow.md` among files with project-owned blocks (added at review) |
| `framework/DECISIONS.md` | FW-118 |
| `RELEASES.md` | a by-hand step and bullets under `## [Unreleased]` |
| `feature-catalog.yaml` | criteria rewritten and the item moved to `building` (claim), then `shipped`; a new idea `pipeline-runs-on-gitlab` (the specifying session) |
| `docs/backlog-board/bands.yaml` | the new idea's band row; the item's seen status (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt with those moves (the specifying session) |
| `docs/superpowers/plans/2026-12-13-project-chooses-its-repository-host.md` | this plan; the handover report; the review record |

## Task 1 — the merge reminder fires on the token's take

**`scripts/capture-at-merge.sh`.** Replace the match on line 31 and the comment above it.
The hook fires when the command runs `merge-token.mjs take` at command position **and**
the branch it takes for is a plan branch:

1. Match with `command-at-position.py` against both `'node .tropis/scripts/merge-token.mjs take'`
   and `'node scripts/merge-token.mjs take'` (the second is how this repository's own
   source is run in tests). No match: `exit 0`.
2. The holder: if the command carries `--holder <name>` or `--holder=<name>`, that name
   (a bash `[[ =~ ]]` on the command text is enough: `--holder[= ]+([^ ;&|]+)`);
   otherwise `git rev-parse --abbrev-ref HEAD`. If it does not start with `plan/`,
   `exit 0`.
3. Print the same reply as today, but its first line reads
   `Taking the merge token for a plan — what did it teach, and what did it build?`
   and the last bullet's "BEFORE this merge" stays.
4. The Delivers block uses that holder as `branch` (today it reads the checked-out
   branch). Keep `plans_dir` from the project root as today.

Update the header comment: the hook fires on the merge token's take, which every merge
runs first on every host, so it fires where the merge happens in a browser too; the
`if` is gone and the script decides alone.

**`templates/settings.json`.** Remove the `"if": "Bash(gh pr merge *)"` line of the
capture-at-merge hook (and the comma it leaves).

**`guards/take-version.test.js`.** Line 699: change
`expect(afterBash[0].hooks[1].if).toBe('Bash(gh pr merge *)');` to
`expect(afterBash[0].hooks[2].if).toBe('Bash(git commit *)');`, which still proves an
`if` is carried through the merge.

**`guards/rule-delivery.test.js`.** Adapt the two capture-at-merge `describe`s:

- `runMergeHook` gains an optional `cwd`. Every case that fed `gh pr merge …` now feeds
  `node .tropis/scripts/merge-token.mjs take --holder plan/some-plan` (the Delivers cases
  use the plan branch their fixture names), keeping each case's purpose and renaming it
  to match (`emits the routing questions for gh pr merge` →
  `emits the routing questions when a plan takes the merge token`, and so on). The
  "only mentions" cases mention `merge-token.mjs take` in a grep and in a commit message.
- New cases, each tagged `// covers unit: project-chooses-its-repository-host#3`:
  1. **No gh.** Run the hook with `PATH` set to a temp folder holding only symlinks to
     `bash`, `git`, `python3`, `node`, `dirname`, `cat` (resolve each with
     `command -v` once, as other guards here do), for
     `node .tropis/scripts/merge-token.mjs take --once --holder plan/x`: it says
     `Learnings routed`. Assert `gh` is not on that `PATH` first.
  2. **A wake's command.** `cd ../tropis-x && node .tropis/scripts/merge-token.mjs take --once --holder plan/x`
     fires.
  3. **Not a plan.** `node .tropis/scripts/merge-token.mjs take --holder tropis/paperwork`
     and `… take --holder paperwork/2026-12-13-x` print nothing.
  4. **Release is not take.** `node .tropis/scripts/merge-token.mjs release --holder plan/x`
     prints nothing.
  5. **gh pr merge no longer fires.** `gh pr merge 21 --squash` prints nothing (this is
     the reverted trigger going quiet).
- The cross-tool case (`capture-at-merge sends the same reply with and without Claude
  Code`, ~line 288) uses the take command.

**Red first:** commit the guard changes alone, run
`bash scripts/check-blueprint.sh --guard rule-delivery`, and record which cases fail
(expect the take cases to fail and case 5 to fail); then commit the hook and settings
and run it green.

## Task 2 — the backlog report lists plan branches through git

**`scripts/next.mjs`.** After the paperwork line, print one more line, built by a
function `planBranchesLine(root)` defined in `next.mjs`:

- Run `git ls-remote --heads origin 'refs/heads/plan/*'` in `root` (spawnSync, 20 s
  timeout, `encoding: 'utf8'`).
- Exit 0 with no lines: `Plan branches on origin: none.`
- Exit 0 with lines: `Plan branches on origin: <names without refs/heads/, sorted, comma-separated>.`
- Anything else (no `origin`, a network error, a timeout):
  `Plan branches on origin: could not tell (<first line of stderr, or the error>).`

Update the file's header comment where it lists what the report prints. A branch
merged on a host that deletes merged branches is gone; one left behind is in flight or
was never deleted, and either is worth a look, which is what the line is for.

**`commands/next.md`.** Replace the paragraph `Its second line says who holds…`'s
follow-on: after the token paragraph, add

```
Its fourth line lists the plan branches on `origin`, read through git alone, so it
answers on any host. A plan branch whose backlog item is not `building` is the finding
below.
```

and change the code block to

```bash
git status
git worktree list
```

Delete the paragraph that begins `The pull requests are listed through GitHub's REST
interface`. Change `Report anything in flight in the repository that the backlog does
not show.` to `Report anything in flight in the repository — a plan branch, a worktree,
uncommitted work — that the backlog does not show.`

**`guards/next-report.test.js`.** Adapt any assertion that counts or positions the
status lines (the report's sections keep their order after the fourth line). Add cases,
tagged `// covers unit: project-chooses-its-repository-host#4`, using a bare repository
as `origin` the way the guard's existing token and paperwork cases build one:

1. With `plan/a` and `plan/b` pushed and `main` pushed: the line is
   `Plan branches on origin: plan/a, plan/b.`
2. With none: `Plan branches on origin: none.`
3. With no `origin` remote: the line starts `Plan branches on origin: could not tell (`
   and the report still exits 0.
4. Run with a `PATH` holding no `gh` (as Task 1, case 1): exit 0 and all four lines print.

## Task 3 — the workflow's merge step names no host

**`framework/workflow.md`**, section `## Merge and clean up — in this order`. Replace
from that heading down to (not including) the paragraph that begins
`**The sequence ends by waiting for the run the merge started on the main branch.**`
with:

````markdown
## Merge and clean up — in this order

Release the plan's branch from its worktree, delete the local branch, then squash-merge
the pull or merge request with an explicit subject and body and delete the remote
branch. Then pull `main` and wait for the run the merge started there. The order
matters: a host's command that deletes the local branch while merging fails while a
worktree still holds it, and may then abandon the remote deletion too, leaving an
orphaned branch on the server.

The commands are the project's own, written by setup for its host, in the block below.
The subject is `<type>(<scope>): <net functional gain>` and the body says what is now
true that was not before (*Merging*). Where the host has no command-line tool, the
block says to merge on the website: choose squash, paste the subject and body, and tick
the option that deletes the source branch.

<!-- project-owned: begin merge — this project's commands to squash-merge a plan's pull or merge request and delete its branches. Setup writes them for the project's host; GitHub's are the default. -->
```bash
git worktree remove --force ../<repo>-<id>   # release the branch first
git branch -D plan/<id>-<slug>
gh pr merge <N> --squash --delete-branch \
  --subject "<type>(<scope>): <net functional gain>" \
  --body "<intent — what is now true that was not before>"
git checkout main && git pull origin main
node .tropis/scripts/main-status.mjs --wait HEAD   # the run this merge started
```
<!-- project-owned: end -->

`--force` is required, not optional: a plan worktree accumulates untracked files —
dependency directories, tool caches — and plain `git worktree remove` refuses while they
are present. That refusal is what makes a merge command that deletes the branch abandon
the remote deletion and leave an orphaned branch behind.

The merge token is taken before this, on every host (*The merge token*), and taking it
for a plan's branch is when the reminder of what the review record owes appears.

### On GitHub

Tropis's gate, auto-merge, `main-status.mjs` and the cloud-session route below exist
only on GitHub today. Elsewhere, `main-status.mjs` says it could not tell, and the
project's own CI and host settings stand in for them.
````

Then keep, under `### On GitHub` and unchanged, the paragraphs that followed the old
code block from `**Where the main branch is gated, the merge is` through the end of the
`**Where \`gh pr\` is refused.**` paragraph, except the old `--force` paragraph (now
above). Leave every other section of the file as it is.

**`commands/bootstrap.md`**, *Stage 3b — The pipeline*. After the first paragraph (the
one ending `is not public.`), insert:

```markdown
**The merge commands.** From the host's answer, write the project's merge commands into
the `merge` block of `.claude/framework/workflow.md` (*Merge and clean up*); later
updates keep them. On GitHub, leave the block as shipped. On GitLab, replace its
`gh pr merge …` lines with
`glab mr merge <N> --squash --remove-source-branch --yes --squash-message "<subject>"$'\n\n'"<body>"`,
and the last line with the command that waits for the project's CI, or none. On a host
with no command-line tool, such as Bitbucket, replace the code block with one sentence:
`Merge on the website: choose squash, paste the subject and body, and tick the option
that deletes the source branch.` keeping its first two lines and `git checkout main &&
git pull origin main` as a code block before it. Show the block and commit it with the
setup.
```

**`scripts/framework-commit-check.sh`**, the gated message (~line 156-160). Replace the
three lines from `nothing reaches main except through a pull request` to `which waits
until it has merged and says whether main is green.` with:

```
nothing reaches main except through a pull or merge request (workflow.md, Branching).
Commit on a branch, push it, open the request, and set it to merge itself once green
with an explicit subject and body (workflow.md, Merge and clean up).
```

Keep the heredoc's first line (`This project's main branch is gated: …`) as it is.

**`guards/rule-delivery.test.js`**, the commit check's gated-message assertion (~line
495, `expect(said).toContain('gh pr merge <N> --auto --squash');`): change to
`expect(said).toContain('set it to merge itself once green');`.

## Task 4 — the prerequisite check and the README

**`scripts/check-prerequisites.sh`** lines 72-76:

```bash
if command -v gh >/dev/null 2>&1; then
  ok gh "$(gh --version | head -1 | awk '{print $3}')  — optional: on GitHub, and to send changes to the framework"
else
  warn gh "not found; needed only on GitHub and by /flush-upstream, everything else works without"
fi
```

Git stays a required check (it is already one; confirm, and say so in the handover).
No guard asserts the gh line's wording (`guards/check-prerequisites.test.js` does not name gh).

**`README.md`** line 68-69, the gh bullet, becomes:

```markdown
- **Optional: the `gh` command.** On GitHub, the merge steps and the pipeline's status
  use it, and `/flush-upstream` uses it on any host; git alone runs everything else.
```

## Task 5 — the GitHub-only list and its guard

Create `guards/host-neutral.test.js` (Jest, ES module like its neighbours). It runs in
the export (`--guard host-neutral`), reading the source folders beside it.

1. **Scanned:** every file under `scripts/`, `commands/`, `framework/`, `rules/` and
   `templates/`, recursively, except `framework/DECISIONS.md` (a record of decisions,
   not instructions) and any `package-lock.json`.
2. **Names gh:** a line matches `/\bgh\b(?![-.])/`.
3. **The list:** a `const GITHUB_ONLY` object, path (or a folder prefix ending in `/`)
   to its reason. Exactly these, each reason saying what it needs GitHub for and what
   happens elsewhere:

   | Path | Reason |
   |---|---|
   | `templates/github/` | GitHub Actions wiring; another host's wiring is the idea pipeline-runs-on-gitlab |
   | `templates/one-test-caller.yml` | a GitHub Actions caller |
   | `templates/staging-caller.yml` | a GitHub Actions caller |
   | `templates/README.md` | the operator guide's GitHub sections: rulesets, Actions, auto-merge |
   | `framework/workflow.md` | its *On GitHub* parts and the default `merge` block; the merge step itself names no host (checked below) |
   | `commands/bootstrap.md` | prints GitHub's rulesets for the gate; other hosts record why they are ungated |
   | `commands/update.md` | prints GitHub's release-tag ruleset |
   | `commands/release.md` | finds and waits for the GitHub Actions staging run; releases are wired only for GitHub |
   | `commands/flush-upstream.md` | the framework's own repository is on GitHub, whatever the project's host |
   | `scripts/submit-upstream.sh` | the same |
   | `scripts/auto-merge.mjs` | GitHub's auto-merge; elsewhere the `merge` block's command merges |
   | `scripts/main-status.mjs` | reads GitHub Actions runs; elsewhere it says it could not tell |
   | `scripts/merge-token.mjs` | asks GitHub whether the holder's pull request is open; elsewhere staleness is judged from pushes alone |
   | `scripts/paperwork.mjs` | opens the queue's pull request on GitHub; elsewhere it says to open it by hand |
   | `scripts/pipeline.mjs` | its `host` step reads GitHub's rulesets and passed runs; its stage logic is host-neutral |
   | `scripts/stage-lock.mjs` | re-runs GitHub Actions runs it held back |
   | `scripts/sprint.mjs` | lists open pull requests only when `origin` is on GitHub |
   | `scripts/ci-minutes.mjs` | counts GitHub Actions minutes |
   | `scripts/closing-issues.mjs` | GitHub's issue-closing keywords |
   | `scripts/team-member-cli.mjs` | lets a team member run gh where it is installed |
   | `scripts/check-prerequisites.sh` | reports gh as optional |

4. **Tests:**
   - `every file that names gh is on the GitHub-only list` — collect the scanned files
     that match and are not covered by `GITHUB_ONLY`; expect `[]`. Tag
     `// covers unit: project-chooses-its-repository-host#6`.
   - `every entry on the list still names gh or holds GitHub wiring` — each listed path
     exists; a file entry (not a folder) still names gh, so the list cannot hold stale
     entries. Tag `#8`.
   - `the merge step names no host outside its block` — in `framework/workflow.md`, take
     the text from `## Merge and clean up` to `### On GitHub`, remove the `merge`
     project-owned block (from `<!-- project-owned: begin merge` to the next
     `<!-- project-owned: end -->`), and expect no `gh` and no `GitHub`. Also expect the
     block to exist there. Tags `#2` and `#6`.
   - `the merge reminder does not key on a host command` — `scripts/capture-at-merge.sh`
     and `templates/settings.json` do not contain `gh pr merge`. Tag `#3`.
   - `the backlog report's command names no host tool` — `commands/next.md` does not
     name gh. Tag `#4`.
   - `bootstrap writes the merge block for the project's host` — `commands/bootstrap.md`
     contains `glab mr merge` and `Merge on the website`. Tag `#1`.

**Red first:** with the guard committed but Task 3's workflow change reverted in a
throwaway commit, `the merge step names no host outside its block` fails; record it and
drop the throwaway commit.

Running the first test on the tree before Tasks 1-4 would list `commands/next.md`,
`scripts/capture-at-merge.sh`, `scripts/framework-commit-check.sh` and
`templates/settings.json`; after them it lists none. If it lists anything else, a
shipped file names gh that this plan missed: add it to the list with a true reason and
say so in the handover.

## Task 6 — the documents

**`framework/DECISIONS.md`.** Append, after the last entry, `## FW-118: A project keeps
its repository on any git host; what needs GitHub is listed` in the shape of FW-115:
the date 2026-12-13, the context (the item shaped in October against three GitHub
uses, Tropis built more on GitHub since), the decision (the host-neutral core of
*Why*, the reminder on the token's take, the `merge` block, the list in
`guards/host-neutral.test.js`), the alternatives rejected (*Why*) and the consequence
(a GitLab project gets the core but no pipeline wiring until pipeline-runs-on-gitlab;
`main-status.mjs` says "could not tell" there). If FW-118 is taken when you rebase,
take the next free number.

**`RELEASES.md`**, under `## [Unreleased]`, replacing `_Nothing yet._` if it is still
there (otherwise add to the sections present):

```markdown
### What to do by hand

**1. If your repository is not on GitHub, write your merge commands.** `/update` adds a
`merge` block to `.claude/framework/workflow.md` holding GitHub's commands. Replace
them with your host's, as `/bootstrap`'s *The merge commands* shows; updates keep what
you write there.

### What you can now do

- **Your repository can live on any git host.** The merge step names no host, its
  commands are your own, and setup writes them for GitHub, GitLab or a host where you
  merge on the website.
- **The reminder of what a plan taught appears on every host.** It fires when a plan
  takes the merge token, which every merge does first, so it reaches a merge done in a
  browser too.
- **`/next` lists the plan branches on your remote with git alone**, so it shows work
  in flight on any host and without `gh`.
```

## Task 7 — verification, then the handover report

Commit after each task, then:

1. `git diff --stat origin/main...HEAD` lists only the files in *File Structure*, less
   those the specifying session changes.
2. `bash scripts/check-blueprint.sh --guard rule-delivery`, `--guard next-report`,
   `--guard host-neutral`, `--guard take-version` and `--guard framework-integrity`
   pass, from committed `HEAD`.
3. `bash scripts/check-blueprint.sh` passes, on committed content (about 8 minutes).
4. `npm --prefix .tropis test` passes (run `npm --prefix .tropis ci` first in a fresh
   worktree).
5. Append to this plan a `## Handover report` with the subsections `### Task completion`,
   `### Verification results`, `### Scope`, `### Judgment calls`,
   `### What the plan got wrong` and `### Outstanding`, filled in; commit it, run check
   3 again on that commit, and push the branch. Stop.

## Traps

- **`check-blueprint.sh --guard` reads committed `HEAD`:** commit before running it.
- **`rule-delivery` runs the installed hook** at `.tropis/hooks/` of the composed
  project, so the source change reaches it only through `--guard rule-delivery`, never
  through `npm --prefix .tropis test`.
- **The `merge` block's comment must be one line** and its name `merge`, or
  `take-version.mjs` does not read it as a fill-in.
- **Do not move the GitHub paragraphs' wording**, only their place: `guards/release.test.js`
  asserts `gh pr merge <N> --auto --squash` in the workflow.
- **A plan header field sits on one line**: do not wrap this plan's header fields.
- **The paths under `scripts/` and `.claude/` named in backticks in a framework document
  must exist** (`framework-integrity`); the new text names none that do not.

## Handover report

### Task completion

- **Task 1 — done.** `scripts/capture-at-merge.sh` fires on `merge-token.mjs take` (installed
  and source forms) at command position for a holder on `plan/` (from `--holder` or the
  checked-out branch), with the new first line; the Delivers list reads the holder's
  plan. `templates/settings.json` lost the hook's `if`. `take-version`'s assertion moved
  to `hooks[2].if` / `Bash(git commit *)`. The rule-delivery cases were converted and the
  five new cases added (plus one for `--holder=`). Red first recorded below.
- **Task 2 — done, with the line built in a new module** (see *What the plan got wrong*):
  `scripts/plan-branches.mjs` exports `planBranchesLine(root)`; `scripts/next.mjs`
  imports it and prints it fourth. `commands/next.md` edited as specified. Four new
  cases in `guards/next-report.test.js`.
- **Task 3 — done.** `framework/workflow.md` *Merge and clean up* replaced as given, the
  GitHub paragraphs kept verbatim under `### On GitHub`; `commands/bootstrap.md` Stage 3b
  gained *The merge commands*; the commit check's gated message replaced; rule-delivery's
  gated-message assertion changed.
- **Task 4 — done.** gh optional in `scripts/check-prerequisites.sh`; git confirmed a
  required check already (`gone git …` under *Required*, counted in `missing`, exit 1).
  README line changed — one word shorter than the plan's text (see below).
- **Task 5 — done.** `guards/host-neutral.test.js` with the 21 listed entries and the six
  tests. Red first recorded below. The first test listed nothing beyond the plan's list
  once Tasks 1-4 were in.
- **Task 6 — done.** FW-116 appended (free on `origin/main` at d3ece1e; renumbered FW-118 by the reviewer at rebase, since the plain-English and replay items took FW-116 and FW-117);
  RELEASES.md `## [Unreleased]` holds the by-hand step and three bullets.
- **Task 7 — done**, results below.

### Verification results

All on git 2.43.0, node v22.23.5, Linux x86_64 (a Claude Code cloud session).

- Red first, Task 1: guard changes alone committed (b9c24fe);
  `bash scripts/check-blueprint.sh --guard rule-delivery` → `Tests: 11 failed, 192 passed,
  203 total`. Failing: the seven capture-at-merge take cases (including `no longer fires
  on gh pr merge`, `fires where gh is not installed`, the wake command, `--holder=`,
  `names the review record`), the four Delivers cases, and the cross-tool case. After the
  hook (939825f): `1 failed` — `fires where gh is not installed`, `SyntaxError:
  Unexpected token 'T', "Taking the"... is not valid JSON` (hook-reply.sh needs `mktemp`
  and `rm`); after adding them (c4a11e2): `Tests: 203 passed, 203 total`.
- Red first, Task 5: throwaway commit restoring `framework/workflow.md` from `origin/main`,
  `--guard host-neutral` → `● … the merge step names no host outside its block`,
  `Expected: > 34053, Received: -1` (no `### On GitHub`), `Tests: 1 failed, 5 passed, 6
  total`; commit dropped with `git reset --hard HEAD~1`.
- Check 1, `git diff --stat origin/main...HEAD` (before this report): 20 files, 489
  insertions, 62 deletions — README.md, RELEASES.md, commands/bootstrap.md,
  commands/next.md, docs/backlog-board/BOARD.md, framework/DECISIONS.md,
  framework/workflow.md, guards/host-neutral.test.js, guards/next-report.test.js,
  guards/release.test.js, guards/rule-delivery.test.js, guards/set-up-project.test.js,
  guards/take-version.test.js, scripts/capture-at-merge.sh, scripts/check-prerequisites.sh,
  scripts/framework-commit-check.sh, scripts/installed-scripts.txt, scripts/next.mjs,
  scripts/plan-branches.mjs, templates/settings.json.
- Check 2, each `bash scripts/check-blueprint.sh --guard <name>` from committed HEAD:
  rule-delivery `Tests: 203 passed, 203 total`; next-report `44 passed, 44 total`;
  host-neutral `6 passed, 6 total`; take-version `68 passed, 68 total`;
  framework-integrity `1 passed, 1 total`. Also release `1 skipped, 106 passed, 107
  total` (the skip is its full-copy describe, as before), readme-usable `14 passed`,
  set-up-project `29 passed`, check-prerequisites `8 passed`, rule-claims `1 passed`.
- Check 3, `bash scripts/check-blueprint.sh`: first run on 1d1fafa exit 1 — clean baseline
  failed on `set-up-project › ships project-owned blocks only where a project fills
  something in`, and `readme-usable › the page is within the length its skeleton sets`
  (`words: 1201, within: false`). Fixed in the next commit; second run exit 0: `ok clean
  baseline`, `Self-check passed: every guard caught its defect, the clean baseline
  passed, and the framework repository's own guards passed.` Re-run on the report's
  first commit (c49a5a5): exit 0, `ok clean baseline` and the same pass line; run again
  on the commit that records this, before pushing, with the same result.
- Check 4, `npm --prefix .tropis test` → `Test Suites: 16 passed, 16 total`, `Tests: 296
  passed, 296 total`.

### Scope

Worktree used: `/home/user/tropis-repo-host-exec`, branch
`plan/project-chooses-its-repository-host` from `origin/main` at d3ece1e. Diff stat as
above plus this plan file. Files outside the File Structure table:
`scripts/plan-branches.mjs` (new), `scripts/installed-scripts.txt`,
`guards/release.test.js`, `guards/set-up-project.test.js` — each forced by the plan, see
next sections. `docs/backlog-board/BOARD.md` was regenerated by the commit hook when the
new `covers` tags landed (criteria 1, 2, 3, 4, 6, 8 now `unit`), and committed with
them, as the dispatch said.

### Judgment calls

- `planBranchesLine` runs git with `GIT_TERMINAL_PROMPT=0`, so an origin needing
  credentials answers "could not tell" instead of waiting at a prompt.
- An extra rule-delivery case for `--holder=plan/…`, since the hook accepts both forms.
- The no-gh case checks gh is absent by running `command -v gh` with the symlinked bash
  on that PATH; Task 2's no-gh case symlinks only `bash` and `git` (node is run as
  `process.execPath`).
- `EXPECTED_WITHOUT_BANDS` gains the fourth line literally:
  `Plan branches on origin: could not tell (fatal: 'origin' does not appear to be a git
  repository).` — git's own message, stable for years; the case already assumed the temp
  folder is outside any repository.
- The commit check's gated message no longer names `main-status.mjs --pull-request <N>`
  (the plan's replacement text drops it), so rule-delivery's second assertion on that
  message changed from `main-status.mjs --pull-request <N>` to
  `(workflow.md, Merge and clean up)`.
- FW-118 also lists, among alternatives, the shaping's trigger on worktree removal or
  branch deletion, from *Why*.
- Code written against this repository's own names; no outside source used.

### What the plan got wrong

- **`next.mjs` may not run a process.** `guards/next-report.test.js` *never runs the flush
  itself* asserts `next.mjs` does not mention `child_process`. Defining
  `planBranchesLine` in `next.mjs`, as Task 2 says, fails it. The function moved to a new
  `scripts/plan-branches.mjs`, which then had to be added to
  `scripts/installed-scripts.txt` (or an installed `next.mjs` cannot import it) and to
  the guard's `REPORT_FILES`. Neither file was in the table.
- **`guards/release.test.js` asserted `/next` lists pull requests through REST**
  (`expect(next).toContain(LIST)`), which Task 2's edit of `commands/next.md` removes. Its
  `/next` half now asserts `/next` contains no `gh api` and names the plan branches on
  `origin`; its `/release` half is unchanged. Not in the table.
- **`guards/set-up-project.test.js` lists the shipped files that hold project-owned
  blocks**; the `merge` block adds `.claude/framework/workflow.md` to it. Not in the
  table; the list gained that one entry.
- **The README text as given pushed the page to 1201 words**, one over the skeleton's
  limit (`readme-usable`). "`/flush-upstream` uses it on any host" became
  "`/flush-upstream` does on any host".
- **Task 1's no-gh PATH was short of two tools**: `hook-reply.sh`, which every hook
  sources, runs `mktemp` and `rm`; without them the reply came out as plain text. Added
  both.
- The rule-delivery cross-tool case's line number (~288) and the commit-check assertion
  (~495) had moved by the time of editing; found by text.

### Outstanding

- The fresh-agent check the plan owes for `framework/workflow.md` is the specifying
  session's, at review.
- Moving the backlog item to `shipped`, the review record, the idea
  `pipeline-runs-on-gitlab` and its band row are the specifying session's.
- Criteria 5 and 7 carry no test tag (the plan asked for none); the board shows them as
  gaps.

## Review record

### Checks re-run

All on `034f859` after rebasing onto `origin/main` at `4e31058` (git 2.43, node v22,
Linux x86_64, a Claude Code cloud session):

- `bash scripts/check-blueprint.sh --guard <name>`: `host-neutral` 8 passed,
  `rule-delivery` 203 passed, `next-report` 44 passed, `take-version` 68 passed,
  `release` 106 passed and 2 skipped, `set-up-project` 29 passed, `framework-integrity`
  1 passed, `readme-usable` 14 passed.
- Re-broken: a throwaway commit putting `'gh pr merge'` back as the hook's only match:
  `rule-delivery` 10 failed, 193 passed; `host-neutral` 2 failed, 6 passed. Dropped.
- Scope: `git diff --stat origin/main...HEAD` lists the files of *File Structure*, four
  of them added to the table at review (below).
- The whole self-check and `npm --prefix .tropis test` are left to the pull request's
  required check, which runs both on the same commit.

### Found

Public exposure: the diff was read for names, paths and hosts; nothing.

- The handover's four additions are right, and the table was wrong to omit them:
  `next.mjs` may start no process (next-report's own check), so the line lives in
  `scripts/plan-branches.mjs`, shipped through `scripts/installed-scripts.txt`;
  `guards/release.test.js` asserted `/next`'s `gh api` line; `guards/set-up-project.test.js`
  lists every shipped file with a project-owned block. Added to *File Structure*.
- `guards/next-report.test.js` was marked adapts, but its expected opening lines gain a
  fourth: corrected to changes.
- At rebase the plain-English and replay items had taken FW-116 and FW-118; this plan's decision is FW-118, with
  its references in two guard comments. RELEASES.md and the decision record were merged
  keeping both sides.
- Criteria 5 and 7 had no covering test. **Fixed by the reviewer**: two cases in
  `guards/host-neutral.test.js`, reading the prerequisite check and bootstrap's host
  paragraphs. Mechanical; no behaviour changed.
- Fresh-agent check of `framework/workflow.md` (a general-purpose subagent of Claude
  Code, Opus 5.5, the session model, since `dispatch.mjs --tier Large` names no pick in
  this container; Linux x86_64; given only a `git archive` export and an invented
  GitLab project with a plan ready to merge). It found the `merge` block, the `glab`
  commands bootstrap writes there, that updates keep it, and that the reminder appears
  when the plan's branch takes the token. It found that `glab mr merge` sets the merge
  request to merge itself while a pipeline runs, so the block's pull could come before
  the merge. **Fixed by the reviewer**: one sentence in bootstrap's *The merge
  commands*. Its other findings are about GitLab beyond this item's core: no command to
  open a merge request, a GitLab main branch that can refuse red merges recorded as
  ungated, release wired only for GitHub, no command to wait for GitLab CI. They are in
  the comment above the idea `pipeline-runs-on-gitlab`.

### Outstanding disposition

- Fresh-agent check: done, above.
- Catalog and board moves, and the idea `pipeline-runs-on-gitlab` with its band: done
  by the reviewer in this branch (the idea landed with the claim).
- No manual check: nothing has a screen.

### Learnings routed

- The GitLab gaps the probe found go to `pipeline-runs-on-gitlab` (above).
- That a report script may start no process is already a guard (next-report); the plan
  missed it, which a read of that guard would have shown. Nothing new to route: the
  planning rule already says to grep for what consumes a changed shape.

### Tests changed

- `guards/rule-delivery.test.js` (changes): the merge reminder no longer fires on
  `gh pr merge`, and the gated commit message no longer names it; allowed by criteria 3
  and 2.
- `guards/take-version.test.js` (changes): the hook carries no `if`; allowed by
  criterion 3.
- `guards/next-report.test.js` (changes): the report opens with four status lines, not
  three; allowed by criterion 4.
- `guards/release.test.js` (changes): `/next` lists plan branches through git, not open
  pull requests through `gh api`; allowed by criterion 4.
- `guards/set-up-project.test.js` (adapts): read on its own, it adds one path to the
  list of shipped files with project-owned blocks and moves no expectation.

### Merged because

Every criterion has its text and a test that goes red without the change, the fresh-agent
check followed the new merge step on an invented GitLab project, and the one defect it
found in this item's own text was fixed.

