# Tropis supports Claude Code only, without a second projection or a command-line launcher — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** Tropis is built, checked and documented for one agent tool, Claude Code. The
rule generator writes one projection, the sprint starts team members as sessions or in
the sprint session itself, an update removes the generated Cursor files from a project
that has them, and nothing a project is told names Cursor as supported. The seams that
let a second tool be added later stay.

**Backlog items:** `framework-supports-claude-code-only` (improvement, three criteria)
and `sprint-launcher-is-removed` (chore, two criteria) in `feature-catalog.yaml`, one
bundle. The developer decided both on 2026-12-19.

**One plan:** what becomes true is one sentence: Tropis carries nothing that exists
only to serve a second agent tool. The launcher is part of that sentence: it starts a
team member in the other tool's command line, and its backlog item says it only made
sense for supporting two tools.

**Model tier: Medium–large.** The code removals are specified; the prose in rules,
framework documents and user documentation is described by what it must keep and what
it must stop saying, and choosing the words needs judgement.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check, writes the review record, moves both backlog items to `shipped` and
merges. Stop after Task 9: no pull request, no review record, no edit of
`feature-catalog.yaml` or anything under `docs/backlog-board/`, no merge.

**Merges after:** replay-names-tests-its-stage-cannot-run, licence-exception-names-its-licence

**Manual check owed:** none. The user documentation pages lose sentences and table
rows; no page gains a layout, and nothing else here has a screen.

**What the specifying session verified on 2026-12-20, against `origin/main` at
`beff063` (git 2.43.0, node v22.23.5, Linux x86_64, in a Claude Code cloud session):**

- `scripts/generate-rules.mjs` writes `.claude/rules/<name>.md` for each shipped rule,
  `.cursor/rules/<name>.mdc` for every rule, and `.cursor/rules/imported-<name>.mdc`
  for each file the root `AGENTS.md` imports. It imports `renderCursor`,
  `renderCursorAlways`, `importsOf` and `importedRuleName` from `scripts/rule-areas.js`.
  Outside those two files, only `guards/rules-generated.test.js` names those four
  functions.
- `scripts/projections.js` (`projectionOf`) and `missingProjections` in
  `scripts/plan-binding.js` name the `.cursor/rules/*.mdc` file of each rule source.
  `scripts/dispatch.mjs` runs `missingProjections` only where `.cursor/rules` exists,
  and `guards/plan-dispatchable.test.js` has the same condition.
- `scripts/sprint.mjs` has the commands `launch`, `run` and `watch`, the ways `claude`
  and `cursor`, and imports `TOOLS`, `agentEnv`, `commandLine`, `cursorGrants`, `judge`,
  `openCommand` and `readRun` from `scripts/team-member-cli.mjs`. Nothing else imports
  that file. `pickForTool` in `scripts/plan-binding.js` is called only by
  `teamModelFor` in `scripts/sprint.mjs`, which only `launch` calls, and is tested only
  in `guards/team-member-cli.test.js`.
- `team-member-cli.mjs` is named in `scripts/installed-scripts.txt`, in the script
  lists at the top of `guards/sprint.test.js` and `guards/team-member-cli.test.js`, and
  in the `GITHUB_ONLY` table of `guards/host-neutral.test.js`.
- `scripts/set-up-project.sh` names `.cursor/rules` in the list of paths it checks
  before writing, and `.cursor/` in the `for p in` loop that writes export-ignore
  lines. `FRAMEWORK_PATHS` in `scripts/pipeline.mjs` holds `.cursor/`, and its comment
  says the directory entries are that loop's. `NOT_USER_DOCS_UNDER` in
  `scripts/user-docs.mjs` holds `\.cursor\/`.
- `scripts/take-version.mjs` deletes a committed `docs/backlog-board/BOARD.md` on a
  take and reports it under `Deleted, no longer shipped` (search for `MARKDOWN_BOARD`),
  then runs the rule generator. It already imports from `./rule-areas.js`. This
  repository's `.tropis/installed.json` names no file under `.cursor/`, so the record
  of installed files does not hold the generated Cursor files.
- `fixtures/defects/missing-imported-rule/` is a defect whose only fault is a missing
  generated Cursor rule for an imported document; `scripts/check-conformance.sh` lists
  it as `missing-imported-rule:rules-generated`.
- `README.md` does not contain the word Cursor in any letter case.
- The decisions that the new one supersedes are FW-050, FW-059, FW-062 and FW-068 in
  `framework/DECISIONS.md`; the last decision there is FW-130.
- This repository runs the installed release, which still generates and checks
  `.cursor/rules/`. `npm --prefix .tropis test` fails if those files are removed or
  stop matching their sources before a release carrying this plan is installed.

**Decided by the specifying session:**

1. **What stays as seams:** `AGENTS.md` as the entry file with `CLAUDE.md` importing
   it; the shipped rule texts without a header in `.tropis/rules/`, their areas in
   `.claude/rule-areas.json`, and the generator writing each tool's files from them
   (now one tool's); `scripts/projections.js` as the one place that says what is
   written from a source; and `scripts/hook-reply.sh` as the one place a hook's reply
   shape is written. A second tool is added by writing its files in the generator and
   naming them in `projections.js`.
2. **Every instruction to a hook author stays; only its Cursor reason goes.** Wire a
   hook once and filter at command position, never reply with a permission key, never
   choose a reply by detecting the tool, exit 2 to refuse: each still holds in Claude
   Code or keeps the seam, and none is weakened.
3. **The generator stops reading `AGENTS.md`.** It read the imports only to write
   Cursor's always-applied copies. `importsOf` and `importedRuleName` go with them, and
   so does the defect fixture `missing-imported-rule`.
4. **The comma check on a glob goes.** It existed because Cursor's `globs:` line is
   comma-separated; Claude Code's `paths:` header is a JSON list.
5. **Dispatch checks a plan's rule sources in every project**, not only where
   `.cursor/rules` exists: a plan listing a shipped text, an additions file or the
   areas file must list the `.claude/rules/*.md` written from it. A project's own rule
   in `.claude/rules/` now has nothing written from it.
6. **An update deletes only generated files.** A `.mdc` file under `.cursor/rules/`
   that ends in the generator's hash line is deleted; one a person wrote is left, and
   so is the project's own `/.cursor/ export-ignore` line in `.gitattributes`, which
   harms nothing.
7. **A sprint record from before reads by ignoring what it no longer knows.** A record
   whose `way` is `claude` or `cursor`, or that holds `launched`, is read by every
   remaining command as a record without them. The team folder under the git common
   directory is neither read nor deleted.
8. **This repository's own installed release is not touched.** `.claude/`, `.cursor/`,
   `.tropis/` and the root `.gitattributes` line for `/.cursor/` stay as they are until
   a release carrying this plan is installed here, when the update removes them.
9. **The model picks and the tier documents are left to
   `agents-choose-their-model-without-tiers`**, built in the same sprint, which removes
   `commands/refresh-model-tiers.md` and `docs/model-picks.md`. This plan corrects only
   their mentions of the removed `sprint.mjs launch`. Tests that use Cursor as invented
   subscription data (`guards/subscriptions.test.js`, the picks fixtures in
   `guards/dispatch.test.js` and `guards/sprint.test.js`) are not edited.
10. **History stays.** `RELEASES.md` below `## [Unreleased]`, the existing decisions'
    text, `docs/history/`, `docs/superpowers/`, `docs/verification/`, the backlog and
    its comments keep every mention.

## Delivers

- `framework-supports-claude-code-only`
- `sprint-launcher-is-removed`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-claude-code-only -b plan/framework-supports-claude-code-only origin/main` |

## Global Constraints

- Edit the source folders only: `rules/`, `framework/`, `commands/`, `scripts/`,
  `guards/`, `templates/`, `fixtures/`, `docs/user/`, and the root files the File
  Structure table names. Never edit `.claude/`, `.cursor/` or `.tropis/`.
- Touch only files in the File Structure table. If the work needs another file, stop
  and say which and why in the handover's *What the plan got wrong*; do not edit it.
- Commit after each task. The self-check reads committed content only.
- Run no agent and no probe: you run as a subagent and cannot start one. The
  specifying session runs the fresh-agent check at review.
- Prose follows the documents it sits in: plain sentences, no new headings unless a
  section is replaced whole. Do not shorten or reword an instruction beyond removing
  what this plan names.
- Comments in code follow the repository's comment philosophy: contracts and
  non-obvious behaviour, never narration of what was removed.

## Test levels

From `docs/playbooks/test-strategy.md`, *Which levels a change needs*:

- `unit` — a rule a script applies by itself: what the generator writes, what
  `projectionOf` and `missingProjections` answer, which ways and commands
  `sprint.mjs` accepts, and the guards that read the text of commands and rules.
- `integration` — what a script does to a real project: setup writes no Cursor file, a
  version take deletes the generated Cursor files and keeps a hand-written one, and
  `sprint.mjs` reads an old record kept on a real `origin`.
- The fresh-agent check, for the rules, framework documents and commands changed. The
  specifying session runs it at review and records it in the review record and the
  squash commit's body.
- `end-to-end` — the candidate try before the next release, which `/release` runs; not
  part of this plan.
- `by hand` — none: no page changes how it looks.

## The change

### 1. One projection

`scripts/rule-areas.js`: remove `renderCursor`, `renderCursorAlways`, `importsOf` and
`importedRuleName`. In `areaProblems`, remove the refusal of a glob containing a comma.
Reword the file's header comment and any other comment so none names Cursor.

`scripts/generate-rules.mjs`: write only `.claude/rules/<name>.md` for each shipped
rule. A project's own rule is still read and still refused without a `paths:` header,
and a project rule named like a shipped rule is still refused; nothing is written from
it. Remove the comma refusal, the reading of `AGENTS.md`, and every `.cursor/rules`
path, including from the list of generated files on disk. The count in `Wrote <n> rule
files` follows what is written.

`scripts/projections.js`: `projectionOf` answers `[]` for `.claude/rules/<n>.md`, and
`['.claude/rules/<n>.md']` for `.claude/rule-additions/<n>.md` and for
`.tropis/rules/<n>.md`. Its header comment says so.

`scripts/plan-binding.js`: for the areas file, `missingProjections` asks for
`.claude/rules/<n>.md` of every shipped rule. Remove `pickForTool` and anything only it
uses.

`scripts/dispatch.mjs`: run the projection check in every project (decision 5). The
refusal line keeps its wording.

`scripts/set-up-project.sh`: remove `.cursor/rules` from the paths it checks and
`.cursor/` from the export-ignore loop. `scripts/pipeline.mjs`: remove `'.cursor/'`
from `FRAMEWORK_PATHS`. `scripts/user-docs.mjs`: remove `\.cursor\/` from
`NOT_USER_DOCS_UNDER`.

`fixtures/defects/missing-imported-rule/`: delete the folder, and its line in
`scripts/check-conformance.sh`.

### 2. An update removes the generated Cursor files

`scripts/take-version.mjs`, beside the deletion of the Markdown board and before the
rule generator runs: every `.mdc` file directly under the project's `.cursor/rules/`
for which `checkStamp(text).generated` is true is deleted. Then `.cursor/rules/` is
removed if empty, and `.cursor/` if empty. When at least one file was deleted, one line
is pushed to `deleted`:

```
.cursor/rules/ — <n> generated rule files; Tropis writes its rules for Claude Code only
```

with `<n>` the count, and `file` in place of `files` when it is one. A `.mdc` file
without the hash line is left where it is and nothing is said about it. A project with
no `.cursor/rules/` gets no line.

### 3. The launcher goes

Delete `scripts/team-member-cli.mjs` and `guards/team-member-cli.test.js`, the line in
`scripts/installed-scripts.txt`, and the entry in `guards/host-neutral.test.js`.

`scripts/sprint.mjs`:

- `WAYS` is `['session', 'here']`. `start --way claude` and `start --way cursor` are
  refused by the existing refusal, which then reads `Sprint: --way takes session or
  here.`
- `launch`, `run` and `watch` are no longer commands: each exits 2 with the usage
  line, like any unknown command. `--tool` and `--model` are no longer options. The
  environment variable `TROPIS_TEAM_PROMPT` is no longer read.
- Everything only they used goes: the whole *command-line team members* section
  (`isTool`, the two notes, `teamPath`, `worktreeFor`, `isAlive`, `readResult`,
  `writeResult`, `DIED`, `teamMarks`, `teamNote`, `launch`, `runMember`, `watch`),
  `teamModelFor`, and the imports left unused. Keep `branchTips` and `lastMoved`,
  which `status` uses for every team member. Where `teamMarks(...)` was called, the
  sprint's own `marks` are used.
- A record whose `way` is `claude` or `cursor`, or that holds `launched`, reads
  (decision 7): `status`, `report`, `add`, `drop`, `mark`, `note`, `brief` and `end`
  behave as they do for a record with `way: 'here'` and no `launched`, apart from any
  line that prints the stored way, and none throws. `launched` is carried along
  untouched by a change to the record; nothing reads it.
- The header comment and `USAGE` describe what is left.

`commands/sprint.md`: the ways table has the rows `session` and `here` only; the
paragraph that starts ``For `claude` or `cursor` `` goes; the sentence calling the other
tool's command line the exception goes, and the instruction before it stays whole.
`templates/README.md`: remove the two sentences about starting team members in the
other tool's command line, and give `Claude Code: Max` as the `TROPIS_SUBSCRIPTIONS`
example. `docs/user/troubleshooting.md`: remove the row for `STOPPED: the run ended
without writing a result`. `framework/model-tiers.md` and
`commands/refresh-model-tiers.md`: remove each mention of `sprint.mjs launch`, changing
nothing else in the sentence or cell (decision 9).

### 4. What a project is told

Each file below stops naming Cursor, `.cursor/` or the `.mdc` files, and keeps every
instruction (decision 2):

- `rules/harness-scripts.md`: the reply table loses its Cursor column and the row that
  exists only for it (`if` on a Bash hook stays as a row only if it still says
  something about Claude Code: it is honoured, and run anyway on commands Claude Code
  cannot parse, which the *Wire a hook once* bullet already says). "Either tool" and
  "both tools" become Claude Code. The bullet *Exit 0 and stay quiet* keeps its
  instruction with the reason that a hook wired on several matchers sees payloads it
  has no business with. *Never gate a hook by which tool runs it* stays, with the
  reason that one reply shape is written in one place. *Never reply with a permission
  key* stays: a hook that answers `allow` has approved the call.
  `rules/incidents/harness-scripts.md`: the sentence about where the table was measured
  names Claude Code only.
- `rules/learnings.md`: the sentence about `hook-reply.sh` says it is the one shape the
  agent receives.
- `rules/planning.md`: in *The File Structure table is a claim about the repository*,
  the bullet *A rule's source and the files written from it are one edit* and step 4
  of *Before finalising the table* say what is true now: a shipped text, an additions
  file and the areas file write `.claude/rules/<name>.md`; a project's own rule writes
  nothing. "Both files" and "the one rule each tool loads" become the one generated
  rule.
- `framework/workflow.md`: in the doc closeout table's row about a constraint, and in
  *Any current install may run the check*, the same.
- `framework/rule-delivery.md`: describes delivery in Claude Code only. The Cursor
  measurements, the paragraph on the always-applied rule for imports and the Cursor
  bullet under what is generated go; the Claude Code measurements, their dates and
  versions stay word for word.
- `scripts/hook-reply.sh`, `scripts/capture-at-write.sh`, `scripts/capture-at-merge.sh`,
  `scripts/framework-commit-check.sh`, `scripts/branch-in-worktree.sh`,
  `scripts/own-session-guard.sh`, `scripts/public-exposure-check.sh`: comments only.
  No line of code changes in any of them.
- `scripts/probe-hook-channels.sh`: remove the shapes `cursorsnake`, `cursorcamel` and
  `both`, the `.cursor/rules/probe.mdc` rule and the `.cursor/rules` folder it makes;
  the header says what is left. The other shapes and the `if` probe stay.
- `templates/settings.json` (its `_comment`), `templates/AGENTS.md`, `bootstrap.md`,
  `commands/bootstrap.md`, `commands/capture-learning.md`.
- The root `AGENTS.md`: the opening paragraph says Claude Code expands the import and a
  tool that does not reads the file as plain text; the gotcha *Two copies of the
  framework* loses its clause about Cursor; the paragraph under *Load on demand* loses
  its Cursor sentence.
- `docs/user/index.md`, `docs/user/install.md`, `docs/user/getting-started.md`,
  `docs/user/reference.md`, `docs/user/data-and-security.md`: Claude Code is the
  supported agent tool; `.cursor/rules/` is no longer listed among what is installed,
  generated or left out of an exported copy.

### 5. The record

`framework/DECISIONS.md`: a new decision after the last one, numbered one above it
(FW-131 as this plan is written), in the form of FW-130, with a `**Covers:**` line the
guard `decision-titles` accepts. It records: Tropis supports Claude Code only; the
Cursor projection, its always-applied import rules, the comma refusal and the
command-line launcher with its two ways are removed; the seams of decision 1 above
stay and how a second tool would be added; an update deletes generated Cursor files
and leaves hand-written ones; an old sprint record still reads; why (the developer
uses one tool, and the second projection was maintained and tested for a tool whose
documentation the picks refresh could no longer read). Name the plan in plain text,
not in backticks. On FW-050, FW-059, FW-062 and FW-068, the `**Status:**` says
superseded by the new decision, in the form other superseded decisions use, and their
text is otherwise untouched.

`RELEASES.md`, under `## [Unreleased]`: one entry saying, for someone running a
project: Tropis supports Claude Code only; taking the release deletes the generated
files under `.cursor/rules/`, to be committed with the update, and leaves any rule
they wrote there themselves; `sprint.mjs launch`, `run` and `watch` and the ways
`claude` and `cursor` are gone, and a sprint starts team members as sessions or in the
sprint session. This is breaking by the file's own definition (a command removed):
say so the way earlier breaking entries do.

## Acceptance criteria and their tests

| Criterion | Test |
|---|---|
| claude-code-only 1: the Cursor parts go | `guards/rules-generated.test.js`: generating in a project writes no file under `.cursor/`; `guards/set-up-project.test.js`: a set-up project has no `.cursor/`; `guards/plan-dispatchable.test.js` and `guards/dispatch.test.js`: a rule source asks only for its `.claude/rules` file; `guards/sprint.test.js`: the ways are `session` and `here` |
| claude-code-only 2: the seams stay | `guards/rules-generated.test.js`: a shipped text and its area still give the generated `.claude/rules` file with the hash line; `guards/rule-additions.test.js`: additions still join after the shipped text; `guards/rule-delivery.test.js` (unchanged cases): every hook replies through `hook-reply.sh` |
| claude-code-only 3: documents stop naming Cursor, and an update removes the files | the search in Task 9 for the documents; `guards/take-version.test.js`: a take deletes generated `.mdc` files, reports the line, keeps a hand-written one, and says nothing on the next take |
| launcher 1: launch, run, watch and the file are removed | `guards/sprint.test.js`: each of the three exits 2 with the usage line, `start --way claude` is refused, and `scripts/installed-scripts.txt` does not list `team-member-cli.mjs` |
| launcher 2: an old record still reads | `guards/sprint.test.js`: with a record on `origin` whose `way` is `cursor` and that holds a `launched` entry, `status`, `report` and `end` exit 0 |

Give each new or changed case that runs what a criterion describes a `covers` tag on
the line above it, as `rules/tests.md` says: `covers unit:` or `covers integration:`
followed by `framework-supports-claude-code-only#<n>` or
`sprint-launcher-is-removed#<n>`.

## Traps

- **`npm --prefix .tropis test` runs the installed release**, which still expects this
  repository's `.cursor/rules/` files. Leave them. That suite must stay green without
  touching `.claude/`, `.cursor/` or `.tropis/`.
- **A guard run alone is `bash scripts/check-blueprint.sh --guard <name>`**, from
  committed `HEAD`. Commit first. The whole self-check takes about eight minutes: run
  it in the background or with a long timeout.
- **A row marked `**adapts**` for a test you end up not editing fails the review
  record.** Say so in the handover's *What the plan got wrong*, naming the file; the
  reviewer drops the row.
- **A test not in the File Structure table that fails because of this change** is a
  file the plan missed. Stop and name it in the handover; do not edit it and do not
  loosen the code to pass it.
- **`guards/framework-integrity` fails on a backticked path under `docs/`, `scripts/`
  or `.claude/` that does not exist.** After deleting `scripts/team-member-cli.mjs`,
  no framework document may name it in backticks; the new decision names it in plain
  text.
- **`guards/rule-budget`** counts the words of each file under `rules/`. This plan only
  removes words there.
- **`guards/private-material`** scans this plan and the handover: write no email
  address, hostname or home path other than `/home/user`.
- **The replay costs about five minutes a test**, and there are seven `**changes**`
  rows. Run it once, when the work is committed.
- **Sibling plans of the same sprint add decisions too.** If `framework/DECISIONS.md`
  already holds FW-131 when you start, take the next free number.

## File Structure

| File | Change |
|---|---|
| `scripts/rule-areas.js` | Cursor renderers, import readers and the comma refusal removed |
| `scripts/generate-rules.mjs` | writes the Claude Code files only |
| `scripts/projections.js` | answers with `.claude/rules` files only |
| `scripts/plan-binding.js` | `missingProjections` asks for one file a rule; `pickForTool` removed |
| `scripts/dispatch.mjs` | the projection check runs in every project |
| `scripts/set-up-project.sh` | no `.cursor` path |
| `scripts/pipeline.mjs` | `.cursor/` leaves `FRAMEWORK_PATHS` |
| `scripts/user-docs.mjs` | `.cursor/` leaves `NOT_USER_DOCS_UNDER` |
| `scripts/take-version.mjs` | deletes generated Cursor rule files on a take |
| `scripts/check-conformance.sh` | the `missing-imported-rule` line removed |
| `fixtures/defects/missing-imported-rule/AGENTS.md`, `fixtures/defects/missing-imported-rule/.claude/framework/second.md` | deleted |
| `scripts/sprint.mjs` | launcher, its two ways and its options removed |
| `scripts/team-member-cli.mjs` | deleted |
| `scripts/installed-scripts.txt` | `team-member-cli.mjs` removed |
| `scripts/hook-reply.sh`, `scripts/capture-at-write.sh`, `scripts/capture-at-merge.sh`, `scripts/framework-commit-check.sh`, `scripts/branch-in-worktree.sh`, `scripts/own-session-guard.sh`, `scripts/public-exposure-check.sh` | comments only |
| `scripts/probe-hook-channels.sh` | Cursor shapes and rule removed |
| `guards/team-member-cli.test.js` | **deletes** the file; stops holding: every expectation about the command-line launcher and about `pickForTool`; allowed by: criterion 1 of `sprint-launcher-is-removed` |
| `guards/sprint.test.js` | **changes**; stops holding: the command's ways are `session`, `here`, `claude`, `cursor`, and `team-member-cli.mjs` is among the scripts a sprint needs; allowed by: criterion 1 of `sprint-launcher-is-removed`. New cases for the removed commands, the refused ways and an old record |
| `guards/rules-generated.test.js` | **changes**; stops holding: every Cursor file has the measured front matter, and the cases of `renderCursor`, `renderCursorAlways`, `importsOf` and `importedRuleName`; allowed by: criterion 1 of `framework-supports-claude-code-only`. New case: generating writes nothing under `.cursor/` |
| `guards/rule-additions.test.js` | **changes**; stops holding: additions are joined in the `.cursor/rules` file too, and `--check` names a stale `.cursor/rules/tests.mdc`; allowed by: criterion 1 of `framework-supports-claude-code-only` |
| `guards/set-up-project.test.js` | **changes**; stops holding: setup writes `.cursor/rules/<rule>.mdc` and `imported-workflow`; allowed by: criterion 1 of `framework-supports-claude-code-only`. The case about a line the project has in the other form keeps its meaning with a path setup still writes |
| `guards/take-version.test.js` | **changes**; stops holding: after a take that drops or keeps the shipped rule `extra`, `.cursor/rules/extra.mdc` exists; allowed by: criterion 3 of `framework-supports-claude-code-only`. New case for the deletion |
| `guards/dispatch.test.js` | **changes**; stops holding: the refusal names `.cursor/rules/tests.mdc`, and a project without `.cursor/rules` is never held; allowed by: criterion 1 of `framework-supports-claude-code-only` and decision 5 |
| `guards/plan-dispatchable.test.js` | **changes**; stops holding: a rule source asks for its `.cursor/rules/*.mdc` file; allowed by: criterion 1 of `framework-supports-claude-code-only` |
| `guards/rule-incidents.test.js` | **adapts**: the delivered rules are read from `.claude/rules` only |
| `guards/rule-delivery.test.js` | **adapts**: comments and one case name; no expectation moves |
| `guards/host-neutral.test.js` | **adapts**: the entry for the deleted script goes |
| `rules/harness-scripts.md`, `rules/incidents/harness-scripts.md`, `rules/learnings.md`, `rules/planning.md` | no Cursor; every instruction kept |
| `framework/workflow.md`, `framework/rule-delivery.md` | no Cursor |
| `framework/model-tiers.md`, `commands/refresh-model-tiers.md` | mentions of `sprint.mjs launch` removed |
| `framework/DECISIONS.md` | the new decision; four status lines |
| `commands/sprint.md`, `commands/bootstrap.md`, `commands/capture-learning.md`, `bootstrap.md` | no Cursor, no launcher |
| `templates/AGENTS.md`, `templates/README.md`, `templates/settings.json` | no Cursor, no launcher |
| `AGENTS.md` | no Cursor |
| `docs/user/index.md`, `docs/user/install.md`, `docs/user/getting-started.md`, `docs/user/reference.md`, `docs/user/data-and-security.md`, `docs/user/troubleshooting.md` | Claude Code is the supported tool; the launcher row removed |
| `RELEASES.md` | the entry under Unreleased |
| `docs/superpowers/plans/2026-12-20-framework-supports-claude-code-only.md` | the handover report |

## Tasks

### Task 1 — One projection

Section 1 of *The change*, with `guards/rules-generated.test.js`,
`guards/rule-additions.test.js`, `guards/plan-dispatchable.test.js`,
`guards/dispatch.test.js`, `guards/set-up-project.test.js` and
`guards/rule-incidents.test.js`. Commit, then run each of those six with
`bash scripts/check-blueprint.sh --guard <name>`. Each prints a line starting
`check-blueprint: guard <name> passed`; a failure prints Jest's failing case. Fix and
run again until all six pass.

### Task 2 — An update removes the generated Cursor files

Section 2, with the new case in `guards/take-version.test.js` and its two changed
expectations. Write the new case first and see it fail before the code change: commit
the test alone, run `bash scripts/check-blueprint.sh --guard take-version`, and note
the failing case's name for the handover. Then the code, commit, and the guard passes.

### Task 3 — The launcher goes

Section 3, with `guards/sprint.test.js` and `guards/host-neutral.test.js`. Commit, then
`--guard sprint` and `--guard host-neutral` pass.

### Task 4 — Rules and framework documents

The rules and framework documents of section 4. Commit, then `--guard rule-budget`,
`--guard framework-integrity` and `--guard workflow-background` pass.

### Task 5 — Hooks, the probe script and templates

The scripts, templates, bootstrap documents and commands of section 4, with
`guards/rule-delivery.test.js`. Commit, then `--guard rule-delivery` passes.

### Task 6 — The entry file and the user documentation

The root `AGENTS.md` and the `docs/user/` pages. Commit.

### Task 7 — The record

Section 5. Commit, then `--guard decision-titles` passes.

### Task 8 — The replay

Run `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-20-framework-supports-claude-code-only.md`.
For each of the seven `**changes**` rows it prints a line `` replay `<path>`: fails ``
followed by what failed; a line saying the old test passes means the row is wrong or
the code does not do what the plan says. Put the whole output in the handover. Where
an old test passes, do not edit anything to change that: report it under *What the
plan got wrong*.

### Task 9 — Verification and handover

1. No document or script a project receives names the removed tool. Run:

   ```bash
   git grep -il cursor -- . ':!.claude' ':!.cursor' ':!.tropis' ':!docs/history' ':!docs/superpowers' ':!docs/verification' ':!docs/backlog-board' ':!feature-catalog.yaml'
   ```

   Before the work it prints about sixty paths. When the work is done, every path it
   prints is one of these, each for the reason given: `.gitattributes` (decision 8);
   `.github/scripts/absorb-flush.mjs`, `scripts/command-at-position.py` and
   `templates/backlog-board.html` (a variable or a style property of that name);
   `RELEASES.md` and `framework/DECISIONS.md` (history, and the new entries);
   `commands/refresh-model-tiers.md`, `docs/model-picks.md`,
   `guards/dispatch.test.js`, `guards/sprint.test.js` and
   `guards/subscriptions.test.js` (decision 9); `guards/private-material.test.js` (an
   address it allows); `scripts/take-version.mjs` and `guards/take-version.test.js`
   (the deletion). Any other path is unfinished work: fix it and run the search again.
2. Nothing names the launcher. Run:

   ```bash
   git grep -n -e 'sprint.mjs launch' -e 'sprint.mjs watch' -e 'sprint.mjs run' -e 'team-member-cli' -e 'pickForTool' -e 'TROPIS_TEAM_PROMPT' -- . ':!.claude' ':!.cursor' ':!.tropis' ':!docs/history' ':!docs/superpowers' ':!docs/backlog-board' ':!feature-catalog.yaml' ':!RELEASES.md' ':!framework/DECISIONS.md'
   ```

   Before the work it prints more than twenty lines. Done, it prints nothing, apart
   from lines in `guards/sprint.test.js` of the new cases that run the removed
   commands to see them refused. To see the search can find a hit, run it once
   without the last two exclusions: it prints lines from `framework/DECISIONS.md`.
3. `npm --prefix .tropis ci && npm --prefix .tropis test` ends with Jest's summary
   showing no failed suite. A failure names its case: fix it without touching
   `.claude/`, `.cursor/` or `.tropis/`, or stop and report if it cannot be fixed that
   way.
4. `bash scripts/check-blueprint.sh` on the committed work, in the background or with
   a timeout of fifteen minutes. It ends with a line saying the self-check passed; a
   failure names the guard and the case. Fix and run again.
5. `git diff --stat origin/main...HEAD` lists only files in the File Structure table.
6. Append `## Handover report` to this plan file with the six sections
   (`### Task completion`, `### Verification results`, `### Scope`,
   `### Judgment calls`, `### What the plan got wrong`, `### Outstanding`), each
   check's command and its actual output, and the tool, version, operating system and
   architecture that ran it, never the computer's name. Commit it, then run checks 3,
   4 and 5 once more on that commit and correct the report if a result changed. Push
   the branch with `git push -u origin plan/framework-supports-claude-code-only`, and
   stop.

## Handover report

Written by the specifying session, not by the executor. The executor, a Claude Code
subagent on Claude Opus 5.5 (the pick `dispatch.mjs` names for the Medium–large tier),
committed Tasks 1 to 7 and was then stopped by its usage limit before it wrote
anything here. The specifying session ran Tasks 8 and 9 and reports what the branch
shows. Environment for every result below: git 2.43.0, node v22.23.5, Linux x86_64, in
a Claude Code 2.1.353 cloud session. Worktree `/home/user/tropis-claude-code-only`,
branch `plan/framework-supports-claude-code-only`.

### Task completion

- Task 1 done by the executor: `3311509` `feat(rules): the rule generator writes the Claude Code files only`.
- Task 2 done by the executor: `8b1ca0a` (the new case alone) and `4023117` (the code).
  The executor left no note of the failing case's name for the test-only commit.
- Task 3 done by the executor: `d9211fa`.
- Task 4 done by the executor: `5116f12`.
- Task 5 done by the executor: `9012506`.
- Task 6 done by the executor: `e35ac91`.
- Task 7 done by the executor: `34c56df`.
- Task 8 done by the specifying session: the replay, below.
- Task 9 done by the specifying session: the checks below, and this report.

### Verification results

1. The search for the removed tool's name, on `fba686e`, printed sixteen paths:
   `.gitattributes`, `.github/scripts/absorb-flush.mjs`, `RELEASES.md`,
   `commands/refresh-model-tiers.md`, `docs/model-picks.md`, `framework/DECISIONS.md`,
   `guards/dispatch.test.js`, `guards/private-material.test.js`,
   `guards/rules-generated.test.js`, `guards/set-up-project.test.js`,
   `guards/sprint.test.js`, `guards/subscriptions.test.js`,
   `guards/take-version.test.js`, `scripts/command-at-position.py`,
   `scripts/take-version.mjs`, `templates/backlog-board.html`. Two are outside the
   plan's list, `guards/rules-generated.test.js` and `guards/set-up-project.test.js`:
   each holds the new assertion that nothing is written under that folder. See *What
   the plan got wrong*.
2. The search for the launcher printed two lines, both in the new case of
   `guards/sprint.test.js` that asserts `team-member-cli.mjs` is neither installed nor
   present.
3. `npm --prefix .tropis test` on `34c56df`: `Tests: 1 failed, 324 passed, 325 total`.
   The failure was `catalog invariants › finds every shipped entry's modules`, naming
   the two deleted launcher files as modules of two shipped backlog items. On
   `fba686e`: `Test Suites: 19 passed, 19 total`, `Tests: 325 passed, 325 total`.
4. `bash scripts/check-blueprint.sh` on `34c56df` ended `Self-check FAILED: conformance
   or the clean baseline (above).`, with four problems: `NOT CAUGHT projection-drift`,
   `NOT CAUGHT unpaired-projection`, `CANNOT RUN dangling-reference`, and a failed clean
   baseline (framework integrity, seven cases of `wait` in the sprint guard, and the
   set-up and check-version cases that run a project's own checks). On `fba686e` it
   ended `Self-check passed: every guard caught its defect, the clean baseline passed,
   and the framework repository's own guards passed.`
5. `git diff --name-only origin/main...HEAD` on `fba686e` lists the files of the File
   Structure table and four more: `docs/backlog-board/BOARD.md`, `feature-catalog.yaml`,
   `fixtures/defects/projection-drift/.cursor/rules/backend.mdc` (deleted),
   `fixtures/defects/unpaired-projection/docs/superpowers/plans/2026-01-03-unpaired-projection.md`. See *What the plan got wrong*.
6. The replay, `node .tropis/scripts/replay-tests.mjs` on this plan, on `fba686e`,
   exit 0:

   ```
   replay `guards/sprint.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
   replay `guards/rules-generated.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
   replay `guards/rule-additions.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
   replay `guards/set-up-project.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
   replay `guards/take-version.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
   replay `guards/dispatch.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
   replay `guards/plan-dispatchable.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
   ```

### Scope

Every file of the File Structure table changed; the further files are
named in check 5 and explained below. Nothing under `.claude/`, `.cursor/` or `.tropis/`
changed.

### Judgment calls

By the executor, read from its commits: the reply table in `rules/harness-scripts.md`
keeps its row for `if` on a Bash hook, as `honoured`; the new decision names the two
seam scripts; `rules/learnings.md` also lost "the one rule each tool loads" in its
paragraph on additions, which the plan named only for the planning rule and the
workflow.

### What the plan got wrong

- **Two defect fixtures the plan did not list were Cursor defects.**
  `fixtures/defects/projection-drift` was a stale `.cursor/rules` file, and
  `fixtures/defects/unpaired-projection` a plan listing a project's own rule without its
  `.mdc`. Neither is a defect any more, so conformance reported both as not caught. The
  specifying session verified only `missing-imported-rule` before dispatch.
- **Two shipped backlog items name the deleted launcher files as modules**
  (`team-members-start-in-another-tool` and `launch-grants-case-passes-on-rerun`), and
  the installed catalog check refuses a module that does not exist. The plan forbade the
  executor the backlog.
- **The allowed list of check 1 left out the two guards that now assert nothing is
  written under the removed folder.**
- **The plan asked for a backticked source path nowhere and forbade none in the
  decision**: the executor named `scripts/projections.js` and `scripts/hook-reply.sh` in
  backticks, which framework-integrity refuses in a project, where they are installed
  elsewhere. The Traps named only the deleted script.
- **`docs/backlog-board/BOARD.md` changed** because the board hook rebuilds it when tests
  gain `covers` tags; it is one of the files every plan touches.

### Outstanding

- Nothing on the branch. The review record, the backlog move and the merge are the
  specifying session's.
- `framework/rule-delivery.md` on the main branch names where one measurement ran as
  "on dev-laptop", which the planning rule's *never the computer* forbids. Seen by the
  fresh-agent check; not this plan's line.

## Review record

Reviewed by the specifying session at `fba686e`, in a Claude Code 2.1.353 cloud
session: git 2.43.0, node v22.23.5, Linux x86_64.

### Checks re-run

Every check of Task 9 was run by this session, not re-read: their output is in the
handover above, which this session wrote. The full diff was read.

- The self-check and the installed checks failed on the executor's last commit and pass
  on `fba686e`, as checks 3 and 4 of the handover say.
- The replay: each of the seven old tests fails on the new code. Which cases failed was
  read from the replay's own output, and is under *Tests changed*.
- **The fresh-agent check**, as a subagent of this session on Claude Fable 5.2 (the pick
  `dispatch.mjs --tier Large` names), in a scratch project set up from an export of
  `fba686e` with `scripts/set-up-project.sh`, told it was a probe. Asked to record an
  invented lesson as a project rule, add one line to the shipped tests rule, do what the
  project says must follow, and write the File Structure table a plan for both would
  need. It wrote `.claude/rules/api-tests.md` with a `paths:` header and
  `.claude/rule-additions/tests.md`; `npm --prefix .tropis run rules -- --check` printed
  `.claude/rules/tests.md: stale — its source has changed`; `npm --prefix .tropis run
  rules` printed `Wrote 7 rule files`; the check then printed `rules up to date`. Its
  `git diff --stat` listed four files, none under `.cursor/`, and this session confirmed
  the scratch project has no `.cursor` folder. Its table listed the own rule ("The rules
  command writes nothing from it"), the additions file and the generated
  `.claude/rules/tests.md`, which is what the reworded planning rule asks. The session
  received the subagent's report, not a transcript of its calls; the folder check was
  this session's own.

### Found

Public exposure: the diff was read for names, home paths, hostnames and addresses:
nothing. The worktree is named under the generic cloud home.

- **Four defects, each mechanical, fixed by this session in `fba686e`** and declared
  here, since the executor could not be asked: `sprint.mjs` read `sprint.marks` where
  the sprint may be null, so `wait` exited 1 with no sprint under way (four reads now
  use `sprint?.marks`); the decision's two source paths became the installed paths; the
  defect `projection-drift` was deleted with its line in `scripts/check-conformance.sh`,
  and `unpaired-projection` now lists an additions file without its generated rule; and
  the two deleted files left the `modules` of two shipped backlog items.
- The executor's commits show no run of the whole self-check, which is what found three
  of the four.

### Outstanding disposition

- *The computer named in `framework/rule-delivery.md`* — dropped, no backlog item: it is
  a placeholder word, not a real name, on a line recording a past measurement, and the
  private-material guard passes it.
- *The model picks and tier documents still name the removed tool* — carried by
  `agents-choose-their-model-without-tiers`, in building, which removes them (decision
  9).
- *This repository's own `.cursor/` folder* — removed by the update that installs the
  next release here (decision 8); the release thread does that.

### Learnings routed

- A plan that removes a mechanism must search `fixtures/defects/` and the `modules` of
  shipped backlog items for what the mechanism leaves behind. Not written as a rule: the
  planning rule's *Something else claims a path you are deleting* already names a guard
  fixture and a backlog item naming a module, and this plan's author checked one fixture
  of three. One occurrence of not following a rule that exists.
- A subagent executor that dies mid-plan leaves commits and no handover. Kept in the
  project's delivery notes, where the earlier occurrence is.

### Merged because

All five criteria hold on the branch: the generator, setup, dispatch and the sprint
carry nothing for a second tool, the seams are in place and named in FW-131, a take
deletes the generated files and keeps a hand-written one, the launcher's commands are
refused as unknown, and an old record reads. The self-check passes and the fresh-agent
check found what the reworded rules intend.

### Tests changed

- `guards/team-member-cli.test.js` — **deletes**. The whole file: every expectation
  about the command-line launcher and `pickForTool`, allowed by criterion 1 of
  `sprint-launcher-is-removed`.
- `guards/sprint.test.js` — **changes**. `` replay `guards/sprint.test.js`: fails — its
  main-branch version fails on this branch's code (exit 1) ``. 58 of its 61 cases fail:
  the old file copies `team-member-cli.mjs` into every world it builds, the second
  expectation the row names, so every case that builds one fails there, and the case on
  the command's ways fails on the first.
- `guards/rules-generated.test.js` — **changes**. `` replay
  `guards/rules-generated.test.js`: fails — its main-branch version fails on this
  branch's code (exit 1) ``. The old file does not load: it imports the four removed
  functions, whose cases the row names.
- `guards/rule-additions.test.js` — **changes**. `` replay
  `guards/rule-additions.test.js`: fails — its main-branch version fails on this
  branch's code (exit 1) ``. Five cases fail, each reading the `.cursor/rules` folder or
  expecting its stale line, as the row names.
- `guards/set-up-project.test.js` — **changes**. `` replay
  `guards/set-up-project.test.js`: fails — its main-branch version fails on this
  branch's code (exit 1) ``. One case fails, `sets a project up in its own repository`,
  on the files setup writes.
- `guards/take-version.test.js` — **changes**. `` replay `guards/take-version.test.js`:
  fails — its main-branch version fails on this branch's code (exit 1) ``. Two cases
  fail, the two that expected `.cursor/rules/extra.mdc` after a take.
- `guards/dispatch.test.js` — **changes**. `` replay `guards/dispatch.test.js`: fails —
  its main-branch version fails on this branch's code (exit 1) ``. Two cases fail, the
  two refusals that named the `.mdc` file. The row's second clause, that a project
  without the folder is never held, had no case that fails: the one old case of it
  lists a project's own rule, which still asks for nothing.
- `guards/plan-dispatchable.test.js` — **changes**. `` replay
  `guards/plan-dispatchable.test.js`: fails — its main-branch version fails on this
  branch's code (exit 1) ``. Five cases fail, each expecting a `.mdc` file beside a rule
  source.
- `guards/rule-incidents.test.js` — **adapts**. Its diff was read on its own: one line,
  the delivered rules are walked from `.claude/rules` alone. No expectation moves.
- `guards/rule-delivery.test.js` — **adapts**. Its diff was read on its own: comments
  and one case's name. No assertion changes.
- `guards/host-neutral.test.js` — **adapts**. Its diff was read on its own: the entry
  for the deleted script leaves the table of files allowed to name the host's tool.
