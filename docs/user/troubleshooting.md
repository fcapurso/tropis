---
description: >-
  What each line a stopped session or an unmerged pull request prints means, and what to do about it.
---
# Troubleshooting

A session that cannot go on ends its work with one line, `SHIPPED`, `PARKED: <why>` or
`STOPPED: <why>`, and the scripts it waits on print the line it ends with. This page lists
each of those lines, and each reason a pull request did not merge, with what to do.

## Lines a session stops on

### The merge token

Only one pull request merges at a time, under a token kept on `origin` as the branch
`tropis/merge-token`. `node .tropis/scripts/merge-token.mjs` says who holds it.

| Line | What it means | What to do |
|---|---|---|
| `STOPPED: waiting for the token, held by <holder>, which is stale — <reason>. <command>` | the holder has no open pull request and has pushed nothing for 30 minutes (where `origin` is not on GitHub: its branch is gone or has had no push for 30 minutes), so it has probably ended without giving the token back | check that the holder's session has really stopped. If it has, run the command the line gives, `merge-token.mjs break --holder <holder>`, and start the stopped session again. Breaking a token is yours to decide, never a session's |
| `STOPPED: waiting for the token, held by <holder>` | the wait had a time limit, and the holder was still working when it ran out | nothing is wrong. Start the session again, or let it wait without a limit |
| `STOPPED: waiting for the token, which goes first to <name>` | the token was free, but another session has waited longer, and the time limit ran out first | as above |
| `Merge token: could not take — <reason>.` | the token cannot be reached at all, for example `origin` refused the push | the session goes on without the token, which costs only an extra update of its branch. Fix what the reason names if it recurs |

A token held with `--hold` is yours, taken for example while `/release` runs; it never
turns stale, and every session waits until you give it back with
`merge-token.mjs release --hold`.

### Plans that touch the same files

| Line | What it means | What to do |
|---|---|---|
| `STOPPED: waiting on <id>` | this plan merges after another backlog item that touches the same files, which was still being built when the wait's time limit ran out | let that item's session finish, ship it or park it, then start this session again |

### Backlog items that depend on others

| Line | What it means | What to do |
|---|---|---|
| `PARKED: depends on <id>` | an item this one is blocked by was dropped, or its session parked or stopped | settle `<id>` first: restart it, or remove the dependency from the backlog item if it no longer holds. Then start this item again |
| `STOPPED: <a refusal>` | a team member's wait for what it depends on was refused, for example the backlog item is not in the backlog or not in the sprint | fix what the line names, then start that member again |
| `PARKED: <why>` (any other reason) | the session needs a decision only you can make. If it had already claimed the item, it moved it back to `shaped` with the reason above it in the backlog | read the reason, decide, and start the item again |

## Why a pull request did not merge

`node .tropis/scripts/main-status.mjs --pull-request <N>` waits for a pull request to
merge and brings its branch up to date as the main branch moves. When it cannot merge,
the line names one of these reasons.

| Reason | What to do |
|---|---|
| `it was closed without merging.` | reopen it if the work is still wanted, or start the item again from its branch |
| `auto-merge is off.` | someone turned it off. Set it to merge itself again, with `node .tropis/scripts/auto-merge.mjs <N> --subject <subject> --body <body>` (or `--rebase` for the paperwork queue), and wait again |
| `the check <name> failed on <commit>. Run: <address>` | read the failure at that address and push a fix. Do not re-run the check unchanged: a check that passes on a re-run with nothing changed is a defect to record |
| `it conflicts with main.` | rebase the branch on the main branch, resolve the conflict, push with `--force-with-lease`, and wait again. A resolution outside the backlog, the board and the release notes needs reviewing |
| `it is behind main and set to merge by rebase, which this does not update: …` | this is the paperwork queue. Run `node .tropis/scripts/paperwork.mjs land` again, which rebases it, and wait again |
| `it is behind main and could not be brought up to date: <reason>.` | fix what the reason names, usually a conflict, then rebase and push as above |
| `the pipeline finished on <commit> without the required check <name>, and nothing will start it now. Run: <address>` | re-run that run once by hand, `gh run rerun` with its id, and wait again. If the check is missing a second time, report both runs |
| `no pipeline run is testing <commit> after 180 seconds: …` | the pull request was marked ready a few seconds after a push, and no run started on the pushed commit. Convert it to a draft and mark it ready again (`gh pr ready <N> --undo`, then `gh pr ready <N>`), which starts one. A draft holds no auto-merge, so set it to merge itself again with `node .tropis/scripts/auto-merge.mjs <N> --subject <subject> --body <body>`, and wait again. Next time, let the push's own run show in `gh run list --branch <branch> --limit 1` before marking it ready |
| `the check saved secrets failed on <commit>. Run: <address>`, or `saved-secrets` with a hyphen | a saved secret is in the pull request, or the comparison did not finish: see `saved secrets` below |
| `still open — not merged within 30 minutes.` | the checks are still running. Run the same command again |

## Other lines you may meet

| Line or symptom | What to do |
|---|---|
| `Main branch: could not tell — <reason>.`, or the same after a pull request's number | it could not ask GitHub, for example `gh` is missing or signed out. Treat the state as unknown, not as green, and fix the reason |
| `/next` says the main branch failed | the change that broke it is fixed through a pull request of its own before anything else merges. Nothing else starts on top of a red main branch |
| a `.new` file after `/update` | you had changed a file the release also changed. Merge what you want from the `.new` file into the file beside it, then delete it |
| `this pull request changes more than prose and names no backlog item` | add a line `Implements: <id>` to the pull request's description, naming an item the backlog holds with acceptance criteria, or `No backlog item: <why>` where there is none, as for a bot's pull request. Then re-run the failed run, `gh run rerun <run id> --failed`: editing a description starts none |
| `this pull request's commits add a recognisable key`, or `add 2 recognisable keys` | if the key is real, replace it where it was issued: it was pushed, so taking it out of the file is not enough. Then take the commit out of the branch, or allow the finding. If it is made up, allow it. To allow it, add the entry the message prints to `allowedKeys` in `.tropis/project.json`, with your reason, and push |
| `This commit adds a secret, so it was not made`, or `adds 2 secrets` | a value from one of your `.env` files, or a recognisable key, is in the file and line it names. Nothing has left your computer: take it out, stage the file again, and commit. If it is no secret, run the command the message gives and add the entry it prints to `allowedKeys` in `.tropis/project.json`, with your reason |
| `This commit gives a text to something named password, secret or token` | look at the lines it names. Go on if none is a real secret; otherwise refuse, and have it read from the environment |
| `What this commit adds was not all searched for secrets (<reason>)` | the commit goes on. The hook could not read all of it, usually because the command does not say plainly which folder it commits in. Have the agent read the diff itself, as the message tells it |
| `uploads files and nobody has approved it` | a step of a workflow of your own uploads files, or an approved one now names other files, another place or other settings. Look at what those files can hold, since whoever can read the upload can read them. To approve it, add the entry the message prints to `allowedUploads` in `.tropis/project.json`, with your reason |
| `the new commits could not be searched: <reason>`, or `this pull request's commits could not be searched` | the search for keys did not run, so the merge is held. Fix what the reason names: usually a workflow of your own that checks out without `fetch-depth: 0` |
| the status `saved secrets` failed, `A saved secret is in this pull request: replace it` | its run names the file and the secret. Replace the secret where it was issued and save the new value on GitHub: the old one was pushed, so taking it out of the file is not enough. Then re-run the check, `gh run rerun <run id>`. If it is no password, such as an address, add its name to `notPasswords` under `evidence` in `.tropis/project.json` on the main branch, then re-run |
| the status `saved secrets` says `The comparison did not finish: see its run` | nothing was compared, so a merge that requires it is held. Fix what the run names, then re-run it |
| the status `saved secrets` never appears, and the pull request waits for it | it was opened before the workflow was on your main branch: push to it, or close and reopen it. In a public repository it never appears: see the next row. If its run warns `could not be set`, the repository or organisation withholds the permission `statuses: write` |
| each run of the workflow `Saved secrets` fails at once, with no job | the repository is public, and GitHub blocks the event that starts this workflow there. Write `"public": true` in `.tropis/project.json`, run `node .tropis/scripts/saved-secrets.mjs remove` and commit. If your main branch requires the status `saved secrets`, take it out of the required checks: nothing sets it, so every merge waits |
| the installed-files check fails | a file under `.claude/` or `.tropis/` differs from what the installed release shipped. Put your change in a rule addition or your own file instead, or take it back |
| a check names a backlog item, plan or document as out of date | the record has drifted from what is true. Correct the record: the message names what it expected |
