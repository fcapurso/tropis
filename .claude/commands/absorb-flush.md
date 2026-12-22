---
description: "Take in a project's flush: list its pull requests, decide them a group at a time, and land each group as one pull request with one commit per contribution."
---

This command lives in this repository only and never ships. No release installs
it into a project. Nothing here pushes, merges or closes until the maintainer
has said yes. `absorb-flush.mjs` never talks to GitHub, and `open-pulls.mjs`
only reads it.

The unit of merge, before anything else: one pull request per group; one commit
per contribution, with its contributor as author; landed by rebase; a pull
request that edits several files travels whole with the group of the file it
changes most.

## 1. Preflight

`gh api user --jq .login` must print a login, and
`gh api 'repos/{owner}/{repo}' --jq .permissions.push` must print `true`.
Otherwise say which failed and stop.
Do not test `gh auth status`: in a Claude Code cloud session it reports the
token invalid while every `gh api` call works.

If the flush's branch prefix was not given, ask for it. An example is
`upstream/first-adopter/2026-10-19-`.

## 2. List

```bash
node .github/scripts/open-pulls.mjs | node .github/scripts/absorb-flush.mjs list <prefix>
```

The listing reads GitHub through REST alone, page by page, so it runs the same
from the maintainer's computer and from a cloud session.

Show the output. State the unit of merge from the top of this command before
anything else you say about the listing. Invite the maintainer to move pull
requests between groups.

Re-run the listing whenever the maintainer asks or a new group starts, and say
what arrived.

## 3. Decide one group at a time

For each pull request, read its whole diff:

```bash
git diff $(git merge-base refs/absorb/<N> origin/main) refs/absorb/<N>
```

Where it claims something about how code or a tool behaves, read that code or
run that tool first, and name the file and line, or the command and machine,
in the recommendation. Check the claim against the whole file the contribution
lands in, not only the nearest evidence. Give a recommendation for each.
Present a judgment call with its impact, pros and cons, and present pairs the
listing flagged together. Ask the maintainer for each to be taken, taken with
a stated change, or declined with a reason. Wait for the answers.

## 4. Build

In a sibling worktree, on a new branch started from `origin/main`:

```bash
git worktree add ../tropis-absorb-<group-slug> -b absorb/<group-slug> origin/main
npm --prefix ../tropis-absorb-<group-slug>/.tropis ci
```

Run every command from here to step 7 in that worktree.

For each accepted pull request, in number order, with a one-line note saying
what changed in absorbing it (`taken unchanged` when nothing did):

```bash
node .github/scripts/absorb-flush.mjs apply <N> <url> --note "<note>"
```

The script appends `; rewrapped to 88 columns` itself when a rewrap changed
the text. Do not put that clause in the note.

On exit 3, resolve the conflict in the later contribution, keeping both where
both stand, and run:

```bash
node .github/scripts/absorb-flush.mjs commit --note "<how>"
```

A conflict between two that cannot both stand goes back to the maintainer.
Make a stated change as one more edit inside that contribution's commit
(`git commit --amend`), keeping the author and the `Absorbed from` line, with
the note updated. Band new catalog entries in one last commit, following step
2 of `.claude/commands/refresh-board.md`:

```text
backlog: band the entries absorbed from <project>'s flush
```

## 5. Check and ask

Show the full diff. A rewrap still needs its diff read.

```bash
git diff origin/main...HEAD
git rev-parse HEAD
bash scripts/check-blueprint.sh
npm --prefix .tropis test
```

Show both results with that sha. Then ask whether to push and open the pull
request. Push nothing in this step.

## 6. Push and open, after a yes

In this order, from the group's worktree:

1. `git push -u origin absorb/<group-slug>`. The group goes to `origin` before
   anything waits, so a cloud session whose container is replaced while it waits
   for the merge token loses nothing it built. A branch with no pull request
   starts no checks.
2. Take the merge token, as every pull request does
   (`.claude/framework/workflow.md`, *The merge token*):
   `node .tropis/scripts/merge-token.mjs take`, run in the background. In a
   session that may not last, such as a cloud session, check once instead, and
   on exit 5 schedule a wake as that workflow's *Waiting where a session may not
   last* says, naming this whole command:

   ```bash
   cd ../tropis-absorb-<group-slug> && node .tropis/scripts/merge-token.mjs take --once --holder absorb/<group-slug>
   ```

   A wake that finds the worktree gone re-creates it from the pushed branch, then
   runs that command:

   ```bash
   git fetch origin && git worktree add ../tropis-absorb-<group-slug> absorb/<group-slug>
   npm --prefix ../tropis-absorb-<group-slug>/.tropis ci
   ```

   On `STOPPED`, report the line and stop.
3. `git fetch origin && git rebase origin/main`. If `origin/main` moved since
   step 5, run step 5's checks again, show them, and push the rebased group with
   `git push --force-with-lease origin absorb/<group-slug>`. A rebase that
   conflicts goes back to the maintainer, after releasing the token.
4. Open the pull request:

   ```bash
   gh api -X POST 'repos/{owner}/{repo}/pulls' -f base=main -f head=absorb/<group-slug> \
     -f title="<title>" -F body=@<body file> --jq .number
   ```

   with a body listing every pull request in the group and what became of it:
   taken, taken with a change (say which), or declined (say why). Its last line is
   `No backlog item: takes in the contributions listed above, each decided on its own`,
   since the pipeline refuses a pull request that names neither an item nor a reason.
5. Wait for its checks:

   ```bash
   gh run list --branch absorb/<group-slug> --event pull_request --limit 1 --json databaseId --jq '.[0].databaseId'
   gh run watch <run id> --exit-status
   ```

   Where the session can subscribe to the pull request's activity, it may wait
   that way instead. A red run goes to the maintainer.
6. Then ask whether to merge. The token stays held while the maintainer
   decides.

## 7. Merge, after a yes

In this order. Never squash a group, and never push to `main`. Note the sha the
first line prints: step 8 needs it. Run these from the group's worktree.

```bash
git fetch origin && git rev-parse origin/main
gh api -X PUT 'repos/{owner}/{repo}/pulls/<number>/merge' -f merge_method=rebase --jq .sha
node .tropis/scripts/main-status.mjs --wait <the sha the merge printed>
node .tropis/scripts/merge-token.mjs release --holder absorb/<group-slug>
```

When GitHub refuses the merge because the branch is behind `main`, rebase on
`origin/main`, run step 5's checks again, push with `--force-with-lease`, wait
for the checks as in step 6, and merge again, keeping the token; nothing needs asking again, since no contribution changed.
Any other refusal goes to the maintainer, after releasing the token. When
`main-status.mjs` exits 1, the main branch is red: say so with the line it
printed, and stop. Release the token once it has reported, green or red. Then
remove the worktree and the local branch:

```bash
cd <this repository's main checkout>
git worktree remove --force ../tropis-absorb-<group-slug>
git branch -D absorb/<group-slug>
```

The repository deletes the group's branch on GitHub itself once it has merged.

## 8. Close

```bash
git fetch origin
node .github/scripts/absorb-flush.mjs landed <sha of origin/main before the merge>
```

Close each absorbed pull request, commenting first:

```bash
gh api -X POST 'repos/{owner}/{repo}/issues/<N>/comments' -f body="Landed on main as \
<short sha>, reviewed in <group pull request URL>: <note>. Thank you."
gh api -X PATCH 'repos/{owner}/{repo}/pulls/<N>' -f state=closed
```

Close each declined one the same way, with the reason the maintainer gave.

Then the branches. For each closed pull request, read its head branch and the
repository it lives in:

```bash
gh api 'repos/{owner}/{repo}/pulls/<N>' --jq '[.head.ref, .head.repo.full_name] | @tsv'
```

List the branches whose repository is this one; a branch on a contributor's
fork is theirs, and is not listed. Ask the maintainer whether to
delete them. On a yes, run one command naming them all:

```bash
git push origin --delete <branch> <branch> …
```

Where it is refused — a Claude Code cloud session refuses deleting a branch,
by git push and by the REST route alike — say that this session cannot delete
branches, and print that same command, whole, for the maintainer to run from
their own computer. Delete the local `refs/absorb/*` refs with
`git for-each-ref --format='delete %(refname)' refs/absorb/ | git update-ref --stdin`.

## Do not

- Push or merge in the step that asks.
- Squash a group.
- Push to `main`.
- Close a pull request before the commit carrying it has landed.
- Absorb a pull request with more than one commit without asking.
- Use a union merge.
- Open a group's pull request without holding the merge token.
- Wait for the merge token with a group that is not pushed.
- Delete a branch without the maintainer's yes.
