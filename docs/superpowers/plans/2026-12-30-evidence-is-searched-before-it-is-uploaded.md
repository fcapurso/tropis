# No test evidence is uploaded before a check has searched it for secrets — Implementation Plan

**Goal:** a project can keep and share what its tests left behind without giving away a
password or a session with it, because the pipeline uploads only files a check has read and
found free of them.

**Backlog item:** `evidence-is-searched-before-it-is-uploaded`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** a-stage-gets-only-the-secrets-it-names, a-job-leaves-no-test-output-on-the-runner, a-known-key-in-a-pull-request-holds-the-merge

## Why

Checked at `1d85257`.

- `templates/github/tropis-pipeline.yml` and `templates/github/tropis-one-test.yml` upload
  `end-to-end-evidence/`, `integration-evidence/` and `coverage/<stage>/` as the stage left
  them. Nothing in `scripts/pipeline.mjs` reads those folders.
- `templates/README.md` suggests a trace as evidence for a failure.
- GitHub hides the values it knows in a job's log, not in a file the job uploads, and it never
  knows a session cookie or a one-time code.
- Measured with Playwright 1.63.0, node v22.24.0, Linux x86_64, with made-up values:
  - a trace is a zip of `*.trace` and `*.network` files, `resources/`, `attachments/`,
    `screencast/` and `src/`. A filled value is in `params.value` beside the field's selector,
    in the step's title, in the log line `fill("…")` and in the page snapshot as
    `__playwright_value_`; a cookie is in the network file as a header pair
    `{"name":"Cookie","value":"…"}` and in `cookies` lists;
  - an error about a field that cannot be typed into quotes the value: `- fill("…")`;
  - a request through a signed-in browser that times out prints `- cookie: <name>=<value>`;
  - `error-context.md` holds a page report with `- textbox "Password": <value>`;
  - the HTML report packs its data in `index.html` as `data:application/zip;base64,…`, with a
    title such as `Fill "<value>"` and a separate `getByLabel('Password')`; traces are zips in
    its `data/` folder, and its own scripts hold the bare words cookie, authorization and
    password many times.

## Decisions

1. **The check runs inside `pipeline.mjs run <stage>`**, after the stage's script, for sanity,
   unit, integration and end-to-end, whether the script passed or failed. A project with its
   own copy of the workflow has it as soon as it has the new script.
2. **The folder is moved aside before it is read, and only approved copies come back.** The
   stage's folder is renamed to a hidden name beside it; each approved file is written back from
   the bytes that were searched. So a check that is stopped halfway leaves nothing at the path
   an upload reads, also in a copied workflow whose upload has no condition. The copy moved
   aside is deleted at the end.
3. **The shipped uploads also wait for the check's word.** When it has finished with nothing
   found, `run` writes `evidence=checked` to the file `$GITHUB_OUTPUT` names, and each upload of
   evidence or coverage requires it. A stage that failed still has its evidence uploaded.
4. **On a hit, or when the check fails, both folders of the stage are removed and the stage
   fails**, with the script's own status when that failed too.
5. **Where `CI` is not set, nothing is moved or deleted.** On a person's own computer the
   evidence is theirs and nobody uploads it. The check still reads it, says what a run would
   leave out, and fails the stage on a hit, so a local run answers as the pipeline does.
6. **What a file is, is decided by its bytes**, not its name: a picture, video or PDF is kept
   and named as not searched; a zip, gzip or tar is opened, to any depth up to a limit; text is
   searched; any other binary is one the check cannot read, and is left out and named. A
   compressed file counts as read only when every byte of it belongs to an entry that was read:
   a gap, an encrypted entry or an unknown method leaves it out. A picture, video or PDF is
   still searched for the plain value of each secret, which costs nothing.
7. **Recordings are recognised by their content**: a trace, a network recording, a report
   folder or packed report with one of these inside, and a file of saved sign-ins or cookies.
   Without `"evidence": { "recordings": true }` in `.tropis/project.json` each is left out and
   named, and the stage does not fail for it. With it they are searched like any other file.
8. **Secrets are the entries of `TROPIS_SECRETS`**, each searched for in the written forms the
   item names and in HTML's escapes, whatever the alignment in base64. A name is marked as not
   a password in `"evidence": { "notPasswords": [...] }`, exactly or with a leading `*`. A value
   shorter than 6 characters is named and not searched for.
9. **The update writes the first list, `*_EMAIL`, `*_USER` and `*_HOST`**, on the take that
   first brings the check, when the project has none; setup writes the same list into a new
   project. A project with no list has every name searched.
10. **What was typed is collected first, from every file, recordings that are left out
    included**, then searched for in all the others. A field counts as one for a password or a
    code by its type, its autocomplete or its label. The log a stage prints is not a file it
    leaves behind: `stage-output-is-cleaned-before-it-reaches-the-log` cleans it with the
    search built here. Log files in the evidence folder are searched now.
11. **Known kinds of keys and tokens come from `scripts/known-keys.mjs`**, which
    `a-known-key-in-a-pull-request-holds-the-merge` adds, so that there is one list. That item
    was claimed first and changes `scripts/pipeline.mjs` too, so this plan merges after it. The
    shapes of a header, a cookie list and a typed value are here.
12. **A message never holds a value.** It names the file and the kind. A file's own name is
    searched first, and one that holds a secret is described by its folder. A crash prints the
    error's type and the script's line.

## Delivers

evidence-is-searched-before-it-is-uploaded

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-evidence -b plan/evidence-is-searched-before-it-is-uploaded origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/`, `.tropis/` or the installed
  `.github/workflows/tropis-pipeline.yml` and `tropis-one-test.yml`.
- Every secret in a test is made up, and is put together from parts where its whole would look
  like a real key to a scanner.
- Nothing names a project, or gives another reason for the work than the item's own value.
- Node.js alone: no package.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- Several guards copy `scripts/pipeline.mjs` alone into a scratch project. The search is
  imported only when a folder to search exists.
- `guards/coverage.test.js` and `guards/pipeline.test.js` hold the upload steps' conditions.
- `guards/linked-start.test.js` starts scripts that check how they were started: the new modules
  are libraries and start nothing.
- An error's message can quote what was searched for: catch, and print type and place only.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: the search on text and on files built in the test, the folder handling through
  `pipeline.mjs run` in real git repositories, the two workflows' text, the update, setup and the
  operator guide.
- `integration`, `end-to-end`: none. The upload happens only on GitHub, in a project with such
  stages, which this repository is not. The builder runs the check once on what a real
  Playwright wrote and reports it in the handover.
- `by hand`: none. Nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `scripts/evidence-check.mjs` | new: what a stage left, file by file, and the folder it comes back in |
| `scripts/find-secrets.mjs` | new: the search of one text |
| `scripts/read-archive.mjs` | new: zip, gzip and tar, read whole or not at all |
| `scripts/pipeline.mjs` | the check after a stage's script, the command list |
| `scripts/installed-scripts.txt` | the three scripts |
| `scripts/take-version.mjs` | writes the first list of names |
| `scripts/set-up-project.sh` | writes the same list |
| `templates/github/tropis-pipeline.yml` | the uploads wait for the check |
| `templates/github/tropis-one-test.yml` | the upload waits for the check |
| `templates/README.md` | the rule, the two settings, no trace suggested |
| `framework/DECISIONS.md` | a new decision; FW-074 and FW-111 amended |
| `docs/user/data-and-security.md` | what is checked before an upload |
| `docs/user/guides/maintainer.md` | the evidence choice names the check |
| `docs/playbooks/test-coverage.yaml` | the new scripts |
| `guards/evidence-check.test.js` | new |
| `guards/find-secrets.test.js` | new |
| `guards/read-archive.test.js` | new |
| `guards/pipeline.test.js` | **changes** — stops holding: the evidence uploads' only condition is that the run was not cancelled, or that the stage failed; allowed by: criterion 10 |
| `guards/coverage.test.js` | **changes** — stops holding: the coverage upload's only condition is that the run was not cancelled; allowed by: criterion 10 |
| `guards/set-up-project.test.js` | **changes** — stops holding: setup writes `.tropis/project.json` only for a name, and nothing but the name; allowed by: criterion 7 |
| `guards/take-version.test.js` | **adapts** — a case for the first list |
| `RELEASES.md` | what to do by hand, what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-30-evidence-is-searched-before-it-is-uploaded.md` | handover report, review record |

## Tasks

1. `read-archive.mjs`, with its cases.
2. `find-secrets.mjs`, with its cases.
3. `evidence-check.mjs` and its call in `pipeline.mjs`, with their cases.
4. The two workflows.
5. The update, setup, the operator guide, the user documentation, the decision, the release note.
6. Run the check on what a real Playwright wrote: reports with and without traces, of tests that
   fail as in *Why*, and of a passing test that types nothing secret.
7. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard read-archive`, and the same for `find-secrets`, `evidence-check`, `pipeline`, `coverage`, `set-up-project`, `take-version` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-30-evidence-is-searched-before-it-is-uploaded.md` | each old test fails on what its row says | prints `passes` for one |
| Task 6, with `CI=true` | each planted value is stopped and never printed; the passing test's report and screenshots stay | a planted value is in the folder that is left, or in the output |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | a case comparing the guide's words with the item's rule, and the cases of every kind of file |
| 2 | cases running each stage and the one-test options through `pipeline.mjs run`, and the workflows' text |
| 3 | a case for each kind of recording, refused, and allowed and then searched; one with a recording beside a planted secret; the release note |
| 4 | a case for each written form, header and token, in text, in archives and in a packed report |
| 5 | cases with a value typed in a recording and found in the page report and a log file |
| 6 | the headers' cases without a value, a script with the bare words, and coverage with both |
| 7 | cases for marked, unmarked and short names, and for the update and setup |
| 8 | a case reading what the run names |
| 9 | cases for a hit, a crash and a placeholder, reading folder, status and message |
| 10 | cases that stop the check halfway and that make it throw with the value in the message, and the workflows' conditions |
| 11 | the workflows' cases on names, paths and days |
| 12 | a case on the guide's text |
| 13 | the four planted cases, through `pipeline.mjs run` |

Append a handover report to this file when the work is committed.
