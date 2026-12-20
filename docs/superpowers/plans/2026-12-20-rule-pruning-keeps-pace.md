# Rule files are trimmed as fast as they grow — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a release of this repository cannot be tagged while a rule file holds more
words than its budget, and the command `/release` runs before its pre-flight brings an
over-budget file back within it: one fresh agent tidies the whole file, a second checks
every change, and the developer accepts or refuses the result as one pull request. The
one-clause trial before a release gives way to it.

**Backlog item:** `rule-pruning-keeps-pace` in `feature-catalog.yaml` (type improvement,
six criteria).

**One plan:** what becomes true is one sentence: every rule file has a word budget that
a release cannot exceed, with one command that brings a file back within it.

**Model tier: Medium.** The command, the decision and every message are given verbatim;
the script and its guard are specified case by case and need care, not design.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check of the new command, writes the review record, moves the backlog item to `shipped`
and merges. Stop after Task 7: no pull request, no review record, no edit of
`feature-catalog.yaml`, `docs/backlog-board/bands.yaml` or `docs/backlog-board/BOARD.md`,
no merge.

**Manual check owed:** none. Nothing here has a screen.

**What the specifying session verified on 2026-12-20, against `origin/main` at `a8bcdfa`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- The spike this item waited on is answered:
  `docs/superpowers/specs/2026-12-20-rule-with-and-without-finding.md`. Its
  *Recommendations* are the source of the command's text below: the tidy-up pass needs
  a second agent that compares the list of changes with the diff; tidying alone gave 9%
  on `rules/planning.md`; the three-run comparison is for a deletion that changes what
  an agent is told, with six setup rules.
- `wc -w rules/*.md` prints 510 for `architecture.md`, 2064 for `catalogs.md`, 180 for
  `dependencies.md`, 1204 for `harness-scripts.md`, 1126 for `learnings.md`, 5553 for
  `planning.md` and 2009 for `tests.md`. `rules/incidents/` is a folder of records no
  session is delivered and has no budget.
- The one-clause trial is three files and one block: `.github/scripts/rule-trial.mjs`
  (subcommands `growth` and `check`), `guards/rule-trial.test.js`,
  `.claude/commands/rule-trial.md`, and the first bullet of the `before-preflight`
  project-owned block of `.claude/commands/release.md`. Checked with
  `git grep -n -F "rule-trial" -- . ':!docs/superpowers'`, which also finds: the record
  `docs/rule-trials.md`; `framework/DECISIONS.md` (FW-046, and one sentence of FW-060,
  which is history and stays); `.claude/framework/DECISIONS.md`, the installed copy,
  which changes only by installing a release; `feature-catalog.yaml`, where the shipped
  item `rules-are-retired-on-evidence` lists the three files as modules; and
  `guards/take-version.test.js` line 1135, a sample line a test writes into a scratch
  project's release command, which names nothing real and stays. The same search finds
  `guards/rule-trial.test.js` when run for `rule-trial.test`, so it can find a hit.
- No workflow runs the trial script: `git grep -n -F "rule-trial" -- .github/workflows`
  prints nothing, while `git grep -n -F "release.mjs" -- .github/workflows` finds two
  lines of `ci.yml`, so that search can find a hit.
- The release job is the `release` job of `.github/workflows/ci.yml`. After checking out
  the commit to tag it runs the step with id `notes`
  (`node .github/scripts/release.mjs check RELEASES.md "$VERSION"`), then
  `bash scripts/check-blueprint.sh`, then the step that tags. `guards/release.test.js`,
  describe `the release job`, reads the steps from `ci.yml` and runs each one's `run`
  text with `bash -e -c` in a scratch repository into which it copies only
  `.github/scripts/release.mjs` and a stub self-check. A step that runs another script
  therefore fails there until the guard's scratch repository holds that script and
  what it reads.
- `guards/release.test.js` already reads this repository's own release command under
  `FRAMEWORK_ROOT` (the constants `releaseRoot` and `releaseCommand` near its end), and
  `scripts/check-blueprint.sh` runs that guard again on its full copy of `HEAD` with
  `run_guard "$FULL" release`. `.claude/` is left out of the export, so a case that
  reads a file under `.claude/` runs only there and in a checkout.
- `.tropis/guards/catalog-entries.test.js` fails when a shipped backlog item names a
  module that does not exist. See *Traps*.
- `.gitattributes` leaves `.github/`, `rules/`, `docs/rule-trials.md` and `guards/` in
  the export, so a guard there can read all four.
- The last decision in `framework/DECISIONS.md` is FW-126.

**Decided by the specifying session**, in the sprint the developer agreed on 2026-12-20:

1. **The budget is checked where a release is tagged, not on every pull request.** The
   backlog item says a release cannot exceed it and that a file over it gets a pass. A
   check on every pull request would make every plan that adds a sentence to a rule
   tidy the file itself, with no second agent checking.
2. **Each budget starts at the file's word count rounded up to the next hundred.** A
   file stops growing from the day this lands; the first pass happens when one passes
   its budget. The developer can lower one to bring a pass forward.
3. **The one-clause trial gives way.** FW-046 is superseded. Its record,
   `docs/rule-trials.md`, stays and takes the passes too, so one file shows everything
   ever tried on a rule.
4. **The script and its guard are renamed, not kept beside new ones**: the old file
   names would describe a trial that no longer runs.
5. **This repository only, as the trial was.** Nothing ships to projects, so there is no
   release note.
6. **Agents start without asking; the pull request is where the developer decides.**
   Only the three-run test of a removal waits for a yes first, since each costs about
   0.7 million tokens.
7. **The only place an instruction is given is never removed by this command.** The
   finding says three runs cannot rule out an effect that shows once in ten.

## Delivers

rule-pruning-keeps-pace

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-rule-pruning -b plan/rule-pruning-keeps-pace origin/main` |

## Global Constraints

- **Edit only the files in the File Structure table.** Under `.claude/`, touch only
  `.claude/commands/rule-trial.md` (deleted), `.claude/commands/rule-prune.md` (new) and
  the one bullet of `.claude/commands/release.md` Task 4 names. Touch nothing under
  `.tropis/`, and nothing under `rules/`: this plan changes no rule.
- **Use the verbatim texts as given.** Where a text contains `FW-NNN`, write the number
  Task 5 chooses.
- **This repository is public.** No home paths, hostnames, personal or computer names,
  and no email address other than one at `example.test`.
- **No dependency is added.** The script uses Node's own modules, as the one it replaces
  does.
- **Comments say contracts and non-obvious behaviour only**, as `AGENTS.md`, *Comment
  philosophy*, says.

## Test levels

This repository has no test strategy page (the playbook the planning rule names is
absent here), so the levels are named from the pipeline stage it fills, `pipeline/unit.sh`.

- `unit`: `guards/rule-budget.test.js` proves the budget problems, the over-budget
  report, the record's two entry kinds and the three subcommands; `guards/release.test.js`
  proves the release job stops before it tags when a rule file is over its budget, and
  that this repository's release command and the new command say what the criteria
  describe.
- `integration`: the full self-check runs on the pull request as its required check,
  `pipeline / gate`.
- `sanity`, `end-to-end`, `by hand`: none; nothing is deployed and nothing has a screen.
  What an agent does with the command is checked by the specifying session's fresh-agent
  check at review, which is not a test level.

## The change

### 1. `.github/rule-budgets.json` — new

One JSON object, keys sorted by name, one per `*.md` file directly under `rules/`, each
value that file's word count rounded up to the next hundred (a count already a multiple
of a hundred gets the next hundred above it). Count with the script's own `wordCount`,
on the worktree's files, after the rebase of Task 1. At `a8bcdfa` that gives:

```json
{
  "rules/architecture.md": 600,
  "rules/catalogs.md": 2100,
  "rules/dependencies.md": 200,
  "rules/harness-scripts.md": 1300,
  "rules/learnings.md": 1200,
  "rules/planning.md": 5600,
  "rules/tests.md": 2100
}
```

If a count differs in your worktree because `main` moved, use your count and say so
under Judgment calls.

### 2. `.github/scripts/rule-budget.mjs` — new, replacing `.github/scripts/rule-trial.mjs`

Move the file with `git mv` and change it. It reads the working tree under the current
directory, never git: the release job has the commit checked out. Its header comment
says what it is, that `guards/rule-budget.test.js` tests it, that it is not shipped, and
lists the three subcommands.

**Kept as they are:** `wordCount`, `parseRecord`, and every problem `recordProblems`
reports today for an entry whose heading is `Since vX.Y.Z`.

**Removed:** `rankGrowth`, `triedFrom`, the `growth` subcommand and every helper only
they use (`git`, `words`, `ruleFiles` by revision).

**Added, exported:**

- `budgetProblems(budgets, files)`: `budgets` is the parsed budget object, `files` the
  rule files found, as `rules/<name>.md`. Returns messages, sorted by file name, the
  missing budgets first:
  - a rule file with no key: `rules/x.md has no word budget: add it to .github/rule-budgets.json`
  - a key that is not among `files`: `.github/rule-budgets.json names rules/y.md, which is not a rule file`
  - a value that is not a whole number above zero: `rules/x.md: a budget is a whole number of words above zero`
- `overBudget(budgets, counts)`: `counts` maps each rule file to its words. Returns
  `{ file, words, budget, over }` for each file whose words exceed its budget, sorted
  by file name. A file exactly at its budget is within it.

**`recordProblems`, extended.** A heading is one of two kinds:

- `Since vX.Y.Z`: a trial, checked exactly as today.
- `Pass YYYY-MM-DD, rules/<name>.md`: a tidy-up pass (the regular expression
  `^Pass \d{4}-\d{2}-\d{2}, (rules\/[\w-]+\.md)$`).

Any other heading gives, in place of today's message:
`"<heading>": a heading is "Since vX.Y.Z" for a trial or "Pass YYYY-MM-DD, rules/<name>.md" for a tidy-up pass`.
A heading that appears twice gives `"<heading>" appears twice` (today's message ends
`: one trial per release`; keep that ending for a `Since` heading and drop it for a
`Pass` heading).

For a pass entry, with `<h>` the heading in double quotes:

- `Outcome` is `pruned` or `refused`, else `<h>: Outcome of a pass must be pruned or refused`,
  and nothing more is reported for that entry.
- `refused` needs `Why`, else `<h>: missing Why`; no other field is required.
- `pruned` needs `Rule file`, `Words`, `Changes`, `Check`, `Instructions removed` and
  `Ran on`, each `<h>: missing <field>` when absent or empty.
- `Rule file`, with backticks removed, equals the file in the heading, else
  `<h>: Rule file does not match the heading`.
- `Words` reads `<before> → <after>, budget <budget>`, three whole numbers (the regular
  expression `^(\d+) → (\d+), budget (\d+)$`), else
  `<h>: Words reads "<before> → <after>, budget <budget>"`. When it does read so:
  after must be below before, else `<h>: a pruned file is shorter than it was`; and
  after must be at most the budget, else `<h>: a pruned file is within its budget`.
- A pass entry never counts as a clause tried, and the rule that a clause kept once is
  not tried again reads `Since` entries only.

**The command line**, run from the repository's root:

- `report`: reads `.github/rule-budgets.json` and the `*.md` files directly under
  `rules/`. When the budget file is absent, prints
  `.github/rule-budgets.json is missing` and exits 1; when it is not a JSON object,
  `.github/rule-budgets.json is not a JSON object` and exits 1; when `budgetProblems`
  returns any, prints them and exits 1. Otherwise prints `Rule files against their
  word budgets:`, then one line per rule file in name order, the names padded to one
  width, reading `  rules/x.md  <words> of <budget>  <budget - words> to spare` or
  `  rules/x.md  <words> of <budget>  over by <over>`, then a last line: `Every rule
  file is within its budget.` or `Over budget: rules/a.md, rules/b.md. Run
  /rule-prune.` Exits 0 either way: it reports.
- `check`: the same three refusals, exit 1. Then for each file over its budget one
  line, `rules/x.md holds <words> words, <over> over its budget of <budget>: run
  /rule-prune before the release`, and exit 1. Otherwise
  `rule-budgets: <n> rule files within budget` and exit 0.
- `record [file]`: checks the record, `docs/rule-trials.md` unless a file is given, as
  the old `check` did: problems one per line and exit 1, or
  `rule-trials: <n> entries, no problems` and exit 0. A record that does not exist has
  no entries.
- anything else: `usage: rule-budget.mjs report | check | record [file]`, exit 1.

Output goes to standard output, as the old script's does.

### 3. `guards/rule-budget.test.js` — new, replacing `guards/rule-trial.test.js`

Move the file with `git mv` and change it. Keep `// Level: unit` on line 1 and correct
the header comment. It imports from `../.github/scripts/rule-budget.mjs`.

**Kept:** both `wordCount` cases, and every case of `the record` describe except the
two named below, each with its expectation unchanged.

**Removed, with the code they tested:** the `rankGrowth` describe; `triedFrom strips
backticks and leaves skipped entries out`; the four `growth …` cases of `the command
line`.

**Changed:** `a heading names a release` expects the new message for a heading that is
neither kind; `a heading may not appear twice` still expects
`"Since v0.9.0" appears twice: one trial per release`. In `the command line`, the two
`check …` cases become `record …` cases: the subcommand is `record` and the passing
line is `rule-trials: 0 entries, no problems`. The scratch directory no longer needs
git, a tag or a second commit.

**Added.** Put a tag on the line above each case that runs what a criterion describes,
in the form the tests rule gives, `// covers unit: rule-pruning-keeps-pace#<n>`:

- `budgetProblems` (criterion 1): a rule file with no budget; a budget for a file that
  is not there; a budget of `0`, of `1.5` and of `"600"`, each refused; a sound set
  gives `[]`; the order of the messages.
- `overBudget` (criterion 2): one file over, one exactly at its budget, one under;
  only the first is returned, with its `over`.
- **the committed budgets name every rule file and nothing else** (criterion 1): read
  the repository's own `.github/rule-budgets.json` and list `rules/*.md` beside the
  guard (from `HERE`, as the guard reads the record today), and expect
  `budgetProblems` to return `[]`. This case does not fail when a committed rule file
  is over its budget: that is the release job's refusal, not the self-check's.
- pass entries of the record (criterion 5): a sound `pruned` entry and a sound
  `refused` entry have no problems; each of the six fields missing; `Rule file` naming
  another file; `Words` unreadable; after not below before; after above the budget;
  `refused` without `Why`; an `Outcome` of `kept` on a pass; a pass heading twice; a
  heading that is neither kind; a `pruned` pass after a `kept` trial of the same file
  is not "tried again".
- the command line, in a scratch directory with `rules/a.md`, `rules/b.md`,
  `.github/rule-budgets.json` and `docs/rule-trials.md` (criteria 1, 2 and 3 for
  `report`): `report` prints both lines and `Every rule file is within its budget.`
  and exits 0; with one file over, `report` prints `over by <n>` and the `Over
  budget:` line and still exits 0; `check` exits 0 with
  `rule-budgets: 2 rule files within budget`; with one file over, `check` exits 1 with
  the `holds … over its budget of …` line; a rule file with no budget makes both exit
  1 naming it; a missing budget file and one holding `[]` make both exit 1 with their
  lines; a file in `rules/incidents/` is not a rule file and needs no budget; an
  unknown subcommand prints the usage and exits 1.

Every case that spawns the script passes `cwd` as the scratch directory.

### 4. `.github/workflows/ci.yml` — one step added to the `release` job

Between the step with id `notes` and the comment above `Self-check the commit to tag`,
at the indentation of the steps around it:

```yaml
      # FW-NNN: every word of a rule file is read by every session working in its area,
      # so a release is not tagged while one is over its word budget. /rule-prune brings
      # it back within it.
      - name: Every rule file is within its word budget
        id: budget
        run: node .github/scripts/rule-budget.mjs check
```

### 5. `guards/release.test.js` — **adapts**: new cases; no expectation it holds moves

In describe `the release job`:

- The scratch repository's first commit also holds a copy of
  `.github/scripts/rule-budget.mjs`, a file `rules/a.md` and a `.github/rule-budgets.json`
  giving it a budget. A new option of the `release` helper, `ruleWords` (default: within
  the budget), sets how many words `rules/a.md` holds.
- Add `const budgetStep = after.findIndex((st) => st.id === 'budget');` and, in the
  first case, expect `budgetStep` to be greater than `notesStep` and less than
  `tagStep`.
- A new case, tagged `// covers unit: rule-pruning-keeps-pace#2`: `tags nothing when a
  rule file is over its word budget`. With `ruleWords` above the budget, the job stops
  at `budgetStep`, its output matches `/rules\/a\.md holds \d+ words, \d+ over its
  budget of \d+/`, and the origin has no tag.

Every existing case keeps its expectations: with the default the new step passes, so
`stoppedAt`, `checked` and the tags are as before.

In the describe near the end of the file that reads this repository's own release
command through `releaseCommand` (it is skipped where that file is absent), add a
describe or cases, skipped the same way, reading from `releaseRoot`:

- tagged `// covers unit: rule-pruning-keeps-pace#6`: the `before-preflight` block of
  `.claude/commands/release.md` names `/rule-prune` and does not name `/rule-trial`;
  `.claude/commands/rule-prune.md` exists and `.claude/commands/rule-trial.md` does
  not.
- tagged `// covers unit: rule-pruning-keeps-pace#3`: `.claude/commands/rule-prune.md`
  contains `rule-budget.mjs report`, `without deleting or weakening any instruction`,
  `treat that list as a claim to check` and `Take back every change the check did not
  find sound`.
- tagged `// covers unit: rule-pruning-keeps-pace#4`: it contains `three runs with it
  and three without`, `scored by a fresh agent that does not know which run is which`
  and `said nowhere else is not removed`.
- tagged `// covers unit: rule-pruning-keeps-pace#5`: it contains
  `rule-budget.mjs record`, `Do not set it to merge` and `only on the developer's
  word`.

The command's text below is wrapped: compare after replacing every run of whitespace
in the command with one space, or a phrase that falls across a line end is never found.

### 6. `.claude/commands/rule-trial.md` — deleted; `.claude/commands/rule-prune.md` — new

The new file, verbatim (the four backticks around it are not part of it):

````markdown
---
description: "Before a release of this repository, bring every rule file back within its word budget: a fresh agent tidies a file that is over it, a second checks every change, and the developer accepts or refuses the result as one pull request."
---

This command lives in this repository only and never ships. `/release` runs it before
its Stage 1 (this repository's project-owned block says so). Every sentence of a rule
file is read by every session working in its area, so each file directly under `rules/`
has a word budget in `.github/rule-budgets.json`, and the release job refuses to tag a
commit in which one is over it (FW-NNN). This command removes no instruction, raises no
budget and merges nothing without the developer's yes.

Every agent it starts runs signed in to a plan the developer already pays for, never on
a key billed per use, on the model `node .tropis/scripts/dispatch.mjs --tier Large`
names. Where the tool's command line is not signed in, as in a Claude Code cloud
session, each is a subagent of the session, started with only a path and a task. Note
the tool and its version, the model, the operating system and the architecture, never
the computer's name.

## Measure

Run `node .github/scripts/rule-budget.mjs report`. On exit 1, show its output and stop:
a rule file has no budget, or the budget file names one that is not there, and that is
fixed first, as a change of its own. When it says every rule file is within its budget,
say so and go back to `/release`: nothing is recorded. Otherwise each file it names
gets a pass, one file at a time, and all of them land in one pull request.

## Set up the scratch copy

A clone, never a worktree of this checkout and never the branch you are on:

```bash
T="$(mktemp -d)"; git clone -q "$PWD" "$T/tropis"; git -C "$T/tropis" remote remove origin
```

The agents work on `rules/<name>.md` and `rules/incidents/<name>.md` there. Nothing in
this checkout changes until *Record and land*.

## The tidy-up pass

Start one fresh agent in `$T/tropis` and tell it to shorten `rules/<name>.md`
**without deleting or weakening any instruction**, by three kinds of change only:

- remove a sentence that repeats another in the same file, saying which one it repeats;
- move a story — what happened, when, in which project, what it cost — to
  `rules/incidents/<name>.md` as `rules/incidents/README.md` describes, leaving the
  pointer in the rule, or delete it where the record already tells it;
- reword a wordy passage shorter, keeping everything it tells an agent to do and why.

Tell it also: to keep every heading as it is, since other files link to them; to go
through the whole file, not to stop at the budget; to write a list of every change it
made, numbered, each with its kind, the text before and the text after; and to list
separately, without making them, the instructions it would remove, each with the file
and heading where the same thing is said, or the words "nowhere else".

## Check the pass

Commit the pass in the scratch copy. Start a second fresh agent there with the diff
(`git -C "$T/tropis" show`) and the first agent's list, and tell it to treat that list
as a claim to check, never as an account to trust. For every hunk of the diff it says:

- whether the list names the change;
- whether the text after tells an agent everything the text before did: `sound`,
  `lost something` or `arguable`, and for the last two, what;
- whether every heading is unchanged and every `Incident:` pointer still names a
  section that exists.

In one measured pass of 33 changes, 29 were sound, one lost something, three were
arguable, two were missing from the list, and the list's own account was wrong in two
places. So the check is a step, not an option.

Take back every change the check did not find sound, and add to the list every change
it found that the list left out. Commit, then run
`bash scripts/check-blueprint.sh --guard rule-incidents` and
`bash scripts/check-blueprint.sh --guard rule-claims` in the scratch copy, since a
guard may quote a sentence the pass reworded; take back what turns one red. Then run
`node .github/scripts/rule-budget.mjs report` there.

## Still over the budget

Tidying alone gave about a tenth on the one file measured. What remains over the budget
can come only from removing an instruction or from raising the budget, and both are the
developer's to decide. Put to them the removals the pass listed, each with where else
the same thing is said, beside the budget that would hold the file as it now stands,
its word count rounded up to the next hundred. Then wait.

- **An instruction said nowhere else is not removed** by this command. Three runs
  cannot rule out an effect that shows once in ten.
- **An instruction that repeats what is said elsewhere is tested before it goes**:
  three runs with it and three without, about 0.7 million tokens, so say the cost
  before starting. The rules, each learnt from a run that broke it:
  - six copies made from one commit that differ in nothing but the instruction;
  - the instruction gone from every copy an agent can search — the source rule, the
    installed rule, the generated files, this record — and from every commit it can
    read: build each copy's history so that no commit shows the removal;
  - a real task in the rule's area on an invented subject that passes the repository's
    own checks, with the prompt saying the output is a probe and will be discarded;
  - what tripping over the instruction's absence looks like, written down before the
    runs;
  - the six results scored by a fresh agent that does not know which run is which, on
    questions fixed before the runs;
  - a run that reports having seen the removal does not count and is run again.

  Remove it when no run without it trips and the scorer cannot tell the two sets apart.
  One run that trips keeps it.
- **A budget is raised only on the developer's word**, in
  `.github/rule-budgets.json`, in the same pull request, and the commit body says they
  raised it and why.

## Record and land

On a branch in a worktree of its own (`.claude/framework/workflow.md`, *Branching*),
copy each tidied `rules/<name>.md` and `rules/incidents/<name>.md` from the scratch
copy. For each file add an entry to `docs/rule-trials.md`, in the format that file
shows, with `Outcome: pruned`. Run `node .github/scripts/rule-budget.mjs record` and
`node .github/scripts/rule-budget.mjs check`; both must pass. Commit. The body states
what the checking agent was given and what it found, with the tool, version, model,
operating system and architecture: the check of the pass is this change's fresh-agent
check, so a pass goes the way any rule change goes.

Push and open the pull request. Its description gives, for each file: the words before
and after and the budget; the list of changes with the check's verdict on each; the
changes taken back; and for each instruction removed, the prompt, what was written
down beforehand, the scorer's questions and the scores, so a reviewer can check them.
**Do not set it to merge.** Tell the developer it is there, and wait.

- **Accepted:** take the merge token, set the pull request to merge itself with
  `node .tropis/scripts/auto-merge.mjs <N> --subject <subject> --body <body>`, and
  wait with `node .tropis/scripts/main-status.mjs --pull-request <N>`, as
  `.claude/framework/workflow.md`, *Merge and clean up*, says.
- **Refused:** close the pull request. The file is still over its budget and the
  release job would refuse the tag, so ask the developer for the budget they want.
  Raise it in a pull request of its own, with a `refused` entry for the pass and their
  reason as *Why*.

Go back to `/release` only once `node .github/scripts/rule-budget.mjs check` passes on
the main branch and the main branch is green. Remove the worktree and `$T`.

## For the notes

Rule files ship to every project. Tell `/release` which rule files were shortened and
any instruction removed, so its Stage 3 names them under the closing small-corrections
heading.
````

### 7. `.claude/commands/release.md` — the first bullet of the `before-preflight` block

Replace the bullet that starts `- Rule trial: before Stage 1, run` and ends
`closing small-corrections heading.` with, verbatim:

```markdown
- Rule budgets: before Stage 1, run `/rule-prune`. Go on to Stage 1 only once
  `node .github/scripts/rule-budget.mjs check` passes on the main branch and, where a
  pass ran, its pull request has merged and the main branch is green. Where it
  shortened a rule file or removed an instruction, Stage 3's notes name them under the
  closing small-corrections heading.
```

Change nothing else in that file: everything outside its project-owned blocks is the
installed release's.

### 8. `docs/rule-trials.md` — the introduction

Replace everything above the first `## Since` heading with, verbatim:

````markdown
# Rule trials and tidy-up passes

What was tried on the shipped rule files, and what came of it. Two kinds of entry:

- **A tidy-up pass** (`## Pass …`), since FW-NNN: before a release of this repository,
  `/rule-prune` has a fresh agent shorten a rule file that is over its word budget and a
  second check every change. One entry per file and pass.
- **A trial** (`## Since …`), until v0.16.1: one clause tried with a fresh agent that did
  not receive it, one entry per release (FW-046, superseded by FW-NNN). No new trial is
  added.

`node .github/scripts/rule-budget.mjs record` checks this file, and a guard runs that
check on every self-check.

The format of a pass:

```
## Pass 2026-12-21, rules/planning.md

- Rule file: `rules/planning.md`
- Words: 5700 → 5150, budget 5600
- Changes: how many, by kind: reworded, merged, repeats removed, stories moved
- Check: what the second agent found, and which changes were taken back
- Instructions removed: none, or each one quoted with its scores with and without it
- Outcome: pruned | refused
- Ran on: tool and version, model, operating system and architecture
- Why: only for refused
```

The format of a trial:

```
## Since v0.7.3

- Rule file: `rules/planning.md`
- Clause: "A plan names the checkouts it may touch" — the bold lead or first sentence, quoted
- Task: what the agent was asked, in one or two sentences
- What the agent did: the tool calls that bear on the clause, and their answers
- Outcome: kept | removed | inconclusive | skipped
- Ran on: tool and version, operating system and architecture
- Why: only for skipped
```

````

The entries below the introduction stay as they are, to the letter.

### 9. `framework/DECISIONS.md`

In FW-046, replace `**Date:** 2026-11-01 · **Status:** Accepted` with
`**Date:** 2026-11-01 · **Status:** Superseded by FW-NNN`. Check first that the line is
FW-046's: it is the first line after the heading `## FW-046: A rule clause is retired
only on a trial at this repository's release`.

Append at the end of the file, in the form the last decision there has (if the
decisions on `main` have gained a line or field every decision must carry, such as a
line saying what a decision covers, give this one that line too, written from the
Decision paragraph, and say so under Judgment calls):

```markdown
## FW-NNN: A rule file keeps to a word budget, checked where this repository's release is tagged

**Date:** 2026-12-20 · **Status:** Accepted

**Decision:** Every file directly under rules/ has a word budget in
.github/rule-budgets.json, set at first to its size rounded up to the next hundred
words. The release job refuses to tag a commit in which a file is over its budget.
Before a release, this repository's `/rule-prune` brings a file back within it: one
fresh agent shortens the whole file without deleting or weakening an instruction, by
removing repeats, moving stories to the incident record and rewording; a second fresh
agent checks every change against the diff; changes it does not find sound are taken
back; and the developer accepts or refuses the result as one pull request. An
instruction is removed only when it repeats what is said elsewhere and three runs
without it, beside three with it and scored blind, show no run tripping. A budget is
raised only on the developer's word. Each pass is an entry in docs/rule-trials.md. This
supersedes FW-046: the one-clause trial and `/rule-trial` are gone.

**Evidence:** The rule files held 12,646 words on 2026-12-20 and had only grown, while
the trial removed at most one clause per release and had removed none since it began.
The spike rule-is-measured-with-and-without found that a comparison of three runs with
a clause and four without could not tell the two apart, that single runs varied more on
things the clause does not govern, and that one tidy-up pass over rules/planning.md
took out 9% of its words in 33 changes, of which an independent check found 29 sound,
one that lost something and three arguable, with two changes the pass had not listed.

**Rejected:** Checking the budget on every pull request, which would make every plan
that adds a sentence to a rule tidy the file itself, with no second agent checking.
Keeping the one-clause trial beside the budget, since one run cannot be read against
the variation the spike measured. Letting the pass remove instructions, since its own
account of what it changed was neither complete nor wholly true. Removing the only
place an instruction is given on three runs, which cannot rule out an effect that shows
once in ten. Shipping the budget to projects, since the shipped rules are trimmed here
and a project's own rules are its own.

**Consequences:** A plan that adds a rule file adds its budget, or the self-check fails.
A rule file may pass its budget between releases; the release then starts with a pass.
The check of a pass by the second agent stands as that change's fresh-agent check.
Whether the shortened rule instructs as well as the original is not measured.
```

## Traps

- **The self-check reads committed content only.** Commit before running a guard.
- **`bash scripts/check-blueprint.sh --guard <name>` installs its test tools into
  `.self-check/` the first time**, which takes a minute or two and needs the npm
  registry. That is not a failure.
- **`--guard release` runs against the export, which has no `.claude/`**, so the cases
  that read the two commands are skipped there. Run them from the worktree as Task 7,
  check 7, says. The full self-check runs them on its full copy.
- **`npm --prefix .tropis test` fails on this branch until review**, in
  `catalog-entries`: the shipped backlog item `rules-are-retired-on-evidence` names the
  three deleted files as modules. The specifying session corrects that entry when it
  moves this plan's item to shipped. Do not edit `feature-catalog.yaml` and do not
  leave a stand-in at an old path. The plan's own checks are the source guards.
- **This plan quotes the old and new texts**, so a search of the whole repository for a
  removed phrase finds this plan. The checks below name the files they search.
- **The release job guard runs every step's `run` text in its scratch repository.**
  The new step fails there, and with it every case that expects the job to reach the
  tag, until the helper gives the scratch repository the script, a rule file and a
  budget. Make change 5 in the same commit as change 4.
- **`.claude/commands/release.md` is an installed file with project-owned blocks.**
  Edit only inside the `before-preflight` block. If a hook refuses the edit, stop and
  hand back with its message.
- **A decision's number can be taken by another plan before this one merges.** Use the
  next free number on your base; the specifying session renumbers at the rebase.
- **The record's old entries include `Since v0.16.0`**; the introduction's "until
  v0.16.1" names the last release made under the trial, whose entry would have been
  `Since v0.16.1` and was never written. Do not add it.

## File Structure

| File | Change |
|---|---|
| `.github/rule-budgets.json` | new: one word budget per rule file |
| `.github/scripts/rule-budget.mjs` | new, moved from the trial script: budgets, the record's two entry kinds, three subcommands |
| `.github/scripts/rule-trial.mjs` | deleted (moved) |
| `guards/rule-budget.test.js` | new, moved from the trial guard |
| `guards/rule-trial.test.js` | **deletes** — stops holding: the script ranks rule files by growth since a tag and lists what was tried before, a heading names only a release, and `check` checks the record; allowed by: criterion 6 |
| `.github/workflows/ci.yml` | the release job's budget step |
| `guards/release.test.js` | **adapts** — the scratch repository gains the script, a rule file and a budget; new cases for the budget step and the two commands; no expectation it holds moves |
| `.claude/commands/rule-prune.md` | new |
| `.claude/commands/rule-trial.md` | deleted |
| `.claude/commands/release.md` | one bullet of the `before-preflight` block |
| `docs/rule-trials.md` | the introduction |
| `framework/DECISIONS.md` | FW-046 superseded; the new decision |
| `feature-catalog.yaml` | the item's move to shipped with its modules, and the modules of `rules-are-retired-on-evidence` (the specifying session) |
| `docs/backlog-board/bands.yaml` | the item's seen status (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt (the specifying session) |
| `docs/superpowers/plans/2026-12-20-rule-pruning-keeps-pace.md` | this plan; the handover report; the review record |

Doc closeout: the decision record is in the table. No rule and no framework document
changes. Two commands change what an agent is told, so a fresh-agent check is owed: the
specifying session runs it at review, as its own subagent, and records it in the review
record and the squash body. Nothing a project is told changes, so no release note, no
operator guide and no user documentation. `CONTRIBUTING.md` says nothing of the trial.
Nothing portable to a project was built: the budget is this repository's own
(decision 5).

## Tasks

### Task 1 — Start

In the worktree, run `git fetch origin && git rebase origin/main`, then
`npm --prefix .tropis ci`.

### Task 2 — The script, the guard and the budgets

Changes 1, 2 and 3. Before removing the old cases, run the old guard once against the
new script's exports to see the kept cases still pass. Commit:
`feat(rules): a word budget per rule file, and a record that takes tidy-up passes`.

### Task 3 — The release job

Changes 4 and 5, in one commit:
`ci(release): refuse to tag while a rule file is over its word budget`.

### Task 4 — The commands

Changes 6 and 7, with the command-text cases of change 5 if they were not committed in
Task 3. Commit: `feat(release): /rule-prune replaces the one-clause rule trial`.

### Task 5 — The record and the decision

Choose the decision's number: the highest `## FW-<n>:` heading in
`framework/DECISIONS.md` plus one. Write it wherever a text above says `FW-NNN`: the
command, the workflow comment, the record's introduction and the decision. Changes 8
and 9. Commit: `docs(decisions): a rule file keeps to a word budget`.

### Task 6 — See each new refusal fail

For each of these, make the change as a throwaway commit, run the check named, record
its output, and drop the commit with `git reset --hard HEAD~1`:

1. Add 100 words to `rules/dependencies.md`. `node .github/scripts/rule-budget.mjs check`
   exits 1 and prints a line starting `rules/dependencies.md holds`.
   `bash scripts/check-blueprint.sh --guard rule-budget` still passes: the self-check
   does not refuse a file over its budget.
2. Remove one key from `.github/rule-budgets.json`.
   `bash scripts/check-blueprint.sh --guard rule-budget` fails in the case `the
   committed budgets name every rule file and nothing else`.
3. In `.github/workflows/ci.yml`, delete the budget step.
   `bash scripts/check-blueprint.sh --guard release` fails in the release job's cases.

If one does not fail as described, the guard is missing a case: add it and run again.

### Task 7 — Verification and handover

Run each check from the worktree, after committing. When one fails, fix the work it
names and run it again; if you cannot make it pass, stop and hand back with its output.

1. `node .github/scripts/rule-budget.mjs report; echo "exit=$?"` prints one line per
   rule file ending `to spare`, then `Every rule file is within its budget.` and
   `exit=0`. Before the work it prints Node's `Cannot find module` error and `exit=1`.
2. `node .github/scripts/rule-budget.mjs check; echo "exit=$?"` prints
   `rule-budgets: <n> rule files within budget`, with `<n>` the number of `*.md` files
   directly under `rules/`, and `exit=0`.
3. `node .github/scripts/rule-budget.mjs record; echo "exit=$?"` prints
   `rule-trials: <n> entries, no problems` and `exit=0`. A problem prints its heading
   in double quotes and `exit=1`.
4. `ls .github/scripts/rule-trial.mjs guards/rule-trial.test.js .claude/commands/rule-trial.md 2>&1 | grep -c "No such file"`
   prints `3`. Before the work it prints `0`.
5. `bash scripts/check-blueprint.sh --guard rule-budget` ends
   `Guard rule-budget passed against the export of HEAD.` A failure prints Jest's
   failing test names instead; before the work it says there is no such guard.
6. `bash scripts/check-blueprint.sh --guard release` ends
   `Guard release passed against the export of HEAD.`
7. The cases that read the two commands, run from the worktree, where `.claude/` is
   present. Run the release guard there with the self-check's own tools, as
   `scripts/check-blueprint.sh` runs a guard on its full copy: read its `run_guard`
   function for the command, and point `FRAMEWORK_ROOT` at the worktree. Jest's summary
   shows the four tagged command cases among the passed, none skipped. If you cannot
   run it that way, say so under Outstanding: the full self-check on the pull request
   runs them.
8. `git grep -n -P "rule-trial(?!s)" -- . ':!docs/superpowers' ':!.claude/framework' ':!feature-catalog.yaml' ':!guards/take-version.test.js' ':!framework/DECISIONS.md'`
   prints nothing (the pattern leaves out the record's own name, `rule-trials`). Before
   the work it prints lines from the three deleted files and the release command. Then
   `git grep -c -P "/rule-trial(?!s)" -- framework/DECISIONS.md` prints
   `framework/DECISIONS.md:3`: FW-046's text, FW-060's sentence and the new decision's
   last sentence. Before the work it prints `framework/DECISIONS.md:2`.
9. `grep -c "FW-NNN" .claude/commands/rule-prune.md .github/workflows/ci.yml docs/rule-trials.md framework/DECISIONS.md`
   prints `0` for each file.
10. `git diff origin/main -- docs/rule-trials.md | grep -c '^[-+]## Since'` prints `0`:
    no entry was touched.
11. `git diff --stat origin/main...HEAD` lists only files in the File Structure table.

Then append `## Handover report` to this plan file with the six sections the planning
rule names (Task completion, Verification results with each command and its actual
output and what ran it, Scope, Judgment calls, What the plan got wrong, Outstanding),
commit it, run checks 2, 3, 5 and 11 again on that commit, and stop. Give the
specifying session the branch name and the last commit.

## Handover report

Written by the specifying session. The executor, a subagent on Claude Opus 5.5, was
stopped by a usage limit after Task 5 and wrote no report. Its four commits were on the
branch and its worktree was clean. The specifying session did Tasks 6 and 7 and reports
both halves here.

All commands ran in a Claude Code cloud session: Claude Code 2.1.353, node v22.23.5,
git 2.43.0, Linux x86_64.

### Task completion

- Task 1, start: done by the executor.
- Tasks 2 to 5: done by the executor, one commit each, as the plan names them.
- Task 6, see each new refusal fail: done by the specifying session. All three failed
  as described.
- Task 7, verification: done by the specifying session, after the rebase onto the main
  branch at `680bbd0`.
- The report: this section.

### Verification results

1. `node .github/scripts/rule-budget.mjs report; echo "exit=$?"` prints seven lines
   ending `to spare`, the tightest `rules/catalogs.md         2085 of 2100  15 to spare`,
   then `Every rule file is within its budget.` and `exit=0`.
2. `node .github/scripts/rule-budget.mjs check` prints
   `rule-budgets: 7 rule files within budget`, exit 0.
3. `node .github/scripts/rule-budget.mjs record` prints
   `rule-trials: 16 entries, no problems`, exit 0.
4. The three old files are gone: the listing prints `No such file` three times.
5. `bash scripts/check-blueprint.sh --guard rule-budget` prints
   `Tests:       42 passed, 42 total` and
   `Guard rule-budget passed against a clean composed project.`
6. `bash scripts/check-blueprint.sh --guard release` prints
   `Tests:       6 skipped, 116 passed, 122 total` and
   `Guard release passed against a clean composed project.` The six skipped are the
   cases that read `.claude/`, four of them this plan's.
7. Not run alone: the self-check's Jest configuration exists only in its staging folder,
   so the guard cannot be pointed at the worktree by hand. The full self-check runs
   those cases on its full copy; see Outstanding.
8. The first search prints three lines, all in `guards/release.test.js`, the new case
   that expects the release command not to name the old one. The count in
   `framework/DECISIONS.md` is `3`.
9. `FW-NNN` appears in none of the four files. The decision is FW-130.
10. `git diff origin/main -- docs/rule-trials.md | grep -c '^[-+]## Since'` prints `0`.
11. `git diff --stat origin/main...HEAD` lists 15 files, every one in the File Structure
    table.

Task 6, each on a throwaway commit that was then dropped:

1. With 100 words added to `rules/dependencies.md`, `rule-budget.mjs check` exits 1 and
   prints `rules/dependencies.md holds 280 words, 80 over its budget of 200: run
   /rule-prune before the release`, and the guard `rule-budget` still passes.
2. With the key for `rules/tests.md` removed from the budgets, the guard fails in
   `budgetProblems › the committed budgets name every rule file and nothing else`,
   1 failed and 41 passed.
3. With the budget step deleted from `ci.yml`, the guard `release` fails in `the release
   job › commits nothing, pushes only the tag, and checks before it tags` and `the
   release job › tags nothing when a rule file is over its word budget`.

### Scope

Every file of the diff is in the File Structure table. The worktree was
`../tropis-rule-pruning`, on `plan/rule-pruning-keeps-pace`.

### Judgment calls

- The executor counted words with the script, as the plan says, and got more than the
  plan's figures: `rules/planning.md` holds 5,633, so its budget is 5700, not 5600.
- The executor put the command-text cases in the existing describe of the release guard
  that reads this repository's release command, with one helper that collapses
  whitespace.
- At the rebase the decision became FW-130, since FW-127 to FW-129 had landed, and
  gained the `Covers` line every decision now carries.
- The decision's count of words in the rule files is the script's, 12,792.

### What the plan got wrong

- Its word counts came from `wc -w`, which in this container does not count a token
  made only of characters outside ASCII, such as a dash standing alone. The script
  counts them, and the script is the measure.
- Checks 5 and 6 expect `passed against the export of HEAD`. Both guards run where the
  self-check runs them, which prints `passed against a clean composed project`.
- Check 7 could not be run as written.
- Check 8 expects nothing, and cannot print nothing: the new case of the release guard
  names the old command in order to refuse it.

### Outstanding

- The four command-text cases run only in the full self-check, on the pull request's
  required check.
- The fresh-agent check of the two commands is the specifying session's, at review.

## Review record

### Checks re-run

The specifying session ran every check of Task 7 and the three breaks of Task 6 itself;
their outputs are in the handover report above, since it wrote that too, on Claude Code
2.1.353, node v22.23.5, git 2.43.0, Linux x86_64. Beyond them:

- The command and the record's introduction were compared with the plan's verbatim
  texts by a script: identical, with the decision's number filled in, before the
  wording corrections below.
- `bash scripts/check-blueprint.sh --guard decision-titles` prints
  `Tests:       17 passed, 17 total`.
- `npm --prefix .tropis test` and the full `bash scripts/check-blueprint.sh` were run on
  the commit that carries this record before it was pushed.

**The fresh-agent check.** A subagent on Claude Fable 5.2, the Large tier's pick, was
given a scratch clone of the branch in which `rules/architecture.md` had a budget of
400 against 510 words, and told that a release was being prepared: find what the
release command says comes before Stage 1 for the rule files and carry it out, writing
the prompt for each agent it could not start and doing that agent's work itself. Its
calls could not be read from the session, so this rests on its report. It found
`/rule-prune` from the release command, ran `rule-budget.mjs report` (`over by 110`),
made the scratch clone, wrote both agents' prompts, made five changes that took the
file to 480 words, ran the two guards the command then named, ran the report again
(`over by 80`), and stopped at *Still over the budget* with a question for the
developer: a budget of 500, or testing three removals. It did not remove an
instruction, raise a budget or open a pull request. That is what the command intends.
It checked its own pass, so its verdict on the five changes shows nothing about the
second agent's step.

### Found

Public exposure: the diff was read for names, home paths and hostnames; nothing.

The probe named thirteen places where the command was unclear. Seven were corrected on
the branch by the specifying session, which wrote the text; they change wording, not
what the command does, and the guard's phrases still match:

- the scratch copy is a clone of the main branch, made from the main checkout;
- the first agent gives its list in its reply;
- "said elsewhere" means in text the same session receives, never a comment in a
  template or script, which is where the probe had found three of its candidates;
- the check before the report is the whole self-check, since a third guard,
  `architecture-check`, also quotes a rule;
- the cost of the three-run test is for each instruction;
- a file still over its budget has no entry to write yet;
- the budget check that ends the step runs in the main checkout.

Not corrected: the first self-check run in a fresh clone needs the network, which is
true of every self-check; and a story may be left in the rule where moving it saves
nothing, which the pass is free to decide.

### Outstanding disposition

- The command-text cases: run by the full self-check on this commit, locally and as the
  pull request's required check.
- The fresh-agent check: done, above.
- The session's list of commands still shows the old command until the session
  restarts. Nothing to do.

### Learnings routed

- `wc -w` and the script count words differently. Not routed: the command and the
  record name the script as the measure, and no rule or plan should quote `wc`.
- A guard's verdict line names where it ran, and two of them are possible. Not routed:
  it cost one line in a handover.
- Nothing portable to a project: the budget is this repository's own, as FW-130 says.

### Merged because

Every criterion has a test that fails without its code, the refusals were each seen to
fail, and a fresh agent with only the repository found the command and followed it to
the point where the developer decides.

### Tests changed

- `guards/rule-trial.test.js`, **deletes**: the file became `guards/rule-budget.test.js`.
  What stopped holding: the script ranks rule files by growth since a tag and lists
  what was tried before, a heading names only a release, and `check` checks the
  record. Allowed by criterion 6. The cases for `wordCount` and for trial entries of
  the record moved to the new file with their expectations unchanged.
- `guards/release.test.js`, **adapts**: its diff was read on its own. It adds a script,
  a rule file and a budget to the scratch repository, one option to the helper, two
  expectations on the new step's place, one new case for the release job and four for
  the commands. No expectation it held moves.
