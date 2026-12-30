# A commit that adds a password is refused — Implementation Plan

**Goal:** a session with Tropis's hooks refuses a commit that adds one of the project's own
secrets or a known kind of key, and asks about a text given to something named password,
secret or token.

**Backlog item:** `a-commit-that-adds-a-password-is-refused`.

**Built by its author, reviewed fresh.** One hook, one script behind it, one reader of the
command.

**Merge authority: self-merge.** After the fresh review, the session that built it writes
the review record and merges.

**Merges after:** evidence-is-searched-before-it-is-uploaded

## Why

The framework stage finds a key with a recognisable form once it is pushed, and by then it
has to be replaced. It cannot find an ordinary password at all. On the computer that makes
the commit both are cheaper: the secret has not left it, and the project's `.env` files say
what the project's own passwords are. Checked at `079e4c0`: no hook reads what a commit adds
for secrets. `public-exposure-check.sh` asks the agent to read the diff, in a public project
only.

## Decisions

1. **A hook of its own, `secrets-at-commit.sh`, on Bash with no `if`.** It matches
   `git commit` with the shipped matcher and is silent on anything else. The search is
   `scripts/commit-secrets.mjs`, and the reader of the command is `scripts/git-calls.py`,
   installed beside the hooks: it says in which folder the commit runs and what it takes,
   after a leading `cd` and `git -C`.
2. **It searches what the commit would hold, read before the command runs.** For a commit
   alone that is what is staged. For `git commit -a`, for `git commit <paths>` and for a
   `git add` earlier in the same command, it is those files as they stand too, untracked ones
   included. Where the command does not say plainly what it takes, such as a variable in a
   path, every change in the folder is searched: a refusal needs a finding, so searching more
   is safe. The text of the commit command after the word `commit`, which holds the message,
   is searched for the values and the known keys. A merge being concluded counts only what
   none of its sides holds.
3. **The values come from the `.env` files git ignores**, in the checkout the commit runs in,
   in the repository's main checkout, because a plan's worktree has no `.env` of its own, and
   in the project the session runs in when the commit is made in another repository. A
   tracked `.env` file is no secret's home and is not read. A value counts when it could be
   one:
   - given to a name that holds password, secret, token, key, credential or the like: 8
     characters or more, and more than one plain word, so `postgres` does not refuse every
     commit that names it;
   - given to any other name: 12 characters or more with letters and digits, no plain
     address, path or host name, and not already in the last commit;
   - an address that carries a password counts by that password, and one with a long
     unguessable part by the whole address.
4. **Known kinds of key are those of `known-keys.mjs`**, by its own `findKeys`.
5. **A finding of 3 or 4 refuses the commit**, exit 2 with the message on stderr. The message
   names each file, line and what was found: the kind of key, or the name of the `.env` file.
6. **A text given to a name ending in password, passwd, passphrase, pwd, secret or token is
   asked about**, not refused: the hook answers `permissionDecision: "ask"`, naming file and
   line. The person sees Claude Code's own prompt and decides. Measured on 2.1.358 against a
   local stand-in for the model, on Linux x86_64: with nobody to answer, as in `claude -p` in
   the modes acceptEdits, auto and dontAsk, the call does not run and the reason reaches the
   agent. Claude Code's hooks page says that in auto mode an "ask" goes to the prompt. A
   reference (`process.env.X`, `${{ … }}`, a function call), a placeholder, a value that says
   it is made up (`test`, `example`, `fake`, `dummy`) and, after secret or token, a value
   without a digit are not asked about: a prompt that is mostly wrong is soon answered
   without reading.
7. **`hook-reply.sh` gains `reply_ask`**, so that reply's shape too is written in one place.
   `rules/harness-scripts.md` says never to reply with a permission key; it now says never
   `"allow"`, and names `"ask"` as the reply for a question only a person can answer.
8. **Allowed findings are the `allowedKeys` the pull request's check reads**, in the settings
   as they stand in the checkout. Two kinds join the list, `value from an .env file` and
   `text named as a secret`: `known-keys.mjs` accepts them in an entry and never finds them.
   The hook's message prints no SHA-256, since that of a short password can be guessed from.
   It names `node .tropis/scripts/commit-secrets.mjs entries`, which prints the entries for
   findings that are no secret. Once such a value is committed the file itself holds it, so
   its SHA-256 says nothing more.
9. **When the search cannot run, the commit goes on and the agent is told**, with the reason
   and no text of a file. The pull request's check still stands behind it, and a hook that
   stops every commit on a machine without Node would be removed.
10. **What it cannot see is written down**: a commit made outside a session with the hooks, a
    file the same command writes before its commit, a commit that an alias or a script makes.

## Delivers

a-commit-that-adds-a-password-is-refused

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-commit-secrets -b plan/a-commit-that-adds-a-password-is-refused origin/main` |

## Global Constraints

- Edit the source folders only, never `.claude/` or `.tropis/`.
- No key or password that looks real stands whole in a committed file: the guard builds each
  at run time.
- Nothing the hook or the script prints, an error included, holds a value or a line of a file.

## Traps

- The self-check reads committed content only: commit before `--guard`.
- In the source the hook, the reader and the script sit in one folder; installed, the first
  two are in `.tropis/hooks/` and the script in `.tropis/scripts/`.
- A guard isolates git by the environment it gives the hook, never inside the hook.
- Loading `command-at-position.py` as a module writes a cache beside it without `-B`.
- The decision number is the next free one at the rebase.
- A rule changes, so the commit that carries it says what a fresh-agent check found.

## Test levels

From `docs/playbooks/test-strategy.md`:

- `unit`: which values and which named texts count, how a command is read.
- `integration`: the hook on throwaway repositories with real git, for each shape of commit.
- `end-to-end`: the candidate try takes the release; nothing in it is particular to this.
- `by hand`: no screen changes.

## File Structure

| File | Change |
|---|---|
| `scripts/secrets-at-commit.sh` | new: the hook |
| `scripts/git-calls.py` | new: the git calls a command makes, each with its folder and words |
| `scripts/commit-secrets.mjs` | new: what the commit adds, the values, the named texts, the entries |
| `scripts/hook-reply.sh` | `reply_ask` |
| `scripts/command-at-position.py` | a word no longer ends at `@`, `:` or `+`, so `git -c user.email=a@example.com commit` is seen; operators that touch, as a blank line or `);`, are read one by one, so the commit after them is seen |
| `scripts/known-keys.mjs` | two kinds an allowed entry may name; what the script needs is exported |
| `scripts/installed-hooks.txt` | the hook and the reader |
| `scripts/installed-scripts.txt` | the script |
| `templates/settings.json` | the hook wired, last under Bash |
| `rules/harness-scripts.md` | `"ask"` beside the refusal |
| `guards/secrets-at-commit.test.js` | new |
| `guards/rule-delivery.test.js` | **adapts** — a case for a word holding `@` |
| `guards/known-keys.test.js` | **adapts** — a case for the two kinds |
| `guards/take-version.test.js` | **changes** — stops holding: the Bash hooks after an update end with `public-exposure-check.sh`; allowed by: criterion 1 |
| `docs/playbooks/test-coverage.yaml` | the new files |
| `templates/README.md` | the guide: what the hook does, allows and does not see |
| `docs/user/data-and-security.md` | what is searched on the computer |
| `docs/user/reference.md` | the command that prints the entries |
| `docs/user/troubleshooting.md` | the refusal and the question |
| `framework/DECISIONS.md` | the decision |
| `RELEASES.md` | one entry under what you can now do |
| `feature-catalog.yaml` | shipped, modules |
| `docs/backlog-board/bands.yaml` | the item's band entry goes |
| `docs/superpowers/plans/2026-12-30-a-commit-that-adds-a-password-is-refused.md` | handover report, review record |

## Tasks

1. `git-calls.py`, `commit-secrets.mjs`, the hook and `reply_ask`, with the guard's cases.
2. The two kinds, the wiring, the installed lists.
3. The rule, with its fresh-agent check.
4. The guide, the user documentation, the decision and the release note.
5. The hook run by Claude Code itself against the local stand-in: a refusal and a question.
6. Append the handover report, then one fresh reviewer, then the review record.

## Verification

| Check | Passes | Fails |
|---|---|---|
| `bash scripts/check-blueprint.sh --guard secrets-at-commit`, and the same for `known-keys`, `take-version` and `rule-delivery` | all cases pass | names the failing case |
| the first with the search taken out of the hook in a throwaway commit | the refusing and asking cases fail | they pass |
| the named texts and known keys over every commit of this repository | what is asked about is read, one by one, and is a text given to such a name | ordinary text is asked about |
| `bash scripts/check-blueprint.sh` | `Self-check passed` | `Self-check FAILED` |
| `git diff --stat origin/main...HEAD` | only files in the table | any other file |

| Criterion | Backed by |
|---|---|
| 1 | `secrets-at-commit` guard: a value of an ignored `.env` file and a known key refused, for each shape of commit; an ordinary commit silent |
| 2 | `secrets-at-commit` guard: each name asks, and references and placeholders do not |
| 3 | `secrets-at-commit` guard: the message, and that no output holds the value |
| 4 | `secrets-at-commit` guard: one finding allowed, another value or file not |
| 5 | the guide's paragraph, read by the reviewer; the item says why no test covers it |

The plan ends with a handover report appended to this file and committed.

## Handover report

Written by the session that wrote the plan and built it. Measured with node v22, git 2.43.0
and Python 3 on Linux x86_64, in a Claude Code cloud session.

### Task completion

Tasks 1 to 5 are done. The cases were written beside the scripts, not before them; with the
search taken out of the hook, 45 of the guard's 60 failed. The reviews added cases since.

### Verification results

- `secrets-at-commit`: 83 passed, after the reviews. `known-keys`: 50 passed. `--guard rule-delivery`: 211
  passed.
- The hook installed in a scratch project and run by Claude Code 2.1.358 itself, with a local
  stand-in for the model that asks for one `git add -A && git … commit`: with a value of the
  `.env` file the call was refused and the message reached the agent; with a text named as a
  token the call did not run in `claude -p` and the question reached the agent; an ordinary
  change was committed.
- The named texts over every added line of this repository's history, 305,614 lines: none
  asked about. Over 4,711 files of Python's and npm's own packages and documentation,
  1,481,414 lines: 12, each a made-up token in an example.
- `known-keys.mjs check` and `commit-secrets.mjs entries` find nothing in this branch.
- The full self-check runs on the commit before this report; the review record gives its
  result.

### Scope

Only files in the File Structure table. Worktree: `../tropis-commit-secrets`.

### Judgment calls

- Decision 3 changed in review. A name ending in `_URL`, `_ID`, `_HASH`, `_TTL` or the like
  says something about a secret and is taken for any other name; a token's or a key's value
  needs a digit; paths, references and lines around a key do not count; and a value the last
  commit already holds is let be under every name, not only an ordinary one.
- For a name that does not say it is a secret, "letters and digits" means a stretch of at
  least 12 of both, so `eu-central-1` does not refuse a commit.
- The question is not put for a value the last commit already holds, so a line edited beside
  an old one does not ask again.
- `==` is a comparison, not a text given to a name, and is not asked about.

### What the plan got wrong

`command-at-position.py` ended a word at `@`, `:` and `+`, so it did not see a commit in
`git -c user.email=a@example.com commit`. The run in Claude Code showed it. The fix is one
line there, serves the other commit hooks too, and the plan's table gained the file, its case
and `docs/user/reference.md`.

### Outstanding

The question has been seen where nobody can answer it. That it opens a prompt for a person
rests on Claude Code's hooks page. The hook works in this repository once a release with it
is installed.
