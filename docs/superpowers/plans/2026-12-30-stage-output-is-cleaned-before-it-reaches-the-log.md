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
| `guards/evidence-check.test.js` | **adapts** — its scratch project also gets `log-filter.mjs`, which `pipeline.mjs` starts |
| `guards/picture-lists.test.js` | **adapts** — the same, since the plan it merges after added it |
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

## Handover report

**Built.** Tasks 1 to 5. `scripts/log-filter.mjs` stands between a script and the log;
`runWithCleanLog` in `scripts/pipeline.mjs` starts it for every script whose output goes to the
log. The patterns stay in `find-secrets.mjs`, whose findings now carry their text. The operator
guide, the user documentation, the decision and the release note say so.

**Decided while building, beyond the plan:**

- Settings that cannot be read stop no script. The filter says so and removes every secret, those
  marked as no password included; the search of evidence still fails the stage for them.
- A long secret broken over lines as base64 is removed piece by piece.
- A private key's lines are removed one by one after its first line.
- When something was removed, a last line in the log says what and from how many lines.
- `runWithCleanLog` is in `pipeline.mjs`, which starts the filter and does not import it, since
  guards copy that script alone.
- `guards/evidence-check.test.js` **adapts**: its list of installed scripts gains the filter.

**Checked** (Linux x86_64, node v22, git 2.43):

- `log-filter`: 87 cases; `evidence-check` 30, `find-secrets` and `known-keys` as before.
- What Playwright 1.63.0 prints with its list, line, dot and GitHub reporters, plain and with
  colours, through `pipeline.mjs run end-to-end` with `CI=true`. Seven tests that type a password into
  an element that refuses it, fail a check of a filled code and password field, call a slow address
  from a signed-in browser with a token and a header, and print the browser's cookies and page
  reports: 20 to 26 lines with a planted value without the filter, none with it. Four tests that pass,
  fail twice and skip, with nothing secret: the same output with and without the filter, but for
  times.
- Speed: 0.05 to 0.25 milliseconds a line on 2,000 to 10,000 lines of plain, JSON and quoted output,
  of output between failed calls, and after 2,000 values were learned. Each quoted line inside a
  list of cookies that is still open takes about 3, and up to 40 where the lines are 2,000 long. A script without output takes about a tenth of a
  second longer.

**After the first review**, these changed, each with a case in `guards/log-filter.test.js`:

- A short code is no longer put back when the lines before it read as holding a secret.
- A value where a workflow command has its name, or one that holds `::`, is removed.
- A private key's header takes only key material with it: long runs of base64, its named fields,
  one last short run and its checksum.
- Only a line that leaves something open is searched with those after it, and a line is compared
  only with the learned values that may stand in it. Lines in JSON took 2.4 milliseconds before.
- The filter ignores SIGINT, SIGTERM and SIGHUP and ends with the script, so a cancelled job's
  cleanup finishes.
- Text after a cookie on its line stays; both values of a cookie's difference go, in the search of
  evidence too; held lines keep their own line ends.

**After the second review**, again each with a case:

- Values are removed the longest first, whichever way they are known, and are looked for in the line
  as it was printed: one that stands inside another no longer leaves the rest of it.
- On an unquoted cookie line, only plain words, counts and times at its end stay.
- An `<input` printed an attribute a line is held to its end.
- What follows a private key's end on its line is cleaned, and a key in colour is removed.
- A value that spans a workflow command's name is removed.
- A line is searched with a failed call before it only when it can end one.
- The filter keeps its files in `$RUNNER_TEMP` where there is one, which GitHub's runner empties.

**After the third review**, each with a case:

- A header whose values are in a list, one a line, is cleaned for every header name searched for.
- The lines a value is read with are no longer cut short.
- What follows the quote that closes a header stays, and is read for another header: a sign-in
  header in quotes on a command line is found now too, in the search of evidence as well.
- A second private key on the line where the first ends is removed.

**After the fourth and fifth, of the last fixes:** a line is read in time that grows with its length
(500 different secrets on one line, and a notice stands for it), and a cookie after a long value in
quotes is removed.

**Limits, in the operator guide:** a value printed before anything shows it is secret; the output of
the three scripts whose answers `pipeline.mjs` reads itself; other steps of a workflow.

**Left for the review and the merge:** the plan merges after two others, one of which changes
`find-secrets.mjs` and `pipeline.mjs`. The decision's number may change then.

## Review record

Written by the session that built the plan, from the reports of six fresh Claude Code
subagents on Opus (`opus`): one of the whole change, four of the fixes, each of the fixes the
one before had led to, and one of the change joined with the two plans it merges after. Node
v22, git 2.43.0, Linux x86_64, in a Claude Code cloud session.

Subagent tokens: 157,923, 168,863, 160,629, 128,380, 126,929 and 162,317.

### Checks re-run

By the reviewers: the guards log-filter, find-secrets, known-keys, evidence-check, linked-start,
host-neutral, private-material, pipeline, stage-secrets-check, release-candidate and, on the
joined code, picture-lists; several hundred made-up lines through the filter before and after
each fix; 586 real files through the search, with one finding gained, a made-up key.

By this session: the full self-check passed on the change joined with the two others, before the
last fix; after it log-filter, 87 passed. The one on the commit that merges is the pull request's
required check.

What Playwright 1.63.0 prints was put through the filter again after each round of fixes: no
planted value left, and the output of tests with nothing secret unchanged.

### Tests changed

Neither changes what it expects; each copies the filter into its scratch project too:

- `guards/evidence-check.test.js`
- `guards/picture-lists.test.js`

### Found

Public exposure: all six reviewers read the diff for private material: none.

Search guidance: `user-docs.mjs check` names no page this plan changes. The page keeps its title,
description and links, and the paragraph stands under a heading that says what it holds: nothing
to fix.

1. A short code was put back when the lines before it read as holding a secret — fixed.
2. A value in the place of a workflow command's name, or across it, was printed — fixed.
3. A private key's header took ordinary lines with it, and a key in colour, or a second one on
   the line where the first ends, stayed — fixed.
4. Lines in JSON took 2.4 milliseconds each — fixed: 0.05 to 0.25. One long line of many
   headers took minutes — fixed: seconds, or a notice in its place.
5. A cancelled job ended the filter before the script had cleaned up — fixed.
6. The rest of a value stayed when another secret stood inside it — fixed.
7. A password in an element printed an attribute a line stayed — fixed.
8. Headers whose values stand in a list, several headers on one line, a sign-in header in quotes
   on a command line, and several cookies on one line were read in part — fixed.
9. A value found in two ways on one line was not remembered — fixed.
10. A job that is killed leaves the uncleaned summary on the disk — fixed where the runner has a
    folder of its own for a job, `$RUNNER_TEMP`, which it empties. Kept elsewhere.
11. What follows a cookie on its own line may go with it — kept: it errs on the safe side, and the
    guide says so.
12. `::set-output` and `::save-state` carry a cleaned value to later steps — kept, and in the
    guide: GitHub replaced both with files.
13. An annotation is read without the lines printed before it — kept: a test tool's own
    annotation holds them.
14. Rarer forms of a header, a key with a name before each line, and an element with `>` inside an
    attribute are printed — kept: the backlog item
    `log-filter-reads-the-rarer-forms-of-a-header`.
15. The plan's decision 12 names the function `runFiltered` — it is `runWithCleanLog`.

Each has a case but for 10's folder on a killed job, 11 to 13 and 15.

### Outstanding disposition

No manual check: nothing here has a screen. The filter first runs on GitHub in the first run after
this repository installs the release; until then a stage's run in the guard stands for it.

### Learnings routed

What crosses lines, and why the lists of openings are narrow, is said beside them in the filter,
where the next change to a pattern meets it. No other durable change.

### Merged because

Every finding of the six reviews is answered above. The last fix is the last reviewer's own, tried
in a copy, and three cases hold it.
