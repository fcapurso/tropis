# Agents choose their model without tiers — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a model is chosen by one sentence in the workflow and checked against a short
list of the models each subscription includes, which the framework ships. The five
tiers, the benchmark roster `docs/model-picks.md`, `/refresh-model-tiers`, the pick
logic and a plan's Model tier field are gone. `/dispatch` and `sprint.mjs` still refuse
a model the developer's subscriptions do not include (FW-053), and `sprint.mjs` names
the model each team member starts on.

**Backlog item:** `agents-choose-their-model-without-tiers` in `feature-catalog.yaml`
(type improvement, four criteria). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a model is chosen by the workflow's
sentence from a shipped list of included models, with no tiers.

**Model tier: Medium–large.** What goes, what stays and every printed line are decided
below; the code, the tests and the documents' wording are written against the
repository's own, and a guard or document nobody listed may still name a tier. (This
field is here because the release installed in this repository still requires it.)

**Merge authority: parent review.** The specifying session (the sprint team member)
reviews, runs the fresh-agent check of the framework document and rule changes, writes
the review record, moves the backlog item to `shipped` and merges. Stop after Task 8: no
pull request, no review record, no move to `shipped`, no merge.

**Merges after:** framework-supports-claude-code-only, sprint-launcher-is-removed, replay-names-tests-its-stage-cannot-run, licence-exception-names-its-licence

**No manual check is owed:** nothing here has a screen.

**What the specifying session verified on 2026-12-20, against `origin/main` at `beff063`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/dispatch.mjs` (207 lines) has three modes: `--subscriptions "<tool>:
  <subscription>" ...` writes `<git common dir>/tropis/subscriptions.txt`; `--tier
  <tier>` prints the pick for a tier; `<plan-path>` prints the thin prompt. It reads
  `docs/model-picks.md` and the subscriptions through `readSubscriptions(root)` from
  `scripts/subscriptions.js` (the local record, else `TROPIS_SUBSCRIPTIONS`, entries
  separated by `;`). It refuses a plan whose Model tier is not one of the five, printing
  the table of `.claude/framework/model-tiers.md`.
- `scripts/plan-binding.js` holds the tier and pick code: the `tier` entry of the header
  fields (`{ key: 'tier', name: 'Model tier', cut: true }`), `parseExecutionProtocol`
  (returns `tier`, `merge`, `requires`), `parseLastVerified`, `isStale`, `picksForTier`,
  `isTier`, `TIER_NAMES`, `tierDefinitions`, `tierProblem`, `NO_PICKS_USE`,
  `inclusionTable`, `usagePerTask`, `pickToUse`, `pickForTool`, and the private
  `normalizeTier`, `TIER_ORDER`, `picksFrom`, `cheapest`, `commandLineNames`.
  `parseSubscriptions` (one `<tool>: <value>` line per tool, `none` for no subscription,
  a note in brackets ignored when matching) is there too and stays. `renderThinPrompt`
  prints `**Tier:** … · **Requires:** … · **Merge:** …`, then `**Picks today:**`,
  `**Last verified:**`, a staleness warning and the `**Use:**` line. `withMergesAfter`
  anchors a new `Merges after` line after the last of Requires, Merge authority and
  Model tier.
- `scripts/sprint.mjs` imports `pickToUse`, `pickForTool` and `NO_PICKS_USE`, has
  `const TEAM_TIER = 'Large'`, `teamModelLine(root, env)` (the last line of `start` and
  `add` for a sprint whose way is `session`) and `teamModelFor(root, env, toolName)`
  (the model `launch` starts a command-line run on when no `--model` is given).
  `--model` is parsed for every command into `opts.model` and used only by `launch` and
  `run`. The team members of a sprint are computed by the function documented *The team
  members in sprint order: an entry alone, or a bundle at its first entry* (about line
  946): `{ id, bundle, carried }`.
- `framework/model-tiers.md` (52 lines) defines the tiers and *Agents that run no
  plan*. `commands/refresh-model-tiers.md` (272 lines) is the research command; it is
  also the only place that asks the developer which subscriptions they hold and records
  them.
- Documents naming tiers, picks or the command: `framework/workflow.md` (*Who does
  what*, the Model tier bullet; *Delivering a backlog item* step 3, "on the model the
  plan's tier calls for"; the paragraph **Run the probe on the Large tier's included
  pick**), `framework/dispatch.md` (*Prompts are vendor-agnostic*, "Model tier"; the
  dispatch header bullet; the last two lines of *Handing over in chat*),
  `rules/planning.md` (*Do not rehearse the work to write its plan*, "a higher model
  tier" and `dispatch.mjs --tier Large`; *Decide two things per plan*, the Model tier
  bullet), `commands/dispatch.md` (last paragraph), `commands/sprint.md` (step 2, "the
  model the last line of `start` names: the Large pick…"; the `launch` paragraph; step
  4, "the model the last line of `add` names"), `bootstrap.md` (lines ~113–116 and
  ~357), `templates/README.md` (lines ~173–183 and the command list at ~725),
  `docs/user/reference.md` (two table rows), `docs/user/guides/maintainer.md` (lines
  ~98–101), `docs/user/data-and-security.md` (one table row), and this repository's
  `AGENTS.md` line 42, which names `docs/model-picks.md` as its example of a file in the
  integrity guard's exemption.
- Guards: `guards/dispatch.test.js` (79 mentions: the picks cases at lines ~149–216,
  the tier refusal cases at ~257–292, the describe *dispatch names the pick to use* at
  ~700–915, and a `setup` that copies `framework/model-tiers.md`),
  `guards/subscriptions.test.js` (three cases; its world copies
  `framework/model-tiers.md` and writes a picks file), `guards/sprint.test.js` (the
  expected `start` output at ~347 and the describe *the team member's model* at
  ~1135–1227), `guards/team-member-cli.test.js` (the describes *pickForTool* and *launch
  without --model*, ~466–587), `guards/take-version.test.js` (~287–304: an update keeps
  a project's picks file and takes a changed `framework/model-tiers.md`),
  `guards/doc-currency.test.js` (*framework staleness*: scans `.claude/` documents and
  the picks file for `Last verified:` older than 45 days, skipping installed files that
  are unchanged, and says `Run /refresh-model-tiers.`),
  `guards/framework-integrity.test.js` (the exemption of `docs/model-picks.md`, ~55–58),
  `guards/trigger-probe.test.js` (line 24, a list of command names).
  `guards/review-records.test.js` and `guards/plan-overlap.test.js` only write `**Model
  tier: …**` in a fixture plan's header, and `guards/decision-titles.test.js` only uses
  "model tiers" as sample topics: none of the three needs to change.
- `fixtures/defects/stale-verification/.claude/framework/model-tiers.md` is the planted
  defect `scripts/check-conformance.sh` line 45 (`stale-verification:doc-currency`)
  expects `doc-currency` to catch.
- `scripts/pipeline.mjs` lists `docs/model-picks.md` in `FRAMEWORK_PATHS`, and
  `scripts/user-docs.mjs` names it in `NOT_USER_DOCS_FILE`.
- `scripts/take-version.mjs` deletes a project's Markdown board through the constant
  `MARKDOWN_BOARD` (line ~728) and reports it under `list('Deleted, no longer shipped',
  deleted)` (~925, ~982). Files a release no longer ships are removed from a project by
  the same update, unless the project changed them.
- `scripts/installed-scripts.txt` lists the scripts a project gets.
  `.github/scripts/trigger-probe.mjs` has `NOT_PROBED`; a command file under `commands/`
  needs a `when_to_use` or an entry there.
- `.github/rule-budgets.json` gives `rules/planning.md` 5,700 words; this plan only
  shortens that rule.
- `docs/model-picks.md` of this repository, last refreshed on 2026-12-17, gives for the
  four models Claude Code offers: Claude Fable 5.2 (`claude-fable-5-2`) on Max, Ultra
  and Team Premium, each up to 50% of the weekly limit; Claude Opus 5.5
  (`claude-opus-5-5`), Claude Sonnet 5.5 (`claude-sonnet-5-5`) and Claude Haiku 5.5
  (`claude-haiku-5-5`) on Pro, Max, Ultra, Team Standard and Team Premium. Read that day
  from Claude Code's model-configuration page and Anthropic's pricing page. Cursor's
  pages could not be read on that day or since.
- The highest decision in `framework/DECISIONS.md` is FW-130; other plans of this sprint
  take numbers too. Each decision needs a `**Covers:**` line directly under its heading
  (guard `decision-titles`).
- `RELEASES.md` has a `## [Unreleased]` section other plans of this sprint also add to.
- The sprint's other team members are changing the same scripts: the bundle
  `framework-supports-claude-code-only` with `sprint-launcher-is-removed` removes
  Cursor's parts and `sprint.mjs launch`, `run` and `watch`. Whichever plan merges
  second rebases on the other.

**Decided by the specifying session:**

1. **The list ships with the framework**, as `framework/included-models.md`, installed
   as `.claude/framework/included-models.md` and replaced by every update. Which models
   a subscription includes is a fact about the vendor, the same for every project, so it
   is no longer a project's own data. It lists only models of a tool whose pages could
   be read: Claude Code's four, **most capable first**. Its text is in *Target content*.
2. **The order of the list is the only ranking.** "The most capable included model" is
   the first row one of the developer's subscriptions includes. Nothing reads a
   benchmark, a price or a usage figure.
3. **The subscriptions record stays as it is** (the local file, else
   `TROPIS_SUBSCRIPTIONS`; `dispatch.mjs --subscriptions` writes it). With the research
   command gone, the line a script prints when no subscription is recorded says how to
   record one, and `/dispatch`, `/sprint` and `bootstrap.md` say to ask the developer
   and record the answer.
4. **`/dispatch` checks a model, it does not choose one.** The dispatching session
   chooses by the workflow's sentence and passes `--model <name>`; `dispatch.mjs`
   refuses a name the developer's subscriptions do not include. A model is named by its
   name in the list or its command-line name, in any letter case. `--tier` is removed.
   `--models` lists the included models. The exact lines are in *Behaviour*.
5. **A plan carries no model.** The Model tier field is no longer read: a plan that
   still has one, as every plan written before this does, dispatches as before and the
   field is ignored. No plan under `docs/superpowers/plans/` is edited.
   `withMergesAfter` keeps `Model tier` among its anchors, for those plans.
6. **`sprint.mjs` names a model per team member.** `start` takes `--model
   <id>=<model>`, once per team member the developer agreed a model for, and `add` takes
   `--model <model>`. A model outside the included list is refused and nothing is
   written. A team member with none agreed starts on the most capable included model.
   For a sprint whose way is `session`, `start` prints one line per team member and
   `add` one for the team member it added. The agreed models are kept in the sprint's
   record as `models: { <team member id>: <model name> }`; `drop` removes the entry's.
   `/sprint` proposes a model for each team member with the sprint, by the workflow's
   sentence, and the developer agrees it with the sprint. This is how a routine backlog
   item gets a cheaper team member: today every one starts on the same model.
7. **The command-line launcher changes as little as possible**, because the sprint's
   other plan deletes it. If `sprint.mjs` still has `launch` when you start: without
   `--model` it starts the run on the model agreed for that entry, else the most capable
   model the developer's subscription *in that tool* includes, by its command-line name;
   an explicit `launch --model` stays as it is. If `launch` is gone from `origin/main`,
   skip everything this plan says about it, and `guards/team-member-cli.test.js` with it.
8. **An update deletes `docs/model-picks.md`** from a project that has one, as it
   deleted the Markdown board, and says so in *Deleted, no longer shipped*:
   `docs/model-picks.md — model picks are no longer kept;
   .claude/framework/included-models.md lists the models each subscription includes`. A
   second update finds none and reports nothing. `docs/model-picks.md` stays in
   `FRAMEWORK_PATHS` of `scripts/pipeline.mjs` (so the update that deletes it still
   counts as a framework change) and in `NOT_USER_DOCS_FILE`; reword the comment above
   `FRAMEWORK_PATHS` to say an update deletes it. **This repository's own
   `docs/model-picks.md` is not deleted by this plan:** the installed release reads it
   until a release carrying this change is installed here, whose update deletes it.
9. **The staleness guard keeps its scan of `.claude/` documents** and loses the picks
   file. Its message ends `Check it against its sources again and update the date.` The
   included list carries no `Last verified:` line; it says when its sources were read in
   a sentence. The planted defect moves to
   `fixtures/defects/stale-verification/.claude/framework/included-models.md` (`git mv`),
   keeping a `Last verified:` line with an old date so `doc-currency` still catches it.
10. **One decision record**, the next free FW number (FW-131 unless taken), with a
    `**Covers:**` line, saying decisions 1 to 8 and marking what it supersedes. Change
    only the Status line of each older decision, as the record already does elsewhere
    (`**Status:** Superseded by FW-<n>`, or `Accepted; its … superseded by FW-<n>`):
    FW-018, FW-027, FW-057, FW-060, FW-062, FW-067, FW-069 and FW-070 are superseded;
    FW-064 keeps its variable and its branch rule and loses only "names the included
    pick"; FW-053 stands whole. Rejected alternatives to record: choosing a team
    member's model from its points (tiers by another name, and a guess about work
    nobody has shaped yet); a list each project keeps (the same facts in every project,
    refreshed by nobody); letting a project add a model to the list (no one needs it
    yet; a release carries a new model).

## Delivers

- `agents-choose-their-model-without-tiers`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-models-without-tiers -b plan/agents-choose-their-model-without-tiers origin/main` |

## Global Constraints

- **Edit the source.** Touch nothing under `.claude/`, `.cursor/` or `.tropis/` of this
  repository, nor `CLAUDE.md`. `AGENTS.md` and `.github/scripts/trigger-probe.mjs` are
  in the file list for one edit each.
- **Do not delete or edit this repository's `docs/model-picks.md`.**
- **Add no dependency. Do not lower or skip a guard or a test.** A test goes only where
  the File Structure table marks `**deletes**`, and an expectation moves only where it
  marks `**changes**`.
- **No model's name in the workflow, the rules or the commands.** The names live in
  `framework/included-models.md` alone; tests use invented names (Alder 3, Birch 2).
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Write the code yourself, from this repository's own names;** no outside source.
- **Rewrite the present-tense text; do not append a note beside the old claim.** History
  stays in `framework/DECISIONS.md`, `RELEASES.md`, `docs/history/`, shipped plans and
  the backlog's comments, none of which is edited except as the table says.

## Target content

### `framework/included-models.md`

Write it with this table and this content; the prose may be tightened but must say each
thing below.

```markdown
# Included models
<!-- layer: framework -->

The models each subscription includes, most capable first. An agent Tropis starts runs
on one of these or on the tool's default model, never on a model that would cost extra
on the developer's plan (FW-053). `/dispatch` and `sprint.mjs` read this table and
refuse a model outside it; which model fits which work is the workflow's sentence
(`workflow.md`, *Who does what*).

| Model | Command-line name | Included on |
|---|---|---|
| Claude Fable 5.2 | Claude Code: claude-fable-5-2 | Claude Code: Max (up to 50% of the weekly limit), Ultra (up to 50% of the weekly limit), Team Premium (up to 50% of the weekly limit) |
| Claude Opus 5.5 | Claude Code: claude-opus-5-5 | Claude Code: Pro, Max, Ultra, Team Standard, Team Premium |
| Claude Sonnet 5.5 | Claude Code: claude-sonnet-5-5 | Claude Code: Pro, Max, Ultra, Team Standard, Team Premium |
| Claude Haiku 5.5 | Claude Code: claude-haiku-5-5 | Claude Code: Pro, Max, Ultra, Team Standard, Team Premium |

Read from Claude Code's model-configuration page and Anthropic's pricing page on
2026-12-17.
```

Then, in prose: the order is the ranking, and nothing else ranks the models; a cell
names each tool as `<tool>: <value>, <value>`, tools separated by `;`, and a note in
brackets is ignored when a subscription is matched; a tool whose pages could not be
read has no models here, and an agent in it starts on that tool's default model; which
subscriptions the developer holds is personal and never committed — it is kept in
`tropis/subscriptions.txt` under the git directory every worktree shares, written by
`node .tropis/scripts/dispatch.mjs --subscriptions "<tool>: <subscription>"`, and a
session in a fresh clone, such as a cloud session, is told through the environment
variable `TROPIS_SUBSCRIPTIONS`, set in that environment's settings; the list changes
with a release of Tropis, when a vendor adds a model or moves one between
subscriptions. Do not write `Last verified:` anywhere in it.

### The workflow's sentence

In `framework/workflow.md`, *Who does what*, the sentence "The specifying session
decides two things per plan, independently:" and its Model tier bullet give way to one
decision per plan (merge authority, its text unchanged) and this paragraph, verbatim:

```markdown
**Choose the model and effort that fit the work, from the models the developer's
subscriptions include: a smaller, faster one for mechanical work that follows an
explicit plan, and the most capable one for open-ended judgement, review and
planning.** This holds for every agent a session starts: a plan's executor, a subagent,
a reviewer, a probe, a sprint's team member. `node .tropis/scripts/dispatch.mjs
--models` lists the included models, most capable first, and `--model <name>` refuses
one that would cost extra (FW-053). Where it can name none, start the agent on the
tool's default model.
```

## Behaviour

`<reason>` below is one of three sentences, the first that applies:

| Situation | `<reason>` |
|---|---|
| `.claude/framework/included-models.md` is absent or has no `Included on` table | `this project has no list of included models (.claude/framework/included-models.md).` |
| no subscriptions record and no `TROPIS_SUBSCRIPTIONS` | `which subscriptions the developer holds is not recorded on this machine. Ask them, then run node .tropis/scripts/dispatch.mjs --subscriptions "<tool>: <subscription>", or set TROPIS_SUBSCRIPTIONS.` |
| the list has no model for any recorded subscription | `the list includes no model for the recorded subscriptions, and a model that costs extra is not used (FW-053).` |

A model line is `<Model> (<command-line name>), in <Tool>`; where the list gives no
command-line name for that tool, `<Model>, in <Tool>`.

### `dispatch.mjs`

| Command | stdout | stderr | Exit |
|---|---|---|---|
| `--models`, models included | `Models the developer's subscriptions include, most capable first:` then one `- <model line>` per model | — | 0 |
| `--models`, none can be named | `No model can be named: <reason> Start agents on the tool's default model.` | — | 0 |
| `--model <name>`, included | `<model line> — included in the <Subscription> subscription.` (the first matching subscription, as the list writes it, without its note) | — | 0 |
| `--model <name>`, not included | nothing | `Refused: <name> is not a model the developer's subscriptions include, and a model that costs extra is not used (FW-053).` then what `--models` prints | 1 |
| `--model <name>`, none can be named | nothing | `Refused: <name> cannot be checked: <reason>` | 1 |
| `--model` with no name | nothing | the usage lines | 1 |
| `--tier …` | nothing | the usage lines (it is read as an unknown option, never as a plan path) | 1 |
| `<plan-path> --model <name>` (either order), included | the thin prompt, its model line as below | — | 0 |
| `<plan-path> --model <name>`, not included or not checkable | nothing | the two refusals above | 1 |
| `<plan-path>` | the thin prompt, its model line as below | — | 0 |
| `--subscriptions …` | as today; the file's first line becomes `# Written by dispatch.mjs --subscriptions. Never committed.` | as today | as today |

The thin prompt's header: `**Requires:** <requires> · **Merge:** <merge>` (no Tier),
then one line in place of the picks, their date, the staleness warning and the Use line:

- with `--model`: `**Model:** <model line> — included in the <Subscription> subscription.`
- without, models included: `**Model:** not chosen by the dispatcher. Included, most capable first: <model line>; <model line>; …`
- without, none can be named: `**Model:** the tool's default — <reason>`

Every other check of a plan (headings, header fields that read empty, test marks, rule
projections, isolation) is untouched, and so is the rest of the prompt.

### `sprint.mjs`

| Command | Result |
|---|---|
| `start <ids> --way session`, models can be named | after the archive line, one line per team member in sprint order: `Sprint: <id> starts on <model line>.` for an agreed model, `Sprint: <id> starts on <model line>, the most capable model the developer's subscriptions include.` otherwise |
| `start <ids> --way session`, none can be named, no `--model` | after the archive line, one line: `Sprint: team members start on the tool's default model — <reason>` |
| `start … --model <id>=<model>` (repeatable; any way) | the agreed model is checked and recorded under `models` by the list's name for it |
| `start … --model` whose value has no `=`, or names an id that is not a team member of this sprint (not among the ids, or carried by a bundle another id leads) | exit 1, nothing written: `Sprint: --model takes <team member id>=<model>, once per team member.` |
| `start`/`add` with a model not included | exit 1, nothing written: `Sprint: <model> is not a model the developer's subscriptions include, and a model that costs extra is not used (FW-053). Included: <Model>, <Model>.` |
| `start`/`add` with a model, none can be named | exit 1, nothing written: `Sprint: <model> cannot be checked: <reason>` |
| `add <id> [--model <model>]` under a session sprint | ends with that team member's line, as `start` prints it; where the added item joins a bundle another id leads, with that team member's line |
| `add`/`start` under any other way | no model line, as today |
| `drop <id>` | removes `models[<id>]` |

The usage line and the header comment of `sprint.mjs` name the new option. A sprint
record without `models` reads as an empty one.

`launch` (only if it still exists, decision 7), without `--model`: `Sprint: <id> runs on
<Model> (<command-line name>), the model agreed for it.` or `…, the most capable model
your <Tool> subscription includes.`; or `Sprint: <id> starts on <Tool>'s default model —
<reason>`, where the reasons speak of that tool's subscription alone and a model the
list gives no command-line name for in that tool counts as not included there.

## Test levels

- `unit`: the list's parser and the choice (which models a record includes, the most
  capable, a name matched by either name in any case, a subscription with a note), in
  `guards/dispatch.test.js`; the document cases (the workflow carries the sentence; no
  model named in `framework/included-models.md` appears in `framework/workflow.md`,
  `framework/dispatch.md`, `rules/planning.md`, `commands/dispatch.md` or
  `commands/sprint.md`; the shipped list parses and its first row is included on some
  subscription).
- `integration`: `dispatch.mjs` and `sprint.mjs` run as commands in a throwaway project
  for every row of *Behaviour*; an update deleting a project's picks file, in
  `guards/take-version.test.js`.
- `end-to-end`: the candidate try of the next release, not this plan's.
- `sanity`, `by hand`: not needed.
- Tag the new cases `// covers unit: agents-choose-their-model-without-tiers#<n>` (or
  `integration`), at least one per acceptance criterion: 1 the removal (no `--tier`, a
  plan with or without a Model tier dispatches, the update deletes the picks file), 2
  the list and the refusals, 3 the sentence, 4 the sprint's lines and refusals.

## Traps

- **Run one guard with `bash scripts/check-blueprint.sh --guard <name>` from committed
  `HEAD`** (commit first). `npm --prefix .tropis test`, `npm --prefix .tropis run
  dispatch` and `node .tropis/scripts/sprint.mjs` run the installed release, not this
  source: they show none of this change.
- **The scripts read the list at `.claude/framework/included-models.md` under the
  project root they resolve from their own folder.** A test world must copy
  `framework/included-models.md` there, or write its own with invented models, as the
  worlds copy `framework/model-tiers.md` today.
- **The installed release still requires a Model tier in a plan of this repository**,
  and this plan has one. Do not remove it from this plan or any other.
- **`framework-integrity` fails on a path in backticks that no project has.** After this
  change nothing the framework ships may name `docs/model-picks.md` or
  `.claude/framework/model-tiers.md` in backticks except where a guard's exemption
  allows it; remove the `docs/model-picks.md` exemption and name the file in plain text
  in the new decision and in `take-version.mjs`'s message.
- **A defect fixture must still be caught.** After moving the stale-verification
  fixture, run `bash scripts/check-conformance.sh` (or the self-check) and see
  `stale-verification` still fails `doc-currency`.
- **`guards/host-neutral.test.js`, `guards/installed-files.test.js`,
  `guards/set-up-project.test.js` and `guards/next-report.test.js` hold lists of shipped
  files and what they may do.** A new script file must be in
  `scripts/installed-scripts.txt`; if one of those guards claims a path you added or
  deleted, fix the list it reads and report it under *What the plan got wrong*: do not
  edit a guard outside the File Structure table without saying so.
- **A `**changes**` row is replayed.** After the work is committed, run
  `node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-20-agents-choose-their-model-without-tiers.md`:
  each old test must fail on the expectation its row names. It takes about five minutes
  a test.
- **A guard case that runs a waiting command with `spawnSync` must bound it.**
- **A colon followed by a space inside an unquoted YAML value breaks a test fixture's
  catalog or bands file.**
- **This plan merges after `framework-supports-claude-code-only` and
  `sprint-launcher-is-removed`, one plan that deletes Cursor's parts and the launcher
  from twenty of the files below** (`sprint.mjs launch`, `run` and `watch`,
  `scripts/team-member-cli.mjs` and its guard, the rule projection check in
  `dispatch.mjs`, every sentence naming Cursor). The specifying session rebases this
  branch on it. So, while that plan has not landed: change a passage about the launcher
  or about Cursor only as far as this plan's removals force (code that would no longer
  load, a test that would no longer pass), never reword or tidy one, and keep each such
  edit in a hunk of its own, apart from your other edits to the file. List those hunks
  in the handover under Judgment calls.
- **Another plan may have landed in the same files.** Before Task 1, `git fetch origin`
  and read what `origin/main` now holds of `scripts/sprint.mjs`, `scripts/dispatch.mjs`,
  `scripts/plan-binding.js` and `commands/sprint.md`. Where Cursor's parts or the
  launcher are already gone, this plan's instructions about them are void; say so in the
  handover.

## File Structure

| File | Change |
|---|---|
| `framework/included-models.md` | new: the list (*Target content*) |
| `framework/model-tiers.md` | deleted |
| `commands/refresh-model-tiers.md` | deleted |
| `scripts/included-models.js` | new: parses the list, says which models a subscriptions record includes, finds a model by either name; no process started, no file written |
| `scripts/installed-scripts.txt` | lists `included-models.js` |
| `scripts/plan-binding.js` | the tier and pick code goes (everything named in the verified list except `parseSubscriptions` and the `Model tier` anchor); `renderThinPrompt` prints the Model line |
| `scripts/dispatch.mjs` | `--models`, `--model`; no `--tier`, no picks file, no tier refusal |
| `scripts/sprint.mjs` | per-team-member models (*Behaviour*); no `TEAM_TIER`, no picks file |
| `scripts/take-version.mjs` | an update deletes a project's picks file and reports it (decision 8) |
| `scripts/pipeline.mjs` | the comment above `FRAMEWORK_PATHS` only |
| `framework/workflow.md` | the sentence (*Target content*); step 3 of *Delivering a backlog item* says "on a model chosen as *Who does what* says"; the probe paragraph says to run the probe on the most capable model the developer's subscriptions include, the first `--models` lists, with the same record of model, tool and version |
| `framework/dispatch.md` | the header bullet describes the Model line and the refusal; *Prompts are vendor-agnostic* drops "Model tier"; *Handing over in chat* gives `-- <plan-path> --model <name>` and drops the stale-picks lines |
| `rules/planning.md` | *Decide two things per plan* becomes one decision, merge authority, plus a line that the dispatcher chooses the model by the workflow's sentence and a plan carries none; *Do not rehearse…* says "a more capable model" and "run on the most capable model `node .tropis/scripts/dispatch.mjs --models` lists" |
| `commands/dispatch.md` | names `--model`; when no subscription is recorded, ask the developer and record it |
| `commands/sprint.md` | step 1 proposes a model per team member by the workflow's sentence; step 2 passes `--model <id>=<model>` for each agreed one and starts each team member on the model its line names; step 4 the same for `add`; the `launch` paragraph follows decision 7 if it still exists |
| `bootstrap.md` | no tier document, no command, no picks file; setup asks which subscription the developer holds and records it with `dispatch.mjs --subscriptions` |
| `templates/README.md` | the sprint paragraph says each team member starts on the model the sprint names for it, the most capable included one unless another was agreed; the command list loses `/refresh-model-tiers` |
| `docs/user/reference.md` | the command row and the picks file row go; a row for `.claude/framework/included-models.md` if the table lists framework documents, else none |
| `docs/user/guides/maintainer.md` | the `/refresh-model-tiers` bullet becomes how the subscription is recorded and `TROPIS_SUBSCRIPTIONS` |
| `docs/user/data-and-security.md` | the row for the pages `/refresh-model-tiers` reads goes |
| `AGENTS.md` | line 42 names another example, or none, in place of `docs/model-picks.md` |
| `.github/scripts/trigger-probe.mjs` | only if it names the deleted command |
| `fixtures/defects/stale-verification/.claude/framework/model-tiers.md` | moved to `…/included-models.md` (decision 9) |
| `framework/DECISIONS.md` | the new decision; Status lines of the superseded ones (decision 10) |
| `RELEASES.md` | under `## [Unreleased]`: what you can now do, and by hand — nothing, unless no subscription was ever recorded |
| `guards/dispatch.test.js` | **changes** — stops holding: the prompt prints `**Tier:**`, `**Picks today:**`, `**Last verified:**` and a `**Use:**` line from the picks file, `--tier` names a pick, and a plan whose tier is not one of the five is refused; allowed by: criterion 1. New cases for criteria 1 to 3 |
| `guards/subscriptions.test.js` | **changes** — stops holding: with `TROPIS_SUBSCRIPTIONS` set, dispatch prints a `**Use:**` line naming the included pick; allowed by: criterion 1. It now proves the variable and the local record through `--models` |
| `guards/sprint.test.js` | **changes** — stops holding: `start` and `add` under a session sprint end with `Sprint: team members run on the Large tier. **Use:** …`; allowed by: criterion 4. New cases for every `sprint.mjs` row of *Behaviour* |
| `guards/team-member-cli.test.js` | **changes** — stops holding: `pickForTool` names the Large pick that costs least per task and `launch` says `the pick for the Large tier and above…`; allowed by: decision 7. Only if the file still exists on `origin/main` |
| `guards/take-version.test.js` | **changes** — stops holding: an update keeps a project's `docs/model-picks.md`; allowed by: decision 8. The case's other half takes a changed framework document other than `model-tiers.md` |
| `guards/doc-currency.test.js` | **changes** — stops holding: a stale `docs/model-picks.md` fails the staleness case with `Run /refresh-model-tiers.`; allowed by: decision 9 |
| `guards/framework-integrity.test.js` | **changes** — stops holding: a framework document may name `docs/model-picks.md` in backticks; allowed by: criterion 1 |
| `guards/trigger-probe.test.js` | **adapts** — the list of command names loses `refresh-model-tiers`; no expectation moves |
| `feature-catalog.yaml` | the item's claim and move to shipped (the specifying session) |
| `docs/backlog-board/bands.yaml`, `docs/backlog-board/BOARD.md` | the item's `seen.status`; the board the installed release still rebuilds (the specifying session, and the commit hook) |
| `docs/superpowers/plans/2026-12-20-agents-choose-their-model-without-tiers.md` | this plan; the handover report; the review record (the specifying session) |

A row whose guard turns out to need no change is dropped from the handover's scope with
one line saying why, never edited to justify the row.

## Tasks

### Task 0 — Setup

`git fetch origin`, create the worktree from the Repositories table, `npm --prefix
.tropis ci`, and read the *Traps* entry on what else has landed. Push the branch after
the first commit and after each task, so the work survives a replaced container.

### Task 1 — The list and its reader, test first

Write the unit cases of *Test levels* for the reader in `guards/dispatch.test.js` against
a list with invented models, see them fail, then write `framework/included-models.md`
and `scripts/included-models.js`; add the script to `scripts/installed-scripts.txt`.
Commit.

### Task 2 — `dispatch.mjs` and the prompt

Rewrite the dispatch cases for every `dispatch.mjs` row of *Behaviour* and the three
header lines, then the code: `scripts/dispatch.mjs`, `scripts/plan-binding.js`. Delete
`framework/model-tiers.md`. `guards/subscriptions.test.js` follows. `--guard dispatch`,
`--guard subscriptions` and `--guard plan-dispatchable` pass. Commit.

### Task 3 — `sprint.mjs`

The cases for every `sprint.mjs` row of *Behaviour*, then the code; the launcher per
decision 7. `--guard sprint` (and `--guard team-member-cli` if it exists) pass. Commit.

### Task 4 — The update and the staleness guard

`scripts/take-version.mjs`, `scripts/pipeline.mjs`'s comment, `guards/take-version.test.js`,
`guards/doc-currency.test.js`, the fixture move, `guards/framework-integrity.test.js`.
Those three guards pass and the conformance check still catches `stale-verification`.
Commit.

### Task 5 — The command goes

Delete `commands/refresh-model-tiers.md`; `guards/trigger-probe.test.js`,
`.github/scripts/trigger-probe.mjs` if needed. `grep -rn 'refresh-model-tiers'` over
`commands/ framework/ rules/ scripts/ guards/ templates/ docs/user/ bootstrap.md
README.md AGENTS.md .github/` finds it only in `framework/DECISIONS.md`. Commit.

### Task 6 — The documents

Every document row of the File Structure table, the decision record and `RELEASES.md`.
Then, over the same folders as Task 5 (leaving out `framework/DECISIONS.md`, `guards/`
fixtures that write a plan header, and `guards/decision-titles.test.js`), `grep -rn -i
-e 'model tier' -e 'model-tiers' -e 'model picks' -e '--tier' -e 'Large tier' -e 'Large
pick'` finds nothing in present-tense text, and `grep -rn 'model-picks'` finds only
`scripts/take-version.mjs`, `scripts/pipeline.mjs`, `scripts/user-docs.mjs` and their
guards. `node .github/scripts/rule-budget.mjs check` passes. Commit, with a body: the
specifying session adds the fresh-agent check's result at review.

### Task 7 — Whole checks

`bash scripts/check-blueprint.sh` in the background (about eight minutes), then the
replay of *Traps*. Fix what they find inside the file list; anything outside it goes to
the handover.

### Task 8 — Handover

Append `## Handover report` to this plan with: Task completion; Verification results
(the self-check's last lines, each `--guard` run, the replay's output, the two greps);
Scope (`git diff --stat origin/main...HEAD` against the File Structure table); Judgment
calls; What the plan got wrong; Outstanding. Commit and push. Stop.
