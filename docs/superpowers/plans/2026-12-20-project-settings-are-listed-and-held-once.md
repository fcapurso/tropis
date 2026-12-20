# One list decides what may go straight to main — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** one list, `pipeline/prose.txt` with the pipeline's framework paths, decides
both what the pipeline counts as prose and what the commit hook lets go straight to an
ungated main branch; the hook's own project-owned list is gone, an update carries a
project's old list over and says what it carried; and the operator guide lists every
file a project owns to tailor Tropis.

**Backlog item:** `project-settings-are-listed-and-held-once` in `feature-catalog.yaml`
(type feature, six criteria). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a project's settings are listed in one
place and one list decides what counts as prose everywhere. The operator guide's
section serves that: it is where the one list is described.

**Model tier: Medium–large.** The design is decided below and the framework wording is
given; the code, the tests and the operator guide's inventory are written against the
repository's own, and the update's translation of an old list needs care at its edges.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check of the framework document, rule and command changes, writes the
review record, moves the backlog item to `shipped` and merges. Stop after Task 7: no
pull request, no review record, no move to `shipped`, no merge.

**Merges after:** framework-supports-claude-code-only, agents-choose-their-model-without-tiers, sprint-launcher-is-removed, replay-names-tests-its-stage-cannot-run, licence-exception-names-its-licence

**No manual check is owed:** nothing here has a screen.

**What the specifying session verified on 2026-12-20, against `origin/main` at `d9db42d`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/framework-commit-check.sh` (170 lines) holds the only project-owned block in
  a shipped shell script: lines 27 to 34, whose one inner code line is
  `may_go_to_main='^(feature-catalog\.yaml$|RELEASES\.md$|README\.md$|docs/)'`. Line 2
  of the file says one part is project-owned. The variable is read once, at line 69,
  where `elsewhere` is what is left of the changed paths after the instruction layer and
  commands (`^\.claude/(rules|rule-additions|framework|commands)/`) and that expression
  are taken out. Lines 93 to 97 then decide: off `main`, `elsewhere` is emptied; on
  `main` with no `ungated` reason in `.tropis/project.json`, it is every changed path
  outside the instruction layer and commands; only on an ungated `main` does the list
  count. The hook sources `hook-reply.sh` from its own folder.
- `scripts/pipeline.mjs` exports `FRAMEWORK_PATHS` (line 121: `.claude/`, `.cursor/`,
  `.tropis/`, `CLAUDE.md`, `AGENTS.md`, `feature-catalog.yaml`, `docs/superpowers/`,
  `docs/backlog-board/`, `docs/verification/`, `docs/verification-log.md`,
  `docs/project-brief.md`, `docs/readme/`, `docs/BLUEPRINT-UPSTREAM.md`,
  `docs/model-picks.md`, `pipeline/framework.sh`), `matchesProse(path, proseText)`
  (line 198: blank and `#` lines ignored, a line ending in `/` is a directory, `!`
  re-includes, the last matching line wins, `null` means nothing is prose) and
  `isProseAndFramework(paths, proseText)`. `matchesFramework(path)`, `patternMatches`
  and `readProse(root)` (reads `pipeline/prose.txt`, `null` when absent) are not
  exported. `projectRoot()` is git's top level from the working directory. The command
  switch runs from line 2749 to an `unknown command` branch that exits 2. The block at
  the bottom runs only when the file is the program, so the module can be imported.
- `scripts/installed-scripts.txt` lists `pipeline.mjs`, so a project has it at
  `.tropis/scripts/pipeline.mjs`, beside `.tropis/hooks/framework-commit-check.sh`
  (`scripts/installed-hooks.txt`). In this repository both sit in `scripts/`.
- `scripts/installed-files.js`: `fingerprint(text)` drops the inner lines of each
  project-owned block and keeps the marker lines; a line is a marker when it contains
  the marker words, whatever the comment style. `blocks(text)` returns the inner lines.
- `scripts/take-version.mjs`, in its per-file loop (around line 785): a file whose
  fingerprint is the baseline's goes through `carryFillIns(projectText, nextText)`, and
  when the block counts differ and the project's file has blocks it writes
  `<path>.new` and reports `project-owned blocks differ in number` under *Needs a
  decision*. So, with nothing else changed, every project taking a release whose hook
  has no block would get `.tropis/hooks/framework-commit-check.sh.new`. The report is
  built from `list(title, items)` calls (around line 978): Replaced, Added, Deleted,
  Already the new version's text, Rule areas added, Rule areas removed, Moved, User
  documentation, Fill-ins, Needs a decision. `appendMissingLines()` exists for the
  ignore files.
- Nothing ships a starter prose list as a file. `commands/bootstrap.md` (line 99) and
  `commands/update.md` (line 181) each tell the agent to create `pipeline/prose.txt`
  "listing `README.md` and `docs/`". `scripts/set-up-project.sh` copies the templates a
  project is given into `.tropis/templates/` (lines 138 to 147) and writes nothing under
  `pipeline/`. `guards/set-up-project.test.js` lists the installed templates (around
  line 178) and, in *ships project-owned blocks only where a project fills something
  in* (line 438), lists `.tropis/hooks/framework-commit-check.sh` among the files with
  blocks.
- `guards/rule-delivery.test.js`, describe *framework-commit-check fires when a commit
  carries the instruction layer* (line 377), runs the installed hook in a scratch
  repository made by `repoWith(paths, branch, projectJson)`, which has no
  `pipeline/prose.txt`. Three cases expect silence on an ungated `main`: *stays silent
  on main for a docs file alone when a reason is recorded* (`docs/notes.md`), *…for the
  release notes alone…* (`RELEASES.md`) and *…for the README alone…* (`README.md`). A
  fourth, for `feature-catalog.yaml`, also expects silence.
- The hook's block is named in prose in three more places: the comment at the top of
  `scripts/check-drift.sh` (lines 6 and 7), `rules/harness-scripts.md` (lines 76 to 78,
  *Change a shared script only inside its project-owned regions*), and
  `framework/workflow.md`, *Branching* (the bullet opening **Where it is not gated**,
  and the next, **Where CI skips some paths, that filter and the list above are one
  list**). `rules/learnings.md` line 53 says "outside the paths that may go straight
  there", which stays true.
- `templates/README.md`, the operator guide, has these second-level headings: Setting up
  a working copy, What to type, The product's user documentation, Your test strategy,
  Your architecture page, Your dependencies' licences, Where the framework lives, The
  pipeline. *The pipeline* says `pipeline/prose.txt` "lists the files you count as
  prose, one pattern per line" and nothing about its format. `guards/pipeline.test.js`
  reads the guide (lines 350, 4768, 4791). `guards/user-docs-repeats.test.js` fails
  when a page of `docs/user/` repeats a paragraph of the operator guide.
  `docs/user/reference.md` has a table *Where things live in a project* and a *Settings*
  section that points at the operator guide.
- `framework/DECISIONS.md` ends at FW-130. Every decision carries a `**Covers:**` line
  under its heading (guard `decision-titles`).
- `.github/rule-budgets.json` holds a word budget per rule file; this plan only removes
  words from `rules/harness-scripts.md`.

## Delivers

`project-settings-are-listed-and-held-once`

## Test levels

From `docs/playbooks/test-strategy.md`. The change is to scripts, a hook, an update and
framework text.

- `unit` — the pipeline's answer for a path (`mayGoStraightToMain`, `to-main:` lines,
  that `matchesProse` ignores them), the translation of an old list into patterns, the
  operator guide's section, and the starter list among the installed templates.
- `integration` — what the scripts do to a real repository: the hook run in a scratch
  repository on an ungated `main` agrees with `pipeline.mjs to-main` and with
  `pipeline.mjs plan` for a prose-only and a code-carrying change; an update of a real
  project carries its hook's list into `pipeline/prose.txt`, says so, and leaves no
  `.new` beside the hook.
- No `end-to-end` level: the release candidate's try covers the install. No `by hand`
  level: nothing has a screen. The fresh-agent check of the framework text is the
  specifying session's, after the handover.

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-settings-list -b plan/project-settings-are-listed-and-held-once origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/`, `.tropis/`,
  `.github/workflows/`, `CLAUDE.md` or `AGENTS.md`, and leave this repository's own
  `pipeline/prose.txt` as it is.
- **Add no dependency.** An expectation of an existing test moves only where *File
  Structure* marks it `**changes**`.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names;
  any address in a fixture ends in `example.com`.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.
- **Comments** state contracts and non-obvious behaviour, and never narrate.

## Acceptance criteria (as the backlog item sets them)

1. The operator guide has a section listing each file a project owns to tailor Tropis,
   what reads it, and its format.
2. framework-commit-check.sh decides whether a path may go straight to main from
   pipeline/prose.txt and the pipeline's framework paths, except .claude/, and its
   project-owned block is gone.
3. Taking the release, a project whose block differs from its pipeline/prose.txt is told
   so and which lines differ, and nothing is lost silently.
4. The pipeline's plan and the hook read the same list, so any rule that skips work for
   a prose-and-framework change decides from it too.
5. The README that /refresh-readme commits and the release notes that /release commits
   may still go straight to main, though a check reads them, so the pipeline still runs
   for them. The list says how such a file is told apart from prose, and the operator
   guide says why.
6. A guard shows the hook and the pipeline give the same answer for the same path, and
   covers a prose-only and a code-carrying pull request.

## The design

Decided; do not reopen it. A doubt about it goes under *What the plan got wrong*.

### The list

`pipeline/prose.txt` keeps its two kinds of line and gains a third:

```
# comment
docs/              prose: a directory and everything under it
*.md               prose: a pattern
!docs/api.md       not prose after all: the last matching prose line wins
to-main: RELEASES.md
```

A `to-main:` line names a file, directory or pattern that **a check reads, so it is not
prose and the pipeline runs for it as for code, yet a commit of it may go straight to a
main branch that is not gated**. The pattern after `to-main:` is trimmed and matched as
a prose pattern is. `to-main:` lines only add: a `!` line never takes a path out of
them, and they never make a path prose. A line `to-main:` with no pattern is ignored.

One function gives the answer, in `scripts/pipeline.mjs`:

- `matchesProse(path, proseText)` ignores `to-main:` lines altogether. Everything else
  about it stays.
- `matchesToMain(path, proseText)` — exported: true when a `to-main:` line's pattern
  matches the path; `null` text matches nothing.
- `mayGoStraightToMain(path, proseText)` — exported: false for `.claude` and anything
  under `.claude/`; otherwise true when the path is a framework path
  (`matchesFramework`), prose (`matchesProse`) or named by a `to-main:` line.
- A command, `node .tropis/scripts/pipeline.mjs to-main`: reads paths on standard
  input, one per line, blank lines skipped, and prints for each, in order, `yes <path>`
  or `no <path>` from `mayGoStraightToMain` with the project's `pipeline/prose.txt`.
  Exit 0. Outside a git repository it prints `pipeline: not a git repository` on
  standard error and exits 1, as the other commands do. Any argument is refused with a
  usage line and exit 2. Describe it in the file's header comment where the other
  commands are described.

Nothing else in the pipeline changes: `plan`, the branch environment and the paperwork
queue already decide through `isProseAndFramework`, which calls `matchesProse`, so a
`to-main:` file runs every stage.

### The hook

`scripts/framework-commit-check.sh` loses its block and its `may_go_to_main` variable.
Line 2 becomes `# Shared machinery: no part of this file is project-owned.` and the
header comment says where the answer now comes from. The file must not contain the
marker words (`project-owned:` followed by `begin` or `end`) anywhere.

Where the hook is on `main` and a reason is recorded, it asks the pipeline:

- the paths asked about are the changed paths outside the instruction layer and
  commands, as today (`.claude/settings.json` is among them and gets `no`);
- it runs `node` on `pipeline.mjs`, found at `../scripts/pipeline.mjs` from the hook's
  own folder, or beside the hook where that does not exist (this repository's source
  layout), with the command `to-main`, the paths on standard input, standard error
  discarded;
- `elsewhere` is the paths answered `no`;
- **when that command cannot run or exits non-zero, every path asked about is named**,
  as on a gated main: a reminder too many, never one too few.

`node` starts only on an ungated `main` with something to ask about. Off `main` and on
a gated `main` the hook behaves exactly as today, and the closing message for an
ungated `main` changes from the list of kinds to: `What may go directly to main is what
the pipeline counts as framework, outside .claude/, and what pipeline/prose.txt lists
(workflow.md, Branching). Commit these on a branch.`

### The starter list

A new template, `templates/prose.txt`, installed by `scripts/set-up-project.sh` into
`.tropis/templates/` with the others, and named by `commands/bootstrap.md` and
`commands/update.md` in place of "listing `README.md` and `docs/`" (they now say to
create `pipeline/prose.txt` from `.tropis/templates/prose.txt`). Its text, exactly:

```
# The files this project counts as prose, one pattern per line. A change to prose and
# framework files alone skips the code stages, and a commit of it may go straight to a
# main branch that is not gated. A line ending in / is a directory and everything
# under it; * stays inside one folder and ** crosses folders; a line starting with !
# takes a path back out, and the last matching line wins.
README.md
docs/

# A file a check reads is not prose: the pipeline must run for it. Where a commit of
# it may still go straight to a main branch that is not gated, as the release notes
# /release commits there, name it with to-main: instead. Move README.md here too once
# a check of yours reads it.
to-main: RELEASES.md
```

### The update

`scripts/take-version.mjs` carries a project's old list over, once, when the project's
`.tropis/hooks/framework-commit-check.sh` still holds a `may_go_to_main='…'` line
inside a project-owned block and the release's hook has no block:

1. **Translate.** The value has the shape `^(a|b|c)`. Split the group on `|`. An
   alternative made only of letters, digits, `_`, `-`, `/` and escaped dots (`\.`)
   translates: ending in `$`, it is that file (`RELEASES\.md$` is `RELEASES.md`);
   ending in `/`, it is that directory (`docs/`). Anything else — another
   metacharacter, a bare prefix with neither ending, a value without the `^( … )`
   shape — does not translate and is kept as written.
2. **Compare with the list.** For each translated pattern, ask
   `mayGoStraightToMain` of the pattern without a trailing `/`, with the project's
   `pipeline/prose.txt` (or `null`). A pattern it already lets through needs nothing.
3. **Carry the rest.** Append to `pipeline/prose.txt` one `to-main: <pattern>` line for
   each translated pattern the list does not let through, under the comment line
   `# Carried from the commit hook's own list by the update to <version>.`; a project
   with no `pipeline/prose.txt` gets the file, opening with the two comment lines
   `# The files this project counts as prose, one pattern per line.` and
   `# The operator guide, .tropis/README.md, says how each kind of line is read.` A
   `to-main:` line changes nothing the pipeline does, so carrying is always safe.
4. **Replace the hook.** For this one file, when its fingerprint is the baseline's, the
   new text replaces it and no `.new` is written, since step 3 dealt with its block. A
   hook whose shared lines the project changed still gets its `.new`, as any file.
5. **Say so.** A report section, `Paths that may go straight to main`, placed after
   *Moved*, printed only when the project's hook held the block:
   - one opening line: `The commit hook's own list is gone: the hook now reads
     pipeline/prose.txt and the pipeline's framework paths, and counts only on a main
     branch that is not gated.`
   - `carried into pipeline/prose.txt as to-main: <pattern>` for each line appended;
   - `could not be read as a pattern, and is not carried: <alternative as written>` for
     each that did not translate, with `write it in pipeline/prose.txt as a pattern`
     after the last — these also go under *Needs a decision*, one line naming
     `pipeline/prose.txt`;
   - `pipeline/prose.txt counts as prose, and the hook's list did not let through:
     <pattern>` for each prose line (not `!`, not `to-main:`) that is neither one of
     the translated patterns nor under a translated directory — these now go straight
     to an ungated main too;
   - when none of the three kinds has a line: `It let through nothing that
     pipeline/prose.txt and the framework paths do not.`

A project that took the release already (no block in its hook) is told nothing and its
list is not touched. The translation and the comparison are pure functions, exported
for the tests; put them in `scripts/take-version.mjs` beside the other moves and
describe the move in the file's header comment as the others are.

### The words

**`framework/workflow.md`, *Branching*.** Replace the first sentence of the bullet
opening **Where it is not gated** — from that bold opening through "and prose under
`docs/`." — with:

> - **Where it is not gated, what may go directly to `main` is what one list says**:
>   the files the pipeline counts as framework, outside `.claude/`, which include the
>   backlog, plan and spec files and the generated board; the prose
>   `pipeline/prose.txt` lists; and the files it names with `to-main:`, which a check
>   reads, so the pipeline runs for them, such as the release notes `/release` commits
>   and a README a check reads. `node .tropis/scripts/pipeline.mjs to-main` answers for
>   any path given on standard input.

The rest of that bullet (**Anything under `.claude/rules/`** … to its end) stays. In
the next bullet, replace its first two sentences — from **Where CI skips some paths**
through "What may skip a pull request should be exactly what CI may skip." — with:

> - **What may skip a pull request and what CI may skip are one list.** On Tropis's
>   pipeline that holds by construction: `framework-commit-check.sh` and the pipeline's
>   plan both read `pipeline/prose.txt`. In a project's own CI, keep it so.

The rest of that bullet stays. Change nothing else in the file; if a guard pins either
replaced sentence, the guard is on the other side of this change: report it and adapt
only what the new text makes false.

**`rules/harness-scripts.md`**, *Change a shared script only inside its project-owned
regions*: remove the clause "; framework-commit-check.sh has one, for the paths that
may go straight to main" so the sentence reads "…like the blocks commands such as
`release.md` mark — and marks them…". **`scripts/check-drift.sh`**: the same clause
leaves its opening comment.

**`templates/README.md`, the operator guide.** Two changes.

A new second-level section, `## The files you own`, placed directly before `## The
pipeline`. It opens with one or two sentences (these are the files a project owns to
tailor Tropis; no update replaces them, and where an update merges or moves one it
says so) and then one table: **File**, **What reads it**, **Format**. One row per
file or folder a project owns. Build the inventory from the code, not from this list,
but it must hold at least: `.tropis/project.json` (each key the guide already names,
with a pointer to where the guide describes it), `.tropis/worktree-setup.txt`,
`AGENTS.md`, `.claude/settings.json`, `.claude/rule-areas.json`,
`.claude/rule-additions/`, a project's own rules in `.claude/rules/`, the fill-ins of
the commands in `.claude/commands/`, `pipeline/prose.txt`, the stage scripts
`pipeline/<stage>.sh`, `pipeline/install.sh`, `pipeline/keep.txt`,
`pipeline/framework.sh`, `pipeline/branch/`, `pipeline/staging/`,
`pipeline/docs/publish.sh`, `pipeline/architecture.mjs`, the workflow that calls the
pipeline and `.github/workflow-triggers.yaml`, `allowed-licences.yaml`,
`docs/playbooks/test-strategy.md`, `docs/playbooks/test-coverage.yaml`,
`docs/backlog-board/bands.yaml`, `docs/model-picks.md` and `docs/user/`. For each, find
what reads it with a search of `scripts/`, `guards/`, `templates/github/` and
`commands/`, and write the reader's name. A file you find that a project owns and this
list lacks is added; one in this list that nothing reads is left out and reported
under *What the plan got wrong*. Keep each cell to a line or two and point at the
guide's own section for detail instead of repeating it.

In `## The pipeline`, after the paragraph that introduces `pipeline/prose.txt`, a
paragraph giving the format of each kind of line (as *The list* above) and **why**
`to-main:` exists: a file a check reads cannot be prose, or a change to it would skip
the stage that checks it; yet `/release` commits the release notes and
`/refresh-readme` the README on the main branch where it is not gated, so the list
names such a file apart, and the commit hook and the pipeline then read one list and
cannot disagree. Say that it is the list the commit hook reads, and that `node
.tropis/scripts/pipeline.mjs to-main` answers for a path.

**`docs/user/reference.md`**: in *Where things live in a project*, a row for
`pipeline/prose.txt` if the table has none (what counts as prose and what may go
straight to an ungated main; yours), and in *Settings* a sentence pointing at the
operator guide's *The files you own*. No paragraph of the guide is repeated.

**`framework/DECISIONS.md`**: a new decision after the last one, numbered one above it
(FW-131 as this is written; take the next free number if another plan has landed one),
with a title that says what was decided, a `**Covers:**` line of three to eight topics
(at least two adding a word the title lacks), and Decision, Why, Rejected and
Consequences as its neighbours have. Decision: the design above. Why: two lists
answered one question and disagreed — in this repository the hook let `README.md`,
`RELEASES.md` and `docs/` through while `pipeline/prose.txt` listed nothing. Rejected:
a second parser of the list in the hook, in shell or Python (two readers of one format
drift, which is the defect being fixed); keeping the block and checking it against
the list with a guard (two lists still, and a regular expression cannot be compared
with patterns in general); counting the README and the release notes as prose (the
stage that checks them would be skipped); a default built into the code for those two
files (the list would not show it); an update that only reports the old list (every
project on an ungated main would lose its reminders' exceptions until someone acted).
Consequences: the hook starts `node` on an ungated `main`; on an ungated `main`
`AGENTS.md`, `CLAUDE.md` and files under `.tropis/` no longer draw the reminder, as
the backlog item's second criterion sets (the instruction layer and commands under
`.claude/` still do, on every branch); not breaking, since an update carries the old
list.

**`RELEASES.md`**, under `## [Unreleased]`, *What you can now do*: one entry in the
section's own voice and length — one list now decides what counts as prose and what
may go straight to an ungated main; `to-main:` lines; the update carries your hook's
list into `pipeline/prose.txt` and says what it carried; the operator guide lists the
files you own. Name the decision's number.

### Tests

New cases carry `covers` tags for the criterion they prove, as their neighbours do.

- `guards/pipeline.test.js` — unit: `matchesToMain`; `matchesProse` ignores a
  `to-main:` line (a path named only by one is not prose, and
  `isProseAndFramework` is false for it); `mayGoStraightToMain` for a framework path, a
  prose path, a `to-main:` path, a code path, and `.claude/settings.json` (false though
  `.claude/` is a framework path); a `!` line does not take a path out of `to-main:`.
  Integration, in a scratch repository with a `pipeline/prose.txt` holding a prose line
  and a `to-main:` line: `pipeline.mjs to-main` prints `yes`/`no` per path in order and
  refuses an argument. The operator guide: `## The files you own` exists, comes before
  `## The pipeline`, and its table names each path in the list under *The words*; the
  pipeline section names `to-main:`. The installed template: `templates/prose.txt` has
  the prose lines `README.md` and `docs/` and the line `to-main: RELEASES.md`, read
  through `matchesProse` and `matchesToMain`.
- `guards/rule-delivery.test.js` — in the hook's describe. The three silent cases named
  above give their scratch repository a committed `pipeline/prose.txt` (extend
  `repoWith` with an optional list, committed with the project file so the hook does
  not see it as a change): `docs/notes.md` is silent with `docs/` listed as prose,
  `RELEASES.md` and `README.md` with a `to-main:` line each. New cases: with no list,
  `docs/notes.md` on an ungated `main` is named; `AGENTS.md` alone is silent there and
  `.claude/settings.json` is named; **the hook and the pipeline agree**: for one
  repository on an ungated `main` holding a prose file, a `to-main:` file, a framework
  file, a code file and `.claude/settings.json`, the set of paths the hook names equals
  the set `pipeline.mjs to-main` answers `no`; **a prose-only change** (the prose file
  alone, committed on a branch off a base) plans with the code stages `skipped` by
  `pipeline.mjs plan --base … --head …` and the hook says nothing about it on `main`;
  **a code-carrying change** (the prose file and the code file) plans with the code
  stages `run` and the hook names the code file and not the prose file; with `node`
  unable to answer (run the hook with a `PATH` holding a `node` that exits 1, placed
  first), every path asked about is named. The hook file holds no marker words.
- `guards/set-up-project.test.js` — the hook leaves the list of files with blocks; the
  starter list is among the installed templates.
- `guards/take-version.test.js` — unit: the translation (the shipped value gives
  `feature-catalog.yaml`, `RELEASES.md`, `README.md`, `docs/`; an alternative with
  another metacharacter or with neither ending is kept as written; a value without the
  group shape is kept whole). Integration, each from a project on the release before:
  the shipped block and no list — `pipeline/prose.txt` is created with three `to-main:`
  lines (`RELEASES.md`, `README.md`, `docs/`), none for `feature-catalog.yaml`, the
  report has the section with three `carried` lines, the hook is the new text, and no
  `.new` sits beside it; the shipped block and a list of `README.md` and `docs/` — one
  line is appended, `to-main: RELEASES.md`, and the existing lines are untouched; a
  block the project extended with `notes/` and `CHANGELOG\.md$` — both are carried; a
  block holding an alternative that does not translate — reported as written, under the
  section and *Needs a decision*, and not carried; a list with a prose line the block
  did not let through (`guides/`) — reported as newly let through; a second take
  changes nothing and prints no section. Read how the file's other cases build "a
  project on the release before" and reuse it; the hook with its block is this
  repository's `scripts/framework-commit-check.sh` as `origin/main` has it, which the
  test reads from git history or holds as a fixture string — say which under *Judgment
  calls*.

## Traps

- **The marker words are read anywhere in a line.** A comment in the hook or in
  `take-version.mjs` that spells the begin or end marker is a block to the fingerprint.
  Assemble the words at runtime where code needs them, as `scripts/installed-files.js`
  does, and keep them out of the hook's comments.
- **`$( a | b )` gives the last command's status.** To tell that `node` failed, capture
  its output and status on their own before filtering.
- **The hook's scratch repositories have no `.tropis/scripts/`.** The guard runs the
  installed hook from the composed project by path, so `../scripts/pipeline.mjs` is
  found from the hook's folder, and `pipeline.mjs` takes the project root from the
  working directory: the scratch repository. Do not copy the script into it.
- **`guards/rule-delivery.test.js` and `guards/pipeline.test.js` run against a clean
  composed project**, not this checkout: run them with `bash scripts/check-blueprint.sh
  --guard rule-delivery` (and `--guard pipeline`, `--guard set-up-project`, `--guard
  take-version`), which read committed content only. Commit first.
- **A `to-main:` line reaches every reader of the list.** Search `scripts/` for
  `prose.txt` and `matchesProse` before finishing: a reader that parses the file itself
  instead of calling `matchesProse` must skip the new lines too. On `origin/main` the
  only parser is `matchesProse`; if you find another, route it through the function and
  report it.
- **The self-check's composed project and the conformance fixtures hold copies of
  shipped files.** After adding `templates/prose.txt`, a guard that lists installed
  files or templates may name it as unexpected: that guard is on the other side of this
  change. Adapt its list, add the file to *File Structure* in the handover's *What the
  plan got wrong*, and say so.
- **The replay runs the main branch's version of each `**changes**` test on the new
  code**, and each must fail on what its row says stops holding.
- **Do not run the full self-check while a rebase is stopped**, and never push then.
- **This plan quotes a regular expression and report lines.** They are specified text,
  not commands to run.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | `matchesToMain`, `mayGoStraightToMain`, the `to-main` command; `matchesProse` ignores `to-main:` lines |
| `scripts/framework-commit-check.sh` | asks the pipeline; its block and variable go |
| `scripts/take-version.mjs` | carries a project's old list into `pipeline/prose.txt`, replaces the hook, reports |
| `scripts/set-up-project.sh` | installs the starter list among the templates |
| `scripts/check-drift.sh` | its opening comment no longer names the hook's block |
| `templates/prose.txt` | new: the starter list |
| `templates/README.md` | `## The files you own`; the format and the why in *The pipeline* |
| `commands/bootstrap.md` | creates `pipeline/prose.txt` from the template |
| `commands/update.md` | creates `pipeline/prose.txt` from the template |
| `framework/workflow.md` | *Branching*: the two sentences given above |
| `framework/DECISIONS.md` | the new decision |
| `rules/harness-scripts.md` | the clause naming the hook's block goes |
| `docs/user/reference.md` | a row and a pointer |
| `RELEASES.md` | one entry under Unreleased |
| `guards/pipeline.test.js` | **adapts** — new cases for the list, the command, the guide and the template; no expectation it held moves |
| `guards/rule-delivery.test.js` | **changes** — stops holding: on an ungated main with no list, a docs file, the release notes and the README alone are silent; allowed by: criterion 2. New cases as *Tests* says |
| `guards/set-up-project.test.js` | **changes** — stops holding: the commit hook is among the shipped files with a project-owned block; allowed by: criterion 2. The starter list joins the installed templates |
| `guards/take-version.test.js` | **adapts** — new cases for the carried list; no expectation it held moves |
| `docs/superpowers/plans/2026-12-20-project-settings-are-listed-and-held-once.md` | the handover report |

## Tasks

### Task 0 — Setup

Create the worktree from *Repositories*, run `npm --prefix .tropis ci` in it, and read
`rules/harness-scripts.md`, `rules/tests.md` and `rules/catalogs.md` before editing in
their areas.

### Task 1 — The list answers, test first

Write the `guards/pipeline.test.js` cases for the functions and the command, commit,
and see them fail with `bash scripts/check-blueprint.sh --guard pipeline` (expected: it
names the new cases as failing, on a missing export; a pass means the cases test
nothing). Then write the functions and the command in `scripts/pipeline.mjs`, commit,
run it again (expected: it ends saying the guard passed against a clean composed
project).

### Task 2 — The hook asks the pipeline

Write the `guards/rule-delivery.test.js` cases, commit, see the new ones fail with
`--guard rule-delivery`. Change the hook, commit, run again until it passes. Then
`--guard set-up-project` after changing its two lists and `scripts/set-up-project.sh`
with `templates/prose.txt`.

### Task 3 — The update carries the old list

Cases first in `guards/take-version.test.js`, then `scripts/take-version.mjs`, checked
with `--guard take-version`.

### Task 4 — The commands and the starter list

`commands/bootstrap.md` and `commands/update.md` as *The starter list* says. Change
only the words that name the list's contents.

### Task 5 — The words

`framework/workflow.md`, `rules/harness-scripts.md`, `scripts/check-drift.sh`,
`templates/README.md`, `docs/user/reference.md`, `framework/DECISIONS.md`,
`RELEASES.md`, and the guide's cases in `guards/pipeline.test.js`. Then
`node .github/scripts/rule-budget.mjs check` (expected: no rule file over its budget;
a file over it is named).

### Task 6 — Every reader of the list

`git grep -n -F 'prose.txt' -- scripts commands framework rules templates docs/user
README.md` and read each hit: one that describes the list's format or contents in a
way the new line kind makes false is corrected if its file is in *File Structure*, and
reported under *Outstanding* if not. `git grep -n -F 'may_go_to_main'` must print
nothing outside this plan and `guards/take-version.test.js` or its fixture (before the
work it prints the hook's two lines).

### Task 7 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` in the background (about 8
   minutes; paste its last lines; expected: it ends saying the self-check passed, and a
   failure names the guard), `npm --prefix .tropis test` (paste the `Tests:` line;
   expected: no failed), `git diff --stat origin/main...HEAD` (paste; every file is in
   *File Structure*).
2. `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-20-project-settings-are-listed-and-held-once.md`
   and paste each `` replay `<path>`: `` line. Each `**changes**` file must read
   `fails`, on the expectation its row names. If one reads `passes`, stop and hand back.
3. Try the hook once by hand in a scratch repository outside the checkout, on `main`
   with `{"ungated": "a probe"}` committed as `.tropis/project.json` and the template
   as `pipeline/prose.txt`: with `RELEASES.md`, `docs/a.md` and `src/a.js` changed, run
   `bash <worktree>/scripts/framework-commit-check.sh` with a `git commit` payload on
   standard input, as the guard's `runCommitHook` does. Paste what it printed
   (expected: it names `src/a.js` and neither of the other two).
4. Append the handover report to this file, with the six sections the planning rule
   names (Task completion; Verification results, each command, its output, and the
   tool, version, operating system and architecture, never the computer's name; Scope,
   with the worktree path; Judgment calls; What the plan got wrong; Outstanding: the
   fresh-agent check, the review record and the move to `shipped` are the specifying
   session's). Commit, run step 1's two suites again on that commit, and
   `git push -u origin plan/project-settings-are-listed-and-held-once`. Do not open a
   pull request.

## Handover report

### Task completion

- Task 0: done. The worktree from *Repositories*, `npm --prefix .tropis ci`; the
  harness-scripts, tests and catalogs rules read.
- Task 1: done. Cases committed first (`0ac7762`); `--guard pipeline` failed on the
  missing export `matchesToMain`. `matchesToMain`, `mayGoStraightToMain` and the
  `to-main` command added (`f393cfa`); the guard then passed, 368 tests.
- Task 2: done. Cases committed first; `--guard rule-delivery` failed four new cases
  (a docs file named with no list; AGENTS.md and `.claude/settings.json`; the pipeline
  unable to answer; the hook holding no block). The three agreement cases passed on the
  old hook too, since its regular expression and the test's list happen to agree for
  those paths. The hook changed; the guard then passed, 210 tests. `templates/prose.txt`,
  `scripts/set-up-project.sh` and the two lists of `guards/set-up-project.test.js`
  changed; `--guard set-up-project` passed, 29 tests.
- Task 3: done. Cases first; `--guard take-version` failed on the missing export
  `compareHookList`. `scripts/take-version.mjs` changed; the guard passed, 85 tests.
- Task 4: done. Both commands name `.tropis/templates/prose.txt`.
- Task 5: done. `node .github/scripts/rule-budget.mjs check`: `rule-budgets: 7 rule
  files within budget`. `--guard pipeline` (370), `decision-titles` (17),
  `user-docs-repeats` (4) and `workflow-background` (7) passed.
- Task 6: done, nothing to correct. The only parser of the list is `matchesProse`
  (`readProse` feeds it); no other script reads `pipeline/prose.txt`. `may_go_to_main`
  remains outside this plan and `guards/take-version.test.js` only in
  `scripts/take-version.mjs` (which must read it), the installed release's
  `.tropis/hooks/framework-commit-check.sh` (changes only by installing a release),
  dated plans, and an old `RELEASES.md` entry: all history.
- Task 7: done, below.

### Verification results

Git 2.43.0, node v22.23.5, Linux x86_64, a Claude Code cloud session.

- `bash scripts/check-blueprint.sh` on `e92098a`, last line: `Self-check passed: every
  guard caught its defect, the clean baseline passed, and the framework repository's own
  guards passed.`
- `npm --prefix .tropis test`: `Tests:       327 passed, 327 total`.
- `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-20-project-settings-are-listed-and-held-once.md`:
  - replay `guards/rule-delivery.test.js`: fails — its main-branch version fails on
    this branch's code (exit 1); the failing cases are exactly the three silent cases
    on an ungated main (a docs file, the release notes, the README).
  - replay `guards/set-up-project.test.js`: fails — its main-branch version fails on
    this branch's code (exit 1); the failing case is *ships project-owned blocks only
    where a project fills something in*.
- The hook by hand, in a scratch repository on `main` with `{"ungated": "a probe"}`
  committed and the template as `pipeline/prose.txt`, `RELEASES.md`, `docs/a.md` and
  `src/a.js` changed, a `git commit -m x` payload on standard input:
  `{"hookSpecificOutput": {"hookEventName": "PreToolUse", "additionalContext": "You are on main, and this commit carries files the workflow says belong on a branch:\n  src/a.js\n\nWhat may go directly to main is what the pipeline counts as framework, outside .claude/,\nand what pipeline/prose.txt lists (workflow.md, Branching). Commit these on a branch."}}`
- `git diff --stat origin/main...HEAD`: the 18 files of *File Structure* other than
  this plan, and `docs/backlog-board/BOARD.md` (see *Scope*).
- The suites ran again on the commit carrying this report; their results are in the
  reply to the specifying session.

### Scope

Worked in `/home/user/tropis-settings-list` on
`plan/project-settings-are-listed-and-held-once`, from `origin/main` at `f25e16f`.
Every changed file is in *File Structure* except `docs/backlog-board/BOARD.md`, the
generated board: the installed release's pre-commit hook rebuilds and stages it, and
its `board-file` check fails unless it matches what the new `covers` tags count (233
covered criteria on the base, 239 here). It is one of the files every plan touches,
resolved on rebase by rebuilding it.

### Judgment calls

- **The old hook in `guards/take-version.test.js` is a fixture string inserted into
  today's hook**: the block with the shipped `may_go_to_main` value, placed after
  `set -u`, with the old second and third lines. The self-check's export has no git
  history, so reading `origin/main`'s hook from git was not possible there. What the
  take reads is the block and the fingerprint of the whole file, which this reproduces.
- **`translateHookList` and `compareHookList`** are the exported pure functions. A
  directory under a translated directory (`docs/sub/` under `docs/`) is not reported as
  newly let through; a `*.md` prose line is, being under no translated directory.
- **The decision uses `**Context:**`**, not `Why:`, because its neighbours (FW-129,
  FW-130) use `Context:` or `Evidence:` and none uses `Why:`.
- **`Needs a decision` line** for an untranslatable alternative reads
  `pipeline/prose.txt — the commit hook's list held what could not be read as a pattern
  (Paths that may go straight to main); write it there as a pattern`.
- **The operator guide's table adds two files the plan's list lacked**, both owned by
  a project and read by Tropis: `docs/readme/readme.yaml` (read by `/refresh-readme`
  and `readme-freshness.js`, which `/next` and the board use) and `docs/architecture.md`
  (the architecture page check). `pipeline/branch/permanent.txt` and
  `docs/user/theme.css` are named inside their folders' rows.
- **The `to-main` command's usage line** is `usage: pipeline.mjs to-main, with paths on
  standard input, one per line`; a carriage return at a line's end is dropped. It is not
  in `pipeline.mjs commands`, which lists CI commands.
- **Tests sit in `guards/pipeline.test.js` and `guards/rule-delivery.test.js` at the
  unit level** those files declare, tagged `covers unit:`; the take-version world cases
  are tagged `covers integration:` as they run the update on a real project.
- Source worked from: none beyond this repository's own code.

### What the plan got wrong

- **`framework/workflow-background.md`** still says "From Branching, *Where CI skips
  some paths*", the bullet title this plan replaced. Not in *File Structure*, so left;
  its guard passes. Listed under *Outstanding*.
- **The plan's inventory names every file it lists as read by something**; none was
  left out. `docs/model-picks.md` is listed as `origin/main` has it, though
  agents-choose-their-model-without-tiers, which this plan merges after, may change it.
- **`docs/backlog-board/BOARD.md` is missing from *File Structure*.** The installed
  release's `board-file` check fails unless the committed board counts the new
  `covers` tags, so the branch carries it rebuilt. A commit on the branch first put it
  back as the base had it, which turned `npm --prefix .tropis test` red; the next
  commit rebuilt it again.
- The plan's line counts and line numbers were accurate on `f25e16f`.

### Outstanding

- The fresh-agent check of the changes to `framework/workflow.md`,
  `rules/harness-scripts.md` and the two commands: the specifying session's, since an
  executor dispatched as a subagent cannot start agents.
- `framework/workflow-background.md`: point its *A path filter judged on the whole diff*
  at the new bullet title, *What may skip a pull request and what CI may skip are one
  list*.
- The review record, the move to `shipped` and the merge: the specifying session's.

## Review record

Reviewed by the specifying session in a Claude Code cloud session: git 2.43.0, node
v22.23.5, Linux x86_64. The executor was a Claude Code subagent on Claude Opus 5.5, the
pick `dispatch.mjs` names for the Medium–large tier. The branch was reviewed at
`601a064`, then rebased by this session on the main branch after the five backlog items
it merges after had landed.

### Checks re-run

- The whole diff was read against *The design*: the functions and the command in
  `scripts/pipeline.mjs`, the hook, the update's carry, the starter list, the two
  commands, the workflow's two replaced sentences word for word, the rule's clause, the
  operator guide's section and paragraph, the decision and the release note.
- `bash scripts/check-blueprint.sh --guard <name>` for `pipeline`, `rule-delivery`,
  `take-version` and `set-up-project`, at `601a064` and again after the rebase: each
  ended `Guard <name> passed against a clean composed project.`; after the rebase 376,
  210, 87 and 30 tests.
- **Re-broken.** On a throwaway commit the line in `mayGoStraightToMain` that refuses
  `.claude/` was removed and the hook was made to trust the pipeline's answer whatever
  its exit. `--guard rule-delivery` then printed `Tests:       3 failed, 207 passed, 210
  total` and `--guard pipeline` `Tests:       2 failed, 368 passed, 370 total`. The
  commit was dropped.
- `node scripts/replay-tests.mjs` on this plan, after the rebase: both `**changes**`
  files fail, quoted under *Tests changed*.
- `git diff --stat origin/main...HEAD` after the rebase: 21 files. Nineteen are in the
  File Structure table; the other two are under *Found*.
- The full self-check was run by the executor at `601a064` (`Self-check passed`); after
  the rebase it is left to the pull request's required check, `pipeline / gate`, on the
  commit that merges.
- **Fresh-agent check** of the changes to `framework/workflow.md`, the operator guide
  and the two commands: a Claude Code 2.1.353 subagent on Claude Fable 5.2, the Large
  tier's pick, on Linux x86_64, with only a scratch project set up from this branch by
  `scripts/set-up-project.sh`, its main branch recorded as ungated. Asked to make a
  handbook prose, let a checked `CHANGELOG.md` go straight to main while the pipeline
  still runs for it, and then say for three edited files whether each may be committed
  on main. It found the *Branching* clause and the guide's paragraph, started from
  `.tropis/templates/prose.txt`, wrote `handbook/` and `to-main: CHANGELOG.md`, and
  asked `node .tropis/scripts/pipeline.mjs to-main`, which answered `yes
  handbook/intro.md`, `yes CHANGELOG.md`, `no src/app.js`, `no pipeline/prose.txt`. It
  proved both halves with `pipeline.mjs plan` on one-file commits (the handbook alone:
  code stages `skipped`; the changelog alone: `unit=run`) and committed the list on a
  branch, since the list itself is answered `no`. The session cannot read a subagent's
  calls; the commands and outputs are those its report quoted.

### Found

Public exposure: the diff was read for names, home paths, hostnames and addresses:
nothing. Fixture addresses end in `example.com`, and the handover names the worktree
under the generic cloud home.

- **Two files outside the File Structure table.** `docs/backlog-board/BOARD.md`, which
  the installed release's check wants rebuilt when tests gain `covers` tags, is one of
  the files every plan touches. `framework/workflow-background.md` named the *Branching*
  bullet by its old opening; this session corrected the pointer on the branch, one line,
  no instruction changed. The plan should have listed both.
- **The decision is FW-133**, not FW-131 as the handover says: two decisions landed
  first. The release note and the comment in `scripts/take-version.mjs` name the new
  number.
- **The rebase's conflicts, resolved by this session.** `RELEASES.md`,
  `framework/DECISIONS.md` and the board: both sides kept. `guards/pipeline.test.js`:
  both sides' describes kept, each closed. `scripts/pipeline.mjs`: the main branch had
  moved the body of `matchesProse` into `matchesPatterns`, which the lists of other
  stages' tests share, so `matchesProse` now drops the `to-main:` lines and hands the
  rest to `matchesPatterns`; the guards above ran on that code. One row of the operator
  guide's table lost its mention of a second tool, which the main branch no longer
  supports, and the row for the model picks file went, with its name in the guide's
  guard case, since the main branch now deletes that file from projects. These are
  mechanical and declared here; the pull request's check runs on them.
- **Three of the new agreement cases passed before the hook changed**, as the handover
  says: the old expression happened to agree for those paths. The cases that hold the
  new behaviour failed first, and the re-break above shows the guard goes red.
- The probe noted that the hook and the command read the list from the working tree, so
  a list edited and committed in one step answers for itself. The list is answered `no`,
  so the hook names it in that commit; nothing more is owed.

### Outstanding disposition

- *The fresh-agent check* — run, above.
- *The stale pointer in the background page* — fixed on the branch, above.
- *The review record, the move to shipped and the merge* — done by this session, here
  and in the shipping commit.
- The probe's other remarks are about a project with no host (how a branch lands
  there, the worktree command's `origin/main`) and an unfilled `AGENTS.md`: none comes
  from this change, and a project with no host is not one Tropis is set up for today.
  Dropped.

### Learnings routed

None to a rule. Two notes for the next plan of this kind are in the project's delivery
notes: a plan whose tests gain `covers` tags lists the board, and a plan replacing a
framework document's bullet greps the background page for its opening words.

### Merged because

All six acceptance criteria hold on the branch: the operator guide lists the files a
project owns; the hook has no list of its own and asks the pipeline; an update carries
the old list and says what it carried, could not read, and what is newly let through;
one function answers for the hook and the pipeline; `to-main:` lines tell a checked file
apart; and the guard holds the hook and the pipeline to one answer for a prose-only and
a code-carrying change.

### Tests changed

- `guards/pipeline.test.js` — **adapts**. Its diff was read on its own: it only adds
  cases and imports; no line is removed and no expectation moves.
- `guards/take-version.test.js` — **adapts**. Its diff was read on its own: one import
  line widened to bring in the two new functions, and new cases; no expectation moves.
- `guards/rule-delivery.test.js` — **changes**. Stopped holding: on an ungated main with
  no list, a docs file, the release notes and the README alone are silent; allowed by
  criterion 2. The executor's replay named the failing cases as exactly those three.
  This session's replay printed:
  `` replay `guards/rule-delivery.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``
- `guards/set-up-project.test.js` — **changes**. Stopped holding: the commit hook is
  among the shipped files with a project-owned block; allowed by criterion 2.
  The executor's replay named that list's case as the one failing. This session's
  replay printed:
  `` replay `guards/set-up-project.test.js`: fails — its main-branch version fails on this branch's code (exit 1) ``
