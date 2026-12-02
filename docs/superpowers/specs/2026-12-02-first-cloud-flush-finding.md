# Can a flush from a cloud session push to the framework and fork it — finding

**Date:** 2026-12-02 · **Backlog item:** first-cloud-flush-is-tried · **Status:** answered,
one part by documentation only

## The question

`flush-runs-in-a-cloud-session` moved `scripts/submit-upstream.sh` to `gh api`, but its
session's only repository was the framework itself, so two things a flush does from a
project's cloud session were never tried: pushing a branch to, and opening a pull request
on, a repository that is not the session's own (the framework, seen from a project), and
forking the framework when the account cannot push there (`open` calls
`POST repos/{framework}/forks`). `/flush-upstream` step 5 names a fallback for a refusal —
`check-open`, a push with git, and the pull request opened "with the session's own GitHub
tools" — that nobody had seen work. The same sitting tried, for
`absorb-flush-runs-in-a-cloud-session`, the pull-request calls the cloud-session-gh-routes
finding left untried: merging outright and closing.

## How it was measured

On 2026-12-02, in a Claude Code cloud session (Claude Code 2.1.334, `gh` 2.89.0, git
2.43.0, Linux x86_64, permission mode auto), whose only repository is this one. As on
2026-11-05, a `4xx` carrying GitHub's own message means the proxy passed the call to
GitHub, and the proxy's own refusal says `not permitted through this proxy`. Each write
was aimed where it could change nothing: an already-merged pull request, a branch that does
not exist.

## Forking

| Call | Answer |
|---|---|
| `gh api -X POST repos/fcapurso/tropis/forks` | 403 `Write access to this GitHub API path is not permitted through this proxy` |

The proxy refuses the fork path itself, before GitHub sees it, so the answer does not
depend on the account owning the repository. **A cloud session cannot fork the
framework.** `submit-upstream.sh open` takes that path whenever
`gh api repos/{framework} --jq .permissions.push` is not `true`, and the fallback names a
fork "created with the session's tools"; this session had no GitHub tool of its own beyond
`gh` and git (its tool list held no GitHub server's tools), so the fallback has nothing to
run either. An account that cannot push to the framework cannot flush from a cloud
session.

## Pushing to a repository that is not the session's own

Not measured. A session reaches only the repositories attached to it: its instructions say
calls to any other repository are denied, and the environment's documentation says a
session's repositories are chosen when it starts and another is attached with the
session's `add_repo` tool. Attaching a second repository here, with push access, to try a
push and a pull request on it, was refused by the session's own permission check
(`Unauthorized Access`) before any call was made. So what is known:

- A push and a pull request to a repository **attached** with push access are what this
  session does to its own repository every day, and the cloud-session-gh-routes finding
  measured `POST pulls` there.
- A push to a repository **not attached** is, by the session's own instructions, denied.
  Whether the denial is the proxy's or only the instructions' was not tried, since trying
  it is what those instructions forbid.

So a project's cloud session flushing to the framework needs the framework repository
attached to it with push access — selected when the session starts, or attached during it
— and an account that may push there. That a push to an attached second repository works
as one to the session's own is inferred, not measured.

## The pull-request calls absorbing a flush needs

| Call | Answer |
|---|---|
| `gh api -X PUT repos/fcapurso/tropis/pulls/325/merge -f merge_method=rebase`, on a pull request already merged | 200 `{"merged":true,"message":"Pull Request successfully merged"}`, naming the existing merge commit; `origin/main` did not move |
| `gh api -X PATCH repos/fcapurso/tropis/pulls/325 -f state=closed`, on the same | 200, `state: closed`, `merged: true` |
| `gh api 'repos/fcapurso/tropis/pulls/325/files?per_page=100&page=1'` | 200, each file with `filename`, `additions`, `deletions` |
| `gh api 'repos/fcapurso/tropis/pulls?state=closed&per_page=1&page=1'` | 200, with `head.ref` and `head.repo.full_name` |
| `gh run list --branch <branch> --limit 1 --json databaseId`, then `gh run watch <id> --exit-status` on a finished run | the id, then `Run Pipeline (…) has already completed with 'success'`, exit 0 |
| `gh api 'repos/fcapurso/tropis/commits/<sha>/check-runs?per_page=100'` | 200, each check with `name`, `status`, `conclusion` |
| `git push origin --delete <a branch that does not exist>` | `remote ref does not exist`: GitHub's answer, so nothing here says whether deleting a real branch passes |

The merge and the close reach GitHub through the proxy: both answered with GitHub's own
state of the pull request. That they merge and close an open pull request, rather than
report one already merged, is inferred. Deleting a real branch was refused on both routes,
`git push --delete` and `DELETE git/refs`, on 2026-11-14 (recorded on
`absorb-flush-runs-in-a-cloud-session`) and on 2026-11-05 (cloud-session-gh-routes); it was
not tried again, since there was no branch it was right to delete.

## Recommendations

- **`/flush-upstream` should say, in a cloud session, what a flush there needs before it
  drafts anything**: the framework repository attached to the session with push access,
  and an account that may push to it, since a fork cannot be made there. Its preflight
  could check `permissions.push` and stop with that line, instead of `open` failing at
  the fork mid-flush; and the fallback that opens a fork "with the session's tools"
  describes tools the session does not have. Recorded as the backlog item
  `cloud-flush-needs-push-access`. Not built here: this sitting's plan is the maintainer's
  side.
- **Absorbing a flush keeps `gh`, through `gh api` and `gh run`**: list open pull requests
  and their files page by page, open with `POST pulls`, wait with `gh run watch`, merge
  outright with `PUT pulls/{n}/merge` and `merge_method=rebase`, close with `PATCH`, and
  comment with `POST issues/{n}/comments`. Built by
  `absorb-flush-runs-in-a-cloud-session`.
- **Deleting a flush's branches stays the maintainer's where the session cannot**: the
  command prints one `git push origin --delete` naming them all. Built by the same item.
