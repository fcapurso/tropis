#!/usr/bin/env node
// Shared machinery: no part of this file is project-owned.
/**
 * Runs the main-branch version of each test a plan marks **changes** against the
 * branch's committed code (FW-117). A plan that says a test's expectation stopped holding
 * is making a claim; the old test failing on the new code is what observes it.
 *
 * usage: replay-tests.mjs <plan>
 *
 * For each **changes** path in the plan's File Structure, in plan order, it adds a
 * detached worktree of HEAD under the temporary folder, writes the path's origin/main
 * content there, commits it as a throwaway commit (so a stage that reads committed
 * content sees it), and runs `pipeline.mjs run unit --file <path>` from this script's own
 * directory in that worktree, the runner's output passed straight through. It then
 * removes the worktree. The plan's checkout is never written: uncommitted changes there
 * are not replayed, and a warning says so. The script moves each test, never reads it.
 * A test another stage's list matches, as pipeline.mjs's stageOfTest reads the lists,
 * is not run: the unit stage would not load it and would exit 0 without running it.
 * pipeline/unit.sh is required only when at least one test is replayed.
 *
 * Each result is one fixed line, which a review record quotes and review-records.js
 * reads: `replay \`<path>\`: fails — …`, `replay \`<path>\`: passes — …` or
 * `replay \`<path>\`: not replayable here — …`.
 *
 * Exits 0 when every old test fails, is not replayable here, or nothing is marked, 1
 * when any passes, 2 on a command line it does not understand or anything that stops it
 * replaying at all.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stageOfTest } from './pipeline.mjs';
import { markedTests, testPatternsFrom } from './plan-binding.js';

const USAGE = 'usage: replay-tests.mjs <plan>\n';
const here = dirname(fileURLToPath(import.meta.url));
// Hooks of the plan's checkout are shared by every worktree; none of them is for this.
const NO_HOOKS = ['-c', 'core.hooksPath=/dev/null'];

const fails = (path, status) => `replay \`${path}\`: fails — its main-branch version fails on this branch's code (exit ${status})`;
const passes = (path) => `replay \`${path}\`: passes — its main-branch version passes on this branch's code; correct the plan or the test`;
const notReplayable = (path, stage) => `replay \`${path}\`: not replayable here — the ${stage} stage runs it, not the unit stage; run its main-branch version there on this branch's code and name the run in the review record`;

function git(cwd, args, { encoding = 'utf8' } = {}) {
  const r = spawnSync('git', [...NO_HOOKS, ...args], { cwd, encoding, maxBuffer: 256 * 1024 * 1024 });
  return { ok: r.status === 0, out: r.stdout, err: r.stderr };
}

function refuse(message) {
  process.stderr.write(`replay-tests: ${message}\n`);
  return 2;
}

/** The project's own test globs, or none when project.json is absent or unreadable. */
function extraPatterns(root) {
  try {
    return testPatternsFrom(JSON.parse(readFileSync(join(root, '.tropis', 'project.json'), 'utf8')));
  } catch {
    return [];
  }
}

/** The unit stage's environment: no inherited selection, and packages installed afresh. */
function stageEnvironment() {
  const env = { ...process.env };
  delete env.TROPIS_PACKAGES_READY;
  delete env.TROPIS_TEST_FILE;
  delete env.TROPIS_TEST_TITLES;
  return env;
}

/**
 * Runs one old test in a throwaway worktree of HEAD and returns the stage's exit status.
 * Throws when the worktree cannot be prepared, so a setup failure never reads as the old
 * test failing. The worktree and its folder are removed whatever happens.
 */
function replayOne(root, path) {
  process.stdout.write(`replay: running the main-branch version of ${path} through pipeline/unit.sh\n`);
  const dir = mkdtempSync(join(tmpdir(), 'tropis-replay-'));
  const tree = join(dir, 'tree');
  try {
    const added = git(root, ['worktree', 'add', '-q', '--detach', tree, 'HEAD']);
    if (!added.ok) throw new Error(`could not add a worktree of HEAD: ${added.err.trim()}`);
    const old = git(root, ['show', `origin/main:${path}`], { encoding: 'buffer' });
    if (!old.ok) throw new Error(`could not read origin/main:${path}`);
    const target = join(tree, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, old.out);
    git(tree, ['add', '--', path]);
    const committed = git(tree, [
      '-c', 'user.name=tropis-replay', '-c', 'user.email=replay@example.com', '-c', 'commit.gpgsign=false',
      'commit', '-q', '--no-verify', '--allow-empty', '-a', '-m', `replay ${path}`,
    ]);
    if (!committed.ok) throw new Error(`could not commit the old ${path}: ${committed.err.trim()}`);
    const ran = spawnSync(process.execPath, [join(here, 'pipeline.mjs'), 'run', 'unit', '--file', path], {
      cwd: tree, env: stageEnvironment(), stdio: ['ignore', 'inherit', 'inherit'],
    });
    return ran.status ?? 1;
  } finally {
    git(root, ['worktree', 'remove', '--force', tree]);
    rmSync(dir, { recursive: true, force: true });
    git(root, ['worktree', 'prune']);
  }
}

function main(argv) {
  if (argv.length !== 1 || argv[0] === '') {
    process.stderr.write(USAGE);
    return 2;
  }
  const planPath = argv[0];
  const top = git(process.cwd(), ['rev-parse', '--show-toplevel']);
  if (!top.ok) return refuse('not inside a git checkout');
  const root = top.out.trim();
  let plan;
  try {
    plan = readFileSync(resolve(process.cwd(), planPath), 'utf8');
  } catch (error) {
    return refuse(`cannot read ${planPath}: ${error.code ?? error.message}`);
  }
  const paths = [...new Set(markedTests(plan, extraPatterns(root))
    .filter((t) => t.mark === 'changes').map((t) => t.path))];
  if (paths.length === 0) {
    process.stdout.write('replay: the plan marks no test **changes**; nothing to replay\n');
    return 0;
  }
  if (!git(root, ['rev-parse', '--verify', '-q', 'origin/main^{commit}']).ok) {
    return refuse('cannot read origin/main; fetch it first');
  }
  for (const path of paths) {
    if (!git(root, ['cat-file', '-e', `origin/main:${path}`]).ok) {
      return refuse(`\`${path}\` is marked **changes** but is not on the main branch`);
    }
  }
  const stages = new Map(paths.map((path) => [path, stageOfTest(root, path)]));
  if ([...stages.values()].includes('unit') && !git(root, ['cat-file', '-e', 'HEAD:pipeline/unit.sh']).ok) {
    return refuse('HEAD has no pipeline/unit.sh, so there is no unit stage to replay a test through');
  }
  const head = git(root, ['rev-parse', '--short', 'HEAD']).out.trim();
  if (git(root, ['status', '--porcelain', '--untracked-files=no']).out.trim() !== '') {
    process.stderr.write(`replay-tests: the checkout has uncommitted changes; replaying HEAD ${head} without them\n`);
  }
  const lines = [];
  for (const path of paths) {
    const stage = stages.get(path);
    if (stage !== 'unit') {
      const line = notReplayable(path, stage);
      process.stdout.write(`replay: ${path} is a test of the ${stage} stage; nothing is run for it\n${line}\n`);
      lines.push(line);
      continue;
    }
    let status;
    try {
      status = replayOne(root, path);
    } catch (error) {
      return refuse(error.message);
    }
    const line = status === 0 ? passes(path) : fails(path, status);
    process.stdout.write(`${line}\n`);
    lines.push(line);
  }
  process.stdout.write(`\nreplay of ${planPath} at ${head}:\n${lines.map((l) => `${l}\n`).join('')}`);
  return lines.some((l) => l.includes('`: passes — ')) ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
