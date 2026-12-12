# A session reads the merge token again when another moves it mid-read — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** when another session moves the merge token between the moment
`merge-token.mjs` lists the token's commit and the moment it fetches it, the script reads
the token again instead of failing with `fatal: bad object <sha>`: a release no longer
exits 2, and a take no longer counts a read error and sleeps its interval.

**Backlog item:** `merge-token-survives-a-racing-read` in `feature-catalog.yaml` (type
bug). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a session reading the merge token while
another moves it never stops with an error.

**Model tier: Small.** The code change, the tests and the release note are given
verbatim.

**Merge authority: self-merge on the criteria below**, by the specifying session after
its review. The executor stops after Task 4: no pull request, no edit of
`feature-catalog.yaml` or `docs/backlog-board/`, no merge.

**No manual check is owed:** nothing has a screen; the guard drives the script against a
real bare repository.

## Why

`readMarker` in `scripts/merge-token.mjs` reads the token in three steps: `git ls-remote`
names the commit the token branch points at, `git fetch` fetches the branch, and `git
log -1 <sha>` reads the listed commit's message. A marker commit is made with `git
commit-tree` and no parent, so when another session pushes between the listing and the
fetch, the fetch brings the new commit only, the listed one never reaches the clone, and
`git log` fails with `fatal: bad object <sha>`. `readMarker` returns that as an error.
`release` (and `break`, and `status`) then exit 2 as though the token could not be
reached; `take`, `--once` included, counts it as one of three read errors and sleeps its
interval (30 s by default) before reading again. The stage lock had the same race and
`readLock` in `scripts/stage-lock.mjs` now reads again (PR 474); this plan gives
`readMarker` the same shape.

## What the specifying session verified on 2026-12-12, against `origin/main` at `0b5d2b4`

With git 2.43.0 and Node 22 on Linux x86_64, the two test cases of Task 2 added to
`guards/merge-token.test.js` with the script unchanged, committed, and run with
`bash scripts/check-blueprint.sh --guard merge-token`:

- the take case failed on `expect(Date.now() - began).toBeLessThan(15000)`, received
  `30154`: the take slept one interval;
- the release case failed with stdout
  `Merge token: could not release — fatal: bad object 6fec1d2….` instead of
  `Merge token: released by b.`

52 other cases passed.

## Decided by the specifying session

- **Read again when the listed commit is missing after the fetch**, up to five times,
  then report `the token kept moving while it was read`, exactly as `readLock` does.
  Fetching into a local ref instead would also work, but two sessions can share a clone,
  and a shared local ref would race in its turn.
- **The backlog item's value overstated one case.** It said a `take --once` exits 2; it
  does not: `take` retries a read error after its interval, so `--once` only loses 30 s.
  The acceptance criteria below say what actually happens.
- **A release note** under *Smaller corrections* is owed: `scripts/merge-token.mjs` is
  in released versions, so projects can meet the failure. The `## [Unreleased]` section
  has no *Smaller corrections* heading yet; Task 3 adds it.
- **No document changes.** The header comment of `merge-token.mjs` does not describe the
  read.

---

## Delivers

merge-token-survives-a-racing-read

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-merge-token-read -b plan/merge-token-survives-a-racing-read origin/main` |

If `../tropis-merge-token-read` already exists on that branch at `origin/main`, with a
clean tree, use it as it is.

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test.**
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed or in the handover.
- **Every agent runs on the developer's plan:** no API key, no cloud agent API.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## Acceptance criteria (as in the backlog item)

1. A take or release whose token moves between listing its commit and fetching it reads
   the token again at once: a release does not exit 2, and a take does not wait an
   interval or count a read error.
2. A test moves the token at that moment against a real repository, for a take and for a
   release.

## File Structure

| Path | Change |
|---|---|
| `scripts/merge-token.mjs` | Modify: `readMarker` reads again when the listed commit was not fetched |
| `guards/merge-token.test.js` | **adapts** — one helper and two new cases; no existing case edited |
| `RELEASES.md` | Modify: one line under `## [Unreleased]` |

## Task 1 — the script

In `scripts/merge-token.mjs`, after `const FREE = 'none';` add

```js
const READ_ATTEMPTS = 5;
```

and replace the whole of `readMarker`, its JSDoc included, with

```js
/**
 * { state: 'free', sha?, waiting } | { state: 'held', sha, holder, kind, taken, waiting,
 * known } | { error }. `waiting` is the line as written, stale entries included; `known`
 * is false when the message named no holder. Another session can move the branch between
 * the listing and the fetch. A marker commit has no parent, so the listed one is then
 * never fetched, and the read starts again.
 */
function readMarker(ctx) {
  for (let attempt = 0; attempt < READ_ATTEMPTS; attempt += 1) {
    const listed = git(ctx, ['ls-remote', '--exit-code', 'origin', ctx.ref]);
    if (listed.status === 2) return { state: 'free', waiting: [] };
    if (listed.status !== 0) return { error: noStop(firstLine(listed.stderr) ?? 'git ls-remote failed') };
    const sha = listed.stdout.split(/\s+/)[0];
    const fetched = git(ctx, ['fetch', '--quiet', '--no-write-fetch-head', 'origin', ctx.ref]);
    if (fetched.status !== 0) return { error: noStop(firstLine(fetched.stderr) ?? 'git fetch failed') };
    if (git(ctx, ['cat-file', '-e', `${sha}^{commit}`]).status !== 0) continue;
    const logged = git(ctx, ['log', '-1', '--format=%B', sha]);
    if (logged.status !== 0) return { error: noStop(firstLine(logged.stderr) ?? 'git log failed') };
    const parsed = parseMarker(logged.stdout);
    const marker = { waiting: [], ...(parsed ?? { holder: '(unknown)', kind: 'branch', taken: null }) };
    if (marker.holder === FREE) return { state: 'free', sha, waiting: marker.waiting };
    return { state: 'held', sha, known: parsed !== null, ...marker };
  }
  return { error: 'the token kept moving while it was read' };
}
```

## Task 2 — the tests

In `guards/merge-token.test.js`, inside `describe('against a local origin', …)`,
directly before the case `it('gets the token when the holder releases while it waits',
…)`, add:

```js
  /**
   * Puts a git first on PATH that, after the first ls-remote only, points the token at a
   * new marker commit made in the bare origin with `text`, as another session's push
   * would. Marker commits have no parent, so the clone never fetches the listed one.
   */
  function moveAfterListing(origin, text) {
    const empty = git(origin.bare, ['hash-object', '-t', 'tree', '-w', '--stdin']);
    const identity = {
      ...ENV,
      GIT_AUTHOR_NAME: 'Seed', GIT_AUTHOR_EMAIL: 'seed@example.com',
      GIT_COMMITTER_NAME: 'Seed', GIT_COMMITTER_EMAIL: 'seed@example.com',
    };
    const next = git(origin.bare, ['commit-tree', empty, '-m', text], identity);
    const realGit = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
    const shim = join(origin.dir, 'shim');
    const once = join(origin.dir, 'move-once');
    mkdirSync(shim);
    writeFileSync(once, '');
    writeFileSync(join(shim, 'git'), [
      '#!/bin/sh',
      `"${realGit}" "$@"; status=$?`,
      `if [ "$1" = ls-remote ] && [ -e "${once}" ]; then`,
      `  rm -f "${once}"`,
      `  "${realGit}" --git-dir="${origin.bare}" update-ref ${REF} ${next}`,
      'fi',
      'exit $status',
      '',
    ].join('\n'));
    chmodSync(join(shim, 'git'), 0o755);
    return { once, env: { ...ENV, PATH: `${shim}:${process.env.PATH}` } };
  }

  // covers integration: merge-token-survives-a-racing-read#1
  // covers integration: merge-token-survives-a-racing-read#2
  it('reads the token again when another session moves it between the listing and the fetch, in a take --once', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    // Made after b was cloned, so b has neither marker commit.
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    const taken = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const { once, env } = moveAfterListing(origin, token.markerMessage({ holder: 'other', kind: 'branch', taken }));

    // A read error would make the take sleep its 30 s interval before it read again.
    const began = Date.now();
    const result = run(b, ['take', '--holder', 'b', '--once'], env);

    expect(Date.now() - began).toBeLessThan(15000);
    expect(existsSync(once)).toBe(false);
    expect(result.stdout).toBe('Still waiting: the merge token is held by other.\n');
    expect(result.status).toBe(5);
  });

  // covers integration: merge-token-survives-a-racing-read#1
  // covers integration: merge-token-survives-a-racing-read#2
  it('reads the token again when another session moves it between the listing and the fetch, in a release', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    const taken = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const { once, env } = moveAfterListing(origin, token.markerMessage({ holder: 'b', kind: 'branch', taken }));

    const result = run(b, ['release', '--holder', 'b'], env);

    expect(existsSync(once)).toBe(false);
    expect(result.stdout).toBe('Merge token: released by b.\n');
    expect(result.status).toBe(0);
    expect(marker(origin.bare)).toContain('holder: none');
  });

```

`git`, `ENV`, `REF`, `token`, `makeOrigin`, `makeClone`, `run`, `marker`, `spawnSync`,
`mkdirSync`, `writeFileSync`, `chmodSync`, `existsSync` and `join` are already defined or
imported in the file; add nothing to the imports.

## Task 3 — the release note

In `RELEASES.md`, under `## [Unreleased]`, after the last bullet of `### What you can now
do` and before `## [0.13.0] — 2026-12-10`, add a heading and one line, with a blank line
before and after each:

```markdown
### Smaller corrections

- **A session reading the merge token just as another moves it no longer stops with an error.** A release that read the token at that moment exited 2 with `bad object`, and a take waited 30 seconds before reading again; both now read the token again at once, as the stage lock already did.
```

## Task 4 — verification and handover

Commit first; then:

- `bash scripts/check-blueprint.sh --guard merge-token` — passes.
- **Re-break once:** in a throwaway commit, delete only the line
  `if (git(ctx, ['cat-file', '-e', \`${sha}^{commit}\`]).status !== 0) continue;` in
  `readMarker`, run the same guard, confirm both new cases fail as in *What the specifying
  session verified* (the take on the 15000 ms bound, the release with `bad object`), then
  drop the commit (`git reset --hard HEAD~1`).
- `bash scripts/check-blueprint.sh` (the full self-check; about 8 minutes).
- `git diff --stat origin/main...HEAD` lists only the File Structure files, this plan, and
  possibly `docs/backlog-board/BOARD.md` (the commit hook regenerates it).

Append `## Handover report` to this plan, with its six sections: Task completion;
Verification results (each command, its result lines, and git, Node and the operating
system and architecture that ran it; the re-break included); Scope (the diff stat and the
worktree path used); Judgment calls (the source worked from included); What the plan got
wrong; Outstanding. Commit, run the merge-token guard again on that commit, and push the
branch. Stop.

## Traps

- Each clone must be made **before** the token is taken or moved: `git clone` fetches
  every branch under `refs/heads/`, the token's included, and a clone that already holds
  the listed commit never meets the race, so the test would pass without the fix. The
  re-break is what proves it. Session `a` takes the token from its own clone, which is
  why `b` exists.
- The shim moves the token after the **first** `ls-remote` only, and only while
  `move-once` exists. `take` and `release` may run `ls-remote` again later; that is fine.
- In the take case the token moves to a marker held by `other`, so `b` sees it held,
  joins the line and exits 5. In the release case it moves to a marker held by `b`, so
  `b` releases it. Keep them that way round.
- The helper's shell lines are joined with `'\n'` inside a JavaScript string: write it as
  shown, an escaped newline in the source, not a literal line break.
- Do not change any other case.

## Handover report

### Task completion

Tasks 1 to 3 done as written: `readMarker` reads again (up to five attempts) when the listed commit is missing after the fetch; the helper and two cases added to the merge-token guard; the release note added under a new *Smaller corrections* heading. Task 4 run as below.

### Verification results

Run with git 2.43.0, Node 22.23.5, Linux x86_64.

- `bash scripts/check-blueprint.sh --guard merge-token`: `Tests: 54 passed, 54 total`, `Guard merge-token passed against a clean composed project.`
- Re-break (the `cat-file` line deleted in a throwaway commit, then dropped): `Tests: 2 failed, 52 passed, 54 total`. The take case failed on the bound, received 30181; the release case printed `Merge token: could not release — fatal: bad object ac5fe0a….`
- `bash scripts/check-blueprint.sh`: `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.`

### Scope

`git diff --stat origin/main...HEAD`: RELEASES.md, guards/merge-token.test.js, scripts/merge-token.mjs, and this plan; nothing else. Worktree: the sibling worktree `tropis-merge-token-read`.

### Judgment calls

None. No named source: written against this repository's own `readLock` shape as the plan describes.

### What the plan got wrong

Nothing found; the code and tests applied verbatim and behaved as the plan predicted.

### Outstanding

Nothing for the executor. Pull request, backlog move and merge are the specifying session's.

## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (git 2.43.0, Node v22.23.5, Linux x86_64), on the executor's commit `d5cc211`.

- `bash scripts/check-blueprint.sh --guard merge-token`, three times in a row: `Tests: 54 passed, 54 total` and `Guard merge-token passed against a clean composed project.` each time.
- Before the plan was written, the two new cases ran against the unchanged script and failed as the plan records (the take 30154 ms against the 15000 ms bound, the release with `bad object`); the executor's re-break reproduced both.
- `git diff --stat origin/main...HEAD` after rebasing on the claim: the plan's three files and the plan; with this record, the backlog, the bands file and the board.

### Found

The diff applies the plan verbatim. Public exposure: the diff was read for names, home paths, hostnames and other projects; nothing.

The plan's File Structure row for the guard lacked the **adapts** mark the plan check requires of a test already on the main branch, so the claim's first pipeline run failed `plan-dispatchable`. Fixed by the specifying session in a paperwork step on the main branch and in this branch's copy of the plan; mechanical, no behaviour.

### Tests changed

- `guards/merge-token.test.js` adapts: read alone, its diff adds the `moveAfterListing`
  helper and two cases inside `against a local origin`; no expectation moves.

### Outstanding disposition

- The pull request, the move to `shipped` and the merge: done here.

### Learnings routed

No durable change: the race and its shape were already recorded by stage-lock-survives-a-racing-run, and the missed **adapts** mark is already a rule (`rules/planning.md`) that the plan check enforced as designed.

### Merged because

Both new cases fail without the fix exactly as the backlog item describes, pass with it three runs in a row, and the full self-check passed on the executor's commit.
