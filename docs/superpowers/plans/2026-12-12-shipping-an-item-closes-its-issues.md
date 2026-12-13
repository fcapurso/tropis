# Shipping a backlog item closes the issues it answers — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a backlog item can name the issues it answers in a new optional field,
`issues`; `/idea` and `/feature` ask for the number when the item comes from an issue;
the session that opens a pull request shipping the item puts `Closes #<n>` for each of
them in its description, as a new script prints them; and the pipeline refuses a pull
request that moves an item with issues to `shipped` without closing each one, naming the
missing issue. An item with no `issues` is handled exactly as before.

**Backlog item:** `shipping-an-item-closes-its-issues` in `feature-catalog.yaml` (type
feature, five criteria). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — shipping a backlog item closes the
issues it names.

**Model tier: Medium.** The behaviour, the interfaces and the checks are specified; the
executor writes the script and the tests against the repository's own code.

**Merge authority: self-merge on the criteria below**, by the specifying session after
its review. The executor stops after Task 6: no pull request, no edit of
`feature-catalog.yaml` or `docs/backlog-board/bands.yaml`, no merge.

**Merges after:** end-to-end-evidence-on-every-run, branch-environment-net-cannot-fail-silently, release-tags-cannot-move, stage-failures-are-annotated

**No manual check is owed:** nothing has a screen.

## Why

Raised from a project's flush (the comment above the backlog item). Nothing ties a
backlog item raised from a GitHub issue to that issue, so the issue stays open after the
work ships unless someone remembers to close it. The catalog's optional `externalRef`
holds a tracker link, but nothing reads it.

**Chosen:**

- **A new optional field `issues`**, a list of issue numbers on the project's own
  repository, rather than reading `externalRef`: `externalRef` is one free-form link to
  any tracker, and a number is what GitHub's closing keyword takes.
- **What closes is decided by the move to `shipped`.** The issues a pull request must
  close are those of every backlog item whose `status` is not `shipped` in
  `feature-catalog.yaml` at the pull request's base and is `shipped` at its head. That is
  exactly the event "shipping an item", and it needs no reading of plan files: the claim
  pull request, which adds the plan and moves the item to `building`, owes nothing, and
  the plan's own pull request owes the lines once it commits the move to `shipped`
  (workflow.md, *Delivering a backlog item*, step 4, says the move is committed on the
  plan's branch before the pull request is set to merge).
- **The check is a step of its own in the pipeline's plan job**, `issues`, after the
  `framework` step. It runs `node .tropis/scripts/closing-issues.mjs check` only on a
  pull request event and only where the framework step ran (the framework step's
  `npm --prefix .tropis ci` installs the `yaml` package the script needs). It reads the
  pull request's **current** description through `gh api` with the job's token, never
  the event payload: a re-run of a failed job replays the original event, so after the
  description is fixed the payload would still hold the old one. It asks GitHub nothing
  when no item moved to `shipped` names an issue, so a project that never uses `issues`
  sees no change and no extra call.
- **Its failure counts as the framework checks failing.** The plan job's output
  `framework-result` and the in-job `gate` step read a combined outcome: failure if the
  `issues` step failed, otherwise the framework step's outcome. So stage jobs do not
  start, the gate holds, and the required check `pipeline / gate` is red, through the
  paths that already exist for a failed framework check.
- **The framework step itself is left alone.** `guards/pipeline.test.js` pins that the
  framework step carries no `GH_TOKEN`, because it runs the project's own
  `pipeline/framework.sh`; the `issues` step runs only the framework's script.

**Rejected:**

- **Checking in `auto-merge.mjs`.** It covers only one of the routes a session sets
  auto-merge by (workflow.md tells sessions to run `gh pr merge --auto` where they can),
  and a person merging on GitHub passes no script at all.
- **Checking in the `plan` step**, which already has `GH_TOKEN`. It runs before
  `npm --prefix .tropis ci`, so `yaml` is not installed there (`scripts/load-yaml.mjs`
  exits 1 when it is missing), and `pipeline.mjs` parses no YAML.
- **Adding `edited` to the pull request events the pipeline starts on**, so that fixing
  the description re-runs the check. Every title or description edit would then start a
  full run; this project counts CI minutes. The failure line says to re-run the run.
- **Writing the lines into the squash commit's body through `auto-merge.mjs`.** GitHub
  links and closes issues from the pull request's description, and the check reads the
  description; a second place to keep in step is a second thing to forget.
- **Closing issues from `paperwork.mjs land`'s pull request automatically.** Shipping
  through the paperwork queue is rare (a move waiting on something only the main branch
  can show). The check still guards it, and its failure line says what to add; the
  decision record says so.

## What the specifying session verified on 2026-12-12, against `origin/main` at `0b5d2b4`

(git 2.43, node v22, Linux x86_64, in a Claude Code cloud session.)

- GitHub's documentation, *Linking a pull request to an issue*
  (docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue):
  the keywords are close, closes, closed, fix, fixes, fixed, resolve, resolves,
  resolved; same-repository syntax is the keyword, then `#` and the number, as in
  `Closes #10`; each issue needs its own keyword; the keywords are read from the pull
  request's description, and only when the pull request targets the default branch;
  merging it then closes the issues.
- Nothing in `scripts/`, `guards/`, `commands/`, `framework/`, `rules/` or `templates/`
  reads a catalog key named `issues`; the only places naming `externalRef` are
  `templates/catalog.yaml` (its OPTIONAL block, last line `# externalRef   A tracker
  link, if the project uses one.`) and `feature-catalog.yaml`. No guard refuses unknown
  catalog keys.
- `guards/catalog-entries.test.js` reads the project's real catalog; its describe
  `catalog invariants` holds the tests `writes shelved only as true` and `shelves only an
  idea or a shaped entry`, after which comes `gives a spike no modules`. Its header
  comment lists the invariants it holds.
- `templates/github/tropis-pipeline.yml`, job `plan`: steps in order `actions/checkout`
  (fetch-depth 0), `sweep`, `actions/setup-node`, `plan`, `keep`, `kept`, an unnamed
  step setting `TROPIS_PACKAGES_READY`, `framework`, `gate`, `runner`, `host`. The job
  has `permissions: pull-requests: read`. Its outputs include
  `framework-result: ${{ steps.framework.outcome }}`. The `gate` step's `if` contains
  `steps.framework.outcome != 'failure'` and its env has
  `FRAMEWORK: ${{ steps.framework.outcome }}`. Every stage job's `if` reads
  `needs.plan.outputs.framework-result == 'success' || needs.plan.outputs.framework ==
  'skipped'`, and the `gate` job's env has
  `FRAMEWORK: ${{ needs.plan.outputs.framework-result }}`.
- `guards/pipeline.test.js`: the test `runs the framework checks in the plan job, between
  the plan and host steps` expects the step kinds list
  `['actions/checkout', 'sweep', 'actions/setup-node', 'plan', 'keep', 'kept',
  'undefined', 'framework', 'gate', 'runner', 'host']`, the framework step's env to have
  no `GH_TOKEN`, and `jobs.plan.outputs['framework-result']` to be
  `'${{ steps.framework.outcome }}'`. The test `decides the gate in the plan job when the
  plan starts no stage job` expects the gate step's `if` to contain
  `steps.framework.outcome != 'failure'` and its `env.FRAMEWORK` to be
  `'${{ steps.framework.outcome }}'`.
- `scripts/installed-scripts.txt` lists the scripts installed into `.tropis/scripts/`,
  one per line; `user-docs.mjs` is the last line.
- `commands/idea.md` steps 1 to 7; step 5 covers `modules` and `refs`. `commands/feature.md`
  starts its `**To `shaped`:**` paragraph with "the backlog item must have acceptance
  criteria".
- `framework/workflow.md`, *Delivering a backlog item*, step 4 ends with the sentence
  `A move that has to wait for something only the main branch can show is added to the
  paperwork queue.`
- The last decision in `framework/DECISIONS.md` is FW-110. `RELEASES.md`'s
  `## [Unreleased]` has a `### What you can now do` list.
- Covers tags take the form `// covers unit: <backlog id>#<criterion number>`
  (`.claude/rules/tests.md`, *Which criterion a test covers*).

---

## Delivers

shipping-an-item-closes-its-issues

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-closing-issues -b plan/shipping-an-item-closes-its-issues origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer, project
  or computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `scripts/closing-issues.mjs` | new: the closing lines, and the pull request check |
| `scripts/installed-scripts.txt` | lists `closing-issues.mjs` |
| `guards/closing-issues.test.js` | new: the script's tests |
| `guards/catalog-entries.test.js` | **adapts**: a new test in describe `catalog invariants` holding `issues` to a list of issue numbers, run on fixtures and on the catalog; a new test in describe `catalog entries` that `/idea` and `/feature` name `issues`; the header comment |
| `guards/pipeline.test.js` | **changes** the test `runs the framework checks in the plan job, between the plan and host steps`: stops holding: the plan job's steps go straight from `framework` to `gate`, and `framework-result` is the framework step's outcome alone; allowed by: criterion 4. **changes** the test `decides the gate in the plan job when the plan starts no stage job`: stops holding: the gate step reads the framework step's outcome alone; allowed by: criterion 4. Plus a new test for the `issues` step |
| `templates/github/tropis-pipeline.yml` | the `issues` step; `framework-result` and the `gate` step read the combined outcome; the comments |
| `templates/catalog.yaml` | documents `issues` in its OPTIONAL block |
| `commands/idea.md` | asks for the issue number when the item comes from an issue |
| `commands/feature.md` | the same at shaping; the move to `shipped` names the closing lines |
| `framework/workflow.md` | *Delivering a backlog item*, step 4: the pull request's description closes the item's issues |
| `templates/README.md` | the operator guide says what `issues` does and what the check refuses |
| `framework/DECISIONS.md` | FW-111 |
| `RELEASES.md` | the release note under `## [Unreleased]` |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when the new `covers` lines land |
| `docs/superpowers/plans/2026-12-12-shipping-an-item-closes-its-issues.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

## Task 1 — the script

Create `scripts/closing-issues.mjs`. First line `#!/usr/bin/env node`, second line
`// Shared machinery: no part of this file is project-owned.`, then a module docstring
saying what it does, as the other scripts' headers do (read `scripts/auto-merge.mjs`'s).
Import YAML from `./load-yaml.mjs`, never from `yaml` directly.

Exports (pure, no I/O, so the tests call them directly):

1. `shippedIssues(baseText, headText)` — the two texts of `feature-catalog.yaml`, either
   may be `null` or empty (a catalog absent at the base counts as empty). Returns a list
   of `{ id, issues }`, in head-catalog order, for every entry whose `status` is
   `shipped` at the head and whose entry at the base is absent or not `shipped`, and
   whose `issues` at the head is a non-empty list; `issues` is the list of positive
   integers as written. Entries without `issues` are left out.
2. `missingClosures(body, numbers)` — the numbers, in order, that `body` (a string;
   `null` counts as empty) does not close. A number `n` is closed when the body contains,
   case-insensitively, one of the keywords `close`, `closes`, `closed`, `fix`, `fixes`,
   `fixed`, `resolve`, `resolves`, `resolved`, as a whole word, optionally followed by
   `:`, then whitespace, then `#n` not followed by another digit. So `Closes #12` closes
   12, `fixes: #12` closes 12, `Closes #123` does not close 12, `See #12` does not, and
   `Closes #12, #13` closes 12 only (GitHub needs a keyword per issue).
3. `closingLines(entries)` — from `shippedIssues`'s shape, the text `Closes #<n>` per
   issue, one per line, in order, no duplicates, joined with `\n`; empty string for
   none.

Command line, when run directly (use the `ranDirectly` pattern at the end of
`scripts/paperwork.mjs`):

- `closing-issues.mjs lines [<id>...]`. With ids: reads `feature-catalog.yaml` from the
  working tree at the repository root (`git rev-parse --show-toplevel`) and prints the
  closing lines for the `issues` of those entries, whatever their status; an id not in
  the catalog is an error (exit 2, `closing-issues: no backlog item <id>`). Without ids:
  prints the closing lines for `shippedIssues(<origin/main's catalog>, <HEAD's
  catalog>)`, read with `git show origin/main:feature-catalog.yaml` and
  `git show HEAD:feature-catalog.yaml`. Prints nothing and exits 0 when there are none.
- `closing-issues.mjs check --base <commit> --head <commit> (--pull-request <n> |
  --body-file <file>)`. Reads both catalogs with `git show <commit>:feature-catalog.yaml`
  (a missing file at a commit counts as empty; any other git failure is exit 2 with
  git's message). When `shippedIssues` is empty, prints
  `closing-issues: no backlog item this pull request ships names an issue` and exits 0
  **without reading the description**. Otherwise reads the description: from
  `--body-file`, or with `gh api repos/<repo>/pulls/<n> --jq .body` where `<repo>` is
  `$GITHUB_REPOSITORY` when set and `{owner}/{repo}` otherwise. A description that
  cannot be read: exit 2 with `closing-issues: the pull request's description could not
  be read: <reason>`. Then for each entry and each missing number print one line
  `::error::closing-issues: this pull request ships <id> but its description does not
  close #<n>. Add "Closes #<n>" to the pull request's description, then re-run this run.`
  and exit 1; when none is missing print
  `closing-issues: the description closes every issue this pull request ships
  (#<n>, #<m>)` and exit 0.
- Anything else: the usage on stderr, exit 2.

Commit: `feat(backlog): a script says which issues a pull request that ships backlog items must close`.

## Task 2 — the script's tests

Create `guards/closing-issues.test.js`, starting `// Level: unit` and a docstring, as
the other guards do. Import the three functions. Cover, with `covers` tags:

- `// covers unit: shipping-an-item-closes-its-issues#3` on tests of `shippedIssues`
  (an entry moved from `building` to `shipped` with `issues: [12, 13]` is returned; one
  already `shipped` at the base is not; one absent at the base and `shipped` at the head
  is; a `null` base works) and of `closingLines` (`Closes #12\nCloses #13`; duplicates
  across entries appear once; none gives `''`), and on a test running
  `closing-issues.mjs lines <id>` in a temporary git repository holding a catalog, which
  prints `Closes #12\nCloses #13\n`, and `lines` with no ids after a commit moving the
  entry to `shipped` (create the temporary repository with an `origin` remote that is a
  bare repository, push `main` to it, then commit the move on top; see how
  `guards/merge-token.test.js` or `guards/paperwork.test.js` build theirs).
- `// covers unit: shipping-an-item-closes-its-issues#4` on tests of `missingClosures`
  (every example in Task 1 item 2) and on tests of `check --body-file` in a temporary
  git repository: a description without `Closes #13` exits 1 and its stdout names `#13`
  and the entry's id and not `#12`; a description closing both exits 0.
- `// covers unit: shipping-an-item-closes-its-issues#5` on a test that a move to
  `shipped` of an entry without `issues` makes `check` exit 0 with the "no backlog item"
  line even when `--pull-request 1` is given and `gh` is not on `PATH` (run it with
  `PATH` limited to the directory holding `node` and `git`, as other guards do, or with
  `--pull-request` and an environment where `gh` would fail): proof that it reads no
  description.

Run `npx --prefix .tropis jest --rootDir . guards/closing-issues.test.js` if that runs
here; otherwise use `bash scripts/check-blueprint.sh --guard closing-issues` after
committing. It must pass. Then revert one line of `missingClosures` so it ignores the
keyword (a throwaway commit when using `--guard`), see the `#4` tests fail, and restore it.

Commit: `test(backlog): the closing-issues script's tests`.

Add `closing-issues.mjs` as a new last line of `scripts/installed-scripts.txt`, in the
same commit or its own.

## Task 3 — the catalog field and the commands

1. `templates/catalog.yaml`: directly after the line
   `# externalRef   A tracker link, if the project uses one.` insert:

   ```
   # issues        The numbers of the issues on this repository's host that the item
   #               answers, as a list: [12, 40]. The pull request that ships the item
   #               closes them, and the pipeline refuses one whose description leaves
   #               any out. Omit when there are none; never write an empty list.
   ```

2. `guards/catalog-entries.test.js`:
   - In describe `catalog invariants`, after the test `shelves only an idea or a shaped
     entry`, add a function `issueProblems(entries)` returning one line per entry whose
     `issues` key is present and is not a non-empty array of positive integers
     (`<id>: issues must be a non-empty list of issue numbers`), and a test
     `writes issues only as a list of issue numbers` with
     `// covers unit: shipping-an-item-closes-its-issues#1` that expects
     `issueProblems` on fixtures `[{ id: 'a', issues: [12, 40] }, { id: 'b' }]` to be
     `[]`, on `[{ id: 'c', issues: [] }, { id: 'd', issues: ['12'] }, { id: 'e', issues:
     12 }, { id: 'f', issues: [0] }]` to name each of c, d, e and f, and on the real
     catalog to be `[]`.
   - In describe `catalog entries`, after the test `names every required field in the
     /idea command`, add the test `asks for the issue number in /idea and /feature` with
     `// covers unit: shipping-an-item-closes-its-issues#2`: both
     `.claude/commands/idea.md` and `.claude/commands/feature.md` under `root` contain
     `` `issues` ``. Read them as the test above reads idea.md, under `root`.
   - Add to the header comment's list of invariants: `issues, when present, is a
     non-empty list of issue numbers`.

   **Trap:** in a set-up project and in the self-check's composed project, `root`'s
   `.claude/commands/` are the commands installed from `commands/`, so the new test sees
   this plan's edits only through the self-check, never through
   `npm --prefix .tropis test` here (that reads this repository's installed release,
   which has the old commands). Verify it with `bash scripts/check-blueprint.sh --guard
   catalog-entries` after committing.

3. `commands/idea.md`: after step 5 (which ends `never leave them out.`), insert a new
   step and renumber the following steps (6 → 7, and the `7.` inside the
   `project-owned: begin checks` region → 8; the region markers stay as they are):

   ```
   6. If the idea comes from an issue on the project's repository host, ask for its
      number if the developer has not given it, and record it as `issues: [<number>]`,
      one number per issue it answers. The pull request that ships the backlog item then
      closes them. Leave the field out when there is none.
   ```

4. `commands/feature.md`:
   - At the end of the `**To `shaped`:**` paragraph (after `Add the spec path` / `to
     `refs` once one exists.`), add: `If the backlog item answers an issue on the
     project's repository host and has no `issues` yet, ask for the issue's number and
     record it as `issues: [<number>]`.`
   - After the `ship-requires` region's closing marker `<!-- project-owned: end -->` and
     before `If a criterion has no test`, add the paragraph:

     ```
     **If the backlog item names `issues`**, the pull request that ships it says
     `Closes #<n>` for each in its description: `node .tropis/scripts/closing-issues.mjs
     lines <id>` prints the lines. The pipeline refuses the pull request when one is
     missing.
     ```

Commit: `feat(backlog): a backlog item names the issues it answers, and /idea and /feature ask for them`.

## Task 4 — the pipeline step

In `templates/github/tropis-pipeline.yml`, job `plan`:

1. Directly after the `framework` step (the one with `id: framework`), before the comment
   that starts `# The gate, in this job,`, insert:

   ```yaml
      # The issues a pull request that ships backlog items must close: it fails when
      # an item it moves to shipped names an issue its description does not close
      # (FW-111). After the framework step, whose npm ci installs what the script
      # needs; it reads the description through the API, so a re-run after fixing it
      # sees the new one. Its failure counts as the framework checks' failure.
      - id: issues
        if: ${{ github.event_name == 'pull_request' && steps.framework.outcome == 'success' }}
        env:
          GH_TOKEN: ${{ github.token }}
          PR_BASE: ${{ github.event.pull_request.base.sha }}
          PR_HEAD: ${{ github.event.pull_request.head.sha }}
          PR_NUMBER: ${{ github.event.pull_request.number }}
        run: node .tropis/scripts/closing-issues.mjs check --base "$PR_BASE" --head "$PR_HEAD" --pull-request "$PR_NUMBER"
   ```

   Match the indentation of the neighbouring steps exactly (read the file; the block
   above is shown with the steps' own indent).

2. The plan job's output `framework-result: ${{ steps.framework.outcome }}` becomes
   `framework-result: ${{ steps.issues.outcome == 'failure' && 'failure' || steps.framework.outcome }}`.

3. The `gate` step: in its `if`, replace `steps.framework.outcome != 'failure'` with
   `steps.framework.outcome != 'failure' && steps.issues.outcome != 'failure'`; its env
   `FRAMEWORK: ${{ steps.framework.outcome }}` becomes
   `FRAMEWORK: ${{ steps.issues.outcome == 'failure' && 'failure' || steps.framework.outcome }}`.

4. In `guards/pipeline.test.js`:
   - Test `runs the framework checks in the plan job, between the plan and host steps`:
     the kinds list gains `'issues'` between `'framework'` and `'gate'`; the
     `framework-result` expectation becomes the new expression; keep every other
     expectation (the framework step still has no `GH_TOKEN`). Add
     `shipping-an-item-closes-its-issues#4` to its `covers` line.
   - Test `decides the gate in the plan job when the plan starts no stage job`: also
     expect the `if` to contain `steps.issues.outcome != 'failure'`, and `env.FRAMEWORK`
     to be the new expression.
   - A new test after those two, `checks the issues a pull request closes after the
     framework checks, on a pull request only`, with
     `// covers unit: shipping-an-item-closes-its-issues#4`: the `issues` step's `if` is
     exactly the one above, its `run` is exactly the command above, its env holds
     `GH_TOKEN`, `PR_BASE`, `PR_HEAD` and `PR_NUMBER` as above, and it has no
     `continue-on-error`.

Commit: `feat(pipeline): a pull request that ships an item without closing its issues is refused`.

## Task 5 — the prose

1. `framework/workflow.md`, *Delivering a backlog item*, step 4: directly after the
   sentence `A move that has to wait for something only the main branch can show is
   added to the paperwork queue.` add, in the same list item:

   ```
   Where the backlog item names `issues`, the pull request's description says
   `Closes #<n>` for each, as `node .tropis/scripts/closing-issues.mjs lines <id>`
   prints them, so merging it closes them; the pipeline refuses a pull request that
   ships the item without them.
   ```

   Wrap it to the surrounding lines' width and indent.

2. `templates/README.md` (the operator guide): find the section that tells the developer
   about the backlog file and its fields, or, if there is none, the pipeline section,
   and add one short paragraph saying: a backlog item raised from an issue records its
   number in `issues`; the pull request that ships it closes the issue, through
   `Closes #<n>` lines in its description that `node .tropis/scripts/closing-issues.mjs
   lines <id>` prints; the pipeline's plan job refuses a pull request that ships such an
   item without them, naming the issue, and after fixing the description re-run the run
   (`gh run rerun <run id> --failed`), because editing a description starts no run. Run
   `bash scripts/check-blueprint.sh --guard operator-page-closeout` and the self-check
   afterwards: guards hold the operator guide's claims.

3. `framework/DECISIONS.md`: append at the end of the file:

   ```markdown

   ## FW-111: Shipping a backlog item closes the issues it names, and the pipeline refuses a pull request that does not

   **Context:** A backlog item raised from an issue on the project's host had nothing
   tying it to the issue, so the issue stayed open after the work shipped unless someone
   remembered to close it. The catalog's `externalRef` holds one free-form tracker link
   that nothing reads. Raised from a project's flush, where a workflow opened an issue at
   each failure on the main branch and only a comment asked the shipping pull request to
   say "Closes #<n>".

   **Decision:** A backlog item may name `issues`, a list of issue numbers on the
   project's own host; `/idea` and `/feature` ask for them when the item comes from an
   issue. A pull request ships an item when it moves it to `shipped` in
   `feature-catalog.yaml`, and its description then says `Closes #<n>` for each issue,
   as `closing-issues.mjs lines` prints them, which GitHub reads to close them on merge.
   The pipeline's plan job runs `closing-issues.mjs check` after the framework checks on
   every pull request run; it reads the current description through the API, asks
   nothing when no shipped item names an issue, and its failure counts as the framework
   checks failing, so the gate holds.

   **Alternatives considered:** reading `externalRef`, which is free-form and may name
   any tracker; a check in `auto-merge.mjs`, which only one of the routes to auto-merge
   passes through; a check in the plan step, which runs before the framework's packages
   are installed; starting the pipeline on `edited`, which would run every title edit;
   writing the lines into the squash commit, a second place to keep in step.

   **Consequences:** Fixing a refused description needs a re-run of the run, since an
   edit starts none. A paperwork pull request that moves an item with issues to
   `shipped` is refused the same way until its description closes them; `paperwork.mjs
   land` does not write the lines. Hosts other than GitHub get no check. Built by the
   backlog item `shipping-an-item-closes-its-issues`.
   ```

4. `RELEASES.md`: append to the `### What you can now do` list under `## [Unreleased]`:

   ```markdown
   - **Shipping a backlog item closes the issues it answers.** A backlog item raised from an issue records its number in `issues: [<n>]`, and `/idea` and `/feature` ask for it. The pull request that ships the item says `Closes #<n>` in its description, as `node .tropis/scripts/closing-issues.mjs lines <id>` prints it, so merging it closes the issue; the pipeline refuses a pull request that ships the item without it, naming the issue. Items without `issues` work as before (FW-111).
   ```

Commit: `docs(backlog): say how shipping an item closes its issues`.

## Task 6 — verification, then the handover report

Commit everything first: the self-check reads committed `HEAD`.

```bash
bash scripts/check-blueprint.sh --guard closing-issues
bash scripts/check-blueprint.sh --guard catalog-entries
bash scripts/check-blueprint.sh --guard pipeline
bash scripts/check-blueprint.sh --guard private-material
bash scripts/check-blueprint.sh
npm --prefix .tropis test
git diff --stat origin/main...HEAD
```

All must pass, and the diff must list only the files in File Structure, minus the three
the specifying session edits at merge. A failure in a guard this plan did not list means
the table was wrong: fix the work if the failure is yours to fix within the table, and
otherwise stop and say so in the handover. Then append `## Handover report` to this plan
file, with the six sections `.claude/rules/planning.md` names (Task completion,
Verification results, Scope, Judgment calls, What the plan got wrong, Outstanding), and
commit it as `docs(plan): handover for shipping-an-item-closes-its-issues`. Push the
branch (`git push -u origin plan/shipping-an-item-closes-its-issues`).

## Traps

- **`yaml` comes through `./load-yaml.mjs`**, never imported directly: a direct import
  fails before any code runs where the packages are not installed.
- **`git show <commit>:feature-catalog.yaml` fails for a commit without the file.** Treat
  "does not exist" / "exists on disk, but not in" as an empty catalog; any other failure
  is exit 2.
- **The `#4` keyword tests must fail without the keyword.** `See #12` and
  `Closes #123` must not count as closing 12; test both.
- **The new `catalog-entries` test reads the commands under `root/.claude/commands/`.**
  Here those are the installed release's; only the self-check sees the source commands
  (Task 3, trap).
- **The commit hook regenerates `docs/backlog-board/BOARD.md`** when `covers` lines land.
  Commit the regenerated board with the commit that caused it.
- **The framework step must keep no `GH_TOKEN`.** The token goes on the `issues` step
  only.

## Handover report

### Task completion

- **Task 1** done: `scripts/closing-issues.mjs`, exporting `shippedIssues`, `missingClosures`,
  `closingLines` (plus `parseArgs`, `check`, `lines` for the command line), YAML through
  `./load-yaml.mjs`. Commit 39ff02f.
- **Task 2** done: `guards/closing-issues.test.js`, 16 tests, and `closing-issues.mjs` as the
  last line of `scripts/installed-scripts.txt`. The commit hook regenerated
  `docs/backlog-board/BOARD.md` into the same commit. Commit de85151.
- **Task 3** done: catalog template, `catalog-entries` tests and header, `/idea` step 6 (steps
  renumbered, the region's step now 8, markers untouched), `/feature` shaping sentence and the
  paragraph after the `ship-requires` region. Commits cbf66b2 and 31ad870 (see *What the plan
  got wrong*).
- **Task 4** done: the `issues` step, the combined `framework-result` and gate step, comments,
  and the `pipeline.test.js` changes and new test. Commit 85a74b8.
- **Task 5** done: workflow.md step 4, the operator guide paragraph (in *The pipeline*, after
  the paragraph on the plan job deciding the gate: the guide has no section on the backlog
  file's fields), FW-111, the release note. Commit 3cb15ab.
- **Task 6** done: checks below, this report, push.

### Verification results

Run with git 2.43.0, node v22.23.5, on Linux x86_64, in a Claude Code cloud session, all
on committed HEAD 3cb15ab (before this report's commit).

- `bash scripts/check-blueprint.sh --guard closing-issues`: `Tests: 16 passed, 16 total` …
  `Guard closing-issues passed against a clean composed project.`
- `bash scripts/check-blueprint.sh --guard catalog-entries`: `Guard catalog-entries passed
  against a clean composed project.` (on 31ad870; it failed on cbf66b2, see below).
- `bash scripts/check-blueprint.sh --guard pipeline`: `Tests: 311 passed, 311 total` …
  `Guard pipeline passed against a clean composed project.`
- `bash scripts/check-blueprint.sh --guard private-material`: `Guard private-material passed
  against the full copy of HEAD.`
- `bash scripts/check-blueprint.sh --guard operator-page-closeout`: `Guard
  operator-page-closeout passed against the export of HEAD.`
- `bash scripts/check-blueprint.sh` (6m46s): `ok clean baseline`; `passed private-material /
  absorb-flush / release on the full copy of HEAD`; last line `Self-check passed: every guard
  caught its defect, the clean baseline passed, and the framework repository's own guards
  passed.` Exit 0.
- `npm --prefix .tropis test`: `Test Suites: 15 passed, 15 total`, `Tests: 289 passed, 289
  total`.
- After committing this report (0d38db3), run again: `bash scripts/check-blueprint.sh` exit 0,
  `Self-check passed: …`; `npm --prefix .tropis test` `Tests: 289 passed, 289 total`.
- Red check of the keyword: in a scratch copy of the script and test (with the installed
  `yaml` linked beside it, Jest from `.tropis/node_modules`), the regular expression in
  `missingClosures` was cut to `(?<![A-Za-z0-9_])#${n}(?!\d)`, ignoring the keyword. Result:
  `Tests: 2 failed, 14 passed, 16 total`, the failures `missingClosures › does not count
  another number, a mention without a keyword, or a second number after one keyword` and
  `closing-issues.mjs check › refuses a description that leaves out an issue, naming the item
  and the issue`. Restored: `16 passed`. `npx --prefix .tropis jest --rootDir .
  guards/closing-issues.test.js` does not run here as is, because nothing above `scripts/`
  holds a `node_modules` with `yaml`; hence the scratch copy.

### Scope

`git diff --stat origin/main...HEAD` before this report:

```
 RELEASES.md                          |   1 +
 commands/feature.md                  |   9 +-
 commands/idea.md                     |   8 +-
 docs/backlog-board/BOARD.md          |  12 +-
 framework/DECISIONS.md               |  31 +++++
 framework/workflow.md                |   5 +-
 guards/catalog-entries.test.js       |  26 ++++-
 guards/closing-issues.test.js        | 217 +++++++++++++++++++++++++++++++++++
 guards/pipeline.test.js              |  24 +++-
 scripts/closing-issues.mjs           | 209 +++++++++++++++++++++++++++++++++
 scripts/installed-scripts.txt        |   1 +
 templates/README.md                  |   9 ++
 templates/catalog.yaml               |   4 +
 templates/github/tropis-pipeline.yml |  25 +++-
 14 files changed, 560 insertions(+), 21 deletions(-)
```

Every file is in File Structure; this report adds the plan file. `feature-catalog.yaml` and
`docs/backlog-board/bands.yaml` are untouched. Worktree used: `../tropis-closing-issues`, on
branch `plan/shipping-an-item-closes-its-issues`, created by the dispatching session from
`origin/main`.

### Judgment calls

- **Root resolution.** The command line resolves the repository root with
  `git rev-parse --show-toplevel`, falling back to two levels above the script, as
  `paperwork.mjs` does and the harness-scripts rule asks, never the working directory.
- **`lines` without ids** reads `origin/main` and `HEAD` with the same absent-file handling as
  `check`.
- **`check` refuses an ambiguous command line**: both or neither of `--pull-request` and
  `--body-file`, a repeated flag, or a pull request number that is not a positive integer,
  exit 2 with the usage.
- **The #5 test proves no description read with a stub `gh` first on `PATH`** that logs every
  call and exits 1, and asserts the log was never written; a companion `#4` test shows the
  same stub is called (and its failure reported as exit 2) when an item does name issues, so
  the absence of the log means something.
- **The CLI `refuses` test's description mentions `#13` without a keyword** (`after #13`), so
  the CLI test too goes red when the keyword is ignored, not only the unit test.
- **Extra tests** beyond the plan's list: an unknown id for `lines` (exit 2), a base commit
  without a catalog, and an unknown command line.
- **The operator guide paragraph sits in *The pipeline***, since `templates/README.md` has no
  section on the backlog file's fields.
- The docs commit's body says no fresh-agent check was run: `framework/workflow.md` is the
  next release's source, not the installed `.claude/framework/`; whether one is owed before
  release is for the specifying session.

### What the plan got wrong

- **The `/idea` and `/feature` test as specified could not pass.** Task 3 asks the test to
  find `` `issues` `` (the name in backticks, closed) in both commands, but the text Task 3
  gives for `commands/idea.md` names the field only as `` `issues: [<number>]` ``. The guard
  failed with `Received: ["idea"]`. Fixed within the table: the test matches
  `` /`issues[`:]/ ``, as the test above it matches each required field
  (`` `${field}[`:] ``). Commit 31ad870.
- **"Run `npx --prefix .tropis jest --rootDir . guards/closing-issues.test.js` if that runs
  here"**: it does not, since `scripts/load-yaml.mjs` cannot resolve `yaml` from `scripts/`
  in this checkout. The plan offered `--guard` as the alternative; that ran, and the red check
  was done on a scratch copy instead of a throwaway commit.

### Outstanding

- Nothing ran on GitHub: the `issues` step's behaviour on a real pull request run (its `gh api`
  read with the job's token under `pull-requests: read`, and the combined outcome holding the
  gate) is checked only by the YAML-shape test in `guards/pipeline.test.js`. The first pull
  request in a project that ships an item with `issues` exercises it.
- The move to `shipped`, the review record and the pull request are the specifying session's.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22, git 2.43, Linux x86_64).

- On the executor's branch: `bash scripts/check-blueprint.sh --guard closing-issues`: `Tests: 16 passed, 16 total`; `--guard catalog-entries`: `Tests: 14 passed, 14 total`; `--guard pipeline`: `Tests: 311 passed, 311 total`.
- After rebasing on `origin/main` (four sprint plans that touch the pipeline had merged): re-broken with a throwaway commit removing `&& steps.issues.outcome != 'failure'` from the plan job's gate step, then `--guard pipeline`: `Tests: 1 failed, 351 passed, 352 total`. Dropped.
- After the rebase and the move to `shipped`: `bash scripts/check-blueprint.sh` exit 0 in 6m27s, `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`
- The executor's red check of the keyword (handover) was on a scratch copy; the reasoning holds (`See #12`, `after #13` and `Closes #123` cases in the tests fail when the keyword is ignored).
- `git diff --stat origin/main...HEAD`: 17 files, every one in *File Structure*.

### Tests changed

- `guards/pipeline.test.js` (**changes**): `runs the framework checks in the plan job, between the plan and host steps` now expects an `issues` step between `framework` and `gate`, and `framework-result` to be `issues` failure or else the framework step's outcome; `decides the gate in the plan job when the plan starts no stage job` now expects the gate step to hold on an `issues` failure and to read the combined outcome. Stops holding: the plan job goes straight from the framework step to the gate, and reads the framework step's outcome alone. Allowed by: criterion 4, FW-114. Every other expectation, the framework step's lack of `GH_TOKEN` included, is unchanged.
- `guards/catalog-entries.test.js` (**adapts**): read on its own, it gains two tests and a header line; no expectation it held moves.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; it names none. The flush that raised the item is referred to only as "a project's flush".

- **Decision number.** The plan said FW-111; three sprint plans merged first and took FW-111 to FW-113, so this is FW-114 (DECISIONS.md, RELEASES.md, the script, the workflow comment and the guards' comments). The plan's own text keeps FW-111 as written.
- **The release note** landed under *Smaller corrections* on rebase; moved to *What you can now do*.
- **Fresh-agent check** of the workflow clause (Claude Code subagent, Claude Opus 5.5, Linux x86_64), asked to deliver an invented item raised from issue 214, with the source documents only. It found the `issues` field, the `Closes #214` line and `closing-issues.mjs lines <id>` from workflow.md step 4 and the commands. It reported three gaps in the clause as the plan wrote it: it sat after the merge wait though the description must be right when the pull request opens; workflow.md otherwise forbids re-running a failed check, so the re-run a fixed description needs was not permitted there; and it named no route to edit a description where `gh pr` is refused. Fixed here (mechanical, by the specifying session, commit `686cfe1` before the squash): the clause now comes at the opening of the pull request, names the paperwork queue's pull request too, gives `gh api -X PATCH` for the edit, and permits `gh run rerun <run id> --failed` because that re-run checks the new description and hides no failure.
- The executor's fix to the `/idea` test (`` /`issues[`:]/ ``) is right: the plan's wording for idea.md writes the field only as `issues: [<number>]`.

### Outstanding disposition

- The `issues` step has not run on GitHub: this repository runs its installed release, and no adopting project has the step yet. The first pull request that ships an item with `issues` in a project on the next release exercises the `gh api` read under `pull-requests: read` and the gate holding. Dropped as a backlog item: it is the ordinary first use of a release, and a failure there is red and names itself.
- The probe also noted that an item whose `issues` was never recorded at shaping ships without closing anything, silently. Dropped: nothing can know an issue the backlog does not name; `/idea` and `/feature` now ask.

### Learnings routed

None generalises beyond this plan: FW-114, the operator guide and workflow.md record what changed. The sprint-delivery note on parallel plans racing for decision numbers already covers the renumbering.

### Merged because

Every criterion is held by a guard that goes red without the change, the full self-check passed on the rebased commit, and the one design gap the fresh-agent check found in the workflow clause was fixed before merge.
