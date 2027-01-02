# The log's filter and the evidence search read the rarer forms of a header — Implementation Plan

**Goal:** a sign-in header, a cookie, a private key or a typed password is found also in the
rarer forms a program prints it in, and an ordinary line that looks like one stays as it is.

**Backlog item:** `log-filter-reads-the-rarer-forms-of-a-header`.

**Built by its author, reviewed fresh.** The work fits this session.

**Merge authority: self-merge**, after the fresh review.

**Merges after:** tropis-own-workflows-name-actions-by-exact-commit, a-public-repository-has-no-failed-saved-secrets-run

## Why

Checked at `717ae0b` by putting one made-up line of each form through `createLogFilter` and
`createSearch`.

- `closingQuote` in `scripts/find-secrets.mjs` knows `"` and `'` only, takes the outermost open
  quote, and ends a value only where a space, a comma or a bracket follows the quote. So
  `` `x-api-key: …` ``, `"the call with 'x-api-key: …' failed"` and `'x-api-key: …';` are printed
  whole and the evidence search reports nothing.
- A Digest header is found, but only its first word is remembered. Inside quotes of the same kind,
  `"authorization: Digest username="robin", response="…""`, its end is read too early and the
  response is printed.
- A cookie that holds quotes of its own is read to the first quote that a comma follows, so
  `"cookie: prefs={"a":"b","c":"…"}"` leaves the rest.
- In `rawHeaders: [ 'X-Api-Key', '…' ]`, one item a line or not, only a value with a scheme such as
  `Bearer` counts. A name and a value on lines of their own without quotes are not read at all.
- A private key whose every line starts with the same name (`web-1  | `) is printed whole.
  `keyAfter` in `scripts/log-filter.mjs` and `keyMaterial` in `scripts/known-keys.mjs` both want the
  line to be key material from its start. The operator guide names this as a limit.
- `INPUT` in `find-secrets.mjs` and the filter's `HOLDS` end an `<input` at the first `>`, also
  inside an attribute's quotes, so a password after it is not read.

## Decisions

1. **The patterns change in `find-secrets.mjs`**, so the log and the evidence go on giving one
   answer (FW-159, FW-162). The filter changes only in what it reads together: lines held, a
   key's lines, and a name before its value.
2. **A bare value ends at its first quote, whichever it is.** A sign-in value without a scheme
   holds no quote. A cookie, or a value with a scheme, ends at the quote that closes the one
   opened before the header; quotes opened inside the value are read over. Where that is unclear,
   more is removed, never less.
3. **In a list, a name's neighbour counts as its value only when it looks like one**: not another
   header's name, a plain word, a path or an address. Lists of header names are ordinary code.
4. **A name before a key's lines is what stands before the key's header.** A later line is the
   key's when it starts the same way, digits apart, so a time works too. Another container's line
   in between is printed, and does not end the key.
5. **The known-keys check stays as it is.** Named lines are read in `find-secrets.mjs`, which takes
   the names off and asks the same function. What holds a merge does not change in this plan.
6. **An input is read by its quotes, beside the old pattern**, so nothing found before is lost.
7. No new decision record: FW-159 and FW-162 stand. The operator guide loses its limit.

## Delivers

log-filter-reads-the-rarer-forms-of-a-header

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-rarer-forms -b plan/log-filter-reads-the-rarer-forms-of-a-header origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- Every secret in a test is made up, and is put together from parts where its whole would look
  like a real key to a scanner.
- Nothing names a project.
- Each pattern reads a long line in time that grows with its length.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- A fix to one form can lose another. Compare the old and the new scripts on the same lines.
- `views` reads a text several ways; a value found in any of them is removed.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: each form through the filter and the search, an ordinary line like each, and the time
  long lines take.
- `integration`, `end-to-end`, `by hand`: none. What runs a script through the filter does not
  change, and nothing has a screen.

## File Structure

| File | Change |
|---|---|
| `scripts/find-secrets.mjs` | the patterns |
| `scripts/log-filter.mjs` | held elements, a key's named lines, a name on a line of its own |
| `guards/find-secrets.test.js` | **adapts** — new cases |
| `guards/log-filter.test.js` | **adapts** — new cases |
| `templates/README.md` | the limit about named lines goes |
| `RELEASES.md` | what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2027-01-02-log-filter-reads-the-rarer-forms-of-a-header.md` | handover report, review record |

## Tasks

1. The forms of a header, a cookie and a list, with their cases.
2. The input element, in the search and in what the filter holds.
3. The private key with named lines, in both.
4. Compare the old and the new scripts on many generated lines and on this repository's own files.
5. The operator guide and the release note.
6. Append `## Handover report`; then one fresh reviewer and the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard log-filter`, and the same for `find-secrets`, `known-keys`, `evidence-check`, `own-tests` | all cases pass | names the failing case |
| `bash scripts/check-blueprint.sh` | ends in `Self-check passed` | names the failing guard |
| Task 4 | no planted value that the old scripts removed is printed by the new; each new finding in this repository's files is read and explained | a value, or a finding on ordinary text |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | cases for backticks, quotes inside quotes and each sign after a closing quote, in both guards |
| 2 | cases for a digest header and for cookies with quotes, alone and inside quotes |
| 3 | cases for raw header lists, on one line and on lines of their own, with and without quotes |
| 4 | cases for a key behind a container's name, a time, and with another container's lines between |
| 5 | cases for an input on one line and printed an attribute a line |
| 6 | a case of ordinary lines, printed to the byte and no finding; the timed cases |

Append a handover report to this file when the work is committed.

## Handover report

### Task completion

Tasks 1 to 5 are done. Task 6 is this report; the review record follows the review.

### Verification results

Node v22 and git 2.43 on Linux x86_64, in a Claude Code cloud session.

- The two changed guards: `find-secrets` 102 passed, `log-filter` 125 passed, as the last fixes left them. Before the reviews,
  against the scripts of the main branch, 32 of the cases in `log-filter` and 10 of the new ones in `find-secrets` fail.
- Comparison of old and new on 24,000 generated lines, made of 17 cookies, 11 sign-in values, 10 kinds
  of quoting and 16 endings: no line whose value the old scripts removed is printed by the new, and
  4,310 values the old printed are removed. In forms this item does not name, both print the value:
  a header without a space after its colon in the middle of a line, and an unquoted bare value with
  ordinary text after it.
- 8,006 files, this repository's and those of installed Node.js and Python packages: the only new
  findings are made-up values in this repository's guards. Time as before: 25.1 seconds, and 25.1 before.
- Near misses repeated into texts of 200,000 to 1,100,000 characters take up to 2 seconds each. A
  first version took 52 seconds on many lines that each begin a key; it stops now at the first
  line that is none of the key's.

### Scope

Worktree `../tropis-rarer-forms`. Every changed file is in the File Structure table.

### Judgment calls

- A name on a line of its own, without quotes, is read too, when all of the next line can be its
  value. A sentence under a heading such as `Authorization` is not.
- The marks of a difference, `-` and `+`, may stand between a listed name and its value.
- A cookie in an unquoted line whose value is JSON counts by what its quotes hold.
- Of a digest header, the response is what is looked for elsewhere, not the user's name. A digest
  header whose response was already replaced is no finding.
- Up to 20 lines of other programs may stand between two lines of a key.
- An element whose attribute's quotes are still open at the end of a line is held like any other
  open element, for a second at most.

### What the plan got wrong

Decision 4 took every line that starts as the key's do for the key's own. Another program's lines
start with the same time, or with a name that differs only in its number.

### After the first review

Each with a case in the guards:

- A line that starts as the key's lines do and is no key material is another program's: it is
  printed and does not end the key. Neither does a short word, which counts as the key's last line
  only at a length base64 has.
- A quoted value is read no further than the next header's name. 100,000 characters of cookies in
  open quotes took up to 8 seconds.
- Source paths, dotted names, dates and addresses in a list, and a path, a setting or a ruled line
  below a name on its own line, are no values.
- Names and values that Python prints as bytes, `b'x-api-key', b'…'`, are read.
- A header after one whose value was already replaced is read, on the same line.

### After the second and third reviews

It found two losses of this branch against the main branch, with made-up input the comparison above
did not hold. Each has a case now:

- A made-up key whose first line alone has a name would have been printed when a blank line came after that line, or
  when its end stood on its first line of key material. 20,000 generated keys, with names, blank
  lines and other programs' lines, now print no more of a key than before, and 5,260 print less.
- A credential beside a part such as `signature=` was no longer removed from later lines.
- Spaces in a cookie's JSON or around a digest's `=`, inside quotes of the same kind, are read.
- Another program's `-----END` line right after the first of a named key does not end it.
- More source paths, and a time with its offset, are no values in a list.

### Outstanding

- A key printed as Docker keeps it in its own files, each line a JSON object, is found in evidence but
  still printed in a log: the text after each line differs. The item names a name before each line.
- Two named keys printed at the same time, line by line: the filter follows one key, so lines of the
  other are printed. The evidence search finds both.
- The plan merges after two others that also change `templates/README.md`.

## Review record

Written by the session that built the plan, from the reports of three fresh Claude Code subagents on
Opus (`opus`): one of the whole change, one of it with the first fixes, one of the fixes after that.
Node v22, git 2.43.0, Linux x86_64, in a Claude Code cloud session.

Subagent tokens: 165,449, 156,621 and 121,645.

### Checks re-run

By the reviewers: the guards log-filter, find-secrets, known-keys, evidence-check, own-tests,
private-material and framework-integrity, all passed; the handover's comparisons of old and new, and
their own, with 14,000, 24,000 and 15,000 generated header lines and 30,000 and 20,000 generated keys;
the 8,006 files again, with new findings only on made-up values in this repository's guards; the
timed near misses. The new cases fail against the main branch's scripts. None ran the full
self-check: it is the pull request's required check.

By this session: the full self-check passed on the first version; after the last fix `log-filter` 125
and `find-secrets` 102 passed.

### Tests changed

Each diff was read on its own: both only gain cases, and no expectation moves.

- `guards/find-secrets.test.js` **adapts**
- `guards/log-filter.test.js` **adapts**

### Found

Public exposure: all three reviewers read the diff and the commit messages for private material:
nothing.

1. A named private key was still printed between lines that begin alike, of a second program or with
   the same time — fixed.
2. Cookies in open quotes, many on one line, were read a hundred times slower — fixed.
3. Source paths, dotted names, dates and settings beside or below a header's name were taken for a
   value — fixed for the likely ones. Kept: a commit hash alone below such a name, and a cookie
   whose JSON holds a harmless word.
4. Python's pairs of bytes, and a listed value that starts with a slash, were not read — fixed.
5. A key whose first line alone has a name was printed when a blank line followed — fixed.
6. A credential beside a signature was forgotten for later lines — fixed.
7. Spaces in a cookie's JSON inside quotes of the same kind — fixed.
8. Another program's `-----END` line right after a key's first line ended the key — fixed, as the
   last reviewer wrote and tried it.
9. Any ending of one to four letters made a value with a slash a path — fixed: only the endings of
   source files do.
10. Two named keys printed at once, line by line — kept: the log follows one key, the evidence
    search finds both, and it is very unlikely.
11. A key that reads as words with a few digits, such as `sk-live-abcdefghijklmnop`, is left in a list
    beside a header's name — kept: a list of names is ordinary code. Beside a colon it is removed.
12. Layouts the item does not name: curly quotes, Go's maps, a raw list behind a container's name, an
    arrow function in braces in an element — kept: the operator guide says such layouts can be missed.
13. Some contrived long lines are read in seconds where they took less — kept: the time grows with the
    length, not faster.

### Outstanding disposition

- A key as Docker keeps it in its own files, and two keys at once: dropped. Both are rarer than what
  this item covers, and the evidence search finds them.
- The plans this one merges after: waited for before the merge.

No manual check: nothing here has a screen.

### Learnings routed

None beyond this plan: what a comparison of old and new must hold is listed in the handover.

### Merged because

Every finding is answered above, the last fix is the last reviewer's own and mechanical, and a case
holds it.
