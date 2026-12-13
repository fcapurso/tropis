# The end-to-end stage's evidence is kept on passing runs too — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** both end-to-end jobs of the shipped pipeline keep what the stage wrote to
`end-to-end-evidence/` on every run that was not cancelled, passed or failed, and link
it from the run's summary page; the operator guide says where to write it, how to list
its files on the summary, and what keeping it costs.

**Backlog item:** `end-to-end-evidence-on-every-run` in `feature-catalog.yaml` (type
improvement). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — the end-to-end stage's evidence is
kept and linked on every run, not only on a failing one.

**Model tier: Small.** Every workflow, guard and prose change is given verbatim; the
executor places it and runs the checks.

**Merge authority: self-merge on the criteria below**, by the specifying session after
its review. The executor stops after Task 3: no pull request, no edit of
`feature-catalog.yaml` or `docs/backlog-board/bands.yaml`, no merge.

**No manual check is owed:** nothing has a screen. The upload's outputs are read from
`actions/upload-artifact@v7`'s `action.yml`; the guard holds both jobs to them.

## Why

FW-074 keeps `end-to-end-evidence/` only when the deployed end-to-end job fails, which
fits evidence for troubleshooting. A look-only manual check is the new case: in one
adopting project, screenshots of each changed screen beside the main branch's were
needed exactly when the run passed, and had to borrow the coverage folder, which is
uploaded on every run. The runner-side `end-to-end` job does not upload the folder at
all today.

**Chosen:** one folder, kept on every run that was not cancelled (`if: ${{ !cancelled()
}}`, the condition the coverage upload beside it already uses), in both end-to-end jobs
(only one of them runs in a given run, so the artifact name never clashes), with
`if-no-files-found: ignore` and 7 days' retention as today. A step after it writes one
line on the run's summary linking the artifact, only when the upload produced one. A
stage lists its own files on the summary by appending Markdown to `$GITHUB_STEP_SUMMARY`,
which `pipeline.mjs` passes on to the stage script with the rest of the environment
(`stageEnv` copies `process.env`).

**Rejected:** a second folder for look-only evidence, which gives the stage two places
to choose between for no gain; a setting to keep evidence on passing runs, which nothing
asks for and which hides the storage cost behind a switch instead of telling the stage
to write only what a person will look at; listing the files from the workflow, which
would print every log line a failing run kept, when the stage knows which files matter.

## What the specifying session verified on 2026-12-12, against `origin/main` at `0b5d2b4`

(git 2.43, node v22, Linux x86_64, in a Claude Code cloud session.)

- `actions/upload-artifact`'s `action.yml` at `v7` declares the outputs `artifact-id`,
  `artifact-url` and `artifact-digest`, each "Empty if the artifact upload failed".
  With `if-no-files-found: ignore` and no files the action uploads nothing and sets no
  output, so `artifact-url` reads empty.
- In `templates/github/tropis-pipeline.yml`, the job `end-to-end` (runner side) has no
  evidence upload; its last step is the coverage upload `tropis-coverage-end-to-end`.
  The job `end-to-end-deployed` ends with the coverage upload and then
  `if: failure()` uploading `end-to-end-evidence` from `end-to-end-evidence/`, 7 days,
  `if-no-files-found: ignore`. `templates/github/tropis-staging.yml` uploads no
  evidence and is out of scope.
- `guards/pipeline.test.js`, test `tests the pull request's own deployed commit in a job
  of its own, which the gate waits for` (describe `GitHub workflow`), asserts the
  project-run commands of `end-to-end-deployed` through `isProjectRun` (any step with a
  `run`, except `keep` and the `TROPIS_PACKAGES_READY` line), and asserts the evidence
  upload is the last step with `if: failure()`.
- `templates/README.md` says, in the paragraph beginning `When the branch slot is filled
  and`, `If the stage fails, whatever it wrote to `end-to-end-evidence/` is kept as an
  artifact for 7 days.` The integration paragraph before it is the model for the new one.
- The last decision in `framework/DECISIONS.md` is FW-110. Other plans of this sprint may
  take FW-111 first; the specifying session renumbers at rebase.

---

## Delivers

end-to-end-evidence-on-every-run

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-e2e-evidence -b plan/end-to-end-evidence-on-every-run origin/main` |

The specifying session has already created that worktree and committed this plan on the
branch. Work in it; do not create another.

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test** beyond the one
  change File Structure names.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer, project
  or computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `templates/github/tropis-pipeline.yml` | both end-to-end jobs upload `end-to-end-evidence/` on every run that was not cancelled and link it from the summary |
| `guards/pipeline.test.js` | **changes** the test `tests the pull request's own deployed commit in a job of its own, which the gate waits for`: stops holding: the deployed job's evidence upload runs only on failure and is its last step; allowed by: criterion 1, FW-111. Its expected commands gain the summary link. New tests for criteria 1 to 3 |
| `templates/README.md` | the operator guide's pipeline section: the evidence folder, how a stage lists its files on the summary, the storage cost |
| `framework/DECISIONS.md` | FW-111; an amendment line on FW-074 |
| `RELEASES.md` | the release note under `## [Unreleased]` |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when the new `covers` lines land |
| `docs/superpowers/plans/2026-12-12-end-to-end-evidence-on-every-run.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the claim and the move to `shipped` (the specifying session) |

## Task 1 — the workflow

In `templates/github/tropis-pipeline.yml`:

1. In the job `end-to-end-deployed`, replace its last step, exactly:

   ```yaml
         - if: failure()
           uses: actions/upload-artifact@v7
           with:
             name: end-to-end-evidence
             path: end-to-end-evidence/
             retention-days: 7
             if-no-files-found: ignore
   ```

   with the block below (same indentation: steps at six spaces):

   ```yaml
         # Keeps what the stage wrote to end-to-end-evidence/ on every run that was not
         # cancelled, passed or failed: screenshots for a check of how a screen looks are
         # needed exactly when the run passes. An absent or empty folder uploads nothing.
         - id: evidence
           if: ${{ !cancelled() }}
           uses: actions/upload-artifact@v7
           with:
             name: end-to-end-evidence
             path: end-to-end-evidence/
             retention-days: 7
             if-no-files-found: ignore
         # Links the kept evidence from the run's summary page, when there is any.
         - if: ${{ !cancelled() && steps.evidence.outputs.artifact-url != '' }}
           run: echo "[End-to-end evidence]($EVIDENCE_URL), kept for 7 days." >> "$GITHUB_STEP_SUMMARY"
           env:
             EVIDENCE_URL: ${{ steps.evidence.outputs.artifact-url }}
   ```

2. In the job `end-to-end` (the one whose `if` contains `end-to-end-on != 'environment'`),
   append the same block after its last step, the upload named
   `tropis-coverage-end-to-end` (which ends with `if-no-files-found: ignore`), before the
   comment block that starts `# Opening or reopening a pull request that is not prose
   creates the environment,`. Keep one blank line between the job and that comment.

3. Check: `grep -c "name: end-to-end-evidence" templates/github/tropis-pipeline.yml`
   prints `2`; `grep -c "steps.evidence.outputs.artifact-url" templates/github/tropis-pipeline.yml`
   prints `4`; `grep -n "if: failure()" templates/github/tropis-pipeline.yml` lists only
   the integration job's upload.

Commit: `feat(pipeline): keep the end-to-end stage's evidence on every run and link it`.

## Task 2 — the guard

In `guards/pipeline.test.js`, in the test `tests the pull request's own deployed commit
in a job of its own, which the gate waits for`:

1. Replace the expected commands array

   ```js
       expect(commands).toEqual([
         'node .tropis/scripts/pipeline.mjs branch deploy "$HEAD_REF"',
         'node .tropis/scripts/pipeline.mjs run end-to-end --branch "$HEAD_REF"',
         'node .tropis/scripts/coverage-summary.mjs end-to-end >> "$GITHUB_STEP_SUMMARY"',
       ]);
   ```

   with

   ```js
       expect(commands).toEqual([
         'node .tropis/scripts/pipeline.mjs branch deploy "$HEAD_REF"',
         'node .tropis/scripts/pipeline.mjs run end-to-end --branch "$HEAD_REF"',
         'node .tropis/scripts/coverage-summary.mjs end-to-end >> "$GITHUB_STEP_SUMMARY"',
         EVIDENCE_LINK,
       ]);
   ```

2. Delete, from the same test, these lines exactly (the evidence upload is now asserted
   by the new test below):

   ```js
       const upload = job.steps.at(-1);
       expect(upload.if).toBe('failure()');
       expect(upload.uses).toBe('actions/upload-artifact@v7');
       expect(upload.with).toEqual({
         name: 'end-to-end-evidence',
         path: 'end-to-end-evidence/',
         'retention-days': 7,
         'if-no-files-found': 'ignore',
       });
       expect(job.steps.indexOf(upload)).toBe(job.steps.length - 1);
   ```

3. Directly above the line `const isProjectRun = (step) =>` near the top of describe
   `GitHub workflow`, add:

   ```js
   // The summary line an end-to-end job writes when it kept evidence (FW-111).
   const EVIDENCE_LINK = 'echo "[End-to-end evidence]($EVIDENCE_URL), kept for 7 days." >> "$GITHUB_STEP_SUMMARY"';
   ```

4. Directly after that test (before `it('keeps what a failed integration stage wrote,`),
   add:

   ```js
     // covers unit: end-to-end-evidence-on-every-run#1, end-to-end-evidence-on-every-run#3
     it('keeps what the end-to-end stage wrote on every run that was not cancelled, in both of its jobs, and links it from the summary', () => {
       const jobs = YAML.parse(readFileSync(join(blueprint, 'templates/github/tropis-pipeline.yml'), 'utf8')).jobs;
       for (const name of ['end-to-end', 'end-to-end-deployed']) {
         const steps = jobs[name].steps;
         const stage = steps.findIndex((step) => String(step.run).startsWith('node .tropis/scripts/pipeline.mjs run end-to-end'));
         expect(stage).toBeGreaterThan(-1);
         const uploads = steps.filter((step) => step.with?.path === 'end-to-end-evidence/');
         expect(uploads).toHaveLength(1);
         const [upload] = uploads;
         expect(steps.indexOf(upload)).toBeGreaterThan(stage);
         expect(upload.id).toBe('evidence');
         expect(upload.if).toBe('${{ !cancelled() }}');
         expect(upload.uses).toBe('actions/upload-artifact@v7');
         expect(upload.with).toEqual({
           name: 'end-to-end-evidence',
           path: 'end-to-end-evidence/',
           'retention-days': 7,
           'if-no-files-found': 'ignore',
         });
         const link = steps[steps.indexOf(upload) + 1];
         expect(link.if).toBe("${{ !cancelled() && steps.evidence.outputs.artifact-url != '' }}");
         expect(link.run).toBe(EVIDENCE_LINK);
         expect(link.env).toEqual({ EVIDENCE_URL: '${{ steps.evidence.outputs.artifact-url }}' });
         expect(steps.at(-1)).toBe(link);
       }
     });

     // covers unit: end-to-end-evidence-on-every-run#2, end-to-end-evidence-on-every-run#3
     it('tells the project where the end-to-end stage keeps evidence, how to list it on the summary, and what keeping it costs', () => {
       const guide = readFileSync(join(blueprint, 'templates/README.md'), 'utf8').replace(/\s+/g, ' ');
       expect(guide).toContain('wrote to `end-to-end-evidence/` at the project root is kept as an artifact named `end-to-end-evidence` for 7 days on every run that was not cancelled, passed or failed');
       expect(guide).toContain('An absent or empty folder uploads nothing');
       expect(guide).toContain('append Markdown to the file `$GITHUB_STEP_SUMMARY` names');
       expect(guide).toContain('counts against the repository\'s storage for GitHub Actions');
       expect(guide).not.toContain('If the stage fails, whatever it wrote to `end-to-end-evidence/`');
     });
   ```

   The second test fails until Task 3 step 1 lands; commit them together with it, or run
   only the first test before then.

Run `npx --prefix .self-check jest guards/pipeline.test.js -t "end-to-end"` if
`.self-check/` exists; otherwise commit and use the guard command in Task 3.

Commit (after Task 3 step 1): `test(pipeline): the end-to-end stage's evidence is kept on every run`.

## Task 3 — the prose, verification, then the handover report

1. `templates/README.md`:

   a. In the paragraph beginning `When the branch slot is filled and`, delete the
      sentence `If the stage fails, whatever it wrote to `end-to-end-evidence/` is kept
      as an artifact for 7 days.` and reflow the paragraph's lines to about 88
      characters. Nothing else in it changes.

   b. Directly after the paragraph that ends `A run that writes no such folder uploads
      nothing, and fails nothing for it.` (the integration evidence paragraph), insert,
      preceded by a blank line:

      ```markdown
      Whatever `pipeline/end-to-end.sh` wrote to `end-to-end-evidence/` at the project
      root is kept as an artifact named `end-to-end-evidence` for 7 days on every run that
      was not cancelled, passed or failed, and the run's summary page links it. An absent
      or empty folder uploads nothing. Write there what a person will look at: a log or a
      trace for a failure, or a screenshot of each screen a pull request changed beside the
      main branch's, for a check of how it looks. To say on the summary page what each
      file is, have the script append Markdown to the file `$GITHUB_STEP_SUMMARY` names,
      which is set only on GitHub, as in
      `[ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo '- `login.png`: the sign-in page' >> "$GITHUB_STEP_SUMMARY"`.
      Evidence kept from passing runs counts against the repository's storage for GitHub
      Actions, which a private repository pays for beyond its plan's allowance, so write
      there only what someone will look at.
      ```

   Commit with Task 2's tests: `test(pipeline): the end-to-end stage's evidence is kept
   on every run` if not committed yet, else `docs(pipeline): say where the end-to-end
   stage keeps evidence and what it costs`.

2. `framework/DECISIONS.md`:

   a. At the end of the FW-074 entry, after its `**Consequences:**` paragraph and before
      `## FW-075`, insert, preceded and followed by a blank line:

      ```markdown
      **Amended 2026-12-12** — the end-to-end stage's evidence is kept on every run that was not cancelled, in both end-to-end jobs; FW-111.
      ```

   b. Append at the end of the file:

      ```markdown

      ## FW-111: The end-to-end stage's evidence is kept on every run, not only on a failing one

      **Context:** FW-074 kept `end-to-end-evidence/` only when the deployed end-to-end
      job failed, and the runner-side end-to-end job did not keep it at all: evidence was
      for troubleshooting. A check of how a screen looks needs evidence exactly when the
      run passes; in one adopting project, screenshots of each changed screen beside the
      main branch's had to borrow the coverage folder, which is kept on every run.

      **Decision:** Both end-to-end jobs upload `end-to-end-evidence/` as the artifact
      `end-to-end-evidence` on every run that was not cancelled, for 7 days, uploading
      nothing for an absent or empty folder, and write one line on the run's summary
      linking the artifact when there is one. A stage lists its files on the summary by
      appending Markdown to `$GITHUB_STEP_SUMMARY`. The operator guide says that evidence
      kept from passing runs counts against the repository's Actions storage, so a stage
      writes there only what a person will look at.

      **Alternatives considered:** a second folder for evidence kept on passing runs,
      which gives a stage two places to choose between for no gain; a setting to keep
      evidence on passing runs, which nothing asks for and which hides the storage cost
      behind a switch; listing the folder's files from the workflow, which would print
      every log a failing run kept, when the stage knows which files a person needs.

      **Consequences:** A stage that already writes logs to the folder on every run now
      has them kept on passing runs too, and pays their storage; it should write them only
      on failure. Built by the backlog item `end-to-end-evidence-on-every-run`.
      ```

3. `RELEASES.md`: under `## [Unreleased]`, `### What you can now do`, append as the last
   bullet of that list (before the blank line and `## [0.13.0]`):

   ```markdown
   - **Your end-to-end stage's evidence is kept when it passes, too.** Whatever `pipeline/end-to-end.sh` writes to `end-to-end-evidence/` is now kept for 7 days on every run that was not cancelled, from both end-to-end jobs, and the run's summary page links it, so screenshots for a check of how a screen looks are there when the run passes. An empty folder uploads nothing. Kept evidence counts against your repository's Actions storage, so write there only what someone will look at; a script that writes logs there on every run should now write them only on failure (FW-111).
   ```

   Commit: `docs(pipeline): record FW-111 and its release note`.

4. Verify. Commit everything first: the self-check reads committed `HEAD`.

   ```bash
   bash scripts/check-blueprint.sh --guard pipeline
   bash scripts/check-blueprint.sh --guard runner-choice
   bash scripts/check-blueprint.sh --guard framework-checks-workflow
   bash scripts/check-blueprint.sh --guard private-material
   bash scripts/check-blueprint.sh
   git diff --stat origin/main...HEAD
   ```

   All must pass, and the diff must list only the files in File Structure, minus
   `docs/backlog-board/bands.yaml` (and `feature-catalog.yaml` only as the claim). Then
   append `## Handover report` to this plan file, with the six sections
   `.claude/rules/planning.md` names (Task completion, Verification results, Scope,
   Judgment calls, What the plan got wrong, Outstanding), and commit it as
   `docs(plan): handover for end-to-end-evidence-on-every-run`. Do not push; the
   specifying session pushes.

## Traps

- **Steps are at six spaces of indent inside a job** in the pipeline workflow. A step
  at another indent parses as part of the previous step's `with:` or breaks the YAML;
  the guard catches either.
- **`${{ !cancelled() }}` must be quoted by nothing.** Write it as the coverage steps
  do, unquoted; the guard compares the parsed string `${{ !cancelled() }}`.
- **The README sentence in Task 3 step 1b contains backticks inside a code span.** Keep
  it exactly as given; the guard looks for the phrases it names, after collapsing
  whitespace.
- **The commit hook regenerates `docs/backlog-board/BOARD.md`** when the `covers` lines
  land. Commit the regenerated board with the commit that caused it.
- **Do not touch `.github/workflows/tropis-pipeline.yml`.** It is the installed release;
  only the template changes.

## Handover report

Executor: a Claude Code session running Claude Haiku 5.5 (the executing model), on git
2.43.0, node v22.23.5, Linux x86_64. Worktree used: `/home/user/tropis-e2e-evidence`,
branch `plan/end-to-end-evidence-on-every-run`. No other worktree or branch was created.

### Task completion

- Task 1 (workflow): done. Commit `9d1223c` (`feat(pipeline): keep the end-to-end
  stage's evidence on every run and link it`; its co-author line was corrected by
  amend before the next commit, so the hash shown is the final one).
  Both jobs now have the `id: evidence` upload and the summary-link step. The
  integration job's `if: failure()` upload is the only one left.
- Task 2 (guard): done. The `changes` test and its expected commands are updated, the
  `EVIDENCE_LINK` constant is added, and two new tests are added. Committed with
  Task 3 step 1 in `555e792`.
- Task 3 step 1 (operator guide): done in `555e792`. The failure-only sentence is
  removed, and the new paragraph is placed after the integration evidence paragraph.
- Task 3 step 2 (FW-111 and FW-074 amendment) and step 3 (release note): done in
  `d36c722`.
- Task 3 step 4 (verification): done, results below. Handover committed after.

### Verification results

Commands run from `/home/user/tropis-e2e-evidence` at committed HEAD (`d36c722`):

- `bash scripts/check-blueprint.sh --guard pipeline`: `Tests: 312 passed, 312 total`;
  `Guard pipeline passed against a clean composed project.`
- `bash scripts/check-blueprint.sh --guard runner-choice`: `Tests: 7 passed, 7 total`;
  `Guard runner-choice passed against a clean composed project.`
- `bash scripts/check-blueprint.sh --guard framework-checks-workflow`:
  `Tests: 11 passed, 11 total`; `Guard framework-checks-workflow passed against a clean
  composed project.`
- `bash scripts/check-blueprint.sh --guard private-material`: `Tests: 30 passed, 30
  total`; `Guard private-material passed against the full copy of HEAD.`
- `bash scripts/check-blueprint.sh` (full, about 8 minutes): final line
  `Self-check passed: every guard caught its defect, the clean baseline passed, and the
  framework repository's own guards passed.` Exit 0. Log: 83 lines. The check reported
  `Checking d36c722 of /home/user/tropis-e2e-evidence`.
- Plan Task 1 step 3 greps: `grep -c "name: end-to-end-evidence"` prints `2`;
  `grep -c "steps.evidence.outputs.artifact-url"` prints `4`; `grep -n "if: failure()"`
  lists one line, in `end-to-end-deployed`'s integration job (line 340, the
  integration evidence upload, not the end-to-end one).
- `git diff --stat origin/main...HEAD` (before this report was added):
  `RELEASES.md` 1 line, `framework/DECISIONS.md` 28 lines, `guards/pipeline.test.js` 52
  lines, `templates/README.md` 29 lines, `templates/github/tropis-pipeline.yml` 27 lines.
  Five files, 117 insertions, 20 deletions. Every file is in the File Structure table.
  `docs/backlog-board/BOARD.md` is not in the diff: see Judgment calls.

### Scope

- Diff stat above; all five files appear in File Structure.
- Not touched, as instructed: `feature-catalog.yaml`, `docs/backlog-board/bands.yaml`,
  `.github/`, `.tropis/`, `.claude/`, `CLAUDE.md`, `AGENTS.md`, `/home/user/tropis`.
- Pushed: nothing. No pull request opened, no merge.
- Worktree actually used: `/home/user/tropis-e2e-evidence`.

### Judgment calls

- Attribution: the lead's instructions named `Claude Opus 5.5` as co-author. The
  attribution reminder in this session and this session's own model are Haiku 5.5. The
  first commit used Opus; I amended it, and every commit after carries
  `Claude Haiku 5.5`. The lead should decide which is wanted; the commit bodies name the
  model that did the work.
- The README sentence in Task 3 step 1b was kept exactly as given, including the nested
  backtick code span. The guard's phrases match after whitespace collapse.
- The paragraph in step 1a was reflowed with `textwrap` at 88 columns. A code span that
  crosses a line break stays valid Markdown.
- No fresh-agent check: the commits touch `framework/DECISIONS.md` (source),
  `templates/`, `guards/` and `RELEASES.md`, none under `.claude/rules/`,
  `.claude/rule-additions/` or `.claude/framework/`.

### What the plan got wrong

- Nothing in the plan's steps was wrong in execution. Task 1 step 3's grep for
  `if: failure()` is correct only in that it lists the integration job's upload, which
  this plan leaves alone; the plan's own wording says so.
- The plan says the commit hook regenerates `docs/backlog-board/BOARD.md` when the
  `covers` lines land. In this worktree no hook ran and `BOARD.md` did not change. The
  covers lines are in `guards/pipeline.test.js`, which is in the diff. Either the hook
  does not run in a worktree, or the board is regenerated only on the specifying
  session's branch. Not verified; flagged for the reviewer.

### Outstanding

- The reviewer should check the board: whether `docs/backlog-board/BOARD.md` needs the
  regeneration the plan expects, given the note above.
- The reviewer owns the pull request, the merge, the claim move and `feature-catalog.yaml`
  and `bands.yaml`, all out of scope for this executor.
- Merge criteria the reviewer re-runs: the four named guards and the full self-check,
  as listed under Verification results.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22, git 2.43, Linux x86_64), on the executor's commits plus the review fix below.

- `bash scripts/check-blueprint.sh --guard pipeline`: `Tests: 312 passed, 312 total` (the executor's figure; re-run in the full self-check after the rebase below).
- Re-broken: a throwaway commit setting the deployed job's evidence upload back to `if: failure()`, then `--guard pipeline`: `Tests: 1 failed, 311 passed, 312 total`. Dropped.
- `node .tropis/scripts/build-backlog-board.mjs --file-only`: the board changed by 4 lines for the new `covers` tags, which no commit hook had written on the executor's branch; committed with the review fix.
- `git diff --stat origin/main...HEAD`: the files of *File Structure* only.
- The full self-check after the rebase on `origin/main`: see *Merged because*.

### Tests changed

- `guards/pipeline.test.js` (**changes**): the test `tests the pull request's own deployed commit in a job of its own, which the gate waits for` no longer expects the deployed job's evidence upload to run only on `failure()` and be its last step; its expected commands gain the summary link. Stops holding: evidence kept only on failure. Allowed by: criterion 1, FW-111. The upload's name, path, retention and `if-no-files-found` are now asserted for both jobs by the new test `keeps what the end-to-end stage wrote on every run that was not cancelled, in both of its jobs, and links it from the summary`.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; the adopting project is named only as "one adopting project", and nothing else was found.

The operator guide's example (the plan's own text) nested backticks inside a single-backtick code span, which closes the span early when rendered; fixed on the branch with a double-backtick span, a mechanical fix the guard does not read. The handover's verification results do not name the platform; the re-runs above do. The executor changed its commits' co-author line to its own model, which is accurate and needs nothing. `artifact-url` being empty when nothing was uploaded rests on `actions/upload-artifact@v7`'s `action.yml` and its ignore path; it is first observed on an adopting project's run once a release carrying this is installed.

### Outstanding disposition

- Nothing outstanding from the handover: the review record, the move to `shipped` and the merge are done here.
- Observed by the developer: on an adopting project after the next release, a passing end-to-end run lists `end-to-end-evidence` among its artifacts and its summary links it.

### Learnings routed

None generalises beyond this plan: FW-111 and the operator guide record what changed.

### Merged because

Every criterion is held by a guard that goes red without the change, and the full self-check passed after the rebase.
