#!/usr/bin/env node
// Shared machinery: no part of this file is project-owned.
/**
 * Prints the thin kick-off prompt for a plan, or says why the plan cannot be dispatched.
 *
 * Run from the project root: `npm --prefix .tropis run dispatch -- <plan-path> [--model <name>]`.
 * Paste what it prints into a new session. On a plan that is not dispatchable it prints
 * nothing to stdout — there is nothing to paste — and names every problem on stderr.
 *
 * `--check <plan-path>` makes the same checks and prints no prompt: every plan passes it
 * before its claim, whoever builds it (`workflow.md`, *Who does what*).
 *
 * The prompt's Model line names the model given with `--model`, exactly as given, or the
 * default, `opus`. The dispatching session chooses, by the purposes in `workflow.md`, *Who
 * does what*; this script looks nothing up and refuses no name.
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkoutName,
  parseWorktreeSetup,
  WORKTREE_SETUP,
  OLD_WORKTREE_SETUP,
  validateDispatchable,
  planProblems,
  testPatternsFrom,
  parseExecutionProtocol,
  renderThinPrompt,
  DEFAULT_MODEL,
} from './plan-binding.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const USAGE = 'usage: npm --prefix .tropis run dispatch -- <plan-path> [--model <name>]\n'
  + '   or: node .tropis/scripts/dispatch.mjs --check <plan-path>\n';

// A plan path with at most one --model and its name, or --check with a plan path alone.
// Anything else — `--tier`, `--models` and `--subscriptions` among it, which earlier
// releases took — is the usage, never a plan path.
let planArg;
let modelArg;
let checkOnly = false;
{
  const args = process.argv.slice(2);
  let bad = false;
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--check' && !checkOnly) checkOnly = true;
    else if (a === '--model' && modelArg === undefined && (args[i + 1] ?? '').trim() !== '' && !args[i + 1].startsWith('--')) {
      modelArg = args[i + 1];
      i += 1;
    } else if (!a.startsWith('--') && planArg === undefined) planArg = a;
    else bad = true;
  }
  if (planArg === undefined || (checkOnly && modelArg !== undefined)) bad = true;
  if (bad) {
    process.stderr.write(USAGE);
    process.exit(1);
  }
}

let markdown;
try {
  markdown = readFileSync(resolve(root, planArg), 'utf8');
} catch {
  process.stderr.write(`cannot read ${planArg}\n`);
  process.exit(1);
}

// A test edited with the code it checks proves nothing about that change, so the plan says
// what it does to each existing test. Which tests exist is the main branch's file list;
// where git cannot give it, a new test cannot be told from an old one and only the reasons
// of marked rows are checked. A rule source listed without the file generated from it
// forbids the regeneration the plan's own suite will demand. Both are refused here, while
// the plan's author is in the room, rather than left for a red suite.
let settings = null;
try {
  settings = JSON.parse(readFileSync(resolve(root, '.tropis/project.json'), 'utf8'));
} catch { /* absent or unreadable: the defaults alone */ }
const tree = spawnSync('git', ['ls-tree', '-r', '--name-only', 'origin/main'], { cwd: root, encoding: 'utf8' });
const onMain = tree.status === 0 ? new Set(tree.stdout.split('\n').filter(Boolean)) : null;
const shippedDir = resolve(root, '.tropis/rules');
const shipped = existsSync(shippedDir)
  ? readdirSync(shippedDir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3))
  : [];
const problems = planProblems(markdown, { onMain, extra: testPatternsFrom(settings), shipped });
if (problems.length > 0) {
  process.stderr.write(problems.map((e) => `${e}\n`).join(''));
  process.exit(1);
}

if (checkOnly) {
  process.stdout.write(`The plan passes: ${planArg}\n`);
  if (onMain === null) {
    process.stdout.write('Not checked: whether it lists an existing test unmarked, because origin/main cannot be read here. '
      + 'Run git fetch origin and check again.\n');
  }
  process.exit(0);
}

const { repos } = validateDispatchable(markdown);
const protocol = parseExecutionProtocol(markdown);

// Each worktree's setup comes from its own checkout — this one, or the sibling folder the
// row names — the way the isolation helper finds them.
function setupFor(row) {
  const name = checkoutName(row.checkout);
  const dir = name === basename(root) ? root : resolve(root, '..', name);
  for (const file of [WORKTREE_SETUP, OLD_WORKTREE_SETUP]) {
    let text;
    try {
      text = readFileSync(join(dir, file), 'utf8');
    } catch {
      continue;
    }
    return parseWorktreeSetup(text);
  }
  return null;
}
const setups = repos
  .filter((row) => row.isolation)
  .map((row) => ({ checkout: row.checkout, steps: setupFor(row) }));

process.stdout.write(
  renderThinPrompt({
    planPath: planArg,
    protocol,
    repos,
    model: modelArg ?? DEFAULT_MODEL,
    setups,
    here: basename(root),
  }) + '\n',
);
