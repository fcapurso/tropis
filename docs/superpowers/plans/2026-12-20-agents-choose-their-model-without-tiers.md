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
| `guards/take-version.test.js` | **changes** — stops holding: an update keeps a project's `docs/model-picks.md`; allowed by: decision 8. The case's other half takes a changed framework document other than `model-tiers.md` |
| `guards/doc-currency.test.js` | **adapts** — the staleness case stops reading the picks file and its message changes; the replay showed its main-branch version still passes, so no expectation it held moves (corrected at review from **changes**) |
| `guards/framework-integrity.test.js` | **adapts** — the exemption of `docs/model-picks.md` goes; the replay showed its main-branch version still passes, so no expectation it held moves (corrected at review from **changes**) |
| `fixtures/defects/stale-picks/docs/model-picks.md` | deleted: the planted stale picks file, which the staleness guard no longer reads (added at review) |
| `scripts/check-conformance.sh` | the `stale-picks:doc-currency` case goes (added at review) |
| `commands/release.md` | its example of an optional step no longer names refreshing model picks (added at review) |
| `guards/trigger-probe.test.js` | **adapts** — the list of command names loses `refresh-model-tiers`; no expectation moves |
| `feature-catalog.yaml` | the item's claim and move to shipped; the shipped items that listed the deleted tier document or command under `modules` stop naming them, each with a comment (the specifying session, at review) |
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

## Handover report

Executed in a Claude Code cloud session (Linux x86_64; git 2.43.0, node v22.23.5), in the
worktree `../tropis-models-without-tiers` on branch
`plan/agents-choose-their-model-without-tiers`, cut from `origin/main` by the dispatching
session. Nothing was done in the specifying session's checkout.

### Task completion

- **Task 0** — done. `git fetch origin`; `origin/main` still held `sprint.mjs launch`,
  `run` and `watch`, `scripts/team-member-cli.mjs` and its guard, so decision 7 applied
  and `guards/team-member-cli.test.js` was changed. Pushed after every task.
- **Task 1** — done: `framework/included-models.md`, `scripts/included-models.js`, the
  line in `scripts/installed-scripts.txt`, unit cases in `guards/dispatch.test.js`
  (*the list of included models*). Not strictly test first: the reader was written
  before the new cases were first run (they need a commit to run), so I did not see them
  red.
- **Task 2** — done: `dispatch.mjs` (`--models`, `--model`, no `--tier`, no picks, no
  tier refusal), `plan-binding.js` (tier and pick code gone, `parseSubscriptions` and the
  `Model tier` anchor kept, `renderThinPrompt` prints the Model line),
  `framework/model-tiers.md` deleted, `guards/dispatch.test.js` and
  `guards/subscriptions.test.js` rewritten.
- **Task 3** — done: `sprint.mjs` per-team-member models, the launcher per decision 7,
  `guards/sprint.test.js`, `guards/team-member-cli.test.js`.
- **Task 4** — done: `take-version.mjs`, the comment in `pipeline.mjs`,
  `guards/take-version.test.js`, `guards/doc-currency.test.js`, the fixture moved with
  `git mv`, `guards/framework-integrity.test.js`.
- **Task 5** — done: `commands/refresh-model-tiers.md` deleted,
  `guards/trigger-probe.test.js` adapted; `.github/scripts/trigger-probe.mjs` did not
  name the command and is unchanged (row dropped: nothing to change). The Task 5 grep
  could only come clean after Task 6, since the documents naming the command are Task 6's.
- **Task 6** — done: every document row, FW-132 with Status lines, `RELEASES.md`, the
  document cases for criterion 3 in `guards/dispatch.test.js`.
- **Task 7** — done; the self-check fails on one conformance case outside the file list
  and the replay shows two rows it cannot prove (*Verification results*, *What the plan
  got wrong*).
- **Task 8** — this report.

### Verification results

All on Linux x86_64, node v22.23.5, git 2.43.0, in a Claude Code cloud session.

`bash scripts/check-blueprint.sh --guard <name>`, each from the commit it followed:

| Guard | Commit | Result |
|---|---|---|
| dispatch | 199dc21 | `Tests: 47 passed, 47 total` · `Guard dispatch passed against a clean composed project.` |
| subscriptions | 02b9873 | `Tests: 3 passed, 3 total` |
| plan-dispatchable | 02b9873 | `Tests: 20 passed, 20 total` |
| sprint | 44fee0a | `Tests: 70 passed, 70 total` |
| team-member-cli | 44fee0a | `Tests: 28 passed, 28 total` |
| doc-currency | 0211d55 | `Tests: 2 passed, 2 total` |
| framework-integrity | 199dc21 | `Tests: 1 passed, 1 total` (at 0211d55 it failed, as expected, on the documents Task 6 then rewrote) |
| decision-titles | 199dc21 | `Tests: 17 passed, 17 total` · `Guard decision-titles passed against the export of HEAD.` |

`node .github/scripts/rule-budget.mjs check` → `rule-budgets: 7 rule files within budget`.

`bash scripts/check-blueprint.sh` at 199dc21, last lines:

```
Clean baseline: every guard must pass
  ok          clean baseline

Output of each failing run: …/.self-check/logs/20261220T152601Z-199dc21
1 problem(s). A guard that cannot fail is not evidence.
…
Self-check FAILED: conformance or the clean baseline (above).
```

The one problem: `NOT CAUGHT  stale-picks            doc-currency passed against a broken project`.
`stale-verification` is still caught: `caught      stale-verification     doc-currency`.
Every framework-repository guard and every planted defect there was caught or passed.

`node scripts/replay-tests.mjs docs/superpowers/plans/2026-12-20-agents-choose-their-model-without-tiers.md`:

```
replay of docs/superpowers/plans/2026-12-20-agents-choose-their-model-without-tiers.md at 199dc21:
replay `guards/dispatch.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
replay `guards/subscriptions.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
replay `guards/sprint.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
replay `guards/team-member-cli.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
replay `guards/take-version.test.js`: fails — its main-branch version fails on this branch's code (exit 1)
replay `guards/doc-currency.test.js`: passes — its main-branch version passes on this branch's code; correct the plan or the test
replay `guards/framework-integrity.test.js`: passes — its main-branch version passes on this branch's code; correct the plan or the test
```

Where the five fail: none fails only on the expectation its row names. `dispatch` fails to
load (`does not provide an export named 'parseLastVerified'`); `subscriptions` and
`take-version` fail on `framework/model-tiers.md` being absent (copy or edit of the
deleted file) — `take-version`'s one failing case is the row's own case; `sprint` (57 of
61) and `team-member-cli` (23 of 30) fail almost everywhere because the old tests'
`FILES` lists lack `included-models.js`, which `sprint.mjs` now imports, so the installed
script does not load.

The Task 6 greps, over `commands/ framework/ rules/ scripts/ guards/ templates/ docs/user/
bootstrap.md README.md AGENTS.md .github/`:

- `grep -rn 'refresh-model-tiers'` (leaving out `framework/DECISIONS.md`): nothing.
- `grep -rn -i -e 'model tier' -e 'model-tiers' -e 'model picks' -e '--tier' -e 'Large tier' -e 'Large pick'`
  (leaving out DECISIONS, `guards/decision-titles.test.js`): plan headers in fixtures
  (`guards/dispatch.test.js:31`, `guards/review-records.test.js:33`,
  `guards/plan-overlap.test.js:60`); the cases that prove a tier is ignored or refused
  (`guards/dispatch.test.js:683–744, 869`); `framework/dispatch.md:43` and
  `scripts/plan-binding.js:422, 440, 455`, which say an old plan's tier is ignored and keep
  it as an anchor (decision 5); the comments and message of `pipeline.mjs`,
  `take-version.mjs`, `dispatch.mjs:73` about what is gone; the planted Covers line in
  `scripts/check-blueprint.sh:232`; and **`commands/release.md:224`**, present-tense, outside
  the file list (*Outstanding*).
- `grep -rn 'model-picks'`: only `scripts/take-version.mjs`, `scripts/pipeline.mjs`,
  `scripts/user-docs.mjs`, `guards/take-version.test.js` and `guards/pipeline.test.js`.

### Scope

`git diff --stat origin/main...HEAD` lists 34 files. Every one is in the File Structure
table, `docs/backlog-board/BOARD.md` included (rebuilt by the installed release's commit
hook). Rows with no change: `.github/scripts/trigger-probe.mjs` (it does not name the
command), `feature-catalog.yaml` and `docs/backlog-board/bands.yaml` (the specifying
session's). Worktree used: `/home/user/tropis-models-without-tiers`.

### Judgment calls

- **FW-132, not FW-131.** The plan for `framework-supports-claude-code-only`, which merges
  first, takes FW-131; taking the next number spares a renumbering at rebase.
- **FW-018's two paths are now plain text** (three backtick pairs removed), beyond its
  Status line, so the `docs/model-picks.md` exemption could go without the integrity
  guard failing on FW-018 (*What the plan got wrong*).
- **A model in more than one tool** is named in the first tool, in the cell's order, whose
  recorded subscription includes it.
- **`sprint.mjs start --model`** with the same id twice is refused with the `--model takes`
  line. `models` is written only when a model was agreed, so a sprint without one keeps
  the record it had; `drop` keeps the key only where it was.
- **`add <id> --model` for a backlog item joining a bundle another id leads is refused**,
  with `Sprint: <id> joins <leader>'s team member, whose model was agreed at its start; add
  it without --model.` The plan says what such an `add` prints, not what its `--model`
  does; recording it would change the leader's model silently.
- **`dispatch.mjs`** checks `--model` before reading the plan, so a refused model is
  reported even for a plan with other problems; a second plan path is the usage.
- **The launcher** uses the agreed model only where that tool includes it under a
  command-line name, else the most capable included in that tool.
- **Launcher and Cursor hunks changed only as the removals forced:** in `scripts/sprint.mjs`,
  `teamModelFor` and the two `launch` hunks (the comment above `found` and the line it
  prints); `guards/team-member-cli.test.js`, the `pickForTool` describe replaced and
  *launch without --model* rewritten; `templates/README.md`, the sentence ending the
  sprint paragraph (`They start on the model agreed for them…`); `commands/sprint.md`, the
  `launch` sentence. Each is a hunk of its own except the `templates/README.md` one, which
  sits two lines from the sprint paragraph's edit.
- **Cases deleted with their code:** the `pickForTool` unit cases (team-member-cli; the
  per-tool reasons are now unit cases of `modelChoice` in `guards/dispatch.test.js`), and
  the `dispatch.test.js` case on `parseSubscriptions` and the inclusion table, whose
  `parseSubscriptions` half is now exercised through `includedModels`.
- **`bootstrap.md`'s pruning bullet for the tier files is removed, not replaced:** the
  list is read by `/dispatch` and `/sprint`, so it is not something to prune.
- **`AGENTS.md`'s example** is now `.github/workflow-triggers.yaml`, an exemption the
  integrity guard holds.
- **`docs/user/reference.md`** gets no row for the list: its table names `.claude/` as a
  whole, not each framework document.
- **Provenance:** written from this repository's own code and names; no outside source.

### What the plan got wrong

- **An unlisted planted defect.** `fixtures/defects/stale-picks/docs/model-picks.md` and
  the line `stale-picks:doc-currency` in `scripts/check-conformance.sh` (line 46) plant a
  stale picks file for `doc-currency` to catch. Decision 9 takes the picks file out of that
  guard, so the case is no longer a defect and the self-check reports it NOT CAUGHT. Both
  files are outside the File Structure table; I left them. The fix is to delete the
  fixture folder and that `CASES` line.
- **Two `**changes**` rows the replay cannot prove.** `doc-currency`'s main-branch version
  reads `docs/model-picks.md` only when one exists, and no composed project has one;
  `framework-integrity`'s main-branch version only adds an exemption, which cannot fail on
  code that names the file nowhere. Both pass on this branch, and the replay says to
  correct the plan or the test. The other five fail, but on setup (a deleted file, removed
  exports, an import the old `FILES` lists lack), not only on the named expectation.
- **"Change only the Status line" and "remove the exemption" conflict:** FW-018 named
  `docs/model-picks.md` and `.claude/framework/model-tiers.md` in backticks, which the
  guard scans in the installed `DECISIONS.md`.
- **`commands/release.md` line 224** gives `**3. Optional: refresh your model picks.**` as
  its example of an optional step; it is not in the table.
- **Task 5's grep** cannot come clean at Task 5: the documents that name the command are
  Task 6's rows.
- **FW-131** is also the number `framework-supports-claude-code-only` plans to take.

### Outstanding

- The self-check stays red on `stale-picks` until the fixture and its `CASES` line go
  (outside this plan's table).
- `commands/release.md:224` still names refreshing model picks.
- The replay rows for `doc-currency` and `framework-integrity` need the reviewer's
  disposition (plan correction or a test that can tell old from new).
- The fresh-agent check of the `framework/workflow.md`, `framework/dispatch.md` and
  `rules/planning.md` changes is the specifying session's; the docs commit says so.
- After rebasing on `framework-supports-claude-code-only`: its removal of the launcher and
  Cursor will conflict with the launcher hunks above, and the decision number may need to
  follow whatever it took.
- This repository's own `docs/model-picks.md` is untouched, as decision 8 says; the
  update that installs this release deletes it.

## Review record

### Checks re-run

By the specifying session, git 2.43.0 and node v22 on Linux x86_64, in a Claude Code
cloud session, on the executor's handover `4ab3842` plus the review's two commits:

- `bash scripts/check-blueprint.sh`, whole, at the review's fix: `Self-check passed:
  every guard caught its defect, the clean baseline passed, and the framework
  repository's own guards passed.` At the executor's handover it failed on one case,
  `NOT CAUGHT  stale-picks`, as the handover says (see Found).
- `bash scripts/check-blueprint.sh --guard dispatch`: `Tests: 47 passed, 47 total`;
  `--guard sprint`: `Tests: 70 passed, 70 total`.
- Re-broken: with one line naming a model of the list appended to `framework/workflow.md`
  in a throwaway commit, `--guard dispatch` gave `Tests: 1 failed, 46 passed, 47 total`,
  the failing case *names no model of the list in the workflow, the rules or the
  commands*; with the commit dropped, 47 passed.
- `node scripts/replay-tests.mjs` on this plan at `9239a11`, after the two rows were
  corrected to adapts: five lines, each `fails`, exit 0 (quoted under Tests changed).
- By hand, in a scratch project set up with `scripts/set-up-project.sh` from the branch:
  `dispatch.mjs --models` with no record printed `No model can be named: which
  subscriptions the developer holds is not recorded on this machine. …`; with a Max
  record it listed four models, most capable first; `--model` with a command-line name
  printed `… — included in the Max subscription.`; an unknown model, and the most
  capable model under a Pro record, were each refused with exit 1 and the list of what
  is included; `--tier Large` printed the usage and exit 1.
- The diffs of `scripts/included-models.js`, `scripts/dispatch.mjs`, the workflow, the
  planning rule, the commands and the new decision read against the plan's Behaviour
  tables and Target content; they say what it says. The executor's choices the plan
  left open are kept: `add --model` is refused for an item that joins a bundle another
  id leads, a model is named in the first tool that includes it, and `--model` is
  checked before the plan is read.

**Fresh-agent check (`framework/workflow.md`).** The `claude` command line is not signed
in inside this container, so the probe ran as a subagent of this session on Claude Fable
5.2, in the same scratch project, with a Pro subscription given through
`TROPIS_SUBSCRIPTIONS`. The prompt said it was a probe to be discarded and gave an
invented task: a plan whose every edit is verbatim is about to go to an executor and
then to a reviewer; work out which model each runs on and confirm each is allowed. It
found the sentence in *Who does what* through the entry file, ran `dispatch.mjs
--models` (three models, the first being the most capable a Pro subscription includes),
chose the smallest for the executor and the first for the reviewer, and confirmed each
with `dispatch.mjs --model`, which answered `… — included in the Pro subscription.`; it
also tried the model above those, which was `Refused: … not a model the developer's
subscriptions include`, exit 1. The session it ran in had the installed release's older
workflow in context, which still names tiers, and it followed the project's own files.
A subagent's calls are quoted from its own report: this session cannot read them itself.

**After the rebase.** `framework-supports-claude-code-only`, which merged first, deleted
Cursor's parts and the launcher from the same files. The conflicts were resolved by the
reviewing session: its deletions stand (the launcher, `guards/team-member-cli.test.js`,
the ways `claude` and `cursor`, every Cursor sentence), this plan's removals and
additions stand beside them, both decisions and both release notes are kept, and the
board was rebuilt. The row for the deleted launcher guard left the File Structure table.
One real fault came out of it: `sprint.mjs` took `--model` on every command, which a
case of the other plan refuses; it is now an option of `start` and `add` alone. Then
`--guard dispatch` (47 passed), `--guard sprint` (74 passed), `--guard subscriptions` (3
passed) and `--guard take-version` (78 passed) ran again, the replay ran again (lines
under Tests changed), and the whole self-check is the pull request's required check.

### Found

Public exposure: the diff was read for private material; nothing found.

- **A planted defect the plan did not list stopped being one.**
  `fixtures/defects/stale-picks` plants a stale picks file, which the staleness guard no
  longer reads, so the self-check reported it not caught. Fixed at review, mechanically:
  the fixture and its line in `scripts/check-conformance.sh` go. A fault of the plan.
- **`commands/release.md` gave refreshing model picks as its example of an optional
  step.** Reworded at review to a step that exists. A fault of the plan's file list.
- **Two rows marked changes moved no expectation.** The replay showed the main-branch
  `guards/doc-currency.test.js` and `guards/framework-integrity.test.js` still pass on
  this branch, so both rows now read adapts. A fault of the plan.
- **Six shipped backlog items named the deleted tier document or command under
  `modules`**, and the installed backlog check fails while a shipped item names a module
  that does not exist. Fixed at review, mechanically: each drops them, with a comment
  saying what withdrew them. A fault of the plan, which the planning rule's "something
  else claims a path you are deleting" should have caught.
- The plan's Task 5 grep could not come clean before Task 6, and it gave FW-131, which
  the plan that merges first also takes; the executor used FW-132.
- The probe's remarks, each dropped with its reason: "a smaller, faster one" does not
  choose between two smaller models, and "effort" has no command behind it — both are
  the judgement the sentence leaves to the session on purpose, and the backlog item
  asks for the sentence, not a table; a reviewer's model is checked with the bare
  `--model`, which the sentence names; FW-053's topics still say "model tiers", which is
  how a search for the old words finds what replaced them.
- `dispatch.mjs --models` does not print a subscription's note, such as a share of a
  weekly limit, which a session choosing a model would want to see. Not asked for by a
  criterion: captured as a backlog idea (Outstanding disposition).

### Outstanding disposition

- The fresh-agent check: done, above.
- The rebase on `framework-supports-claude-code-only`: done by the reviewing session
  before the merge (see Merged because).
- This repository's own `docs/model-picks.md` stays until a release carrying this change
  is installed here, whose update deletes it: nothing to do now.
- `--models` showing a subscription's note: a backlog idea, added to the paperwork queue
  after this merge by the reviewing session, `included-models-show-their-limits`.
- Nothing keeps the shipped list current except a maintainer reading the vendor's pages
  at a release: the same idea's sibling, `included-models-are-read-at-each-release`,
  added with it.

### Learnings routed

- A plan that removes something a guard reads greps `fixtures/defects/` and
  `scripts/check-conformance.sh` for it, as it greps the guards: recorded in the
  project's delivery notes for the next plan. The planning rule already says to grep
  for what claims a path; no rule change.
- A row is marked changes only when a clean project would see the old expectation fail;
  an exemption or a scan that only matters where a project has the file is adapts. No
  durable change: the replay catches it, as it did here.

### Merged because

Every criterion is covered by a tagged case that passes, the self-check passes whole,
the fresh-agent check found the sentence and the refusal, and what the review fixed was
mechanical and is declared above.

### Tests changed

- `guards/dispatch.test.js` — changes. Stops holding: the prompt prints the tier, the
  picks, their date and a Use line, `--tier` names a pick, and a plan whose tier is not
  one of the five is refused; allowed by criterion 1. Replay:
  replay `guards/dispatch.test.js`: fails — its main-branch version fails on this branch's code (exit 1).
  It fails when it loads, on `parseLastVerified`, an export of the pick code this plan
  removes, so before reaching the named expectations, which rest on that code.
- `guards/subscriptions.test.js` — changes. Stops holding: with `TROPIS_SUBSCRIPTIONS`
  set, dispatch prints a Use line naming the included pick; allowed by criterion 1.
  replay `guards/subscriptions.test.js`: fails — its main-branch version fails on this branch's code (exit 1).
  It fails building its world, on the deleted tier document.
- `guards/sprint.test.js` — changes. Stops holding: `start` and `add` under a session
  sprint end with the Large tier line; allowed by criterion 4.
  After the rebase one more expectation of it moved, in a case the plan that merged
  first had added: the usage line may not name `--model`. It names it again, for `start`
  and `add`; the case still holds that `launch`, `watch` and `--tool` are gone and that
  `--model` on any other command is refused. Allowed by criterion 4.
  replay `guards/sprint.test.js`: fails — its main-branch version fails on this branch's code (exit 1).
  Its world copies the old list of scripts, which lacks the new reader, so the script
  does not load there.
- `guards/take-version.test.js` — changes. Stops holding: an update keeps a project's
  picks file; allowed by decision 8.
  replay `guards/take-version.test.js`: fails — its main-branch version fails on this branch's code (exit 1).
  It fails on the deleted tier document its case edits.
- `guards/doc-currency.test.js` — adapts. Its diff read on its own: the staleness case
  stops reading the picks file and its message changes; no expectation it held moves,
  and its main-branch version passes on this branch.
- `guards/framework-integrity.test.js` — adapts. Its diff read on its own: one exemption
  goes; no expectation moves, and its main-branch version passes on this branch.
- `guards/trigger-probe.test.js` — adapts. Its diff read on its own: one command name
  leaves a list; no expectation moves.
