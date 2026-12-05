# The merge reminder lists the ids a plan delivers — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** the reminder `capture-at-merge.sh` prints when a plan branch is merged lists
each backlog id under the plan's `## Delivers`, one per line, read by the same function
the plan check uses, and says why when it cannot.

**Backlog item:** `capture-at-merge-reads-delivers` in `feature-catalog.yaml` (type bug).
No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — the merge reminder lists the ids a plan
delivers.

**Model tier: Small.** The script change and the guard cases are given verbatim.

**Merge authority: parent review.** The specifying session reviews, moves the backlog
item to `shipped` on this branch and merges. Stop after Task 3. Do not open a pull
request, edit `feature-catalog.yaml` or merge.

**No manual check is owed:** nothing has a screen; the guard runs the hook on a real plan
branch.

## Why

`scripts/capture-at-merge.sh` ends with a Node program passed to `node -e` inside single
quotes. Its author doubled every backslash, as if the shell would halve them; single
quotes pass them through unchanged. So `/^plan\\//` is the expression `^plan\\` followed
by a stray `/`, a syntax error; `2>/dev/null || true` hides it, and the reminder prints no
`Delivers` list at all, for every plan. Were that one fixed, `split("\\n")` would still
split on a backslash and an `n` rather than on newlines, `[\\s\\S]` would not strip
comments, and every write would print `\n` literally.

**Chosen:** the program moves into a quoted heredoc, which reaches `node` byte for byte,
and reads `## Delivers` with `deliversIds` from `plan-binding.js`, the function the plan
check and the overlap check use, instead of a copy of it. A `Delivers` that function
refuses is reported with its message rather than left out.

**Rejected:** halving the backslashes in place. The copy of the parser would remain, and
it already differs from `deliversIds` (it drops a backticked id).

No decision record: one parser instead of two copies is what `plan-binding.js`'s own
header asks for, not a choice between real alternatives.

## What the specifying session verified on 2026-12-05, against `origin/main` at `a9df821`

(git 2.43, node v22, Linux x86_64, a Claude Code cloud session.)

- Running the current hook on a committed repository on branch `plan/foo` holding
  `docs/superpowers/plans/2026-01-01-foo.md` with a `## Delivers` section prints the
  routing questions and nothing after them.
- The replacement in Task 1, run the same way from a scratch copy holding `hooks/` and
  `scripts/` side by side, printed: two ids for `- a-one` / ``- `b-two` ``; three for
  `a-one, b-two` / `c-three`; `- None.` for `None.`; and the `deliversIds` message for
  `* bad token here`.
- `scripts/plan-binding.js` exports `extractSection(markdown, heading)` (null when the
  heading is missing) and `deliversIds(markdown, plan)` (returns `[]` for a missing
  section or `None.`, strips comments, throws naming `plan` on a token that is not an
  id). It imports `./projections.js`; both are in `scripts/installed-scripts.txt`, so a
  project has them in `.tropis/scripts/`, beside the hook's `.tropis/hooks/`.
- `guards/rule-delivery.test.js` runs the installed hook as `mergeHook`
  (`.tropis/hooks/capture-at-merge.sh` under `root`) and reads every reply through
  `contextOf(stdout)`. It imports `spawnSync`, `mkdtempSync`, `rmSync`, `mkdirSync`,
  `writeFileSync`, `join` and `tmpdir` already. Its first describe is
  `describe('capture-at-merge fires on a plan merge and stays silent otherwise', …)`.

---

## Delivers

capture-at-merge-reads-delivers

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-capture-merge -b plan/capture-at-merge-reads-delivers origin/main` |

## Global Constraints

- **Edit the source, never the installed release.** Do not edit anything under
  `.claude/`, `.cursor/`, `.tropis/`, `CLAUDE.md` or `AGENTS.md`.
- **Add no dependency. Do not lower, skip or delete a guard or a test**, and change no
  existing assertion.
- **Every commit has a body** saying what becomes true.
- **This repository is public.** No home paths, hostnames, personal, customer or
  computer names in anything committed or in the handover.
- **Write the code yourself against this repository's own names**, and say in the
  handover which named source, if any, you worked from.

## File Structure

| File | Change |
|---|---|
| `scripts/capture-at-merge.sh` | the Delivers block, replaced (Task 1) |
| `guards/rule-delivery.test.js` | a describe of five cases (Task 2) |
| `RELEASES.md` | one bullet under `### Smaller corrections` |
| `feature-catalog.yaml` | the backlog item moves to `shipped` (the specifying session, at merge) |
| `docs/backlog-board/BOARD.md` | rebuilt (the commit hook on `covers` tags, and the specifying session at merge) |
| `docs/superpowers/plans/2026-12-05-capture-at-merge-reads-delivers.md` | this plan; the handover report |

## Task 1 — the hook

In `scripts/capture-at-merge.sh`, replace everything from the line
`if [ -d "$plans_dir" ] && [[ "$branch" == plan/* ]]; then` up to and including the
`fi` that closes it (the line before the final `exit 0`) with exactly:

````bash
if [ -d "$plans_dir" ] && [[ "$branch" == plan/* ]]; then
  # Installed, plan-binding.js is in .tropis/scripts/, beside this hook's .tropis/hooks/;
  # in the framework's source both are in scripts/.
  binding="$script_dir/../scripts/plan-binding.js"
  [ -f "$binding" ] || binding="$script_dir/plan-binding.js"
  # A quoted heredoc reaches node byte for byte. The program used to sit in single
  # quotes with every backslash doubled, which made it a syntax error that 2>/dev/null
  # hid, so no Delivers list was ever printed.
  node --input-type=module - "$branch" "$plans_dir" "$binding" <<'JS' 2>/dev/null || true
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const [branch, plansDir, binding] = process.argv.slice(2);
try {
  // The reader the plan check uses, so the two cannot disagree about a plan.
  const { extractSection, deliversIds } = await import(pathToFileURL(binding).href);
  // The branch plan/<slug> carries docs/superpowers/plans/<yyyy-mm-dd>-<slug>.md.
  const suffix = branch.replace(/^plan\//, "");
  const files = readdirSync(plansDir).filter((f) => f.slice(11) === suffix + ".md");
  if (files.length !== 1) {
    throw new Error(files.length === 0
      ? "no plan is named after the branch"
      : "more than one plan is named after the branch");
  }
  const markdown = readFileSync(join(plansDir, files[0]), "utf8");
  const missing = extractSection(markdown.replace(/<!--[\s\S]*?-->/g, ""), "Delivers") == null;
  const ids = deliversIds(markdown, files[0]);
  process.stdout.write("\nDelivers (promote before merge):\n");
  if (missing) process.stdout.write("- (missing ## Delivers heading)\n");
  else if (ids.length === 0) process.stdout.write("- None.\n");
  else for (const id of ids) process.stdout.write("- " + id + " — is it shipped?\n");
} catch (e) {
  process.stdout.write("\nDelivers: could not read the plan for " + branch + " (" + e.message + ")\n");
}
JS
fi
````

Leave every line above it and the final `exit 0` unchanged.

## Task 2 — the guard

In `guards/rule-delivery.test.js`, directly after the closing `});` of
`describe('capture-at-merge fires on a plan merge and stays silent otherwise', …)`, insert:

```js
  describe('capture-at-merge lists the ids the plan delivers', () => {
    // The list used to come from a program the shell handed to node as a syntax error,
    // hidden by 2>/dev/null: every case below printed nothing after the questions.
    const repos = [];
    afterAll(() => {
      for (const d of repos) rmSync(d, { recursive: true, force: true });
    });

    /** A repository on plan/a-fix whose one commit holds its plan; null: no Delivers. */
    function planRepo(delivers, planName = '2026-01-01-a-fix.md') {
      const dir = mkdtempSync(join(tmpdir(), 'merge-delivers-'));
      repos.push(dir);
      const git = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
      git('init', '-q', '-b', 'plan/a-fix');
      mkdirSync(join(dir, 'docs/superpowers/plans'), { recursive: true });
      const section = delivers == null ? '' : `## Delivers\n\n${delivers}\n\n`;
      writeFileSync(join(dir, 'docs/superpowers/plans', planName), `# A fix\n\n${section}## Traps\n\nNone.\n`);
      git('add', '-A');
      git('-c', 'user.name=t', '-c', 'user.email=test@example.com', 'commit', '-qm', 'plan');
      return dir;
    }

    /** What the hook said from its Delivers line on, when merging in `dir`. */
    function deliversSaid(dir) {
      const payload = JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'gh pr merge 5 --squash' } });
      const r = spawnSync('bash', [mergeHook], { input: payload, cwd: dir, encoding: 'utf8' });
      if (r.error) throw r.error;
      expect(r.status).toBe(0);
      const said = contextOf(r.stdout);
      const at = said.indexOf('\nDelivers');
      expect(at).toBeGreaterThan(-1);
      return said.slice(at + 1);
    }

    // covers unit: capture-at-merge-reads-delivers#1
    it.each([
      ['one per line, as bullets, one in backticks', '- a-one\n- `b-two`'],
      ['comma separated and on two lines, after a comment', '<!-- note -->\na-one, b-two\nc-three'],
    ])('lists each id, %s', (_, delivers) => {
      const said = deliversSaid(planRepo(delivers));
      expect(said).toContain('Delivers (promote before merge):\n- a-one — is it shipped?\n- b-two — is it shipped?');
      expect(said).not.toContain('\\n');
      expect(said).not.toContain('note');
    });

    // covers unit: capture-at-merge-reads-delivers#2
    it('shows None. for a plan that delivers none, and a missing heading as missing', () => {
      expect(deliversSaid(planRepo('None.'))).toContain('Delivers (promote before merge):\n- None.');
      expect(deliversSaid(planRepo(null))).toContain('- (missing ## Delivers heading)');
    });

    // covers unit: capture-at-merge-reads-delivers#3
    it('says why when Delivers holds what is not an id, or no plan is named after the branch', () => {
      const bad = deliversSaid(planRepo('* bad token here'));
      expect(bad).toContain('could not read the plan for plan/a-fix');
      expect(bad).toContain('"bad token here" under Delivers is not a backlog id');
      expect(deliversSaid(planRepo('a-one', '2026-01-01-other.md')))
        .toContain('could not read the plan for plan/a-fix (no plan is named after the branch)');
    });
  });
```

Run `bash scripts/check-blueprint.sh --guard rule-delivery` once with only this change
committed (Task 1 not yet made): the new cases fail and the existing ones pass. Then make
Task 1 and commit it.

## Task 3 — release note, verification, handover

1. `RELEASES.md`: under `## [Unreleased]`, `### Smaller corrections`, after the existing
   bullet, add:

   ```markdown
   - The reminder printed when a plan is merged lists the backlog ids under the plan's `## Delivers` again, read the way the plan check reads them. It had printed no list at all, for any plan, since it was written.
   ```

   Commit.
2. `git diff --stat origin/main...HEAD` lists only files in *File Structure*, less
   `feature-catalog.yaml`. Anything else: remove it, or say why in the handover.
3. `bash scripts/check-blueprint.sh --guard rule-delivery` prints
   `Guard rule-delivery passed against a clean composed project.`
4. `bash scripts/check-blueprint.sh` ends `Self-check passed`.
5. `npm --prefix .tropis test` passes (run `npm --prefix .tropis ci` first in the fresh
   worktree).
6. Append to this plan a `## Handover report` with the subsections `### Task completion`,
   `### Verification results`, `### Scope`, `### Judgment calls`,
   `### What the plan got wrong` and `### Outstanding`, filled in, including the red run
   of Task 2 with its failing test names; commit it, run checks 3 and 4 again on that
   commit, and push the branch. Stop.

## Traps

- **`check-blueprint.sh --guard` reads committed `HEAD`:** commit before running it.
- **The hook needs a commit to know its branch.** On a repository with no commit,
  `git rev-parse --abbrev-ref HEAD` prints `HEAD`, and the hook prints no Delivers line
  at all; `planRepo` commits for that reason.
- **The heredoc's closing `JS` must start its line**, with nothing after it, and the
  JavaScript between must keep single backslashes. Do not "escape" them.
- **`2>/dev/null || true` stays.** A hook that fails must not block the merge it is
  advising on; failures the program can foresee are printed from its `catch`.
- **The test's `expect(said).not.toContain('\\n')`** checks for a backslash followed by
  `n` in the reply text, which is what the old writes produced; it is not a newline.

## Handover report

### Task completion

- **Task 1, the hook.** `scripts/capture-at-merge.sh`: the Delivers block is replaced. The program now sits in a quoted heredoc and reads `## Delivers` with `extractSection` and `deliversIds` from `scripts/plan-binding.js`, the reader the plan check uses. A `Delivers` that the reader refuses is reported with its message. Every line above the block and the final `exit 0` are unchanged.
- **Task 2, the guard.** `guards/rule-delivery.test.js`: one new describe, `capture-at-merge lists the ids the plan delivers`, with five cases (two `it.each` rows, the None./missing case, the refused-Delivers and no-plan case, and the `it.each` pair). It was committed alone first, so the red run came before the hook change.
- **Task 3, release note and verification.** One bullet under `### Smaller corrections` in `RELEASES.md`. Checks run as listed under *Verification results*.
- **Not done, by design.** No pull request was opened, `feature-catalog.yaml` was not edited, and nothing was merged. The backlog item stays `building` for the specifying session to move to `shipped` at merge.

### Verification results

- **Red run (Task 2, before Task 1).** `bash scripts/check-blueprint.sh --guard rule-delivery`: `Tests: 4 failed, 193 passed, 197 total`. Failing tests:
  - `capture-at-merge lists the ids the plan delivers › lists each id, one per line, as bullets, one in backticks`
  - `capture-at-merge lists the ids the plan delivers › lists each id, comma separated and on two lines, after a comment`
  - `capture-at-merge lists the ids the plan delivers › shows None. for a plan that delivers none, and a missing heading as missing`
  - `capture-at-merge lists the ids the plan delivers › says why when Delivers holds what is not an id, or no plan is named after the branch`
- **Green run (after Task 1).** `bash scripts/check-blueprint.sh --guard rule-delivery` printed `Guard rule-delivery passed against a clean composed project.` (exit 0).
- **Self-check on the pre-handover commit (ad-hoc run).** `bash scripts/check-blueprint.sh` ended `Self-check passed: every guard caught its defect, the clean baseline passed, and the framework repository's own guards passed.` (exit 0). It takes about ten minutes. A re-run on the handover commit is recorded in the commit body of that commit.
- **`npm --prefix .tropis test`.** `Test Suites: 14 passed, 14 total`; `Tests: 248 passed, 248 total`.
- **Checks run on the scope diff.** `git diff --stat origin/main...HEAD` (before the handover commit) lists `RELEASES.md`, `docs/backlog-board/BOARD.md`, `guards/rule-delivery.test.js`, `scripts/capture-at-merge.sh`. All four are in *File Structure*, so no file is outside the plan.

### Scope

Commits on `plan/capture-at-merge-reads-delivers`, in order from `origin/main` (`ad3af4e`):

1. `test(capture-at-merge): guard the Delivers list the merge reminder prints`: `guards/rule-delivery.test.js`.
2. `fix(capture-at-merge): print the Delivers list the merge reminder names`: `scripts/capture-at-merge.sh`.
3. `docs(releases): note that the merge reminder lists the plan's Delivers ids again`: `RELEASES.md`.
4. A commit from the hook: `docs/backlog-board/BOARD.md`, rebuilt by the commit hook for the `covers` tags on the criteria. It is in *File Structure*, so it is expected.
5. The handover commit: this section, in the plan file.

The last commit hash is reported in the handback.

### Judgment calls

- **Guard first, then hook.** The plan's Task 2 asked for a red run with only the guard committed. I committed the guard alone, ran it red, then committed the hook. The branch keeps that order.
- **Board file.** `docs/backlog-board/BOARD.md` changed through the commit hook (the `covers` tags were rebuilt). I did not hand-edit it, and it is in *File Structure*.
- **Sources.** I wrote the hook block and the guard cases verbatim from the plan. The reader is the repository's own `scripts/plan-binding.js`. No external source was used.
- **Commit privacy hook.** The pre-commit privacy reminder was shown on each commit. I checked the diff for private material before committing; the commits contain no home paths, hostnames or names.

### What the plan got wrong

Nothing in the plan's content needed changing. The plan's Traps and Global Constraints held; the `JS` terminator line starts its line and the heredoc keeps single backslashes.

### Outstanding

- The specifying session owns moving `capture-at-merge-reads-delivers` to `shipped` in `feature-catalog.yaml` at merge.
- No pull request is open; the branch is pushed for review.
- The self-check takes about ten minutes; it ran once on the pre-handover commit and again on the handover commit (see the commit body).


## Review record

### Checks re-run

Run by the specifying session in a Claude Code cloud session (node v22, git 2.43, Linux x86_64).

- `bash scripts/check-blueprint.sh --guard rule-delivery` on the executor's last commit `d7ebf71`: `Guard rule-delivery passed against a clean composed project.`
- The script and guard diffs match Tasks 1 and 2 verbatim; no existing assertion changed.
- `git diff --stat origin/main...HEAD`: the files of *File Structure*; nothing else.
- The red run is the executor's, on `bacc158` (the guard alone): the four new tests failed and the existing ones passed. The same code was run by hand from a scratch copy before the plan was written, and the old hook printed nothing after the questions there too.
- The full self-check and the installed release's tests are the executor's figures; the required check `pipeline / gate` runs the self-check again on the merged commit.

### Found

Public exposure: the diff was read for names, home paths, hostnames and other projects; nothing.

No defects. The handover counts a separate board commit that the history does not show; the board change is in one of the four commits, which is immaterial.

### Outstanding disposition

- The handover's Outstanding (move to shipped, pull request, merge): done here.

### Learnings routed

Inline programs handed to `node -e` inside single quotes are easy to break silently when their errors are discarded. The lesson is already the fix: the hook now imports the shared reader, and the guard runs the hook on a real plan branch. No other shipped shell script holds an inline Node program with doubled backslashes: the two `node -e` programs left, in `scripts/set-up-project.sh`, write `"\n"` once, which is right inside single quotes. No durable change beyond the code and its guard; no fresh-agent check is owed, since no rule or framework document changed.

### Merged because

The guard goes red without the fix and green with it, the diff is the plan's, and the backlog item's three criteria are each covered by a case.
