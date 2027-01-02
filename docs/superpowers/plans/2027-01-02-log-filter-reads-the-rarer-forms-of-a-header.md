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
