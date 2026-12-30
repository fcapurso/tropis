# A known key in a pull request holds the merge — Implementation Plan

**Goal:** a pull request whose commits add a recognisable key or token fails the check the
project already requires.

**Backlog item:** `a-known-key-in-a-pull-request-holds-the-merge`.

**Built by its author, reviewed fresh.** One new script, called from one place.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

**Merges after:** a-job-leaves-no-test-output-on-the-runner

## Why

A key pasted into a file reaches the main branch unless somebody notices it. GitHub's own
scanning of a private repository is a paid feature, and other hosts have their own terms.
Checked at `1d85257`: no shipped script looks at what a commit adds.
`guards/private-material.test.js` checks this repository only and knows no key.

## Decisions

1. **The search is part of `pipeline.mjs run framework`**, not a step of the workflow. That
   command already runs in the plan job of the shipped pipeline, in
   `tropis-framework-checks.yml`, and in a project's own copy of the pipeline, so all three
   get it with no workflow edited. Its failure is the framework stage's failure, which the
   gate holds on. The plan skips the framework stage only on a push whose files are exactly
   those its pull request's green run checked, and that run searched the commits.
2. **It runs in GitHub Actions, reading what is new from the event file**
   (`GITHUB_EVENT_PATH`), so no caller passes anything:
   - a pull request: the commits of its head that neither its base commit nor the
     repository's default branch holds;
   - a merge queue's group: its head without its base;
   - a push to a branch: the commits after `before`. Where `before` is all zeros, or is a
     commit the host no longer serves, the pushed commit alone, and the line says so;
   - any other event, and any run outside GitHub Actions: nothing is searched, and in
     Actions a line says so.
   A commit the checkout lacks is fetched first, a shallow checkout deepened. When a pull
   request's commits still cannot be read the stage fails: a search that did not happen
   must not read as clean.
3. **Each commit's added lines are searched, not the final diff.** A key added and taken out
   again is in the history all the same. A merge commit counts only the lines none of its
   parents has. A file that is only renamed adds nothing. Files git calls binary, or that
   `.gitattributes` marks so, are searched as text. Commit messages are searched too, and
   named as `commit message`.
4. **`scripts/known-keys.mjs` holds the kinds**, each a format its issuer gives a fixed
   prefix or shape: a hit needs the prefix and a full-length value. Nothing is judged by a
   variable's name or by how random a text looks. A value with fewer than 8 different
   characters after the prefix is a placeholder and is no hit, and neither is an AWS key id
   ending in `EXAMPLE`, the form AWS's own documentation uses. A private key counts only
   with key material after its header. Stripe's test keys are left out: they are made to
   be shared.
   The script uses Node.js alone, and exports the search for the commit hook and for the
   evidence check, which come in this release. The formats were read in the public
   gitleaks configuration and in GitHub's notice of its 2026 installation tokens; the
   patterns are written for this script.
5. **An allowed finding is an entry of `allowedKeys` in `.tropis/project.json`**:
   `{ "file", "kind", "sha256", "reason" }`. `sha256` is the SHA-256 of the key found, so
   the entry fits that one value in that one file, survives a moved line, and says nothing
   of the value. All four are required and nothing is a pattern, so no entry can switch off
   a kind or a folder. An entry of another shape fails the stage. The list is read from the
   commit searched, not the checkout, so the pull request that needs an entry carries it.
6. **The message names file, line, commit and kind**, and prints the entry to add with an
   empty reason. It says that a real key must be replaced first, because removing it does
   not take it out of what was pushed. No text of a line is ever printed, and an unexpected
   error prints its type only.
7. **Old keys are left alone.** Only new commits are searched. The operator guide says that
   a key already in the history still has to be replaced.

## Delivers

a-known-key-in-a-pull-request-holds-the-merge

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-known-key -b plan/a-known-key-in-a-pull-request-holds-the-merge origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- No key, real or made up, stands whole in a committed file: the guard builds each at run
  time. A host that scans pushes would refuse the push, and so would this check.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- Several guards copy `pipeline.mjs` alone into a scratch project, so it imports the new
  script where it is used, not at the top.
- Guards run inside GitHub Actions too, with a real event file in their environment. A case
  that runs `pipeline.mjs` sets `GITHUB_ACTIONS` itself, and one that sets it to `true` sets
  `GITHUB_EVENT_PATH` as well.
- `git log -p` text cannot be told apart by its first characters: a removed line `-- a`
  prints as a file header. The reader counts each hunk's lines.
- The decision number is the next free one at the rebase.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: what each kind matches and leaves alone, the reader of git's output, the allowed
  entries.
- `integration`: on throwaway repositories with a bare origin, which commits each event
  searches, and that `run framework` fails on a hit with its tests passing.
- `end-to-end`: the candidate try takes the release; nothing in it is particular to this.
- `by hand`: no screen changes.

## File Structure

| File | Change |
|---|---|
| `scripts/known-keys.mjs` | new: the kinds, the search, the allowed entries, the command |
| `scripts/pipeline.mjs` | `run framework` searches the new commits; the command list says so |
| `scripts/installed-scripts.txt` | the new script |
| `guards/known-keys.test.js` | new |
| `guards/pipeline.test.js` | **adapts**: new cases of `run framework` |
| `docs/playbooks/test-coverage.yaml` | the script and its guard |
| `templates/README.md` | the pipeline section, the settings paragraph and the files table |
| `docs/user/reference.md` | the command |
| `docs/user/troubleshooting.md` | the message, and what to do |
| `docs/user/data-and-security.md` | what is searched, and what is not |
| `framework/DECISIONS.md` | the decision |
| `RELEASES.md` | what to know, and one entry under what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes, and it leaves the blockers of the item it blocked |
| `docs/superpowers/plans/2026-12-30-a-known-key-in-a-pull-request-holds-the-merge.md` | handover report, review record |

## Tasks

1. The guard's cases, seen to fail without the script.
2. `known-keys.mjs`, then the call in `pipeline.mjs`.
3. The guide, the user documentation, the decision and the release note.
4. Append the handover report, then one fresh reviewer, then the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard known-keys`, and the same for `pipeline` | all cases pass | names the failing case |
| the same with the call taken out of `pipeline.mjs` in a throwaway commit | the new cases of `run framework` fail | they pass |
| `node scripts/known-keys.mjs check --base <the repository's first commit> --head HEAD` | exit 0: this repository's own files are ordinary files | names a file |
| `bash scripts/check-blueprint.sh` | `Self-check passed` | `Self-check FAILED` |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | `known-keys` guard: each kind, ordinary text left alone; `pipeline` guard: a hit fails the stage |
| 2 | `known-keys` guard: an old key passes; the guide says it is still to be replaced |
| 3 | `pipeline` guard: the hit fails `run framework`, whose result the gate already holds on |
| 4 | `known-keys` guard: a push; `pipeline` guard: the same command, so no job is added |
| 5 | `known-keys` guard: one finding allowed, another value, file or kind not, and a wider entry refused |
| 6 | `known-keys` guard: the message, and that no output holds the value |

The plan ends with a handover report appended to this file and committed.

## Handover report

Written by the session that wrote the plan and built it. Measured with node v22.24.0 and
git 2.43.0 on Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 3 are done. The cases were written beside the script, not before it. The two
cases of `run framework` were seen to fail without the call.

### Verification results

- Before the review: `--guard known-keys`: 49 passed. `--guard pipeline`: 497 passed. `linked-start`,
  `installed-files`, `test-coverage-file`, `framework-integrity`, `private-material`,
  `decision-titles` and `host-neutral` passed.
- With the call replaced by `0` in a throwaway commit, `--guard pipeline`: 2 failed, 495
  passed, the two being "fails the framework stage on a pull_request that adds a known key"
  and the same on a push.
- `node scripts/known-keys.mjs check --base <the first commit>`: "add no recognisable key",
  exit 0, in about 2 seconds, and the same for this branch's own commits.
- The full self-check runs on the commit that carries this report; the review record gives
  its result.

### Scope

Only files in the File Structure table. Worktree: `../tropis-known-key`.

### Judgment calls

- A push searched without a known earlier commit says so in its line, rather than failing.
- A private key's SHA-256 is of its key material alone, so one entry fits the key however a
  file writes its line breaks.
- A made-up key that repeats fewer than 8 characters is taken for a placeholder, and so, since the reviews, are words after a
  token's prefix.

### What the plan got wrong

Decision 1 says a push skipped for its pull request's green run had its commits searched
there. That run leaves out the commits of a branch it was stacked on.

### Outstanding

The search has not run on a real GitHub event: this repository runs its installed release,
so the first run here comes once a release with this is installed.

## Review record

Written by the session that built the plan, from the reports of two fresh Claude Code
subagents on Opus (`opus`): one of the whole change, one of the fixes to it. Node v22.24.0,
git 2.43.0, Linux x86_64, in a Claude Code cloud session.

Subagent tokens: 131,555 and 125,375.

### Checks re-run

By the first reviewer, on the work and its handover report: the full self-check, "Self-check
passed"; the eight guards the handover names or implies, all passed, known-keys 49 and
pipeline 497; the call replaced by `0`, 2 failed and 495 passed; the search of this
repository's whole history, no key, in 6.2 seconds against the handover's 2; 60 made-up merges with
lines that look like a diff, none read wrongly.

By the second, on the fixes: known-keys 49 passed; each fix undone alone failed a case; the
speed of the patterns on long lines before and after.

By this session, after the last fixes: known-keys 50 passed, and 1 failed with the last fix
to private keys undone. The full self-check on the merged commit is the pull request's
required check.

### Tests changed

No expectation held on the main branch moved. This one gained cases, and its case of a
failing framework check now names an event, as GitHub does:

- `guards/pipeline.test.js`

### Found

Public exposure: both reviewers read the diff for private material: none.

Search guidance: `user-docs.mjs check` names no page. The three changed pages keep their
titles, descriptions and links: nothing to fix.

1. A private key on one line, as an .env file holds it, was missed — fixed, with cases.
2. The decision said a push finds what a stacked pull request, pointed at the main branch
   with no new run, did not search. A push whose files its pull request's run passed is not
   searched — fixed in the text, and kept in the behaviour: the other pull request searches
   those commits, and searching them twice would hold a project whose pull requests go into a
   long-lived branch for that branch's old keys.
3. A squash can show an allowed or old key as added where its commits did not, when a file
   is renamed and largely rewritten — kept and written in the decision: it fails one run of
   the main branch at most, and only where the push is searched.
4. Words after a GitLab or GitHub prefix were taken for a token — fixed, with cases.
5. The troubleshooting row quoted only one form of the message — fixed, and a row added for
   a search that could not run.
6. A key straight after `\u0022` or `\x22` was missed — fixed, with cases.
7. A Google key made for a web page is public by design — kept as a finding, since it has the
   form of a secret one; the guide says how to allow it.
8. The fix for 4 made the GitHub pattern slow on a long line — fixed: its parts are
   bounded, and the speed case holds such a line.
9. The fix for 1 let an edit beside an old private key count as adding it — fixed, with a
   case.
10. A one-line private key with an encryption header on the same line, or with `%0A` for its
    line breaks, is missed — kept: neither is a form a tool writes.
11. Two texts said less than the code does — fixed.

### Outstanding disposition

The search has not run on a real GitHub event. This repository takes the release after it is
cut, and its first pull request then shows it.

### Learnings routed

No durable change beyond the decision record. That a pattern whose tail can fail is read
again from every start is in a comment beside the pattern, and a case holds it.

### Merged because

Both reviews reported and each finding is answered above. The fixes to 8 to 11 are the ones
the second reviewer proposed, made by this session: they narrow the first fixes, and each
that changes what is found has a case.
