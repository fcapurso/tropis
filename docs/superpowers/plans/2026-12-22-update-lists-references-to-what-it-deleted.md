# Taking a release lists every project file that still names what it removed — Implementation Plan

> Read the whole plan first, including *Traps*. Nothing in it stops for the developer.

**Goal:** a project that takes a release is told each line of its own documents that still
names a file, a command or a script option the release removed, and `/update` corrects
those lines, with the developer's yes, in the update's own commit.

**Backlog item:** `update-lists-references-to-what-it-deleted`.

**Built by its author, reviewed fresh.** It is one new module, a call to it, and one item
in a command, and fits the session that planned it.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

**Merges after:** every-released-version-s-data-still-reads

## Why

`scripts/take-version.mjs` deletes what a release stopped shipping and reports it under
*Deleted, no longer shipped*. Nothing reads the project's own documents, so they go on
naming what is gone while every check passes. One adopter's take of the release that
dropped a second agent tool left its entry file naming the removed rules folder, its
operator guide two removed commands, and its README a deleted board file.

## What is there now

Checked at `435d7a9`.

- `apply()` collects deletions in `deleted`: the plain path for a shipped file, and a path
  followed by ` — <why>` for the three the take deletes by name (the Markdown board, the
  model picks, the generated `.cursor/rules/` files). It also deletes a dropped rule's
  text and additions, and moves three files (`.claude/project.json`,
  `.claude/worktree-setup.txt`, `docs/verification-log.md`), leaving nothing at the old
  path. A shipped file the project changed is kept, not deleted.
- The project's own text of each file is read before it is overwritten, so what a script
  took before and after the take can be compared without the old release: compared
  between v0.16.1 and v0.18.0, outside comment lines, `sprint.mjs` lost `launch`, `run`,
  `watch` and `--tool`, and `dispatch.mjs` lost `--subscriptions` and `--tier`. The new
  `dispatch.mjs` still names `--models` in a comment, so comments must not count.
- `commands/update.md` Stage 6 works through the take's report before Stage 8's commit.

## Decisions

1. **Searched:** `CLAUDE.md`, `AGENTS.md`, `README.md`, `.tropis/README.md` and every
   text file git tracks under `docs/`. **Not searched**, because they record what was
   true when written or are generated: `docs/superpowers/`, `docs/verification/`,
   `docs/backlog-board/`, and a document that says it is a historical record or
   generated, by the two marks `guards/doc-currency.test.js` reads.
2. **What counts as removed:** a path that existed before the take and does not after,
   moved files included; a folder the take emptied; a slash command whose file went; a
   script of `.tropis/package.json` that went; an option or subcommand that a script
   under `.tropis/scripts/` had in its code and no longer has. An option or subcommand is
   a hit only where the line, or the line before it, names its script.
3. **A name alone** (`BOARD.md` with no folder) is a hit only when no file left in the
   project has that name. With a folder it is a hit when it is the end of the removed
   path, so `docs/tests.md` is not a hit for `.tropis/rules/tests.md`.
4. **The take lists and changes nothing.** `/update` proposes each correction. Rewriting
   in the take was rejected: whether a sentence goes, or names what replaced the thing,
   needs a reader.
5. **The operator guide's drift from the template** is another matter, left open in the
   item's comment. It becomes an idea of its own, `operator-guide-follows-its-template`.

## Delivers

update-lists-references-to-what-it-deleted

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-leftover-references -b plan/update-lists-references-to-what-it-deleted origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- A take that removes nothing prints what it printed before.

## Traps

- `framework-integrity` refuses a backticked path under `docs/`, `scripts/` or `.claude/`
  that a composed project lacks. The new module is not installed into projects, like
  `take-version.mjs`: name it in plain text in shipped documents.
- `guards/take-version.test.js` copies `scripts/` whole into its scratch Tropis, so the
  new module reaches it with no list to change.
- Three other items of this sprint may edit `commands/update.md`, `RELEASES.md` and
  `framework/DECISIONS.md`. Take the next free FW number at the rebase.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: what is a hit and what is not; that `/update` says to correct each line before
  its commit.
- `integration`: a take that deletes a file, a command and an option lists each line, in
  a real project.
- A fresh agent runs the new item of `/update` in a scratch project, recorded in the
  commit body.
- `sanity`, `end-to-end`, `by hand`: nothing here has a linter or a screen, and the
  release's own candidate run takes the version in this repository.

## File Structure

| File | Change |
|---|---|
| `scripts/leftover-references.mjs` | new: what a take removed, and the lines that name it |
| `scripts/take-version.mjs` | gathers what it removed, lists the hits under *Needs a decision* |
| `commands/update.md` | Stage 6 item 15, and Stage 8's list of what is left |
| `guards/leftover-references.test.js` | new: the unit cases |
| `guards/take-version.test.js` | **adapts** — cases added for a take that removes things |
| `guards/update.test.js` | **adapts** — a case added for the command's text |
| `guards/host-neutral.test.js` | **adapts** — the new script joins the list of files that name gh |
| `docs/playbooks/test-coverage.yaml` | the new script and guard |
| `framework/DECISIONS.md` | the new decision |
| `templates/README.md` | operator guide: what the take lists |
| `docs/user/install.md` | what to expect after an update |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item leaves the bands |
| `docs/superpowers/plans/2026-12-22-update-lists-references-to-what-it-deleted.md` | handover report, review record |

## Tasks

1. `scripts/leftover-references.mjs` with its unit cases, `covers` tags included.
2. The call in `apply()`, after everything the take writes, with the integration cases.
3. `commands/update.md` and its case.
4. The decision, the documents, the release note, the coverage file and the backlog.
5. A fresh-agent check on Opus: a scratch project holding an invented older release, with
   an entry file, operator guide and README naming things the next one removes. It is told
   to work through Stage 6 onwards of the command, with the developer's answers given. It
   passes when each listed line is corrected or left as answered, and the corrections are
   in the update's commit; it fails when a listed line is not put to the developer, or is
   changed outside that commit.
6. Append `## Handover report`, then one fresh reviewer, then `## Review record`.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard leftover-references` | all cases pass | before the work: no such guard |
| `bash scripts/check-blueprint.sh --guard take-version` | all cases pass | with the call taken out, the new cases fail |
| `bash scripts/check-blueprint.sh --guard update` | all cases pass | with item 15 taken out, the new case fails |
| a real take of v0.18.0 by a project set up from v0.16.1, by this branch's script | lists planted lines naming `docs/model-picks.md` and `sprint.mjs launch` | lists none of them |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2 | `guards/take-version.test.js`, `guards/leftover-references.test.js` |
| 3 | `guards/leftover-references.test.js` |
| 4 | `guards/update.test.js`, and the fresh-agent check |

## Handover report

Written by the session that wrote the plan and built it. Measured with git 2.43.0 and node
v22.24.0 on Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 5 are done, except the backlog's move to `shipped`, which is committed after
the review.

### Verification results

- `bash scripts/check-blueprint.sh --guard leftover-references`: `Tests: 10 passed, 10
  total`. `--guard update`: `17 passed`. `--guard decision-titles`: `17 passed`. `--guard
  private-material`: `30 passed`. `--guard framework-integrity`: `1 passed`.
- With the call in `take-version.mjs` replaced by an empty list and item 15 taken out of
  the command, in a throwaway copy, the new cases of the two guards:
  `2 failed, 107 skipped, 1 passed`. The one that passed says a take that removes nothing
  lists nothing.
- The whole self-check, `take-version` included, is in the review record.
- A real take: a project set up from v0.16.1, with three lines added to its `AGENTS.md`,
  took v0.18.0 with this branch's scripts. Listed under *Needs a decision*: the three
  added lines, for docs/model-picks.md, for `sprint.mjs launch` with
  `dispatch.mjs --subscriptions`, and for `/refresh-model-tiers`, and three lines nobody
  planted: the template `AGENTS.md`'s own on `.cursor/rules/*.mdc`, and the operator
  guide's on `sprint.mjs launch <id> --tool cursor` and on `/refresh-model-tiers`. Those
  are the kinds of line the adopter found by reading.
- Fresh-agent check: Claude Code, a subagent on `opus` (claude-opus-5-6), in a scratch
  project whose invented next release removes a command, a framework document and a script
  option. Given the command and the developer's answers, it put each of the five listed
  lines to the developer with a proposal, took the replacement from the release notes, and
  proposed leaving the one that tells what used to be. The commit on its update branch
  holds the three accepted corrections; the refused one and the historical one are
  unchanged, and its closing text names both. Judged from its commit and the file it wrote
  its questions to.

### Scope

Only files in the File Structure table. Worktree: `../tropis-leftover-references`.

### Judgment calls

- What was removed is worked out by comparing the project before and after the take, not
  from the take's own list, so a deletion added to the take later is covered.
- `docs/backlog-board/` is left out with the records: its page is generated and its bands
  judge open work.

### What the plan got wrong

- It says every check passes while a stale line is left. The fresh-agent check showed one
  that fails: `framework-integrity` reads backticked paths under `.claude/` in the entry
  file. The command, the report and the decision now say the checks catch few of them.

### Outstanding

- That failure makes `check-version.mjs` answer `not now` for a release whose only fault
  is a line the update is about to correct. Older than this change; filed as an idea,
  `check-allows-for-lines-the-update-corrects`.

## Review record

Written by the session that built the plan, from the reports of three fresh Claude Code
subagents on Opus: the first reviewed the whole branch, the second and the third the fixes
made after the one before. Git 2.43.0, node v22.24.0, Linux x86_64, in a Claude Code cloud
session.

Subagent tokens: 353761 (133,065, 115,152 and 105,563), and 98,314 for the fresh-agent
check.

### Checks re-run

- By the first reviewer: `--guard leftover-references` `10 passed`, `take-version` passed,
  `update` `17 passed`, `private-material` `30 passed`; the call and item 15 taken out,
  one case failed in each guard; a real take from v0.16.1 to v0.18.0.
- By the second and third: the module before and after each fix, on invented projects and
  on the text of real releases, with no line gained or lost in the latter.
- By the builder: the whole self-check on the first version, `Self-check passed`; after
  the second fix, `take-version` `93 passed`, `update` `17 passed`; after the last,
  `leftover-references` `14 passed`, and the same 43 lines on the real releases. The
  pipeline runs the whole self-check on the merged code.

### Found

Public exposure: all three read their diff for names, home paths, hostnames and addresses:
nothing.

First review:

1. A folder of the same name elsewhere in the project was listed as gone — fixed.
2. An option of another program on the line was given to the script — fixed where a code
   span, `&&` or a nearer script tells them apart; the rest kept, and in FW-142.
3. A subcommand after another word, and other ways to write an npm call, were missed —
   fixed for words the script knows, options, placeholders and `|`; the rest in FW-142.
4. An option that moved into an imported file is listed — kept, in FW-142.
5. A removed file that git ignored was not reported — fixed.
6. The report cuts a line at 100 characters — kept: it names the file, the line and what
   is gone. The marks count only under `docs/` — kept, now said in the guide and FW-142.
   The user page promised too much — fixed.

Second review:

7. The fix for 2 lost an option named before its script, or in a span with the script's
   own word, and the fix for 3 lost `--prefix ./.tropis` and `-C .tropis` — fixed.
8. The project's own npm script could be blamed, and only the first of
   `launch|watch` was named — fixed. A grammar slip in the user page — fixed.
9. A file git ignores does not count as kept when a bare name is judged — kept: remote,
   and the developer declines the line. The same for a folder — fixed.

Third review:

10. A wrapped call was missed when its second line named another script, and a span
    calling git was given to a script that runs git — fixed.
11. Prose about the `.tropis` folder read as an npm call, a line under a closing fence was
    misread, and `docker … && node …` was listed — fixed.
12. An option on the line above its script is missed — kept, in FW-142.

The fixes for 10 and 11 are the ones the third reviewer described, mechanical, each held
by a new case, and got no fourth review.

At the rebase onto `cb77132` only `RELEASES.md` and `framework/DECISIONS.md` conflicted,
both sides' additions kept, and this decision became FW-142.

The first pipeline run failed on `host-neutral`: the last fix names `gh` among the programs
a script may run, and each file that names it is listed with a reason. Listed, a
mechanical fix; the builder had not run that guard after the last fix.

### Outstanding disposition

- The check before an update says `not now` over a line the update corrects: filed as
  `check-allows-for-lines-the-update-corrects`.

### Learnings routed

Nothing generalises beyond FW-142.

### Merged because

Three fresh reviews have reported, every finding is answered above, and the checks pass.

### Tests changed

- `guards/take-version.test.js` — **adapts**: cases added, no expectation moved.
- `guards/update.test.js` — **adapts**: a case added, no expectation moved.
- `guards/host-neutral.test.js` — **adapts**: a file added to its list, no expectation
  moved.
