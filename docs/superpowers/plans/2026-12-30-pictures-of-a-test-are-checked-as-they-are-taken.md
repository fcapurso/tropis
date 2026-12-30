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
| 11 | cases with the setting on and off, and setup's; the release note is read in review, since the release edits it |

Append a handover report to this file when the work is committed.

## Handover report

### Task completion

Tasks 1 to 5 are done. `scripts/picture-lists.mjs` reads the lists and holds the rule,
`scripts/evidence-check.mjs` applies it and says what the run did, and `scripts/pipeline.mjs` gives a
stage's script `TROPIS_SECRET_NAMES`. Setup turns the rule on. The operator guide, the user
documentation, FW-161 and the release note say so.

### Verification results

Linux x86_64, node v22, git 2.43.0, in a Claude Code cloud session.

- `check-blueprint.sh --guard` passed for `pipeline`, `set-up-project`, `stage-secrets-check`, `coverage`, `framework-integrity`,
  `decision-titles`, `private-material`, `test-coverage-file`, `optional-features`, `operator-guide`,
  `linked-start`, `host-neutral` and `take-version` (108 cases). After the fixes of three fresh
  reviews `picture-lists`, `evidence-check` and `find-secrets` were run again: 144 cases passed.
- The replay: `evidence-check`, `set-up-project` and `take-version` each print `fails`. In
  `take-version` three old cases fail, all on the settings setup writes.
- What Playwright 1.63.0 wrote, through `pipeline.mjs run end-to-end` with `CI=true` and the rule on:
  two tests, one failing with a retry, with videos, screenshots and a PDF, and a list that names one
  screenshot. That screenshot stays under the name the HTML report gave it, with the report's
  `index.html`; three other pictures, six videos and three PDFs go and are named, and the stage passes.
  The output is in `.review/` of the worktree, outside commits; `node .review/run.mjs` repeats it.
- Playwright's own trace of a test, with the rule on: `node .review/run-traced.mjs .review/traced/*`
  repeats it, and `.review/run-traced.txt` holds what it printed.
- The full self-check is left to the pull request's required check and to the run after the rebase.

### Scope

Only files of the File Structure table. Built in `../tropis-pictures`.

### Judgment calls

- A line in the run names what a list's `refused` says, with its reason.
- A slash that JSON escapes as `\/` no longer hides data packed as base64 from the check. This holds
  with the rule off too.
- A BMP, TIFF, icon or JPEG 2000 picture packed in a text file counts as a picture. As a file of its
  own the check already left it out as unreadable.
- A GIF or PNG of one pixel, under 200 bytes, counts as no picture. Many pages have one inline, and
  Playwright's trace viewer holds one; without this a web page or a cleaned recording would be left
  out for a picture that can show nothing.
- The search for data packed as base64 is a loop in place of a regular expression, which overflowed its
  stack on a run of some megabytes. It joins the lines of a wrapped run, and looks at the lines after
  a picture, an archive or a text on their own too. Nothing says where a picture ends, so one found
  cut, whole and with something after it stays if any of those forms is listed. This search runs
  with the rule off too.
- The command list of `pipeline.mjs commands` did not change: the variable needs nothing of a host.

### What the plan got wrong

- It backed criterion 11 with a case on the release note. The release edits that text, so the case
  would break then; the review reads it instead.
- The old `evidence-check` guard copies the scripts it needs by name and does not know the new one, so
  most of its cases fail in the replay, not only the one on the settings' message.

### Outstanding

Nothing here runs on GitHub: this repository has no stage that takes pictures.

## Review record

Written by the session that built the plan, from the reports of four fresh Claude Code
subagents on Opus (`opus`): one of the whole change, three of the fixes to it, each of the
fixes the one before had led to. Node v22, git 2.43.0, Linux x86_64, in a Claude Code cloud
session.

Subagent tokens: 179,731, 178,796, 155,569 and 169,894.

### Checks re-run

By the last reviewer, on the work before the rebase: `picture-lists` (30 cases),
`evidence-check` (32), `find-secrets` (82) and `pipeline` (497), all passed. It also ran the
check of `main` and of this branch on about 72,000 made-up files, with pictures, archives and
texts one after another. This branch kept no secret, and no picture no list names, that an
earlier version stopped.

By this session, after the rebase: the full self-check, these four guards, `set-up-project`,
`take-version` and the replay below. The self-check on the commit that merges is the pull
request's required check.

### Tests changed

- `guards/evidence-check.test.js`: replay `guards/evidence-check.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/set-up-project.test.js`: replay `guards/set-up-project.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- `guards/take-version.test.js`: replay `guards/take-version.test.js`: fails — its main-branch version fails on this branch's code (exit 1)

The first copies the scripts it runs by name and lacked the new one; the other two expected
the settings setup wrote before.

### Found

Public exposure: all four reviewers read the diff for private material: none.

Search guidance: `user-docs.mjs check` passes, with two warnings on settings this repository
does not set. The changed page keeps its title, description and links: nothing to fix.

1. A picture packed as base64 was missed when its slashes were escaped, when a word or
   another file followed on the next line, or right after a padded run — fixed, with cases.
   The regular expression that looked for such data also overflowed its stack on some
   megabytes; a loop replaced it.
2. A picture and an archive are known by their first bytes only, so a secret in the lines
   after one was not looked at — fixed: each line after is looked at too.
3. A listed picture went when a word or a line of dashes followed it — fixed.
4. Playwright's trace viewer and many pages hold a picture of one pixel, which left them
   out — fixed: a GIF or PNG of one pixel, under 200 bytes, counts as none.
5. The names too short to cover were worked out twice, and one message contradicted another —
   fixed.
6. A test allowed to keep its video matched any folder on the path of a file — fixed: only
   the folder that holds the video, or its `attachments/`. The guide says so.
7. The guide did not name `attachments/` or the pictures of a failed `toHaveScreenshot`, and
   the release note claimed too much for the warning — fixed.
8. Many pictures that begin alike took minutes — fixed: each is hashed once.
9. An exception that matches nothing is not reported — kept: a file left out is named with
   its folder, and a test that passes may have no video.
10. EPS, PPM and a PDF with something before its header count as text — kept: no test tool
    was found that writes them.
11. A JPEG whose slashes are written as an HTML entity inside a JSON escape is missed —
    kept: two escapes of one character, one in the other, is rare.
12. A coloured log packed as base64 right after an archive without padding, on the next
    line, is no longer a reason to leave the file out — kept: the same log alone was never
    looked into, and leaving out what cannot be read there would also leave out files that
    end in a line of dashes.
13. Two details of the search have no case of their own, the limit on a line's length and a
    character cut by a line's end — kept: the reviewer saw no difference without them. The
    third it named has a case now.

### Outstanding disposition

This repository has no stage that takes pictures, so the rule has run only on what a real
Playwright wrote here. Its first run on GitHub is in a project that installs the release and
turns it on.

### Learnings routed

FW-161 holds the decision, and FW-159 says what it changes. The operator guide says what a
helper must do. No other durable change.

### Merged because

Every finding of the four reviews is answered above, the last review found nothing that had
to change before the merge, and the case and the comment added since are its own.
