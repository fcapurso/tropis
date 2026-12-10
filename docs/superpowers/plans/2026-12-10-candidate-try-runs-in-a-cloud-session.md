# A release candidate can be tried from a cloud session — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the try of a release candidate that `/release` runs on this repository runs in
a GitHub Actions workflow, so a session whose git connection refuses a tag push (a
Claude Code cloud session) can still start it, wait for it and record its result. The
workflow tags `origin/main`'s commit `vX.Y.Z-rc.N` with its own token, runs that tag's
`scripts/check-version.mjs` against this repository at that commit, and publishes the
verification-log entry as an artifact of the run; `/release` downloads it and records it
with one command.

**Backlog item:** `candidate-try-runs-in-a-cloud-session` in `feature-catalog.yaml`
(type bug). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — the release candidate's try no longer
needs a tag push from the session that releases.

**Model tier: Medium.** The script's new options, the workflow and the `/release` text
are given verbatim or nearly; the executor writes the code and the tests against the
existing test in `guards/release.test.js`.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check the `/release` change owes, moves the backlog item to `shipped` on
this branch and merges. Stop after Task 5. Do not open a pull request, edit
`feature-catalog.yaml` or merge.

**No manual check is owed:** nothing has a screen. The workflow cannot run before it is
on `main` (`workflow_dispatch` runs only workflows on the default branch), so its first
live run is the next release's try; the guards drive the script and read the workflow.

## Why

`.github/scripts/try-candidate.mjs` tags `origin/main`'s commit and pushes the tag with
`git push` before it tries anything. A Claude Code cloud session's git connection
refuses a tag push with HTTP 403, so the try never ran and 0.12.1 shipped untried. A
session there cannot create the tag another way either: creating it through the REST
API from the session was refused by the session's own permission check on 2026-12-10.
Running the try in CI with the workflow's token is the route that works for every
session, and it is how the release job in `.github/workflows/ci.yml` already tags.

## What the specifying session verified on 2026-12-10, against `origin/main` at `1db10bd`

- `.github/scripts/try-candidate.mjs` exports `nextCandidate(tags, version)`,
  `passed(output, status)`, `entry({ date, tag, commit, output, passed })`,
  `insertEntry(logText, entryText)` and `main(argv)`. `main` takes exactly one argument
  `X.Y.Z`; refuses a dirty checkout; fetches `origin --tags`; tags `origin/main`
  `v<version>-rc.<N>` (annotated), pushes the tag, clones the checkout twice into a
  temporary folder, checks out the tag in one and the commit as `main` in the other,
  runs `node <tag clone>/scripts/check-version.mjs <project clone>`, writes the entry
  into `docs/verification-log.md` and prints
  `try-candidate: <tag> passed|failed on this repository; the entry is in docs/verification-log.md`.
  Exit 0 pass, 1 fail or error, 2 usage.
- `guards/release.test.js`, `describe('try-candidate')` (around line 837), tests those
  functions and one end-to-end case against a bare `origin` with a fake
  `scripts/check-version.mjs`; `describeIf('this repository\'s /release')` (around line
  962) reads the `notes-file` fill-in of `.claude/commands/release.md` and expects it to
  name `.github/scripts/try-candidate.mjs`, `docs/verification-log.md` and
  `Tried on this repository`, and the script to exist.
- `.claude/commands/release.md` is this repository's own copy of `/release`; its
  `notes-file` fill-in (between `<!-- project-owned: begin notes-file` and the next
  `<!-- project-owned: end -->`) is project-owned and holds the paragraph that starts
  `Before the promote, once the version is worked out, try the candidate on this` and
  ends `On any other exit, show its line and stop.` It is editable (only
  `.claude/rules/**` and `.claude/framework/**` are denied).
- `scripts/check-version.mjs` installs the project clone's `.tropis` packages itself
  when the project has none, so the workflow needs no `npm ci`. It runs the self-check,
  which installs its own tools into `.self-check/`.
- `.github/workflows/ci.yml` (the release job) shows the shape to follow: `on:
  workflow_dispatch`, `permissions: contents: write`, a first step refusing a ref other
  than `main`, `actions/checkout@v7` with `fetch-depth: 0`, `actions/setup-node@v7` with
  `node-version: 22`, the bot's `user.name` and `user.email`.
- A workflow with only `workflow_dispatch` needs no entry in
  `.github/workflow-triggers.yaml` (`scripts/workflow-triggers.js` ignores manual
  events). `guards/workflow-triggers-check.test.js`, *this repository*, runs over every
  workflow here and must stay green.
- The self-check exports `HEAD` with `git archive`; `.github/` is in the export,
  `.claude/` is not (the `describeIf` runs on the full copy).

## Decided by the specifying session

1. **The try runs in CI, always.** One route for every session, local or cloud. The
   script keeps working locally (its tests run it so), but `/release` starts the
   workflow. The CI minutes are a self-check twice, once per release.
2. **The commit is pinned at dispatch.** `/release` passes `origin/main`'s full hash as
   input `commit`, read after it takes the hold; the script tags that commit, refusing
   one that is not `origin/main`'s head or an ancestor of it.
3. **`--entry <file>` writes the entry text to a file as well as into the log**, so the
   run can publish it; `--run <url>` names the run in the entry.
4. **`record <file>` inserts a downloaded entry into this checkout's log** and exits by
   the entry's result: 0 when its `- **Result:**` line is `pass`, 1 when it starts
   `fail`, 2 when the file is not an entry (no `### ` heading naming
   `Release candidate v…-rc.N`, or no result line). This keeps `/release`'s branching
   on exit 0 / 1 / other as it is today.
5. **`/release` dispatches the workflow.** Starting the try stays the one exception to
   "you never run a trigger", as tagging it was; the tag is made by the workflow now.

## Delivers

candidate-try-runs-in-a-cloud-session

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-candidate-cloud -b plan/candidate-try-runs-in-a-cloud-session origin/main` |

## Global Constraints

- **Edit the source and this repository's own files only.** Edit nothing under
  `.claude/` except `.claude/commands/release.md`'s `notes-file` fill-in, and nothing
  under `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan:** no API key, no cloud agent API.
- **Do not run the workflow, push a tag, or call GitHub** beyond `git fetch`/`git push`
  of this branch.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as in the backlog item)

1. The release candidate's try runs in a workflow started by hand, which tags
   origin/main's commit with its own token, tries that tag on this repository and
   publishes the verification-log entry with the run, so no session pushes a tag.
2. /release starts that workflow for the commit it holds, waits for the run, and records
   the run's entry in the verification log with one command, then goes on as before on
   pass or fail.
3. Tests cover the entry written to a file naming its run, the given commit tagged, and
   recording an entry from a file, passed and failed.

Tag each test that covers a criterion with a comment
`// covers unit: candidate-try-runs-in-a-cloud-session#<n>` (`integration` for a test
that runs git in a real repository, as the existing end-to-end case does). The catalog
guard refuses a criterion number past 3.

## File Structure

| Path | Change |
|---|---|
| `.github/scripts/try-candidate.mjs` | Modify: `--commit`, `--entry`, `--run`, `record` |
| `.github/workflows/try-candidate.yml` | Create: the workflow |
| `.claude/commands/release.md` | Modify: the `notes-file` fill-in's try paragraph |
| `guards/release.test.js` | **adapts**: new cases in `describe('try-candidate')`; the `describeIf` case also expects the workflow and `record` |
| `docs/backlog-board/BOARD.md` | Regenerated by the commit hook (criterion coverage) |

## Task 1 — the script

In `.github/scripts/try-candidate.mjs`:

- Usage becomes
  `usage: node .github/scripts/try-candidate.mjs <X.Y.Z> [--commit <hash>] [--entry <file>] [--run <url>]\n       node .github/scripts/try-candidate.mjs record <entry file>`
  (keep `USAGE` one constant). Unknown option, missing option value, or a version not
  `X.Y.Z`: print usage, exit 2.
- `--commit <hash>`: a full 40-hex hash. After the fetch, refuse with exit 1 and
  `try-candidate: <hash> is not on origin/main.` unless
  `git merge-base --is-ancestor <hash> origin/main` succeeds. Tag and try that commit in
  place of `origin/main`'s. Without `--commit`, behaviour is as today.
- `entry()` takes an optional `run`; when given, the Change line ends
  `` by `.github/scripts/try-candidate.mjs`, in <run> `` instead of
  `` by `.github/scripts/try-candidate.mjs` ``.
- `--entry <file>`: after writing the log, also write the entry text (exactly what
  `entry()` returned) to `<file>`.
- `record <file>`: export `recordEntry(logText, entryText)` returning
  `{ log, tag, passed }` or throwing `Error('<file> is not a release candidate entry')`
  — `tag` from the heading `### <date> — Release candidate <tag> taken by this
  repository (Setup)`, `passed` true for `- **Result:** pass`, false for a result line
  starting `- **Result:** fail`. `main(['record', file])` reads the file and the root's
  log (no clean-tree check), writes the log, prints
  `try-candidate: recorded <tag>, which passed|failed on this repository; the entry is in docs/verification-log.md`,
  exits 0 / 1. Unreadable file or not an entry: `try-candidate: <message>` on stderr,
  exit 2.
- Update the header comment: the script is run by `.github/workflows/try-candidate.yml`,
  and `record` puts the run's entry into the releasing checkout.

## Task 2 — the workflow

Create `.github/workflows/try-candidate.yml`:

```yaml
# This repository's try of a release candidate, which /release starts before its notes
# commit. It runs here rather than in the releasing session because it pushes a tag, and
# a Claude Code cloud session's git connection refuses a tag push. It tags the commit it
# is given v<version>-rc.<N> with this workflow's token, runs that tag's check-version
# against this repository at that commit, and publishes the verification-log entry as
# the artifact candidate-entry; /release records it with
# `node .github/scripts/try-candidate.mjs record <file>`. Started on main only:
#   gh workflow run try-candidate.yml --ref main -f version=<X.Y.Z> -f commit=<full hash>
name: Try a release candidate

on:
  workflow_dispatch:
    inputs:
      version:
        description: The version the release will take, X.Y.Z
        type: string
        required: true
      commit:
        description: The full hash of the commit on main to try
        type: string
        required: true

jobs:
  try:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - name: Candidates are tried from main only
        if: github.ref != 'refs/heads/main'
        run: |
          echo "Started on $GITHUB_REF. Start the try on main."
          exit 1
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v7
        with:
          node-version: 22
      - name: Tag the commit, try it on this repository, and write the entry
        env:
          VERSION: ${{ inputs.version }}
          COMMIT: ${{ inputs.commit }}
        run: |
          git config --global user.name "github-actions[bot]"
          git config --global user.email "41898282+github-actions[bot]@users.noreply.github.com"
          node .github/scripts/try-candidate.mjs "$VERSION" --commit "$COMMIT" \
            --entry "$RUNNER_TEMP/candidate-entry.md" \
            --run "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"
      - name: Show the entry
        if: always()
        run: |
          if [ -f "$RUNNER_TEMP/candidate-entry.md" ]; then
            cat "$RUNNER_TEMP/candidate-entry.md" >> "$GITHUB_STEP_SUMMARY"
          fi
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: candidate-entry
          path: ${{ runner.temp }}/candidate-entry.md
          if-no-files-found: ignore
```

Check `actions/upload-artifact`'s current major version (`grep -rn upload-artifact
.github templates` first; use the one already used in this repository if any, else
`@v4`). The global git identity is needed because the script's scratch clones commit
nothing but `check-version` commits in its own scratch copy.

## Task 3 — `/release`

In `.claude/commands/release.md`, `notes-file` fill-in, replace the paragraph from
`Before the promote, once the version is worked out, try the candidate on this` to
`On any other exit, show its line and stop.` with:

```
  Before the promote, once the version is worked out, try the candidate on this
  repository. Take the hold first (`node .tropis/scripts/merge-token.mjs take --hold`,
  unless Stage 1b already holds it), so nothing merges between the commit tried and the
  notes. Then start the try, which runs in CI because it pushes a tag and a cloud
  session's git connection refuses one:
  `gh workflow run try-candidate.yml --ref main -f version=<version> -f commit=<origin/main's full hash>`
  (where `gh workflow` is refused, `gh api -X POST repos/{owner}/{repo}/actions/workflows/try-candidate.yml/dispatches -f ref=main -f 'inputs[version]=<version>' -f 'inputs[commit]=<hash>'`).
  Starting it is the one trigger this command runs, an exception to "you never run a
  trigger" above: it tags the commit `v<version>-rc.<N>`, which marks what was tried
  and is never a release. Find its run with
  `gh run list --workflow try-candidate.yml --branch main --limit 1 --json databaseId,url`,
  wait for it with `node .tropis/scripts/main-status.mjs`-style patience (it runs the
  self-check twice; `gh run watch <id>` in the background), then
  `gh run download <id> -n candidate-entry -D <a new temporary folder>`. In the
  checkout where Stage 5 makes the notes commit (its worktree, where the main branch is
  gated), before writing the notes there, run
  `node .github/scripts/try-candidate.mjs record <that folder>/candidate-entry.md`: it
  writes the run's entry to `docs/verification-log.md`. On exit 0, add the line
  `Tried on this repository: v<version>-rc.<N>, passed` directly above the
  `Checked on staging` line, and commit the log entry with the notes: it is the one
  file besides the notes file that commit carries, and Stage 5's stop on any other file
  lets it through. On exit 1, show the entry's report, commit the log entry alone with
  the subject
  `docs(verification): candidate v<version>-rc.<N> failed on this repository`, land it
  as Stage 1b lands a README commit, give the hold back, and stop: the release waits for
  a fix, and the next try takes the next number. When the run has no artifact, or
  `record` exits otherwise, show the run's address and its failed step, give the hold
  back, and stop.
```

Drop the words "`node .tropis/scripts/main-status.mjs`-style patience (it runs the
self-check twice; `gh run watch <id>` in the background)" if you can say it shorter:
the point is that the agent waits in the background for a run of 10 to 20 minutes.
Keep every other sentence; keep the two-space indent of the fill-in.

## Task 4 — tests and verification

In `guards/release.test.js`, `describe('try-candidate')`:

- `entry()` with `run` ends the Change line `, in <run>`; without it, as before.
- `recordEntry`: a passing entry inserted first under `## Entries` gives
  `{ tag, passed: true }`; a failing one `passed: false`; text with no heading throws.
- End to end, in the existing bare-origin set-up (add a case or extend the existing one,
  keeping its assertions): `--commit <an earlier commit on main> --entry <file> --run
  https://example.invalid/runs/1` tags that commit (the remote tag's `^{}` line names
  it), writes the file whose text equals the log's new first entry and names the run;
  `--commit <a commit not on origin/main>` exits 1 with `is not on origin/main.` and
  pushes no tag; `record <file>` into a fresh copy of the log exits 0 for the passing
  entry and 1 for a failing one, and a file that is not an entry exits 2.
- `describeIf('this repository\'s /release')`: also expect the block to contain
  `try-candidate.yml` and `try-candidate.mjs record`, and
  `.github/workflows/try-candidate.yml` to exist.
- A case reading `.github/workflows/try-candidate.yml` (from the repository root, as the
  guard reads the script): `on` has only `workflow_dispatch` with inputs `version` and
  `commit`; the job grants `contents: write`; a step runs
  `.github/scripts/try-candidate.mjs` with `--commit`, `--entry` and `--run`; an
  `actions/upload-artifact` step uploads `candidate-entry` with `if: always()`.

Run `bash scripts/check-blueprint.sh --guard release` and
`bash scripts/check-blueprint.sh --guard workflow-triggers-check` after committing, then
the full `bash scripts/check-blueprint.sh`. Re-break once: make `--commit` ignored
(tag `origin/main`), run `--guard release`, record the failure count, drop the change.

## Task 5 — the handover report

Append `## Handover report` to this plan with its six sections: Task completion,
Verification results (each command, its output, and the tool, version, operating system
and architecture that ran it), Scope (`git diff --stat origin/main...HEAD` and the
worktree used), Judgment calls, What the plan got wrong, and Outstanding (fresh-agent
check of the `/release` change, move to shipped, merge). Name the source you worked
from, if any. Commit, re-run `--guard release`, and push the branch. Stop.

## Traps

- The guard runs in the export, where `.claude/` is absent: keep every
  `.claude/commands/release.md` assertion inside the `describeIf`.
- The end-to-end case runs real git and node; keep it under the existing `SLOW` timeout.
- `git tag` in the scratch test repository needs an identity: the existing case passes
  `GIT_CONFIG_GLOBAL`; do the same.
- `docs/verification-log.md` is export-ignored; the script reads it from the checkout
  root, which the tests build themselves.
- A YAML value with `: ` inside an unquoted string breaks the workflow; quote it.

## Handover report

### Task completion

Tasks 1 to 4 done in one commit (`feat(release): a release candidate is tried in a
workflow, so a cloud session can start it`): the script's `--commit`, `--entry`, `--run`
and `record`; `.github/workflows/try-candidate.yml`; the `/release` try paragraph; the
guard's new cases. Task 5 is this report. `docs/backlog-board/BOARD.md` was regenerated by
the commit hook.

### Verification results

Run with Node 22 and Jest through the self-check, on Linux x86_64.

- `bash scripts/check-blueprint.sh --guard release`: `Tests: 1 skipped, 106 passed, 107 total`; `Guard release passed against a clean composed project.`
- `bash scripts/check-blueprint.sh --guard workflow-triggers-check`: `Tests: 20 passed, 20 total`.
- `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- Re-break (`--commit` ignored, tagging `origin/main`): `--guard release` gave `Tests: 1 failed, 1 skipped, 105 passed, 107 total`. Change dropped.

### Scope

Files: `.claude/commands/release.md`, `.github/scripts/try-candidate.mjs`,
`.github/workflows/try-candidate.yml`, `docs/backlog-board/BOARD.md`,
`guards/release.test.js`, and this plan. Worktree: `../tropis-candidate-cloud`.

### Judgment calls

- `actions/upload-artifact@v7`, the version this repository's pipeline already uses, in
  place of the plan's fallback `@v4`.
- `--commit` must be a 40-hex hash; anything else is a usage error (exit 2).
- A repeated option is a usage error.
- The `/release` paragraph says "wait for it in the background (`gh run watch <id>`)"
  in place of the `main-status.mjs`-style wording.
- The new tests are tagged `#1` (workflow), `#3` (entry, record, tagging the given
  commit); no test is tagged `#2` since that criterion is the `/release` text, which the
  `describeIf` case reads.

### What the plan got wrong

Nothing that blocked. The `describeIf` case runs only on the self-check's full copy, so
`--guard release` alone does not exercise the new `/release` assertions; the full
self-check does. Named source: none; the code is written against this repository's own
script and the `ci.yml` release job's shape.

### Outstanding

Fresh-agent check of the `/release` change, move of the backlog item to `shipped`, and
merge, all for the specifying session. The workflow's first live run is the next release's
try.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22.23.5, git 2.43.0, Linux x86_64).

- `bash scripts/check-blueprint.sh --guard release`, after the review fixes: `Guard release passed against a clean composed project.`
- `bash scripts/check-blueprint.sh`, after the review fixes: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.` Its list shows `passed      release on the full copy of HEAD`, which is where the `/release` assertions run.
- Re-broken: a throwaway commit making `record` exit 0 for a failed entry, then `--guard release`: `Tests: 1 failed, 1 skipped, 105 passed, 107 total`. The commit was dropped. The executor's re-break of `--commit` (1 failed of 107) is in the handover.
- `git diff --stat origin/main...HEAD`: the File Structure files, the plan, and at the move to shipped `feature-catalog.yaml` and `docs/backlog-board/bands.yaml`.
- Fresh-agent check of the `/release` change: a read-only subagent on Claude Opus 5.5 (the container's standalone `claude` CLI is not signed in), Linux x86_64, given only an export of the branch plus its `.claude/` at a scratch path, told it was a probe to be discarded, and asked to run `/release`'s try for an invented 9.9.9 in a cloud session that refuses tag pushes. Its calls were reads of `release.md`, the workflow, the script, `ci.yml`, `workflow.md` and `merge-token.mjs`. It gave the intended sequence (hold, dispatch with `origin/main`'s hash, find the run, wait, download `candidate-entry`, `record` in the notes worktree) and said the tag is made and pushed by the workflow's job, never the session. It found what the change intended.

### Tests changed

- `guards/release.test.js` — **adapts**. Read on its own: new cases and new `expect` lines only (the workflow, `record`, the entry file, the given commit, the run title, and the `/release` text), plus a second id on an existing covers tag; no existing expectation moves.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; the tests use invented versions and `example.invalid`; nothing.

The fresh-agent check raised three points the review fixed on the branch, each mechanical:
- Finding the run with `--limit 1` could read another try's run as this one. The workflow now has `run-name: Try v<version> on <commit>`, and `/release` picks the run whose title names the hash. A guard case checks the run name and the `/release` wording.
- The script wrote the log before the published entry file, so a log it could not read would leave the run with no artifact. It now writes the entry file first.
- `/release` assumed a background wait survives; it now says how to wait on a wake where a session may not last.
The executor had tagged no test for criterion 2; the review added it to the `describeIf` case that reads the `/release` text.

Not changed: its other points are either about the probe copy (no `.tropis/`, no verification log, both export-ignored) or about `/release` outside the try (Stage 5's file stop is already lifted for the log by the same fill-in).

### Outstanding disposition

- The handover's Outstanding (fresh-agent check, move to shipped, merge): done here.
- The workflow cannot run before it is on `main`; its first live run is the next release's try. Filippo, or the session releasing, sees it then. No backlog item: a failure there stops the release with the run's address, as `/release` says.

### Learnings routed

None generalises: the refused tag push is specific to this repository's own release tooling, and the framework's release section already sends tagging to CI. No durable change.

### Merged because

The release guard goes red without `--commit` or `record`'s exit and green with them, the full self-check passes, the diff is the plan's, and a fresh agent followed the new `/release` route correctly.
