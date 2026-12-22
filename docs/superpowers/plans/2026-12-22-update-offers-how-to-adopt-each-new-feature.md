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
| `guards/test-strategy.test.js` | **changes** — stops holding: the update offers the page once, on the take that adds the template; allowed by: criterion 4 |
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
