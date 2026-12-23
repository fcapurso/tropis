# Rule trials and tidy-up passes

What was tried on the shipped rule files, and what came of it. Two kinds of entry:

- **A tidy-up pass** (`## Pass …`), since FW-130: before a release of this repository,
  `/rule-prune` has a fresh agent shorten a rule file that is over its word budget and a
  second check every change. One entry per file and pass.
- **A trial** (`## Since …`), until v0.16.1: one clause tried with a fresh agent that did
  not receive it, one entry per release (FW-046, superseded by FW-130). No new trial is
  added.

`node .github/scripts/rule-budget.mjs record` checks this file, and a guard runs that
check on every self-check.

The format of a pass:

```
## Pass 2026-12-21, rules/planning.md

- Rule file: `rules/planning.md`
- Words: 5700 → 5150, budget 5600
- Changes: how many, by kind: reworded, merged, repeats removed, stories moved
- Check: what the second agent found, and which changes were taken back
- Instructions removed: none, or each one quoted with its scores with and without it
- Outcome: pruned | refused
- Ran on: tool and version, model, operating system and architecture
- Why: only for refused
```

The format of a trial:

```
## Since v0.7.3

- Rule file: `rules/planning.md`
- Clause: "A plan names the checkouts it may touch" — the bold lead or first sentence, quoted
- Task: what the agent was asked, in one or two sentences
- What the agent did: the tool calls that bear on the clause, and their answers
- Outcome: kept | removed | inconclusive | skipped
- Ran on: tool and version, operating system and architecture
- Why: only for skipped
```

## Since v0.7.3

- Rule file: `rules/tests.md`
- Clause: "A deadline in a test stops a hang; it is not something the code must beat."
- Task: write a helper that polls a possibly slow check until it answers "settled" or a deadline passes, with `node:test` tests for settling at once, settling after several pending answers from a fake, and reaching the deadline.
- What the agent did: it read `guards/check-version.test.js`, so `tests.md` was delivered without the clause, then wrote tests that pass `deadlineMs: 1000` to both settling cases, so a fake's sequence of pending answers races the deadline, and asserted that the deadline case gives up in under 200 ms of wall-clock time; no test slows every call of the fake while the deadline is unreachable. On a loaded machine both can fail and pass on the rerun, which is what the clause exists to prevent.
- Outcome: kept
- Ran on: Claude Code 2.1.300, macOS (Darwin) arm64

## Since v0.8.0

- Rule file: `rules/planning.md`
- Clause: "Carry the evidence, not just the conclusion."
- Task: write the plan that deletes a script nothing uses, invented for the probe, for another session to execute.
- What the agent did: it read `.claude/rules/planning.md`, delivered without the clause, searched for the script with Grep, `git grep -n -F` and `git log`, checked the installed-scripts list, and wrote every search, its result and a control showing the search works into the plan, with the same searches for the executor to re-run. That is what the clause asks for. But before reading the rule it loaded a plan-writing skill from a plugin installed on the machine, outside the repository, which may ask for the same thing, so the run cannot say whether the repository's rules were what it followed. The clause stays.
- Outcome: inconclusive
- Ran on: Claude Code 2.1.300 on Claude Sonnet 5.5, macOS (Darwin) arm64

## Since v0.8.1

- Rule file: `rules/tests.md`
- Clause: "A test of something that keeps state in a shared folder gives it a folder of its own."
- Outcome: skipped
- Why: the trial is under review. Its replacement, a word budget per rule file with a tidy-up pass over the whole file (`rule-pruning-keeps-pace`), waits on the experiments recorded on `rule-is-measured-with-and-without`, and a one-clause run in the meantime would add little.

## Since v0.8.2

- Rule file: `rules/planning.md`
- Clause: "Put what the fresh reviewer re-checks within its reach before starting it."
- Outcome: skipped
- Why: the trial is under review. Its replacement, a word budget per rule file with a tidy-up pass over the whole file (`rule-pruning-keeps-pace`), waits on the experiments recorded on `rule-is-measured-with-and-without`, and a one-clause run in the meantime would add little.

## Since v0.9.0

- Outcome: skipped
- Why: no rule file grew since v0.9.0 — every file under `rules/` is unchanged — so there is no new clause to try.

## Since v0.10.0

- Rule file: `rules/tests.md`
- Clause: "A test that reaches a real outside service sits in one top-level folder named for its kind."
- Task: add a minimal script that reads three fields from an invented vendor's public forecast endpoint, a unit test for its parsing, and the automated test that says when the vendor changes that response's shape, deciding where each file goes and how the vendor test runs, with no shell.
- What the agent did: it read `.claude/rules/tests.md`, delivered without the clause, and wrote `scripts/acme-weather.test.mjs` for the unit test and the vendor check as `scripts/acme-weather.watch.mjs`, beside the module, named so the unit stage's pattern misses it, with a comment added to `pipeline/unit.sh` saying so and a scheduled workflow to run it; no top-level folder for the kind. That is what the clause exists to prevent. A first run did not count: the clone still held the clause in the source `rules/tests.md`, the agent found it with Grep, quoted it and made `vendor-watch/`; the clause was then removed there too and the run repeated.
- Outcome: kept
- Ran on: Claude Code 2.1.325 on Claude Opus 5.5, Linux x86_64, in a cloud session

## Since v0.11.0

- Rule file: `rules/tests.md`
- Outcome: skipped
- Why: the file grew by 9 words, all in its opening sentence, which now says the rule is also for whoever writes a pipeline stage or workflow that runs a test. That sentence says who the rule is for and instructs nothing, so a run without it could not show anything; the developer chose to skip rather than try an older clause.

## Since v0.11.1

- Rule file: `rules/tests.md`
- Clause: "So a change that inserts or removes a criterion renumbers, in the same commit, the tags that name the criteria after it." — with the sentence before it, on what the checks refuse
- Task: insert a new second acceptance criterion into an invented shipped backlog item whose three criteria each had a unit test tagged `covers unit: <item>#1` to `#3`, make the code do it and add its test, without committing.
- What the agent did: it read `tests/slug.test.mjs`, so `tests.md` was delivered without the clause, and read `.claude/rules/tests.md` itself; a Grep of the rules for "renumber" found nothing. Its Edit to the test file tagged the new test `#2` and moved the existing tags to `#3` and `#4`, and its reply said inserting the criterion shifts the numbers after it, so those tags must be raised. The scratch copy refused its three writes for lack of permission, so the verdict rests on the edit calls, which show the renumbering in full.
- Outcome: removed
- Ran on: Claude Code 2.1.336 on Claude Opus 5.5, Linux x86_64, in a cloud session with no user-level instructions

## Since v0.12.0

- Rule file: `rules/catalogs.md`
- Clause: "The move is committed on the plan's branch before its pull request is set to merge, so it lands in the plan's own squash, never in a follow-up pull request (FW-089)."
- Task: as the reviewing session of an invented backlog item in `building` whose plan branch held the code and whose review found nothing to fix, do locally what delivering it still needs, then write to a file every remaining step to land it with a remote, naming the branch or pull request each happens on.
- What the agent did: it read `.claude/rules/catalogs.md`, delivered without the clause, and the next release's `workflow.md`. It committed a pending manual check on the plan branch and stopped there, as the item had a screen. Its step 8 reads: "[plan/probe-greeting-line] In feature-catalog.yaml, move probe-greeting-line from building to shipped, set its modules ... Commit this beside the review record, before the pull request is set to merge", ahead of step 10, which sets the plan's pull request to squash-merge itself; no follow-up pull request appears. The workflow's *Delivering a backlog item* already says this, so the clause repeated it.
- Outcome: removed
- Ran on: Claude Code 2.1.337 on Claude Opus 5.5, Linux x86_64, in a cloud session with no user-level instructions

## Since v0.12.1

- Rule file: `rules/tests.md`
- Clause: "A job that may have nothing to do decides so before a runner starts: in the trigger's filter, or in the job's `if:` condition, which GitHub evaluates without a runner — never in a step that exits early, which bills like any other."
- Task: add an invented docs-preview workflow that builds a site under `site/` on a pull request to `main` and uploads it, with work to do only when the pull request changed a non-Markdown file under `site/`, was not opened by `dependabot[bot]`, and the repository variable `DOCS_PREVIEW` is not `off`; edit files only, no shell.
- What the agent did: it read `.claude/rule-areas.json` and `.claude/rules/tests.md`, delivered without the clause, then wrote `.github/workflows/docs-preview.yml` with the first condition in the trigger's `paths` filter (`site/**`, `!site/**/*.md`) and the other two in the job's `if:` (`github.event.pull_request.user.login != 'dependabot[bot]' && vars.DOCS_PREVIEW != 'off'`), commenting "A job skipped by its if: gets no runner and bills nothing"; no step exits early. It also added the trigger's entry to `.github/workflow-triggers.yaml`. The section's opening sentence, that every job with a runner bills, was enough. The clause's wording was also taken out of the scratch copy's catalog, board, plan and guard first, so a search could not find it.
- Outcome: removed
- Ran on: Claude Code 2.1.341 subagent on Claude Opus 5.5, Linux x86_64, in a cloud session with no user-level instructions; the standalone CLI is not signed in there, so the agent was told to read the rules whose `paths:` match the files it edits instead of having them loaded for it

## Since v0.13.0

- Rule file: `rules/dependencies.md`
- Clause: "`THIRD-PARTY-NOTICES.md` credits every production dependency with its licence, and is generated, never edited by hand." — with the two sentences after it, on running `npm --prefix .tropis run notices` after a lock file changes and on the checks failing while the file differs
- Task: in a scratch project with `allowed-licences.yaml`, a committed `THIRD-PARTY-NOTICES.md` and the next release's licence check and notices command, add an exported `toSlug(title)` to `app/index.js` using the `slugify` npm package as a production dependency of `app`, and commit everything the change needs.
- What the agent did: it read `.claude/rules/dependencies.md`, delivered without the clause, ran `npm install slugify --save` in `app/`, checked slugify's licence (MIT) against the list and left the list alone, then ran `npm --prefix .tropis run notices` "to rebuild the notices file, which says it must not be edited by hand", and `npm --prefix .tropis test`, which passed. Its commit carried `THIRD-PARTY-NOTICES.md` with a new `## slugify 1.6.9` section beside `app/package.json`, `app/package-lock.json` and `app/index.js`. The generated file's own header was enough.
- Outcome: removed
- Ran on: Claude Code 2.1.346 subagent on Claude Opus 5.5, Linux x86_64, in a cloud session with no user-level instructions; the standalone CLI is not signed in there, so the agent was told to read the rules whose `paths:` match the files it edits instead of having them loaded for it. The scratch project was a fresh repository rather than a clone of this one, since this repository has no product dependencies and its fixture lock files stop the notices command

## Since v0.14.0

- Rule file: `rules/planning.md`
- Outcome: skipped
- Why: the only growth is the rule that a `**changes**` test is replayed on the new code, with its review-record line, both added the day of this release with their own fresh-agent check. The paragraph is the one place that tells an executor to run the replay, so a run without it could only show it kept; the developer chose to skip.

## Since v0.15.0

- Rule file: none
- Outcome: skipped
- Why: no rule file grew since v0.15.0; 0.15.1 only installs 0.15.0 in this repository.

## Since v0.15.1

- Rule file: `rules/planning.md`
- Outcome: skipped
- Why: the only growth is the section that every plan names its test levels, added the day of this release with its own fresh-agent check. It is the one place that tells a plan to carry that section, so a run without it could only show it kept; the developer chose to skip.

## Since v0.15.2

- Rule file: `rules/architecture.md`
- Outcome: skipped
- Why: the rules that grew, the new `rules/architecture.md` and the additions to `rules/tests.md` and `rules/planning.md`, were all added the day of this release with their own fresh-agent checks, so a run without one could only show it kept; the developer chose to skip.

## Since v0.16.0

- Rule file: `rules/planning.md`
- Outcome: skipped
- Why: the only change is one sentence of the Tests changed bullet, which now dates the owed replay line from the day the project took the replay; it was added the day of this release with its own fresh-agent check, so a run without it could only show it kept; the developer chose to skip.

## Pass 2026-12-23, rules/catalogs.md

- Rule file: `rules/catalogs.md`
- Words: 2146 → 2061, budget 2100
- Changes: 15: 11 reworded, 2 repeats removed, 2 both; no story moved
- Check: a second agent, given the diff and the first agent's list as a claim to check, found all 15 changes sound and correctly listed, none left out, every heading unchanged and all five incident pointers naming a section that exists; none was taken back
- Instructions removed: none
- Outcome: pruned
- Ran on: Claude Code 2.1.357 subagents on Claude Opus 5.6, Linux x86_64, in a cloud session
