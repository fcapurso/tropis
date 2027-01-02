# Framework decisions
<!-- layer: framework -->

Decisions about the framework itself — the ones that shaped what this blueprint
contains, kept so an adopting project can see what was weighed rather than only what
was concluded. Decisions about the application built on top live in the project's own
root `DECISIONS.md`.

**On identifiers.** These are `FW-NNN`, numbered per installation. The two projects this
blueprint was extracted from had both allocated `FW-001` and `FW-002` — to four
different decisions. Framework decision records fork the moment a project starts making
its own; they do not merge back. So **cite a decision by its title when writing about it
in another project**, never by its number, and continue the local sequence rather than
trying to keep it aligned with anyone else's.

---

## FW-001: Rules are injected per area, deduplicated per session

**Covers:** superseded, hooks, rules, rule areas, context size, Claude Code

**Date:** 2026-07-26 · **Status:** Never in effect in Claude Code — see FW-008

**Decision:** Area-specific rules are injected by a pre-tool hook keyed on the target
path, and each rule file is emitted at most once per session.

**Rationale:** Loading every rule at session start spends context on areas the session
never touches. Injecting at the moment of action is deterministic — it does not depend
on the model choosing to load anything. Deduplication is required because the hook fires
on every Read, Edit, and Write; without it a session working in one area re-injects the
same rules on every file touch. Measured once at ~1900 lines of repeated context in a
single session.

**Consequences:** A rule needs both a file and a hook pattern; adding one without the
other means it never fires. `/capture-learning` enforces the pairing and
`guards/framework-integrity.test.js` fails if it is broken.

**Precondition:** the tool provides a pre-tool hook and passes a session identifier.
Where it does not, rules must be delivered some other way — see FW-003.

---

## FW-002: The agent instruction file stays thin

**Covers:** entry file, AGENTS.md, CLAUDE.md, gotchas, load table, context size

**Date:** 2026-07-26 · **Status:** Accepted

**Decision:** The entry file carries identity, gotchas, key constants, and a map of what
to load when. Architecture, feature inventory, and test strategy live in `docs/` and are
loaded on demand.

**Rationale:** Guidance current models do not need, and content discoverable from the
file structure, costs context on every session and narrows exploration. Gotchas — things
that are surprising and would otherwise be got wrong — are what earn the space.

**Consequences:** A reader must follow a pointer for depth. The load map must stay
accurate or the pointers dangle; the integrity guard checks that they resolve.

---

## FW-003: One rule file, many trigger paths

**Covers:** rule areas, rules, paths header, duplication, Cursor

**Date:** 2026-06-10 · **Status:** Accepted

**Decision:** When a rule applies to several areas, write it once and give it every
relevant area. Never copy the text into each area's rule file.

**Rationale:** Duplicated rule content diverges silently — a correction to one copy does
not reach the others, and nothing fails when they disagree. One source with several
triggers keeps the rule consistent and makes one list the single place that governs
where it applies.

**Consequences:** The list of rule areas, not the rule's text, is where "which areas care
about this?" is answered. Adding a trigger is one line there and no change to the rule.
That list was the rule-injection hook's `case` ladder when this was written; since FW-008
it is the Cursor generator's glob table.

---

## FW-004: Specification and execution are separate sessions

**Covers:** plan, dispatch, executor, specifying session, review

**Date:** 2026-07-26 · **Status:** Accepted. Amended by FW-138: the session that writes a
plan builds it by default, and the separation is its fresh reviewer's. Amended by FW-140:
where a fresh-agent check's calls are read.

**Decision:** The session that shapes a change and writes its plan does not execute it.
Execution is dispatched to a separate agent, which receives the plan and a kick-off
prompt and nothing else.

**Rationale:** An author cannot see the gaps in their own work. A plan that reads as
complete to the person holding all the context is the normal case, not the exception,
and the only reliable way to find what is missing is to hand it to someone who does not
have that context.

**Consequences:** Plans must be self-contained, which is a real cost — the evidence and
reasoning go in the plan rather than staying in the conversation. The failure mode this
prevents is worse: an executor that has to ask what something means has already lost the
independence the split exists to buy.

**The exception is the framework itself,** which by construction is written and reviewed
in one context. That asymmetry produced three defects in a day in one of the source
projects. The mitigation is the fresh-agent check in `framework/workflow.md` plus the
mechanical guard in `guards/`.

**From the workflow, *Branching*:** **This carve-out used to cover "documentation,
backlog, and workflow changes", and that is the path most framework changes took.** In
the installation where this was measured, more than half the commits touching the
instruction layer landed on `main` with no branch and no recorded check — among them the
handover requirement itself, every fix for rules delivered where nothing loads them, and
a rule that was false about the code for two days while being delivered into every
session in that area. These are the highest-leverage files in the repository: an error
in one is executed silently by every later session until something external catches it.
They were receiving the least process, and FW-004 names why that is structural rather
than careless — the framework is the only part of the system authored and reviewed in
the same context.

**The fresh-agent check is the reviewer this arrangement otherwise has no way to get**,
which is why its outcome goes in the commit body rather than staying in the session that
ran it. Where it ran, it worked; there was previously no way to tell from the repository
whether it had run at all.

**From the workflow, *Doc closeout*:** Framework edits have no such separation, and in
one project that cost three defects in a day that no guard could catch.

**From the workflow, *Doc closeout*:** This is not ceremony. Run once against the
instruction layer, it found a defect the authoring session had missed.

---

## FW-005: Independent of the project's technology, opinionated about its own

**Covers:** toolchain, git, bash, python3, node, dependencies

**Date:** 2026-08-12 · **Status:** Accepted

**Decision:** This framework is independent of the language, runtime, and toolchain of
the project it governs, and deliberately opinionated about the tools the framework layer
itself runs on: `git`, `bash`, `python3`, and `node`.

Those four are **developer-machine tools, not project dependencies**. They appear in no
project manifest, are imported by no project code, and constrain the project's language
not at all. That distinction is what the whole claim rests on.

**Rationale:** The binding was believed to be to JavaScript, because the guards ship as
test files for one JavaScript runner. They are not. **No guard here reads a line of the
adopting project's source** — every path the five of them resolve is under `.claude/`,
`docs/`, the entry file, or the hooks. They are text analysis over the
instruction layer, and the project's language is not a variable they can see. The one
guard that would read project source ships as a template rather than a guard, for exactly
this reason, and always will.

Nor is `node` a new kind of assumption. The rule-injection hook — then the central
mechanism of the whole framework, removed since (FW-008) — shelled out to `python3` to
parse its payload from the day the bootstrap guide was written, as have both commit-time
hooks. This framework has never been
runtime-independent. It was runtime-*unstated*, which is a different and worse condition,
because an adopter cannot plan around an assumption nobody wrote down.

**What this ships:**

- Prose, which binds to nothing and is the bulk of the value.
- Mechanisms in `bash`, `git`, and `python3`.
- Guards and commands as **working code on a required runtime**, not as descriptions of
  themselves. The one exception is rule delivery, whose requirement is stated separately
  because it depends on the agent tool rather than the runtime — see the amendment below.
- A **catalog schema** with one canonical interchange format, **YAML** — chosen because it
  preserves comments, which this framework uses load-bearingly, and because more than one
  language reads it natively. A project may hold its backlog in another representation
  provided it can produce the canonical one, so the reference tooling and the shared
  fixtures still apply.
- A **conformance fixture tree**: a deliberately broken project, shipped as inert data.
  Every shipped check must catch its own planted defect, so that passing one means
  something — a check nobody has seen fail is not evidence.

**What this refuses to ship:**

- **Rule content.** Refuted by this framework's own evidence: five rule files shared a
  filename across the two source installations and not one shared a sentence. Only the
  convention ports.
- **A test runner or package manifest of its own.** Conformance is proven at install time,
  in the project that will use the guards, where a runner already exists. A blueprint
  running its own suite would only prove its files work in the blueprint.
- **Anything that reads the adopting project's source.** This is the structural fact the
  claim rests on. A shipped guard that broke it would break the claim.

**Where things live:**

- `.claude/` is for **tool-specific delivery machinery** — the hooks, their settings, the
  rules, the slash commands. Those genuinely are one agent tool's mechanism.
- **Tool-neutral framework data goes neither there nor in the application's source tree.**
  The catalog lives at the repository root. It is read by tooling, read by the developer
  in every diff an agent makes to it, and belongs to neither the application nor any one
  vendor.

**What an adopter without `node` gets:** told, immediately and by a command rather than a
paragraph. `.framework/scripts/check-prerequisites.sh` reports what is missing and how to
install it, and exits non-zero until it is there. The tools are a precondition, not a preference.

**Amended 2026-08-16.** This originally promised written properties for every guard and
command, so a project could reimplement them in another language. That contradicted the
decision it sits in: if `node` is required, the reader who would reimplement has declined a
precondition, and writing nine descriptions to serve them is work for nobody. It also
created a second statement of what each guard does, alongside the guard — and this
framework's own evidence is that two copies of one statement drift silently.

**Requiring the tooling and shipping a check for it is strictly better than describing an
alternative to it**, because a check fails loudly and a paragraph does not.

**Amended 2026-10-07 — how the blueprint checks itself without a runner.**
`check-blueprint.sh` borrows a seeded project's installed dependencies, stages the
blueprint's committed content, and runs the conformance check with the shipped
instruction layer laid over the sample project. That proves the files work where they
will be used — installed, in a project — which is what the refusal above protects; it is
not a suite proving they work in the blueprint. Its first run found the clean baseline
already red, and pointers that resolved in the blueprint's own layout and nowhere an
installed project looks.

**Amended 2026-10-15 — the self-check brings its own tools.** It no longer borrows a
set-up project's: it installs the tools a set-up project gets, as the blueprint's
package template names them, into a folder of its own that git ignores, so it runs in
CI and on a fresh clone. The blueprint still has no package file of its own and no
runner of its own.

**One description survives, for a reason that is not about language.** Rule delivery
depends on what the *agent tool* can do — run a script before a file is read, match file
patterns, or neither — and no runtime settles that. `.claude/framework/rule-delivery.md` states
what delivery must achieve, separately from the script that achieves it here.

**Evidence standard.** This claim does **not** rest on a port. It rests on a structural
property of the artifact — no shipped guard reads project source — which is mechanically
checkable and will be checked. That is stronger evidence than the sample of two behind
the framework repository's portability notes (docs/history/PORTABILITY-NOTES.md),
because it is a property of the thing rather than an observation about two uses of it.

It rests on **no experience of an installation outside JavaScript**, and does not pretend
otherwise. The squash-merge and single-developer assumptions remain exactly as untested as
the portability notes already say.

**What would widen it:** a third installation in another language, testing three things
this cannot — whether the properties are complete enough to reimplement from, whether the
fixture tree actually catches a wrong reimplementation, and whether the canonical format
survives a project whose tooling prefers otherwise. Until one exists, there is no public
commitment.

**Consequences:** Five follow-on changes become writable — migrating a real installation's
backlog to the canonical format, canonising that format here afterwards, porting the
backlog command, stating every guard and command as a property, and building the fixture
tree. Anything added to this framework from now on is testable against this record: a new
guard that reads project source, or a new command that assumes a package manager, is
refused by the decision rather than by taste.

**Precondition:** the four tools above are on the developer's machine. Where `node` is
not, the reference implementations do not run and the properties plus fixtures are what
the adopter works from.

## FW-006: Operator and adopter pages close out narrowly

**Covers:** doc closeout, README, operator guide, blueprint README, plan

**Date:** 2026-08-16 · **Status:** Accepted. Its blueprint-README row is superseded by FW-025, which also narrows its operator-guide row to working with the framework

**Decision:** A plan owes a README edit only when it changes what that page
claims — commands named, start path, jobs, or streams. The project's operator
guide, `.framework/README.md` (what an operator of an adopting project is told),
and the blueprint README (what an adopter of the framework is told) are separate
closeout rows; the blueprint README is edited only by a plan that executes in the
blueprint repository. Most project work does not touch either page.

**Rejected:** a blanket “any harness, framework, or blueprint change → update
README” closeout row; pulling blueprint README edits into harness plans;
treating dedicated page-rewrite entries as a substitute for this closeout
(those entries still own large rewrites; closeout covers the forgot-the-page case).

**Consequences:** Specifying sessions that omit the matching README from the
File Structure table when claims change leave the page stale on purpose until
the table is fixed. Executors must not “helpfully” edit a README that the plan
forbade.

## FW-007: The rule hook works out the project root, and says how when git cannot

**Covers:** superseded, hooks, inject-rules.sh, working directory, path resolution

**Date:** 2026-09-09 · **Status:** Superseded — the rule hook was removed (FW-008). Kept
as history; its lasting point, resolve against the root and never the working directory,
is a bullet in `.claude/rules/harness-scripts.md`.

**Decision:** `inject-rules.sh` resolves the rule directory against the project
root, never against the working directory. It asks git first. Where git cannot
answer — the tool ran outside a repository, or before `git init` — it falls back
to the script's own location, two levels up from `.claude/scripts/`, rather than
to `pwd`.

**Rejected:** keeping a relative `RULES_DIR`, which is what shipped and is the
defect this records — every `[ -f ]` in `emit()` misses from any subdirectory,
`emit()` skips every rule, and the hook prints nothing while exiting 0.
Also rejected: refusing to guess and exiting with a message when git is silent.
A hook that fails loudly on a pre-`git init` seeded project would fire during
bootstrap, when the adopter has no way to interpret it and nothing has gone
wrong.

**Consequences:** The guess is a real one and is recorded here because it is a
guess: a `.claude/scripts/` moved elsewhere in the tree would resolve a wrong
root, silently. That is an acceptable trade against the alternative, because
the layout is fixed by the blueprint and an adopter who moves it has changed
more than this script. The failure this replaces was worse in kind — silent,
total, and identical in appearance to a hook with nothing to say.

---

## FW-008: Hooks speak only where nothing else does; the rule hook is removed

**Covers:** hooks, hook-reply.sh, rule delivery, Cursor, Claude Code, additionalContext

**Date:** 2026-10-12 · **Status:** Accepted. Its statement that Claude Code loads every
rule at session start is replaced by FW-009, and FW-160 lets a hook answer `"ask"`.

**Decision:** No hook delivers rules, and `inject-rules.sh` is not shipped. A hook speaks
only at a moment nothing else serves — writing a rule, decision record or framework
document, committing one, merging a plan — and replies through
`.framework/hooks/hook-reply.sh` with `hookSpecificOutput.additionalContext`, never a
permission key, and the same reply whichever tool runs it.

**Evidence:** Measured on 2026-10-09 in the project this framework came from. In Claude
Code (2.1.260, 2.1.289, 2.1.295) a hook's plain stdout reached no agent and the JSON reply
did. In Cursor 3.23.12, with real folders, plain stdout made it refuse the call ("returned
invalid JSON") and the same JSON reply reached the agent. The rule hook's output had never
reached an agent: Claude Code loads every `.claude/rules/*.md` at session start by itself,
which is how agents had their rules all along. Cursor attached no glob rule in any case
measured. The measurement table is in `.claude/rules/harness-scripts.md`;
`.framework/scripts/probe-hook-channels.sh` repeats it.

**Rejected:** making the rule hook heard — it would give Claude Code every rule twice.
Keeping it unwired — every project would still carry its list of areas as dead code
inside a framework file. Choosing a reply by detecting the tool — one reply works in both,
and the two hooks that did this said nothing at all in Cursor.

**Consequences:** FW-001's mechanism never worked in Claude Code, and its reason — not
paying for every rule in every session — is unmet: every Claude Code session carries every
rule from the start. `framework/rule-delivery.md` says so, and names what would meet it.
Where a project keeps the Cursor projection, the Cursor
generator's glob table is its only list of rule areas, and
`guards/framework-integrity.test.js` checks it. A project without it has no list of areas
at all, and needs none while Claude Code loads every rule file.

## FW-009: Rules load by area, through Claude Code's `paths:` header

**Covers:** rule areas, Cursor, globs, generated rules, guards

**Date:** 2026-10-14 · **Status:** Accepted

**Decision:** Every shipped and project rule opens with a one-line `paths:` header holding
a JSON list of the files it governs. The header is the only list of rule areas: Claude
Code loads the rule when the agent first touches a matching file, the Cursor generator
turns it into globs, and `rule-areas.test.js` — shipped to every project — fails a rule
without one. The generator's glob table is removed.

**Evidence:** Measured in first-adopter on 2026-10-12, desktop Claude Code 2.1.295, on the
developer's Mac: a header-scoped rule loaded on a read or write of a matching file inside
the session's own folder and not at session start, and did not load for a file in another
checkout or behind a link. Confirmed in one repository on 2026-10-13, Claude Code 2.1.260:
no rule at start; the area's rules after reading a file in it. Recorded there as "Rules
load by area, through Claude Code's header and one hook across checkouts".

**No size limit.** first-adopter also caps rules at 9,500 characters and split its
`planning.md` to fit, because a hook carrying rules across its checkouts had its reply cut
above about 10,000 characters. One repository has no such hook, so neither the cap nor
the split is ported; a size check comes back only with a measurement of a limit in a
tool.

**Rejected:** every rule loaded at session start — FW-008's consequence, where every
session pays for every rule. A glob table beside the headers — two lists of areas that
can disagree.

**Consequences:** A session starts with no area rule. A header only works for files inside
the session's own folder, which is why it takes effect with FW-010. A project's areas live
in shipped rule files until `rule-areas-are-project-data`. Cursor is
`cursor-agents-receive-area-rules`'s. After `/compact` or `/clear` Claude Code attaches
a rule again on the next touch of its area, measured 2026-11-04
(`rules-return-after-compaction`), so the framework builds nothing to re-deliver rules
after compaction.

## FW-010: A project is set up inside its own repository

**Covers:** setup, set-up-project.sh, framework folder, gitattributes, sibling harness

**Date:** 2026-10-14 · **Status:** Accepted

**Decision:** `set-up-project.sh` installs the framework into the project's `.claude/`,
`.framework/` and root, all committed. Every command runs from an entry point under
`.framework/`, and `.gitattributes` keeps the framework out of an exported copy. The
sibling harness, the overlay of links and the working-copy clone are removed with their
three scripts.

**Evidence:** first-adopter's two-repository layout, 2026-08-14 to 2026-10-13, needed a
measured workaround at every crossing: links that loaded nothing without a one-time
approval; `paths:` rules that loaded only inside the session's folder; a hook to carry
rules across; a personal setting that loaded rules twice in one direction. After its move
into one repository its checks, product suite and a fresh session all passed (first-adopter's
plan docs/superpowers/plans/2026-10-13-project-lives-in-one-repository.md, review record).
The agent frameworks surveyed in its spec all install into the project's repository.

**Rejected:** keeping the sidecar — the workarounds keep growing. A submodule for
`.framework/` — the developer chose copies with fingerprints on 2026-10-09
(`project-takes-a-framework-version`).

**Consequences:** Plans usually name one repository, and isolation makes one worktree,
which carries the rules and hooks because they are committed. A project with its own
`CLAUDE.md` moves it aside to set up. Taking a later version is
`project-takes-a-framework-version`'s.

## FW-011: A flush reaches the framework as pull requests

**Covers:** flush, upstream queue, forks, contributors, maintainer

**Date:** 2026-10-15 · **Status:** Accepted

**Decision:** A flush submits one pull request per queue line, so each suggestion is
accepted or declined on its own. The path is the same for everyone: the maintainer
flushing from their own project is a contributor like any other, and the branch goes to
the framework repository when the submitter can push there, otherwise to their fork. The
operator decides line by line — flush, hold or decline — and the command waits for each
answer; classifying the line as a lesson or a capability and stating what the framework
already has are the agent's work, shown with the question. A capability arrives as a
shaped entry, a value and acceptance criteria written with the operator in the same
sitting; one the operator wants to flush but cannot shape now is held, marked as waiting
to be shaped, and never submitted as an idea. A lesson arrives as the edit it proposes:
the exact words, at a named place in the framework's rules or documents. The work happens
in a temporary clone of the framework's current main, never an existing clone; a fork
only receives the branch. A line leaves the project's queue when its pull request opens,
and the pull request is the record. A declined line leaves with its reason in the
project's flush plan; a held line stays, with a note of what it waits for. No GitHub
issue is filed. Without `gh` signed in, or with a framework address that is not a GitHub
repository, the command stops before drafting anything. The blueprint layer value is
retired.

**Amended 2026-10-19 — an entry, not a line.** A queue entry is one purpose and may hold
parts: indented lines whose changes deliver their value only together. The flush puts
each entry to the operator with all its parts and submits one pull request per entry,
carrying every part; a part is decided only with its entry. Changes that only share a
topic stay separate entries and separate pull requests; grouping those is the receiving
maintainer's (`maintainer-absorbs-contributions-in-groups`). Evidence: first-adopter's
queue grew to 64 lines that were 38 purposes (first-adopter `0e53c01`).

**Evidence:** first-adopter's 2026-10-14 flush raised two capabilities as blueprint-layer
entries in its own catalog, which nothing in the framework reads; they were moved by hand
(`8e80701`).

**Rejected:** writing entries directly into the framework repository — it works only for
its maintainer. One pull request per flush — accepting one suggestion means editing
someone's branch. A GitHub issue per capability — a second record of the same thing.
Tracking each pull request in the project's queue until decided — a declined lesson is
already applied in its project.

**Consequences:** A flush needs `gh` and a GitHub-hosted framework; there is no fallback
without them. Pull requests from forks get no CI until ci.yml also runs on `pull_request`.

**Amended 2026-11-01 — pull requests from forks run the pipeline.** `pipeline.yml` runs on
`pull_request`, so the consequence above no longer holds. A first-time contributor's run
waits for the maintainer's approval, a repository setting. `CONTRIBUTING.md` says which
is true, and `contributing-page.test.js` holds it to `pipeline.yml`.

## FW-012: A shipped rule's area is the project's data; only shipped rules are generated

**Covers:** rule areas, rule-areas.json, generated rules, generate-rules.mjs, Cursor

**Date:** 2026-10-15 · **Status:** Accepted

**Decision:** The text of each shipped rule lives in `.framework/rules/<name>.md` with no
header. Its area is the project's own data, in `.claude/rule-areas.json` — an object keyed
by shipped rule name, each value a non-empty list of globs, shipped with the five default
areas. `.framework/scripts/generate-rules.mjs` (`npm --prefix .framework run rules`) writes each
shipped rule's Claude Code file in `.claude/rules/` and every rule's Cursor file in the
form measured to reach a Cursor agent. A project's own rules stay hand-written in
`.claude/rules/` with their own `paths:` header, and the generator never writes them.
Every generated file ends in a line holding the SHA-256 of what precedes it, and
`rules -- --check` lists any file that is missing, extra, stale or edited by hand; a guard
shipped to every project runs it. The areas file is JSON, because globs beginning with `*`
must be quoted in YAML. The generator refuses, writing nothing, an areas file that lacks a
shipped rule, names an unknown one or gives an empty list, a glob containing a comma, and a
project rule with a shipped rule's name or no header.

**Evidence:** A project that wanted a shipped rule to cover more of its tree had to edit
the header of a framework file (FW-009's consequences). Cursor attached an unquoted,
comma-separated `globs` line and attached nothing for the JSON array the old generator
wrote (docs/superpowers/specs/2026-10-15-cursor-area-rules-finding.md). The rule-tooling
survey (docs/superpowers/specs/2026-10-15-rule-tooling-finding.md) found the hash and the
check mode in ai-rulez and no tool that writes the measured Cursor form from per-project areas.

**Rejected:** generating every rule, own rules included — a hand-written rule would then
have a second home to edit, and its header is already its area. Leaving the header out of
the fingerprint — a changed area would then pass the check. Adopting a rule-sync tool — a
dependency, a configuration system and a second source of areas for a generator that is
about a hundred lines.

**Consequences:** A project changes a shipped rule's area in one file it owns and runs one
command. Existing projects keep the old layout until `project-takes-a-framework-version`.
A glob with a comma cannot be written. Whether a single-file glob and a glob beginning with
`*` attach in Cursor is measured in this repository's verification entry of 2026-10-15.

## FW-013: A project adds to a shipped rule in its own file

**Covers:** rule additions, generated rules, Cursor, separator

**Date:** 2026-10-15 · **Status:** Accepted

**Decision:** A project adds clauses to a shipped rule in
`.claude/rule-additions/<name>.md`, plain text with no header, named after the shipped
rule. The area stays the shipped rule's, from `.claude/rule-areas.json`. For a shipped
rule with additions, the text handed to both renderers is the shipped text with trailing
whitespace removed, a blank line, the separator, a blank line, the additions trimmed at
both ends, and a newline. The separator says the text below is this project's addition,
that it wins where the two contradict, and that an agent following it tells the operator
which clause above it set aside and why. An additions file that is empty or only
whitespace counts as absent; with no additions the text is passed through untouched. The
generator writes nothing and exits 1 when an additions file is named for one of the
project's own rules, named for no rule at all, or begins with a header. Only `.md` files
in the folder are read. A project's own rules get no additions file. Additions to a
framework document go in the project's own `CLAUDE.md`; nothing else is built for them.

**Evidence:** A fresh Claude Code session given a shipped `tests` rule and a companion
beside it applied them as one list and, asked about a conflict, said it would follow the
project file because that file said so
(docs/superpowers/specs/2026-10-08-blueprint-update-model-finding.md, section 3). No
rule-sync tool joins a companion into the one file each tool loads: three of four write
it as a second rule or replace the shipped body
(docs/superpowers/specs/2026-10-15-rule-tooling-finding.md, N7). Claude Code 2.1.300
on dev-laptop (Darwin 25.2.0), Task 6 of this plan: no Marker sentence before
a tool; after reading a file in the tests area, both the shipped sentence and the
project's; asked to write a test, it used the project's suffix and said it had set the
shipped one aside because the addition wins. It did not quote the separator's heading.
Cursor 3.24.12 on the same machine, Task 7 of this plan: no Marker sentence before a
tool; after reading a file in the tests area, both marker sentences; asked to write a
test, it used the project's suffix and said the addition wins where the two disagree.
It did not quote the separator's heading.

**Rejected:** a companion beside the rule in `.claude/rules/` — Claude Code would load
that file by itself, and Cursor and every surveyed tool would write it as a second rule.
Companions for framework documents imported from `CLAUDE.md` — the project's `CLAUDE.md`
already holds them, and an `@` import is not expanded by every tool. The shipped rule
winning — a project with a real reason to differ would edit the shipped file again.
Detecting conflicts mechanically — not possible.

**Consequences:** A project can quietly override a framework lesson, and the separator
makes the agent say so when it does. A rule with no additions file is written byte for
byte as before.

## FW-014: A project takes a new framework version with one command

**Covers:** update, installed.json, fingerprints, project-owned blocks, take-version, hooks, generated rules

**Date:** 2026-10-15 · **Status:** Accepted

**Decision:** `.framework/installed.json` records the version a project holds and a
fingerprint of each shipped file. Paths are relative to the project root, sorted, with
two-space indent and a final newline. Setup writes the record last; the take command
rewrites it after an update. A fingerprint is the SHA-256 of the file's UTF-8 text
after the inner lines between a block's markers are removed. The marker lines stay,
so filling in a project-owned block never changes the fingerprint.

Shipped files are every file under `.framework/`, `.claude/framework/` and
`.claude/commands/`, except `.framework/node_modules/`, `.framework/package-lock.json`,
the record itself and `.framework/README.md` — the project's operator guide. Generated
files under `.claude/rules/` and `.cursor/rules/` are regenerated and never compared.
`.claude/settings.json` is merged. `.gitignore`, `.gitattributes` and
`.claude/rule-areas.json` are adjusted, not fingerprinted. The entry files, the
backlog and the verification log are the project's and are never touched.

Settings are merged, and the file never gets a `<path>.new`. Shipped hooks — a hook
whose command contains `.framework/hooks/` — are removed from the project, and the new
version's hooks are appended after the project's own hooks in the matching group, so
the project's hooks run first. Every key other than hooks is left as the project had
it. The shipped comment is never copied in.

Nothing is written until the refusals have been checked. The command refuses when the
Tropis checkout is not exactly at a release tag, when the project root is not a git
repository root, when the project has uncommitted changes, when it has no
`.claude/rule-areas.json` — set up before rule areas were project data; that move is
not built yet — when there is no record and no `--from`, when the target is not newer
than the version held, and when the target is breaking and `--accept-breaking` was not
given.

Versions compare as major, minor and patch. A held version with a suffix after its
numbers counts as later than those numbers and earlier than the next release: taking
the numbered version over it is refused, and taking the next release is allowed. A
held version that does not parse is treated as no record, and `--from` must parse.
Below 1.0 a release is breaking when its major is above 0 or its minor is higher than
the held minor. From 1.0 it is breaking when its major is higher.

For each path in the baseline or the new version, the action is one of replace, leave,
`<path>.new`, delete or keep. An unchanged shipped file is replaced, carrying
project-owned blocks. A file the project changed and the new version left alone is
left. A file both changed is left, and the new text is written to `<path>.new`. A file
only the new version has is written, or written to `<path>.new` when the project
already has something at that path. A file the new version no longer ships is deleted
when the project had not changed it, and kept when it had. A shipped file the project
removed is left absent, whether or not the new version still ships it.

**Amended 2026-10-19 — a missing file is never left out in silence.** With a record, a
shipped file the project lacks was removed by it: it stays absent, and the take lists it
as removed by the project whether or not the new version changed it. Before, a file the
new version left unchanged was left out with no message. With `--from` there is no
record, and the baseline lists what that version ships rather than what the project was
given, so a shipped file the project lacks is written and listed as added. Evidence:
first-adopter's first take ran with `--from`, installed nothing for twelve files it kept
elsewhere, and stopped half-written when the rule generator could not import one
(first-adopter docs/superpowers/specs/2026-10-17-this-project-takes-tropis-design.md).

**Evidence:** The update-model finding's spike worked the take step through once by
hand and compared a copy-and-lock with a submodule
(docs/superpowers/specs/2026-10-08-blueprint-update-model-finding.md, sections 4 and
5). The shaping notes on the catalog entry project-takes-a-framework-version, dated
2026-10-15, record the same choices: compare a project set up before fingerprints
existed with the version it holds, keep git as the backup, merge settings because
every project changes that file on day one, run from a Tropis checkout until the
package install, treat breaking as a version-number test, and leave project-owned
blocks out of the fingerprint.

**Rejected:** A backup folder — git is the backup. Plain `.new` for settings — every
project changes the file on day one. A submodule — the 2026-10-09 decision
(docs/superpowers/specs/2026-10-09-framework-updates-like-a-dependency-design.md).

**Consequences:** A project's edit to a framework file keeps the suite red until it is
moved or merged. Updating needs a Tropis clone until the package install exists
(`framework-installs-as-a-package`). The move to `.tropis/` is a later plan.

## FW-015: The framework folder is `.tropis/`, and an earlier install moves there

**Covers:** migration, take-version, setup, framework folder, rename

**Date:** 2026-10-16 · **Status:** Accepted; its migration superseded by FW-033

**Decision:** Decisions 1 and 3–7 of
docs/superpowers/plans/2026-10-16-framework-moves-to-tropis.md. A project set up from
this release holds the framework in `.tropis/`, and setup refuses a project that still
has `.framework/`. `take-version` recognises the current layout, an areas-layout install
still in `.framework/`, and a `v0.1.0` install, and refuses a project that has both
folders or neither. After every refusal it renames `.framework/` to `.tropis/` before
any other write, rewrites the settings, ignore lines and area globs that name the old
folder, and for a `v0.1.0` install builds the areas file from the rule headers, keeps
edited rule text for the operator, and deletes the shipped rule files so the generator
can rewrite them.

**Evidence:** The name decision in `blueprint-tool-agnostic-name` left the folder for
the entry that renames it (`feature-catalog.yaml`, the comment of 2026-10-15, and the
criterion that the folder keeps its name). This repository's `v0.1.0` install is that
folder: `.framework/`, rule text in `.claude/rules/`, and no areas file.

**Rejected:** A separate migration command, since one command is what an operator
learns. Keeping `.framework/` as an alias, since two folders mean two places for every
path.

**Consequences:** The release is breaking, and the entry files are listed rather than
rewritten.

## FW-016: A project is told whether a release is safe before it takes it

**Covers:** update, release check, scratch clone, take-version, project checks

**Date:** 2026-10-16 · **Status:** Accepted

**Decision:** The check runs from a Tropis checkout beside the take command, and it
takes the release in a scratch clone by calling that command's own code, so the two
cannot disagree about which files the project changed. The project's checks then run
in the clone. Where the take would leave a `<path>.new`, the clone's installed-file
record is pointed at the file in place for the duration of those checks, and the
report says the project's version of that file was what ran. The verdict is not now
when the take, the install, or the checks fail; safe with these steps when the take
would leave a decision, a setting no longer fits, or the release is breaking; and
safe otherwise. Routine take steps — install, run the checks, commit — are not steps
in the verdict.

**Rejected:** A second classifier that predicts what the take would do, because two
copies of one judgment drift. Running the checks in the project itself, because that
writes to the project. Counting a `.new` as a failing check, because every project
that changed a file would read not now.

**Consequences:** The check costs a full take plus a test run. A release that changes
the package file needs the network to check.

## FW-017: The backlog board is a local page, and bands stay the project's

**Covers:** backlog board, bands, refresh-board, publishing, board page

**Date:** 2026-10-16 · **Status:** Accepted

**Decision:** The board is one HTML page the build writes at docs/backlog-board/index.html.
It prints that path and tells the reader to open it in a browser. Nothing publishes it.
`/refresh-board` leaves publishing as one project-owned block, empty as shipped apart
from a comment saying what the block is for. The bands file is the project's: setup
copies a header-only template to docs/backlog-board/bands.yaml, and taking a release
never writes under docs/, so an update does not replace a project's verdicts. `/next`
reads those bands when the file has rows and suggests by them — highest band first,
an arc already under way first within a band, D and E listed and never suggested. With
no bands file, or a header and no rows, `/next` prints what it printed before bands
existed. Amended by FW-034: four bands, C and D listed and never suggested. Amended by
FW-042: without bands it prints a product and a framework stream. Amended by FW-081: CI
also publishes the page to a branch. Amended by FW-085.

**Rejected:** Publishing to a hosted page, which works in one agent tool, and whose
address belongs to one project. Bands inside the catalog, a judgment beside facts,
rewritten by every promotion. Counting no bands as all-E, which would make `/next`
suggest nothing in every project that has not banded.

**Consequences:** A project that takes this release has no bands file until it copies
.tropis/templates/backlog-bands.yaml to docs/backlog-board/bands.yaml. The page loads
its fonts from Google Fonts, so offline it falls back to system fonts.

## FW-018: A project's model picks are its own data

**Covers:** model tiers, picks, refresh-model-tiers, dispatch, fingerprints

**Date:** 2026-10-19 · **Status:** Superseded by FW-132

**Decision:** The framework ships the tier definitions, the rule for which models may be
listed, and `/refresh-model-tiers`, and no picks. `/refresh-model-tiers` writes a
project's picks to docs/model-picks.md, outside the fingerprinted roots, and
`/dispatch` reads the picks and their `Last verified` date from there. A project with no
picks file is told by `/dispatch` to run `/refresh-model-tiers`.

**Evidence:** The picks shipped inside .claude/framework/model-tiers.md, which is
fingerprinted and has no project-owned block, so refreshing them turned the
installed-files check red, the next update wrote its own snapshot beside them, and every
project dispatched with the framework's picks as of its last release. Raised by
first-adopter and taken in from its flush of 2026-10-19 (`tier-picks-are-project-data`).

**Rejected:** A starter roster beside the definitions — it is stale on the day it is
copied, and dispatch already prints a prompt without one. A project-owned block inside
`model-tiers.md` — the picks are most of what changes in that file, and their date would
still sit in a file the framework replaces.

**Consequences:** A project taking this release names no models when it dispatches until
it runs `/refresh-model-tiers`. One that had refreshed `model-tiers.md` itself moves its
pick table, date and notes to docs/model-picks.md and takes the new file.

## FW-019: The maintainer takes in a flush a group at a time, one commit per contribution

**Covers:** absorb-flush, flush, rebase merge, contributors, pull requests

**Date:** 2026-10-19 · **Status:** Accepted

**Decision:** The framework repository's own command, `/absorb-flush`, lists a flush's
pull requests, proposes groups by the file each changes most, and builds each group
the maintainer decides as one pull request. That pull request keeps one commit per
accepted contribution — the contributor's commit with its author, date and message,
and a line naming the original pull request and what changed in absorbing it — and
lands by rebase. Each original is closed with the commit on main that carries it,
once that commit has landed. The command lives in this repository only and is not
shipped: only the framework receives flushes.

**Evidence:** absorbing first-adopter's 38 pull requests by hand took about six and a
half hours, and most of the rework was in mechanical steps
(docs/superpowers/specs/2026-10-19-absorbing-a-flush-finding.md).

**Rejected:** one squash per group, which carries many unrelated lessons under one
message and cannot revert one alone. One merge per contribution, which is the review
load this exists to cut. A line-union merge for the catalog, which dropped fields
while the self-check stayed green.

**Consequences:** `main` carries commits authored by contributors and not squashed;
the squash rule in the workflow names this exception. A flushed pull request with more
than one commit is put to the maintainer rather than absorbed.

## FW-020: A worktree's setup is the project's own list

**Covers:** worktree, dispatch, worktree-setup.txt, submodules, install

**Date:** 2026-10-19 · **Status:** Accepted

**Decision:** The prompt `/dispatch` prints shows, for each worktree a plan creates, the
commands in that checkout's `.claude/worktree-setup.txt`, in order, in place of the
framework's install line. A checkout without the file gets `npm --prefix .tropis ci`, as
before. The file is the project's: one command per line, `#` for a comment, and nothing
the framework ships writes or fingerprints it.

**Evidence:** first-adopter needs a submodule, its own install and a second tools package
before its suite runs. An executor that followed the fixed install line ran the parent
checkout's test binary against a worktree that was never set up (first-adopter `225e2f4`).

**Rejected:** A fenced block under a heading in the project's `CLAUDE.md` — a heading is
prose a project rewrites, and setup writes `CLAUDE.md` and `AGENTS.md` as two copies.
Adding the project's steps after the framework's install — the order would not be the
project's, and a project that installs differently could not drop it.

**Consequences:** A project whose worktrees need more than the framework's install writes
the file once, its install line included.

## FW-021: The framework takes no position on tool attribution in commits

**Covers:** co-author lines, pull requests, CLAUDE.md, agent tools

**Date:** 2026-10-17 · **Status:** Accepted

**Decision:** No shipped document tells an agent to strip, avoid or check for a
co-author, "generated with" or "made with" line in a commit or pull request. Whether a
project credits the agent tool that wrote a change is the project's choice. A project
that wants those lines gone says so in its own `CLAUDE.md`, where a project's additions
to a framework document go.

**Rejected:** Keeping stripping as the shipped default, which imposed one maintainer's
preference on every adopter and set agents against the tools they run in. A
project-owned block in the commit format for the choice, a slot for a one-line
preference that `CLAUDE.md` already holds.

**Consequences:** A project that took an earlier release and relied on the shipped rule
keeps attribution lines in its commits from this release on, unless it adds the rule to
its own `CLAUDE.md`. The advice to pass the squash-merge subject and body explicitly
stays, for its other reason.

## FW-022: A finding the normal flow would handle does not become an entry

**Covers:** backlog, bugs, routing, silent failures, improvements

**Date:** 2026-10-20 · **Status:** Accepted

**Decision:** The catalog rule names two kinds of finding that do not become backlog
entries — an improvement the next agent in that area would make on the spot, and a bug
of little or no impact that the normal flow would catch and neutralise — and dropping
one, with a one-line reason, is a complete answer wherever a finding is routed. A bug
that fails silently is always an entry.

**Evidence:** In the five days to 2026-10-20 this repository's backlog gained 49
entries and shipped 21. One review filed two ideas for one shipped entry, and both were
dropped the same day (`efeabf6`).

**Rejected:** A size or effort threshold — a small silent bug is the most important kind
to log, and size says nothing about whether the flow catches it. Asking the developer
about each finding — it moves the backlog's growth into the conversation instead of
stopping it. Stating the test in each place that routes a finding — four copies drift;
each place points at the one in the catalog rule.

**Consequences:** Reviews, handovers and fresh-agent checks drop more findings, each with
a reason where it was reported. A dropped finding that turns out to matter is found
again by the flow that was trusted to catch it, and then becomes an entry.

## FW-023: A project updates with one command, on its own branch

**Covers:** update, release, update branch, release notes, source

**Date:** 2026-10-20 · **Status:** Accepted

**Decision:** A project records where its framework came from, and `/update` fetches the
next release from there, checks it, and takes it on a new branch `update/<version>` — or
leaves the project untouched. The command does every by-hand step the notes do not mark
optional, and asks when a step needs the user; optional steps are only printed.

**Evidence:** The developer asked on 2026-10-20 for one slash command that either leaves
the project ready to use the new version or does not go through when it is not safe. The
0.4.0 notes, and this repository's own takes, needed four steps done by hand around
`take-version.mjs`: clone Tropis, check out the tag, run the check and the take from
that checkout, then read the notes.

**Rejected:** Leaving the result uncommitted on the current branch — that breaks the
branch rule when the current branch is `main`, and aborting means discarding files.
Committing on the current branch — that lands framework changes on `main`. A shallow
clone — `take-version.mjs` needs the tag and may need history. A machine-readable
migration file per release — a second copy of what the notes already say.

**Consequences:** Release notes are now read by a command as well as a person, so the
`After updating` heading and the numbered bold leads are a format. A step a project may
skip starts with `Optional:` inside its bold lead.

**Amended 2026-11-05 — the section is found by what it is.** The notes renamed the
heading to *What to do by hand* in 0.7.2, and the helper, which matched the words
`After updating`, read no step from any release after, 0.8.0's required steps included,
with nothing saying any were missed. It now reads every `###` heading that names steps
to do by hand, reports each version whose notes ask for something by hand that it read
no step from, and a guard reads Tropis's own notes, so a reworded heading fails the
self-check. The numbered bold leads, and `Optional:` inside them, remain the format;
the heading's words do not.

## FW-024: The self-check runs the guards that check the framework repository

**Covers:** self-check, check-blueprint.sh, isBlueprintTree, planted defects, conformance

**Date:** 2026-10-20 · **Status:** Accepted

**Decision:** The guards that check this repository's own pages run in
`check-blueprint.sh` on HEAD as staged, from an explicit list. A skip there is a failure,
and each listed guard is shown to fail on a planted defect, as every conformance case is.
Any guard that calls the repository test `isBlueprintTree` and is missing from the list is
named as unlisted.

**Evidence:** Until 2026-10-20 those guards ran nowhere: the conformance run builds a
project-shaped tree, where they skip and pass, and CI runs only the self-check. A
rewrite of one was green while untested.

**Rejected:** Composing the framework's layout into the conformance tree — that tree is
a set-up project by design, and every other guard reads it as one. Choosing the guards
by searching for a function name alone — renaming it would run every guard, or none,
against the wrong tree.

**Consequences:** A new guard that checks this repository is added to the list and given
a planted defect. One that recognises the repository some other way than `isBlueprintTree`
is not caught as unlisted, so it should use that test.

## FW-025: A product's README is refreshed as a whole page, at a level the project chooses

**Covers:** README, refresh-readme, skeleton, settings, plan

**Date:** 2026-10-20 · **Status:** Accepted. The fact check its Consequences anticipate was dropped: see FW-026

**Decision:** A project may own its README skeleton; otherwise it uses the one Tropis
ships, and updates never write the project's copy. The project records one of three
levels — Tropis writes the page, Tropis only reports, or Tropis stays out — in a
settings file it owns. `/refresh-readme` rewrites out-of-date sections whole and
commits only when the developer says yes. A plan no longer patches the product's README.

**Evidence:** The two abandoned plans of 2026-10-20 (PR fcapurso/tropis#110): per-plan
patching accrues, and a check at dispatch misses work built without it.

**Rejected:** a closeout row per plan; a check at dispatch; markers in the README for
fixed text (the skeleton holds it).

**Consequences:** the fact check, the nudge and the `/release` step follow in their own
plans. The operator-guide row is narrowed to what someone developing the project is told
about working with the framework, so it no longer catches a project's own developer
commands. The README may go directly to main, in the workflow's Branching list and in
the commit hook, because it cannot change how an agent behaves. One exception to plans
not patching the README: a plan that removes or renames a command, file or link the
README names corrects that reference, and adds nothing else — so a check that the README
names only what exists can always be met. A plan that changes a behaviour the README
describes still leaves the page behind until the next refresh; the nudge and the refresh
are what catch that.

## FW-026: A README is not checked mechanically between refreshes

**Covers:** README, doc closeout, release, guards, false alarms

**Date:** 2026-10-21 · **Status:** Accepted

**Decision:** The README is kept honest between releases by the doc-closeout step at
merge (a change correcting what it made wrong, adding nothing), the nudge in `/next`
and the board, and the whole-page refresh in `/release`; no check in a project's suite.

**Evidence:** PR fcapurso/tropis#115 (closed): a check that a README names only what
exists raised false alarms on web routes, MIME types, branch and package names,
footnotes and protocol-relative images, or lost its rules one by one until only
broken links were left.

**Rejected:** That check, by the developer; a warning-only version of it (it adds a
parser to every project for broken links the refresh finds anyway).

**Consequences:** This repository's README check keeps only what a refresh guarantees;
nothing in a set-up project's suite reads its README.

## FW-027: Model picks rest only on figures that can be compared

**Covers:** model tiers, refresh-model-tiers, benchmarks, harness, primary sources, cost per task

**Date:** 2026-10-21 · **Status:** Superseded by FW-132

**Decision:** `/refresh-model-tiers` ranks one model above another only on scores that
share the benchmark and its version, the harness, the effort setting, and a period in
which the benchmark did not change, each taken from its primary source. The supported
tools' own benchmarks count as evidence, with a tool's score for its own model marked
self-published. Cost is left out: each model sits in the highest tier its evidence
supports, and a lower row names only models that reach no higher. Tokens per task from a
shared board are recorded beside the picks for the dispatcher, and no placement rests on
them.

**Evidence:** The first pass in this repository (`d2add2e`) ranked Grok 4.7 below
Composer 2.5 on Coding Agent Index scores taken four months apart across a change to
that index, used a press figure the evaluator's own article contradicts, and passed over
CursorBench 4.0, the one board scoring both, as vendor marketing; there Grok scored
46.3% and Composer 27.7%. Neither Cursor nor Anthropic publishes how fast each model
uses up a plan's limits, so a per-token price compares nothing across the two tools.

**Rejected:** Excluding a tool's own benchmark as vendor marketing (a tool that sells
every vendor's models is no model's vendor, and its board is often the only shared one);
keeping prices as indicative (they hide a model that spends many tokens, and say
nothing about subscription limits); listing cheap models again in lower rows (a cost
choice, which is now the dispatcher's); dropping token usage along with prices (it is the
half of cost that can be compared, when it comes from one board).

**Consequences:** A picks file has no price column, and a placement with no shared board
behind it is marked unconfirmed. A project's existing picks file keeps working until its
next refresh.

## FW-028: Every project runs one pipeline, its stages filled by the project

**Covers:** pipeline, stages, prose, deploy, GitHub, end-to-end

**Date:** 2026-10-25 · **Status:** Accepted

**Decision:** Every set-up project runs one pipeline whose stages are framework,
sanity, unit, integration, end-to-end, and deploy, in that order. The project fills
a stage with pipeline/<stage>.sh and lists its prose in pipeline/prose.txt; a stage
it has not filled is empty and passes, and a deploy runs only when every earlier
stage passed or was empty, never from a pull request. On GitHub each stage is its
own job in a workflow Tropis installs and replaces on update, and a project that
owns the pipeline keeps a copy its caller points at instead.

**Evidence:** first-adopter's review of 2026-10-22. It had two workflows, and its
deploy waited for only one. Its auto-merge merged with checks pending. The design
is that checkout's docs/superpowers/specs/2026-10-22-pipeline-and-environments-design.md,
sections The pipeline and Delivery: Tropis first.

**Rejected:** Conditions written in the workflow file (they cannot be tested); a
project-owned block inside Tropis's workflow (Tropis's files and the project's
never share a file); sweeping all of .github/workflows/ into the shipped roots
(that would claim the project's own workflows); calling a reusable workflow from
Tropis's repository (it is private, and a project pins a release, not a branch).

**Consequences:** Tropis's pipeline files are installed in every project, including
those hosted elsewhere, where they are inert. Changing the stage order or the gate
is breaking.

**Amended 2026-11-01** — a stage may also be skipped because the same code already passed; FW-048.
**Amended 2026-11-07** — a pull request's own environment may receive a deploy before every stage has passed; FW-074.
**Amended 2026-11-15** — the host's gate is asked inside the plan job, and a closing run starts one job; FW-078.

## FW-029: A branch's environment is named from the branch and lives as long as its pull request

**Covers:** branch environment, create.sh, naming, collisions, pipeline

**Date:** 2026-10-25 · **Status:** Accepted

**Decision:** A project may fill pipeline/branch/ with create.sh, deploy.sh and
remove.sh; the slot is filled only when all three exist, and each script receives
TROPIS_ENVIRONMENT and TROPIS_BRANCH. The environment's name is derived from the
branch — lowercased, with punctuation collapsed to hyphens, a letter prefix when
it would not start with a letter, and a hash of the original name past 24
characters — and a collision with another branch's name fails the command. On
GitHub, opening or reopening a pull request creates that environment, a green
pull request deploys to it, and closing the pull request removes it, while a
push to main still deploys the shared environment; at most one of those jobs
runs per environment, a newer pending job replaces an older pending one, and a
running job is never cancelled.

**Evidence:** The first-adopter design and its Forge spike of 2026-10-22, which
created, deployed, installed, uninstalled and deleted an environment from CI.

**Rejected:** A name chosen at creation and stored somewhere, because it cannot
be worked out by hand. Creating the environment on the first green push, because
an opened pull request would have nothing to try until its stages passed. An
environment per branch without a pull request, because a pushed branch would
cost an environment nobody asked for.

**Consequences:** A project's existing pipeline.yml needs closed added by hand
to remove environments. The gate decides as before unless the slot is filled.

**Amended 2026-11-15** — a prose pull request gets no environment, and one that gains code gets it on that push; FW-079.

## FW-030: A release is rehearsed on a candidate, and the tag sits one commit above it

**Covers:** release, candidate, pre-production, called workflow, manual steps, pipeline

**Date:** 2026-10-26 · **Status:** Accepted

**Decision:** A project fills pipeline/candidate/ with reset.sh and deploy.sh,
both or neither, and a rehearsal resets the pre-production environment to the
highest v* tag before deploying the candidate and listing what must be done by
hand. On GitHub the candidate is a separate called workflow, started by hand
for one commit, which runs every stage on that commit and then the rehearsal;
the framework checks accept a ref so that commit is what they check out. The
release tags a commit one above the candidate, whose code is the candidate's,
and a project that leaves the slot empty releases from the main branch as
before.

**Evidence:** The first-adopter design of 2026-10-22,
docs/superpowers/specs/2026-10-22-pipeline-and-environments-design.md, section
*Staging as the release candidate*, where the developer decided that production
ships exactly the commit the pre-production environment was checked on, never
the main branch as it stands. Its release built from main, tagged and deployed
in one run.

**Rejected:** Tagging the candidate itself, because the tagged commit must
carry the promoted notes and the version, which are set only once the candidate
passed. Writing the check's outcome into the notes on the main branch, because
the candidate's commit is fixed before the check, so the line could only reach
the release by taking the main branch's notes, which carry changes merged
since. A gate in the candidate workflow, because it runs every stage and skips
none. Tropis shipping the release step, because version files, tags and
production differ per project; Tropis states what the step must do.

**Consequences:** A project rehearsing a candidate must change its release
pipeline to take a commit. /release runs twice for such a release. A project
that leaves the slot empty releases as before.

**Amended 2026-10-27 — only a vX.Y.Z tag counts.** The rehearsal resets to the highest
tag of the form `vX.Y.Z`, and `/release` counts from the last one, not from any `v*` tag.
`git tag --sort=-v:refname` ranks `v1.1.0-rc.1` above `v1.0.0` and `v1.0.0-rc.1` above
`v1.0.0`, so a project tagging pre-releases had its pre-production environment reset to
a version production never ran. A tag of any other form may mark anything a project
likes; a project-owned pattern was rejected as a setting no project had asked for.

**Amended 2026-11-01 — renamed, and the tag moved.** The release's first step is now
called deploy to staging, and its last step promote to production: the slot
pipeline/candidate/ is pipeline/staging/, the commands candidate slot and candidate
rehearse are staging slot and staging deploy, the variable TROPIS_CANDIDATE is
TROPIS_STAGING_COMMIT, the workflow tropis-candidate.yml is tropis-staging.yml and its
caller candidate.yml is staging.yml, the summary heading Release candidate is Deploy to
staging, the notes line Checked on the release candidate is Checked on staging, the
check's change line release candidate at is staging deploy at, and the pre-production
environment is staging. The tag no longer sits one commit above the candidate, made by
the release pipeline: it sits on the promotion commit the main branch already holds,
which /release's pull request put there, per FW-044. The text above is kept as it was
decided.

**Amended 2026-12-22 — the candidate itself is tagged, per FW-144.** What this entry
rejected first, tagging the candidate, is now the rule: the version and the notes are set
before staging, so the candidate carries them. The release tag sits on the candidate's own
commit. Resetting to the highest vX.Y.Z tag, never to a candidate's, stays.

## FW-031: A project's entry instructions live in AGENTS.md, and CLAUDE.md points at it

**Covers:** entry file, imports, update, Cursor, Claude Code

**Date:** 2026-10-27 · **Status:** Accepted

**Context:** Setup wrote the entry template into both `CLAUDE.md` and `AGENTS.md`, and
`/bootstrap` filled both. Nothing kept them together. In this repository a sentence went
into `CLAUDE.md` only, and the copy Cursor reads went stale with no sign of it.

**Decision:** `AGENTS.md` holds the entry instructions. `CLAUDE.md` is the single line
`@AGENTS.md`, and the project's checks fail on anything else. An update turns an
identical pair into that shape. Where the two differ it changes neither, and names the
lines for the developer to merge. Where an earlier entry says a project's own
`CLAUDE.md`, read `AGENTS.md`.

**Evidence:** Claude Code expands `@` imports, including one inside an imported file, so
a session still receives the workflow `AGENTS.md` imports (measured in the plan
docs/superpowers/plans/2026-10-27-entry-instructions-live-in-one-file.md). Cursor does
not expand them, so the content cannot live behind an import Cursor would have to follow.

**Rejected:** A symlink from `CLAUDE.md` to `AGENTS.md` — unreliable on Windows
checkouts. Merging a differing pair during the update — which lines win is the
developer's call.

**Consequences:** A project edits one file. A project whose pair differed has a failing
check after the update until it merges them.

---

## FW-032: A project declares itself public in .claude/project.json, and a hook of its own speaks at commit and push

**Covers:** public projects, public-exposure-check.sh, private material, bootstrap, settings

**Date:** 2026-10-28 · **Status:** Accepted

**Context:** In a public repository, what is pushed is readable by anyone and stays in
its history. A guard can refuse the names it was given, and only a reader of the diff
catches the next one. Exposure happens at push, not at release, so a check that waits
for `/release` comes after the fact.

**Decision:** A project is public when `.claude/project.json`, which the project owns,
holds `{ "public": true }`. Absent, unreadable, or anything but `true` means not
public. Setup does not write it; `/bootstrap` asks beside where the repository is hosted
and writes it on yes, and a project that goes public later writes the same file. An
update keeps it. In a public project `public-exposure-check.sh`, a hook of its own wired
once under the Bash matcher with no `if`, matches `git commit` and `git push` at command
position and tells the agent what to read for private material, and to ask the
developer before going on if it finds any. It never blocks. A review record's *Found*
opens with a `Public exposure:` line, and `/release` lists findings in the window before
drafting.

**Rejected:** A key in `docs/readme/readme.yaml` — that file is the README's settings.
Detecting visibility with `gh repo view` — a network call on every commit, and GitHub
only. Adding the reminder to `framework-commit-check.sh` — that hook is about which
branch a change belongs on, has a project-owned block, and would need a push trigger it
has no use for; one concern per hook keeps each silent where it does not apply.

**Consequences:** A project that is not public is told nothing new. A public project's
agent reads the outgoing diff at every commit and push; the hook asks for a reading, so
what it catches depends on the reader, and the review record and `/release` are the
second and third readings.

---

## FW-033: A project in `.framework/` is set up afresh, not moved

**Covers:** migration, take-version, setup, private material, self-check

**Date:** 2026-10-28 · **Status:** Accepted

**Decision:** `take-version` and setup refuse a project holding `.framework/`, and the
migration FW-015 described is removed.

**Evidence:** The public repository cannot carry the `v0.1.0` tag its tests needed (the
Why of the plan dated 2026-10-28 whose slug is the-self-check-needs-no-private-tag), and
no adopting project is on that layout.

**Rejected:** A fixture built from the `v0.1.0` tree, since that tree holds private
material. Skipping the tests when the tag is absent, since the public pipeline would
then check less than it claims.

**Consequences:** A project still in `.framework/` must set up again.

---

## FW-034: The backlog is ranked by value over effort inside four bands

**Covers:** bands, bands file, backlog board, scores, shelved

**Date:** 2026-10-30 · **Status:** Accepted. Its sentence on shelved entries is superseded by FW-038

**Decision:** There are four bands, each with a written meaning: A do now (high value,
and urgent or blocking other work), B do next (worth doing, no deadline), C decide first
(an open question only the developer can answer stands in the way), D leave it (nothing
to do until something happens). Inside a band an entry is ranked by value divided by
effort, each scored 1 to 5 in the bands file with a one-line reason; an entry missing
either score comes last. `/next` suggests only from A and B, lists C marked as needing a
decision and D, and names a waiting entry that would outrank the suggestion. Shipped,
replaced and shelved entries are out of the bands and listed in a collapsed section at the
bottom of the board. An entry waiting on another is banded on its own value, as though
what it waits on were done, and the board marks the wait.

**Rejected:** One ranked list across all bands, where a cheap low-value entry would climb
above urgent work. Keeping a cheap-win band, since the effort score already says it. A
conversion step for an existing bands file: the missing scores flag every old row, and the
refresh re-judges each one.

**Consequences:** A project's first refresh after taking this release re-judges every row.
Until then an old C row reads as decide first, an old D row as leave it, and an old E row
as unbanded, which counts as D; none of them is suggested.

---

## FW-035: Grooming is a mode of `/refresh-board`, on every refresh for what moved and in full on request

**Covers:** backlog, grooming, duplicates, bundles, conflicts

**Date:** 2026-10-30 · **Status:** Accepted

**Decision:** `/refresh-board` proposes four kinds of finding about the backlog: two
entries describing the same work (merge), two that cannot both be done as written
(conflict), entries better done together (bundle) and an entry already done or no longer
true (close). On every refresh it compares the entries it banded, re-banded or re-scored
against all other open entries; `/refresh-board groom` compares every open entry against
every other. It applies nothing without the developer's yes, and changes the catalog only
through `/feature`. Rows sharing a `bundle` name in the bands file are tagged together on
the board, and `/next`, suggesting one of them, names the rest.

**Rejected:** A separate grooming command, since the refresh is where backlog judgments
already live. A full pass on every refresh, which is slow and noisy once the backlog is
large.

**Consequences:** A grooming pass is judgment, so its findings are not tested; the
mechanics around it (the bundle field, the page tag, the one-row report, the `/next` line)
are.

---

## FW-036: A branch's environment is never a permanent one

**Covers:** branch environment, permanent.txt, production, pipeline, refusals

**Date:** 2026-10-31 · **Status:** Accepted

**Decision:** `branch create`, `branch deploy` and `branch remove` refuse, before listing
origin or running any project script, a branch whose environment name is on the
project's permanent list. The list is pipeline/branch/permanent.txt, one name per line,
trimmed and lowercased, and is compared with the environment name derived from the
branch, so `Production` and `production/` are refused when `production` is listed. When
the file exists it replaces the default list; when it does not, the list is production,
staging and development. An empty slot is still empty, and `environment` still prints
any name.

**Evidence:** first-adopter's upstream flush of 2026-10-29, from its queue entry of
2026-10-26: a branch named like a permanent environment would deploy over it and remove
it when its pull request closed, and the project guarded against that by hand.

**Rejected:** Extending the default with the file's names, because a project could then
never take a default name back, and one that writes its own list has said what is
permanent. Comparing the branch name, because `Production` and `production/` name the
same environment as `production`. Refusing in `environment`, because it touches no
environment and the workflow calls it for every pull request to name its concurrency
group.

**Consequences:** A project whose permanent environments have other names must list
them, and a list drops any default it does not repeat. Closing a pull request from a
refused branch fails its remove job, having touched nothing. `deploy.sh` may still find
no environment; the operator guide says it must fail, not create one.

---

## FW-037: A project's main branch is gated by its host, or the project records why not

**Covers:** gate, ruleset, GitHub, ungated, pipeline, auto-merge, release

**Date:** 2026-10-31 · **Status:** Accepted

**Decision:** Tropis does not prevent a red merge itself; the host does. Tropis ships a
GitHub ruleset for the default branch — a pull request with no approval required, the
check `pipeline / gate` passing on a branch up to date with the main branch, no force
push, no deletion, and nobody able to bypass it — and the one command that applies it,
which a developer runs and an agent never does. The pipeline's `host` job asks GitHub on
every run whether the default branch requires a pull request and any check, whatever its
name, and whether the repository allows auto-merge, and fails, naming what is missing,
the command and the opt-out, until `.claude/project.json` records `"ungated"` with a
reason, which every run then repeats in its summary. The gate job fails when it holds the
deploy, so the required check means the run passed. Where a project records no reason,
every change reaches the main branch through a pull request that merges itself once
green, and the commit hook says so at any commit on main. This repository's release tags
a commit the main branch already holds and pushes only the tag.

**Evidence:** On 2026-10-30 a pull request here merged with its checks still queued: no
check was required, so the host's auto-merge merged at once. The gate job exited 0
whatever the stages did, so no check said a run had passed. Read from GitHub's API on
2026-10-31, unauthenticated, for this public repository: a branch's rules come back as
typed objects, `[]` for a branch with none, and the repository's answer carries
`allow_auto_merge`. With auto-merge, gh 2.89.0 deletes neither branch.

**Rejected:** A hook asking the host on every push — a network call per command. A
workflow opening an issue when the gate is missing or the main branch is red — it lands
in notifications nobody reads. Detecting whether the account's plan allows rulesets —
one message with an opt-out covers both cannot and will not. Requiring a check by name —
a project that renamed its job would fail for nothing. A GitHub App or a deploy key that
bypasses the ruleset for the release — a bypass is a way around the gate for whoever
holds it, so this repository's release became a tag instead. Reading classic branch
protection — its pull-request requirement is visible only to administrators.

**Consequences:** Until a project applies the ruleset or records a reason, its pipeline
is red on every run; setup and the update ask at that moment. A private repository on
GitHub's free plan cannot have the gate and records why. A project whose release pipeline
pushes to the main branch stays ungated until its release only tags. A project protected
by a classic rule moves to the ruleset or records that rule as its reason. The gate job
is now red when a stage failed, as the run already was. A pull request behind the main
branch waits until it is rebased.

**Amended 2026-10-31:** GitHub leaves allow_auto_merge out of the repository answer it
gives the pipeline's own token, so on the first gated run here the job failed on a
branch that was gated. The job now fails on auto-merge only when GitHub says it is off;
a missing answer is reported and not checked. The Evidence above was read
unauthenticated, which returns the field.

**Amended 2026-11-15** — the plan job's last step asks the host, in place of the host job; FW-078.

**From the workflow, *Merge and clean up*:** In one project a pull request merged with
both checks pending; they passed afterwards, by luck.

---

## FW-038: An entry that will not be done is dropped; a shelved one is only parked

**Covers:** backlog, statuses, dropped, shelved, bands, arcs, backlog board

**Date:** 2026-10-31 · **Status:** Accepted

**Decision:** `dropped` is a catalog status, reached from `idea` or `shaped`, for an
entry that will not be done; its value says why. It is closed like `shipped` and
`supersededBy`: out of the bands, under Closed on the board, left out of an arc's count.
`shelved` means only parked until something changes. A shelved entry is open: the board
puts it in band D, marked shelved, and it needs no row in the bands file. One function,
`arcs()`, gives every arc a state — under way, not started, parked or done — and the
board and the backlog report both use it.

**Evidence:** the board showed the harness sidecar arc as in progress though both its
entries were shelved: it left replaced entries out of an arc's count and kept shelved
ones in, while listing shelved entries as closed everywhere else. Two of this
repository's three shelved entries recorded work that was not needed, which the catalog
had no other way to say.

**Rejected:** Counting shelved as closed, since a parked entry is not resolved and an arc
holding one is not done. A flag beside the status for dropped, since there is no earlier
status to restore. A Parked section on the board, since band D already means nothing to
do until something happens.

**Consequences:** A project's shelved entries keep their meaning, but any that recorded
work nobody will do should be dropped by hand; nothing converts them. A band row on a
shelved entry is reported stale. `/next` still does not offer shelved entries.

---

## FW-039: An agent that sets a pull request to merge itself stays until main is green

**Covers:** auto-merge, main-status.mjs, update branch, GitHub, pipeline

**Date:** 2026-10-31 · **Status:** Accepted

**Decision:** An agent that sets a pull request to merge itself runs
`main-status.mjs --pull-request <N>` and stays until the merge and the main branch's run
have finished. The command keeps the branch up to date through GitHub's update-branch
endpoint, which merges `main` into the branch.

**Evidence:** Pull request 47 here was set to merge itself and the agent moved on. The
main branch then moved with the v0.7.1 update; the ruleset requires a branch up to date
with it, and auto-merge does not update one, so the pull request sat behind with nobody
told until the developer noticed. Read from GitHub's REST API on 2026-10-31, with gh
2.103.2: a pull request carries `merged`, `merge_commit_sha`, `mergeable_state`,
`auto_merge` (`null` when off), `head.sha` and `base.ref`, and a commit's check runs
carry each run's `conclusion` and `html_url`.

**Rejected:** Rebasing locally and force-pushing. That needs a checkout of the branch,
which a session that has already removed its worktree no longer has, and the squash
discards the merge commit anyway. Leaving the wait to each agent: that is what happened,
and the wait was never written. `gh pr` subcommands, which need GraphQL, refused in some
agent sessions.

**Consequences:** A check that is not required and fails stops the command, even though
auto-merge would still merge; the agent then reports a failure the host would have let
through. The command makes no local git change, so the session pulls `main` afterwards.

**From the workflow, *Merge and clean up*:** In one project a break lasted ten days
while six further commits landed on top of it, and was found only because someone went
to look.

---

## FW-040: A session creates its branch in a worktree of its own

**Covers:** worktree, main checkout, hooks, update, origin/main

**Date:** 2026-10-31 · **Status:** Accepted

**Decision:** Every session that creates a branch does it in a sibling worktree based on
`origin/main`, and the main checkout stays on `main`. A hook refuses the branch-creating
commands in the main checkout, and `/update` creates its branch in a worktree.

**Evidence:** Two sessions in this repository's main checkout moved each other's branch,
found only when a push carried the wrong commit (the entry
`a-session-cannot-move-another-sessions-branch`). The workflow's worktree command had no
base, so it branched from whatever was checked out.

**Rejected:** Advising instead of refusing: the hook's reply arrives with the call, which
still runs, so the main checkout has moved before the agent reads the advice. Refusing
every `git checkout` and `git switch` in the main checkout: a session switching back to
`main` is the repair, and refusing it blocks that. Exempting `/update`: the same hazard
applies to its branch.

**Consequences:** An agent that is asked to switch the main checkout to an existing branch
is not stopped. A command that `cd`s into a worktree before creating a branch is judged by
where the hook runs, and may be refused; the command it prints is still correct. The
developer's own terminal is not affected.

## FW-041: A plan states its result as checks; an unstatable result is built or described, not both

**Covers:** plan, executor, fresh reviewer, rehearsal, planning rule

**Date:** 2026-11-01 · **Status:** Accepted. Amended by FW-138: building it is the default
rather than one of two shapes, and the building session writes the review record.

**Decision:** A plan verifies its claims about the repository as it stands before
dispatch, and states every claim about the result as a check the executor runs, saying
what it prints on success and on failure, and what to do when it fails. Its author does
not carry out the work to measure what the checks should expect. Where the result can be
stated only by producing it, the author chooses while writing the plan between
describing it for an executor and building it and sending it to a fresh agent to review.

**Evidence:** Three checks in one plan could not pass, each caught only by the agent
running it (the entry `plan-checks-must-be-falsifiable`). An author rehearsed a whole
change on a throwaway copy to measure exact figures, then paid an executor to repeat it
(the entry `plans-are-accurate-without-a-rehearsal`). The rule asked for every claim to
be verified before dispatch, which reads as covering the result.

**Rejected:** Requiring the author to rehearse and record exact figures: it pays for the
work twice, and the figures stop matching when the executor's work differs in a detail.
Letting the author both rehearse and dispatch: the same cost, with two versions of the
result to reconcile. Forbidding the author from ever building: some results, prose above
all, have no checkable description short of the result itself.

**Consequences:** A plan's expected outputs are invariants and failure behaviour rather
than counts. A change built by its author is reviewed by a fresh agent, which writes the
review record; the specifying session is not its reviewer.

## FW-042: The backlog report shows product and framework work as two streams

**Covers:** backlog report, next, readiness, blocked, dispatch

**Date:** 2026-11-01 · **Status:** Accepted

**Decision:** The backlog report prints a product stream and a framework stream, each
with its own next step and its own Building, Ready and Blocked lists, and, with bands,
the ideas banded A or B that are ready to shape. Readiness is worked out on the whole
catalog before entries are sorted into streams, so a product entry waiting on a
framework entry shows as blocked. A next step says what to do: dispatch the plan that
delivers it when one is waiting, found by its Delivers section, or write its plan.
Arcs under way follow both streams, and with bands an arc whose next entry lost to a
higher band says so. Without bands the report still prints both streams, and nothing
about shaping or lost turns.

**Rejected:** One list across layers, where a ready entry of one layer hides the other
layer's next step. Two streams only when bands exist, which would give a project two
shapes of report and a reason not to band. Finding a plan through `refs`, which the
catalog rule keeps for the design.

**Consequences:** A project with no framework entries sees a framework stream reading
(none). The board's top box still makes one suggestion across layers; it is unchanged.

## FW-043: The board rebuilds itself through git hooks, and is the one readable view of the backlog

**Covers:** backlog board, post-commit, generated documents, catalog rule, bands

**Date:** 2026-11-01 · **Status:** Accepted. Amends FW-017: the page is still local and
never committed, and now keeps itself current.

**Decision:** Every set-up project's readable view of its backlog is the board,
docs/backlog-board/index.html, and nothing else: the catalog rule and the workflow's doc
closeout ask for no generated catalog document, and a project that keeps one replaces it
with the board through an entry of its own. The page rebuilds itself, without banding,
from four git hooks — post-commit, post-merge, post-checkout and post-rewrite — that run
the board's build and never fail or print. `npm --prefix .tropis install` (and `ci`)
writes them through the framework package's `prepare` script, so setup, an update that
changes that package, and a fresh clone's first install all install them, and one
install covers every worktree, which share the hooks folder. A hook the project already
has, or a hooks folder set with `core.hooksPath`, is left alone, and the install prints
the one line to add to it.

**Evidence:** Measured 2026-11-01 with npm 11.6.4 and Node v22.15.0 on Darwin arm64:
`npm ci` and `npm install` both ran a package's `prepare` script, from the package's own
folder. A board build of this repository's backlog took 0.22 seconds.

**Rejected:** An agent-tool hook after a write to the backlog — it covers agents only,
needs wiring once per tool, and misses a pull or a branch switch, which is how parallel
sessions' backlog changes arrive. FW-008 and FW-009 settle that hooks do not deliver
text to agents; this hook delivers none, but git's hooks cover more moments for every
tool and for a person alike. A file watcher — a process somebody must keep running.
Rebuilding inside each backlog command — an instruction, which a hand edit never reads.
Writing `core.hooksPath` — it would take over a project's existing hooks.

**Consequences:** An edit to the backlog shows on the page at the next commit, merge,
checkout or rebase, not while it is uncommitted; `npm --prefix .tropis run board`
rebuilds it at once. A git client that cannot find `node` on its path rebuilds nothing,
silently. A project with its own hooks folder or hook adds the printed line by hand. The
self-check installs its test tools with `--ignore-scripts`, so it writes no hooks into
this repository.

## FW-044: A release is deploy to staging then promote to production, and promoting only tags

**Covers:** release, staging, production, tags, manual check, promotion pull request, promote pipeline

**Date:** 2026-11-01 · **Status:** Accepted

**Decision:** A release is two steps, both started by the developer and both guided by
`/release`. Step 1, deploy to staging: every stage runs on one commit of the main
branch, staging is put back on production's version, that commit is deployed there, and
the developer checks it by hand; `/release` prints the trigger, finds the run by the
commit in its name, waits for it, reports its by-hand list, and drafts and records the
check as `/manual-check` does. On a pass, `/release` opens the promotion pull request,
which sets the version in each version file, promotes the notes and writes
`Checked on staging: yes`, and nothing else. Step 2, promote to production: the
project's own pipeline runs the shipped `pipeline.mjs promote check`, tags the commit
that pull request put on the main branch, pushes only the tag, and deploys it. A project
with nothing in `pipeline/staging/` has only step 2, and `/release` commits the version
with the notes. `/release` works out the version itself, and resumes from the notes'
last line and the newest check entry, reading the earlier wording too. The names change
throughout, as FW-030's amendment maps them; a project still on the earlier slot or
variable is refused with the command that fixes it.

**Evidence:** FW-037 left a project whose release pipeline pushes to the main branch
ungated until its release only tags, and FW-030's release made one commit above the
candidate and merged it into the main branch, so a gated project could not release
without a bypass. The bundle `release-flow` in the backlog holds the two entries this
answers, `release-tags-what-main-holds` and `release-guides-through-both-steps`. The
earlier names read as jargon to the people releasing, and "release" named the whole, the
pipeline and its last step at once.

**Rejected:** A bypass of the ruleset for the release pipeline, as FW-037 rejected. Tagging
the staged commit itself, which cannot carry the version and the promoted notes, set only
once its check has passed. Tropis shipping the whole promote pipeline, as FW-030
rejected: version files, tags and production differ per project, so Tropis ships the
check that pipeline runs. Accepting both the old and the new variable name — two names
for one thing would last forever; the slot refuses the old one and names the change.

**Consequences:** A project that deploys to staging renames its slot, its caller and its
variable, through the release's by-hand steps, and its promote pipeline stops committing
and takes the commit and the staged commit instead. Anything merged after staging is
checked needs a new deploy to staging before promotion; `/release` and `promote check`
both refuse to carry it. FW-037's condition that a project stays ungated until its
release only tags is met by following the workflow's release section.

**Amended 2026-12-22 — no promotion pull request, per FW-144.** The two steps, who starts
them, and a promote pipeline that only tags all stay. The promotion pull request, the
commit it made, and the staged commit beside it go: the version and the notes reach the
main branch before step 1, and step 2 tags the last candidate's own commit.

**Amended 2026-12-24 — both steps ask how the main branch stands, per FW-155.** Until then
they looked only at the commit itself, by running every stage on it.

## FW-045: A project's own settings live under .tropis/, and an update moves them there

**Covers:** project.json, worktree-setup.txt, update, migration, settings, ungated

**Date:** 2026-11-01 · **Status:** Accepted. Amends where FW-032 put the public declaration.

**Context:** FW-032 put whether a project is public in `.claude/project.json`, weighed
against a key in the README's settings and a call to GitHub, never against `.tropis/`.
The pipeline's `ungated` reason joined it there, and a project's worktree setup sat in
`.claude/worktree-setup.txt`. Then the display name was given `.tropis/project.json`.
A project would keep two settings files in two folders, and settings that apply to
every agent tool sat in a folder named after one.

**Decision:** The project's own settings live in `.tropis/project.json` — its display
name, `public` and `ungated`, as keys of one object — and its worktree setup in
`worktree-setup.txt` beside it, one command a line as before. Neither is in the record of
installed files. An update moves `.claude/project.json`'s keys into
`.tropis/project.json` and `.claude/worktree-setup.txt` to its new place, and refuses,
before changing anything, when either file is malformed or the old and new copies
disagree. The hooks and the pipeline read only the new place, since the update that
installs them also moves the files; dispatch, which reads sibling checkouts that may be
on an earlier release, also reads the old worktree setup file where there is no new one.

What stays under `.claude/`: `settings.json`, `rules/` and `commands/`, which Claude
Code reads only from there; and `rule-areas.json` and `rule-additions/`, the project's
half of the instruction layer.

**Rejected:** Moving `rule-areas.json` and `rule-additions/` too. Only the framework
reads them, but the workflow's branch rule and the commit and write hooks treat them as
one set with `.claude/rules/`, which the rules command writes from them; moving them
changes how every project edits its rules and lets nobody do anything new. Making the
worktree setup a key of `project.json` — a list of shell commands is easier to write and
read one a line. Keeping the update silent on a conflict and letting one side win —
whichever side loses, a setting is gone with nothing said. Reading both places in the
hooks — a second copy of every lookup, for a window that the update closes in one step.

**Consequences:** A project's settings are in one folder whatever agent tool it uses. An
update from an earlier release moves the files and says so; a project whose two files
disagree is told which key, and fixes it before the update runs. A checkout on an
earlier release keeps reading `.claude/project.json` with its own hooks until it is
updated.

## FW-046: A rule clause is retired only on a trial at this repository's release

**Covers:** rule trials, rules, fresh-agent check, rule growth, invented subject

**Date:** 2026-11-01 · **Status:** Superseded by FW-130

**Decision:** Before each release of this repository, one rule clause is tried. It comes
from the rule file that grew most, in words, since the last release, preferably a clause
added or changed since. One fresh agent does a real task in that clause's area, on an
invented subject, with the clause removed from what it receives. The outcome goes in
docs/rule-trials.md whichever way it falls, as kept, removed, inconclusive or skipped,
with one entry per release and a clause kept once not tried again. A clause is removed
only through a branch and pull request whose commit body carries the trial as its
fresh-agent check. The step is this repository's `/rule-trial`, run before `/release`'s
Stage 1, and does not ship; a removed clause is named in that release's notes.

**Evidence:** Rule files only grow, and every clause costs context in every session that
touches its area. A fresh-agent run is the only retirement evidence the framework has,
the same one its workflow asks of any change to a rule. The developer moved the trial
from the flush sitting to the release on 2026-10-16, because a flush now reaches this
repository as pull requests.

**Rejected:** A periodic audit of every rule, which is a sweep and not a trial. Shipping
the step in `/release` for every project, since the developer's decision put it at the
framework's own release. Waiting for the spike `rule-is-measured-with-and-without`: one
run is what the entry asks for, and the command's *Run* section is the one place a
repeatable with-and-without comparison would replace.

**Consequences:** Each release of this repository starts with a trial or a recorded
skip. docs/rule-trials.md grows by one entry per release. A removed clause is named in
that release's notes, under the closing small-corrections heading.

## FW-047: A release's lockfile is the one its self-check installed

**Covers:** package-lock.json, self-check, npm ci, update, dependencies

**Date:** 2026-11-01. **Status:** Accepted.

**Decision:** The framework ships `templates/package-lock.json`. The self-check installs
its test tools from it with `npm ci`, setup writes it into every project, and an update
replaces it while the project's package file is the release's.

**Evidence:** The self-check resolved the newest versions in range on every fresh install,
and a set-up project resolved its own, so a release was checked with versions its projects
need not get.

**Rejected:** Letting the self-check keep resolving the newest versions in range, since a
release would then be checked with versions no project installs from its lockfile. Writing
the lockfile at setup with `npm install`, which needs the network at setup and takes
whatever is newest that day. Recording the lockfile in the release record, since its name
varies by project and a project's own install rewrites it.

**Consequences:** The lockfile is regenerated by hand when `templates/package.json`
changes, and the self-check fails until it is. `dependency-overrides` now fires on a
regeneration rather than on any CI run. Security updates arrive through a regeneration,
which GitHub's dependency alerts on this repository prompt.

## FW-048: A run skips the stages when the same code already passed

**Covers:** pipeline, gate, pipeline.mjs, pull requests, GitHub

**Date:** 2026-11-01 · **Status:** Accepted. Amends FW-028: a stage may be skipped for a second reason.

**Decision:** A run is green when its job named `gate`, or ending in `/ gate`, concluded
`success`; the run's own conclusion is not used, since a closed pull request's run is
`success` with every stage skipped. Only runs of the same workflow count. A new command,
`pipeline.mjs passed`, asks GitHub for the head commit of a pull request's last green run
(on a push to an open pull request, only for `synchronize`) or of the green run of the
pull request that merged as the commit on main, and prints it or nothing. It never fails
the run; one line in the plan job's summary says what it found or why not. `plan
--passed <commit>` first plans as before. Only if that plan runs a code stage, and the
two-dot diff (tree against tree) from `<commit>` to the head lists nothing or only prose
and framework files, it turns sanity, unit, integration and end-to-end into skips. The
framework stage still runs, `deploy` keeps its value, and a `passed=<commit>` line is
added. Otherwise the plan is exactly today's, with a stderr line saying why. On a pull
request the gate then does not redeploy (the branch's environment already holds that
code); on the push to main it deploys. Deploy to staging and promote to production do not
use the plan and still run every stage.

**Evidence:** The pipeline skipped the four filled stages only when the whole diff was prose
and framework files. Two runs retested code that had already passed. A push to a pull
request that changed only a document re-ran every stage on code the previous run had
passed. And the push to main re-ran them on a tree a green pull request run had tested:
on a gated main the squash commit's tree is the head's tree, and the push run on one such
commit took 3 min 34 s repeating the stages that tree had passed (pull request 103 of
this repository, probed with `gh` on 2026-11-01). The entry came from the first adopter's
flush of 2026-10-29.

**Rejected:** Planning a pull request from the merge base of the green run (a change the
green run had and the head dropped is missed). Relying on a run's `pull_requests` list
(empty for every run in the probe). The run's own conclusion (a closed run is green with
nothing in it). Letting a code change since the green run plan from that smaller diff (it
could run fewer checks than a code change gets today; the new path only ever turns
stages into skips). Skipping in deploy to staging (FW-030 and FW-044: it runs every
stage).

**Consequences:** The workflow token's default read access must cover actions and pull
requests, or nothing is skipped and the plan job's summary says so. Framework checks run
on every run. Whether the skip is sound on a real project can be shown only by real runs
after a release is installed.

**Amended 2026-11-15** — the lookup's jobs state the permissions they need, and a refused lookup warns; FW-077.

**Amended 2026-12-05** — the framework checks run in the plan job, and a push whose files passed skips them; FW-090.

**Amended 2026-12-24** — the push that merges a pull request which ran only some end-to-end
tests, or none, runs that stage all the same; FW-153. It runs the tests the main branch owes;
FW-154.

**Amended 2027-01-02** — a run whose jobs cannot be read no longer ends the search for the last
green run: an older green run counts, as it does past a red one. Merging closes the pull request,
which starts a run whose jobs GitHub answers 404 for at first, just when the main branch asks.
When no run is green, the line names the newest run that could not be read, without FW-077's
warning: the list of runs needs the same permission and was answered.

## FW-049: The merge token is a ref outside branches and tags, taken through the API

**Covers:** merge token, git refs, REST API, force-with-lease, GitHub

**Date:** 2026-11-02 · **Status:** Accepted.

**Decision:** The merge token's marker is a git ref outside `refs/heads/` and
`refs/tags/`, pointing at a commit whose message names the holder and the time it was
taken. Taking it is the REST call that creates a reference, which GitHub refuses with
HTTP 422 when the ref exists. Releasing it is a push that deletes the ref and states the
commit it expects the ref to hold (`--force-with-lease=<ref>:<commit>`), so a release by
someone who no longer holds it is refused and the real holder's marker stays. Reading the
holder is a read of the ref and then of its commit, by API or by `git fetch`. The marker's
name and the command that wraps these are left to the merge-token entry,
`merges-take-turns-under-one-token`. Where a cloud session cannot push a ref that is not a
branch, it reads the marker and, when the holder is itself, deletes it through the API;
whether it can is open until the cloud probe in the sprint design's evidence section has
been run.

**Evidence:** On this repository (public, owner type `User`, with rulesets on branches
and tags only), GitHub accepted a `refs/spike/…` ref made by a push and by the API. The
API refused a second create every time; of five attempts at the same moment, exactly one
was accepted in each of three rounds. The lock form of a push (expected value empty) also
let exactly one of five through in each of six rounds, the losers being refused with
`cannot lock ref … reference already exists` or failing on a storage error from GitHub,
and none reporting success. A plain push reported `Everything up-to-date` for the held
commit and moved the ref to a descendant. The expected-value delete was refused for a stale
holder and removed the ref for the real one. The API's delete took no condition. The ref
started no pipeline run. The sprint design's section 3 and its evidence section have the
commands and replies. Source: none in particular; probes written for this repository.

**Rejected:** A plain `git push` as the take: it succeeds on a ref that is held (same
commit) and moves it (descendant), so a second session would believe it had the token.
The lock-form push as the take: it works, but under simultaneous pushes the losers often
fail on a storage error rather than the lock, which a taker cannot tell from a network
failure without reading the marker; the API replies the same way each time. The API's
delete as the release: it removes any holder's marker. A dedicated branch as the marker
(the spec's fallback): not needed, since GitHub accepts the ref. GitHub's merge queue: the pages read do not say a
personal account's repository can use one, and finding out would need a settings change.

**Consequences:** The take needs a token that may write refs through the API, which `gh`
has here. The release is a push, so it needs git over https, and a cloud session may not be
able to do it. The merge-token entry must handle a take that fails for any reason other
than 422 by reading the marker before it decides. Markers left by a crashed holder stay
until someone breaks them, as the stale-token rule says. Whether a cloud session can take
and release, and whether the merge queue is offered, are unanswered. A cloud session is
not excluded on cost: FW-053 allows any agent billed to the developer's plan.

## FW-050: A sprint session starts a team member in another tool with that tool's command line, and believes the repository over the reply

**Covers:** sprint, team members, Cursor, Claude Code, permissions, print mode

**Date:** 2026-11-02 · **Status:** Superseded by FW-131

**Decision:** When a sprint session in one tool starts a team member in the other, it runs
that tool's command line in print mode, one process per team member, in the team member's
own worktree: `claude -p` or `cursor-agent -p`, with `--output-format json`, a model, and
the task as the prompt. The team member is allowed to act unattended by exact grants and
never by granting everything: for Claude Code `--permission-mode acceptEdits` with
`--allowedTools` rules for the commands the workflow runs, and `--setting-sources project`
where the user's own settings should not reach it; for Cursor `permissions.allow` rules in
the worktree's `.cursor/cli.json`. The sprint session learns that a team member is done
when the process exits, and learns what it reported from two places in this order: the
branch and handover report on the remote (the truth), then the last line of the JSON
`result` (a claim). A final line of `SHIPPED` with no pushed branch and handover report
is treated as `STOPPED`. A team member is resumed with `--resume <session_id>` from the
same JSON. Cursor's cloud agent API is not used until it has been proven with a key.

**Evidence:** Seven trial runs on 2026-11-02 (Claude Code 2.1.300 and `cursor-agent`
2026.10.22-27dcf5f, macOS 26.2, arm64) and each tool's own documentation, in the sprint
spec's section "Second spike — evidence". Both tools pushed a branch with a handover
report under exact grants; both resumed by `session_id`; both exited 0 whether or not the
work was done; with nothing granted neither waited, Claude Code denied and reported the
denials, and Cursor refused every shell command yet still ended its reply `SHIPPED`.

**Rejected:** Reading the result only from the command's output (Cursor reported `SHIPPED`
for work it had not done). Reading it only from the repository (it does not say why a team
member stopped; the reply and `permission_denials` do). Granting everything with
`--dangerously-skip-permissions` or `--force` (not needed: exact grants worked on both
tools, and the grant-everything flags let a team member run any command). Cursor's cloud
agent API (needs an API key and a paid cloud agent, which the spike's limits did not
allow, so every call is unproven). Sending work from Cursor's command line to a cloud
agent with a leading `&` (documented only for interactive use, not run). The other ways in
the sprint spec's section 9 stay as they were: the same session, a subagent of the same
tool, and a printed prompt each need no command line and remain the fallbacks.

**Consequences:** The entry `team-members-start-in-another-tool` can be planned. Cursor's
user-level skills and configuration load into its runs with no flag to prevent it, so a
team member started that way may behave differently from the project's rules alone. Claude
Code's waiting-for-an-answer case and Cursor's exit code on failure were not observed.
Cursor's cloud agent API needs a key billed per use, so FW-053 excludes it rather than
leaving it to be proven. FW-055 keeps the command line for starting a team member in the
other tool; within one tool, team members are sessions started together.

## FW-051: Plans that share a file merge in the order they were claimed

**Covers:** plan overlap, Merges after, File Structure, building, bookkeeping files

**Date:** 2026-11-01 · **Status:** Accepted.

**Decision:** Overlap is judged at claim from the plans' File Structure tables, against
every entry in `building`. On an overlap the later plan records `Merges after` in its
header and, before merging, waits until the other has shipped or been dropped, for at
most 60 minutes, then stops naming it. The bookkeeping files (the catalog, the bands
file, the board, the release notes, the decision records) never count.

**Rejected:** Judging overlap from entry descriptions (a guess, where the plan lists every
file). Comparing lines rather than files (a rebase settles unrelated edits, and lines
move). Counting the bookkeeping files (every pair would overlap and parallel work would
run one at a time). Building a branch on another unmerged branch (needing the other's
code is `blockedBy`).

**Consequences:** FW-055 replaces the 60-minute limit with a wait that ends when the
other plan ships or leaves `building`. Two plans touching one file in unrelated places wait for each other. A
session that ignores the check still cannot put a red or out-of-date change on a gated
`main`; it only rebases more. Source: the sprint design of 2026-11-01, sections 4 and 5.

## FW-052: Pull requests take turns under one merge token, and nothing depends on it

**Covers:** merge token, holds, stale token, GitHub, git refs

**Date:** 2026-11-02 · **Status:** Accepted.

**Decision:** Every pull request opens under the token, whoever opens it. The ref is
`refs/tropis/merge-token`. The holder is the branch, or git's `user.name` for a
developer's hold. Where `origin` is on GitHub the take goes through the API (FW-049);
elsewhere it is the lock form of a push. A release is by the holder only, by a push
naming the commit, falling back on GitHub to the API's delete after reading the marker.
A failed take reads the marker before deciding. A take waits 30 seconds between tries
and stops after 60 minutes naming the holder. A token held by a branch with no open pull
request and no push for 30 minutes is shown as stale and broken only on the developer's
word; a hold is never stale. `/release` holds it from its first pull request to its last.

**Rejected:** A pipeline check that refuses a pull request opened without the token (the
main branch's safety would then depend on it, and a person merging on GitHub would be
refused). Breaking a stale token automatically (a slow holder would lose it mid-merge,
with nobody told). Keeping the rule in a sprint session (a session started by hand would
not follow it). The API alone (its concurrency could not be tested without GitHub, and an
origin elsewhere would have no lock).

**Consequences:** FW-055 replaces the 60-minute limit with a wait that lasts while the
holder is working and ends when the token turns stale. A waiter whose holder died stops
once the token turns stale and says so. A cloud session's release is unproven, as FW-049
says. Source: the sprint design of 2026-11-01, section 3, and FW-049.

## FW-053: Every agent Tropis starts is paid for by a plan the developer already has

**Covers:** model tiers, picks, subscriptions, per-use billing, API keys, team members, reviewers

**Date:** 2026-11-02 · **Status:** Accepted. Amended by FW-139: no script refuses a model
that costs extra. An agent never picks one, and the developer may name one.

**Decision:** The *plan-only* limitation. An agent Tropis starts, or tells someone to
start, runs signed in to a subscription the developer already pays for, and nothing it
does adds a charge on top. It binds all of Tropis, not only the sprint: `/dispatch`, a
sprint's team members, and any later command that starts an agent. Allowed, wherever it
runs: a session in the developer's tool, a subagent, another tool's command line, and a
cloud session, each signed in to the developer's plan. Excluded: an API key billed per
call (none is passed, `--bare` is not used because it needs one, `ANTHROPIC_API_KEY` is
removed from what a started agent inherits, and Cursor's cloud agent API is not used); and
a model that costs extra on the developer's plan. When a plan's allowance runs out, the
work stops and says so rather than spending more. Keeping overflow billing switched off
(usage credits on a Claude plan, on-demand usage in Cursor) is the developer's: Tropis
cannot read an account's settings and says so rather than claiming to check. The
limitation is named so that a later setting can lift it by that name; no setting exists.

**Evidence:** The vendors' pages, read on 2026-11-02. Anthropic's article on the Agent SDK
with a Claude plan says that, signed in with a plan, the SDK and `claude -p` draw from the
subscription's limits; a change announced for 2026-06-15 that would have moved them to a
separate credit was paused. Claude Code's cloud-sessions page says they are on Pro, Max,
Ultra and Team, count toward the plan's limits, and carry no separate charge for the VM.
Anthropic's Pro and Max article says continuing past a limit takes usage credits, billed
at API rates, and that a set `ANTHROPIC_API_KEY` makes Claude Code bill the API instead
of the plan. Cursor's models-and-pricing page says the included pool is shared by the
editor, the command line and cloud agents; its cloud-agent page says cloud agents use the
plan's usage at the model's rate, need Premium or higher, and ask for a spend limit on
first use, past which use is billed on demand. No page reached says how the cloud agent
API bills. Third-party pages quoting Anthropic say Claude Fable 5.1 is included on Max up
to about half the weekly allowance and needs usage credits on Pro; the official article
was not reached. Source: none in particular; the pages above.

**Rejected:** Excluding cloud agents as such (the cost is in per-call keys and overflow
billing, not in where an agent runs; a Claude cloud session bills to the plan). Checking
the account's overflow setting (no page offers a way to read it). Building the setting now
(nobody needs it yet; the name is the seam).

**Consequences:** FW-050's Cursor cloud agent API is excluded for as long as this holds,
rather than waiting on a key. A cloud session is allowed on cost; whether it can take and
release the merge token is still FW-049's open probe. Removing `ANTHROPIC_API_KEY` from a
started agent's environment is built with the entry `team-members-start-in-another-tool`.
Whether a model is included depends on the developer's plan, so the model picks cannot be
judged without knowing which plans the developer has; the entry
`agents-run-on-the-most-efficient-model` takes that up. Source: the brainstorm of
2026-11-02 with the developer.

## FW-054: A rule carries its mechanism, and the incident behind it is one pointer away

**Covers:** rules, incident records, context size, provenance

**Date:** 2026-11-02 · **Status:** Accepted.

**Decision:** A shipped rule states each constraint and why it holds. The occasion it
was learned on (who hit it, when, in which plan, what it cost) lives in an incident
record that mirrors the rule file, `rules/incidents/<name>.md`, and the rule points at
the record's section with `` `.tropis/rules/incidents/<name>.md#<slug>` ``. The records
ship beside the rules, installed at `.tropis/rules/incidents/`, and no agent tool loads
them. A project's own rule or addition keeps its incidents in
`docs/rule-incidents/<name>.md`, the same way. The fourth question of the capture check
in the capture-learning command asks of each sentence whether it is mechanism or
provenance, and the rule-incidents guard holds pointers and records together.

The split is judged, not mechanical: the test is whether removing a sentence would
change what an agent does in a case the rule does not literally cover. A clause kept
inline because its occasion is the only statement of the failure mode is listed in
`rules/incidents/README.md`, under *Kept inline*, which also records what the split
bought in bytes and words.

**Rejected:** Moving the incidents into this decision log (a decision records a choice
and its alternatives, an incident what produced a constraint; mixing them stops the log
being scannable). Deleting the stories (unrecoverable, and they persuade a person
reading a rule for the first time). Keeping the records only in this repository, with
pointers as web addresses (not one pointer away in an installed project, and a moving
target). A convention for new rules only (leaves every shipped rule as it is, and the
accretion resumes).

**Consequences:** Every session in a rule's area pays only for the mechanism. A rule
that reads as unexplained after a story leaves it has lost its mechanism with the story,
and no guard sees that; the read-through at writing and at review is what catches it.

## FW-055: A sprint starts its whole team on the developer's word, and team members wait for events, not for the developer

**Covers:** sprint, team members, background waits, blockedBy, sprint.mjs

**Date:** 2026-11-02 · **Status:** Accepted.

**Decision:** When the developer agrees a sprint and says to start it, the sprint session
starts every team member in it in that same turn, as ordinary sessions of its tool that
the developer can open and watch. Nothing is started later, so no start depends on a turn
the developer typed. A team member whose entry is `blockedBy` another waits in its own
session, in a background wait that ends when that entry ships, and then carries on; if
that entry is parked, it stops and says so. Every wait in a team member's life ends on
something happening, not on a clock: the wait for a plan it merges after ends when that
plan ships or leaves `building`, and the wait for the merge token lasts while the holder
is working and ends, with the team member stopping and naming the holder, only when the
token turns stale. Time only marks a holder or a waiter as stale in the status.

What the developer approves is the agreed sprint: its entries, order and bundles, each
carried through the whole workflow to its own merge. A team member stops only for a
judgement only the developer can make, a check by hand, or work outside the sprint, and
then ends `PARKED: <why>` or `STOPPED: <why>` in its own session. What a team member may
run is left to the tool's own permission settings; the sprint adds no limit of its own,
and a permission the tool asks for is answered in that team member's session. The sprint
session lists stopped team members first in its status, tells the developer through the
tool's notification where there is one, and the developer answers in the team member's
own session. Starting a team member in the other tool stays FW-050's command line.

**Evidence:** Running a sprint by hand in the Claude desktop app on 2026-11-01 and
2026-11-02. A session there may start another session only on a turn the developer
typed: a turn begun by another session's message, a background notification or a Remote
Control message is refused the start and can only leave a card for the developer to
click, and a session that was itself started by a session cannot start sessions. Each time
a dependency shipped and the sprint session was woken to start the next entry, the entry
waited for the developer. Messages between sessions, and a session woken by its own
background command, went through with nobody present. Separately, the waits shipped with
FW-051 and FW-052 stop after 60 minutes, and a stopped team member also needs the
developer to start it again. Source: none in particular; the brainstorm of 2026-11-02
with the developer.

**Rejected:** Starting each team member when its turn comes (refused on every turn the
developer did not type, which is what made the developer type "continue" between
entries). Starting team members through the tool's command line in the background, in the
same tool (works unattended, but they do not appear in the tool's interface, so the
developer loses sight of them). Subagents of the sprint session (unattended too, but the
developer cannot open one). A list of exact command grants recorded by the sprint (what
an agent may run belongs to the tool's settings; the sprint's job is to stop asking, not
to add limits). Waits with a time limit (each one that runs out is another stop the
developer must restart).

**Consequences:** The whole team exists from the start, mostly waiting, so the tool's
list of sessions holds every entry of the sprint at once. An entry the developer slides
in later is started on that turn, which the developer typed. Whether a session keeps
waking from its own background wait over hours is not yet observed; the entry
`sprint-plans-and-runs-a-team` checks it in Claude Code, and how Cursor's sessions do it
belongs to `team-members-start-in-another-tool`. Changing the shipped waits of FW-051 and
FW-052 is the entry `waits-end-when-something-happens`. A holder stuck on a permission
prompt for longer than the stale time turns stale, and its waiters stop; that needs the
developer anyway.

## FW-056: A sprint session plans and reports, and the workflow carries every team member's rule

**Covers:** sprint, story points, ranking, sprint.json, next, bundles

**Date:** 2026-11-02 · **Status:** Accepted.

**Decision:** `/sprint` proposes about 20 story points from the top of the ranking —
ideas and shaped entries banded A or B, in the order `/next` suggests them — and keeps
the agreed sprint in `.git/tropis/sprint.json`, local and shared by every worktree. On
the developer's word it starts every team member at once, as FW-055 says: a session of
its own tool per entry or bundle, or, where the tool cannot start sessions, itself, one
entry at a time. Every team member is given the same brief, pointing at the workflow's
*Delivering an entry*, whose steps — the wait for a blocker first, which ends only when
the blocker ships or is dropped, parked or stopped — the reasons to stop, and the last
lines apply to any session delivering an entry. A team member records its own `PARKED`
or `STOPPED` in the sprint file, which every worktree of the checkout shares. The
sprint's status is read from the backlog on `origin`'s main branch, the open pull
requests and the merge token, lists stopped and parked team members first, and reads
from the sprint file only what nothing on GitHub shows: planning, parked, stopped.

**Rejected:** Keeping the team member's rules in the sprint command (a session started
by hand would not follow them). Committing the sprint file (a sprint is the
developer's working state, not the project's). Reading a team member's `SHIPPED` as
shipped (FW-050: a reply is a claim; the main branch is the truth). The sprint session
recording every team member's last line (it is not always woken when one ends; the
team member writing its own mark needs nobody). A tie-break by rank at merge (the
spec's non-goal). Starting team members in another tool
(`team-members-start-in-another-tool`).

**Consequences:** A sprint session whose conversation is reset picks the sprint up from
the file. A session the developer started by hand shows in the status only as an open
pull request no sprint entry accounts for. A team member's mark reaches only sessions on
the same machine, which is where FW-055's team runs. A Claude desktop app session waiting
three hours on its own `sprint.mjs wait`, with nothing else pending, was woken by that
command ending 17 seconds after the blocker shipped (Claude Code 2.1.300, macOS 26.2,
arm64, 2026-11-02); this was seen once, in that one tool. Source: the sprint design of
2026-11-01, sections 1, 2, 5 to 9 and 11, and FW-055.

## FW-057: Inside a tier, picks go least usage first, and dispatch names one the developer's subscriptions include

**Covers:** model tiers, refresh-model-tiers, cost per task, subscriptions, dispatch

**Date:** 2026-11-02 · **Status:** Superseded by FW-132

**Decision:** `/refresh-model-tiers` still places each model in a tier on fitness alone,
and now lists a tier's models least usage per task first, measured as cost per task on
one shared board at one effort setting, and records which subscriptions of each
supported tool include each pick. Which subscriptions the developer holds is read from
what the tools report, asked of the developer when that cannot be matched, and kept in
`<git common dir>/tropis/subscriptions.txt`, never committed. `/dispatch` prints the
first pick for the plan's tier, then for each tier above, that a recorded subscription
includes, and names none when none is.

**Evidence:** Read on 2026-11-02. Anthropic's article on Fable models says they are
included on some Claude subscriptions, up to half the weekly limits, and run on usage
credits on others; no vendor page gives how fast each other model draws a subscription.
Cursor's models page says third-party models are billed at the model's API list price,
outside the included pool. Artificial Analysis shows Claude Sonnet 5.5 and Claude Opus
5.5 at about $10 per task each at max effort, though Sonnet's token price is half
Opus's: a per-token price would have ranked them wrongly, and cost per task on one board
did not. A tool's report can name a plan its vendor lists only as legacy, and does not
say whether a team seat is premium. Source: none in particular; the pages above.

**Rejected:** Ranking by list price per token (it hides a model that spends more
tokens, as FW-027 found). Letting usage move a model between tiers (it would put a
cheaper, less capable model on work it cannot hold). Recording the developer's
subscriptions in the picks file (it is committed, and in a public project anyone reads
it). Trusting the tools' reports without asking (they cannot always be matched to the
vendors' names).

**Consequences:** FW-027's *cost is left out* now covers placement only. A picks file
from before this has no inclusion table; `/dispatch` still prints its picks and says to
refresh. A sprint's team members and the reviewers Tropis starts get a tier through the
entry `team-members-and-reviewers-run-on-a-tier`.

## FW-058: A wait for the token stops on a stale holder, judged by the branch alone off GitHub

**Covers:** merge token, merge-token.mjs, plan-overlap.mjs, timeout, background waits

**Date:** 2026-11-02 · **Status:** Accepted.

**Decision:** `merge-token.mjs take` and `plan-overlap.mjs --wait` have no time limit
unless `--timeout` gives one. The token wait asks, each round, whether the holder is
stale, as `/next` does, and stops naming the holder and the command that breaks the
token when it is; the merges-after wait goes ahead when no entry it waits on is
`building` on origin's main branch. Where `origin` is not on GitHub, pull requests
cannot be asked, so a token held by a branch for 30 minutes is stale when that branch is
absent on `origin` or has had no push for 30 minutes; the status line says so too.

**Rejected:** Keeping a limit where `origin` is not on GitHub (two behaviours to explain
for one wait). Never judging staleness there (a waiter whose holder died would wait
forever, which FW-052's limit existed to prevent). Going ahead on `shipped` or `dropped`
only (an entry parked back to `shaped` would hold its followers forever).

**Consequences:** A session runs both waits as background commands that wake it; a
tool that cannot keep a command running for hours ends the wait early, and running the
same command again resumes it. Implements FW-055 for the waits shipped with FW-051 and
FW-052. Source: the entry `waits-end-when-something-happens`.

## FW-059: A team member in the other tool is a detached run that waits, works and is judged by the repository

**Covers:** sprint, sprint.mjs, Cursor, Claude Code, print mode, API keys

**Date:** 2026-11-02 · **Status:** Superseded by FW-131

**Decision:** `sprint.mjs launch <id>` starts a team member in Claude Code's or Cursor's
command line as a detached process and returns at once. The process waits for what the
entry is blocked by, then runs the tool in print mode with `stream-json` output, in a
worktree of its own beside the checkout, on exact grants (one list of commands the
workflow runs, never a shell) and with no API key in its environment. When the agent
exits, the process judges its last line against `origin/main` and writes the result
where `sprint.mjs status` and `sprint.mjs watch` read it. A `SHIPPED` the main branch
does not show is recorded as `STOPPED`.

**Evidence:** FW-050's runs, and this entry's live runs on 2026-11-02 recorded in
its plan's review record: one run per tool that did its task and one that claimed
`SHIPPED` without doing it, each judged as the decision says.

**Rejected:** Blocking until the agent exits (a sprint session whose tool cannot run a
background command could then start only one team member per turn, against FW-055).
`json` output, as FW-050 ran it (nothing to follow while the run works). The project's
own permission settings alone, as FW-055 has for sessions (a command-line run cannot
ask anyone, and a project with no allow rules would be refused every command; the
grants file is written only where the project has none). A shell among the grants (it
grants everything).

**Consequences:** A team member started this way does not appear in the developer's
tool until its run ends; the developer follows its log and opens it with `--resume`.
`--model` is passed through as given; which model is
`team-members-and-reviewers-run-on-a-tier`. Ending or dropping a sprint does not stop
a run.

## FW-060: Team members and fresh reviewers run on the Large tier's included pick

**Covers:** model tiers, picks, fresh-agent check, subscriptions, sprint, dispatch

**Date:** 2026-11-02 · **Status:** Superseded by FW-132

**Decision:** An agent Tropis starts that runs no plan is given a model as an executor
is, from a tier. A sprint's team member, the probe of a fresh-agent check and a fresh
reviewer of work its author built each run on the Large tier, and on the first Large
pick that a subscription the developer holds includes — the pick `/dispatch` names for
a Large plan. `sprint.mjs start` and `add` print it for a sprint whose team members
start as sessions; `node .tropis/scripts/dispatch.mjs --tier <tier>` prints it for any
tier, and the workflow and the planning rule tell whoever starts a probe or a reviewer
to run `--tier Large`. Where no pick is named, the agent starts on the tool's default
model, and the line says why.

**Evidence:** `framework/model-tiers.md` defines Large as open-ended judgement with no
mechanical check, and each of these agents does exactly that: a team member shapes,
plans and reviews; a probe or a reviewer judges work with only the repository. FW-057
lists a tier's picks least usage per task first, so the first included Large pick is
the least usage that keeps the tier's quality. Source: none in particular; the sprint
design §2 and §9 and FW-057.

**Rejected:** A tier per agent kind, such as Medium for a probe (a probe that fails for
want of capability reads as a defect in the rule it was testing). A setting naming
each agent kind's tier (nothing needs a different tier yet; the tier is written once
in each script and document, and that is the seam). Leaving the model to whatever the
session started with (that is what this replaces: the developer's default model,
whatever it costs).

**Consequences:** A team member started in another tool's command line (FW-059) runs
on this pick in its own tool (FW-062). An executor's own review
subagents are its business and are not covered. The repository's
own `/rule-trial` is not shipped and is left as it is.

## FW-061: The backlog's words change; its files and fields keep their names

**Covers:** backlog, feature-catalog.yaml, epics, effort points, terminology, guards

**Date:** 2026-11-02 · **Status:** Accepted.

**Decision:** Everything people and agents read says the backlog, backlog item, epic
and effort points, where it said the catalog, entry, arc and effort. The file
`feature-catalog.yaml`, the `effort` and `effortWhy` fields, the item types (feature,
improvement, bug, spike, chore), the statuses and code identifiers keep their names,
so a project takes the release with no update step. The guard `backlog-words` refuses
the old words in the framework's prose.

**Rejected:** "User story" for a backlog item (an item keeps its type: a bug or a spike
is not a story). "Story points" (the effort score is not a story point estimate; the
developer's call). Renaming fields or the file to `backlog.yaml` (an update step in
every project for words nobody reads while planning).

**Consequences:** Decisions before this one, incident records, specs and plans keep the
words of their day. A project's own text is its own. Narrows §10 of the sprint design.
Source: the backlog item `backlog-speaks-in-epics-stories-and-points`.

## FW-062: A launched team member runs on the Large pick its own tool's subscription includes

**Covers:** sprint, sprint.mjs, model tiers, picks, subscriptions, command-line name

**Date:** 2026-11-02 · **Status:** Superseded by FW-131 and FW-132

**Decision:** `sprint.mjs launch` without `--model` starts the team member on the first
Large pick that the developer's recorded subscription in that tool includes, passed by
the name that tool's command line takes, which the picks file's inclusion table gives
in a fourth column, `Command-line name`. Where no pick can be named it says why and
starts the tool on its default model. `--model` still overrides.

**Rejected:** The pick `/dispatch` names whatever its tool (it may be in the other
tool). Deriving the command-line name from the display name (Cursor's ids follow no
one rule). Asking the tool at launch (Claude Code has no list command).

**Consequences:** A picks file written before this has no fourth column; `/dispatch`
reads it as before, and `launch` says the names are missing until
`/refresh-model-tiers` runs. Completes FW-060 for FW-059's team members. Source: the
backlog item `launched-team-members-run-on-the-large-pick`.

## FW-063: The merge token is a branch, and a cloud session merges through its own GitHub tools

**Covers:** merge token, cloud session, gh, force-with-lease, auto-merge

**Date:** 2026-11-03 · **Status:** Accepted; built by the backlog item
`cloud-team-member-merges-its-work`.

**Decision:** The merge token moves from `refs/tropis/merge-token` to a branch, the same
one for every session wherever it runs, so a session on the developer's machine and one
in the cloud take turns under one token. Taking it is a push with an empty lease, as now.
Releasing it replaces its commit with one whose message says `holder: none`, so a free
token is that branch with that commit, never a missing ref. A session where `gh` cannot
write, such as a Claude Code cloud session, opens, updates and sets its pull request to
merge with its own GitHub tools, and waits for it by subscribing to the pull request's
activity. A squash merge takes its message from the pull request's title and
description, which this repository's settings now say (`squash_merge_commit_title`
`PR_TITLE`, `squash_merge_commit_message` `PR_BODY`, set 2026-11-03), so a session whose
tool cannot pass a subject and body sets them as the pull request's title and
description. Tropis's setup sets the same for every project.

**Evidence:** A probe on 2026-11-03, Claude Code 2.1.317 in a Claude Code cloud session,
Linux x86_64, on this repository. Every push to a ref outside `refs/heads/` was refused
with HTTP 403, and so was every write through `gh`. A branch used as the token was taken
with an empty lease, refused a second take, and was released by replacing its commit;
deleting it was refused. The session's GitHub tools opened a pull request, set
auto-merge as a squash and turned it off, updated its branch and closed it, and a
subscription woke the session on each check result. The tool that sets auto-merge takes
no subject or body. No setting the session could see allows `gh` writes. The findings
are in the cloud-sprint design of 2026-11-03, under The answer.
Source: none in particular.

**Rejected:** A token on `refs/tropis/` for local sessions and a branch for cloud ones
(two tokens would not exclude each other). Cloud team members merging without the token
(they would race and re-run checks, which FW-052 exists to stop). Each cloud team member
squashing its branch to one commit before its pull request (a step on every merge, where
one repository setting does it).

**Consequences:** Supersedes FW-049's choice of a ref outside heads and tags. The token
branch shows in the branch list; the main branch's ruleset does not cover it, and
automatic deletion of merged branches never touches it because it is never a pull
request's head. A cloud session cannot delete a branch, so it never deletes the token.
Projects already set up take the new token location, and the squash setting, through
their update.

## FW-064: A fresh clone is told the subscriptions by a variable, and a cloud session works on the plan's branch

**Covers:** subscriptions, cloud session, TROPIS_SUBSCRIPTIONS, dispatch, assigned branch, worktree

**Date:** 2026-11-03 · **Status:** Accepted; built by the backlog items
`cloud-session-knows-the-subscriptions` and `cloud-session-works-on-a-plan-branch`. The
subscriptions half is superseded by FW-139: there is no record and no variable. The
branch half stands.

**Decision:** Where a machine has no local subscriptions record, as in any fresh clone
and so in a Claude Code cloud session, `TROPIS_SUBSCRIPTIONS` holds the same
`<tool>: <subscription>` lines separated by `;`. One reader, `readSubscriptions`, serves
`/dispatch` and the sprint: the local record wins where both exist. The variable is set
in the cloud environment's settings, never in a committed file. A cloud session starts on
a branch the cloud assigned it and leaves that branch alone: it creates each plan's
branch in a worktree from `origin/main` and pushes that, as every session does.

**Evidence:** A cloud session on 2026-11-03, Claude Code 2.1.317, Linux x86_64, printed
that the subscriptions were not recorded on its machine. Pushing branches with other
names than the assigned one worked.
Source: none in particular.

**Rejected:** A committed record (personal, and this project is public). Asking the
developer in every cloud session (a sprint session starts team members unattended).
Working on the assigned branch (it is not the plan's branch, and a squash merge of it
would carry other work).

**Consequences:** A developer who wants the included model named in the cloud sets one
variable once. Nothing changes for a local session. The no-record message names the
variable.

## FW-065: The sprint's record is a branch on origin, changed by a push with a lease

**Covers:** sprint, sprint.json, concurrent sessions, retries, team members

**Date:** 2026-11-03 · **Status:** Accepted; built by the backlog item
`sprint-record-outlives-its-session`.

**Decision:** The agreed sprint is kept on `origin`, as the file `sprint.json` in the last
commit of the branch `tropis/sprint`, in place of a local file. Every command that changes
the sprint reads the branch, applies its change to the record read, and pushes a new
commit with a lease on the commit it read; a push refused because another session moved
the branch first reads again and applies the same change again, up to five times, then
stops with one line. So a sprint session resumed in a new cloud container or on another
machine finds the sprint under way, and a team member's mark or note from its own
checkout reaches it. The branch is never deleted: an ended sprint is a commit whose tree
is empty, because a cloud session cannot delete a branch (FW-063). Where there is no
remote named origin the record stays in the local file, and a record an earlier release
kept in that file is carried to the branch by the next change, then the file is removed.
The team folder and the subscriptions record stay on the machine.

**Evidence:** A cloud session reported on 2026-11-03 (Claude Code 2.1.317, Linux x86_64)
that its container is reclaimed after inactivity, taking the local file with it, and that
it can push branches with a lease but not refs outside branches or deletions (FW-063).
In the cloud-sprint design of 2026-11-03, under What a cloud session hit.
Source: the merge token's mechanism (FW-063), in this repository; nothing else.

**Rejected:** Keeping the file local and committing a copy to the main branch on each
change (every change would need a pull request). A ref outside branches (a cloud session
cannot push one).

**Consequences:** The branch shows in the branch list and nothing deletes it. Each change
costs one fetch and one push, and a sprint command without a reachable origin refuses to
change the record, and reads the last fetched copy.

## FW-066: A wait that may outlast the container is checked once, from a wake the session schedules

**Covers:** background waits, cloud session, send_later, merge token, plan overlap, blockedBy

**Date:** 2026-11-03 · **Status:** Accepted; built by the backlog item
`cloud-waits-wake-on-a-schedule`.

**Decision:** The three waits a delivery runs — for what a backlog item is blocked by,
for the plans a plan merges after, and for the merge token — each take `--once`: one
check, then exit. Where the wait would go on, it exits 5 with a line starting `Still
waiting:` that names the blockers or the holder; every other exit keeps its meaning, and
`--once` with `--timeout` is refused. The workflow tells a session whose processes may
not outlast its idle time, such as a Claude Code cloud session, to run each wait with
`--once`, and on exit 5 to schedule a wake 30 minutes later with its own scheduling tool
that survives a restart (`send_later` there), naming the command to run again, and end
the turn. This follows FW-055: a wait still ends when its event happens, and the wake
only decides when to look.

**Evidence:** A cloud session measured on 2026-11-03 (Claude Code 2.1.317, Linux x86_64):
an idle container was replaced after about two hours, ending every process while files
survived; the shell tool stops a background command after two hours; a wake set with
`send_later` for 20 minutes arrived 35 seconds after its minute, as the session's own
turn. In the cloud-sprint design of 2026-11-03, under The answer. Source: the existing
waits in this repository; nothing else.

**Rejected:** One long background command (capped at two hours, and ended by a container
replacement). A scheduler inside the container such as cron (it lives in the container and
goes with it). A shorter interval (more turns for an event that takes hours).

**Consequences:** A long wait in the cloud costs about two turns an hour, and a wake
may arrive up to a minute late. A session that cannot schedule a wake keeps to the
background command and its limits.

## FW-067: Large admits only models level with the best selectable pick

**Covers:** model tiers, refresh-model-tiers, benchmarks, effort, uncertainty

**Date:** 2026-11-03 · **Status:** Superseded by FW-132

**Decision:** `/refresh-model-tiers` places a model in Large only when, on every board
scored from 0 to 100 that scores it, it is within 1 point of the highest score any
selectable model has there. Each model is read at its best score on the board, with the
effort setting recorded, and a figure taken below the model's highest supported effort is
marked. A board on another scale keeps a model out only where it states an uncertainty
and the two ranges do not overlap. A model no 0-to-100 board scores stays out of Large;
where the boards disagree on the best, Large holds each model highest on some board,
marked contested. Every other tier is placed as FW-027 says, and usage still orders
models inside a tier (FW-057).

**Evidence:** The spike `large-tier-admits-on-judgment-evidence` (its finding of
2026-11-03) found nothing that tells a Large model from a Medium–large one on the work
Large is defined by. Every board the picks use grades its tasks mechanically; the boards
nearer to judgment were unreachable from the session or second-hand; and a pilot review
with four seeded judgment defects, run eight times, was found in full by Claude Haiku
5.5, Sonnet 5.5 and Opus 5.5 alike. The rule then in use admitted a model level with one
already in Large: Gemini 4 Argon joined on 2026-11-02 for being level with Claude Fable
5.1, which is below Opus 5.5 and Sonnet 5.5 on every board. The developer chose the
1-point margin on 2026-11-03. Source: none in particular; the finding above.

**Rejected:** Keeping usage order across a tier whose members are not all fit for it
(FW-057 puts the cheapest first, so the least fit would run every Large plan). Admitting
on GDPval-AA (unconfirmed from its own page, and second-hand it puts a Medium–large model
between Opus and Sonnet). A project-owned judgment battery (the cheap version did not
separate even Large from Small–medium, and one that might costs dozens of runs per model
at every roster change). A fixed list of flagship models (a vendor's positioning, not
evidence). A margin judged per pass (the bar would move with whoever ran the pass).

**Consequences:** Applied to the 2026-11-02 figures, Large is Claude Opus 5.5 alone, and
Sonnet 5.5, Gemini 4 Argon and Fable 5.1 move to Medium–large. Every Large plan, sprint
team member and fresh reviewer then draws on Opus 5.5, about three times Sonnet 5.5's
usage per task on CursorBench 4.0 at High; a developer short of allowance lowers a plan's
tier by reshaping it so a check exists, not by a cheaper model standing in. Every
subscription that includes a Large pick today includes Opus 5.5.

## FW-068: Cursor receives what AGENTS.md imports as an always-applied rule

**Covers:** Cursor, entry file, workflow, generated rules, self-check

**Date:** 2026-11-04 · **Status:** Superseded by FW-131; built by the backlog item
`framework-reaches-every-tool`.

**Decision:** The rule generator reads the import lines of the root `AGENTS.md` and
writes each imported file as `.cursor/rules/imported-<basename>.mdc` with
`alwaysApply: true`. Its `--check` fails when one is missing, stale, edited by hand or
extra, and when an import names a file that does not exist; the self-check plants a
missing one. The entry file's fallback paragraph stays, reworded to read the workflow only
when it is not already in context.

**Evidence:** The framework-doc-delivery finding (2026-11-04) shows Claude Code loads the
workflow before any tool call through the import, and that Cursor does not expand the
import, so it has the workflow only if its agent obeys the fallback sentence, which
nobody has measured. The rule-delivery measurement (Cursor 3.24.12, 2026-10-15) shows an
always-applied rule reaches a Cursor agent. Source: none in particular.

**Rejected:** Keeping only the fallback sentence (unmeasured, and a delivery that depends
on the agent choosing to follow an instruction is what the first requirement of
rule-delivery rules out). Measuring in Cursor first (needs the developer's machine, and
the projection makes the answer moot). Projecting the workflow by name (a project that
imports a second document would not get it).

**Consequences:** A project gets the file at its next update, and it follows each
release's workflow. Cursor spends on the workflow the context Claude Code already spends
on it. The fallback paragraph stays for projects not yet updated. A project rule named
`imported-<x>` is refused.

## FW-069: The picks are judged at the effort each tool starts a model at

**Covers:** model tiers, refresh-model-tiers, effort, Cursor, Claude Code, benchmarks

**Date:** 2026-11-04 · **Status:** Superseded by FW-132

**Decision:** `/refresh-model-tiers` judges each pick at the lowest effort a supported
tool starts it at: Claude Code's documented default for the model; Cursor's documented
default, or the effort a Cursor plan fixes; and, where Cursor states no default, the
effort the pick's Cursor command-line name selects. The picks file records those efforts
and the pages they came from. Each board is read at its row for that effort. Where a
board has none, its nearest row is read and the placement marked inferred: a figure that
may overstate a model never lifts it into a higher tier or sets Large's highest score,
one that may understate it never keeps it out, and a board that scores a model only
above its judged effort does not confirm it for Large. Usage per task is still read at
one effort for every model (FW-057).

**Evidence:** Claude Code's model-configuration page, read 2026-11-04: Opus 5.5, Sonnet
5.5 and Haiku 5.5 default to medium, and every other model that supports effort to high.
Neither `/dispatch` nor `sprint.mjs launch` sets an effort. The picks of 2026-11-03 read
each model at its best row, mostly max: Sonnet 5.5 sat in Medium–large on CursorBench
4.0's 55.5% at Max, and scores 39.2% at Medium, level with Gemini 3.8 Flash and below
Grok 4.7; Artificial Analysis's Intelligence Index v5.0.1 shows the same fall, 54 at max
against 31 at medium. Source: none in particular; the pages above.

**Rejected:** Starting each model at the effort the boards scored it at (the developer
chose the tools' defaults on 2026-11-04: a default is the vendor's own trade-off, and a
higher setting draws on the subscription faster). Judging a pick once per tool, so one
model sits in two tiers (the tier table has one row per model, and `/dispatch` reads it
by name). Reading every model at its best and marking it (that is the reading this
replaces).

**Consequences:** On the figures read 2026-11-04, Opus 5.5 at medium stays alone in
Large. Gemini 4 Argon, highest on CursorBench 4.0 at its medium default, stays out:
Artificial Analysis scores it only at high. Sonnet 5.5 moves from Medium–large to
Small–medium, Muse Wonder from Medium–large to Medium, GPT-5.6 Sol from Medium to
Small–medium and GPT-5.6 Terra from Small–medium to Small. Claude Code then has no pick of
its own in Medium or Medium–large but Fable 5.1, so a plan of either tier runs on Fable
5.1 where Max, Ultra or Team Premium includes it, the most expensive pick per task, and
on Opus 5.5 on Pro and Team Standard.

## FW-070: A plan runs on the included pick that costs least per task in its tier or any tier above

**Covers:** model tiers, picks, dispatch, sprint.mjs, subscriptions, cost per task

**Date:** 2026-11-04 · **Status:** Superseded by FW-132

**Decision:** `/dispatch`, `dispatch.mjs --tier`, and `sprint.mjs start`, `add` and
`launch` name, of the picks for the tier and every tier above it that a subscription the
developer holds includes, the one whose usage per task is least. Usage is the first
dollar figure in the pick's `Usage per task` cell. A pick with no figure ranks after
every pick with one; on a tie, the pick met first going up wins, so the plan's own tier
keeps it. Where no included pick has a figure, the first included pick going up is named,
as before, and the line says why.

**Evidence:** Stated by the developer on 2026-11-04. Once the picks are judged at the
effort each tool starts a model at (FW-069), Claude Code has no included pick in Medium
or Medium–large but Claude Fable 5.1, so on Max, Ultra and Team Premium a plan of those
tiers ran on Fable 5.1, $9.08 per task on CursorBench 4.0 at High, while Opus 5.5, a
Large pick included on the same subscriptions, costs $3.97. FW-057 places on fitness
alone, so every pick in a tier above is judged able to do a lower tier's work. Source:
none in particular.

**Rejected:** The plan's own tier first, going up only when it has no included pick
(FW-053's and FW-057's rule: it put Medium work on the most expensive pick per task).
Going past the first included pick only to a cheaper one and stopping at the first tier
that has one (the developer's first statement of the item, replaced the same day: it
still misses a cheaper pick two tiers up). Ranking an unmeasured pick by its place in the
table (a pick with no figure cannot be shown to cost less). Letting usage move a model
between tiers (FW-057 still rejects it: this changes which tier's pick runs, never where
a pick sits).

**Consequences:** Amends the "first included pick" of FW-053, FW-057 and FW-060. Inside
a tier the picks are still listed least usage first, so a Large plan, a team member and a
fresh reviewer get the pick they got before unless the table's order and its figures
disagree. A plan of a lower tier may run on a more capable model than it needs when that
model costs less per task.

## FW-071: A command's fill-ins are named blocks carried by name

**Covers:** commands, project-owned blocks, fingerprints, update, drift check

**Date:** 2026-11-05 · **Status:** Accepted; built by the backlog item
`commands-have-named-fill-ins`.

**Decision:** A command holds what is the project's to make in fill-ins: project-owned
blocks whose begin marker names the fill-in, any names it had before, and its purpose,
on one line — `begin <name> (was <old>, …) — <purpose>`. The end marker is unchanged, so
the fingerprint, the drift check and every guard that finds blocks read a fill-in as a
block, and the purpose, outside the block, is part of the fingerprint. Taking a release
carries each fill-in by its name, or by the first former name the project has, whatever
the order. A fill-in carried under its own name with the same purpose is not reported.
The take lists one that is renamed, whose purpose changed, that is new (it holds the
shipped text), or that the release dropped, printing the text of a dropped one. A
project's single unnamed block from an earlier release is moved into the named fill-ins
once: whole when there is one fill-in, otherwise each `- <Label>:` item into the
fill-in named after its label, with the shipped help comments dropped and what finds no
fill-in printed. The six commands that held a block hold named fill-ins; `/release`'s
one block became ten value fill-ins and four behaviour fill-ins. Blocks in shipped
scripts stay unnamed and are carried by position, as before.

**Evidence:** The finding at docs/superpowers/specs/2026-11-04-command-slots-finding.md
counted the changes projects made to shipped commands: 23 of the 40 are the project's to
make and fit a fill-in. Today's take carried one unnamed block by position, so a label
the release renamed was carried silently under the old name, and any change in the
number of blocks wrote a `.new` file. Built by the plan
docs/superpowers/plans/2026-11-05-commands-have-named-fill-ins.md. Source: none in
particular; the finding's prototype was read for the idea.

**Rejected:** The prototype's separate slot marker (a second syntax every tool that reads
blocks would have to learn, for no gain). Taking a new shipped default into a fill-in the
project never changed (the take keeps no copy of earlier shipped texts to compare with,
so a project's body is always carried). The two transitional fill-ins of `/feature` and
`/idea`, which served only generated documents FW-043 retires.

**Consequences:** The take's report gains a *Fill-ins* list, and the version check
prints the same lines; `/update` reads it with the developer. A command edited outside
its fill-ins is still forked, and its new text lands in a `.new` file with the fill-ins
carried. A fill-in's name and purpose are an interface: a purpose changes only when its
meaning does, and a rename keeps the old name in `was`.

## FW-072: A session where `gh pr` is refused merges through `gh api` and one auto-merge script

**Covers:** cloud session, auto-merge, auto-merge.mjs, GraphQL, REST API, GitHub

**Date:** 2026-11-05 · **Status:** Accepted; built by the backlog item
`release-and-next-run-in-a-cloud-session`.

**Decision:** A session where `gh` is refused GitHub's GraphQL interface, such as a
Claude Code cloud session, merges through `gh` as any session does, not through its own
GitHub tools. Commands list, open and read pull requests through `gh api` and the REST
pulls route, on the developer's computer as in the cloud. Setting auto-merge, which
GitHub's REST interface cannot do, goes through `.tropis/scripts/auto-merge.mjs`: it runs
`gh pr merge --auto --squash` with the subject and body, and only on the GraphQL refusal
calls the cloud session's own route, `PUT …/pulls/<n>/ccr/auto_merge`, with the same
subject and body. The session's own GitHub tools are left for waking on a pull
request's activity. `/next` and `/release` are the first commands to follow it.

**Evidence:** The spike `cloud-session-gh-routes`, 2026-11-05, Claude Code 2.1.318 and
`gh` 2.89.0 in a cloud session, Linux x86_64: `POST pulls`, `PATCH pulls/<n>` and
`PUT pulls/<n>/update-branch` reached GitHub, `ccr/auto_merge` set and cleared auto-merge
with its subject and body, and every `gh pr` command answered the GraphQL 403. Its
finding is the spec dated 2026-11-05 on those routes. The claim pull request of this
backlog item, #258, was opened by `POST pulls` and set to merge by `ccr/auto_merge` in a
cloud session, and merged. FW-063's route had inferred those writes refused without
trying them. Source: none in particular.

**Rejected:** Describing the session's own GitHub tools in each command (FW-063's route:
every command would carry a second procedure, and the tool that sets auto-merge takes no
subject or body). Calling the cloud route first (it exists only in the cloud). Falling
back on any refusal of `gh pr merge` (a real refusal on the developer's computer, such as
auto-merge being off for the repository, would be hidden behind a route that is not
there).

**Consequences:** Amends FW-063's "a cloud session merges through its own GitHub tools";
the merge token stays as FW-063 decided. The workflow's paragraph *Where `gh` cannot
write* becomes *Where `gh pr` is refused*. Deleting a branch is still refused there,
and still not needed. The route answered "enabled" for a pull request already merged, so
`main-status.mjs --pull-request` remains what says whether auto-merge is on.

## FW-073: The test tools lock glob and minimatch at their patched majors, and need Node.js 20 or 22 and later

**Covers:** dependencies, package-lock.json, Node.js, Dependabot, Jest, overrides

**Date:** 2026-11-05 · **Status:** Accepted; built by the backlog item
`test-tools-take-patched-glob`.

**Decision:** `templates/package.json` overrides glob to `^14.0.3` and minimatch to
`^11.0.4` under Jest, and the lockfile every project installs is regenerated from it.
minimatch 11.0.4 runs on Node.js 20 and on 22 and later, so the prerequisite check asks
for those and Tropis's checks no longer run on Node.js 18.

**Evidence:** The spike `dependabot-alerts-are-assessed`, 2026-11-05: Jest 30.5.2 asks
for glob ^13 and minimatch ^10, each with a moderate advisory fixed only in the next
major, and every project set up from the release inherited both alerts. With the
overrides, `npm audit` reports neither, and the self-check passes. Source: none in
particular.

**Rejected:** Pinning minimatch at 11.0.3, the last release that allows Node.js 18: it
holds the fix, but locks the projects to a release minimatch has already moved past, and
Node.js 18 reached end of life in April 2025; the developer accepted dropping it.
Waiting for Jest to ask for the patched majors itself: every project carries the alerts
until it does. Dismissing the alerts as unreachable: true today, but the dismissal would
have to be repeated on every project's own repository.

**Consequences:** Two more overrides, each with an entry in
`guards/dependency-overrides.test.js` that fails once Jest's own dependency catches up,
which is when to remove it. A project on Node.js 18 sees the setup check refuse it and
must upgrade Node.js before running its checks; the release notes say so. An advisory
published later is fixed the same way, by raising a floor or refreshing the lockfile within
range, as on 2026-12-17 (glob 14.0.6, minimatch 11.0.8, cross-spawn and semver refreshed).
No check runs `npm audit`: it would turn unrelated changes red the day an advisory is
published. Dependabot on this repository's `templates/package-lock.json` raises most of
them, not all (on 2026-12-17 it had raised seven of the nine `npm audit` reported), so
a refresh runs `npm audit` by hand.

On 2027-01-02 new advisories took glob past the major FW-073 chose: the override is now
`^15.0.14` and minimatch's floor `^11.0.25`. No glob 14 release holds those fixes, and glob 15
asks for the same Node.js. Since Jest asks for glob 13, a case in the overrides' guard calls the
installed glob as Jest does.

## FW-074: A pull request's end-to-end stage tests the commit deployed to its environment

**Covers:** end-to-end, branch environment, pipeline, deploy, concurrency

**Date:** 2026-11-07 · **Status:** Accepted; built by the backlog item
end-to-end-tests-the-deployed-pull-request. Amends FW-028: only a pull request's own
environment may receive a deploy before every stage has passed.

**Decision:** On a pull request whose branch slot is filled and whose plan runs the
end-to-end stage, that stage runs in its own job, `end-to-end-deployed`, after sanity,
unit and integration passed or were empty and after the branch's environment exists.
Holding the environment's concurrency group, it deploys the head commit with the
slot's deploy and then runs `pipeline/end-to-end.sh` with `TROPIS_ENVIRONMENT` and
`TROPIS_BRANCH`; on failure it uploads `end-to-end-evidence/` for 7 days. `plan
--event` prints `end-to-end-on=environment` or `runner`, so which job runs is decided
in the script, not the workflow. The gate takes that job's result as the stage's, still
holds on its failure, and does not deploy the same commit again. On a push to the main
branch, and where the slot is empty or the script absent, the stages run as before.

**Evidence:** A project whose browser tests need a deployed app could not make them a
required check on a pull request: the end-to-end stage ran beside the others, before
the pull request's deploy, so it tested an older deploy or no environment at all.
Raised by first-adopter's upstream flush.

**Rejected:** Making the existing `end-to-end` job wait for the other stages on every
run (it would slow every push to main and every project without a branch slot);
deciding the job in workflow conditions alone (FW-028 rejected untestable conditions;
the remaining condition only reads the plan and the needed jobs' results); deploying in
one job and testing in another (the concurrency group is per job, so another run could
deploy between them).

**Consequences:** Breaking for a project with both a filled branch slot and
`pipeline/end-to-end.sh`: its pull requests deploy before the end-to-end stage, and
that script can now read the environment it tests. The required check is still the
gate, which needs both end-to-end jobs.

**Amended 2026-12-12** — the end-to-end stage's evidence is kept on every run that was not cancelled, in both end-to-end jobs; FW-111.

**Amended 2026-12-24** — a pull request whose change reaches no end-to-end test deploys
nothing, and in a project that keeps a reach list the main branch's run tests the merged
commit in an environment of its own; FW-153.

## FW-075: The branch hook judges the repository a command acts on

**Covers:** hooks, main checkout, worktree, git -C, flush

**Date:** 2026-11-07 · **Status:** Accepted; built by the backlog item
`branch-hook-judges-the-repository-the-command-acts-on`.

**Decision:** The hook that refuses a branch in a main checkout works out the directory
the command acts on — after a leading `cd` or `pushd` joined by `&&`, `;` or a newline,
and git's `-C` — and judges the repository there. The project is the repository the hook
runs in: a command aimed at another repository, such as a flush's clone of the framework,
is let through, and one aimed at the project's own main checkout is refused. Where the
hook cannot tell the directory, it judges the directory it runs in, as before. A
directory that does not exist yet is judged by its nearest existing ancestor.

**Evidence:** first-adopter's flush of 2026-11-07: a flush clones the framework into a
temporary directory and creates its branch there, from a session in the project's main
checkout. The hook judged the project, refused the branch, and printed a worktree command
for the wrong repository, and the flush worked around it with git plumbing. Source: none
in particular.

**Rejected:** Telling a flush to create its branch with `git -C` and leaving the hook as
it was: the hook did not read `-C` either. Running the command's `cd`s for real to find
the directory: a hook must not act. Letting through every command that changes
directory: a `cd` into the main checkout itself would then pass. Refusing any main
checkout the command reaches, other clones included: a flush's clone is a main checkout
of its own repository, and the hook cannot tell it from the project except by being
run in the project.

**Consequences:** Amends FW-040's "a command that `cd`s into a worktree before creating a
branch is judged by where the hook runs": it is judged where it creates the branch, so a
`cd` into a linked worktree or another repository passes, and one into the project's main
checkout is refused with a worktree command that starts by changing to it. A `cd` joined
by `||`, a pipe or `&`, a `cd` to a variable, `cd -` and a bare `cd` still leave the hook
judging its own directory.

## FW-076: A session's prose lands as one pull request, merged by rebase

**Covers:** paperwork queue, prose, rebase merge, auto-merge.mjs, gate, pipeline.mjs

**Date:** 2026-11-15 · **Status:** Accepted; built by the backlog item
`a-sessions-prose-lands-as-one-pull-request`.
**Amended 2026-12-02** — a flushed group is merged outright by REST, not by `gh pr merge --rebase`; FW-083.
**Amended 2026-12-10** — the session's batch and the developer's word give way to one queue for every session; FW-105.

**Decision:** On a gated main branch, a session collects its prose steps on one branch
of its own, one commit and one push per step, and lands them through one pull request,
opened on the developer's word, that merges by rebase so the main branch keeps one
commit per step. Prose is what `pipeline.mjs plan` says: the framework stage runs and
every other stage is skipped. `auto-merge.mjs <N> --rebase` sets the rebase merge on
both its routes and refuses a pull request that is not prose, asking the same function
the plan command uses. `main-status.mjs --pull-request` does not bring a rebase-merge
pull request up to date: it stops with exit 4 and the session rebases and runs it again.
A session with nobody to give the word, such as a sprint's team member, does not batch.

**Evidence:** first-adopter, where each pull request costs a run on opening, one on
merging and one on the push to its main branch, about 14 billed minutes, and a sitting
of small prose steps paid that once per step; it has worked this way under a rule of its
own since 2026-11-13. The cloud session's auto-merge route accepted `merge_method`
`rebase` there, and after a rebase merge of one commit `merge_commit_sha` named the
commit its main branch moved to (Claude Code 2.1.323, Linux x86_64). In this repository, a rebase merge of two commits through the same route named the
later of them as merge_commit_sha, and the push run was found on it (2026-11-15, Claude
Code 2.1.325, Linux x86_64).
Source: first-adopter's rule, restated; no text copied.

**Rejected:** Waiting until the two backlog items that make a prose pull request
cheaper had shipped, and measuring a week: first-adopter's use already answers whether a
second way to land is worth having. Squash-merging the batch: it would fold several
steps into one commit and one message, and a step could no longer be reverted alone.
Letting `main-status.mjs` rebase and push the branch itself: it makes no local git
change and pushes nothing, and a rebase can conflict, which is the session's to
resolve. Bringing it up to date with the host's update-branch, as for a squash: that
merges the base in, and a rebase merge would carry the merge commit onto `main`, which
nobody has measured. Refusing a rebase only by convention: nothing would stop a code
change landing as several unreviewed commits.

**Consequences:** Two ways to land on a gated main branch, told apart by what the pull
request holds: a plan, and anything that is not prose, as one squash commit; a session's
prose batch as its commits. The maintainer's flushed groups keep their own rebase merge,
which `absorb-flush` runs with `gh pr merge --rebase` and which never passes through
`auto-merge.mjs`. A plan still in a batch is not on `main`, so a dispatch waits for the
batch to land.

## FW-077: The pipeline's own jobs state their token's permissions, and the caller grants them

**Covers:** pipeline, GitHub Actions, workflow templates, plan job, host job

**Date:** 2026-11-15 · **Status:** Accepted; built by the backlog item
`passed-check-can-ask-the-host`. Amends FW-048.

**Decision:** Only the pipeline's jobs that ask GitHub declare permissions, at job level:
`plan` declares `actions: read`, `contents: read` and `pull-requests: read`, and `host`
declares `contents: read`. No template has a workflow-level block, and no job that runs
the project's stage or deploy scripts has one, since a job that lists permissions has
only those and only the project knows what its scripts need. The caller template grants
the three on its `pipeline` job, because a called workflow's token is bounded by its
caller. When a lookup of `passed` is refused, the `passed:` line is unchanged and the
summary gains a warning alert naming the permission the request needs (`actions: read`,
or `pull-requests: read` for the pull request of a commit); the same text goes to the
job log. A new command, `pipeline.mjs permissions`, reads the workflows that call the
pipeline and says which withholds a permission and what to add. The release notes carry
the step as a required one by hand.

**Context:** The check for code that already passed (FW-048) asks the host for runs. In a
private repository the token's default does not include reading Actions, so first-adopter's
check was refused on every run for days and nothing was skipped, with a green run saying so
only in one summary line. This repository was spared only because it is public, where
reading runs needs no permission.

**Rejected:** A workflow-level block (it would take from the stage and deploy jobs what the
project's scripts need). Declaring nothing and telling projects to change their
repository's default token (it widens every workflow's token, and nothing checks it).
Failing the run when the lookup is refused (FW-048 keeps the lookup from ever failing a
run).

**Consequences:** A project whose caller withholds a permission the template's jobs
declare gets a run that fails at startup until it grants it, which makes the release
breaking. Source: none in particular.

**Amended 2026-11-15** — the host job is gone; its step runs under the plan job's permissions, which include `contents: read`; FW-078.

## FW-078: The pipeline starts no job only to decide, except the gate

**Covers:** pipeline, plan job, host job, billed minutes, GitHub Actions, branch environment

**Date:** 2026-11-15 · **Status:** Accepted; built by the backlog item
pipeline-starts-no-job-for-seconds-of-work. Amends FW-028 and FW-037.

**Decision:** The host's gate is asked by the last step of the plan job, not a job of
its own. The step runs after the plan's outputs are written, even when planning
failed, and a red answer fails the plan job and so the run, as the host job did.
Every job that needs the plan reads its outputs under `!cancelled()`, so with a red
host the stages, the gate and the deploy still run and decide as they would otherwise. A closing pull request starts one job, which decides
whether the branch slot is filled and removes the environment if it is; the plan job
does not run. The jobs that touch an environment share one concurrency group per
head branch, `shared` on a push, because the closing job has no plan to name the
environment before it starts. The gate stays a job of its own: the shipped ruleset
requires the check `pipeline / gate`. A stage the plan says is empty or skipped
already started no job, and still does not. The host step runs under the plan job's
token permissions, which FW-077 states and which include the `contents: read` the host
job had.

**Evidence:** GitHub bills each job rounded up to a minute. In first-adopter, 60 runs
over two days billed 651 minutes, 169 of them on jobs that ran 20 seconds or less.
Jobs a run starts, before and after, for a project that fills all five stages and no
branch slot (a stage the plan skips or finds empty starts none either way):

| Run | Before | After |
|---|---|---|
| A push to a pull request changing only prose and framework files | 4 — plan, host, framework, gate | 3 — plan, framework, gate |
| A push to a pull request changing code | 8 — plan, host, framework, sanity, unit, integration, end-to-end, gate | 7 — the same without host |
| A push to the main branch changing code | 9 — the eight above and deploy | 8 — the same without host |
| A closing pull request, branch slot filled | 2 — plan, branch-remove | 1 — branch-remove |
| A closing pull request, branch slot empty | 1 — plan | 1 — branch-remove |

Counted from the template's conditions, not from runs. Whether GitHub hands a failed
job's outputs to the jobs after it was not read in its documentation; actions/runner
issue 2598 (2023) shows a failed job's output reaching a job that ran under
`always()`.

**Rejected:** Folding the gate into the deploy job (the ruleset requires the gate by
name, and the deploy job is skipped on most runs). Letting the host step continue on
error (the run would be green with the host red, which the backlog item forbids).
Keeping the concurrency group on the environment's name (only the plan computes it,
and the closing job would need the plan job to know it).

**Consequences:** If a failed job's outputs ever stop reaching the jobs after it, a
run whose host is red runs no stage and its gate fails: the fault shows, and holds
merges, rather than passing. Two branches whose environment names collide no longer
share a concurrency group; a collision already fails the plan of the open one, so
only the removal of a closed branch's environment can overlap a deploy to it. A
project that owns its pipeline keeps its copy and changes nothing.

**Amended 2026-11-15** — the closing job also decides whether the pull request was prose alone, and removes nothing for one; FW-079.

**Amended 2026-12-05** — the framework checks run in the plan job, and a push whose files passed skips them; FW-090.

## FW-079: A pull request of prose alone gets no environment

**Covers:** prose, branch environment, pipeline, pipeline.mjs, billed minutes

**Date:** 2026-11-15 · **Status:** Accepted; built by the backlog item
a-prose-pull-request-gets-no-environment. Amends FW-029: opening a pull request no
longer always creates its environment, and closing one no longer always removes it.
Amends FW-078: its closing job also decides whether the pull request was prose.

**Decision:** A pull request is prose when every file it touches is prose or framework,
the files being those of its net diff and of every commit on it, so a pull request that
added code and took it out again is not prose. With a filled branch slot, `plan --action
<name>` (on a pull request event, with `--before <sha>` on `synchronize`) prints
`prose=yes|no` and `create=run|skipped`. A prose pull request starts no job to create
its environment. Opening or reopening one that is not prose creates it; a push creates it
only when the pull request was prose before that push or cannot be told, as after a force
push, since otherwise the environment exists. Wherever the answer is unknown the plan says
`prose=no`, which is what it did before. `plan --closed --base --head` prints `prose=` as
well, and the one job a closing pull request starts (FW-078) removes no environment for
a prose pull request. `branch create
<branch> --if-open <number>` asks GitHub whether the pull request is still open and
creates nothing, exiting 0, when it is not; when GitHub cannot say it exits 1.

**Evidence:** Under a gated main branch every backlog edit, claim and plan is a pull
request, and with a filled slot each paid a job to create an environment and another to
remove it, none ever deployed. Raised by first-adopter's upstream flush. Source: none in
particular.

**Rejected:** Deciding prose from the net diff alone: a pull request that added and
reverted code would leak its environment. Asking GitHub at close whether the environment
was ever created: the pipeline has no record of it, and `remove.sh` already succeeds on an
absent one. Telling the developer to close and reopen a pull request that gains code: the
criterion this item replaced.

**Consequences:** A closing pull request still starts FW-078's one job, which now
fetches the pull request's history to decide; for a prose pull request it removes
nothing. Not breaking: a project's prose pull requests stop creating and
removing environments, which only saves jobs, and nothing a project wrote changes. A
closed pull request whose head commit GitHub cannot serve still removes its environment.
A pull request force-pushed from code to prose alone keeps its environment when closed;
`branch remove <branch>` run by hand removes it.

`branch-create` asks GitHub but declares no permissions, because it runs `create.sh`;
it reads the pull request with the `pull-requests: read` the caller grants for `plan`
(FW-077), and a caller that withholds it fails the job, saying why.

**Amended 2026-12-05** — a push also creates the environment when GitHub does not show an earlier run's creation finishing; FW-094.

## FW-080: Design feedback on a backlog item that passed its criteria is a new backlog item

**Covers:** review, workflow, idea, scope, acceptance criteria

**Date:** 2026-12-02 · **Status:** Accepted. Amends the workflow's *When review finds a
defect*.

**Decision:** Once every acceptance criterion of a backlog item under review is met, the
item ships on those criteria. A change of design raised after that, by the review or by
the developer using the item, is captured as a new backlog item, shaped and planned on its
own; the plan the workflow says to dispatch for a design defect is that new item's plan,
not a revision of the running item's. A developer's answer to a design question decides
what the new item does and does not extend the running one. Feedback showing that a
criterion was not in fact met stays a defect of the running item, which does not ship
until it is fixed.

**Evidence:** In an adopting project, feedback on an item that had passed its acceptance
checks was folded into the running item. The workflow said a review turning up design
defects should stop and "dispatch a plan", without saying the plan belonged to a new
backlog item, and was read as "revise this item's plan". Source: none in particular.

**Rejected:** Letting the developer's answer decide whether the running item grows: that
is the reading the old text allowed, and it leaves the grown part with no criteria, and
the plan, review record and squash commit describing something other than what landed.
Holding the item until the feedback is built: an item that met its criteria would wait on
work nobody had shaped.

**Consequences:** Not breaking: a project changes nothing by hand. Design feedback after a
passed check now costs a backlog item and its own plan, and the passed item merges sooner.

## FW-081: CI publishes the board to a branch anyone with repository access can open

**Covers:** backlog board, publish-board.mjs, history, GitHub Actions, board branch

**Date:** 2026-12-02 · **Status:** Accepted. Amends FW-017.

**Decision:** On every push to the default branch, `publish-board.mjs` builds the
board from that commit and pushes it to the branch `tropis/board` on `origin` with
git alone: the page as `index.html`, a short Markdown landing page as `README.md`
(the commit and time it was built from, the totals, what is in flight and what is
next, and how to download the page), and one line of totals appended to
`history.jsonl`. On GitHub, the shipped workflow `tropis-board.yml` runs it with
write access to the repository's contents only; any other host's CI can call the
same script. The host shows the landing page on opening the branch. The main branch
and its gate are untouched, and the page stays local and uncommitted on every other
branch. Amended by FW-082. Amended by FW-085.

**Rejected:** GitHub Pages: on a private repository the site is public outside
Enterprise Cloud, and it is GitHub's alone. HTML committed to a branch without a
landing page: hosts show it as source. Hosting behind a login of its own: a second
set of permissions to keep. A viewer Tropis hosts that reads the branch through the
host's API with the viewer's login: a service Tropis would run, kept for later if
the download proves a nuisance. Markdown pages per band and per backlog item: the
downloaded page does all of it.

**Consequences:** FW-017 rejected a hosted page for being tied to one agent tool and
one project's address; a branch the host renders is neither. The landing page is
readable on a phone; the full board needs the download. A project whose CI is not
GitHub Actions calls the script from its own CI with write access to push a branch.
The history file gives later work, such as coverage over time, a place to append
to.

## FW-082: The board shows coverage at each test level, read from what the project measures

**Covers:** backlog board, LCOV, verification log, covers tags, stages

**Date:** 2026-12-02 · **Status:** Accepted. Amends FW-081.

**Decision:** The published board shows test coverage at five levels: the four stages
that run tests, `sanity`, `unit`, `integration` and `end-to-end`, and `by hand`, the
verification log. The scheduled watch of outside services runs outside the pipeline and
has no level. For each stage level it shows the share of lines run, from an LCOV report
the stage script writes at `coverage/<stage>/lcov.info`; a level with no report, or a
report with no lines, reads not measured, never 0%. Each stage job keeps the report as
the artifact `tropis-coverage-<stage>`, and on a push to the default branch
`coverage-reports.mjs` takes, per level, the newest one from a commit whose code is the
published commit's: the same commit, or one that differs from it only in prose and
framework files, which is the pull request's head for a squash-merged branch whose stages
the main branch's run skipped as passed. The publisher reads a folder and knows nothing of
GitHub, so another host's CI fills the folder its own way. For every level it shows how
many acceptance criteria of `building` and `shipped` backlog items the level covers: a
test names a criterion with a comment of the form
`covers <level>: <backlog id>#<criterion number>`, several separated by commas, numbers
counting from 1; the by-hand level is the criteria the verification log's passed entries
close. A criterion nothing covers is a gap. Each history line gains a `coverage` key with
the figures, and the landing page shows each beside the one the history last recorded.
A fourth file on the branch, `coverage.md`, lists every counted criterion with its levels
or as a gap. The project's catalog guard refuses a tag naming an id the catalog lacks or
a criterion number past the item's criteria. Amended by FW-084. Amended by FW-085.

**Rejected:** Tropis running a coverage tool: it measures nothing itself (FW-005), and
every stack has its own tool that writes LCOV. A tag without a level, or levels told by
path: nothing in a project says which level a file belongs to without a configuration
file of its own, and the tag beside the test is where a reader looks. Stage jobs writing
to the board branch: a pull request's code is not the main branch's. Fresh-agent checks as
a level: they are recorded in commit bodies and check framework text, not a backlog
item's criteria. A merge gate on any figure. The figures inside `index.html`: the landing
page and `coverage.md` are what the host renders.

**Consequences:** A level reads not measured until its stage script writes a report. A
push to the main branch whose own run measures, rather than one skipped as passed, is
published before that run ends, and shows the newest earlier report of the same code, or
none. Tags name criteria by number, so reordering an item's criteria moves what its tags
name, and the guard catches only a number past the end. Ideas and shaped items count no
criteria: an idea has none, and a shaped item is not built.

## FW-083: The maintainer absorbs a flush through gh api, and merges a group outright

**Covers:** absorb-flush, cloud session, merge token, REST API, pull requests

**Date:** 2026-12-02 · **Status:** Accepted; built by the backlog item
`absorb-flush-runs-in-a-cloud-session`. Amends FW-076.

**Decision:** `/absorb-flush` talks to GitHub only through `gh api` and `gh run`, so it
runs the same from the maintainer's computer and from a Claude Code cloud session. Its
preflight asks GitHub who is signed in and whether that account may push, instead of
`gh auth status`. A small script lists the open pull requests and their files through
REST, page by page, in the shape the listing script reads. A group's pull request opens
under the merge token and is merged outright, after the maintainer's yes, by
`PUT pulls/<number>/merge` with `merge_method=rebase`; the token is released once the
run on the main branch has reported. The flush's branches on this repository are deleted
after the maintainer's yes, and where the session cannot delete them it prints one
`git push origin --delete` naming them all.

**Context:** Two sittings absorbed a flush from a cloud session, on 2026-11-05 and
2026-11-14, and each replaced every `gh pr` call by hand: a cloud session's proxy refuses
GitHub's GraphQL interface, which every `gh pr` command uses, while `gh auth status`
reports the token invalid although REST calls succeed. The second opened its pull
request without the merge token, which the command never named, and could not delete a
branch by either route. The finding of `first-cloud-flush-is-tried` measured the outright
merge and the close passing the proxy.

**Alternatives considered:** `auto-merge.mjs --rebase`: it refuses a pull request that
is not prose, and a flushed group is not; widening it would put a second definition of
what may land by rebase into a shared script, for a command that never ships. Describing
the session's own GitHub tools in the command: two texts to keep true, where one works
in both places.

**Consequences:** FW-076's sentence that absorb runs `gh pr merge --rebase` no longer
holds; the group still lands by rebase and still never passes through `auto-merge.mjs`.
A merge refused because the branch fell behind is rebased and pushed by the session, as
a prose batch is.

## FW-084: Line and branch coverage is the test tool's own report, kept on the run

**Covers:** coverage, LCOV, artifacts, coverage-summary.mjs, stages, pipeline, backlog board

**Date:** 2026-12-03 · **Status:** Accepted; built by the backlog item
`coverage-report-comes-from-the-test-tool`. Amends FW-082. Amended by FW-134.

**Decision:** A stage script that measures writes its test tool's report into
`coverage/<stage>/`: `lcov.info`, and whatever else the tool writes there, its HTML
report included. Each stage job of the pipeline keeps the whole folder as the run's
artifact `tropis-coverage-<stage>`, uploading nothing when there is none, and
`coverage-summary.mjs <stage>` writes a per-file table on the run's summary page: one row
per `SF` record, lines and branches as the record's own `LF`/`LH` and `BRF`/`BRH` give
them, least covered first, and no totals. After a local run the same command prints the
same table, and `coverage/` is ignored by git. Tropis reads only `lcov.info`, and only to
transcribe it. The board keeps the acceptance criteria each level covers and drops the
share of lines: each history line's `coverage.levels` holds `{ criteria }` per level, and
the coverage section says each stage's line and branch report is its run's artifact.
`publish-board.mjs --coverage`, the LCOV reading in `coverage.js`,
`coverage-reports.mjs`, and the board workflow's fetch step and `actions: read` go. This
repository's unit stage measures, from Jest's own coverage of the conformance clean
baseline, the one run that loads every guard against a clean project:
`check-conformance.sh` adds Jest's coverage options to that run when `COVERAGE` names a
folder. Guards that run scripts as child processes do not show in it; that is what Jest
reports, and it stays as reported.

**Context:** The developer raised it on 2026-12-03 as design feedback on the shipped
`test-coverage-per-level-on-the-board` (FW-080): a share of lines summed by Tropis says
less than every test tool's own report already does, per file and with branches, and
the board then needed read access to the pipeline's artifacts to show it.

**Rejected:** Tropis summing a share of lines: it counts nothing (FW-005), and a sum
hides the files it is made of. A pull request comment with the table: every pipeline job
reads only, and writing to pull requests would widen that. GitHub Pages and a hosted
coverage service: another place to publish to and another account, for what the run
already keeps.

**Consequences:** The board's history lines written before keep `lines`, which nothing
reads. A project's stage script that wrote only `lcov.info` keeps working and gains the
summary. The HTML report appears only when the tool writes one into the folder.
`coverage-reports.mjs` is removed from a project on update when the project left it
unchanged.

## FW-085: The backlog board is a Markdown file on the main branch

**Covers:** backlog board, BOARD.md, bands, generated documents, acceptance criteria

**Date:** 2026-12-03 · **Status:** Accepted; built by the backlog item
`board-is-a-markdown-file-on-main`. Amends FW-017, FW-081 and FW-082. Amended by FW-129.

**Decision:** The board build also writes docs/backlog-board/BOARD.md, a generated
GitHub-flavoured Markdown file committed on the main branch: every open backlog item
under its band, A to D, each expanding in place (`<details>`) to its verdict, its value
and effort points with their reasons, what it is worth, and its acceptance criteria with
the test levels whose covers tags or passed verification-log entries cover each; then
the closed items, each expanding to its criteria alone. The file holds no date, clock or
folder name, so it is a function of committed content: built twice from one commit, in
any folder on any day, it is the same byte for byte. A `pre-commit` hook, written by the
framework package's install, rebuilds it from the working tree and stages it, so the
commit that changes the backlog carries it; the hooks after a commit, merge, checkout or
rebase rebuild only the local page, docs/backlog-board/index.html, which stays
uncommitted. A project guard, `board-file`, fails while the file does not match a fresh
build and names `npm --prefix .tropis run board`. The branch `tropis/board`, its
publisher `publish-board.mjs`, the workflow `tropis-board.yml` and the branch's
`history.jsonl` go. The board shows no share of lines run.

**Rejected:** The branch and its CI publisher (FW-081): a second place to look, and a
page a reader had to download. GitHub Pages: on a private repository the site is public
outside Enterprise Cloud, and it is GitHub's alone. A commit by CI to the main branch: a
gated main branch refuses it. Rebuilding the file after the commit: it leaves the tree
dirty until the next commit.

**Consequences:** Git history is the board's history. A merge or rebase conflict in the
file is resolved by rebuilding it, and plans that touch it are not counted as overlapping.
A commit made without the hook leaves the file stale, and the project's checks say so.
Line coverage leaves the board for the test tool's own report. An update removes the
publisher and its workflow from a project that had not changed them; the branch
`tropis/board` stays on `origin` until someone deletes it.

## FW-086: The merge token goes to the session that has waited longest

**Covers:** merge token, waiting line, holds, background waits, cloud session

**Date:** 2026-12-03 · **Status:** Accepted; built by the backlog item
`merge-token-goes-to-the-longest-waiter`. Amends FW-063.

**Decision:** The token's commit also carries a line of waiters, one
`waiting: <time> <name>` per session, in the order they first asked. A take that
cannot have the token joins the line or keeps its place in it; a free token goes only
to the first name; a name that has not asked for 45 minutes leaves it. The line is
written with the same lease as the holder, so the token stays git alone. A hold skips
the line, and release and break keep it.

**Context:** In the sprint of 2026-12-02 the token went to whichever session asked
first once it was free. Cloud sessions, which must wait with `--once` and a 30-minute
wake, lost it every time to sessions asking every 30 seconds; two finished items
waited 2.5 and 4 hours to merge.

**Alternatives considered:** a shorter wake for cloud sessions: still a race, and
about twelve turns an hour per waiter. Forbidding the 30-second take: a rule that
differs by where a session runs. A handover message from the releasing session to the
next: only cloud sessions can receive one, and it needs a line anyway.

**Consequences:** When the first in line asks only every 30 minutes, a released token
can sit free for up to that long. A waiter pushes to the token's branch when it joins
and at most every 10 minutes after, so the branch gains commits while the token is
held. `/next` shows the line after the holder.

## FW-087: A branch's environment is swept when its pull request closed without a run

**Covers:** branch environment, list.sh, pipeline.mjs, branch sweep, permanent.txt

**Date:** 2026-12-03 · **Status:** Accepted; built by the backlog item
`sweep-closed-pull-request-environments`. Amends FW-029.

**Decision:** A project may add `pipeline/branch/list.sh`, which prints the name of
each environment that exists. `node .tropis/scripts/pipeline.mjs branch sweep` then
removes, through `remove.sh`, each listed environment that a closed pull request of
the repository names and no open one does. It keeps a permanent name, one no pull
request names, and one whose pull request closed less than an hour ago, which that
pull request's own run removes. The pipeline sweeps on every push to the main branch,
where a failed sweep does not turn the run red, and on a schedule and by hand where
the calling workflow lists those triggers, as the caller template does. `plan` and
`gate` run only for a push or a pull request's event other than its close.
`branch-remove` still removes an environment when its pull request closes; the sweep
is the net under it.

**Context:** GitHub starts no `pull_request` workflow for a pull request in merge
conflict, the `closed` action included, so a pull request closed while in conflict
never ran `branch-remove` and its environment stayed. On 2026-12-03 a project that
fills `pipeline/branch/` closed a pull request whose merge state was `dirty`: no run
started, and its test build stayed installed on the project's test site, visible to
the people using it.

**Alternatives considered:** handling `closed` under `pull_request_target`, which
GitHub runs whatever the conflict state: it is blocked by default in public
repositories from 2026-12-02, it runs with the repository's secrets on events a fork
can cause, and it fixes only this one cause. Refusing to close a pull request in
conflict: nothing on GitHub can enforce it. The sweep also covers a lost event and a
removal that failed.

**Consequences:** A project benefits only once it adds `list.sh`. A project set up
before this adds the `schedule` and `workflow_dispatch` triggers to its own
`.github/workflows/pipeline.yml` by hand. The sweep asks GitHub for at most 1,000
closed pull requests, so an environment whose pull request is older than that is kept
as named by none.

## FW-088: A push starts the sweep only where the project lists its environments

**Covers:** branch environment, branch sweep, list.sh, plan job, billed minutes

**Date:** 2026-12-04 · **Status:** Accepted; built by the backlog item
`sweep-starts-no-job-without-a-branch-slot`. Amends FW-087.

**Decision:** The `plan` job reports whether the pushed commit has
`pipeline/branch/list.sh`, and `branch-sweep` needs `plan` and starts on a push only
when it does. A scheduled run and a run started by hand, where `plan` does not run,
start the sweep as before.

**Context:** FW-087 started the sweep on every push to the main branch. In a project
without `list.sh` it removes nothing, and on a private repository each such job is a
billed runner minute on every merge. A job's `if` cannot test whether a file exists,
so a job that has the checkout reports it.

**Alternatives considered:** folding the sweep into `gate` or `deploy`, which already
run on a push: `gate` is the required check, which a failed sweep must not turn red,
`deploy` runs only when the gate says so, and both would take secrets they do not
otherwise need. A `sweep=` line from `pipeline.mjs plan`, whose output decides stages
from a diff and is read line by line by the gate. Gating scheduled and by-hand runs
too, which cost one job a day or one asked for.

**Consequences:** On a push the sweep starts once `plan` has finished, not beside it. A
project that adds `list.sh` sweeps from the first push that carries it.

## FW-089: A backlog item's move to shipped lands in its plan's own pull request

**Covers:** backlog, review record, merge token, squash merge, modules

**Date:** 2026-12-04 · **Status:** Accepted. Raised by first-adopter's upstream flush.

**Decision:** The reviewing session commits the backlog item's move to `shipped`, with
its `modules`, on the plan's branch beside the review record, before it sets the pull
request to merge. The move lands in the squash, and the token is released once the wait
for the main branch has reported on the plan's pull request. A move that has to wait for
something only the main branch can show goes in the session's prose batch, or, with
nobody to give the word, in a pull request of its own as before.

**Context:** The workflow kept the merge token for "a follow-up pull request straight
after, such as a move to shipped". On a gated main branch each such pull request starts
its own pipeline runs, when it opens, when it merges and on the push to the main branch,
and adds a wait for the main branch, for a change of a few lines. Measured in one gated
project: a prose pull request billed about 7 to 11 CI minutes of short jobs, plus the
wait.

**Alternatives considered:** the follow-up pull request, kept for the separation it
gives between the merge and the move: it costs its own runs and its own wait, and
between the two merges the backlog on the main branch says the item is still building
after its code has landed.

**Consequences:** The merge and the move become true together, which is what "building
to shipped when its plan merges" asks, and a pull request that never merges moved
nothing. Waits that read the backlog on the main branch, the merges-after wait and the
sprint status, see the item ship at the merge itself. The status-transition line in the
catalogs rule says where the move is committed.

## FW-090: The plan job runs the framework checks, and a merge that already passed skips them

**Covers:** pipeline, plan job, framework stage, npm cache, gate

**Date:** 2026-12-05 · **Status:** Accepted; built by the backlog item
deciding-and-framework-checks-share-one-job. Amends FW-048 and FW-078.

**Decision:** The pipeline's `framework` job goes. Its two commands, `npm --prefix
.tropis ci` and `pipeline.mjs run framework`, become one step of the `plan` job, between
planning and asking the host, run when the plan says `framework=run`. The plan job
exposes that step's outcome as `framework-result`, and keys its npm cache on
`.tropis/package-lock.json`. The stages, `end-to-end-deployed` and the gate need `plan`
alone, and a stage starts when `framework-result` is `success` or the plan says
`framework=skipped`. `pipeline.mjs plan --event push --passed <commit>` also plans
`framework` as skipped when the two-dot diff from `<commit>` to the head is empty: the
tree is exactly the one the green run tested, framework files and prose included. A
non-empty diff, even of prose alone, runs the framework checks, and on a pull request
event they always run. Deploy to staging keeps its own `framework` job calling
`tropis-framework-checks.yml`, unchanged. The gate keeps its name, its job and its
meaning: it is the required check `pipeline / gate`.

**Evidence:** GitHub bills each job rounded up to a minute, and the decision and the
framework checks cost two billed minutes and two runner starts before any stage, though
the plan job already had a full-history checkout and Node. Jobs a run starts, before and
after, for a project that fills all five stages and no branch slot, counted from the
template's conditions, not from runs:

| Run | Before | After |
|---|---|---|
| A push to a pull request changing only prose and framework files | 3 — plan, framework, gate | 2 — plan, gate |
| A push to a pull request changing code | 7 — plan, framework, sanity, unit, integration, end-to-end, gate | 6 — the same without framework |
| A push to a pull request whose code already passed | 3 — plan, framework, gate | 2 — plan, gate |
| A push to the main branch changing code that did not pass on a pull request | 8 — the seven above and deploy | 7 — the same without framework |
| A push to the main branch whose files passed on its pull request | 4 — plan, framework, gate, deploy | 3 — plan without the framework checks, gate, deploy |
| A closing pull request | 1 — branch-remove | 1 — branch-remove |
| Deploy to staging | 6 — framework, four stages, deploy | 6 — unchanged |

**Rejected:** Folding the gate into the plan job on a push (the ruleset requires
`pipeline / gate` on pull requests, and `pipeline.mjs passed` finds a green run by a job
named `gate`; a push run without one would change what `main-status.mjs` and the passed
lookup read). Skipping the framework checks on the push for a diff of prose alone (they
read prose, so a prose difference can turn them red). Skipping them on a pull request
whose tree already passed (their plan and review-record checks read `origin/main`, which
may have moved since the green run). Running them as a separate step in each stage job
(that pays for them four times).

**Consequences:** A framework check that can fail only once the change is on the main
branch, as the review-record check found a plan merged without its record, no longer
turns the push run red when the tree is identical to the green pull request head; it
shows on the next run that checks the framework, on any pull request. The plan job runs
longer by the framework checks, and a host that is not gated and a failing framework
check now both show as the plan job failing, each named in its step. A project that owns
its pipeline keeps its copy and changes nothing. Whether this holds on GitHub shows only
in real runs once a release is installed.

## FW-091: A holder waiting for the main branch's run on its merge is not stale

**Covers:** merge token, stale token, GitHub, pipeline, main-status.mjs

**Date:** 2026-12-05 · **Status:** Accepted; built by the backlog item
`token-holder-waiting-for-main-is-not-stale`. Amends FW-049.

**Decision:** Where `origin` is on GitHub and a branch holder would otherwise be
stale, the token asks whether a pull request from that branch merged at or after the
take and the push run of the pipeline on its merge commit has not completed. If so,
the holder is not stale. A merge whose run is not listed yet counts as pending for 30
minutes after the merge. Where `origin` is not on GitHub, or either read fails, the
holder is judged as before.

**Context:** The merge sequence has the holder keep the token until the wait for the
main branch has reported. By then the repository has deleted the merged branch, so
the holder showed no open pull request and no push, and after 30 minutes every
waiting session stopped on a stale line that only the developer could clear.

**Alternatives considered:** a longer stale time, which delays finding a holder that
really was abandoned and fits no particular pipeline; releasing at merge, which lets
the next pull request merge onto a main branch about to turn red; and counting a
failed read as pending, under which a holder whose runs cannot be read never turns
stale.

**Consequences:** Only the 100 most recently updated closed pull requests are read,
enough for a merge within the stale time. A run re-run by hand on the merge commit is
pending again while it runs.

## FW-092: Pipeline cost is measured per merged pull request by one command

**Covers:** billed minutes, ci-minutes.mjs, GitHub Actions, pipeline, jobs

**Date:** 2026-12-05 · **Status:** Accepted. Raised by first-adopter's upstream flush.

**Decision:** `ci-minutes.mjs <from> <to>` counts the billed minutes of every workflow
run created in a window of dates, each job rounded up to a whole minute, and divides
them by the pull requests into the default branch whose `merged_at` falls in the same
window, split by workflow and by job. Every run counts: pull request runs, pushes to
the main branch, closes, schedules and runs started by hand. `--compare` puts a second
window beside the first. It reads GitHub's REST lists page by page through `gh`, runs
one day at a time, and tries each call three times.

**Context:** Every saving argued for the pipeline so far (FW-076, FW-078, FW-088,
FW-089 and four flush entries) rested on minutes someone counted by hand, each time
re-deriving how GitHub rounds and what to count. FW-078's evidence was that in
first-adopter 60 runs over two days billed 651 minutes, 169 of them on jobs that ran
20 seconds or less. Dividing the window's minutes by the pull requests merged in it is
the cost of landing work, the runs of pull requests that never merged included.

**Alternatives considered:**

- Attributing each run to a pull request, by the run's `pull_requests`, its head
  branch or its merge commit. A run from a fork carries no `pull_requests`, a push run
  on the main branch names a commit rather than a pull request, a branch name can be
  reused, and a scheduled run belongs to none: each rule would need its own exception
  and would still leave runs unattributed.
- GitHub's billing endpoints. They need an owner's admin scope that an agent's `gh`
  usually lacks, report a whole account rather than a repository, and give nothing on
  a public repository, the one case the output must label.
- The search API for merged pull requests. It is limited to 30 requests a minute and
  1,000 results; the pulls list read page by page has neither limit.
- Applying the runner multipliers, 2 for Windows and 10 for macOS. Each job's time is
  counted rounded up, as on a Linux runner, and the output and the operator guide say
  so; a project on other runners can ask for them as a backlog item.

**Consequences:** A saving can be argued from one command's output, before and after a
change. On a public repository the figures are what the runs would bill on a private
one, and the output says so. A window of many days with many runs asks GitHub once per
day and once per run, up to eight runs at a time.

## FW-093: The update check runs the project's own stages, and a release is tried on this repository first

**Covers:** update, scratch clone, pipeline, release check, end-to-end

**Date:** 2026-12-05 · **Status:** Accepted.

**Decision:** The update check runs the project's own pipeline stage scripts that need
no running instance: `pipeline/framework.sh`, then `sanity.sh`, `unit.sh` and
`integration.sh`, whichever exist, each with `bash` from the scratch copy's root, once on
the version the project holds and once with the release taken. It never runs end-to-end
or deploy, and says so where an end-to-end script exists. It runs the scripts directly
rather than through the pipeline's own runner, so the same command runs on both sides
whatever the held release's runner offers. The take is committed in the scratch copy
before anything runs on it, since a stage may read committed content only; that commit
is the scratch copy's alone, and the project is never written. A stage counts against
the release only when it passed on the held version, or did not exist there: one already
failing is reported and not counted, as the suite's already-failing tests are. In this
repository, `/release` tags the commit about to be released `vX.Y.Z-rc.N`, pushes the
tag, runs that tag's update check against this repository at the same commit, and writes
the result to the verification log, before the notes commit. A candidate tag is not a
release, since the framework ignores every tag that is not `vX.Y.Z`, so the agent makes
it; each try takes the next free number, and the tag stays as the record of what was
tried.

**Context:** On 2026-10-25, taking v0.4.2 into this repository, the update check said
safe because the installed checks passed in its scratch copy, and this repository's own
self-check then failed on the result: the check ran only the installed suite, and the
failure came from lines the take wrote into `.gitattributes`. On 2026-11-03 the update
check was tried from a scratch clone tagged `v0.9.0-rc.1` against this repository: it
took the tag on its `HEAD`, gave a verdict and ran 159 checks, with no code change.

**Alternatives considered:** running the stages through the pipeline's runner (rejected:
the framework stage would run the installed suite a second time, and the held release's
runner would decide what runs); running end-to-end too (rejected: it needs a running
instance and may write to a deployed one); an untagged try (rejected on 2026-11-03: it
needs a code change, and leaves no lasting name for the commit tried); a sandbox project
deployed from `main`, or an environment per pull request (rejected while shaping: both
are synthetic and need someone to keep them up, and a real adopter beats them).

**Consequences:** A release that breaks a project's own checks is caught by the update
check, which now takes as long as those stages take in CI. Every release of Tropis has
first been through that check on this repository, and the release commit differs from
the candidate tried only by the notes and the verification log. Each try leaves a
`v*-rc.N` tag that cannot be deleted here.

## FW-094: A push to a pull request cancels the run it replaces

**Covers:** pipeline, concurrency, pipeline-caller.yml, GitHub Actions, billed minutes

**Date:** 2026-12-05 · **Status:** Accepted; built by the backlog item
a-superseded-pull-request-run-is-cancelled. Amends FW-079: a push also creates the
environment when an earlier run's creation may have been cancelled.

**Decision:** The pipeline's caller, `templates/pipeline-caller.yml` and so each
project's `.github/workflows/pipeline.yml`, carries a workflow-level `concurrency`
block. A pull request's `synchronize` event joins the group
`<workflow>-pull-request-<number>` with `cancel-in-progress: true`, so it cancels that
pull request's run in progress for an earlier push, and only that. Every other event
(opening, reopening and closing a pull request, a push to the main branch, the schedule
and a run by hand) gets a group keyed on `github.run_id`, which no other run shares, so
it is never cancelled, never waits and cancels nothing: two runs in one group replace
each other while pending whatever `cancel-in-progress` says, and a group of one cannot.
Deleting the block turns the cancel off, and its comment says so and points at the
tests rule's bullet on keeping a suite's record of what it wrote off the runner. The
gate keeps `always()`: a cancelled run's gate fails on a commit that is no longer the
pull request's head, and holds nothing.

A cancel can cut short the creation of the environment, during `plan` or during
`branch-create`, and FW-079's rule would then never create it, since the pull request
was not prose before the next push. So `pipeline.mjs cancelled-create --branch <ref>
--repository <owner/name>` walks the branch's earlier pull request runs of the same
workflow, newest first, the current run excluded: a run whose `branch-create`
succeeded answers no; a run cancelled or not completed says nothing and the next older
one is asked; any other completed run answers no; no run left answers yes. Where GitHub
cannot answer it answers yes and warns, naming `actions: read`, since `create.sh` must
succeed when run again. On `synchronize` the plan step passes `plan
--cancelled-create` on yes, and `createDecision` then creates the environment.

**Context:** Every push to an open pull request starts a full run, and the run for the
push before it carried on to the end, end-to-end stage included, though its result no
longer decides anything: the host's required check is read on the pull request's head
commit, which only the newest run tests. On a busy pull request most of the minutes
went to superseded runs. The first adopter built a cancel in its own caller on
2026-11-09; a second project set up from Tropis ran every superseded run to its end.

**Alternatives considered:** A `concurrency` block in the called workflow,
`tropis-pipeline.yml`: it would reach every project on update, but the switch would sit
in a file the project does not own, so a project whose stage cannot survive a cancel
would have to copy the whole pipeline to turn it off; and whether a workflow-level block
in a called workflow governs the caller's run was not settled. One group for every
event of a pull request, cancelling only on `synchronize`: closing would wait behind a
running push's run, and a pending opening or closing run would be replaced by a newer
one. The gate on `!cancelled()`: it would skip the gate in a run cancelled by hand on
the newest commit, and GitHub reports a skipped required job as passing, so auto-merge
would merge untested code. Creating the environment on every push of a pull request
that is not prose: one job per push, undoing FW-079's saving. Looking only at the
previous run's `branch-create`: a run cancelled during `plan` has no `branch-create`
result, and its successor would still skip.

**Consequences:** The caller is the project's, and `/update` never rewrites an existing
one: a project set up before this adds the block by hand, as the release notes say, and
new projects get it from the template. A cancelled run still runs its gate, for about a
minute. A stage cancelled mid-run gets no teardown, which the tests rule already
covers. Hosts other than GitHub get no cancel.

## FW-095: A job restores what pipeline/install.sh installed and skips the install

**Covers:** pipeline, actions/cache, keep.txt, node_modules, GitHub Actions

**Date:** 2026-12-05 · **Status:** Accepted; built by the backlog item
`stage-jobs-restore-installed-packages`. Amended by FW-158: on GitHub the install is a
step of its own, before any script's secrets.

**Decision:** A project puts its install in `pipeline/install.sh`. `pipeline.mjs` runs it
once per job, before the first project script, unless `TROPIS_PACKAGES_READY` is
`true`. Each job of the shipped workflows that runs a project script restores, with
`actions/cache` and no restore keys, the `node_modules` beside each committed npm lock
file outside `.tropis/` and each path in `pipeline/keep.txt`, under a key of the runner,
the image, the exact Node version and a hash of `install.sh`, the lock files, `keep.txt`
and the version files it names; an exact hit sets `TROPIS_PACKAGES_READY`.

**Context:** The npm download cache (`stage-jobs-restore-npm-from-a-cache`) saves the
fetch but not the install, which still takes most of a minute in each stage job of each
code run. The install was the stage scripts' own business, and a stage that runs
`npm ci` deletes `node_modules` first, so restoring it alone would save nothing: the
framework has to know where the install is, to skip it.

**Alternatives considered:** a variable the stage scripts read to decide whether to
install, which leaves every project to write the same condition into every script and
runs the install inside the stage's own time; restoring with restore keys and running the
install anyway, which `npm ci` turns back into a full install; a separate install step in
each job, which the developer's local run of a stage would not have; keeping
`node_modules` without `install.sh` in the key, which would keep a stale install when the
commands change but the lock files do not.

**Consequences:** A project gains nothing until it moves its install into
`pipeline/install.sh`, and a project that does not runs as before. Locally, a stage runs
`install.sh` first. A failed job saves nothing, and concurrent jobs that miss each
install and race to save one entry, of which the first wins. The image is in the key,
so a runner image upgrade installs once more.

## FW-096: On a pull request the review-record check exempts no plan

**Covers:** review record, handover report, review-records.js, framework stage, executor

**Date:** 2026-12-05 · **Status:** Accepted; built by the backlog item
`review-record-check-fails-on-the-pull-request`. Amends FW-090's consequences.

**Decision:** When the framework checks run on a pull request event
(`GITHUB_EVENT_NAME=pull_request`), the review-record check requires a review record
of every plan that carries a handover report, including one executed on that pull
request's branch. Run anywhere else, it exempts a plan whose handover is not on
`origin/main`, as before. The check's logic lives in `.tropis/scripts/review-records.js`.

**Context:** The exemption keeps an executor's suite green between its handover and
the reviewer's record. It meant a missing record could fail only once the plan was on
the main branch, and FW-090 stopped the push to the main branch running the
framework checks on a tree that already passed, so the first run to fail was a later,
unrelated pull request.

**Alternatives considered:** checking only the plans the pull request changes, which
gives the same outcome at the cost of a diff; a flag on `pipeline.mjs run framework`,
which would reach the guard only as an environment variable GitHub already sets; and
running the framework checks again on the push to the main branch, which undoes
FW-090 and still blames the change only after it landed.

**Consequences:** Under parent review a pull request opened before its review record
is written shows this check red until the record lands, with a line naming the plan.
A host other than GitHub Actions that does not set `GITHUB_EVENT_NAME` keeps the old
behaviour.

## FW-097: A draft pull request takes the merge token when it is marked ready

**Covers:** merge token, drafts, ready_for_review, auto-merge, pipeline

**Date:** 2026-12-10 · **Status:** Accepted; built by the backlog item
`draft-pull-request-takes-the-token-when-ready`.

**Decision:** The merge token is for a pull request about to merge. A pull request
opened as a draft holds none while it is a draft; when it is ready, the session takes
the token, rebases once on `origin/main`, re-runs the merge criteria, pushes, waits for
the run that push started to finish green, marks it ready, sets it to merge itself and
waits for the main branch. The caller template starts a run on `ready_for_review`, and
that run asks for code that already passed as a push's run does, so it skips sanity,
unit, integration, the end-to-end stage and the deploy when the head commit passed
already. The framework checks still run, as on every pull request run.

**Context:** A pull request opened as a draft to prove a test on its own environment
held the token for as long as the proving took, and every other session waited. The
caller listed no `ready_for_review`, so marking a draft ready started no run, and the
check for code that already passed read only `synchronize`, so such a run would have
repeated sanity, unit, integration and the deploy.

**Alternatives considered:** starting no run on `ready_for_review` and letting the
draft's last green run stand as the required check, which would let a project whose
caller skips stages on drafts merge them unchecked; giving `ready_for_review` the
concurrency group of a push, though it is not a push and replaces nothing in progress;
and a rule for `ready_for_review` in `createDecision`, whose existing answer of
`skipped` for any action other than opening, reopening and a push is already right.

**Consequences:** The caller is the project's and `/update` never rewrites it, so a
project set up before this adds `ready_for_review` to its caller's `types` by hand; the
release notes say so. Until it does, marking a draft ready starts no run.

## FW-098: A stage that shares a resource takes turns under a lock on origin

**Covers:** stage-lock.mjs, heartbeat, end-to-end, pipeline, cancelled jobs

**Context:** A stage that uses something every run shares, one test account or one site,
fails at random when two pull requests run at once. A job `concurrency` group does not
serialize them: GitHub keeps one running and one pending job per group and cancels the
older pending one, so a third run cancels the second's job. One project built a lock on
the merge token's pattern and later stopped billing the wait.

**Decision:** `stage-lock.mjs run <name> -- <command>` runs the command under the branch
`tropis/stage-lock/<name>` on `origin`, written only by lease pushes of commits on the
empty tree, as the merge token is. The holder records a heartbeat every minute, and a
waiter breaks a lock whose heartbeat is five minutes old, because a cancelled job's
scripts are killed without cleanup. A run that cannot have the lock within a set wait,
two minutes by default, fails and lists its run on the lock, and the release re-runs the
failed jobs of the listed runs. A wrapper rather than take and release commands, so the
heartbeat lives exactly as long as the command. The shipped workflows grant nothing
more: a project that locks a stage grants `contents: write` and `actions: write` itself.

**Rejected:** a `concurrency` group, which cancels instead of queueing; waiting on the
runner until the lock frees, which bills every minute of the wait; a lock that expires
after a fixed time, which a long test outlives; granting write permissions in the
shipped caller, which every stage of every project would then hold.

**Consequences:** A run that gives up pays one job's setup again when re-run. A re-run
GitHub refuses, because the listed run is still in progress or the token lacks
`actions: write`, stays listed for the next release, so a run can wait for the next use
of the lock. A holder that dies leaves the lock for up to five minutes.

## FW-099: A test a plan edits is marked, and the check holds claimed plans

**Covers:** test marks, File Structure, dispatch.mjs, plan-dispatchable, plan check

**Date:** 2026-12-10 · **Status:** Accepted; built by the backlog item
`a-changed-test-says-why`.

**Decision:** A plan marks each existing test it edits in the first thing of its File
Structure row's Change cell, in bold: `**adapts**`, `**changes**` or `**deletes**`. Which
paths exist is read from `git ls-tree -r --name-only origin/main` in the project root;
where that fails, the unmarked check is skipped and the reasons of marked rows are still
checked. `dispatch.mjs` refuses on any test-mark error for any plan, and
`plan-dispatchable.test.js` checks test marks only on a plan a `building` item lists in
its `refs`.

**Context:** A test edited in the same diff as the code it checks passes because it was
edited to, so a regression can pass review by loosening the test that would have caught
it. Nothing made a plan say which tests it touches or why an expectation may move.

**Alternatives considered:** a plain-word mark, which older plans' Change cells already
begin with in prose ("changes the check"); refusing when the main branch cannot be read,
which turns red every plan that creates a test in an export; and the guard checking every
unexecuted plan, which would turn red abandoned plans and an adopter's old unexecuted
plans on update, none of which anyone will run.

**Consequences:** A plan already in `building` when a project updates must add the marks
before its checks pass. In an export without git the unmarked check does not run and the
pure cases carry it. A project whose tests live where the usual names do not show it
lists their globs under `testPatterns` in `.tropis/project.json`.

## FW-100: One end-to-end test runs by hand on a pull request's environment

**Covers:** end-to-end, one-test.yml, branch environment, deployed.sh, pipeline.mjs

**Date:** 2026-12-10 · **Status:** Accepted; built by the backlog item
one-end-to-end-spec-runs-on-a-deployed-environment.

**Decision:** Tropis ships `tropis-one-test.yml`, called by the project's
`one-test.yml`, which a person starts on a branch with a test file and an optional
pattern of titles. `pipeline.mjs branch ready` refuses a branch with no open pull request
or one of prose alone, asks the slot's new optional `deployed.sh` which commit the
environment runs, and creates and deploys, deploys, or does nothing. `pipeline.mjs run
end-to-end --file <path> [--titles <pattern>]` then runs the stage script with
`TROPIS_TEST_FILE` and `TROPIS_TEST_TITLES`. The run joins no concurrency group, saves no
cache and uploads nothing.

**Evidence:** adopter-053214 paid a whole pipeline run for each attempt at one browser
test, and made its stage stop at its first failure to save minutes, which hid every later
failure. Raised in its upstream flush of 2026-12-09.

**Rejected:** Joining the environment's concurrency group, because GitHub keeps one
pending job per group and would cancel a pull request's pending deploy; the stage lock
keeps two end-to-end runs apart instead. Deploying on every run, which spends the minutes
the run exists to save. Reading what the environment runs from the pipeline's runs, which
do not see a deploy made by hand. Creating an environment for a branch without a pull
request, which nothing would remove (FW-029).

**Consequences:** A project adds `deployed.sh` and copies the caller before it can use the
run; without `deployed.sh` the run refuses, naming the file. An end-to-end stage that
ignores the two variables runs its whole suite.

**Amended 2026-12-24 by `one-test-run-can-replace-a-projects-own`:** an adopter compared
this run with a workflow of its own and kept its own, for three things the run lacked.
It now uploads `end-to-end-evidence/` and links it, as both end-to-end jobs do (FW-111):
about a third of that adopter's runs failed, and the fix is made from the screenshots.
`branch ready` labels the pull request `tropis-environment` before it creates an
environment, and creates nothing when it cannot (FW-102), so the caller grants
`pull-requests: write`. `branch ready --file` refuses a missing file, or one outside the
project, by the rule `run end-to-end --file` has, before anything is created or deployed.
Only creating an environment needs the new permission: a project whose own copy still
grants read keeps every other run. Rejected: labelling on every run, which would also mark
an environment made before the label existed, but would refuse each run of a project that
has not yet changed its copy.

**Amended 2026-12-24 by `one-test-run-deploys-only-for-a-change-to-the-app`:** the run no
longer deploys whenever the environment is not on the branch's head. It compares the files
of the commit `deployed.sh` prints with the head's, and deploys nothing when each one that
differs is an end-to-end test by `pipeline/end-to-end-tests.txt`, prose or framework: a
person fixing a test commits only the test, and waited each time for a deploy of the same
product. The two trees are compared, not the commits between them, with a renamed file
counted under both names, so a product file moved among the tests still deploys. Anything
git cannot compare deploys, as after a force push. Rejected: guessing which files are
tests from their names where the project has no list, because a wrong guess tests an old
product and says it passed. The cost: the environment can run a commit behind the head, so
a stage script must not insist on the head; the run's line and summary name both commits.

**Amended 2026-12-24 by `one-test-run-refuses-titles-that-match-nothing`:** a pattern that
selects no test cost a deploy first, and passed with a test tool that accepts an empty
selection. `branch ready` now also takes the pattern and, before it touches the
environment, asks the project's optional `pipeline/end-to-end-list.sh` which tests the
selection holds. It stops when the script prints nothing or fails, and lists the tests on
the summary otherwise. The project's own tool answers, because only it knows its titles:
they are joined from the groups around a test, built in loops and repeated per browser, and
each tool reads a pattern its own way. Rejected: matching the pattern against the file's
text, which refuses a good pattern over a joined or built title and accepts one that only a
comment holds. The cost: a project writes the script, and one without it is told in each
run with a pattern that the titles were not checked.

## FW-101: A project records what starts its own workflows, and its checks hold it to the record

**Covers:** workflow-triggers.yaml, workflow triggers, billed minutes, GitHub Actions, guards

**Date:** 2026-12-10 · **Status:** Accepted; built by the backlog item
`a-workflow-starts-only-when-it-may-have-work`, raised by first-adopter's upstream
flush from its queue entry of 2026-11-15.

**Decision:** A project records every automatic trigger of its own workflows (every
event but `workflow_dispatch` and `workflow_call`) in `.github/workflow-triggers.yaml`,
one entry for each workflow and event saying how often it starts, what it bills and
why. The record sits beside the workflows, not inside `.github/workflows/`, where
GitHub reads every YAML file as a workflow. The check is an installed guard,
`.tropis/guards/workflow-triggers.test.js`, calling `.tropis/scripts/workflow-triggers.js`,
so it runs in every project's `npm --prefix .tropis test` and in the framework stage of
its pipeline. It fails on a trigger with no entry, an entry with no trigger, any
`workflow_run`, and a `push` or pull request trigger with no branch, path or tag filter
outside the workflow that calls the pipeline; an entry's `exception` lets the last two
through. The pipeline's caller is checked like any workflow except for that filter, and
`templates/workflow-triggers.yaml` ships the entries for its triggers. `ci-minutes.mjs`
keeps a job once by its name, start, end and runner, no longer by its id.

**Context:** GitHub bills every job that gets a runner, rounded up to a whole minute,
also a job whose only step finds nothing to do. Nothing told a project what may start
its own workflows. first-adopter added a workflow on `workflow_run` the day after a
review of its CI cost; it started a run after every pipeline run and was skipped by its
own job condition on 9 of its first 15. A `workflow_run` trigger cannot filter on how
the finished run ended, so a workflow chained after the pipeline starts after every run.
A check of the workflow files against a record of their triggers is the one thing that
sees a new automatic trigger before it bills. The same day first-adopter learned that a
re-run attempt's job list holds copies of the jobs the attempt did not run again, so
counting every job listed counts those runners twice.

**Alternatives considered:** exempting Tropis's own workflows by name, which is not
needed because the installed `tropis-*.yml` start only on `workflow_call`; removing the
caller's daily `schedule`, which a criterion of the shipped backlog item
`sweep-closed-pull-request-environments` asserts, so the shipped record says what it
bills and to delete it without `pipeline/branch/list.sh`; flagging an exception that
excuses nothing, which was not asked for; and, for the record, a Markdown table, whose
cells are parsed by convention, in place of YAML, which needs no parser of its own.

**Consequences:** Every project's check fails until it records its caller's triggers,
so the release notes carry a step to do by hand: copy the shipped record and add an
entry for each other trigger. A trigger a project adds later is seen before it bills.
The check reads files, so it cannot see a job that starts a runner and exits at once;
the tests rule says to measure that with `ci-minutes.mjs`.

## FW-102: A pull request is labelled before its environment is created, and only a labelled one starts the closing job

**Covers:** branch environment, tropis-environment label, branch-remove, create.sh, pipeline

**Context:** Every closing pull request started `branch-remove`, which checks out, installs
Node, restores packages and plans, only to find in most cases nothing to remove: a prose
pull request never got an environment, and a project with no `pipeline/branch/` has none
at all. In a second project 46 of 80 closing jobs in its first days ran under 20 seconds;
in the first adopter, 28 of 37. Each is a billed minute. FW-078 made the close start that
one job alone, and a decision taken in another job would cost the same minute, so it must
come from what a job's `if` can read without a runner: the event payload or the
repository's settings.

**Decision:** `branch create --if-open <number>`, once GitHub says the pull request is open
and before it runs `create.sh`, adds the label `tropis-environment` to the pull request,
and exits 1 creating nothing when it cannot. The closed event's payload carries the
labels, so `branch-remove` starts only when
`contains(github.event.pull_request.labels.*.name, 'tropis-environment')`. The label is
added before the environment, so a creation cut short by a cancel still leaves the marker.

**Alternatives considered:** a repository variable saying the project has environments,
which needs an admin and cannot tell a prose pull request from another; a skip-marker on
pull requests with no environment, which would label every pull request of a project
without environments and make the plan job, which never writes, need write; the pull
request's body or title as the marker, which people edit; leaving `branch-remove` as it is
and making it cheaper, which still bills a minute.

**Consequences:** The caller template grants `pull-requests: write`, and a project with
`pipeline/branch/` whose own caller grants read sees its environment's creation fail,
naming the permission, until it changes one word; the release notes say so as a step by
hand. An environment whose label was removed by a person, or made before this release, is
removed by the sweep (`pipeline/branch/list.sh`), not by the close. The label stays on a
pull request after its environment is removed; a reopen re-adds it harmlessly, and a second
close only removes again, which `remove.sh` must already survive. Built by the backlog item
`closing-a-pull-request-without-an-environment-starts-no-job`.

## FW-103: A draft pull request starts no pipeline job, and marking it ready starts the run

**Covers:** drafts, plan job, gate, ready_for_review, billed minutes, branch-remove, branch environment

**Date:** 2026-12-10 · **Status:** Accepted; built by the backlog item
`pipeline-runs-when-a-pull-request-is-ready`. Amends FW-097, whose draft proved a test
through its own runs.

**Context:** Every push to an open pull request started a full pipeline run. In two
projects the runs before a branch's last one were about half of all pull-request minutes,
1,027 of them in 4 days (Dec 6 to 10, 2026). Some of those earlier runs found real
failures, so an agent still needs a way to ask for one run while it works. GitHub already
has the signal: a draft. Marking it ready is `ready_for_review`, which the caller template
already starts a run on (FW-097); converting it back is `converted_to_draft`, which no
caller lists, so it starts nothing.

**Decision:** In `templates/github/tropis-pipeline.yml`, the `plan` and `gate` jobs start
only when the pull request is not a draft (`github.event.pull_request.draft != true`; on a
push there is no pull request and the test holds). Every other job that runs on an open
pull request needs `plan` and is false without it; `branch-remove` and `branch-sweep` are
untouched, so closing a draft still removes an environment it has. Marking a pull request
ready creates its environment unless a green run of it already had code: `plan --action
ready_for_review --passed <commit>` computes whether the pull request was prose at the
passed commit, and `createDecision` returns `run` for `ready_for_review` unless that is
known to be false. An unknown answer creates again, which `create.sh` must already
survive. An agent opens a pull request as a draft while its work is unready; to have one
run while working, it marks the pull request ready and converts it back to a draft once
the run has started (the run goes on, as its jobs read the payload of the event that
started it); to prove a test on its own environment it does that once, so the run creates
the environment, and then runs the one-test workflow as often as needed. When the work is
ready, FW-097's sequence applies, less its wait for a push's run, since a draft's push
starts none.

**Alternatives considered:** a label or a commit-message marker for work in progress
(people and agents forget it, and a label event would have to be a trigger); filtering in
the caller (a caller cannot filter `on:` by draft, and callers are the project's, so every
project would edit its own by hand); running only the framework checks on a draft (still a
billed job per push, the cost this removes); a `workflow_dispatch` input to ask for one
run (the caller is the project's, and a run started by hand is not a pull request run, so
its gate is not the pull request's check).

**Consequences:** The required check on a draft is skipped, which is safe: a draft cannot
merge, and marking it ready starts a run whose gate is the newest check on the head
commit. `firstGreenRun` counts only a run whose gate concluded `success`, so a draft's
skipped gate never counts as code that already passed. A project that wants every push to
a draft checked opens it ready instead. The one-test workflow on a draft that was never
marked ready creates an environment no label marks, which the close does not remove; the
sweep does, where the project has `pipeline/branch/list.sh`. The change is in the file
`/update` replaces, so projects get it with no step by hand.

**Amended 2026-12-16 by `readied-draft-waits-for-its-run`:** between marking a draft
ready and its run starting, the pull request reads clean, because GitHub counts the
draft's skipped required check as passing. A hand merge then lands code no run tested;
`gh pr merge --auto` merges a clean pull request at once rather than enabling
auto-merge, and the cloud session's route is refused. `auto-merge.mjs` therefore reads
the pull request first and waits, up to 3 minutes, while it reads `clean`, `unstable`,
`has_hooks` or `unknown`, and refuses with what to do when the wait runs out; the
workflow says not to merge by hand in that window. Rejected: only telling a session in
the workflow to set auto-merge once the run has started, which reaches only a session
that reads it.

**Amended 2026-12-24 by `one-test-run-can-replace-a-projects-own`:** a draft no longer has
to be marked ready once before the one-test workflow. That detour existed because an
environment the one-test run created carried no label, so the close did not remove it, and
it cost a pipeline run. The run now adds the label itself (FW-100), so closing a draft that
was never ready starts the closing job, which removes the environment.

## FW-104: The plan job decides the gate when the plan starts no stage job

**Covers:** gate, plan job, pipeline.mjs, billed minutes, prose

**Context:** A run whose plan says `framework=run` or `skipped` and every other stage
`skipped` or `empty` started two jobs, `plan` and `gate`, and the gate job did seconds of
work: checkout, Node, one call of `pipeline.mjs gate`. GitHub bills each job rounded up to
a whole minute. In one adopter, 159 such runs cost 447 minutes in 4 days (Dec 6 to 10,
2026), when they were still three jobs. FW-090 rejected folding the gate into the plan job
because the ruleset requires the check `pipeline / gate` and `pipeline.mjs passed` finds a
green run by a job named `gate`.

**Decision:** The plan job has a step `gate`, after `framework` and before `host`. It runs
when the plan starts no stage job (`sanity`, `unit`, `integration`, `end-to-end` not `run`,
`end-to-end-on` not `environment`), planning wrote a branch value and the framework step
did not fail. It calls `pipeline.mjs gate` as the gate job does, every other stage
`skipped`, and writes `gated=yes` only when the gate passed and its decision is not
`deploy=run`. The gate job's `if` gains `&& needs.plan.outputs.gated != 'yes'`, so it is
skipped then and runs as before otherwise. `gateIsGreen` also accepts a job named `plan`,
or ending in `/ plan`, whose step `gate` concluded `success`.

**Evidence:** GitHub's documentation, *Troubleshooting required status checks*, says
"Successful check statuses are `success`, `skipped`, and `neutral`", and a job skipped by a
conditional reports success. The 447 minutes above. Jobs a run starts, for a project that
fills all five stages and no branch slot:

| Run | Before | After |
|---|---|---|
| A push to a pull request of prose and framework files only | 2 (plan, gate) | 1 (plan) |
| A push to the main branch whose files passed on its pull request and deploys nothing | 2 | 1 |
| A push to a pull request changing code | unchanged | unchanged |
| A push to the main branch that deploys | unchanged | unchanged |

**Alternatives considered:** deciding eligibility in `pipeline.mjs plan` as a new plan
line, which would change the plan's printed output, pinned by many tests, for nothing the
workflow cannot already read; letting the deploy job read the plan job's decision, which
would add one inline path that deploys, when a deploying run already has stage work or a
branch slot; running the inline gate after a failed framework step, which would only hold
a second time what the gate job then holds anyway.

**Consequences:** The merge is exactly as strict, because only a gate step that passed can
skip the gate job; a plan job that fails, is cut short or never writes `gated` leaves the
gate job to run under `always()` and hold. A project that owns its pipeline keeps its
copy. A run with one job shows its gate in the plan job's summary. This holds on GitHub
only once a release carrying it is installed, and this repository's own runs show it then.
Built by the backlog item `paperwork-pull-request-runs-one-job`, amending FW-090's
rejection of folding the gate into the plan job.

## FW-105: Paperwork waits in one queue on origin and lands about once a day, or at once when work waits on it

**Covers:** paperwork queue, paperwork.mjs, prose, rebase merge, merge token, claims

**Date:** 2026-12-10 · **Status:** Accepted; built by the backlog item
`paperwork-lands-once-a-day-unless-work-waits`. Amends FW-076.
Amended by FW-140: without a gate a step is pushed straight to `main`.

**Decision:** On a gated main branch every session's paperwork waits in one queue: the
branch `tropis/paperwork` on `origin`, its steps the commits on top of a main-branch
commit, one per step. A session makes each step in a worktree of its own and adds it with
`paperwork.mjs add`, which refuses a step that is not prose by the pipeline's plan,
cherry-picks the session's new steps onto the queue and pushes with a lease, retrying
when another session got there first; a sprint's team member adds to it as any session
does. A step is known by its author email, author date and subject, which a cherry-pick
and a rebase merge keep, so a step already queued or already landed is not added twice.
Commands decide when the queue lands, not an agent's sense of urgency: at once before
anything that needs a queued step on the main branch (a dispatch, a claim, adding an
item to a running sprint, a release, a step another session must read there), when
`add`, `status` or `/next` says it is due because its oldest step is a day old, and when
the developer says so; nothing asks the developer's word. Landing is a merge under the
merge token: `paperwork.mjs land` rebases the queue on `origin/main`, pushes it, opens its
pull request or finds the open one, and sets it to merge itself by rebase through
`auto-merge.mjs`, which refuses a pull request that is not prose; the session waits with
`main-status.mjs --pull-request` and runs `land` again when the branch falls behind. A
claim enters the queue only under the merge token and lands at once, so the overlap
check still sees every earlier claim on the main branch.

**Evidence:** in first-adopter, one session batch per sitting and one pull request per
step for each sprint team member came to about 60 paperwork pull requests in 4 days, and
their pipeline runs were a quarter of its billed minutes (Dec 6 to 10, 2026). Each pull
request costs a run when it opens, one when it merges and one on the push to the main
branch.

**Rejected:** An agent judging urgency: a rule tied to the commands that read the main
branch is checkable, a judgement is not. A scheduled workflow opening the pull request:
a pull request opened with the workflow's own token starts no workflow run on GitHub, so
its checks would never start. Keeping one batch per session and dropping only the
developer's word: each session would still open its own pull request, and a sprint runs
several sessions at once. Rebasing the session's own branch onto the queue: a branch
started from a newer main-branch commit than the queue's would replay main-branch
commits onto the queue.

**Consequences:** Paperwork sits on `origin` for up to a day before the main branch has
it; a session that needs it there sooner lands it. A push to the queue while its pull
request is open starts another run of that pull request. A project on an older release
keeps its sessions' batches until it updates; the queue and a session's own batch never
meet, since both land prose by rebase.

## FW-106: A repository variable chooses where the shipped workflows' jobs run

**Covers:** runners, TROPIS_RUNS_ON, self-hosted runners, GitHub Actions, public projects

**Context:** Every job in the four workflows Tropis ships named `ubuntu-latest`, and
those files are replaced on update. A private project whose GitHub-hosted minutes
cost money could move its jobs to a runner of its own only by owning the whole
pipeline, and with it every later fix to it.

**Decision:** Every job's `runs-on` reads the repository variable `TROPIS_RUNS_ON`: a
label, or a JSON list or object parsed with `fromJSON` when it starts with `[` or `{`.
Unset or empty, it is `ubuntu-latest`. It is ignored when the event says the
repository is public, and the plan job then warns. One value serves every job.

**Alternatives considered:** a `workflow_call` input set in the project's own
`pipeline.yml`, which is reviewable but locks a gated project out when its runner is
off, since the pull request that moves the jobs back waits for that runner, and which
would need threading through the staging and one-test callers too; a field in
`.tropis/project.json`, which `runs-on` cannot read before a checkout; one variable
per job, which nothing asks for yet.

**Consequences:** The choice lives in the repository's settings, not in a reviewed
file, so it shows in no diff; the guide says where to look. A self-hosted runner must
carry bash, git, curl, tar and `gh`. A fork's pull request in a public repository never
reaches a project's own machine through these workflows. Built by the backlog item
`project-chooses-where-its-jobs-run`.

**Amended 2026-12-17 by `own-workflows-follow-the-chosen-runner`:** the variable
moves only the shipped workflows, and one adopter's own workflows stayed on GitHub's
runners for a week with nothing saying so. A job of a project's own workflows now
either reads the variable or carries the comment `# Stays on GitHub's runners: <why>`:
one started by hand while someone works moves, one that runs unattended or does
something irreversible stays, since nobody would notice the runner being off and a
deploy should not wait for it. The framework step passes the variable to the
framework checks, which fail on a job with neither while it is set; a guard on a
developer's computer cannot read a repository variable, so it checks nothing there.
Rejected: a warning in the plan job, which is what nobody read for a week; checking
every project whether or not it sets the variable, which would make projects that
never use a runner of their own annotate every job; recording the choice in
`.tropis/project.json`, which can disagree with the variable.

## FW-107: A job on a self-hosted runner installs its packages fresh instead of downloading GitHub's cache

**Covers:** self-hosted runners, actions/cache, setup-node, install.sh, GitHub Actions

**Context:** Every job of the shipped workflows restored setup-node's npm cache and
the installed packages from GitHub's cache, which is fast on GitHub's machines. Since
FW-106 a project can run its jobs on a runner of its own, where that cache is
downloaded over the runner owner's internet connection. Measured on a private
adopting project with self-hosted Linux arm64 runners, over 61 jobs: restoring the
kept `node_modules`, about 162 MB compressed, took 64 s on average and 182 s at most,
about a third of all job time, at about 3 MB/s; setup-node's npm cache took about
19 s to restore and 8 s to save; a fresh `npm ci` on the same runner with no cache
took 53 s.

**Decision:** When `runner.environment` is `self-hosted`, every setup-node step
leaves `cache` empty and sets `package-manager-cache` to false, and `pipeline.mjs
keep` prints no key and says why, so `actions/cache` neither restores nor saves and
`pipeline/install.sh` runs before the job's first project script. On a GitHub-hosted
runner every input evaluates as before. Nothing is configured.

**Alternatives considered:** a repository variable choosing whether to cache, which
nothing asks for yet and which the developer asked to avoid unless truly needed;
restoring a partial key, or keeping `node_modules` on the runner's disk, either of
which can hand a job packages other than the lock file's; a condition on the restore
step alone, which leaves the keep step printing a key nothing uses and the log
saying nothing about why.

**Consequences:** A self-hosted job pays a fresh install where it paid a download,
which measured faster. A project whose own runner has a fast link to GitHub loses
the cache and owns the pipeline to get it back. `pipeline/keep.txt` is unused on a
self-hosted runner. Built by the backlog item
`self-hosted-runners-install-packages-fresh`.

## FW-108: A project's user documentation is Markdown in docs/user/, built by VitePress into one folder per major.minor version

**Covers:** user documentation, user-docs.mjs, versions.json, Vite, npm audit, skeleton

**Context:** The backlog item `product-docs-are-published-per-release` asks that a
product's users read the documentation of the version they have installed, with a
version picker, one way of delivering it, no platform named, and publishing that costs
one short CI job per release and nothing per pull request. The developer chose Markdown
in the project's repository, built once per release into `/<version>/` with `latest`,
and left the site generator to the plan: VitePress or Starlight.

**Decision:** VitePress 1.6.4, pinned in `.tropis/docs-site/package-lock.json` with Vite
overridden to 6.4.6 (VitePress asks for Vite 5, whose development server has open
advisories; the override leaves `npm audit` at none). The pages are `docs/user/`,
plain Markdown with a skeleton setup writes. `user-docs.mjs build` writes
`<out>/<major.minor>/`, again under `latest/` when that version is the newest, and
`versions.json`, which every page reads at the site's root when it opens: a picker on
each page and, on an older version, a line linking the newest, without rebuilding old
versions. VitePress's local search indexes each build alone, so it finds only the
version being read. The release notes page is made from the notes file, and every
version's notes page opens the one under `latest/`. The generator is installed only
when the documentation is built or previewed, into its own folder, never by
`npm --prefix .tropis ci`, so no other job pays for it.

**Alternatives considered:** Starlight, whose accessibility defaults and Pagefind search
are stronger, but whose pages each need a `title` front matter in a fixed folder
layout, so a project's existing Markdown would need rewriting to move in; it also
installed twice the packages (about 18 s and 204 MB against about 10 s and 103 MB, npm
on Node 22, Linux x86_64), while both built a two-page site in 3 to 4 s. A versioning
plugin that builds every version in one run, which rebuilds old versions from today's
pages and grows the run with each release. Writing the version list into each build,
which leaves an old version unaware of every later one.

**Consequences:** VitePress 2 is still in alpha; moving to it is a later decision. A
host must serve each version's folder at `/<major.minor>/` and `versions.json` at the
root, and the upload must leave earlier versions in place: the project supplies it.
Built by the backlog item `product-docs-are-published-per-release`.

## FW-109: A release publishes the user documentation through a shipped workflow and the project's own upload script

**Covers:** user documentation, tropis-docs.yml, publish.sh, promote pipeline, tags

**Status:** Amended by FW-158: the upload script receives only the secrets listed for it; and by
FW-168: the pages are built in a job of their own, which can only read.

**Context:** FW-108 builds a project's user documentation into one folder per
major.minor version, and leaves the upload to the project. The backlog item
`product-docs-are-published-per-release` also asks that a release publish it once,
naming no host, and that nothing be built or published per pull request.

**Decision:** Tropis ships `templates/github/tropis-docs.yml`, installed as
`.github/workflows/tropis-docs.yml` and started only by `workflow_call`. A project's
promote pipeline calls it with the tagged commit once the tag is pushed. It checks that
commit out with its whole history and tags, runs `user-docs.mjs build`, and then
`user-docs.mjs publish`, which runs the project's `pipeline/docs/publish.sh` with the
built folder and the repository's secrets as a stage script gets them. Without that
script, or with `publishing` in `userDocs.off`, the run says the documentation was
built but not published and passes. `build` refuses a shallow clone, whose missing
tags would leave the version picker listing only the version being built.

**Alternatives considered:** a host adapter shipped by Tropis, which names a host;
publishing from the pipeline on every push to `main`, which builds on every merge and
publishes pages no release has shipped; letting each project write its own build step,
which leaves the version list and the tag fetch to each project to get right.

**Consequences:** A project adds one job to its promote pipeline and one script, and
each release costs one job. The build needs the repository's full history, so its
checkout is slower on a long one. Built by the backlog item
`product-docs-are-published-per-release`.

## FW-110: Taking the release that brings user documentation adds its skeleton and files migration items once

**Covers:** user documentation, update, take-version, backlog, userDocs.off

**Context:** FW-108 has setup write the `docs/user/` skeleton, so a project set up before
it has none, and may already deliver documentation for its users some other way: pages
elsewhere in the repository, a site generator's configuration, a workflow that deploys
pages. The backlog item `product-docs-are-published-per-release` asks that a project
updated with Tropis get the skeleton too, and that `/update` file backlog items to move
what it has and leave one way to deliver the documentation, honouring `userDocs.off`.

**Decision:** `take-version.mjs`, which `/update` runs, acts on the take whose added
files include `.tropis/scripts/user-docs.mjs`, and on no other. There it copies the
skeleton, less the sections `userDocs.off` names, from the Tropis checkout's
`templates/user-docs/` where the project has no `docs/user/`, and appends to the
project's `feature-catalog.yaml` an `idea` per finding of `user-docs.mjs`'s
`adoptionFindings`: one to move the pages it found into `docs/user/`, naming them, and
one to retire each other file that builds or publishes documentation, naming it.
`migration` in `userDocs.off` files none; `all` does neither. The report says what was
written and filed, and which parts are off, in a `User documentation` section, and a
malformed `userDocs` is refused before any write. The trigger is the take's added list,
not the absence of `docs/user/`: a project that deleted the folder on purpose, or turned
the feature off after taking it, would otherwise get it back and be filed the items
again on every later update.

**Alternatives considered:** a sweep on every update, which the developer did not ask
for (they asked for one-off items) and which would file items again for paths a project
chose to keep; filing nothing and only documenting the move, which leaves a project with
two ways to deliver its documentation, where the developer asked that adoption leave one.

**Consequences:** A project that turns `migration` off after taking the release, or
keeps a path an item named, simply drops the item; nothing asks again. A project that
skipped this release and takes a later one still gets the adoption on that take, since
its added list then includes `user-docs.mjs`. Built by the backlog item
`product-docs-are-published-per-release`.

## FW-111: The end-to-end stage's evidence is kept on every run, not only on a failing one

**Covers:** end-to-end, artifacts, run summary, GitHub Actions, storage

**Context:** FW-074 kept `end-to-end-evidence/` only when the deployed end-to-end
job failed, and the runner-side end-to-end job did not keep it at all: evidence was
for troubleshooting. A check of how a screen looks needs evidence exactly when the
run passes; in one adopting project, screenshots of each changed screen beside the
main branch's had to borrow the coverage folder, which is kept on every run.

**Decision:** Both end-to-end jobs upload `end-to-end-evidence/` as the artifact
`end-to-end-evidence` on every run that was not cancelled, for 7 days, uploading
nothing for an absent or empty folder, and write one line on the run's summary
linking the artifact when there is one. A stage lists its files on the summary by
appending Markdown to `$GITHUB_STEP_SUMMARY`. The operator guide says that evidence
kept from passing runs counts against the repository's Actions storage, so a stage
writes there only what a person will look at.

**Alternatives considered:** a second folder for evidence kept on passing runs,
which gives a stage two places to choose between for no gain; a setting to keep
evidence on passing runs, which nothing asks for and which hides the storage cost
behind a switch; listing the folder's files from the workflow, which would print
every log a failing run kept, when the stage knows which files a person needs.

**Consequences:** A stage that already writes logs to the folder on every run now
has them kept on passing runs too, and pays their storage; it should write them only
on failure. Built by the backlog item `end-to-end-evidence-on-every-run`.

**Amended 2026-12-24 by `one-test-run-can-replace-a-projects-own`:** the one-test run
(FW-100) uploads and links the evidence in the same way, and its storage counts the same.

**Amended 2026-12-30 by `evidence-is-searched-before-it-is-uploaded`:** the folder is
uploaded only once a search has found no secret in it (FW-159), so a run that was not
cancelled can also end with nothing uploaded, and the operator guide no longer suggests a
trace.

## FW-112: A releasing project's tags are protected by a ruleset that blocks moving them, and the host step checks it

**Covers:** release, tag ruleset, GitHub, bootstrap, update

**Context:** The ruleset setup offers covers only the main branch, so in a set-up
project anyone with write access, or a workflow run holding `contents: write`, can
point a released `vX.Y.Z` tag at other code. Tropis protects its own tags with a
ruleset; set-up projects got nothing. Raised by an adopter's upstream flush, and taken
up as the backlog item `release-tags-cannot-move`.

**Decision:** Setup installs `.tropis/templates/release-tag-ruleset.json`, a tag
ruleset on `refs/tags/v*` that blocks `update` only, with the repository admin role
(`actor_id` 5) as the only bypass, mode `always`; bootstrap and `/update` print the
command that applies it, for the developer to run. A releasing project is one whose
repository on GitHub holds a `vX.Y.Z` tag, the framework's own definition of a
release. Its tags are protected when an active tag ruleset with an `update` rule
includes the highest release tag's ref and does not exclude it, rulesets from an
organisation included. The pipeline's `host` step fails an unprotected releasing
project, as it fails a main branch without its ruleset; an `ungated` reason still
returns before any GitHub call. When GitHub cannot be asked about tags or rulesets,
the step says it could not tell and does not fail on that account.

**Alternatives considered:** blocking deletion too, which would break the promote
pipeline's rollback, since it deletes the tag with the Actions token; a bypass for
GitHub Actions, which would let every workflow run, a pull request's included, move a
tag; detecting a releasing project from `/release`'s presence, which says nothing,
since every project has it installed; failing on an unreadable answer, which would
turn every releasing project red with nothing to fix if the pipeline's token cannot
list rulesets, a permission GitHub does not document.

**Consequences:** A project that has released fails its `host` step from this release
until the developer applies the tag ruleset, or one of their own that blocks updating
the highest release tag. A project with no release yet is not checked. Creating and
deleting a tag stay open to anyone with write access; only moving one is closed. Built
by the backlog item `release-tags-cannot-move`.

## FW-113: A failing pipeline command annotates the run with what it said, and stages annotate their own findings

**Covers:** annotations, pipeline.mjs, GitHub Actions, cloud session, stderr

**Context:** A Claude Code cloud session may not read an Actions job's log, while a
run's check runs and their annotations stay readable. `pipeline.mjs` wrote its own
failures only to the log, said nothing when a stage script exited non-zero, and
said why the gate held a deploy only in the step summary. An adopting project
diagnosed a lint failure only once its stage emitted an annotation.

**Decision:** In GitHub Actions, `pipeline.mjs` keeps what it writes to stderr itself
and, when the command exits non-zero, writes one `::error` annotation titled with the
command, carrying that text with its newlines encoded. The annotation goes to stderr,
which the runner reads for workflow commands as it does stdout, because the workflow
captures stdout into variables and `$GITHUB_OUTPUT`. A failed stage script and a held
deploy each get a stderr line of their own, so the annotation names them. A stage's
own output is not kept: the operator guide asks stage scripts to annotate their
findings, and the tests rule asks for a test reporter that annotates failures.

**Alternatives considered:** an annotation at each of the script's stderr call
sites, which touches every command and can miss one; writing annotations to stdout,
which would corrupt captured outputs; keeping a stage script's own output in the
annotation, which duplicates the log into a field GitHub truncates and leaves the
stage's findings unstructured.

**Consequences:** Outside GitHub Actions only the two new stderr lines change. A
project whose stage scripts do not annotate still gets which script failed and its
status. Built by the backlog item `stage-failures-are-annotated`.
## FW-114: Shipping a backlog item closes the issues it names, and the pipeline refuses a pull request that does not

**Covers:** issues, closing-issues.mjs, Closes lines, idea, feature, plan job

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
## FW-115: A production dependency's licence is checked against the product's own list, and a generated file credits each

**Covers:** licences, dependency-licences.mjs, third-party notices, package-lock.json, guards

**Date:** 2026-12-12 · **Status:** Accepted; built by the backlog item
`dependency-licences-are-checked`, raised by first-adopter's upstream flush from its
queue entry of 2026-10-27.

**Context:** A project whose product is closed-source learns at build time, not in a
procurement review, that a dependency's licence would oblige it to publish its source.
No check read a licence, so such a dependency reached the main branch with nothing
objecting, and the attribution permissive licences require (MIT, for one, requires its
copyright and permission notice in every copy) was met only when a bundler happened to
keep library banners.

**Decision:** `.tropis/scripts/dependency-licences.mjs`, run by the installed guard
`.tropis/guards/dependency-licences.test.js` in the framework stage, checks every
production dependency of the project's npm lock files against the product's list, and
`npm --prefix .tropis run notices` writes `THIRD-PARTY-NOTICES.md`.

- **Licences are read from npm lock files, not from the installed tree.** A lock file of
  version 2 or 3 records, for each package, its version, its declared licence and
  whether it is development-only. The framework stage installs only `.tropis/`'s own
  packages, so reading the lock file lets the check run there on every pipeline run at
  no extra cost.
- **The notices file is generated from the installed tree**, because licence text is
  not in the lock file.
- **The guard compares what the notices file credits — each package's name, version and
  licence — with the lock files**, not the licence text. A version published to npm
  never changes, so the same name and version mean the same licence text.
- **Optional packages are credited without their licence text.** npm installs only the
  one for the current platform, so copying their text would make the file differ
  between machines.
- **The allowed list is the product's file at the repository root**,
  `allowed-licences.yaml`, beside `THIRD-PARTY-NOTICES.md`. It is not a framework
  setting under FW-045: it holds the product's own decisions, and an update never
  writes to it. Setup ships a template into `.tropis/templates/` and writes nothing at
  the root; a project adopts the check by writing the file. Without it, nothing is
  checked.
- **A new shipped rule, `dependencies`**, delivered for package manifests, lock files,
  the allowed list and the notices file, carries the check and says an agent never adds
  to the list.
- **Lock files are found by walking the tree**, skipping `node_modules` and every folder
  whose name starts with a dot. Not with git: the self-check's export has no `.git`.
- **A licence expression is read as SPDX writes it**: `A OR B` is allowed when either
  side is, `A AND B` when both are, `AND` binding tighter than `OR`, parentheses
  grouping, and `X WITH Y` one identifier. Identifiers compare without regard to case.

**Alternatives considered:** a licence-checking package, such as `license-checker`,
which adds a dependency and reads the installed tree the framework stage does not have;
installing the product's dependencies in the framework stage to compare the full text,
which costs an install on every pipeline run for a difference a published version
cannot have; reading lock files other than npm's (`yarn.lock`, `pnpm-lock.yaml`), which
no project using Tropis has; listing permissive licences in the shipped template, when
which licences a product may ship is the developer's decision, so the template lists
none and every dependency fails until the developer chooses.

**Consequences:** A project is checked only once it writes its list. The framework stage
needs no install of the product's dependencies. A change to a lock file needs the notices
regenerated with the dependencies installed. A lock file other than npm's is not read.

## FW-116: A command the developer asks for lists their words in when_to_use, and this repository probes them before each release

**Covers:** commands, trigger probes, trigger-probe.mjs, release, skills

**Date:** 2026-12-13 · **Status:** Accepted; built by the backlog item
`plain-english-requests-reach-the-right-command`, asked for by the developer.

**Context:** The developer drives Tropis in plain words from a chat, not by typing
slash commands. Claude Code starts a command whose description and `when_to_use` match
a request, but every Tropis command had only a one-line description, so which command a
request started was the model's guess, and nothing measured it.

**Decision:** each command the developer starts by asking lists, in one `when_to_use`
line, the phrasings the developer says; the others are named in the probe's
`NOT_PROBED` with why, and its `check` fails a command that is neither. Before each
release, this repository's `/release` runs `.github/scripts/trigger-probe.mjs run`,
which sends every phrasing to a fresh agent in a project set up from the checkout and
records in docs/trigger-probes.md, this repository's own file, how many started the
command they name.

- **The phrasings live only in the command files**, so the words the agent is offered
  and the words the probe sends are one list.
- **Rejected: a prompt hook that routes phrases.** It can add context but not start a
  command, and it would run on every prompt of every project.
- **Rejected for now: moving the commands to the skills format.** It would bring only
  supporting files to Claude Code, and the framework supports one agent tool. It is the
  obvious move if another tool that reads skills is ever supported.
- **The probe is not shipped.** It measures the framework's own commands; a project
  receives the phrasings with its commands.
- **The agent runs with its whole tool set and three turns.** Taking tools away would
  leave starting a command as its only move and overstate the hits.

## FW-117: A changed test is replayed against the new code, and a record whose old test passes is refused

**Covers:** test marks, replay-tests.mjs, review record, worktree, plan

**Date:** 2026-12-13 · **Status:** Accepted; built by the backlog item
`a-changed-test-is-replayed`.

**Context:** FW-099 made a plan declare each existing test it edits, and say of a
`**changes**` row which expectation stops holding and what allows it. That made the
claim visible but did not observe it: a test loosened until it passes, or changed when
the code already satisfied the old expectation, reads exactly like a test whose
expectation really moved. The one observation that tells them apart is running the old
test on the new code: if it still passes, nothing it expected moved.

**Decision:** `.tropis/scripts/replay-tests.mjs <plan>` replays each `**changes**`
test, and the review-record check reads its result lines.

- **The replay runs the committed `HEAD` in a throwaway worktree, never in the plan's
  checkout.** For each test it adds a detached worktree of `HEAD` under the operating
  system's temporary folder, writes the test's `origin/main` content there, commits it
  as a throwaway commit so a stage that reads committed content sees it, runs the stage
  and removes the worktree. The plan's checkout — its files, index, `HEAD`, branches,
  stash and worktree list — is never written; uncommitted changes there are not
  replayed, and the script warns when there are any. One worktree per test, so each old
  test runs against the branch's code with every other test as the branch has it.
- **Through the unit stage, one file at a time.** It runs `pipeline.mjs run unit --file
  <path>`, which now accepts `--file` for the unit stage as for end-to-end and passes
  `TROPIS_TEST_FILE` to `pipeline/unit.sh`. The selection and `TROPIS_PACKAGES_READY`
  are removed from the inherited environment, so each fresh worktree's packages are
  installed by `pipeline/install.sh` where the project has one.
- **Only `**changes**` rows are replayed.** An `**adapts**` test moves no expectation,
  and a `**deletes**` test has nothing on the branch to run against.
- **The review-record check reads the result lines.** For each `**changes**` test of a
  plan with a Tests changed section, a section quoting `` replay `<path>`: passes `` is
  refused whatever the plan's date, and one with no `` replay `<path>`: fails `` is
  refused for a plan whose file name is dated from 2026-12-14, or undated.

**Alternatives considered:** swapping the old test into the plan's own checkout and
restoring it afterwards, which a crash or interrupt leaves changed, and which a stage
that reads committed content would not see; reading the test to run only the changed
case, which needs a parser per test language when the backlog item asks that the test
not be read; replaying `**deletes**` rows, which have nothing on the branch to run
against; requiring a replay line in every record, when eight merged plans were reviewed
before the replay existed.

**Consequences:** A unit stage that ignores `TROPIS_TEST_FILE` replays through its whole
suite, which still answers the question, slower. A stage that needs packages installs
them in each throwaway worktree through `pipeline/install.sh`. Uncommitted work is not
replayed. This repository's own `pipeline/unit.sh` runs one guard with
`check-blueprint.sh --guard` when `TROPIS_TEST_FILE` names one.

**Amended 2026-12-18:** a project owes replay lines from the day it took the release that
brings the replay, which the take records as `replayFrom` in `.tropis/installed.json` and
later takes keep; without that day, from 2026-12-14. A project that took it later had
merged plans reviewed before the script existed there, which it cannot replay once the
main branch holds the new test. Raised by an adopter taking v0.16.0 from v0.14.0. Reading
the day from git history was rejected: a shallow clone gives the wrong day, and the
self-check's export has none.

**Amended 2026-12-20:** the replay runs through the unit stage only a test the unit
stage runs. A project lists the tests of its sanity, integration and end-to-end stages
in a pattern list per stage in its pipeline folder, named for the stage and ending
`-tests.txt`, in the syntax of the prose list; a test no list matches is the unit
stage's. For a `**changes**` test of another stage the replay runs nothing and prints
`` replay `<path>`: not replayable here ``, and the review-record check accepts that
line only for a test a list matches, and only beside `` run `<path>`: fails — `` and
the address or id of a run of that stage in which the old test failed on the new code.
A quoted replay that passed is refused for any test, as before, and a quoted replay
that failed is accepted for any test, so records merged before this stand. Raised by an
adopter whose unit runner never loads a browser test: the stage exited 0 without running
the old test, the replay reported a pass, and the record could be accepted only by
quoting a failure nobody had observed. Rejected: a fixed list of folders or file names,
which is wrong for the next project; asking the unit stage's script whether it runs a
file, which every project's script would have to answer; replaying through the
end-to-end stage, which needs a deployed environment the replay cannot make.

**Amended 2026-12-24** — the pattern list of end-to-end tests now also says which files a
pull request can choose among; FW-153.

## FW-118: A project keeps its repository on any git host; what needs GitHub is listed

**Covers:** GitHub, GitLab, merge block, bootstrap, workflow, host support

**Date:** 2026-12-13 · **Status:** Accepted; built by the backlog item
`project-chooses-its-repository-host`, its criteria narrowed at claim to a host-neutral
core.

**Context:** The backlog item was shaped on 2026-10-17, when three places assumed
GitHub: the workflow's merge command, the merge-time reminder (a hook keyed on
`gh pr merge`) and `/next`'s list of open pull requests. Since then Tropis built more on
GitHub: its gated main branch, auto-merge, the merge token's staleness check, the
paperwork queue's pull request, `main-status.mjs` and the pipeline. The criteria as
shaped — `gh` named only by the commands that send changes back to the framework, and a
wiring file for each host — would have needed all of that rebuilt for a second host,
over several plans, with no GitLab project to test against.

**Decision:** the workflow's core works on any git host, and every part that still
needs GitHub is listed.

- **The merge step names no host.** *Merge and clean up* describes the sequence, and its
  commands sit in a project-owned `merge` block of the workflow document, GitHub's by
  default, which updates keep. `/bootstrap`'s Stage 3b writes the block from the
  host's answer: GitHub's as shipped, GitLab's with `glab mr merge`, or, where the host
  has no command-line tool, an instruction to merge on the website. GitHub's gate,
  auto-merge and cloud-session route sit under *On GitHub*.
- **The merge reminder fires when a plan's branch takes the merge token**, which every
  merge runs first, on every host and from every session, so it fires where the merge
  itself happens in a browser. It fires only for a holder on `plan/`: a claim and the
  paperwork queue take the token too, and "what did this plan teach" is wrong for them.
  The hook's `if` in the settings is gone; the script decides alone.
- **`/next` lists the plan branches on `origin` through `git ls-remote`**, and asks GitHub
  for no pull requests.
- **The prerequisite check requires git and calls `gh` optional**, needed on GitHub and
  by `/flush-upstream`.
- **The list is a guard**, `guards/host-neutral.test.js`: each shipped file that names
  `gh` is listed with what it needs GitHub for and what happens elsewhere, a file naming
  it unlisted fails, and an entry that no longer names it fails too.

**Alternatives considered:** keeping `gh pr merge` as a second trigger for the reminder,
which double-fires on GitHub and adds nothing the take does not; a `"host"` key in
`.tropis/project.json`, which nothing would read, since the block holds the commands and
the scripts that need GitHub already tell it from `origin`'s address; a GitLab CI
wiring file written here untested; triggering the reminder on removing the plan's
worktree or deleting its local branch, which a cloud session does not do before its
pull request merges itself.

**Consequences:** A GitLab project gets the core workflow but no pipeline wiring until
the idea `pipeline-runs-on-gitlab` is built; there, and on any host other than GitHub,
`main-status.mjs` says it could not tell, and the project's own CI and host settings
stand in for the gate. A project on another host replaces the `merge` block's commands
once, by hand or through `/bootstrap`. A new use of `gh` in a shipped file must be
listed with its reason before it can merge.

## FW-119: The user documentation is served from a path the project sets

**Covers:** user documentation, project.json, userDocs, VitePress, settings

**Date:** 2026-12-13 · **Status:** Accepted; built by the backlog item
`tropis-releases-publish-its-user-docs`.

**Context:** FW-108 and FW-109 build a project's `docs/user/` into one folder per
version and hand it to the project's own upload script. Every path the build and the
shipped theme wrote assumed the site sits at its domain's root: the VitePress bases
`/<version>/` and `/latest/`, the `index.html` redirect, `/versions.json`, the version
picker and the newer-version link. A GitHub Pages project site, where Tropis publishes
its own documentation, is served under `/<repository>/`, so every one of those paths
pointed outside it.

**Decision:** the path is a project setting, `"userDocs": { "root": "/<path>/" }` in
`.tropis/project.json`, `/` by default. It starts and ends with `/`, holds only letters,
digits, `.`, `_`, `~`, `-` and `/`, and has no `.` or `..` segment; the build refuses
anything else, as it refuses a bad `off`. The build prefixes the version folders,
`latest/` and the `index.html` redirect with it, and passes it to the theme as
`themeConfig.tropisRoot`, which prefixes `versions.json`, the picker and the
newer-version link and redirect. A preview is served at `/` whatever the setting.

**Alternatives considered:** an input of `tropis-docs.yml`, which every caller would
have to pass, and which a build or preview run by hand would not see; links relative to
the page, which VitePress's `base` does not support across version folders.

**Consequences:** one key. An installed release before the one that reads it ignores
it, so this repository's release job publishes only once a release carrying it is
installed: its last step checks that the installed `user-docs.mjs` reads the configured
root, and otherwise says in the run's summary why the documentation was not built.

## FW-120: A project's test strategy is one page, and every plan names its test levels from it

**Covers:** test strategy, test-strategy.md, planning rule, covers tags, stages

**Date:** 2026-12-16 · **Status:** Accepted; built by the backlog item
`test-strategy-page-is-drafted`.

**Context:** the entry template has told agents since its first version to read
`docs/playbooks/test-strategy.md` before writing tests, and nothing created it. Which
tests a change owed was decided by whoever wrote them, after the plan. In one project
the answer was spread over the entry file, the decision record and a test folder's
README; another project set up with Tropis wrote the page by hand, with a planning rule
addition, and it worked well.

**Decision:** Tropis ships `templates/test-strategy.md`, installed as
`.tropis/templates/test-strategy.md`: principles (each boundary tested once, in the
cheapest place that can see it; outside services checked on a schedule, never blocking a
merge; nothing retried; no paid calls; a fixed defect gets a test at the lowest level
that would have caught it), a table of the test levels with what each proves, when it
runs, whether it blocks a merge and where its tests live, a table of kinds of change
against the levels each needs, where tests and test data live, and what is deliberately
not covered. Its levels are FW-082's, `sanity`, `unit`, `integration`, `end-to-end` and
`by hand`, and a guard reads them from the coverage code. Setup copies it to
`docs/playbooks/test-strategy.md` after the pipeline and drafts each level's row from
the project's stage scripts, and the developer confirms or corrects each row and what is
not covered. `/update` offers the same once, on the take whose Added list carries the
template, to a project without the page. The planning rule has every plan carry
`## Test levels`, naming each level its change needs from the page, with a reason for
one the page calls for and the plan leaves out.

**Alternatives considered:** a script that writes the page, which cannot know what a
stage proves or what the project leaves untested; the strategy inside `AGENTS.md`, which
every session loads; a page per level; a refusal in the plan check for a plan without
`## Test levels`, which would turn every plan in flight red on the release that brings
the rule, for a section a planning session is told about by the rule it reads.

**Consequences:** a project set up before this release has the page only if the
developer says yes to the offer or copies the template. Nothing checks that a plan
carries the section, or that the page stays true when a stage changes; the page's own
comment and the operator guide say to change it in the same plan.

## FW-121: A missing review record holds the gate, and the code stages still run

**Covers:** review record, gate, pipeline.mjs, framework stage, handover report

**Date:** 2026-12-16 · **Status:** Accepted; built by the backlog item
`code-stages-run-before-the-review-record`. Amends FW-096's consequences.

**Decision:** The pipeline's framework step runs `pipeline.mjs run framework --output`.
The review-record check then leaves out a plan that has a handover report and no review
record; the step names each such plan in its `review-record` output, the code stages run
as if the framework checks had passed, and the gate holds the run, naming each plan, on
the summary and in its log. Every other framework finding fails the step and stops the
code stages as before. Run without `--output` — locally, by another host, or by the
deploy to staging — the check fails on a missing record as before.

**Context:** Under parent review the record is written after the code is reviewed, so
a pull request opened with the handover ran nothing but the framework checks and ended
red having tested nothing. Projects worked around it by committing the handover last.

**Alternatives considered:** a second framework job run after the code stages, which
bills a job on every run; dropping the check from pull requests, which lets a plan merge
without its record; and having the gate read the plan files itself, which ties the gate
to a checkout and to the review-record logic.

**Consequences:** A pull request opened before its review record shows its code stages'
real results and a red gate naming the plan. The run held only for the record does not
count as passed, so the push that adds the record runs the code stages again.
## FW-122: A verification entry is a file of its own

**Covers:** verification log, manual check, docs/verification, slugs, merge conflicts

**Date:** 2026-12-16 · **Status:** Accepted; built by the backlog item
`verification-log-entries-do-not-collide`.

**Context:** every check done by hand was an entry in one newest-first log, and each plan
inserted its entry at the top of it, so every pair of plans built at the same time wrote
the same lines. In one project eight pull requests merged in a day, and every second
rebase conflicted there, resolved by hand.

**Decision:** each entry is a file of its own, `docs/verification/<YYYY-MM-DD>-<slug>.md`:
the entry's date (`undated` without one) and a slug of its subject, the heading after
`— ` without the kinds in brackets, lower case, each run of characters other than `a-z`
and `0-9` made one `-`, trimmed, cut to 60 characters and trimmed again, `entry` when
empty, with `-2`, `-3` before `.md` when the name is taken. The file holds the entry as
the log did, later rounds included. `docs/verification/README.md` holds the intro and the
entry template and is never an entry. An update moves a project's existing log once: each
entry to its file, never overwriting one, the README from the template unless one
exists, the log deleted and the move reported. Until a project has taken that update,
its log counts among the files every plan touches: a rebase conflict there is resolved
mechanically, keeping both sides' entries. The update also rewrites the backticked old
path in the text the project owns (a command's fill-ins, each rule addition, `AGENTS.md`),
because a fill-in keeps the project's words and the old path would leave the project's
framework check failing on a file the move deleted.

**Alternatives considered:** an append-only log, rejected because two branches appending
at the end of one file conflict in git too; keeping the one file and resolving its
conflicts mechanically, kept only as the interim until the update moves it.

**Consequences:** the board's by-hand level reads the folder and an unmoved log, and
`/manual-check` and `/release` find entries in both. This repository keeps its own log
until it installs a release carrying the move, and its candidate try writes the log until
the folder exists.
## FW-123: A push run after a draft is marked ready creates its environment, and a head no run tests is reported

**Covers:** drafts, branch environment, main-status.mjs, ready_for_review, pipeline

**Date:** 2026-12-16 · **Status:** Accepted; built by the backlog item
`ready-right-after-a-push-is-not-lost`. Amends FW-094's walk and FW-103's ready sequence.

**Context:** An agent that pushed to a draft and marked it ready a few seconds later got,
in one project, sometimes no run on the head, sometimes two runs on one head about 40
seconds apart, and once a run whose end-to-end stage failed for want of an environment.
GitHub may deliver the mark before the push has moved the head, so the ready run tests
the commit before and the push's run, whose payload says draft, skips every job. Or the
push's payload already says ready, so both runs test the head. A push run decides the
environment through FW-094's walk, which read a draft's run, completed and skipped, as a
run that had decided the environment existed.

**Decision:** `cancelledCreateDecision` treats a run concluded `skipped` as it treats a
cancelled or unfinished one: it says nothing, and the next older run is asked. A push run
whose earlier runs are all a draft's therefore creates the environment.
`main-status.mjs --pull-request` lists the pipeline's runs on the head of a pull request
that is not a draft, not behind, and whose check runs are all skipped or absent; when
none is unfinished or concluded otherwise for `--no-run-after` seconds (180 by default),
it stops with exit 4 and says to convert the pull request to a draft and mark it ready
again. The workflow's ready sequence waits until the push's own run shows before marking
the pull request ready.

**Alternatives considered:** reading the live draft state in the plan step (the plan job
does not start on a draft's payload, and starting it to ask would bill a job per draft
push, FW-103's cost); one concurrency group for `synchronize` and `ready_for_review`
(FW-094 rejected it: a pending ready run would be replaced by a newer one); creating the
environment on every push of a ready pull request (FW-079's saving undone); keying the
stall on `mergeable_state` (a head whose only gate is a draft's skipped one reads
`clean`).

**Consequences:** Two runs on one head still happen when the push's payload already says
ready; the workflow's wait avoids it, and the fixes reach a project only when it
installs the release, so the wait stays. Both runs may then create the environment,
which `create.sh` must already survive. The walk asks at most ten runs, so a draft with
more than ten pushes since the environment was created creates it again. The stall check
costs one `gh run list` call per poll, only in the stuck shape.

## FW-124: The user documentation takes a project stylesheet, a description and a link preview, and the notes start at the first release

**Covers:** user documentation, theme.css, release notes, skeleton, sidebar, VitePress

**Date:** 2026-12-17 · **Status:** Accepted; built by the backlog items
`published-notes-drop-the-maintainer-intro`, `user-docs-list-install-before-getting-started`,
`user-docs-take-a-project-stylesheet` and `user-docs-have-a-description-and-link-preview`
(plan `2026-12-17-user-docs-polish`). Amends FW-108 (the shipped theme takes no project
styles) and FW-119 (the settings under `userDocs`).

**Context:** One adopter's first published documentation showed four things that read as
unfinished: the release notes page opened with the maintainer's introduction, the sidebar
listed Getting started before Install, a project could not style its own screenshots
without editing the shipped theme, which an update replaces, and a link to the site
previewed with VitePress's default description and no picture.

**Decision:** (1) The notes page keeps the notes file's first-level title and starts at
the first `## ` heading outside a code fence; a file with no such heading left is
published whole. (2) The skeleton, and so the sidebar, lists Install before Getting
started. (3) The project's stylesheet is docs/user/theme.css, the project's own file
beside its pages: when present, the generated theme entry imports its staged copy before
re-exporting the shipped theme, and without it the entry is unchanged. (4) Three
settings join `userDocs`: `description` (one sentence), `image` (an address, or a path
under docs/user/public/) and `address` (where the site's root is published, whose path
equals `root`); the build refuses a wrong value as it refuses a bad `root`. (5) Every
page carries the description as its meta description and Open Graph and Twitter card
tags; a path picture is made absolute from `address` and the build's base, the version's
own folder, where VitePress copies docs/user/public/, and writes no tag without
`address`; the preview, served at `/`, writes none. (6) `build` and `preview` warn on
stderr, and under GitHub Actions as an annotation, while a setting or the picture's file
is missing, and do not fail. (7) Setup and the update ask for the description, picture
and address, write the answers into `userDocs`, and leave out what cannot be given yet;
the update asks again on a later update while the keys stay unset.

**Alternatives considered:** a stylesheet under `.tropis/docs-site/`, which an update
replaces; deriving the address from the git remote, which names no host-independent
site; failing the build while the settings are unset, which would break every project on
taking the release; recording a refusal to answer in a fourth key, for a warning that
already says the same every release.

**Consequences:** the new keys are ignored by an installed release before this one, so a
project may write them first. A `theme.css` is published only where a page or the theme
imports it. Projects that never set the keys get one warning line per build.

**Amended 2026-12-22 — the page at the site's root previews too.** `build` wrote the
root `index.html` as a bare refresh titled Documentation, and chat and search crawlers
read it without following the refresh, so the bare address previewed with nothing. It now
copies the title, meta description, Open Graph and Twitter card tags of the newest
version's built home page, names that page as canonical, and still opens it at once.

## FW-125: A project's architecture page is prose for what lasts and generated regions for what exists, checked by an installed guard

**Covers:** architecture document, doc closeout, modules, permissions, decision record

**Date:** 2026-12-17 · **Status:** Accepted; built by the backlog item
`architecture-page-stays-true` (plan `2026-12-17-architecture-page-stays-true`). Gives
the document the doc-closeout row "changed module boundaries or data flow" names a
shape, following the loop in the documentation architecture.

**Context:** The workflow sends a change to module boundaries or data flow to "the
architecture document, diagrams included", but Tropis gave the document no shape and
nothing kept it true. One adopter built a page with a generator, a guard and an area
rule, and its developer reviewed it; its Mermaid diagrams' HTML labels were seen cut off
on GitHub.

**Decision:** (1) The page is docs/architecture.md: hand-written sections for the
layers, the main flows, who the product calls the platform as, the path from a commit
to a running site and pointers into the decision record, then one region per kind of
thing that exists (modules, permissions, storage, interfaces, outside APIs, libraries,
source units, workflows), each between `<!-- generated: <name> begin -->` and
`<!-- generated: <name> end -->`. (2) The project's own generator is
pipeline/architecture.mjs, started from a shipped skeleton: `sources`, `read(root)`, the
only part that reads files, and a pure `render(facts)`. (3) The shipped
`.tropis/scripts/architecture.mjs write`, run as `npm --prefix .tropis run architecture`,
rewrites every region and nothing else. (4) An installed guard fails on a region that
differs from a fresh render, a backticked path in the prose that does not exist, a
decision id whose prefix the decision records use but whose number none holds, a diagram
off the shared palette or with HTML labels, an architecture rule area that leaves out
what the generator reads, and a page under docs/user/ carrying regions. A page with no
regions is not checked. (5) One palette of six light fills with darker strokes and
near-black text, each node carrying its class; every flowchart sets `htmlLabels` false at the top level
and under `flowchart`: Mermaid 11.17.2 read only the top-level key in a headless render,
where the `flowchart` key alone still drew HTML labels.
(6) A shipped area rule, `architecture`, defaults to the page and the generator; setup
adds the generator's sources. (7) Setup drafts the page and the generator; the update
that brings the template offers once.

**Alternatives considered:** a fixed generator shipped for every stack, which no stack
fits; the generator under `.tropis/`, which an update replaces; a Mermaid theme, which
GitHub overrides; checking only that regions exist, which keeps the lists from rotting
no better than prose; publishing the page with the user documentation, which is public.

**Consequences:** a project's page is checked from the moment it carries a region, and
a dependency or workflow added without regenerating the page fails the framework stage.
Decision ids are checked only for prefixes the project's records use, and paths only
when written in backticks.

## FW-126: A project's tests are listed against what its code exposes, and the build says when they part

**Covers:** coverage, test-coverage.yaml, endpoints, screens, journeys, guards

**Date:** 2026-12-17 · **Status:** Accepted; built by the backlog item
`new-work-stays-on-the-test-strategy` (plan `2026-12-17-new-work-stays-on-the-test-strategy`).
Extends FW-120 (a project's test strategy is one page).

**Context:** FW-120 gave each project one test strategy page, and every plan names its
test levels from it. Nothing said when a new endpoint, screen or source file joined no
test: it did only if someone remembered. first-adopter built three guards of its own
for this and uses them.

**Decision:** A project that keeps docs/playbooks/test-coverage.yaml lists its
outside endpoints, its screens with their journeys and its source paths there, each
marked automated (naming the test), manual (why), planned (an unshipped backlog item)
or, for a source path, none (why it cannot affect the product's output). An installed
guard compares the file with what readers find and fails on any difference, naming
the entry to add or remove. Tropis reads the source paths itself, from the files git
tracks, matched by pattern with the first matching entry winning; the endpoint and
screen readers are commands the project names in `.tropis/project.json`, printing
one id per line, and an unnamed one is skipped and said once.

**Alternatives considered:** Tropis shipping endpoint and screen readers for given
frameworks, which would tie the framework to stacks; listing every tracked file one
by one, which no project would keep up; a warning instead of a failure, which is
what nobody reads.

**Consequences:** The check is opt-in by the file: setup does not create it, since an
empty file would fail on every tracked file of a new project. A reader is a shell
command rather than a module so a project in any language can write one. A path
marked `none` is the project's own claim; nothing checks that it really cannot affect
the output.

## FW-127: The workflow carries instructions and mechanisms, and its stories live with the decisions they justify

**Covers:** workflow, context size, background page, incidents, provenance, guards

**Date:** 2026-12-20 · **Status:** Accepted; built by the backlog item
`workflow-keeps-only-instructions`.

**Decision:** `framework/workflow.md`, which every session loads whole, keeps every
instruction and the mechanism behind it: what goes wrong, and how, when the step is
skipped. What happened once (a date, a project, a count from one incident, who found
it), how a clause came to be written, and why the text is worded as it is, live
elsewhere, word for word. A story that is the evidence for a decision of this record
sits under that decision, in a paragraph that starts *From the workflow* and names the
workflow section it left. A story that fits no decision is a section of
`framework/workflow-background.md`, installed beside the workflow and loaded by no
agent tool. The paragraph the story left ends `(Background: …)`, naming the decision or
the section; where a whole paragraph moved, a paragraph beside it carries the pointer,
and keeps in a sentence of its own whatever its neighbours leaned on. The
test is FW-054's, sentence by sentence: a sentence stays when removing it would change
what an agent does, in a case the workflow covers or in one it does not literally
cover. The workflow-background guard holds pointers and stories together.

**Evidence:** The move took 21 passages out of the workflow, about 3,500 of its 73,000
characters. The rest is instruction and mechanism by the test above, so the stories were
a smaller share than the backlog item expected. Source: none in particular; the shape
follows FW-054.

**Rejected:** Moving any instruction behind a pointer (FW-056 keeps every rule of a
session delivering a backlog item in the workflow, and the first requirement of the
rule-delivery document rules out delivery that depends on an agent choosing to read; an
attempt of 2026-12-12 that moved the fresh-agent method was refuted on both). Deleting
the stories (each is the only copy of its evidence). An incident record per workflow
section, as FW-054 keeps for rules (FW-054 kept rule incidents out of this record
because dozens of occasions that each produced a constraint would stop it being
scannable; five of the workflow's passages are evidence for three decisions already
here, and the developer chose this record for them on 2026-12-19). A ceiling on the workflow's
size (it would refuse the next instruction as readily as the next story).

**Consequences:** A session loads about a twentieth less workflow, and no story reaches
it unless it follows a pointer, which nothing asks it to do. Whether a new sentence in
the workflow is a story is judged at writing and at review; no guard can tell. A
decision entry may now end with paragraphs that are evidence, not part of the decision,
marked by how they start. A paragraph that moves whole can strand the one after it,
which still says "the two" or "this row"; neither the guard nor a check that every
sentence survived sees that, so whoever moves a story reads the paragraphs around it
as a reader who never saw it.

## FW-128: A decision is found by its title and a Covers line of topics, and a guard holds both

**Covers:** decision record, finding a decision, entry file, load table, context size, titles, topics

**Date:** 2026-12-20 · **Status:** Accepted; built by the backlog item
`decisions-are-found-by-title` (plan `2026-12-20-decisions-are-found-by-title`).

**Context:** The entry file told an agent to read this record before proposing a change
to how the framework works. The record had grown to 126 decisions and about 285 KB,
some 70,000 tokens, spent on every such proposal; an agent that skips it proposes what
was already rejected.

**Decision:** Every decision's heading says what was decided, and the first line under
it, `**Covers:**`, names three to eight topics: what the decision governs that its
title does not say, in the framework's own words for it, one name per thing across the
record. The entry files give one command that lists every title and Covers line with
its line number, about 30 KB, and say to read only the entries that bear on the change.
A guard of this repository, decision-titles, fails on a heading of another form, a
title under five words or thirty characters or opening with a word that names a kind of
change (update, fix, improve and the like), and a Covers line that is missing, not
directly under the heading, wrapped or over 160 characters, outside three to eight
topics of one to four words, or that adds fewer than two topics with a word the title
lacks. A superseded decision says so among its topics.

**Alternatives considered:** searching the record for a topic or an id alone, which
misses a decision that never uses the word: the one binding every agent to the
developer's subscription never says "tier". Moving superseded decisions to an archive,
which shrinks the record little and hides the entries that say why something was
dropped. An index file beside the record, a second copy that drifts from it. One file
per decision, which changes every citation of the record and what each project has
installed.

**Consequences:** The guard checks shape only. It cannot tell a telling title from a
long vague one or a right topic from a wrong one, so a new decision's title and topics
are read at review. The Covers line stays on one line whatever the wrap width. A
project's own decision record is not checked: the capture command asks for the same
shape there, and the project's entry file is its own to change.

## FW-129: The backlog board is the page alone, and carries each criterion's test levels

**Covers:** backlog board, BOARD.md, test coverage, git hooks, update, generated documents

**Date:** 2026-12-20 · **Status:** Accepted; built by the backlog item
`board-has-no-markdown-file`. Amends FW-085.

**Context:** FW-085 made the board a generated Markdown file, docs/backlog-board/BOARD.md,
committed on the main branch and rebuilt by a pre-commit hook. In this repository the file
was 250 KB, changed by 33 commits on the main branch between 2026-12-12 and 2026-12-19,
and conflicted on most rebases of plans built in parallel. The developer no longer wants
a board readable on the host. The file was also the only place a criterion's test levels
showed, and a shipped backlog item promises that a criterion nothing covers reads as a
gap.

**Decision:** The board is one page, docs/backlog-board/index.html, built on demand and
never committed. The build writes the page and nothing else; it accepts `--page-only`
and `--file-only` and ignores both, so a line a project added to a hook of its own keeps
working. The Markdown renderer, its guards, the `board-file` guard and its defect fixture
go. The page carries, for every backlog item, closed ones included, its acceptance
criteria with the test levels covering each, read from the covers tags and the passed
verification entries as the coverage figures are; a criterion nothing covers reads `gap`
on a building or shipped item and `—` on any other; the masthead says how many criteria
of building and shipped items are covered and how many are gaps; each closed item opens
in place to its criteria. The install writes only the four hooks after a commit, merge,
checkout and rebase, which rebuild the page; it deletes a `pre-commit` hook it wrote in
an earlier release, and names a project's own one that still runs the old build line. An
update deletes docs/backlog-board/BOARD.md from a project that has it and says so, its
next steps no longer ask for a board build before the checks, and the version check no
longer builds the file around the suite.

**Rejected:** Keeping the file and resolving its conflicts mechanically, as FW-085 did:
the cost is paid on every rebase of every plan. Dropping the coverage with the file: it
withdraws a shipped promise.

**Consequences:** The board is read where it is built, in a clone; nothing shows it on
the host. Plans no longer list the board among the files every plan touches. A project
that has not taken the release keeps its file and its check until it does.

## FW-130: A rule file keeps to a word budget, checked where this repository's release is tagged

**Covers:** rule files, word budget, context size, release job, tidy-up pass, rule trials, removing an instruction

**Date:** 2026-12-20 · **Status:** Accepted

**Decision:** Every file directly under rules/ has a word budget in
.github/rule-budgets.json, set at first to its size rounded up to the next hundred
words. The release job refuses to tag a commit in which a file is over its budget.
Before a release, this repository's `/rule-prune` brings a file back within it: one
fresh agent shortens the whole file without deleting or weakening an instruction, by
removing repeats, moving stories to the incident record and rewording; a second fresh
agent checks every change against the diff; changes it does not find sound are taken
back; and the developer accepts or refuses the result as one pull request. An
instruction is removed only when it repeats what is said elsewhere and three runs
without it, beside three with it and scored blind, show no run tripping. A budget is
raised only on the developer's word. Each pass is an entry in docs/rule-trials.md. This
supersedes FW-046: the one-clause trial and `/rule-trial` are gone.

**Evidence:** The rule files held 12,792 words on 2026-12-20 and had only grown, while
the trial removed at most one clause per release and had removed none since it began.
The spike rule-is-measured-with-and-without found that a comparison of three runs with
a clause and four without could not tell the two apart, that single runs varied more on
things the clause does not govern, and that one tidy-up pass over rules/planning.md
took out 9% of its words in 33 changes, of which an independent check found 29 sound,
one that lost something and three arguable, with two changes the pass had not listed.

**Rejected:** Checking the budget on every pull request, which would make every plan
that adds a sentence to a rule tidy the file itself, with no second agent checking.
Keeping the one-clause trial beside the budget, since one run cannot be read against
the variation the spike measured. Letting the pass remove instructions, since its own
account of what it changed was neither complete nor wholly true. Removing the only
place an instruction is given on three runs, which cannot rule out an effect that shows
once in ten. Shipping the budget to projects, since the shipped rules are trimmed here
and a project's own rules are its own.

**Consequences:** A plan that adds a rule file adds its budget, or the self-check fails.
A rule file may pass its budget between releases; the release then starts with a pass.
The check of a pass by the second agent stands as that change's fresh-agent check.
Whether the shortened rule instructs as well as the original is not measured.

## FW-131: Tropis supports Claude Code only, and keeps the seams to add another tool later

**Covers:** Cursor, generated rules, sprint launcher, projections, hook reply, update, entry file

**Date:** 2026-12-20 · **Status:** Accepted

**Decision:** Tropis is built, checked and documented for one agent tool, Claude Code.
The rule generator writes `.claude/rules/<name>.md` for each shipped rule and nothing
else: the Cursor projection of every rule, the always-applied Cursor copies of what the
root `AGENTS.md` imports, and the refusal of a glob containing a comma, which existed
for Cursor's comma-separated globs line, are removed, and the generator no longer reads
`AGENTS.md`. A project's own rule in `.claude/rules/` is still checked for its `paths:`
header, and nothing is written from it. The sprint's command-line launcher goes with
its two ways: `sprint.mjs launch`, `run` and `watch`, the ways `claude` and `cursor`,
and the script team-member-cli.mjs that ran a team member in either tool's command
line. A sprint starts team members as sessions or in the sprint session itself. The
seams stay: `AGENTS.md` is the entry file and `CLAUDE.md` imports it; the shipped rule
texts carry no header and their areas live in `.claude/rule-areas.json`;
`.tropis/scripts/projections.js` is the one place that says what the generator writes from a
source; and `.tropis/hooks/hook-reply.sh` is the one place a hook's reply shape is written. A
second tool is added by writing its files in the generator and naming them in
`projections.js`, and by writing its reply shape in `hook-reply.sh` if it needs another.
Taking the release deletes each `.mdc` file under a project's `.cursor/rules/` that
ends in the generator's hash line, removes the folders that leaves empty, and leaves a
rule file a person wrote there, and the project's own `.gitattributes` line for
`/.cursor/`. A sprint record an earlier release wrote, with the way `claude` or
`cursor` or a `launched` entry, still reads: every command treats it as a record of the
way `here`, and carries `launched` along unread. This supersedes FW-050, FW-059, FW-062
and FW-068. Plan: docs/superpowers/plans/2026-12-20-framework-supports-claude-code-only.md.

**Evidence:** The developer uses one tool, and decided on 2026-12-19 to support only
it. The second projection was maintained and tested for a tool whose documentation the
model picks refresh could no longer read, and every rule, hook comment and user page
carried a sentence for it; the launcher existed only to start a team member in the
other tool's command line.

**Rejected:** Keeping the Cursor files written but unchecked, which leaves a projection
nobody verifies looking as supported as the one that is. Deleting every file under
`.cursor/` on an update, which would take rules a person wrote there. Removing the
seams with the second tool, which would make adding one later a redesign rather than an
addition. Refusing an old sprint record, which would stop a sprint under way when the
release is taken.

**Consequences:** A plan listing a rule source must list the `.claude/rules/*.md` file
written from it in every project, not only where `.cursor/rules` exists; a project's own
rule asks for nothing. A project that used Cursor commits the deletion with the update.
The model picks keep their Cursor columns until agents-choose-their-model-without-tiers
removes the tiers.

## FW-132: Agents choose their model by one sentence, from a list of included models the framework ships

**Covers:** model choice, included models, subscriptions, dispatch, sprint team members, reviewers, tiers removed

**Date:** 2026-12-20 · **Status:** Superseded by FW-139, except that there are no tiers and
a plan carries no model. Built by the backlog item
`agents-choose-their-model-without-tiers`. Supersedes FW-018, FW-027, FW-057, FW-060,
FW-062, FW-067, FW-069 and FW-070, and FW-064's naming of the included pick. FW-053
stands whole.

**Decision:** A session chooses the model and effort for every agent it starts — a
plan's executor, a subagent, a reviewer, a probe, a sprint's team member — by one
sentence in the workflow: a smaller, faster model for mechanical work that follows an
explicit plan, the most capable one for open-ended judgement, review and planning, from
the models the developer's subscriptions include. The framework ships the list of those
models as framework/included-models.md, installed as .claude/framework/included-models.md
and replaced by every update: each model, its command-line name in each tool, and the
subscriptions that include it, most capable first. Its order is the only ranking; it
lists only models of a tool whose pages could be read. `/dispatch` checks a model and
does not choose one: `dispatch.mjs --model <name>` refuses a name the developer's
subscriptions do not include, `--models` lists those they do, and `--tier` is gone. A
plan carries no model; a plan that still has a Model tier dispatches and the field is
ignored. `sprint.mjs start` takes `--model <id>=<model>` per team member and `add`
takes `--model <model>`, kept in the sprint's record as `models`; a team member with
none agreed starts on the most capable included model. The subscriptions record stays as it was, and an update deletes a
project's docs/model-picks.md. The five tiers, the picks file and `/refresh-model-tiers`
are gone.

**Evidence:** Which subscription includes which model is a fact about the vendor, the
same in every project, read from Claude Code's model-configuration page and Anthropic's
pricing page on 2026-12-17. Cursor's pages could not be read that day or since. Every
team member started on the same model, whatever its backlog item asked of it.

**Rejected:** Choosing a team member's model from its points: tiers by another name, and
a guess about work nobody has shaped yet. A list each project keeps: the same facts in
every project, refreshed by nobody. Letting a project add a model to the list: no one
needs it yet, and a release carries a new model.

**Consequences:** A project taking this release loses its picks file and the research
command, and names no model until a subscription is recorded on the machine; the
scripts say how. A routine backlog item can get a cheaper team member when the developer
agrees one with the sprint. A model a vendor adds or moves between subscriptions reaches
projects only with a release of Tropis.

## FW-133: One list, pipeline/prose.txt, decides what is prose and what may go straight to main

**Covers:** commit hook, to-main lines, ungated main branch, project settings, operator guide, update carries a list, framework paths

**Date:** 2026-12-20 · **Status:** Accepted

**Context:** Two lists answered one question and disagreed. The commit hook held its
own project-owned regular expression of the paths that may go straight to a main branch
that is not gated, and the pipeline read `pipeline/prose.txt` to decide what is prose.
In this repository the hook let `README.md`, `RELEASES.md` and `docs/` through while
`pipeline/prose.txt` listed nothing.

**Decision:** `pipeline/prose.txt` gains a third kind of line, `to-main: <pattern>`,
naming a file a check reads, so not prose and run through every stage, that a commit
may still take straight to a main branch that is not gated. `!` lines never take a path
out of them, and they never make a path prose. `pipeline.mjs` answers through
`mayGoStraightToMain`: never under `.claude/`; otherwise a framework path, prose, or a
`to-main:` path; and `pipeline.mjs to-main` gives that answer for paths on standard
input. The commit hook loses its block and asks that command on an ungated main,
naming every path it asked about when the command cannot answer. A starter list ships
as a template. Taking the release carries a project's old block into
`pipeline/prose.txt` as `to-main:` lines, once, replaces the hook with no `.new`, and
says what it carried, what it could not read and what the list newly lets through. The
operator guide lists every file a project owns to tailor Tropis, what reads it and its
format.

**Rejected:** A second parser of the list in the hook, in shell or Python: two readers
of one format drift, which is the defect being fixed. Keeping the block and checking it
against the list with a guard: two lists still, and a regular expression cannot be
compared with patterns in general. Counting the README and the release notes as prose:
the stage that checks them would be skipped. A default built into the code for those
two files: the list would not show it. An update that only reports the old list: every
project on an ungated main would lose its reminders' exceptions until someone acted.

**Consequences:** The hook starts `node` on an ungated main. On an ungated main,
`AGENTS.md`, `CLAUDE.md` and files under `.tropis/` no longer draw the reminder, since
the pipeline counts them as framework; the instruction layer and commands under
`.claude/` still do, on every branch, and `.claude/settings.json` still does on main.
Not breaking: an update carries the old list.

## FW-134: This repository's unit-stage coverage is Node's own, so the scripts its guards start are counted

**Covers:** coverage report, child processes, NODE_V8_COVERAGE, lcov.info, unit stage, check-conformance, test coverage file, Tropis's own coverage

**Date:** 2026-12-21 · **Status:** Accepted. Amends FW-084.

**Context:** FW-084 left this repository's unit-stage report as Jest's coverage of the
conformance clean baseline and noted that guards which run scripts as child processes do
not show in it. Most of what guards prove about scripts/merge-token.mjs, `paperwork.mjs`
or `pipeline.mjs` is done by starting them in a temporary project, so the report read
about a third lower for the merge token than the guards exercise, and a low figure did
not tell code nobody tests from code only a child process runs.

**Decision:** The clean baseline of `check-conformance.sh` no longer asks Jest for
coverage. With `COVERAGE` set it makes Node write its raw V8 coverage, through
`NODE_V8_COVERAGE`, for every process of that run, the guards' child processes included,
and .github/scripts/v8-coverage-lcov.mjs turns it into `coverage/unit/lcov.info` with
the libraries Jest's own v8 coverage uses (v8-to-istanbul, istanbul-lib-coverage,
istanbul-reports), taken from the test tools the self-check installs: no new dependency
and nothing shipped to projects. A guard runs the shipped scripts from copies in a
temporary project, so a raw entry counts for a source file in `scripts/` when it comes
from a `scripts` or `hooks` folder under that name and its module range is as long as the
source (less a leading shebang line, which Jest strips); any other copy is skipped and named. Every `.js` and `.mjs` file directly in
`scripts/` is listed, loaded or not. The report stays an LCOV file in `coverage/unit/`,
kept as the run's artifact as FW-084 says. Tropis also keeps
docs/playbooks/test-coverage.yaml, the file it gives projects, which names every script,
guard and top-level file, so the installed check refuses a new one until a plan marks it.
The converter exits 1 when it counts nothing.

**Rejected:** Adding c8: a dependency in the tools every project installs, for a report
only this repository reads. Merging Jest's LCOV with the children's: the two tools number
branches alike only by luck, and the raw files already include the guards' own process.
Counting the copies as files of their own: a temporary project's path would show as a
file. Failing on a figure: FW-084 keeps the report a thing to read, not a gate.

**Consequences:** The report's figures rise where guards drive scripts as child
processes. A copy a guard changes before running it is skipped, not counted. The file
.github/scripts/v8-coverage-lcov.mjs is this repository's own and is not shipped.

## FW-135: Legacy items are those shipped before the first covers tag, and the testing page takes the newest report for main's code

**Covers:** criteria coverage, legacy items, gaps owed, testing page, git history, coverage artifacts, code coverage report

**Date:** 2026-12-21 · **Status:** Accepted

**Context:** Covers tags began after most items had shipped, so the board's criteria
coverage read 20% with almost every gap in work that could never have named its
criteria, and the gaps worth closing were hidden among them. Separately, code coverage
was only on each run's summary page: the main branch's own push runs skip the code
stages when the code already passed, so they carry no report.

**Decision:** One rule, in the shipped script criteria-history.mjs: an item is legacy when it
was already `shipped` in the catalog at the parent of the oldest commit, on HEAD's
first-parent history, that added a covers tag where `scanTags` reads tags. When no
commit has added one, every shipped item is legacy; when the history starts with tags,
nothing is; a shallow clone missing that parent, or a folder outside git, cannot tell,
and the board and the page say so. `coverageSplit` counts new work and legacy apart: a
legacy item's uncovered criteria are not gaps owed, and its covered ones count at once.
`npm --prefix .tropis run testing` builds docs/testing/index.html, never committed:
the criteria with their levels and legacy, a daily trend read from history, the coverage
file, the strategy's levels, the latest checks by hand, and per code stage the newest
`tropis-coverage-<stage>` artifact, of the newest 100, whose run's commit differs from
the main branch only in what `isProseAndFramework` calls prose or framework, the same
test the pipeline skips stages by. It is downloaded once into docs/testing/reports/.

**Rejected:** A date or a list of legacy ids in `.tropis/project.json`: a setting each
project must get right, where history already holds the answer. Counting an item legacy
while it has no tag at all: the first tag on an old item would turn its other criteria
into gaps owed, punishing the tag. The main branch's latest push run's report: it rarely
has one. The newest report of any branch: its code may not be on the main branch.
Publishing the page: GitHub Pages is public on every plan but one, and a project's
testing details are not.

**Consequences:** The board's build runs `git log -G` over the first-parent history,
about a second on 700 commits; its commit hook does too. The page needs `gh` for code
coverage and reads not measured without it. Projects whose first tag came late in their
history count more as legacy than strictly shipped before tags could exist.

## FW-136: An item ships only when each criterion has a tag, a passed check or a stated reason, checked on its pull request

**Covers:** shipping, acceptance criteria, untested reasons, pull request check, criteria-covered.mjs, legacy items, test strategy principle

**Date:** 2026-12-21 · **Status:** Accepted

**Context:** The board shows criteria gaps, and FW-135 split new work's gaps from
legacy's, but nothing stopped a new gap: an item could move to shipped with a criterion
no test names and no check by hand closes, and `/feature`'s rule against it was read by
the agent that wanted to ship. Some criteria are honestly untestable (only release notes
say it, only a person on another account could see it), and a rule with no room for them
would be met by tags on tests that do not run what the criterion says.

**Decision:** An item may say, per criterion number, why the criterion is not tested:
`untested`, a mapping from number to one line. The catalog check refuses a number the
item has no criterion for, or an empty reason. Such a criterion, when nothing covers it,
is neither covered nor a gap; the board and the testing page mark it `untested` with its
reason. The shipped script criteria-covered.mjs reads, at a pull request's head commit,
the items it moves to shipped, and fails naming each criterion with no covers tag at any
level, no passed check in docs/verification/ and no reason. The pipeline's plan job runs
it as a step after the issues step, on pull requests only, and its failure counts as the
framework checks'. Run bare, it compares the branch with origin/main, so an agent sees
the refusal before opening the pull request. Legacy items, by FW-135's one rule applied
to the head's history, are not checked: a project whose history has no covers tag yet
is never refused. Spikes are checked like any item, giving reasons. The take that first
brings the script adds the strategy template's principle to the project's own test
strategy page, docs/playbooks/test-strategy.md, at the end of its Principles, unless it
says so already, and names a page with no Principles section for the developer.

**Rejected:** A guard comparing the checkout with origin/main: guards run in exports and
composed projects with no such branch, and on every push rather than on the change that
ships. Exempting spikes: a spike's criteria would then show as gaps on the board forever,
or the board and the check would disagree. Adding the principle on every take: a
developer who removed or reworded it would get it back each update. A list of ids or a
date to exempt: FW-135's rule already says which items predate tags.

**Consequences:** Every project that tags tests is refused a ship with an uncovered,
unexplained criterion once it takes the release, including items already building.
Reasons are the escape hatch and are visible on both pages, so a reviewer sees each one.
The check reads the whole history at the head, which the plan job's full fetch gives.


## FW-137: A passed check by hand goes stale when a file behind its screen changes after the newest pass of that screen, and the release repeats it

**Covers:** checks by hand, stale checks, screen sources, Screens line, stale-checks.mjs, check on staging, testing page, test strategy principle

**Date:** 2026-12-21 · **Status:** Accepted

**Context:** A passed check by hand counted as covering its criterion for good. A later
change to the screen it looked at could break what it saw, and the board and the testing
page still showed the criterion covered by hand, so nothing said the check was owed
again.

**Decision:** A screen in a project's coverage file, docs/playbooks/test-coverage.yaml,
may list `sources`, path patterns in the paths entries' syntax, each of which must
match a tracked file. A verification entry, and each of its rounds, names the screens
its steps look at on a `- **Screens:**` line. A passed entry naming a screen with
sources is stale once a file matching those sources has changed between the commit
that last changed its file and HEAD, unless a passed entry naming the same screen has
had no such change: the newest pass of a screen makes every check of it current. An
entry whose file is not committed as it stands was checked now. The shipped script
stale-checks.mjs answers this with one git log, status and diff per file; the board and
the testing page leave the stale entries out of the by-hand level, and the testing page
marks each with the files that changed. `/release`, before the check on staging, runs
the script, puts each stale check's steps into that check, whose Screens line names
their screens so its pass makes them current again, and names each step that asks more
than how a screen looks (another account, signing in as someone, a log, developer tools,
an email, a timer) as one to turn into an end-to-end test. Entries in the old single
verification log, which cannot be dated by file, never go stale. The ship check,
criteria-covered.mjs, is left as it is: it judges a pull request that ships an item,
whose checks are new.

**Rejected:** Staleness by date: a screen nobody touched would be re-checked for
nothing, and one changed the day after would not be. Staleness on any change to the
repository: every check would go stale at every merge. Making a check current again only
by a new round on its own entry: the release's check on staging covers many entries at
once, and a later pass of the screen proves the same thing. Blocking a merge on a stale
check: the change that makes a check stale is usually not the one that should repeat
it, and the release is the moment a person checks screens on a deployed build.

**Consequences:** A project gets stale checks only once it lists `sources` and its checks
name screens; until then nothing changes. A criterion covered only by a stale check
shows as a gap on the board and the testing page until a later pass names the screen.
Steps that need more than a look surface at each release as end-to-end tests owed.

## FW-138: The session that writes a plan builds it, one fresh agent reviews it, and every plan passes the plan check

**Covers:** self-build, dispatch, executor, fresh reviewer, review record, plan check, dispatch.mjs --check, plan-dispatchable

**Date:** 2026-12-22 · **Status:** Accepted. Amends FW-004 and FW-041.

**Context:** FW-004 had every plan built by a separate agent, because an author cannot see
the gaps in their own work. Two spikes then measured it. In the second, three invented
tasks were each built twice from one plan. A blind judge preferred the result whose
author built it and had a fresh agent review it, in all three, with 10 defects left
against 13. That fresh review found 36 things, against 17 found by the plan's author
reviewing an executor's branch. Dispatch was faster, 10 minutes against 17, and used fewer
subagent tokens, 263,000 against 340,000. The plan check that `dispatch.mjs` makes caught
gaps in the plans, and the sessions that built their own never ran it.

**Decision:** The session that writes a plan builds it in the plan's own worktree, and one
agent that has seen none of the work reviews the plan and the committed diff before the
merge. That session writes the review record, with every finding as fixed or as kept with
the reason, and merges. A fix that needs judgement gets a fresh review of its own. A plan
is handed over for two reasons only: the work is too large for the session's own context,
or mechanical enough for a smaller model. Every plan passes
`dispatch.mjs --check` before its claim, and `plan-dispatchable` holds a plan a `building`
item lists to the same checks until its handover report, also when it names no checkouts.

**Rejected:** Keeping dispatch as the default: it is faster, and leaves more defects.
Removing dispatch: large and mechanical work still gain from it.
Leaving the plan check a step of dispatch: most plans would never meet it. A plan field
saying who builds it, checked by a guard: nothing reads it, and the plan says in words why
it is handed over. Making the first review of a handed-over plan fresh too, which the
first spike recommended: the developer has not decided it.

**Consequences:** A plan its author builds has no parent review, also when the change is
hard to reverse: the fresh reviewer is the only second look. A flush's plan is still
always handed over, being fully specified.
A build costs more time and tokens than before. Separation now rests on
the reviewer, so a merge without the fresh review has none. The evidence is thin: small
tasks, each built once per way. A plan already claimed without a `## Repositories` heading
is refused by the framework checks once a project takes this release.

## FW-139: Agents start on a Claude Code model alias, opus by default, and Tropis keeps no model list

**Covers:** model choice, model alias, opus, sonnet, haiku, fable, subscriptions removed, included models removed

**Date:** 2026-12-22 · **Status:** Accepted; built by the backlog item
`agents-start-on-a-claude-code-model-alias`. Supersedes FW-132, and FW-064's record of
subscriptions. Amends FW-053.

**Context:** FW-132 had each session choose from a list of models the framework shipped,
most capable first, with a record of the developer's subscriptions deciding which were
included. The first on the list was Fable, so every review, probe and team member with no
model agreed ran on it, drawing on a capped weekly allowance. The list had to be read
again whenever a vendor changed a model, and a new model reached no project before a
release.

**Decision:** A session names the model of every agent it starts as a Claude Code model
alias, by the purpose Claude Code's model-configuration page gives it: `opus` by default,
`sonnet` for well-scoped work, `haiku` for simple work. Neither the sprint planner nor
dispatch ever picks `fable`: an agent runs on it only when the developer names it for that
item. A model the developer names is passed on unchanged, and no script looks it up or
refuses it; Claude Code's Agent call takes an alias only, so a full model name goes to an
agent started another way. The one name a script holds is the default. A session never
leaves the model out, because a subagent started without one can run on the session's own
model. The shipped
list, its reader, the subscriptions record, the TROPIS_SUBSCRIPTIONS variable, and
dispatch's `--models` and `--subscriptions` are gone.

**Evidence:** The page, code.claude.com/docs/en/model-config, read on 2026-12-22: `opus` is
"the recommended starting point for most coding and other complex, multi-step work",
`sonnet` "suits lighter, well-scoped tasks", `haiku` is "for simple tasks", `fable` "for
your hardest and longest-running tasks", and aliases "update over time". It says Fable
usage can bill to usage credits depending on the plan. The removed list, read on
2026-12-17, had Opus, Sonnet and Haiku included in every plan it named. Source: that page,
and the developer's decision of 2026-12-20.

**Rejected:** Letting the planner pick `fable` for the hardest items: sprint items are
small and reviewed, and Opus costs about half as much. Keeping the list only to refuse
what costs extra: it goes stale, and the aliases an agent may pick cost nothing extra.
The alias `best`: it is the same model as `opus` and says less about why. Choosing from an
item's points: FW-132 rejected it, and the reason stands. A comparison run of the models:
the developer did not want one.

**Consequences:** Nothing stops an agent from passing `fable` against the text: the rule is
wording, checked by a fresh agent. A developer who names Fable on a plan that does not
include it is billed for it, and Tropis does not warn. The developer's organisation or
provider may point an alias at an older model, and a session on an older model of the same
family gives a subagent that one. A record an earlier release wrote on a
machine is no longer read, and may be deleted.

## FW-140: Without a gate a claim is pushed straight to main, and a subagent probe's calls are read from the session's event list

**Covers:** claims, ungated main branch, paperwork queue, merge token, overlap check, fresh-agent check, subagent, list_events

**Date:** 2026-12-22 · **Status:** Accepted. Amends FW-105 and FW-004.

**Context:** Two steps of the workflow named a route some sessions do not have. The claim
step sent every claim through the paperwork queue, whose pull request waits for a
required check, so two agents in a project without a gate had to work out from three
sections that the queue was not for them. The fresh-agent check told a session to quote a
subagent's calls from its own transcript, and nine probes in a cloud session found none
to open, so they were judged from the agents' own reports.

Looked at again with Claude Code 2.1.355 on Linux x86_64, in a cloud session: the
container holds no transcript, and the session's event list, read with `list_events`,
holds each call of a subagent and each answer, a failed command's included, marked with
the id of the Agent call that started it. On a person's machine the documentation of
Claude Code gives the subagent's transcript a file of its own; that was read, not
observed.

**Decision:** Where the main branch is not gated, a paperwork step is one commit on a
branch in a worktree of its own, pushed straight to `main` with no queue, pull request or
token, where `to-main` allows every file in it. A refused push means `main` moved: the
session rebases, and for a claim runs the overlap check again, before pushing again. When
`main` did not move, the host refused it, and the step merges like any change. A
developer's hold on the token still stops the push, since a release takes one to keep
`main` still. A probe run as a subagent is recorded with calls quoted from the event
list or the transcript file. Where neither opens, the record says so, and a check that
depends on a refusal is inconclusive.

**Rejected:** Committing the claim in the main checkout: sessions share it. Taking the
merge token for the push: git already refuses the second of two claims made on the same
commit, which is the order the token keeps on a gated branch. Having every probe keep its
commands with `script`: it records the shell only, and changes what the probe is told to
do. A hook that logs a subagent's calls: the tool already keeps them.

**Consequences:** Claims without a gate are ordered by git alone, so a session that
force-pushes `main` could undo one. The cloud route depends on a tool of the cloud
session and on the shape of its events, which can change without notice; the last
paragraph of the clause says what a record rests on then.

## FW-141: Each released version leaves a sample of the data it stored, and the test strategy page says whether there is any

**Covers:** stored data, upgrades, migrations, fixtures, samples, stored-data.mjs, test strategy page, /release

**Date:** 2026-12-22 · **Status:** Accepted

**Context:** An adopter asked for it. The only proof of an upgrade was the check on
staging: one version back, by hand, on what a person looks at. An installation that
skipped several versions was covered by nothing, and nothing in the framework asked
whether a product keeps data at all.

**Decision:** The test strategy page has a section, Data kept between versions, that says
whether the product keeps data, where its samples are, how one is made, and which released
versions can no longer have one, with why. `/release` makes the new version's sample and
commits it with the notes, so it is in the commit staging runs and in the one that is
tagged. An installed check fails while a released version has neither a sample nor a
reason, or while the page of a project that has released something does not answer. A
released version is a merged `vX.Y.Z` tag or a version heading of `RELEASES.md`: the
heading fails the pull request that names a version, before its tag exists. A sample is a
tracked, non-empty file named for its version.

**Rejected:** A setting in `.tropis/project.json`: the answer is part of what is tested
where, and would then be written twice. Adding the sample in the promotion pull request:
that one may change only the notes and the version files, and staging would have run
without it. Counting every tag, merged or not: a branch cut before a release would fail
for a sample it cannot have. Allowing no exception: a project with years of releases
could then pass only by inventing samples or by saying it stores nothing. Checking that a
test reads the samples: no check can tell that across languages, so the page's table asks
for the test and `/release` stops when there is none.

**Consequences:** A project that has the page and has released something must answer
before its checks pass again. Until then the check `/update` runs first reads not now,
as for any new check a project must act on, and the release notes say to go on. A
project whose notes are not in `RELEASES.md` learns of a missing sample only once the
tag is merged, though `/release` stops for it earlier. A sample shows what the product
stored for made-up data, so a shape only real data takes is still missed. Nothing stops
a project naming a version as having no sample when it could have one, beyond the reason
a reviewer reads.

## FW-142: A take lists the lines of a project's documents that name what it removed, and /update corrects them

**Covers:** /update, take-version, stale references, removed commands, script options, entry files, operator guide, records

**Date:** 2026-12-22 · **Status:** Accepted.

**Context:** A take deletes what a release stopped shipping, and the project's own
documents go on naming it. The checks catch only a path in backticks under a few folders
that agents are sent to; a command, an option or any other path passes. One adopter's
take left its entry file naming a removed rules folder, its operator guide two removed
commands and its README a deleted board file, and only a reader found them.

**Decision:** The take compares the project before and after itself. A path that no
longer exists, a slash command or npm script that went, and an option or subcommand that
a script's code no longer holds count as removed. It lists each line naming one of them,
in the entry files, the README, the operator guide and the text files under the docs
folder, under *Needs a decision*, and changes none. `/update` proposes a correction for
each and commits the accepted ones with the update. An option counts only beside its
script, and a name only where no file left in the project has it, so a word in ordinary
prose is not a hit. Under the docs folder, plans, specs, recorded checks, the board and
documents marked generated or historical are left out: they say what was true when written.

**Rejected:** A list of removals kept by hand for each release: it is one more thing to
forget, and the comparison needs none. Correcting the lines in the take: whether a
sentence goes or names a replacement needs a reader. A check that fails on such a line
after the update: a document may rightly say what used to be, and nothing on disk still
says what an earlier release removed. Searching the whole repository: code that calls a
removed script fails by itself, and records would fill the list.

**Consequences:** A project that took a release before this one is not told about what
that release left behind. What a script takes is read from its own text, one file at a
time. So an option that moved into a file it imports is listed though it works, and so is
the same option of another program that a line names with the script, outside a code span
of its own. The developer sees each line and declines those. An option the script still
holds for another use is missed, and so is a subcommand after a word the script does not
know, an option on the line above its script, or a call wrapped over three lines. A page
that happens to carry one of the two marks in its prose is skipped whole.

**Amended 2026-12-23 — the check before an update does not count such a line.** An entry
file naming a framework file the release deletes fails the framework checks, so
`check-version.mjs` answered not now for a release that was safe once its update had
corrected the line. When something fails because of the release and the take listed lines,
the check runs again in a second scratch copy, started from the same state, where those
lines are empty. What passes there failed only on them: it is not counted, and every line
the take listed is a step. What still fails, or no longer runs, counts. Rejected: excusing a
failure by the check's name or message, which hides a fault of the release that the same
check reports; running again in the first copy, where a stage that rebuilds a stale file
passes the second time by itself. The cost is one more run of the framework checks and of
the stages up to the last broken one, only when it can change the answer. A check that
fails at random can fail in the first run and pass in the second, and is then put down to
the lines. The answer stays not now, though only a line is at fault, where the line is in a
file the take does not search, such as a rule of the project's own, in a document that is
a link out of the project, or where emptying it breaks the file, such as one entry of a
JSON document. It stays so too when the scratch copy cannot be copied.

**Amended 2027-01-02 — git's own upkeep is off in the scratch copy, and a second run that
could not be made is reported.** Git 2.47 and later go on with their upkeep in the
background after a commit, and delete its lock file some milliseconds later. The check
commits the take and copies the repository at once, so on a busy machine the copying could
fail on that file, and a safe release read not now with nothing to say why. The scratch copy
is now cloned with `maintenance.auto` and `gc.auto` off, which its own copy and every stage
run there inherit: it is deleted minutes later, so upkeep does nothing for it. Where the
second run still cannot be made, the report names the reason, and the answer stays not now,
because nothing showed that the lines are the only cause. Rejected: copying again after a
failure, and waiting for the lock to go, which leave the race in place and hide it.

## FW-143: An update offers every optional feature with no recorded choice, from one list, and the project keeps its answer

**Covers:** update, optional features, recorded choice, project settings, existing practice, take-version report, setup, upstream proposals

**Date:** 2026-12-22 · **Status:** Accepted; built by the backlog item
`update-offers-how-to-adopt-each-new-feature`. Amends FW-120 and FW-125, whose pages an
update offered once.

**Context:** `/update` offered a feature in steps of its own, most of them only on the take
whose Added list held the feature's file. A developer who did not answer was never asked
again, a project that had taken the release before its offer was written was never asked at
all, and half the optional features had no offer. Each was a yes or no that did not look at
what the project already did for the same job, so a template landed beside a practice that
was sometimes better, and nothing carried that practice to the framework.

**Decision:** `templates/optional-features.yaml` lists every optional feature: what it gives,
how to see it is in use, a setting that already answers, the feature it needs first, where a
project may already do the job, and how to adopt it, move a practice into it or decline it.
The installed script optional-features.mjs prints those a project has not decided on, with
the project's own files that may do the job, and the instructions for offering them. The
developer answers adopted, moved, hybrid, declined or proposed, and the answer is kept under
`optionalFeatures` in `.tropis/project.json`, with the reason where the project keeps
something of its own. A feature is undecided when it has no recorded choice, no setting
answers it, and the last commit does not use it: the working tree is not read for this,
because during an update it holds what the take has just written. The steps of `/update`
that made offers are gone, and setup ends by settling the same list. The take's report names
the script, since the update that brings this release runs the command text of the release
before it, and the script's output carries the instructions for the same reason. A guard
fails when setup installs a template that no feature names and the guard does not exempt.

**Rejected:** Keeping the trigger on the Added list and recording the answer: a release
skipped, or an offer written after its feature, would still never be asked. Recording the
version that brought each feature: a list built on a branch does not know its release's
number, and what is new is told by comparing with the commit before the update. Having the
script judge whether a practice is equivalent: it can find files by name, and only a reader
can say what they do. Asking again when a declined feature improves: the release notes say
so, `show` tells what the feature offers, and `forget` drops the choice and names a
setting or a file that still answers. Making the take ask before it writes the user
documentation's skeleton (FW-110): the take asks nothing, and the offer that follows it
says how to remove the skeleton.

**Consequences:** The first update a project makes with this offers everything it has never
decided on, which can be a long list; each is asked once. A project's record can disagree
with its files, as when a page is deleted after being adopted, and the record wins. A
feature that is not a template, such as a setting, reaches the list only if whoever adds it
remembers: the guard sees templates.

## FW-144: Staging is checked on a tagged candidate, and the release is that same commit

**Covers:** release, release candidate, staging, version, tag annotation, promote check, release-candidate.mjs, dropped release

**Date:** 2026-12-22 · **Status:** Accepted. Reverses parts of FW-030 and FW-044.

**Context:** The version and the notes were set by a promotion pull request after the check
on staging. So staging ran a commit that still named the previous release, no product could
show there which release it was about to become, and production got a later commit, which
a comparison of file lists allowed to differ in the notes and the version files. One
adopter's own flow tagged candidates instead, and the developer chose that for Tropis on
2026-12-20, with the staging workflow making the tag because a cloud session's push of a
tag is refused.

**Decision:** `/release` puts the version and the notes on the main branch in one commit
before staging. The workflow that deploys to staging tags the commit `vX.Y.Z-rc.N`, one past
the last candidate of that version, pushes the tag, and deploys it, handing the project's
scripts the candidate's name to show. A failed check is fixed through the main branch and
gets the next number under the same version. When a check passes, its entry is landed on the
main branch, and the promote pipeline tags the last candidate's commit `vX.Y.Z`. The
shipped promote check refuses any other commit, and a candidate without a passed entry on
the main branch, and writes the release tag's annotation from that entry. The notes end
with a sentence saying the release was checked on staging and that its tag holds the result.
A version `/release` put in the notes with no `vX.Y.Z` tag was never released: `/next` says
so, and the next attempt uses it again. The last line `/release` writes tells it from an
older version of a project that tagged its releases in another form.

**What this reverses:** FW-030 rejected tagging the candidate because the tagged commit must
carry the version and the notes, which were set only after the check. Setting them before
removes the reason. FW-030 also placed the release tag one commit above the candidate, and
FW-044 replaced that commit with a promotion pull request: both existed only to carry what
the candidate could not, and both go, with the `--staged` and `--allow` arguments that
allowed the difference. What stays: two steps, each started by the developer; a promote
pipeline of the project's own that never writes to the main branch; and staging reset to the
highest `vX.Y.Z` tag, never to a candidate's.

**Rejected:** Writing that the check passed in the candidate's own commit: it would be said
before the check. Tagging from `/release`'s session: an agent never tags, and a cloud session
cannot. A job of its own for the tag: the deploy job's concurrency group already lets one run
at a time touch staging, and a job is billed by the minute. Reading a candidate's outcome
from the run instead of the entry: the run knows that the deploy worked, not that a person
looked. Keeping the old arguments beside the new: they allow what this removes.

**Consequences:** A project that deploys to staging changes its staging caller, its promote
pipeline and its two triggers by hand; each old form is refused with what to change. A
project that does not changes nothing: `--allow` is still taken there, and allows nothing,
since there was never a difference to allow. The main branch names a version before it is
released, and the date beside it is the day its notes were written. Raising the version after a candidate, because a breaking change joined
it, leaves candidates of a version that never ships; `/release` asks first. The promote
pipeline must run from the main branch, where the entry is, and not from the tagged commit.

**Amended 2026-12-24 — a commit held by the main branch's end-to-end tests gets no candidate
tag, per FW-155.** Where nothing goes to staging, `promote check` refuses it.

## FW-145: Agents writing for a product's users get a shipped baseline, and the project's own style as its addition

**Covers:** user documentation, writing style, tone of voice, rule areas, rule additions, customer-facing text, emails, optional features

**Date:** 2026-12-22 · **Status:** Accepted; built by the backlog item
`user-docs-writing-reaches-every-agent`. Builds on FW-108, FW-012 and FW-143.

**Context:** Tropis shipped a place for a product's user documentation and a closeout row
that has every plan update it, and nothing on how to write it. A style the developer agreed
stayed in the plan or backlog comment where it was agreed, so the next agent never saw it.
One adopter's developer corrected the same faults twice, in the manual and in a product
video's narration.

**Decision:** A shipped rule, `user-docs`, is delivered for docs/user/** and holds only what
is true of any product: write to its user and not its makers, one task per short page, in
the host platform's own register. The project's style is its addition to that rule, which
wins. A project adds the paths of other text its users read to the area. Setup and every
update offer to write the addition, through one entry of the optional features list, until
the project has one or declines it; `/capture-learning` sends a style agreed anywhere there.

**Rejected:** A style page under docs/playbooks/ that the rule points at: an agent handed a
pointer may not follow it, while an addition arrives with the rule. A setting in
.tropis/project.json: a style is prose with examples. Shipping a fuller style: what is right
for one product's readers is wrong for another's, and a project would spend its addition
undoing it. Putting the release notes file or common email folders in the default area:
the release notes have their own guidance in `/release`, and a folder's name does not say
who reads it.

**Consequences:** A project with a rule of its own named `user-docs` renames it before
taking the release, since the rules command refuses two of one name. A new page's first
draft is written before the rule arrives, as in any area, so the rule asks the agent to
reread what it wrote. No check reads whether a page follows the style.

## FW-146: A language of the user documentation is a folder named for its code, and the build refuses a page only some languages have

**Covers:** user documentation, languages, translation, locale, language switcher, versions.json, VitePress, pictures

**Date:** 2026-12-22 · **Status:** Accepted; built by the backlog item
`user-docs-in-several-languages`. Extends FW-108 (the site and its versions), FW-119 and
FW-124 (the settings under `userDocs`).

**Context:** One adopter's product speaks three languages, and its translated manual had
nowhere to go. The build writes the whole VitePress configuration, with one title, one
sidebar and one search, and an installed file may not be edited.

**Decision:** (1) A folder directly under docs/user/ whose name is a language code is a
language: two letters, or two or three with a script or a region, that Node's own language
data knows. The folders are the only list. The other pages are the default language, whose
code is `userDocs.language`, `en-US` unless set. (2) The build refuses, before it builds,
when a page exists in one language and not in another, and names each; a preview warns.
(3) What a language says for itself, a description and the site's own words, is in a
language.json in its folder. Tropis has the site's own words in six languages beside
English, and a project's file replaces any of them; in another language a missing word
stays English, with a warning. (4) Files that are not pages are shared: the staged copy of
a language is filled with each one it lacks. (5) The release notes are the same text in
every language, marked as being in the default one. (6) `versions.json` names the
languages of each version that has several, read from its release tags, so the version
picker stays in the reader's language where it can. (7) VitePress's own locales do the
rest: switcher, search, page language and direction. (8) The languages use VitePress as it
comes, on the maintainer's instruction: its settings, theme slots and CSS variables, and
no step of ours that changes a page. A site with no language folder is built from the same
configuration as before.

**Alternatives considered:** a list of languages in the settings, which is a second list
beside the folders and the product's own; one site per language, which has no switcher and
needs each version published several times; showing the default language's page where a
translation is missing, which hides the gap from the person who could close it; counting
three letters alone as a language, which would turn an existing docs/user/src or
docs/user/new into one; a Markdown step that kept addresses starting with `/` in the
page's language, built and then removed, because it put code of ours between VitePress and
every page to save writing the language in an address; the same step for the headings
*TIP* and *WARNING*, for the same reason; leaving every word to the project, so that each
adopter writes the same translations again.

**Consequences:** Adding a page means adding it in every language in the same plan, or the
release's documentation job fails. A project that already has a folder in docs/user/ named
with a two-letter code, such as it, must rename it. A site's root and a version without
the reader's language open the default language. An address starting with `/` in a
translated page opens the default language's page unless it names the language. The
headings of `:::` boxes and *Copy code* have one setting in VitePress, so they are in the
default language on every page, a `> [!NOTE]` box has none and is headed in English unless
it is given a title, and some of its screen-reader labels are English always. A new word
of the site needs its translations in the words module, user-docs-words.mjs, and a guard
refuses a language that lacks one. VitePress looks for a language's name anywhere in a page's path,
so a folder inside another may not carry one, and the build refuses it. The picker does
not know when a version had another default language, and opens that version's default.

## FW-147: A pull request that changes more than prose names its backlog item, or says why it has none

**Covers:** requested work, small fixes, pull request description, Implements line, backlog-item-named.mjs, Dependabot, reverts

**Date:** 2026-12-22 · **Status:** Accepted. Amends the reading of FW-022, whose two kinds
of finding stay as they are.

**Context:** The catalog rule said its paragraphs on an agent's own proposals did not apply
to work the developer asks for, meaning that a request needs no second go-ahead. Agents read
it as saying a request needs no backlog item, and *The cycle* asked for one only "if one
exists". In one adopter a fix to the promote pipeline merged with no item, no plan and no
test. No check could see it: the one that refuses an uncovered criterion passes a change
that ships no item.

**Decision:** Requested work has an item with acceptance criteria before its branch or plan,
made without asking again. The pipeline's plan job runs backlog-item-named.mjs on each pull
request that its own rules do not count as prose. The pull request names an item in the
Delivers of a plan it adds or changes, or on an `Implements:` line of its description, the
trailer `/release` already reads; the catalog at its head must hold the item with criteria.
Otherwise one line, `No backlog item: <why>`, lets it through and is repeated in the run's
summary. Taking a framework release, and raising the version in the product's notes, are
recognised from the files they change, and `/release` writes the line in every pull request
it opens, since redrafting a candidate's notes raises no version. Nothing else is
exempt: a red main branch's repair adds its item in its own pull request, and whoever
takes a bot's pull request or a revert adds the line.

**Rejected:** Having `/update` write the line, as `/release` does: the update that
brings this check is made by the command before it, and would be refused. Exempting bots by author: a dependency update can break a product like any change,
and the one line costs less than a list of trusted names to keep. Refusing an item already
shipped: at the head of the pull request that ships it, it is shipped. Accepting an id
anywhere in the description: ids are ordinary words often enough to pass by accident.

**Consequences:** The refusal stops an omission, not a bad faith: a reason is not judged,
only shown, and a pull request that raises the notes' version or the installed release
passes whatever else it carries. Pull requests open when a project takes this are refused
until their description says. Where the main branch is not gated by a host the pipeline runs
on, only the rule asks.

## FW-148: Search engines are led to the newest version of each documentation page, through VitePress's own features

**Covers:** user documentation, search engines, SEO, canonical link, hreflang, sitemap, page description, alt text

**Date:** 2026-12-23 · **Status:** Accepted; built by the backlog item
`user-docs-are-found-by-search`. Extends FW-124 (the settings under `userDocs`), FW-145 (the
writing rule) and FW-146 (languages).

**Context:** The published documentation is how many people first find a product. Each
version's copy of a page competed with the others in search, nothing said which pages were
translations of each other, there was no sitemap, one description served every page, and no
guidance or check covered search.

**Decision:** (1) Every page of every version built from now on names the page at the same path under
`latest/`, in its own language, as canonical. (2) It names each language's version of
itself, and the default language's for everyone else, also under `latest/`, because search
engines read these links between canonical pages. (3) `latest/` alone has a sitemap.
(4) A page's `description` is its own, in its front matter, and its link preview's too.
(5) `build` and `preview` warn, and `user-docs.mjs check` says without installing the
generator, which pages lack a title or a description, and which pictures and links say
nothing. (6) What no check can judge is guidance in the shipped `user-docs` rule, and the
review record of a plan that changes a page says it was read. (7) A project that already
has pages gets one backlog item to review them all, once.

**What this changes in FW-146:** its point 8, on the maintainer's instruction, uses VitePress
as it comes. That holds: the sitemap is VitePress's setting, and the links are added in its
`transformPageData` hook, which its documentation gives for canonical links. The
configuration the build writes now carries that one function. No page, built file or theme
part is changed for search.

**Alternatives considered:** writing the links into the built pages or the staged Markdown,
which changes pages behind VitePress's back; `transformHead`, whose tags are not updated
when a reader moves between pages; refusing a page without a description, which would stop
a release over text; a pipeline guard for the review record's line, which could see only
that the words are there; keeping an older version out of search altogether, which would
hide a page that only it has.

**Consequences:** Language links and the sitemap need `userDocs.address`, since both must
be full addresses; without it the canonical link is a path. A page renamed or removed
leaves the older versions' canonical links pointing at an address that is gone, and a
version published before this has no such link and still competes, until the project builds
and uploads that version again. The project gives search engines the sitemap's address itself: a
`robots.txt` sits at the root of a domain, which Tropis does not own.

## FW-149: A page missing in one language fails the project's checks, and a translation older than its page is a warning told from git

**Covers:** user documentation, translation, out of date, git history, translationChecked, user-docs-translations, release pre-flight, languages

**Date:** 2026-12-23 · **Status:** Accepted; built by the backlog item
`missing-translation-is-seen-before-a-release`. Extends FW-146 (languages) and FW-148 (the
`check` command).

**Context:** Only the build refused a page that some languages lacked, and it runs in the
release's documentation job, after the version is tagged. No rule said to change a page in
every language, and a page changed in one language alone was never noticed.

**Decision:** (1) An installed guard, user-docs-translations, fails on what a build would
refuse about the languages, so a pull request that leaves a page out of one is refused. (2)
A translation is behind when git's history shows its default-language page changed by a
newer commit; `check`, `build` and `preview` warn of it and name the `git diff` that shows
what it has not followed. (3) Any change to the translation makes it current. Where nothing
needs translating, that change is a line in its front matter, `translationChecked`, with
the date and the reason. (4) `/release` runs `check` before it drafts anything, stops where
a build would be refused, and asks about translations behind. (5) The rule on user
documentation and the doc closeout tell an agent to change a page in every language.

**Alternatives considered:** refusing a translation that is behind, which would hold a
spelling fix until every language was touched; a hash of the source page kept in each
translation, exact on any history but one more thing to write by hand in every page, and
wrong whenever it is forgotten; a list of accepted differences in the settings, a second
record beside the pages; comparing every language with every other, which would name the
other translations each time one is corrected; a check of a plan's file list for the other
languages, which would refuse a plan that fixes a spelling mistake.

**Consequences:** A project keeping a translation unfinished keeps it on a branch until
every page is there. The comparison knows when a page changed and not what: any edit of
the translation clears it, one that did not follow the page included, and so does
renaming a page in every language. On a history with merge commits two branches are put
in one order, so a translation changed on the later one can pass for current. A shallow
clone cannot tell, and says so.

## FW-150: An update offers a project, section by section, what its operator guide does not say

**Covers:** operator guide, /update, take-version, drift from the template, sections left out, project settings

**Date:** 2026-12-23 · **Status:** Accepted; built by the backlog item
`operator-guide-follows-its-template`.

**Context:** Setup writes a project's operator guide from a template, and from then on the
guide is the project's own, so no update touched it. From v0.5.1 to v0.19.0 the template
went from about 1,100 words to 10,200. Most of that was added inside sections a guide
already had: up to v0.12.1 it nearly quadrupled without one new heading.

**Decision:** (1) scripts/operator-guide.mjs compares the guide with the installed template
a paragraph at a time, a sentence that introduces a command and that command being one, and
offers each section that is missing or behind. (2) What the project wrote is told from what
an earlier release wrote by the template at each release tag of the clone the update runs
from, in that same section: a command Tropis ships elsewhere, repeated in the project's own
instructions, is the project's. Writing a section takes out only what an earlier release
wrote there, keeps the rest in its place, and names both. The two sections are lined up in
order, as a diff does, so the project's text stays where it stood. (3) The take names the
command in its `Next:` list, and the command prints how to offer, because an update runs the
`/update` text of the release the project held. (4) A section left is recorded in
`.tropis/project.json` with a fingerprint of the template's section, and is offered again
when that changes, or never when the project writes it itself.

**Alternatives considered:** offering missing headings only, which leaves out most of the
drift; a guide the framework owns and replaces, which would take the project's own text out
of the place its people wrote it; writing the guide in the take, which would change it
without the developer's yes; an entry of the optional features list, where a choice is made
once, while a guide falls behind with each release.

**Consequences:** A project that skipped many releases gets a long first list. A paragraph a
project reworded counts as its own, so writing its section leaves both wordings, and the
update's agent settles which stays with the developer. Each release that changes a section
offers it again to a project that left it, unless it said it writes that section itself. A
section the template drops altogether stays in the guide unmentioned; none has been dropped
so far.

## FW-151: An agent raises proposing a project's better version to Tropis, once, and never queues it without a yes

**Covers:** upstream proposals, optional features, hybrid and declined choices, operator guide, upstream queue, /update, setup

**Date:** 2026-12-24 · **Status:** Accepted; built by the backlog item
`a-better-local-version-is-proposed-to-tropis`. Extends FW-143 and FW-150.

**Context:** FW-143 made "keep it and propose it to Tropis" the last of five answers to an
offer. Two adopters went through the offers, kept better versions of their own under other
answers, and were never told that Tropis could take them. The developer asked that the
agent raise it, only for an improvement any project could use. The operator guide's offer
(FW-150) had the same gap.

**Decision:** The installed module propose-upstream.mjs holds the question, and both
optional-features.mjs and operator-guide.mjs print it: compare the two versions, set aside an
improvement that lives in the project's own domain, platform or code and say so, and
otherwise recommend queueing it. Nothing is queued without the developer's yes. For a
feature chosen as hybrid or declined, how this was settled is kept beside the choice, as
`upstream` with `queued` or `no`, and the choice itself does not change. A choice without it
is listed by the command that every update and setup runs, so one recorded by an earlier
release is asked about once too. A `queued` outlives any later choice, and a `no` lapses
when the choice changes, since the project then keeps another version; forgetting a choice
forgets both.

**Rejected:** Recording a yes as the choice proposed: it loses that a part of the feature was
taken, and rewrites an answer the developer gave. Refusing to record hybrid or declined
without the answer: the list repeats an unsettled one anyway, and the known form of the
command keeps working. A script that judges whether a version is better: only a reader can.
A record of its own for the operator guide: the reason given when a section is left says it,
and is shown when that section is offered again.

**Consequences:** The first update that brings this lists every hybrid and declined choice a
project has; the agent settles by itself those with nothing better behind them, and asks
about the rest. A section of the operator guide left before this is asked about only when
Tropis changes it.

## FW-152: Tags in a hidden folder count only when the project names the folder, and `.tropis/` never does

**Covers:** covers tags, hidden folders, tagFolders, project settings, scanTags, legacy items, check on shipping, criteria-covered.mjs

**Date:** 2026-12-24 · **Status:** Accepted; built by the backlog item
`covers-tags-count-in-a-projects-own-tooling-folder`. Extends FW-135 (legacy items) and
FW-136 (the check on shipping).

**Context:** Every reader of covers tags skipped a folder whose name starts with a dot. A
project that keeps its own checks in one was refused a ship each of whose criteria had a
test, by a message saying there was no tag, and could only record them as untested.

**Decision:** (1) A project names such folders under `tagFolders` in
`.tropis/project.json`. A name lifts the dot of that folder alone: a hidden folder inside
it is named too, or stays unread. (2) Hidden folders stay skipped unless named, because
what is in them is mostly not the project's tests: tools keep caches, copies and worktrees
of the project there, whose tags would count tests that no stage runs. (3) `.tropis/` is
never read, since the guards installed there name Tropis's own backlog items. (4) The
legacy rule and the trend apply the newest commit's setting to the whole history, so the
first tag is the first in any folder that counts today. (5) A refusal to ship names each
tag for the criterion that a hidden folder holds, with the folder to name. (6) The
project's checks refuse a named folder that is not there or whose tags can never count,
and a setting they cannot read.

**Alternatives considered:** reading every tracked hidden folder, which would count
`.tropis/` and any copy a project commits, and change the figures of projects that asked
for nothing; a fixed list of usual names, which no list would complete; reading each
commit's own setting for the history, which would put a jump in the trend on the day the
folder was named and call items legacy whose criteria tests could already name.

**Consequences:** Naming a folder can turn an item from legacy into new work, its
uncovered criteria then owed: one shipped after the first tag in that folder and before the
first tag elsewhere. No pull request is refused for it unless it ships that item again.

## FW-153: A pull request runs the end-to-end tests a list says it reaches, and the main branch runs them all

**Covers:** end-to-end, reach list, pipeline/end-to-end-reach.txt, test selection, end-to-end-main, failed tests, branch environment

**Date:** 2026-12-24 · **Status:** Accepted; built by the backlog item
`end-to-end-runs-the-tests-a-change-can-reach`. Amends FW-048 and FW-074.
Amended by FW-154: after a merge the main branch runs the tests it owes, not all of them.

**Context:** The end-to-end stage ran every test or none. A project whose browser tests take
long waited for all of them on a change to one screen. An adopter had a table of its own from
paths to tests, and proposed it with the tests run whole on the main branch afterwards.

**Decision:** (1) The list is the project's own plain text file,
pipeline/end-to-end-reach.txt, beside the other pattern lists of the pipeline. One entry a line
gives patterns, an arrow, then tests, `none` or `all`, and the first entry that matches a
changed file decides. (2) Whatever is unsure runs every test: a file no entry matches, a list
with a problem, a base git cannot find. A changed test always runs. (3) `plan` makes the choice
and prints it, so the workflow only passes it on. A change that reaches nothing plans the stage
as `none`: no job starts and nothing is deployed for it. (4) On the push of a merge the choice is
worked out again from the pull request's own diff and the files that passed. Unless it was
every test, the stage runs whole. (5) That run uses an environment made for it by the branch
slot's own scripts and kept between runs, under the fixed name `end-to-end-main`. Its runs
queue, none replaced, and the gate waits for it, so a failure holds the deploy. A project with
no branch slot runs the tests on the runner. (6) The stage writes the tests that failed to a
file the pipeline names, and they reach the run's annotation (FW-113), its summary, and the
line `/next` and every merge's wait print. (7) An installed guard fails on an entry whose test
or pattern no longer exists, through the function `plan` uses.

**Alternatives considered:**

- *Where the list is kept.* A key in `.tropis/project.json` or a YAML file, which the plan step
  could not read before packages are installed, or would crowd a file of settings; tags inside
  each test, which every test tool writes differently and which cannot say what a shared file
  reaches; the import graph, or a tool's own option such as Playwright's `--only-changed`,
  which follows imports, and a browser test imports none of the screens it opens.
- *Which environment the main branch's run uses.* The development environment the main branch
  deploys to, which other runs and people use, and which would receive the commit before its
  tests; the merged pull request's own environment, which is being removed at that moment and
  ran another commit; a new environment for each merge, slow to create and one more to remove
  when a run is cut short; the main branch's name, which a permanent environment may have.
- *When the whole suite runs.* Once a night, which leaves a day of merges to search through.
- *How a failure is told.* An issue opened by the pipeline, which needs another permission and
  somebody to close it.

**Consequences:** A wrong entry lets a pull request merge with a test it breaks. The main branch
then turns red naming the test, after the merge and not before it. A project with the list and
a branch slot pays for one more environment, and for a whole run after most merges. Nothing
removes that environment when a project drops the list. Without the list the plan and the jobs
are as they were.

## FW-154: The main branch works out the end-to-end tests it owes from its commits and GitHub's runs, and keeps no record

**Covers:** end-to-end, owed tests, main branch run, red main branch, end-to-end-main, pipeline.mjs owed, GitHub runs

**Date:** 2026-12-24 · **Status:** Accepted; built by the backlog item
`main-branch-runs-only-the-end-to-end-tests-still-owed`. Amends FW-153, points 4 and 5.

**Context:** After a merge whose pull request ran some of the end-to-end tests, the main branch
ran every test, repeating those just run. Running only the others is safe only if none is
lost: a run on the main branch can fail, be cancelled, or still be waiting when the next merge
lands, and the next pull request may have run other tests, under a list changed since.

**Decision:** (1) What is owed is worked out each time it is needed. From the pushed commit
back along the main branch, `owedTests` in pipeline.mjs looks at each commit's pipeline run
until one settled the debt: its end-to-end job passed, or none started and its gate passed in a
project that kept the list then, since nothing was owed. Each commit before that adds the tests
its pull request did not run. (2) A pull request is judged by its own diff, with the list, the
tests and the prose list read from the merge commit. Its tests count only where GitHub shows a
run of its branch in which they passed on that code: a pull request of prose on top of another
branch's code is green, and ran nothing. One of code that merges into another branch than the
main one runs every test, because it can reach the main branch later with no new run. (3) After
a run whose tests failed or were cut short, or that was started again, every test is owed on
each push, prose included, until a run passes. So is it while an earlier run may still fail.
GitHub keeps neither which tests a run was given nor those a stopped stage never reached. A run
that was cancelled while it waited, or stopped before the tests, ran none, so it only leaves
its own merge's tests owed. (4) Every test runs when anything is unsure: GitHub does not
answer, code reached the main branch without a green pull request, the merged code differs from
what passed, no run of its tests is found, or none of the last 30 commits has a run that
passed. The summary says which. (5) The plan decides only whether the job starts. The job asks
again when its turn comes, because the run before it has finished by then. When nothing is owed
it creates and deploys nothing, and passes. (6) The runs still queue, none replaced, now on the
runner as well.

**Reading it for a release:** `owedTests(root, { head, repository })` answers for any commit of
the main branch, whose history the checkout must hold. Nothing owed, and no entry of `commits`
that is `unfinished`, means every end-to-end test has passed on the main branch or on a pull
request since. Otherwise `tests` names what is owed and `commits` says, for each commit not
settled, what it added, its run's address, and whether the end-to-end job `failed`, is
`unfinished` or did not run. After a failure `tests` names them all, until a run passes.
`unknown` with `why` means it could not be told. The names of the tests that failed are in the
failed job's annotation (FW-153, point 6).

**Alternatives considered:**

- *A list of owed tests kept by the runs*, in a file, an artifact, the cache or a branch of its
  own. A cancelled run never writes its part, two runs can write at once, an artifact or a
  cache expires, and a branch needs permission to push. Each fails by losing a test quietly.
- *Each push running only what its own pull request left out.* A merge after a red or cancelled
  run would be green over tests nobody ran.
- *After a failure, only the tests it named, or those the run was given.* A stage that stops at
  its first failure leaves the rest unrun and names one. What a run was given would have to be
  worked out again, and a run started again was given something else. Both were built or
  considered, and each lost a test in some order of merges and restarts.
- *A newer run replacing the one that waits*, which saves runs when merges come quickly. The
  replaced merge gets no verdict, and its deploy is lost when the newer merge is prose.
- *Taking a test off the debt when a later pull request ran it.* The main branch's own
  environment may be what it fails on.

**Consequences:** Two merges that wait for one run each run their own tests, so a test both owe
runs twice. After a red run every push runs every test until one passes, not only what failed.
A push of prose while an earlier run is still going starts the job too, which asks again at its
turn. The plan and the job each ask GitHub about seven questions for each commit since the last
run that passed. A rebase merge of 30 commits or more runs every test, even when it is prose,
because no run that passed is within reach. The first push after a project adds the list runs
them all too. A run older than one that passed is not looked at, so starting it again by hand
and having it fail changes nothing. A project whose code reaches the main branch without pull
requests runs every test each time, as before.

**Amended 2027-01-02** — one exception to point 4's "GitHub does not answer": where a pull
request's runs are searched for one that passed, a run whose jobs cannot be read is passed over,
and every test runs only when no run that passed is found. A main-branch run that cannot be read
still means every test, since it may have failed. A release reads the same answer (FW-155), so
it is refused in the same cases and no others.

## FW-155: A release waits for the end-to-end tests the main branch owes

**Covers:** release, release-hold, staging tag, promote check, owed tests, red main branch, workflow permissions

**Date:** 2026-12-24 · **Status:** Accepted; built by the backlog item
`release-waits-for-the-main-branch-end-to-end-tests`. Amends FW-044 and FW-144.

**Context:** FW-153 and FW-154 let a commit reach the main branch before every end-to-end test
has run on it. FW-044's deploy to staging runs every stage on its commit, but the end-to-end
stage on the runner, with no environment, so tests that need a deployed product do not run
there. FW-144 made the commit staging checks the one that ships, and asked nothing about the
main branch's runs. `/release` waited for the run on its own commit, which could be green
while the run before it had failed.

**Decision:** (1) `releaseHold` in release-candidate.mjs asks `owedTests` (FW-154) about the
commit. An owed test, or a run since the last one that passed that has not finished, holds it.
The refusal names the tests that have not run and, from the failed job's annotation, those
that failed, or gives the run's address. (2) `staging tag` refuses a held commit before it tags
a candidate. Where nothing goes to staging, `promote check` refuses it. Elsewhere `promote
check` does not ask: it accepts only the candidate's own commit, which was let through.
(3) `/release` asks through `pipeline.mjs release-hold` before it drafts, and again before it
redrafts for a newer commit. (4) When the state cannot be read, the commit is refused. (5) Only
a run that passed on the commit or on an earlier one lets it go. (6) A project without the list
is never held and GitHub is not asked, since each of its pull requests ran every test.

**What this adds to FW-044 and FW-144, and why:** both judged a release by its commit alone:
its stages, and a person's check on staging. That was enough while the main branch held only
code every test had passed on. A pull request that runs some of the tests ends that, so a
release now also depends on what the main branch has run. The two steps, who starts them, the
candidate and what the promote pipeline does all stay.

**Alternatives considered:**

- *Asking only in `/release`.* A step started by hand would go through.
- *Running every end-to-end test on staging, or in an environment of its own, before the tag.*
  It repeats what the main branch runs, needs an environment the project may not have, and
  finds the failure later.
- *Asking whether the main branch is green now.* A later green run does not say that the commit
  being released passed, and a red one after it holds a commit that did.
- *Freeing a held commit once a later commit passes.* The fix is then not in the release.
- *Letting the release go when GitHub does not answer*, as the pipeline runs every test when
  unsure. The pipeline has a safe thing to do instead; here the only safe one is to stop.
- *An argument that overrides the hold.* It would be used under pressure, and leave no trace on
  the main branch. Removing the test there does the same in sight of everyone.
- *The shipped staging workflow granting itself the permissions.* GitHub refuses to start a
  called workflow that asks for more than its caller grants, so every project would have to
  change its own file at once. The permissions are a step by hand instead, and matter only with
  the list.

**Consequences:** A project with the list grants its release workflow `actions: read` and
`pull-requests: read`; until it does, a private repository's release is refused, saying so.
`checks: read` is needed only to name the tests that failed. A test that fails now and then
holds releases until a run passes. The staging run asks at its tag step, after its stages, so
one started by hand on a held commit fails late. A project with the list whose host is not
GitHub cannot release, as its main branch's runs cannot be read. A project that drops the list
is no longer held by what its main branch owed: the pull request that drops it ran every test.

## FW-156: On a runner of the project's own, each job ends by deleting everything it left

**Covers:** self-hosted runners, pipeline.mjs clean, clean.txt, evidence, saved sign-ins, .gitignore, .env files

**Date:** 2026-12-30 · **Status:** Accepted; built by the backlog item
`a-job-leaves-no-test-output-on-the-runner`

**Context:** Since FW-106 a project can run its jobs on a machine of its own. A machine GitHub
provides is thrown away after a job; a project's own keeps its disk. The next job's checkout
cleans the project's folder, but that can be days later, and it never reaches a file written
elsewhere. Until then evidence, test results and saved sign-ins stay on that disk.

**Decision:** (1) The last step of every job in the shipped workflows is `pipeline.mjs
clean`, with `always()` and only on a self-hosted runner. A commit from before this release
has no such script, and its jobs skip the step. (2) It resets the project's folder to its
commit and deletes every other file in it, ignored or not. Git enters no submodule to do
that, so a submodule's folder is emptied whole and the job that needs it fetches it again.
(3) It then deletes what the project names in `pipeline/clean.txt`, for files outside that
folder. A line that would take in the project's folder, the home folder or a temporary
folder is refused, and so is one whose last name holds no letter or digit. (4) What is
already gone is no failure; what cannot be deleted fails the job. (5) Anywhere but in a job
on a self-hosted runner, it deletes nothing. (6) Setup and an update add the evidence
folders, `test-results/`, `.auth/`, `.env` and `.env.*` to `.gitignore`, and allow
`.env.example`. The two `.env` lines go first, because in an ignore file the last match
wins, and a project often keeps some `.env.*` file with a line of its own.

**Alternatives considered:**

- *A list of folders to delete.* It would miss the folder a project's test tool chose, and say
  nothing. Deleting everything costs nothing, since the next checkout does the same.
- *A hook of the runner itself, run after each job.* It is set on each machine, outside the
  repository, so nothing would show that one lacks it.
- *Cleaning each submodule in place, as the project's folder is.* One that was not fetched, or
  only in part, has no repository to clean by, and git then acts on another one.
- *A warning instead of a failure when a file cannot be deleted.* It is easily missed, and a
  file the runner's user cannot delete stops the next checkout anyway.
- *Keeping coverage reports for 7 days too.* The testing page reads the main branch's newest
  report, which can be older than a week.

**Consequences:** A job that is killed, or whose machine goes off, does not reach the step,
and the next job then cleans the project's folder: its checkout does, and its own last step
does the submodules. A job on a project's own runner fetches its submodules whole each time.
A project that owns its copy of the pipeline adds the step by hand. Two runners on one
machine share its temporary folder, so `pipeline/clean.txt` must not name what the other's
job is using.

## FW-157: The framework stage searches new commits for keys with a recognisable form, and a project allows one finding at a time

**Covers:** secrets, known-keys.mjs, allowedKeys, framework stage, pull request check, private keys, required check, git history

**Date:** 2026-12-30 · **Status:** Accepted

**Context:** Nothing Tropis ships looked at whether a commit adds a key. GitHub's own
scanning is paid for in a private repository, and once a key is pushed it has to be
replaced, so the main branch is the last place to notice one. A check that is wrong about
ordinary files is soon switched off, and so is one that is a second thing to require.

**Decision:** `pipeline.mjs run framework` searches the commits the GitHub event brings,
reading them from the event file. Every caller of that command gets it: the shipped
pipeline, the framework checks workflow and a project's own copy of the pipeline. Its
failure is the framework stage's. A pull request's commits are those neither its base nor the default
branch holds. Each commit's added lines and message are read, not the final diff, since a
key taken out again was still pushed. The kinds, in known-keys.mjs, are those whose issuer
fixed a prefix or a shape. A project allows one finding by file, kind and the SHA-256 of the
value, with a reason, in `allowedKeys` of its settings, read from the searched commit.

**Rejected:**
- *A step or a job of its own in the workflow.* A project with its own copy of the pipeline
  would not have it. A second required check never reports on a commit marked to skip CI,
  and its pull request would wait for ever.
- *Running a scanner such as gitleaks.* It is a program to download, pin and keep current on
  every runner, and its general rules judge by variable names and randomness, which stops
  ordinary files. Its public list was read for the formats.
- *Allowing by path, by kind or by a comment on the line.* Each lets the next, real key
  through. A line number moves with every edit, and the value itself may not be written down.
- *Passing when the commits cannot be read.* It would look like a search that found nothing.
- *Searching what a branch was stacked on.* A pull request into another branch is searched
  without that branch's commits, which its own pull request brings.

**Consequences:** A pull request stacked on another and then pointed at the main branch
while that other is unmerged gets no run until its next push, so until then the other's
commits are searched only in its own pull request. A push of a squash is read as one commit,
so where the push is searched, a file renamed and largely rewritten over several commits can
show an old or allowed key as added in the new file: that one run fails, and the next does
not. A key pushed and then replaced holds its pull request until the commit goes or the
finding is allowed. A new kind of key is a release of Tropis, and renaming a kind breaks the
entries that name it. A SHA-256 says nothing of a long random value, which every kind here
is. An ordinary password is not found. Neither is anything on another host than GitHub
Actions, where the command is run by hand or in the project's own CI.

## FW-158: Each pipeline script receives only the secrets a list in the project names for it

**Covers:** secrets, pipeline/secrets.txt, GITHUB_TOKEN, install step, production-only, shipped workflows, project-owned blocks

**Date:** 2026-12-30 · **Status:** Accepted; built by the backlog item
`a-stage-gets-only-the-secrets-it-names`. Amends FW-095 and FW-109.

**Context:** Every shipped job handed `toJSON(secrets)` to its script, and packages were
installed in that same step. So a unit test, and any package's install script, could read the
key that deploys to production. What a script receives should be what it needs, so that one bad
dependency or one careless script reaches as little as possible.

**Decision:** (1) `pipeline/secrets.txt` lists, for each script the pipeline runs, the names of
the secrets it receives. A script with no line receives none. `github_token` is a name like any
other. (2) `stage-secrets.mjs write` puts the names into the workflows, each inside a
`project-owned` block that says which lines of the list it serves, and the take fills them
again from the list when it brings a new workflow. (3) A step that runs scripts of more than
one line receives them all, and `pipeline.mjs` gives each script its own. (4) Packages install
in a step of their own, before any script's secrets, with what is listed for `install`. (5) A
check fails when a workflow and the list differ, when a job that runs a project's script takes
every secret, and when a secret marked `production-only` is listed for something a pull request
can start. Names compare without regard to case, as GitHub's do. A secret not marked that both
a pull request and production receive is only reported. (6) A project with no list goes on as
before and each run warns; the update drafts the first list from what the scripts use, and the
developer confirms it.

**What this adds to FW-095 and FW-109, and why:** FW-095 ran `pipeline/install.sh` in the step
of the first script, which was enough to install once and skip it later. A step has one set of
variables, so an install that must not see a script's secrets needs its own. What a job keeps,
and when it installs, stay. FW-109 gave the upload script the repository's secrets as a stage
script gets them, and still does: that now means the ones listed for it.

**Alternatives considered:**

- *Giving a job every secret and having `pipeline.mjs` pass on only the listed ones.* No workflow
  would change, but every secret would still be on the runner, in the step's own environment,
  where the script can read it.
- *Reading the list in the workflow.* GitHub decides which secrets a job gets from names written
  in the workflow: `secrets[name]` with a computed name takes them all. So the names must be in
  the file, and the file must be written from the list.
- *A GitHub environment for each stage.* It works for a deploy, but a project would have to make
  and fill a dozen of them by hand, on a plan that has them.
- *One list for the end-to-end script.* It runs against a pull request, the main branch's own
  environment and one chosen test, and a key for one would reach the others.
- *Failing a project that has no list.* The first list needs a person's answers, so an update
  would turn every run red until someone had time.
- *Failing when a pull request's build and production share a secret.* Some keys are the same by
  design, and only the project knows. Marking one makes the check strict for it.
- *Failing when a project's own workflow names a marked secret, or lacks the install step.* Built,
  and taken out in review. Whether a pull request reaches a job depends on its conditions, on the
  jobs it needs and on who calls the workflow, and a value can come under another name. Read from
  the text, that failed projects with nothing wrong. The guide states the limit instead.

**Consequences:** A script that needs a new secret needs a line and a run of `write`, in the
same change. A listed secret that does not exist gives a warning, because the pipeline cannot
tell a wrong name from one not created yet. A stage that installs packages itself does so
beside its own secrets, and warns. The check finds a job that runs a project's script by the
command it runs, so a script reached through a project's own action is not seen. A script that
looks for them can read the secrets of the step that started it, so the step, not the script,
is the real border. The `deploy` job serves pull requests and the main branch, each through its
own step: a pull request's run skips the step that names production's secrets, and the file
still names them in that job. Whether GitHub sends a job the secrets of a step it skips is not
documented; a job of its own for production would settle it, and so does a GitHub environment
(FW-166), which GitHub opens to a job only when that job runs in it. `actions/checkout` still leaves
the run's token where git reads it. A pull request can change the list and the workflow
together, so review stays what decides who gets a secret; `production-only` catches the
mistake, not intent. On another host than GitHub the list has no workflow to fill, and nothing
is limited by it.

## FW-159: What a stage left is uploaded only after a search finished and found no secret in it

**Covers:** secrets, evidence, artifacts, coverage report, traces, recordings, Playwright, pipeline

**Date:** 2026-12-30 · **Status:** Accepted; built by the backlog item
`evidence-is-searched-before-it-is-uploaded`. Amends FW-074 and FW-111. FW-162 cleans the job's log
with the same search, and FW-164 gives both to a project's own workflow.

**Context:** The pipeline uploaded a stage's evidence folder and coverage report as they were.
GitHub hides the secrets it knows in a job's log, but not in a file a job uploads, and it never
knows a session cookie or a one-time code. A browser trace holds every value a test typed and
every cookie sent; the text files beside it quote typed values and, for a failed call, the
headers sent.

**Decision:** (1) `pipeline.mjs run <stage>` searches `coverage/<stage>/` and the evidence folder
when the stage's script has ended, passed or failed, through `evidence-check.mjs`. (2) Everything
that can be read is, archives and the data packed in Playwright's HTML report included, for the
secrets of the stage's step in four written forms, cookies, sign-in headers, tokens, and what a
test typed into a password or code field. (3) A hit, or a check that fails, leaves nothing to
upload and fails the stage. (4) A recording — a trace, a HAR file, saved sign-ins, a report with a
trace inside — is left out and named, and fails nothing, unless the project sets
`evidence.recordings`. So is a file that cannot be read whole. (5) Pictures, videos and PDFs are
kept and named as not searched. (6) The folders are moved aside before they are read and come back
as copies of the bytes that were searched, and the workflows upload only when the step wrote
`evidence=checked`: a check that is killed leaves nothing where an upload looks. (7) A crash is
told by the error's type and place.

**Alternatives considered:**

- *A step of its own in the workflow.* A project with its own copy of the workflow would not have
  it, and it would need the job's secrets a second time.
- *Removing what is found and uploading the rest.* A form the search missed in one place would go
  out beside the one it found, and nobody would learn that the test writes a secret.
- *Failing the stage for a recording.* Every project whose tests write a trace today would turn
  red on taking the release, for a file that is not uploaded anyway.
- *Refusing every file that is not a known kind of text.* It would drop logs and reports with
  names of their own; the content says what a file is.
- *Starting the trace after the sign-in*, as advice. The browser still sends the session's cookie
  with each request, and the trace still holds it.
- *A scanner from outside.* It would be a package in every project, knows no value of this job's
  secrets, and does not open Playwright's formats.

**Consequences:** Evidence a project relied on can be missing after it takes the release: traces,
until it cleans them and says so. A value of six characters or more that is also an ordinary word
is a hit; the project marks the secret's name as not a password. Playwright's HTML report names what
each test typed, and its report of a failed page what the fields held, so a project that keeps them
types its passwords, and cleans those files, as the guide shows. A typed password that says it is
made up, such as `wrong-password`, is let through, since tests type those to be refused. A search
cannot know a code that nothing shows was typed into a code field, nor what a picture shows. The search reads Playwright's
formats as version 1.63 writes them; a later version that packs its data otherwise leaves files the
check cannot read, which are left out, never uploaded unread. Text in a new form is still searched
for every secret and header. A project with its own copy of the workflow gets the search with the
script, and adds the condition on its uploads by hand.

**Amended 2026-12-30 by `pictures-of-a-test-are-checked-as-they-are-taken`:** (5) holds only
while a project has not turned on `evidence.onlyListedPictures` (FW-161). With it, pictures,
videos and PDFs stay only where the project knows how they were made.

## FW-160: A commit hook refuses the project's own secrets, asks a person about a text named as one, and never decides that itself

**Covers:** secrets, commit hook, .env files, commit-secrets.mjs, permission ask, allowedKeys, hook replies, git-calls.py

**Date:** 2026-12-30 · **Status:** Accepted

**Context:** The pull request's search (FW-157) knows keys with a recognisable form and runs
after the push, when a key has to be replaced. It cannot know an ordinary password. The
computer that makes the commit holds the project's `.env` files, which say what the
project's own secrets are, and there taking the text out is enough.

**Decision:** `secrets-at-commit.sh`, wired on Bash, reads what a `git commit` would add
before it runs: what is staged, and the files that `git add` in the same command, `-a`
or a path would take. Where the command does not say which files, it reads every change;
where it does not say which folder, the agent is told as well. A value of an `.env` file
git ignores, or a known kind of key, refuses the commit, exit 2. A text given to a name
that ends in password, secret or token is a guess, so the hook answers `"ask"` and
Claude Code puts the commit in front of the person. That reply is written once, as
`reply_ask` in `hook-reply.sh`. The `.env` files are those of the checkout, of its main
checkout, since a worktree has none, and of the session's project when it commits
elsewhere. Findings are allowed in the list FW-157 made, under two kinds of its own.

**Rejected:**
- *Refusing a text named as a secret too.* Many are made up, and the only way on would be an
  entry in the settings for each.
- *Telling the agent about it and letting the commit run.* The advice arrives after the
  commit is made.
- *A git hook.* It would see every commit, but it is not in the repository, git skips it
  with one option, and it can ask nobody. The pull request's search is the one that sees all.
- *Every `.env` value, whatever it is.* `production`, `postgres` and a port stand in ordinary
  files.
- *The SHA-256 in the message, as FW-157 gives it.* That of a short password can be guessed
  from. A command prints it for a value that is no secret, and that value is then committed
  beside it.
- *Refusing when the search cannot run.* A machine without Node.js could not commit, and the
  hook would be taken out.

**What this changes in FW-008:** a hook replied with no permission key at all. It still never answers `"allow"`. It may
answer `"ask"`, which approves nothing.

**Consequences:** In a run with nobody to answer, the question is a refusal, and the
agent reads why. A commit made outside such a session, by a script or by an alias, is
not read, and neither is a file the same command writes before committing it. A password
of one plain word or under 8 characters is not compared, and a value the last commit
already holds is not added again, so it is let be: a refusal in each new file would get
the hook removed. A session that commits for long with nobody near waits at the
question.

## FW-161: A test's picture is uploaded only when a list says secrets were covered as it was taken

**Covers:** pictures, screenshots, videos, PDFs, evidence, secrets, helper, Playwright

**Date:** 2026-12-30 · **Status:** Accepted; built by the backlog item
`pictures-of-a-test-are-checked-as-they-are-taken`. Amends FW-159.

**Context:** The search of a stage's evidence cannot read a picture. A screenshot of a filled form
or a settings page can show a password or a key, and the only moment to cover it is when the
picture is taken, inside the project's tests, where Tropis does not run.

**Decision:** (1) A helper in the project's tests covers secrets, takes the picture and lists it
with its SHA-256 in `safe-pictures-<id>.json`. Tropis documents what a helper must do and the
list's format, ships no helper, and reads the list of any. (2) With `evidence.onlyListedPictures`,
a PNG, JPEG or WebP stays only when its content is listed, a video only for a test named in
`evidence.videos`, a PDF only from a folder named in `evidence.pdfs`, and a file with anything else
of these inside goes whole. What goes is named, and fails nothing. (3) `pipeline.mjs run` gives the
stage's script the names of its secrets that are no password in `TROPIS_SECRET_NAMES`, so one list
of names serves the search and the helper. (4) An unmarked secret too short to cover means no
picture of that run is kept. (5) Setup turns the setting on. The update does not: until the project
does, unlisted pictures stay and each run warns. (6) A coverage report is left as it is.

**Alternatives considered:**

- *Reading the text in a picture.* It would be a large package in every project, and a password it
  misread would pass as a clean picture.
- *Comparing names or paths.* Playwright's report copies each picture under a new name, and a file
  can be replaced under a listed one. The content is what is uploaded.
- *Shipping the helper with Tropis.* Projects without Tropis need it too, and it depends on the
  test tool. A list any helper can write keeps the two apart.
- *Turning the setting on with the update.* Every project without a helper would lose its
  screenshots on taking the release, and a missing list does not show that it has none.
- *Failing the stage for an unlisted picture.* The picture is not uploaded, so nothing is at risk,
  and a test's result would depend on how its picture was taken.
- *Taking an unlisted picture out of an archive and keeping the rest.* Tropis would then upload a
  file no tool wrote. The project's own cleaner knows its format.

**Consequences:** The list is a claim of the project's own code: Tropis checks that a picture is
the one listed, not that its secrets were covered. A project with the setting on and no helper
keeps no picture, and is told so for each. A GIF or PNG of one pixel counts as none, since pages
and Playwright's trace viewer hold them. The list cannot help with a secret drawn as an image,
or a password the job does not know shown as ordinary text. Playwright's HTML report has one
picture of its own in its page, the same from version 1.40 to 1.66; when a later version changes
it, the report's page is left out until Tropis knows the new one, or a list names it. A stage
could still write a picture of a test into its coverage report, where only the guide forbids it.

## FW-162: What a project's script prints passes a filter that removes secrets before it reaches the log

**Covers:** secrets, job log, annotations, run summary, masks, background processes, Playwright, pipeline

**Date:** 2026-12-30 · **Status:** Accepted; built by the backlog item
`stage-output-is-cleaned-before-it-reaches-the-log`. FW-164 gives the filter to a project's own
workflow.

**Context:** `pipeline.mjs` handed each script the job's log directly, so nothing could read what
it printed first. GitHub hides the values it holds as secrets, as they are written. It never knows a
session cookie or a one-time code, nor a secret in the form a URL or base64 gives it. A failed
browser test prints all of these: the text a field refused, the headers of a call that timed out,
the values of a page's fields.

**Decision:** (1) Where `CI` is set, `pipeline.mjs` runs every script whose output goes to the log
through `log-filter.mjs`, a process of its own that is tied to no stage. (2) It removes what the
search of FW-159 finds, from one set of patterns in `find-secrets.mjs`. (3) Each finished line is
searched with the last printed lines before it, and printed at once; a value that comes before
what it is for waits, a second at most. (4) What was found once is removed from then on. (5) The
result is searched again, and a line that still holds something is left out whole, with a notice.
(6) An annotation is cleaned as the lines it stands for. `::add-mask::` passes unchanged where
GitHub obeys it, and its value is learned. (7) A script's summary goes to a file of its own and
reaches the run's summary only cleaned. (8) The filter ends when the script does, half a second
later when a process it started still holds its output, and its status is the script's.

**Alternatives considered:**

- *Failing the stage on a find, as for evidence.* A failed test prints such values as a matter of
  course, and its failure must stay readable.
- *Asking GitHub to hide each value found, with `::add-mask::`.* It works only for lines after it,
  and the command itself is a line that holds the value.
- *Keeping the whole output until the script ends.* It would need no context rules, but a stage
  that hangs would show nothing.
- *Searching each line alone.* The field a value was typed into is named some lines before it.
- *A pipe through a shell command in each project's scripts.* Every project would have to add it,
  and a pipe loses the script's status unless the script is written for it.
- *Waiting for every process that holds the output.* One forgotten background loop keeps the job
  running to its limit.

**Consequences:** A value printed before anything marks it as secret stays in the log. A value of
six characters or more that is also an ordinary word is removed wherever it stands, unless the
project marks its secret as not a password. A background process that prints after its script
ended is ended by the system when it writes. Standard output and standard error are read apart, as
GitHub's runner already does, so two lines written to both at one moment may change places. The
output of the three scripts whose answers `pipeline.mjs` reads itself is not cleaned. It needs
`mkfifo`, which Linux and macOS have.

## FW-163: A workflow of the main branch's own, given every secret, compares each pull request with their values

**Covers:** saved secrets, passwords, pull_request_target, saved-secrets.mjs, commit status, required check, forks, auto-merge

**Date:** 2026-12-30 · **Status:** Accepted; built by the backlog item
`a-saved-secret-in-a-pull-request-holds-the-merge`. Extends FW-157.

**Context:** FW-157 finds keys by their form, and an ordinary password has none: only its
value tells. GitHub gives a workflow the values, but on `pull_request` that workflow is the
pull request's own copy, so whoever is judged could change the judge, or print the values.

**Decision:** `tropis-saved-secrets.yml` runs on `pull_request_target`, which takes the
workflow from the default branch. FW-087 turned that trigger down for the branch sweep, whose
job was to run the project's own scripts with its secrets; this job runs one shipped script and
nothing of a pull request. Its protections stand in the workflow's text, and a guard fails when
any is missing: the default branch checked out and no token kept; commits read as git data, with no
diff program the repository names; no package, no cache, and no action but GitHub's checkout
at an exact commit; the values given to one step; a token that reads the code and sets a
commit status; always a machine of GitHub's, whatever `TROPIS_RUNS_ON` says. Output names a
file and a secret. An error is printed by its type alone, because the message of `JSON.parse`
quotes its input. A fork's pull request and a public repository are compared with nothing,
since pass or fail would answer an outsider's guess.

**The result is a commit status, `saved secrets`, on the pull request's head.** A required
check has to be on the head. The run belongs to the default branch's commit, and GitHub's
documentation does not say where its own check is shown. The job has no `if`, since GitHub
counts a skipped check as passed: a step decides, and says why.

**A required status changes what the merge scripts read.** `main-status.mjs` reads commit
statuses beside check runs. `auto-merge.mjs` took a pull request that reads blocked for one
whose pipeline has started; this check runs on drafts too, so where it is required the script
waits until it has passed, reads the pull request again, and sets nothing where it failed.
Otherwise a pull request whose pipeline run was lost would merge untested once this check
passed, because the draft's skipped gate counts as passed.

**Rejected:**
- *Comparing in the framework stage.* A pull request can change what runs there.
- *An optional feature.* It would start switched off, and the project that most needs it
  would not know. A project that wants none deletes the file, and updates respect that.
- *Comparing with a hash of each value.* The hashes of short passwords can be guessed, and
  would have to be kept somewhere.
- *Making the status required during the update.* No pull request open at that moment has
  it, so each would be held until its next push.

**Consequences:** About one billed minute for each push to a pull request. Only secrets the
repository or its organisation holds are compared: those of a GitHub environment are not given
to this job, and the run names the ones the project's list knows of. A password saved nowhere is
not found. A replaced secret stops holding its pull request at the next run, since the
comparison is with today's values. A pull request stacked on another is compared without the
other's commits, as in FW-157, and one pointed at another branch is compared again only at its
next push. The name of a file is compared only when lines are added to it. Anyone who can push
to the repository could set a commit status of the same name by hand: this check catches a
mistake, not someone set on getting a password in. In a merge queue the status is never set, so
it cannot be required there. The whole path has run only against a server the tests start; its
first run on GitHub is in a project that takes the release.

**Amended 2027-01-02 — a public repository does without the workflow.** Since December 2026 GitHub
disables `pull_request_target` in a public repository unless its owner allows it. Each run there
ended before it had a job, and a project that required the status could merge nothing. The
comparison refuses to run there anyway, so the workflow is of no use. Setup's command, and a take
in a project whose settings say `"public": true`, delete it and its entry with
`saved-secrets.mjs remove`; an edited workflow is kept and named. Turned down: another event, since
no other gives a workflow the secrets and keeps the pull request from changing it; a condition on
the job, which GitHub reads only after the event; and switching the workflow off on GitHub, a
setting no file shows. The project's own setting decides, not GitHub's answer, because a take asks
GitHub nothing. So a public project that never wrote the key keeps the failing runs until it does.

## FW-164: A project's own workflow gets the evidence search and the log filter from one command that is told the secrets and the folders

**Covers:** secrets, own workflows, run-own, evidence, job log, TROPIS_SECRET_NAMES, artifacts, GITHUB_OUTPUT

**Date:** 2026-12-31 · **Status:** Accepted; built by the backlog item
`own-workflows-can-run-the-same-secret-checks`. Extends FW-159, FW-161 and FW-162.

**Context:** The search and the filter came only with `pipeline.mjs run <stage>`, which takes its
secrets from the project's list by the stage's name and runs that stage's script. Tests that run
elsewhere, such as after a merge, are no stage. Each project would build a check of its own, or
have none there.

**Decision:** (1) `pipeline.mjs run-own --secrets <names> --upload <folder> -- <command>` runs any
command with its log cleaned, then searches the named folders, with the code and the settings a
stage uses. (2) The secrets are named as the step's variables, and their values are read from
there. (3) The names cannot be left out: a step without secrets says `none`, and in CI a name the
step does not have stops it. (4) The folders are named too, and `evidence=checked` is written only
when one of them was there to search, so a slip in the only name uploads nothing. (5) The status is
the command's, or 1 when only the search failed.

**Alternatives considered:**

- *Taking `TROPIS_SECRETS`, as a stage does.* The workflow would write each secret into a JSON text,
  and again under `env` for the tests to read. The block that `stage-secrets.mjs` fills is written
  from a line of the project's list, and a workflow Tropis does not know has none.
- *A line of its own in the project's list for each such workflow.* Tropis would have to follow
  workflows it neither ships nor starts.
- *Two commands, one before the tests and one after.* A step that is forgotten or skipped would
  leave a workflow that looks protected, and the exit status would be split.
- *Searching fixed folders only.* The project's tests write where they like, and a folder the
  command did not look in would be uploaded beside one it did.
- *Going on without the names, with a warning.* The upload would say it was checked.

**Consequences:** A secret the workflow does not name is neither searched for nor removed: only the
workflow knows which of its variables is one. Where several folders are named, one that was not
there is only named in the log, because tests may leave none; so a wrong name beside a right one is
not caught. The command covers its own step. Deleting what a job leaves on a project's own runner stays
a step of the workflow, since the upload comes between.

## FW-165: Shipped workflows and this repository's own name each outside action by commit, and this repository looks for newer ones before each release

**Covers:** GitHub Actions, uses, version tags, pinned commits, Dependabot, shipped workflows, own workflows, /release

**Date:** 2026-12-31 · **Status:** Accepted; built by the backlog item
`shipped-workflows-name-actions-by-exact-commit`.

**Amended 2027-01-02 by `tropis-own-workflows-name-actions-by-exact-commit`:** (2) covers this
repository's own workflows too, which until then used version tags.

**Context:** The shipped workflows used actions by a version tag, such as `actions/checkout@v7`.
Whoever owns the action moves that tag at each of its releases, and can move it to anything. So a
project's pipeline could change on a day the project changed nothing. Naming a commit stops that, and
stops fixes arriving by themselves too.

**Decision:** (1) Each outside action in a shipped workflow is named by its full commit, with its
whole version in a comment, and stands at one commit everywhere. The guard `shipped-actions` holds
it. (2) .github/scripts/shipped-actions.mjs, this repository's own, compares each commit with the
action's tags and writes newer ones. `/release` here runs it before the pre-flight, because a commit
reaches a project only with a release. This repository's own workflows take the same form, at the
same commits, and the guard and the script read them too, apart from the installed copies of
the shipped ones, which follow the release installed. A copy is known by its name in
`templates/github/`, so one that is renamed or dropped there is read as this repository's own until
the release without it is installed. (3) It takes newer releases of the same major version. A new
major version is named, and gets a backlog item. (4) A version whose tag names another commit than
ours is reported and never followed. (5) A project's own workflows are left alone, a copy of the
pipeline it keeps included, and the operator guide says so.

**Rejected:**
- *Dependabot here.* It opens a pull request whenever an action has a release. The pipeline refuses
  one without a backlog item, and between two of our releases it helps nobody.
- *Checking in the release job.* A release of an action in the middle of ours would stop it.
- *A check in each project.* It would hold a project to a choice about its own workflows.
- *Only the major version in the comment.* It could not be compared with a tag that stays, and a
  reader could not tell which release runs.

**Consequences:** Between two releases of Tropis a project does not get a fix made to an action; one
that cannot wait is a reason to release. The commits hold the actions' own code, not what an action
fetches while it runs.

## FW-166: The project's own workflow names the GitHub environment a shipped deploy runs in, and a pull request's run never gets it

**Covers:** GitHub environment, deploy secrets, staging, deploy job, workflow inputs, OpenID Connect, branch limit

**Date:** 2026-12-31 · **Status:** Accepted; built by the backlog item
`shipped-deploys-can-use-a-github-environment`. Extends FW-158.

**Context:** A workflow on any branch can read a secret of the repository. GitHub's answer is an
environment limited to the main branch, whose secrets reach only a job that names it. A job that
calls a shared workflow cannot name one, so the shipped `deploy` jobs have to, and only the project
knows the name.

**Decision:** (1) `tropis-pipeline.yml` takes `deploy-environment` and `tropis-staging.yml` takes
`staging-environment`, both empty by default, and only the `deploy` job of each reads its own.
(2) Its value is empty in any run a pull request started, whatever the project wrote. (3) The
operator guide gives the order: limit the environment, add the secret, name the environment, see a
deploy work in it, delete the repository's copy. (4) Updates offer it as an optional feature.

**Alternatives considered:**

- *A repository variable, as for the runner.* It changes without a pull request, which suits a
  runner that is off. Where a deploy's keys live should show in the repository and be reviewed.
- *A fixed name, such as `production`.* A run that names an environment GitHub does not know creates
  it, so every project would get one nobody limited.
- *A second deploy job for the main branch.* The condition already keeps a pull request's run out,
  and GitHub gives an environment's secrets only to a job in it. The split would change the
  structure of every copy a project owns.
- *Checking from the pipeline that the environment exists and is limited.* It would ask GitHub on
  every run about something set up once, by the person who follows the guide's first step.

**Consequences:** An empty name puts the job in no environment and records no deployment; GitHub
does not document that, and it was seen in a run there. A misspelt name passes while the
repository's copy still exists, so the guide says what to look at before deleting it. A deploy that
signs in to a cloud without a saved key sends another subject once it runs in an environment. A
secret that another script needs too cannot move. The check for saved secrets does not see one that
moved (FW-163).

## FW-167: A project approves each upload of its own workflows once, for what it uploads

**Covers:** uploads, own workflows, allowedUploads, workflow-uploads.mjs, artifacts, composite actions, first record

**Date:** 2026-12-31 · **Status:** Accepted; built by the backlog item
`own-workflows-upload-only-what-is-approved`. Stands beside FW-164.

**Context:** What a stage of the pipeline uploads is searched first (FW-159), and a project's own
workflow can ask for the same (FW-164). One that does not ask is seen by nobody, and an upload
step is three lines in a diff.

**Decision:** (1) A framework check lists each step of the project's own workflows that uploads
files, and fails on one that `allowedUploads` in `.tropis/project.json` does not approve with a
reason. (2) An entry names the file, the step and what it uploads: the action without its version
and the values it is given, apart from secrets and settings that say nothing of the files, or the
command's line. A step that passes values to a local action or workflow that uploads is listed with
them. (3) What counts is a stated list of
actions and commands; a line that could be a download counts. The steps of a local action are read
too. (4) The take that brings the check records what the project has, once, with a reason that says
nobody has looked at it. A project without uploads gets an empty list, so that nothing later is
recorded unseen.

**Alternatives considered:**

- *Approving a step by its name alone.* Its path could then grow from a report to the whole folder
  with nobody asked.
- *Comparing the whole step.* Each new version of an action would ask again, and a question asked too
  often is answered without looking.
- *Recording only the inputs whose names say which files.* An input nobody thought of would change
  with nobody asked; recorded, it asks once too often.
- *Refusing any upload that does not run `run-own` first.* A build or a page is no test evidence, and
  a project may have good reason to upload one.
- *A file of its own beside `workflow-triggers.yaml`.* The take runs where no package is installed,
  and writes JSON by itself. The approved keys stand in the settings already.
- *Failing on what a project has today, or passing until it writes a list.* The first turns every
  project red on the day of the update; the second is a check that deleting the list switches off.
- *Failing on an entry whose step is gone.* Taking an upload out would turn a run red, to guard
  against an upload that was approved once.

**Consequences:** An upload in a script that a step starts, or in another repository's action under
a name that does not say so, is not seen, and neither is a command outside the list or a
value or a folder set outside the step, such as an input's default; the guide says it. A recognisable key in an upload's line is
replaced by its kind, since the entry is committed and the message printed. The take reads the workflows with
the project's own `yaml` package, so `check-version.mjs` keeps its scratch copy's packages for it; a
take without them names the command to run. The check holds a merge: a workflow that the pull request
starts has run by then. A new way to upload is a release of Tropis, and may find a step in a project
that nothing found before.

## FW-168: The documentation is built in a job that can only read, and a second job publishes the folder it is handed

**Covers:** user documentation, tropis-docs.yml, publish.sh, job permissions, secrets, artifacts, compromised packages

**Date:** 2027-01-02 · **Status:** Accepted; built by the backlog item
`documentation-is-built-without-write-access`. Amends FW-109.

**Context:** The one job of `tropis-docs.yml` installed the site generator's packages and then ran the
project's upload script, so a compromised package ran with what the upload was given: often write
access to the repository, and the secrets listed for `docs`.

**Decision:** (1) `build` installs and builds. Its token can only read the repository, it names no
secret, and its checkout keeps no token. (2) `publish` has the permissions the calling job grants and
the secrets for `docs`. It installs and builds nothing, and restores no package cache, which a build
can write. (3) The folder travels as one tar archive in an artifact, and `publish` refuses one that
holds a link or a file with a second name, which the build never leaves. (4) The whole workflow runs
once at a time, as the one job did, since a build decides from the tags whether it is the newest.
(5) `user-docs.mjs publish` refuses a folder built before a newer major.minor was tagged: a failed
upload can be run again alone, and would otherwise put old pages back in `latest/`. A newer patch of
the same version is not seen, as before the split: both have one folder, and the guide says so. A newer version tagged in the
moment between the two jobs stops the older one's upload too, and the message says what to re-run.

**Alternatives considered:**

- *An artifact of loose files.* It leaves out hidden files unless told, and refuses some names.
- *No permissions at all for the build.* A private repository could not be checked out.
- *Dropping the rights between two steps of one job.* A job's token is one for all its steps, and what
  a step leaves running or changed on the machine is there for the next.
- *Checking the built pages before publishing.* Nothing can tell a page a bad package changed from a
  good one; the split protects the repository and the secrets.

**Consequences:** A release costs two short jobs. A calling job that lists permissions, or whose workflow does, must include
`contents: read`, or GitHub does not start the run; that was needed in a private repository already.
What `publish.sh` installs itself still runs with its rights. On a runner of the project's own both
jobs may share a machine, and the split is then weaker. The guide says all three.
