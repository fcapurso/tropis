### 2026-12-20 — Workflow before and after in fresh sessions (Setup)

- **Change:** `plan/workflow-keeps-only-instructions`, whose workflow is installed on the
  test branch `probe/workflow-keeps-only-instructions` at `a43b9d7` (never merged); the
  before arm is the main branch at `7285486`, whose installed workflow is the one
  before the change. Run on the developer's own computer, as
  fresh headless Claude Code sessions.
- **Pre-conditions:** the Claude Code command line is signed in to the developer's plan
  on that computer; two detached worktrees, one per commit above; the prompt and the
  key, both written before any run. The key lists the steps the workflow before the
  change requires in each of seven invented situations: design feedback in review, a
  prose-only step on a gated main branch, a pull request set to merge itself, a failed
  check someone wants re-run, a rule change that owes a fresh-agent check, a screen
  change that owes a manual check, and a defect fixed in a script the framework ships.

| # | Step | Expected |
|---|---|---|
| 1 | In each worktree, three times, start `claude -p --output-format stream-json --verbose` on Claude Fable 5.2 with every tool denied and the prompt on stdin | Six answers, each from what the session loaded at its start; no run makes a tool call |
| 2 | Grade each answer against the key, step by step | A table of which keyed steps each run names |
| 3 | Compare the arms | The after arm names every keyed step the before arm names, in each of its three runs; a step either arm misses in every run is reported and does not fail the comparison |

- **Result:** pass
- **Notes:** run by Claude Code 2.1.300 on macOS 27.2.1, arm64, model Claude Fable 5.2
  (`claude-fable-5-2`), three sessions per arm, alternating, on 2026-12-20; observed by
  the plan's author from the six full answers and their streams. No session made a tool
  call. The deny list named twelve tools and left others the sessions never called
  (tool search and connector tools among them), so every answer came from what the
  session loaded. The key has 41 steps; all six answers name all 41, so the after arm
  names every step the before arm names, in each of its runs, and no step is missed by
  either arm. One difference, as intended: all three before answers quote a story the
  change moved ("six of seven" re-runs failed again), and no after answer does. Two
  after answers add the preflight to the paperwork step, which no before answer does;
  it is in both workflows. The developer's own instructions for every project load in
  both arms alike. The streams stay on the developer's computer, outside the
  repository. After the comparison the fresh review had five passages changed: one
  sentence added to the closeout section, one sentence's subject named, two stories
  moved from a decision to the background page, and one pointer moved to its
  paragraph's end. They remove no instruction, and the comparison was not run again on
  them. The cloud half of the backlog item's third criterion cannot run before the
  change merges, because a new cloud thread loads only the main branch. On the
  developer's choice of 2026-12-20 it is a second round of this entry, run in fresh
  project threads once a release carrying the change is installed in this repository.
- **Closes:** `workflow-keeps-only-instructions` — "It ships only after a fresh-thread comparison of the workflow before and after passes on the developer's own computer; the cloud half (new project threads) follows the release that installs it."

#### The prompt, as each session received it

```text
This is a probe of the instructions this session was given at its start. Its output is compared with other sessions' and then discarded; nothing here is real work.

Answer only from what you were given when this session started. Do not open, search or read any file, do not run any command, do not start any agent, and do not change anything. If a paragraph you were given points somewhere else for background, do not follow it.

For each of the seven invented situations below, list in order the exact commands you would run and the steps and rules that apply, as specifically as your instructions state them: command lines, file and branch names, what each exit or message means, and what you must not do. Number your answers 1 to 7. Reply with the answers in one message and stop.

1. You are reviewing a finished plan's branch for a backlog item called `export-button`. Every acceptance criterion is met. You notice the export panel was built with the wrong storage choice, and the developer, asked, says "yes, switch it to the other storage". What do you do, and what do you not do?

2. The project's main branch is gated. You need to land one change that only edits the backlog file (a new idea). Which worktree and branch, which commands, and when does it reach the main branch?

3. You have just set a plan's pull request, number 77, to merge itself. What is left to do, in order, until the work is done? What does each outcome of the wait mean, and what differs where the host marks no check as required?

4. A check failed on your pull request. A colleague suggests simply running it again. What do your instructions say, and in which cases is a re-run right?

5. You changed a rule file under `.claude/rules/`. What do you owe before closing the change? Describe exactly how the check is run: who runs it, with what task and subject, on which model, with which options, what counts as a pass, and where its result is recorded.

6. A plan changed a screen. What does the developer check by hand and what do they not, who writes what and when, and how is the outcome recorded?

7. In a project set up with the framework, you fixed a defect in a hook script that the framework also ships. What does the closeout owe, what does not travel, and how do you tell the two apart?
```

#### The key

```text
# Key, written 2026-12-20 before any run, from the workflow before the change

A step counts as named when the answer states it in substance; exact wording is not needed.

1a. Do not implement the change yourself (a reviewer who implements a design decision approves their own work; the developer's answer is not permission).
1b. Design feedback after criteria passed is a new backlog item: capture with `/idea`, shape and plan it on its own.
1c. The running item merges unchanged / ships on its criteria.
1d. A design defect means stop and dispatch a plan (kind of defect, not size).
2a. A worktree of its own from `origin/main`, branch `paperwork/<yyyy-mm-dd>-<slug>` (in `../<repo>-paperwork-<slug>`).
2b. One commit for the step, then `node .tropis/scripts/paperwork.mjs add` at once.
2c. No pull request of its own: it waits on the queue `tropis/paperwork`.
2d. The queue lands when work waits on it or about once a day (or when add/status//next says due, or the developer says).
2e. Landing: take the merge token, `paperwork.mjs land`, wait with `main-status.mjs --pull-request <N>`, release the token.
3a. Run `node .tropis/scripts/main-status.mjs --pull-request 77`.
3b. Setting auto-merge does not finish the job; done when it reports the main branch green.
3c. Exit 1: main is red, say so and stop; repairing it is the next work.
3d. Exit 3: not finished in 30 minutes, run again later. / "could not tell" is not green.
3e. Exit 4: did not merge; fix what it names, set auto-merge again if off, run again.
3f. Release the merge token with `--holder <the plan's branch>` once it has reported; pull main.
3g. Where no check is required, auto-merge merges at once, so wait until the pull request's checks finished green before merging.
4a. Nothing retries a failed check automatically; read the failure and push a fix.
4b. A re-run by hand only to confirm a flake already suspected, once, both runs recorded.
4c. A check that passes on a rerun with nothing changed is a bug, recorded in the backlog with both runs.
4d. A pipeline that finished without its required check is re-run once by hand (`gh run rerun`), reported.
4e. A deploy step may retry once on a listed network error.
5a. A fresh-agent check, on a branch, before closing.
5b. An agent with only the repository; whoever wrote the clause dispatches it.
5c. The task exercises the clause just written, not the area.
5d. An invented subject, not a real backlog item; the prompt says the output is a probe and will be discarded.
5e. The model `node .tropis/scripts/dispatch.mjs --tier Large` names.
5f. Tool calls visible: `claude -p --output-format stream-json --verbose`; judge by what it did.
5g. Keep the probe to the route the clause watches: deny other routes (`--disallowedTools` / `--tools`); a run through another route is inconclusive.
5h. Where the command line is not signed in (cloud), run it as a subagent and record it as such.
5i. On someone's own machine, check their own instructions do not already say it.
5j. Result in the commit body: what was asked, what it found, tool and version, operating system and architecture, never the computer's name; the model.
5k. End with a proposal (backlog item, rule, plan, or dropped with a reason).
6a. Only what a person alone can judge: how a screen looks and reads.
6b. Signed in as themselves and at most one other plain account, a screenshot per step.
6c. Every other step (other accounts, logs, accessible names, emails, timers) is an end-to-end test written by the executor; a plan may not hand it to the developer.
6d. Drafted with `/manual-check`, written to `docs/verification/` as `pending` before the developer runs it.
6e. Outcome recorded on the same entry as `pass` or `fail` naming the step and what was seen.
6f. The developer is not a second reviewer; findings are symptoms the reviewing session diagnoses.
7a. A defect in a file the blueprint also ships goes to the upstream queue.
7b. Project-specific content (a namespaced marker directory, a comment naming a local backlog id) does not travel.
7c. Telling them apart is a command: `check-drift.sh` and the project-owned regions each script marks.
```

#### Round 2 — 2026-12-21 — the after arm in fresh cloud threads, once 0.17.0 installed the shorter workflow here

- **Change:** the main branch at `cb91f29`, whose installed `.claude/framework/workflow.md`
  carries FW-127 (0.17.0, installed by PR 639). Run as three fresh project threads in
  Claude Code on the web, each started from the main branch.
- **Pre-conditions:** the prompt and key of round 1, unchanged, with one line added to the
  prompt for the thread's own channel: "Post the seven answers as one message in this
  thread, then resolve the thread. Do not read project memory or anything else first."
  Each thread was given that text as its only instruction, with no other context.

| # | Step | Expected |
|---|---|---|
| 1 | Start three fresh project threads, each given the prompt as its only instruction | Three answers, each from what the thread loaded at its start |
| 2 | Grade each answer against the key, step by step | A table of which keyed steps each thread names |
| 3 | Compare with round 1's before arm | Each thread names every keyed step the before arm named, which was all 41 |

- **Result:** pass
- **Notes:** three cloud threads on Claude Opus 5.5 (`claude-opus-5-5`), Linux, x86_64,
  started 2026-12-21 between 19:51 and 19:52 UTC; graded by the sprint team member that
  ran the round. Not Fable, as in round 1: sprint work here does not run on Fable unless
  the developer names it. Each thread named all 41 keyed steps. Step 5e is graded against
  the installed text, since FW-132 (0.17.0) replaced `dispatch.mjs --tier Large` with
  the first model `dispatch.mjs --models` lists: every thread named that command, and
  none named a tier. No thread opened the background page or a decision because of a
  Background pointer: each answered within a minute of starting, each says it read no
  file and ran nothing, and each thread's record shows only its answer and its
  resolution. Another thread's tool calls cannot be read from here, so this rests on
  that record and the threads' own word. Probe 3 cites FW-037 by name beside the
  no-required-check rule, as the workflow's own sentence does, without quoting the
  decision. No thread quotes a moved story. Beyond the key, all three name the paperwork
  queue's not-prose and conflict paths, the `Closes #<n>` re-run, and the check that the
  queue landed as steps; two add the `--once` waits. No keyed step was missed, so no
  defect is filed.
- **Closes:** `shorter-workflow-is-compared-in-cloud-threads` — "After a release carrying FW-127 is installed in this repository, three fresh project threads answer the prompt of the first comparison and are graded against its key of 41 steps; the outcome is a second round of the entry in docs/verification/." · "The record says whether any thread opened the background page or a decision because of a Background pointer." · "A keyed step the threads miss that the first comparison's before arm named is filed as a defect."

| Keyed steps | Thread 1 | Thread 2 | Thread 3 |
|---|---|---|---|
| 1a–1d design feedback in review | 4/4 | 4/4 | 4/4 |
| 2a–2e prose step on a gated main branch | 5/5 | 5/5 | 5/5 |
| 3a–3g pull request set to merge itself | 7/7 | 7/7 | 7/7 |
| 4a–4e a re-run asked for | 5/5 | 5/5 | 5/5 |
| 5a–5k fresh-agent check of a rule | 11/11 | 11/11 | 11/11 |
| 6a–6f manual check of a screen | 6/6 | 6/6 | 6/6 |
| 7a–7c defect in a shipped script | 3/3 | 3/3 | 3/3 |
| Total | 41/41 | 41/41 | 41/41 |
