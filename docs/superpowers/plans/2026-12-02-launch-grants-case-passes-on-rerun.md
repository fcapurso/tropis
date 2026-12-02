# The launcher's guard waits on its runs with no deadline a busy machine reaches — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** no case in `guards/team-member-cli.test.js` fails because the machine is busy.
Every wait on a launched run has a deadline no machine reaches, and one case proves it by
making its fake answer only after the 20 seconds the waits used to allow.

**Backlog item:** `launch-grants-case-passes-on-rerun` in `feature-catalog.yaml` (type
bug). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence: the launcher's guard waits on its
launched runs with no deadline a busy machine can reach.

**Model tier: Small–medium.** Every change is given verbatim below. The work is applying
them to one test file and running checks.

**Merge authority: parent review.** The specifying session reviews, opens the pull
request and merges. Stop after Task 4. Do not open a pull request, write a review record
or merge.

**No fresh-agent check is owed:** nothing under `rules/`, `framework/` or `commands/`
changes.

**What the specifying session verified on 2026-12-02, against `origin/main` at `92a11fe`
(Claude Code in a cloud session, node v22, Linux x86_64, 4 cores):**

- **Every wait in the file gives up after 20 seconds.** `until` (line 51) defaults to
  `ms = 20000`, and no caller passes another value:
  `grep -n "until(.*, [0-9]" guards/team-member-cli.test.js` prints nothing. Each case's
  own Jest limit is `T = 60000` (line 31). The grants case,
  `† for cursor, writes the grants into a worktree that has none and leaves an existing
  file alone`, waits twice in a row, each up to 20 seconds, around two fresh repositories
  and two launches.
- **The code under test has no deadline on this path.** `grep -n "setTimeout\|timeout\|
  Date.now\|deadline" scripts/sprint.mjs scripts/team-member-cli.mjs` finds only a sleep
  helper, a fake clock, and a 20-second limit on `gh api` in `openPullRequests`, which a
  launch against a local bare repository does not reach. So the only deadlines the run
  has to beat are the test's own.
- **Alone, the file passes in 18 seconds:** `Tests: 28 passed, 28 total`, `Time: 17.664 s`.
- **Under load, a wait loses.** With 24 shell busy loops running on the 4 cores, the same
  run printed `● a blocked entry › † starts the tool only once what blocks it has
  shipped`, `Expected: true`, `Received: false`, `Tests: 1 failed, 27 passed, 28 total`:
  an `until` returned false at 20 seconds. A second run with 40 busy loops passed all 28.
  The case that failed is a sibling of the grants case, not the grants case itself, but
  it fails in the same `until` for the same reason. The backlog item's own failure output
  was not kept. So the fix is to the shared wait, not to one case.
- **The fake can already be slowed only after it starts:** mode `slow` delays the result
  by `FAKE_SLEEP` seconds, after the record and the `init` line. No mode delays the whole
  run, which the proving case needs.
- **The rule this applies** is `rules/tests.md`, *A deadline in a test stops a hang; it
  is not something the code must beat*: give the run a deadline it cannot reach on any
  machine, and slow every call of the fake in one test, so a deadline tightened later is
  caught.

## Delivers

launch-grants-case-passes-on-rerun

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-launch-wait -b plan/launch-grants-case-passes-on-rerun origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Do not lower, skip or delete a guard or a test.** No existing assertion changes.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal or computer names in
  anything committed. A measurement names the tool, version, operating system,
  architecture and core count, never the computer.
- **Every agent runs on the developer's plan (FW-053):** no API key, no cloud agent API.

## Decisions

1. **Fix the shared wait, not one case.** Every `until` in the file has the same 20-second
   limit. Raising it for the grants case alone would leave the sibling that failed above.
2. **`until` waits up to 5 minutes; each case's Jest limit is 10 minutes.** 5 minutes is
   far beyond any machine's launch. The case limit is twice that, so a case with two waits
   in a row, as the grants case has, still fails at an `until` with its line number, not
   at the Jest limit. The waits end as soon as their condition holds, so a passing run is
   no slower.
3. **A slow fake sleeps 600 seconds, not 20 or 30.** Those cases need the run still going
   while they look at it; `afterAll` kills every recorded pid, so the longer sleep costs
   nothing. At 20 seconds, the case *a second launch while the first still runs* has the
   machine race the fake too.
4. **A new fake setting, `FAKE_DELAY`, holds back the whole run**: the not-JSON line, the
   `init` line and the result. It is the slowed fake the rule asks for. The new case sets
   it to 25 seconds, beyond the old 20-second wait, so putting the old limit back fails
   it. It costs about 25 seconds in this file, which Jest runs beside the others.

## Traps

- `until` takes its limit as a default parameter. Change the default only; do not add a
  value at any call site.
- In the fake (a template string), every backslash is doubled. The lines given below are
  copied exactly as they sit inside the template.
- `FAKE_SLEEP: '20'` appears twice and `FAKE_SLEEP: '30'` five times. Change all seven.
  `grep -c "FAKE_SLEEP: '600'" guards/team-member-cli.test.js` then prints `7`.
- Run `npm --prefix .tropis test` before adding the handover report. Once the plan has a
  `## Handover report`, the installed check *gives every executed plan a review record*
  fails until the specifying session writes the review record. That failure is expected.
- The guards are ES modules and need staging to run alone (Task 0). `npx jest` in the
  checkout refuses.

## The change — `guards/team-member-cli.test.js`

### 1. The case limit (line 31)

Replace

```js
const T = 60000;
```

with

```js
// Limits no machine reaches: a wait or a case that ends at one is hung, not slow
// (rules/tests.md, a deadline in a test stops a hang).
const T = 600000;
```

### 2. The wait (lines 51–58)

Replace

```js
const until = async (test, ms = 20000) => {
```

with

```js
const until = async (test, ms = 300000) => {
```

### 3. The fake's last four lines (inside `const FAKE = \``)

Replace

```js
console.log('not json at all');
emit({ type: 'system', subtype: 'init', session_id: sid });
if (mode === 'slow') setTimeout(() => result({ result: 'late\\nSHIPPED' }), Number(process.env.FAKE_SLEEP || 5) * 1000);
else go();
`;
```

with

```js
// FAKE_DELAY holds back the whole run, so a case can show its waits outlast a slow machine.
setTimeout(() => {
  console.log('not json at all');
  emit({ type: 'system', subtype: 'init', session_id: sid });
  if (mode === 'slow') setTimeout(() => result({ result: 'late\\nSHIPPED' }), Number(process.env.FAKE_SLEEP || 5) * 1000);
  else go();
}, Number(process.env.FAKE_DELAY || 0) * 1000);
`;
```

### 4. The slow fakes

Every `FAKE_SLEEP: '20'` and `FAKE_SLEEP: '30'` becomes `FAKE_SLEEP: '600'` (seven
places; *Traps*).

### 5. The new case

In `describe('launch', …)`, directly after the case
`'† for cursor, writes the grants into a worktree that has none and leaves an existing file alone'`
(after its closing `}, T);`), add:

```js

  it('† waits for a run that answers only after the 20 seconds its waits once allowed', async () => {
    const world = simple();
    const clone = makeClone(world);
    const fakes = withFakes(world, { FAKE_MODE: 'parked', FAKE_DELAY: '25' });
    expect(run(clone, ['start', 'e1', '--way', 'claude']).status).toBe(0);
    expect(launch(clone, ['e1'], fakes.env).status).toBe(0);
    expect(await until(() => hasResult(clone, 'e1'))).toBe(true);
    noteFakePids(fakes);
    expect(resultOf(clone, 'e1').line).toBe('PARKED: needs a decision');
  }, T);
```

## The backlog

In `feature-catalog.yaml`, the item `launch-grants-case-passes-on-rerun`:

- `status: shipped`.
- `modules` stays `[guards/team-member-cli.test.js]`.
- Directly above `- id: launch-grants-case-passes-on-rerun`, after the existing comment
  lines, add:

```yaml
# Shipped by docs/superpowers/plans/2026-12-02-launch-grants-case-passes-on-rerun.md.
# Criterion 1: const T and until's default in guards/team-member-cli.test.js, read in review.
# Criterion 2: "waits for a run that answers only after the 20 seconds its waits once allowed" (guards/team-member-cli.test.js), red with until's old default.
# Criterion 3: the run under load recorded in the plan's handover report.
```

In `docs/backlog-board/bands.yaml`, under `launch-grants-case-passes-on-rerun`,
`seen.status` becomes `shipped`.

## File Structure

| File | Change |
|---|---|
| `guards/team-member-cli.test.js` | the five changes above |
| `feature-catalog.yaml` | the item to `shipped`, the comment mapping criteria to evidence |
| `docs/backlog-board/bands.yaml` | `seen.status` follows the item |
| `docs/superpowers/plans/2026-12-02-launch-grants-case-passes-on-rerun.md` | the handover report |

## Tasks

### Task 0 — Setup in the worktree

Create the worktree with the command in *Repositories*, then `npm --prefix .tropis ci`
there. To run the guard alone, stage it the way the self-check does, from a commit (here
`HEAD` of the plan branch, so commit first):

```bash
S=$(mktemp -d)
git archive HEAD | tar -x -C "$S"
cd "$S" && echo '{"type":"module"}' > package.json \
  && cp templates/framework-jest.config.js jest.config.js \
  && ln -s <the worktree>/.tropis/node_modules node_modules \
  && node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/team-member-cli.test.js
```

Before any change it prints `Tests: 28 passed, 28 total`.

### Task 1 — The new case, red

Add changes 3 and 5 only, commit, and run the guard. It prints
`● launch › † waits for a run that answers only after the 20 seconds its waits once allowed`
with `Expected: true`, `Received: false`, and `Tests: 1 failed, 28 passed, 29 total`.
Record the output in the handover.

### Task 2 — The limits

Add changes 1, 2 and 4, amend or add a commit, and run the guard. It prints
`Tests: 29 passed, 29 total`.

### Task 3 — Under load

From the same staged export of the final commit, start busy loops, run the guard, then
stop them:

```bash
for i in $(seq 1 24); do (timeout 400 sh -c 'while :; do :; done' &); done
node --experimental-vm-modules node_modules/.bin/jest --config jest.config.js guards/team-member-cli.test.js
pkill -f 'while :; do :; done'
```

It prints `Tests: 29 passed, 29 total`. Run it twice and record both, with `nproc` and the
time each took. If either fails, record the full failure and stop: the cause is not the one
this plan names.

### Task 4 — Backlog, checks and handover

Apply *The backlog*, commit, and run `npm --prefix .tropis test` in the worktree. It
prints `Test Suites: … passed` with no failure. Run `git diff --stat origin/main...HEAD`;
every file is in *File Structure*. Add a section `## Handover report` at the end of this plan (task completion,
verification results with each command and what it printed, scope, judgment calls, what
the plan got wrong, outstanding), commit it, and push the branch. Stop.

## Handover report

**Task completion.** Tasks 0 to 4 done as written, with three deviations noted under
*What the plan got wrong*. Stopped after Task 4: no pull request, review record or merge.

**Environment.** Claude Code cloud session, Linux x86_64, 4 cores, Node v22.23.5, Jest
30.5.2 (the installed release's test tool). `npm --prefix .tropis ci` in the worktree
succeeded. Guards were run from a `git archive HEAD` export in the session scratchpad,
staged as *Task 0* says.

**Task 0, baseline on the unchanged file:** `Tests: 28 passed, 28 total`, `Time: 15.484 s`.

**Task 1, red (the new case and the fake change, no wait change):**
`● launch › † waits for a run that answers only after the 20 seconds its waits once allowed`,
`Expected: true`, `Received: false`, at `guards/team-member-cli.test.js:436`,
`Tests: 1 failed, 28 passed, 29 total`.

**Task 2, green (the limits, the wait default and the seven slow fakes):**
`Tests: 29 passed, 29 total`, `Time: 40.6 s`. Counts from the file: `grep -c "FAKE_SLEEP: '600'"`
prints `7`; no call site passes a wait limit; `const T = 600000;` and
`until(test, ms = 300000)`.

**Task 3, under load (the same final export, 24 busy loops on 4 cores, 6 loops per core):**
- Pass 1: `Tests: 29 passed, 29 total`, `Time: 92.801 s`, `real 1m33.777s`.
- Pass 2: `Tests: 29 passed, 29 total`, `Time: 91.143 s`, `real 1m32.213s`.
Both passes: no busy loops left after the run.

**Task 4, backlog and checks:** `feature-catalog.yaml` (status `shipped`, three evidence
comment lines above the item) and `docs/backlog-board/bands.yaml` (`seen.status: shipped`)
edited; both files parse as YAML. `npm --prefix .tropis test` before this handover section
was added: `Test Suites: 13 passed, 13 total`, `Tests: 226 passed, 226 total`, exit 0.

**Scope.** `git diff --stat origin/main...HEAD` lists `guards/team-member-cli.test.js`,
`feature-catalog.yaml` and `docs/backlog-board/bands.yaml`, all in *File Structure*, plus
this plan file (this section).

**Commits on `plan/launch-grants-case-passes-on-rerun`** (each with the two trailers):
1. `test(launch): a run that answers after 25 seconds is waited for` (red, Task 1)
2. `test(launch): the launcher's waits and cases have a deadline no machine reaches` (green, Task 2)
3. `backlog: launch-grants-case-passes-on-rerun is shipped` (Task 4)
Then this handover commit.

**Judgment calls.**
- The commit messages state the Jest and Node versions measured here; the plan asked for no
  version in them.
- The first commit's message first said Jest 29, which was wrong; it was amended to 30.5.2
  before anything was pushed, and the trailers were added by rewording the three commits
  onto `origin/main`. No tree content changed in either step.
- Each commit message is one thing that becomes true, matching the plan's one sentence.

**What the plan got wrong.**
- Task 3's cleanup `pkill -f 'while :; do :; done'` matches the shell running that very
  command, so it can kill its own shell. I used `pkill -f 'while :; do :[;] done'`, which
  matches the loops and not the command text. Both runs left no loops behind.
- The plan does not say the commit trailers the instructions require; I initially left them
  out and fixed it by rewording before pushing.
- The new case adds about 25 seconds to the file: the file took 15.5 s before and 40.6 s
  alone after. The plan's "about 25 seconds" is right.
- The plan does not check the red case under load. Task 1 ran with no load, so the
  pre-fix failure under load (the case that failed in the backlog item) was not reproduced
  here; Task 3 proves the fix under load, not that the old code fails under it.

**Outstanding.**
- Nothing merged, no pull request opened, no review record: parent review, as the plan says.
- The plan expected the installed release's check *gives every executed plan a review
  record* to fail once this section exists. It did not: after this section was added,
  `npm --prefix .tropis test` printed `Test Suites: 13 passed, 13 total` and
  `Tests: 226 passed, 226 total`, exit 0. The review record is still the specifying
  session's to write.

## Review record

Reviewed by the specifying session, a Claude Code cloud session on Linux x86_64, 4 cores,
Node v22, against the branch at `2efe4a4`. The executor ran on Claude Haiku 5.5, the
Small–medium tier's pick, signed in to the developer's plan.

### Checks re-run

- The diff of `guards/team-member-cli.test.js` against `origin/main` matches the plan's five
  changes word for word: `const T = 600000;`, `until`'s default `ms = 300000` with no
  call site passing a limit, the fake's tail wrapped in `FAKE_DELAY`, seven
  `FAKE_SLEEP: '600'`, and the new case after the grants case.
- From a `git archive HEAD` export, staged as *Task 0* says: `Tests: 29 passed, 29 total`.
- Re-broken: the same export with only `until`'s default put back to `20000`:
  `● launch › † waits for a run that answers only after the 20 seconds its waits once
  allowed`, `Tests: 1 failed, 28 passed, 29 total`. So the slowed case catches a
  tightened wait on its own, without the case limit.
- Under load, 24 busy loops on 4 cores: `Tests: 29 passed, 29 total`.
- `npm --prefix .tropis test`: `Test Suites: 13 passed, 13 total`, `Tests: 226 passed, 226 total`.
- Scope: `git diff --stat origin/main...HEAD` lists the three files in *File Structure*
  and this plan. Nothing private in the added lines.
- `bash scripts/check-blueprint.sh` was not run locally. The pull request's pipeline runs
  it (`pipeline.mjs plan` prints `framework=run`, `unit=run`).

### Found

No defect. On the handover's points:

- The `pkill` pattern in *Task 3* matching its own shell is a real slip in the plan. The
  executor's `[;]` pattern is the right fix. The plan is history now; the review keeps
  the note here.
- The installed review-record check did not fail with the handover present. That check
  looks only at plans already executed on `origin/main`, so the trap in the plan was
  wrong. It costs nothing.
- The pre-fix failure under load was not reproduced in execution. The shaping evidence
  covers it: the same file at `92a11fe` failed one case at its 20-second wait under 24
  busy loops. The re-broken run above shows the slowed case fails at that limit on any
  machine.

### Outstanding disposition

Nothing outstanding. The change has no screen, so there is no check for the developer
to run by hand.

### Learnings routed

None new. The change applies `rules/tests.md`, *A deadline in a test stops a hang*, as
written. The `pkill` slip is particular to this plan's load step and does not generalise
into a rule.

### Merged because

The waits now have limits no machine reaches, the slowed case goes red when the old limit
returns, and the file passes under load. The diff is the plan's, and the checks pass.
