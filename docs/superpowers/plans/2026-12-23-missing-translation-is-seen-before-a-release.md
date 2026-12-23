# A page missing or out of date in one language is seen before the release — Implementation Plan

**Goal:** a project whose user documentation is in several languages sees a page that is
missing or out of date in one of them while the change is being made, not when a release
publishes.

**Backlog item:** `missing-translation-is-seen-before-a-release`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** check-allows-for-lines-the-update-corrects, a-script-started-through-a-link-still-runs

## Why

Checked at `ba6ad8b`.

- `languageProblems` in `scripts/user-docs-languages.mjs` finds a page one language has and
  another lacks. Only `scripts/user-docs.mjs` calls it, and only `build` and `check` refuse
  on it. `build` runs in the release's documentation job, after the version is tagged.
  `check` is run by a reviewer, on the word of `framework/workflow.md`, and by nothing else.
- No installed guard reads `docs/user/`: `scripts/set-up-project.sh` lists the guards a
  project gets, and none does.
- `rules/user-docs.md` says to translate everything the reader sees, and never says that a
  page is added or changed in every language. The doc closeout's row on user documentation
  in `framework/workflow.md`, which a plan's author reads, does not either.
- Nothing compares when a page and its translation last changed.
- `commands/release.md` does not run `check` before it commits the version.

FW-146 made the folders of `docs/user/` named for a language code the only list of
languages, with every page at the same relative path in each.

## Decisions

1. **A missing page fails the project's checks.** A new installed guard,
   `user-docs-translations`, reports what stops a build of the site in its languages: a
   missing page, a wrong `language.json`, a folder named for the default language, a nested
   folder named for a language. The framework stage runs the installed guards on every pull
   request, one that changes only prose included. It refuses nothing a build would accept,
   and a site in one language passes. It does not report the other settings a build
   refuses, such as a wrong address: those are not about languages.
2. **A translation left behind is a warning**, in `check`, `build` and `preview`, never a
   refusal. Git can tell that the page changed and its translation did not. It cannot tell
   whether the change needs translating, so refusing would hold a spelling fix until
   somebody touched every language.
3. **How it is told.** A translation is behind when its default-language page was changed by
   a newer commit than the last one that changed the translation. A change not committed yet
   counts as newer than every commit. Both changed in one commit, as a squashed plan does,
   is up to date. The default language is the one compared with: a correction made to a
   translation alone says nothing about the page it translates. The history is read once,
   with one `git log`, whatever the number of pages.
4. **The warning names the command that shows the change**:
   `git diff <the translation's last commit> -- <the default page>`, which is everything the
   translation has not followed.
5. **Clearing it needs no list and no code.** Any change to the translation makes it
   current. Where nothing needs translating, the change is a line in its front matter,
   `translationChecked: 2026-12-23, spelling only`, which readers never see. The next change
   of the page makes it behind again.
6. **What cannot be told is said.** In a shallow clone the history is cut off and every
   page seems to have changed together, so the warning says so instead. Outside a git
   repository nothing is said: there is no history to compare. The release notes page is
   left out where the build makes it, as for a missing page.
7. **The instruction reaches an agent twice.** The doc closeout's row says "in each of its
   languages", which a plan's author reads. The `user-docs` rule says it to whoever touches
   a page. Its budget grows from 790 to 880 words for that clause.
8. **`/release` runs `check` in Stage 1**, before anything is drafted, where the project has
   `docs/user/index.md`. It stops on exit 1. It shows the translations left behind and asks
   whether to release anyway.

## Delivers

missing-translation-is-seen-before-a-release

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-missing-translation -b plan/missing-translation-is-seen-before-a-release origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- VitePress is used as it comes (FW-146, point 8): nothing here touches the built site.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- A guard that a project gets is listed in `scripts/set-up-project.sh` and in
  `guards/set-up-project.test.js`, and has a planted defect in `scripts/check-conformance.sh`.
- `git log` and `git diff` quote names outside ASCII unless `core.quotePath` is off, and a
  person's `log.showSignature` adds lines: both are set on the call.
- The guard `user-docs-search` runs `build` on a site in two languages in a folder without
  git and expects nothing on stderr (decision 6).
- The next free decision number may be taken by another plan: renumber at the rebase.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the installed guard's finding, by a planted defect; the text of `/release`.
- `integration`: `check` and `build` run in real git repositories: a page changed alone, both
  together, not committed yet, cleared by a line, in a shallow clone.
- The fresh-agent check, for the rule and the closeout row.
- `end-to-end`: nothing here changes how a take works; the candidate try covers the new
  guard's installation.
- `by hand`: none. No page looks different.

## File Structure

| File | Change |
|---|---|
| `scripts/user-docs-languages.mjs` | finds the translations left behind |
| `scripts/user-docs.mjs` | warns of them; exports what a build refuses about languages |
| `guards/user-docs-translations.test.js` | new, installed: the project's own pages |
| `guards/user-docs-languages.test.js` | **adapts** — new cases, none moved |
| `guards/release.test.js` | **adapts** — a case on Stage 1's check, none moved |
| `guards/set-up-project.test.js` | **adapts** — the new installed file |
| `scripts/set-up-project.sh` | installs the guard |
| `scripts/check-conformance.sh` | the planted defect |
| `fixtures/defects/untranslated-page/docs/user/index.md` | new |
| `fixtures/defects/untranslated-page/docs/user/install.md` | new |
| `fixtures/defects/untranslated-page/docs/user/nl/index.md` | new |
| `docs/playbooks/test-coverage.yaml` | the new guard |
| `rules/user-docs.md` | the clause |
| `.github/rule-budgets.json` | the rule's budget |
| `framework/workflow.md` | the closeout row |
| `commands/release.md` | Stage 1 runs the check |
| `templates/README.md` | the operator guide's section |
| `templates/optional-features.yaml` | the checks refuse a half-translated folder too |
| `docs/user/guides/maintainer.md` | a sentence |
| `framework/DECISIONS.md` | the new entry |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-23-missing-translation-is-seen-before-a-release.md` | handover report, review record |

## Tasks

1. The comparison with its cases, and the warning in `check`, `build` and `preview`.
2. The installed guard, its planted defect and its installation.
3. The rule, its budget, the closeout row and `/release`.
4. The documents, the decision, the release note.
5. A fresh-agent check of the rule and the closeout row.
6. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard user-docs-languages` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard user-docs-search` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard set-up-project` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard release` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed`, with `caught` beside `untranslated-page` | names the failing guard, or `NOT CAUGHT` |
| `node .github/scripts/rule-budget.mjs report` | `rules/user-docs.md` within its budget | names it as over |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

`rules/catalogs.md` is over its budget on the main branch already; `/rule-prune` deals with
it before the release.

| Criterion | Backed by |
|---|---|
| 1 | the planted defect, caught by `guards/user-docs-translations.test.js` |
| 2, 3 | `guards/user-docs-languages.test.js`, in real repositories |
| 4 | the fresh-agent check, in the handover report |
| 5 | `guards/release.test.js`, on the command's text |

Append `## Handover report` to this file when the work is committed.
