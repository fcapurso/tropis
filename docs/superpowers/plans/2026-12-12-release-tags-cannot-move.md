# A set-up project's release tags cannot be moved — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a project that ships releases is given, and checked for, a GitHub tag ruleset
that stops anyone but a repository admin moving a `v*` tag once the promote pipeline
made it, while the pipeline can still create the tag and its rollback delete it.

**Backlog item:** `release-tags-cannot-move` in `feature-catalog.yaml` (type
improvement). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a set-up project's release tags
cannot be moved without its admin, and its pipeline says so when they can.

**Model tier: Medium.** Every printed line, the template and the prose are given
verbatim; the executor writes three small functions, wires them into `host`, and
extends the existing `host` tests' stub.

**Merge authority: parent review.** The specifying session reviews, runs the
fresh-agent check the command changes owe, moves the backlog item to `shipped` on this
branch and merges. Stop after Task 6. Do not open a pull request, edit
`feature-catalog.yaml` or merge.

**Merges after:** end-to-end-evidence-on-every-run

**No manual check is owed:** nothing has a screen; the `host` tests drive the command
through a stub `gh`.

## Why

The ruleset setup offers covers only the main branch, so in a set-up project anyone
with write access, or a workflow run holding `contents: write`, can point a released
`vX.Y.Z` tag at other code. Tropis protects its own tags with a ruleset; set-up
projects get nothing. Raised by an adopter's upstream flush (2026-12-09).

## What the specifying session verified on 2026-12-12, against `origin/main` at `0b5d2b4`

- `scripts/pipeline.mjs`, around lines 1653–1790: `hostCommand(root, { summary })`
  returns early on an `ungated` reason (`ungatedReason`), then calls `readHost(repo)`,
  which asks `gh api repos/<repo>` and `gh api repos/<repo>/rules/branches/<branch>?per_page=100`
  through `askGitHub(args)` (returns `{ value }` or `{ error }`). With no gaps it prints
  one line to stdout and the summary and returns 0; otherwise it writes
  `notGatedText(...)` to stderr and the summary and returns 1. `gateGaps` is exported
  and unit-tested.
- `templates/github/main-branch-ruleset.json` is copied by `scripts/set-up-project.sh`
  (around line 139–141, the `cp ... "$PROJECT/.tropis/templates/"` line) and listed in
  `guards/set-up-project.test.js` (around line 182).
- `guards/pipeline.test.js`, `describe('host')` (around line 2970): `hostProject()`
  writes a stub `gh` that answers `api repos/acme/app` and `api repos/acme/app/rules/branches/*`
  and exits 99 on any other call; `host(project, {...})` runs the command with env
  `STUB_REPO`, `STUB_RULES` and others. Several cases assert exact stdout. The template
  test `the ruleset requires a pull request and the gate, and lets nobody bypass it` is
  around line 4257.
- `commands/bootstrap.md` *The gate* (around line 91) prints the main-branch ruleset
  command; `commands/update.md` step 9 (around line 190) does the same when the take
  adds `.tropis/templates/main-branch-ruleset.json`. `guards/release.test.js` asserts
  parts of both texts (around lines 460–475 and 689); keep those strings intact.
- `templates/README.md`, around lines 490–507, is the operator guide's gate paragraph.
- GitHub, probed with `gh api` on this repository: `GET repos/{repo}/git/matching-refs/tags/v`
  returns every ref starting `refs/tags/v` as `[{ "ref": ... }]` in one answer, with no
  pagination link. `GET repos/{repo}/rulesets?targets=tag` lists rulesets as
  `{ id, name, target, enforcement, ... }` without rules or conditions;
  `GET repos/{repo}/rulesets/{id}` adds `conditions.ref_name.include|exclude` and
  `rules: [{ type }]`. This repository's own tag ruleset includes `refs/tags/v*` and
  has rules `deletion` and `update`.
- The repository admin role's id for `bypass_actors` is `5` (`actor_type`
  `RepositoryRole`; maintain is 2, write is 4), per the GitHub Terraform provider's
  documentation of `github_repository_ruleset`.
- Release tags: `framework/workflow.md`, *Optional — release*, says only a tag of the
  form `vX.Y.Z` is a release; `v1.5.0-rc.1` is not one.
- `framework/DECISIONS.md` ends at FW-110. `RELEASES.md` `## [Unreleased]` has a
  `### What to do by hand` list with one item (`**1. ...`) and a `### What you can now do`
  list.

## Decided by the specifying session

- **The ruleset blocks `update` only** on `refs/tags/v*`, with the repository admin role
  (`actor_id` 5) as the only bypass, mode `always`. It blocks neither creation nor
  deletion: the promote pipeline creates the tag and its rollback deletes it with the
  Actions token, and a bypass for GitHub Actions would let every workflow run,
  including a pull request's, move a tag.
- **"A releasing project" is one whose repository on GitHub holds a `vX.Y.Z` tag.**
  That is the framework's own definition of a release, readable in the pipeline without
  fetching tags. A project with no release yet is not checked: there is nothing to move.
  `/release` is installed in every project, so its presence says nothing.
- **A tag is protected when an active tag ruleset with an `update` rule includes the
  highest release tag's ref and does not exclude it.** Patterns: `~ALL` matches every
  ref; otherwise fnmatch as GitHub uses it — `**` matches anything, `*` anything but
  `/`, `?` one character other than `/`, every other character itself. Rulesets from an
  organisation count (the list includes parents by default).
- **An unprotected releasing project fails the `host` step**, as a main branch without
  its ruleset does. An `ungated` reason in `.tropis/project.json` already returns before
  any GitHub call, and still does: a repository that cannot have rulesets cannot have
  this one either.
- **When GitHub cannot be asked about tags or rulesets, the step says it could not tell
  and does not fail on that account**, as `main-status.mjs` reports a line it could not
  tell. The pipeline's token reads `rules/branches`; GitHub does not document which
  token permission lists rulesets, and a guess wrong would turn every releasing
  project red with nothing to fix.
- **The tag check runs whenever the repository answer was read** (`readHost` returned a
  branch with no error), whether or not the main branch has gaps; its text follows the
  main branch's.
- **Wording, verbatim** (`<repo>` is `GITHUB_REPOSITORY`, `<tag>` the highest release
  tag's name such as `v1.4.0`, `<name>` the ruleset's name, `<why>` the error text from
  `askGitHub`, or for an answer of the wrong shape `could not ask GitHub (gh <args>): the answer is not a list`):
  - protected, to stdout and the summary:
    `host: release tags cannot be moved: the tag ruleset "<name>" blocks updating refs/tags/<tag>.`
  - not a releasing project: nothing printed.
  - could not tell, to stdout and the summary, exit status unaffected:
    `host: could not tell whether release tags can be moved: <why>`
  - unprotected, to stderr and the summary, exit 1, these four lines:
    ```
    host: release tags can be moved: this project has released <tag>, and no active tag ruleset blocks updating refs/tags/<tag>.
    Apply the tag ruleset Tropis ships, which lets only a repository admin move a v* tag:
      gh api repos/<repo>/rulesets -X POST --input .tropis/templates/release-tag-ruleset.json
    It blocks neither creating nor deleting a tag: the promote pipeline creates the tag, and its rollback deletes it.
    ```
    followed by an empty line, as `notGatedText` ends.

---

## Delivers

release-tags-cannot-move

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-release-tags -b plan/release-tags-cannot-move origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** Change an
  existing test only where this plan changes what it asserts (the `host` stub).
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan:** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as in the backlog item)

1. Setup creates a tag ruleset on refs/tags/v* that blocks update, with the repository
   admin role as the only bypass.
2. It blocks neither creation nor deletion, since the promote pipeline creates the tag
   and its rollback deletes it with the Actions token, and a bypass for Actions would
   let every pull request run through; the setup's documentation says so.
3. The pipeline's host check reports a releasing project without the tag ruleset, as
   it reports a main branch without its ruleset.

"Setup creates" means as for the main branch: setup installs the ruleset file and
bootstrap and update print the command that applies it, for the developer to run.

Tag each test that covers a criterion with a comment
`// covers unit: release-tags-cannot-move#<n>` (`integration` for one that runs
`set-up-project.sh`). The catalog guard refuses a criterion number past 3.

## File Structure

| Path | Change |
|---|---|
| `templates/github/release-tag-ruleset.json` | Create: the tag ruleset |
| `scripts/set-up-project.sh` | Modify: copy it to `.tropis/templates/` |
| `guards/set-up-project.test.js` | **adapts** — lists the new file among installed files; no expectation moves |
| `scripts/pipeline.mjs` | Modify: `releaseTag`, `refMatches`, `tagProtection`, the tag check in `host` |
| `guards/pipeline.test.js` | **adapts** — new unit, `host` and template cases; the `host` stub answers three more calls, with defaults that leave every existing case's output unchanged |
| `commands/bootstrap.md` | Modify: *The gate* prints the tag command for a releasing project |
| `commands/update.md` | Modify: step 9 does the same when the take adds the file |
| `templates/README.md` | Modify: a paragraph after the gate paragraph |
| `framework/DECISIONS.md` | Modify: FW-111 |
| `RELEASES.md` | Modify: a by-hand item and a line under Unreleased |

## Task 1 — the template and setup

Create `templates/github/release-tag-ruleset.json`, exactly:

```json
{
  "name": "Tropis: release tags cannot be moved",
  "target": "tag",
  "enforcement": "active",
  "bypass_actors": [
    { "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "always" }
  ],
  "conditions": {
    "ref_name": {
      "include": ["refs/tags/v*"],
      "exclude": []
    }
  },
  "rules": [
    { "type": "update" }
  ]
}
```

Add `"$BP"/templates/github/release-tag-ruleset.json` to the `cp` that copies
`main-branch-ruleset.json` into `"$PROJECT/.tropis/templates/"` in
`scripts/set-up-project.sh`, and `'.tropis/templates/release-tag-ruleset.json'` after
`'.tropis/templates/main-branch-ruleset.json'` in `guards/set-up-project.test.js`
(tag that test `// covers integration: release-tags-cannot-move#1` if it has no other
covers tag for this item; otherwise add the comment beside the new line).

In `guards/pipeline.test.js`, beside the main-branch template test, add
`it('the tag ruleset blocks moving a v* tag, lets only an admin bypass it, and blocks neither creation nor deletion', ...)`
asserting: `target` `tag`, `enforcement` `active`, `conditions.ref_name.include`
equal to `['refs/tags/v*']`, `bypass_actors` equal to
`[{ actor_id: 5, actor_type: 'RepositoryRole', bypass_mode: 'always' }]`, and rule types
equal to `['update']` (so neither `creation` nor `deletion`). Tag it
`// covers unit: release-tags-cannot-move#1` and `#2`.

## Task 2 — reading the tags and the rulesets

In `scripts/pipeline.mjs`, beside `gateGaps`, add and export, each with a short JSDoc:

- `releaseTag(refs)` — given GitHub's matching-refs answer (array of `{ ref }`), the
  name (without `refs/tags/`) of the highest `vX.Y.Z` tag by numeric comparison of the
  three parts, or `null`. Only `^refs/tags/v(\d+)\.(\d+)\.(\d+)$` counts.
- `refMatches(pattern, ref)` — `~ALL` matches; otherwise the fnmatch rules in
  *Decided*, anchored at both ends.
- `tagProtection(rulesets, ref)` — given full ruleset answers, the `name` of the first
  whose `enforcement` is `active`, whose `target` is `tag`, whose `rules` include a rule
  of type `update`, and whose `conditions.ref_name.include` has a pattern matching
  `ref` and whose `exclude` has none; otherwise `null`. Missing fields mean no match.

Unit-test each in `guards/pipeline.test.js` (a new `describe('release tag protection')`):
`releaseTag` picks `v1.10.0` over `v1.9.3`, ignores `v1.5.0-rc.1` and `vnext`, and
returns `null` for `[]`; `refMatches` for `refs/tags/v*` against `refs/tags/v1.2.3`
(true) and `refs/heads/v1` (false), `*` not crossing `/`, `**` crossing it, `~ALL`;
`tagProtection` returns the name for a matching ruleset and `null` for one that is
`disabled` or `evaluate`, has only `deletion`, excludes the ref, or targets `branch`.
Tag them `// covers unit: release-tags-cannot-move#3`.

## Task 3 — the tag check in `host`

Add `readReleaseTags(repo)` that asks, in order, through `askGitHub`:

1. `['api', `repos/${repo}/git/matching-refs/tags/v`]`. Not a list → error. No release
   tag → `{ released: null }`, and asks nothing more.
2. `['api', `repos/${repo}/rulesets?targets=tag&per_page=100`]`. Not a list → error.
3. For each listed ruleset whose `enforcement` is `active`,
   `['api', `repos/${repo}/rulesets/${id}`]`; any error → error.

It returns `{ released: <tag>, protectedBy: <name or null> }` or `{ error }`.

In `hostCommand`, after `readHost` and only when its answer has no `error`, call it and
add the outcome per *Decided*, wording verbatim. Keep the existing main-branch lines and
their order; the tag line or text follows them. The exit status is 1 when the main
branch has gaps or the tag text is the unprotected one, else 0. Where the main branch
passes and the tags are unprotected, stdout still carries the main branch's line and
stderr the tag text.

Extend the stub in `hostProject()` so it answers
`api repos/acme/app/git/matching-refs/tags/v` with `$STUB_TAGS`,
`api repos/acme/app/rulesets?targets=tag&per_page=100` with `$STUB_RULESETS`, and
`api repos/acme/app/rulesets/<id>` with the contents of `$STUB_RULESET_DIR/<id>.json`,
each with an optional `$STUB_<NAME>_EXIT` and stderr text to fail with; give `host()`
defaults `STUB_TAGS='[]'` and `STUB_RULESETS='[]'` so every existing case is unchanged.
Add cases, each tagged `// covers unit: release-tags-cannot-move#3`:

- no release tag (only `v1.0.0-rc.1`): exit and stdout as today, no rulesets call.
- released `v1.2.0`, a matching active ruleset: exit 0, the protected line in stdout and
  summary.
- released, no ruleset: exit 1, the four lines in stderr and summary, with
  `gh api repos/acme/app/rulesets -X POST --input .tropis/templates/release-tag-ruleset.json`.
- released, only a `disabled` ruleset: unprotected, and no detail call for it.
- released and the main branch has no rules: both texts, main branch first, exit 1.
- the rulesets list fails: the could-not-tell line with the reason, exit 0.
- an `ungated` reason: still no GitHub call at all (the existing case covers it; assert
  the stub log stays empty with `STUB_TAGS` set to a release).

## Task 4 — the documents

- `commands/bootstrap.md`, *The gate*: after the sentence ending `never run it
  yourself.`, add:
  `If the project ships versioned releases, also print
  `gh api repos/<owner>/<name>/rulesets -X POST --input .tropis/templates/release-tag-ruleset.json`,
  which stops anyone but a repository admin moving a release tag; it blocks neither
  creating nor deleting one, since the promote pipeline creates the tag and its
  rollback deletes it. Once the project has released, the `host` step fails until it
  is applied.`
  (Rewrap to the file's width; keep every existing string whole.)
- `commands/update.md`: a step 10 after step 9, same indentation:
  `10. **The tag ruleset, when the take's Added list includes
   `.tropis/templates/release-tag-ruleset.json`**, `.tropis/project.json` records no
   `ungated`, and `git tag --list 'v*'` names a `vX.Y.Z` tag. From this release the
   pipeline fails on every run until the tags are protected, so print
   `gh api repos/<owner>/<name>/rulesets -X POST --input .tropis/templates/release-tag-ruleset.json`
   for the developer to run once this branch has merged. Never apply it yourself.`
  If step 9 is followed by other numbered steps in the same list, renumber them.
- `templates/README.md`, a paragraph directly after the gate paragraph (the one ending
  `records why it is ungated for now.`):
  `A project that ships releases also protects its release tags. Tropis ships
  `.tropis/templates/release-tag-ruleset.json`: a tag ruleset on `refs/tags/v*` that
  blocks moving a tag, with the repository admin role as the only bypass. Apply it with
  `gh api repos/<owner>/<name>/rulesets -X POST --input .tropis/templates/release-tag-ruleset.json`.
  It blocks neither creating nor deleting a tag: the promote pipeline creates the tag
  and its rollback deletes it with the Actions token, and a bypass for GitHub Actions
  would let every workflow run, a pull request's included, move a tag. Once the
  repository holds a `vX.Y.Z` tag, the `host` step fails until an active tag ruleset
  blocks updating the highest one, as it fails for an ungated main branch; where GitHub
  will not say, it reports that it could not tell and does not fail on that account.`
- `framework/DECISIONS.md`: append `## FW-111: A releasing project's tags are protected
  by a ruleset that blocks moving them, and the host step checks it`, in the format of
  FW-110, recording *Decided* bullets 1–5 (alternatives: blocking deletion too, a
  bypass for Actions, detecting a releasing project from `/release`'s presence, failing
  on an unreadable answer) and naming the backlog item. If FW-111 is taken on
  `origin/main` when you start, use the next free number and say so in the handover.
- `RELEASES.md` `## [Unreleased]`: under *What to do by hand* add
  `**2. Protect your release tags.** If your project ships releases, run
  `gh api repos/<owner>/<name>/rulesets -X POST --input .tropis/templates/release-tag-ruleset.json`.
  Once your repository holds a `vX.Y.Z` tag, the pipeline's `host` step fails until a
  tag ruleset stops it being moved (FW-111).`
  and under *What you can now do*, first:
  `- **Nobody but a repository admin can move a release tag.** Setup ships a tag
  ruleset that blocks updating a `v*` tag and still lets your promote pipeline create a
  tag and roll one back, and the pipeline's `host` step says when a released project's
  tags can be moved (FW-111).`

Every `.md` hunk follows the surrounding paragraph's width.

## Task 5 — verification

Commit, then run and keep the result lines:

```bash
bash scripts/check-blueprint.sh --guard pipeline
bash scripts/check-blueprint.sh --guard set-up-project
bash scripts/check-blueprint.sh --guard release
bash scripts/check-blueprint.sh
```

The full self-check takes about 8 minutes. Then re-break: revert the `host` wiring
(Task 3) alone, re-run the `pipeline` guard, see the new `host` cases fail, restore,
re-run green. Record both runs.

## Task 6 — the handover report

Append `## Handover report` to this plan: what was done per task, the commands run and
their result lines, the re-break, deviations, the source worked from, and Outstanding
(fresh-agent check, move to shipped, merge). Commit and push the branch. Stop.

## Traps

- The stub `gh` exits 99 on any call it does not know: the existing `host` cases fail
  until it answers the new calls, so extend the stub before adding cases.
- The `?` in `rulesets?targets=tag&per_page=100` is a shell glob in the stub's `case`;
  quote the pattern.
- `GITHUB_ACTIONS` empty still prints only the outside-Actions line and asks nothing.
- Do not change `notGatedText` or the main branch's lines: `guards/release.test.js` and
  the existing `host` cases pin them.
- `feature-catalog.yaml` is the specifying session's to edit, not yours.

## Handover report

**Task 1.** Created `templates/github/release-tag-ruleset.json` exactly as given.
`scripts/set-up-project.sh` copies it beside `main-branch-ruleset.json`;
`guards/set-up-project.test.js` lists it among installed files, its test tagged
`covers integration: release-tags-cannot-move#1`. `guards/pipeline.test.js` has the
template test, tagged #1 and #2.

**Task 2.** `scripts/pipeline.mjs` exports `releaseTag`, `refMatches` and
`tagProtection` beside `gateGaps`, with the unit cases the plan lists in
`describe('release tag protection')`, tagged #3. The file already had a
`RELEASE_TAG` constant (`/^v\d+\.\d+\.\d+$/`, for `git tag` lines), so the new ref
pattern is `RELEASE_TAG_REF`.

**Task 3.** `readReleaseTags(repo)` asks matching-refs, then the tag rulesets list,
then each active ruleset in full. `reportReleaseTags` prints the protected or
could-not-tell line to stdout and the summary, or the four movable lines to stderr and
the summary. `hostCommand` runs it after the main branch's lines whenever `readHost`
returned no error, and exits 1 when the main branch has gaps or the tags can be moved.
The `host` stub answers the three new calls (`$STUB_TAGS`, `$STUB_RULESETS`,
`$STUB_RULESET_DIR/<id>.json`, each with `_EXIT` and `_ERR`), `host()` defaults
`tags` and `rulesets` to `[]`, and the seven listed cases are added in a nested
`describe('release tags')`, tagged #3.

**Task 4.** Bootstrap's *The gate*, `/update` step 10, the operator guide paragraph,
FW-111 (free on `origin/main` at the start) and both `RELEASES.md` items, wording as
given.

**Task 5.** Result lines, on the committed branch:

- `bash scripts/check-blueprint.sh --guard pipeline`: `Tests: 321 passed, 321 total`,
  `Guard pipeline passed against a clean composed project.`
- `--guard set-up-project`: `Tests: 29 passed, 29 total`, passed.
- `--guard release`: `Tests: 1 skipped, 106 passed, 107 total`, passed.
- `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect,
  the clean baseline passed, and the framework repository's own guards passed.`

Re-break: with the `host` wiring alone reverted (the tag report removed from both
branches of `hostCommand`) in a throwaway commit, `--guard pipeline` gave
`Tests: 6 failed, 315 passed, 321 total` and `Guard pipeline FAILED` — the six new
`host` cases that need the tag call. Restored, it gave `Tests: 321 passed` again.

**Deviations.** The constant's name, above. Nothing else.

**Source worked from.** None in particular: written against this repository's own
`askGitHub`, `readHost` and `notGatedText`; the fnmatch rules are those the plan states.

**Outstanding** (the specifying session's): the fresh-agent check the command changes
owe, the backlog item's move to `shipped`, and the merge.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22.23.5, git 2.43.0,
Linux x86_64), on the executor's commit `75c15e5`.

- `bash scripts/check-blueprint.sh --guard pipeline`: `Tests: 321 passed, 321 total`,
  `Guard pipeline passed against a clean composed project.`
- The diff of `scripts/pipeline.mjs` read against *Decided*: the tag check runs only when
  the repository answer was read, follows the main branch's lines, fails only on the
  unprotected text, and reports an unreadable answer without failing; the four lines are
  verbatim.
- `git diff --stat origin/main...HEAD`: the files of *File Structure* and
  `docs/backlog-board/BOARD.md` (below); nothing else.
- The full self-check is re-run after the rebase, before the pull request opens; its
  required check on the pull request runs it again.

Fresh-agent check of the two command changes, run as a Claude Code subagent on Claude
Opus 5.5 (the Large pick `dispatch.mjs` names) in the same cloud session, with only the
repository: asked to play bootstrap's *The gate* for an invented public project that
ships releases, and `/update` for an invented project holding `v1.0.0` and `v1.1.0`
whose take adds only the tag ruleset. It printed both ruleset commands at the gate with
the creation and deletion caveat, chose update step 10 and not step 9, said the
developer runs it once the update branch has merged, and quoted "never run it yourself"
and "Never apply it yourself" as why it would not run them. It found what the change
meant it to find.

### Tests changed

- `guards/set-up-project.test.js`: **adapts**. Read on its own, the diff adds one path to
  the installed-files list and a covers tag; no expectation moves.
- `guards/pipeline.test.js`: **adapts**. Read on its own, the diff adds cases and extends
  the `host` stub with three answers whose defaults (`[]`) leave every existing case's
  calls and output as they were; no existing expectation moves.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects;
nothing.

The handover is accurate. It names no tool versions for its runs; the re-runs above
carry them. `docs/backlog-board/BOARD.md` was regenerated by the board hook when the
`covers` tags moved this item's criteria from gap to tested; it is generated truth, kept
and rebuilt here with the move to `shipped`.

The probe noted two things outside this plan: `/update` step 9 says "the two settings"
where bootstrap now lists three, and step 10 offers no way out for a developer who will
not apply the tag ruleset other than recording `ungated`.

Rebased onto `origin/main` after end-to-end-evidence-on-every-run merged: its decision
took FW-111, so this plan's decision landed as **FW-112**, and both release notes say
FW-112. The decision record and the board conflicted; both resolved mechanically,
keeping both sides and rebuilding the board.

### Outstanding disposition

- The handover's Outstanding (fresh-agent check, move to shipped, merge): done here.
- Whether the pipeline's token may list rulesets is observed on the first run of a
  released project after a release carrying this is installed; if it may not, the step
  says it could not tell and passes, by design.
- Step 9's "two settings": dropped, a wording slip that predates this plan and misleads
  nobody, since step 9 tells the agent to ask as bootstrap does.
- No opt-out for the tag ruleset alone: dropped. A project on GitHub that can have the
  main branch ruleset can have this one, and one that cannot records `ungated`, which
  skips both.

### Learnings routed

None that generalise: the plan's own claims held, and the one deviation (an existing
`RELEASE_TAG` name) is local.

### Merged because

The template, the setup copy, the host check and the documents match the plan, the
host cases cover each outcome and a re-break turns six of them red, and the guards, the
self-check and a fresh-agent check of the command changes pass.
