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
