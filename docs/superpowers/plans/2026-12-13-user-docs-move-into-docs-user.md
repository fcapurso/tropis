# Tropis's own users read its documentation in docs/user — Implementation Plan

> **Shape: built by its author, reviewed by a fresh agent.** The deliverable is prose
> whose wording is the result, so the specifying session writes the pages itself and a
> fresh agent with only the repository, on the Large tier's included pick, reviews the
> branch and writes the review record (`.claude/rules/planning.md`, *Do not rehearse the
> work to write its plan*). The guard is code and is written with its tests first.

**Goal:** someone adopting Tropis reads, per version, how to set a project up, start work
and update it, from filled `docs/user/` pages, while README.md stays a short front door
and the operator guide stays the per-project reference, with no paragraph in two places.

**Backlog item:** `user-docs-move-into-docs-user` in `feature-catalog.yaml` (type chore).
The topic map the developer approved on 2026-12-13 is
`docs/superpowers/specs/2026-12-13-user-docs-topic-map.md`; it decides which section
moves where, and this plan follows it.

**One plan:** what becomes true is one sentence — Tropis's user documentation lives in
`docs/user/`, each topic in one place.

**Model tier: Large** for the review; the author builds.

**Merge authority: self-merge** once the fresh review passes and the developer has
recorded a pass of the preview check in `docs/verification-log.md`.

**Merges after:** project-chooses-its-repository-host

**Manual check owed:** the developer reads the site in preview (criterion 7), through
`/manual-check`.

## Delivers

user-docs-move-into-docs-user

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-user-docs -b plan/user-docs-move-into-docs-user origin/main` |

## Global Constraints

- The repository is public: no names, home paths or another project's internals in a page.
- Pages link off the site only to GitHub addresses; a relative link out of `docs/user/`
  is a dead link in the built site and fails the build.
- Nothing leaves `templates/README.md`. Nothing leaves `README.md` that the topic map
  does not move.
- Every claim a page makes about a command or script is checked against its source in
  `commands/` or `scripts/` before it is written.

## Acceptance criteria (as in the backlog item)

1. A topic map in the item's refs names one owner for each topic README.md and the
   operator guide carry today, approved by the developer; nothing is removed that the
   map does not move.
2. docs/user holds an overview and getting started page, an install and update page
   (/update included), a guide each for the developer, the maintainer and the
   contributor, a reference, a troubleshooting page and a data and security page, each
   filled; no skeleton placeholder text is left.
3. The troubleshooting page lists each STOPPED line the merge token, overlap and sprint
   waits print, and each reason main-status gives for a pull request that did not merge,
   with what the reader does.
4. README.md stays a short front door: what Tropis is, how to start, where the
   documentation is.
5. No paragraph lives in two places; the reference links the operator guide; a check
   fails when a page under docs/user repeats a paragraph of README.md or
   templates/README.md.
6. CONTRIBUTING.md, framework/, decision records and plans stay off the site; the
   contributor guide links CONTRIBUTING.md.
7. `node .tropis/scripts/user-docs.mjs build` builds with no dead link, and its release
   notes page shows the released versions. The developer reads the site in preview and
   records a pass.

## Decided by the specifying session

- **The operator guide keeps every paragraph.** It is what an adopter's agent reads for
  the installed version, and about a dozen guards pin its claims. Pages link to its
  sections by name as "your project's `.tropis/README.md`".
- **Links to files off the site go to GitHub** (`https://github.com/fcapurso/tropis/blob/main/...`):
  a relative link out of `docs/user/` is a dead link in the built site.
- **README's Documentation line links `docs/user/`** in the repository; the item
  `tropis-releases-publish-its-user-docs` replaces it with the published address.
- **A defect in the shipped build is fixed here, in the source.** The release notes page
  failed to render because VitePress evaluated a `{{ … }}` the notes quote, which blocks
  criterion 7. The fix ships with the next release; until then this repository's preview
  is built with the source script from a scratch copy.
- **The guard runs on this repository only**, in the framework's own guards: it reads
  `README.md`, `templates/README.md` and `docs/user/`, which a composed project does not
  have as this repository has them. A paragraph is a block between blank lines, or one
  list item; tables, headings, code and blocks under 12 words are skipped; text is
  compared with whitespace collapsed and Markdown emphasis and backticks removed.

## File Structure

| File | Change |
|---|---|
| `docs/superpowers/specs/2026-12-13-user-docs-topic-map.md` | the approved topic map |
| `docs/user/index.md` | filled: overview, who it is for, how it works, where it stands |
| `docs/user/getting-started.md` | filled |
| `docs/user/install.md` | filled: what it needs, install, update |
| `docs/user/guides/index.md` | filled: the three roles |
| `docs/user/guides/developer.md` | new |
| `docs/user/guides/maintainer.md` | new |
| `docs/user/guides/contributor.md` | new |
| `docs/user/reference.md` | filled |
| `docs/user/troubleshooting.md` | filled |
| `docs/user/data-and-security.md` | filled |
| `README.md` | the moved sections leave; a Documentation line |
| `docs/readme/skeleton.md` | this repository's outline: the sections that stay, and Documentation |
| `guards/readme-usable.test.js` | **changes** `both open-source README outlines list requirements once, under What it needs`, `this repository's outline gives Using it day to day the developer's part, sprint first` and `Using it day to day shows /sprint first and not /dispatch or /feature`: stops holding: this repository's outline and README have What it needs and Using it day to day, which the topic map moves to docs/user. The first now holds for the default outline only; the second is replaced by a test that this repository's outline sends those sections to docs/user; the third, /sprint first and no /dispatch or /feature, is retargeted from README's section to the developer guide's *Your part*; allowed by: criterion 1 and criterion 4 |
| `guards/user-docs-repeats.test.js` | new: the pages the map names, the no-repeat and the placeholder check |
| `scripts/check-blueprint.sh` | the guard joins `FRAMEWORK_GUARDS`, with a removed page and a repeated paragraph planted |
| `scripts/user-docs.mjs` | `shownAsWritten`: the release notes page is built inside VitePress's `v-pre` container, so a `{{ … }}` quoted in the notes no longer breaks its rendering (found building this repository's site: RELEASES.md quotes `${{ inputs.commit \|\| github.sha }}`) |
| `guards/user-docs.test.js` | **adapts**: imports `shownAsWritten`; a new describe for it |
| `RELEASES.md` | lines under `## [Unreleased]`: the documentation, and the fix |
| `docs/verification-log.md` | the preview check |
| `docs/superpowers/plans/2026-12-13-user-docs-move-into-docs-user.md` | this plan; the handover report; the review record |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml`, `docs/backlog-board/BOARD.md` | the claim and the move to `shipped` |

## Tasks

1. The guard first: `guards/user-docs-repeats.test.js`, red against today's tree for the
   placeholders. Run with `bash scripts/check-blueprint.sh --guard user-docs-repeats`
   after committing.
2. Fill the pages, following the map, writing anew rather than copying: every moved
   section is rewritten for its page, and the guard proves no paragraph was left behind
   in two places.
3. README, its skeleton and `readme-usable`.
4. `node .tropis/scripts/user-docs.mjs build --out /tmp/user-docs-site` (tags fetched),
   with no dead link, and the release notes page listing the released versions.
5. The full self-check, `bash scripts/check-blueprint.sh`, and `npm --prefix .tropis test`.
6. The preview check through `/manual-check`; the fresh review; the merge.

## Traps

- `bash scripts/check-blueprint.sh` checks committed content only: commit before each run.
- The guard joins `FRAMEWORK_GUARDS`, and each `plant` first runs it on the clean export:
  it must pass there, so the pages are filled before the self-check can pass.
- `project-chooses-its-repository-host` also touches `README.md`: this plan merges after
  it, and the rebase settles README by hand.
- The build needs the repository's tags (`git fetch --tags`) for its version picker.

## Merge criteria

- `bash scripts/check-blueprint.sh` passes; `npm --prefix .tropis test` passes.
- The build in task 4 passes with no dead link.
- The fresh review's record says pass, and the verification log records the preview
  check as `pass`.
- `git diff --stat origin/main...HEAD` lists only the files above.

## Review record

Fresh review of `plan/user-docs-move-into-docs-user` at 4056db7, against `origin/main`,
with only the repository. Verdict: **fail until findings 1 and 2 are fixed**; everything
else may be fixed in the same pass or wait, as each says.

### Checks re-run

- `git diff --stat origin/main...HEAD`: 20 files. Every one is in the File Structure
  table. The topic map is not in the diff (it is already on `main`);
  `feature-catalog.yaml`, `bands.yaml` and `docs/verification-log.md` are not yet in it,
  as expected before the move to `shipped` and the preview check.
- `bash scripts/check-blueprint.sh --guard user-docs-repeats`: passed, 4 of 4, against the
  export of HEAD.
- `bash scripts/check-blueprint.sh --guard readme-usable`: passed, 14 of 14, against the
  export of HEAD.
- `bash scripts/check-blueprint.sh --guard user-docs`: passed, 26 of 26, against a clean
  composed project.
- The two plants and a third, by hand, on a `git archive HEAD` copy run as `run_guard`
  runs it (`FRAMEWORK_ROOT`, `TROPIS_EXPECT_FRAMEWORK=1`, the template Jest config):
  clean 4 passed; `docs/user/troubleshooting.md` removed, 1 failed; the operator guide's
  "An agent creates every branch…" paragraph appended to `reference.md` by
  `plant_repeat`'s own awk and sed, 1 failed; a `<!-- Carries:` comment appended to
  `index.md`, 1 failed. The same paragraph appended with one word recased passed: the
  comparison is exact after normalising, as the plan's decision says.
- Every line of `templates/user-docs/` skeleton text grepped for in `docs/user/`: none
  left. The release notes page keeps its comment, which the build replaces.
- Not run, as instructed: the full self-check, `npm --prefix .tropis test`, and the site
  build of criterion 7. Criterion 7's build and preview are therefore unverified here.

### Tests changed

- `guards/readme-usable.test.js`, `both open-source README outlines list requirements
  once, under What it needs` → `the default README outline lists requirements once…`:
  narrowed to `templates/readme-skeleton.md`; every assertion is kept for the default
  outline. Justified by the topic map, which moves What it needs out of this
  repository's outline.
- `guards/readme-usable.test.js`, `this repository's outline gives Using it day to day
  the developer's part, sprint first` → `this repository's outline sends who, needs, how
  and everyday use to docs/user`: replaced by a test that the five moved headings are
  gone, the Documentation job names `docs/user`, README links `docs/user/index.md`, and
  the three receiving pages exist. Justified (criterion 4, the map); it is the new test
  the plan promises.
- `guards/readme-usable.test.js`, `Using it day to day shows /sprint first and not
  /dispatch or /feature` → `the developer's guide gives the developer's part, /sprint
  first…`: retargeted to `docs/user/guides/developer.md`, `## Your part`, with the
  section's five step names pinned. Justified, and stronger than a drop: the claim
  followed its content. The plan's File Structure row describes all three as "stop
  holding … keep holding for the default outline", which fits the first only (finding
  12).
- `guards/user-docs.test.js`: imports `shownAsWritten` and adds one describe; no existing
  test changed. Justified. The test pins the transform exactly (title outside, body in
  `::: v-pre` … `:::`), which is meaningful for the string, but it cannot show VitePress
  renders the page; see finding 11 on what it is tagged as covering.

`shownAsWritten` itself is right for VitePress 1.x: the site pins `vitepress` 1.6.4
(`templates/docs-site/package.json`), whose markdown has a built-in `::: v-pre`
container that renders its content with Vue's `v-pre`, so `{{ … }}` in inline code or
prose is not interpolated. It is applied only to the generated release notes page
(`scripts/user-docs.mjs:292`). One limit, not a defect today: a line `:::` inside the
notes would close the container early.

### Found

Public exposure: none found. The diff names no person, home path, hostname, session or
another project's internals. The only account name is the repository's own address,
`github.com/fcapurso/tropis`, which `RELEASES.md` and many plans on `main` already carry.

1. **Blocking.** `docs/user/getting-started.md:16` checks out the wrong tag.
   `git tag --list 'v*.*.*' --sort=-v:refname | head -n 1` matches pre-release tags, and
   git's version sort puts `v0.14.0-rc.1` above `v0.14.0`: in this repository today it
   prints `v0.14.0-rc.1`. The workflow says only `vX.Y.Z` is a release. Fix: filter as
   `commands/release.md:157` does —
   `git tag --list 'v*' --sort=-v:refname | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | head -n 1`.
2. **Blocking.** `docs/user/data-and-security.md:15-18` says the three branches on
   `origin` "hold branch names, backlog ids and times, nothing else". False for two of
   them: `tropis/paperwork` holds the queued paperwork commits themselves, plans,
   backlog edits and any prose step, until they land (`scripts/paperwork.mjs:4-11`), and
   `tropis/sprint`'s `sprint.json` holds the decisions team members report with
   `sprint.mjs note <id> <text>` and the reasons given with `mark … parked|stopped`
   (`scripts/sprint.mjs:9-11`, `:29-30`). On the page that says what Tropis keeps, this
   understates it. Fix: say the token holds its holder and the waiting line, the sprint
   record holds the agreed items, their marks and the notes and reasons sessions report,
   and the queue holds the paperwork commits waiting to land.
3. Not blocking. `docs/user/troubleshooting.md:37`, `PARKED: <why>`: an item moves back
   to `shaped` only when parked after its claim; parked before it, nothing in the backlog
   changes (`framework/workflow.md`, *Delivering a backlog item*). Fix: "and, if it had
   been claimed, has moved the item back to `shaped`…".
4. Not blocking. `docs/user/troubleshooting.md:36`, `STOPPED: the run ended without
   writing a result`: this comes only from a command-line team member (`--way claude` or
   `cursor`) whose process is gone without a result (`scripts/sprint.mjs:477`, `:490`,
   `:675`), not from a closed window of a session member; and "it picks up from what it
   had pushed" is supported by nothing in `scripts/sprint.mjs` or `commands/sprint.md`.
   Fix: name the command-line ways, and say to read its log, which `status` names, before
   starting it again.
5. Not blocking. `docs/user/troubleshooting.md:48`: "as `auto-merge.mjs <N>` does" is an
   incomplete command; it needs `--subject <subject> --body <body>`, or `--rebase` for
   the paperwork queue (`scripts/auto-merge.mjs:7-8`). Fix: give the whole form.
6. Not blocking. Criterion 3 is met for the lines the token, overlap and sprint waits
   name, but a team member started by `sprint.mjs launch` can also end
   `STOPPED: <refusal>` when its wait refuses, such as an id not in the backlog
   (`scripts/sprint.mjs:630-632`). Fix: one row for "any other `STOPPED:` line: the
   command it names refused; fix what it says and start the item again".
7. Not blocking. `docs/user/troubleshooting.md:16` gives only GitHub's stale condition;
   where `origin` is not on GitHub a holder is stale when its branch is absent or has had
   no push for 30 minutes (`scripts/merge-token.mjs:305`). And `:60` quotes
   `Main branch: could not tell`, while `--pull-request` prints
   `Pull request #<N>: could not tell — <reason>.` (`scripts/main-status.mjs:170`). Fix:
   add the non-GitHub clause, and list both forms.
8. Not blocking. `docs/user/install.md:26` says the project "must be" a repository "with
   nothing uncommitted", and `getting-started.md:24` asks for a clean tree. `/bootstrap`
   requires only the root of a git repository (`commands/bootstrap.md`, Stage 0), and
   `scripts/set-up-project.sh` checks no tree state. Fix: state it as advice (setup does
   not commit until its last stage, so a clean tree keeps its changes separable), or drop
   it.
9. Not blocking. `docs/user/install.md:9`: "Versions 18, 21 and 23 are refused by the
   test runner the checks use". Jest's own engines accept 18.14+
   (`.tropis/node_modules/jest/package.json`); 18 is refused by
   `scripts/check-prerequisites.sh:47-51`, for minimatch, which also accepts 23. Fix: "the
   checks refuse 18, 21 and 23", as README had it, without naming the runner.
10. Not blocking. The map gives README's "Where to go next" a **Documentation line**;
    `README.md:60` and `docs/readme/skeleton.md:40` add a `## Documentation` section
    instead, and README's "What your machine needs … are in the documentation" names the
    documentation without linking it. Fix: either move the line into Where to go next and
    link it from Getting started, or record the deviation in the plan's decisions; the new
    readme-usable test follows whichever is chosen.
11. Not blocking. `guards/user-docs.test.js:174` tags the `shownAsWritten` string test
    `covers unit: user-docs-move-into-docs-user#7`, and `docs/backlog-board/BOARD.md` now
    shows criterion 7 as `unit`. Criterion 7 is that the build has no dead link and the
    release notes page shows the released versions; a string transform proves neither.
    Fix: drop the tag, leaving 7 a gap until the manual check covers it, or tag a test
    that builds.
12. Not blocking. The plan's File Structure row for `guards/readme-usable.test.js` says
    all three changed tests "stop holding … they keep holding for the default outline";
    the third was retargeted to the developer's guide instead. Fix: say so in the row.
13. Not blocking. `RELEASES.md:30` opens a `### Fixed` heading; every earlier release
    uses "Smaller corrections" for this (`commands/release.md:243`, 17 uses). Fix: rename.
14. Not blocking. `docs/user/data-and-security.md:57` and `guides/maintainer.md:21-22`
    say a pushed tag cannot be moved; the tag ruleset lets a repository admin move it
    (`commands/bootstrap.md`, Stage 3b). Fix: "cannot be moved except by an admin".

Checked and found accurate: every main-status reason in `troubleshooting.md` against
`scripts/main-status.mjs:188-225`; the token lines against `scripts/merge-token.mjs:418,
466-483`; `STOPPED: waiting on <id>` against `scripts/plan-overlap.mjs:234`;
`PARKED: depends on <id>` against `scripts/sprint.mjs:1144`; `/bootstrap`'s seven steps
in `getting-started.md` against `commands/bootstrap.md`; `/update`'s verdicts, its
`update/<version>` worktree, `.new` files, kept rules and breaking confirmation in
`install.md` against `commands/update.md`, `scripts/check-version.mjs` and
`scripts/take-version.mjs:14-27`; the export-ignored paths against
`scripts/set-up-project.sh`; workflow permissions against
`templates/pipeline-caller.yml`; `TROPIS_RUNS_ON` in public repositories against
`templates/github/tropis-pipeline.yml:42`; the npm scripts against
`templates/package.json`; `/next`'s first lines and two streams against
`scripts/next.mjs`; the flush reminder against `scripts/next.mjs:228-231`; `/release`'s
hold against `commands/release.md:73-75`.

Topic map: README lost exactly Who it is for, What it needs, How it works, Using it day
to day and Where it stands, and nothing else; Getting started gained one sentence.
`templates/README.md`, `CONTRIBUTING.md` and `framework/` are untouched. Each page
carries what the map gives it.

### Outstanding disposition

- Findings 1 and 2 are wrong statements a reader acts on (a command that checks out a
  pre-release; an understatement on the data page) and must be fixed before merge. Both
  are mechanical; the author may fix them on the branch and say so.
- Findings 3–14 are imprecisions or bookkeeping; none misleads a reader into harm. Best
  fixed in the same pass, since each is a line; any left may wait for a follow-up chore.
- The no-repeat guard compares paragraphs exactly after normalising, so a copied
  paragraph with one word changed passes. That is the design the plan decided and
  criterion 5 asks for; a fuzzier match would be a new backlog item, not a defect here.
- Criterion 7's build with no dead link and the release notes page, and the developer's
  preview check, were not run in this review and remain owed before merge.

- **Author, after the review:** all fourteen findings fixed on the branch, each as the
  finding recommends, in the commit that follows this record (finding 10: the
  Documentation line joins *Where to go next*, as the map said, and the Getting started
  sentence links it; finding 11: the `#7` tag removed, criterion 7 being the build and
  the developer's check). Criterion 7's build was run by the author with the source
  script from a scratch copy of `.tropis/`: no dead link, and the release notes page
  lists 0.14.0 down to the first release.

### Learnings routed

- Portable: a "newest release tag" one-liner must filter to `vX.Y.Z`, because git's
  version sort ranks `-rc` suffixes above the release. `commands/release.md` already
  does; a user-facing page copied the shorter form. Worth a line in the documentation
  rule, or a guard that greps `docs/user/` and `README.md` for `--sort=-v:refname`
  without the `grep -E '^v[0-9]+…$'` filter. Otherwise no durable change beyond the
  plan's own.
- Author's disposition: declined as a rule. The workflow and the operator guide already
  say only `vX.Y.Z` is a release; the slip was one command on one page, now fixed and
  read by this review. No durable change beyond the plan's own.

### Merged because

Every acceptance criterion is met. The topic map was approved by the developer on
2026-12-13 and is in the item's refs (1). Every page the map names is filled, and only
the release notes page keeps its comment, which the build replaces (2, guarded). The
troubleshooting page lists every STOPPED and PARKED line and every reason main-status
gives (3, the review's findings 6 and 7 added the last ones). README.md is a front door
linking docs/user (4, guarded by readme-usable). The repeats guard passes and its two
plants are caught (5). Nothing from CONTRIBUTING.md, framework/ or plans is on the site,
and the contributor guide links CONTRIBUTING.md (6). The site builds with no dead link
and its release notes page lists the released versions, with the source script; the
developer recorded a pass of the preview on 2026-12-13 (7). The full self-check and the
installed release's checks pass after the rebase on project-chooses-its-repository-host,
whose README and gh changes were carried into install.md and data-and-security.md.
