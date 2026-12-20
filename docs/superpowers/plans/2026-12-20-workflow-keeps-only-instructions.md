# The always-loaded workflow carries what to do, and its stories live with the decisions they justify — Implementation Plan

> **For agentic workers:** this plan is built by its author and reviewed by a fresh
> reviewer (*Shape*, below). It stops once for the developer: the comparison on the
> developer's own computer (*Manual check owed*).

**Goal:** `framework/workflow.md`, which every session and subagent loads whole, keeps
every instruction and the reason an agent needs to apply it, and each dated story,
measurement's provenance and account of how a rule came to be moves, word for word, into
the entry of `framework/DECISIONS.md` it justifies, or onto one background page when no
entry fits, with a one-line pointer where it stood.

**Backlog item:** `workflow-keeps-only-instructions` in `feature-catalog.yaml` (type
improvement, three criteria). Decided by the developer on 2026-12-19, narrowed from the
workflow-as-skills split of 2026-12-12: only stories and explanations move, and nothing
is deleted. There is no design document; the decisions below are the design.

**One plan:** what becomes true is one sentence — the workflow every session loads
carries instructions, and each story it held is one pointer away.

**Model tier: Large** (for the reviewer; the work is built by its author).

**Merge authority: self-merge after the fresh review and the two comparisons.**

**Manual check owed:** one, of a kind this repository has not had: the fresh-thread
comparison on the developer's own computer (criterion 3) needs the developer's signed-in
command line. It is written to `docs/verification/` as `pending` before it runs, and the
pull request stays a draft until it and the cloud comparison are recorded as `pass`.

**What the specifying session verified on 2026-12-20, against `origin/main` at `d054872`
(git 2.43.0, node v22, Claude Code in a cloud session, Linux x86_64):**

- `framework/workflow.md` is 73,014 characters in 1,041 lines, the same bytes as the
  installed `.claude/framework/workflow.md`. The root `AGENTS.md` imports the installed
  copy, so the source file reaches a session only once a release is installed.
- `scripts/set-up-project.sh` installs every `framework/*.md` into `.claude/framework/`
  by pattern, so a new framework document needs no list entry to reach a project.
- FW-054 split the shipped rules the same way: mechanism stays, the occasion moves to a
  record one pointer away, judged by whether removing a sentence would change what an
  agent does in a case the text does not literally cover. It rejected the decision
  record as the destination for rule incidents. The developer chose the decision record
  for the workflow's stories on 2026-12-19 (the comment above the backlog item), and
  Decision 2 says why the two differ.
- FW-056 keeps every rule a session delivering a backlog item follows in the workflow,
  and the first requirement of `framework/rule-delivery.md` (cited by FW-068) rules out
  delivery that depends on an agent choosing to read. So no instruction may move behind
  a pointer.
- A slimming attempt of 2026-12-12 that moved the fresh-agent method behind a pointer
  was refuted on those two decisions; this plan moves no method.
- 19 guards and 8 scripts name `workflow.md`; several assert on its wording
  (`operator-page-closeout`, `readme-usable`, `paperwork`, `merge-token`, `sprint`,
  `main-status`, `auto-merge`, `absorb-flush`, `release`). The self-check plants defects
  for the framework repository's own guards, listed in `FRAMEWORK_GUARDS` in
  `scripts/check-blueprint.sh`.
- No backlog item is `building`, the merge token is free and the paperwork queue is
  empty. The last decision is FW-126.
- The `claude` command line is not signed in inside a cloud container, and a subagent
  there inherits the workflow its parent already loaded, so a clean before-and-after
  comparison of always-loaded text cannot run inside one cloud session. It needs fresh
  project threads (cloud) and fresh `claude -p` runs (the developer's computer).

## Shape

**Built by its author, reviewed by a fresh reviewer** (`rules/planning.md`, *Do not
rehearse the work to write its plan*): the deliverable is which sentences stay and which
move, and the wording left behind, which can be stated only by producing it. The reviewer
is a subagent of this session with only the repository and the branch, on the pick
`node .tropis/scripts/dispatch.mjs --tier Large` names, signed in to the developer's
plan.

**Fresh-agent check: owed**, since `framework/workflow.md` changes. The comparison of
Decision 6 is that check, run wider: it is aimed at the steps whose surrounding text
moved, uses invented subjects, and its prompts say the output is a probe and will be
discarded.

## Delivers

workflow-keeps-only-instructions

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-workflow-keeps-only-instructions -b plan/workflow-keeps-only-instructions origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md` on the plan's branch.
- **Do not lower, skip or delete a guard or a test.**
- **Nothing is deleted.** Every sentence the workflow loses is in the decision record or
  on the background page afterwards, word for word.
- **No instruction moves.** A command to run, a condition for running it, an order, a
  refusal and what to do about it, an exit code and its meaning all stay.
- **Every commit has a body**, and the commit touching `framework/workflow.md` states
  what the comparison found, with its tool, version, model, operating system and
  architecture.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.

## Decisions

1. **What stays is judged sentence by sentence, with FW-054's test.** A sentence stays
   when removing it would change what an agent does, in a case the workflow covers or in
   one it does not literally cover: every instruction, and the mechanism behind it (what
   goes wrong, and how, when the step is skipped). A sentence moves when it tells what
   happened once (a date, "in one project", a count from one incident, who found it), how
   a clause came to be written, or why the text is worded as it is. Where one sentence
   holds both, the workflow keeps a shorter sentence with the mechanism and the original
   moves whole.
2. **A story goes under the decision it justifies, in a paragraph that starts
   `**From the workflow:**`**, after the entry's last paragraph. FW-054 rejected the
   decision record for rule incidents because a rule's incident records what produced a
   constraint, and dozens of them would stop the record being scannable. The workflow's
   stories differ in two ways: most are the evidence a decision of this record already
   rests on, told a second time, and there are about twenty of them against 126 entries.
   The decision record is installed in every project beside the workflow, so the pointer
   resolves there too.
3. **A story that fits no decision goes on one page, `framework/workflow-background.md`**,
   installed as `.claude/framework/workflow-background.md`, one `## ` section per story,
   named after the workflow section it left. No entry file imports it and no rule area
   names it, so no agent tool loads it.
4. **The pointer is one parenthesis at the end of the paragraph the story left:**
   `(Background: FW-NNN.)` for a decision, and
   `` (Background: `.claude/framework/workflow-background.md`, *<section>*.) `` for the
   page. One paragraph carries at most one parenthesis, naming every place its stories
   went.
5. **A guard holds pointers and stories together:** `guards/workflow-background.test.js`,
   one of the framework repository's own guards. It fails when a pointer names a decision
   that does not exist or has no *From the workflow* paragraph, when such a paragraph or a
   section of the page has no pointer, when a pointer names a section the page lacks, and
   when an entry template or a rule areas file names the background page. It cannot judge
   whether a new sentence in the workflow is a story; the read-through at writing and at
   review does that, as for FW-054.
6. **The comparison (criterion 3).** The same prompt goes to fresh sessions that loaded
   the workflow before the change and to fresh sessions that loaded it after. The prompt
   gives six invented situations, each at a moment whose surrounding text moved (a
   defect found in review, a prose-only step on a gated main branch, a merge whose
   branch falls behind, a failed check someone wants re-run, a rule change that owes a
   fresh-agent check, a screen change that owes a manual check), and asks for the exact
   commands and steps, in order, from what the session was given at its start, without
   opening the workflow file. Answers are graded against a key of the steps the
   workflow before the change requires, written before any run. **It passes when the
   after arm names every keyed step the before arm names, in each of three runs per
   arm.** A step either arm misses in every run is reported and does not fail the
   comparison. The after arm loads the new text because a test branch, never merged,
   carries it at `.claude/framework/`:
   - **Cloud:** fresh project threads, three on the main branch and three on the test
     branch, started by the project's coordinator.
   - **The developer's own computer:** `claude -p` with its tool calls shown, three runs
     in a checkout of the main branch and three in a checkout of the test branch, with
     the file tools denied so an answer comes only from what was loaded.
   The key, the prompt and every answer are kept in `.review-evidence/`, excluded from
   commits, and summarised in the verification entry.
7. **Decision record: FW-127**, *The workflow carries instructions and mechanisms, and
   its stories live with the decisions they justify*. If another plan has taken FW-127
   by the time this rebases, take the next free number and change it in `RELEASES.md`
   and the guard too.
8. **The size is reported, not promised.** The handover states the characters before and
   after. No guard sets a ceiling: a ceiling would refuse the next instruction as readily
   as the next story.

## Traps

- `framework/` is the source; `.claude/framework/` is not edited on the plan's branch.
  The test branch of Decision 6 is the one place the installed copy is replaced, and it
  never merges.
- A backticked path under `docs/`, `scripts/` or `.claude/` in a framework document must
  exist or `framework-integrity` fails, and that guard scans `framework/DECISIONS.md`.
- `private-material` scans plan files and the decision record: a moved story keeps its
  pseudonyms and gains no name.
- A guard that asserts on a sentence of the workflow fails when that sentence moves. Run
  every guard that reads `framework/workflow.md` after the edit; a sentence a guard
  asserts on is an instruction by that fact and stays.
- The installed `npm --prefix .tropis test` does not run source guards; run them with
  `bash scripts/check-blueprint.sh --guard <name>` from a commit.

## Test levels

No test strategy page in this repository yet. From the stages it fills: `unit` — the new
guard on the repository as it stands, and on planted defects through the self-check (a
pointer removed, the page removed); `by hand` — the comparison of Decision 6, since what
a fresh session does with always-loaded text is judged from its answers.

## File Structure

| File | Change |
|---|---|
| `framework/workflow.md` | stories and accounts of how a rule came to be leave; one pointer per paragraph stays |
| `framework/DECISIONS.md` | FW-127; a *From the workflow* paragraph under each decision a story justifies |
| `framework/workflow-background.md` | new: the stories that fit no decision |
| `guards/workflow-background.test.js` | new: pointers and stories are held together |
| `scripts/check-blueprint.sh` | the new guard among the framework repository's own, with two planted defects |
| `RELEASES.md` | a line under Unreleased |
| `docs/verification/2026-12-20-workflow-before-and-after-in-fresh-sessions.md` | new: the comparison, written as `pending`, then its outcome |
| `feature-catalog.yaml` | the item to `shipped`, a comment mapping criteria to evidence |
| `docs/backlog-board/bands.yaml` | `seen.status` follows the item |
| `docs/backlog-board/BOARD.md` | rebuilt |
| `docs/superpowers/plans/2026-12-20-workflow-keeps-only-instructions.md` | this plan; the handover report and the review record |

## Tasks

1. Write `guards/workflow-background.test.js` and its two plants; it fails against the
   repository as it stands only once a pointer exists, so commit it with Task 2.
2. Move the stories: edit `framework/workflow.md`, add the paragraphs to
   `framework/DECISIONS.md`, write the background page and FW-127. Check that nothing was
   deleted with a script that looks for every sentence of the old workflow, white space
   collapsed, in the three files together, and quote its result in the handover.
3. Run every guard that reads the workflow, then the self-check.
4. Open the pull request as a draft. Push the test branch. Write the verification entry
   as `pending`. Run the cloud comparison, then the comparison on the developer's
   computer, and record both.
5. Move the item to `shipped`, write the handover report.
6. Send the branch to the fresh reviewer, who writes the review record.
