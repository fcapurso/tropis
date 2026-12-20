# A licence exception can name the licence it was granted for — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** An exception in `allowed-licences.yaml` may carry `licence`, the SPDX
expression the package declared when the developer let it through. Such an exception
lets the package through only while it still declares that expression; once it declares
another, or none, the licence check fails and names the package, the licence the
exception names and the one the package declares now. An exception without `licence`
behaves as it does today.

**Backlog item:** `licence-exception-names-its-licence` in `feature-catalog.yaml` (type
feature, four criteria).

**One plan:** what becomes true is one sentence: an exception that names a licence stops
covering its package when the package's licence changes.

**Model tier: Small.** Every edit is given verbatim.

**Merge authority: parent review.** The specifying session reviews, writes the review
record, moves the backlog item to `shipped` and merges. Stop after Task 4: no pull
request, no review record, no edit of `feature-catalog.yaml`,
`docs/backlog-board/bands.yaml` or `docs/backlog-board/BOARD.md`, no merge.

**Manual check owed:** none. Nothing here has a screen.

**What the specifying session verified on 2026-12-20, against `origin/main` at `beff063`
(git 2.43.0, node v22, Linux x86_64, in a Claude Code cloud session):**

- `scripts/dependency-licences.mjs` decides an exception in one function, `covers`,
  which compares the package name and, where the exception has one, the version. Its
  only caller is the line `if (list.exceptions.some((e) => covers(e, p))) continue;` in
  `licenceFindings`. Nothing reads a licence from an exception.
- `readList` in that file checks each exception for `package` and `reason` and keeps
  every exception that is a map with a package. It returns them as written, so a new
  key reaches `licenceFindings` without another change.
- `normal` in that file trims an identifier, makes each run of spaces one space and
  lower-cases it. It is a `const` declared above `licenceAllowed`, so code further down
  the file may call it.
- `productionPackages` gives each package `licence` as the string its lock file entry
  declares, or `null` when it declares none.
- `templates/allowed-licences.yaml` describes exceptions in its last five comment lines,
  starting `#   exceptions  optional: packages let through whatever their licence`.
- `guards/dependency-licences-check.test.js` is the only test of the check's cases. Its
  helpers `project`, `lock`, `pkg`, `list` and the constants `ALLOWED` and `DISALLOWED`
  are declared at the top of the file. The installed guard,
  `guards/dependency-licences.test.js`, only calls `projectFindings` and needs no change.
- `templates/README.md`, section *Your dependencies' licences*, says `An exception lets
  one package through, with the reason.` No guard reads that sentence: a search of
  `guards/` for `exception lets` finds nothing.
- `rules/dependencies.md` says who may add an exception and does not describe its
  fields, so it does not change, and no fresh-agent check is owed.

**Decided by the specifying session:**

1. **The field is `licence`**, spelled as the file's own `licences` key is.
2. **"Exactly that expression" is the text, not its meaning.** The exception's licence
   and the package's are compared as `normal` leaves them: case and spacing ignored,
   nothing parsed. So `GPL-3.0-only` does not cover a package that now declares
   `(GPL-3.0-only OR MIT)`: the developer accepted the first and has not seen the
   second. The failure prints the new expression, which is what the developer copies
   into the exception after deciding.
3. **A package the list allows never reaches its exception**, as today. A package that
   moves to an allowed licence passes.
4. **Several exceptions may cover one package** (one per version, or one per licence).
   The package passes when any of them lets it through; the failure names each licence
   they name, joined by ` or `.
5. **An exception spelled `license` is a finding.** Left alone it would be read as an
   exception with no licence and let the package through whatever it declares, which is
   the fault this item removes.
6. **A `licence` that is not text is a finding**, and lets nothing through. An empty
   `licence:` reads as absent, as an empty `version:` does today.
7. **No decision record entry.** The choice in 2 is recorded here and in the template's
   comment; it changes no other part of the framework.

## Delivers

licence-exception-names-its-licence

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-licence-exception -b plan/licence-exception-names-its-licence origin/main` |

## Global Constraints

- **Edit only the files Tasks 1 to 3 name.** Touch nothing under `.claude/`, `.tropis/`
  or `.github/`. `.tropis/templates/allowed-licences.yaml` is the installed copy and
  stays as it is.
- **Change no existing expectation in the test file.** Add cases and one tag.
- **This repository is public.** No home paths, hostnames, personal or computer names.

## Test levels

This repository's test strategy page is not installed where the planning rule names it,
so the levels are named from the pipeline stage it fills, `pipeline/unit.sh`.

- `unit`: `guards/dependency-licences-check.test.js` proves each criterion on invented
  projects: a named licence that matches, one that no longer matches, a package that
  now declares none, an exception without a licence, the two findings about a badly
  written exception, and the template's comment.
- `integration`: the full self-check runs on the pull request as its required check,
  `pipeline / gate`.
- `sanity`, `end-to-end`, `by hand`: none; nothing is deployed and nothing has a screen.

| Criterion | Test in `guards/dependency-licences-check.test.js` |
|---|---|
| 1 An exception may name a licence | `let a package through by an exception that names the licence it declares`; `name an exception whose licence is not text, or is spelled license` |
| 2 It lets the package through only while it declares exactly that | `fail a package whose exception names another licence than it now declares, naming both` |
| 3 An exception without a licence behaves as today | the existing `let a package through by an exception, and only at its version when it names one`, which gains the tag |
| 4 The template's comment says what the field does | `says what an exception's licence does` |

## The change

### `scripts/dependency-licences.mjs`

Edit 1. In `readList`, replace

```
    if (!filled(item.reason)) findings.push(`${ALLOWED}, exception ${i + 1}: states no reason`);
```

with

```
    if (!filled(item.reason)) findings.push(`${ALLOWED}, exception ${i + 1}: states no reason`);
    if (item.license !== undefined) findings.push(`${ALLOWED}, exception ${i + 1}: names license, which is not read. Write it licence.`);
    if (named(item) && !filled(item.licence)) findings.push(`${ALLOWED}, exception ${i + 1}: names a licence that is not text`);
```

Edit 2. Replace

```
const covers = (exception, p) => exception.package === p.name
  && (exception.version === undefined || exception.version === null || String(exception.version) === p.version);
```

with

```
const covers = (exception, p) => exception.package === p.name
  && (exception.version === undefined || exception.version === null || String(exception.version) === p.version);

const named = (exception) => exception.licence !== undefined && exception.licence !== null;

// An exception that names a licence lets its package through only while the package
// declares that expression, compared as text: case and spacing ignored, nothing parsed.
const letsThrough = (exception, p) => !named(exception)
  || (filled(exception.licence) && p.licence !== null && normal(exception.licence) === normal(p.licence));
```

`named` is a `const` declared after `readList` and called only when `readList` runs,
which is after the module has loaded, so the order is fine.

Edit 3. In `licenceFindings`, replace

```
      if (list.exceptions.some((e) => covers(e, p))) continue;
```

with

```
      const granted = list.exceptions.filter((e) => covers(e, p));
      if (granted.some((e) => letsThrough(e, p))) continue;
      if (granted.length > 0) {
        const declares = p.licence === null ? 'declares no licence' : `is licensed ${p.licence}`;
        const grantedFor = granted.map((e) => String(e.licence)).join(' or ');
        findings.push(`${lockPath}: ${p.name} ${p.version} ${declares}, but its exception in allowed-licences.yaml was granted for ${grantedFor}. Only the developer changes that exception.`);
        continue;
      }
```

Edit 4. In the doc comment above `licenceFindings`, replace

```
 * The list's own findings, then each lock file's findings and its production packages
 * the list does not allow. `[]` without allowed-licences.yaml.
```

with

```
 * The list's own findings, then each lock file's findings and its production packages
 * the list does not allow. An exception lets its package through, and one that names a
 * licence only while the package declares it. `[]` without allowed-licences.yaml.
```

### `templates/allowed-licences.yaml`

Edit 5. Replace

```
#   exceptions  optional: packages let through whatever their licence, each with
#               package  its name
#               version  optional: only this version
#               reason   why the developer allowed it
```

with

```
#   exceptions  optional: packages let through, each with
#               package  its name
#               version  optional: only this version
#               licence  optional: only while the package declares exactly this
#                        SPDX expression, written as the check prints it. Once
#                        it declares another, the check fails until the
#                        developer decides again. Without it, the package is
#                        let through whatever its licence
#               reason   why the developer allowed it
```

### `guards/dependency-licences-check.test.js` — **adapts**: new cases and one tag; no expectation moves

Edit 6. Below the line that declares `NO_LICENCE`, add

```
const GRANTED_FOR = (lockPath, name, version, declares, grantedFor) => `${lockPath}: ${name} ${version} ${declares}, but its exception in allowed-licences.yaml was granted for ${grantedFor}. Only the developer changes that exception.`;
```

Edit 7. Replace

```
  // covers unit: dependency-licences-are-checked#1
  it('let a package through by an exception, and only at its version when it names one', () => {
```

with

```
  // covers unit: dependency-licences-are-checked#1, licence-exception-names-its-licence#3
  it('let a package through by an exception, and only at its version when it names one', () => {
```

Edit 8. That test ends with these lines, which also close its `describe`:

```
    expect(licenceFindings(other)).toEqual([
      DISALLOWED('package-lock.json', 'copyleft-thing', '1.0.0', 'GPL-3.0-only'),
    ]);
  });
});

describe('licenceAllowed', () => {
```

Replace them with

```
    expect(licenceFindings(other)).toEqual([
      DISALLOWED('package-lock.json', 'copyleft-thing', '1.0.0', 'GPL-3.0-only'),
    ]);
  });

  const excepted = (declared, exceptions) => project({
    [ALLOWED]: list(['MIT'], exceptions),
    'package-lock.json': lock({ 'node_modules/copyleft-thing': pkg('1.0.0', declared) }),
  });
  const grant = (licence, extra = {}) => ({
    package: 'copyleft-thing', licence, reason: 'the developer allowed it', ...extra,
  });

  // covers unit: licence-exception-names-its-licence#1
  it('let a package through by an exception that names the licence it declares', () => {
    expect(licenceFindings(excepted('GPL-3.0-only', [grant('GPL-3.0-only')]))).toEqual([]);
    expect(licenceFindings(excepted('GPL-3.0-only', [grant(' gpl-3.0-ONLY ')]))).toEqual([]);
    expect(licenceFindings(excepted('GPL-3.0-only', [grant('GPL-3.0-only', { version: '1.0.0' })]))).toEqual([]);
    expect(licenceFindings(excepted('GPL-3.0-only', [grant('LGPL-3.0-only'), grant('GPL-3.0-only')]))).toEqual([]);
    expect(licenceFindings(excepted('GPL-3.0-only', [grant(null)]))).toEqual([]);
  });

  // covers unit: licence-exception-names-its-licence#2
  it('fail a package whose exception names another licence than it now declares, naming both', () => {
    expect(licenceFindings(excepted('AGPL-3.0-only', [grant('GPL-3.0-only')]))).toEqual([
      GRANTED_FOR('package-lock.json', 'copyleft-thing', '1.0.0', 'is licensed AGPL-3.0-only', 'GPL-3.0-only'),
    ]);
    expect(licenceFindings(excepted('(GPL-3.0-only OR AGPL-3.0-only)', [grant('GPL-3.0-only')]))).toEqual([
      GRANTED_FOR('package-lock.json', 'copyleft-thing', '1.0.0', 'is licensed (GPL-3.0-only OR AGPL-3.0-only)', 'GPL-3.0-only'),
    ]);
    expect(licenceFindings(excepted(undefined, [grant('GPL-3.0-only')]))).toEqual([
      GRANTED_FOR('package-lock.json', 'copyleft-thing', '1.0.0', 'declares no licence', 'GPL-3.0-only'),
    ]);
    expect(licenceFindings(excepted('AGPL-3.0-only', [grant('GPL-3.0-only'), grant('LGPL-3.0-only')]))).toEqual([
      GRANTED_FOR('package-lock.json', 'copyleft-thing', '1.0.0', 'is licensed AGPL-3.0-only', 'GPL-3.0-only or LGPL-3.0-only'),
    ]);
    expect(licenceFindings(excepted('AGPL-3.0-only', [grant('AGPL-3.0-only', { version: '2.0.0' })]))).toEqual([
      DISALLOWED('package-lock.json', 'copyleft-thing', '1.0.0', 'AGPL-3.0-only'),
    ]);
  });

  // covers unit: licence-exception-names-its-licence#1
  it('name an exception whose licence is not text, or is spelled license', () => {
    expect(licenceFindings(excepted('GPL-3.0-only', [grant(3)]))).toEqual([
      'allowed-licences.yaml, exception 1: names a licence that is not text',
      GRANTED_FOR('package-lock.json', 'copyleft-thing', '1.0.0', 'is licensed GPL-3.0-only', '3'),
    ]);
    const american = { package: 'copyleft-thing', license: 'AGPL-3.0-only', reason: 'the developer allowed it' };
    expect(licenceFindings(excepted('GPL-3.0-only', [american]))).toEqual([
      'allowed-licences.yaml, exception 1: names license, which is not read. Write it licence.',
    ]);
  });
});

describe('licenceAllowed', () => {
```

Edit 9. In `describe('the template', …)`, the one test ends

```
    const root = project({ [ALLOWED]: text, [NOTICES]: `${HEADER.join('\n')}\n` });
    expect(projectFindings(root)).toEqual([]);
  });
});
```

Replace those lines with

```
    const root = project({ [ALLOWED]: text, [NOTICES]: `${HEADER.join('\n')}\n` });
    expect(projectFindings(root)).toEqual([]);
  });

  // covers unit: licence-exception-names-its-licence#4
  it("says what an exception's licence does", () => {
    const text = read('templates/allowed-licences.yaml').replace(/[#\s]+/g, ' ');
    for (const phrase of [
      'licence optional: only while the package declares exactly this SPDX expression',
      'Once it declares another, the check fails until the developer decides again.',
      'Without it, the package is let through whatever its licence',
    ]) expect(text).toContain(phrase);
  });
});
```

### `templates/README.md`

Edit 10. In the section *Your dependencies' licences*, replace

```
does not allow, or that declares none, naming the package and its licence. An
exception lets one package through, with the reason. Which licences to allow is your
decision; an agent never adds one. Development-only dependencies are not checked.
```

with

```
does not allow, or that declares none, naming the package and its licence. An
exception lets one package through, with the reason. Give it the licence the package
declares, as `licence`, and it stops covering the package when that licence changes.
Which licences to allow is your decision; an agent never adds one. Development-only
dependencies are not checked.
```

### `RELEASES.md`

Edit 11. Under `## [Unreleased]`, in `### What you can now do`, add this bullet as the
last one of that list, directly above the blank line that precedes the next `## [`
heading:

```
- **An exception in `allowed-licences.yaml` can name the licence it was granted for.**
  Add `licence` to an exception, with the SPDX expression the package declares, and the
  exception stops covering the package once it declares another: the check fails,
  naming the package, the licence you accepted and the one it has now. An exception
  without `licence` still lets its package through whatever its licence. Nothing to do
  unless you want the stricter check: then add the field to the exceptions you have.
```

## Traps

- **The self-check reads committed content only.** Commit before running the guard.
- **`bash scripts/check-blueprint.sh --guard dependency-licences-check` installs its
  test tools into `.self-check/` the first time**, which takes a minute or two and
  needs the npm registry. That is not a failure.
- **The exception `grant(3)` in the tests is a number on purpose**: `list` writes it to
  YAML as `licence: 3`, which reads back as a number.
- **Other plans add bullets to the same list in `RELEASES.md`.** Add yours last and do
  not move theirs.

## File Structure

| File | Change |
|---|---|
| `scripts/dependency-licences.mjs` | an exception's `licence` is read, checked and compared; one new finding for a package whose licence changed, two for a badly written exception |
| `templates/allowed-licences.yaml` | the comment describes `licence` |
| `guards/dependency-licences-check.test.js` | **adapts** — four new cases, one constant and one `covers` tag on an existing case; no expectation moves |
| `templates/README.md` | one sentence on an exception's licence |
| `RELEASES.md` | one bullet under Unreleased |
| `feature-catalog.yaml` | the item's move to shipped, with its modules (the specifying session) |
| `docs/backlog-board/bands.yaml` | the item's seen status (the specifying session) |
| `docs/backlog-board/BOARD.md` | rebuilt (the specifying session) |
| `docs/superpowers/plans/2026-12-20-licence-exception-names-its-licence.md` | this plan; the handover report; the review record |

Doc closeout: the operator guide (`templates/README.md`) and the release notes change
in this plan. No rule, framework document or command changes, so no fresh-agent check
is owed. The user documentation's maintainer guide points at the operator guide's
section for details and names no exception, so it stays. No decision record entry
(*Decided*, 7).

## Tasks

### Task 1 — The tests, failing

Make edits 6 to 9. Commit: `test(licences): an exception may name its licence`.

Run `bash scripts/check-blueprint.sh --guard dependency-licences-check`. It must fail
here, and Jest must name these three cases as failing: `fail a package whose exception
names another licence than it now declares, naming both`, `name an exception whose
licence is not text, or is spelled license`, and `says what an exception's licence
does`. The case `let a package through by an exception that names the licence it
declares` passes already, because today's check ignores the field and lets the package
through. If none of the three fails, stop and hand back: the tests are not testing the
change.

### Task 2 — The check and its template

Make edits 1 to 5. Commit: `feat(licences): an exception that names a licence covers only that licence`.

### Task 3 — What projects are told

Make edits 10 and 11. Commit: `docs(licences): say what an exception's licence does`.

### Task 4 — Verification and handover

Run each check from the worktree, after committing. When one fails, fix the edit it
names and run it again; if a check still fails after the edits match this plan word
for word, stop and hand back with its output.

1. `bash scripts/check-blueprint.sh --guard dependency-licences-check` ends with a line
   starting `Guard dependency-licences-check passed against`. A failure prints Jest's failing
   test names instead.
2. `grep -c 'licence-exception-names-its-licence#' guards/dependency-licences-check.test.js`
   prints `5`. Before the work it prints `0`.
3. `grep -c 'whatever their licence' templates/allowed-licences.yaml` prints `0`. Before
   the work it prints `1`.
4. `git diff --stat origin/main...HEAD` lists only `scripts/dependency-licences.mjs`,
   `templates/allowed-licences.yaml`, `guards/dependency-licences-check.test.js`,
   `templates/README.md`, `RELEASES.md` and, after the report, this plan.
5. `git diff origin/main...HEAD -- guards/dependency-licences-check.test.js | grep -c '^-[^-]'`
   prints `1`: the one removed line is the `covers` tag that Edit 7 rewrites. More
   means an existing expectation moved.

Then append `## Handover report` to this plan file with the six sections the planning
rule names (Task completion, Verification results, Scope, Judgment calls, What the plan
got wrong, Outstanding), each check with its command and actual output and the tool
versions and platform (`git --version`, `node --version`, `uname -sm`), never the
computer's name. Commit it, run checks 1 and 4 again on that commit, and push the
branch with `git push -u origin plan/licence-exception-names-its-licence`.

## Handover report

Tools: git 2.43.0, node v22.23.5, Linux x86_64. Run in the plan's worktree; the
installed release was set up with `npm --prefix .tropis ci`.

### Task completion

- Task 1, the tests (`test(licences): an exception may name its licence`): edits 6 to 9
  made. The guard failed before the check changed, naming the three cases the plan lists:
  `fail a package whose exception names another licence than it now declares, naming both`,
  `name an exception whose licence is not text, or is spelled license`, and
  `says what an exception's licence does`. The case `let a package through by an exception
  that names the licence it declares` passed already, as the plan predicts.
- Task 2, the check and its template (`feat(licences): an exception that names a licence
  covers only that licence`): edits 1 to 5 made. The guard passed, 31 of 31.
- Task 3, what projects are told (`docs(licences): say what an exception's licence does`):
  edits 10 and 11 made.
- Task 4: checks run, see below.

### Verification results

Check 1, `bash scripts/check-blueprint.sh --guard dependency-licences-check`, on the final
commit, exit 0:

```
Guard dependency-licences-check passed against a clean composed project.
```
(Jest: `Tests: 31 passed, 31 total`.)

Check 2, `grep -c 'licence-exception-names-its-licence#' guards/dependency-licences-check.test.js`:
```
5
```
(Before the work: 0.)

Check 3, `grep -c 'whatever their licence' templates/allowed-licences.yaml`:
```
0
```
(Before the work: 1.)

Check 4, `git diff --stat origin/main...HEAD`:
```
 RELEASES.md                              |  6 ++++
 guards/dependency-licences-check.test.js | 61 +++++++++++++++++++++++++++++++-
 scripts/dependency-licences.mjs          | 21 +++++++++--
 templates/README.md                      |  6 ++--
 templates/allowed-licences.yaml          |  7 +++-
 5 files changed, 95 insertions(+), 6 deletions(-)
```
This plan file is added by the handover commit itself, as the plan lists.

Check 5, `git diff origin/main...HEAD -- guards/dependency-licences-check.test.js | grep -c '^-[^-]'`:
```
1
```
The removed line is `  // covers unit: dependency-licences-are-checked#1`, the tag Edit 7 rewrites. No
expectation moved.

### Scope

Five files, as Check 4 lists, plus this plan. Nothing under `.claude/`, `.tropis/` or
`.github/`; no edit to `feature-catalog.yaml`, `docs/backlog-board/`, or a decision record.

### Judgment calls

- The three commits were rebuilt once. The pre-commit hook written by
  `npm --prefix .tropis ci` stages `docs/backlog-board/BOARD.md` on every commit, so the
  first commit carried a regenerated board. The commits were recreated from the same
  content and messages without it, with `git commit --no-verify`, on this unpushed branch.
  No force push was used. The board's regeneration is left for the specifying session.
- The handover commit is made the same way, for the same reason.

### What the plan got wrong

- The plan's note on `BOARD.md` covers a hook that changes the working copy. In this
  checkout, `npm --prefix .tropis ci` installs a pre-commit hook that stages the board
  into the commit itself, so the note's `git checkout --` does not keep it out.

### Outstanding

- The specifying session: move the backlog item to `shipped`, rebuild `BOARD.md`, write
  the review record, and merge, as the plan's header says.
- Nothing else. No pull request was opened.

## Review record

Reviewed by the specifying session at `9705b27`, in a Claude Code cloud session: git
2.43.0, node v22.23.5, Linux x86_64. The executor was a Claude Code subagent on Claude
Haiku 5.5, the pick `dispatch.mjs` names for the Small tier.

### Checks re-run

- `git diff --stat origin/main...HEAD`: `6 files changed, 180 insertions(+), 6
  deletions(-)` — the five files of Tasks 1 to 3 and this plan, each in the File
  Structure table. The full diff was read against the plan's eleven edits: each is
  there word for word.
- Checks 2, 3 and 5, run again in the worktree: `5`, `0`, `1`, as the handover reports.
- `bash scripts/check-blueprint.sh --guard dependency-licences-check`: `Guard
  dependency-licences-check passed against a clean composed project.`, 31 tests.
- **Re-broken.** On a throwaway commit the line
  `if (granted.some((e) => letsThrough(e, p))) continue;` was put back to letting every
  covered package through. The same guard then printed `Tests:       2 failed, 29
  passed, 31 total`: the case for a package whose licence changed and the case for a
  badly written exception. The commit was dropped and the branch is at `9705b27` again.
- The executor's red run in Task 1 named three failing cases before the change; the
  third, the template's comment, is not touched by that re-break, which is why two fail
  here.
- The full self-check was not re-run: it is left to the pull request's required check,
  `pipeline / gate`, on the same commit.

### Found

Public exposure: the diff was read line by line for names, home paths, hostnames and
addresses: nothing. The handover names the worktree under the generic cloud home, which
the private-material guard allows on purpose.

The handover's account of the board file is right, and the cause is the dispatch
prompt, not the plan: the installed pre-commit hook stages the rebuilt board into the
commit, so the prompt's advice to restore the file afterwards could not keep it out.
The executor rebuilt its three unpushed commits without the hook. Their content was
compared with the plan and is unchanged by that.

Nothing else.

### Outstanding disposition

- *The pull request, the review record, the backlog move, the board and the merge* —
  done by this session, here and in the shipping commit.

### Learnings routed

None. The board hook that staged a file into an executor's commit is removed by
board-has-no-markdown-file, already shipped and waiting for the next release to be
installed here, so no rule is owed for it.

### Merged because

All four acceptance criteria hold on the branch and each has a test that fails without
the change: an exception may name a licence, it lets its package through only while the
package declares that expression, an exception without one behaves as before, and the
template's comment says so.

### Tests changed

- `guards/dependency-licences-check.test.js` — **adapts**. Its diff was read on its own:
  one constant, four new cases, and one `covers` tag extended on an existing case. The
  only removed line is that tag's old form; no existing assertion or expectation moves.
