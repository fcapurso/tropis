# The architecture page checks read every Mermaid form without false alarms or escapes — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `scripts/architecture.mjs` reads a correct architecture page, whatever Mermaid
and Markdown forms it uses, without a finding, and reports every page that breaks the
shared look or hides its regions. Each behaviour has a test case of its own that fails
when that behaviour alone is undone, and the testing rule says to work that way.

**Backlog item:** `architecture-checks-read-every-mermaid-form` in `feature-catalog.yaml`
(type bug, six criteria). Left by the second review of `architecture-page-stays-true`
(shipped, FW-125), whose review record lists them under *Review of the fix*, section C,
in `docs/superpowers/plans/2026-12-17-architecture-page-stays-true.md`. The page ships
new in the next release, so this lands before it.

**One plan:** what becomes true is one sentence — the architecture page's checks read
every form a correct page may use and miss none a wrong page may hide behind. The
testing lesson is how its cases were made to count, and its rule line comes with it.

**Model tier: Medium.** Every behaviour, every finding's words and every test input are
given below; the parsing code is written against them.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check of the two rule edits, writes the review record, moves the backlog item to
`shipped` and merges. Stop after Task 5: no pull request, no review record, no edit of
`feature-catalog.yaml`, `docs/backlog-board/bands.yaml` or `docs/backlog-board/BOARD.md`
by hand, no merge.

**Manual check owed:** none. Nothing here has a screen; the behaviour is a script's
findings, covered by tests on invented pages. What Mermaid accepts was measured
headlessly (below).

**What the specifying session verified on 2026-12-17, against `origin/main` at `745bfde`
(Mermaid 11.17.2 in headless Chromium through Playwright, node v22, Linux x86_64, in a
Claude Code cloud session):**

- `scripts/architecture.mjs` reads fences in two places, `parseRegions` and
  `proseLines`, with `/^\s*(`{3,}|~{3,})/` and closes a fence on any fence line of the
  same character, whatever its length. `mermaidBlocks` opens only on a line that is
  exactly three backticks and `mermaid`, and closes on exactly three backticks; a block
  never closed is dropped. So a `~~~mermaid` or ````` ````mermaid ````` block is never
  checked, and a four-backtick block showing a three-backtick one closes early.
- `parseRegions` gives no error for a fence never closed: every marker after it is read
  as code, `pageFindings` then finds no regions and returns nothing.
- `diagramFindings` reports front matter on every Mermaid block, before it knows the
  diagram's kind, with a message ending "so it is checked".
- `^style\s+([\w-]+)\s+(.+)$` does not match `style a,b fill:#ff0000`; the line falls
  through to `nodesOf`, which reads `a` and `b` as nodes. Mermaid draws one new node
  whose id is `a,b`, red.
- Run through `diagramFindings` with `classDef ui <blue>` and `class a,b,c ui` around
  them, these lines each give a false `node "<word>" has no class` today, the word
  named after the arrow: `a -.reads.-> b` (reads), `a --text--> b` (text),
  `a ==text==> b` (text), `a -- text --- b` (text), `a -. text .- b` (text),
  `a == text === b` (text), `a o--o b` (o), `a x--x b` (x), `a x-.-x b` (x),
  `a e1@--> b` (e1), `a e1@-- text --> b` (e1), a subgraph declared
  `subgraph s1 [Store]` and linked `s1 --> b` (s1), shape data over several lines
  (`a@{` / `shape: rect` / `label: "x"` / `}`: shape, rect, label),
  `accTitle: Layers` (accTitle, Layers), `accDescr: How it is built` (each word), and
  an `accDescr {` block (accDescr and each word inside).
- These already give `[]` and must still: `a --o b`, `a --x b`, `a ---o b`, `a <--> b`,
  `a <-.-> b`, `a <==> b`, `a ~~~ b`, `a ----> b`, `a -..-> b`, `a ===> b`,
  `a --> b & c`, `a -->|x| b;`, `a@{ shape: lean-r, label: "x" } --> b`.
- Mermaid 11.17.2 parses every line above, and for each the vertices are only `a`, `b`
  (and `c`), plus the subgraph's own id `s1` when it is a link end: link texts, edge ids,
  `accTitle`, `accDescr` and shape data are never vertices. `ao--ob` gives vertices `ao`
  and `b`: an `o` or `x` end on the left is read only after whitespace.
  `a@{ shape: cyl }:::data` is a parse error, so a node with shape data takes its class
  from a `class` line. `subgraph "My store"` and `subgraph one two` give a subgraph with
  a generated id, not `My`, `one` or `two`.
- `proseFindings` reads `<!-- see D-3 -->` for decisions and paths, as if it were text
  on the rendered page.
- `guards/architecture-check.test.js` has one `describe` per function; the case "passes
  comments, quoted labels holding brackets, and hyphenated ids" is the second review's
  four-line diagram, shown there to fail with each of its fixes undone.
- `rules/architecture.md` says "Do not configure a diagram with front matter"; the
  template `templates/architecture.md` does not mention front matter.
- `rules/tests.md` has no lesson about a case that cannot fail on the fix it names.
  `RELEASES.md` lists the architecture page under `## [Unreleased]` as new, with what its
  checks fail on; that text stays true, so it needs no line for this plan.

## Delivers

`architecture-checks-read-every-mermaid-form`

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-mermaid-forms -b plan/architecture-checks-read-every-mermaid-form origin/main` |

## Global Constraints

- **Edit the source** only: the files in *File Structure*. Touch nothing under
  `.claude/`, `.cursor/`, `.tropis/` or `.github/`, nor `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.** No existing
  expectation in `guards/architecture-check.test.js` changes: every case there passes
  unchanged, and this plan only adds cases.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
  No email address of any form, even an invented one, in any file.
- **Every agent runs on the developer's plan:** no API key billed per use.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria and the tests that run them

The criteria, as they go into the backlog item:

1. A flowchart that Mermaid 11.17.2 draws gets no "has no class" finding for a word that
   is not a node: link text with or without spaces, open links with text, circle and
   cross ends on both sides, edge ids, a subgraph's id used as a link end, node shape
   data on one line or several, and accessibility title and description lines.
2. Code fences are read as CommonMark reads them: one closes only on the same character
   at least as long, a marker inside a longer fence is no marker, and a Mermaid block in
   a tilde fence or a longer fence is checked.
3. A code fence never closed, with region markers after it, is reported with its line,
   instead of hiding every region.
4. Front matter is reported only on flowcharts, the diagrams the check reads; other
   diagrams may carry it.
5. A `style` line naming several nodes is reported, and nothing inside an HTML comment
   is read as prose for paths or decisions.
6. Each behaviour has its own test case that fails when that behaviour alone is undone,
   and the testing rule says a fix's case counts only once seen to fail without it.

| # | Test |
|---|---|
| 1 | `guards/architecture-check.test.js`, `diagramFindings` cases 1–7 below |
| 2 | the same file, `parseRegions` cases A and B, `diagramFindings` case 10 |
| 3 | the same file, `parseRegions` case C |
| 4 | the same file, `diagramFindings` case 8 |
| 5 | the same file, `diagramFindings` case 9, `proseFindings` case D |
| 6 | the reverts in Task 4, recorded in the handover; `rules/tests.md` by its text |

## Test levels

There is no `docs/playbooks/test-strategy.md` in this repository; the levels come from
the stages the self-check fills.

- `unit`: `guards/architecture-check.test.js` runs every behaviour below on invented
  pages through the script's pure functions.
- `integration`, `end-to-end`, `sanity`: not needed; the script reads one page.
- `by hand`: none; nothing has a screen.

## Decisions

1. **One fence reader for the three places.** Add one function that walks the page's
   lines and says, for each line, whether it opens or closes a fence, lies inside one,
   or is outside, and the opening fence's info string. `parseRegions`, `proseLines` and
   `mermaidBlocks` all use it; none keeps its own regular expression for fences.
2. **Fences, as CommonMark has them, with today's indentation.** A fence line is any
   amount of leading whitespace (as today: fences inside list items are indented), then
   three or more backticks or three or more tildes. A backtick fence whose info string
   holds a backtick is not a fence (it is inline code). A fence is closed only by a fence
   line of the same character, at least as long as the opening one, with nothing but
   whitespace after it. Inside an open fence every other line is content, a shorter or
   other-character fence line included. A fence never closed runs to the end of the
   page.
3. **A Mermaid block is a fence whose info string is `mermaid`**, of either character
   and any length, ending at its closing fence, or at the end of the page when never
   closed (it is then still checked).
4. **An unclosed fence is an error only when it hides a marker.** When a fence is never
   closed and at least one line after its opening line matches the region marker
   pattern, `parseRegions` adds the error
   `the code block opened at line <n> is never closed, so the region markers after it are read as code`
   (`<n>` counted from 1). A page whose unclosed fence hides no marker gets no error.
   `pageFindings` then goes on as for any parse error, so a page with this error is
   checked and fails, naming it.
5. **Front matter is reported only on flowcharts.** `diagramFindings` strips the front
   matter as today, then decides the kind; on a diagram other than a flowchart it says
   nothing, front matter or not. The flowchart message is unchanged.
6. **A `style` line naming several nodes.** A `style` line whose first argument holds a
   comma gives
   `<at>: style names "<ids>", which Mermaid draws as one new node by that name; give each node a class instead`
   and no other finding for that line; its ids are not read as nodes. A `style` line
   with one id is checked as today. `<at>` is the existing `diagram at line <n>`.
7. **What is not a node.** In a flowchart, these never produce a node id:
   - link text between a link's opening and closing parts, with or without spaces:
     `--text-->`, `-- text -->`, `-- text ---`, `==text==>`, `== text ==>`,
     `== text ===`, `-.text.->`, `-. text .->`, `-. text .-`, and the `|text|` form as
     today;
   - a link's circle or cross end on either side, `o--o`, `x--x`, `o-.-o`, `x==x` and
     the like, the left end only when whitespace (or the start of the line) comes before
     it, so that `ao--ob` still reads node `ao`;
   - an edge id, an id directly followed by `@` and a link (`e1@-->`,
     `e1@-- text -->`); an id followed by `@{` is a node with shape data;
   - shape data: `@{ ... }` on one line, and when a line has `@{` with no `}` after it,
     every line up to and including the next line holding `}`; the id before `@{` is a
     node;
   - a subgraph's own id: in `subgraph <id>`, `<id>` is the first token after
     `subgraph` when it is an id followed by the end of the line or, after optional
     spaces, `[`. Such an id is never reported as a node with no class, wherever it is
     used in that diagram. `subgraph "Title"` and `subgraph Two words` declare no id;
   - `accTitle: ...` and `accDescr: ...` lines, and an `accDescr {` line with every line
     up to and including the next line that is `}`.
   Every other line form reads as today, and every node it reads still needs a class: a
   real node after any of the forms above that has no class is still reported.
8. **HTML comments are not prose.** `proseLines` drops text from `<!--` to the next
   `-->`, on one line or across lines, before paths and decisions are read. Outside
   fences only; a line's text outside the comment is still read. Region marker lines are
   left out as today.

## The test cases

Add each under the `describe` of the function it names, as its own `it`, one behaviour
each. `ok(...lines)` below stands for
`diagram(DIAGRAM_INIT, 'flowchart LR', \`  classDef ui ${style(blue)}\`, ...lines, '  class a,b,c ui')`
— write it as a helper in the file. Each "gives `[]`" means `diagramFindings` returns
`[]`; each "still names" checks a real node after the form is still reported, with the
exact line `diagram at line 1: node "<id>" has no class, so it is not coloured by its layer`.

`diagramFindings`:

1. **Link text without spaces and open links with text.** `ok` with
   `a -.reads.-> b`, `a --text--> b`, `a ==text==> b`, `a -- text --- b`,
   `a -. text .- b`, `a == text === b`, each on its own line: gives `[]`. Still names:
   `diagram(DIAGRAM_INIT, 'flowchart LR', classDef ui, 'a:::ui -.reads.-> d')` names
   `d` only.
2. **Circle and cross ends.** `ok` with `a o--o b`, `a x--x b`, `a x-.-x b`,
   `a o==o b`: `[]`. Still names: `ao--ob` with `class ao ui` only names `b`.
3. **Edge ids.** `ok` with `a e1@--> b`, `a e2@-- text --> b`: `[]`.
4. **A subgraph's id as a link end.** `ok` with `subgraph s1 [Store]`, `  c`, `end`,
   `s1 --> a`, `b --> s1`: `[]`. Still names: with `subgraph "Store"`, `  c`, `end`,
   `Store --> a` it names `Store`.
5. **Shape data over several lines.** `ok` with `a@{`, `  shape: rect`,
   `  label: "Store"`, `}`, `a --> b`: `[]`. One line: `a@{ shape: lean-r, label: "x" } --> b`
   inside `ok`: `[]`.
6. **Accessibility lines.** `ok` with `accTitle: Layers`,
   `accDescr: How it is built`, `accDescr {`, `  two lines`, `  of words`, `}`,
   `a --> b`: `[]`.
7. **What already passes still passes.** `ok` with `a --o b`, `a --x b`, `a ---o b`,
   `a <--> b`, `a <-.-> b`, `a <==> b`, `a ~~~ b`, `a ----> b`, `a -..-> b`,
   `a ===> b`, `a --> b & c`, `a -->|x| b;`, `a -- x --> b -- y --> c`: `[]`.
8. **Front matter on another kind of diagram.**
   `diagram('---', 'title: Calls', '---', 'sequenceDiagram', '  A->>B: call')`: `[]`.
   (The existing flowchart case keeps the flowchart message.)
9. **`style` naming several nodes.** `ok` with `style a,b fill:#ff0000`: exactly
   `['diagram at line 1: style names "a,b", which Mermaid draws as one new node by that name; give each node a class instead']`.
10. **A Mermaid block in a tilde fence and in a longer fence is checked.**
    `['~~~mermaid', 'flowchart LR', '  a --> b', '~~~'].join('\n')` names the missing
    init line and nodes `a` and `b`; the same with ```` ```` ```` (four backticks) as
    both fences, and a three-backtick line inside it before the closing fence, gives the
    same three findings (the inner line is content: it does not close the block).

`parseRegions`:

- A. **A longer fence holds a shorter one.** ````` ````md `````, ```` ``` ````,
  `<!-- generated: modules begin -->`, ```` ``` ````, ```` ```` ````, then
  `region('workflows')`: errors `[]`, regions `['workflows']`.
- B. **A tilde fence is not closed by backticks.** `~~~`, `<!-- generated: modules begin -->`,
  ```` ``` ````, `<!-- generated: modules end -->`, `~~~`, `region('workflows')`:
  errors `[]`, regions `['workflows']`.
- C. **An unclosed fence that hides markers.** `# Page`, ```` ```js ````, `code`,
  `region('modules')`: regions `[]`, errors exactly
  `['the code block opened at line 2 is never closed, so the region markers after it are read as code']`.
  And `# Page`, ```` ``` ````, `code` with no marker: errors `[]`.

`proseFindings`:

- D. **HTML comments.** With `decisions = decisionIds(['## D-1: x\n'])` and
  `exists: () => false`: `'Kept per tenant <!-- see D-3 and `missing/a.md` --> (D-1).'`
  gives `[]`; the three lines `<!--`, `see D-7 in `missing/b.md``, `-->` give `[]`;
  `'<!-- note --> see D-9'` names `line 1 names decision D-9, which no decision record holds`.

Writing case 4's or 5's diagram, check it with Mermaid if you can; you need not.

## The rule edits

`rules/architecture.md`, in the diagram bullet, replace "Do not configure a diagram with
front matter or colour a node with `style`: the checks refuse both." with:

> Do not configure a flowchart with front matter or colour a node with `style`: the
> checks refuse both, and a `style` line naming several nodes, which Mermaid draws as
> one new node.

`rules/tests.md`, after the bullet that begins "**A precise check that replaces a crude
one must still catch what the crude one caught.**", add:

> - **A case counts for a fix only once it has failed without that fix.** A case that
>   feeds several fixes one input can pass with any one of them undone, because another
>   fix, or a later line of the same input, covers for it: in one review a diagram's last
>   line gave every node its class again, whatever the parser had made of the lines
>   before it, so the case for a parsing fix stayed green with the fix removed. Give each
>   fix, and each kind of line a parser reads, a case of its own, and before it counts,
>   undo that fix alone and see the case fail.

## Traps

- **`STATEMENT` and `%%`:** the second review fixed `STATEMENT` to read `%%` without a
  word boundary; keep that. Add `accTitle` and `accDescr` beside the existing words.
- **Hyphenated ids stay ids.** `web-app-->a`, `step-2 --> a` and `a[A]:::ui-->b[B]:::ui`
  pass today (the existing case); link-text removal must not eat `-app` or treat `--`
  inside `-->` as an opening. Run the existing cases after every step.
- **Quoted labels are blanked first** (today's first step in `nodesOf`); do it before
  link text, so `-- "a -- b" -->` cannot confuse it.
- **`o` and `x` are ordinary letters.** A node named `o` or `box` must still be read:
  `box --> a` reads `box`.
- **The guard runs from committed `HEAD`:** commit before `--guard`.
- **Editing `rules/tests.md` and `rules/architecture.md` loads the `learnings` area
  rule;** follow it. The fresh-agent check it asks for is the specifying session's.

## File Structure

| File | Change |
|---|---|
| `scripts/architecture.mjs` | the fence reader, the unclosed-fence error, front matter on flowcharts only, `style` with several ids, what is not a node, HTML comments out of prose |
| `guards/architecture-check.test.js` | **adapts**: new cases only, as above |
| `rules/architecture.md` | the diagram bullet's sentence on front matter and `style` |
| `rules/tests.md` | the lesson |
| `feature-catalog.yaml` | the item to `shipped`, a comment mapping criteria to evidence (the specifying session) |
| `docs/backlog-board/bands.yaml` | `seen.status` follows the item (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt (the specifying session, or a commit hook) |
| `docs/superpowers/plans/2026-12-17-architecture-checks-read-every-mermaid-form.md` | this plan; the handover report and the review record |

## Tasks

### Task 0 — Setup

In the worktree: `npm --prefix .tropis ci`, then `git status --porcelain` (expected:
nothing, or `docs/backlog-board/BOARD.md` rebuilt by the board hooks; if so, commit it
with Task 1). Record `git --version`, `node --version` and `uname -sm`.

### Task 1 — Tests first

Add every case of *The test cases* to `guards/architecture-check.test.js`. Commit.
`bash scripts/check-blueprint.sh --guard architecture-check`: paste the `Tests:` line;
expect the new cases red except case 7 and the passing half of case 5 and C.

### Task 2 — The script

Decisions 1–8 in `scripts/architecture.mjs`. Keep the module's comment and each
function's comment true. Commit. `--guard architecture-check` green; paste.

### Task 3 — The rules

The two rule edits, word for word. Commit. `--guard architecture-check`,
`--guard framework-integrity`; paste.

### Task 4 — Each case fails without its fix

For each behaviour below, make a throwaway commit that undoes only that behaviour in
`scripts/architecture.mjs`, run `--guard architecture-check`, paste the `Tests:` line
and the name of each failing case, then `git reset --hard HEAD~1` and confirm `HEAD` is
your Task 3 commit again. A behaviour whose undoing leaves every case green means its
case does not test it: fix the case (not the script), commit, and run that revert again.

1. link text without spaces (case 1); 2. circle and cross ends (2); 3. edge ids (3);
4. subgraph ids (4); 5. shape data over several lines (5); 6. accessibility lines (6);
7. fences closed by length (A); 8. fences closed by the same character (B);
9. the unclosed-fence error (C); 10. front matter on flowcharts only (8);
11. `style` with several ids (9); 12. Mermaid blocks of any fence (10);
13. HTML comments out of prose (D).

### Task 5 — Verification and handover

1. Everything committed: `bash scripts/check-blueprint.sh` in the background (about 8
   minutes; paste the last lines), then `git diff --stat origin/main...HEAD` (paste;
   every file in *File Structure*, the specifying session's rows excepted).
2. Append a handover report under a level-2 heading named Handover report, with six
   sections: Task completion; Verification results, each command, its output, and the
   tool, version, operating system and architecture, never the computer's name; Scope,
   with the worktree path; Judgment calls; What the plan got wrong; Outstanding (the
   fresh-agent check, the review record and the move to `shipped` are the specifying
   session's). Commit and `git push -u origin plan/architecture-checks-read-every-mermaid-form`.
   Do not open a pull request.

## Handover report

### Task completion

- Task 0: `npm --prefix .tropis ci` ran; `git status --porcelain` printed nothing.
- Task 1: every case of *The test cases* added to `guards/architecture-check.test.js`
  as its own `it` (case 5 and case C each split into two `it`s, one per half, so the
  half that already passes shows green on its own); helpers `classDefUi`, `ok` and
  `noClass`. No existing expectation changed. Committed.
- Task 2: Decisions 1–8 in `scripts/architecture.mjs`: one fence reader, `fences()`,
  used by `parseRegions`, `proseLines` and `mermaidBlocks`; the unclosed-fence error;
  front matter reported only after the kind is known to be a flowchart; `style` naming
  several ids; link text with and without spaces, circle and cross ends, edge ids, shape
  data on one line and several, subgraph ids, `accTitle`/`accDescr` lines and the
  `accDescr {` block no longer read as nodes; HTML comments out of prose. Function and
  module comments updated. Committed.
- Task 3: both rule edits, word for word. Committed.
- Task 4: thirteen throwaway reverts, each failing exactly its own case (table below);
  after each `git reset --hard HEAD~1`, `HEAD` was the Task 3 commit and the tree clean.
  No case needed fixing.
- Task 5: the self-check passed; this report.

### Verification results

Tools: git 2.43.0, node v22.23.5, Linux x86_64, in a Claude Code cloud session.

- Task 1, `bash scripts/check-blueprint.sh --guard architecture-check`:
  `Tests:       12 failed, 28 passed, 40 total`. Red: every new case but case 7, the
  one-line half of case 5, the no-marker half of C, and case B (see *What the plan got
  wrong*).
- Task 2, the same: `Tests:       40 passed, 40 total`.
- Task 3: `--guard architecture-check` `Tests:       40 passed, 40 total`;
  `--guard framework-integrity` `Tests:       1 passed, 1 total`.
- Task 4, each revert's `--guard architecture-check` gave
  `Tests:       1 failed, 39 passed, 40 total`, the one failing case being:

| # | Behaviour undone | Failing case |
|---|---|---|
| 1 | link text without spaces | diagramFindings › reads no node in link text without spaces or in open links with text |
| 2 | circle and cross ends | diagramFindings › reads no node in a circle or cross end on either side |
| 3 | edge ids | diagramFindings › reads no node in an edge id |
| 4 | subgraph ids | diagramFindings › reads a subgraph id used as a link end as no node, and a subgraph title as none |
| 5 | shape data over several lines | diagramFindings › reads no node in shape data over several lines |
| 6 | accessibility lines | diagramFindings › reads no node in accessibility title and description lines |
| 7 | fences closed by length | parseRegions › reads a shorter fence inside a longer one as content, not as its end |
| 8 | fences closed by the same character | parseRegions › does not close a tilde fence on a backtick fence |
| 9 | the unclosed-fence error | parseRegions › reports a code block never closed that hides region markers, with its line |
| 10 | front matter on flowcharts only | diagramFindings › leaves front matter alone on a diagram other than a flowchart |
| 11 | `style` with several ids | diagramFindings › names a style line that names several nodes |
| 12 | Mermaid blocks of any fence | diagramFindings › checks a Mermaid block in a tilde fence and in a longer backtick fence |
| 13 | HTML comments out of prose | proseFindings › reads nothing inside an HTML comment, on one line or across lines, and reads the text beside one |

- Task 5, `bash scripts/check-blueprint.sh`, last line: `Self-check passed: every guard
  caught its defect, the clean baseline passed, and the framework repository's own
  guards passed.` (exit 0).
- `git diff --stat origin/main...HEAD` before this report: `guards/architecture-check.test.js`
  (+92), `rules/architecture.md` (5), `rules/tests.md` (+7), `scripts/architecture.mjs`
  (191); 4 files, 253 insertions, 42 deletions. All in *File Structure*.

### Scope

Worktree `/home/user/tropis-mermaid-forms`, branch
`plan/architecture-checks-read-every-mermaid-form`. Nothing under `.claude/`, `.cursor/`,
`.tropis/` or `.github/`; no backlog, bands or board edit. Written against this
repository's own code from the plan's decisions; no outside source.

### Judgment calls

- Link text is removed only where the opening (`--`, `==`, `-.`) is not part of a longer
  run of its own character and not directly a link's end (`-->`, `--o b`), so
  `a --- b --- c`, `a -.- b -.- c` and `a --o b --> c` still read `b`. Checked ad hoc,
  with `box --> a`, `o --> a`, `web-app-->a`, `a -- "a -- b" --> c` and
  `a -. v1.2 .-> b`; not added as cases, since the plan asks only for its own.
- An edge id is an id followed by `@` and a character that can start a link
  (`<`, `-`, `=`, `~`, `.`, `o`, `x`); `@{` stays shape data.
- A `style` line is "several nodes" when its first argument holds a comma
  (`/^style\s+(\S*,\S*)\s/`).
- HTML comment state carries across prose lines only; fenced lines and region lines are
  skipped before it is read.
- The fence reader treats a backtick fence whose info string holds a backtick as no
  fence, as Decision 2 says.

### What the plan got wrong

- Task 1 expected case B red before the fix; it was green. Today's code already
  tracked the fence character, so a tilde fence was never closed by backticks. Its
  revert in Task 4 (behaviour 8) still failed exactly B, so the case counts.

### Outstanding

The fresh-agent check of the two rule edits, the review record, the move to `shipped`
with the bands and board, the pull request and the merge are the specifying session's.

## Review record

Reviewed by the specifying session (Claude Opus 5.5 in Claude Code 2.1.352, a cloud
session on Linux x86_64, git 2.43.0, node v22).

### Checks re-run

- `bash scripts/check-blueprint.sh --guard architecture-check` on the executor's last
  commit and again after the review fix below: `Tests:       41 passed, 41 total`.
- Two of the executor's Task 4 reverts, made again as throwaway commits and dropped
  (`HEAD` the same commit, the tree clean, after each): the unclosed-fence error removed,
  `Tests:       1 failed, 40 passed, 41 total`; HTML comments read as prose again
  (`indexOf('<!--')` replaced by `-1`), `Tests:       1 failed, 40 passed, 41 total`.
- Forms the plan did not list, run through `diagramFindings` with a palette class on
  every node: `a --> b --> c`, `a -.-> b -.-> c`, `a == x ==> b == y ==> c`,
  `a -.x.- b`, `a o--o b --> c`, `box --> o`, `a ---> b`, `a -- "x --> y" --> b`,
  `a <-- text --> b`, `a ---|t| b`, shape data whose quoted label holds `}`, and a
  subgraph with no link: each `[]`. Mermaid 11.17.2 (headless Chromium) reads
  `a[pre--post] --> b` and `a <-- text --> b` as nodes `a` and `b` only.
- The self-check is left to the pull request's required check on the same commit; the
  executor's full run on its own last code commit passed (handover).

### Found

Public exposure: the diff was read for names, other projects, home paths, hostnames and
addresses: nothing.

1. **A false alarm the fix introduced, fixed in review.** `a[pre--post] --> b` gave
   `node "pre" has no class`: the new link-text pattern, which no longer needs a space
   after `--`, ran before shapes were taken out, so it read the label's own `--` as a
   link opening. Before the fix this passed. Mechanical and understood, so fixed on the
   branch: `nodesOf` now takes shapes and their labels out before link text. A case of
   its own, "reads no link in a label whose own dashes or equals signs touch its words",
   failed with the reorder undone (`Tests:       1 failed, 40 passed, 41 total`) and
   passes with it.
2. **The new cases carried no `covers` tag.** The plan's criteria table named the cases
   but did not ask for tags, so the board would have shown all six criteria untested.
   Added in review: every new case names its criterion. Criterion 6 is shown by the
   reverts and the rule's text, not by a tag.
3. Case B was green before the fix, as the handover says: the old code already tracked
   the opening character. Its revert in Task 4 still turns it red, so it tests what it
   names.

**Fresh-agent check of the two rule edits**: a Claude Fable 5.2 subagent of a Claude Code
2.1.352 cloud session on Linux x86_64, run as a subagent with a scratch project set up
from this branch by `scripts/set-up-project.sh` (rules generated), told only to read the
rules whose area covers a file before editing it, and that the output is a probe. Asked
to fix two bugs in a slug function with tests, it read `.claude/rules/tests.md`, wrote one
case per fix, and undid each fix alone with `sed`, reporting "Apostrophe removal … 2
failed, 3 passed", "Leading trim … 1 failed, 4 passed", "Trailing trim … 1 failed, 4
passed", then 5 passed restored. Asked to highlight Storage and Platform together and
title the Layers diagram, it read `.claude/rules/architecture.md`, declined both front
matter and `style store,host` (quoting the check's own new message, `style names
"store,host", which Mermaid draws as one new node by that name`), and grouped the nodes
in labelled subgraphs; `diagramFindings` gave `[]` on its page, with the subgraph ids
`layers` and `outside` not reported as nodes. Both clauses reached it and were followed.

### Outstanding disposition

The handover lists nothing outstanding beyond the review, the fresh-agent check and the
move to `shipped`, all done here. The probe used `git stash` once in its scratch project,
which the workflow forbids; that is the existing rule followed imperfectly by a probe told
to stay in one folder, not a finding about these edits: dropped.

### Learnings routed

- The lesson the item carried is written into `rules/tests.md` by this plan.
- Finding 1 is that lesson's mirror: a widened pattern must be run against what the old
  one passed. `rules/tests.md` already says it, "A precise check that replaces a crude one
  must still catch what the crude one caught", for the other direction; nothing new to
  route.
- Finding 2 (a plan's criteria table naming cases without asking for tags): the planning
  rule already says a table mapping criteria to tests is a claim; not routed further.

### Merged because

Every criterion has a case shown to fail without its fix, the one regression the fix
introduced is fixed with its own case, and both rule edits reached a fresh agent.

### Tests changed

- `guards/architecture-check.test.js` (**adapts**): read on its own diff; it adds cases,
  three helpers and `covers` tags, and no existing case's input or expectation moves.
