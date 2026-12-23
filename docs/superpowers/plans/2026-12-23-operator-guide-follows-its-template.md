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
   ignoring how its lines are wrapped. A paragraph that ends in a colon and the code blocks
   right after it are one, so that no instruction comes apart from its command. `{{PROJECT_NAME}}` and `{{BLUEPRINT_URL}}` match
   whatever the project has there. A section is *missing* when the guide has no such `##`
   heading, and *behind* when a paragraph of the template's section is not in the guide's.
   The text before the first `##` is a section too, named `opening`.
3. **What the project wrote is told from what an earlier release wrote** by the template at
   each release tag of the Tropis clone the update runs from (`--releases <clone>`). A
   paragraph of the guide that no release had is the project's own. Without the clone, every
   paragraph that is not the template's counts as the project's own, which errs towards
   keeping it. The clone is a full one: `update.mjs fetch` runs `git clone` with no depth.
4. **Writing a section keeps every paragraph of the project's own**, between the same two
   paragraphs that both versions have, and prints it, so the agent and the developer look at
   it. Only text a release shipped in that section is replaced.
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

## Handover report

Written by the session that wrote the plan and built it. Measured with git 2.43.0 and node
on Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 6 are done, except the backlog's move to `shipped`, which is committed after the
review.

### Verification results

- `bash scripts/check-blueprint.sh --guard operator-guide`: `Tests: 18 passed, 18 total`.
  `--guard take-version`: `99 passed`, in 327 s. `--guard set-up-project`: `30 passed`.
  `--guard optional-features`: `24 passed`. `--guard update`, `decision-titles`,
  `framework-integrity`, `host-neutral`, `test-coverage-check`, `user-docs-repeats`,
  `private-material`: passed.
- With the call taken out of the take and the item out of the command, in a throwaway copy,
  the cases named "operator guide" of the two guards: `3 failed, 112 skipped, 2 passed`. The
  failures are the offer, the unreadable setting and the command's text.
- Task 5: a project set up from v0.12.1, with a section *Who to ask* and a paragraph at the
  top of *The pipeline* of its own, took this branch tagged v0.20.0 in a clone. The take named
  11 sections. After writing all of them the command answered that the guide has every
  section and paragraph, and the guide differed from the template only in the project's name,
  the address, and the project's section and paragraph.
- Task 6, the fresh-agent check: Claude Code 2.1.357, a subagent on `opus`
  (claude-opus-5-6), in that project after the take. It was given the `/update` text of v0.12.1,
  which does not mention the guide, the take's report and the developer's answers. Its calls,
  read from the session's event list: it ran `operator-guide.mjs --releases <clone>` from the
  take's `Next:` list, `show` for each of the 11 sections, then `write` and `leave`, answered by
  `Wrote in .tropis/README.md: Setting up a working copy, What to type, […]`, `Kept as the
  project's own in The pipeline`, `Recorded in .tropis/project.json: Your dependencies'
  licences, left until Tropis changes it.` and `[…] The product's user documentation, written
  by the project itself.` Its commit holds the seven sections it wrote, both texts of the
  project's own, and the two records. It put every section to the developer with a
  recommendation, and left the test strategy and architecture sections open.

- After the fixes the first review led to, `operator-guide` has 31 cases and `take-version`
  100. Task 5 was run again with *Before you push […] run this*, the line
  `npm --prefix .tropis test` and *Wait for Sam to answer.* at the top of *The pipeline*: all
  three stayed together, and `write` named the 18 paragraphs of earlier releases it took out.

- Seven kinds of text of a project's own, commands Tropis ships among them, were each put
  between any two paragraphs of every section of the template at ten releases and of the current one, 5,733
  guides. In each, `write` kept the text whole, left the section with nothing on offer, and
  changed nothing when run again; in a guide that was current, none led to an offer. The
  guide of each of the 24 different released templates, left as it was, becomes exactly the
  current one.

### Scope

Only files in the File Structure table. Worktree: `../tropis-operator-guide`.

### Judgment calls

- The template's section and the guide's are lined up in order, as a diff does, after the
  second review: a command the project repeats is no longer taken for Tropis's copy.
- Reviews three and four each found an instruction parted from its command, by rules added
  for the one before. Making the two one unit replaced those rules.
- A section's list of new paragraphs stops at 12 and says how many more; `show` prints all.
- After the first review, what counts as Tropis's text is judged per section, and a section
  is behind also when it only holds text of an earlier release.
- A setting that cannot be read does not stop the take, which has written by then: its report
  says what is wrong instead.
- The user documentation's reference page said updates change the guide. They never did.

### What the plan got wrong

Its first File Structure table left out `guards/optional-features.test.js`, which lists the
installed templates that belong to no optional feature. It was added before the claim.

### Outstanding

A section the project takes can point to one it left, such as *Your dependencies' licences*.

## Review record

Written by the session that built the plan, from the reports of five fresh Claude Code
subagents on Opus. The first reviewed the whole branch, each later one the fixes to the one
before. Git 2.43.0, Linux x86_64, in a Claude Code cloud session. Subagent tokens: 637,828
(139,300, 149,304, 110,064, 119,896 and 119,123), and 157,364 for the fresh-agent check.

### Checks re-run

- By the first reviewer: the whole self-check, passed; the plan's guards; task 5 again.
- By the second: `operator-guide`, `take-version` (100 passed), `framework-integrity`,
  `decision-titles`, `private-material`, `host-neutral`, and a real take from v0.17.0.
- By the others: `operator-guide`, and guides made from the released templates with text of a
  project's own put into them.
- By the builder, after the last fix: `operator-guide`, `31 passed`, and the 5,733 guides of
  the handover report, with the same outcome.

- The whole self-check on the branch rebased over two of the three items it merges after:
  `Self-check passed`, exit 0. The last rebase, over
  `missing-translation-is-seen-before-a-release`, conflicted in `framework/DECISIONS.md` and
  `docs/backlog-board/bands.yaml`, both sides adding or removing an entry: both kept, this
  decision renumbered FW-150. The pull request's required check runs the self-check on it.

### Found

Public exposure: the reviewers read the added lines for names, home paths, hostnames, session
ids and addresses: nothing.

First review:

1. A line of the project's own equal to one Tropis ships anywhere was dropped without a word
   — fixed: only text of that same section counts, and what is taken out is printed.
2. A section from which Tropis only removed text was not offered — fixed. A section dropped
   altogether is not reported — kept, as FW-150 says: none has been.
3. A project that removed its guide and the template was told of an error — fixed.
4. Inline code at a line's start read as a code fence — fixed.
5. A guide whose title is not its first line got a second one — fixed.
6. A change of indentation in code was not seen — fixed.
7. The fresh-agent check's outcome belongs in the commit body — it is there.

Second review:

1. A command the project repeats was swapped with Tropis's copy — fixed.
2. Text merged by hand was offered at each update — fixed in the instructions, which have it
   recorded as left. A row added to a table still makes the whole table the project's — kept:
   it is printed, and rare beside the cost of comparing rows.
3. New text landed under a `###` heading of the project's own — fixed.
4. A note under a reworded paragraph went to the section's end — fixed.
5. The output did not show what in a kept paragraph is the project's — partly fixed: the
   commands in it are printed too.
6. A second section of the same name is ignored — kept: rare, and visible in the offer.
7. The documents promised that text stays where it is — fixed: it is kept.
8. Unwrapped lines in FW-150 — fixed.

Third review:

1. A sentence of the project's before Tropis's command had the command printed twice — fixed.
2. New text came between a sentence of the project's and what it introduces — fixed.
3. The second of two commands under such a sentence was taken out — fixed.
4. A sentence ending in a bold colon was not recognised — fixed. One without a colon is not —
   kept: what is taken out is printed.
5. New text that replaces old text under a heading of the project's own stays there — kept: it
   stands where the old text stood.
6. A note between two replaced paragraphs follows both — kept, and printed.
7. The plan and FW-150 did not say how the two sections are lined up — fixed.

Fourth review:

1. Some sections were offered again after each write — fixed, by making a command and the
   sentence that introduces it one, in place of the rules added before.
2. Tropis's text under a heading of the project's own, where the guide lacks a command the
   project repeats — kept: no released guide leads to it.
3. A reworded introducing sentence leaves both, with the command twice — kept: the first is
   the project's wording, and is printed.

Fifth review, which found nothing to stop the merge:

1. A command added beside Tropis's under its sentence doubled the paragraph — fixed where
   Tropis's text is current. Where the project edited an older wording, both stay — kept, and
   printed: which one stays is the developer's choice.
2. A command withdrawn by a release would have been taken for the project's — fixed.
3. The handover's claim of every place was too broad — fixed.

The fifth review's fixes are mechanical, the second as the reviewer had tried it, each with a
case, and got no review of their own.

### Outstanding disposition

- A section taken can point to one left out — kept: the pointer says which section, and
  `operator-guide.mjs show` prints it.

### Learnings routed

- Nothing for another project beyond what this item ships.

### Merged because

Five fresh reviews have reported, every finding is answered above, and the checks pass.

### Tests changed

- `guards/take-version.test.js` — **adapts**: new cases, none moved.
- `guards/update.test.js` — **adapts**: a new case.
- `guards/set-up-project.test.js` — **adapts**: the template joins the installed files.
- `guards/optional-features.test.js` — **adapts**: the template joins those of no optional feature.
