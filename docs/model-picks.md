# Model picks

Which models this project hands each tier to. The tiers are defined in
`.claude/framework/model-tiers.md`; this file is written by `/refresh-model-tiers`.
Each model sits in the tier its fitness supports. Inside a tier, models are listed
least usage per task first. `/dispatch` names, of the picks for a plan's tier and every
tier above it that your subscriptions include, the one that costs least per task; the
second table gives each pick's usage and the subscriptions that include it.

**Last verified: 2026-12-17.**

This pass read Claude Code's side in full, and every board, on 2026-12-17. **It could not
read Cursor's side.** Cursor now calls itself Grok Build, and its documentation,
cursor.com/docs, redirects to docs.grok.com, which the session that ran this pass could
not reach. So which models Cursor offers, the effort it starts each at, which of its
plans include each, and each model's command-line name in Cursor stand as read on
2026-11-02 and 2026-11-04, and every model tagged *(Cursor)* is marked so below. A pass
that can reach docs.grok.com and run `cursor-agent --list-models` should read them again.

| Tier | Models |
|---|---|
| **Large** | Gemini 4 Argon *(Cursor)*; Claude Fable 5.2 *(Claude Code)* |
| **Medium–large** | Claude Opus 5.5 *(all)*; or any pick from a higher tier |
| **Medium** | Grok 4.7 *(Cursor)*; DeepSeek V4.1 Flash 1017 *(Cursor)*; Muse Wonder *(Cursor)*; or any pick from a higher tier |
| **Small–medium** | Claude Haiku 5.5 *(all)*; Claude Sonnet 5.5 *(all)*; GPT-5.6 Sol *(Cursor)*; Gemini 3.8 Flash *(Cursor)*; or any pick from a higher tier |
| **Small** | GPT-5.6 Luna *(Cursor)*; Composer 2.5 *(Cursor)*; GPT-5.6 Terra *(Cursor)*; or any pick from a higher tier |

| Model | Usage per task | Included on | Command-line name |
|---|---|---|---|
| Gemini 4 Argon | $9.14 per task (CursorBench 4.1, High effort; 135,038 tokens per task) | Claude Code: none; Cursor: Pro, Pro+, legacy Ultra, legacy Teams | Claude Code: none; Cursor: gemini-4-argon-high |
| Claude Fable 5.2 | $10.51 per task (CursorBench 4.1, High effort; 108,213 tokens per task) | Claude Code: Max (up to 50% of the weekly limit), Ultra (up to 50% of the weekly limit), Team Premium (up to 50% of the weekly limit); Cursor: none | Claude Code: claude-fable-5-2; Cursor: none |
| Claude Opus 5.5 | $3.87 per task (CursorBench 4.1, High effort; 56,162 tokens per task) | Claude Code: Pro, Max, Ultra, Team Standard, Team Premium; Cursor: Pro, Pro+, legacy Ultra, legacy Teams | Claude Code: claude-opus-5-5; Cursor: claude-opus-5-5-high |
| Grok 4.7 | $6.88 per task (CursorBench 4.1, High effort; 65,850 tokens per task) | Claude Code: none; Cursor: Free, Plus, Premium, Super, Ultra, Teams, Enterprise, Hobby, Start, Pro, Pro+, legacy Ultra, legacy Teams | Claude Code: none; Cursor: grok-4.7-high |
| DeepSeek V4.1 Flash 1017 | unmeasured (no CursorBench 4.1 row) | Claude Code: none; Cursor: Pro, Pro+, legacy Ultra, legacy Teams | Claude Code: none; Cursor: deepseek-v41-flash-1017-high |
| Muse Wonder | unmeasured (no CursorBench 4.1 row) | Claude Code: none; Cursor: Pro, Pro+, legacy Ultra, legacy Teams | Claude Code: none; Cursor: muse-wonder-1.0-high |
| Claude Haiku 5.5 | $0.31 per task (CursorBench 4.1, High effort; 77,196 tokens per task) | Claude Code: Pro, Max, Ultra, Team Standard, Team Premium; Cursor: Pro, Pro+, legacy Ultra, legacy Teams | Claude Code: claude-haiku-5-5; Cursor: claude-haiku-5-5-thinking-high |
| Claude Sonnet 5.5 | $1.41 per task (CursorBench 4.1, High effort; 43,088 tokens per task) | Claude Code: Pro, Max, Ultra, Team Standard, Team Premium; Cursor: Pro, Pro+, legacy Ultra, legacy Teams | Claude Code: claude-sonnet-5-5; Cursor: claude-sonnet-5-5-high |
| GPT-5.6 Sol | $3.00 per task (CursorBench 4.1, High effort; 16,319 tokens per task) | Claude Code: none; Cursor: Pro, Pro+, legacy Ultra, legacy Teams | Claude Code: none; Cursor: gpt-5.6-sol-high |
| Gemini 3.8 Flash | unmeasured (no CursorBench 4.1 row) | Claude Code: none; Cursor: Pro, Pro+, legacy Ultra, legacy Teams | Claude Code: none; Cursor: gemini-3.8-flash-high |
| GPT-5.6 Luna | unmeasured (no CursorBench 4.1 row) | Claude Code: none; Cursor: Pro, Pro+, legacy Ultra, legacy Teams | Claude Code: none; Cursor: gpt-5.6-luna-high |
| Composer 2.5 | unmeasured (no CursorBench 4.1 row) | Claude Code: none; Cursor: Free, Plus, Premium, Super, Ultra, Teams, Enterprise, Hobby, Start, Pro, Pro+, legacy Ultra, legacy Teams | Claude Code: none; Cursor: composer-2.5 |
| GPT-5.6 Terra | unmeasured (no CursorBench 4.1 row) | Claude Code: none; Cursor: Pro, Pro+, legacy Ultra, legacy Teams | Claude Code: none; Cursor: gpt-5.6-terra-high |

| Model | Judged at | Starts at | Sources |
|---|---|---|---|
| Gemini 4 Argon | medium | Claude Code: none; Cursor: medium (read 2026-11-04) | cursor.com/docs/models/gemini-4-argon |
| Claude Fable 5.2 | medium | Claude Code: medium; Cursor: not read this pass | code.claude.com/docs/en/model-config |
| Claude Opus 5.5 | medium | Claude Code: medium; Cursor: high, by its command-line name (Cursor states no default; read 2026-11-04) | code.claude.com/docs/en/model-config; cursor.com/docs/models/claude-opus-5-5 |
| Grok 4.7 | medium | Claude Code: none; Cursor: high, and medium, fixed, on Plus (read 2026-11-04) | cursor.com/docs/models/grok-4-7; cursor.com/docs/models-and-pricing |
| DeepSeek V4.1 Flash 1017 | high | Claude Code: none; Cursor: high, by its command-line name (Cursor states no default; read 2026-11-04) | `cursor-agent --list-models` (version 2026.10.22) |
| Muse Wonder | high | Claude Code: none; Cursor: high (read 2026-11-04) | cursor.com/docs/models/muse-wonder |
| Claude Haiku 5.5 | medium | Claude Code: medium; Cursor: high, by its command-line name (Cursor states no default; read 2026-11-04) | code.claude.com/docs/en/model-config; cursor.com/docs/models/claude-haiku-5-5 |
| Claude Sonnet 5.5 | medium | Claude Code: medium; Cursor: high (read 2026-11-04) | code.claude.com/docs/en/model-config; cursor.com/docs/models/claude-sonnet-5-5 |
| GPT-5.6 Sol | high | Claude Code: none; Cursor: high, by its command-line name (Cursor states no default; read 2026-11-04) | cursor.com/docs/models/gpt-5-6-sol |
| Gemini 3.8 Flash | high | Claude Code: none; Cursor: high (read 2026-11-04) | cursor.com/docs/models/gemini-3-8-flash |
| GPT-5.6 Luna | high | Claude Code: none; Cursor: high, by its command-line name (Cursor states no default; read 2026-11-04) | cursor.com/docs/models/gpt-5-6-luna |
| Composer 2.5 | no effort setting | Claude Code: none; Cursor: no effort setting (read 2026-11-04) | cursor.com/docs/models/cursor-composer-2-5 |
| GPT-5.6 Terra | high | Claude Code: none; Cursor: high, by its command-line name (Cursor states no default; read 2026-11-04) | cursor.com/docs/models/gpt-5-6-terra |

## Reading the tables

- *(all)* means both supported tools, Claude Code and Cursor, offer the model;
  *(Claude Code)* and *(Cursor)* mean only that one does. Claude Code offers only
  Anthropic models.
- **Claude Fable 5.2 is tagged Claude Code only because Cursor's side was not read.**
  CursorBench 4.1 scores it, but a model on that board is not thereby selectable in
  Cursor: the pass of 2026-11-02 found models there that Cursor did not offer.
- **Judged at**, in the third table, is the lowest effort a supported tool starts the
  pick at (FW-069), and every figure that places a pick below is read at it. Claude
  Code's model-configuration page, read 2026-12-17, says Fable 5.2, Opus 5.5, Sonnet 5.5
  and Haiku 5.5 default to medium, and other models to high. Where a board has no row at
  the judged effort, the nearest is given with its effort and the placement is marked
  **inferred**.
- **Usage per task** is CursorBench 4.1's average cost per task at **High** effort, the
  one setting every measured pick has a row for. Cursor computes it by applying each
  model's published per-token API prices to the tokens it spent. CursorBench 4.1 has no
  row for six of the Cursor picks, which are `unmeasured` and rank after every measured
  pick; their CursorBench 4.0 costs are not comparable and are not used. Usage orders
  models inside a tier (FW-057) and never moved a model between tiers.
- **The Cursor command-line names are the High-effort variants**, as read on
  2026-11-02. The Claude Code names run each model at Claude Code's own default effort.
- **Cursor's plans**, as read on 2026-11-02: current plans Free, Plus, Premium, Super,
  Ultra, Teams and Enterprise; legacy plans Hobby, Start, Pro, Pro+, Ultra and Teams.
  Current and legacy Ultra and Teams share a name but not an allowance, so this file
  writes the legacy ones `legacy Ultra` and `legacy Teams`. Third-party models were
  included only on legacy Pro, Pro+, Ultra and Teams, through a monthly "Other Models"
  pool; on current plans they were paid from prepaid credit. Cursor's own models (Grok
  4.7, Composer 2.5) were in the pool of every paid plan. Not read again this pass.
- **Claude Code**, read 2026-12-17 on claude.com/pricing: Pro, Max, Ultra and both Team
  seat types include Opus, Sonnet and Haiku. Fable is included on Max, Ultra and Team
  Premium seats, up to half the weekly limit; on Pro it is paid with usage credits.
  Enterprise is left out of every cell: it is billed per seat plus usage at API rates.
- **In Claude Code, Large is Fable 5.2 alone.** A developer whose Claude subscription
  does not include Fable, such as Pro or Team Standard, has no Large pick there, and
  `/dispatch` names none for a Large plan rather than one that costs extra (FW-053).

## Why each pick sits where it does

Boards used for placement, each compared only with itself:

- **AA v5.0.2**: Artificial Analysis Intelligence Index v5.0.2, read 2026-12-17. It
  lists each model once per effort setting. The previous pass read v5.0.1, which is not
  compared with it. It no longer lists Fable 5.1, Gemini 3.8 Flash, DeepSeek V4.1 Flash
  1017, the GPT-5.6 models or Composer 2.5.
- **CursorBench 4.1**: Cursor's benchmark, changed on 2026-11-18 ("modified instruction
  following problems", longer agent time limit), one row per model and effort, read
  2026-12-17. Not compared with CursorBench 4.0. It no longer has rows for Fable 5.1,
  Muse Wonder, DeepSeek V4.1 Flash 1017, Gemini 3.8 Flash, GPT-5.6 Luna and Terra, or
  Composer 2.5.
- **Terminal-Bench**: the leaderboard at tbench.ai's Terminal-Bench 4.0 address, read
  2026-12-17. Its figures differ from the same rows read on 2026-11-04 (Opus 5.5 at max:
  65.76%, against 64.85%), so they are not compared with that reading. Each row runs in
  its vendor's own agent or mini-SWE-agent, so it orders models only.
- **Arena WebDev**: not read; arena.ai refused the request, as on 2026-11-04.

**Large is contested.** At the effort each pick is judged at, CursorBench 4.1's highest
score is Gemini 4 Argon's 55.8% and AA v5.0.2's is Claude Fable 5.2's 56.32. Neither is
within 1 point of the other board's highest (Fable 5.2 is 1.6 below on CursorBench; Argon
8.6 below on AA), so Large holds each model that is highest on at least one board.
Argon's place rests on Cursor's side as read on 2026-11-04; without it, Fable 5.2 would
be highest on both boards and alone in Large.

- **Gemini 4 Argon** (judged at medium, Cursor's default as of 2026-11-04): CursorBench
  4.1 55.8% (Medium), the highest at a judged effort; AA v5.0.2 47.70 (medium); TB 55.45%
  (high, Antigravity CLI). **Large, contested.** Released 2026-09-30.
- **Claude Fable 5.2** (judged at medium, Claude Code's default): AA v5.0.2 56.32
  (medium), the highest at a judged effort; CursorBench 4.1 54.2% (Medium); TB 65.76%
  (max, Claude Code) only, which may overstate it. **Large, contested.** The most
  expensive pick per task. Launched 2026-11-09.
- **Claude Opus 5.5** (judged at medium, Claude Code's default): CursorBench 4.1 50.0%
  (Medium), 5.8 below Argon; AA v5.0.2 48.25 (medium), 8.1 below Fable 5.2; TB 65.76%
  (max, Claude Code) only. **Moved down from Large**: Fable 5.2 now scores above it on
  both boards at the same effort. Launched 2026-09-22.
- **Grok 4.7** (judged at medium, which Cursor fixed on Plus): CursorBench 4.1 42.5%
  (Medium); AA v5.0.2 has no medium row: 35.17 (high), which may overstate it, and 31.13
  (low), which may understate it; TB 38.79% (xhigh, Grok Build). **Inferred** on AA.
  Released 2026-09-21.
- **DeepSeek V4.1 Flash 1017** (judged at high): no row on CursorBench 4.1 or AA v5.0.2;
  TB 38.48% (max, Claude Code), level with GPT-5.6 Sol's 38.48% and just below Grok 4.7.
  **Unconfirmed**: kept in Medium on that ordering hint. A newer DeepSeek V4.1 Flash 1214
  is on AA and TB; whether Cursor offers it was not read. Released 2026-10-17.
- **Muse Wonder** (judged at high): AA v5.0.2 40.52 (high), 7.7 below Opus 5.5 and 9.7
  above Sonnet 5.5; no CursorBench 4.1 row; TB 46.97% (xhigh, Muse Code), which may
  overstate it. Released 2026-10-12.
- **Claude Haiku 5.5** (judged at medium, Claude Code's default): CursorBench 4.1 34.2%
  (Medium), level with Sonnet 5.5; AA v5.0.2 24.60 (medium); TB 40.00% (max) only.
  Released 2026-10-07.
- **Claude Sonnet 5.5** (judged at medium, Claude Code's default): CursorBench 4.1 34.3%
  (Medium); AA v5.0.2 30.87 (medium); TB 63.94% (max) only, which may overstate it. At
  max it scores 54.4% and 54.72. Launched 2026-09-28.
- **GPT-5.6 Sol** (judged at high): CursorBench 4.1 33.2% (High), level with Sonnet 5.5
  and Haiku 5.5 at medium; no AA v5.0.2 row; TB 38.48% (max, Codex). Launched 2026-07-09.
- **Gemini 3.8 Flash** (judged at high): no row on CursorBench 4.1 or AA v5.0.2; TB
  18.18% (high, mini-SWE-agent). **Unconfirmed**, kept in Small–medium from the
  previous pass. Released 2026-09-02.
- **GPT-5.6 Luna** and **GPT-5.6 Terra** (judged at high): no row on CursorBench 4.1
  or AA v5.0.2; TB 17.58% and 21.52% (max, Codex) only. **Unconfirmed**, kept in Small
  from the previous pass. Launched 2026-07-09.
- **Composer 2.5** (no effort setting): on no current board. **Unconfirmed**, kept in
  Small from the previous pass, where its only figure was Cursor's own. Released
  2026-05-18.

## How much to trust the scores

- **CursorBench is Cursor's own benchmark**, and Cursor sells every model on it; Grok
  4.7 and Composer 2.5 are sold as its own models. Its page says small differences may
  not be statistically meaningful.
- **Terminal-Bench rows run in each vendor's own agent**, so they are not one harness.
- **SWE-bench Pro and LiveCodeBench are not used**: no current public board was found
  for either on 2026-11-02, and they were not searched again.
- **Every figure here was read from the board's own page on 2026-12-17.**

## Departures

- **Claude Fable 5.1** is superseded by Fable 5.2: Claude Code's `fable` alias now
  selects Fable 5.2 and moves a saved Fable 5.1 setting to it, and on Terminal-Bench, the
  one board with both at one effort and harness, Fable 5.2 scores 65.76% at max against
  Fable 5.1's 57.27%. Fable 5.1 is still active on the Claude API.
- **Anthropic**: Sonnet 4.5 retired on 2026-11-30. Opus 4.5 was deprecated on
  2026-11-23 and retires on 2027-01-22.
- **Dropped from the boards**: CursorBench 4.1 and AA v5.0.2 no longer score several
  Cursor picks (see above). Whether Cursor still offers them was not read.

## Not read this pass

CursorBench 4.1 and AA v5.0.2 score GPT-6.3 Astra, GPT-6.2 Astra, GPT-6.2 Sol, GPT-6.1
Sol, GPT-6.1 Terra, GPT-6 Luna, Gemini 4 Neon, Gemini 4 Carbon, Gemini 4 Hydrogen, Muse
Ember 1.1 and Kimi K3.1 Pro, several above every pick here. On 2026-11-02 the GPT-6 and
Gemini 4 Carbon models were selectable in neither tool. Whether Cursor offers any of
them now was not read, so none is a pick.

### Sources used this pass

Read on 2026-12-17:

- https://code.claude.com/docs/en/model-config
- https://claude.com/pricing
- https://platform.claude.com/docs/en/about-claude/model-deprecations
- https://cursor.com/cursorbench
- https://artificialanalysis.ai/leaderboards/models
- https://www.tbench.ai/leaderboard/terminal-bench/4.0
- https://cursor.com/docs/models (redirects to docs.grok.com, not reachable)

Read on 2026-11-02 and 2026-11-04, for Cursor's side, which stands:

- https://cursor.com/docs/models and the per-model pages under it
- https://cursor.com/docs/models-and-pricing
- `cursor-agent --list-models` (version 2026.10.22)
- https://cursor.com/docs/account/pricing
- https://cursor.com/docs/account/pricing/legacy-cursor-plans
