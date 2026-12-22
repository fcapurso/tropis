# An update offers each optional feature with no recorded choice — Implementation Plan

**Goal:** a project taking a release is offered every optional feature of Tropis it has
neither chosen nor is using, with what it already has that does the same job, and its
choice is recorded so no later update asks again.

**Backlog item:** `update-offers-how-to-adopt-each-new-feature`.

**Built by its author, reviewed fresh.** One script, one list, and the text that uses them.

**Merges after:** every-released-version-s-data-still-reads, update-lists-references-to-what-it-deleted

## Why

`commands/update.md` Stage 6 offers a feature in seven steps of its own (8 to 14), checked
at `435d7a9`. Five of them fire only when the take's Added list holds a certain file, so a
developer who says nothing is never asked again, and a project that took the release before
the offer existed was never asked. Each offer is yes or no, none looks at what the project
already does, and no answer is recorded. Other optional features (the licence list, the
coverage file, pull request environments, staging) are never offered at all.

## Decisions

1. **One list, `templates/optional-features.yaml`**, installed in `.tropis/templates/`.
   Per feature: what it gives, how to see that the project uses it, a setting that already
   answers it, a feature it needs first, paths that may hold an existing practice, where
   else to look, and how to adopt it, move a practice into it, and decline it.
2. **One installed script, `scripts/optional-features.mjs`**, reads the list and the
   project. Bare, it prints each undecided feature and how to offer it; `show <id>` prints
   one, decided or not; `record <id> <choice> [--why <line>]` writes the choice;
   `forget <id>` removes it, so the feature is offered again.
3. **The choice is recorded in `.tropis/project.json`** under `optionalFeatures`, as
   `{ "choice", "on", "why" }`. Choices: `adopted`, `moved`, `hybrid`, `declined`,
   `proposed`. The last three need a reason.
4. **Undecided is computed, not triggered by the Added list.** A feature is decided when it
   has a recorded choice, a setting answers it, or the project uses it. Use is read from
   the commit at `HEAD`, so a file the update itself has just written, such as the
   `docs/user/` skeleton, does not count, and neither does a page whose template comment
   is still in it.
5. **The output carries the instructions.** The update that brings this release runs the
   command text of the release before it. So the take's report names the script, and the
   script's output says how to offer, look, act and record, without the new command text.
6. **A guard ties the list to what ships.** Every template setup installs is named by a
   feature, or exempt with a reason, so a later release cannot ship an optional template
   that no update offers.
7. **The ruleset offers keep their limits**: the developer runs the command, an agent never.
8. The take still writes the `docs/user/` skeleton and files its migration items (FW-110).
   What changes is that the choice is then put to the developer.

## Delivers

update-offers-how-to-adopt-each-new-feature

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-optional-features -b plan/update-offers-how-to-adopt-each-new-feature origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `take-version.mjs` runs from a clone with no packages installed, so it must not load the
  list: it names the command to run, and the project runs it once its packages are there.
- The old `/update` handles the take's Added list too, so on the first update a page may
  be drafted by the old step and then listed. The output marks it as written, not committed.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: which features are undecided, for each way a feature is decided; the list's
  shape; the texts that name the script.
- `integration`: the script run in real repositories; the take's report on a real take.
- The fresh-agent check: an agent with only a scratch project runs an update with the
  command text of 0.18.0 and must offer, act and record.
- `end-to-end`: the candidate try, before the release, not here.
- `by hand`: no screen.

## File Structure

| File | Change |
|---|---|
| `templates/optional-features.yaml` | new: the list |
| `scripts/optional-features.mjs` | new: the script |
| `scripts/installed-scripts.txt` | installs it |
| `scripts/set-up-project.sh` | installs the list |
| `scripts/take-version.mjs` | the report names the script |
| `commands/update.md` | one step in place of steps 8 to 14; the choices in the commit and the report |
| `commands/bootstrap.md` | setup records its choices and offers the rest |
| `bootstrap.md` | the same |
| `templates/README.md` | the operator guide: the setting and the command |
| `guards/optional-features.test.js` | new |
| `guards/take-version.test.js` | **adapts** — a case for the report's lines |
| `guards/set-up-project.test.js` | **adapts** — the installed list gains a template |
| `guards/host-neutral.test.js` | **adapts** — the list names GitHub commands |
| `guards/release.test.js` | **changes** — stops holding: `commands/update.md` holds the pipeline's adoption steps and the ruleset offer; allowed by: criterion 6 |
| `guards/test-strategy.test.js` | **changes** — stops holding: the update offers the page once, on the take that adds the template; allowed by: criterion 5 |
| `guards/architecture-check.test.js` | **changes** — stops holding: step 14 of the update offers the page on the take that adds the template; allowed by: criterion 6 |
| `guards/workflow-runners-check.test.js` | **changes** — stops holding: `commands/update.md` runs the runner script; allowed by: criterion 6 |
| `framework/DECISIONS.md` | a new decision |
| `docs/user/install.md` | what an update offers |
| `docs/playbooks/test-coverage.yaml` | the new script and guard |
| `RELEASES.md` | under Unreleased |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-22-update-offers-how-to-adopt-each-new-feature.md` | handover report, review record |

## Tasks

1. Write the list and the script, with the guard, each case tagged with its criterion.
2. Install both; have the take's report name the script.
3. Replace the update's steps 8 to 14; have setup record what it decided and offer the rest.
4. Operator guide, user documentation, decision, release notes, coverage file.
5. The fresh-agent check, then `## Handover report`, one fresh reviewer, `## Review record`.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard <name>` for each guard in the table | all cases pass | names the failing case |
| the replay of each test marked changes | each old test fails, on the expectation its row names | one passes |
| the fresh-agent check | the agent runs the script, says what it found, records each choice | a feature unmentioned, or a choice unrecorded |
| the pull request's `pipeline / gate` | green | red, naming the stage |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1, 2, 3, 4, 5, 7 | `guards/optional-features.test.js`, and the fresh-agent check for what an agent does with the output |
| 6 | the changed cases of the four guards marked changes |

## Handover report

Written by the session that wrote the plan and built it. Measured with git 2.43.0 and node
v22.24.0 on Linux x86_64, in a Claude Code cloud session (2.1.355).

### Task completion

Tasks 1 to 4 are done, and task 5 up to this report.

### Verification results

- `bash scripts/check-blueprint.sh`, before the reviews' fixes to the list, the script and the guard:
  `Self-check passed: every guard caught its defect, the clean baseline passed, and the
  framework repository's own guards passed.` After them, `--guard optional-features`:
  `Tests: 23 passed, 23 total`. The rest is left to the pull request's required check.
- `npm --prefix .tropis test`: `Tests: 336 passed, 336 total`.
- `node .tropis/scripts/replay-tests.mjs <this plan>`, each on the expectation its row names:
  - replay `guards/release.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  - replay `guards/test-strategy.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  - replay `guards/architecture-check.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
  - replay `guards/workflow-runners-check.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- **The fresh-agent check.** A subagent on `opus` in a scratch project set up at v0.18.0,
  its source a local clone with this branch tagged v0.19.0, was told the developer had
  typed `/update` and given what they would answer. It ran the command text of 0.18.0. Its
  calls, read from the session's event list: `node $C/scripts/take-version.mjs .
  --accept-breaking`, whose report named the script; then
  `node .tropis/scripts/optional-features.mjs`, answered `Optional features with no recorded
  choice: 7.`; then its record commands, answered `Recorded in .tropis/project.json:
  user-docs, declined.`, `test-strategy-page, moved.`, `architecture-page, moved.` and
  `dependency-licences, proposed.` It wrote the queue entry, left the three undecided
  features open, committed, and said how to reopen a choice. It did not make the old
  command's own offers.

### Scope

Only files in the File Structure table. Worktree: `../tropis-optional-features`.

### Judgment calls

- A seventh criterion, the guard on templates, was added when the item was shaped, and the
  first says that a feature in use is not offered.
- Seventeen features are listed. Settings of a feature, such as a list of permanent
  environments, are part of that feature's own steps, not entries.
- The probe found four things, fixed here and not probed again: a pattern written with
  brackets matched nothing, so the project's licence check went unfound; the report did not
  say the script replaces every offer of the old command text; nothing said what to do with
  a page the developer cannot confirm yet; nothing said to record an answer given early.

- After the first fresh review: `forget` and `show` name the setting or file that still
  answers a feature, the guard compares the list with what a real setup installs, a
  commented-out call no longer counts as use, and the texts it found wrong or thin are
  corrected.

- After the second fresh review, of those fixes: no text tells a project to take back that
  it is public, the gate's setting says what removing it does, and more forms of a `uses:`
  call count as use.
- After the third, of those: a public project's own-runners choice says it is public, the
  tag ruleset no longer counts as answered by `ungated`, and a feature in use names the
  files that use it.

### What the plan got wrong

Its File Structure cited criterion 4 for criterion 5, and so did the guards' `covers` tags.

### Outstanding

- The probe noted that the take adds a final newline to `.claude/settings.json` without
  saying so. It is older than this change and harmless.

## Review record

Written by the session that built the plan, from the reports of five fresh Claude Code
subagents on Opus: the first reviewed the whole branch, the second and third the fixes
made after the one before, the fourth the whole branch once rebased, the fifth the
resolution of the last rebase and the edits made with it. Git 2.43.0, node v22.24.0,
Linux x86_64, in a Claude Code cloud session.

Subagent tokens: 777965 (170,932, 147,541, 127,500, 184,763 and 147,140), and 163,541 for
the fresh-agent check.

### Checks re-run

- By the fourth reviewer, on the branch rebased onto `cb77132`: the whole self-check,
  `Self-check passed: every guard caught its defect, the clean baseline passed, and the
  framework repository's own guards passed.`; and main's versions of the four guards marked
  **changes**, each failing only on what this plan replaces.
- By the fifth, on `2b43bbf`: `optional-features` `23 passed`, `take-version` `94 passed`,
  `release` `118 passed`, 6 skipped, and nine other guards, all passing; eight defects put
  in, each failing the one case meant for it.
- By the builder, on `2b43bbf`: the replay, quoted under *Tests changed*.
- The pipeline runs the whole self-check on the merged code.

### Found

Public exposure: all five read their diff for names, home paths, hostnames, session ids and
addresses: nothing.

First review:

1. Dropping a choice, or showing a feature, did not name the setting that still answered it
   — fixed.
2. The guard read setup's text for the templates it installs, and could miss one — fixed:
   it runs a real setup.
3. The texts of the gate and the tag ruleset were thin, and a commented-out `uses:` counted
   as use — fixed, with four smaller wordings.

Second review:

4. A public project was told to remove `"public"` to be offered its own runners — fixed.
5. Nothing said what removing `ungated` sets off — fixed. Forms of `uses:` were missed, and
   some behaviour had no test — fixed.

Third review:

6. The choice on own runners no longer said the project is public, and the tag ruleset was
   called at odds with `ungated`, which is about the main branch — fixed: a project with
   `ungated` is now offered the tag ruleset.
7. A feature in use named a pattern and not the files, and a misspelt key of the list went
   unseen — fixed. A `uses:` whose path is on the next line is not seen — kept: rare, and the
   feature is then only offered.

Fourth review:

8. Several texts and patterns could break with every test passing — fixed: each part printed,
   and an example project for each feature in use, are now tested.
9. Declining the user documentation missed backlog items an earlier update filed; a page
   here but unfilled met a setup stage that leaves it alone; setup's checklist had no line
   for the choices — fixed. A plain `LICENSE` is named as a possible practice — kept: the
   agent reads it.

Fifth review: nothing.

At the last rebase `commands/update.md` conflicted: main's new item on lines that name
something gone is kept, last, as item 9. In `RELEASES.md`, `framework/DECISIONS.md` and the
header of `scripts/take-version.mjs` both sides are kept, and this decision became FW-143.

### Outstanding disposition

- The take adds a final newline to `.claude/settings.json` without saying so: dropped, since
  it harms nothing.
- The fixes made after the fresh-agent check were not probed again: they change the texts of
  single features, which the guard now reads, and not how the script reaches an agent.

### Learnings routed

Nothing generalises beyond FW-143.

### Merged because

Five fresh reviews have reported, every finding is answered above, each criterion has a
test that names it, and the checks pass.

### Tests changed

- `guards/release.test.js` — **changes**: the update's offers of the pipeline and the ruleset
  are held in the list, no longer in `commands/update.md`; criterion 6.
  replay `guards/release.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/test-strategy.test.js` — **changes**: the page is offered while undecided, not once
  on the take that adds its template; criterion 5.
  replay `guards/test-strategy.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/architecture-check.test.js` — **changes**: the same for the architecture page;
  criterion 6.
  replay `guards/architecture-check.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/workflow-runners-check.test.js` — **changes**: the list, not `commands/update.md`,
  runs the runner script; criterion 6.
  replay `guards/workflow-runners-check.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/take-version.test.js` — **adapts**: a case added, no expectation moved.
- `guards/set-up-project.test.js` — **adapts**: the installed list gains a template.
- `guards/host-neutral.test.js` — **adapts**: a file added to its list.
