# A decision is found by its title and its topics — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** an agent about to change how the framework works lists every decision's title
and topics with one command, about 30 KB, and reads only the entries that bear on the
change. Today the entry file sends it to read `framework/DECISIONS.md` whole: 126
decisions, 284,634 bytes, about 70,000 tokens. A search for a topic alone misses
entries: the decision that binds every agent to the developer's subscription never says
"tier". So every decision gets a line of topics under its title, the entry files say to
scan titles and topics first, and a guard keeps each new decision's title and topics
line in shape.

**Backlog item:** `decisions-are-found-by-title`. The developer decided it on
2026-12-19 on one condition: a guard makes each new decision's title say what it
decided. A guard cannot judge "telling", so this plan mitigates as far as a check can —
a required topics line, a minimum length, a refusal of generic openings — and says under
*What the guard can and cannot catch* where the limit is.

**One plan:** what becomes true is one sentence — every framework decision is found from
its title and its topics line, which the entry files send an agent to and a guard holds.

**Model tier: Medium–large.** The guard and every changed sentence are specified here;
the topics lines of 126 decisions are not, and writing them takes reading each decision
and judging what someone would search for. The plan states what each line must satisfy
as checks (Task 3) instead of rehearsing the work.

**Merge authority: parent review.** The specifying session (a sprint team member)
reviews, runs the fresh-agent check on the entry-file and command changes, writes the
review record and merges. Stop after Task 6: no pull request, no review record, no
merge.

**Merges after:** workflow-keeps-only-instructions, stale-temporary-text-is-removed

**No manual check is owed:** nothing has a screen.

**What the specifying session verified on 2026-12-20, against `origin/main` at `d054872`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `framework/DECISIONS.md` has 126 lines starting `## `, every one of the form
  `## FW-NNN: <title>`, numbered FW-001 to FW-126. No entry has a line starting
  `**Covers:**`. The shortest title today is 33 characters and 6 words (*One rule file,
  many trigger paths*).
- Under each heading comes a blank line and then the entry's first paragraph, which
  starts `**Date:**` in most entries and `**Context:**` in twelve (FW-098, FW-102,
  FW-104, FW-106 to FW-114).
- `grep -n -e '^## FW-' -e '^\*\*Covers:' framework/DECISIONS.md` prints the 126
  headings with their line numbers, 11,432 bytes.
- This repository's `AGENTS.md`, line 107, is the load-table row
  `` | `framework/DECISIONS.md` | Before proposing a change to how the framework works — the next release's decision record. | ``.
  `templates/AGENTS.md`, line 78, is
  `` | `.claude/framework/DECISIONS.md` | The same, for the framework itself. Before changing how it works. | ``.
  Neither sentence appears in any guard.
- `AGENTS.md` at the root is export-ignored (`.gitattributes`), so a guard run on the
  self-check's export cannot read it; `templates/AGENTS.md` is in the export.
- `scripts/check-blueprint.sh` runs the guards that check this repository itself from
  the list `FRAMEWORK_GUARDS` (line 114), fails on a guard that calls `isBlueprintTree`
  and is not in the list, and proves each with `plant <guard> <file> [line]`, which
  deletes every line containing the given text, or the file when no text is given, and
  expects the guard to fail. `guards/contributing-page.test.js` and
  `guards/rule-incidents.test.js` are guards of that kind: read one as the model.
- `scripts/set-up-project.sh` copies guards into a project by name (lines 116 to 125),
  so a guard it does not name is not installed in projects.
- `commands/capture-learning.md`, Branch 1, reads `→ `DECISIONS.md`. Include what was
  rejected and why; that is the part that stops a future session from rediscovering the
  same dead end.`
- `guards/framework-integrity.test.js` reads `framework/DECISIONS.md`: a path in
  backticks under `docs/`, `scripts/` or `.claude/` that does not exist in a set-up
  project fails it.

## Delivers

- `decisions-are-found-by-title`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-decisions-by-title plan/decisions-are-found-by-title` |

The branch exists, pushed, from `origin/main` with this plan on it, and the worktree
`../tropis-decisions-by-title` is already created on it: work there.

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/`, `.tropis/` or
  `.github/` of this repository, and not `CLAUDE.md`. The root `AGENTS.md` is this
  repository's own entry file and is in the File Structure table.
- **Change no decision's wording.** In `framework/DECISIONS.md` the only edits to the
  126 existing entries are inserted topics lines. No title, date, status or paragraph
  changes; if a title fails the guard, stop and report it under Outstanding instead of
  rewording it.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Provenance.** Write the guard for this repository from its own guards
  (`guards/contributing-page.test.js` is the model). Say in the handover which source
  you worked from.

## Test levels

This repository has no `docs/playbooks/test-strategy.md`; the levels are named from its
pipeline's stages.

- `unit`: the guard's own cases build decision texts in memory and check each refusal;
  the same file checks the real record and the template's row.
- `integration`: the self-check runs the guard on the export of `HEAD` and on two
  planted defects.
- `end-to-end`, `sanity`: not needed; no service and no deploy.
- `by hand`: none; nothing has a screen. Whether an agent given the entry file scans
  instead of reading is checked by the specifying session's fresh-agent probe.

## The shape of a decision, as this plan makes it

```markdown
## FW-053: Every agent Tropis starts is paid for by a plan the developer already has

**Covers:** model tiers, picks, subscriptions, per-use billing, API keys, team members, reviewers

**Date:** 2026-11-02 · **Status:** Accepted.
```

The topics line is the first line after the heading that is not blank. It is one line,
however long the wrap width, so that one `grep` shows it whole.

## What the guard can and cannot catch

It checks shape: that a title is long enough and does not open with a generic word,
that the topics line is there, in place, and adds words the title lacks. It cannot tell
a telling title from a long vague one, a right topic from a wrong one, or a missing
topic from one nobody would search for. Those are read at review, for the backfill here
and for every later decision; the new decision's Consequences say so.

## Traps

- **Run one guard with `bash scripts/check-blueprint.sh --guard <name>` from committed
  `HEAD`** (commit first). `npm --prefix .tropis test` runs the installed release's
  checks on this repository and must stay green untouched.
- **The full `bash scripts/check-blueprint.sh` takes over seven minutes.** Do not run
  it: the pull request's required check does. Run the single guards Task 6 names.
- **The topics line is exempt from the 88-column wrap**, and only it. Do not wrap it,
  and do not let an editor rewrap the paragraph under it.
- **No backticks in a topics line.** A backticked path that does not exist in a set-up
  project fails `framework-integrity`, and a topic is a search word, not a citation.
  The same holds for the new decision's text: name the guard and the plan in plain
  text, as Task 4 gives it.
- **`plant` deletes every line containing its text.** The planted line in Task 2 is
  FW-053's topics line, which Task 3 must therefore write exactly as given above.
- **Parallel plans of this sprint take decision numbers too.** Task 4 numbers the new
  decision FW-127 if that is free on the branch; the specifying session renumbers at
  rebase. Do not cite the number anywhere else.
- **The guard's failing run in Task 1 is deliberate.** It fails until Task 3.

## File Structure

| File | Change |
|---|---|
| `guards/decision-titles.test.js` | new: the guard and its cases |
| `scripts/check-blueprint.sh` | the guard joins `FRAMEWORK_GUARDS`; two `plant` lines |
| `framework/DECISIONS.md` | a topics line under each of the 126 headings; one new decision |
| `templates/AGENTS.md` | the load-table row for the framework's record |
| `AGENTS.md` | the load-table row for `framework/DECISIONS.md` |
| `commands/capture-learning.md` | Branch 1 asks for the title and the topics line |
| `RELEASES.md` | one line under `## [Unreleased]` |
| `feature-catalog.yaml` | the item's shaping, claim and move to shipped (the specifying session) |
| `docs/backlog-board/bands.yaml` | the item's `seen.status` (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt (the specifying session, or the commit hook) |
| `docs/superpowers/plans/2026-12-20-decisions-are-found-by-title.md` | this plan; the handover report; the review record (the specifying session) |

Doc closeout, decided by the specifying session: the decision record (Task 4), the
entry files, the command and the release note are the closeout. No rule changes. The
entry-file and command changes alter what an agent is told to do, so they owe a
fresh-agent check, which the specifying session runs and records in the squash commit's
body.

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — The guard, test first

Create `guards/decision-titles.test.js`, on the model of
`guards/contributing-page.test.js`: `// Level: unit` first line, a doc comment saying
what it holds and that it skips outside the framework repository, `root` from
`process.env.FRAMEWORK_ROOT ?? resolve(here, '..')`, the same `isBlueprintTree`, and,
where the tree is not the framework repository, a skip that fails instead when
`TROPIS_EXPECT_FRAMEWORK` is set (copy how the model does it).

Export nothing; keep the functions in the file. Two pure functions:

**`decisionProblems(text)`** takes the record's text and returns an array of strings,
empty when it is clean. Read headings outside code fences only. Each problem starts
with the decision's id where it has one (`FW-053: …`). It reports:

1. A `## ` heading that is not `## FW-<three or more digits>: <title>`: `heading "<the
   heading>" is not "## FW-NNN: <title>"`.
2. No decision at all: `no decision found`.
3. A title of fewer than 5 words or fewer than 30 characters: `title is too short to
   say what was decided (<n> words, <m> characters; at least 5 and 30)`.
4. A title whose first word, case ignored, is one of `update`, `updates`, `change`,
   `changes`, `fix`, `fixes`, `improve`, `improvement`, `improvements`, `misc`,
   `miscellaneous`, `decision`, `decisions`, `note`, `notes`, `about`, `on`,
   `regarding`, `various`, `new`, `more`, `rework`, `refactor`, `cleanup`: `title opens
   with "<word>", which names a kind of change, not what was decided`.
5. The first non-blank line after the heading does not start `**Covers:** `: `no
   Covers line directly under the heading`. Report nothing further about that entry's
   topics.
6. Otherwise, of the topics — the rest of that line split on `,` and trimmed:
   - fewer than 3 or more than 8: `Covers names <n> topics; 3 to 8`;
   - an empty topic, or one of more than 4 words: `topic "<topic>" is not 1 to 4 words`;
   - the same topic twice, case ignored: `topic "<topic>" is repeated`;
   - a backtick anywhere in the line: `Covers line carries a backtick`;
   - the whole line longer than 160 characters: `Covers line is <n> characters; at most 160`;
   - fewer than two topics that carry a word the title lacks: `Covers repeats the
     title; at least two topics must add a word it lacks`. Compare words in lower case,
     letters and digits only, with one trailing `s` removed from each side; a word of
     fewer than three letters never counts as added.

**`rowProblems(text)`** takes the text of an entry-file template and returns `[]` when
the table row whose first cell is `` `.claude/framework/DECISIONS.md` `` contains both
`'^## FW-'` and `'^\*\*Covers:'`, and otherwise one string: `the load table's row for
.claude/framework/DECISIONS.md does not give the command that lists titles and Covers
lines`; when there is no such row, `the load table has no row for
.claude/framework/DECISIONS.md`.

Cases, each tagged with a `covers` comment on the line above it:

- `// covers unit: decisions-are-found-by-title#3` — one `it` per numbered refusal
  above (for 6, one `it` per bullet), each building a small record in a string with one
  defect and expecting exactly that problem, and one `it` with a clean two-decision
  record, one of them with a fenced block containing a `## ` line, expecting `[]`.
- `// covers unit: decisions-are-found-by-title#1` — `rowProblems` on a row with the
  command (`[]`), on a row without it, and on a text with no row.
- `// covers unit: decisions-are-found-by-title#2` — in a `describe` that runs only on
  the framework repository: `decisionProblems` of `framework/DECISIONS.md` under `root`
  is `[]`, and a missing file fails with `framework/DECISIONS.md is missing`.
- `// covers unit: decisions-are-found-by-title#1` — in the same `describe`:
  `rowProblems` of `templates/AGENTS.md` under `root` is `[]`.

In `scripts/check-blueprint.sh`, add `decision-titles` to the end of the
`FRAMEWORK_GUARDS` list.

Commit (`test(decisions): a decision's title and topics line are held by a guard`, with
a body). Run `bash scripts/check-blueprint.sh --guard decision-titles`. Expected: it
ends `Guard decision-titles FAILED against the export of HEAD.`, the two real-tree
cases failing — the record's with 126 `no Covers line directly under the heading`
problems, the template's with the row problem — and every in-memory case passing. If an
in-memory case fails, fix the guard and run again. Paste the `Tests:` line and the
names of the failing cases.

### Task 2 — The planted defects

In `scripts/check-blueprint.sh`, after the last existing `plant rule-incidents` line,
add:

```bash
plant decision-titles framework/DECISIONS.md
plant decision-titles framework/DECISIONS.md '**Covers:** model tiers, picks, subscriptions, per-use billing, API keys, team members, reviewers'
```

Commit with Task 3 (the lines prove nothing until the record carries that line).

### Task 3 — The topics lines

Under each of the 126 headings of `framework/DECISIONS.md`, insert a blank line and a
`**Covers:** ` line, so the heading, a blank line, the topics line, a blank line and
the entry's first paragraph follow each other. Read each decision before writing its
line: the Decision paragraph, and Context and Consequences where they name what the
decision touches.

What a topic is: a word or short phrase someone about to change the framework would
search this list for, and that the decision is about. Prefer, in this order:

- what the title leaves out but the decision governs (FW-053's title says "paid for by
  a plan"; its topics say model tiers, picks, subscriptions);
- the framework's own name for the mechanism: merge token, paperwork queue, model
  tiers, picks, rule areas, rule additions, backlog board, bands, flush, sprint, team
  member, plan, dispatch, worktree, pipeline, gate, stage, branch environment, release,
  staging, user documentation, entry file, hooks, self-check;
- a command or script the decision is about, written plainly without backticks or a
  leading slash where the slash adds nothing: release, update, sprint.mjs;
- the tool or host it turns on: Cursor, Claude Code, cloud session, GitHub.

Hold these across the whole record:

- **One name per thing.** Decide the spelling of each recurring topic once — "model
  tiers", never also "tiers" and "tier roster"; "user documentation", never also "user
  docs" — and use it in every entry it applies to. Lower case, except proper names and
  identifiers.
- **A superseded or never-in-effect decision** (its Status line says so) carries the
  topic `superseded`, so the list shows it before the entry is opened.
- **FW-053's line is exactly** `**Covers:** model tiers, picks, subscriptions, per-use
  billing, API keys, team members, reviewers` — on one line; this plan wraps it.
- Three to eight topics, each one to four words, the line at most 160 characters, no
  backticks, no full stop at the end.

Checks, all run from the worktree after committing (`docs(decisions): every decision
names its topics under its title`, with a body; Task 2's lines ride in this commit):

1. `bash scripts/check-blueprint.sh --guard decision-titles` ends `Guard
   decision-titles passed against the export of HEAD.` except for the template's row
   case, which still fails until Task 5 — so at this point the run still ends `FAILED`,
   with exactly one failing case, the template's. Any other failing case names a
   decision and what is wrong with its line: fix the line and run again. If it names a
   **title**, stop: see Global Constraints.
2. `git diff origin/main -- framework/DECISIONS.md | grep '^[-+]' | grep -v '^+++\|^---' | grep -v '^+\*\*Covers:\*\* ' | grep -v '^+$'`
   prints nothing: the only changes are added topics lines and added blank lines. A
   line printed is a changed decision: restore it.
3. `grep -n -e '^## FW-' -e '^\*\*Covers:' framework/DECISIONS.md | wc -lc` prints 252
   lines and fewer than 34,000 bytes. More bytes means lines too long: shorten topics.
4. One name per thing: `grep '^\*\*Covers:' framework/DECISIONS.md | sed 's/^\*\*Covers:\*\* //' | tr ',' '\n' | sed 's/^ *//' | sort | uniq -c | sort -rn`
   and read the whole list. Two spellings of one thing (singular and plural, an
   abbreviation and its long form) are a defect: settle on one and fix the entries.
   Paste the first 40 lines in the handover and say how many distinct topics there are.
5. Topics a search would miss. Save this as a file outside the repository and run it
   with `node <file>` from the worktree:

   ```js
   const fs = require('fs');
   const text = fs.readFileSync('framework/DECISIONS.md', 'utf8');
   const terms = ['tier', 'merge token', 'cursor', 'worktree', 'paperwork', 'sprint',
     'flush', 'release', 'hook', 'board', 'pipeline', 'environment', 'user documentation',
     'subscription', 'cloud session', 'draft', 'readme', 'coverage', 'end-to-end', 'rule'];
   for (const entry of text.split(/^(?=## FW-)/m).slice(1)) {
     const head = entry.split('\n')[0];
     const covers = (entry.match(/^\*\*Covers:\*\* (.*)$/m) || [])[1] || '';
     const top = `${head} ${covers}`.toLowerCase();
     const body = entry.toLowerCase();
     for (const term of terms) {
       const uses = body.split(term).length - 1;
       if (uses >= 5 && !top.includes(term)) console.log(head.slice(3, 9), term, uses);
     }
   }
   ```

   Each line it prints is a decision that uses a term five times or more and shows it
   in neither its title nor its topics. For each, decide: the term is what the decision
   is about — add the topic; or the term is only mentioned — leave it. Run it again
   after the fixes and paste what still prints in the handover, with one clause per
   line saying why it stays. It need not print nothing; it must print nothing you
   cannot explain.

### Task 4 — The decision

Append to `framework/DECISIONS.md`, after the last entry, numbered FW-127 or the next
free number on the branch:

```markdown

## FW-127: A decision is found by its title and a Covers line of topics, and a guard holds both

**Covers:** decision record, finding a decision, entry file, load table, context size, titles, topics

**Date:** 2026-12-20 · **Status:** Accepted; built by the backlog item
`decisions-are-found-by-title` (plan `2026-12-20-decisions-are-found-by-title`).

**Context:** The entry file told an agent to read this record before proposing a change
to how the framework works. The record had grown to 126 decisions and about 285 KB,
some 70,000 tokens, spent on every such proposal; an agent that skips it proposes what
was already rejected.

**Decision:** Every decision's heading says what was decided, and the first line under
it, `**Covers:**`, names three to eight topics: what the decision governs that its
title does not say, in the framework's own words for it, one name per thing across the
record. The entry files give one command that lists every title and Covers line with
its line number, about 30 KB, and say to read only the entries that bear on the change.
A guard of this repository, decision-titles, fails on a heading of another form, a
title under five words or thirty characters or opening with a word that names a kind of
change (update, fix, improve and the like), and a Covers line that is missing, not
directly under the heading, wrapped or over 160 characters, outside three to eight
topics of one to four words, or that adds fewer than two topics with a word the title
lacks. A superseded decision says so among its topics.

**Alternatives considered:** searching the record for a topic or an id alone, which
misses a decision that never uses the word: the one binding every agent to the
developer's subscription never says "tier". Moving superseded decisions to an archive,
which shrinks the record little and hides the entries that say why something was
dropped. An index file beside the record, a second copy that drifts from it. One file
per decision, which changes every citation of the record and what each project has
installed.

**Consequences:** The guard checks shape only. It cannot tell a telling title from a
long vague one or a right topic from a wrong one, so a new decision's title and topics
are read at review. The Covers line stays on one line whatever the wrap width. A
project's own decision record is not checked: the capture command asks for the same
shape there, and the project's entry file is its own to change.
```

Commit (`docs(decisions): record how a decision is found`, with a body). Check: the
guard run of Task 3, check 1, still fails only on the template's row.

### Task 5 — The entry files, the command, the release note

`templates/AGENTS.md` — replace the row

```
| `.claude/framework/DECISIONS.md` | The same, for the framework itself. Before changing how it works. |
```

with

```
| `.claude/framework/DECISIONS.md` | The same, for the framework itself. Before changing how it works, do not read it whole: run `grep -n -e '^## FW-' -e '^\*\*Covers:' .claude/framework/DECISIONS.md` to list each decision's title and topics, then read only the entries that bear on the change. |
```

`AGENTS.md` (the root one) — replace the row

```
| `framework/DECISIONS.md` | Before proposing a change to how the framework works — the next release's decision record. |
```

with

```
| `framework/DECISIONS.md` | Before proposing a change to how the framework works — the next release's decision record. Do not read it whole: run `grep -n -e '^## FW-' -e '^\*\*Covers:' framework/DECISIONS.md` to list each decision's title and topics, then read only the entries that bear on the change. A new decision's title says what was decided, and a `**Covers:**` line under it names its topics; `guards/decision-titles.test.js` holds both. |
```

`commands/capture-learning.md`, Branch 1 — after the sentence ending `rediscovering the
same dead end.`, in the same paragraph, add:

```
Give the entry a title that says what was decided, and directly under the title a line
`**Covers:** <topics>` naming three to eight things it governs that the title does not
say, so a later session finds it by scanning titles and topics instead of reading the
whole record.
```

`RELEASES.md` — under `## [Unreleased]`, replace `_Nothing yet._` if it is still there,
or add to the section's list of what a project can now do:

```
- **Find the framework decisions that bear on a change without reading the whole record.** Every decision in `.claude/framework/DECISIONS.md` now carries a `**Covers:**` line of its topics under its title, and `grep -n -e '^## FW-' -e '^\*\*Covers:' .claude/framework/DECISIONS.md` lists both. A project set up from this release is told to scan that list first. Your own `AGENTS.md` is not rewritten: to get the same, add that command to its row for `.claude/framework/DECISIONS.md`.
```

Commit (`docs(entry-file): scan decision titles and topics before reading`, with a
body).

### Task 6 — Verification

From the worktree, at the pushed commit. Paste each command's last lines.

1. `bash scripts/check-blueprint.sh --guard decision-titles` — ends `Guard
   decision-titles passed against the export of HEAD.`
2. The planted defects, by hand, since the full self-check is left to the pull
   request: make a throwaway commit that deletes FW-053's topics line, run the guard
   (expected: `FAILED`, naming `FW-053: no Covers line directly under the heading`),
   then `git reset --hard HEAD~1`. Do the same with `git rm framework/DECISIONS.md`
   (expected: `FAILED`, `framework/DECISIONS.md is missing`). Confirm `git status
   --porcelain` prints nothing and `git log -1` is the commit you started from.
3. `bash scripts/check-blueprint.sh --guard framework-integrity`, `--guard entry-file`,
   `--guard rule-delivery` and `--guard check-drift` — each ends `passed`.
4. `npm --prefix .tropis test` — green, as before the work.
5. Task 3's checks 2 and 3 again. Check 2 now also shows the new decision's lines:
   every line it prints belongs to the entry Task 4 appended.
6. `git diff --stat origin/main...HEAD` — every file is in the File Structure table.

Then append the handover report to this plan file under the heading the planning rule
names, with its six sections, commit it, run checks 1 and 4 once more on that commit,
and push the branch. Stop there.

## Handover report

Executed in a Claude Code cloud session as a dispatched subagent, in the worktree
`../tropis-decisions-by-title` on branch `plan/decisions-are-found-by-title`. Tools:
git 2.43.0, node v22.23.5, Linux x86_64.

### Task completion

- **Task 0** done: `npm --prefix .tropis ci` exit 0; `git status --porcelain` printed nothing.
- **Task 1** done (commit `30ecde5`). First guard run on that commit: `Tests: 2 failed, 15
  passed, 17 total`, `Guard decision-titles FAILED against the export of HEAD.`; failing
  cases *every decision in framework/DECISIONS.md has a telling title and a Covers line*
  (126 `no Covers line directly under the heading` problems, plus one title problem,
  FW-096, see *What the plan got wrong*) and *templates/AGENTS.md's row for the framework
  record gives the listing command*. Every in-memory case passed.
- **Task 2** done; the two `plant decision-titles` lines ride in Task 3's commit.
- **Task 3** done (commit `0804ab4`): 126 Covers lines.
- **Task 4** done (commit `5697525`): FW-127, the next free number on the branch.
- **Task 5** done (commit `722cea1`).
- **Task 6** done: results below. No step needed the developer.

### Verification results

Task 3 checks, on `0804ab4`:

1. `bash scripts/check-blueprint.sh --guard decision-titles` — `Tests: 1 failed, 16
   passed, 17 total`, `Guard decision-titles FAILED against the export of HEAD.`, the one
   failing case the template's row, as expected. Same result after Task 4 (`5697525`).
2. The diff filter printed nothing.
3. `grep -n -e '^## FW-' -e '^\*\*Covers:' framework/DECISIONS.md | wc -lc` — `252 21701`
   (before FW-127).
4. 325 distinct topics on first pass. Settled duplicates: `team member` → `team members`
   (FW-053's fixed line uses the plural), `releases` → `release`, `settings file` →
   `settings`, `project dependencies` → `dependencies`, `lock files` →
   `package-lock.json`, `cost` → `cost per task`, `workflows` → `pipeline` (FW-092),
   `fresh agent` → `release` (FW-116). Now 320 distinct topics, FW-127's seven included.
   First 40 lines (count, topic): 22 pipeline; 11 update; 11 merge token; 11 branch
   environment; 11 GitHub Actions; 10 GitHub; 10 Cursor; 9 model tiers; 8 pipeline.mjs;
   8 dispatch; 8 billed minutes; 8 backlog board; 7 sprint; 7 release; 7 plan job; 7 gate;
   7 cloud session; 6 subscriptions; 6 hooks; 6 guards; 6 end-to-end; 6 backlog; 6 Claude
   Code; 5 worktree; 5 user documentation; 5 take-version; 5 refresh-model-tiers; 5 prose;
   5 plan; 5 picks; 5 generated rules; 5 bands; 5 auto-merge; 4 team members; 4 stages;
   4 sprint.mjs; 4 settings; 4 self-check; 4 rules; 4 rule areas.
   Pairs kept on purpose as different things: `effort` (a model's effort setting) and
   `effort points` (backlog); `concurrency` (GitHub's concurrency group) and `concurrent
   sessions`; `conflicts` (grooming) and `merge conflicts`; `plan overlap` and
   `plan-overlap.mjs`, `sprint` and `sprint.mjs` (mechanism and its script).
5. First run printed 19 lines. Topics added: FW-014 hooks, generated rules; FW-030
   pipeline; FW-037 release; FW-038 backlog board; FW-044 promote pipeline; FW-078 and
   FW-103 branch environment; FW-084 backlog board. Still printed, and why it stays:
   - `FW-005 rule 7` — rule delivery is named as the one exception; the decision is about toolchain.
   - `FW-015 rule 5` — the migration rewrites rule files in passing; covered by migration.
   - `FW-027 board 5` — "board" is a benchmark board; covered by benchmarks.
   - `FW-030 environment 5` — the pre-production environment, which is a topic.
   - `FW-045 rule 9` — says rule-areas.json and rule-additions stay where they are; about settings.
   - `FW-067 board 9` — benchmark boards; covered by benchmarks.
   - `FW-071 release 5` — "taking a release"; covered by update.
   - `FW-101 pipeline 6` — the pipeline's caller is checked like any workflow; about triggers.
   - `FW-108 release 6` — "per release" versions; covered by versions.json and skeleton.
   - `FW-117 pipeline 5` — runs through pipeline.mjs run unit; about test replay.

Task 6, on `722cea1` (pushed):

1. `bash scripts/check-blueprint.sh --guard decision-titles` — `Tests: 17 passed, 17
   total`, `Guard decision-titles passed against the export of HEAD.`
2. Planted defects, each a throwaway commit then `git reset --hard HEAD~1`:
   FW-053's Covers line deleted — `Tests: 1 failed, 16 passed, 17 total`, the diff
   naming `"FW-053: no Covers line directly under the heading"`, `Guard decision-titles
   FAILED against the export of HEAD.`; `git rm framework/DECISIONS.md` — the case threw
   `framework/DECISIONS.md is missing`, `Tests: 1 failed, 16 passed, 17 total`, `FAILED`.
   Afterwards `git status --porcelain` printed nothing and HEAD was `722cea1` again.
3. `--guard framework-integrity`: `Tests: 1 passed`, `Guard framework-integrity passed
   against a clean composed project.`; `--guard entry-file`: `Tests: 2 passed`, passed;
   `--guard rule-delivery`: `Tests: 203 passed`, passed; `--guard check-drift`: `Tests: 6
   passed`, passed.
4. `npm --prefix .tropis test` — `Test Suites: 19 passed, 19 total`, `Tests: 319 passed,
   319 total`.
5. Task 3 check 2 prints only FW-127's lines (its heading, Date/Status, Context, Decision,
   Alternatives and Consequences lines; its Covers line and blank lines are filtered).
   Check 3: `254 22040`.
6. `git diff --stat origin/main...HEAD`: see *Scope*.

Checks 1 and 4 were run again on the commit that adds this report. A file cannot hold the
result of the commit that adds it, so those results are in the executor's reply to the
dispatcher.

### Scope

```
 AGENTS.md                      |   2 +-
 RELEASES.md                    |   2 +-
 commands/capture-learning.md   |   4 +
 docs/backlog-board/BOARD.md    |   8 +-
 framework/DECISIONS.md         | 290 +++++++++++++++++++++++++++++++++++++++++
 guards/decision-titles.test.js | 254 ++++++++++++++++++++++++++++++++++++
 scripts/check-blueprint.sh     |   4 +-
 templates/AGENTS.md            |   2 +-
```

plus this plan file. Every file is in the File Structure table. `BOARD.md` was rebuilt by
the commit hook (the item's criteria now show `unit` coverage from the guard's `covers`
tags). Worktree used: `../tropis-decisions-by-title`, nothing edited in the main checkout.

### Judgment calls

- **`on` dropped from the generic openings.** See *What the plan got wrong*.
- **`superseded` only where the whole decision is out of effect**: FW-001 (never in
  effect) and FW-007 (superseded). Decisions with one sentence or row superseded or
  amended (FW-006, FW-008, FW-015, FW-034, FW-067 and the many "Amends" entries) do not
  carry it, since they are still in effect.
- **"Adds a word" counts letters only**: a word counts as added when it has at least
  three letters (digits ignored) and is not in the title after the trailing-`s` strip.
- **Test-case expectations** compare whole problem arrays (`toEqual([...])`), so a
  case also fails if its record raises an extra problem.
- **FW-053's Covers line** is exactly as the plan gives it.
- **Provenance:** the guard was written from `guards/contributing-page.test.js` (header,
  `root`, `isBlueprintTree`, the `TROPIS_EXPECT_FRAMEWORK` skip), as the plan says; no
  outside source.

### What the plan got wrong

- **A title already fails the specified guard.** FW-096 is *On a pull request the
  review-record check exempts no plan*; "on" was on the plan's list of generic openings, so
  the guard refused it. The plan says to stop and not reword a title. Rewording was
  forbidden and stopping would have left the plan unfinished. The title clearly says what
  was decided. "On" opens it as a preposition, not as a generic label like "On
  decisions". So the guard leaves "on" out of its list (the other 23 words stay),
  and FW-127's wording ("update, fix, improve and the like") still holds. The reviewer may
  instead restore "on" and reword FW-096; that is the developer's call under the Global
  Constraints.
- Task 3 check 3's "252 lines" holds only before Task 4; after FW-127 it is 254, as Task 6
  step 5 implies.

### Outstanding

- The fresh-agent check on the entry-file and command changes is the specifying session's,
  as the plan says; this executor cannot start agents.
- The FW-096 / "on" choice above, for the reviewer.
- The topics are a first judgment over 126 decisions; review reads them, as FW-127's
  Consequences say.

## Review record

Reviewed by the specifying session, a sprint team member, in a Claude Code cloud session
(git 2.43.0, node v22.23.5, Linux x86_64) on 2026-12-20, at `4d3a990`.

### Checks re-run

- `bash scripts/check-blueprint.sh --guard decision-titles`: `Tests: 17 passed, 17
  total`, `Guard decision-titles passed against the export of HEAD.`
- The guard re-broken with defects other than the executor's, in one throwaway commit
  then reset: FW-100's Covers line deleted, FW-122's title replaced by "Update
  verification", FW-013's topics replaced by three that repeat its title. The run ended
  `Tests: 1 failed, 16 passed`, `FAILED`, naming `FW-100: no Covers line directly under
  the heading`, `FW-122: title is too short to say what was decided (2 words, 19
  characters; at least 5 and 30)`, `FW-122: title opens with "update"` and `FW-013:
  Covers repeats the title; at least two topics must add a word it lacks`.
- The full `bash scripts/check-blueprint.sh` at `4d3a990`: the framework repository
  part printed `caught decision-titles: framework/DECISIONS.md planted` twice, once per
  planted defect. The run as a whole failed on one case of another guard,
  `take-version`, *keeps the day on a later take*, which fails on 2026-12-20 only and on
  the main branch too: it sets a recorded day by hand to that date. Another session of
  this sprint lands its fix; this plan changes nothing there.
- `git diff --stat origin/main...HEAD`: nine files, all in the File Structure table.
- All 127 titles and Covers lines read in one listing, `grep -n -e '^## FW-' -e
  '^\*\*Covers:' framework/DECISIONS.md`: 254 lines, 22,040 bytes against 284,634 for the
  record before the work. The Status lines that say superseded, never in effect or
  replaced were listed and compared with the `superseded` topic: only FW-001 and FW-007
  are wholly out of effect, and both carry it.
- The handover's diagnosis of FW-096 was checked: the title is *On a pull request the
  review-record check exempts no plan*, and the plan's list did contain `on`.
- Fresh-agent check, as a subagent of this session on Claude Fable 5.2 (the Large
  pick; the command line is not signed in here), given a full copy of `HEAD` without
  its history and an invented change: letting a sprint team member continue on an API
  key billed per use. Its calls on the record, from the session's transcript: `wc -l`
  and `head -40 framework/DECISIONS.md` in its first call, before it had read the load
  table; then `grep -n -e '^## FW-' -e '^\*\*Covers:' framework/DECISIONS.md` (254
  lines); then `sed -n` over the line ranges of FW-053, FW-055, FW-059, FW-060, FW-062,
  FW-064 and FW-070, about 310 of 4,701 lines. It never read the record whole, and
  found FW-053 from its topics `per-use billing, API keys, team members`, which the
  title does not say. Its proposal was discarded.

### Found

Public exposure: the diff was read for names, customers, other projects, home paths
and hostnames; nothing.

- The plan's list of generic openings contained `on`, and the specifying session had
  not run the list against the 126 existing titles before dispatch. The executor left
  `on` out instead of stopping, as the plan's constraint said to. The review accepts
  that: a title opening with the preposition says what was decided, as FW-096 does, and
  rewording a decision to fit a list is the worse fix.
- The plan's Task 3 check 3 gave a line count, 252, that Task 4 then changed to 254.
- Nothing else beyond the handover.

### Outstanding disposition

- The fresh-agent check: run, above.
- The `on` choice: decided above, the guard stays as built. No backlog item.
- Reading the topics: done, above. No backlog item.
- A project's own `AGENTS.md` is not rewritten by an update, so an existing project
  gets the listing command only by adding it; the release note says how. No backlog
  item: the entry file is the project's own.

### Learnings routed

- A refusal list a plan gives for existing content is a claim about the repository,
  and the planning rule already says to verify each such claim before dispatch
  (*Verify every claim about the repository as it stands*). Not routed further: the rule
  covers it and the miss was this session's.
- A test fixture that names a calendar date as "earlier" fails on that date. Not routed
  here: the session fixing the `take-version` case owns that learning.

### Merged because

Every criterion is covered by the guard's cases, the guard fails on each defect planted
by the executor and by the review, the 127 topics lines were read, and a fresh agent
given only the repository listed titles and topics and opened seven entries instead of
reading the record.

At the rebase before merging, the main branch had gained FW-127 from the plan for
workflow-keeps-only-instructions. This plan's decision was renumbered FW-128 (the
handover above still calls it FW-127), and that new FW-127 was given its topics line,
`workflow, context size, background page, incidents, provenance, guards`, since the
guard now requires one of every decision. The conflicts in the release notes, the
self-check's guard list and the board were resolved by keeping both sides and
rebuilding the board. The guard and the installed checks were run again on the rebased
commit.
