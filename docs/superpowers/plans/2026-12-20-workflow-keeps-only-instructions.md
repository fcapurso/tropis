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

**Merge authority: self-merge after the fresh review and the comparison on the developer's computer.**

**Manual check owed:** one, of a kind this repository has not had: the fresh-thread
comparison on the developer's own computer (criterion 3) needs the developer's signed-in
command line. It is written to `docs/verification/` as `pending` before it runs, and the
pull request stays a draft until it is recorded as `pass`. The cloud half follows the
next release (Decision 6, as the developer amended it on 2026-12-20).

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
   gives seven invented situations, each at a moment whose surrounding text moved (a
   defect found in review, a prose-only step on a gated main branch, a merge whose
   branch falls behind, a failed check someone wants re-run, a rule change that owes a
   fresh-agent check, a screen change that owes a manual check, a defect fixed in a
   script the framework also ships), and asks for the exact
   commands and steps, in order, from what the session was given at its start, without
   opening the workflow file. Answers are graded against a key of the steps the
   workflow before the change requires, written before any run. **It passes when the
   after arm names every keyed step the before arm names, in each of three runs per
   arm.** A step either arm misses in every run is reported and does not fail the
   comparison. The after arm loads the new text because a test branch, never merged,
   carries it at `.claude/framework/`:
   - **Cloud, after the next release is installed in this repository** (the developer's
     choice on 2026-12-20, on a decision card in this plan's project thread). A new
     cloud thread always loads the main branch, so none can load the test branch before
     the change merges. Once a release carrying the change is installed here, three
     fresh project threads answer the same prompt and are graded against the same key
     and against the before arm of the developer's computer; the outcome is added to
     the verification entry as a second round. A failure there is a defect, fixed
     through a backlog item of its own.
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
   as `pending`. Run the comparison on the developer's computer and record it.
5. Move the item to `shipped`, write the handover report.
6. Send the branch to the fresh reviewer, who writes the review record.

## Handover report

Built by the plan's author, Claude Fable 5.2 in a Claude Code cloud session (git 2.43.0,
node v22, Linux x86_64), on 2026-12-20, in the worktree `../tropis-workflow-keeps-only-instructions`.

### Task completion

1. Done. `guards/workflow-background.test.js`, seven cases, listed in `FRAMEWORK_GUARDS`
   with two plants.
2. Done. 21 passages left `framework/workflow.md`: after the review's fixes (below), 5
   are under three decisions (FW-004 three, FW-037 and FW-039 one each) and 16 in ten
   sections of `framework/workflow-background.md`. FW-127 records the decision. The workflow gained a
   four-line note saying what a `(Background: …)` pointer is.
3. Done, with one failure that is not this plan's (*What the plan got wrong*).
4. Done as amended: the pull request opens when the review is written, since nothing
   needed a run before; the test branch is `probe/workflow-keeps-only-instructions`; the
   verification entry was written as `pending` and then recorded.
5. Done.
6. Follows this report.

**The handover to the developer** (the comparison on their computer): the check before
stopping was whether the developer's device was reachable through the project's approved
folder; it was, so the comparison ran there without asking, after the developer chose on
a decision card how the cloud half is done (below).

### Verification results

- **Size:** `git show origin/main:framework/workflow.md | wc -m` prints `73014`;
  `wc -m framework/workflow.md` printed `69218` before the review's fixes and prints
  `69520` after them. The workflow is 3,494 characters, 4.8%, shorter.
- **Nothing deleted:** `python3 .review-evidence/nothing-deleted.py` prints
  `652 sentences; 2 not found whole`. Both are artefacts of the sentence split, not
  losses: the handover table, which the split joins to the changed sentence after it
  and which the diff does not touch, and the sentence `**Say in the prompt that the
  output is a probe and will be discarded.**`, which is still in the workflow, now
  followed by a pointer instead of by the next paragraph's first words.
- **The new guard:** `bash scripts/check-blueprint.sh --guard workflow-background` prints
  `Tests: 7 passed, 7 total` and `Guard workflow-background passed against the export of
  HEAD.` The self-check prints `caught workflow-background:
  framework/workflow-background.md planted` and `caught workflow-background:
  framework/workflow.md planted`.
- **Guards that read the workflow:** `--guard operator-page-closeout` 5 passed,
  `--guard readme-usable` 14 passed, `--guard framework-integrity` 1 passed,
  `--guard private-material` 30 passed.
- **The self-check** (`bash scripts/check-blueprint.sh`, Jest from `.self-check/`): every
  planted defect caught, the framework repository's own guards passed, and the clean
  baseline failed on one case, `the day a project took the test replay › keeps the day on
  a later take` in `guards/take-version.test.js`, which fails on the main branch too on
  2026-12-20 (*What the plan got wrong*).
- **The comparison:** `docs/verification/2026-12-20-workflow-before-and-after-in-fresh-sessions.md`,
  recorded as `pass`. Claude Code 2.1.300 on macOS 27.2.1, arm64, Claude Fable 5.2, three
  fresh `claude -p` sessions per arm with their streams kept and no tool call in any. All
  six answers name all 41 steps of the key (this report first said 37, a miscount). The prompt and the key are in
  `.review-evidence/comparison/`; the six answers are in the project thread and their
  streams on the developer's computer, so the reviewer can check the key against the
  workflow but not re-grade the answers.

### Scope

`git diff --stat origin/main...HEAD` lists the eleven files of the File Structure table
and no other.

### Judgment calls

- **Most stories fit no decision.** Only the stories that are evidence for a choice this
  record already holds went under a decision. The stories about how to run a probe, the
  handovers, manual checks, the path filter, re-runs and the closeout rows went to the
  background page, since no decision chose those clauses.
- **A paragraph that moved whole leaves its pointer on the paragraph before it** (three
  cases: the blockquote under *When review finds a defect*, the two closeout paragraphs
  on the upstream row, and *This is not ceremony*). In the branching bullet on the commit
  body, two paragraphs moved and one sentence of them stayed, because it states what an
  error in these files costs.
- **Four sentences were shortened in place**, each keeping its mechanism, with the
  original moved whole: the green suite, the render test, the invented subject, and the
  toolchain reminder.
- **Paragraphs carrying a pointer were re-wrapped at 88 columns**, so their diff is
  larger than the words that changed. No other paragraph was touched.
- **The pointer form is shorter than the plan's** for the page: a section's name in
  italics, with one note at the top of the workflow saying where sections and decisions
  live. Naming the page in every pointer would have cost about a quarter of the saving.
- **The comparison's cloud half moved after the release**, on the developer's choice
  (Decision 6), and the backlog item's third criterion was reworded to say so.
- **The key has seven situations**, one more than first planned, to reach the closeout
  row whose explanation moved.

### What the plan got wrong

- It expected "about twenty" stories and a larger saving. The stories are 4.8% of the
  workflow; the rest is instruction and mechanism by Decision 1's test.
- It planned a cloud comparison in fresh project threads on a test branch. A new cloud
  thread, and a session a scheduled task starts, always loads the main branch.
- It gave the workflow's length as 1,014 lines at first; it is 1,041.
- Task 3 could not end green today: the take-version case named above sets a recorded
  day by hand to 2026-12-20 as "an earlier day", and on that date the take has already
  recorded it, so the case's commit has nothing to commit. It is fixed by a pull request
  of its own, from the branch `fix/take-version-case-fails-on-one-day`, which this plan
  rebases on before it merges.

### Outstanding

- The cloud half of criterion 3: three fresh project threads answer
  `.review-evidence/comparison/prompt.md` (kept in the project's shared files too) once
  a release carrying this change is installed here, graded against the same key, and
  recorded as a second round of the verification entry.
- The test branch `probe/workflow-keeps-only-instructions` stays on `origin` until then;
  a cloud session cannot delete a branch.

### Fixes after the review

The fresh review (below) asked for three fixes before merging and listed smaller ones.
The author made them, since each is understood and none reopens a decision, and a
second fresh reviewer reviews them (*Review of the fix*, at the end of the record).

1. **The stranded paragraph.** *Telling the two apart is a command* now opens with one
   sentence naming the two kinds and the row: a project's copies of shipped scripts are
   meant to differ in what the project owns, so that row sends upstream only a defect in
   the shared mechanism.
2. **The key's count.** It has 41 steps, not 37; the author graded all 41 in all six
   answers and miscounted the total. The verification entry and this report say 41.
3. **The story under FW-040** moved to the background page, *Probes that proved
   nothing*: it is the occasion for *Judge the check by what the agent did*, not for
   where a session creates its branch.
4. **The block quote under FW-080** moved to the background page, as its own section, *A
   review that redesigned what it reviewed*: it is the occasion for the two paragraphs
   before FW-080's, which no decision records.
5. **"These are the highest-leverage files"** now names its subject: rules and framework
   documents.
6. **Every pointer now ends its paragraph**: the pointer to *Re-runs that failed again*
   moved to its paragraph's end. FW-127 says five passages are evidence for three
   decisions, and gained the reviewer's learning in its Consequences.
7. **The verification entry's** lower-case sentence is fixed, and it says which passages
   changed after the comparison ran.
8. **The background page's "From" lines** no longer nest italics.
9. **The cloud half** is the backlog item `shorter-workflow-is-compared-in-cloud-threads`,
   filed as an idea in this pull request, with the test branch's deletion among its
   criteria.
10. **The take-version fix** is pull request 607, set to merge itself.

After the fixes: `wc -m framework/workflow.md` prints `69520`;
`python3 .review-evidence/nothing-deleted.py` prints `652 sentences; 2 not found whole`,
the same two artefacts.

**After the second review** (*Review of the fix*, findings A to D), the author corrected
four small things, each mechanical: FW-127's clause on a paragraph that moved whole now
says a paragraph beside it carries the pointer; the verification entry says five
passages changed after the comparison, not four; that entry now holds the comparison's
prompt and key in full, so the follow-up backlog item rests on nothing outside the
repository; and the figure under *What the plan got wrong* is 4.8%.

## Review record

Reviewed on 2026-12-20 by a fresh reviewer: Claude Fable 5.2 as a subagent of a Claude
Code cloud session, with only the repository and the branch (git 2.43.0, node v22.23.5,
Jest from `.self-check/`, Linux x86_64). Reviewed commit `178f700` of
`plan/workflow-keeps-only-instructions` against `origin/main` at `7285486`; the branch's
merge base is `1353376`, three paperwork commits behind, so it rebases before it merges.
The reviewer edited this file only, committed nothing and pushed nothing.

### Checks re-run

- **Size.** `git show origin/main:framework/workflow.md | wc -m` printed `73014`;
  `wc -m framework/workflow.md` printed `69218 framework/workflow.md`. 3,796 characters
  shorter, 5.2%, as the handover says.
- **Nothing deleted.** `python3 .review-evidence/nothing-deleted.py` printed
  `652 sentences; 2 not found whole`, the two the handover names. Both checked by hand.
  The first is the handover table joined by the split to the sentence after it: every
  table row of the old workflow is in the new one unchanged, and the sentence's tail (the
  three examples and "None of those was visible to a green suite") is on the background
  page under *What a green suite missed*. The second, `**Say in the prompt that the output
  is a probe and will be discarded.**`, is in the new workflow. A second script of the
  reviewer's own, stricter than the author's, looked for each of the 48 old sentences
  absent from the new workflow in the background page and in the lines the diff adds to
  the decision record only (not in the record's older text): all 46 others are there
  whole, the block quote without its `>` marks. It also listed every sentence the new
  workflow has that the old one lacks: the four-line note, 20 pointers, and seven
  sentences. Those are `Each has stated obligations.`, the shortened render-test and
  invented-subject sentences, and four that are an old sentence ending earlier (the
  path filter, the re-run, `Framework edits have no such separation.` and `A periodic
  reminder lets them drift.`). No other sentence changed.
- **The new guard.** `bash scripts/check-blueprint.sh --guard workflow-background`
  printed `Tests:       7 passed, 7 total` and `Guard workflow-background passed against
  the export of HEAD.`
- **Re-break 1**, as a throwaway commit dropped with `git reset --hard HEAD~1`: the
  whole parenthesis `(Background: FW-039.)` removed from `framework/workflow.md`. The
  guard printed `Tests:       1 failed, 6 passed, 7 total`, the failing case `the
  workflow and the stories that left it › a story under a decision is pointed at from
  the workflow`, naming `"FW-039"`.
- **Re-break 2**, the same way: the heading `## Re-runs that failed again` renamed in
  `framework/workflow-background.md`. The guard printed `Tests:       2 failed, 5 passed,
  7 total`, the failing cases `a section the workflow points at is on the background
  page` and `a section of the background page is pointed at from the workflow`. After
  each, `git status --short` printed nothing and `git log -1 --format=%h` printed
  `178f700`.
- **Other guards.** `--guard operator-page-closeout`: `Tests:       5 passed, 5 total`.
  `--guard framework-integrity`: `Tests:       1 passed, 1 total`. `--guard
  private-material`: `Tests:       30 passed, 30 total`.
- **The full self-check was not run**, on instruction: the host's required check runs it
  on the same commit before anything merges. The two plants in
  `scripts/check-blueprint.sh` were read, not run: the first removes the background
  page, the second removes the one line holding `(Background: FW-037.)`, which today
  sits whole on one line.
- **The handover's diagnosis of the failing take-version case, checked and true.**
  `--guard take-version` printed `Tests:       1 failed, 74 passed, 75 total`, the case
  `the day a project took the test replay › keeps the day on a later take`, thrown from
  the test's `commit('an earlier day, set by hand')` at line 1616 with git's commit
  exiting non-zero. The case takes a release, which records today's day in the
  project's time zone, then sets `replayFrom` by hand to `2026-12-20` and commits. On
  2026-12-20 the hand-set value equals the recorded one, the file is unchanged, and the
  commit has nothing to commit. `guards/take-version.test.js` is not in this diff, so
  the main branch fails the same way today and passes on any other day.
- **Scope.** `git diff --stat origin/main...HEAD` lists eleven files, `578 insertions(+),
  160 deletions(-)`, each in the File Structure table, and no other.
- **The test branch carries this text.** `git diff --stat` between
  `framework/workflow.md` at `178f700` and `.claude/framework/workflow.md` at
  `origin/probe/workflow-keeps-only-instructions` (`a43b9d7`) printed nothing, and that
  branch holds the background page, so the after arm loaded the workflow reviewed here.
- **The comparison key against both workflows.** All 41 lettered steps of
  `.review-evidence/comparison/key.md` were checked, not a sample: for each, one or two
  phrases that state the step (55 in all) were searched, white space collapsed, in the
  workflow before and after. All 55 are in both. No keyed step rests on text that exists
  only before the change.
- **Not re-graded: the six answers.** They are not in the repository, so that each
  answer names each keyed step, and that no session made a tool call, rest on the
  author's reading alone. What the reviewer could establish is narrower: the key asks
  only for steps both workflows state, and the after arm ran on the reviewed text.

### Found

Public exposure: the whole diff was read for people's names, customers, other projects'
names or internals, home paths and hostnames, and searched for home paths, addresses,
session ids and web addresses: nothing. The moved stories keep "one project", "an
adopting project" and "here" as they stood. "The developer's own computer" says where a
run happened, as the criterion does, and names no computer; the measurement names its
tool, version, operating system and architecture.

**To fix before merging:**

1. **A paragraph moved whole and stranded the one after it.** The workflow now reads,
   under the closeout table, straight from "…and nothing ever reports it. (Background:
   *Documents left to drift*.)" to "**Telling the two apart is a command, not a
   judgment.** … reports each script that differs outside them — the kind this row sends
   upstream". "The two" and "this row" were set up by the paragraph that left, *Why that
   last row is worded around the kind of change*: "A project holds customised copies of
   scripts the blueprint ships, and they are *supposed* to diverge … The one that must
   travel is the other kind — a defect in the shared mechanism, which is wrong in every
   project that was set up with it." A reader who has never seen the old text cannot
   tell what two things, or which of eleven rows. That paragraph also held a mechanism,
   not only an account of wording: that a project's copy differing from the shipped one
   is intended, and that only a defect in the shared part travels. The table row keeps
   the second half in its parenthesis; the first half is now stated nowhere in the
   workflow. Decision 1 says what to do: keep a shorter sentence with the mechanism,
   naming the two kinds and the row, and let the original stay on the background page.
   The after arm's answers to situation 7 could lean on the prompt, which itself asks
   "how do you tell the two apart"; a session reading the closeout cold has no such help.
2. **The verification entry and the handover count 37 keyed steps; the key has 41.**
   `grep -c` for the lettered lines of `.review-evidence/comparison/key.md` prints `41`
   (4, 5, 7, 5, 11, 6 and 3 for situations 1 to 7). Either the count is wrong, or four
   steps were not graded, or the key in the evidence folder is not the one graded. Only
   the author, who holds the answers, can say which. The entry in `docs/verification/`
   is the evidence for criterion 3, so it states the right figure, and that every step
   of this key was graded in all six answers, before it merges.
3. **The story under FW-040 does not justify FW-040.** FW-040 decides that a session
   creates its branch in a worktree of its own. The paragraph placed under it ("Found
   reviewing the hook FW-040 added: the executor's probe passed but could not say
   whether the hook had fired…") is the occasion for a rule about probes, *Judge the
   check by what the agent did*, and only mentions the hook that decision added. By
   Decision 2 and by FW-127's own words ("a story that is the evidence for a decision")
   it belongs on the background page, in *Probes that proved nothing*, with the pointer
   changed to match. The guard cannot see this.

**Smaller, for the same pass:**

4. **The block quote under FW-080 is a weaker fit than the other four.** It tells of a
   review that implemented, and itself reviewed, design changes the developer had
   approved. That is the occasion for the two paragraphs before the FW-080 paragraph
   (*Asking the developer does not convert a judgment call into a mechanical one*, *The
   signal is the kind of defect*), which no decision records. FW-080's own evidence is
   another event, feedback folded into a running item. Under FW-080 "did the opposite"
   reads as the opposite of that decision, which is close but not what the story says.
   The author's call; the background page is the safer place. FW-004 (three
   paragraphs), FW-037 and FW-039 fit: each story is the kind of evidence the entry
   already rests on.
5. **One kept sentence lost its referent.** In *Branching*, "These are the
   highest-leverage files in the repository…" now opens a paragraph of its own, after a
   paragraph about the doc closeout; "these" reaches back two paragraphs to the files
   the bullet opens with. Naming the files would cost a few words.
6. **FW-127 and the release note are slightly untrue of the diff.** Both say the
   paragraph a story left "ends" with the pointer; in *Merging* the pointer to *Re-runs
   that failed again* sits in the middle of its paragraph, and the note at the top of
   the workflow says "a paragraph that ends" too. FW-127 says "five of the workflow's
   stories are evidence for a decision already here"; seven passages went under five
   decisions (six under four if finding 3 is taken). The rest of FW-127 and of the
   `RELEASES.md` lines is true: 21 passages (counted in `.review-evidence/moved.json`),
   about 3,800 of 73,000 characters, word for word, nothing deleted, no instruction
   changed, about a twentieth shorter.
7. **The verification entry has a sentence starting in lower case** ("the cloud half of
   the backlog item's third criterion…").
8. **The background page's "From" lines nest italics** (`*Who does what, *The
   handovers…**`), which does not render as meant.

**Read and found sound:**

- **No instruction left the workflow, and none sits only on the background page or
  under a decision.** The two instructions the background page repeats ("A unit or
  render test does not stand in for it", "Put the prompt before these options, or pass
  it on stdin") are still in the workflow.
- **The four sentences shortened in place keep their mechanism**: clicking finds what
  re-run checks miss; a rendered page can differ from what its render tests pass on; a
  check that builds a real backlog item produces output that looks like real work; a
  periodic reminder lets versions drift. Three passages are mildly weaker and were
  judged acceptable: the three examples of what clicking found, the reason a manual
  check is kept small (the developer could not sustain about 25 steps), and "Measured
  with Claude Code 2.1.322 on Linux x86_64", without which the claim about where the
  prompt goes among the options no longer says in the workflow that it was measured on
  one version.
- **The note near the top reads clearly and tells an agent not to follow a pointer**
  ("nothing in it is needed to act"). Whether sessions read the background anyway is
  untested: the comparison denied every tool and its prompt said not to follow
  pointers.
- **The guard checks what Decision 5 says.** What it cannot catch: it compares sets, so
  removing one of the three pointers to FW-004 or one of the four to *Probes that
  proved nothing* passes; it does not read a story's text, so a section emptied or
  reworded passes; a pointer written without its closing `.)` is not seen as a pointer
  at all; whether a pointer sits on the paragraph its story left, whether a story
  justifies its decision (finding 3), and whether a paragraph that stays still reads
  alone (finding 1) are outside it. For loading, it reads three templates only.

### Outstanding disposition

- **The cloud half of criterion 3** (three fresh project threads once a release carrying
  the change is installed here, recorded as a second round of the verification entry):
  no backlog item carries it. The item is `shipped` on this branch, and a note in a
  verification entry is read by nothing, so as it stands the second round depends on
  someone remembering. It needs a backlog item, which does not exist; the reviewer
  invents no id. The author adds it with `/idea` before merging and names it here. That
  round can also watch the calls for reads of the background page, which the first
  round could not show.
- **The test branch `probe/workflow-keeps-only-instructions` stays on `origin`**: to be
  deleted by the developer once the second round is recorded. It belongs in the same
  backlog item; no id exists yet.
- **The failing take-version case** (from *What the plan got wrong*): the diagnosis is
  confirmed above. The branch `fix/take-version-case-fails-on-one-day` exists in this
  checkout's repository but was not on `origin` when the reviewer looked, and no backlog
  item names it; the reviewer could not confirm a pull request. This plan's required
  check cannot pass on 2026-12-20 without it.
- **A criterion only the developer can observe:** none beyond the second round above.
  No symptom was reported after the handover.

### Learnings routed

- **A paragraph that moves whole can strand the paragraph after it** (finding 1), and
  neither a sentence check nor the guard sees it: both look at what left, not at whether
  what stayed still reads alone. FW-054's consequence says the same of a rule that
  "reads as unexplained after a story leaves it". Not written anywhere by the reviewer,
  who may edit only this file: proposed to the author as a sentence in FW-127's
  Consequences when finding 1 is fixed.
- **A figure in a verification record that can be counted from a file was not counted
  from it** (finding 2). Particular to this entry; not routed.
- **A test that sets "an earlier day" to a fixed date fails on that date.** Being fixed
  on its own branch; whether it generalises to a rule about dates in tests is that
  change's closeout, not this one's.

### Merged because

Not yet fit to merge: findings 1, 2 and 3 are fixed first, and the second round of the
comparison gets a backlog item; after that the move is sound, since every sentence that
left is present word for word, no instruction moved, the guard goes red on both
re-breaks, and every keyed step of the comparison is stated in the workflow before and
after.

### Review of the fix

Reviewed on 2026-12-20 by a second fresh reviewer: Claude Fable 5.2 as a subagent of a
Claude Code cloud session, with only the repository and the branch (git 2.43.0, node
v22.23.5, Jest from `.self-check/`, Linux x86_64). Reviewed commit `867258e`, which
holds the fixes, against `178f700`, which the first reviewer saw. The branch's merge
base is still `1353376`; after a fetch `origin/main` is at `a8bcdfa`, five commits
ahead, so the branch rebases before it merges. This reviewer edited this section only,
committed nothing and pushed nothing, and fixed nothing it found.

**Each finding, and whether its fix holds:**

1. **Holds.** Read cold, the closeout now goes from the table to *This step is the one
   most worth keeping* and then to a paragraph that opens "A project's copies of the
   scripts the blueprint ships are meant to differ in what the project owns, so the row
   above for a defect in a file the blueprint also ships sends upstream only a defect in
   the shared mechanism." "The two" now has its two kinds in the sentence before it (a
   difference in what the project owns, a defect in the shared mechanism), and "this
   row" is the row that sentence names by its own first words. The mechanism is back in
   the workflow. The sentence is true of the paragraph that left (`git show
   origin/main:framework/workflow.md`, "**Why that last row is worded…"), which said
   the copies "are *supposed* to diverge" and that "the one that must travel is the
   other kind — a defect in the shared mechanism". The old paragraph and *This row
   exists because that did not happen* are both whole on the background page, checked
   by script with white space collapsed.
2. **Holds.** `grep -cE '^[1-7][a-z]\. ' .review-evidence/comparison/key.md` prints
   `41`: 4, 5, 7, 5, 11, 6 and 3 for situations 1 to 7. The verification entry says
   "The key has 41 steps; all six answers name all 41", and the handover says 41 in
   *Verification results* and in *Fixes after the review*. That all 41 were graded
   rests on the author's word, as before.
3. **Holds.** The sentence "Found reviewing the hook FW-040 added: …reaching the agent."
   is once in the old workflow, once on the background page under *Probes that proved
   nothing*, and in neither the new workflow nor the decision record (script, white
   space collapsed). The entry FW-040 is identical to `origin/main`'s. The pointer on
   *Judge the check by what the agent did* now names *Probes that proved nothing*, and
   that section's "From" line names "judging by what the agent did" in the order the
   workflow has it.
4. **Holds.** The block quote's three sentences are once in the old workflow, once on
   the background page as *A review that redesigned what it reviewed*, without the `>`
   marks, and nowhere else. FW-080 is identical to `origin/main`'s. The pointer sits at
   the end of the last paragraph of *When review finds a defect*, the paragraph the
   quote followed.
5. **Holds.** "Rules and framework documents are the highest-leverage files in the
   repository" names what the bullet it sits in opens with (`.claude/rules/`,
   `.claude/rule-additions/`, `.claude/framework/`), and what "these" meant in the old
   text ("commits touching the instruction layer").
6. **Holds, with one clause that does not (new finding A).** Every pointer was checked
   by script, each paragraph and list item flattened so a pointer wrapped over two
   lines is seen whole: 20 pointers, each the last thing in its paragraph or list item,
   one per paragraph. The 21st `(Background: …)` is the note at the top, which explains
   the form and points nowhere. `RELEASES.md` was not changed by the fix and did not
   need to be: "A paragraph a story left ends `(Background: …)`" is now true, and the
   workflow is 4.8% shorter, "about a twentieth". FW-127 now says "about 3,500 of its
   73,000 characters" (3,494 of 73,014) and "five of the workflow's passages are
   evidence for three decisions": `.review-evidence/moved.json` lists 21 passages, 5
   under FW-004 (three), FW-037 and FW-039, and 16 in the page's ten sections, and the
   decision record has five paragraphs starting *From the workflow*.
7. **Holds for the lower-case sentence; the added sentence miscounts (new finding
   B).** "The cloud half of the backlog item's third criterion…" now starts with a
   capital.
8. **Holds.** No "From" line on the background page nests italics; each has at most one
   italic span.

**The outstanding items:**

- **The cloud half has a backlog item.** `shorter-workflow-is-compared-in-cloud-threads`
  is in `feature-catalog.yaml` as `idea`, parses as YAML, and has four criteria, each
  observable: three fresh project threads graded against the key of 41 steps and
  recorded as a second round; the record says whether a thread opened the background
  page or a decision; a missed step is filed as a defect; the test branch is deleted
  from `origin`. It carries both the cloud round and the deletion, and the first
  reviewer's wish to watch for reads of the background page. See new finding C for what
  it rests on.
- **Pull request 607 exists and has not merged.** `gh api repos/fcapurso/tropis/pulls/607
  --jq '{state,merged,title}'` printed `{"merged":false,"state":"open","title":
  "fix(guards): the take-version case on keeping the replay day passes on every
  date"}`; it has auto-merge set, its head is `fix/take-version-case-fails-on-one-day`,
  and its merge state read `blocked`. Until it merges and this branch rebases on it,
  this plan's required check cannot pass on 2026-12-20.
- **The test branch** `probe/workflow-keeps-only-instructions` is on `origin` at
  `a43b9d7`, as recorded.

**Checks re-run:**

- `wc -m framework/workflow.md` printed `69520 framework/workflow.md`. With `73014`
  before, that is 3,494 characters, 4.8%, as the handover now says.
- `python3 .review-evidence/nothing-deleted.py` printed `652 sentences; 2 not found
  whole`, the handover table and `**Say in the prompt that the output is a probe and
  will be discarded.**`, the same two artefacts the first review checked by hand.
- `bash scripts/check-blueprint.sh --guard workflow-background` printed `Tests:
  7 passed, 7 total` and `Guard workflow-background passed against the export of HEAD.`
  The section *A review that redesigned what it reviewed* is pointed at only by a
  pointer wrapped over two lines, so the pass shows the guard reads a wrapped pointer.
- `--guard framework-integrity` printed `Tests:       1 passed, 1 total` and `Guard
  framework-integrity passed against a clean composed project.`
- `--guard private-material` printed `Tests:       30 passed, 30 total` and `Guard
  private-material passed against the full copy of HEAD.`
- `git diff --stat origin/main...HEAD` lists eleven files, `896 insertions(+), 164
  deletions(-)`: the eleven of the File Structure table and no other.
- Not asked for, run because the fix added a backlog item: `npm --prefix .tropis test`
  printed `Test Suites: 19 passed, 19 total` and `Tests:       318 passed, 318 total`,
  so the backlog and the rebuilt board are consistent by the installed release's checks.
- The second plant in `scripts/check-blueprint.sh` still finds its line:
  `(Background: FW-037.)` sits whole on line 569 of the workflow.
- **The full self-check was not run**, on instruction: the host's required check runs
  it on the same commit before anything merges.

**Every changed line of the workflow between `178f700` and `867258e` was read.** Five
hunks: two pointers renamed, one sentence's subject named, one pointer moved to its
paragraph's end, one sentence added to the closeout. No instruction was lost or
changed, no story is left in the workflow, and no new stranded reference was found.

**New, none of it fixed by this reviewer:**

- **A. FW-127's new clause does not describe the one case it was written for.** It says
  that where a whole paragraph moved, "the one before it carries the pointer, and keeps
  in a sentence of its own whatever the next paragraph leaned on". In the closeout the
  paragraph before the one that moved is *This step is the one most worth keeping*,
  which carries another pointer and no such sentence; the new sentence and the pointer
  are in the paragraph after, the one that leaned. The handover's judgment call ("leaves
  its pointer on the paragraph before it … the two closeout paragraphs") is loose in
  the same way. Small: a wording fix in FW-127, such as saying the sentence is kept in
  the paragraph that leaned on it.
- **B. The verification entry says "four passages changed" and lists five.** One
  sentence in the closeout, one subject named, two stories moved, one pointer moved:
  five passages, and the diff has five hunks. "Restored" is also loose: the sentence is
  new, and it restores a mechanism, not old words. Small, but it is a count in the same
  record whose count was finding 2.
- **C. The follow-up item rests on files the repository does not hold.** Its first
  criterion names "the prompt of the first comparison" and "its key of 41 steps". Both
  exist in this worktree's `.review-evidence/comparison/`, which is excluded from
  commits, and the worktree is removed at merge. The handover says the prompt is also
  in the project's shared files; it does not say so of the key, and the item's `refs`
  name only the verification entry, which says where neither is. If the key is lost,
  the second round cannot be graded "against the same key". Not a defect of the diff,
  but to settle before the worktree is removed: keep the key where the item can name
  it, and name it in the item or the entry.
- **D. Stale, not wrong enough to matter:** *What the plan got wrong* still says "the
  stories are 5.2% of the workflow", the figure before the fixes; the workflow is now
  4.8% shorter.

**Is not running the comparison again defensible?** Yes, in this reviewer's judgement.
Of the five changed passages, three touch situations of the prompt: the pointer under
situation 1's paragraph changed its target, the pointer in situation 4's paragraph
moved to the paragraph's end, and the closeout paragraph of situation 7 gained a
sentence. The prompt forbids following a pointer, and a pointer's name or place changes
no step. The added sentence says, more plainly, what the before arm's old paragraph
said, and agrees with steps 7a to 7c of the key, which all three after answers named
without it; it can make situation 7 easier, not harder. The pointer in situation 5's
paragraph also changed its target only. The renamed subject in *Branching* is in none
of the seven situations. So no changed passage removes or alters a keyed step, and the
second round, on the released text, covers the final wording. It remains untested, and
the verification entry says so.

**Could not check:** the six answers and their streams, which are not in the
repository, so the grading of all 41 steps and the absence of tool calls rest on the
author's reading; whether the key or the prompt is in the project's shared files, which
this reviewer was told not to open; why pull request 607 reads `blocked` and whether it
will merge; the full self-check, left to the host's required check.

Fit to merge: every fix the first review asked for holds on the evidence above, the
fixes lost no instruction and stranded nothing new, and what remains (A, B and D as
small wording, C before the worktree is removed, pull request 607 merged and this
branch rebased on it) changes nothing a session is told to do.
