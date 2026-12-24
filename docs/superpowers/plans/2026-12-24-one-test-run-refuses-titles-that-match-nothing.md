# The one-test run asks the project's test tool which tests a title selects, before it deploys — Implementation Plan

**Goal:** someone who mistypes a test's title in the one-test run learns it before anything
is created or deployed.

**Backlog item:** `one-test-run-refuses-titles-that-match-nothing`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** covers-tags-count-in-a-projects-own-tooling-folder

## Why

Checked at `424834f`.

- `templates/github/tropis-one-test.yml` passes the title pattern only to
  `run end-to-end`, its last step but the evidence ones. `branch ready`, which creates and
  deploys, gets the file alone.
- `runCommand` in `scripts/pipeline.mjs` sets `TROPIS_TEST_TITLES` and checks nothing about it.
- Measured with @playwright/test 1.66.1 (node v22, Linux x86_64): a `--grep` that matches
  nothing exits 1, or exits 0 with `--pass-with-no-tests`. With `--list` it prints
  `Listing tests:` and `Total: 0 tests in 0 files` either way, so a script that only lists
  prints lines when nothing is selected. Each selected test is a line holding `›`. Without
  `--no-deps` a setup project's tests are listed beside the selected ones.

## Decisions

1. **The script is `pipeline/end-to-end-list.sh`**, beside `end-to-end.sh`. It gets what the
   stage gets, `TROPIS_TEST_FILE`, `TROPIS_TEST_TITLES` when a pattern was given, the
   project's secrets and the packages, but not `TROPIS_ENVIRONMENT` or `TROPIS_BRANCH`: no
   environment may exist yet, and one of those inherited from a shell is removed.
2. **`branch ready` calls it**, given `--file`, after its own refusals and the install and
   before `deployed.sh`, the label, `create.sh` and `deploy.sh`. It is called without a
   pattern too: a file that holds no test is the same mistake. `branch ready` takes
   `--titles <pattern>`, with the refusals `run end-to-end --titles` has.
3. **Nothing but blank lines, or a failing script, stops the run** with exit 1. The message
   names the file and the pattern, and what the script wrote to both streams goes to stderr,
   so the annotation a failing command ends with carries it to the run's page.
4. **The tests go to the log and the summary**, in the summary as an indented code block, so
   that a title with Markdown in it is shown as written. They are written before the deploy,
   so a run whose deploy fails still says what it was about to run.
5. **Without the script**, a run with a pattern prints one line saying that the titles were
   not checked before the deploy. A run without a pattern has no titles to check and prints
   nothing new.
6. **`run end-to-end` does not call it.** Run by hand, it deploys nothing, so the test tool's
   own answer comes as soon.
7. **FW-100 is amended.** The project's own tool answers, not a pattern matched against the
   file's text: titles are joined from groups and built by loops, each tool reads a pattern
   its own way, and a wrong refusal would stop a good run.

## Delivers

one-test-run-refuses-titles-that-match-nothing

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-one-test-titles -b plan/one-test-run-refuses-titles-that-match-nothing origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/`, `.tropis/` or the installed
  `.github/workflows/tropis-one-test.yml`.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- `guards/pipeline.test.js` holds the text `branch ready "$BRANCH" --file "$FILE"` in the
  workflow: add the titles after it.
- An empty bash array under `set -u` is an error in bash 3.2, which a self-hosted macOS
  runner has: keep the array of arguments non-empty.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: `branch ready` run in real git repositories with a stub `gh`, stub slot scripts and
  a stub list script, and the text of the workflow and the operator guide.
- `integration`, `end-to-end`: none. The run starts for real only on GitHub, in a project
  with a branch slot and an end-to-end stage, which this repository is not.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | `--titles` and the list script in `branch ready`, the command list |
| `templates/github/tropis-one-test.yml` | passes the titles to `branch ready` |
| `templates/one-test-caller.yml` | says that a pattern matching no test is refused first |
| `templates/README.md` | the operator guide's pipeline section, with the script for Playwright |
| `templates/optional-features.yaml` | taking the feature adds the script |
| `framework/DECISIONS.md` | FW-100 amended |
| `guards/pipeline.test.js` | **adapts** — new cases beside the ones it has |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-24-one-test-run-refuses-titles-that-match-nothing.md` | handover report, review record |

## Tasks

1. `branch ready --titles` and the list script, with their cases.
2. The workflow and its caller, with their case.
3. The operator guide, the optional feature, the decision, the release note.
4. Run the guide's script against a real Playwright project, for a pattern that matches, one
   that does not, and one that does not with `--pass-with-no-tests`.
5. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard pipeline` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh --guard optional-features` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| The guide's script, copied out of `templates/README.md`, in a Playwright project | prints one line per selected test; for a pattern that matches none, prints nothing to stdout or fails | prints a line for a pattern that matches none |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | a case reading what the script sees, a case that the guide shows it, and task 4 |
| 2 | cases with a script that prints nothing, blank lines, or fails, reading the message and that GitHub's label and no slot script ran |
| 3 | a case reading the summary, and one where the deploy then fails |
| 4 | cases without the script, with and without a pattern, comparing the output |
| 5 | the amendment |

Append a handover report to this file when the work is committed.

## Handover report

Written by the session that wrote the plan and built it. Git 2.43.0 and node v22 on Linux
x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 4 are done. Task 5 is this report; the review follows it.

### Verification results

- `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect, the
  clean baseline passed, and the framework repository's own guards passed.` It runs the
  `pipeline` and `optional-features` guards, so they were not run again alone.
- The guide's script, cut out of `templates/README.md` and run in a scratch project with
  @playwright/test 1.66.1, a setup project and a file of two tests: for `logs in` it printed
  the one test, without a pattern both, and never the setup project's. For `nope` it printed
  nothing to stdout, Playwright's `Error: No tests found.` to stderr, and exited 1; with
  `--pass-with-no-tests` added it printed nothing and exited 1. For a file with a syntax
  error it showed the error and exited 1.

### Scope

Only files in the File Structure table. Worktree: `../tropis-one-test-titles`.

### Judgment calls

- The line for a project without the script does not repeat the pattern, so that the summary
  cannot show it as Markdown.
- The heading above the listed tests is inside the code block too, for the same reason.

### What the plan got wrong

Nothing found.

### Outstanding

The run has not been started on GitHub: this repository has no branch slot and no end-to-end
stage, so the first real run is an adopter's.

## Review record

Written by the session that built the plan, from the report of one fresh Claude Code
subagent on Opus (claude-opus-5-6), which reviewed `6546bee`. Git 2.43.0 and node v22,
Linux x86_64, in a Claude Code cloud session. Subagent tokens: 122,468.

### Checks re-run

- By the reviewer: `bash scripts/check-blueprint.sh`, `Self-check passed: every guard caught
  its defect, the clean baseline passed, and the framework repository's own guards passed.`;
  the plan check, passes; the guide's script against real Playwright projects.
- It broke the code and the workflow in four places in a throwaway clone, and
  `--guard pipeline` failed for each: an inherited pattern kept, an empty answer accepted,
  the summary not indented, the workflow passing another option.
- After the fixes, by the builder: the `branch ready`, one-test and list script cases of
  `guards/pipeline.test.js`, 44 passed; the guide's script with the `list`, `json` and
  `junit` reporters configured, one line for a title that exists and exit 1 for one that does
  not. The pull request's required check runs the self-check over the fixes before anything
  merges.

### Found

Public exposure: the reviewer read the whole diff for names, home paths, hostnames,
addresses, session ids and links: nothing in the files.

1. The guide's Playwright script refused a title that exists where the project's
   configuration names only a `json` or custom reporter, because `--list` prints through the
   configured one — fixed: the script passes `--reporter=list`, and the guide says why.
2. A pattern with a backslash was shown with two — fixed: it is shown as typed, and the
   cases use such a pattern.
3. "Nothing else runs" in the guide had lost what it referred to — fixed.

The fixes are mechanical: one option the reviewer had tried, one quoting, one sentence.

### Outstanding disposition

The run's first start on GitHub is an adopter's: this repository has no branch slot and no
end-to-end stage. No backlog item, since nothing is left to build. No manual check is owed:
nothing has a screen. The decision amended in `framework/DECISIONS.md` tells no agent what
to do, so no fresh-agent check was run.

### Learnings routed

None generalises beyond what the operator guide now says.

### Merged because

The fresh review found the behaviour right, its three findings are fixed, and the checks
pass.

### Tests changed

- `guards/pipeline.test.js` — **adapts**: new cases, and two more expectations on the
  workflow step that gained the titles. No expectation it held moved.
