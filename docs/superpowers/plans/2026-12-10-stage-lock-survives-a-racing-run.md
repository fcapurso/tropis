# A stage-lock run reads the lock again when it moves mid-read — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** when another run moves the stage lock between the moment `stage-lock.mjs` lists
the lock's commit and the moment it fetches it, the run reads the lock again instead of
exiting 2 with `could not reach the lock: fatal: bad object <sha>`.

**Backlog item:** `stage-lock-survives-a-racing-run` in `feature-catalog.yaml` (type bug).
No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a stage-lock run that races another
never fails as though the lock were unreachable.

**Model tier: Small.** The code change and the test are given verbatim.

**Merge authority: self-merge on the criteria below**, by the specifying session after
its review. The executor stops after Task 3: no pull request, no edit of
`feature-catalog.yaml`, no merge.

**No manual check is owed:** nothing has a screen; the guard drives the script against a
real bare repository.

## Why

`readLock` in `scripts/stage-lock.mjs` reads the lock in three steps: `git ls-remote`
names the commit the branch points at, `git fetch` fetches the branch, and `git log -1
<sha>` reads the listed commit's message. A lock commit is made with `git commit-tree`
and no parent, so when another run pushes between the listing and the fetch, the fetch
brings the new commit only, the listed one never reaches the clone, and `git log` fails
with `fatal: bad object <sha>`. `readLock` returns that as an error and `take` exits 2,
`could not reach the lock`. That is the failure the self-check hit once in
`guards/stage-lock.test.js`, case 2 (two runs started together), on a clean baseline,
and did not hit on the rerun.

## What the specifying session verified on 2026-12-10, against `origin/main` at `9275a0f`

With git 2.43.0 and Node 22 on Linux x86_64: a bare origin whose lock branch holds a free
lock commit, a clone made before that commit existed, and a `git` shim first on `PATH`
that runs the real git and, after the first `ls-remote` only, moves the lock branch in
the bare repository to another free lock commit. Then

```
node scripts/stage-lock.mjs run test-account --interval 0.2 --heartbeat 1 -- true
```

printed

```
Stage lock test-account: could not reach the lock: fatal: bad object b85902e…. A stage that takes a lock needs contents: write from the workflow that calls the pipeline.
```

and exited 2: the same line the self-check printed.

## Decided by the specifying session

- **Read again when the listed commit is missing after the fetch**, up to five times,
  then report `the lock kept moving while it was read`. Reading again is what every
  other lost race in this script already does (`'lost'` in `take`, `beat`, `release`).
  Fetching into a local ref instead would also work, but two runs can share a clone on
  one runner, and a shared local ref would race in its turn.
- **No release note.** `scripts/stage-lock.mjs` is in no release yet (`v0.12.1` does not
  hold it), so no project has met the failure.
- **No document changes.** The header comment already says a writer that loses reads
  again.

---

## Delivers

stage-lock-survives-a-racing-run

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-stage-lock-race -b plan/stage-lock-survives-a-racing-run origin/main` |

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

1. A stage-lock run whose lock moves between listing its commit and fetching it reads the
   lock again and goes on, never exiting 2 as though the lock were unreachable.
2. A test moves the lock at that moment against a real repository.

## File Structure

| Path | Change |
|---|---|
| `scripts/stage-lock.mjs` | Modify: `readLock` reads again when the listed commit was not fetched |
| `guards/stage-lock.test.js` | Modify: one new case (no existing test edited) |

## Task 1 — the script

In `scripts/stage-lock.mjs`, after `const FAILURES_BEFORE_REPORT = 3;` add

```js
const READ_ATTEMPTS = 5;
```

and replace the whole of `readLock`, its JSDoc included, with

```js
/**
 * { sha, free, holder, taken, heartbeat, gaveUp } as origin has it now, or { error }.
 * Another run can move the branch between the listing and the fetch. A lock commit has no
 * parent, so the listed one is then never fetched, and the read starts again.
 */
function readLock(ctx) {
  for (let attempt = 0; attempt < READ_ATTEMPTS; attempt += 1) {
    const listed = git(ctx, ['ls-remote', '--exit-code', 'origin', ctx.ref]);
    if (listed.status === 2) return { sha: '', free: true, holder: FREE, gaveUp: [] };
    if (listed.status !== 0) return { error: noStop(firstLine(listed.stderr) ?? 'git ls-remote failed') };
    const sha = listed.stdout.split(/\s+/)[0];
    const fetched = git(ctx, ['fetch', '--quiet', '--no-write-fetch-head', 'origin', ctx.ref]);
    if (fetched.status !== 0) return { error: noStop(firstLine(fetched.stderr) ?? 'git fetch failed') };
    if (git(ctx, ['cat-file', '-e', `${sha}^{commit}`]).status !== 0) continue;
    const logged = git(ctx, ['log', '-1', '--format=%B', sha]);
    if (logged.status !== 0) return { error: noStop(firstLine(logged.stderr) ?? 'git log failed') };
    const parsed = parseLock(logged.stdout);
    return { sha, free: parsed.holder === FREE, ...parsed };
  }
  return { error: 'the lock kept moving while it was read' };
}
```

## Task 2 — the test

In `guards/stage-lock.test.js`, at the end of `describe('stage-lock.mjs run', …)` (after
case `9b`, before the `describe('stage-lock.mjs status', …)` block), add:

```js
  // covers unit: stage-lock-survives-a-racing-run#1
  // covers unit: stage-lock-survives-a-racing-run#2
  it('11. reads the lock again when another run moves it between the listing and the fetch', () => {
    const origin = makeOrigin();
    const clone = makeClone(origin, 'a');
    // Made after the clone, so the clone has neither lock commit.
    plant(origin.bare, { holder: 'none', gaveUp: ['99'] });
    const empty = git(origin.bare, ['hash-object', '-t', 'tree', '-w', '--stdin']);
    const next = git(origin.bare, ['commit-tree', empty, '-m', lock.lockMessage({ name: NAME, holder: 'none' })]);
    // A git first on PATH that, after the first ls-remote only, moves the lock as a racing
    // run's push would.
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
    const env = envFor(origin);
    env.PATH = `${shim}:${env.PATH}`;

    const result = run(clone, ['run', NAME, ...FAST, '--', 'node', '-e', 'process.exit(0)'], env);

    expect(existsSync(once)).toBe(false);
    expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: '' });
    expect(current(origin.bare)).toMatchObject({ holder: 'none', gaveUp: [] });
  }, TIMEOUT);
```

`plant`, `git`, `lock`, `makeOrigin`, `makeClone`, `envFor`, `run`, `current`, `FAST`,
`REF`, `NAME`, `TIMEOUT`, `spawnSync`, `mkdirSync`, `writeFileSync`, `chmodSync`,
`existsSync` and `join` are already defined or imported in the file; add nothing to the
imports.

## Task 3 — verification and handover

Commit first; then:

- `bash scripts/check-blueprint.sh --guard stage-lock` — passes.
- **Re-break once:** in a throwaway commit, delete only the line
  `if (git(ctx, ['cat-file', '-e', \`${sha}^{commit}\`]).status !== 0) continue;`, run
  the same guard, confirm case 11 fails with status 2 and a stderr containing
  `bad object`, then drop the commit (`git reset --hard HEAD~1`).
- `bash scripts/check-blueprint.sh` (the full self-check; about 8 minutes).
- `git diff --stat origin/main...HEAD` lists only the File Structure files, this plan, and
  possibly `docs/backlog-board/BOARD.md` (the commit hook regenerates it).

Append `## Handover report` to this plan, with its six sections: Task completion;
Verification results (each command, its result lines, and git, Node and the operating
system and architecture that ran it; the re-break included); Scope (the diff stat and the
worktree path used); Judgment calls (the source worked from included); What the plan got
wrong; Outstanding. Commit, run the stage-lock guard again on that commit, and push the
branch. Stop.

## Traps

- The clone must be made **before** `plant`: `git clone` fetches every branch under
  `refs/heads/`, the lock's included, and a clone that already holds the listed commit
  never meets the race, so the test would pass without the fix. The re-break is what
  proves it.
- The planted commit carries `gave-up: 99` and the one the shim moves to carries none.
  Keep it that way round: a run that ends on a list re-runs it at release and, with no
  `GITHUB_REPOSITORY`, writes a line to stderr.
- Do not change case 2 or any other case. Case 2 is where the race showed; it now passes
  however its two runs interleave, and the new case is what pins the read path.
