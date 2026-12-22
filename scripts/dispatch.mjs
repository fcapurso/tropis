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
 * It checks a model, it does not choose one: the dispatching session chooses by the
 * workflow's sentence (`workflow.md`, *Who does what*), and `--model` refuses a model the
 * developer's subscriptions do not include (FW-053). `--models` lists those they include,
 * most capable first, from `.claude/framework/included-models.md`.
 */
import { readFileSync, existsSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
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
} from './plan-binding.js';
import { readSubscriptions } from './subscriptions.js';
import {
  INCLUDED_MODELS, checkModel, modelChoice, modelLine,
} from './included-models.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// The git directory every worktree of this project shares: where the local, never
// committed subscriptions record lives. Null when git cannot say.
function commonGitDir() {
  const g = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8' });
  return g.status === 0 ? resolve(root, g.stdout.trim()) : null;
}

// Writer mode: the record sits under .git, which Claude Code treats as sensitive for
// every file tool and shell redirect, so a script writes it.
if (process.argv[2] === '--subscriptions') {
  const given = process.argv.slice(3).map((a) => a.trim());
  if (given.length === 0 || !given.every((a) => /^[^:]+:\s*\S/.test(a) && !a.startsWith(':'))) {
    process.stderr.write('usage: node .tropis/scripts/dispatch.mjs --subscriptions "<tool>: <subscription>" ...\n');
    process.exit(1);
  }
  const dir = commonGitDir();
  if (dir === null) {
    process.stderr.write('Cannot record subscriptions: this is not a git checkout.\n');
    process.exit(1);
  }
  mkdirSync(join(dir, 'tropis'), { recursive: true });
  writeFileSync(
    join(dir, 'tropis/subscriptions.txt'),
    `# Written by dispatch.mjs --subscriptions. Never committed.\n${given.join('\n')}\n`,
  );
  process.stdout.write(`Subscriptions recorded for ${given.length} tools, on this machine only.\n`);
  process.exit(0);
}

const USAGE = 'usage: npm --prefix .tropis run dispatch -- <plan-path> [--model <name>]\n'
  + '   or: node .tropis/scripts/dispatch.mjs --check <plan-path>\n'
  + '   or: node .tropis/scripts/dispatch.mjs --models\n'
  + '   or: node .tropis/scripts/dispatch.mjs --model <name>\n'
  + '   or: node .tropis/scripts/dispatch.mjs --subscriptions "<tool>: <subscription>" ...\n';

// A plan path, at most one --model with its name, --check with a plan path alone, and
// --models alone. Anything else — `--tier` among it, which an earlier release took — is
// the usage, never a plan path.
let planArg;
let modelArg;
let listModels = false;
let checkOnly = false;
{
  const args = process.argv.slice(2);
  let bad = args.length === 0;
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--models' && args.length === 1) listModels = true;
    else if (a === '--check' && !checkOnly) checkOnly = true;
    else if (a === '--model' && modelArg === undefined && args[i + 1] !== undefined && !args[i + 1].startsWith('--')) {
      modelArg = args[i + 1];
      i += 1;
    } else if (!a.startsWith('--') && planArg === undefined) planArg = a;
    else bad = true;
  }
  if (checkOnly && (planArg === undefined || modelArg !== undefined)) bad = true;
  if (bad) {
    process.stderr.write(USAGE);
    process.exit(1);
  }
}

// The list the framework ships, and which subscriptions the developer holds: the local
// record, or TROPIS_SUBSCRIPTIONS where a fresh clone has none.
let listText = null;
try {
  listText = readFileSync(resolve(root, INCLUDED_MODELS), 'utf8');
} catch {
  // No list: no model can be named, and the reason says so.
}
const subscriptionsText = readSubscriptions(root);
const choice = modelChoice(listText, subscriptionsText);

if (listModels) {
  process.stdout.write(choice.reason === null
    ? `Models the developer's subscriptions include, most capable first:\n${choice.models.map((m) => `- ${modelLine(m)}\n`).join('')}`
    : `No model can be named: ${choice.reason} Start agents on the tool's default model.\n`);
  process.exit(0);
}

let modelText;
if (modelArg !== undefined) {
  const checked = checkModel(listText, subscriptionsText, modelArg);
  if (!checked.ok) {
    process.stderr.write(checked.reason !== null
      ? `Refused: ${modelArg} cannot be checked: ${checked.reason}\n`
      : `Refused: ${modelArg} is not a model the developer's subscriptions include, and a model that costs extra is not used (FW-053).\n`
        + `Models the developer's subscriptions include, most capable first:\n${checked.models.map((m) => `- ${modelLine(m)}\n`).join('')}`);
    process.exit(1);
  }
  modelText = `${modelLine(checked.entry)} — included in the ${checked.entry.subscription} subscription.`;
  if (planArg === undefined) {
    process.stdout.write(`${modelText}\n`);
    process.exit(0);
  }
} else {
  modelText = choice.reason === null
    ? `not chosen by the dispatcher. Included, most capable first: ${choice.models.map(modelLine).join('; ')}`
    : `the tool's default — ${choice.reason}`;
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
    model: modelText,
    setups,
    here: basename(root),
  }) + '\n',
);
