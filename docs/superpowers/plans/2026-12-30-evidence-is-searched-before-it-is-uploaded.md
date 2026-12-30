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
- Nothing names a project.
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
| `guards/pipeline.test.js` | **changes** — stops holding: the evidence uploads' only condition is that the run was not cancelled, or that the stage failed; allowed by: criterion 10 |
| `guards/coverage.test.js` | **changes** — stops holding: the coverage upload's only condition is that the run was not cancelled; allowed by: criterion 10 |
| `guards/set-up-project.test.js` | **changes** — stops holding: setup writes `.tropis/project.json` only for a name, and nothing but the name; allowed by: criterion 7 |
| `guards/take-version.test.js` | **changes** — stops holding: the settings of a new project hold its name and nothing else; allowed by: criterion 7 |
| `RELEASES.md` | what to do by hand, what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry |
| `docs/superpowers/plans/2026-12-30-evidence-is-searched-before-it-is-uploaded.md` | handover report, review record |

## Tasks

1. `read-archive.mjs`, with its cases in `guards/evidence-check.test.js`, which already builds archives.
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
| `bash scripts/check-blueprint.sh --guard evidence-check`, and the same for `find-secrets`, `pipeline`, `coverage`, `set-up-project`, `take-version` | all cases pass | names the failing case |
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

## Handover report

**Built.** Tasks 1 to 6. `pipeline.mjs run <stage>` calls `scripts/evidence-check.mjs` after the
stage's script, whatever its status; it uses `find-secrets.mjs` for one text, `read-archive.mjs`
for zip, gzip and tar, and the kinds of `known-keys.mjs`, which another item put on the main
branch. The uploads of both workflows wait for `evidence=checked`. Setup and the update write the
first names that are no password. The operator guide, the user documentation, the decision and the
release note say so.

**Decided while building, beyond the plan:**

- The cases of `read-archive.mjs` are in `guards/evidence-check.test.js`, which builds archives
  anyway; the File Structure table says so now.
- `guards/take-version.test.js` **changes** instead of adapting: it held the exact settings of a
  new project, which now hold the list of names too.
- A key the project allows under `allowedKeys`, as made up or already replaced, is no hit in
  evidence or coverage either. Without that, a coverage page that shows the line would fail its
  stage for a value the project has already explained.
- Where a report with a recording is left out, its viewer's files go too and the run names them as
  one folder, `trace/`, instead of a line for each.
- A stage that wrote no folder at all still says `evidence=checked`, so a workflow can always ask.

**Checked** (Linux x86_64, node v22):

- `evidence-check`: 29 cases passed when this report was first written; `find-secrets`: 76;
  `coverage`: 24. The reviews added cases: 30 and 82 now.
- Each of the four planted cases fails when the check's refusal is switched off in a copy.
- What Playwright 1.63.0 wrote, through `pipeline.mjs run end-to-end` with `CI=true`. Tests that
  type a password into a field, into an element that cannot be typed into, and that call a slow
  address from a signed-in browser: the results folder and the HTML report, each with and without
  traces, are stopped, exit 1, nothing left, no value in the output. Tests that type nothing
  secret: results and report stay with their screenshots, exit 0; with traces on, the traces and
  the report that shows them are left out and named, and the stage passes. With
  `"recordings": true` those traces are opened and stopped for the cookie and header inside.
- No hit in the published code of three large packages (a compiler, a linter, a browser library),
  apart from the last one's own manual, whose examples type `password123`.

**Limits, in the operator guide:** a password or code that nothing shows was typed into a field for
one; a part of a JSON secret whose name does not say it is secret; a value a script changed in a way of its own; what a process still running writes after the stage;
pictures, videos and PDFs.

**Left for the review and the merge:** the plan merges after `a-stage-gets-only-the-secrets-it-names`,
which touches the same steps of the two workflows and `runCommand`. The search reads every secret of
the step's `TROPIS_SECRETS`, listed for the script or not, and that must stay so after the rebase.

## Review record

Written by the session that built the plan, from the reports of five fresh Claude Code
subagents on Opus (`opus`): one of the whole change, three of the fixes to it in turn, and
one of the change put on top of `a-stage-gets-only-the-secrets-it-names`, together with the
last fix.

Subagent tokens of the last three: 149,494, 131,163 and 221,954. Those of the first two were
not kept.

Node v22, git 2.43.0, Linux x86_64, in a Claude Code cloud session.

### Checks re-run

By the first reviewer, on the work and its handover report: `evidence-check` 29 passed,
`find-secrets` 76, `coverage` 24, `set-up-project` 31, `pipeline` 497, `take-version` 104;
the outputs of Playwright 1.63.0 the handover names, as it says; three passing tests of its
own. By the three reviewers of the fixes: the two new guards each time, real Playwright
runs that pass and that fail, planted secrets in each version beside the one before it, and
timings on long and hostile input.

By this session, on the commit rebased on the main branch:
the full self-check, "Self-check passed"; `criteria-covered.mjs check`, every criterion covered;
the outputs of real Playwright runs, those with a planted value stopped and the clean ones kept.
Two files the main branch gained in its last minutes, a review record and one line of another
guard, came after that self-check; the pull request's required check runs on them too.

The pull request's first run failed one case: the timed one of `find-secrets` took 20.2 seconds
on GitHub's busy runner, against a bound of 20. Its texts are a quarter as long now, about two
seconds here, with the same bound; with the quadratic pattern of finding 8 put back it takes 58.

### Tests changed

Each expectation that moved is one the plan names: an upload that waits for the search, and a
new project whose settings hold the first names that are no password. The main branch's version
of each fails on this code, as it should:

- replay `guards/pipeline.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- replay `guards/coverage.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- replay `guards/set-up-project.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
- replay `guards/take-version.test.js`: fails — its main-branch version fails on this branch's code (exit 1)

### Found

Public exposure: each reviewer read the diff and the commit messages for private material:
none. The first and the second advised a shorter wording for one line of the plan's
constraints, and it has it.

Search guidance: `user-docs.mjs check` reports no error, and two warnings about settings
this repository has not made. The two changed pages keep titles and descriptions that fit.

Of the whole change:

1. A passing test that fills in a password field stops Playwright's HTML report, and the
   release note led there without saying so — fixed: the guide has a function for the tests,
   and the release note says it.
2. Header pairs in indented JSON were missed — fixed, with cases.
3. `Set-Cookie` in printed Node.js and JSON output was missed — fixed, with cases.
4. `#user_pass`, `#pass` and `login-pw` were no password fields — fixed, with cases.
5. The first and last line of a key, and boilerplate of a JSON secret, counted as the
   secret — fixed, with cases.
6. Made-up passwords and fields that only name a secret were hits — fixed, with cases: a
   password that says it is made up, and a name such as "Password hint".
7. Content packed inside packed content was not opened — fixed, with cases.
8. The search was quadratic on blank lines — fixed, with a timed case. It reads about 2 MB a
   second; kept, since evidence is seldom larger than some tens of MB.
9. Without `TROPIS_SECRETS` the run did not say that values were not searched for — fixed,
   in the run, the guide and the release note.
10. A link that leads to itself failed the stage — fixed, with a case.
11. Base64 broken into lines, and one field of a JSON secret, were missed — fixed, with cases.
12. A short `x-api-key`, and a cookie or password given to `curl`, were missed — fixed, with
    cases.
13. A typed value with a quote in it was cut — fixed, with cases.
14. The guide's limits were not complete — fixed.

Of the first fixes:

15. "hint" or "label" anywhere in a field's attributes hid a password field — fixed, with
    cases.
16. The guide's function holds only while tests pass — fixed: the guide has a command that
    cleans the page report of a failed test.
17. The case for broken base64 passed without its code — fixed, and seen to fail without it.
18. Random letters passed as plain words — fixed: only a value that says it is made up does.
19. Nested names, lists and `dsn` in a JSON secret were missed, and `token_type` counted —
    fixed, with cases.
20. Options after the end of a `curl` command, "Pass mark" and `#boarding-pass` were false
    hits — fixed, with cases.
21. `#userPass`, `user[pass]`, "Access number", broken base64 in JSON or indented, `curl
    -bx=y`, `curl` over several lines and a value with `",` in it were missed — fixed, with
    cases.
22. A line of a secret that starts with `#` was not searched for — fixed.

Of the second fixes:

23. A JSON secret's password of lowercase letters alone was not searched for — fixed, with a
    case.
24. After the guide's command, a value printed by a failed `toHaveValue` passed — fixed, with
    cases, and the guide advises against such a check.
25. A host, a user or a scope beside a password in a JSON secret counted as secret — fixed,
    with cases.
26. `#pass input`, an unquoted `&` in a `curl` address, joined `curl` options, numeric values
    and names under `passwords` were missed; `#boardingPass` was a hit; a pattern was slow on
    underscores — fixed, with cases.
27. `test`, `short` or `123456` typed into a password field stops the stage — kept: nothing
    tells it from a real one, and the guide names `wrong-password-1` as a value that passes.

Of the third fixes:

28. Any failed check of an element whose name mentions a password counted as a typed
    password — fixed, with cases and a real failing run: only a failed check of the field's
    value does.
29. `password_login`, `login_pin` and `expiring_token` in a JSON secret were missed, and an
    address right under `secrets` was a hit — fixed, with cases.
30. `user` or `database` beside other names under `credentials` or `connectionStrings` is not
    searched for even when it holds the password — kept: there it nearly always holds a name,
    and a hit on a user name would push a project to stop the search for the whole secret.
31. `#testPass` was missed — fixed, with a case. `#PassField` with a capital first, `curl
    -sSfuuser:password` without a space and `curl https://a&other` are not read rightly —
    kept: rare.
32. A failed `expect(await field.inputValue())` prints the value with no field's name — kept:
    nothing shows it, and the guide advises against the check.
33. A field called `pinCode` may take a postal code — kept: it cannot be told apart, and a
    label such as "Postal code" is no hit.

Of the rebase and the last fix:

34. The two changes were found combined rightly: no line of either lost, each upload waits for
    the step that runs its stage, `stage-secrets.mjs write` keeps `id: stage`, and a secret the
    step was given but the script was not still stops the upload.
35. A failed `toHaveValue` with a message of its own passed after the fix to 28 — fixed, with a
    case and a real failing run.
36. Two steps of the release note contradicted each other for a workflow that is all a
    project's own — fixed there and in the guide, and a run whose stage was given no
    `TROPIS_SECRETS` now warns, with a case.
37. With a list of secrets, the search knows the secrets of the stage's step, not those only
    `install` or another step of the job received. The texts said "each secret the job has" —
    fixed in the guide, the user documentation and the decision. The behaviour is kept: giving
    the step the others would undo the list. The backlog item's fourth criterion keeps its
    words, written before the list existed.
38. A name in small letters was not matched by `*_EMAIL` — fixed, with a case.
39. `auth_host` and `token_expiry_ms` beside a password counted as secret — fixed, with a case.
40. An address right under a name in the plural, and a user two levels under `passwords`, are
    not searched for on their own — kept: rare, and the guide names the limit.


### Outstanding disposition

The check has not run on a real GitHub event. This repository installs the release after it is
cut, and has no end-to-end stage: its first pull request then shows the search of coverage.

### Learnings routed

What Playwright writes of a typed value, and where, is in the operator guide, since every
project that keeps its reports meets it. That a search of this kind is never complete, and
what it lets through, is in the decision and the guide. Nothing else outlasts the plan.

### Merged because

Each finding is answered above. The last fixes are the ones the reviewer tried or proposed,
each that changes what is found has a case, and the required check passed.
