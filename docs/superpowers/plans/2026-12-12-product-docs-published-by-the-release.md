# A release publishes the product's user documentation — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a project's promote pipeline calls one shipped workflow,
`templates/github/tropis-docs.yml` (installed as `.github/workflows/tropis-docs.yml`),
after it has tagged a release. That workflow builds the tagged commit's user
documentation with `user-docs.mjs build` and hands the folder to the project's own
upload script, `pipeline/docs/publish.sh`. Where the project has none, or has turned
publishing off, the run says the documentation was built but not published. Tropis names
no host. A pull request or a push to the main branch builds nothing.

**Backlog item:** `product-docs-are-published-per-release` in `feature-catalog.yaml`,
criteria 3 and 9. FW-108 records the build; this plan adds FW-109. The first plan,
`docs/superpowers/plans/2026-12-12-product-docs-build-a-versioned-site.md`, merged as
PR 486: read its review records — they found that a clone without tags writes a
`versions.json` listing only the version being built.

**One plan:** what becomes true is one sentence — a release publishes the product's user
documentation through the project's own upload step.

**Model tier: Medium.** The script and workflow are specified by behaviour and checks, not
verbatim; the executor writes them against the existing code.

**Merge authority: parent review** by the specifying session. The executor stops after
Task 5: no pull request, no edit of `feature-catalog.yaml` or
`docs/backlog-board/bands.yaml`, no merge.

**No manual check is owed:** nothing new has a screen; the site itself was checked in the
first plan.

## What the specifying session verified on 2026-12-12, against `origin/main` at `5ece865`

(git 2.43, Node v22.23.5, Linux x86_64, in a Claude Code cloud session.)

- `scripts/user-docs.mjs` exists, with commands `preview` and `build`, exports `main`,
  `settingsOf`, `PARTS` (`all`, `publishing`, `migration`, `closeout`), `SKELETON`,
  `publishedVersions`, `publishedNotes`, `sidebarOf`, `titleOf`, and a CLI wrapper that
  awaits `main` and prints a `Refusal` as one `user-docs:` line with exit 1. `main(argv,
  root)` takes the project root as its second argument; tests call it directly.
- `build` reads tags with `git tag --list v*` and checks each tag's tree with
  `git cat-file -e <tag>^{tree}:docs/user/index.md`. It does not notice a shallow clone.
- `scripts/pipeline.mjs` has a private `stageEnv()` that copies the JSON object in
  `TROPIS_SECRETS` into the environment of a stage script, never overriding a variable
  already set and never passing `TROPIS_SECRETS` itself on. Stage scripts run from
  `pipeline/<stage>.sh`.
- `templates/github/` holds `tropis-pipeline.yml`, `tropis-framework-checks.yml`,
  `tropis-staging.yml`, `tropis-one-test.yml`. `scripts/set-up-project.sh` copies every
  `templates/github/*.yml` into `.github/workflows/`. `scripts/installed-files.js`
  lists the four in `SHIPPED_PATHS`.
- `guards/runner-choice.test.js` holds every job of the workflows in its `WORKFLOWS`
  list to one `runs-on` expression (`RUNS_ON` in that file). In
  `guards/framework-checks-workflow.test.js`, `SHIPPED` (near the end) holds every
  setup-node step to `package-manager-cache: ${{ runner.environment != 'self-hosted' }}`
  and any `cache` input to start with `${{ runner.environment != 'self-hosted' &&
  hashFiles(` (FW-107).
- `guards/installed-files.test.js`, test `includes the Tropis workflows when they exist,
  and no other workflow`, and `guards/set-up-project.test.js`, the `expected` list of the
  test that checks what setup installs, name the four shipped workflows.
- `guards/framework-integrity.test.js` fails on a backticked `.github/...` path with an
  extension in a framework document or command unless it exists in this tree or is in
  its exemption list, which already lists `.github/workflows/tropis-staging.yml`.
- `framework/workflow.md`, *Optional — release*, item 4 lists what the promote pipeline
  must do. `commands/release.md`, *Step 2 — Promote to production*, says what it does.
- The last decision in `framework/DECISIONS.md` is FW-108.

## Delivers

None.

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-docs-publishing -b plan/product-docs-published-by-the-release origin/main` |

## Traps

- **Run each guard with `bash scripts/check-blueprint.sh --guard <name>`**, which reads
  committed `HEAD`: commit before running it.
- **`fetch-depth: 0` is what brings the tags.** `actions/checkout` fetches one commit and
  no tags by default; with `fetch-depth: 0` it fetches all history and tags. Do not
  replace it with `fetch-tags` alone.
- **The npm cache key must use `hashFiles(`**, or the self-hosted guard in
  `guards/framework-checks-workflow.test.js` fails.
- **`main` returns a promise only for `preview`.** Keep `publish` synchronous, as `build`
  is.
- **This plan has no `Merges after` line on purpose.** The overlap check named this
  plan's own backlog item, which stays `building` until the third plan ships it, so the
  wait would never end. The developer approved removing it on 2026-12-12.

## Global Constraints

- **Edit the source, never the installed release.** Nothing under `.claude/`,
  `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md` changes.
- **Name no host** anywhere: not in code, workflow, prose or tests.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer, project
  or computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `scripts/user-docs.mjs` | new command `publish`; `build` refuses a shallow clone |
| `templates/github/tropis-docs.yml` | new: the workflow the promote pipeline calls |
| `scripts/installed-files.js` | `SHIPPED_PATHS` gains `.github/workflows/tropis-docs.yml` |
| `guards/user-docs.test.js` | **adapts**: new describes for `publish` and the shallow refusal; no existing expectation moves |
| `guards/runner-choice.test.js` | **adapts**: `WORKFLOWS` gains `tropis-docs` |
| `guards/framework-checks-workflow.test.js` | **adapts**: `SHIPPED` gains `tropis-docs.yml` |
| `guards/installed-files.test.js` | **adapts**: the test `includes the Tropis workflows when they exist, and no other workflow` writes and expects `tropis-docs.yml` too |
| `guards/set-up-project.test.js` | **adapts**: the installed list gains `.github/workflows/tropis-docs.yml` |
| `guards/framework-integrity.test.js` | **adapts**: the exemption list gains `.github/workflows/tropis-docs.yml` and `pipeline/docs/publish.sh` if either is backticked with its extension in a framework document or command |
| `framework/workflow.md` | *Optional — release*, item 4: the promote pipeline also calls `tropis-docs.yml` |
| `commands/release.md` | *Step 2*: says what the docs job does and whether it will publish |
| `templates/README.md` | the operator guide's user-documentation section: publishing |
| `framework/DECISIONS.md` | FW-109 |
| `RELEASES.md` | the note under `## [Unreleased]` |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when new `covers` tags land, or with `node .tropis/scripts/build-backlog-board.mjs --file-only` |
| `docs/superpowers/plans/2026-12-12-product-docs-published-by-the-release.md` | this plan; the handover report; the review record (the specifying session) |

## Criteria mapped to tests

| Criterion | Test |
|---|---|
| 3 (a release publishes once; nothing on a pull request or push) | `guards/user-docs.test.js`, describe `publish`; the workflow test in Task 2 (only `workflow_call`) |
| 9 (Tropis names no host; the project's step uploads; without it, "built but not published") | describe `publish` |

## Task 1 — `publish`, and the shallow refusal

In `scripts/user-docs.mjs`:

1. **`build` refuses a shallow clone**, before installing anything: when
   `git rev-parse --is-shallow-repository` prints `true`, refuse with a line that says the
   build needs the repository's whole history and tags, because the version picker lists
   every published version from the release tags, and that in GitHub Actions
   `actions/checkout` needs `fetch-depth: 0`.

2. **A new command, `publish --out <dir>`**, synchronous, returning an exit status:
   - Settings as `build` reads them. With `all` off: print the same "the user
     documentation is off … nothing was built" line `build` prints (reuse it), exit 0.
   - With `publishing` off: print `user-docs: publishing is off ("userDocs": { "off":
     ["publishing"] } in .tropis/project.json): the documentation was built but not
     published.`, exit 0.
   - Refuse when `<dir>` has no `versions.json` (nothing was built there).
   - With no `pipeline/docs/publish.sh` at the project root: print `user-docs: the
     documentation was built but not published: this project has no
     pipeline/docs/publish.sh. Add one that uploads the folder it is given to your host,
     keeping every earlier version's folder there.`, exit 0.
   - Otherwise run `bash pipeline/docs/publish.sh <absolute dir>` from the project root,
     stdio inherited, with the environment `pipeline.mjs` gives a stage: the JSON object
     in `TROPIS_SECRETS` copied in without overriding a set variable, and
     `TROPIS_SECRETS` itself removed; refuse on a malformed `TROPIS_SECRETS` as
     `stageEnv` does. Do not import from `pipeline.mjs` (it runs a CLI on import); write
     the same logic in `user-docs.mjs` with a comment naming `stageEnv` as its twin.
     Exit 0 with `user-docs: published <the versions directories present in dir> through
     pipeline/docs/publish.sh.` when it exits 0; otherwise refuse, naming its exit
     status.
   - Every line printed above that says what happened is also appended, as one
     paragraph, to the file named by `GITHUB_STEP_SUMMARY` when that variable is set.
   - Update the module comment's usage lines and its description to include `publish`
     and the shallow refusal, and the usage line in `main`'s refusal for an unknown
     command.

3. In `guards/user-docs.test.js`, add `describe('publish', …)`, each test building a
   throwaway project root under the system temp folder with `docs/user/index.md`, and a
   built folder holding `versions.json` and `1.0/index.html` (write them directly;
   VitePress is never run in the guards). Capture stdout as the existing test `with all
   off, build nothing and say so` does. Cases, each tagged
   `// covers unit: product-docs-are-published-per-release#9` (and `#3` on the first):
   - With `pipeline/docs/publish.sh` that writes its arguments and the value of a
     variable `HOST_TOKEN` to a file: it is run once with the absolute folder, sees
     `HOST_TOKEN` from `TROPIS_SECRETS='{"HOST_TOKEN":"t"}'`, does not see
     `TROPIS_SECRETS`, and the status is 0 with the `published` line.
   - With no script: status 0, the "built but not published … no pipeline/docs/publish.sh"
     line, and nothing else happens.
   - With `publishing` off and a script present: the script is not run, status 0, the
     "publishing is off" line.
   - A script that exits 3: `main` throws a refusal naming 3.
   - No `versions.json` in the folder: refuses.
   - `GITHUB_STEP_SUMMARY` set to a temp file: it receives the line.
   Set and restore `process.env` values around each test.
   Then add a test that `build` refuses a shallow clone: make a repository with two
   commits and `docs/user/index.md`, `git clone --depth 1 file://<repo> <clone>`, and
   expect `main(['build', '--out', <dir>, '--version', '1.0'], <clone>)` to throw a
   message containing `fetch-depth: 0`. Tag it `#3`.

Check: `bash scripts/check-blueprint.sh --guard user-docs` passes after committing. It
fails (prints a failing test name under `publish`) when the call to `publish.sh` is
commented out in a throwaway commit; drop that commit after.

Commit: `feat(docs): user-docs publish hands the built documentation to the project's upload script`.

## Task 2 — the workflow

Create `templates/github/tropis-docs.yml`:

- A header comment, in the style of `tropis-staging.yml`'s: Tropis's file, replaced on
  update; called by the project's promote pipeline after it has tagged a release, once
  per release; builds that commit's user documentation and publishes it through
  `pipeline/docs/publish.sh`; names no host; with no script, or publishing off, it says
  the documentation was built but not published. Copy the runner and cache comment lines
  of `tropis-staging.yml` that apply.
- `name: Tropis user documentation`, and `on: workflow_call` only, with inputs `commit`
  (string, required: the tagged commit, in full), `notes` (string, default
  `RELEASES.md`: the release notes file) and `node-version` (string, default `'22'`).
- One job, `docs`, with `runs-on` exactly the `RUNS_ON` expression of
  `guards/runner-choice.test.js`, and `concurrency: { group: tropis-docs-${{
  github.repository }}, cancel-in-progress: false }`. Steps:
  1. `actions/checkout@v7` with `ref: ${{ inputs.commit }}` and `fetch-depth: 0`.
  2. `actions/setup-node@v7` with `node-version: ${{ inputs.node-version }}`,
     `package-manager-cache: ${{ runner.environment != 'self-hosted' }}`, `cache: ${{
     runner.environment != 'self-hosted' && hashFiles('.tropis/docs-site/package-lock.json')
     != '' && 'npm' || '' }}`, `cache-dependency-path: .tropis/docs-site/package-lock.json`.
  3. `run: node .tropis/scripts/user-docs.mjs build --out "$RUNNER_TEMP/tropis-docs"
     --notes "${{ inputs.notes }}"`.
  4. `run: node .tropis/scripts/user-docs.mjs publish --out "$RUNNER_TEMP/tropis-docs"`,
     with `env: TROPIS_SECRETS: ${{ toJSON(secrets) }}`.
  With `all` off, `build` prints its line and builds nothing, and `publish` prints the
  same line: the job passes.

Add `'.github/workflows/tropis-docs.yml'` to `SHIPPED_PATHS` in
`scripts/installed-files.js`. In the guards: `WORKFLOWS` in `runner-choice.test.js` gains
`'tropis-docs'`; `SHIPPED` in `framework-checks-workflow.test.js` gains
`'tropis-docs.yml'`; the installed-files test writes `tropis-docs.yml` and expects
`.github/workflows/tropis-docs.yml` in its sorted list; the set-up-project test's list
gains `.github/workflows/tropis-docs.yml`.

Add to `guards/user-docs.test.js` one test, tagged `#3`, that parses
`templates/github/tropis-docs.yml` with the `yaml` package (as the other workflow guards
do) and asserts: the only trigger is `workflow_call`; the checkout has `fetch-depth: 0`;
the steps run `user-docs.mjs build` then `user-docs.mjs publish`, in that order, with the
same `--out`. And one, tagged `#3`, that no other file in `templates/github/` mentions
`user-docs.mjs`, so a pull request or push builds no documentation.

Check: `--guard` for `user-docs`, `runner-choice`, `framework-checks-workflow`,
`installed-files`, `set-up-project` each pass after committing.

Commit: `feat(docs): a shipped workflow builds and publishes the user documentation of a release`.

## Task 3 — what the release and the operator are told

1. `framework/workflow.md`, *Optional — release*, item 4 (*Step 2, promote to
   production*): after "publish the notes without the `Checked on staging` line;" add
   that it calls `.github/workflows/tropis-docs.yml` with the tagged commit once the tag
   is pushed, which builds the user documentation and publishes it through the project's
   `pipeline/docs/publish.sh`, unless the project has turned it off. Keep the sentence
   readable; one clause.
2. `commands/release.md`, *Step 2 — Promote to production*: in the paragraph that says
   what the promote pipeline does, add one sentence: it then publishes the user
   documentation through `tropis-docs.yml`. Then add a short paragraph: before printing,
   read `.tropis/project.json`'s `userDocs.off` and whether `pipeline/docs/publish.sh`
   exists, and say which of these holds — the documentation will be published; it will be
   built but not published, because the project has no `pipeline/docs/publish.sh` (and
   that adding one makes the next release publish); publishing is off; the documentation
   is off — and, where the promote pipeline (the promote trigger's workflow, if it can be
   read) does not call `tropis-docs.yml`, that it must, as the operator guide shows.
3. `templates/README.md`, section `## The product's user documentation`: after the
   paragraph about uploading the folder, add a paragraph on publishing: a release
   publishes it — the promote pipeline calls `.github/workflows/tropis-docs.yml` after
   pushing the tag, a job such as

   ```yaml
     docs:
       needs: <the job that pushes the tag>
       uses: ./.github/workflows/tropis-docs.yml
       secrets: inherit
       with:
         commit: <the tagged commit>
   ```

   (indented four spaces as a code block, like the guide's other examples); the job
   checks the commit out with its tags, builds it, and runs `pipeline/docs/publish.sh
   <folder>` with the repository's secrets as environment variables, as a stage script
   gets them; the script uploads the folder to the host the maintainer chose, adding to
   what is there; without the script, the run says the documentation was built but not
   published; nothing builds it on a pull request or a push, so it costs one job per
   release. Keep the guide's voice: short sentences, second person.
4. `framework/DECISIONS.md`: append FW-109, *A release publishes the user documentation
   through a shipped workflow and the project's own upload script*, in the format of
   FW-108: Context (FW-108 built it, the criterion asks a release to publish once, no
   host named, nothing per pull request); Decision (the workflow, the script, the
   built-but-not-published line, the shallow refusal); Alternatives considered (a host
   adapter shipped by Tropis, which names a host; publishing from the pipeline on every
   push to `main`, which builds on every merge and publishes unreleased pages; letting
   each project write its own build step, which leaves the version list and the tag fetch
   to each project to get right); Consequences (a project adds one job to its promote
   pipeline and one script; the build needs full history).
5. `RELEASES.md`, under `## [Unreleased]` → `### What you can now do`: one bullet, in the
   style of the bullets there: a release now publishes your user documentation; add a
   `docs` job to your promote pipeline and a `pipeline/docs/publish.sh` that uploads the
   folder; until then each release says it built the documentation but did not publish
   it (FW-109). If the section has a `### What to do by hand` list, add the same as a
   numbered step there; if it has none, add the heading `### What to do by hand` above
   `### What you can now do` with that one step.
6. `guards/framework-integrity.test.js`: if the text you wrote backticks
   `.github/workflows/tropis-docs.yml` or `pipeline/docs/publish.sh` in a framework
   document or command, add each to the exemption list beside
   `.github/workflows/tropis-staging.yml`, with a comment in the list's style. Run
   `--guard framework-integrity` to see whether it is needed.

Commit: `docs(release): the release and the operator guide say how the user documentation is published`.

## Task 4 — the whole check

Run `bash scripts/check-blueprint.sh` (about 8 minutes) on the committed head. It must
end `Self-check passed`. On a failure, read the log it names, fix, commit, and run the
failing guard alone, then the whole check once more. Then run
`node .tropis/scripts/build-backlog-board.mjs --file-only` after
`npm --prefix .tropis ci`; if `docs/backlog-board/BOARD.md` changed, commit it.

## Task 5 — handover report

Append `## Handover report` to this plan file with the six sections
`rules/planning.md` names (Task completion, Verification results with each command and
its output and the tool, version, OS and architecture, Scope with `git diff --stat
origin/main...HEAD` and the worktree path, Judgment calls, What the plan got wrong,
Outstanding), commit it, and run `bash scripts/check-blueprint.sh --guard user-docs` once
more on that commit. Stop there.

## Handover report

### Task completion

- **Task 1** — done, commit `65893e1`. `user-docs.mjs publish --out <dir>` and the
  shallow-clone refusal in `build`; `describe('publish', …)` with the six cases and the
  shallow-clone test in `guards/user-docs.test.js`. The commit hook regenerated
  `docs/backlog-board/BOARD.md` (criterion 9 now `unit`).
- **Task 2** — done, commit `629a11e`. `templates/github/tropis-docs.yml`; `SHIPPED_PATHS`,
  `WORKFLOWS`, `SHIPPED`, the installed-files and set-up-project lists; the two workflow
  tests in `guards/user-docs.test.js` (describe `the shipped workflow`).
- **Task 3** — done, commit `4a3554e`. `framework/workflow.md`, `commands/release.md`,
  `templates/README.md`, FW-109, `RELEASES.md` (a new `### What to do by hand` with step 1,
  and a bullet under `### What you can now do`), and the integrity exemption for
  `.github/workflows/tropis-docs.yml`.
- **Task 4** — done. Full self-check passed; the board rebuilt with no change.
- **Task 5** — this report.

### Verification results

All run with git 2.43.0 and Node v22.23.5 on Linux x86_64, in a Claude Code cloud session.

- `bash scripts/check-blueprint.sh --guard user-docs` on `65893e1`:
  `Tests: 21 passed, 21 total` / `Guard user-docs passed against a clean composed project.`
- Red check: a throwaway commit replacing the `spawnSync('bash', [PUBLISH_SCRIPT, dest], …)`
  call with `{ status: 0 }`, then the same guard:
  `● publish › runs pipeline/docs/publish.sh once with the folder and the secrets, never the payload`,
  `● publish › refuses, naming its status, when the script fails`,
  `Tests: 2 failed, 19 passed, 21 total` / `Guard user-docs FAILED against a clean composed project.`
  The throwaway commit was dropped with `git reset --hard HEAD~1`.
- On `629a11e`, `--guard` for each:
  `user-docs` 23 passed; `runner-choice` 7 passed; `framework-checks-workflow` 11 passed;
  `installed-files` 24 passed; `set-up-project` 29 passed — each `Guard <name> passed
  against a clean composed project.`
- `--guard framework-integrity` after Task 3's text, before the exemption: failed with
  `DECISIONS.md → .github/workflows/tropis-docs.yml`, `workflow.md → …`, `release.md → …`
  (backticked `pipeline/docs/publish.sh` was not flagged, so it is not exempted). After
  the exemption: `Tests: 1 passed, 1 total`.
- `bash scripts/check-blueprint.sh` on `4a3554e`: exit 0, ending `Self-check passed: every
  guard caught its defect, the clean baseline passed, and the framework repository's own
  guards passed.`
- `node .tropis/scripts/build-backlog-board.mjs --file-only`: no change to `BOARD.md`. It
  also printed that `plain-english-requests-reach-the-right-command` has no band and that
  `bands.yaml` still bands `self-hosted-runners-install-packages-fresh`; both predate this
  plan and `bands.yaml` is outside it.
- `bash scripts/check-blueprint.sh --guard user-docs` on this report's commit: see the
  reply to the dispatching session (run after committing it).

### Scope

Worktree: `/home/user/tropis-docs-publishing`, branch
`plan/product-docs-published-by-the-release`. `git diff --stat origin/main...HEAD` before
this report:

```
 RELEASES.md                              |   5 ++
 commands/release.md                      |  13 ++-
 docs/backlog-board/BOARD.md              |   4 +-
 framework/DECISIONS.md                   |  27 ++++++
 framework/workflow.md                    |   5 +-
 guards/framework-checks-workflow.test.js |   2 +-
 guards/framework-integrity.test.js       |   1 +
 guards/installed-files.test.js           |   2 +
 guards/runner-choice.test.js             |   2 +-
 guards/set-up-project.test.js            |   1 +
 guards/user-docs.test.js                 | 148 ++++++++++++++++++++++++++++++-
 scripts/installed-files.js               |   1 +
 scripts/user-docs.mjs                    |  95 ++++++++++++++++++--
 templates/README.md                      |  17 ++++
 templates/github/tropis-docs.yml         |  55 ++++++++++++
 15 files changed, 361 insertions(+), 17 deletions(-)
```

Every file is in the File Structure table; this plan file is added by this commit.

### Judgment calls

- `publish` runs before the check that `docs/user/index.md` exists: publishing needs only
  the built folder. With `publishing` off it says so before looking at `--out`.
- The refusal when `publish.sh` fails is also appended to `GITHUB_STEP_SUMMARY`, so the
  job summary says why nothing was published; the other lines appended are the off,
  publishing-off, no-script and published lines.
- The `published` line lists the version directories and `latest/` present in the
  folder, sorted, such as `published 1.0/, latest/ through pipeline/docs/publish.sh.`
- A malformed `TROPIS_SECRETS` refuses with `user-docs: TROPIS_SECRETS is not a JSON
  object.` (the `stageEnv` wording under this script's prefix).
- In `commands/release.md`, "Stop." moved from the end of the paragraph saying what the
  promote pipeline does to the end of the new paragraph, so the agent says which case
  holds before stopping.
- The workflow's npm cache comment says it is keyed on the generator's lock file rather
  than copying `tropis-staging.yml`'s line about the project's lock files, which does
  not apply; the installed-packages cache line was left out because the job keeps none.
- `SHIPPED` in `framework-checks-workflow.test.js` gained the file, not `workflows`, as
  the plan says: `workflows` feeds other describes about the pipeline's jobs.
- Source of the code: nothing outside this repository; `publishEnv` is written from
  `stageEnv` in `scripts/pipeline.mjs`, as the plan asks.

### What the plan got wrong

- Nothing untrue found. Task 3, item 6 was needed only for
  `.github/workflows/tropis-docs.yml`: the integrity guard does not check
  `pipeline/...` paths, so `pipeline/docs/publish.sh` needs no exemption.

### Outstanding

- Nothing ran the workflow on GitHub: it is exercised only by the YAML assertions in the
  guards. Its first real run is a project's first release after this ships.

## Review record

Reviewed by the specifying session (Claude Code, Opus 5.5, `claude-opus-5-5`), as the
plan's merge authority says, at `25367c4`. Git 2.43.0, Node v22.23.5, Linux x86_64, in a
Claude Code cloud session.

### Checks re-run

- Scope: `git diff --stat origin/main...HEAD` lists 16 files, each in the File Structure
  table.
- `bash scripts/check-blueprint.sh --guard <name>`: `user-docs`, `runner-choice` and
  `framework-checks-workflow` passed again after the fix below. The executor's full
  self-check on `4a3554e` passed; the fix changes only the workflow file those three
  guards read.

### Found

- `templates/github/tropis-docs.yml` spliced `${{ inputs.notes }}` into the build
  command, so a caller's input would run as shell code. Understood and mechanical: fixed
  on the branch by passing it through the environment, `NOTES`, as a commented step.
- Nothing else. `publish` honours `all` and `publishing`, refuses a folder with no
  `versions.json`, says "built but not published" without the script, and refuses
  naming the script's status; the operator guide's snippet passes `secrets: inherit`,
  which a called workflow needs to see the caller's secrets.

### Tests changed

- `guards/user-docs.test.js` adapts: adds the `publish` and shallow-clone cases and the
  two workflow cases; no earlier test changed.
- `guards/runner-choice.test.js`, `guards/framework-checks-workflow.test.js`,
  `guards/installed-files.test.js`, `guards/set-up-project.test.js` and
  `guards/framework-integrity.test.js` adapt: each lists the new workflow beside the
  shipped ones.

### Outstanding disposition

- The workflow has never run on GitHub. Accepted: its first run is a project's first
  release after this ships, and the guards pin its shape.

### Learnings routed

- No durable change beyond FW-109 and the operator guide. The overlap check naming a
  plan's own backlog item through an already merged sibling plan is noted for the
  developer, not filed here.

### Merged because

The publish step and its workflow do what criteria 3 and 9 ask, every guard passed, and
the one defect found was mechanical and fixed on the branch.
