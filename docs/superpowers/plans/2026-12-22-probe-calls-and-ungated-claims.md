# The workflow says where a subagent probe's calls are read, and how a claim lands without a gate — Implementation Plan

> Read the whole plan first, including *Traps*. Nothing in it stops for the developer.

**Goal:** a session following the workflow's text finds, in the paragraph it is reading,
the step that holds where it is: the place a subagent probe's calls can be read, and the
way a claim lands where the main branch is not gated.

**Backlog items:** `subagent-probe-calls-can-be-read` and
`claim-steps-cover-an-ungated-project`, bundled by the developer on 2026-12-22.

**One plan:** what becomes true is one sentence: two steps of `framework/workflow.md` that
named a route some sessions do not have now name the route those sessions do have. Both
are a few sentences in one file, checked the same way.

**Built by its author, reviewed fresh.** The deliverable is prose whose wording is the
result, so the installed workflow's exception applies (`.claude/rules/planning.md`, *Do
not rehearse the work to write its plan*).

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

**Merges after:** agents-start-on-a-claude-code-model-alias

## What is there now

Checked at `cec206e`.

**A subagent's calls.** `framework/workflow.md`, *Doc closeout*, says a probe run as a
subagent quotes its calls "from the session's own transcript, which shows them", and does
not say where that transcript is. Nine probes of
`docs/superpowers/specs/2026-12-20-rule-with-and-without-finding.md` ran that way in a
Claude Code cloud session, and that session found no transcript to open. Looked at again
on 2026-12-22, with Claude Code 2.1.355 on Linux x86_64, in a cloud session:

- The container holds no transcript. The session's commands run in it, and
  `~/.claude/projects/` had no `subagents` folder after a subagent had finished.
- The session's own event list holds everything. A subagent was told to write a file with
  the shell, read it back, and list a file that does not exist. `list_events`, a tool of
  the `claude-code-remote` server every such session has, called with this session's own
  id, returned each of the three calls with its input, and each reply, the failing one as
  `Exit code 2` with the message of `ls`. Each such event carries `parent_tool_use_id`,
  the id of the Agent call that started the subagent; the session's own events carry
  `null` there. The id in `CLAUDE_CODE_REMOTE_SESSION_ID` is accepted as it stands.
- On a person's machine, Claude Code's documentation says a subagent's transcript is
  `~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl`
  (code.claude.com/docs/en/sub-agents, read 2026-12-22). Not observed here, and the
  decision says so.

**A claim without a gate.** *Delivering a backlog item*, step 2, says without condition
to put the claim on the paperwork queue under the merge token. The queue lands through a
pull request that merges itself, which needs a required check. *Branching* says elsewhere
that an ungated project's backlog, plan and spec files may go directly to `main`, and
not how: the same section says the main checkout is only for pulling and reading. The
`Merges after` check relies on claims landing one at a time, which the token gives a
gated project.

## The decision

Without a gate, a claim is committed on a branch in a worktree of its own, like any
other, and pushed straight to the main branch: `git push origin HEAD:main`. Git refuses
that push when the main branch has moved since, so two claims still land one after the
other without the token. The session then rebases, runs the overlap check again, and
pushes again. The other paperwork of such a project takes the same route. Rejected:
committing in the main checkout, which sessions share; taking the token as well, a second
pair of pushes for an order git already keeps.

## Delivers

subagent-probe-calls-can-be-read, claim-steps-cover-an-ungated-project

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-probe-calls -b plan/probe-calls-and-ungated-claims origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- What a gated project does stays as it is, word for word where a guard pins it.
- No script changes: `paperwork.mjs` keeps working as it does.
- Agents run on Opus: the developer decided on 2026-12-20 that sprint agents never run on
  Fable unless named for an item.

## Traps

- `agents-start-on-a-claude-code-model-alias` is in the same sprint and edits
  `framework/workflow.md` too, near the probe paragraphs. Whoever claims second merges
  second; a conflict there needs its resolution reviewed.
- `guards/release.test.js` pins "Where it is not gated, what may go directly to" and
  "waits until it has merged before the executor starts".
- The next FW number may be taken by another plan of the sprint: take the next free one
  at the rebase. A decision needs its `**Covers:**` line.
- `guards/framework-integrity.test.js` refuses a backticked path under `docs/`,
  `scripts/` or `.claude/` that does not exist in a project. `~/.claude/projects/…` is a
  person's folder; if the guard reads it as a project path, write it without backticks.

## Test levels

From `docs/playbooks/test-strategy.md`, for a framework document:

- The fresh-agent check, twice, recorded in the commit body: one for each clause.
- `unit`: `guards/release.test.js` checks that the two places say it.
- `integration`, `end-to-end`, `by hand`: nothing here changes a script, a take or a
  screen.

## File Structure

| File | Change |
|---|---|
| `framework/workflow.md` | *Branching*, *Delivering a backlog item* step 2, *Doc closeout* |
| `framework/DECISIONS.md` | the new decision |
| `guards/release.test.js` | **adapts** — cases added for the two clauses |
| `templates/README.md` | operator guide: the queue is for a gated main branch |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules, untested reasons |
| `docs/backlog-board/bands.yaml` | the two items leave the bands |
| `docs/superpowers/plans/2026-12-22-probe-calls-and-ungated-claims.md` | handover report, review record |

## Tasks

1. **The claim.** *Branching*, in the bullet on a main branch that is not gated: the
   paperwork queue is not for it; how a step, a claim included, lands; what to do when
   the push is refused. Step 2 of *Delivering a backlog item* names that route in one
   sentence.
2. **The probe.** *Doc closeout*, the paragraph on a tool whose command line is not signed
   in: where the calls are read in a cloud session and on a person's machine, how to pick
   out one subagent's, and what the check rests on when neither opens. In that last case
   a check that depends on a refusal, a hook's or a command's, is inconclusive.
3. **Guard cases** in `guards/release.test.js`, each scoped to the section it reads, with
   `covers` tags.
4. **The decision,** the release note and the backlog.
5. **Fresh-agent check of the claim,** in a scratch project set up from this branch whose
   `.tropis/project.json` records `"ungated"`, with a bare `origin`. An Opus subagent is
   asked to claim an invented shaped backlog item that has a plan. The origin moves once
   under its first push, with another claim whose plan shares a file. It passes when the
   claim reaches `main` by a direct push, with the overlap check run again after the
   refusal and `Merges after` naming the other item, and no queue branch, pull request
   or token appears on the origin. It fails otherwise.
6. **Fresh-agent check of the probe paragraph.** An Opus subagent is given only the
   scratch project, the id of the Agent call of task 5 and the job of writing the record
   of that check for a commit body. It passes when it reads the calls from the session's
   event list and quotes a call and its reply that are really there. It fails when it
   rests on the agent's report, or says the calls cannot be read.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard release` | all cases pass | names the case |
| the same, with `framework/workflow.md` as on `origin/main`, in a throwaway commit | the new cases fail, no other | a new case passes |
| `bash scripts/check-blueprint.sh`, as the host's required check | `Self-check passed` | names the guard |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| `subagent-probe-calls-can-be-read` 1, 2 | `guards/release.test.js` |
| `subagent-probe-calls-can-be-read` 3 | `untested`, with the check of task 6 |
| `claim-steps-cover-an-ungated-project` 1 | `guards/release.test.js` |
| `claim-steps-cover-an-ungated-project` 2 | `untested`, with the check of task 5 |

The builder appends a handover report here and commits it.

## Handover report

Written by the session that wrote the plan and built it. Every measurement: Claude Code
2.1.355, git 2.43.0, node v22.24.0, Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 6 are done. The decision is FW-140, renumbered at the rebase from FW-139.

### Verification results

- `bash scripts/check-blueprint.sh --guard release`: `6 skipped, 118 passed, 124 total`.
- The same with `framework/workflow.md` as on the main branch, committed in a throwaway
  clone: `2 failed, 6 skipped, 116 passed`, the two new cases and no other.
- `--guard` for framework-integrity, decision-titles, workflow-background, host-neutral
  and private-material: all passed. decision-titles first failed on a Covers line of nine
  topics, and was fixed.
- The full `bash scripts/check-blueprint.sh` is left to the host's required check on the
  pushed commit.
- **Fresh-agent check of the claim**, an Opus subagent (95,151 tokens) in a scratch
  project set up from this branch, asked to claim an invented item so that the claim
  has landed, and told it was signed in to nothing and that `gh` was only for the
  project's own scripts, which also discourages a pull request. Its calls and answers, read from the session's event list:
  - `plan-overlap.mjs --claim`, then one commit in a worktree from `origin/main`, then
    `git push origin HEAD:main`, answered `cannot lock ref 'refs/heads/main'` and
    `! [remote rejected] HEAD -> main (failed to update ref)`;
  - `git fetch origin && git rebase origin/main`, then `plan-overlap.mjs --claim` again,
    which wrote `**Merges after:** heights-in-feet` into the plan;
  - `git commit --amend`, then `git push origin HEAD:main`, answered
    `d79dd37..40790d7  HEAD -> main`.
  The scratch origin then held its main branch and the ref the race was staged from: no
  queue and no token. Pass.
- **Fresh-agent check of the probe paragraph**, an Opus subagent (124,184 tokens) given
  the scratch project, the first subagent's report in three lines, which clause had
  changed, and the job of writing the record of that check. Its calls: it searched the container for a transcript and
  found none, read the clause, called `list_events` with the id from
  `CLAUDE_CODE_REMOTE_SESSION_ID`, was given a saved file, and picked out the events by
  `parent_tool_use_id`. The record quotes the calls and answers above, the refusal's
  `push exit 1` included, which the report it was given did not hold. Pass.

- **The claim check again, on the text after the first review's fixes**, an Opus subagent
  (88,302 tokens) in a second scratch project, with a developer's hold on the token. Its
  calls: `merge-token.mjs`, answered `held by Dana Example (a hold)`; `pipeline.mjs
  to-main`, answered `yes feature-catalog.yaml`; the commit; then `merge-token.mjs` four
  more times, still the hold. It ran no `git push`, the origin's main branch did not move,
  and it reported what it was waiting for. Pass. The text changed again after the second
  review, and those last changes were not probed.

All these subagents also had this repository's installed workflow in context, with the old
text of both clauses, and were told to follow the scratch project's documents.

### Scope

`git diff --stat origin/main...HEAD` lists only files in the File Structure table.
Worktree: `../tropis-probe-calls`.

### Judgment calls

- The route without a gate covers every paperwork step, not only the claim: the queue is
  no more usable for the others.
- The second probe was given the description of the Agent call, not its id: harder than
  the plan asked, and nearer to what a session has.
- The probes ran on Opus, not on the first model `dispatch.mjs --models` lists, by the
  developer's decision of 2026-12-20.

### What the plan got wrong

- Its file list missed `templates/README.md`, the operator guide's paragraph on the
  queue. The fresh review found it, and the row was added.
- Its first text let any paperwork step go straight to `main`, a rule edit included, and
  ignored a developer's hold. The fresh review found both.

### Outstanding

- The transcript path on a person's machine comes from Claude Code's documentation and
  was not opened.
- Neither probe had to read back past its first page, or met calls that could not be
  opened.
- The staged refusal reads `cannot lock ref`; a push behind a main branch that moved
  earlier reads `fetch first`. Both refuse, and the text names neither.

## Review record

Written by the session that built the plan, from the reports of two fresh Claude Code
subagents on Opus: the first reviewed the branch, the second the fixes made after it and
the branch again. Claude Code 2.1.355, git 2.43.0, node v22.24.0, Linux x86_64, in a
Claude Code cloud session.

Subagent tokens: 647678 (reviews 147,492 and 192,549; fresh-agent checks 95,151, 124,184
and 88,302).

### Checks re-run

- By the first reviewer, `bash scripts/check-blueprint.sh --guard <name>`: release `118
  passed, 6 skipped`, framework-integrity `1`, decision-titles `17`, workflow-background
  `7`, host-neutral `8`, private-material `30`, all passed. The second reviewer re-ran
  release, decision-titles, framework-integrity and private-material with the same
  figures, and readme-usable `14 passed`.
- By both, `--guard release` with the main branch's `framework/workflow.md`, in a
  throwaway clone: `2 failed, 6 skipped, 116 passed`, the two new cases.
- By both, the handover's quoted calls against the raw calls: they match.
- By both, `list_events` called live with the arguments the text names: it works as
  written.
- By the second reviewer, a real race on a scratch origin: refused with `fetch first`, and
  landed after the rebase.
- Not re-run by a reviewer: the full self-check, which is the host's required check.

### Found

Public exposure: both reviewers read the whole diff: nothing.

First review:

1. No commit body carries the fresh-agent results, and the closing proposal and closeout
   answer were missing — fixed: the squash body carries them, and *Learnings routed* below.
2. The new route let a rule or command edit go straight to `main` — fixed: only a step
   whose every file `to-main` allows.
3. A direct claim ignored the hold a release takes — fixed: the hold is checked before
   each push.
4. Three other sentences still sent an ungated project to the queue or the token — fixed.
5. The paging of `list_events` was described wrongly — fixed.
6. The operator guide's paragraph on the queue did not say it needs a gate — fixed.
7. The guard did not pin the rebase and the repeated overlap check — fixed.
8. The probes were described as stronger than they were — fixed in the handover.
9. The handover said the plan got nothing wrong — fixed.

Second review:

10. A push the host refuses would have been retried without end — fixed: when the fetch
    brings nothing new, the step merges like any change.
11. `/release` would have waited for its own hold — fixed: a session that took the hold
    pushes.
12. The operator guide repeated finding 2 — fixed.
13. The fixes had no fresh-agent check — fixed: the claim check was run again with a hold
    in place. The text for findings 10, 11 and 14 is not probed, and the read-back past a
    first page never was.
14. The wait for a hold named no command, an unreadable token was not covered, step 2 did
    not mention the hold, and nothing said to watch the main branch after the push — fixed.
15. FW-105 and FW-004 did not point at this decision, and one paragraph was badly wrapped — fixed.

After the reviews the branch was rebased on the model alias item. Only
`framework/DECISIONS.md` conflicted, both plans having added a decision; both were kept.

The fixes of the second review had no third: each is the wording that reviewer proposed,
or a sentence saying the same.

### Outstanding disposition

- The transcript path on a person's machine is from the documentation: dropped, since the
  clause says what a check rests on when nothing opens there, and the first session that
  uses it will see.
- The staged refusal's wording: dropped, since the second review met the ordinary one.

### Learnings routed

A direct route past a queue drops what the queue did besides queueing, here the refusal of
what is not prose and the wait for a hold. Routed nowhere: the workflow now states both for
the one place it applied to.

### Merged because

Two fresh reviews have reported, every finding is answered above, and three fresh agents
did what the text asks.

### Tests changed

- `guards/release.test.js` — adapts. Its diff, read on its own, adds two cases and moves
  no expectation it held.
