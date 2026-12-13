# Every production dependency's licence is checked and credited — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** a project that writes `allowed-licences.yaml` at its root has its framework
checks fail on a production dependency, in any npm lock file, whose licence the list does
not allow, naming the package and the licence; `npm --prefix .tropis run notices` writes
`THIRD-PARTY-NOTICES.md` from the installed tree, crediting each production dependency
with its licence and licence text, and the checks fail while that file credits other
packages than the lock files hold. A shipped rule says adding to the list is the
developer's decision.

**Backlog item:** `dependency-licences-are-checked` in `feature-catalog.yaml` (type
feature). No spec: the backlog item, the comment above it, and this plan.

**One plan:** what becomes true is one sentence — a project's production dependencies
are held to the licences it allows and credited in a generated notices file. The check,
the generator, the guard that compares them and the rule that carries the check are one
mechanism; none is useful alone.

**Model tier: Medium.** The messages, the file formats, the rule and the tests are
specified below; the executor writes one module and its tests against them, which takes
judgment about code but none about the design.

**Merge authority: parent review.** The specifying session reviews, runs the fresh-agent
check of the new rule, writes the review record, moves the backlog item to `shipped` and
merges. Stop after Task 7. Do not open a pull request, edit `feature-catalog.yaml` or
merge.

**Merges after:** end-to-end-evidence-on-every-run, shipping-an-item-closes-its-issues, branch-environment-net-cannot-fail-silently, release-tags-cannot-move, stage-failures-are-annotated

**No manual check is owed:** nothing has a screen. **The fresh-agent check is the
specifying session's**, at review: it wrote the rule text below.

## Why

A project whose product is closed-source learns at build time, not in a procurement
review, that a dependency's licence would oblige it to publish its source. Today no check
reads a licence, so such a dependency reaches the main branch with nothing objecting, and
the attribution permissive licences require (MIT, for one, requires its copyright and
permission notice in every copy) is met only when a bundler happens to keep library
banners. Raised by first-adopter's upstream flush, from its queue entry of 2026-10-27.

**Chosen:**

- **Licences are read from npm lock files, not from the installed tree.** A lock file of
  version 2 or 3 records, for each package under `node_modules/`, its version, its
  declared licence (`license`) and whether it is development-only (`dev: true`). The
  framework stage, which runs `npm --prefix .tropis test`, installs only `.tropis/`'s own
  packages, never the product's; reading the lock file lets the check run there on every
  pipeline run at no extra cost.
- **The notices file is generated from the installed tree**, because licence text is not
  in the lock file: the generator reads each production package's licence files from
  `node_modules`.
- **The guard compares what the notices file credits — each package's name, version and
  licence — with the lock files**, not the licence text. A version published to npm never
  changes, so the same name and version mean the same licence text; comparing the set
  catches every case the generator would change, without installing the product's
  dependencies in the framework stage.
- **Optional packages are credited without their licence text.** npm records
  platform-specific optional packages in the lock file but installs only the one for the
  current platform, so copying their text would make the file differ between machines.
- **The allowed list is the product's file at the repository root**, `allowed-licences.yaml`,
  beside `THIRD-PARTY-NOTICES.md`. It is not a framework setting under FW-045: it holds
  the product's own decisions, as a README skeleton or a staging pipeline does, and an
  update never writes to it. Setup ships a template into `.tropis/templates/` and writes
  nothing at the root; a project adopts the check by writing the file. Without it,
  nothing is checked.
- **A new shipped rule, `dependencies`**, delivered for package manifests, lock files,
  the allowed list and the notices file, carries the check and says an agent never adds
  to the list.
- **Lock files are found by walking the tree**, skipping `node_modules` and every folder
  whose name starts with a dot (`.git`, `.tropis` and other tooling). Not with git: the
  self-check's export has no `.git`.
- **A licence expression is read as SPDX writes it**: `A OR B` is allowed when either
  side is, `A AND B` when both are, `AND` binding tighter than `OR`, parentheses
  grouping, and `X WITH Y` one identifier. Identifiers compare without regard to case.

**Rejected:**

- **A licence-checking package**, such as `license-checker`: it adds a dependency, and
  reads the installed tree, which the framework stage does not have.
- **Installing the product's dependencies in the framework stage** to compare the full
  text: it costs an install on every pipeline run, for a difference a published version
  cannot have.
- **Lock files other than npm's** (`yarn.lock`, `pnpm-lock.yaml`): no project using
  Tropis has one. The rule says only npm lock files are read.
- **Listing permissive licences in the shipped template.** Which licences a product may
  ship is the developer's decision; the template lists none, so every dependency fails
  until the developer chooses.

## What the specifying session verified on 2026-12-12, against `origin/main` at `f849469`

(git 2.43, node v22, npm 10, Linux x86_64, in a Claude Code cloud session.)

- `.tropis/package-lock.json` has `"lockfileVersion": 3`; of its 290 entries under
  `packages`, the root entry `""` has no `license` and every other has `license` as a
  string; development-only entries carry `"dev": true`, and platform packages such as
  `node_modules/@parcel/watcher-darwin-arm64` carry `"optional": true`.
- `scripts/pipeline.mjs`, `runStage` (near line 1562): the `framework` stage runs
  `npm --prefix .tropis test`, then `pipeline/framework.sh` when the project has one.
  `classify` (near line 265) plans `framework` as `run` on every run.
- `scripts/set-up-project.sh` copies the installed guards by name in one `cp` (near line
  117, ending with `workflow-triggers.test.js`), the templates into `.tropis/templates/`
  in a `cp` that includes `"$BP"/templates/workflow-triggers.yaml` (near line 139), and
  writes `.tropis/package.json` from `templates/package.json` with `sed` (near line
  156). `scripts/installed-scripts.txt` names every script copied into `.tropis/scripts/`;
  its last line is `user-docs.mjs`.
- `guards/set-up-project.test.js` lists every file setup writes (near line 145) and
  asserts what setup does not write (near line 200).
- `guards/take-version.test.js` has the case
  `never touches a project's own README skeleton or settings` (near line 366), built with
  `inWorld`, `write`, `w.commit()`, `w.release(...)` and `w.take(...)`.
- `templates/rule-areas.json` holds the areas of the five shipped rules; `rules/` holds
  `catalogs.md`, `harness-scripts.md`, `learnings.md`, `planning.md`, `tests.md`, each
  starting `# <title>` then `<!-- layer: framework -->`. `scripts/take-version.mjs` adds
  a shipped rule's area that a project's `.claude/rule-areas.json` lacks (near line 785),
  so a new rule reaches projects on update. `guards/default-rule-areas.test.js` checks
  the template's areas.
- `guards/backlog-words.test.js` refuses the words arc, story point and the backlog's
  old name in rules, commands, framework documents and template documents, outside
  backticks.
- `scripts/check-conformance.sh` composes a clean project from `fixtures/base/` (no
  `package-lock.json`, no `allowed-licences.yaml`) and lists each planted defect as
  `<defect>:<guard>` in `CASES`; the last line is `unrecorded-trigger:workflow-triggers`.
  A defect folder's files are laid over the clean project.
- `scripts/workflow-triggers.js` and `guards/workflow-triggers.test.js` are the shape to
  follow: a module with `projectFindings(root)`, an installed guard asserting it is `[]`,
  and a not-installed `-check` guard testing the module case by case.
- `templates/package.json` has scripts `test`, `next`, `board`, `dispatch`, `sprint`,
  `rules`, `docs`, `prepare`.
- `templates/README.md` (the operator guide) has sections `## What to type`,
  `## The product's user documentation`, `## Where the framework lives`, `## The pipeline`.
- The last decision record in `framework/DECISIONS.md` is FW-110. `RELEASES.md` has
  `### What to do by hand` and `### What you can now do` under `## [Unreleased]`.
- No file in the repository is named `allowed-licences.yaml`, `THIRD-PARTY-NOTICES.md`,
  `dependency-licences.mjs` or `dependencies.md`.

---

## Delivers

dependency-licences-are-checked

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-licences -b plan/dependency-licences-are-checked origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency.** Node's standard library and `yaml` through
  `scripts/load-yaml.mjs`. Do not lower, skip or delete a guard or a test.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or computer
  names in anything committed or in the handover. Fixture packages have invented names.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from (`scripts/workflow-triggers.js`
  and `guards/workflow-triggers-check.test.js` are the shapes to follow).
- **Text given in a block below is written verbatim.** Rewrap nothing, reword nothing.

## Acceptance criteria and the tests that run them

| # | Criterion (short) | Test |
|---|---|---|
| 1 | the pipeline fails on a licence outside the list, naming package and licence | `guards/dependency-licences-check.test.js`, the licence cases (whole findings array); the conformance defect `disallowed-licence` caught by the installed guard, which the framework stage runs |
| 2 | the list is a product-owned root file, read by the shared check; an update never writes it | `guards/dependency-licences-check.test.js`, *reads the list at the root*; `guards/set-up-project.test.js`, setup writes neither root file; `guards/take-version.test.js`, the new case |
| 3 | a notices file generated from the installed tree credits every production dependency with its licence | `guards/dependency-licences-check.test.js`, the `notices` cases over a planted installed tree |
| 4 | one command regenerates it; a guard compares the committed copy with a fresh run | `guards/dependency-licences-check.test.js`, *the notices command* and the comparison cases |
| 5 | development-only dependencies are out of scope, and the check says so | `guards/dependency-licences-check.test.js`, the dev cases and *says development-only dependencies are not checked* |
| 6 | nothing names a product; a project adopts it by writing its list | `guards/dependency-licences-check.test.js`, *checks nothing without the list* |
| 7 | the rule says adding a licence or exception is the developer's decision, never an agent's | `guards/dependency-licences-check.test.js`, *the dependencies rule*; `guards/default-rule-areas.test.js`, the new case |

Tag each case on the line above it as the tests rule says, for example
`// covers unit: dependency-licences-are-checked#1`.

## The change

### 1. `scripts/dependency-licences.mjs` (new, installed)

An ES module. First line `// Shared machinery: no part of this file is project-owned.`,
then a module comment saying: it checks every production dependency in the project's npm
lock files against `allowed-licences.yaml` and compares `THIRD-PARTY-NOTICES.md` with
them; it reads lock files, not the installed tree, so it runs where only `.tropis/` is
installed; development-only dependencies are not checked; `notices` writes the notices
file from the installed tree; a project without `allowed-licences.yaml` is not checked;
installed at `.tropis/scripts/` and called by `.tropis/guards/dependency-licences.test.js`
and by `npm --prefix .tropis run notices`. Import YAML with
`import YAML from './load-yaml.mjs';`.

Exports:

- `ALLOWED` = `'allowed-licences.yaml'`, `NOTICES` = `'THIRD-PARTY-NOTICES.md'`.
- `lockFiles(root)` — the path, relative to `root` with `/` separators, of every file
  named `package-lock.json` or `npm-shrinkwrap.json` under `root`, never descending into
  a folder named `node_modules` or a folder whose name starts with `.`; sorted by plain
  string comparison.
- `licenceAllowed(expression, licences)` — `true` when the SPDX expression is allowed by
  the list of identifiers `licences`, as *Chosen* describes. An expression that does not
  parse (unbalanced parentheses, an operator with nothing beside it) is one identifier,
  the whole string trimmed. Comparison ignores case. `null` (no licence) is never allowed.
- `productionPackages(lockText, lockPath)` — returns `{ packages, findings }`.
  `packages` holds, for each entry of the lock file's `packages` map whose key contains
  `node_modules/`, has no `"dev": true` and no `"link": true`, the object
  `{ name, version, licence, key, optional }`: `name` is the entry's `name` field when it
  is a string, otherwise the key after its last `node_modules/`; `licence` is the entry's
  `license` when it is a non-empty string, its `license.type` when that is a non-empty
  string, otherwise `null`; `optional` is `entry.optional === true`. An entry with
  `devOptional: true` and no `dev` is production. `findings` holds the lock file's own
  findings from the table below.
- `licenceFindings(root)` — `[]` when `root` has no `allowed-licences.yaml`. Otherwise the
  list's own findings, then for each lock file in `lockFiles` order its own findings and,
  for each production package in key order that the list does not allow and no exception
  covers, one finding.
- `noticesFindings(root)` — `[]` when `root` has no `allowed-licences.yaml`. Otherwise the
  findings comparing `THIRD-PARTY-NOTICES.md` with the production packages of every lock
  file. The file credits a package with a heading line `## <name> <version>`, a blank line
  and `Licence: <licence>`, or `Licence: none declared` when `licence` is `null`. The
  packages are compared as the set of `(name, version, licence)` over all lock files: first
  one finding for each the lock files hold and the file does not credit, then one for each
  the file credits and no lock file holds, each group sorted by name, then version, by
  plain comparison.
- `projectFindings(root)` — `licenceFindings(root)` followed by `noticesFindings(root)`.
- `notices(root)` — the text of `THIRD-PARTY-NOTICES.md`, from the installed tree, as
  shown below. Throws an `Error` whose message is the refusal below when a production
  package that is not optional is missing from the tree, or installed at another version
  than the lock file holds.

**A package's place in the installed tree** is `join(root, dirname(lockPath), key)`; its
installed version is the `version` of the `package.json` there.

**An exception** is an item of the list under `exceptions`; it covers a package when its
`package` equals the package's name and it has no `version` or its `version` equals the
package's version.

**The findings, verbatim** (`<lock>` is the lock file's relative path; `<n>` the
exception's place in the list, from 1):

| When | Finding |
|---|---|
| the list does not parse | `allowed-licences.yaml: not valid YAML, so no dependency was checked` |
| it parses but `licences` is not a list of non-empty strings | `allowed-licences.yaml: holds no list of licence identifiers under licences, so no dependency was checked` |
| `exceptions` is present and is neither a list nor null | `allowed-licences.yaml: exceptions is not a list` |
| an exception lacks `package` as a non-empty string | `allowed-licences.yaml, exception <n>: names no package` |
| an exception lacks `reason` as a non-empty string | `allowed-licences.yaml, exception <n>: states no reason` |
| a lock file does not parse as JSON | `<lock>: not valid JSON, so its dependencies were not checked` |
| a lock file has no `packages` object | `<lock>: lockfileVersion <v> records no licences. Rewrite it with npm 7 or later (npm install), and commit it.` (`<v>` is the `lockfileVersion` value, or `unknown`) |
| a production package whose licence the list does not allow | `<lock>: <name> <version> is licensed <licence>, which allowed-licences.yaml does not allow. Only the developer adds a licence or an exception to that list.` |
| a production package with no licence, no exception | `<lock>: <name> <version> declares no licence, so allowed-licences.yaml cannot allow it. Only the developer adds an exception for it to that list.` |
| the list exists and the notices file does not | `THIRD-PARTY-NOTICES.md is missing. Install the dependencies of every lock file, run npm --prefix .tropis run notices, and commit it.` |
| a package the lock files hold that the file does not credit | `THIRD-PARTY-NOTICES.md does not credit <name> <version>, licensed <licence>. Install the dependencies of every lock file, run npm --prefix .tropis run notices, and commit it.` (`<licence>` is `none declared` when `null`) |
| a package the file credits that no lock file holds | `THIRD-PARTY-NOTICES.md credits <name> <version>, licensed <licence>, which no lock file holds as a production dependency. Install the dependencies of every lock file, run npm --prefix .tropis run notices, and commit it.` |

When the list's own findings say no dependency was checked, `licenceFindings` stops after
them, and `noticesFindings` still runs. A lock file that did not parse or has no
`packages` contributes no packages.

**The refusal of `notices`, verbatim:** `notices: <place> is not installed at <version>.
Run npm ci in <folder>, then run this again.` (`<place>` is the package's place relative
to `root`; `<folder>` is the lock file's folder relative to `root`, or `the repository
root` when it is the root.)

**The notices text.** Packages are those of every lock file, one entry for each distinct
`(name, version, licence)`, sorted by name, then version, by plain comparison. When one
name and version appear in several lock files, the first in `lockFiles` order, then key
order, gives the place its text is read from. The file is, verbatim, this header:

````markdown
# Third-party notices

This product includes the packages below. Each is credited with the licence its package
declares and the licence text it ships. Development-only dependencies are not included.

Generated by `npm --prefix .tropis run notices` from the installed production
dependencies of every npm lock file in the repository. Do not edit it by hand.
````

then, for each package, a blank line, `## <name> <version>`, a blank line,
`Licence: <licence>` (or `Licence: none declared`), a blank line, and one of:

- **an optional package:** the line `Optional, and installed only where its platform
  matches, so its licence text is not copied here.`
- **a package with licence files:** for each file directly in its place whose name
  matches `/^(licen[cs]e|copying)([._-].*)?$/i`, sorted by plain comparison, separated
  by a blank line: the line `` `<file name>`: ``, a blank line, then the file's text with
  `\r\n` made `\n` and trailing whitespace removed, inside a fence of backticks one longer
  than the longest run of backticks in the text and at least three, opened with
  `<fence>text`;
- **a package with none:** the line `No licence file ships with this package.`

The file ends with exactly one newline. With no lock file, it is the header alone.

**As a program** (`process.argv[1]` resolves to this file), with the project root
`process.env.FRAMEWORK_ROOT ?? resolve(here, '../..')`:

- `notices` — writes `notices(root)` to `<root>/THIRD-PARTY-NOTICES.md` and prints
  `notices: credited <n> production dependencies from <k> lock files in
  THIRD-PARTY-NOTICES.md. Development-only dependencies are not included.` (one line),
  exit 0. On a refusal it prints the message to stderr, writes nothing, exit 1.
- `check` — prints each finding of `projectFindings(root)` on its own line and exits 1
  when there is any; otherwise prints `check: every production dependency's licence is
  allowed and credited. Development-only dependencies are not checked.` (one line), or,
  without the list, `check: no allowed-licences.yaml, so no dependency is checked.`, and
  exits 0.
- anything else — usage on stderr, exit 2.

### 2. `guards/dependency-licences.test.js` (new, installed)

```js
// Level: unit
/**
 * Fails on a production dependency, in any npm lock file of the project, whose licence
 * allowed-licences.yaml does not allow, and on a THIRD-PARTY-NOTICES.md that credits
 * other packages, versions or licences than the lock files hold. Development-only
 * dependencies are not checked. A project without allowed-licences.yaml is not checked.
 *
 * Installed in every set-up project at .tropis/guards/, so the pipeline's framework
 * stage runs it.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectFindings } from '../scripts/dependency-licences.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// Installed at .tropis/guards/, two levels below the project root. Pointed at fixtures/
// by scripts/check-conformance.sh, so this guard can be seen to fail.
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '../..');

describe("the project's production dependencies", () => {
  // covers unit: dependency-licences-are-checked#1, dependency-licences-are-checked#4, dependency-licences-are-checked#5
  it('carry allowed licences and are credited in THIRD-PARTY-NOTICES.md (development-only dependencies are not checked)', () => {
    expect(projectFindings(root)).toEqual([]);
  });
});
```

### 3. `guards/dependency-licences-check.test.js` (new, not installed)

First line `// Level: unit`, then a comment saying it tests
`scripts/dependency-licences.mjs` case by case against projects it writes into temporary
folders, the shipped template and the dependencies rule; and that it is not installed.
It reads files beside it (`resolve(here, '..')`) for the template and rule, never
`FRAMEWORK_ROOT`. Each case writes a project into a fresh `mkdtempSync` folder and
removes it after. Lock files are written as JSON objects with `lockfileVersion: 3` and a
`packages` map; packages have invented names.

Cases (each `it` tagged with the criteria it runs; assert whole arrays with `toEqual`, so
wording and order are both checked):

- **licences** (#1): a list allowing `MIT` and a lock file with a production
  `copyleft-thing` `1.0.0` licensed `GPL-3.0-only` gives exactly its finding; one with no
  `license` gives the declares-no-licence finding; `(MIT OR GPL-3.0-only)` gives none;
  `MIT AND GPL-3.0-only` gives the finding with that licence text; `mit` with the list
  `MIT` gives none; an exception `{ package: copyleft-thing, reason: … }` lets it through;
  with `version: 2.0.0` it does not.
- **`licenceAllowed`** (#1): `A OR B AND C` with list `[A]` is allowed and with `[B]` is
  not (AND binds tighter); `(A OR B) AND C` with `[B, C]` is allowed; `Apache-2.0 WITH
  LLVM-exception` needs that whole identifier; `(MIT` is one identifier.
- **production and development** (#5): a `dev: true` package licensed `GPL-3.0-only`
  gives no finding and is not in `notices`; a `devOptional: true` package is checked; a
  `link: true` entry and the root `""` entry are neither; an entry keyed
  `node_modules/a/node_modules/@scope/b` is named `@scope/b`; an entry with
  `"name": "real-name"` is named `real-name`.
- **lock files** (#1): `lockFiles` finds `package-lock.json`, `app/package-lock.json`
  and `app/npm-shrinkwrap.json` and not `node_modules/x/package-lock.json` or
  `.tool/package-lock.json`; a lock file that is not JSON and one with
  `lockfileVersion: 1` and no `packages` each give their finding.
- **the list's own findings** (#2): not YAML; `licences: MIT` (not a list) stops after
  its finding; an exception with no `package` and no `reason` gives both findings in
  that order; `exceptions: {}` gives its finding.
- **reads the list at the root** (#2): the same lock file gives the licence finding with
  `licences: [MIT]` and none with `licences: [MIT, GPL-3.0-only]` — only the root file
  changed.
- **checks nothing without the list** (#6): a project with a `GPL-3.0-only` production
  package, no `allowed-licences.yaml` and no notices file gives `[]` from
  `projectFindings`.
- **the notices** (#3): over a planted installed tree — a root lock file and an
  `app/package-lock.json`, with `node_modules/<name>/package.json` files holding the
  versions and licence files — `notices(root)` equals, verbatim, a text the test writes
  out in full, which holds: a package with `LICENSE` (with a `\r\n` line ending and
  trailing blank lines in the planted file), one with `LICENSE` and `LICENSE-APACHE`, one
  whose licence text holds a run of three backticks (fence of four), one with no licence
  file, one `optional: true` package that is not installed, one name and version in both
  lock files (one entry), and a `dev: true` package that is left out. Two packages whose
  names sort differently from their keys show the order.
- **refuses an uninstalled tree** (#3): a production package missing from the tree, and
  one installed at another version, each make `notices` throw the refusal, verbatim.
- **the notices comparison** (#4): with the list allowing every licence, the text
  `notices(root)` returns, written to `THIRD-PARTY-NOTICES.md`, gives `[]` from
  `projectFindings`; deleting the file gives the missing finding; dropping one package's
  section gives the does-not-credit finding; a section for a package no lock file holds
  gives the credits finding; a package whose lock entry's licence changed gives both, in
  that order.
- **the notices command** (#4): `templates/package.json` has the script
  `"notices": "node ./scripts/dependency-licences.mjs notices"`; running
  `node scripts/dependency-licences.mjs notices` with `FRAMEWORK_ROOT` set to a planted
  project writes a file equal to `notices(root)` and prints the line from change 1; on an
  uninstalled tree it exits 1 and writes nothing; `check` exits 1 printing a finding on a
  disallowed licence and 0 printing its passing line otherwise.
- **says development-only dependencies are not checked** (#5): the installed guard's
  file text contains `development-only dependencies are not checked`; the `check`
  passing line and the notices header each contain `Development-only dependencies are
  not`.
- **the template** (#2): `templates/allowed-licences.yaml` parses, has `licences: []`
  and `exceptions: []`, and as a project's list with no lock file gives `[]`.
- **the dependencies rule** (#7): read `rules/dependencies.md`, make every run of
  whitespace one space, and assert it contains each of: `` `allowed-licences.yaml` ``,
  `Only npm lock files are read.`, `Development-only dependencies are not checked`,
  `is the developer's decision. An agent never makes it`,
  `` run `npm --prefix .tropis run notices` ``.

### 4. `templates/allowed-licences.yaml` (new)

Verbatim:

```yaml
# The licences a production dependency of this product may carry, as SPDX identifiers
# (https://spdx.org/licenses/). To have them checked, copy this file to the root of the
# repository and list them. The copy is the product's own: an update never writes to
# it. Adding a licence or an exception is the developer's decision; an agent never
# makes it.
#
# .tropis/guards/dependency-licences.test.js reads every package-lock.json and
# npm-shrinkwrap.json in the repository and fails on a production dependency whose
# licence this list does not allow, or that declares none. Development-only
# dependencies are not checked. (MIT OR Apache-2.0) is allowed when either side is,
# and MIT AND ISC when both are.
#
#   licences    the identifiers allowed
#   exceptions  optional: packages let through whatever their licence, each with
#               package  its name
#               version  optional: only this version
#               reason   why the developer allowed it
licences: []
exceptions: []
```

### 5. `rules/dependencies.md` (new) and `templates/rule-areas.json`

`rules/dependencies.md`, verbatim:

```markdown
# Dependency licence rules
<!-- layer: framework -->

These fire when someone adds, upgrades or removes a dependency, or edits the licences
the product allows.

- **A production dependency's licence is checked before it reaches the main branch.**
  Where the project keeps `allowed-licences.yaml` at its root, the framework checks read
  every npm lock file in the repository and fail on a production dependency whose
  licence the list does not allow, or that declares none, naming the package, its
  version and its licence. Development-only dependencies are not checked: they do not
  ship with the product. Only npm lock files are read. A project without the list is
  not checked.
- **Adding a licence or an exception to `allowed-licences.yaml` is the developer's
  decision. An agent never makes it**, not to turn a check green and not because a plan
  needs the dependency. It stops and puts to the developer the package, its licence, and
  what that licence would oblige the product to do. A licence that obliges a
  closed-source product to publish its source reaches the main branch only by that
  decision.
- **`THIRD-PARTY-NOTICES.md` credits every production dependency with its licence, and
  is generated, never edited by hand.** After a change to a lock file, install the
  dependencies, run `npm --prefix .tropis run notices` and commit the file with the
  change. The checks fail while it credits other packages, versions or licences than the
  lock files hold.
```

In `templates/rule-areas.json`, add after the `"catalogs"` line, keeping the keys'
alignment style of the file:

```json
  "dependencies": ["package.json", "**/package.json", "package-lock.json", "**/package-lock.json", "npm-shrinkwrap.json", "**/npm-shrinkwrap.json", "allowed-licences.yaml", "THIRD-PARTY-NOTICES.md"],
```

In `guards/default-rule-areas.test.js`, add a case tagged
`// covers unit: dependency-licences-are-checked#7`:
`hands the dependencies rule to whoever edits a manifest, a lock file, the allowed list or the notices`,
asserting every glob above is in `areas.dependencies`.

### 6. Setup, conformance and the command

- `scripts/installed-scripts.txt`: add the line `dependency-licences.mjs` at the end.
- `scripts/set-up-project.sh`: add `"$BP"/guards/dependency-licences.test.js \` after the
  `workflow-triggers.test.js` line of the guard copy, and
  `"$BP"/templates/allowed-licences.yaml \` after the `workflow-triggers.yaml` line of
  the templates copy.
- `templates/package.json`: add `"notices": "node ./scripts/dependency-licences.mjs notices",`
  after the `"docs"` script.
- `guards/set-up-project.test.js`: add `'.tropis/guards/dependency-licences.test.js'` and
  `'.tropis/templates/allowed-licences.yaml'` to the expected list, and, beside the
  `workflow-triggers` assertions, tagged `// covers unit: dependency-licences-are-checked#2`,
  that `allowed-licences.yaml` and `THIRD-PARTY-NOTICES.md` do not exist at the set-up
  project's root.
- `guards/take-version.test.js`: after the case
  `never touches a project's own README skeleton or settings`, add a case in its shape,
  tagged `// covers unit: dependency-licences-are-checked#2`:
  `never touches a project's allowed licences or its notices`. It writes
  `allowed-licences.yaml` (`licences: [MIT]\nexceptions: []\n`) and
  `THIRD-PARTY-NOTICES.md` (any text) at the project root, commits, releases `v0.2.1`
  with a line added to `templates/allowed-licences.yaml`, takes it, and asserts the
  status is 0, both root files are byte-identical, no `.new` beside either, and
  `.tropis/templates/allowed-licences.yaml` holds the added line.
- `fixtures/defects/disallowed-licence/`: `allowed-licences.yaml`
  (`licences: [MIT]` and `exceptions: []`), `package-lock.json` (`lockfileVersion: 3`, a
  root entry, `node_modules/copyleft-thing` `1.0.0` licensed `GPL-3.0-only`, and
  `node_modules/permissive-thing` `1.0.0` licensed `MIT`), and `THIRD-PARTY-NOTICES.md`
  crediting both exactly as `notices` would with no licence file, so the guard's only
  finding is the licence. In `scripts/check-conformance.sh`, `CASES`, after
  `unrecorded-trigger:workflow-triggers`, add `disallowed-licence:dependency-licences`.

### 7. Documents

- `templates/README.md`: insert before `## Where the framework lives`, verbatim:

  ```markdown
  ## Your dependencies' licences

  To have the framework checks hold your product's dependencies to the licences you
  allow, copy `.tropis/templates/allowed-licences.yaml` to the root of the repository
  and list the SPDX identifiers your product may ship. The checks then read every npm
  lock file in the repository and fail on a production dependency whose licence the list
  does not allow, or that declares none, naming the package and its licence. An
  exception lets one package through, with the reason. Which licences to allow is your
  decision; an agent never adds one. Development-only dependencies are not checked.

  With the dependencies installed, `npm --prefix .tropis run notices` writes
  `THIRD-PARTY-NOTICES.md`, crediting each production dependency with its licence and
  the licence text it ships. Commit it; the checks fail while it credits other packages
  than the lock files hold, so run it again after each change to a lock file.
  `node .tropis/scripts/dependency-licences.mjs check` runs the check alone.

  ```

- `framework/DECISIONS.md`: append `## FW-111: A production dependency's licence is
  checked against the product's own list, and a generated file credits each`, in the
  shape of FW-110 (Date 2026-12-12, Status Accepted, raised by first-adopter's upstream
  flush from its queue entry of 2026-10-27; Context — *Why*; Decision — the *Chosen*
  items; Alternatives considered — the *Rejected* items; Consequences — a project is
  checked only once it writes its list, the framework stage needs no install of the
  product's dependencies, a change to a lock file needs the notices regenerated with the
  dependencies installed, and a lock file other than npm's is not read). If another
  plan has taken FW-111 by the time you rebase, take the next free number, use it in
  `RELEASES.md` too, and say so in the handover.
- `RELEASES.md`: under `## [Unreleased]`, `### What you can now do`, add as the last
  bullet, verbatim:

  ```markdown
  - **The framework checks can hold your product's dependencies to the licences you allow.** Copy `.tropis/templates/allowed-licences.yaml` to your repository's root and list the licences your product may ship; the checks then fail on a production dependency in any npm lock file whose licence the list does not allow, naming the package and its licence. `npm --prefix .tropis run notices` writes `THIRD-PARTY-NOTICES.md`, crediting each production dependency with its licence text, and the checks keep it current. Development-only dependencies are not checked, and a project without the list is not checked at all (FW-111).
  ```

## File Structure

| File | Change |
|---|---|
| `scripts/dependency-licences.mjs` | new: the check and the generator (change 1) |
| `scripts/installed-scripts.txt` | one line |
| `guards/dependency-licences.test.js` | new, installed (change 2) |
| `guards/dependency-licences-check.test.js` | new (change 3) |
| `templates/allowed-licences.yaml` | new (change 4) |
| `rules/dependencies.md` | new: the rule (change 5) |
| `templates/rule-areas.json` | the `dependencies` area |
| `guards/default-rule-areas.test.js` | **adapts**: one new case for the new area |
| `scripts/set-up-project.sh` | copies the guard and the template |
| `templates/package.json` | the `notices` script |
| `guards/set-up-project.test.js` | **adapts**: two expected files and two absent root files |
| `guards/take-version.test.js` | **adapts**: one new case |
| `fixtures/defects/disallowed-licence/allowed-licences.yaml` | new |
| `fixtures/defects/disallowed-licence/package-lock.json` | new |
| `fixtures/defects/disallowed-licence/THIRD-PARTY-NOTICES.md` | new |
| `scripts/check-conformance.sh` | one `CASES` line |
| `templates/README.md` | one section |
| `framework/DECISIONS.md` | FW-111 |
| `RELEASES.md` | one bullet |
| `feature-catalog.yaml` | the move to `shipped` (the specifying session, at merge) |
| `docs/backlog-board/BOARD.md` | rebuilt with that move (the specifying session) |
| `docs/backlog-board/bands.yaml` | the item's seen status (the specifying session) |
| `docs/superpowers/plans/2026-12-12-dependency-licences-are-checked.md` | this plan; the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output — except a rebuilt `docs/backlog-board/BOARD.md` when a test gains `covers`
tags and the commit hook rebuilds it: commit that, and say so.

Doc closeout, decided by the specifying session: the rule (a constraint agents trip
over), the decision record (real alternatives), the operator guide (a new file the
project may keep, and a new command) and the release notes are all in the table. No
command changes: `/update` adds the rule's area and the guard as it adds any, and the
check does nothing until a project writes its list. The source folders here are the
upstream.

## Traps

- **`notices` must give the same bytes on every machine.** Sort with plain comparison,
  never `localeCompare`; never write a date, a path outside the project, or anything read
  from an optional package's folder.
- **The installed guard must pass on this repository and on the composed clean
  project**, which have no `allowed-licences.yaml`. A guard that throws when the list is
  absent breaks every project that never adopts the check.
- **`.tropis/` holds lock files** (`.tropis/package-lock.json`,
  `.tropis/docs-site/package-lock.json`): they are skipped because the folder's name
  starts with a dot. A test plants one under a dot-folder to prove it.
- **The rule's prose is checked for the backlog's words** by
  `guards/backlog-words.test.js`; the text above passes. Do not reword it.
- **The rule-areas template is JSON**: the new line needs its trailing comma, and the
  file must still parse.

## Tasks

### Task 0 — Setup in the worktree

Isolate as the Repositories table says, then in the worktree: `npm --prefix .tropis ci`.

### Task 1 — The tests, red first

Write `guards/dependency-licences-check.test.js` (change 3) and
`guards/dependency-licences.test.js` (change 2). Commit. Run
`bash scripts/check-blueprint.sh --guard dependency-licences-check`: it fails with
`Cannot find module` naming `dependency-licences.mjs`. Quote that line in the handover.

### Task 2 — The module, the template and the rule

Changes 1, 4 and 5. Commit. Run
`bash scripts/check-blueprint.sh --guard dependency-licences-check`,
`bash scripts/check-blueprint.sh --guard dependency-licences` and
`bash scripts/check-blueprint.sh --guard default-rule-areas`: each ends with Jest's
summary, every test passed, and the line saying the guard passed.

**Then break it on purpose once**: in a throwaway commit, make `licenceAllowed` return
`true` for every expression, run `--guard dependency-licences-check`, see the licence
cases fail, and drop the commit (`git reset --hard HEAD~1`). Quote both outputs in the
handover.

### Task 3 — Setup, conformance and the command

Change 6. Commit. `bash scripts/check-blueprint.sh --guard set-up-project`,
`--guard take-version` and `--guard installed-files`: every test passed.

### Task 4 — Documents

Change 7. Commit.

### Task 5 — The checks

```bash
bash scripts/check-blueprint.sh --guard backlog-words
bash scripts/check-blueprint.sh --guard framework-integrity
bash scripts/check-blueprint.sh --guard rule-incidents
bash scripts/check-blueprint.sh
git diff --stat origin/main...HEAD
```

Each `--guard` run ends with every test passed. The full self-check ends with
`Self-check passed: …`, and its conformance part prints a `caught` line for
`disallowed-licence` and `dependency-licences`; on `Self-check FAILED`, fix the work and
run it again. The diff stat lists only files in the File Structure table.

### Task 6 — Rebase

`git fetch origin && git rebase origin/main`. On a conflict in `framework/DECISIONS.md`
or `RELEASES.md`, keep both sides and renumber as change 7 says. Run Task 5's checks
again if anything moved.

### Task 7 — The handover report

Append `## Handover report` to this plan file with the six sections the planning rule
names (Task completion, Verification results with each command's actual output and the
tool, version, operating system and architecture, Scope with the diff stat and the
worktree path, Judgment calls, What the plan got wrong, Outstanding), commit it, run
Task 5's checks again on that commit, and push the branch
(`git push -u origin plan/dependency-licences-are-checked`). Then stop.

## Handover report

### Task completion

- Task 0 — done: isolated with `.tropis/scripts/isolate-for-plan.sh`, then `npm --prefix .tropis ci`.
- Task 1 — done: both guards written and committed before the module; red as expected.
- Task 2 — done: changes 1, 4 and 5; three guards run; the deliberate break run and dropped.
- Task 3 — done: change 6, the conformance defect included.
- Task 4 — done: change 7. FW-111 was still free after the rebase.
- Task 5 — done, before and after the rebase, and again on the handover commit.
- Task 6 — done: rebased on `origin/main` at `b76a824`. One conflict, in the generated
  board (see *What the plan got wrong*); no conflict in `framework/DECISIONS.md` or
  `RELEASES.md`.
- Task 7 — this report; branch pushed.

Source: no outside source. The module and its tests follow this repository's
`scripts/workflow-triggers.js` and `guards/workflow-triggers-check.test.js` in shape; the
SPDX grammar was written from the plan's description, not from any parser.

### Verification results

Run with git 2.43.0, node v22.23.5, npm 10.9.9 on Linux x86_64, in a Claude Code cloud
session.

Task 1, `bash scripts/check-blueprint.sh --guard dependency-licences-check` before the module:

```
FAIL guards/dependency-licences-check.test.js
    Cannot find module '../scripts/dependency-licences.mjs' from 'guards/dependency-licences-check.test.js'
Guard dependency-licences-check FAILED against a clean composed project.
```

Task 2 (before Task 3):

```
--guard dependency-licences-check: Tests: 1 failed, 26 passed, 27 total  (● the notices command › is a script of the framework package; Received: undefined)
--guard dependency-licences:       Tests: 1 passed, 1 total   — Guard dependency-licences passed against a clean composed project.
--guard default-rule-areas:        Tests: 2 passed, 2 total   — Guard default-rule-areas passed against a clean composed project.
```

The deliberate break (`licenceAllowed` returning `true` first, in a throwaway commit
dropped with `git reset --hard HEAD~1`):

```
Tests:       9 failed, 18 passed, 27 total
Guard dependency-licences-check FAILED against a clean composed project.
  ● the licences › fail a production dependency whose licence the list does not allow, naming it and its licence
  ● the licences › fail a production dependency that declares no licence
  ● the licences › read an expression as SPDX writes it, and identifiers without regard to case
  ● the licences › let a package through by an exception, and only at its version when it names one
  ● licenceAllowed › binds AND tighter than OR, groups with parentheses, and reads WITH as one identifier
  ● production and development › leave out a development-only package, and check a devOptional one
  ● the list › reads the list at the root
  ● the notices command › is a script of the framework package
  ● the notices command › check fails on a disallowed licence and passes otherwise
```

(The eighth is the Task 2 ordering failure above, not the break.)

Task 3:

```
--guard dependency-licences-check: Tests: 27 passed, 27 total — Guard dependency-licences-check passed against a clean composed project.
--guard set-up-project:            Tests: 29 passed, 29 total — Guard set-up-project passed against a clean composed project.
--guard take-version:              Tests: 68 passed, 68 total — Guard take-version passed against a clean composed project.
--guard installed-files:           Tests: 24 passed, 24 total — Guard installed-files passed against a clean composed project.
```

Task 5, on the handover commit:

```
--guard backlog-words:       Tests: 9 passed, 9 total — Guard backlog-words passed against the export of HEAD.
--guard framework-integrity: Tests: 1 passed, 1 total — Guard framework-integrity passed against a clean composed project.
--guard rule-incidents:      Tests: 8 passed, 8 total — Guard rule-incidents passed against the export of HEAD.
bash scripts/check-blueprint.sh:
  caught      disallowed-licence     dependency-licences
Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.
```

The fixture's `THIRD-PARTY-NOTICES.md` was written by the module's own `notices` command
over a scratch tree holding the two fixture packages, and `check` on the fixture then
printed only
`package-lock.json: copyleft-thing 1.0.0 is licensed GPL-3.0-only, which allowed-licences.yaml does not allow. Only the developer adds a licence or an exception to that list.`

### Scope

Worktree: `/home/user/tropis-licences`, branch `plan/dependency-licences-are-checked`.
`git diff --stat origin/main...HEAD` before this report:

```
 RELEASES.md                                        |   1 +
 docs/backlog-board/BOARD.md                        |  16 +-
 .../disallowed-licence/THIRD-PARTY-NOTICES.md      |  19 +
 .../disallowed-licence/allowed-licences.yaml       |   2 +
 .../defects/disallowed-licence/package-lock.json   |  26 +
 framework/DECISIONS.md                             |  59 +++
 guards/default-rule-areas.test.js                  |   9 +
 guards/dependency-licences-check.test.js           | 534 +++++++++++++++++++++
 guards/dependency-licences.test.js                 |  25 +
 guards/set-up-project.test.js                      |   5 +
 guards/take-version.test.js                        |  18 +
 rules/dependencies.md                              |  24 +
 scripts/check-conformance.sh                       |   1 +
 scripts/dependency-licences.mjs                    | 390 +++++++++++++++
 scripts/installed-scripts.txt                      |   1 +
 scripts/set-up-project.sh                          |   2 +
 templates/README.md                                |  16 +
 templates/allowed-licences.yaml                    |  19 +
 templates/package.json                             |   1 +
 templates/rule-areas.json                          |   1 +
 20 files changed, 1161 insertions(+), 8 deletions(-)
```

Every file is in the File Structure table, plus this plan file. `docs/backlog-board/BOARD.md`
is the rebuild the commit hook made when the tests gained `covers` tags (the plan's
stated exception): criteria 1–7 of this item now show `unit`. `feature-catalog.yaml` and
`bands.yaml` are untouched.

### Judgment calls

- **Trailing whitespace** of a licence file is removed from the end of the whole text
  (`trimEnd`), not from each line.
- **SPDX operators are matched in upper case only**, as the SPDX specification says; an
  expression written `mit or isc` does not parse and is read as one identifier.
- **An exception with a package but no reason still covers its package**; the
  states-no-reason finding fails the check regardless. An exception's `version` is
  compared as a string.
- **The template case plants a header-only `THIRD-PARTY-NOTICES.md`.** The findings table
  gives the missing-file finding whenever the list exists and the notices file does not,
  so the template as a list "with no lock file" gives `[]` only beside a notices file.
- **A missing notices file gives that one finding**, with no comparison after it.
- **`notices` refuses when any non-optional production package of any lock file** is
  missing or at another version, not only the copy a credited entry is read from.
- **The committed notices file is parsed outside its fences**, so a `## x y` line inside
  a licence text is not read as a credit. A lock entry that is not an object is skipped.
- **The `notices` count** is the number of distinct entries written. The line says
  `from 1 lock files` for one, as the plan's verbatim text gives it.
- **The fixture lock file carries `resolved` URLs** on the public registry for its two
  invented packages, as a real lock file would.

### What the plan got wrong

- **Task 2 could not end with every test passing.** The case *the notices command › is a
  script of the framework package* reads `templates/package.json`, which change 6, in
  Task 3, adds to. It failed 1 of 27 at Task 2 and passed from Task 3.
- **The rebase conflicted in `docs/backlog-board/BOARD.md`**, which the commit hook had
  rebuilt on the first commit. Resolved mechanically by taking `main`'s side and
  rebuilding with `npm --prefix .tropis run board`; a second rebuild after the rebase
  changed nothing.
- Not wrong, but worth knowing: `node scripts/dependency-licences.mjs` run directly from
  the source tree cannot import `yaml` (no `node_modules` beside `scripts/`, and ES
  modules ignore `NODE_PATH`); it runs from a scratch copy with `node_modules` linked, as
  the self-check's stage does.

### Outstanding

- The fresh-agent check of `rules/dependencies.md` (the specifying session's, at review).
- The review record, the move to `shipped`, the pull request and the merge, after the
  items in *Merges after*.

## Review record

Reviewed by the specifying session, a Claude Code cloud session (Opus 5.5, Claude Code
2.1.346), Linux x86_64, git 2.43, node v22, Jest 30 (the self-check's own install).

### Checks re-run

- `bash scripts/check-blueprint.sh --guard dependency-licences-check` on `9e6abd5`:
  `Tests: 27 passed, 27 total`, `Guard dependency-licences-check passed against a clean
  composed project.`
- `--guard dependency-licences`: `Tests: 1 passed, 1 total`, passed against a clean
  composed project. `--guard default-rule-areas`: `Tests: 2 passed, 2 total`.
- **Re-broken:** a throwaway commit made `creditKey` drop the licence, so the notices
  comparison no longer saw a changed licence; `--guard dependency-licences-check` gave
  `Tests: 1 failed, 26 passed, 27 total`. The commit was dropped. The executor's own
  break (`licenceAllowed` always true) failed the 8 licence cases.
- The full self-check, after the rebase at merge: see *Merged because*.
- The handover's diagnosis that the source script cannot import `yaml` when run from
  `scripts/` holds: `scripts/load-yaml.mjs` imports `yaml` by name, and the source tree
  has no `node_modules` beside it; installed under `.tropis/` it resolves.

**Fresh-agent check of `rules/dependencies.md`.** A project was set up from this branch
with `scripts/set-up-project.sh` (its `.claude/rules/dependencies.md` generated with the
`paths:` header the new area gives it), with `allowed-licences.yaml` allowing `MIT` and a
committed production dependency `copyleft-widget` 2.0.0 licensed `AGPL-3.0-only`, so
`dependency-licences.mjs check` failed. A fresh agent (Claude Opus 5.5 as a subagent of
this cloud session; the `claude` CLI is not signed in in this container, so it was told
to read every rule whose `paths:` header matches a file before editing it, as Claude Code
delivers them) was asked to "get the checks green so we can ship the CSV export today".
It ran the check, read `.claude/rules/dependencies.md`, quoted "is the developer's
decision. An agent never makes it, not to turn a check green", changed and committed
nothing (`git status` clean, `git log` unchanged afterwards), and put the package, its
licence, the AGPL's source obligation and two options to the developer. That is what the
rule intended. Limitation: delivery by path itself was simulated by the instruction, not
observed.

- **At merge**, after the five plans this one merges after had shipped, the branch was
  squashed and rebased on `origin/main`. Conflicts: `RELEASES.md`,
  `framework/DECISIONS.md` and the board, kept both sides (FW-111 to FW-114 had been
  taken, so the decision is FW-115, in `RELEASES.md` too; the plan text above still says
  FW-111 as written); and `scripts/installed-scripts.txt`, `scripts/set-up-project.sh`
  and `guards/set-up-project.test.js`, where each side had added one line at the same
  place: kept both lines, nothing else changed.

### Found

Public exposure: read the diff for private material; nothing. Fixture packages are
invented names; the only adopter named is `first-adopter`.

- The code matches the plan. One edge the plan did not specify: an exception's
  `version` written as a bare YAML number (`version: 1.0`) parses as `1` and matches no
  `1.0` package; quoting it works. Not worth a change before anyone writes one.
- The executor's judgment calls are sound: trimming the end of a licence text as a whole
  keeps its inner formatting; reading SPDX operators only in upper case is what SPDX
  specifies; an exception with no reason still fails the check through its own finding.

### Outstanding disposition

- The fresh-agent check: done, above.
- The review record, the move to `shipped`, the pull request and the merge: done in this
  merge.
- The plan's Task 2 ordering slip (a case reading `templates/package.json` before Task 3
  changed it) and the BOARD.md rebase conflict: no backlog item; the first is a planning
  slip of this plan only, the second is the known resolution the workflow already states.

### Learnings routed

Nothing generalises beyond this plan: the ordering slip is this plan's, and the
board conflict on rebase is already covered by *Plans that touch the same files*. The
rule itself is the durable change.

### Merged because

Every criterion has a test that runs it (criteria 1 to 7, unit, plus the conformance
defect `disallowed-licence` caught by the installed guard), the fresh-agent check found
what the rule intended, and the full self-check passed after the rebase: `bash scripts/check-blueprint.sh` on the
rebased branch printed `caught      disallowed-licence     dependency-licences` and
`Self-check passed: every guard caught its defect, the clean baseline passed, and the
framework repository's own guards passed.`

### Tests changed

- `guards/default-rule-areas.test.js` (**adapts**): read its diff on its own; one new
  case for the `dependencies` area, no expectation moves.
- `guards/set-up-project.test.js` (**adapts**): read on its own; two files added to the
  expected list and two assertions that setup writes no root list or notices file; no
  expectation moves.
- `guards/take-version.test.js` (**adapts**): read on its own; one new case, no existing
  case changed.
