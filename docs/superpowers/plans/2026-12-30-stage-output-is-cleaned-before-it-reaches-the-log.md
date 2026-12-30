# A stage's output is cleaned of secrets on its way to the job log — Implementation Plan

**Goal:** reading a failed run's log, or giving it to someone, gives away no session and nothing
a test typed, because what a project's script prints passes a filter that removes them first.

**Backlog item:** `stage-output-is-cleaned-before-it-reaches-the-log`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** pictures-of-a-test-are-checked-as-they-are-taken, a-commit-that-adds-a-password-is-refused

## Why

Checked at `5b5cc69`.

- `scripts/pipeline.mjs` starts each script of a project with `stdio: 'inherit'` (`runScript`,
  `installPackages`, `frameworkChecks`), so its output goes straight to the log and nothing can
  read it first.
- GitHub hides only the values it holds as secrets, as they are written. A cookie, a one-time
  code, or a secret as a URL or base64 writes it passes.
- `scripts/find-secrets.mjs` finds all of these in one text, and answers with the kind only. A
  filter needs the text to take out.
- Playwright tells a typed value from its field only across lines: `waiting for
  getByLabel('Password')`, then some lines later `fill("…")`. So a filter that reads one line at a
  time, and knows nothing of the lines before, misses it.
- GitHub reads workflow commands from the same output. `::add-mask::<value>` makes it hide a value
  from then on; changed on its way, it hides nothing.

## Decisions

1. **The filter is a process of its own between the script and the log**, `log-filter.mjs`, started
   by `pipeline.mjs` for every script it runs with the log as its output: the stages, the deploys,
   the environment scripts, `install.sh` and the framework's own tests. `pipeline.mjs` starts its
   scripts synchronously, and stays so.
2. **It runs where `CI` is set**, as the search of evidence does. On a person's own computer the
   script keeps the terminal.
3. **One search, two answers.** `find-secrets.mjs` keeps its patterns and gains the text each
   finding stands on. `createSearch` keeps its answers, and a new function gives the filter what to
   remove, so the log and the evidence cannot disagree on what a secret looks like.
4. **Line by line, with the lines before as context.** A finished line is searched together with
   the last lines already printed, and printed at once. A line that names a value before what it is
   for (`value: '…'`, then `httpOnly`, as Node.js prints a cookie) waits for the end of its object,
   at most a second.
5. **What was found once is removed from then on**, in every written form, unless it is short or an
   ordinary word: a cookie printed first in a header is then also removed where nothing says it is
   one.
6. **After removing, the line is searched again. If anything is still found, the whole line is
   left out**, and says so with the kind. So is a line the filter crashes on, or longer than a
   megabyte. The filter never prints a line it could not finish.
7. **An annotation is read as the text it stands for**: `%0A` and the rest are undone, the lines
   cleaned, and written back. An unchanged annotation is printed as it was.
8. **`::add-mask::` passes unchanged where GitHub would obey it**, and its value is learned. Between
   `::stop-commands::` and its end GitHub does not obey it, so there it is cleaned like any line.
9. **The script's summary goes to a file of its own**, and reaches the run's summary only cleaned.
   So a filter that is stopped leaves nothing uncleaned there. The names of failed tests a script
   writes are cleaned the same way.
10. **Finding something changes no status.** The filter's exit status is the script's.
11. **The script's output goes to named pipes, read until the script itself ends.** What it wrote before
    that is read to the end, and a helper such as `tee` gets half a second to finish; what a process
    it left behind writes afterwards is not read. A pipe, not
    the socket Node.js gives a child, because `/dev/stderr` cannot be opened on a socket.
12. **It is not tied to a stage**: `runFiltered` takes any command, so
    `own-workflows-can-run-the-same-secret-checks` can use it.

## Delivers

stage-output-is-cleaned-before-it-reaches-the-log

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-log -b plan/stage-output-is-cleaned-before-it-reaches-the-log origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- Every secret in a test is made up, and is put together from parts where its whole would look
  like a real key to a scanner.
- Nothing names a project.
- Node.js alone: no package. It must run on Linux and macOS.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- GitHub sets `CI`, a container may not: the guards that run `pipeline.mjs` meet the filter only
  there. Run them once with `CI=true`.
- `guards/linked-start.test.js` starts every script that checks how it was started.
- An error's message can quote a line of the log: print its type and place only.
- The regular expressions are slow on much text: a line is searched with its context only where a
  line of the context could begin something that ends on it.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the filter on lines, on annotations and on masks; `pipeline.mjs run` in real git
  repositories with scripts that print, fail, write a summary and leave a process behind.
- `integration`, `end-to-end`: none. The log exists only on GitHub, in a project with such stages.
  The builder runs the filter once on what a real Playwright prints and reports it in the handover.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `scripts/log-filter.mjs` | new: the filter, and the process it runs in |
| `scripts/find-secrets.mjs` | each finding with its text; what to remove from a text |
| `scripts/known-keys.mjs` | the text of a found key, for the filter alone |
| `scripts/evidence-check.mjs` | its error for wrong settings is exported |
| `scripts/pipeline.mjs` | starts each script through the filter where `CI` is set |
| `scripts/installed-scripts.txt` | the script |
| `guards/log-filter.test.js` | new |
| `docs/playbooks/test-coverage.yaml` | the new files |
| `templates/README.md` | what is removed from the log, what is not, a process left behind |
| `docs/user/data-and-security.md` | what is removed from the log |
| `framework/DECISIONS.md` | a new decision; FW-159 names it |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2026-12-30-stage-output-is-cleaned-before-it-reaches-the-log.md` | handover report, review record |

## Tasks

1. `find-secrets.mjs` and `known-keys.mjs`: findings with their text. Their guards stay green
   unchanged.
2. `log-filter.mjs` with its cases.
3. `pipeline.mjs`, with cases through `pipeline.mjs run`.
4. The operator guide, the user documentation, the decision, the release note.
5. Run the filter on what a real Playwright prints, with its list and GitHub reporters: tests that
   type a password into a field that refuses it, fail with a filled password field, and call a slow
   address from a signed-in browser; and passing, failing and skipped tests with nothing secret.
6. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard log-filter`, and the same for `find-secrets`, `known-keys`, `evidence-check`, `linked-start`, `host-neutral` | all cases pass | names the failing case |
| `CI=true bash scripts/check-blueprint.sh --guard pipeline`, and the same for `stage-secrets-check`, `release-candidate` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| Task 5, with `CI=true` | no planted value in the output; the clean run's output is the same with and without the filter, but for times | a planted value, or another difference |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | cases for each kind in a line, unknown cookies and headers, an annotation with `%0A`, and the summary, through `pipeline.mjs run` |
| 2 | cases for a refused fill, a page report, a failed value check, and a token in an address |
| 3 | cases for a mask that passes unchanged and is learned, on both streams, and one GitHub would not obey |
| 4 | a case that reads a line while the script still runs; one that fails with the script's status and keeps counts, errors and names |
| 5 | a case whose script leaves a loop behind that prints forever, and ends with all the script printed |

Append a handover report to this file when the work is committed.
