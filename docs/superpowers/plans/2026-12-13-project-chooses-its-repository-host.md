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
| `guards/next-report.test.js` | **adapts**: adds the plan-branch cases; no existing expectation moves (if one must, say so in the handover as a plan error) |
| `framework/workflow.md` | *Merge and clean up* host-neutral, its commands in a `merge` block, the GitHub specifics under `### On GitHub` |
| `commands/bootstrap.md` | Stage 3b writes the `merge` block for the project's host |
| `scripts/framework-commit-check.sh` | the gated message names no host command |
| `scripts/check-prerequisites.sh` | gh optional, for GitHub and the flush |
| `README.md` | the gh prerequisite line |
| `guards/host-neutral.test.js` | new: the GitHub-only list and the check on it |
| `framework/DECISIONS.md` | FW-116 |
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

**`framework/DECISIONS.md`.** Append, after the last entry, `## FW-116: A project keeps
its repository on any git host; what needs GitHub is listed` in the shape of FW-115:
the date 2026-12-13, the context (the item shaped in October against three GitHub
uses, Tropis built more on GitHub since), the decision (the host-neutral core of
*Why*, the reminder on the token's take, the `merge` block, the list in
`guards/host-neutral.test.js`), the alternatives rejected (*Why*) and the consequence
(a GitLab project gets the core but no pipeline wiring until pipeline-runs-on-gitlab;
`main-status.mjs` says "could not tell" there). If FW-116 is taken when you rebase,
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
