# A stage's failure can be read without the job's log — Implementation Plan

> **For agentic workers:** execute task by task, in order. Read the whole plan first,
> including *Traps*. Nothing in it stops for the developer.

**Goal:** in GitHub Actions, every failing `pipeline.mjs` command ends with one error
annotation carrying what it said on stderr, a failing stage script and a held deploy
each say so in a line of their own, and the operator guide and the tests rule tell a
project to annotate its own stage findings and test failures.

**Backlog item:** `stage-failures-are-annotated` in `feature-catalog.yaml` (type
improvement). No spec: the backlog item and this plan.

**One plan:** what becomes true is one sentence — a session that may not read a job's
log can still read why a stage failed.

**Model tier: Small.** Every code, test and prose change is given verbatim; the executor
places it and runs the checks.

**Merge authority: self-merge on the criteria below**, by the specifying session after
its review. The executor stops after Task 4: no pull request, no edit of
`feature-catalog.yaml` or `docs/backlog-board/bands.yaml`, no merge.

**Merges after:** end-to-end-evidence-on-every-run, branch-environment-net-cannot-fail-silently, release-tags-cannot-move

**No manual check is owed:** nothing has a screen. The guard drives the script with
`GITHUB_ACTIONS` set and unset.

## Why

A Claude Code cloud session's network refuses the routes that serve an Actions job's
log, while a run's check runs and their annotations stay readable through `gh api`.
So a stage that fails says only "failed" to such a session, and the session cannot
diagnose it. An adopting project raised it in its upstream flush of 2026-12-09: it
diagnosed a lint failure only once its stage emitted an annotation.

Today `pipeline.mjs` writes its own failures as plain stderr lines (the log only), says
nothing at all when a stage script exits non-zero (the status alone fails the step), and
says nothing on stderr when the gate holds a deploy with `--summary` set (the reason goes
into the step summary only).

## Decided by the specifying session

- **One annotation per failing command, at exit, carrying everything the script itself
  wrote to stderr.** The script's direct block wraps `process.stderr.write` only when
  `GITHUB_ACTIONS` is `true`, keeps what passes through it, and on a non-zero exit code
  writes `::error title=pipeline <command> [<first argument>] failed::<what it said>`.
  A stage script's own output reaches the inherited stream directly and is not kept: it
  belongs to the stage, which annotates its own findings (the operator guide's new
  paragraph). Converting each of the script's ~80 `process.stderr.write` call sites
  instead would touch every command and could still miss one; the wrapper cannot.
- **The annotation goes to stderr, not stdout.** The runner reads workflow commands
  from both streams (`actions/runner`, `src/Runner.Worker/Handlers/ScriptHandler.cs`
  wires `OutputDataReceived` and `ErrorDataReceived` to the same command-reading
  manager), and the workflow captures stdout of `plan`, `gate`, `passed`, `environment`,
  `cancelled-create` and `keep` into variables or `$GITHUB_OUTPUT`, where an extra line
  would corrupt the output.
- **Outside GitHub Actions nothing changes except two new stderr lines**:
  `<stage>: pipeline/<stage>.sh exited <status>` (and `framework: npm --prefix .tropis
  test exited <status>`) when a stage fails, and `gate: deploy held — <stages> did not
  pass` when the gate holds. They are the message the annotation carries; without them a
  failed stage would annotate only an exit status.
- **The framework's own Jest config is left alone.** Adding Jest's `github-actions`
  reporter to `templates/framework-jest.config.js` would annotate this repository's
  self-check runs with the failures it plants on purpose. Routed as a learning at review
  if wanted, not built here.
- **FW-111** records the choice. If another plan has taken FW-111 by the time this one
  rebases, take the next free number and change every reference (the release note).

---

## Delivers

stage-failures-are-annotated

## Repositories

| Checkout | Role | Isolation |
|---|---|---|
| `tropis` | execute here | `git worktree add ../tropis-stage-failures -b plan/stage-failures-are-annotated origin/main` |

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

1. The stage contract says a stage script also emits its findings as workflow
   annotations (an error command with a title, newlines encoded as %0A), and the tests
   rule says a test runner in CI uses a reporter that annotates failures.
2. pipeline.mjs emits an annotation for each failure of its own.

| Criterion | Checked by |
|---|---|
| 1 | `templates/README.md` (*The pipeline*) and `rules/tests.md`; the fresh-agent check the specifying session runs at review |
| 2 | the new describe `a failure in GitHub Actions` in `guards/pipeline.test.js` |

## File Structure

| File | Change |
|---|---|
| `scripts/pipeline.mjs` | `errorAnnotation` and `failureAnnotation` (exported); `stageScript`; the framework stage's failure line; the gate's held line; the direct block keeps stderr and annotates a failing exit |
| `guards/pipeline.test.js` | **adapts** `runPipeline`: `GITHUB_ACTIONS` defaults to empty, as it is locally, so no expectation moves in CI. New describe `a failure in GitHub Actions`; two names added to the import |
| `templates/README.md` | the operator guide's pipeline section: the annotation contract for stage scripts |
| `rules/tests.md` | a lesson: a test runner in a CI stage annotates its failures |
| `framework/DECISIONS.md` | FW-111 |
| `RELEASES.md` | the release note under `## [Unreleased]` |
| `docs/backlog-board/BOARD.md` | regenerated by the commit hook when the new `covers` lines land |
| `docs/superpowers/plans/2026-12-12-stage-failures-are-annotated.md` | this plan; the handover report; the review record (the specifying session) |
| `feature-catalog.yaml`, `docs/backlog-board/bands.yaml` | the move to `shipped` (the specifying session, at merge) |

## Task 1 — the script

All in `scripts/pipeline.mjs`.

1. Directly before the line `function installPackages(root, env) {`, insert:

   ```js
   /**
    * A GitHub Actions error annotation for `message` under `title`, as one line. The
    * runner reads `%25`, `%0D` and `%0A` back as `%`, CR and LF in both parts, and
    * `%3A` and `%2C` as `:` and `,` in the title, so a message of several lines stays
    * one annotation.
    * @param {string} title
    * @param {string} message
    * @returns {string}
    */
   export function errorAnnotation(title, message) {
     const data = (text) => text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
     const property = (text) => data(text).replace(/:/g, '%3A').replace(/,/g, '%2C');
     return `::error title=${property(title)}::${data(message)}\n`;
   }

   /**
    * The annotation a failing command ends with in GitHub Actions: titled with the
    * command, and its first argument when that is not an option, and carrying what the
    * script said on stderr, or its exit status when it said nothing.
    * @param {string | undefined} command
    * @param {string[]} args
    * @param {number} status
    * @param {string} said
    * @returns {string}
    */
   export function failureAnnotation(command, args, status, said) {
     const words = ['pipeline', command, args[0] !== undefined && !args[0].startsWith('-') ? args[0] : undefined]
       .filter((word) => word !== undefined && word !== '');
     const text = said.trim();
     const message = text === '' ? `exited ${status} without a message; the job's log has the rest` : text;
     return errorAnnotation(`${words.join(' ')} failed`, message);
   }

   ```

2. Directly after the closing `}` of `function runScript(root, script, env) { … }`,
   insert:

   ```js

   /** A stage's script, after the packages; a failure of the script itself is named. */
   function stageScript(root, stage, script, env) {
     const installed = installPackages(root, env);
     if (installed !== 0) return installed;
     const status = runScript(root, script, env);
     if (status !== 0) process.stderr.write(`${stage}: pipeline/${stage}.sh exited ${status}\n`);
     return status;
   }
   ```

3. In `runCommand`, replace

   ```js
   if (stage === 'framework') {
     const tests = spawnSync('npm', ['--prefix', '.tropis', 'test'], { cwd: root, env, stdio: 'inherit' });
     if ((tests.status ?? 1) !== 0) return tests.status ?? 1;
     if (!existsSync(script)) return 0;
     return runScript(root, script, env);
   }
   if (!existsSync(script)) {
     process.stdout.write(`${stage}: empty — no pipeline/${stage}.sh\n`);
     return 0;
   }
   return runScript(root, script, env);
   ```

   with

   ```js
   if (stage === 'framework') {
     const tests = spawnSync('npm', ['--prefix', '.tropis', 'test'], { cwd: root, env, stdio: 'inherit' });
     const status = tests.status ?? 1;
     if (status !== 0) {
       process.stderr.write(`framework: npm --prefix .tropis test exited ${status}\n`);
       return status;
     }
     if (!existsSync(script)) return 0;
     return stageScript(root, stage, script, env);
   }
   if (!existsSync(script)) {
     process.stdout.write(`${stage}: empty — no pipeline/${stage}.sh\n`);
     return 0;
   }
   return stageScript(root, stage, script, env);
   ```

   (Indentation as in the file: two spaces inside the function.)

4. In `gateCommand`, replace

   ```js
     process.stdout.write(`deploy=${decision}\n`);
     return decision === 'held' ? 1 : 0;
   ```

   with

   ```js
     process.stdout.write(`deploy=${decision}\n`);
     if (decision !== 'held') return 0;
     const failed = stagesThatDidNotPass(plan, stageResults(plan, results, event));
     process.stderr.write(`gate: deploy held — ${failed.join(', ')} did not pass\n`);
     return 1;
   ```

5. In the direct block, replace

   ```js
   if (ranDirectly) {
     const [command, ...args] = process.argv.slice(2);
     if (command === 'stages') {
   ```

   with

   ```js
   if (ranDirectly) {
     const [command, ...args] = process.argv.slice(2);
     // In GitHub Actions, what this script writes to stderr itself is kept, and a failing
     // command ends with one annotation carrying it: a session that may not read a job's
     // log still reads the run's annotations. A stage script's own output goes straight
     // to the inherited stream and is not kept. Annotations go to stderr because the
     // workflow captures stdout into variables and $GITHUB_OUTPUT.
     const annotate = process.env.GITHUB_ACTIONS === 'true';
     const said = [];
     if (annotate) {
       const write = process.stderr.write.bind(process.stderr);
       process.stderr.write = (chunk, ...rest) => {
         said.push(String(chunk));
         return write(chunk, ...rest);
       };
     }
     if (command === 'stages') {
   ```

   and at the very end of the file, replace the last lines

   ```js
     } else {
       process.stderr.write('pipeline: unknown command\n');
       process.exitCode = 2;
     }
   }
   ```

   with

   ```js
     } else {
       process.stderr.write('pipeline: unknown command\n');
       process.exitCode = 2;
     }
     const status = Number(process.exitCode ?? 0);
     if (annotate && status !== 0) process.stderr.write(failureAnnotation(command, args, status, said.join('')));
   }
   ```

6. In the file's header comment, after the sentence ending `runs only when this file is
   the program.`, add on the next line ` * In GitHub Actions a failing command also ends
   with an error annotation carrying what it said.` (keeping the ` * ` prefix and the
   closing ` */` after it).

Commit: `feat(pipeline): a failing command annotates the run with what it said`.

## Task 2 — the tests

In `guards/pipeline.test.js`:

1. In the import from `'../scripts/pipeline.mjs'`, add `errorAnnotation,` after
   `environmentName,` and `failureAnnotation,` after `firstGreenRun,`.

2. Replace

   ```js
   function runPipeline(root, args, { env, input } = {}) {
     return spawnSync(process.execPath, [pipeline, ...args], {
       cwd: root,
       encoding: 'utf8',
       env: env ? { ...process.env, ...env } : process.env,
       input,
     });
   }
   ```

   with

   ```js
   /** `GITHUB_ACTIONS` is empty unless a test sets it, so a run in CI says what it says locally. */
   function runPipeline(root, args, { env, input } = {}) {
     return spawnSync(process.execPath, [pipeline, ...args], {
       cwd: root,
       encoding: 'utf8',
       env: { ...process.env, GITHUB_ACTIONS: '', ...env },
       input,
     });
   }
   ```

3. Directly before the line `describe('run, gate and commands', () => {`, insert:

   ```js
   describe('a failure in GitHub Actions', () => {
     const inActions = { GITHUB_ACTIONS: 'true' };
     const annotations = (text) => text.split('\n').filter((line) => line.startsWith('::'));

     it('escapes a title and a message into one line', () => {
       expect(errorAnnotation('a: b, c', '50%\nnext\r')).toBe('::error title=a%3A b%2C c::50%25%0Anext%0D\n');
     });

     it('titles a failure with the command and its first argument, and says when nothing was said', () => {
       expect(failureAnnotation('run', ['unit'], 3, ''))
         .toBe("::error title=pipeline run unit failed::exited 3 without a message; the job's log has the rest\n");
       expect(failureAnnotation('gate', ['--plan', '-'], 1, 'gate: held\n'))
         .toBe('::error title=pipeline gate failed::gate: held\n');
     });

     // covers unit: stage-failures-are-annotated#2
     it('annotates a failed stage with the script and its status, not with the script\'s own output', () => {
       const root = repository();
       write(root, 'pipeline/unit.sh', 'echo boom >&2\nexit 3\n');
       const result = runPipeline(root, ['run', 'unit'], { env: inActions });
       expect(result.status).toBe(3);
       expect(result.stderr).toContain('unit: pipeline/unit.sh exited 3\n');
       expect(annotations(result.stderr)).toEqual(['::error title=pipeline run unit failed::unit: pipeline/unit.sh exited 3']);
       expect(annotations(result.stdout)).toEqual([]);
     });

     // covers unit: stage-failures-are-annotated#2
     it('annotates a failed framework check', () => {
       const root = repository();
       write(root, '.tropis/package.json', '{"scripts":{"test":"false"}}\n');
       const result = runPipeline(root, ['run', 'framework'], { env: inActions });
       expect(result.status).toBe(1);
       expect(annotations(result.stderr)).toEqual(['::error title=pipeline run framework failed::framework: npm --prefix .tropis test exited 1']);
     });

     // covers unit: stage-failures-are-annotated#2
     it('annotates a held deploy as one line, naming the stage that did not pass', () => {
       const root = repository();
       const summary = join(root, 'summary.md');
       const results = resultsOf({ unit: 'failure', integration: 'skipped', 'end-to-end': 'skipped' });
       const result = runPipeline(root, [
         'gate', '--plan', '-', '--event', 'push', '--summary', summary,
         ...STAGES.slice(0, -1).map((stage) => `${stage}=${results[stage]}`),
       ], { env: inActions, input: `${STAGES.map((stage) => `${stage}=${planOf()[stage]}`).join('\n')}\n` });
       expect(result.status).toBe(1);
       expect(result.stdout).toBe('deploy=held\n');
       expect(annotations(result.stderr)).toEqual(['::error title=pipeline gate failed::gate: deploy held — unit, integration, end-to-end did not pass']);
     });

     // covers unit: stage-failures-are-annotated#2
     it('carries every line the command said, encoded, in one annotation', () => {
       const root = repository();
       const results = resultsOf({ unit: 'failure' });
       const result = runPipeline(root, [
         'gate', '--plan', '-', '--event', 'push',
         ...STAGES.slice(0, -1).map((stage) => `${stage}=${results[stage]}`),
       ], { env: inActions, input: `${STAGES.map((stage) => `${stage}=${planOf()[stage]}`).join('\n')}\n` });
       expect(result.status).toBe(1);
       const [annotation, ...more] = annotations(result.stderr);
       expect(more).toEqual([]);
       expect(annotation).toContain('| unit | run — failed |%0A');
       expect(annotation).toContain('gate: deploy held — unit did not pass');
     });

     it('annotates a refused command too', () => {
       const root = repository();
       const result = runPipeline(root, ['plan', '--event'], { env: inActions });
       expect(result.status).toBe(2);
       expect(annotations(result.stderr)).toEqual(['::error title=pipeline plan failed::plan: --event needs push or pull_request']);
     });

     it('adds nothing when the command passes, or outside GitHub Actions', () => {
       const root = repository();
       write(root, 'pipeline/unit.sh', 'exit 0\n');
       const passed = runPipeline(root, ['run', 'unit'], { env: inActions });
       expect(passed.status).toBe(0);
       expect(passed.stderr).toBe('');
       write(root, 'pipeline/unit.sh', 'exit 3\n');
       const local = runPipeline(root, ['run', 'unit']);
       expect(local.status).toBe(3);
       expect(local.stderr).toBe('unit: pipeline/unit.sh exited 3\n');
     });
   });

   ```

Commit (the commit hook may stage a regenerated `docs/backlog-board/BOARD.md`; let it):
`test(pipeline): a failing command's annotation`.

## Task 3 — the prose

1. `templates/README.md`: directly after the paragraph ending
   `A run that writes no such folder uploads nothing, and fails nothing for it.`, insert a
   blank line and:

   ```markdown
   A failure can be read without the job's log, which some readers may not open: an
   agent session in the cloud, for one, may read a run's checks and annotations but not
   its logs. On GitHub, whatever `pipeline.mjs` says when it fails — which stage script
   exited and with what status, which stages held the deploy — also becomes an error
   annotation on the run. Your stage script's own output stays in the log, so have it
   report its findings as annotations too: one line per finding,
   `::error title=<what failed>::<the finding>`, on standard output or standard error,
   with each newline in the finding written as `%0A`, each `%` as `%25` and each carriage
   return as `%0D`. A test runner does this through its reporter for GitHub Actions:
   name Jest's `github-actions` reporter in its `reporters`, beside the default one.
   ```

2. `rules/tests.md`: directly after the bullet that ends
   `be swept by the next run of the same environment and when the pull request` /
   `closes.`, and before the heading `## Which level a test belongs at`, insert:

   ```markdown
   - **A test runner in a CI stage reports each failure as an annotation, not only in the
     log.** A session that may not read a job's log, as a Claude Code cloud session may
     not, still reads the run's check annotations, so a failure that is only in the log
     cannot be diagnosed from there. Run the suite with the runner's reporter for GitHub
     Actions beside the one that prints: Jest's built-in `github-actions` reporter is
     named in `reporters`, and some runners turn theirs on when `GITHUB_ACTIONS` is set.
     A check with no such reporter, a linter say, is followed by a line the stage script
     writes itself, `::error title=<check>::<finding>`, its newlines written as `%0A`. One
     project diagnosed a lint failure only once its stage emitted an annotation.
   ```

3. `framework/DECISIONS.md`: append at the end of the file:

   ```markdown

   ## FW-111: A failing pipeline command annotates the run with what it said, and stages annotate their own findings

   **Context:** A Claude Code cloud session may not read an Actions job's log, while a
   run's check runs and their annotations stay readable. `pipeline.mjs` wrote its own
   failures only to the log, said nothing when a stage script exited non-zero, and
   said why the gate held a deploy only in the step summary. An adopting project
   diagnosed a lint failure only once its stage emitted an annotation.

   **Decision:** In GitHub Actions, `pipeline.mjs` keeps what it writes to stderr itself
   and, when the command exits non-zero, writes one `::error` annotation titled with the
   command, carrying that text with its newlines encoded. The annotation goes to stderr,
   which the runner reads for workflow commands as it does stdout, because the workflow
   captures stdout into variables and `$GITHUB_OUTPUT`. A failed stage script and a held
   deploy each get a stderr line of their own, so the annotation names them. A stage's
   own output is not kept: the operator guide asks stage scripts to annotate their
   findings, and the tests rule asks for a test reporter that annotates failures.

   **Alternatives considered:** an annotation at each of the script's stderr call
   sites, which touches every command and can miss one; writing annotations to stdout,
   which would corrupt captured outputs; keeping a stage script's own output in the
   annotation, which duplicates the log into a field GitHub truncates and leaves the
   stage's findings unstructured.

   **Consequences:** Outside GitHub Actions only the two new stderr lines change. A
   project whose stage scripts do not annotate still gets which script failed and its
   status. Built by the backlog item `stage-failures-are-annotated`.
   ```

4. `RELEASES.md`: under `## [Unreleased]`, `### What you can now do`, add at the end of
   that list:

   ```markdown
   - **A stage's failure can be read without the job's log.** On GitHub, a failing pipeline command now adds an error annotation to the run saying what failed: which stage script exited and with what status, or which stages held the deploy. A reader who may not open job logs, such as an agent session in the cloud, can then see why. Have your stage scripts report their own findings as annotations too, as `.tropis/README.md` describes, and run your tests with a reporter that annotates failures (FW-111).
   ```

Commit: `docs(pipeline): stage scripts and test runners annotate their failures`.

## Task 4 — verification, then the handover report

Commit everything first: the self-check reads committed `HEAD`.

```bash
bash scripts/check-blueprint.sh --guard pipeline
bash scripts/check-blueprint.sh --guard private-material
bash scripts/check-blueprint.sh
git diff --stat origin/main...HEAD
```

- **Re-break once:** in a throwaway commit, change `if (annotate && status !== 0)` to
  `if (false)`, run `bash scripts/check-blueprint.sh --guard pipeline`, confirm the
  annotation tests fail and the others pass, then drop the commit
  (`git reset --hard HEAD~1`).
- **Run once with GitHub Actions' variable set**, to prove the `runPipeline` default:
  `GITHUB_ACTIONS=true bash scripts/check-blueprint.sh --guard pipeline` passes.

All must pass, and the diff must list only the files in File Structure, minus the two the
specifying session edits at merge. Then append `## Handover report` to this plan file,
with the six sections `.claude/rules/planning.md` names (Task completion, Verification
results — each command, its result lines, and git, Node and the operating system and
architecture that ran it; Scope; Judgment calls, the source worked from included; What
the plan got wrong; Outstanding), and commit it as
`docs(plan): handover for stage-failures-are-annotated`. Push the branch. Stop.

## Traps

- **The self-check runs in GitHub Actions, where `GITHUB_ACTIONS` is `true` and every
  spawned `pipeline.mjs` inherits it.** Without the `runPipeline` default, each existing
  test that expects an exact stderr from a failing command would gain an annotation line
  in CI and pass locally. Do not set `GITHUB_ACTIONS` anywhere else in existing tests.
  `runClean` in describe `installed packages` copies `process.env` itself; its tests
  all pass, so it needs no change, but do not rely on its stderr being free of
  annotations if you add a case.
- **Do not write the annotation to stdout.** `plan`, `gate`, `keep` and others are read
  from stdout by the workflow.
- **The wrapper must keep returning the real `write`'s result**, and must pass every
  argument through: Node passes an encoding or a callback on some calls.
- `stageScript` calls `installPackages` before `runScript`, which calls it again; the
  second call returns 0 at once (`packagesInstalled`, or no `install.sh`) and prints
  nothing further. Do not remove the call inside `runScript`: the branch and staging
  scripts rely on it.
- A failed `pipeline/install.sh` already prints `install: pipeline/install.sh failed`;
  `stageScript` returns before the stage line, so that failure is not misnamed as the
  stage's.
