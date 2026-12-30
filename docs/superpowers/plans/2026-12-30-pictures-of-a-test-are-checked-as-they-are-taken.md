# A test's picture is uploaded only when secrets were covered as it was taken — Implementation Plan

**Goal:** a picture a test took is uploaded only when a list its helper wrote says that secrets
were covered while it was taken.

**Backlog item:** `pictures-of-a-test-are-checked-as-they-are-taken`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** a-commit-that-adds-a-password-is-refused

## Why

Checked at `5b5cc69`.

- `scripts/evidence-check.mjs` searches what a stage left before it is uploaded. It cannot read a
  picture, a video or a PDF: `judge` keeps each one and the run names it as not searched. So a
  screenshot that shows a password is uploaded.
- Only the moment the picture is taken is early enough to cover a secret. The helper that does it
  is written outside Tropis. Tropis says what the helper must do, reads the list it writes, and
  keeps nothing the list does not name.
- Measured with Playwright 1.63.0, node v22, Linux x86_64, on a run with screenshots, videos and
  PDFs:
  - the HTML report copies each picture, video and PDF byte for byte to `data/<hash>.<ending>`,
    so a copy has another name and the same SHA-256;
  - a test's own folder is named after its file, title and project, such as
    `shop-fails-here-chromium`, and a retry's is that name with `-retry1`;
  - the report's `index.html` holds one picture of Playwright's own in its script, with SHA-256
    `9390701ca5565c8fe476e5e3aa6a3322fada1823cb418f3bad9b069f58534229`. It is the same in the
    published packages 1.40.0, 1.50.0, 1.57.0, 1.62.0 and 1.66.1. Without an exception for it,
    every such report would be left out.
- A coverage report has icons of its own: `istanbul-reports` puts `favicon.png` and
  `sort-arrow-sprite.png` in each.

## Decisions

1. **One setting, `"onlyListedPictures": true` under `evidence`, turns on the whole rule**:
   pictures, videos and PDFs. Without it all three are kept and named as today, and a run that kept
   a picture no list names warns on the run.
2. **`evidence.videos` and `evidence.pdfs` are the exceptions.** A video entry is
   `{ "test": …, "reason": … }`, the test named by its folder in the evidence, exactly, with its
   retries. A PDF entry is `{ "folder": …, "reason": … }`, a path from the project's root. A copy
   with the same content elsewhere, as in the HTML report, is allowed with it.
3. **What is allowed is decided by content.** The SHA-256 of the bytes that would be uploaded is
   compared, never a name.
4. **A file with something refused packed inside is left out whole**, an archive as much as a text
   file that holds a picture as base64, because Tropis changes no file. Playwright's own picture,
   above, counts as listed.
5. **A coverage report is left as it is.** It is made from the code and shows no page of the
   product, it has no list, and its icons would be left out of every run. The guide says to
   write no picture of a test there.
6. **With the rule on, an unmarked secret shorter than 6 characters means that no picture of the
   run is kept**, listed or not. The run names the variable, also when the tests left no picture.
7. **`TROPIS_SECRET_NAMES` is set by `pipeline.mjs run`** from the secrets that stage's script
   receives. A step given no `TROPIS_SECRETS` takes them from `pipeline/secrets.txt`, as on a
   person's own computer; with neither, a value the caller set stays.
8. **A list that cannot be used stops nothing.** It is named, and its pictures count as not
   listed.
9. **Setup turns the rule on; the update does not.** It is no entry of
   `templates/optional-features.yaml`: it is meant for every project, and each run without it
   warns. The release notes say how to turn it on.

## Delivers

pictures-of-a-test-are-checked-as-they-are-taken

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-pictures -b plan/pictures-of-a-test-are-checked-as-they-are-taken origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/`, `.tropis/` or the installed workflows.
- Every secret in a test is made up. Nothing names a project.
- Node.js alone: no package.
- No message holds a secret's value.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- Several guards copy `scripts/pipeline.mjs` with `stage-secrets.mjs` and without
  `evidence-check.mjs` into a scratch project, and some of them set `TROPIS_SECRETS`.
- `.tropis/project.json` may be broken when a stage starts. The stage's own check says so at the
  end; the names must not make it fail earlier.
- The helper is not part of this work. The tests write its list themselves.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the rule, through `pipeline.mjs run` in real git repositories; the names a stage gets; the
  settings; the texts.
- `integration`: what setup writes into a new project.
- `end-to-end`: none. The upload happens only on GitHub, in a project with such a stage, which this
  repository is not. The builder runs the check on what a real Playwright wrote and reports it.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `scripts/picture-lists.mjs` | new: reads the lists and decides which pictures, videos and PDFs stay |
| `scripts/evidence-check.mjs` | the three settings, the rule in `judge`, what the run says, the secrets' names |
| `scripts/find-secrets.mjs` | exports how a name is matched against the list of names that are no password |
| `scripts/pipeline.mjs` | `TROPIS_SECRET_NAMES`, the warnings, the command list |
| `scripts/installed-scripts.txt` | the new script |
| `scripts/set-up-project.sh` | turns the rule on in a new project |
| `templates/README.md` | the rule, the list's format, what the helper does, the settings, the limits |
| `framework/DECISIONS.md` | a new decision; FW-159 amended |
| `docs/user/data-and-security.md` | pictures, videos and PDFs |
| `docs/playbooks/test-coverage.yaml` | the new files |
| `guards/picture-lists.test.js` | new |
| `guards/evidence-check.test.js` | **changes** — stops holding: the message for a wrong setting names two settings; allowed by: criterion 11 |
| `guards/set-up-project.test.js` | **changes** — stops holding: a new project's evidence settings hold the names that are no password and nothing else; allowed by: criterion 11 |
| `guards/take-version.test.js` | **changes** — stops holding: the settings setup wrote, which a take leaves alone, hold the names that are no password and nothing else; allowed by: criterion 11 |
| `RELEASES.md` | what to do by hand, what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-30-pictures-of-a-test-are-checked-as-they-are-taken.md` | handover report, review record |

## Tasks

1. `picture-lists.mjs`, the settings and the rule, with their cases.
2. `TROPIS_SECRET_NAMES` and the warnings in `pipeline.mjs`, with their cases.
3. Setup, the operator guide, the user documentation, the decision, the release note.
4. Run the check on what a real Playwright wrote: a report with screenshots, videos and a PDF, with a
   list for one of the screenshots.
5. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard picture-lists`, and the same for `evidence-check`, `find-secrets`, `pipeline`, `set-up-project`, `take-version`, `stage-secrets-check` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-30-pictures-of-a-test-are-checked-as-they-are-taken.md` | each old test fails on what its row says | prints `passes` for one |
| Task 4, with `CI=true` | the listed screenshot and its copy in the report stay, with `index.html`; the other pictures, the videos and the PDF go and are named | another picture, video or PDF is left, or `index.html` is gone |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | a case on the guide's text: what a helper must do |
| 2 | cases for joined lists, a broken one, an unknown version and a list outside the top folder; one parsing the guide's example with the reader |
| 3 | cases for each kind, renamed copies, a wrong content under a listed name, other kinds, an SVG with a secret, and the stage's status |
| 4 | cases for an archive, a cleaned recording and a report, each with and without its pictures listed; the guide's text |
| 5 | cases reading the variable in the stage's script |
| 6 | a case with a short value, marked and unmarked |
| 7, 8, 12 | cases on the guide's text |
| 9, 10 | cases for an allowed test and folder, another one, a copy, and an entry without a reason |
| 11 | cases with the setting on and off, setup's, and one on the release note |

Append a handover report to this file when the work is committed.
