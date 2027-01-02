// Shared machinery: no part of this file is project-owned.
/**
 * Tells a set-up project whether taking this checkout's release is safe.
 *
 * Run from a Tropis checkout that sits exactly on a release tag, never from a project:
 * `node scripts/check-version.mjs <project-root> [--from <version>]`.
 * The tag is the target version. This file is not installed into projects.
 *
 * It runs the project's checks in a scratch clone on the version it holds, takes the release
 * there with `takeVersion`, and runs them again: only failures the release causes make the
 * verdict `not now`. It lists each line the take adds to the project's `.gitignore` and
 * `.gitattributes`, so a duplicate the project wrote another way is seen before the take.
 * A failure the release causes only through lines of the project's documents that name what
 * it removed is not counted: the take lists those lines and `/update` corrects them, so each
 * is a step instead (framework/DECISIONS.md, FW-142).
 * It also runs the project's own pipeline stages that need no running instance, before
 * and after the take, and a stage the release breaks makes the verdict `not now`. The
 * take is committed in the scratch copy first, since a stage may read committed content.
 * It writes nothing in the project. Exit 0 with a verdict on stdout
 * (including nothing to take), or exit 1 with one `check-version:` line on stderr.
 */
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync,
  symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fingerprint } from './installed-files.js';
import {
  Refusal, fillInLines, leftoverLine, run, takeVersion,
} from './take-version.mjs';

const tropis = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HOOK_PATH = /\.tropis\/[^\s"'`;|&)]+/g;

const git = (cwd, ...args) => run('git', ['-C', cwd, ...args]);

/** The stages run before and after the take, in order: those that need no running instance. */
const STAGE_SCRIPTS = ['framework', 'sanity', 'unit', 'integration'];
const DEPENDENCIES = '.tropis/node_modules';

function parseArgs(argv) {
  let project = null;
  let from = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--from') {
      from = argv[i + 1];
      i += 1;
      if (from === undefined) return { error: '--from needs a version: --from vX.Y.Z.' };
    } else if (arg.startsWith('--')) return { error: `unknown option ${arg}.` };
    else if (project === null) project = arg;
    else return { error: `unexpected argument ${arg}.` };
  }
  if (project === null) {
    return { error: 'usage: node scripts/check-version.mjs <project-root> [--from <version>]' };
  }
  return { project: resolve(project), from };
}

function isGitRoot(project) {
  const top = git(project, 'rev-parse', '--show-toplevel');
  if (top.status !== 0) return false;
  try {
    return realpathSync(top.stdout.trim()) === realpathSync(project);
  } catch {
    return false;
  }
}

function tail(text, n = 15) {
  const lines = String(text ?? '').replace(/\s+$/, '').split('\n');
  return lines.slice(-n);
}

function readAreas(root) {
  try {
    return JSON.parse(readFileSync(join(root, '.claude/rule-areas.json'), 'utf8'));
  } catch {
    return null;
  }
}

function areasLabel(name, areas) {
  if (!areas || !Object.prototype.hasOwnProperty.call(areas, name)) return 'its own paths header';
  const value = areas[name];
  return Array.isArray(value) ? value.join(', ') : JSON.stringify(value);
}

function ruleNames(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => name.endsWith('.md')).map((name) => name.slice(0, -3)).sort();
}

function dependencyLink(project, clone) {
  const folder = '.tropis';
  if (!existsSync(join(project, folder, 'node_modules'))) return { linked: false };
  const projectPackage = join(project, folder, 'package.json');
  const clonePackage = join(clone, '.tropis/package.json');
  if (!existsSync(projectPackage) || !existsSync(clonePackage)) return { linked: false };
  if (!readFileSync(projectPackage).equals(readFileSync(clonePackage))) return { linked: false };
  symlinkSync(join(project, folder, 'node_modules'), join(clone, DEPENDENCIES));
  // The setup's ignore line matches a directory and not a symlink, so a stage that reads
  // `git status` would otherwise see the link as an uncommitted change.
  const exclude = join(clone, '.git/info/exclude');
  const excluded = existsSync(exclude) ? readFileSync(exclude, 'utf8') : '';
  if (!excluded.split('\n').includes(DEPENDENCIES)) {
    mkdirSync(dirname(exclude), { recursive: true });
    writeFileSync(exclude, `${excluded.replace(/([^\n])$/, '$1\n')}${DEPENDENCIES}\n`);
  }
  return { linked: true };
}

/**
 * A `.new` is the project's own text left in place. Point the record at that text so
 * the installed-files check does not report the release as broken.
 */
function acceptNewFiles(clone, newFiles) {
  const recordPath = join(clone, '.tropis/installed.json');
  const record = JSON.parse(readFileSync(recordPath, 'utf8'));
  const pointed = [];
  for (const rel of newFiles) {
    const path = join(clone, rel);
    if (!existsSync(path) || !statSync(path).isFile()) continue;
    record.files[rel] = fingerprint(readFileSync(path, 'utf8'));
    pointed.push(rel);
  }
  if (pointed.length > 0) writeFileSync(recordPath, `${JSON.stringify(record, null, 2)}\n`);
  return pointed;
}

const suiteFile = (suite, clone) => (typeof suite.name === 'string' && suite.name.startsWith(`${clone}/`)
  ? suite.name.slice(clone.length + 1)
  : suite.name);

/** A test by its full name; a file that failed as a whole by its path and first message line. */
function failingNames(parsed, clone) {
  const names = [];
  for (const suite of parsed.testResults ?? []) {
    const failed = (suite.assertionResults ?? []).filter((item) => item.status === 'failed');
    if (suite.status === 'failed' && failed.length === 0) {
      const file = suiteFile(suite, clone);
      const first = String(suite.message ?? '').split('\n')[0];
      names.push(`${file}: ${first}`);
    } else {
      for (const item of failed) names.push(item.fullName);
    }
  }
  return names;
}

/**
 * Which of `names`, as `failingNames` gives them, passed in this run. One that did not run,
 * because its file no longer loads, has not passed.
 */
function passingAmong(names, parsed, clone) {
  const failing = failingNames(parsed, clone);
  const passed = new Set();
  const files = [];
  for (const suite of parsed.testResults ?? []) {
    if (suite.status === 'passed') files.push(`${suiteFile(suite, clone)}: `);
    for (const item of suite.assertionResults ?? []) if (item.status === 'passed') passed.add(item.fullName);
  }
  return names.filter((name) => !failing.includes(name)
    && (passed.has(name) || files.some((file) => name.startsWith(file))));
}

function settingsThatDoNotFit(clone, result) {
  const lines = [];
  for (const name of result.ownRules) {
    lines.push(`the release no longer ships rule ${name}; the take keeps your text as your own rule in .claude/rules/${name}.md`);
  }
  for (const key of result.areasRemoved) {
    lines.push(`the release no longer ships rule ${key}; the take removes its areas from .claude/rule-areas.json`);
  }
  for (const rel of result.blockMismatch) {
    lines.push(`project-owned blocks differ in number; carry your fill-ins into ${rel}.new by hand`);
  }
  lines.push(...fillInLines(result.fillIns ?? []));
  let settings;
  try {
    settings = JSON.parse(readFileSync(join(clone, '.claude/settings.json'), 'utf8'));
  } catch {
    settings = {};
  }
  for (const groups of Object.values(settings.hooks ?? {})) {
    for (const group of groups ?? []) {
      for (const hook of group.hooks ?? []) {
        if (typeof hook.command !== 'string') continue;
        for (const rel of hook.command.match(HOOK_PATH) ?? []) {
          if (!existsSync(join(clone, rel))) {
            lines.push(`hook ${hook.command} names ${rel}, which the release does not ship`);
          }
        }
      }
    }
  }
  return lines;
}

const IGNORE_FILES = ['.gitignore', '.gitattributes'];

function linesOf(path) {
  return existsSync(path) ? readFileSync(path, 'utf8').split('\n') : [];
}

/**
 * The lines the take adds to the ignore files: each non-empty line of the clone's file whose
 * exact text the project's file does not have.
 * @returns {{ file: string, line: string }[]}
 */
function addedLines(project, clone) {
  const added = [];
  for (const file of IGNORE_FILES) {
    const own = new Set(linesOf(join(project, file)));
    for (const line of new Set(linesOf(join(clone, file)))) {
      if (line !== '' && !own.has(line)) added.push({ file, line });
    }
  }
  return added;
}

function ruleChanges(project, clone, held, target) {
  const projectDir = join(project, '.claude/rules');
  const cloneDir = join(clone, '.claude/rules');
  const projectNames = new Set(ruleNames(projectDir));
  const cloneNames = new Set(ruleNames(cloneDir));
  const cloneAreas = readAreas(clone);
  const projectAreas = readAreas(project);
  const lines = [];
  for (const name of [...projectNames].filter((item) => cloneNames.has(item)).sort()) {
    const projectFile = join(projectDir, `${name}.md`);
    const cloneFile = join(cloneDir, `${name}.md`);
    const projectText = readFileSync(projectFile, 'utf8');
    const cloneText = readFileSync(cloneFile, 'utf8');
    if (projectText === cloneText) continue;
    lines.push(`${name} (areas: ${areasLabel(name, cloneAreas)})`);
    const diff = run('diff', [
      '-u',
      '-L', `${held}/.claude/rules/${name}.md`,
      '-L', `${target}/.claude/rules/${name}.md`,
      projectFile,
      cloneFile,
    ]);
    lines.push(...diff.stdout.replace(/\n$/, '').split('\n'));
  }
  for (const name of [...cloneNames].filter((item) => !projectNames.has(item)).sort()) {
    lines.push(`added ${name} (areas: ${areasLabel(name, cloneAreas)})`);
  }
  for (const name of [...projectNames].filter((item) => !cloneNames.has(item)).sort()) {
    lines.push(`removed ${name} (areas: ${areasLabel(name, projectAreas)})`);
  }
  return lines;
}

function section(lines, title, body) {
  if (body.length === 0) return;
  lines.push('', title);
  for (const line of body) lines.push(line.startsWith('+') || line.startsWith('-') || line.startsWith('@@')
    || line.startsWith('---') || line.startsWith('+++') || line.startsWith('diff ') || line.startsWith('index ')
    ? line
    : `  ${line}`);
}

function changedLines(result) {
  return [
    ...result.newFiles.map((rel) => `${rel}.new would be left beside yours`),
    ...result.removedByProject.map((rel) => `${rel} — removed by the project, not restored`),
    ...result.keptButGone.map((rel) => `${rel} — no longer shipped, kept because you changed it`),
  ];
}

function releaseLines(result) {
  const lines = [];
  const group = (title, items) => {
    if (items.length === 0) return;
    lines.push(`${title}:`);
    for (const item of items) lines.push(`  ${item}`);
  };
  group('Replaced', result.replaced);
  group('Added', result.added);
  group('Deleted', result.deleted);
  return lines;
}

function stepsFor(held, breaking, changed, settings, ignored, corrected) {
  const lines = [];
  if (breaking) {
    lines.push(`this is a breaking release for a project on ${held}: read its section in RELEASES.md, then take it with --accept-breaking`);
  }
  lines.push(...changed, ...settings, ...corrected.map((leftover) => `correct ${leftoverLine(leftover)}`));
  for (const { file, line } of ignored) {
    lines.push(`the take adds ${line} to ${file}; if you already cover that path another way, keep one of the two`);
  }
  return lines;
}

function reprefix(message, clone, project) {
  return message.replaceAll(clone, project).replaceAll('take-version:', 'check-version:');
}

/** The environment for the project's checks: without what a nested run must not inherit. */
function nestedEnv() {
  const env = { ...process.env };
  delete env.FRAMEWORK_ROOT;
  for (const key of Object.keys(env)) if (key.startsWith('JEST_')) delete env[key];
  return env;
}

/**
 * Runs each of the project's stage scripts in `names` that exists in the clone,
 * from the clone's root. A project's checks take as long as they take: no limit.
 * @returns {{ name: string, passed: boolean, output: string[] }[]}
 */
function runStages(clone, names = STAGE_SCRIPTS) {
  const env = nestedEnv();
  const stages = [];
  for (const name of names) {
    const script = `pipeline/${name}.sh`;
    if (!existsSync(join(clone, script))) continue;
    const ran = run('bash', [script], { cwd: clone, env, timeout: undefined });
    stages.push({ name, passed: ran.status === 0, output: tail(`${ran.stdout}\n${ran.stderr}`) });
  }
  return stages;
}

/**
 * One line per stage that ran on either side, and the stages the release broke. `excused`
 * names the stages that fail only on lines the update corrects.
 * @returns {{ lines: string[], broken: string[] }}
 */
function stageReport(clone, before, after, held, target, excused = []) {
  const lines = [];
  const broken = [];
  const tailLines = (stage) => stage.output.map((line) => `  ${line}`);
  for (const name of STAGE_SCRIPTS) {
    const was = before.find((stage) => stage.name === name);
    const now = after.find((stage) => stage.name === name);
    if (!was && !now) continue;
    if (!now) {
      lines.push(`${name}: ${was.passed ? 'passed' : 'failed'} on ${held}; it does not exist on ${target}`);
    } else if (!was) {
      if (now.passed) lines.push(`${name}: passed on ${target}; it did not exist on ${held}`);
      else if (excused.includes(name)) {
        lines.push(`${name}: failed on ${target} only on lines the update corrects, not counted against the release; it did not exist on ${held}`);
      } else {
        broken.push(name);
        lines.push(`${name}: failed on ${target}; it did not exist on ${held}`, ...tailLines(now));
      }
    } else if (!was.passed && !now.passed) {
      lines.push(`${name}: failed on ${held} too, not counted against the release`);
    } else if (!was.passed) {
      lines.push(`${name}: failed on ${held}, passed on ${target}`);
    } else if (now.passed) {
      lines.push(`${name}: passed on ${held} and on ${target}`);
    } else if (excused.includes(name)) {
      lines.push(`${name}: passed on ${held}, failed on ${target} only on lines the update corrects, not counted against the release`);
    } else {
      broken.push(name);
      lines.push(`${name}: passed on ${held}, failed on ${target}`, ...tailLines(now));
    }
  }
  if (existsSync(join(clone, 'pipeline/end-to-end.sh'))) {
    lines.push('end-to-end: not run — it needs a running instance, and the check writes nothing outside its scratch copy');
  }
  return { lines, broken };
}

/**
 * Makes the clone's dependencies available and runs the project's suite there into
 * `resultsPath`, installing with `command` (`ci` or `install`) when it cannot link the
 * project's. A nested run inherits FRAMEWORK_ROOT and the Jest worker variables, which
 * would check another tree or skip the suite, so they are removed.
 * @returns {{ results: object|null, output: string[] }}
 */
function runSuite({ project, clone, resultsPath, command }) {
  if (!dependencyLink(project, clone).linked) {
    // The project's own install and suite may take as long as they take: only the
    // framework's steps have a limit.
    const installed = run('npm', ['--prefix', '.tropis', command, '--no-audit', '--no-fund'], { cwd: clone, timeout: undefined });
    if (installed.status !== 0) return { results: null, output: tail(`${installed.stdout}\n${installed.stderr}`) };
  }
  const env = nestedEnv();
  const tested = run('npm', [
    '--prefix', '.tropis', 'test', '--', '--json', `--outputFile=${resultsPath}`,
  ], { cwd: clone, env, timeout: undefined });
  let results = null;
  if (existsSync(resultsPath)) {
    try {
      results = JSON.parse(readFileSync(resultsPath, 'utf8'));
    } catch {
      results = null;
    }
  }
  return { results, output: tail(`${tested.stdout}\n${tested.stderr}`) };
}

/**
 * Copies the scratch clone, for the run without the lines. File times are kept: ignored
 * build output is copied too, and a build tool would take it for newer than what the release
 * changed.
 * @returns {{ path: string|null, failure: string[]|null }} the copy, or the lines that say why there is none
 */
function copyOf(clone, to) {
  try {
    cpSync(clone, to, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
    return { path: to, failure: null };
  } catch (e) {
    return { path: null, failure: [`the scratch copy could not be copied: ${String(e.message).split('\n')[0]}`] };
  }
}

/** Commits in the scratch copy with `args`. Returns what git said when it could not, or null. */
function commitInClone(clone, ...args) {
  const committed = run('git', ['-C', clone, 'commit', '-q', '--no-verify', ...args], {
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'check-version',
      GIT_AUTHOR_EMAIL: 'check-version',
      GIT_COMMITTER_NAME: 'check-version',
      GIT_COMMITTER_EMAIL: 'check-version',
    },
  });
  if (committed.status === 0) return null;
  return `${committed.stderr || committed.stdout}`.trim().split('\n')[0];
}

/**
 * Empties each line of `leftovers` in `copy`. A document that is a link out of the copy is
 * left as it is: writing through it would change a file this command promises not to touch.
 */
function emptyLines(copy, leftovers) {
  const inside = `${realpathSync(copy)}${sep}`;
  for (const file of new Set(leftovers.map((leftover) => leftover.file))) {
    const path = realpathSync(join(copy, file));
    if (!path.startsWith(inside)) continue;
    const lines = readFileSync(path, 'utf8').split('\n');
    for (const leftover of leftovers) if (leftover.file === file) lines[leftover.line - 1] = '';
    writeFileSync(path, lines.join('\n'));
  }
}

/**
 * Which failures come only from `leftovers`, the lines that name what the release removed:
 * those of `caused` and `broken` that pass in `copy`, the clone as it stood when the first
 * run after the take began, once the lines are emptied there. Found by running again, never
 * by a check's name, because one check can report such a line and a fault of the release
 * together. The lines must be the only difference between the two runs, so the second has
 * the same start, the same order up to the last broken stage, and one commit for the take.
 * A failure only the emptied lines bring on is ignored. Where the second run cannot be made
 * nothing is excused, and the lines of `failure` say why.
 * @returns {{ checks: string[], stages: string[], failure: string[]|null }}
 */
function failingOnlyOnLeftovers({ project, copy, leftovers, caused, broken, resultsPath }) {
  const none = (failure) => ({ checks: [], stages: [], failure });
  if (copy === null || caused.length + broken.length === 0) return none(null);
  if (copy.path === null) return none(copy.failure);
  const clone = copy.path;
  emptyLines(clone, leftovers);
  // A stage may read committed content only, or what the last commit changed.
  const refused = commitInClone(clone, '-a', '--amend', '--no-edit');
  if (refused !== null) return none([`the corrected lines could not be committed: ${refused}`]);
  const { results, output } = runSuite({ project, clone, resultsPath, command: 'install' });
  if (results === null) return none(['the checks gave no result:', ...output]);
  const last = Math.max(...broken.map((name) => STAGE_SCRIPTS.indexOf(name)));
  const stages = runStages(clone, STAGE_SCRIPTS.filter((_, i) => i <= last))
    .filter((stage) => stage.passed && broken.includes(stage.name)).map((stage) => stage.name);
  return { checks: passingAmong(caused, results, clone), stages, failure: null };
}

/**
 * @returns {{ status: number, text: string }}
 */
function checkVersion({ project, from = null }) {
  if (!isGitRoot(project)) {
    return { status: 1, text: `check-version: ${project} is not the root of a git repository.\n` };
  }
  if (git(project, 'status', '--porcelain').stdout.trim() !== '') {
    return {
      status: 1,
      text: `check-version: ${project} has uncommitted changes. Commit or stash them first; the check reads what is committed.\n`,
    };
  }

  const tmp = mkdtempSync(join(tmpdir(), 'check-version-'));
  const clone = join(tmp, basename(project));
  try {
    // Git's own upkeep is off in the scratch copy: after a commit it goes on in the background
    // and deletes its lock file there, and copying the folder meanwhile fails on that file.
    const cloned = run('git', [
      'clone', '-q', '--no-hardlinks', '-c', 'maintenance.auto=false', '-c', 'gc.auto=0', project, clone,
    ]);
    if (cloned.status !== 0) {
      return { status: 1, text: `check-version: cannot clone ${project}: ${(cloned.stderr || cloned.stdout).trim()}\n` };
    }

    // The baseline: the project's checks on the version it holds, before the take.
    // The clone is the project's commit, so its lockfile matches its package file.
    const command = existsSync(join(clone, '.tropis/package-lock.json')) ? 'ci' : 'install';
    const baseline = runSuite({ project, clone, resultsPath: join(tmp, 'baseline.json'), command });
    const before = baseline.results === null ? null : failingNames(baseline.results, clone);
    const left = git(clone, 'status', '--porcelain').stdout.split('\n')
      .filter((line) => line.trim() !== '' && !/^\?\? \.tropis\/node_modules\/?$/.test(line))
      .join('\n');
    if (left !== '') {
      return {
        status: 1,
        text: `check-version: running the project's checks on the version it holds left changes in the scratch copy: ${left.split('\n').join('; ')}\n`,
      };
    }
    const stagesBefore = runStages(clone);
    // Back to a fresh checkout for the take, which refuses a dirty tree: the dependencies
    // are untracked, and a stage may have written into the tree. Ignored output may stay.
    // The take still reads the project's workflows with their yaml package.
    const packages = join(tmp, 'packages');
    mkdirSync(packages);
    if (existsSync(join(clone, DEPENDENCIES))) renameSync(join(clone, DEPENDENCIES), join(packages, 'node_modules'));
    git(clone, 'checkout', '--', '.');
    git(clone, 'clean', '-fdq');

    let applied;
    try {
      applied = takeVersion({
        project: clone, from, acceptBreaking: true, packages,
      });
    } catch (e) {
      if (!(e instanceof Refusal)) throw e;
      const text = reprefix(e.message, clone, project);
      if (e.kind === 'not-newer') return { status: 0, text: `${text} Nothing to take.\n` };
      return { status: 1, text: `${text}\n` };
    }

    const show = (text) => text.replaceAll(clone, project);
    if (applied.status !== 0) {
      return {
        status: 0,
        text: render({
          project,
          held: applied.held,
          target: applied.target,
          verdict: 'not now',
          why: show(applied.text).replace(/\n$/, '').split('\n'),
          steps: [],
          release: [],
          changed: [],
          settings: [],
          ignoreLines: [],
          tests: [],
          stages: [],
          rules: [],
        }),
      };
    }

    const { held, target, breaking, result } = applied;
    const pointed = acceptNewFiles(clone, result.newFiles);
    // A stage may read committed content only, such as an export of HEAD.
    if (git(clone, 'status', '--porcelain').stdout.trim() !== '') {
      git(clone, 'add', '-A');
      const refused = commitInClone(clone, '-m', `check-version: take ${target}`);
      if (refused !== null) {
        return { status: 1, text: `check-version: could not commit the take in the scratch copy: ${refused}\n` };
      }
    }

    // Copied before anything runs on the release, for the run without the lines.
    const corrections = join(tmp, 'corrected', basename(project));
    const copy = result.leftovers.length > 0 ? copyOf(clone, corrections) : null;

    // After the take a project that owns its package file may hold a lockfile that no
    // longer matches it, which ci refuses: install, as the check did before the baseline.
    const after = runSuite({ project, clone, resultsPath: join(tmp, 'results.json'), command: 'install' });
    if (after.results === null) {
      return {
        status: 0,
        text: render({
          project, held, target, verdict: 'not now', why: after.output,
          steps: [], release: [], changed: [], settings: [], ignoreLines: [], tests: [], stages: [], rules: [],
        }),
      };
    }
    const results = after.results;
    const stagesAfter = runStages(clone);

    const names = failingNames(results, clone);
    const passed = results.numPassedTests ?? 0;
    const failed = results.numFailedTests ?? 0;
    const newlyFailing = before === null ? names : names.filter((name) => !before.includes(name));
    const already = before === null ? [] : names.filter((name) => before.includes(name));
    const excused = failingOnlyOnLeftovers({
      project,
      copy,
      leftovers: result.leftovers,
      caused: newlyFailing,
      broken: stageReport(clone, stagesBefore, stagesAfter, held, target).broken,
      resultsPath: join(tmp, 'corrected.json'),
    });
    const caused = newlyFailing.filter((name) => !excused.checks.includes(name));
    const stages = stageReport(clone, stagesBefore, stagesAfter, held, target, excused.stages);
    const corrected = excused.checks.length + excused.stages.length > 0 ? result.leftovers : [];
    const testsFailed = caused.length > 0;
    const changed = changedLines(result);
    const settings = settingsThatDoNotFit(clone, result);
    const ignored = addedLines(project, clone);
    const steps = stepsFor(held, breaking, changed, settings, ignored, corrected);
    const notNow = testsFailed || stages.broken.length > 0;
    const verdict = notNow ? 'not now' : (steps.length > 0 ? 'safe with these steps' : 'safe');
    const why = [
      ...(testsFailed ? ['the project\'s checks failed against the release'] : []),
      ...stages.broken.map((name) => `the project's pipeline stage ${name} failed against the release`),
    ];
    const testLines = [`${passed} passed, ${failed} failed`];
    if (caused.length > 0) testLines.push('failing because of the release:', ...caused.map((name) => `  ${name}`));
    if (excused.checks.length > 0) {
      testLines.push(
        'failing only on lines the update corrects, not counted against the release:',
        ...excused.checks.map((name) => `  ${name}`),
      );
    }
    if (excused.failure !== null) {
      const [reason, ...output] = excused.failure.map((line) => show(line.replaceAll(corrections, project)));
      testLines.push(
        `the checks could not run again without the lines that name what the release removed, so a failure on those lines alone counts against it too: ${reason}`,
        ...output.map((line) => `  ${line}`),
      );
    }
    if (already.length > 0) {
      testLines.push('already failing before the release, not counted against it:', ...already.map((name) => `  ${name}`));
    }
    if (before === null) {
      testLines.push(`the checks could not be run on ${held} first, so every failure is counted against the release`);
    }
    testLines.push(...pointed.map((rel) => `the tests ran with the project's version of ${rel}`));

    return {
      status: 0,
      text: render({
        project, held, target, verdict, why, steps,
        release: releaseLines(result),
        changed,
        settings,
        ignoreLines: ignored.map(({ file, line }) => `${file}: ${line}`),
        tests: testLines,
        stages: stages.lines,
        rules: ruleChanges(project, clone, held, target),
      }),
    };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function render({
  project, held, target, verdict, why, steps, release, changed, settings, ignoreLines, tests, stages, rules,
}) {
  const lines = [`check-version: ${project} holds ${held}; taking ${target} is ${verdict}.`];
  section(lines, 'Why not now', why);
  section(lines, 'Steps', steps);
  section(lines, 'Files the release changes', release);
  section(lines, 'Files you changed', changed);
  section(lines, 'Settings that no longer fit', settings);
  section(lines, 'Lines the release adds to .gitignore and .gitattributes', ignoreLines);
  section(lines, `Tests against ${target} in a scratch copy`, tests);
  section(lines, `Pipeline stages against ${target} in a scratch copy`, stages);
  section(lines, 'Rules that change what agents are told', rules);
  return `${lines.join('\n')}\n`;
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.error) {
    process.stderr.write(`check-version: ${parsed.error}\n`);
    process.exitCode = 1;
  } else {
    try {
      const outcome = checkVersion(parsed);
      const stream = outcome.status === 0 ? process.stdout : process.stderr;
      stream.write(outcome.text);
      process.exitCode = outcome.status;
    } catch (e) {
      // A stopped child refuses with take-version's prefix, which is not this command's.
      const message = e instanceof Refusal ? e.message.replaceAll('take-version:', 'check-version:') : `check-version: ${e.message}`;
      process.stderr.write(`${message}\n`);
      process.exitCode = 1;
    }
  }
}
