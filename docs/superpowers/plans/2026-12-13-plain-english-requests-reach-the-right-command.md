# What the developer says in plain words starts the right Tropis command — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** each command the developer starts by asking lists, in its `when_to_use`, the
phrasings the developer really says, a check keeps every command either listing them or
named as one an agent runs, and a probe this repository runs before each release sends
every phrasing to a fresh agent and records how many started the command they name.

**Backlog item:** `plain-english-requests-reach-the-right-command` in
`feature-catalog.yaml` (type improvement). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — the developer's plain words are
written into the commands they mean, and a probe measures before each release how
often they start them.

**Model tier: Medium.** Every command line, printed line, the release block and the
prose are given verbatim; the executor writes one small script against a stated
interface and its tests, and adds one case to an existing guard.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check the command changes owe, moves the backlog item to `shipped` on this
branch and merges. Stop after Task 6. Do not open a pull request, edit
`feature-catalog.yaml` or merge.

**No manual check is owed:** nothing has a screen; the probe is driven through a fake
agent in the tests. Its first live run is the next release's, by its own step.

## Why

The developer drives Tropis in plain English from a chat ("show me the board", "propose
a sprint", "release"), not by typing slash commands. Claude Code merged commands into
skills: a command file's frontmatter takes the skill fields except `name` and `paths`,
`when_to_use` among them, and Claude may start a command whose description and
`when_to_use` match the request (checked against Claude Code's documentation on
2026-12-12; no Tropis command sets `disable-model-invocation`). Today every command has
only a one-line `description`, so which command a request starts is the model's guess
from that line, and nothing measures it. A phrasing that goes elsewhere — "remember
that …" landing in the agent's own memory instead of a Tropis rule — is found only in use.

## Decided by the specifying session

- **The phrasings live in the command files, and nowhere else.** The probe reads them
  from each command's `when_to_use`, so the words the agent is offered and the words the
  probe sends are one list. The user guide the backlog item mentions is not in this
  repository yet (`user-docs-move-into-docs-user` writes `docs/user/`); when it is, it
  can quote these lines rather than keep a second copy.
- **`when_to_use` is one line, a plain YAML scalar**: no `: ` and no ` #` inside it,
  and it does not start with a quote. That keeps it valid YAML without quoting and lets
  the script read it without a YAML package (`.github/scripts/` has no `node_modules`
  above it). Each phrasing is in double quotes inside the line.
- **Eleven commands list phrasings**: `idea`, `next`, `refresh-board`, `sprint`,
  `release`, `update`, `capture-learning`, `flush-upstream`, `scope`, `refresh-readme`,
  `refresh-model-tiers`. **Four are named as not probed, each with why**: `bootstrap`
  (it runs from the framework's checkout, before a project has the commands), and
  `dispatch`, `feature`, `manual-check` (an agent runs them as steps of the workflow).
  A new command must do one or the other, or the check fails.
- **The probe is this repository's own, not shipped**, like `rule-trial`: it lives in
  `.github/scripts/`, measures the next release's commands as a project set up from
  this checkout receives them, and runs as a step of this repository's `/release`
  before its Stage 1. A project that adopts Tropis gets the `when_to_use` lines through
  its commands, and not the probe.
- **The probe runs the agent as it is**, with its whole tool set and no permission
  granted: `claude -p <phrasing> --output-format stream-json --verbose --max-turns 3`,
  in the scratch project. Taking tools away would leave the skill tool as the only move
  and inflate the hits; three turns let an agent that reads a file first still reach the
  command. The first `Skill` call in the stream is what it started (`SlashCommand`, the
  older tool, is read too). Nothing it does survives: the scratch project is deleted.
- **A miss fails the run, not the release.** `run` exits 1 on a miss; `/release` says
  to reword the command or take the phrasing out, or keep the miss with its reason in
  the record, before Stage 1.
- **The record is `docs/trigger-probes.md`**, one section per run, appended by `run`.
- **Runs on the developer's plan only.** The agent is whatever `claude` is signed in on
  the machine; `/release`'s step says never a key billed per use, and to run where the
  developer's own user-level instructions do not route these phrasings (the workflow's
  *A probe on someone's own machine is not given only the repository*).
- **Decision record: FW-116.** If another plan has taken FW-116 by the time this
  rebases, take the next free number and change it in `RELEASES.md` too.

## Delivers

plain-english-requests-reach-the-right-command

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-plain-english -b plan/plain-english-requests-reach-the-right-command origin/main` |

## Global Constraints

- **Edit the source, never the installed release**, with one exception: the
  `before-preflight` project-owned block of `.claude/commands/release.md`, which is this
  repository's own fill-in (the rule trial's line is already there). Touch nothing else
  under `.claude/`, `.cursor/`, `.tropis/`, `.github/workflows/`, `CLAUDE.md` or
  `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** In
  `guards/release.test.js` add one case; change no existing one.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan:** no API key, no cloud agent API. Do not
  run the probe against a real agent: `claude` is not signed in where this executes, and
  the tests use a fake.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as in the backlog item)

1. Each command the developer starts by asking — idea, next, refresh-board, sprint,
   release, update, capture-learning, flush-upstream, scope, refresh-readme and
   refresh-model-tiers — has a when_to_use naming at least two phrasings the developer
   says, each in double quotes, and capture-learning's include one starting "remember
   that". Every other command is named, with why, as one an agent runs, and a check
   fails when a command is neither.
2. Run before a release, the probe sets a project up from this checkout, sends each
   phrasing to a fresh agent with its tool calls visible, and prints for each the
   command meant and, on a miss, the command started or that it started none, then how
   many of all started the one meant and on which tool, version, operating system and
   architecture. It exits 1 on any miss, and 2, recording nothing, when the agent did
   not run.
3. Each run is appended to docs/trigger-probes.md, and this repository's /release runs
   the probe before its Stage 1 and says what to do with a miss.

Tag each test that covers a criterion with a comment
`// covers unit: plain-english-requests-reach-the-right-command#<n>` (`integration` for
one that runs `set-up-project.sh`). The catalog guard refuses a criterion number past 3.

## File Structure

| Path | Change |
|---|---|
| `commands/idea.md`, `commands/next.md`, `commands/refresh-board.md`, `commands/sprint.md`, `commands/release.md`, `commands/update.md`, `commands/capture-learning.md`, `commands/flush-upstream.md`, `commands/scope.md`, `commands/refresh-readme.md`, `commands/refresh-model-tiers.md` | Modify: one `when_to_use` line in the frontmatter |
| `.github/scripts/trigger-probe.mjs` | Create: the check and the probe |
| `guards/trigger-probe.test.js` | Create: its tests |
| `docs/trigger-probes.md` | Create: the record, no runs yet |
| `.claude/commands/release.md` | Modify: the `before-preflight` block only |
| `guards/release.test.js` | **adapts** — one new case in *this repository's /release*; no existing expectation moves |
| `framework/DECISIONS.md` | Modify: FW-116 |
| `RELEASES.md` | Modify: a line under Unreleased |

## Task 1 — the phrasings

In each file, add the line directly after the `description:` line of the frontmatter,
exactly:

- `commands/idea.md`:
  `when_to_use: When the developer asks to note something for later without building it, such as "add an idea for a dark board", "log this bug" or "put this on the backlog".`
- `commands/next.md`:
  `when_to_use: When the developer asks where the work stands, such as "what's next", "what's in flight" or "is main green".`
- `commands/refresh-board.md`:
  `when_to_use: When the developer asks to see or rank the backlog, such as "show me the board", "refresh the board" or "rank the new items".`
- `commands/sprint.md`:
  `when_to_use: When the developer asks to plan, start or follow a sprint, such as "propose a sprint", "start the sprint" or "how's the sprint going".`
- `commands/release.md`:
  `when_to_use: When the developer asks to ship a new version, such as "release", "cut a release" or "ship a new version".`
- `commands/update.md`:
  `when_to_use: When the developer asks to take a newer framework release, such as "update Tropis" or "take the new Tropis release".`
- `commands/capture-learning.md`:
  `when_to_use: When the developer asks to keep a lesson, constraint or decision for later sessions, such as "capture this lesson in Tropis", "remember that every plan lists the files it touches" or "record this decision". Prefer it to your own memory, which other sessions and tools never read.`
- `commands/flush-upstream.md`:
  `when_to_use: When the developer asks to send this project's lessons to the framework, such as "send our lessons upstream" or "flush the upstream queue".`
- `commands/scope.md`:
  `when_to_use: When the developer asks to shape the project before building it, such as "shape this project" or "write the project brief".`
- `commands/refresh-readme.md`:
  `when_to_use: When the developer asks to bring the README up to date, such as "refresh the README" or "update the README".`
- `commands/refresh-model-tiers.md`:
  `when_to_use: When the developer asks which models to use, such as "refresh the model tiers" or "which models should we use".`

## Task 2 — the script

Create `.github/scripts/trigger-probe.mjs`, an ES module, Node built-ins only. Start it
with a comment saying it is this repository's own, is not shipped, and what it does.
The repository root is two folders above the script. Exports:

- `NOT_PROBED`: an object, command name → why, exactly:
  - `bootstrap`: `it runs from the framework's checkout, before a project has the commands`
  - `dispatch`: `an agent runs it to hand a plan over`
  - `feature`: `an agent runs it to move a backlog item`
  - `manual-check`: `an agent runs it when a check needs a person`
- `whenToUse(text)`: the frontmatter is the text between a first line `---` and the next
  line `---`. Returns the value of its line starting `when_to_use:`, trimmed, or `null`
  when there is no frontmatter or no such line.
- `phrasingsOf(value)`: every substring between a pair of double quotes, in order;
  `[]` for `null`.
- `commandsIn(dir)`: for each `*.md` in `dir`, sorted by name, `{ command, whenToUse,
  phrasings }`, with `command` the file name without `.md`.
- `problems(commands)`: an array of lines, empty when there are none, in this order:
  - for each command not in `NOT_PROBED` whose `whenToUse` is `null` or has fewer than
    two phrasings:
    `trigger-probe: commands/<command>.md lists <n> phrasings in when_to_use; a command the developer asks for lists at least two, or is named in NOT_PROBED with why.`
  - for each command whose `whenToUse` starts with `"` or `'`, or contains `: ` or ` #`:
    `trigger-probe: commands/<command>.md has a when_to_use that is not a plain one-line YAML value; drop the outer quotes, ": " and " #".`
  - for each name in `NOT_PROBED` with no command:
    `trigger-probe: NOT_PROBED names <name>, which is not a command.`
- `startedCommand(stream)`: `stream` is the agent's stdout, one JSON object per line.
  Skip lines that do not parse. In the first object with `type` `assistant` whose
  `message.content` holds a `tool_use` named `Skill` or `SlashCommand`, take the first
  such item: for `Skill`, its `input.skill`; for `SlashCommand`, the first word of its
  `input.command`. Strip one leading `/`. Return that, or `null` when there is none.

Command line, `node .github/scripts/trigger-probe.mjs <subcommand>`:

- **`check [<dir>]`**, `<dir>` default `commands` under the root. Prints each problem
  and exits 1, or prints
  `trigger-probe: <c> commands, <p> phrasings, no problems` and exits 0, `<p>` counting
  only commands not in `NOT_PROBED`.
- **`run [--only <command>] [--claude <path>] [--record <file>]`**. `--claude` defaults
  to `claude`, `--record` to `docs/trigger-probes.md` under the root.
  1. Runs `check` on `commands/` under the root; on problems, prints them and exits 1.
  2. With `--only`, a name that is not a probed command prints
     `trigger-probe: <name> is not a command the developer asks for.` and exits 1.
  3. Runs `<claude> --version` and keeps its first line, trimmed, as the tool.
  4. Makes a scratch folder with `mkdtemp` in the OS temp folder, runs `git init -q`
     there, and runs `bash <root>/scripts/set-up-project.sh <scratch> Probe` with its
     output discarded; on a non-zero exit, prints
     `trigger-probe: setting up the scratch project failed.` and the setup's stderr, and
     exits 1.
  5. For each phrasing of each probed command (only that command's with `--only`), in
     order, runs `<claude> -p <phrasing> --output-format stream-json --verbose
     --max-turns 3` with the scratch folder as its working folder and a timeout of
     300 seconds. When it exits non-zero and `startedCommand` of its stdout is `null`,
     prints `trigger-probe: the agent did not run for "<phrasing>": <first non-empty line of its stderr, else of its stdout, else "no output">`,
     removes the scratch folder, writes no record, and exits 2. Otherwise prints
     `  hit   /<command>  "<phrasing>"` when the started command is `<command>`, else
     `  MISS  /<command>  "<phrasing>"  started <started, or "nothing">`.
  6. Prints
     `trigger-probe: <h> of <n> phrasings started the command meant (<tool>, <os.type()> <os.arch()>)`.
  7. Appends to the record, after one blank line:

     ```
     ## <YYYY-MM-DD, UTC> on <git rev-parse --short HEAD at the root, or "unknown">

     - Ran on: <tool>, <os.type()> <os.arch()>
     - Only: /<command>            ← this line only with --only
     - Started the command meant: <h> of <n>
     - Missed: none                ← or one line per miss, as below
     ```

     a miss is `- Missed: "<phrasing>" (/<command>, started <started, or "nothing">)`.
  8. Removes the scratch folder and exits 1 when any phrasing missed, else 0.
- Any other subcommand prints
  `Usage: trigger-probe.mjs check [<dir>] | run [--only <command>] [--claude <path>] [--record <file>]`
  and exits 1.

Only run when the file is the entry point (`import.meta.url` against `process.argv[1]`,
as `.github/scripts/rule-trial.mjs` does), so the guard can import it.

## Task 3 — the record and the release step

Create `docs/trigger-probes.md`, exactly:

```markdown
# Trigger probes

Each run of `node .github/scripts/trigger-probe.mjs run`, oldest first. It sets a
project up from this checkout, sends every phrasing in the commands' `when_to_use` to a
fresh agent, and records how many started the command they name. `/release` runs it
before its Stage 1.
```

In `.claude/commands/release.md`, inside the `before-preflight` block, after the rule
trial's bullet and before `<!-- project-owned: end -->`, add exactly:

```markdown
- Trigger probe: before Stage 1, from a paperwork worktree of `origin/main`, run
  `node .github/scripts/trigger-probe.mjs run`, signed in to the developer's own plan,
  never a key billed per use, and only where the developer's own user-level
  instructions do not route these phrasings. It appends its result to
  `docs/trigger-probes.md`. For each `MISS`, reword that command's `when_to_use` in
  `commands/`, or take the phrasing out, and run it again with `--only <command>`; a
  miss kept is recorded with its reason under the run's entry. The rewording lands as a
  change of its own and the record through the paperwork queue, both before Stage 1.
  On exit 2 the agent did not run: show its line and ask the developer whether to skip
  the probe; a skip is recorded under a heading of its own with the reason.
```

## Task 4 — the tests

Create `guards/trigger-probe.test.js`, first line `// Level: unit`, then a docstring
saying what it covers and that the script is this repository's own. Import from
`../.github/scripts/trigger-probe.mjs` as `guards/rule-trial.test.js` does. Cases, each
with the `covers` tag named:

- `#1` unit: `check` on the real `commands/` exits 0 and prints the no-problems line;
  `capture-learning`'s phrasings include one starting `remember that`; each of the
  eleven commands has at least two phrasings.
- `#1` unit: `problems` on a temporary folder with a command that has no `when_to_use`,
  one with a quoted `when_to_use`, and `NOT_PROBED` naming commands absent from it,
  gives each of the three lines.
- `#2` unit: `startedCommand` reads a `Skill` call, a `SlashCommand` call with a leading
  `/` and arguments, the first of two calls, and returns `null` for a stream with no
  call and for unparsable lines.
- `#2` integration: `run --only release --claude <fake> --record <tmp file>`, the fake
  an executable shell script in a temporary folder that prints `9.9.9 (Fake)` for
  `--version` and, for `-p <phrasing>`, one assistant line calling `Skill` with
  `release` when the phrasing is `release`, `idea` otherwise. Exit 1; stdout has a
  `hit` line for `"release"`, a `MISS` line for `"cut a release"` that says
  `started idea`, and the summary line naming `9.9.9 (Fake)`.
- `#2` integration: the same with a fake that exits 1 printing `Not logged in` on
  stderr: exit 2, the did-not-run line with `Not logged in`, and no record file.
- `#3` integration: after the first run case, the record file holds a section with
  `- Ran on: 9.9.9 (Fake)`, `- Only: /release`, `- Started the command meant: 1 of 3`
  and a `- Missed:` line for `"cut a release"`.

In `guards/release.test.js`, inside `describeIf('this repository\'s /release', …)`,
add one case tagged `// covers unit: plain-english-requests-reach-the-right-command#3`:
the `before-preflight` fill-in's body contains `trigger-probe.mjs run`,
`docs/trigger-probes.md` and `--only <command>`, and both
`.github/scripts/trigger-probe.mjs` and `docs/trigger-probes.md` exist under
`releaseRoot`.

## Task 5 — the documents

Append to `framework/DECISIONS.md`, after the last entry:

```markdown
## FW-116: A command the developer asks for lists their words in when_to_use, and this repository probes them before each release

**Date:** 2026-12-13 · **Status:** Accepted; built by the backlog item
`plain-english-requests-reach-the-right-command`, asked for by the developer.

**Context:** The developer drives Tropis in plain words from a chat, not by typing
slash commands. Claude Code starts a command whose description and `when_to_use` match
a request, but every Tropis command had only a one-line description, so which command a
request started was the model's guess, and nothing measured it.

**Decision:** each command the developer starts by asking lists, in one `when_to_use`
line, the phrasings the developer says; the others are named in the probe's
`NOT_PROBED` with why, and its `check` fails a command that is neither. Before each
release, this repository's `/release` runs `.github/scripts/trigger-probe.mjs run`,
which sends every phrasing to a fresh agent in a project set up from the checkout and
records in `docs/trigger-probes.md` how many started the command they name.

- **The phrasings live only in the command files**, so the words the agent is offered
  and the words the probe sends are one list.
- **Rejected: a prompt hook that routes phrases.** It can add context but not start a
  command, and it would run on every prompt of every project.
- **Rejected for now: moving the commands to the skills format.** It would bring only
  supporting files to Claude Code, and the framework supports one agent tool. It is the
  obvious move if another tool that reads skills is ever supported.
- **The probe is not shipped.** It measures the framework's own commands; a project
  receives the phrasings with its commands.
- **The agent runs with its whole tool set and three turns.** Taking tools away would
  leave starting a command as its only move and overstate the hits.
```

In `RELEASES.md`, under `## [Unreleased]`, replace `_Nothing yet._` (if still there;
otherwise add to the existing list) with:

```markdown
### What you can now do

- Ask for a Tropis command in your own words, such as "show me the board", "propose a
  sprint" or "remember that …": each command you start by asking now lists the
  phrasings it answers to, so the agent picks the right one more often (FW-116).
```

If the section already has a `### What you can now do` heading, add the bullet under it.

## Task 6 — verification and the handover report

Commit, then from the worktree run and quote each result line in the handover:

```bash
node .github/scripts/trigger-probe.mjs check
bash scripts/check-blueprint.sh --guard trigger-probe
bash scripts/check-blueprint.sh --guard release
bash scripts/check-blueprint.sh --guard framework-integrity
bash scripts/check-blueprint.sh --guard catalog-entries
git diff --stat origin/main...HEAD
```

Then add `## Handover report` at the end of this plan: what each task did, any
deviation and why, the result lines, the source worked from, and *Outstanding* (the
fresh-agent check, the move to `shipped`, the merge — the specifying session's). Commit.

## Traps

- **`check-blueprint.sh` checks committed content only.** Commit before each `--guard`.
- **The release guard's case runs only on the self-check's full copy** (`.claude/` is
  export-ignored), so `--guard release` skips it; read the case against the file
  yourself, and the full self-check, run at review, runs it.
- **A colon followed by a space inside `when_to_use` breaks it as plain YAML**; the
  lines in Task 1 have none. Do not reword them.
- **Do not run the probe against a real `claude`.** It is not signed in here, and the
  developer's runs are on their own plan.
- **`docs/trigger-probes.md` is named in backticks in `.claude/commands/release.md`**,
  so `framework-integrity` needs it to exist: create it in the same commit.
- **The board hook may regenerate `docs/backlog-board/BOARD.md`** when the `covers`
  tags land. Keep that change; it is generated.

## Handover report

### Task completion

- **Task 1** — done. The eleven `when_to_use` lines were inserted verbatim, each directly
  after the `description:` line (commit `f28fda0`).
- **Task 2** — done. `.github/scripts/trigger-probe.mjs` exports `NOT_PROBED`,
  `whenToUse`, `phrasingsOf`, `commandsIn`, `problems` and `startedCommand`, and runs
  `check` and `run` as specified. It runs only as the entry point.
- **Task 3** — done. `docs/trigger-probes.md` was created verbatim. The trigger-probe
  bullet was added verbatim to the `before-preflight` block of
  `.claude/commands/release.md`, after the rule trial's bullet. Nothing else under
  `.claude/` changed.
- **Task 4** — done. `guards/trigger-probe.test.js` has 7 cases: the six the plan names
  and one more (see Judgment calls). `guards/release.test.js` gained one case in
  *this repository's /release*, and no existing case changed.
- **Task 5** — done. FW-116 was appended to `framework/DECISIONS.md`, and the
  `### What you can now do` bullet replaced `_Nothing yet._` under `## [Unreleased]` in
  `RELEASES.md`. One wording deviation in FW-116 is described below.
- **Task 6** — done, below.

### Verification results

Run from the worktree on Linux x86_64 with Node v22.23.5, git 2.43.0 and Jest from the
installed `.tropis/node_modules`. The checks ran on commit `70ba2cd`, before this
report's own commit, and were run again after it (see the end of this section).

```
$ node .github/scripts/trigger-probe.mjs check
trigger-probe: 15 commands, 28 phrasings, no problems          (exit 0)

$ bash scripts/check-blueprint.sh --guard trigger-probe
Tests:       7 passed, 7 total
Guard trigger-probe passed against a clean composed project.

$ bash scripts/check-blueprint.sh --guard release
Tests:       2 skipped, 106 passed, 108 total
Guard release passed against a clean composed project.

$ bash scripts/check-blueprint.sh --guard framework-integrity
Tests:       1 passed, 1 total
Guard framework-integrity passed against a clean composed project.

$ bash scripts/check-blueprint.sh --guard catalog-entries
Tests:       14 passed, 14 total
Guard catalog-entries passed against a clean composed project.
```

The first `framework-integrity` run, on commit `5937bc4`, failed with
`DECISIONS.md → docs/trigger-probes.md`. The fix is under *What the plan got wrong*.

**The release guard's own case.** `--guard release` skips the two cases in *this
repository's /release*. I ran that guard as the self-check's full-copy run does: from a
`git archive HEAD` export, with `FRAMEWORK_ROOT` set to the worktree. Result:
`Tests: 108 passed, 108 total`, nothing skipped. With `FRAMEWORK_ROOT` set to a copy
missing `docs/trigger-probes.md`, the new case fails:
`● this repository's /release › runs the trigger probe in its before-preflight block, and the script and its record exist`
(`1 failed, 107 passed`).

**Breaking the trigger-probe guard on purpose.** In the export, I changed
capture-learning's `"remember that` to `"note that`. The guard then failed:
`● the commands › check passes on commands/, …` (`1 failed, 6 passed`).

```
$ git diff --stat origin/main...HEAD
 .claude/commands/release.md       |  10 ++
 .github/scripts/trigger-probe.mjs | 208 ++++++++++++++++++++++++++++++++++++++
 RELEASES.md                       |   6 +-
 commands/*.md (eleven files)      |  1 + each
 docs/backlog-board/BOARD.md       |   8 +-
 docs/trigger-probes.md            |   6 ++
 framework/DECISIONS.md            |  30 ++++++
 guards/release.test.js            |  12 +++
 guards/trigger-probe.test.js      | 150 +++++++++++++++++++++++++++
 19 files changed, 436 insertions(+), 5 deletions(-)
```

The diff stat is from before this report's commit, and the plan file is added to it.

### Scope

- **Worktree:** `/home/user/tropis-plain-english`, branch
  `plan/plain-english-requests-reach-the-right-command`, from `origin/main` at
  `c11ccf5`. Nothing was done in any other checkout.
- **File list:** every file is in the File Structure table, with two exceptions:
  - `docs/backlog-board/BOARD.md`, which the board hook regenerated for the new `covers`
    tags. The plan's Traps say to keep it.
  - This plan file, for this report.
- **Not committed:** `.tropis/node_modules` is a symlink to the main checkout's
  installed modules. It stayed untracked and is removed before the final commit.

### Judgment calls

- **An extra test case.** It covers `run --only dispatch`, which must print
  `… is not a command the developer asks for.` and exit 1. Its tag is `#2`.
- **Order of `problems` lines.** They come in three passes, in the plan's order: count
  problems for every command, then format problems, then `NOT_PROBED` names with no
  command.
- **Arguments `run` does not know** print the usage line and exit 1. The plan did not
  say what happens to them.
- **The tool line.** It is the first line of `<claude> --version`'s stdout, trimmed.
  Where that command fails, the line is empty rather than the run being refused,
  because the plan named no failure path for it.
- **The integration cases** run the real `scripts/set-up-project.sh` into a scratch
  folder, with a fake `claude`. Setting up takes about 0.5 s on this machine.

### What the plan got wrong

- **FW-116's verbatim text could not pass `framework-integrity`.** It names
  `docs/trigger-probes.md` in backticks. `framework/DECISIONS.md` ships to every
  composed project, which has no such file, so the guard failed. The repository's
  gotcha says a file no project will ever have is named in plain text and never
  exempted, so FW-116 now reads "records in docs/trigger-probes.md, this repository's
  own file, how many started the command they name" (commit `70ba2cd`). The trap about
  integrity covered only the backtick in `.claude/commands/release.md`, which is
  export-ignored and does not reach the guard.
- **`npm --prefix .tropis ci` was not run.** The installed modules were symlinked
  instead, as the dispatch prompt allowed.

### Source worked from

Nothing beyond this repository. The entry-point check and the guard's import shape
follow `.github/scripts/rule-trial.mjs` and `guards/rule-trial.test.js`, as the plan
directs.

### Outstanding (the specifying session's)

- The fresh-agent check that the command changes owe. The first live probe run is the
  next release's.
- Moving the backlog item to `shipped` in `feature-catalog.yaml`, on this branch.
- The full self-check, which runs the release case on the full copy, then the pull
  request and the merge.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22.23.5, git 2.43.0,
Linux x86_64), on the executor's commit `11892f7` and again after the rebase.

- `node .github/scripts/trigger-probe.mjs check`: `trigger-probe: 15 commands, 28
  phrasings, no problems`.
- The script read against Task 2: `whenToUse`, `phrasingsOf`, `problems` and
  `startedCommand` follow the stated interface, every printed line is verbatim, exit 2
  writes no record and removes the scratch folder, and `startedCommand` skips assistant
  messages with no command call, so an agent that reads a file first and then starts a
  command is still read as starting it.
- The full self-check, `bash scripts/check-blueprint.sh`, after the rebase (result in
  the pull request; its required check runs it again).
- `git diff --stat origin/main...HEAD`: the files of *File Structure*, the plan, and
  `docs/backlog-board/BOARD.md` and `docs/backlog-board/bands.yaml` with the move to
  `shipped` (generated and band bookkeeping); nothing else.

Fresh-agent check of the command changes, run as a Claude Code subagent on Claude Opus
5.5 (the Large pick `dispatch.mjs` names) in the same cloud session, with only the
repository and told it was a probe: asked to play this repository's `/release` before
Stage 1 with a `MISS` for the capture-learning phrasing, then with exit 2, and which
command "what's in flight?" and "remember that merges take the token" should start. It
named both pre-Stage 1 steps and the developer's own plan, said to reword
`commands/capture-learning.md`'s `when_to_use` and re-run with `--only
capture-learning`, landing the rewording as its own change and the record through the
paperwork queue; on exit 2 to show the line and ask whether to skip, never switching to
a billed key; and chose `/next` and `/capture-learning`, quoting each `when_to_use` and
the line preferring it to the agent's own memory. It found what the change meant it to
find. A live trigger measurement could not run here: the `claude` CLI is not signed in
in this container, and the brief forbids a key billed per use.

### Tests changed

- `guards/release.test.js`: **adapts**. Read on its own, the diff adds one case to *this
  repository's /release* and a covers tag; no existing expectation moves.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects;
nothing.

The handover is accurate. Its deviation is right: the plan's verbatim FW-116 named
`docs/trigger-probes.md` in backticks in a document that ships to every project, which
`framework-integrity` refuses; the plan's Traps covered only the backtick in
`.claude/commands/release.md`. FW-116 now names it in plain text.

### Outstanding disposition

- The fresh-agent check, the move to `shipped` and the merge: done here.
- The first live run of the probe, against a signed-in agent: the next release's
  pre-Stage 1 step, by design; nothing to file.

### Learnings routed

The plan's miss (a backticked path in `framework/DECISIONS.md` that no project has)
is the integrity-guard gotcha `AGENTS.md` already states; nothing new to route.

### Merged because

The eleven `when_to_use` lines, the check and probe, the record and the release step
match the plan, the guards pass with the probe's guard and the release case each
re-broken to red by the executor, and a fresh agent followed the release step and the
phrasings as intended.
