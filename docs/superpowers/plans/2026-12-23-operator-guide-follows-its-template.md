# An update offers a project the parts of the operator guide it does not have — Implementation Plan

**Goal:** a project that takes a release is offered, section by section, what the current
operator guide says and its own does not, and loses nothing it wrote itself.

**Backlog item:** `operator-guide-follows-its-template`.

**Built by its author, reviewed fresh.** One new script, a call to it from the take, and one
item in a command fit the session that planned it.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** check-allows-for-lines-the-update-corrects, missing-translation-is-seen-before-a-release, a-script-started-through-a-link-still-runs

## Why

Checked at `ba6ad8b`. Setup copies `templates/README.md` to `.tropis/README.md` with the
project's name in it (`scripts/set-up-project.sh`), and `/bootstrap` fills in the framework's
address. From then on it is the project's own: it is in `EXCLUDED` of
`scripts/installed-files.js`, and no update compares it with anything. The template is not
installed, so a project cannot compare it either.

Measured from the release tags, words in the template and its `##` headings:

| Release | Words | Headings |
|---|---|---|
| v0.5.1 | 1,096 | 4 |
| v0.12.1 | 4,199 | the same 4 |
| v0.15.2 | 7,290 | 7 |
| v0.19.0 | 10,212 | 10 |

So **most of what a guide misses is inside sections it already has**. No heading was ever
renamed or removed.

## Decisions

1. **Text inside a section counts, not only a missing heading.** Offering new headings alone
   would leave out most of the drift, by the table above.
2. **A paragraph is the unit compared**, a block between blank lines outside a code fence,
   ignoring how its lines are wrapped. `{{PROJECT_NAME}}` and `{{BLUEPRINT_URL}}` match
   whatever the project has there. A section is *missing* when the guide has no such `##`
   heading, and *behind* when a paragraph of the template's section is not in the guide's.
   The text before the first `##` is a section too, named `opening`.
3. **What the project wrote is told from what an earlier release wrote** by the template at
   each release tag of the Tropis clone the update runs from (`--releases <clone>`). A
   paragraph of the guide that no release had is the project's own. Without the clone, every
   paragraph that is not the template's counts as the project's own, which errs towards
   keeping it. The clone is a full one: `update.mjs fetch` runs `git clone` with no depth.
4. **Writing a section keeps every paragraph of the project's own**, after the paragraph it
   followed, or at the section's end when that one is gone, and prints it, so the agent and
   the developer look at it. Only text a release shipped is replaced.
5. **The take prints the offer; it writes nothing in the guide.** Its `Next:` list names the
   command with the clone's path, only when there is something to offer. An update runs the
   `/update` text of the release the project held, so an instruction in `/update` alone would
   miss the very update that brings this. The command prints the instructions with the list,
   as `optional-features.mjs` does.
6. **It is not an entry of `optional-features.yaml`.** A feature there is decided once and
   never asked about again; a guide falls behind with each release, section by section.
7. **What the developer leaves is recorded** in `.tropis/project.json`, under
   `operatorGuide`, by heading, with a fingerprint of the template's section. It is offered
   again when that text changes. `--always` records that the project writes that section
   itself, and it is never offered again.
8. **The template is installed as `.tropis/templates/operator-guide.md`.** Rejected: reading
   it from the clone only, which would leave the developer nothing to come back to once the
   update has discarded the clone.
9. **A project that removed its guide is offered nothing.**

## Delivers

operator-guide-follows-its-template

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-operator-guide -b plan/operator-guide-follows-its-template origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- A take by a project whose guide is current prints what it printed before.
- The script imports nothing that needs an installed package: the take loads it from a clone
  that has none.

## Traps

- `guards/take-version.test.js` holds that the `Next:` list starts with the test command.
- In `commands/update.md`, correcting lines that name what is gone stays the last item of
  Stage 6: writing a section of the guide removes some of them.
- Take the next free FW number at the rebase.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: which sections are missing or behind, what counts as the project's own, and where
  a written section and a kept paragraph go; that `/update` sends the agent to the command.
- `integration`: the command in a real repository with release tags, and a take that names it
  or stays silent.
- A fresh agent works through the offer in a scratch project, recorded in the commit body.
- `sanity`, `end-to-end`, `by hand`: no linter and no screen; the release's own candidate run
  takes the version in this repository.

## File Structure

| File | Change |
|---|---|
| `scripts/operator-guide.mjs` | new: compares, shows, writes and records |
| `scripts/installed-scripts.txt` | the new script |
| `scripts/set-up-project.sh` | installs the template |
| `scripts/take-version.mjs` | names the command under `Next:` when there is an offer |
| `commands/update.md` | an item of Stage 6, and Stage 8's body and closing list |
| `guards/operator-guide.test.js` | new |
| `guards/take-version.test.js` | **adapts** — cases for the offer added |
| `guards/update.test.js` | **adapts** — a case for the command's text added |
| `guards/set-up-project.test.js` | **adapts** — the template joins the installed files |
| `guards/optional-features.test.js` | **adapts** — the template joins those that are no optional feature |
| `docs/playbooks/test-coverage.yaml` | the new script and guard |
| `framework/DECISIONS.md` | the new decision |
| `templates/README.md` | the guide says how it is kept up to date, and the new setting |
| `docs/user/install.md` | what to expect from an update |
| `docs/user/reference.md` | the guide is the project's to change, where the table says updates change it |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item leaves the bands |
| `docs/superpowers/plans/2026-12-23-operator-guide-follows-its-template.md` | handover report, review record |

## Tasks

1. The script and its guard, `covers` tags included.
2. The installed template, the call in the take, and their cases.
3. `/update`, and its case.
4. The decision, the documents, the release note and the coverage file.
5. A real run: a project set up from v0.12.1, with a paragraph and a section of its own in
   its guide, takes this branch's version.
6. A fresh-agent check on Opus: in a scratch project after such a take, the agent is given
   the take's report, the command text of the release the project held, which says nothing of
   the guide, and the developer's answers. It passes when the sections taken are in the
   guide, the project's own text is still there, and the one left is recorded.
7. `## Handover report`, one fresh reviewer, `## Review record`.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard operator-guide` | all cases pass | before the work: no such guard |
| `bash scripts/check-blueprint.sh --guard take-version` | all cases pass | with the call taken out, the case for a guide that is behind fails |
| `bash scripts/check-blueprint.sh --guard update` | all cases pass | with the item taken out, the new case fails |
| the real run of task 5, every section written | the project's own paragraph and section are in the guide, and the command then offers nothing | either is gone, or a section is still offered |
| `bash scripts/check-blueprint.sh` | passes | any guard red |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | `guards/operator-guide.test.js`, `guards/take-version.test.js` |
| 2 to 5 | `guards/operator-guide.test.js` |

The executor ends by appending `## Handover report` to this file and committing it.
