# Temporary notes that no longer apply are gone from the entry file and the guards — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `AGENTS.md` and `guards/pipeline.test.js` no longer tell a reader about
conditions that ended releases ago: the gotcha about a plan header field and release
0.7.1, the two sentences saying a gotcha was missed by two plans in a row, and the two
comments in the guard that call a permanent difference temporary.

**Backlog item:** `stale-temporary-text-is-removed` in `feature-catalog.yaml` (type
chore, two criteria).

**One plan:** what becomes true is one sentence: the entry file and the pipeline guard
say nothing about conditions that have ended.

**Model tier: Small.** Every edit is given verbatim.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped` and merges. Stop after Task 3: no pull
request, no review record, no edit of `feature-catalog.yaml`,
`docs/backlog-board/bands.yaml` or `docs/backlog-board/BOARD.md`, no merge.

**Manual check owed:** none. Nothing here has a screen.

**What the specifying session verified on 2026-12-20, against `origin/main` at `d054872`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `.tropis/installed.json` records `v0.16.1`. The installed `.tropis/scripts/plan-binding.js`
  reads a header field to the end of its paragraph, as the source does, so the gotcha
  that starts **A plan header field must sit on one line** describes a release this
  repository left long ago.
- `AGENTS.md` holds the sentence `Two plans in a row missed it.` once, in the gotcha
  about the integrity guard, and the sentence `Missed by two plans in a row.` once, at
  the end of the gotcha about `FRAMEWORK_ROOT`. Each records a count from the week the
  gotcha was written; the gotcha stands without it.
- In `guards/pipeline.test.js`, the test named `declares token permissions only on the
  jobs that ask GitHub, and the caller grants them` compares `templates/pipeline-caller.yml`
  with this repository's own `.github/workflows/pipeline.yml` after removing the sweep
  triggers and the pull request write from the template. Its two comments say the
  difference lasts until a release is installed. This repository installed such a
  release on 2026-12-10 and has run every release since; its caller still has neither,
  on purpose: `pipeline/` holds only `docs`, `prose.txt` and `unit.sh`, so there is no
  `pipeline/branch/`, no environment to sweep and no pull request to label. The
  normalisation is permanent and the code stays.
- No guard reads the removed sentences: a search of `guards/` and `scripts/` for
  `0.7.1`, `two plans in a row` and `release that labels` finds only the comment in
  `guards/pipeline.test.js` this plan rewords.

**Decided by the specifying session:**

1. **Both comments in that test are reworded, not only the second.** The item names
   "the comment about a release that labels stages"; the comment three lines above it,
   about a release whose pipeline sweeps, is the same stale claim about the same
   normalisation.
2. **No release note.** `AGENTS.md` is this repository's own entry file and no project
   receives it, and a comment in a guard changes nothing a project sees.
3. **Other mentions of 0.7.1 stay**: `RELEASES.md`, `framework/DECISIONS.md` and the
   backlog are history.

## Delivers

stale-temporary-text-is-removed

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-stale-text -b plan/stale-temporary-text-is-removed origin/main` |

## Global Constraints

- **Edit only the three files Tasks 1 to 3 name.** Touch nothing under `.claude/`,
  `.tropis/` or `.github/`.
- **Change no code in the guard**: only the two comments. Do not rename `asInstalled`
  or `withoutSweepTriggers`.
- **Do not rewrap the paragraphs of `AGENTS.md`** beyond what the edits below show.
- **This repository is public.** No home paths, hostnames, personal or computer names.

## Test levels

This repository has no test strategy page (the playbook the planning rule names is
absent here), so the levels are named from the pipeline stage it fills, `pipeline/unit.sh`.

- `unit`: `guards/pipeline.test.js` still passes with its comments reworded, run alone
  from committed `HEAD`.
- `integration`: the full self-check runs on the pull request as its required check,
  `pipeline / gate`.
- `sanity`, `end-to-end`, `by hand`: none; nothing is deployed and nothing has a screen.

## The change

### `AGENTS.md`

Edit 1. Replace

```
  lists `guards/framework-integrity.test.js`. Two plans in a row missed it. A file no
```

with

```
  lists `guards/framework-integrity.test.js`. A file no
```

Edit 2. Delete these four lines whole, leaving the bullet before and the bullet after
next to each other with no blank line between them:

```
- **A plan header field must sit on one line, until a release after 0.7.1 is
  installed.** The installed dispatch script reads only the first line of `Requires:`
  and drops the rest without saying so; the source in `scripts/plan-binding.js` reads a
  field to the end of its paragraph and refuses one that reads empty.
```

Edit 3. Replace

```
  composed project has its own, unfilled commands. Missed by two plans in a row.
```

with

```
  composed project has its own, unfilled commands.
```

### `guards/pipeline.test.js` — **adapts**: two comments; no expectation moves

In the test `declares token permissions only on the jobs that ask GitHub, and the
caller grants them`:

Edit 4. Replace

```
    // This repository's own caller adds the daily and by-hand triggers once it has
    // installed a release whose pipeline sweeps: an older one runs plan and gate for them.
```

with

```
    // This repository's own caller leaves out the daily and by-hand triggers: it has no
    // pipeline/branch/, so there is no environment for a sweep to remove.
```

Edit 5. Replace

```
    // Nor does it grant the label's write, or say why, until a release that labels is installed.
```

with

```
    // Nor does it grant the label's write, or say why: it creates no environment to label.
```

## Traps

- **The self-check reads committed content only.** Commit before running the guard.
- **`bash scripts/check-blueprint.sh --guard pipeline` installs its test tools into
  `.self-check/` the first time**, which takes a minute or two and needs the npm
  registry. That is not a failure.
- **This plan quotes the removed sentences**, so search `AGENTS.md` and the guard, as
  the checks below do, never the whole repository.

## File Structure

| File | Change |
|---|---|
| `AGENTS.md` | three edits: two sentences and one gotcha removed |
| `guards/pipeline.test.js` | **adapts** — two comments reworded; no code and no expectation moves |
| `feature-catalog.yaml` | the item's move to shipped, with its modules (the specifying session) |
| `docs/backlog-board/bands.yaml` | the item's seen status (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt (the specifying session) |
| `docs/superpowers/plans/2026-12-20-stale-temporary-text-is-removed.md` | this plan; the handover report; the review record |

Doc closeout: no durable change is warranted beyond the edits themselves. No rule,
framework document or command changes, so no fresh-agent check is owed; no decision was
taken between real alternatives; nothing a project is told changes.

## Tasks

### Task 1 — The entry file

Make edits 1, 2 and 3. Commit: `docs(entry-file): remove notes about ended conditions`.

### Task 2 — The guard's comments

Make edits 4 and 5. Commit: `test(pipeline): say why this repository's caller differs`.

### Task 3 — Verification and handover

Run each check from the worktree, after committing. When one fails, fix the edit it
names and run it again; if the guard itself fails, stop and hand back with its output.

1. `grep -c '0\.7\.1' AGENTS.md` prints `0`. Before the work it prints `1`.
2. `grep -ci 'two plans in a row' AGENTS.md` prints `0`. Before the work it prints `2`.
3. `grep -c 'A plan header field' AGENTS.md` prints `0`. Before the work it prints `1`.
4. `grep -c 'until a release that labels\|once it has' guards/pipeline.test.js` prints
   `0`. Before the work it prints `2`.
5. `grep -c 'it has no$\|it creates no environment to label' guards/pipeline.test.js`
   prints `2`. Before the work it prints `0`.
6. `git diff origin/main -- guards/pipeline.test.js | grep '^[+-]' | grep -v '^[+-][+-]' | grep -vc '^[+-] *//'`
   prints `0`: every changed line is a comment. A changed line of code makes it print
   more.
7. `git diff --stat origin/main -- AGENTS.md` ends `1 file changed, 2 insertions(+), 6 deletions(-)`.
8. `bash scripts/check-blueprint.sh --guard pipeline` ends
   `Guard pipeline passed against the export of HEAD.` A failure prints Jest's failing
   test names instead.
9. `git diff --stat origin/main...HEAD` lists only `AGENTS.md`,
   `guards/pipeline.test.js` and, after the report, this plan.

Then append `## Handover report` to this plan file with the six sections the planning
rule names (Task completion, Verification results, Scope, Judgment calls, What the plan
got wrong, Outstanding), each check with its command and actual output and the tool
versions and platform (`git --version`, `node --version`, `uname -sm`), never the
computer's name. Commit it, run checks 8 and 9 again on that commit, and push the
branch with `git push -u origin plan/stale-temporary-text-is-removed`.

## Handover report

### Task completion

- Task 1 done: commit `8488713` `docs(entry-file): remove notes about ended conditions` (edits 1 to 3 in `AGENTS.md`).
- Task 2 done: commit `e6c9b1b` `test(pipeline): say why this repository's caller differs` (edits 4 and 5 in `guards/pipeline.test.js`, comments only).
- Task 3 done: checks 1 to 9 run; this report appended and committed as its own commit; checks 8 and 9 run again on that commit; branch pushed.
- Stopped after Task 3 as the plan says: no pull request, no review record, no edit of `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` or `docs/backlog-board/BOARD.md`, no merge.

### Verification results

Environment: git 2.43.0, node v22.23.5, Linux x86_64 (`uname -sm`), a Claude Code cloud session. Worktree `/home/user/tropis-stale-text`, branch `plan/stale-temporary-text-is-removed` from `origin/main` at `5b2be54`.

1. `grep -c '0\.7\.1' AGENTS.md` printed `0` (was `1`).
2. `grep -ci 'two plans in a row' AGENTS.md` printed `0` (was `2`).
3. `grep -c 'A plan header field' AGENTS.md` printed `0` (was `1`).
4. `grep -c 'until a release that labels\|once it has' guards/pipeline.test.js` printed `0` (was `2`).
5. `grep -c 'it has no$\|it creates no environment to label' guards/pipeline.test.js` printed `2` (was `0`).
6. `git diff origin/main -- guards/pipeline.test.js | grep '^[+-]' | grep -v '^[+-][+-]' | grep -vc '^[+-] *//'` printed `0`.
7. `git diff --stat origin/main -- AGENTS.md` printed ` AGENTS.md | 8 ++------` and `1 file changed, 2 insertions(+), 6 deletions(-)`.
8. `bash scripts/check-blueprint.sh --guard pipeline` passed: `Tests: 362 passed, 362 total`, then `Guard pipeline passed against a clean composed project.` (exit 0). The plan's expected closing line was `Guard pipeline passed against the export of HEAD.`; the script printed the line above. See *What the plan got wrong*.
9. `git diff --stat origin/main...HEAD` (before this report) printed:
   ```
    AGENTS.md               | 8 ++------
    guards/pipeline.test.js | 6 +++---
    2 files changed, 5 insertions(+), 9 deletions(-)
   ```

Checks 8 and 9 were run again on the commit that carries this report; their output is in the session reply, not repeated here, since a report cannot name its own commit.

### Scope

Files changed on the branch: `AGENTS.md`, `guards/pipeline.test.js`, and this plan file (the report). Nothing under `.claude/`, `.tropis/` or `.github/` was touched. No code in the guard changed; `asInstalled` and `withoutSweepTriggers` keep their names. Paragraphs of `AGENTS.md` were not rewrapped beyond the edits.

### Judgment calls

- The worktree was created from `origin/main` as the Repositories table says. Local `main` was at `d054872` and `origin/main` at `5b2be54` (the backlog claim commit), so the worktree holds the claim too. Local `main` was not touched.
- The `npm --prefix .tropis ci` run in the worktree passed with 0 vulnerabilities; it was run before any other command, as instructed.
- Commit bodies carry the fresh-agent line as "not owed", since no rule, framework document or command changed, as the plan's doc closeout says.

### What the plan got wrong

- Check 8's expected closing line is `Guard pipeline passed against the export of HEAD.`, but `--guard pipeline` printed `Guard pipeline passed against a clean composed project.`. The guard passed (362 of 362). The plan's wording does not match the script's wording for this guard, so the expected text is stale in the plan, not a failure.
- The plan's "Before the work" counts were taken against `d054872`, not the `origin/main` the worktree starts from (`5b2be54`); the counts matched anyway.

### Outstanding

- Nothing from Tasks 1 to 3 is outstanding on the branch beyond the push.
- Left for the specifying session: the pull request, the review record, the backlog move to `shipped` in `feature-catalog.yaml`, `bands.yaml`, the rebuilt `BOARD.md`, and the merge.
- Local `/home/user/tropis` `main` is behind `origin/main` by the claim commit; not a concern for this plan but worth knowing before the next dispatch from that checkout.

## Review record

Reviewed by the specifying session at `0f6e685`, in a Claude Code cloud session: git
2.43.0, node v22.23.5, Linux x86_64. The executor was a Claude Code subagent on Claude
Haiku 5.5, the pick `dispatch.mjs` names for the Small tier.

### Checks re-run

- `git diff --stat origin/main...HEAD`: `3 files changed, 56 insertions(+), 9
  deletions(-)` — `AGENTS.md`, `guards/pipeline.test.js` and this plan, each in the File
  Structure table. The full diff was read.
- Checks 1 to 6, run again in the worktree: `0`, `0`, `0`, `0`, `2`, `0`, as the handover
  reports.
- `bash scripts/check-blueprint.sh --guard pipeline`: `Tests:       362 passed, 362
  total`, then `Guard pipeline passed against a clean composed project.`
- The handover's diagnosis of check 8 is right: `--guard` prints "against the export of
  HEAD" only for the framework repository's own guards and "against a clean composed
  project" for every other, `pipeline` among them. The plan named the wrong one of the
  two passing lines; the failing output still differs from both.
- The full self-check was not re-run: it is left to the pull request's required check,
  `pipeline / gate`, on the same commit.

### Found

Public exposure: the diff was read line by line for names, home paths, hostnames and
addresses: nothing. The handover names the worktree under the generic cloud home, which
the private-material guard allows on purpose.

Nothing else. The five edits are the plan's, verbatim; no line of code in the guard
changed, and the two bullets around the removed gotcha sit next to each other.

### Outstanding disposition

- *The pull request, the review record, the backlog move and the merge* — done by this
  session, here and in the shipping commit.
- *The main checkout's local `main` is behind `origin/main`* — dropped, no backlog item:
  a cloud session's only checkout sits on its assigned branch, and every worktree starts
  from `origin/main`.

### Learnings routed

None. The plan's wrong passing line for `--guard` is this plan author's slip on a
command whose two outputs the script itself prints plainly; one occurrence, no rule.

### Merged because

Both acceptance criteria hold on the branch: the 0.7.1 gotcha and the two "missed by two
plans" sentences are gone from `AGENTS.md`, and the guard's comments say why this
repository's caller differs while the normalisation code is unchanged and passes.

### Tests changed

- `guards/pipeline.test.js` — **adapts**. Its diff was read on its own: three comment
  lines replaced by three comment lines in one test. No code, no assertion and no
  expectation moves, and the suite still runs 362 tests, all passing.
