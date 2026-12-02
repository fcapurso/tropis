# The maintainer can absorb a flush from a cloud session — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `/absorb-flush` runs from a Claude Code cloud session as from the maintainer's
computer. Every GitHub step it names goes through `gh api` or `gh run`, which work in
both places; a new script lists the open pull requests with their files through REST, in
the shape the listing script already reads; the command takes the merge token before a
group's pull request opens and releases it once the main branch has reported after the
merge; and where the session cannot delete the flush's branches, it says so and prints
one command for the maintainer.

**Backlog items:** `absorb-flush-runs-in-a-cloud-session` (type bug) and
`first-cloud-flush-is-tried` (type spike), in `feature-catalog.yaml`. The spike's answer
is already written by the specifying session, which measured it:
docs/superpowers/specs/2026-12-02-first-cloud-flush-finding.md. Read its *The
pull-request calls absorbing a flush needs* table before starting: it is the evidence for
every call this plan names. The earlier finding,
docs/superpowers/specs/2026-11-05-cloud-session-gh-routes-finding.md, is the evidence for
`POST pulls` and for reading lists page by page.

**One plan:** what becomes true is one sentence — the maintainer can absorb a flush from a
cloud session as from their own computer, and the spike that answered how ships with it.

**Model tier: Medium.** The command's new text is specified closely below; the executor
writes one small script and its tests against `guards/absorb-flush.test.js`.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
probe of the command, opens the pull request, moves both backlog items to `shipped` and
merges. Stop after Task 6; do not open a pull request, write a review record, edit
`feature-catalog.yaml` or merge.

**Decided by the specifying session while shaping** (the developer left these to it):

1. **Keep `gh`, through `gh api` and `gh run`; describe no session tools.** The finding
   measured every call below passing a cloud session's proxy. One text for both places.
2. **Merge a group outright, by REST, after the maintainer's yes:**
   `gh api -X PUT 'repos/{owner}/{repo}/pulls/<number>/merge' -f merge_method=rebase`.
   Rejected: `scripts/auto-merge.mjs --rebase`, which refuses anything that is not prose
   (FW-076) and should keep doing so; and widening it for flushed groups, which would put
   a second definition of what may land by rebase in a shared script for a command that
   never ships. The outright merge is what `gh pr merge --rebase` did, and the host's
   ruleset still refuses it while checks are red or the branch is behind.
3. **The listing is a new script, `.github/scripts/open-pulls.mjs`**, not a subcommand of
   `absorb-flush.mjs`, whose header promises it never talks to GitHub. It prints the JSON
   `gh pr list --json number,title,url,headRefName,files` printed, plus
   `headRepository`, so `absorb-flush.mjs list` is unchanged.
4. **The merge happens from the group's worktree, before it is removed.** The old order
   removed the worktree first only because `gh pr merge --delete-branch` needed the local
   branch free. Nothing deletes the group's branch now: the repository deletes merged head
   branches itself. So a merge refused because the branch is behind can be rebased and
   pushed from where it stands.
5. **Branches are deleted after the maintainer's yes, and only those on this
   repository.** A flush's head branch on a contributor's fork is not ours to delete. Where
   the push is refused, the command says the session cannot delete branches and prints
   one `git push origin --delete` naming them all.
6. **A decision record, FW-081, amending FW-076**, whose *Consequences* says absorb runs
   `gh pr merge --rebase`. The comment in `scripts/auto-merge.mjs` that says the same is
   corrected too.

## Delivers

- `absorb-flush-runs-in-a-cloud-session`
- `first-cloud-flush-is-tried`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-absorb-cloud -b plan/absorb-flush-runs-in-a-cloud-session origin/main` |

## Global Constraints

- **Edit the source, never the installed release** — with one exception: the command
  this plan changes, `.claude/commands/absorb-flush.md`, exists only installed. It lives
  in this repository only and never ships, so there is no source copy (see
  `REPOSITORY_ONLY_COMMANDS` in `guards/contributing-page.test.js`). Edit it there. Do not
  edit any other file under `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or
  `AGENTS.md`; the installed `.claude/framework/DECISIONS.md` in particular stays as it is.
- **Add no dependency. Do not lower, skip or delete a guard or a test**; change an
  existing assertion only where this plan changes what it asserts.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover. Name the adopting project only as
  `first-adopter`.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.
- **Make no write to GitHub.** No push, no pull request, no comment, no merge. The
  verification below runs against fakes.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `.github/scripts/open-pulls.mjs` | new: the REST listing |
| `guards/absorb-flush.test.js` | tests for `open-pulls.mjs` and for the command's text |
| `.claude/commands/absorb-flush.md` | steps 1, 2, 6, 7 and 8 rewritten as below |
| `scripts/auto-merge.mjs` | the one comment line about the maintainer's flushed groups |
| `scripts/check-blueprint.sh` | runs the absorb-flush guard on the full copy of HEAD (added at review: the command is export-ignored) |
| `framework/DECISIONS.md` | FW-081 appended; FW-076 gains an amendment line |
| `CONTRIBUTING.md` | one sentence in *What happens next* |
| `feature-catalog.yaml` | both backlog items move to `shipped` (the specifying session, at merge) |
| `docs/superpowers/plans/2026-12-02-absorb-flush-runs-in-a-cloud-session.md` | this plan; the handover report |

## Task 1 — `.github/scripts/open-pulls.mjs`

A Node ES module, run as `node .github/scripts/open-pulls.mjs` from the repository root.
It prints to stdout one JSON array, one element per open pull request of the repository
`gh` resolves `{owner}/{repo}` to, in the order the API returns them:

```json
{ "number": 7, "title": "…", "url": "<html_url>", "headRefName": "<head.ref>",
  "headRepository": "<head.repo.full_name, or null when the fork is gone>",
  "files": [{ "path": "<filename>", "additions": 1, "deletions": 0 }] }
```

- Pull requests: `gh api 'repos/{owner}/{repo}/pulls?state=open&per_page=100&page=<n>'`
  for n = 1, 2, … until a page holds fewer than 100. Never `--paginate`: in a cloud
  session its next-page link is refused (the 2026-11-05 finding).
- Files, per pull request: `gh api 'repos/{owner}/{repo}/pulls/<number>/files?per_page=100&page=<n>'`,
  paged the same way.
- `gh` is run with `spawnSync('gh', [...], { encoding: 'utf8' })`, taken from `PATH`, so a
  test puts a fake first on `PATH`. On a non-zero exit or output that is not a JSON array,
  print one line to stderr, `open-pulls: gh api <path> failed: <first line of gh's stderr
  or of its output>`, and exit 1, printing nothing to stdout.
- Exit 0 after printing. Export the pure part (turning a page of pulls and the files of
  each into the elements above) so the test can call it directly, and run the command line
  only when the file is run directly, as `.github/scripts/absorb-flush.mjs` does.
- The header comment says what it prints, that it is the only part of `/absorb-flush` that
  reads GitHub, why it pages by hand, and names its guard.

Tests, in `guards/absorb-flush.test.js`, in a new `describe('open-pulls', …)`:

- With a fake `gh` (a small executable script written into a temporary directory put first
  on `PATH`, answering by the path it is given, and recording each path to a file) serving
  two pages of pulls (100, then 1) and, for one pull request, two pages of files: the
  output has 101 elements, the files of that one are both pages joined, each element has
  exactly the six keys above, and `headRepository` is `null` for a pull request whose
  `head.repo` is `null`.
- The recorded paths contain no `--paginate` and every one carries `per_page=100` and a
  `page=`. Assert by filtering the recorded calls, not by counting all of them
  (`rules/tests.md`, *Assert a shared fake by name*).
- A fake that exits 1 on the files call: exit 1, stdout empty, stderr starting
  `open-pulls: gh api`.
- **Its output feeds `absorb-flush.mjs list` unchanged:** pipe the script's output, from a
  fake serving pull requests whose `head.ref` starts with a prefix, into `absorb-flush.mjs
  list <prefix>` run in a git repository as the existing *absorb-flush subcommands* tests
  do, and assert it exits 0 and names them. This is the one test of the real sequence
  between the two scripts (`rules/tests.md`, the first bullet). Read the existing `list`
  implementation for what it needs from git (it fetches `refs/pull/<N>/head`); reuse the
  existing `beforeAll` fixture if it fits, or build the smallest repository that does.

Run the guard (*Task 6* says how) after writing the tests and after writing the script.
Before the script exists the new tests fail; that is expected.

## Task 2 — the command

Edit `.claude/commands/absorb-flush.md`. Keep the front matter, the opening paragraphs,
steps 3, 4 and 5 and *Do not* as they are, except where named below. Replace:

**Step 1, Preflight**, with:

> `gh api user --jq .login` must print a login, and
> `gh api 'repos/{owner}/{repo}' --jq .permissions.push` must print `true`. Otherwise say
> which failed and stop. Do not test `gh auth status`: in a Claude Code cloud session it
> reports the token invalid while every `gh api` call works.
>
> If the flush's branch prefix was not given, ask for it. An example is
> `upstream/first-adopter/2026-10-19-`.

**Step 2, List** — the code block becomes:

```bash
node .github/scripts/open-pulls.mjs | node .github/scripts/absorb-flush.mjs list <prefix>
```

Add after it one sentence: the listing reads GitHub through REST alone, page by page,
so it runs the same from the maintainer's computer and from a cloud session. Keep the
rest of step 2.

**Step 6, Push and open, after a yes**, with, in this order:

1. Take the merge token, as every pull request does (`.claude/framework/workflow.md`,
   *The merge token*): `node .tropis/scripts/merge-token.mjs take`, run in the background
   from the group's worktree. In a session that may not last, such as a cloud session,
   with `--once` and `--holder absorb/<group-slug>`, as that workflow's *Waiting where a
   session may not last* says. On `STOPPED`, report the line and stop.
2. `git fetch origin && git rebase origin/main`. If `origin/main` moved since step 5, run
   step 5's checks again and show them; a rebase that conflicts goes back to the
   maintainer, after releasing the token.
3. `git push -u origin absorb/<group-slug>`.
4. Open the pull request:
   ```bash
   gh api -X POST 'repos/{owner}/{repo}/pulls' -f base=main -f head=absorb/<group-slug> \
     -f title="<title>" -F body=@<body file> --jq .number
   ```
   with a body listing every pull request in the group and what became of it: taken,
   taken with a change (say which), or declined (say why). (Keep this sentence from the
   old step.)
5. Wait for its checks:
   ```bash
   gh run list --branch absorb/<group-slug> --event pull_request --limit 1 --json databaseId --jq '.[0].databaseId'
   gh run watch <run id> --exit-status
   ```
   Where the session can subscribe to the pull request's activity, it may wait that way
   instead. A red run goes to the maintainer.
6. Then ask whether to merge. The token stays held while the maintainer decides.

**Step 7, Merge, after a yes**, with:

> In this order. Never squash a group, and never push to `main`. Note the sha the first
> line prints: step 8 needs it. Run these from the group's worktree.
>
> ```bash
> git fetch origin && git rev-parse origin/main
> gh api -X PUT 'repos/{owner}/{repo}/pulls/<number>/merge' -f merge_method=rebase --jq .sha
> node .tropis/scripts/main-status.mjs --wait <the sha the merge printed>
> node .tropis/scripts/merge-token.mjs release --holder absorb/<group-slug>
> ```
>
> When GitHub refuses the merge because the branch is behind `main`, rebase on
> `origin/main`, push with `--force-with-lease`, wait for the checks as in step 6, and
> merge again; nothing needs asking again, since no contribution changed. Any other
> refusal goes to the maintainer, after releasing the token. When `main-status.mjs` exits
> 1, the main branch is red: say so with the line it printed, and stop. Release the token
> once it has reported, green or red. Then remove the worktree and the local branch:
>
> ```bash
> cd <this repository's main checkout>
> git worktree remove --force ../tropis-absorb-<group-slug>
> git branch -D absorb/<group-slug>
> ```
>
> The repository deletes the group's branch on GitHub itself once it has merged.

**Step 8, Close**, with:

> ```bash
> git fetch origin
> node .github/scripts/absorb-flush.mjs landed <sha of origin/main before the merge>
> ```
>
> Close each absorbed pull request, commenting first:
>
> ```bash
> gh api -X POST 'repos/{owner}/{repo}/issues/<N>/comments' -f body="Landed on main as \
> <short sha>, reviewed in <group pull request URL>: <note>. Thank you."
> gh api -X PATCH 'repos/{owner}/{repo}/pulls/<N>' -f state=closed
> ```
>
> Close each declined one the same way, with the reason the maintainer gave.
>
> Then the branches. List the head branches of the closed pull requests whose
> `headRepository` in the listing is this repository; a branch on a contributor's fork is
> theirs, and is not listed. Ask the maintainer whether to delete them. On a yes, run one
> command naming them all:
>
> ```bash
> git push origin --delete <branch> <branch> …
> ```
>
> Where it is refused — a Claude Code cloud session refuses deleting a branch, by git push
> and by the REST route alike — say that this session cannot delete branches, and print
> that same command, whole, for the maintainer to run from their own computer. Delete the
> local `refs/absorb/*` refs with
> `git for-each-ref --format='delete %(refname)' refs/absorb/ | git update-ref --stdin`.

**Do not** — keep the list, and change nothing in it except: the line "Push or merge in
the step that asks." stays; add "Open a group's pull request without holding the merge
token." and "Delete a branch without the maintainer's yes."

Also change the opening paragraph's "and the script it runs never talks to GitHub" to
say that `absorb-flush.mjs` never talks to GitHub, and that `open-pulls.mjs` only reads
it.

## Task 3 — the command's guard

In `guards/absorb-flush.test.js`, a new `describe('the /absorb-flush command', …)` that
reads `.claude/commands/absorb-flush.md` (path relative to the guard, as `SCRIPT` is)
and asserts:

- it names no `gh pr ` command and no `gh repo `, and does not contain `gh auth status`
  except in the sentence telling the reader not to test it (assert that every occurrence
  of `gh auth status` is in a line that also says `Do not`);
- it contains `--paginate` nowhere;
- `merge-token.mjs take` appears before the `POST 'repos/{owner}/{repo}/pulls'` line, and
  `merge-token.mjs release` appears after the `main-status.mjs --wait` line;
- it contains `git push origin --delete` and, in the same step, the words `cannot delete
  branches`;
- it names `open-pulls.mjs`, and `.github/scripts/open-pulls.mjs` exists.

Check each assertion fails against the command as it is on `origin/main` before your edit
(write the test first, run it, see it fail, then edit the command), and say in the
handover which assertions you saw fail.

## Task 4 — the decision and the comment

Append to `framework/DECISIONS.md`, after FW-080, in the format the file uses:

> ## FW-081: The maintainer absorbs a flush through gh api, and merges a group outright
>
> **Date:** 2026-12-02 · **Status:** Accepted; built by the backlog item
> `absorb-flush-runs-in-a-cloud-session`. Amends FW-076.
>
> **Decision:** `/absorb-flush` talks to GitHub only through `gh api` and `gh run`, so it
> runs the same from the maintainer's computer and from a Claude Code cloud session. Its
> preflight asks GitHub who is signed in and whether that account may push, instead of
> `gh auth status`. A small script lists the open pull requests and their files through
> REST, page by page, in the shape the listing script reads. A group's pull request opens
> under the merge token and is merged outright, after the maintainer's yes, by
> `PUT pulls/<number>/merge` with `merge_method=rebase`; the token is released once the
> run on the main branch has reported. The flush's branches on this repository are deleted
> after the maintainer's yes, and where the session cannot delete them it prints one
> `git push origin --delete` naming them all.
>
> **Context:** Two sittings absorbed a flush from a cloud session, on 2026-11-05 and
> 2026-11-14, and each replaced every `gh pr` call by hand: a cloud session's proxy refuses
> GitHub's GraphQL interface, which every `gh pr` command uses, while `gh auth status`
> reports the token invalid although REST calls succeed. The second opened its pull
> request without the merge token, which the command never named, and could not delete a
> branch by either route. The finding of `first-cloud-flush-is-tried` measured the outright
> merge and the close passing the proxy.
>
> **Alternatives considered:** `auto-merge.mjs --rebase`: it refuses a pull request that
> is not prose, and a flushed group is not; widening it would put a second definition of
> what may land by rebase into a shared script, for a command that never ships. Describing
> the session's own GitHub tools in the command: two texts to keep true, where one works
> in both places.
>
> **Consequences:** FW-076's sentence that absorb runs `gh pr merge --rebase` no longer
> holds; the group still lands by rebase and still never passes through `auto-merge.mjs`.
> A merge refused because the branch fell behind is rebased and pushed by the session, as
> a prose batch is.

Read FW-076 and FW-080 for the exact heading and field format and match it. Add to FW-076,
directly under its **Date** line, a line in the form other amended decisions use (search
`Amended by` in the file for it) saying it is amended by FW-081.

In `scripts/auto-merge.mjs`, the header comment's sentence "The maintainer's flushed groups
run `gh pr merge --rebase` themselves and never come here." becomes "The maintainer's
flushed groups merge outright by REST (FW-081) and never come here." Change nothing else in
that file.

## Task 5 — CONTRIBUTING.md

In *What happens next*, after "…or the reason it was declined.", add: "The maintainer may
do this from a Claude Code cloud session; your branch is then deleted afterwards, from
their own computer." Keep the line wrapped at 88 columns or fewer like the rest of the
page.

## Task 6 — verification, then the handover report

Run each check from the worktree, after committing. Paste each command and its output into
the handover, with the tool versions and `uname -sm`.

1. The guard alone. `CLAUDE.md`, *To run one source guard alone*, gives the recipe; in
   short, in a scratch directory:
   ```bash
   D=$(mktemp -d) && git archive HEAD | tar -x -C "$D" \
     && echo '{"type":"module"}' > "$D/package.json" \
     && cp templates/framework-jest.config.js "$D/jest.config.js" \
     && ln -s "$PWD/.tropis/node_modules" "$D/node_modules" \
     && (cd "$D" && node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/absorb-flush.test.js)
   ```
   Run `npm --prefix .tropis ci` in the worktree first. Passes: every test passes, the new
   `open-pulls` and command describes among them. Fails: any failing test — fix the work and
   run again.
2. `bash scripts/check-blueprint.sh`. Passes: it ends reporting success with exit 0.
   Fails: it names a failing guard — fix and run again; a failure you cannot attribute to
   this plan's files, report under Outstanding and stop.
3. `npm --prefix .tropis test`. Passes: exit 0. It checks this repository as a project:
   the backlog, among others, which this plan does not edit.
4. Scope: `git diff --stat origin/main...HEAD` lists only files in the File Structure
   table.
5. A red check: revert your edit of `.claude/commands/absorb-flush.md` in a throwaway
   commit (`git revert --no-edit <the commit>`), run check 1, see the command's guard fail,
   then `git reset --hard HEAD~1`. The guard reads committed content only, so the revert
   must be committed. Quote the failing test names.

Then append `## Handover report` to this plan with the six sections `rules/planning.md`
names (Task completion, Verification results, Scope — with the worktree path —, Judgment
calls, What the plan got wrong, Outstanding), commit it, and run checks 1 to 4 again on
that commit, recording the second run too.

## Traps

- **The command file is under `.claude/`**, which every other plan forbids. It is the one
  exception here (Global Constraints). `capture-at-write.sh` does not fire on
  `.claude/commands/`; `framework-commit-check.sh` may speak on the commit, saying a
  command edit needs a commit body: give it one.
- **`{owner}/{repo}` in the command and the script is literal.** `gh api` fills it from
  the repository's remote. Do not substitute a name.
- **`main-status.mjs --wait` takes a commit, not a pull request.** The rebase merge prints
  the new head of `main` as `.sha`. Do not use `--pull-request` here: it waits for a pull
  request set to merge itself, and this one merges outright.
- **The fake `gh` in the tests must not reach the network.** Put it first on `PATH` in the
  environment the test spawns the script with, never in the script.
- **`framework-integrity`** fails the self-check on a backticked path under `docs/`,
  `scripts/` or `.claude/` in a framework document that does not exist. FW-081 as written
  names none; if you add one, it must exist.

## Handover report

### Task completion

- **Task 1 — `.github/scripts/open-pulls.mjs`:** done. Prints the six-key listing through
  `gh api` alone, paging pulls and each pull request's files by hand (`per_page=100&page=<n>`
  until a short page), exports `toListing`, and runs `main()` only when run directly. On a
  non-zero exit or output that is not a JSON array it prints one line,
  `open-pulls: gh api <path> failed: <first line>`, and exits 1 with nothing on stdout. Tests in
  `describe('open-pulls')`: two pages of pulls (100 + 1) and two pages of files for #7, the
  six keys, `headRepository` null for a gone fork, calls filtered by kind (no `--paginate`,
  each with `per_page=100` and `page=`), a failing files call, and a page that is not an
  array. The sequence test, `absorb-flush subcommands › lists what open-pulls.mjs prints,
  unchanged`, pipes the script's output from a fake `gh` into `absorb-flush.mjs list
  upstream/demo/` in a fresh clone of the existing fixture's origin (which carries
  `refs/pull/2/head` and `refs/pull/3/head`), and asserts exit 0, #2 and #3 in their groups,
  and the pull request on another prefix left out. The tests failed before the script
  existed (5 of the 10 new ones; the other 5 are the command's, below) and pass after.
- **Task 2 — the command:** done, as specified: steps 1, 2, 6, 7, 8, the opening paragraph and
  two new *Do not* lines. Steps 3–5 are unchanged.
- **Task 3 — the command's guard:** done, in `describe('the /absorb-flush command')`, with one
  change the plan did not foresee (see *What the plan got wrong*): it runs only where
  `.claude/commands/absorb-flush.md` exists. Written first and run against the command as it
  was on `origin/main`: these five failed —
  `names no gh pr or gh repo command`, `names gh auth status only to say not to test it`,
  `takes the merge token before opening the pull request, and releases it after main has
  reported`, `deletes branches with one push, and says in that step when the session cannot`,
  `lists through open-pulls.mjs, which exists`. `never pages with --paginate` passed against
  the old command, which never contained `--paginate`, so it cannot fail on that text; it
  guards against the word being added later.
- **Task 4 — decision and comment:** done. FW-081 appended after FW-080; FW-076 gains
  `**Amended 2026-12-02** — a flushed group is merged outright by REST, not by
  `gh pr merge --rebase`; FW-081.` directly under its Date paragraph. The one comment
  sentence in `scripts/auto-merge.mjs` is replaced as written.
- **Task 5 — CONTRIBUTING.md:** done; the sentence is added after "…or the reason it was
  declined.", and the lines it changed are 88 columns or fewer.
- **Task 6 — verification:** done, below. No step needed the developer.

### Verification results

Run with node v22.23.5, Jest 30.5.2, git 2.43.0, on Linux x86_64, in a Claude Code 2.1.334
cloud session. First run on `eb001e3` (the work), second on the report's own commit.

**1. The guard alone, as the plan writes it (`git archive HEAD`)** — on `eb001e3`:

```
Test Suites: 1 passed, 1 total
Tests:       6 skipped, 35 passed, 41 total
exit 0
```

The six skipped are the command's describe: the export has no `.claude/` (see *What the
plan got wrong*). So the same check was also run on **a full copy of HEAD**, built as
`scripts/check-blueprint.sh` builds its `FULL` copy (`GIT_INDEX_FILE=<tmp> git read-tree
HEAD && GIT_INDEX_FILE=<tmp> git checkout-index -a --prefix=<dir>/`, then the same
`package.json`, `jest.config.js` and `node_modules` link) — on `eb001e3`:

```
Test Suites: 1 passed, 1 total
Tests:       41 passed, 41 total
exit 0
```

**2. `bash scripts/check-blueprint.sh`** — on `eb001e3`, exit 0, ending:

```
  caught      private-material: email planted in docs/superpowers/specs/planted-private-material.md:2

Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.
```

**3. `npm --prefix .tropis test`** — on `eb001e3`, exit 0:

```
Test Suites: 13 passed, 13 total
Tests:       220 passed, 220 total
```

**4. Scope** — `git diff --stat origin/main...HEAD` on `eb001e3`:

```
 .claude/commands/absorb-flush.md | 110 ++++++++++++-----
 .github/scripts/open-pulls.mjs   |  92 +++++++++++++++
 CONTRIBUTING.md                  |   4 +-
 framework/DECISIONS.md           |  36 ++++++
 guards/absorb-flush.test.js      | 247 ++++++++++++++++++++++++++++++-
 scripts/auto-merge.mjs           |   2 +-
 6 files changed, 460 insertions(+), 31 deletions(-)
```

**5. Red check** — `git revert --no-edit 0c05a9b` (the command commit) as throwaway commit
`aa2d17c`, then check 1 and the full-copy run, then `git reset --hard HEAD~1`:

- check 1 as written (`git archive`): `Tests: 6 skipped, 35 passed, 41 total`, exit 0 — it
  cannot go red, because the command is not in the export.
- full copy of HEAD: `Tests: 5 failed, 36 passed, 41 total`, exit 1, failing:
  ```
  ● the /absorb-flush command › deletes branches with one push, and says in that step when the session cannot
  ● the /absorb-flush command › lists through open-pulls.mjs, which exists
  ● the /absorb-flush command › names gh auth status only to say not to test it
  ● the /absorb-flush command › names no gh pr or gh repo command
  ● the /absorb-flush command › takes the merge token before opening the pull request, and releases it after main has reported
  ```

**Second run, on the report's commit:** recorded in *Second run* at the end of this report.

### Scope

Worktree used: `../tropis-absorb-cloud` (sibling of the main checkout), branch
`plan/absorb-flush-runs-in-a-cloud-session`, created from `origin/main` at `cb5778d` by
`.tropis/scripts/isolate-for-plan.sh`. The diff stat above lists six files, all in the File
Structure table; with this report the plan file is the seventh, also in it.
`feature-catalog.yaml` is untouched, as the plan says (the specifying session moves it).

### Judgment calls

- **The command's guard skips where the command is absent** (see below), rather than
  failing the self-check or editing `scripts/check-blueprint.sh`, which is outside the
  table. The skip is conditional on the file, not on the environment, so any tree that has
  the command runs the six tests.
- **`cannot delete branches` is matched with whitespace collapsed.** The command wraps prose
  at about 80 columns, and the phrase first landed across a line break; the test collapses
  each run of whitespace to one space before looking, so a rewrap cannot defeat it.
- **The FW-076 amendment line** follows the dated form other decisions use
  (`**Amended <date>** — <what>; FW-0xx.`), placed directly under the Date paragraph as the
  plan says. The only `Amended by` in the file is inline prose in another decision, so the
  dated form was the one to match.
- **The fake `gh`** is a CommonJS Node script, with a `{"type":"commonjs"}` package file in its
  temporary directory, answering by exact path from a JSON file and logging every argument
  line. A path it has no answer for exits 1 with an `HTTP 404` line, so an unexpected call
  fails a test rather than reaching anything.
- **Error line for a page that is not an array:** the first non-empty line of gh's stderr,
  else of its stdout, else `(no output)`.
- **Commits:** four on the branch (script and tests; the command; FW-081 with the comment and
  CONTRIBUTING; the skip), each with a body, plus this report.
- **Source:** written against this repository's own scripts only —
  `.github/scripts/absorb-flush.mjs` for the run-when-invoked pattern, and the existing
  guard's fixture — and no outside source in particular.

### What the plan got wrong

- **The command's guard cannot run where the plan runs it.** `.gitattributes` marks
  `/.claude/ export-ignore`, so `git archive HEAD` — check 1's recipe, and the tree
  `scripts/check-blueprint.sh` stages and runs every guard in (`check-conformance.sh`'s clean
  baseline) — has no `.claude/commands/absorb-flush.md`. As written, the describe's
  `readFileSync` threw at collection and failed the whole guard file
  (`ENOENT: … .claude/commands/absorb-flush.md`), which would have turned the self-check red.
  Consequently check 5 as written (revert, run check 1, see the command's guard fail) cannot
  go red; it went red only on a full copy of HEAD.
- **"Keep the line wrapped at 88 columns or fewer like the rest of the page"**: the page
  already has 13 lines over 88 on `origin/main` (up to 93). The new lines are within 88.
- **`never pages with --paginate` cannot fail against the old command**, which never named
  `--paginate`; Task 3 asked to see each assertion fail before the edit.

### Outstanding

- **The command's guard does not run in the self-check.** For the reviewer to decide: the
  smallest change that makes it run there is in `scripts/check-blueprint.sh`, which already
  builds `FULL` (a copy of HEAD with export-ignored paths) before the conformance run —
  for example exporting that path for guards and having this guard read the command from it
  — or a `FRAMEWORK_GUARDS`-style run of this guard on `FULL` with a planted defect. Both are
  outside this plan's File Structure table, so neither was made. Until then the command's
  text is checked only by a run on a full copy, as in check 1's second form above.
- The fresh-agent probe of the command, the pull request, both backlog items to `shipped`
  and the merge are the specifying session's, as the plan says.

### Second run

On `006f68c`, the commit adding this report; same tools and platform as above.

- Check 1 (`git archive HEAD`): `Tests: 6 skipped, 35 passed, 41 total`, exit 0. Full copy
  of HEAD: `Tests: 41 passed, 41 total`, exit 0.
- Check 2 (`bash scripts/check-blueprint.sh`): exit 0, `Self-check passed: every guard caught
  its defect, the clean baseline passed, and the framework repository's own guards passed.`
- Check 3 (`npm --prefix .tropis test`): exit 0, `Test Suites: 13 passed, 13 total`,
  `Tests: 220 passed, 220 total`.
- Check 4: `7 files changed, 626 insertions(+), 31 deletions(-)` — the six above and this
  plan file, all in the File Structure table.

This section only adds prose to the plan file, which `git archive` does not export
(`/docs/superpowers/` is export-ignored), so it changes nothing checks 1 and 2 read.

## Review record

Reviewed by the specifying session, in a Claude Code cloud session (Claude Code 2.1.334,
node 22, git 2.43.0, `gh` 2.89.0, Linux x86_64).

### Checks re-run

- `bash scripts/check-blueprint.sh` on `885a365` (before the step 8 fix): exit 0,
  `passed      absorb-flush on the full copy of HEAD` and `Self-check passed: …`.
- The red check, as the plan's check 5 asks: `git revert --no-edit 0c05a9b` as a throwaway
  commit on top of `885a365`, then `bash scripts/check-blueprint.sh`: exit 1,
  `FAILED      absorb-flush fails on the full copy of HEAD`, its log
  `Tests: 5 failed, 36 passed, 41 total`; the commit was then dropped.
- Before the review fixes the same red check stayed green (exit 0, `passed      absorb-flush
  on the full copy of HEAD`): the cause is in *Found*.
- `npm --prefix .tropis test`: `Tests: 220 passed, 220 total`.
- `node .github/scripts/open-pulls.mjs` against this repository, read-only: exit 0, one open
  pull request, with its head branch, `fcapurso/tropis` as its repository and 15 files; piped
  into `absorb-flush.mjs list upstream/` it printed `First listing.` and `Overlaps: none`.
- The checks were run again on the final head before merging; the pull request's pipeline
  runs them too.

### Found

Public exposure: read every added line for names, home paths, hostnames, email
addresses, session ids and other projects; found only this public repository's own
address and the pseudonym `first-adopter`.

- **The command's guard ran nowhere.** The handover's diagnosis was right in half:
  `.claude/` is export-ignored, so the guard skips in the export. Its proposed remedy,
  running the guard on the self-check's full copy, was not enough on its own: guards load
  from the export and learn the tree under test from `FRAMEWORK_ROOT`, and the guard looked
  for the command beside itself, so it skipped on the full copy too. Fixed on the branch by
  the reviewer, in two commits: `scripts/check-blueprint.sh` runs the guard on the full
  copy (added to the plan's table), and the guard reads the command under
  `FRAMEWORK_ROOT`, as `private-material` and `contributing-page` do. Mechanical; the red
  check above is its proof. The reviewer approved its own lines here.
- **Fresh-agent check of the command.** A fresh agent on Claude Opus 5.5 (the Large pick
  `dispatch.mjs --tier Large` names), in this cloud session with only the repository,
  was asked to write out every command of a pretend sitting, with the group's branch
  deletion refused. It took the merge token before opening the pull request and released
  it after `main-status.mjs --wait` reported, opened, waited, merged and closed only through
  `gh api` and `gh run`, ran no `gh auth status`, and on the refused deletion said the
  session cannot delete branches and printed the one command. It also found that step 8
  asked for head branches the listing never prints, at a point where the pull requests are
  closed and the listing cannot be rerun. Fixed on the branch by the reviewer: step 8 reads
  each pull request's head branch and repository by REST; and step 7's rebase-on-refusal
  path now re-runs step 5's checks and keeps the token. Mechanical, declared here.
- **Renumbered at merge.** On the rebase before merging, `main` had gained its own FW-081
  and FW-082, so this plan's decision is FW-083; the heading, FW-076's amendment line and
  the comment in `scripts/auto-merge.mjs` say so. The plan and the handover above keep the
  number they were written with.
- The plan was wrong twice more, as the handover says: its check 1 could not see the
  command, and its `--paginate` assertion could not fail against the old text.

### Acceptance criteria

`absorb-flush-runs-in-a-cloud-session`: 1, the merge token, and 3, gh api and gh run only,
are held by `guards/absorb-flush.test.js` › *the /absorb-flush command*, now run by the
self-check on the full copy and seen red with the command reverted; 2, the refused branch
deletion, by the same tests (`git push origin --delete` and `cannot delete branches` in one
step), and followed by the fresh agent above. `first-cloud-flush-is-tried`: the finding,
docs/superpowers/specs/2026-12-02-first-cloud-flush-finding.md, answers 1 (*Forking*) and
2 (*Pushing to a repository that is not the session's own*, with what stopped it), and 3
(*Recommendations*), whose unbuilt part is `cloud-flush-needs-push-access`.

### Outstanding disposition

- The handover's one item, the guard in the self-check: fixed at review (*Found*).
- From the fresh agent, the build can be lost in a cloud session: step 6 takes the token
  before the first push, so a container replaced during the wait loses the group's
  commits. Backlog item `absorb-group-survives-a-replaced-container`.
- From the fresh agent, dropped with reasons: long waits not marked for the background (the
  workflow's *Waiting where a session may not last* governs every wait the command names);
  `gh run list` racing the run's start (a wrong or empty id shows at once, and the step is
  run again); "the main checkout" in a cloud session (the command runs only this
  repository's scripts, which the assigned branch carries as `main` does); the body file's
  place and quoting (an agent's ordinary care); rebase merging allowed (this repository's
  setting; a refusal names it).

### Learnings routed

- A guard that reads an export-ignored file must read it under `FRAMEWORK_ROOT` and be run
  by the self-check on its full copy, or it checks nothing while reporting green. Not
  written as a rule: `private-material` and `contributing-page` already show the pattern,
  this is the first guard to miss it, and the self-check's red run here proves the fix; a
  second would make it a gotcha in `CLAUDE.md`.
- Nothing for an upstream queue: this repository is the upstream.

### Merged because

Every criterion is held by a guard the self-check now runs and that goes red with the
command reverted, or by the finding, and the fresh agent followed the command to the
criteria with the one gap it found closed.
