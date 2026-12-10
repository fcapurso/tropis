# The branch sweep reads GitHub's answer however many pull requests closed — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** `pipeline.mjs branch sweep` lists the closed pull requests of a repository whose
page of 100 is larger than 1 MiB, and decides on them, instead of failing with ENOBUFS
and removing nothing.

**Backlog item:** `ask-github-reads-large-answers` in `feature-catalog.yaml` (type bug).

**One plan:** what becomes true is one sentence — an answer from GitHub larger than
1 MiB reaches the pipeline whole.

**Model tier: Small.** The code and the tests are given verbatim.

**Merge authority: parent review.** The specifying session reviews and merges. Stop
after Task 3; do not open a pull request, write a review record or merge.

**What the specifying session verified on 2026-12-10, against `origin/main` at `c42a400`
(git 2.43, node v22, Linux x86_64, in a Claude Code cloud session):**

- Every call in `scripts/pipeline.mjs` that runs `gh` goes through one function,
  `askGitHub(args)` (near line 1497), which runs `spawnSync('gh', args, { encoding:
  'utf8' })`. Node's default `maxBuffer` for `spawnSync` is 1 MiB; past it the call sets
  `result.error` (ENOBUFS), which `askGitHub` reports as a failure. So one constant in
  `askGitHub` covers every call: the host check, the passed-run lookups and the sweep.
- `extractTag` (near line 655) already avoids the buffer for `git archive` by writing to
  a file, and its comment says why.
- `listPullRequests(repository, query, maxPages)` (near line 945) asks
  `gh api repos/<repo>/pulls?<query>&per_page=100&page=<n>` and stops at a page holding
  fewer than 100. The sweep calls it for `state=open` and for
  `state=closed&sort=updated&direction=desc`. `sweepDecisions` (near line 76) reads
  only `number`, `head.ref` and `closed_at` of each pull request.
- `gh api --jq <expression>` prints the expression's result as JSON when it is not a
  string, so a filtered list still parses with `JSON.parse`.
- `guards/pipeline.test.js`, *branch sweep* (near line 2108), stubs `gh` with a script
  that picks a page file by `$2`, the API path, and ignores every later argument. So
  adding `--jq` after the path leaves the stub working, and the stub returns the page
  file whole: a page over 1 MiB reaches `spawnSync` at full size. One case, *asks the
  next page while a page holds 100 pull requests, and never --paginate*, compares the
  logged calls exactly and must change with the call.
- No backlog item is in `building` on `origin/main`.

## Delivers

ask-github-reads-large-answers

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-large-answers -b plan/ask-github-reads-large-answers origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `.github/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency.** Do not lower, skip or delete a guard or a test.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.

## Acceptance criteria (as the claim set them)

1. Every call in pipeline.mjs that asks GitHub through gh passes a maxBuffer large
   enough for a page of 100 pull requests, as the tag archive call already does.
2. The listing of closed pull requests asks only for the fields the sweep reads.
3. A test feeds the sweep a listing over 1 MiB and the sweep decides on it.

| Criterion | Evidence this plan produces |
|---|---|
| 1 | `askGitHub`, the only `gh` call, passes `maxBuffer: GH_MAX_BUFFER` (64 MiB) |
| 2 | both listings pass `--jq PULL_FIELDS`; the case *asks GitHub only for the fields the sweep reads* |
| 3 | the case *decides on a listing of closed pull requests larger than 1 MiB*, red before the change |

## The change

### 1. `scripts/pipeline.mjs`

**a.** Replace

```js
function askGitHub(args) {
  const result = spawnSync('gh', args, { encoding: 'utf8' });
```

with

```js
/**
 * gh's answer is held in the spawn buffer, whose 1 MiB default fails with ENOBUFS and
 * no exit status: in one project a page of 100 closed pull requests was about 1.8 MB.
 */
const GH_MAX_BUFFER = 64 * 1024 * 1024;

function askGitHub(args) {
  const result = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: GH_MAX_BUFFER });
```

**b.** Directly above `const SWEEP_CLOSED_PAGES = 10;` add

```js
/**
 * The fields of a pull request sweepDecisions reads, as gh's --jq: a page then stays
 * small however long its pull requests' descriptions are. An answer that is not a
 * list passes through, so listPullRequests still says so.
 */
export const PULL_FIELDS = 'if type == "array" then map({number, closed_at, head: {ref: .head.ref}}) else . end';

```

**c.** In `listPullRequests`, replace

```js
    const answer = askGitHub(['api', path]);
    if (answer.error) return answer;
    if (!Array.isArray(answer.value)) return { error: `gh api ${path}: the answer is not a list` };
```

with

```js
    const answer = askGitHub(['api', path, '--jq', PULL_FIELDS]);
    if (answer.error) return answer;
    if (!Array.isArray(answer.value)) return { error: `gh api ${path}: the answer is not a list` };
```

### 2. `guards/pipeline.test.js`

**a.** Add `PULL_FIELDS,` to the names imported from the pipeline script in the
`import { … }` block at the top (next to `sweepDecisions,`), keeping the list's order
as it is if it is alphabetical.

**b.** In *branch sweep*, in the case *asks the next page while a page holds 100 pull
requests, and never --paginate*, replace

```js
    expect(calls(p).filter((line) => line.includes('state=open'))).toEqual([`api ${OPEN}1`, `api ${OPEN}2`]);
    expect(calls(p).filter((line) => line.includes('state=closed'))).toEqual([`api ${CLOSED}1`]);
```

with

```js
    const listing = (state) => calls(p).filter((line) => line.includes(`state=${state}`)).map((line) => line.split(' --jq ')[0]);
    expect(listing('open')).toEqual([`api ${OPEN}1`, `api ${OPEN}2`]);
    expect(listing('closed')).toEqual([`api ${CLOSED}1`]);
```

The commit body says why this test changed: the call now carries `--jq`, which the old
exact comparison did not allow; what it checks (the pages asked, and no `--paginate`)
is unchanged.

**c.** Directly after that case, add

```js
  it('asks GitHub only for the fields the sweep reads', () => {
    const p = project();
    const result = sweep(p);
    expect(result.status).toBe(0);
    const listings = calls(p).filter((line) => line.includes('/pulls?'));
    expect(listings).toHaveLength(2);
    for (const line of listings) expect(line.endsWith(` --jq ${PULL_FIELDS}`)).toBe(true);
    expect(PULL_FIELDS).toBe('if type == "array" then map({number, closed_at, head: {ref: .head.ref}}) else . end');
  });

  it('decides on a listing of closed pull requests larger than 1 MiB', () => {
    const p = project();
    const body = 'x'.repeat(30 * 1024);
    p.page('closed-1', [
      { number: 5, head: { ref: 'feature/x' }, closed_at: longAgo, body },
      ...Array.from({ length: 49 }, (_, i) => ({ number: 200 + i, head: { ref: `old-${i}` }, closed_at: longAgo, body })),
    ]);
    expect(statSync(join(p.pages, 'closed-1.json')).size).toBeGreaterThan(1024 * 1024);
    const result = sweep(p);
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(removedLines(p)).toBe('feature-x feature/x\n');
  });
```

The stub ignores `--jq` and returns the page whole, so the second case is the one that
proves the buffer: it fails before change 1a.

## Traps

- **The self-check reads `HEAD` only.** Commit before each run.
- **Run one guard alone with `bash scripts/check-blueprint.sh --guard pipeline`**, from
  committed `HEAD`.
- **`npm --prefix .tropis test` runs the installed release's checks, not this source.**
  It shows nothing of this change.
- **Red first.** Commit the test changes alone, run `--guard pipeline`, and see the
  1 MiB case fail (the *only the fields* case fails too, on the missing export). Then
  make change 1 and commit.
- **The scope check.** `git diff --stat origin/main...HEAD` must list only files in
  *File Structure*.

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | `GH_MAX_BUFFER` in `askGitHub`; `PULL_FIELDS` and its use in `listPullRequests` |
| `guards/pipeline.test.js` | one case adjusted, two cases added |
| `docs/superpowers/plans/2026-12-10-ask-github-reads-large-answers.md` | the handover report |

Nothing else. If a guard demands a change to a file not listed, stop and hand back with
its output. The backlog item's move to `shipped` is the reviewing session's.

Doc closeout, decided by the specifying session: no durable change beyond the code
comment. No real alternative was chosen between (a larger buffer is the fix the
`extractTag` comment already names for the same failure), nothing changes what an
operator does, and the defect is in the framework's own source, which is the upstream.

## Tasks

### Task 0 — Setup in the worktree

Isolate as the Repositories table says, then in the worktree: `npm --prefix .tropis ci`,
`git status --porcelain` (expected: nothing). Record `git --version`, `node --version`
and `uname -sm`.

### Task 1 — The tests, red first

Make change 2, commit it (`test(pipeline): the sweep decides on a listing over 1 MiB`,
with a body that includes the reason for 2b), run
`bash scripts/check-blueprint.sh --guard pipeline` and record which cases fail. Expected:
the two new cases.

### Task 2 — The fix

Make change 1, commit it (`fix(pipeline): GitHub's answers over 1 MiB reach the
pipeline`, with a body), and run `--guard pipeline` again. Expected: it passes.

### Task 3 — Verification and handover

Run `bash scripts/check-blueprint.sh` (expected: last line starts `Self-check passed`)
and the scope check. Append a `## Handover report` to this plan: the tool versions, what
each run printed (last lines), the scope check output, any judgment call, and whatever
the plan got wrong. Commit it and push the branch. Stop.
