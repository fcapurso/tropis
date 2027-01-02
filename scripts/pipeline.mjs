// Shared machinery: no part of this file is project-owned.
/**
 * The host-neutral pipeline a set-up project runs. Stages stay in one order.
 * The deploy gate runs on a push only when every earlier stage passed or was
 * empty. A pull request deploys to the branch's environment when the branch
 * slot is filled and the change is not prose and framework alone; where the
 * slot is filled and the end-to-end stage runs, it deploys before that stage
 * and the gate does not deploy again. A pull request of prose and framework
 * files alone, counting every commit on it, gets no environment: the plan says
 * `prose=yes` and `create=skipped`, and one that later gains other changes is
 * created on the first push that carries them. `branch remove` and `branch
 * sweep` try remove.sh three times, 30 seconds apart, before reporting an
 * environment not removed. `branch sweep` removes the
 * environments of closed pull requests whose close started no run, where the
 * project lists its environments in pipeline/branch/list.sh; `branch check`
 * says what a filled slot still lacks for the sweep. `branch ready`
 * deploys a pull request's environment only when it is missing or not on the
 * checked-out commit, for a run of one end-to-end test started by hand. `plan`
 * decides which stages run from the diff. Where the project keeps
 * pipeline/end-to-end-reach.txt, a pull request's plan also chooses the end-to-end
 * tests its change reaches, a push runs those the pull requests merged since the main
 * branch last passed did not run (`owed` says which), and `reach` checks the list.
 * `clean` ends each job on a self-hosted runner: it deletes what the job left.
 * `run` searches what a stage left for an upload, its evidence folder and its coverage
 * report, for secrets, once the stage's script has ended: see evidence-check.mjs. The
 * script finds the names of its secrets in TROPIS_SECRET_NAMES, to cover them in a picture.
 * `run-own` gives a command of a project's own workflow the same cleaned log and the same
 * search: see own-tests.mjs.
 * `release-hold` says whether one that failed or has not finished holds a release.
 * `to-main` reads paths on standard input, one per line, and prints `yes <path>` or
 * `no <path>` for each: whether a commit of it may go straight to a main branch that is
 * not gated, from pipeline/prose.txt and the framework paths; the commit hook asks it.
 * `run framework` also searches the commits a GitHub event brings for known kinds of keys
 * (known-keys.mjs), and fails on one the project does not allow.
 * Each script receives the secrets pipeline/secrets.txt lists for it (stage-secrets.mjs),
 * and `install` runs pipeline/install.sh before any of them is present.
 * The block at the bottom runs only when this file is the program.
 * In GitHub Actions a failing command also ends with an error annotation carrying what it said.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  JOBS, SECRETS_LIST, SecretsError, installsPackages, readSecrets, scriptEnv, sharedSecrets, warnNoList, warnOnRun,
} from './stage-secrets.mjs';

/**
 * In order: framework checks, sanity checks, unit and seam tests, integration
 * tests, end-to-end tests, deploy.
 */
export const STAGES = Object.freeze([
  'framework',
  'sanity',
  'unit',
  'integration',
  'end-to-end',
  'deploy',
]);

const BEFORE_DEPLOY = STAGES.slice(0, -1);

/**
 * The name of a branch's environment. Lowercase, each run of characters
 * outside `[a-z0-9]` becomes one `-`, and `-` is trimmed from both ends.
 * A name that does not start with a letter is prefixed with `b-`. A name
 * longer than 24 characters keeps its first 17, drops a trailing `-`, and
 * appends `-` plus the first 6 hex characters of the SHA-1 of the original
 * branch name. A branch of only symbols has no name.
 * @param {string} branch
 * @returns {string}
 */
export function environmentName(branch) {
  let name = branch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (name === '') throw new Error('environment: a branch of only symbols has no name');
  if (!/^[a-z]/.test(name)) name = `b-${name}`;
  if (name.length > 24) {
    const prefix = name.slice(0, 17).replace(/-+$/, '');
    const hash = createHash('sha1').update(branch).digest('hex').slice(0, 6);
    name = `${prefix}-${hash}`;
  }
  return name;
}

/**
 * What `branch sweep` does with each environment `list.sh` printed, in the order
 * printed. A pull request names an environment when `environmentName` of its head
 * ref is that name; a head ref with no name names nothing. For each name the first
 * that applies decides: a permanent name is kept; one an open pull request names is
 * kept, giving the lowest such number; one no closed pull request names is kept, so
 * a developer's own environment, or one made outside the branch slot, stays; one
 * whose most recently closed pull request closed less than `graceMinutes` before
 * `now` is kept, because that pull request's own run removes it; any other is
 * removed, with that pull request's number and head ref.
 * @param {{ listed: string[], permanent: string[], open: object[], closed: object[], now: Date, graceMinutes?: number }} input
 *   `listed` normalised as `branch sweep` does; `open` and `closed` as GitHub's REST
 *   API lists pull requests, of which only `number`, `head.ref` and `closed_at` are read.
 * @returns {{ name: string, action: 'keep' | 'remove', reason: string, number?: number, branch?: string }[]}
 */
export function sweepDecisions({ listed, permanent, open, closed, now, graceMinutes = 60 }) {
  const named = (pull) => {
    const ref = pull?.head?.ref;
    if (typeof ref !== 'string') return null;
    try {
      return environmentName(ref);
    } catch {
      return null;
    }
  };
  const openNames = open.map((pull) => ({ pull, name: named(pull) }));
  const closedNames = closed.map((pull) => ({ pull, name: named(pull), at: Date.parse(pull?.closed_at) }));
  const graceMs = graceMinutes * 60 * 1000;
  return listed.map((name) => {
    if (permanent.includes(name)) return { name, action: 'keep', reason: 'permanent' };
    const opened = openNames.filter((entry) => entry.name === name).map((entry) => entry.pull.number);
    if (opened.length > 0) {
      return { name, action: 'keep', reason: `pull request #${Math.min(...opened)} is open` };
    }
    const closings = closedNames.filter((entry) => entry.name === name);
    if (closings.length === 0) return { name, action: 'keep', reason: 'no closed pull request names it' };
    const latest = closings.reduce((best, entry) => ((entry.at > best.at || Number.isNaN(best.at)) ? entry : best));
    const { number } = latest.pull;
    if (now.getTime() - latest.at < graceMs) {
      return {
        name,
        action: 'keep',
        reason: `pull request #${number} closed less than ${graceMinutes} minutes ago; its own run removes it`,
      };
    }
    return { name, action: 'remove', reason: `pull request #${number} is closed`, number, branch: latest.pull.head.ref };
  });
}

/**
 * Paths that count as framework. The directory entries are the `for p in`
 * loop in set-up-project.sh that writes export-ignore. The last two are not
 * in that loop: a project's model picks, which no release keeps and an update deletes
 * (so the update that deletes them still counts as a framework change), and its own
 * framework-stage script.
 */
export const FRAMEWORK_PATHS = Object.freeze([
  '.claude/',
  '.tropis/',
  'CLAUDE.md',
  'AGENTS.md',
  'feature-catalog.yaml',
  'docs/superpowers/',
  'docs/backlog-board/',
  'docs/verification/',
  'docs/verification-log.md',
  'docs/project-brief.md',
  'docs/readme/',
  'docs/BLUEPRINT-UPSTREAM.md',
  'docs/model-picks.md',
  'pipeline/framework.sh',
]);

const FULL_RUN = {
  missingBase: 'plan: no base was given, so this is a full run',
  zeroBase: 'plan: the base is all zeros, so this is a full run',
  unresolvedBase: 'plan: the base does not resolve, so this is a full run',
  emptyDiff: 'plan: the diff lists no paths, so this is a full run',
};

function git(root, args) {
  return spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: GH_MAX_BUFFER });
}

/**
 * The project as it stood at `revision`, or as it is checked out without one: `read` gives
 * a file's text, or null when there is none, and `files` lists every path.
 */
function projectAt(root, revision) {
  if (revision === undefined) {
    return {
      read: (path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null),
      files: () => projectFiles(root),
    };
  }
  return {
    read: (path) => {
      const shown = git(root, ['show', `${revision}:${path}`]);
      return shown.status === 0 ? shown.stdout : null;
    },
    files: () => git(root, ['ls-tree', '-r', '-z', '--name-only', '--full-tree', revision]).stdout
      .split('\0').filter((path) => path !== ''),
  };
}

/** `*` stays inside one path segment. `**` crosses segments, including none. */
function globToRegExp(pattern) {
  let source = '';
  let i = 0;
  while (i < pattern.length) {
    if (pattern.startsWith('**/', i)) {
      source += '(?:.*/)?';
      i += 3;
      continue;
    }
    if (pattern.startsWith('**', i)) {
      source += '.*';
      i += 2;
      continue;
    }
    if (pattern[i] === '*') {
      source += '[^/]*';
      i += 1;
      continue;
    }
    const ch = pattern[i];
    source += '\\^$+?()[]{}|.'.includes(ch) ? `\\${ch}` : ch;
    i += 1;
  }
  return new RegExp(`^${source}$`);
}

/** The test of one pattern, compiled once for a pattern asked of many paths. */
function patternMatcher(pattern) {
  if (pattern.endsWith('/')) {
    const dir = pattern.slice(0, -1);
    return (path) => path === dir || path.startsWith(`${dir}/`);
  }
  const compiled = globToRegExp(pattern);
  return (path) => compiled.test(path);
}

function patternMatches(pattern, path) {
  return patternMatcher(pattern)(path);
}

function matchesFramework(path) {
  return FRAMEWORK_PATHS.some((pattern) => patternMatches(pattern, path));
}

/**
 * Whether `path` matches the pattern list `text`. Blank lines and `#` lines are
 * ignored. A line ending in `/` is that directory and everything under it.
 * A line starting with `!` re-includes the path. The last matching line wins.
 * A missing list (`null`) matches nothing.
 * @param {string} path
 * @param {string | null} text
 * @returns {boolean}
 */
function matchesPatterns(path, text) {
  if (text == null) return false;
  let matched = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const negated = line.startsWith('!');
    const pattern = (negated ? line.slice(1) : line).trim();
    if (pattern === '' || !patternMatches(pattern, path)) continue;
    matched = !negated;
  }
  return matched;
}

/**
 * Whether `path` is prose under `proseText`. Blank lines and `#` lines are
 * ignored. A line ending in `/` is that directory and everything under it.
 * A line starting with `!` re-includes the path. The last matching line wins.
 * A `to-main:` line is not read here: it never makes a path prose.
 * A missing file (`null`) means nothing is prose.
 * @param {string} path
 * @param {string | null} proseText
 * @returns {boolean}
 */
export function matchesProse(path, proseText) {
  if (proseText == null) return false;
  const proseLines = proseText.split('\n').filter((raw) => !raw.trim().startsWith(TO_MAIN));
  return matchesPatterns(path, proseLines.join('\n'));
}

/** The stages whose tests a project lists, in stage order; a test no list matches is the unit stage's. */
export const TEST_LIST_STAGES = Object.freeze(['sanity', 'integration', 'end-to-end']);

/**
 * The stage that runs the test at `path`, from the project's lists in the working tree
 * at `root`: `pipeline/<stage>-tests.txt` for each stage of TEST_LIST_STAGES, one
 * pattern per line in the syntax of matchesProse. The first list in stage order that
 * matches names the stage; a test no list matches, or a project with no list, is the
 * unit stage's. A missing or unreadable list is no list, and `pipeline/unit-tests.txt`
 * is never read. replay-tests.mjs and review-records.js both ask it, so the replay and
 * the review-record check cannot disagree (FW-117).
 * @param {string} root
 * @param {string} path
 * @returns {'sanity' | 'integration' | 'end-to-end' | 'unit'}
 */
export function stageOfTest(root, path) {
  return testStages(projectAt(root))(path);
}

/** stageOfTest for many paths of one projectAt: the lists are read once. */
function testStages(project) {
  const lists = TEST_LIST_STAGES.map((stage) => ({ stage, text: project.read(`pipeline/${stage}-tests.txt`) }));
  return (path) => lists.find(({ text }) => matchesPatterns(path, text))?.stage ?? 'unit';
}

const TO_MAIN = 'to-main:';

/**
 * Whether a `to-main:` line of `proseText` names `path`: a file a check reads, so
 * not prose, that a commit may still take straight to a main branch that is not
 * gated. The pattern after `to-main:` is trimmed and read as a prose pattern; a
 * line with no pattern is ignored, and no `!` line takes a path back out.
 * `null` matches nothing.
 * @param {string} path
 * @param {string | null} proseText
 * @returns {boolean}
 */
export function matchesToMain(path, proseText) {
  if (proseText == null) return false;
  return proseText.split('\n').some((raw) => {
    const line = raw.trim();
    if (!line.startsWith(TO_MAIN)) return false;
    const pattern = line.slice(TO_MAIN.length).trim();
    return pattern !== '' && patternMatches(pattern, path);
  });
}

/**
 * Whether a commit of `path` may go straight to a main branch that is not gated:
 * never under `.claude/`; otherwise when it is a framework path, prose, or named by
 * a `to-main:` line. The commit hook asks this through `to-main`.
 * @param {string} path
 * @param {string | null} proseText
 * @returns {boolean}
 */
export function mayGoStraightToMain(path, proseText) {
  if (path === '.claude' || path.startsWith('.claude/')) return false;
  return matchesFramework(path) || matchesProse(path, proseText) || matchesToMain(path, proseText);
}

/**
 * True when there is at least one path and every path is framework or prose.
 * An empty diff is not this: it is a full run.
 * @param {string[]} paths
 * @param {string | null} proseText
 * @returns {boolean}
 */
export function isProseAndFramework(paths, proseText) {
  return paths.length > 0
    && paths.every((path) => matchesFramework(path) || matchesProse(path, proseText));
}

/**
 * Whether a pull request touches prose and framework files alone. The files
 * are those of the net diff `base...head` and of every commit in
 * `base..head`, so a pull request that added code and took it out again is
 * not prose: it had an environment. A merge commit lists no files of its own,
 * which is wanted. `null` when either revision does not resolve or git fails.
 * @param {string} root
 * @param {{ base: string, head: string }} revisions
 * @returns {boolean | null}
 */
export function pullRequestProse(root, { base, head }) {
  for (const revision of [base, head]) {
    if (!revision || /^0+$/.test(revision)) return null;
    const resolved = git(root, ['rev-parse', '--verify', '--quiet', `${revision}^{commit}`]);
    if (resolved.status !== 0) return null;
  }
  const net = git(root, ['diff', '--name-only', '--no-renames', `${base}...${head}`]);
  const each = git(root, ['log', '--format=', '--name-only', '--no-renames', `${base}..${head}`]);
  if (net.status !== 0 || each.status !== 0) return null;
  const paths = [...new Set(`${net.stdout}\n${each.stdout}`.split('\n').filter((line) => line !== ''))];
  return isProseAndFramework(paths, readProse(root));
}

/**
 * Whether a pull request event creates the branch's environment. `prose` and
 * `proseBefore` are `pullRequestProse` answers for the head now and for the
 * head before a push; `null` is unknown. A prose pull request creates none; a
 * push creates it only when the pull request was prose (or cannot be told, as
 * after a force push) before it, since otherwise the environment exists. A push
 * also creates it when `cancelledCreate` says an earlier run's creation may have
 * been cancelled (FW-094). A draft's runs skip every job, so a push run that
 * starts after a draft was marked ready finds no run that created the environment
 * and creates it (FW-123). Marking a draft ready decides as a push does, with the
 * commit a green run of the pull request passed at as the head before: a draft's
 * pushes start no run, so no environment was created unless that run had code
 * (FW-103).
 * @param {{ branch: string, action: string, prose: boolean | null, proseBefore?: boolean | null, cancelledCreate?: boolean }} input
 * @returns {'run' | 'skipped'}
 */
export function createDecision({ branch, action, prose, proseBefore = null, cancelledCreate = false }) {
  if (branch !== 'filled' || prose === true) return 'skipped';
  if (action === 'opened' || action === 'reopened') return 'run';
  if (action === 'synchronize') return proseBefore !== false || cancelledCreate ? 'run' : 'skipped';
  if (action === 'ready_for_review') return proseBefore !== false ? 'run' : 'skipped';
  return 'skipped';
}

function classify(root, proseOnly) {
  const stages = {};
  for (const stage of STAGES) {
    if (stage === 'framework') stages[stage] = 'run';
    else if (proseOnly) stages[stage] = 'skipped';
    else if (existsSync(join(root, 'pipeline', `${stage}.sh`))) stages[stage] = 'run';
    else stages[stage] = 'empty';
  }
  return stages;
}

function readProse(root, revision) {
  return projectAt(root, revision).read('pipeline/prose.txt');
}

const CODE_STAGES = STAGES.filter((stage) => stage !== 'framework' && stage !== 'deploy');

/**
 * Narrows a plan when the tree about to be tested differs from `passed` only
 * in prose and framework files. The diff is two-dot (tree against tree), not
 * from the merge base, so a change the passed commit had and `head` dropped
 * still counts. It only ever turns stages into skips; `deploy` keeps its value.
 * On a push whose tree is exactly the passed one (an empty diff), `framework`
 * is skipped besides the code stages, whatever the plan ran: the framework
 * checks read prose, so any difference runs them, and on a pull request they
 * always run, because what they check depends on `origin/main`. Otherwise the
 * code stages are skipped only when the plan would run one. Returns the plan
 * unchanged, with a note on why, when the code differs or `passed` does not
 * resolve, and with no note when no code stage runs and the framework checks
 * stay.
 */
function applyPassed(root, outcome, { passed, head, event }) {
  const runsCode = CODE_STAGES.some((stage) => outcome.stages[stage] === 'run');
  if (!runsCode && event !== 'push') return outcome;
  const short = passed.slice(0, 7);
  const resolved = git(root, ['rev-parse', '--verify', '--quiet', `${passed}^{commit}`]);
  if (resolved.status !== 0) {
    if (!runsCode) return outcome;
    return { ...outcome, note: `plan: ${passed} does not resolve, so this is planned from the whole diff` };
  }
  const diff = git(root, ['diff', '--name-only', '--no-renames', passed, head]);
  if (diff.status !== 0) return { error: (diff.stderr || 'plan: git diff failed').trim() };
  const paths = diff.stdout.split('\n').filter((line) => line !== '');
  if (paths.length === 0 && event === 'push') {
    const stages = { ...outcome.stages, framework: 'skipped' };
    for (const stage of CODE_STAGES) stages[stage] = 'skipped';
    return {
      ...outcome,
      stages,
      passed: resolved.stdout.trim(),
      note: `plan: the files passed at ${short}, so the framework checks and the stages are skipped`,
    };
  }
  if (!runsCode) return outcome;
  if (paths.length > 0 && !isProseAndFramework(paths, readProse(root))) {
    return { ...outcome, note: `plan: code changed since ${short} passed, so this is planned from the whole diff` };
  }
  const stages = { ...outcome.stages };
  for (const stage of CODE_STAGES) stages[stage] = 'skipped';
  return {
    ...outcome,
    stages,
    passed: resolved.stdout.trim(),
    note: `plan: the code passed at ${short}, so the stages are skipped`,
  };
}

function planFromDiff(root, { base, head }) {
  if (base === undefined) return { stages: classify(root, false), reason: FULL_RUN.missingBase };
  if (/^0+$/.test(base)) return { stages: classify(root, false), reason: FULL_RUN.zeroBase };
  const resolved = git(root, ['rev-parse', '--verify', '--quiet', `${base}^{commit}`]);
  if (resolved.status !== 0) {
    return { stages: classify(root, false), reason: FULL_RUN.unresolvedBase };
  }
  const diff = git(root, ['diff', '--name-only', '--no-renames', `${base}...${head}`]);
  if (diff.status !== 0) return { error: (diff.stderr || 'plan: git diff failed').trim() };
  const paths = diff.stdout.split('\n').filter((line) => line !== '');
  if (paths.length === 0) return { stages: classify(root, false), reason: FULL_RUN.emptyDiff };
  return { stages: classify(root, isProseAndFramework(paths, readProse(root))), reason: null };
}

/** The project's list of which end-to-end tests a change to a file reaches (FW-153). */
export const REACH_LIST = 'pipeline/end-to-end-reach.txt';
const END_TO_END_TESTS = 'pipeline/end-to-end-tests.txt';

/**
 * The entries of a reach list, in order, and what is wrong with its lines. An entry is
 * one line: path patterns, `->`, then `all`, `none` or patterns of end-to-end tests,
 * separated by spaces. Blank lines and `#` lines are ignored.
 * @param {string} text
 * @returns {{ entries: { line: number, patterns: string[], reaches: 'all' | string[] }[], problems: string[] }}
 */
export function parseReach(text) {
  const entries = [];
  const problems = [];
  text.split('\n').forEach((raw, index) => {
    const content = raw.trim();
    if (content === '' || content.startsWith('#')) return;
    const line = index + 1;
    const words = content.split(/\s+/);
    const arrow = words.indexOf('->');
    const patterns = words.slice(0, Math.max(arrow, 0));
    const reaches = words.slice(arrow + 1);
    if (patterns.length === 0 || reaches.length === 0 || reaches.includes('->')) {
      problems.push(`${REACH_LIST}:${line} is not an entry: write path patterns, ->, then end-to-end tests, none or all`);
    } else if (reaches.length > 1 && reaches.some((word) => word === 'all' || word === 'none')) {
      problems.push(`${REACH_LIST}:${line} mixes all or none with other words: each stands alone after ->`);
    } else {
      const whole = { all: 'all', none: [] }[reaches[0]];
      entries.push({ line, patterns, reaches: whole ?? reaches });
    }
  });
  return { entries, problems };
}

/** The project's files: what git tracks where `root` is a checkout's top level, else what is on disk. */
function projectFiles(root) {
  const top = git(root, ['rev-parse', '--show-toplevel']);
  if (top.status === 0 && realpathSync(top.stdout.trim()) === realpathSync(root)) {
    return git(root, ['ls-files', '-z']).stdout.split('\0').filter((path) => path !== '');
  }
  return filesUnder(root).filter((path) => !/(^|\/)(node_modules|\.git)\//.test(path));
}

/**
 * The project's reach list read against its files, both as they stood at `revision` when
 * one is given, or null when it keeps none. Each entry says whether it matches a path, and
 * the tests it reaches by name.
 */
function readReach(root, revision) {
  const project = projectAt(root, revision);
  const text = project.read(REACH_LIST);
  if (text === null) return null;
  const { entries: parsed, problems } = parseReach(text);
  const files = project.files();
  const stageOf = testStages(project);
  const isTest = (file) => stageOf(file) === 'end-to-end';
  const tests = files.filter(isTest);
  if (parsed.length === 0 && problems.length === 0) problems.push(`${REACH_LIST} has no entry`);
  if (tests.length === 0) {
    problems.push(`${END_TO_END_TESTS} lists no file of the project, so ${REACH_LIST} cannot tell which files are end-to-end tests`);
  }
  const entries = parsed.map(({ line, patterns, reaches }) => {
    const matchers = patterns.map(patternMatcher);
    matchers.forEach((matches, index) => {
      if (!files.some(matches)) problems.push(`${REACH_LIST}:${line}: ${patterns[index]} matches no file`);
    });
    const reached = new Set();
    if (reaches !== 'all' && tests.length > 0) {
      for (const pattern of reaches) {
        const matches = patternMatcher(pattern);
        const found = tests.filter(matches);
        for (const test of found) reached.add(test);
        if (found.length > 0) continue;
        problems.push(files.some(matches)
          ? `${REACH_LIST}:${line}: ${pattern} is not a test ${END_TO_END_TESTS} lists`
          : `${REACH_LIST}:${line}: ${pattern} names no end-to-end test that exists`);
      }
    }
    return { line, all: reaches === 'all', tests: reached, matches: (file) => matchers.some((matches) => matches(file)) };
  });
  return { entries, problems, files: new Set(files), tests, isTest };
}

/**
 * What is wrong with the project's reach list, one line each: a line that is no entry, a
 * pattern no file matches, a test that does not exist or is no end-to-end test. Empty for
 * a project without the list. The installed guard end-to-end-reach fails on any of them.
 * @param {string} root
 * @returns {string[]}
 */
export function reachFindings(root) {
  return readReach(root)?.problems ?? [];
}

/** The files `base...head` changes, a renamed one under both names, or null when git cannot say. */
function changedPaths(root, base, head) {
  if (!base || /^0+$/.test(base)) return null;
  const diff = git(root, ['diff', '--name-only', '-z', '--no-renames', `${base}...${head}`, '--']);
  return diff.status === 0 ? diff.stdout.split('\0').filter((path) => path !== '') : null;
}

/**
 * The end-to-end tests the change `base...head` reaches, by the project's reach list, or
 * null when it keeps none. A changed end-to-end test is always one of them, and for every
 * file the first entry that matches it adds what it reaches; prose and framework files
 * that are no test are left out. `all` when anything is unsure (`unmatched` names the
 * files no entry matches, `why` any other reason) and when the tests reached are all there
 * are. `unknown` says the changed files could not be told at all. With `at`, the list, the
 * tests and the prose list are those of that commit rather than the checkout's.
 * @param {string} root
 * @param {{ base?: string, head?: string, at?: string }} revisions
 * @returns {{ all: boolean, tests: string[], total: number, unmatched: string[], why?: string, unknown?: boolean } | null}
 */
export function reachedTests(root, { base, head = 'HEAD', at }) {
  const reach = readReach(root, at);
  if (!reach) return null;
  const total = reach.tests.length;
  const every = (rest) => ({ all: true, tests: reach.tests, total, unmatched: [], ...rest });
  if (reach.problems.length > 0) return every({ why: `the list has a problem: ${reach.problems[0]}` });
  const paths = changedPaths(root, base, head);
  if (!paths || paths.length === 0) return every({ why: 'the changed files could not be told', unknown: true });
  const prose = readProse(root, at);
  const reached = new Set();
  const unmatched = [];
  let why;
  for (const path of paths) {
    const isTest = reach.isTest(path);
    if (isTest && reach.files.has(path)) reached.add(path);
    if (!isTest && (matchesFramework(path) || matchesProse(path, prose))) continue;
    const entry = reach.entries.find(({ matches }) => matches(path));
    if (entry?.all) why ??= `${path} reaches all of them (line ${entry.line} of the list)`;
    else if (entry) for (const test of entry.tests) reached.add(test);
    else if (!isTest) unmatched.push(path);
  }
  if (why || unmatched.length > 0) return every({ unmatched, why });
  if (reached.size === total) return every({ why: 'the change reaches each of them' });
  return { all: false, tests: [...reached].sort(), total, unmatched };
}

/** A name from the project as a Markdown code span: a pull request writes its own, so nothing in it may close the span. */
const codeSpan = (name) => `\`${name.replace(/[`\r\n]/g, '?')}\``;

/**
 * How far back along the main branch owedTests looks for a run that passed. Each commit on
 * the way costs about seven requests to GitHub.
 */
export const OWED_COMMITS = 30;

const END_TO_END_JOB = /(^|\/ )end-to-end(-main)?$/;
const PULL_REQUEST_JOB = /(^|\/ )end-to-end(-deployed)?$/;

/** Whether the project plans what its main branch owes: it keeps the list and has the stage. */
const plansOwed = (project) => project.read(REACH_LIST) !== null && project.read('pipeline/end-to-end.sh') !== null;

/**
 * How the pipeline's push run on one commit of the main branch left the end-to-end tests:
 * `settled` when its end-to-end job passed, or when none started and the gate passed in a
 * project that kept the list then, since the plan found nothing owed. The job's own result
 * is read before the gate's: a run waiting for that job starts while the gate is still to
 * come. Otherwise `state` is `failed`, `unfinished`, or `not run` for a run that is missing,
 * was cancelled before its turn, or stopped before the tests.
 *
 * `every` says why every test is owed whatever the merges left out, because which tests the
 * run was given, and which of them failed, is not kept: its job started and did not pass, it
 * was started again after an attempt this does not see, or, for any commit but `head`, it may
 * still fail.
 * @returns {{ settled?: boolean, state?: string, every?: string, run?: string, error?: string, permission?: string }}
 */
function mainBranchRun(root, github, commit, head) {
  const listed = github.runs(`event=push&head_sha=${commit}`);
  if (listed.error) return listed;
  const run = listed.runs[0];
  if (!run) return { settled: false, state: 'not run' };
  const answer = github.jobsOf(run);
  if (answer.error) return answer;
  const jobs = answer.jobs.filter((job) => END_TO_END_JOB.test(String(job.name)));
  const ran = jobs.filter((job) => job.conclusion !== 'skipped');
  const settled = ran.some((job) => job.conclusion === 'success')
    || (ran.length === 0 && gateIsGreen(answer.jobs) && plansOwed(projectAt(root, commit)));
  if (settled) return { settled, run: run.html_url };
  const failed = ran.some((job) => job.conclusion === 'failure' || job.conclusion === 'timed_out');
  // A job replaced or cancelled while it waited has no step.
  const cutShort = ran.some((job) => job.conclusion === 'cancelled' && (job.steps ?? []).length > 0);
  // GitHub lists a job only once those it needs have ended; both are listed when none will run.
  const over = run.status === 'completed' || (ran.length === 0 && jobs.some((job) => String(job.name).endsWith('-main')));
  const state = (failed && 'failed') || (!over && 'unfinished') || 'not run';
  const which = `the run on ${commit.slice(0, 7)}`;
  const every = (failed && `${which} failed`)
    || (cutShort && `${which} was cancelled while its tests ran`)
    || (run.run_attempt > 1 && `${which} was started again`)
    || (!over && commit !== head && `${which} has not finished`)
    || undefined;
  return { settled, state, every, run: run.html_url };
}

/**
 * The run of the pull request's branch GitHub shows in which the end-to-end tests passed on
 * the code of `passed`: at that commit, or at one that differs from it in prose and framework
 * files alone, since a later run then skips them. A pull request of prose on top of another
 * branch's code has none, though its gate is green. A run whose jobs cannot be read is passed
 * over, as in firstGreenRun.
 * @returns {{ at?: string, error?: string, permission?: string }} `at` is that run's commit
 */
function pullRequestRanTests(root, github, { commit: passed, branch, from }, prose) {
  const listed = github.runs(`event=pull_request&branch=${encodeURIComponent(branch)}`);
  if (listed.error) return listed;
  let unread = {};
  for (const run of runsFromRepository(listed.runs, from)) {
    if (!hasCommit(root, run.head_sha) || holdsSameCode(root, run.head_sha, passed, prose) !== true) continue;
    const answer = github.jobsOf(run);
    if (answer.error) {
      if (!unread.error) unread = answer;
    } else if (answer.jobs.some((job) => PULL_REQUEST_JOB.test(String(job.name)) && job.conclusion === 'success')) return { at: run.head_sha };
  }
  return unread;
}

/** Whether two commits differ in prose and framework files alone, or not at all; null when git cannot compare them. */
function holdsSameCode(root, one, other, prose) {
  const diff = git(root, ['diff', '--name-only', '-z', '--no-renames', one, other, '--']);
  if (diff.status !== 0) return null;
  const paths = diff.stdout.split('\0').filter((path) => path !== '');
  return paths.length === 0 || isProseAndFramework(paths, prose);
}

/** Whether git has the commit, fetched when it does not: GitHub serves a deleted branch's commits. */
function hasCommit(root, commit) {
  const known = () => git(root, ['rev-parse', '--verify', '--quiet', `${commit}^{commit}`]).status === 0;
  if (!known()) git(root, ['fetch', '--no-tags', '--quiet', 'origin', commit]);
  return known();
}

/**
 * The end-to-end tests one merge added to what the main branch owes: those its pull request
 * did not run, by its own change and by the list as it stood at the merge, and none for a
 * change of prose and framework files alone. `every` with `why` when that cannot be told, or
 * when no pull request ran the merged code or its tests. Null for a commit that landed with a later one of
 * `later`, as all but the last of a rebase merge do: the pull request is counted there. Such
 * a commit has no run of its own, nor has any between them.
 * @returns {{ every?: boolean, tests?: string[], why?: string, error?: string, permission?: string } | null}
 */
function addedByMerge(root, github, commit, later) {
  const short = (hash) => String(hash).slice(0, 7);
  const every = (why) => ({ every: true, why });
  const merge = github.passedMerge(commit);
  if (merge.error) return merge;
  const ownMerge = merge.pulls.some((pull) => pull.merge_commit_sha === commit);
  if (!ownMerge && merge.pulls.some((pull) => later.has(pull.merge_commit_sha))) return null;
  const prose = readProse(root, commit);
  /** Whether the change from the merge's parent to `head` holds no code; a pull request's is judged whole. */
  const noCode = (head) => {
    const paths = changedPaths(root, `${commit}^1`, head) ?? [];
    return paths.length > 0 && isProseAndFramework(paths, prose);
  };
  if (!merge.commit) return !merge.number && noCode(commit) ? { tests: [] } : every(merge.why);
  const { commit: passed, number } = merge;
  // Its parent is then the branch's own commit before it, not where the pull request started.
  if (passed === commit) return every(`${short(commit)} was pushed as pull request #${number} had it, not merged`);
  if (!hasCommit(root, passed)) return every(`${short(passed)}, where pull request #${number} passed, could not be fetched`);
  const same = holdsSameCode(root, passed, commit, prose);
  if (same === null) return every(`git cannot compare ${short(passed)} with ${short(commit)}`);
  if (!same) return every(`${short(commit)} holds other code than pull request #${number} passed with`);
  if (noCode(passed)) return { tests: [] };
  const unknown = `which tests pull request #${number} ran could not be told`;
  let reached = reachedTests(root, { base: `${commit}^1`, head: passed, at: commit });
  if (reached.unknown) return every(unknown);
  if (reached.all || reached.tests.length > 0) {
    const proof = pullRequestRanTests(root, github, merge, prose);
    if (proof.error) return proof;
    if (!proof.at) return every(`no run of pull request #${number} is found in which its end-to-end tests passed on the code it merged`);
    // That run chose its tests by its own commit, which may be older than the one that merged.
    reached = reachedTests(root, { base: `${commit}^1`, head: proof.at, at: proof.at });
    if (!reached || reached.unknown) return every(unknown);
  }
  if (reached.all) return { tests: [] };
  const ran = new Set(reached.tests);
  return { tests: readReach(root, commit).tests.filter((test) => !ran.has(test)) };
}

/**
 * The end-to-end tests the main branch owes at `head`: those the pull requests merged since
 * its last run that passed did not run, each judged as addedByMerge does, and still there at
 * `head`; or every test, when a run since then failed or may still fail. Null in a
 * project without the list. Worked out from the commits and from GitHub's record of runs
 * each time, so there is nothing to keep: only a run that passed settles anything. `all` with `why` when every
 * test is owed; `unknown` as well when that is only because GitHub or git could not say, or
 * no run that passed is within OWED_COMMITS commits.
 *
 * `commits` lists, newest first, each commit since the run that passed (`since`), with what
 * it added and its own run's `state`, as mainBranchRun gives it: a release step reads
 * from it whether an owed test failed or has not run yet.
 * @param {string} root
 * @param {{ head?: string, repository?: string }} [options] `repository` as owner/name;
 *   outside GitHub Actions `{owner}/{repo}` has gh fill it in from the checkout's origin
 * @returns {{ all: boolean, tests: string[], total: number, why?: string, unknown?: boolean, permission?: string, since?: string,
 *   commits: { commit: string, state: string, run?: string, every?: boolean, tests?: string[], why?: string }[] } | null}
 */
export function owedTests(root, { head = 'HEAD', repository = process.env.GITHUB_REPOSITORY } = {}) {
  const reach = readReach(root, head);
  if (!reach) return null;
  const { tests } = reach;
  const total = tests.length;
  const commits = [];
  const unsure = (why, permission) => ({ all: true, tests, total, why, unknown: true, permission, commits });
  if (total === 0) return unsure(reach.problems[0]);
  if (!repository) return unsure('GITHUB_REPOSITORY is not set, so GitHub cannot be asked');
  const history = git(root, ['rev-list', '--first-parent', `--max-count=${OWED_COMMITS}`, head, '--']);
  if (history.status !== 0) return unsure('git cannot list the commits of the main branch');
  const github = workflowOnGitHub(repository, MAIN_WORKFLOW);
  const later = new Set();
  let since;
  const [newest, ...before] = history.stdout.split('\n').filter((line) => line !== '');
  for (const commit of [newest, ...before]) {
    const own = mainBranchRun(root, github, commit, newest);
    if (own.error) return unsure(own.error, own.permission);
    if (own.settled) {
      since = commit;
      break;
    }
    if (!plansOwed(projectAt(root, commit))) return unsure(`${commit.slice(0, 7)} did not keep ${REACH_LIST}, and no run since has passed`);
    // A push has one run, on its last commit, so a later pull request did not land this one.
    if (own.run !== undefined) later.clear();
    const added = own.every
      ? { every: true, why: own.every }
      : addedByMerge(root, github, commit, later);
    if (added?.error) return unsure(added.error, added.permission);
    later.add(commit);
    if (added) commits.push({ commit, state: own.state, run: own.run, ...added });
  }
  if (since === undefined) return unsure(`no run of the main branch that passed was found in its last ${OWED_COMMITS} commits`);
  const whole = commits.find(({ every }) => every);
  const named = new Set(commits.flatMap((entry) => entry.tests ?? []));
  const owed = whole ? tests : tests.filter((test) => named.has(test));
  const all = whole !== undefined || (total > 0 && owed.length === total);
  return { all, tests: owed, total, why: whole?.why ?? (all ? 'each of them is owed' : undefined), since, commits };
}

/** What owedTests found, as one Markdown paragraph. */
function owedParagraph(owed) {
  const passed = codeSpan(String(owed.since).slice(0, 7));
  if (owed.all) return `**Every end-to-end test runs on the main branch:** ${owed.why.replace(/[`\r\n]/g, '?')}.`;
  if (owed.tests.length === 0) return `**No end-to-end test is owed on the main branch:** the merges since ${passed} passed left none to run.`;
  return `**End-to-end tests the main branch owes**, ${owed.tests.length} of ${owed.total}, which the pull requests merged since ${passed} passed did not run: ${owed.tests.map(codeSpan).join(', ')}.`;
}

/**
 * What a pull request's plan says of the end-to-end tests it chose, as one Markdown
 * paragraph: the tests, and the files no entry matches.
 */
function reachParagraph(reached) {
  const names = (paths) => paths.map(codeSpan).join(', ');
  if (reached.all) {
    const reasons = reached.unmatched.length > 0 ? [`no entry of ${REACH_LIST} matches ${names(reached.unmatched)}`] : [];
    if (reached.why) reasons.push(reached.why.replace(/[`\r\n]/g, '?'));
    return `**Every end-to-end test runs:** ${reasons.join('; ')}.`;
  }
  if (reached.tests.length === 0) {
    return `**No end-to-end test runs:** the change reaches none, by ${REACH_LIST}, and nothing is deployed for them. The main branch runs them after the merge.`;
  }
  return `**End-to-end tests this change reaches**, ${reached.tests.length} of ${reached.total}, by ${REACH_LIST}: ${names(reached.tests)}. The main branch runs the others after the merge.`;
}

/**
 * Six stage values for the diff `base...head` in `root`. `reason` is the one
 * stderr line when the result is a full run because the base is missing, all
 * zeros, unresolved, or the diff is empty. With `passed` (a commit whose code
 * already passed) the code stages are skipped when only prose and framework
 * files differ from it; with `event` `push` and a tree identical to it, the
 * framework checks are skipped too. `passed` in the result is then its full
 * hash, and `note` says what was decided either way.
 *
 * Where the project keeps a reach list and the end-to-end stage would run, a pull
 * request's plan carries `reached`, the tests its change reaches, and the stage is `none`
 * when there are none. With `otherBase`, for a pull request into a branch that is not the
 * main one, that is every test: it may land on the main branch with no new run, and is then
 * judged as if it had always been meant for it. A push there runs the stage whenever a test
 * is owed (owedTests), whatever the push itself changed: the run before it may have failed.
 * `owed` then says what, or is `true` when the push plans the whole stage anyway; the job
 * asks again when it starts, because an earlier run may have settled some of them by then.
 * @param {string} root
 * @param {{ base?: string, head?: string, passed?: string, event?: string, otherBase?: boolean }} [options]
 * @returns {{ stages?: Record<string, string>, reason?: string | null, passed?: string, note?: string, reached?: object, owed?: object | true, error?: string }}
 */
export function planStages(root, { base, head = 'HEAD', passed, event, otherBase = false } = {}) {
  const whole = planFromDiff(root, { base, head });
  if (whole.error) return whole;
  const outcome = passed === undefined ? whole : applyPassed(root, whole, { passed, head, event });
  if (outcome.error) return outcome;
  const runs = outcome.stages['end-to-end'] === 'run';
  if (event === 'push') {
    if (!plansOwed(projectAt(root, head))) return outcome;
    if (runs) return { ...outcome, owed: true };
    const owed = owedTests(root, { head });
    if (!owed.all && owed.tests.length === 0) return outcome;
    return { ...outcome, stages: { ...outcome.stages, 'end-to-end': 'run' }, owed };
  }
  if (event !== 'pull_request' || whole.stages['end-to-end'] !== 'run') return outcome;
  const chosen = reachedTests(root, { base, head });
  if (!chosen) return outcome;
  const reached = otherBase && !chosen.all
    ? { ...chosen, all: true, unmatched: [], why: 'the pull request merges into another branch than the main one' }
    : chosen;
  if (!reached.all && reached.tests.length === 0) return { ...outcome, stages: { ...outcome.stages, 'end-to-end': 'none' }, reached };
  return runs ? { ...outcome, reached } : outcome;
}

/**
 * Where the end-to-end stage runs: `environment` when the branch slot is filled
 * and the stage is planned to run on a pull request, so it tests the commit
 * deployed to the branch's environment, or on a push in a project that keeps a
 * reach list (`reach`), so the main branch's run tests the merged commit in the
 * environment END_TO_END_MAIN names; otherwise `runner`, beside the other stages.
 * @param {{ stages: Record<string, string>, branch: string, event: string, reach?: boolean }} input
 * @returns {'environment' | 'runner'}
 */
export function endToEndOn({ stages, branch, event, reach = false }) {
  if (branch !== 'filled' || stages['end-to-end'] !== 'run') return 'runner';
  return event === 'pull_request' || (event === 'push' && reach) ? 'environment' : 'runner';
}

/**
 * The name the main branch's end-to-end run gives the branch scripts in place of a
 * branch. Fixed, because a main branch may be called what a permanent environment is
 * (production, development), which the slot refuses; no pull request names it, so the
 * sweep keeps it.
 */
export const END_TO_END_MAIN = 'end-to-end-main';

/**
 * The results the gate decides on. Where the plan says `end-to-end-on=environment`,
 * `end-to-end-deployed`, the result of the job that tested a deployed commit, stands in
 * for the end-to-end stage's; otherwise the results are returned unchanged.
 * @param {Record<string, string>} plan
 * @param {Record<string, string>} results
 * @returns {Record<string, string>}
 */
function stageResults(plan, results) {
  if (plan['end-to-end-on'] !== 'environment') return results;
  return { ...results, 'end-to-end': results['end-to-end-deployed'] };
}

/**
 * Stages that block a deploy: a failure or a cancellation, or a stage that was
 * planned to run and finished as anything other than success. A stage GitHub
 * skipped because an earlier one failed is in that second group.
 * @param {Record<string, string>} plan
 * @param {Record<string, string>} results
 * @returns {string[]}
 */
function stagesThatDidNotPass(plan, results) {
  return BEFORE_DEPLOY.filter((stage) => {
    const result = results[stage];
    if (result === 'failure' || result === 'cancelled') return true;
    return plan[stage] === 'run' && result !== 'success';
  });
}

/**
 * Plan file names from the gate's `review-record=<names>` argument: the plans the
 * framework step found with a handover report and no review record. Absent or empty
 * is none.
 * @param {Record<string, string>} results
 * @returns {string[]}
 */
function missingRecords(results) {
  const value = results['review-record'];
  return typeof value === 'string' ? value.split(/\s+/).filter((name) => name !== '') : [];
}

/** Why the gate holds: the stages that did not pass, then the plans with no review record. */
function holdReasons(plan, results) {
  const reasons = [];
  const failed = stagesThatDidNotPass(plan, results);
  if (failed.length > 0) reasons.push(`${failed.join(', ')} did not pass`);
  const missing = missingRecords(results);
  if (missing.length > 0) reasons.push(`no review record in ${missing.join(', ')}`);
  return reasons.join('; ');
}

/**
 * `run`, `held`, `empty` or `skipped`. Held wins over everything. On a pull
 * request, a plan carrying `passed` (the same code already passed, and the
 * branch's environment holds it) skips, as does prose and framework alone; a filled branch slot
 * runs; otherwise the pull request skips. `branch` defaults to `empty`, so
 * a caller that does not know about the slot decides as before. A push
 * ignores the slot and uses the deploy's own planned value. Where the plan
 * says `end-to-end-on=environment`, `results['end-to-end-deployed']` is the
 * end-to-end stage's result, and a pull request that is not held skips: that
 * job already deployed the commit. A pull request whose change reaches no end-to-end
 * test (`end-to-end=none`) skips too: nothing is deployed for tests that do not run. A non-empty `results['review-record']` holds too,
 * whatever the stages did: a plan with a handover report has no review record yet.
 * @param {{
 *   plan: Record<string, string>,
 *   results: Record<string, string>,
 *   event: string,
 *   branch?: 'filled' | 'empty',
 * }} input
 * @returns {'run' | 'held' | 'empty' | 'skipped'}
 */
export function gateDecision({ plan, results: rawResults, event, branch = 'empty' }) {
  const results = stageResults(plan, rawResults);
  if (stagesThatDidNotPass(plan, results).length > 0) return 'held';
  if (missingRecords(results).length > 0) return 'held';
  if (event === 'pull_request') {
    if (plan['end-to-end-on'] === 'environment' || plan['end-to-end'] === 'none') return 'skipped';
    if (plan.passed) return 'skipped';
    if (plan.deploy === 'skipped') return 'skipped';
    if (branch === 'filled') return 'run';
    return 'skipped';
  }
  return plan.deploy;
}

function plannedCell(stage, plan, results) {
  const planned = plan[stage];
  if (planned === 'none') return 'none — the change reaches no end-to-end test';
  if (planned === 'skipped' && plan.passed && stage === 'framework') {
    return `skipped — the same files passed at \`${plan.passed.slice(0, 7)}\``;
  }
  if (planned === 'skipped' && plan.passed) {
    return `skipped — the same code passed at \`${plan.passed.slice(0, 7)}\``;
  }
  if (planned === 'skipped') return 'skipped — only prose and framework files changed';
  if (planned === 'empty') return `empty — no pipeline/${stage}.sh`;
  const result = results[stage];
  if (result === 'success') return 'run — passed';
  if (result === 'failure') return 'run — failed';
  if (result === 'cancelled') return 'run — cancelled';
  return 'not run — an earlier stage failed';
}

function deployCell(plan, rawResults, event, branch = 'empty') {
  const results = stageResults(plan, rawResults);
  const decision = gateDecision({ plan, results: rawResults, event, branch });
  if (decision === 'held') {
    return `held — ${holdReasons(plan, results)}`;
  }
  if (event === 'pull_request') {
    if (plan['end-to-end-on'] === 'environment') {
      return "skipped — the end-to-end stage deployed this commit to the branch's environment";
    }
    if (plan['end-to-end'] === 'none' && branch === 'filled') {
      return "skipped — the change reaches no end-to-end test, so nothing is deployed to the branch's environment";
    }
    if (plan.passed) {
      return `skipped — the same code passed at \`${plan.passed.slice(0, 7)}\`, and the environment has it`;
    }
    if (plan.deploy === 'skipped') return 'skipped — only prose and framework files changed';
    if (branch === 'filled') return "will run — to the branch's environment";
    return 'skipped — no pipeline/branch/';
  }
  if (plan.deploy === 'empty') return 'empty';
  if (plan.deploy === 'skipped') return 'skipped — only prose and framework files changed';
  return 'will run';
}

/**
 * One Markdown row per stage, deploy included. The second column starts with
 * the phrase for what happened to that stage.
 * @param {{
 *   plan: Record<string, string>,
 *   results: Record<string, string>,
 *   event: string,
 *   branch?: 'filled' | 'empty',
 * }} input
 * @returns {string}
 */
export function summaryTable({ plan, results: rawResults, event, branch = 'empty' }) {
  const results = stageResults(plan, rawResults);
  const rows = STAGES.map((stage) => {
    const cell = stage === 'deploy'
      ? deployCell(plan, rawResults, event, branch)
      : plannedCell(stage, plan, results);
    return `| ${stage} | ${cell} |`;
  });
  const table = ['| Stage | Result |', '| --- | --- |', ...rows, ''].join('\n');
  const notes = missingRecords(results).map((name) => `**No review record:** \`docs/superpowers/plans/${name}\` has a handover report and no review record. The code stages ran; this run fails until the record is written.\n\n`);
  return notes.length > 0 ? `${table}\n${notes.join('')}` : table;
}

function parsePlanArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--cancelled-create' || arg === '--other-base') {
      opts[arg.slice(2)] = true;
      continue;
    }
    if (!['--base', '--head', '--passed', '--event', '--action', '--before', '--summary'].includes(arg)) {
      return { error: `plan: unknown argument ${arg}` };
    }
    const value = argv[i + 1];
    if ((arg === '--action' || arg === '--before') && (value === undefined || value === '')) {
      return { error: `plan: ${arg} needs a value` };
    }
    if (arg === '--event' && (value === undefined || value === '')) {
      return { error: 'plan: --event needs push or pull_request' };
    }
    if (arg === '--summary' && (value === undefined || value === '')) return { error: 'plan: --summary needs a file' };
    if (value === undefined) return { error: `plan: ${arg} needs a revision` };
    opts[arg.slice(2)] = value;
    i += 1;
  }
  if (opts.action !== undefined && opts.event !== 'pull_request') {
    return { error: 'plan: --action needs --event pull_request' };
  }
  if (opts.before !== undefined && opts.action !== 'synchronize') {
    return { error: 'plan: --before is for --action synchronize' };
  }
  if (opts['other-base'] && opts.event !== 'pull_request') {
    return { error: 'plan: --other-base needs --event pull_request' };
  }
  if (opts['cancelled-create'] && opts.action !== 'synchronize') {
    return { error: 'plan: --cancelled-create is for --action synchronize' };
  }
  return { opts };
}

/**
 * Branch names on `origin`, or null when this repository has no origin.
 * False when origin is configured and listing it fails.
 * @param {string} root
 * @returns {string[] | null | false}
 */
function originBranches(root) {
  const remote = git(root, ['remote', 'get-url', 'origin']);
  if (remote.status !== 0) return null;
  const listed = git(root, ['ls-remote', '--heads', 'origin']);
  if (listed.status !== 0) {
    process.stderr.write(`environment: could not list branches on origin\n${listed.stderr ?? ''}`);
    return false;
  }
  const names = [];
  for (const line of listed.stdout.split('\n')) {
    if (line === '') continue;
    const ref = line.slice(line.indexOf('\t') + 1);
    if (ref.startsWith('refs/heads/')) names.push(ref.slice('refs/heads/'.length));
  }
  return names;
}

/**
 * The label `branch create --if-open` puts on a pull request before it creates the
 * environment. The closing event's payload carries it, so the workflow starts the
 * job that removes an environment only for a pull request that has one.
 */
export const ENVIRONMENT_LABEL = 'tropis-environment';

const BRANCH_ACTIONS = ['create', 'deploy', 'remove'];

/**
 * How often `branch remove` and `branch sweep` run remove.sh for one environment
 * before reporting it not removed, and the seconds between attempts. remove.sh must
 * succeed when run again, so a retry is safe. `TROPIS_REMOVE_RETRY_SECONDS`, a whole
 * number, replaces the wait: the guard sets it to 0.
 */
export const REMOVE_ATTEMPTS = 3;
export const REMOVE_RETRY_SECONDS = 30;

/** The run-summary paragraph for a filled slot without list.sh; the workflow's plan job writes the same words. */
const NO_LIST_SUMMARY = '**No environment was swept.** pipeline/branch/ has no list.sh, so an environment whose removal failed, or whose pull request closed in merge conflict, stays. Copy .tropis/templates/branch-list.sh to pipeline/branch/list.sh and fill it.';
const STAGING_SCRIPTS = ['reset.sh', 'deploy.sh'];

/** Every file under dir, as paths relative to it, in sorted order. */
function filesUnder(dir, prefix = '') {
  const found = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...filesUnder(dir, rel));
    else if (entry.isFile()) found.push(rel);
  }
  return found.sort();
}

/**
 * `filled` when `pipeline/staging/` has reset and deploy. `empty` when it has
 * neither. One without the other is an error naming the missing script, the
 * same shape as `branchSlot`. A project still on the layout this replaced is
 * refused rather than read as empty: the old folder, or a script reading the
 * old variable, would otherwise deploy nothing and say nothing.
 * @param {string} root
 * @returns {{ slot?: 'filled' | 'empty', error?: string }}
 */
export function stagingSlot(root) {
  if (existsSync(join(root, 'pipeline', 'candidate'))) {
    return {
      error: 'staging: pipeline/candidate/ is the old name of pipeline/staging/ — run git mv pipeline/candidate pipeline/staging',
    };
  }
  const dir = join(root, 'pipeline', 'staging');
  if (existsSync(dir)) {
    const stale = filesUnder(dir)
      .find((rel) => readFileSync(join(dir, rel), 'utf8').includes('TROPIS_CANDIDATE'));
    if (stale) {
      return { error: `staging: pipeline/staging/${stale} reads TROPIS_CANDIDATE, now TROPIS_STAGING_COMMIT` };
    }
  }
  const missing = STAGING_SCRIPTS.filter((name) => !existsSync(join(dir, name)));
  if (missing.length === STAGING_SCRIPTS.length) return { slot: 'empty' };
  if (missing.length === 0) return { slot: 'filled' };
  return { error: `staging: pipeline/staging/ is missing ${missing.join(', ')}` };
}

/**
 * The summary every deploy to staging writes. `byHand` null means the deploy
 * did not finish, so lines it may have written are left out.
 * `candidate` null means the staging slot is empty and nothing was tagged.
 * @param {{ hash: string, candidate: string | null, reset: string, deploy: string, byHand: string[] | null }} outcome
 * @returns {string}
 */
export function stagingSummary({ hash, candidate, reset, deploy, byHand }) {
  const lines = [
    '### Deploy to staging',
    '',
    `- Commit: \`${hash}\``,
    ...(candidate == null ? [] : [`- Candidate: \`${candidate}\``]),
    `- Reset: ${reset}`,
    `- Deploy: ${deploy}`,
  ];
  if (byHand == null) lines.push('- By hand: not known — the deploy did not finish');
  else if (byHand.length === 0) lines.push('- By hand: nothing, as deploy.sh reported');
  else {
    lines.push('- By hand:');
    for (const line of byHand) lines.push(`  - ${line}`);
  }
  lines.push('');
  return lines.join('\n');
}

/**
 * The summary goes to stdout always, where /release reads it from the run's log,
 * and to the summary file too when one is given.
 */
function writeStagingSummary(summary, text) {
  if (summary) appendFileSync(summary, text);
  process.stdout.write(text);
}

function headHash(root) {
  const result = git(root, ['rev-parse', 'HEAD']);
  if (result.status !== 0) return null;
  return result.stdout.trim();
}

const RELEASE_TAG = /^v\d+\.\d+\.\d+$/;

/**
 * Production's version: the highest tag of the form vX.Y.Z by version order. Any other
 * tag, such as v1.1.0-rc.1, is not a release. `''` when there is none, null when git fails.
 */
function highestReleaseTag(root) {
  const listed = git(root, ['tag', '--list', 'v*', '--sort=-v:refname']);
  if (listed.status !== 0) return null;
  return listed.stdout.split('\n').find((line) => RELEASE_TAG.test(line)) ?? '';
}

function byHandLines(text) {
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines;
}

/**
 * Writes the tag's files into dir. The archive goes through a file, never a spawn
 * buffer: spawnSync's default maxBuffer is 1 MiB, and a real project's tag archives
 * to more than that, which fails with ENOBUFS and no exit status.
 */
function extractTag(root, tag, dir) {
  const tarPath = join(dir, '.tropis-production.tar');
  const archive = spawnSync('git', ['-C', root, 'archive', '-o', tarPath, tag]);
  if ((archive.status ?? 1) !== 0) return false;
  const extracted = spawnSync('tar', ['-xf', tarPath, '-C', dir]);
  rmSync(tarPath, { force: true });
  return (extracted.status ?? 1) === 0;
}

/** Runs reset.sh against the tag's files. The directory is removed either way. */
function stagingReset(root, env, tag) {
  const dir = mkdtempSync(join(tmpdir(), 'tropis-staging-'));
  try {
    if (!extractTag(root, tag, dir)) {
      process.stderr.write('staging: could not read the production tag\n');
      return { status: 1, failed: 'extract' };
    }
    const status = runScript(root, join(root, 'pipeline', 'staging', 'reset.sh'), {
      ...env,
      TROPIS_PRODUCTION_TAG: tag,
      TROPIS_PRODUCTION_DIR: dir,
    });
    return { status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Runs deploy.sh. By-hand lines count only when it exits 0. */
function stagingDeployScript(root, env) {
  const dir = mkdtempSync(join(tmpdir(), 'tropis-by-hand-'));
  const byHandPath = join(dir, 'by-hand.txt');
  writeFileSync(byHandPath, '');
  try {
    const status = runScript(root, join(root, 'pipeline', 'staging', 'deploy.sh'), {
      ...env,
      TROPIS_BY_HAND: byHandPath,
    });
    const byHand = status === 0 ? byHandLines(readFileSync(byHandPath, 'utf8')) : null;
    return { status, byHand };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function deployToStaging(root, summary) {
  const hash = headHash(root);
  if (!hash) {
    process.stderr.write('staging: the checkout has no commit\n');
    return 1;
  }
  const slot = stagingSlot(root);
  if (slot.error) {
    process.stderr.write(`${slot.error}\n`);
    return 1;
  }
  if (slot.slot === 'empty') {
    process.stdout.write('staging: empty — no pipeline/staging/, so nothing was deployed to staging\n');
    writeStagingSummary(summary, stagingSummary({
      hash,
      candidate: null,
      reset: 'not run — no pipeline/staging/',
      deploy: 'not run — no pipeline/staging/',
      byHand: null,
    }));
    return 0;
  }
  const { candidateAt } = await import('./release-candidate.mjs');
  const candidate = candidateAt(root);
  if (candidate === null) {
    process.stderr.write(`staging: ${hash} carries no candidate tag — run pipeline.mjs staging tag <X.Y.Z> first\n`);
    return 1;
  }
  warnNoList(root);
  const env = stageEnv(root, 'staging');
  if (!env) return 1;
  env.TROPIS_STAGING_COMMIT = hash;
  env.TROPIS_STAGING_VERSION = candidate.slice(1);
  const tag = highestReleaseTag(root);
  if (tag === null) {
    process.stderr.write('staging: could not list tags\n');
    return 1;
  }
  let reset = 'not needed — no release yet';
  if (tag !== '') {
    const resetRun = stagingReset(root, env, tag);
    if (resetRun.failed) return resetRun.status;
    if (resetRun.status !== 0) {
      writeStagingSummary(summary, stagingSummary({
        hash,
        candidate,
        reset: `failed — reset.sh exited ${resetRun.status}`,
        deploy: 'not run — reset.sh failed',
        byHand: null,
      }));
      return resetRun.status;
    }
    reset = `to \`${tag}\``;
  }
  const deployRun = stagingDeployScript(root, env);
  writeStagingSummary(summary, stagingSummary({
    hash,
    candidate,
    reset,
    deploy: deployRun.status === 0 ? 'deployed' : `failed — deploy.sh exited ${deployRun.status}`,
    byHand: deployRun.byHand,
  }));
  return deployRun.status;
}

function parseStagingDeployArgs(argv) {
  let summary;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] !== '--summary') return null;
    summary = argv[i + 1];
    if (summary === undefined) return null;
    i += 1;
  }
  return { summary };
}

function stagingUsage() {
  process.stderr.write('staging: use slot, tag or deploy\n');
  return 2;
}

/**
 * `slot` reports the slot. `tag` tags and pushes the release candidate. `deploy` resets,
 * deploys the candidate, and writes the summary.
 */
async function stagingCommand(root, sub, rest) {
  if (sub === 'slot') {
    if (rest.length !== 0) return stagingUsage();
    const slot = stagingSlot(root);
    if (slot.error) {
      process.stderr.write(`${slot.error}\n`);
      return 1;
    }
    process.stdout.write(`staging=${slot.slot}\n`);
    return 0;
  }
  if (sub === 'tag') {
    const { stagingTagCommand } = await import('./release-candidate.mjs');
    return stagingTagCommand(root, rest);
  }
  if (sub === 'deploy') {
    const parsed = parseStagingDeployArgs(rest);
    if (!parsed) return stagingUsage();
    return deployToStaging(root, parsed.summary);
  }
  return stagingUsage();
}

/**
 * `filled` when `pipeline/branch/` has create, deploy and remove. `empty`
 * when it has none of them. Anything between is an error naming what is
 * missing, so a run fails at plan rather than at a later script.
 * @param {string} root
 * @returns {{ slot?: 'filled' | 'empty', error?: string }}
 */
function branchSlot(root) {
  const missing = BRANCH_ACTIONS
    .map((action) => `${action}.sh`)
    .filter((name) => !existsSync(join(root, 'pipeline', 'branch', name)));
  if (missing.length === BRANCH_ACTIONS.length) return { slot: 'empty' };
  if (missing.length === 0) return { slot: 'filled' };
  return { error: `plan: pipeline/branch/ is missing ${missing.join(', ')}` };
}

/**
 * The environment name, or a status when the branch cannot be named.
 * Create and deploy refuse when another remote branch would get the same
 * name, and the message names both branches. With no origin there is
 * nothing to compare. `message` is omitted when listing origin already
 * wrote the reason.
 * @param {string} root
 * @param {string | undefined} branch
 * @param {{ checkCollision?: boolean }} [options]
 * @returns {{ name?: string, status?: number, message?: string }}
 */
function resolveEnvironment(root, branch, { checkCollision = true } = {}) {
  if (!branch) return { status: 2, message: 'environment: needs a branch\n' };
  let name;
  try {
    name = environmentName(branch);
  } catch (error) {
    return { status: 1, message: `${error.message}\n` };
  }
  if (!checkCollision) return { name };
  const heads = originBranches(root);
  if (heads === false) return { status: 1 };
  if (heads) {
    const collisions = [];
    for (const other of heads) {
      if (other === branch) continue;
      try {
        if (environmentName(other) === name) collisions.push(other);
      } catch {
        // A remote branch of only symbols has no name, so it cannot collide.
      }
    }
    if (collisions.length > 0) {
      const listed = [branch, ...collisions].join(' and ');
      return { status: 1, message: `environment: ${listed} both name ${name}\n` };
    }
  }
  return { name };
}

/**
 * Prints the environment name. `--no-check` skips listing origin, so closing
 * a pull request can still name an environment another branch now shares.
 * Any other argument after the branch exits 2. Exit status is otherwise the
 * resolver's.
 * @param {string} root
 * @param {string[]} args
 * @returns {number}
 */
function environmentCommand(root, args) {
  const [branch, ...rest] = args;
  if (rest.length > 1 || (rest.length === 1 && rest[0] !== '--no-check')) {
    const unknown = rest.find((arg) => arg !== '--no-check') ?? rest[1];
    process.stderr.write(`environment: unknown argument ${unknown}\n`);
    return 2;
  }
  const resolved = resolveEnvironment(root, branch, { checkCollision: rest.length === 0 });
  if (resolved.message) process.stderr.write(resolved.message);
  if (resolved.status) return resolved.status;
  process.stdout.write(`${resolved.name}\n`);
  return 0;
}

/**
 * Six skipped stage lines and the slot. With `revisions` (the pull request's
 * base and head) it also says whether the pull request was prose alone, which
 * decides whether its environment is removed; a head that does not resolve is
 * `prose=no`. A partial slot is the same error `plan` already gives.
 * @param {string} root
 * @param {{ base: string, head: string }} [revisions]
 * @returns {number}
 */
function closedPlan(root, revisions) {
  const slot = branchSlot(root);
  if (slot.error) {
    process.stderr.write(`${slot.error}\n`);
    return 1;
  }
  const stages = {};
  for (const stage of STAGES) stages[stage] = 'skipped';
  const outcome = { stages, branch: slot.slot };
  if (revisions) outcome.prose = pullRequestProse(root, revisions) === true;
  writePlan(outcome);
  return 0;
}

const PERMANENT_DEFAULT = Object.freeze(['production', 'staging', 'development']);

/**
 * The permanent environment names. When pipeline/branch/permanent.txt exists its
 * names, lowercased, without blank or `#` lines, replace the default list, so a
 * file with no names makes nothing permanent.
 * @param {string} root
 * @returns {{ names: readonly string[], listed: boolean }}
 */
function permanentNames(root) {
  const listPath = join(root, 'pipeline', 'branch', 'permanent.txt');
  if (!existsSync(listPath)) return { names: PERMANENT_DEFAULT, listed: false };
  const names = readFileSync(listPath, 'utf8')
    .split('\n')
    .map((line) => line.trim().toLowerCase())
    .filter((line) => line !== '' && !line.startsWith('#'));
  return { names, listed: true };
}

/**
 * The refusal for a branch whose environment is permanent, or null. A missing
 * or nameless branch is left to resolveEnvironment, which reports it.
 * @param {string} root
 * @param {string | undefined} branch
 * @returns {string | null}
 */
function permanentRefusal(root, branch) {
  if (!branch) return null;
  let name;
  try {
    name = environmentName(branch);
  } catch {
    return null;
  }
  const { names, listed } = permanentNames(root);
  if (!names.includes(name)) return null;
  const why = listed
    ? 'listed in pipeline/branch/permanent.txt'
    : 'a default permanent name; list yours in pipeline/branch/permanent.txt';
  return `branch: ${branch} would use the environment ${name}, which is permanent (${why}) — rename the branch.\n`;
}

/**
 * The fields of a pull request sweepDecisions reads, as gh's --jq: a page then stays
 * small however long its pull requests' descriptions are. An answer that is not a
 * list passes through, so listPullRequests still says so.
 */
export const PULL_FIELDS = 'if type == "array" then map({number, closed_at, head: {ref: .head.ref}}) else . end';

const SWEEP_CLOSED_PAGES = 10;

/**
 * Every pull request in one state, a page of 100 at a time and never with
 * `--paginate`: until a page holds fewer than 100, or after `maxPages`.
 * @param {string} repository owner/name
 * @param {string} query the list's query before `&per_page`
 * @param {number} [maxPages]
 * @returns {{ value?: object[], error?: string }}
 */
function listPullRequests(repository, query, maxPages = Infinity) {
  const pulls = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const path = `repos/${repository}/pulls?${query}&per_page=100&page=${page}`;
    const answer = askGitHub(['api', path, '--jq', PULL_FIELDS]);
    if (answer.error) return answer;
    if (!Array.isArray(answer.value)) return { error: `gh api ${path}: the answer is not a list` };
    pulls.push(...answer.value);
    if (answer.value.length < 100) break;
  }
  return { value: pulls };
}

/**
 * Runs pipeline/branch/remove.sh for `env.TROPIS_ENVIRONMENT` up to REMOVE_ATTEMPTS
 * times, stopping at the first success, waiting between attempts and saying so on
 * stderr. When every attempt fails and `summary` is given, appends a paragraph naming
 * the environment to it.
 * @param {string} root
 * @param {NodeJS.ProcessEnv} env
 * @param {string | undefined} summary
 * @returns {number} the last attempt's status
 */
function removeEnvironment(root, env, summary) {
  const configured = process.env.TROPIS_REMOVE_RETRY_SECONDS;
  const seconds = typeof configured === 'string' && /^[0-9]+$/.test(configured)
    ? Number(configured)
    : REMOVE_RETRY_SECONDS;
  const script = join(root, 'pipeline', 'branch', 'remove.sh');
  let status = 1;
  for (let attempt = 1; attempt <= REMOVE_ATTEMPTS; attempt += 1) {
    status = runScript(root, script, env);
    if (status === 0) return 0;
    if (attempt < REMOVE_ATTEMPTS) {
      process.stderr.write(`branch: remove.sh exited ${status} for ${env.TROPIS_ENVIRONMENT}; trying again in ${seconds} seconds (attempt ${attempt + 1} of ${REMOVE_ATTEMPTS})\n`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, seconds * 1000);
    }
  }
  if (summary !== undefined) {
    appendFileSync(summary, `**The environment ${env.TROPIS_ENVIRONMENT} was not removed.** remove.sh exited ${status} ${REMOVE_ATTEMPTS} times, ${seconds} seconds apart. Remove it by hand; the sweep tries again only where pipeline/branch/list.sh lists it.\n\n`);
  }
  return status;
}

/**
 * `branch sweep [--dry-run] [--summary <file>]`: removes, through remove.sh, each
 * environment pipeline/branch/list.sh prints that sweepDecisions says to remove, and
 * prints one line per environment. Without list.sh it sweeps nothing and exits 0,
 * and says so on the summary file. pipeline/install.sh runs before list.sh, as
 * before any project script. list.sh runs before GitHub is asked, so a pull request
 * opened meanwhile is seen as open. When the install or list.sh fails or the pull
 * requests cannot be listed, nothing is removed and it exits 1. Each removal is
 * tried three times, 30 seconds apart; one that still fails is reported, on the
 * summary file too, and the sweep goes on, exiting 1 at the end.
 * @param {string} root
 * @param {string[]} args
 * @returns {number}
 */
function sweepCommand(root, args) {
  let dryRun = false;
  let summary;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--dry-run' && !dryRun) {
      dryRun = true;
    } else if (arg === '--summary' && summary === undefined) {
      if (args[i + 1] === undefined || args[i + 1] === '') {
        process.stderr.write('branch: --summary needs a file\n');
        return 2;
      }
      summary = args[i + 1];
      i += 1;
    } else {
      process.stderr.write(`branch: unknown argument ${arg}\n`);
      return 2;
    }
  }
  const slot = branchSlot(root);
  if (slot.error) {
    process.stderr.write(`${slot.error}\n`);
    return 1;
  }
  if (slot.slot === 'empty') {
    process.stdout.write('branch: empty — no pipeline/branch/\n');
    return 0;
  }
  const listScript = join(root, 'pipeline', 'branch', 'list.sh');
  if (!existsSync(listScript)) {
    process.stdout.write('branch sweep: no pipeline/branch/list.sh, so nothing is swept — fill it to remove the environments of closed pull requests\n');
    if (summary !== undefined) appendFileSync(summary, `${NO_LIST_SUMMARY}\n\n`);
    return 0;
  }
  const repository = process.env.GITHUB_REPOSITORY;
  if (!repository) {
    process.stderr.write('branch sweep: needs GITHUB_REPOSITORY\n');
    return 1;
  }
  // A push's run has a plan, which warned already.
  if (process.env.GITHUB_EVENT_NAME !== 'push') warnNoList(root);
  const env = stageEnv(root, 'branch-list');
  if (!env) return 1;
  if (installPackages(root, env) !== 0) {
    process.stderr.write('branch sweep: pipeline/install.sh failed, so nothing is removed\n');
    return 1;
  }
  const listedRun = spawnSync('bash', [listScript], {
    cwd: root,
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  if (listedRun.status !== 0) {
    process.stderr.write(`branch sweep: pipeline/branch/list.sh exited ${listedRun.status ?? 1}, so nothing is removed\n`);
    return 1;
  }
  const listed = [];
  for (const line of listedRun.stdout.split('\n')) {
    const name = line.trim().toLowerCase();
    if (name === '' || name.startsWith('#') || listed.includes(name)) continue;
    listed.push(name);
  }
  if (listed.length === 0) {
    process.stdout.write('branch sweep: list.sh listed no environments\n');
    return 0;
  }
  const open = listPullRequests(repository, 'state=open');
  const closed = open.error ? open
    : listPullRequests(repository, 'state=closed&sort=updated&direction=desc', SWEEP_CLOSED_PAGES);
  if (closed.error) {
    process.stderr.write(`branch sweep: could not list pull requests, so nothing is removed: ${closed.error}\n`);
    return 1;
  }
  const decisions = sweepDecisions({
    listed,
    permanent: permanentNames(root).names,
    open: open.value,
    closed: closed.value,
    now: new Date(),
  });
  let failed = false;
  for (const entry of decisions) {
    if (entry.action === 'keep') {
      process.stdout.write(`branch sweep: ${entry.name} kept — ${entry.reason}\n`);
      continue;
    }
    if (dryRun) {
      process.stdout.write(`branch sweep: ${entry.name} would be removed — ${entry.reason}\n`);
      continue;
    }
    const removeEnv = stageEnv(root, 'branch-remove');
    if (!removeEnv) return 1;
    removeEnv.TROPIS_ENVIRONMENT = entry.name;
    removeEnv.TROPIS_BRANCH = entry.branch;
    const status = removeEnvironment(root, removeEnv, summary);
    if (status === 0) {
      process.stdout.write(`branch sweep: ${entry.name} removed — ${entry.reason}\n`);
    } else {
      failed = true;
      process.stdout.write(`branch sweep: ${entry.name} not removed — remove.sh exited ${status}\n`);
    }
  }
  return failed ? 1 : 0;
}

const COMMIT_PATTERN = /^[0-9a-f]{40}$/;

/**
 * Whether an environment that runs `deployed` already serves the product of `head`:
 * `identical` when the two trees hold the same files, `tests` when every file that
 * differs is an end-to-end test by the project's own list, prose or framework, and
 * null when any other file differs or git cannot compare the two, as when the
 * checkout does not hold `deployed`. A renamed file counts under both its names.
 * @param {string} root
 * @param {string} deployed
 * @param {string} head
 * @returns {'identical' | 'tests' | null}
 */
function productUnchanged(root, deployed, head) {
  const diff = git(root, ['diff', '--name-only', '-z', '--no-renames', deployed, head, '--']);
  if (diff.status !== 0) return null;
  const paths = diff.stdout.split('\0').filter((path) => path !== '');
  if (paths.length === 0) return 'identical';
  const others = paths.filter((path) => stageOfTest(root, path) !== 'end-to-end');
  return others.length === 0 || isProseAndFramework(others, readProse(root)) ? 'tests' : null;
}

/**
 * Labels a pull request `tropis-environment`, which is what starts the job that
 * removes its environment when it closes, so it is added before the environment is
 * created. False, with the reason on stderr, when GitHub refuses.
 * @param {string} repository
 * @param {string | number} number
 * @param {string} grant the job that needs the permission, and the shipped template that grants it
 * @returns {boolean}
 */
function labelForEnvironment(repository, number, grant) {
  const labelled = askGitHub([
    'api', '-X', 'POST', `repos/${repository}/issues/${number}/labels`,
    '-f', `labels[]=${ENVIRONMENT_LABEL}`,
  ]);
  if (labelled.error) {
    process.stderr.write(
      `branch: could not label pull request #${number} ${ENVIRONMENT_LABEL}, so its environment is not created: ${labelled.error}\n` +
        `The label is what starts the job that removes the environment when the pull request closes. Grant pull-requests: write to ${grant} does.\n`,
    );
    return false;
  }
  process.stdout.write(`branch: labelled pull request #${number} ${ENVIRONMENT_LABEL}\n`);
  return true;
}

/**
 * Why `file` cannot be the one test to run, or null: it must be a regular file named
 * by a path inside the project.
 * @param {string} root
 * @param {string} file
 * @returns {string | null}
 */
function testFileProblem(root, file) {
  if (isAbsolute(file) || file.split(/[\\/]/).includes('..')) {
    return `--file ${file} is not a path inside the project`;
  }
  try {
    if (statSync(join(root, file)).isFile()) return null;
  } catch {
    // Missing or unreadable: the same answer as a folder.
  }
  return `--file ${file} is not a file`;
}

/**
 * Asks the project's own test tool which tests a selection holds, through the optional
 * `pipeline/end-to-end-list.sh`. The script sees what the end-to-end stage sees, less
 * the environment's name and branch: no environment may exist yet. Writes the tests to
 * stdout and the summary file, and returns 0; without the script, says there that a
 * given pattern was not checked. Returns 1, with both the script's streams on stderr,
 * when it fails or prints nothing but blank lines.
 * @param {string} root
 * @param {{ file: string, titles?: string, summary?: string }} selection
 * @param {Record<string, string | undefined>} stage the stage environment
 * @returns {number}
 */
function listSelectedTests(root, { file, titles, summary }, stage) {
  const script = join(root, 'pipeline', 'end-to-end-list.sh');
  const selection = titles === undefined ? file : `${file} with titles matching "${titles}"`;
  if (!existsSync(script)) {
    if (titles === undefined) return 0;
    const line = 'branch: the titles were not checked before the deploy: there is no pipeline/end-to-end-list.sh\n';
    process.stdout.write(line);
    if (summary !== undefined) appendFileSync(summary, `${line}\n`);
    return 0;
  }
  const env = { ...stage, TROPIS_TEST_FILE: file };
  delete env.TROPIS_ENVIRONMENT;
  delete env.TROPIS_BRANCH;
  delete env.TROPIS_TEST_TITLES;
  delete env.TROPIS_TEST_FILES;
  if (titles !== undefined) env.TROPIS_TEST_TITLES = titles;
  const ran = spawnSync('bash', [script], {
    cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024,
  });
  const tests = (ran.stdout ?? '').split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '');
  if (ran.stderr) process.stderr.write(ran.stderr);
  if (ran.status !== 0 || tests.length === 0) {
    if (tests.length > 0) process.stderr.write(ran.stdout.endsWith('\n') ? ran.stdout : `${ran.stdout}\n`);
    const exited = `exited ${ran.status ?? 1}`;
    const why = tests.length > 0 ? `${exited} for ${selection}`
      : `found no test in ${selection}${ran.status === 0 ? '' : ` and ${exited}`}`;
    process.stderr.write(`branch: pipeline/end-to-end-list.sh ${why}; nothing is created or deployed\n`);
    return 1;
  }
  const heading = `branch: ${tests.length} ${tests.length === 1 ? 'test' : 'tests'} selected in ${selection}:`;
  const lines = [heading, ...tests.map((test) => `  ${test}`)];
  process.stdout.write(`${lines.join('\n')}\n`);
  // Indented by four, so the summary shows a title or pattern with Markdown in it as written.
  if (summary !== undefined) appendFileSync(summary, `\n${lines.map((line) => `    ${line}\n`).join('')}\n`);
  return 0;
}

/**
 * `branch ready <branch> [--file <path> [--titles <pattern>]] [--summary <file>]`:
 * makes the pull request's environment serve the checked-out commit's product and does
 * nothing more. With `--file`, first refuses a path `run end-to-end --file` would
 * refuse, and before it touches the environment stops when the project's list script
 * finds no test in the selection (`listSelectedTests`).
 * Refuses a branch with no open pull request, or whose pull request is prose
 * alone, because an environment made for either would never be removed. Asks the
 * optional slot script `pipeline/branch/deployed.sh` which full commit the
 * environment runs (nothing when it has none): labels the pull request, creates
 * and deploys; deploys; or runs nothing, when it runs this commit or one that
 * differs from it in no file of the product (`productUnchanged`). Prints one
 * line, and appends it to the summary file.
 * @param {string} root
 * @param {string | undefined} branch
 * @param {string[]} rest
 * @returns {number}
 */
function readyCommand(root, branch, rest) {
  const given = {};
  for (let i = 0; i < rest.length; i += 2) {
    const option = rest[i];
    if (option === '--if-open') {
      process.stderr.write('branch: --if-open is for create only\n');
      return 2;
    }
    if (!['--file', '--titles', '--summary'].includes(option) || given[option] !== undefined) {
      process.stderr.write(`branch: unknown argument ${option}\n`);
      return 2;
    }
    if (rest[i + 1] === undefined || rest[i + 1] === '') {
      const noun = { '--file': 'a path', '--titles': 'a pattern', '--summary': 'a file' }[option];
      process.stderr.write(`branch: ${option} needs ${noun}\n`);
      return 2;
    }
    given[option] = rest[i + 1];
  }
  const { '--file': file, '--titles': titles, '--summary': summary } = given;
  if (titles !== undefined && file === undefined) {
    process.stderr.write('branch: --titles needs --file\n');
    return 2;
  }
  const wrongFile = file === undefined ? null : testFileProblem(root, file);
  if (wrongFile) {
    process.stderr.write(`branch: ${wrongFile}\n`);
    return 2;
  }
  const slot = branchSlot(root);
  if (slot.error) {
    process.stderr.write(`${slot.error}\n`);
    return 1;
  }
  if (slot.slot === 'empty') {
    process.stderr.write('branch: ready needs pipeline/branch/\n');
    return 1;
  }
  const deployed = join(root, 'pipeline', 'branch', 'deployed.sh');
  if (!existsSync(deployed)) {
    process.stderr.write('branch: ready needs pipeline/branch/deployed.sh, which prints the commit the environment runs, or nothing when it has none\n');
    return 1;
  }
  const refusal = permanentRefusal(root, branch);
  if (refusal) {
    process.stderr.write(refusal);
    return 1;
  }
  const resolved = resolveEnvironment(root, branch, { checkCollision: true });
  if (resolved.message) process.stderr.write(resolved.message);
  if (resolved.status) return resolved.status;
  const repository = process.env.GITHUB_REPOSITORY;
  if (!repository) {
    process.stderr.write('branch: ready needs GITHUB_REPOSITORY\n');
    return 1;
  }
  const owner = repository.split('/')[0];
  const answer = askGitHub([
    'api', '-X', 'GET', `repos/${repository}/pulls`,
    '-f', 'state=open', '-f', `head=${owner}:${branch}`,
  ]);
  if (answer.error || !Array.isArray(answer.value)) {
    const why = answer.error ?? 'the answer is not a list';
    process.stderr.write(`branch: could not tell whether ${branch} has an open pull request: ${why}\n`);
    return 1;
  }
  if (answer.value.length === 0) {
    process.stderr.write(`branch: ${branch} has no open pull request, so it has no environment to test in. Open one first: an environment made without one would never be removed.\n`);
    return 1;
  }
  const pull = answer.value[0];
  const prose = pullRequestProse(root, { base: pull?.base?.sha, head: pull?.head?.sha });
  if (prose === true) {
    process.stderr.write(`branch: pull request #${pull.number} is prose alone, so it gets no environment and its close would remove none\n`);
    return 1;
  }
  const headRun = git(root, ['rev-parse', 'HEAD']);
  const head = headRun.stdout.trim();
  warnNoList(root);
  const envFor = (job) => {
    const own = stageEnv(root, job);
    return own && { ...own, TROPIS_ENVIRONMENT: resolved.name, TROPIS_BRANCH: branch };
  };
  const [tests, creation, env] = ['one-test', 'branch-create', 'branch-deploy'].map(envFor);
  if (!tests || !creation || !env) return 1;
  const installed = installPackages(root, env);
  if (installed !== 0) return installed;
  if (file !== undefined) {
    const listed = listSelectedTests(root, { file, titles, summary }, tests);
    if (listed !== 0) return listed;
  }
  const asked = spawnSync('bash', [deployed], {
    cwd: root, env, encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'],
  });
  if ((asked.status ?? 1) !== 0) {
    process.stderr.write('branch: deployed.sh failed\n');
    return 1;
  }
  const printed = asked.stdout.trim();
  if (printed !== '' && !COMMIT_PATTERN.test(printed)) {
    process.stderr.write(`branch: deployed.sh printed ${printed}, not a full commit or nothing\n`);
    return 1;
  }
  const slotScript = (name) => join(root, 'pipeline', 'branch', `${name}.sh`);
  let line;
  const same = printed === '' || printed === head ? null : productUnchanged(root, printed, head);
  if (printed === head) {
    line = `branch: ${resolved.name} already runs ${head}; nothing deployed`;
  } else if (same) {
    line = `branch: ${resolved.name} runs ${printed}; ${same === 'identical'
      ? `${head} has the same files`
      : `only end-to-end tests, prose or framework files differ in ${head}`}; nothing deployed`;
  } else {
    if (printed === '') {
      if (!labelForEnvironment(repository, pull.number, 'the job in .github/workflows/one-test.yml, as .tropis/templates/one-test-caller.yml')) return 1;
      const created = runScript(root, slotScript('create'), creation);
      if (created !== 0) return created;
      line = `branch: ${resolved.name} had no environment; created it and deployed ${head}`;
    } else {
      line = `branch: ${resolved.name} ran ${printed}; deployed ${head}`;
    }
    const status = runScript(root, slotScript('deploy'), env);
    if (status !== 0) return status;
  }
  process.stdout.write(`${line}\n`);
  if (summary !== undefined) appendFileSync(summary, `${line}\n`);
  return 0;
}

/**
 * Runs `pipeline/branch/<action>.sh` with the stage environment plus
 * `TROPIS_ENVIRONMENT` and `TROPIS_BRANCH`. Remove does not check for a
 * colliding name: the environment may already exist to be deleted. All three
 * refuse a branch whose environment is permanent, before origin is listed or
 * any script runs. An empty slot prints one line and exits 0. `create
 * <branch> --if-open <number>` first asks GitHub whether that pull request is
 * still open and creates nothing, exiting 0, when it is not; when GitHub
 * cannot say it exits 1. It then labels the pull request `tropis-environment`
 * before `create.sh` and exits 1, creating nothing, when it cannot. `remove
 * <branch> [--summary <file>]` tries remove.sh three times, 30 seconds apart,
 * and when every attempt fails appends a paragraph naming the environment to
 * the summary file; create and deploy run their script once. `sweep` and
 * `check` take no branch: see sweepCommand and checkCommand.
 * @param {string} root
 * @param {string | undefined} action
 * @param {string | undefined} branch
 * @param {string[]} [rest] arguments after the branch
 * @returns {number | Promise<number>}
 */
function branchCommand(root, action, branch, rest = []) {
  if (action === 'sweep') return sweepCommand(root, branch === undefined ? rest : [branch, ...rest]);
  if (action === 'check') return checkCommand(root, branch === undefined ? rest : [branch, ...rest]);
  if (!BRANCH_ACTIONS.includes(action) && action !== 'ready') {
    process.stderr.write('branch: action must be create, deploy, remove, ready, sweep or check\n');
    return 2;
  }
  if (action === 'ready') return readyCommand(root, branch, rest);
  let openNumber;
  let summary;
  if (rest.length > 0 && rest[0] === '--summary') {
    if (action !== 'remove') {
      process.stderr.write('branch: --summary is for remove only\n');
      return 2;
    }
    if (rest[1] === undefined || rest[1] === '') {
      process.stderr.write('branch: --summary needs a file\n');
      return 2;
    }
    if (rest.length > 2) {
      process.stderr.write(`branch: unknown argument ${rest[2]}\n`);
      return 2;
    }
    summary = rest[1];
  } else if (rest.length > 0) {
    if (rest[0] !== '--if-open') {
      process.stderr.write(`branch: unknown argument ${rest[0]}\n`);
      return 2;
    }
    if (action !== 'create') {
      process.stderr.write('branch: --if-open is for create only\n');
      return 2;
    }
    if (!/^[0-9]+$/.test(rest[1] ?? '')) {
      process.stderr.write('branch: --if-open needs a pull request number\n');
      return 2;
    }
    if (rest.length > 2) {
      process.stderr.write(`branch: unknown argument ${rest[2]}\n`);
      return 2;
    }
    openNumber = rest[1];
  }
  const slot = branchSlot(root);
  if (slot.error) {
    process.stderr.write(`${slot.error}\n`);
    return 1;
  }
  if (slot.slot === 'empty') {
    process.stdout.write('branch: empty — no pipeline/branch/\n');
    return 0;
  }
  const refusal = permanentRefusal(root, branch);
  if (refusal) {
    process.stderr.write(refusal);
    return 1;
  }
  const resolved = resolveEnvironment(root, branch, { checkCollision: action !== 'remove' });
  if (resolved.message) process.stderr.write(resolved.message);
  if (resolved.status) return resolved.status;
  if (openNumber !== undefined) {
    const repository = process.env.GITHUB_REPOSITORY;
    if (!repository) {
      process.stderr.write('branch: --if-open needs GITHUB_REPOSITORY\n');
      return 1;
    }
    const answer = askGitHub(['api', `repos/${repository}/pulls/${openNumber}`]);
    const state = answer.value?.state;
    if (answer.error || typeof state !== 'string') {
      const why = answer.error ?? 'the answer has no state';
      process.stderr.write(`branch: could not tell whether pull request #${openNumber} is open: ${why}\n`);
      return 1;
    }
    if (state !== 'open') {
      process.stdout.write(`branch: pull request #${openNumber} is ${state}, so its environment is not created\n`);
      return 0;
    }
    if (!labelForEnvironment(repository, openNumber, 'the job that calls the pipeline, as .tropis/templates/pipeline-caller.yml')) return 1;
  }
  const env = stageEnv(root, `branch-${action}`);
  if (!env) return 1;
  env.TROPIS_ENVIRONMENT = resolved.name;
  env.TROPIS_BRANCH = branch;
  if (action === 'remove') return removeEnvironment(root, env, summary);
  return runScript(root, join(root, 'pipeline', 'branch', `${action}.sh`), env);
}

const SWEEP_TRIGGERS = Object.freeze(['schedule', 'workflow_dispatch']);

/** Whether a workflow job's `uses:` calls the pipeline. */
function callsPipeline(body) {
  const uses = body?.uses;
  return typeof uses === 'string' && /\/(tropis|project)-pipeline\.yml$/.test(uses);
}

/** The event names a parsed workflow's `on:` lists, whether it is a string, a list or a map. */
function workflowEvents(parsed) {
  const on = parsed && typeof parsed === 'object' ? parsed.on : undefined;
  if (typeof on === 'string') return [on];
  if (Array.isArray(on)) return on.filter((event) => typeof event === 'string');
  if (on && typeof on === 'object') return Object.keys(on);
  return [];
}

/**
 * `branch check [--summary <file>]`: says what a filled pipeline/branch/ still
 * lacks for the sweep, one line each: list.sh, and the schedule and
 * workflow_dispatch triggers of each workflow that calls the pipeline. Advisory:
 * exits 0 whatever it finds, 1 for a partly filled slot, 2 on a bad argument.
 * Reads YAML through the framework's packages, so it runs after
 * `npm --prefix .tropis ci`; setup and update run it, the workflow never does.
 * @param {string} root
 * @param {string[]} args
 * @returns {Promise<number>}
 */
async function checkCommand(root, args) {
  let summary;
  if (args.length > 0) {
    if (args[0] !== '--summary') {
      process.stderr.write(`branch: unknown argument ${args[0]}\n`);
      return 2;
    }
    if (args[1] === undefined || args[1] === '') {
      process.stderr.write('branch: --summary needs a file\n');
      return 2;
    }
    if (args.length > 2) {
      process.stderr.write(`branch: unknown argument ${args[2]}\n`);
      return 2;
    }
    summary = args[1];
  }
  const slot = branchSlot(root);
  if (slot.error) {
    process.stderr.write(`${slot.error}\n`);
    return 1;
  }
  const say = (line) => {
    process.stdout.write(`${line}\n`);
    if (summary !== undefined) appendFileSync(summary, `${line}\n`);
  };
  if (slot.slot === 'empty') {
    say('branch check: no pipeline/branch/, nothing to check');
    return 0;
  }
  const findings = [];
  if (!existsSync(join(root, 'pipeline', 'branch', 'list.sh'))) {
    findings.push('branch check: pipeline/branch/ has no list.sh, so the sweep removes nothing — copy .tropis/templates/branch-list.sh to pipeline/branch/list.sh and fill it');
  }
  const directory = join(root, '.github', 'workflows');
  const files = existsSync(directory)
    ? readdirSync(directory).filter((name) => /\.ya?ml$/.test(name)).sort()
    : [];
  const { default: YAML } = await import('./load-yaml.mjs');
  for (const name of files) {
    const path = `.github/workflows/${name}`;
    let parsed;
    try {
      parsed = YAML.parse(readFileSync(join(directory, name), 'utf8'));
    } catch {
      findings.push(`branch check: ${path} is not valid YAML, so it was not read`);
      continue;
    }
    const jobs = parsed && typeof parsed === 'object' ? parsed.jobs : undefined;
    if (!jobs || typeof jobs !== 'object' || !Object.values(jobs).some(callsPipeline)) continue;
    const events = workflowEvents(parsed);
    const missing = SWEEP_TRIGGERS.filter((trigger) => !events.includes(trigger));
    if (missing.length === 0) continue;
    const what = missing.length === 2 ? 'schedule or workflow_dispatch trigger' : `${missing[0]} trigger`;
    const entry = missing.includes('schedule') ? ', with its entry in .github/workflow-triggers.yaml' : '';
    findings.push(`branch check: ${path} has no ${what}, so the sweep does not run daily and by hand — add it as .tropis/templates/pipeline-caller.yml does${entry}`);
  }
  if (findings.length === 0) {
    say('branch check: pipeline/branch/ has list.sh and every workflow that calls the pipeline sweeps daily and by hand');
  }
  for (const line of findings) say(line);
  return 0;
}

function projectRoot() {
  const result = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  if (result.status !== 0) return null;
  return result.stdout.trim();
}

/**
 * The environment for the script of `job`, a name of the project's secrets list
 * (stage-secrets.mjs, `scriptEnv`), or null, with the reason on stderr.
 * @param {string} root
 * @param {string} job
 * @returns {NodeJS.ProcessEnv | null}
 */
function stageEnv(root, job) {
  try {
    return scriptEnv(root, job);
  } catch (e) {
    if (!(e instanceof SecretsError)) throw e;
    process.stderr.write(`pipeline: ${e.message}\n`);
    return null;
  }
}

const KEEP_EOF = 'TROPIS_KEEP_EOF';
const LOCK_NAMES = ['package-lock.json', 'npm-shrinkwrap.json'];

// A self-hosted runner downloads GitHub's cache over its owner's connection, which
// measured slower than installing fresh (FW-107).
export const SELF_HOSTED_REASON =
  "keep: a self-hosted runner (RUNNER_ENVIRONMENT=self-hosted), so GitHub's caches are skipped: no installed packages or npm cache are restored or saved, because downloading them over the runner's own connection is slower than installing fresh; pipeline/install.sh, where there is one, installs the packages from the lock files";

/**
 * What a job keeps between runs, and the cache key it keeps it under. Pure: `read(path)`
 * returns a file's bytes relative to the root, or null when it is absent. `keepText` is
 * pipeline/keep.txt or null. Returns `{ key: '' , reason }` when nothing is kept,
 * `{ error }` for a malformed keep.txt, and otherwise `{ key, paths }`. On a
 * self-hosted runner (`env.RUNNER_ENVIRONMENT`) nothing is kept, before any other check.
 * @param {{ installScript: boolean, lockFiles: string[], keepText: string | null,
 *   read: (path: string) => Buffer | null, env: Record<string, string | undefined>, node: string }} input
 */
export function keepPlan({ installScript, lockFiles, keepText, read, env, node }) {
  if (env.RUNNER_ENVIRONMENT === 'self-hosted') return { key: '', reason: SELF_HOSTED_REASON };
  if (!installScript) return { key: '', reason: 'keep: no pipeline/install.sh, nothing kept' };
  const locks = lockFiles
    .filter((path) => LOCK_NAMES.includes(path.split('/').at(-1)))
    .filter((path) => !path.startsWith('.tropis/') && !path.split('/').includes('node_modules'))
    .sort();
  const kept = [];
  if (keepText !== null) {
    const lines = keepText.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i].trim();
      if (line === '' || line.startsWith('#')) continue;
      const fields = line.split(/\s+/);
      if (fields.length !== 2) {
        return { error: `keep: pipeline/keep.txt line ${i + 1}: expected a path and the file its version is read from` };
      }
      if (read(fields[1]) === null) return { error: `keep: pipeline/keep.txt line ${i + 1}: no file ${fields[1]}` };
      kept.push({ path: fields[0], version: fields[1] });
    }
  }
  if (locks.length === 0 && kept.length === 0) {
    return { key: '', reason: 'keep: no lock file and no pipeline/keep.txt line, nothing kept' };
  }
  const hash = createHash('sha256');
  const inputs = ['pipeline/install.sh', ...locks, ...(keepText === null ? [] : ['pipeline/keep.txt']), ...kept.map((k) => k.version)];
  for (const path of inputs) {
    hash.update(`file:${path}\n`);
    hash.update(read(path) ?? Buffer.alloc(0));
    hash.update('\n');
  }
  const os = env.RUNNER_OS || process.platform;
  const arch = env.RUNNER_ARCH || process.arch;
  const image = env.ImageOS ? `-${env.ImageOS}` : '';
  const paths = [
    ...locks.map((path) => (path.includes('/') ? `${path.slice(0, path.lastIndexOf('/'))}/node_modules` : 'node_modules')),
    ...kept.map((k) => k.path),
  ];
  return { key: `tropis-packages-${os}-${arch}${image}-node${node}-${hash.digest('hex')}`, paths };
}

/** `pipeline.mjs keep`: prints key= and paths for $GITHUB_OUTPUT. */
function keepCommand(root) {
  const readAt = (path) => {
    const abs = join(root, path);
    return statSync(abs, { throwIfNoEntry: false })?.isFile() ? readFileSync(abs) : null;
  };
  const listed = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
  if (listed.status !== 0) {
    process.stderr.write(`keep: git ls-files failed\n${listed.stderr}`);
    return 1;
  }
  const keepAt = readAt(join('pipeline', 'keep.txt'));
  const plan = keepPlan({
    installScript: existsSync(join(root, 'pipeline', 'install.sh')),
    lockFiles: listed.stdout.split('\0').filter(Boolean),
    keepText: keepAt === null ? null : keepAt.toString('utf8'),
    read: readAt,
    env: process.env,
    node: process.versions.node,
  });
  if (plan.error) {
    process.stderr.write(`${plan.error}\n`);
    return 1;
  }
  if (plan.key === '') {
    process.stderr.write(`${plan.reason}\n`);
    process.stdout.write('key=\n');
    return 0;
  }
  process.stdout.write(`key=${plan.key}\npaths<<${KEEP_EOF}\n${plan.paths.join('\n')}\n${KEEP_EOF}\n`);
  return 0;
}

let packagesInstalled = false;
let readyReported = false;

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

/** Whether this runs in a CI job, and not on a person's own computer. */
export const inCi = () => ![undefined, '', 'false', '0'].includes(process.env.CI);

/**
 * Runs a command whose output goes to the log. Where `CI` is set it goes through
 * log-filter.mjs, which takes the secrets out of it, out of what the command writes for the
 * run's summary, and out of `files`, paths it may write. On a person's own computer the
 * command keeps the terminal. Tied to no stage. Started, not imported: this script starts its
 * commands synchronously, and several guards copy it into a scratch project alone.
 * @param {string} root the folder to run it in
 * @param {string} command
 * @param {string[]} args
 * @param {NodeJS.ProcessEnv} env the command's environment
 * @param {{ files?: string[], secrets?: Record<string, unknown> }} [options] `secrets`: the
 *   job's by name, those of `TROPIS_SECRETS` unless given
 * @returns {number} its exit status
 */
export function runWithCleanLog(root, command, args, env, { files = [], secrets } = {}) {
  const stdio = 'inherit';
  if (!inCi()) return spawnSync(command, args, { cwd: root, env, stdio }).status ?? 1;
  const job = secrets ?? (process.env.TROPIS_SECRETS === undefined ? undefined : JSON.parse(process.env.TROPIS_SECRETS));
  const filter = join(dirname(realpathSync(fileURLToPath(import.meta.url))), 'log-filter.mjs');
  return spawnSync(process.execPath, [filter], {
    cwd: root, stdio, env: { ...env, TROPIS_LOG_FILTER: JSON.stringify({ root, command, args, files, secrets: job }) },
  }).status ?? 1;
}

/**
 * Runs pipeline/install.sh once per job, before the first project script, unless the
 * packages are ready: TROPIS_PACKAGES_READY=true (the workflow sets it on an exact cache
 * hit) or an install earlier in this process. A successful install appends the variable
 * to $GITHUB_ENV, so a later pipeline.mjs call in the same job does not install again.
 * The shipped workflows install in a step of their own (`install`), before a step has the
 * secrets of a script. Where one does not, a project's secrets list still decides what
 * install.sh sees.
 * @returns {number} 0, or the failed install's status
 */
function installPackages(root, env) {
  const install = join(root, 'pipeline', 'install.sh');
  if (!existsSync(install)) return 0;
  if (packagesInstalled || process.env.TROPIS_PACKAGES_READY === 'true') {
    if (!readyReported) process.stdout.write('install: packages ready, pipeline/install.sh not run\n');
    readyReported = true;
    return 0;
  }
  const listed = process.env.TROPIS_SECRETS !== undefined && existsSync(join(root, SECRETS_LIST));
  const own = listed ? stageEnv(root, 'install') : env;
  if (!own) return 1;
  process.stdout.write('install: pipeline/install.sh\n');
  const status = runWithCleanLog(root, 'bash', [install], own);
  if (status !== 0) {
    process.stderr.write('install: pipeline/install.sh failed\n');
    return status;
  }
  packagesInstalled = true;
  readyReported = true;
  if (process.env.GITHUB_ENV) appendFileSync(process.env.GITHUB_ENV, 'TROPIS_PACKAGES_READY=true\n');
  return 0;
}

/**
 * `install <job>...`: pipeline/install.sh, in a step of its own before the steps that have
 * the secrets of those jobs' scripts. The jobs are names of the secrets list; when none of
 * their scripts exists nothing is installed.
 * @param {string} root
 * @param {string[]} jobs
 * @returns {number}
 */
function installCommand(root, jobs) {
  const unknown = jobs.find((job) => job === 'install' || !Object.hasOwn(JOBS, job));
  if (jobs.length === 0 || unknown !== undefined) {
    process.stderr.write(`install: ${unknown === undefined ? 'needs the jobs whose scripts run next' : `no job ${unknown}`}: ${Object.keys(JOBS).filter((job) => job !== 'install').join(', ')}\n`);
    return 2;
  }
  if (!jobs.some((job) => JOBS[job].scripts.some((script) => existsSync(join(root, script))))) {
    process.stdout.write(`install: no script for ${jobs.join(' or ')}, so nothing is installed\n`);
    return 0;
  }
  const env = stageEnv(root, 'install');
  return env ? installPackages(root, env) : 1;
}

function runScript(root, script, env) {
  const installed = installPackages(root, env);
  if (installed !== 0) return installed;
  if (existsSync(script) && installsPackages(readFileSync(script, 'utf8'))) {
    const path = script.slice(root.length + 1);
    warnOnRun(`${path} installs packages itself, so their install scripts see the secrets it was given. Move the install to pipeline/install.sh, which runs in a step before them.`);
  }
  return runWithCleanLog(root, 'bash', [script], env, { files: env.TROPIS_FAILED_TESTS ? [env.TROPIS_FAILED_TESTS] : [] });
}

/** A stage's script, after the packages; a failure of the script itself is named. */
function stageScript(root, stage, script, env) {
  const installed = installPackages(root, env);
  if (installed !== 0) return installed;
  const status = runScript(root, script, env);
  if (status !== 0) process.stderr.write(`${stage}: pipeline/${stage}.sh exited ${status}\n`);
  return status;
}

/** What the failed tests' names follow on stderr, and so in the run's annotation. main-status.mjs looks for it. */
export const FAILED_TESTS = 'end-to-end: failed tests: ';

/**
 * The end-to-end stage's script, with TROPIS_FAILED_TESTS naming an empty file it may
 * append each failing test to, one a line. When the script fails, those names go to
 * stderr and to the summary file; a project that keeps a reach list is told when the
 * script named none, since a failure on the main branch then names no test.
 */
function endToEndScript(root, script, env, summary) {
  const dir = mkdtempSync(join(tmpdir(), 'tropis-failed-tests-'));
  const file = join(dir, 'failed-tests.txt');
  writeFileSync(file, '');
  try {
    const status = stageScript(root, 'end-to-end', script, { ...env, TROPIS_FAILED_TESTS: file });
    if (status === 0) return 0;
    const written = existsSync(file) ? readFileSync(file, 'utf8') : '';
    const failed = [...new Set(written.split('\n').map((line) => line.trim()).filter((line) => line !== ''))];
    if (failed.length > 0) {
      process.stderr.write(`${FAILED_TESTS}${failed.join(', ')}\n`);
      if (summary !== undefined) {
        appendFileSync(summary, `**End-to-end tests that failed:**\n\n${failed.map((name) => `- ${codeSpan(name)}`).join('\n')}\n\n`);
      }
    } else if (existsSync(join(root, REACH_LIST))) {
      process.stderr.write('end-to-end: the stage named no failed test; have pipeline/end-to-end.sh append each to the file $TROPIS_FAILED_TESTS names\n');
    }
    return status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * The tests `--tests` names: undefined for `all`, else the paths of a JSON array as `plan`
 * prints it, each a file inside the project.
 * @param {string} root
 * @param {string} value
 * @returns {{ tests?: string[], error?: string }}
 */
function chosenTests(root, value) {
  if (value === 'all') return {};
  let tests;
  try {
    tests = JSON.parse(value);
  } catch {
    // Not JSON: the same answer as JSON of another shape.
  }
  if (!Array.isArray(tests) || tests.length === 0 || tests.some((test) => typeof test !== 'string' || test === '' || test.includes('\n'))) {
    return { error: '--tests needs all, or a JSON array of paths as plan prints it' };
  }
  const wrong = tests.map((test) => testFileProblem(root, test)).find((problem) => problem !== null);
  return wrong ? { error: wrong.replace('--file', '--tests') } : { tests };
}

/** Says which secrets both a pull request's build and a deploy or publication receive. */
function reportSharedSecrets(root) {
  let list;
  try {
    list = readSecrets(root);
  } catch {
    return; // The installed check names the error.
  }
  for (const line of list === null ? [] : sharedSecrets(list)) {
    process.stdout.write(process.env.GITHUB_ACTIONS === 'true' ? `::notice::${line}\n` : `framework: ${line}\n`);
  }
}

/**
 * The name of the secrets list a stage's script runs under. The end-to-end script has
 * three: the main branch's own environment is named by its branch, and only the one-test
 * run gives both a branch and a file.
 * @param {string} stage
 * @param {{ branch?: string, file?: string }} given
 * @returns {string}
 */
function secretsJob(stage, { branch, file }) {
  if (stage !== 'end-to-end' || branch === undefined) return stage;
  if (branch === END_TO_END_MAIN) return END_TO_END_MAIN;
  return file === undefined ? stage : 'one-test';
}

/**
 * Searches the commits this GitHub event brings for known kinds of keys, before the
 * framework's tests, so a failure there does not hide a key. Imported here, not at the
 * top: several guards copy this script into a scratch project without known-keys.mjs.
 * @returns {Promise<number>} 0 when they add none, or outside GitHub Actions
 */
async function newKeys(root) {
  if (process.env.GITHUB_ACTIONS !== 'true') return 0;
  const { checkEvent } = await import('./known-keys.mjs');
  const { lines, exit } = await checkEvent(root);
  (exit === 0 ? process.stdout : process.stderr).write(lines.map((line) => `${line}\n`).join(''));
  return exit;
}

/** The framework's own tests, the project's framework script and, for the gate, the missing review records. */
async function frameworkChecks(root, script, env, output) {
  delete env.TROPIS_REVIEW_RECORD;
  if (output !== undefined) env.TROPIS_REVIEW_RECORD = 'gate';
  const status = runWithCleanLog(root, 'npm', ['--prefix', '.tropis', 'test'], env);
  if (status !== 0) {
    process.stderr.write(`framework: npm --prefix .tropis test exited ${status}\n`);
    return status;
  }
  reportSharedSecrets(root);
  if (existsSync(script)) {
    const scripted = stageScript(root, 'framework', script, env);
    if (scripted !== 0) return scripted;
  }
  if (output === undefined) return 0;
  // The same call the review-record guard makes, so the gate names what the guard left
  // out. Imported here, not at the top: several guards copy this script into a scratch
  // .tropis/scripts/ without review-records.js and its imports.
  const { onPullRequest, reviewRecordFindings } = await import('./review-records.js');
  const missing = reviewRecordFindings(root, { pullRequest: onPullRequest() }).missing
    .map((entry) => entry.slice(0, entry.indexOf(': a handover report')));
  for (const name of missing) {
    process.stderr.write(`framework: ${name} has a handover report and no review record; the code stages run, and the gate holds until the record is written\n`);
  }
  appendFileSync(output, `review-record=${missing.join(' ')}\n`);
  return 0;
}

/**
 * Exit status of one stage, run from the project root. `--branch <branch>`
 * after `end-to-end` runs the stage as `branch deploy` runs its script, with
 * `TROPIS_ENVIRONMENT` and `TROPIS_BRANCH` set, and refuses as `branch` does
 * when the slot is empty or partial, the branch's environment is permanent,
 * or its name collides or cannot be made. `--file <path>` (a regular file
 * inside the project) selects one test of the unit or end-to-end stage, and
 * `--titles <pattern>` (end-to-end only, and only with `--file`) the tests
 * within it: the stage sees `TROPIS_TEST_FILE` and `TROPIS_TEST_TITLES`.
 * `--tests <all | JSON array>` (end-to-end only, never with `--file`) gives it the
 * tests a plan chose, in `TROPIS_TEST_FILES`, one path a line; `all` sets nothing.
 * Without them the three variables are removed from the stage's environment, so a
 * selection inherited from the caller's shell never reaches it. `--summary <file>`
 * (end-to-end only) also gets the tests the stage says failed. Each option
 * may be given once, in any order. `--output <file>` (framework only) leaves a
 * plan with a handover report and no review record to the gate: the tests run
 * with `TROPIS_REVIEW_RECORD=gate`, and once they and the project script pass,
 * `review-record=<plan file names>` is appended to the file. Without it the
 * variable is removed, so one set outside cannot defer the finding.
 * @param {string} root
 * @param {string | undefined} stage
 * @param {string[]} [rest] arguments after the stage
 * @returns {Promise<number>}
 */
async function runCommand(root, stage, rest = []) {
  if (!STAGES.includes(stage)) {
    process.stderr.write(`pipeline: unknown stage ${stage ?? ''}. Stages: ${STAGES.join(', ')}\n`);
    return 2;
  }
  let branch;
  let file;
  let titles;
  let output;
  let tests;
  let summary;
  for (let i = 0; i < rest.length; i += 1) {
    const option = rest[i];
    const repeated = (option === '--branch' && branch !== undefined)
      || (option === '--file' && file !== undefined)
      || (option === '--titles' && titles !== undefined)
      || (option === '--output' && output !== undefined)
      || (option === '--tests' && tests !== undefined)
      || (option === '--summary' && summary !== undefined);
    if (!['--branch', '--file', '--titles', '--output', '--tests', '--summary'].includes(option) || repeated) {
      process.stderr.write(`run: unknown argument ${option}\n`);
      return 2;
    }
    if (option === '--output') {
      if (stage !== 'framework') {
        process.stderr.write('run: --output is for framework only\n');
        return 2;
      }
      const value = rest[i + 1];
      if (value === undefined || value === '') {
        process.stderr.write('run: --output needs a file\n');
        return 2;
      }
      output = value;
      i += 1;
      continue;
    }
    if (option === '--file' && stage !== 'end-to-end' && stage !== 'unit') {
      process.stderr.write('run: --file is for unit and end-to-end only\n');
      return 2;
    }
    if (option !== '--file' && stage !== 'end-to-end') {
      process.stderr.write(`run: ${option} is for end-to-end only\n`);
      return 2;
    }
    const value = rest[i + 1];
    const noun = {
      '--branch': 'a branch', '--file': 'a path', '--titles': 'a pattern', '--tests': 'all or a JSON array', '--summary': 'a file',
    }[option];
    if (value === undefined || value === '') {
      process.stderr.write(`run: ${option} needs ${noun}\n`);
      return 2;
    }
    if (option === '--branch') branch = value;
    if (option === '--file') file = value;
    if (option === '--titles') titles = value;
    if (option === '--tests') tests = value;
    if (option === '--summary') summary = value;
    i += 1;
  }
  if (titles !== undefined && file === undefined) {
    process.stderr.write('run: --titles needs --file\n');
    return 2;
  }
  const wrongFile = file === undefined ? null : testFileProblem(root, file);
  if (wrongFile) {
    process.stderr.write(`run: ${wrongFile}\n`);
    return 2;
  }
  if (tests !== undefined && file !== undefined) {
    process.stderr.write('run: --tests and --file each choose the tests: give one\n');
    return 2;
  }
  const chosen = tests === undefined ? {} : chosenTests(root, tests);
  if (chosen.error) {
    process.stderr.write(`run: ${chosen.error}\n`);
    return 2;
  }
  let environment;
  if (branch !== undefined) {
    const slot = branchSlot(root);
    if (slot.error) {
      process.stderr.write(`${slot.error}\n`);
      return 1;
    }
    if (slot.slot === 'empty') {
      process.stderr.write('run: --branch needs pipeline/branch/\n');
      return 1;
    }
    const refusal = permanentRefusal(root, branch);
    if (refusal) {
      process.stderr.write(refusal);
      return 1;
    }
    const resolved = resolveEnvironment(root, branch, { checkCollision: true });
    if (resolved.message) process.stderr.write(resolved.message);
    if (resolved.status) return resolved.status;
    environment = resolved.name;
  }
  const env = stageEnv(root, secretsJob(stage, { branch, file }));
  if (!env) return 1;
  const secrets = process.env.TROPIS_SECRETS === undefined ? undefined : JSON.parse(process.env.TROPIS_SECRETS);
  if (branch !== undefined) {
    env.TROPIS_ENVIRONMENT = environment;
    env.TROPIS_BRANCH = branch;
  }
  const tooShort = stage === 'framework' || stage === 'deploy' ? [] : await nameSecrets(root, stage, { job: secretsJob(stage, { branch, file }), env, secrets });
  delete env.TROPIS_TEST_FILE;
  delete env.TROPIS_TEST_TITLES;
  delete env.TROPIS_TEST_FILES;
  if (chosen.tests) env.TROPIS_TEST_FILES = chosen.tests.join('\n');
  if (file !== undefined) env.TROPIS_TEST_FILE = file;
  if (titles !== undefined) env.TROPIS_TEST_TITLES = titles;
  const script = join(root, 'pipeline', `${stage}.sh`);
  if (stage === 'framework') {
    const keys = await newKeys(root);
    const checks = await frameworkChecks(root, script, env, output);
    return checks || keys;
  }
  if (!existsSync(script)) {
    process.stdout.write(`${stage}: empty — no pipeline/${stage}.sh\n`);
    return 0;
  }
  const status = stage === 'end-to-end' ? endToEndScript(root, script, env, summary) : stageScript(root, stage, script, env);
  if (stage === 'deploy') return status;
  return evidenceChecked(root, stage, {
    folders: uploadedFolders(root, stage), secrets, tooShort, summary, status,
  });
}

/**
 * Sets TROPIS_SECRET_NAMES for a stage's script: the names, without their values, of the
 * secrets it receives that are not marked as no password, for the helper that covers them
 * in a picture. Separated by commas, empty for none. A step given no TROPIS_SECRETS takes
 * them from the project's list; without one either, what the caller set stays.
 * @returns {Promise<string[]>} those too short to be covered in a picture, where the project
 *   keeps only listed ones: it then keeps none
 */
async function nameSecrets(root, stage, { job, env, secrets }) {
  const list = readSecrets(root);
  const own = secrets === undefined && list === null;
  const given = own ? (env.TROPIS_SECRET_NAMES ?? '').split(',') : list?.jobs[job] ?? Object.keys(secrets);
  const received = given.filter((name) => env[name]);
  if (!own) env.TROPIS_SECRET_NAMES = '';
  if (received.length === 0) return [];
  // Imported here: several guards copy this script without it into a scratch .tropis/scripts/.
  const { secretsToCover } = await import('./evidence-check.mjs');
  const { names, tooShort } = secretsToCover(root, Object.fromEntries(received.map((name) => [name, env[name]])));
  if (!own) env.TROPIS_SECRET_NAMES = names.join(',');
  if (['integration', 'end-to-end'].includes(stage)) sayTooShort(tooShort);
  return tooShort;
}

/** Says on the run that it keeps no picture, where a secret is too short to be covered in one. */
export function sayTooShort(tooShort) {
  if (tooShort.length === 0) return;
  const text = `No picture of this run is kept, because the value of ${tooShort.join(', ')} is too short to be covered in one. Give it six characters or more, or mark its name under "notPasswords" if it is no password.`;
  process.stdout.write(`evidence: ${text}\n`);
  warnOnRun(text);
}

/** The folders a stage left that the workflows upload: its coverage report, and its evidence where it is one that keeps any. */
const uploadedFolders = (root, stage) => [
  ...(stage === 'integration' || stage === 'end-to-end' ? [`${stage}-evidence`] : []),
  `coverage/${stage}`,
].filter((folder) => existsSync(join(root, folder)));

/**
 * After a stage's script, or a command of a project's own workflow, whether it passed or
 * failed: searches the folders it left for secrets, and leaves there only what may be uploaded.
 * When that finished and found nothing, writes `evidence=checked` to the file
 * `$GITHUB_OUTPUT` names, which every upload of the shipped workflows waits for. Where `CI`
 * is not set, as on a person's own computer, it moves and removes nothing.
 * @param {string} root
 * @param {string} who the stage, or what a message calls the command
 * @param {{ folders: string[], unit?: string, secrets?: Record<string, unknown>, tooShort: string[], summary?: string, status: number }} left
 *   `folders`: those that exist, from the root. `unit`: see `checkStage`.
 * @returns {Promise<number>} the script's status, or 1 when it passed and the check stops the upload
 */
export async function evidenceChecked(root, who, {
  folders, unit, secrets, tooShort, summary = process.env.GITHUB_STEP_SUMMARY, status,
}) {
  if (folders.length > 0) {
    // Imported here: several guards copy this script alone into a scratch .tropis/scripts/.
    const { checkStage } = await import('./evidence-check.mjs');
    const passed = checkStage(root, who, {
      folders,
      unit,
      secrets,
      tooShort,
      enforce: inCi(),
      log: (text) => process.stdout.write(text),
      fail: (text) => process.stderr.write(text),
      // A stage's own line on the summary may lack its line end.
      summarise: (text) => { if (summary) appendFileSync(summary, `\n\n${text}`); },
      warn: warnOnRun,
    });
    if (!passed) return status || 1;
  }
  if (folders.length > 0 && secrets === undefined) {
    warnOnRun('The step that ran this stage has no TROPIS_SECRETS, so what it left was not searched for the values of secrets. Copy the marked block around it from the same step of a workflow Tropis ships.');
  }
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, '\nevidence=checked\n');
  return status;
}

function parseGateArgs(argv) {
  let event;
  let summary;
  let branch = 'empty';
  let planFromStdin = false;
  const results = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--plan') {
      if (argv[i + 1] !== '-') return { error: 'gate: --plan reads the plan from stdin' };
      planFromStdin = true;
      i += 1;
    } else if (arg === '--event') {
      event = argv[i + 1];
      if (event === undefined) return { error: 'gate: --event needs push or pull_request' };
      i += 1;
    } else if (arg === '--branch') {
      branch = argv[i + 1];
      if (branch !== 'filled' && branch !== 'empty') return { error: 'gate: --branch needs filled or empty' };
      i += 1;
    } else if (arg === '--summary') {
      summary = argv[i + 1];
      if (summary === undefined) return { error: 'gate: --summary needs a file' };
      i += 1;
    } else {
      const eq = arg.indexOf('=');
      if (eq === -1) return { error: `gate: unknown argument ${arg}` };
      results[arg.slice(0, eq)] = arg.slice(eq + 1);
    }
  }
  if (!planFromStdin) return { error: 'gate: --plan - is required' };
  if (!event) return { error: 'gate: --event is required' };
  for (const stage of BEFORE_DEPLOY) {
    if (results[stage] === undefined) return { error: `gate: missing result for ${stage}` };
  }
  return { event, summary, results, branch };
}

function readPlan(text) {
  const plan = {};
  for (const line of text.split('\n')) {
    if (line === '') continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    plan[line.slice(0, eq)] = line.slice(eq + 1);
  }
  return plan;
}

/**
 * One stdout line, and the summary table appended to a file or written to
 * stderr. Exits 1 when it holds the deploy, so the gate job is the run's
 * required check: green means the run passed. A plan missing any stage means
 * the plan job did not finish; that is said on stderr and in the summary, no
 * `deploy=` line is printed, and it exits 1. A plan saying
 * `end-to-end-on=environment` needs an `end-to-end-deployed=<result>` argument too, which
 * stands in for the end-to-end result; without it the command exits 2. A
 * `review-record=<names>` argument naming plans with no review record holds it
 * too, and the summary names each plan below the table.
 */
function gateCommand({ event, summary, results, branch }) {
  const plan = readPlan(readFileSync(0, 'utf8'));
  if (STAGES.some((stage) => plan[stage] === undefined)) {
    const line = 'gate: no plan — the plan job did not finish, so this run cannot pass.\n';
    process.stderr.write(line);
    if (summary) appendFileSync(summary, line);
    return 1;
  }
  if (plan['end-to-end-on'] === 'environment' && results['end-to-end-deployed'] === undefined) {
    process.stderr.write('gate: missing result for end-to-end-deployed\n');
    return 2;
  }
  const decision = gateDecision({ plan, results, event, branch });
  const table = summaryTable({ plan, results, event, branch });
  if (summary) appendFileSync(summary, table);
  else process.stderr.write(table);
  process.stdout.write(`deploy=${decision}\n`);
  if (decision !== 'held') return 0;
  process.stderr.write(`gate: deploy held — ${holdReasons(plan, stageResults(plan, results))}\n`);
  return 1;
}

const HOST_OUTSIDE_ACTIONS =
  'host: whether the main branch is gated is read from GitHub, in the pipeline; nothing to check here.';

/**
 * Why the project's main branch is not gated, from `ungated` in
 * `.tropis/project.json`. A missing, unreadable or non-object file, or no key,
 * is no reason. A key that is not a string with words in it is an error.
 * @returns {{ reason: string | null } | { error: string }}
 */
export function ungatedReason(root) {
  let doc;
  try {
    doc = JSON.parse(readFileSync(join(root, '.tropis', 'project.json'), 'utf8'));
  } catch {
    return { reason: null };
  }
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc) || !('ungated' in doc)) {
    return { reason: null };
  }
  if (typeof doc.ungated !== 'string' || doc.ungated.trim() === '') {
    return { error: 'host: "ungated" in .tropis/project.json must say why the main branch is not gated, in words.' };
  }
  return { reason: doc.ungated.trim() };
}

/**
 * What keeps the default branch from being gated, in order. Any required check
 * counts, whatever its name, so a renamed job is not punished.
 * @param {{ allow_auto_merge?: unknown }} repository GitHub's answer for the repository
 * A repository answer with no allow_auto_merge is not a gap: GitHub leaves it out
 * for the pipeline's token.
 * @param {Array<{ type?: string }>} rules GitHub's active rules for the default branch
 * @returns {string[]}
 */
export function gateGaps(repository, rules) {
  const types = new Set(rules.map((rule) => rule && rule.type));
  const gaps = [];
  if (!types.has('pull_request')) gaps.push('no pull request is required');
  if (!types.has('required_status_checks')) gaps.push('no check is required');
  if (repository.allow_auto_merge === false) gaps.push('auto-merge is not allowed');
  return gaps;
}

const RELEASE_TAG_REF = /^refs\/tags\/v(\d+)\.(\d+)\.(\d+)$/;

/**
 * The highest release tag, by numeric comparison of its three parts. Only a tag
 * of the form `vX.Y.Z` is a release: `v1.5.0-rc.1` is not one.
 * @param {Array<{ ref?: string }>} refs GitHub's matching-refs answer
 * @returns {string | null} the tag's name without `refs/tags/`
 */
export function releaseTag(refs) {
  let best = null;
  for (const entry of refs) {
    const match = entry && typeof entry.ref === 'string' ? RELEASE_TAG_REF.exec(entry.ref) : null;
    if (!match) continue;
    const parts = match.slice(1, 4).map(Number);
    if (best === null || parts[0] > best.parts[0]
      || (parts[0] === best.parts[0] && (parts[1] > best.parts[1]
        || (parts[1] === best.parts[1] && parts[2] > best.parts[2])))) {
      best = { name: entry.ref.slice('refs/tags/'.length), parts };
    }
  }
  return best === null ? null : best.name;
}

/**
 * Whether a ruleset's ref pattern matches a ref, as GitHub matches them: `~ALL`
 * matches every ref; otherwise fnmatch, where `**` matches anything, `*` anything
 * but `/`, `?` one character other than `/`, and every other character itself.
 */
export function refMatches(pattern, ref) {
  if (pattern === '~ALL') return true;
  let source = '';
  for (let i = 0; i < pattern.length; i += 1) {
    const c = pattern[i];
    if (c === '*' && pattern[i + 1] === '*') {
      source += '.*';
      i += 1;
    } else if (c === '*') source += '[^/]*';
    else if (c === '?') source += '[^/]';
    else source += c.replace(/[\\^$.|+()[\]{}]/g, '\\$&');
  }
  return new RegExp(`^${source}$`).test(ref);
}

/**
 * The name of the first active tag ruleset that blocks updating `ref`: it has an
 * `update` rule, an include pattern matching the ref and no exclude pattern that
 * does. Missing fields mean no match.
 * @param {object[]} rulesets GitHub's full answers for each ruleset
 * @returns {string | null}
 */
export function tagProtection(rulesets, ref) {
  for (const ruleset of rulesets) {
    if (!ruleset || ruleset.enforcement !== 'active' || ruleset.target !== 'tag') continue;
    if (!Array.isArray(ruleset.rules) || !ruleset.rules.some((rule) => rule && rule.type === 'update')) continue;
    const refName = ruleset.conditions && ruleset.conditions.ref_name;
    if (!refName || !Array.isArray(refName.include)) continue;
    const exclude = Array.isArray(refName.exclude) ? refName.exclude : [];
    const matches = (pattern) => typeof pattern === 'string' && refMatches(pattern, ref);
    if (refName.include.some(matches) && !exclude.some(matches)) return ruleset.name;
  }
  return null;
}

function parseHostArgs(argv) {
  if (argv.length === 0) return {};
  if (argv.length === 2 && argv[0] === '--summary' && argv[1] !== '') return { summary: argv[1] };
  return { error: 'host: the only argument is --summary <file>' };
}

/**
 * gh's answer is held in the spawn buffer, whose 1 MiB default fails with ENOBUFS and
 * no exit status: in one project a page of 100 closed pull requests was about 1.8 MB.
 */
const GH_MAX_BUFFER = 64 * 1024 * 1024;

function askGitHub(args) {
  const result = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: GH_MAX_BUFFER });
  const failure = (why) => ({ error: `could not ask GitHub (gh ${args.join(' ')}): ${why}` });
  if (result.error) return failure(result.error.message);
  if (result.status !== 0) {
    const line = (result.stderr || '').split('\n').map((l) => l.trim()).find((l) => l !== '');
    return failure(line || `gh exited ${result.status}`);
  }
  try {
    return { value: JSON.parse(result.stdout) };
  } catch (error) {
    return failure(error.message);
  }
}

function readHost(repo) {
  const answer = askGitHub(['api', `repos/${repo}`]);
  if (answer.error) return answer;
  const repository = answer.value;
  if (repository === null || typeof repository !== 'object' || typeof repository.default_branch !== 'string') {
    return { error: `could not ask GitHub (gh api repos/${repo}): the answer has no default_branch` };
  }
  const branch = repository.default_branch;
  const rulesArgs = ['api', `repos/${repo}/rules/branches/${encodeURIComponent(branch)}?per_page=100`];
  const rules = askGitHub(rulesArgs);
  if (rules.error) return { branch, error: rules.error };
  if (!Array.isArray(rules.value)) {
    return { branch, error: `could not ask GitHub (gh ${rulesArgs.join(' ')}): the answer is not a list of rules` };
  }
  return {
    branch,
    gaps: gateGaps(repository, rules.value),
    autoMergeKnown: typeof repository.allow_auto_merge === 'boolean',
  };
}

/**
 * The highest release tag on GitHub and the tag ruleset that blocks moving it.
 * A repository with no release tag asks nothing more.
 * @returns {{ released: string | null, protectedBy?: string | null } | { error: string }}
 */
function readReleaseTags(repo) {
  const tagsArgs = ['api', `repos/${repo}/git/matching-refs/tags/v`];
  const tags = askGitHub(tagsArgs);
  if (tags.error) return tags;
  if (!Array.isArray(tags.value)) {
    return { error: `could not ask GitHub (gh ${tagsArgs.join(' ')}): the answer is not a list` };
  }
  const released = releaseTag(tags.value);
  if (released === null) return { released: null };
  const listArgs = ['api', `repos/${repo}/rulesets?targets=tag&per_page=100`];
  const list = askGitHub(listArgs);
  if (list.error) return list;
  if (!Array.isArray(list.value)) {
    return { error: `could not ask GitHub (gh ${listArgs.join(' ')}): the answer is not a list` };
  }
  const rulesets = [];
  for (const entry of list.value) {
    if (!entry || entry.enforcement !== 'active') continue;
    const full = askGitHub(['api', `repos/${repo}/rulesets/${entry.id}`]);
    if (full.error) return full;
    rulesets.push(full.value);
  }
  return { released, protectedBy: tagProtection(rulesets, `refs/tags/${released}`) };
}

function tagsMovableText(repo, tag) {
  return [
    `host: release tags can be moved: this project has released ${tag}, and no active tag ruleset blocks updating refs/tags/${tag}.`,
    'Apply the tag ruleset Tropis ships, which lets only a repository admin move a v* tag:',
    `  gh api repos/${repo}/rulesets -X POST --input .tropis/templates/release-tag-ruleset.json`,
    'It blocks neither creating nor deleting a tag: the promote pipeline creates the tag, and its rollback deletes it.',
    '',
  ].join('\n');
}

/**
 * Reports whether release tags can be moved, after the main branch's lines.
 * @returns {boolean} true when they can be: the host step fails
 */
function reportReleaseTags(repo, summary) {
  const tags = readReleaseTags(repo);
  const out = (line) => {
    process.stdout.write(line);
    if (summary) appendFileSync(summary, line);
  };
  if (tags.error) {
    out(`host: could not tell whether release tags can be moved: ${tags.error}\n`);
    return false;
  }
  if (tags.released === null) return false;
  if (tags.protectedBy !== null) {
    out(`host: release tags cannot be moved: the tag ruleset "${tags.protectedBy}" blocks updating refs/tags/${tags.released}.\n`);
    return false;
  }
  const text = tagsMovableText(repo, tags.released);
  process.stderr.write(text);
  if (summary) appendFileSync(summary, text);
  return true;
}

function notGatedText(repo, branch, gaps) {
  const subject = branch ? `the main branch ${branch}` : 'the main branch';
  return [
    `host: ${subject} is not gated: ${gaps.join('; ')}.`,
    'Only rulesets are read: a classic branch protection rule does not count.',
    'If your plan allows it (a public repository, or a private one on GitHub Pro, Team or Enterprise), apply the ruleset Tropis ships:',
    `  gh api repos/${repo}/rulesets -X POST --input .tropis/templates/main-branch-ruleset.json`,
    'and turn on Settings → General → Pull Requests → Allow auto-merge.',
    'Otherwise record why in .tropis/project.json, as "ungated": "<the reason>".',
    '',
  ].join('\n');
}

/**
 * Whether the default branch is gated by GitHub, or the project has said why
 * not. Fails until the branch requires a pull request and a check and GitHub
 * does not say auto-merge is off, or `.tropis/project.json` records `ungated`.
 * Once the repository holds a release tag, fails too while no active tag ruleset
 * blocks moving it.
 */
function hostCommand(root, { summary }) {
  const recorded = ungatedReason(root);
  if (recorded.error) {
    process.stderr.write(`${recorded.error}\n`);
    return 1;
  }
  if (recorded.reason !== null) {
    process.stdout.write(`host: the main branch is not gated — ${recorded.reason} (.tropis/project.json)\n`);
    if (summary) {
      appendFileSync(summary, `**The main branch is not gated.** ${recorded.reason} — recorded in .tropis/project.json.\n`);
    }
    return 0;
  }
  const repo = process.env.GITHUB_REPOSITORY || '';
  if (repo === '') {
    process.stderr.write('host: GITHUB_REPOSITORY is not set\n');
    return 1;
  }
  const answer = readHost(repo);
  const gaps = answer.error ? [answer.error] : answer.gaps;
  if (gaps.length === 0) {
    const line = answer.autoMergeKnown
      ? `host: ${answer.branch} requires a pull request and a passing check, and auto-merge is allowed.\n`
      : `host: ${answer.branch} requires a pull request and a passing check. GitHub does not tell the pipeline whether auto-merge is allowed, so that is not checked.\n`;
    process.stdout.write(line);
    if (summary) appendFileSync(summary, line);
    return reportReleaseTags(repo, summary) ? 1 : 0;
  }
  const text = notGatedText(repo, answer.branch, gaps);
  process.stderr.write(text);
  if (summary) appendFileSync(summary, text);
  if (!answer.error) reportReleaseTags(repo, summary);
  return 1;
}

/**
 * Whether a run's jobs show a green gate: a job named `gate`, or ending in
 * `/ gate` (a called workflow's jobs are named `<caller job> / <job>`), that
 * concluded `success`; or a job named `plan`, or ending in `/ plan`, whose step
 * `gate` concluded `success`. The plan job decides the gate when the plan starts
 * no stage job and nothing deploys, and the gate job is then skipped. The run's
 * own conclusion is not used: a closed pull request's run is `success` with
 * every stage skipped.
 * @param {{ name?: string, conclusion?: string, steps?: { name?: string, conclusion?: string }[] }[]} jobs
 * @returns {boolean}
 */
export function gateIsGreen(jobs) {
  const named = (job, name) => job.name === name || String(job.name).endsWith(`/ ${name}`);
  return jobs.some((job) => (named(job, 'gate') && job.conclusion === 'success')
    || (named(job, 'plan') && (job.steps ?? []).some((step) => step.name === 'gate' && step.conclusion === 'success')));
}

/** Runs whose head commit came from `repository` (owner/name). */
export function runsFromRepository(runs, repository) {
  return runs.filter((run) => run.head_repository?.full_name === repository);
}

/**
 * The first run, newest first, with a green gate. `jobsOf(run)` returns `{ jobs }` or
 * `{ error, permission? }`. A run whose jobs cannot be read is passed over, as a red one is:
 * GitHub answers 404 for a run that has just started, such as the one the merge starts by
 * closing the pull request. The newest such answer is returned when no run is green.
 * @returns {{ run?: object, error?: string, permission?: string }}
 */
export function firstGreenRun(runs, jobsOf) {
  let unread = {};
  for (const run of runs) {
    const answer = jobsOf(run);
    if (answer.error) {
      if (!unread.error) unread = answer;
    } else if (gateIsGreen(answer.jobs)) return { run };
  }
  return unread;
}

const PASSED_USAGE = 'passed: use --branch <ref> --repository <owner/name>, or --merged <commit>';

function parsePassedArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const arg = argv[i];
    const value = argv[i + 1];
    if (!['--branch', '--repository', '--merged', '--summary'].includes(arg)
      || value === undefined || value === '') return { error: PASSED_USAGE };
    opts[arg.slice(2)] = value;
  }
  const byBranch = opts.branch !== undefined && opts.repository !== undefined && opts.merged === undefined;
  const byMerge = opts.merged !== undefined && opts.branch === undefined && opts.repository === undefined;
  if (!byBranch && !byMerge) return { error: PASSED_USAGE };
  return { opts };
}

const PASSED_ACTIONS = 'actions: read';
const PASSED_PULLS = 'pull-requests: read';

/**
 * The warning for a lookup GitHub refused or could not answer. Names the token
 * permission the request needs, which is what a private repository withholds by default.
 */
function passedWarning(permission) {
  return 'The check for code that already passed could not ask GitHub, so nothing was skipped '
    + `and every stage ran. The job's token needs \`${permission}\`: grant it in the workflow `
    + 'that calls the pipeline, as `.tropis/templates/pipeline-caller.yml` does. '
    + '`node .tropis/scripts/pipeline.mjs permissions` says what to add.';
}

/** gh's answer to one request; one that could not be asked carries the permission it needs. */
function askWith(path, permission) {
  const answer = askGitHub(['api', path]);
  return answer.error ? { error: answer.error, permission } : answer;
}

/** The pipeline's workflow, as main-status.mjs names it. */
const MAIN_WORKFLOW = 'pipeline.yml';

/**
 * What GitHub says of one workflow's runs. Each answer is the value asked for, or
 * `{ error, permission? }`; a wrong shape carries no permission.
 * @param {string} repo owner/name
 * @param {string | number} workflow its file name or id
 */
function workflowOnGitHub(repo, workflow) {
  /** Its newest runs that match the query, newest first, as `{ runs }`. */
  const runs = (query) => {
    const answer = askWith(`repos/${repo}/actions/workflows/${workflow}/runs?${query}&per_page=10`, PASSED_ACTIONS);
    if (answer.error) return answer;
    if (!Array.isArray(answer.value?.workflow_runs)) return { error: 'the list of runs had an unexpected shape' };
    return { runs: answer.value.workflow_runs };
  };
  /** One run's jobs, as `{ jobs }`. An error names no permission: the list that gave the run needs the same one. */
  const jobsOf = (run) => {
    const answer = askGitHub(['api', `repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`]);
    const unread = (why) => ({ error: `the jobs of run ${run.id} could not be read: ${why}` });
    if (answer.error) return unread(answer.error);
    if (!Array.isArray(answer.value?.jobs)) return unread('the list of jobs had an unexpected shape');
    return { jobs: answer.value.jobs };
  };
  /**
   * The head commit a pull request passed at before it merged as `commit`, or `why` there
   * is none, with its number when there is one; `pulls` are those GitHub gives for it.
   */
  const passedMerge = (commit) => {
    const short = (hash) => String(hash).slice(0, 7);
    const asked = askWith(`repos/${repo}/commits/${commit}/pulls`, PASSED_PULLS);
    if (asked.error) return asked;
    if (!Array.isArray(asked.value)) return { error: 'the list of pull requests had an unexpected shape' };
    const pulls = asked.value;
    const pull = pulls.find((candidate) => candidate.merge_commit_sha === commit);
    if (!pull) return { pulls, why: `${short(commit)} was not merged from a pull request` };
    const head = pull.head?.sha;
    if (!head) return { error: 'the pull request has no head commit' };
    const listed = runs(`event=pull_request&head_sha=${encodeURIComponent(head)}`);
    if (listed.error) return listed;
    const found = firstGreenRun(listed.runs, jobsOf);
    if (found.error) return found;
    if (!found.run) return { pulls, number: pull.number, why: `pull request #${pull.number} has no green run at ${short(head)}` };
    return { pulls, commit: head, number: pull.number, branch: pull.head.ref, from: pull.head.repo?.full_name };
  };
  return { runs, jobsOf, passedMerge };
}

/**
 * Asks GitHub for a commit whose code passed this workflow, for a pull
 * request branch or for the commit a pull request merged as. Never throws:
 * `{ commit, line }` or `{ line }` only, and `line` always says what was found
 * or why nothing was. When a request GitHub could not answer is the reason,
 * `warning` also names the token permission that request needs.
 * @returns {{ commit?: string, line: string, warning?: string }}
 */
function findPassed(opts, env) {
  const nothing = (why) => ({ line: `passed: ${why}` });
  const failed = (error, permission) => {
    const result = nothing(`${error}; nothing is skipped`);
    if (permission) result.warning = passedWarning(permission);
    return result;
  };
  const repo = env.GITHUB_REPOSITORY;
  if (env.GITHUB_ACTIONS !== 'true') return nothing('not in GitHub Actions, so nothing is skipped');
  if (!repo) return nothing('GITHUB_REPOSITORY is not set; nothing is skipped');
  if (!env.GITHUB_RUN_ID) return nothing('GITHUB_RUN_ID is not set; nothing is skipped');
  const own = askWith(`repos/${repo}/actions/runs/${env.GITHUB_RUN_ID}`, PASSED_ACTIONS);
  if (own.error) return failed(own.error, own.permission);
  const workflow = own.value?.workflow_id;
  if (workflow === undefined) return failed('this run has no workflow_id');
  const github = workflowOnGitHub(repo, workflow);
  const short = (hash) => String(hash).slice(0, 7);

  if (opts.merged === undefined) {
    const listed = github.runs(`event=pull_request&branch=${encodeURIComponent(opts.branch)}`);
    if (listed.error) return failed(listed.error, listed.permission);
    const found = firstGreenRun(runsFromRepository(listed.runs, opts.repository), github.jobsOf);
    if (found.error) return failed(found.error, found.permission);
    if (!found.run) return nothing('no green run of this pull request, so it is planned from the whole diff');
    return { commit: found.run.head_sha, line: `passed: run ${found.run.id} passed at ${short(found.run.head_sha)}` };
  }

  const merge = github.passedMerge(opts.merged);
  if (merge.error) return failed(merge.error, merge.permission);
  if (!merge.commit) return nothing(`${merge.why}, so every stage runs`);
  return { commit: merge.commit, line: `passed: pull request #${merge.number} passed at ${short(merge.commit)}` };
}

function passedCommand(argv) {
  const parsed = parsePassedArgs(argv);
  if (parsed.error) {
    process.stderr.write(`${parsed.error}\n`);
    return 2;
  }
  const result = findPassed(parsed.opts, process.env);
  process.stderr.write(`${result.line}\n`);
  if (result.warning) process.stderr.write(`${result.warning}\n`);
  if (parsed.opts.summary) {
    const alert = result.warning ? `> [!WARNING]\n> ${result.warning}\n\n` : '';
    appendFileSync(parsed.opts.summary, `${result.line}\n\n${alert}`);
  }
  if (result.commit) process.stdout.write(`${result.commit}\n`);
  return 0;
}

/** Whether a run's jobs show the environment created: `branch-create` (or `… / branch-create`) concluded `success`. */
function createdEnvironment(jobs) {
  return jobs.some((job) => (job.name === 'branch-create' || String(job.name).endsWith('/ branch-create'))
    && job.conclusion === 'success');
}

/**
 * Whether an earlier run's creation of the environment may have been cut short
 * by a cancel. `runs` are this branch's earlier pull request runs, newest first,
 * the current run excluded. A run that created the environment answers no; a run
 * cancelled, skipped (a draft's run, whose jobs all skipped) or not completed says
 * nothing, and the next older one is asked; any other completed run answers no,
 * since the rule `createDecision` applies held from it on. No run left answers
 * yes. `jobsOf(run)` returns `{ jobs }` or `{ error, permission? }`; an error ends
 * the walk, carrying the permission.
 * @returns {{ cancelled: boolean, line: string } | { error: string, permission?: string }}
 */
export function cancelledCreateDecision(runs, jobsOf) {
  for (const run of runs) {
    const answer = jobsOf(run);
    if (answer.error) return { error: answer.error, permission: answer.permission };
    if (createdEnvironment(answer.jobs)) {
      return { cancelled: false, line: `cancelled-create: run ${run.id} created the environment` };
    }
    if (run.conclusion === 'cancelled' || run.conclusion === 'skipped' || run.status !== 'completed') continue;
    return {
      cancelled: false,
      line: `cancelled-create: run ${run.id} finished without a cancel, so the push decides as before`,
    };
  }
  return {
    cancelled: true,
    line: 'cancelled-create: no earlier run shows the environment created and none finished without a cancel or a skip, so this run creates it',
  };
}

const CANCELLED_CREATE_USAGE = 'cancelled-create: use --branch <ref> --repository <owner/name> [--summary <file>]';

function parseCancelledCreateArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 2) {
    const arg = argv[i];
    const value = argv[i + 1];
    if (!['--branch', '--repository', '--summary'].includes(arg)
      || value === undefined || value === '') return { error: CANCELLED_CREATE_USAGE };
    opts[arg.slice(2)] = value;
  }
  if (opts.branch === undefined || opts.repository === undefined) return { error: CANCELLED_CREATE_USAGE };
  return { opts };
}

function cancelledCreateWarning(permission) {
  return 'The pipeline could not ask GitHub whether an earlier run\'s creation of the environment '
    + 'was cancelled, so this run creates the environment again. The job\'s token needs '
    + `\`${permission}\`: grant it in the workflow that calls the pipeline, as `
    + '`.tropis/templates/pipeline-caller.yml` does. '
    + '`node .tropis/scripts/pipeline.mjs permissions` says what to add.';
}

/**
 * Asks GitHub whether an earlier run of this pull request's branch may have had
 * its creation of the environment cancelled. Never throws: `{ yes, line }`, with
 * `warning` when GitHub could not answer, which answers yes.
 * @returns {{ yes: boolean, line: string, warning?: string }}
 */
function findCancelledCreate(opts, env) {
  const no = (why) => ({ yes: false, line: `cancelled-create: ${why}` });
  const failed = (error, permission = PASSED_ACTIONS) => ({
    yes: true,
    line: `cancelled-create: ${error}; the environment is created again`,
    warning: cancelledCreateWarning(permission),
  });
  const repo = env.GITHUB_REPOSITORY;
  if (env.GITHUB_ACTIONS !== 'true') return no('not in GitHub Actions, so nothing is asked');
  if (!repo) return no('GITHUB_REPOSITORY is not set, so nothing is asked');
  if (!env.GITHUB_RUN_ID) return no('GITHUB_RUN_ID is not set, so nothing is asked');
  const root = projectRoot();
  if (!root) return no('not a git repository, so nothing is asked');
  const slot = branchSlot(root);
  if (slot.slot !== 'filled') return no('pipeline/branch/ is not filled, so there is no environment to ask about');
  const ask = (path) => {
    const answer = askGitHub(['api', path]);
    return answer.error ? { error: answer.error, permission: PASSED_ACTIONS } : answer;
  };
  const own = ask(`repos/${repo}/actions/runs/${env.GITHUB_RUN_ID}`);
  if (own.error) return failed(own.error, own.permission);
  const workflow = own.value?.workflow_id;
  if (workflow === undefined) return failed('this run has no workflow_id');
  const listed = ask(`repos/${repo}/actions/workflows/${workflow}/runs?event=pull_request&branch=${encodeURIComponent(opts.branch)}&per_page=10`);
  if (listed.error) return failed(listed.error, listed.permission);
  if (!Array.isArray(listed.value?.workflow_runs)) return failed('the list of runs had an unexpected shape');
  const runs = runsFromRepository(listed.value.workflow_runs, opts.repository)
    .filter((run) => String(run.id) !== String(env.GITHUB_RUN_ID));
  const jobsOf = (run) => {
    const answer = ask(`repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`);
    if (answer.error) return answer;
    if (!Array.isArray(answer.value?.jobs)) return { error: 'the list of jobs had an unexpected shape' };
    return { jobs: answer.value.jobs };
  };
  const decided = cancelledCreateDecision(runs, jobsOf);
  if (decided.error) return failed(decided.error, decided.permission);
  return { yes: decided.cancelled, line: decided.line };
}

function cancelledCreateCommand(argv) {
  const parsed = parseCancelledCreateArgs(argv);
  if (parsed.error) {
    process.stderr.write(`${parsed.error}\n`);
    return 2;
  }
  const result = findCancelledCreate(parsed.opts, process.env);
  process.stderr.write(`${result.line}\n`);
  if (result.warning) process.stderr.write(`${result.warning}\n`);
  if (parsed.opts.summary) {
    const alert = result.warning ? `> [!WARNING]\n> ${result.warning}\n\n` : '';
    appendFileSync(parsed.opts.summary, `${result.line}\n\n${alert}`);
  }
  if (result.yes) process.stdout.write('yes\n');
  return 0;
}

const PIPELINE_PERMISSIONS = Object.freeze(['actions', 'contents', 'pull-requests']);

/**
 * Which jobs that call the pipeline withhold a permission its own jobs read with.
 * A job's `permissions` replaces the workflow's; neither stated means the
 * repository's default, which is reported as `stated: false`.
 * @param {{ path: string, parsed: any }[]} workflows `parsed` is undefined for a file that did not parse
 * @returns {{ unreadable: string[], callers: number, gaps: { path: string, job: string, missing: string[], stated: boolean }[] }}
 */
export function permissionGaps(workflows) {
  const unreadable = [];
  const gaps = [];
  let callers = 0;
  const grants = (block, name) => {
    if (block === 'read-all' || block === 'write-all') return true;
    if (block === null || typeof block !== 'object') return false;
    return block[name] === 'read' || block[name] === 'write';
  };
  for (const { path, parsed } of workflows) {
    if (parsed === undefined) {
      unreadable.push(path);
      continue;
    }
    const jobs = parsed && typeof parsed === 'object' ? parsed.jobs : undefined;
    if (!jobs || typeof jobs !== 'object') continue;
    for (const [job, body] of Object.entries(jobs)) {
      if (!callsPipeline(body)) continue;
      callers += 1;
      const stated = body !== null && Object.hasOwn(body, 'permissions') ? true : Object.hasOwn(parsed, 'permissions');
      const block = Object.hasOwn(body, 'permissions') ? body.permissions : parsed.permissions;
      const missing = PIPELINE_PERMISSIONS.filter((name) => !grants(block, name));
      if (missing.length > 0) gaps.push({ path, job, missing, stated });
    }
  }
  return { unreadable, callers, gaps };
}

/** `pipeline.mjs permissions`: says which workflow that calls the pipeline withholds a permission it reads with. */
async function permissionsCommand(root, args) {
  if (args.length > 0) {
    process.stderr.write('permissions: takes no arguments\n');
    return 2;
  }
  const directory = join(root, '.github', 'workflows');
  const files = existsSync(directory)
    ? readdirSync(directory).filter((name) => /\.ya?ml$/.test(name)).sort()
    : [];
  return permissionsReport(files.map((name) => ({ path: `.github/workflows/${name}`, text: readFileSync(join(directory, name), 'utf8') })));
}

async function permissionsReport(files) {
  const { default: YAML } = await import('./load-yaml.mjs');
  const workflows = files.map(({ path, text }) => {
    try {
      return { path, parsed: YAML.parse(text) };
    } catch {
      return { path, parsed: undefined };
    }
  });
  const { unreadable, callers, gaps } = permissionGaps(workflows);
  for (const path of unreadable) process.stdout.write(`permissions: ${path} is not valid YAML, so it was not read\n`);
  for (const gap of gaps) {
    const none = gap.stated
      ? ''
      : " It states no permissions, so its token has the repository's default, which in a private repository set to read-only lacks actions: read.";
    process.stdout.write(`permissions: ${gap.path}, job ${gap.job}, does not grant ${gap.missing.join(', ')}.${none}\n`
      + 'Add to that job, with every other permission its stage and deploy scripts need (a job that lists permissions has only those):\n'
      + '    permissions:\n      actions: read\n      contents: read\n      pull-requests: read\n');
  }
  if (gaps.length > 0) return 1;
  process.stdout.write(callers === 0
    ? 'permissions: no workflow in .github/workflows calls the pipeline\n'
    : 'permissions: every workflow that calls the pipeline grants what it reads\n');
  return 0;
}

/** Commands for a host that has no wiring file, each with when to run it. */
function commandList() {
  const lines = [
    '# Always. Prints whether each stage runs, is empty, or is skipped. --passed "$PASSED" when the next command printed a commit.',
    'node .tropis/scripts/pipeline.mjs plan --base "$BASE" --head "$HEAD" --event "$EVENT"',
    '# On a push to a pull request, or to the main branch. Prints a commit whose code passed, or nothing.',
    'node .tropis/scripts/pipeline.mjs passed --branch "$HEAD_REF" --repository "$HEAD_REPO" --summary "$SUMMARY"',
    'node .tropis/scripts/pipeline.mjs passed --merged "$COMMIT" --summary "$SUMMARY"',
    '# After taking a release, on GitHub. Says which workflow calling the pipeline withholds a permission it needs.',
    'node .tropis/scripts/pipeline.mjs permissions',
    '# In each job that runs a stage, before it, where the host keeps files between jobs. Prints key= and paths for the host\'s cache; on an exact hit, set TROPIS_PACKAGES_READY=true for the steps after it.',
    'node .tropis/scripts/pipeline.mjs keep',
    '# Then, in a step of its own before any secret is present, naming what the job runs next: installs what pipeline/install.sh says. Without it, the first script\'s step installs.',
    'node .tropis/scripts/pipeline.mjs install "$STAGE"',
    '# Last in every job, also after a failure, on a machine that keeps its disk between jobs. Deletes every file the job left in its checkout, and those pipeline/clean.txt names. Not on GitHub Actions: set RUNNER_ENVIRONMENT=self-hosted and GITHUB_WORKSPACE to the checkout for this command alone.',
    'node .tropis/scripts/pipeline.mjs clean',
    '# When the plan says framework=run, before the framework stage.',
    'npm --prefix .tropis ci',
    '# When the plan says framework=run. It says skipped only on a push whose files passed. In GitHub Actions it also searches the new commits for known kinds of keys, and needs the whole history: fetch-depth 0. --output names the plans that lack a review record, for the gate.',
    'node .tropis/scripts/pipeline.mjs run framework --output "$OUTPUT"',
  ];
  for (const stage of STAGES) {
    if (stage === 'framework' || stage === 'deploy') continue;
    if (stage === 'sanity') {
      lines.push(
        '# Each stage below searches the coverage and evidence folders it left for secrets, where the host sets CI, and leaves there only what may be uploaded. Upload them only when the command wrote evidence=checked to the file $GITHUB_OUTPUT names; set that variable to a file of the job on another host.',
      );
    }
    lines.push(`# When the plan says ${stage}=run.`, `node .tropis/scripts/pipeline.mjs run ${stage}`);
    if (stage === 'end-to-end') {
      lines.push(
        '# Instead, when the plan has an end-to-end-tests= line, whose value is TESTS: the tests a pull request reaches.',
        'node .tropis/scripts/pipeline.mjs run end-to-end --tests "$TESTS" --summary "$SUMMARY"',
      );
    }
  }
  lines.push(
    '# In a workflow of the project\'s own, not in this order: runs its tests with the log cleaned, and searches the folder it uploads as for a stage. Name each secret the step has under env.',
    'node .tropis/scripts/pipeline.mjs run-own --secrets APP_PASSWORD,API_TOKEN --upload end-to-end-evidence -- npm run test:after-merge',
    '# After the five stages. Reads the plan on stdin, one result per stage, and whether the slot is filled.',
    'node .tropis/scripts/pipeline.mjs gate --plan - --event "$EVENT" --branch "$SLOT" '
      + 'framework="$FRAMEWORK" sanity="$SANITY" unit="$UNIT" '
      + 'integration="$INTEGRATION" end-to-end="$END_TO_END" end-to-end-deployed="$END_TO_END_DEPLOYED" review-record="$REVIEW_RECORD"',
    '# When the gate prints deploy=run on a push. That deploys the shared environment.',
    'node .tropis/scripts/pipeline.mjs run deploy',
    '# When the plan says create=run: a pull request that is not prose opens or reopens, or a push first gives it other changes. It labels the pull request tropis-environment first.',
    'node .tropis/scripts/pipeline.mjs branch create "$BRANCH" --if-open "$NUMBER"',
    '# On a pull request whose plan says end-to-end-on=environment, in one job holding the environment: deploy, then test.',
    'node .tropis/scripts/pipeline.mjs branch deploy "$BRANCH"',
    'node .tropis/scripts/pipeline.mjs run end-to-end --branch "$BRANCH"',
    '# On a push whose plan says end-to-end-owed=yes, one run at a time and first in its job, with the whole history fetched: prints end-to-end-tests=, the tests the pull requests merged since the last run that passed did not run. On none, stop there and pass.',
    'node .tropis/scripts/pipeline.mjs owed --commit "$COMMIT" --summary "$SUMMARY"',
    '# Then, when the plan says end-to-end-on=environment: create the main branch\'s own test environment, deploy, then test. Its result is the gate\'s end-to-end-deployed.',
    `node .tropis/scripts/pipeline.mjs branch create ${END_TO_END_MAIN}`,
    `node .tropis/scripts/pipeline.mjs branch deploy ${END_TO_END_MAIN}`,
    `node .tropis/scripts/pipeline.mjs run end-to-end --branch ${END_TO_END_MAIN} --tests "$TESTS" --summary "$SUMMARY"`,
    `# By hand, where the project keeps ${REACH_LIST}: checks it, and says which end-to-end tests the committed change reaches.`,
    'node .tropis/scripts/pipeline.mjs reach --base origin/<the main branch>',
    '# By hand, to run one end-to-end test on a pull request\'s environment: deploys only when it is missing or a file of the product differs from this commit, then runs one file. Where pipeline/end-to-end-list.sh exists, it first stops when that finds no test in the selection. Leave out --titles to run the whole file. It labels the pull request tropis-environment before it creates one.',
    'node .tropis/scripts/pipeline.mjs branch ready "$BRANCH" --file "$FILE" --titles "$TITLES" --summary "$SUMMARY"',
    'node .tropis/scripts/pipeline.mjs run end-to-end --branch "$BRANCH" --file "$FILE" --titles "$TITLES"',
    '# When the gate prints deploy=run for a pull request.',
    'node .tropis/scripts/pipeline.mjs branch deploy "$BRANCH"',
    '# When a pull request labelled tropis-environment closes, the plan says branch=filled and it does not say prose=yes.',
    'node .tropis/scripts/pipeline.mjs branch remove "$BRANCH"',
    '# On a push to the main branch, daily and by hand. Removes the environments pipeline/branch/list.sh prints whose pull request closed without a run.',
    'node .tropis/scripts/pipeline.mjs branch sweep',
    `# By hand, before a release, where the project keeps ${REACH_LIST}: exit 1, saying why, while an end-to-end test the main branch owes for the commit has failed or not finished. staging tag asks it too, and so does promote check where nothing goes to staging.`,
    'node .tropis/scripts/pipeline.mjs release-hold "$COMMIT"',
    '# Deploy to staging. Started by hand for one commit on the main branch, never on a push.',
    '# Every stage first, as on a push with nothing skipped; then, with a token that may push a tag:',
    'node .tropis/scripts/pipeline.mjs staging tag "$VERSION" --main origin/<the main branch>',
    'node .tropis/scripts/pipeline.mjs staging deploy',
    '# Promote to production: the project\'s own pipeline runs this before it tags <commit>.',
    'node .tropis/scripts/pipeline.mjs promote check "$COMMIT" --version "$VERSION" --message "$MESSAGE"',
  );
  return `${lines.join('\n')}\n`;
}

function toMainCommand(root, input) {
  const prose = readProse(root);
  const lines = input.split('\n').map((line) => line.replace(/\r$/, '')).filter((line) => line !== '');
  const answers = lines.map((path) => `${mayGoStraightToMain(path, prose) ? 'yes' : 'no'} ${path}`);
  if (answers.length > 0) process.stdout.write(`${answers.join('\n')}\n`);
  return 0;
}

/**
 * `reach [--base <revision>]`: what is wrong with the project's reach list, exit 1, or how
 * much it covers, naming the end-to-end tests no entry reaches by name: a pull request
 * runs those only when it changes one or reaches all. With `--base`, also what a pull
 * request of the committed change since it would run.
 * @param {string} root
 * @param {string[]} args
 * @returns {number}
 */
function reachCommand(root, args) {
  if (args.length > 0 && (args.length !== 2 || args[0] !== '--base' || args[1] === '')) {
    process.stderr.write('reach: takes --base <revision> and nothing else\n');
    return 2;
  }
  const reach = readReach(root);
  if (!reach) {
    process.stdout.write(`reach: no ${REACH_LIST}, so a pull request runs every end-to-end test\n`);
    return 0;
  }
  if (reach.problems.length > 0) {
    process.stderr.write(`${reach.problems.join('\n')}\n`);
    return 1;
  }
  process.stdout.write(`reach: ${reach.entries.length} entries, ${reach.tests.length} end-to-end tests\n`);
  const unnamed = reach.tests.filter((test) => !reach.entries.some(({ tests }) => tests.has(test)));
  if (unnamed.length > 0) process.stdout.write(`reach: no entry names ${unnamed.join(', ')}\n`);
  if (args.length === 0) return 0;
  const planned = planStages(root, { base: args[1], event: 'pull_request' });
  if (planned.error) {
    process.stderr.write(`${planned.error}\n`);
    return 1;
  }
  process.stdout.write(planned.reached
    ? `${reachParagraph(planned.reached)}\n`
    : `reach: the end-to-end stage is ${planned.stages['end-to-end']} for this change\n`);
  return 0;
}

/**
 * `owed [--commit <revision>] [--summary <file>]`: prints `end-to-end-tests=` with `all`,
 * the JSON array `run end-to-end --tests` takes, or `none`, for the main branch at that
 * commit, HEAD by default. On stderr, what is owed and one line for each commit whose run
 * did not settle it.
 * @param {string} root
 * @param {string[]} args
 * @returns {number}
 */
function owedCommand(root, args) {
  const opts = {};
  for (let i = 0; i < args.length; i += 2) {
    if (!['--commit', '--summary'].includes(args[i]) || opts[args[i]] !== undefined || !args[i + 1]) {
      process.stderr.write('owed: takes --commit <revision> and --summary <file>, each once\n');
      return 2;
    }
    opts[args[i]] = args[i + 1];
  }
  const resolved = git(root, ['rev-parse', '--verify', '--quiet', `${opts['--commit'] ?? 'HEAD'}^{commit}`]);
  if (resolved.status !== 0) {
    process.stderr.write(`owed: ${opts['--commit'] ?? 'HEAD'} is not a commit here\n`);
    return 2;
  }
  const owed = owedTests(root, { head: resolved.stdout.trim() });
  if (!owed) {
    process.stderr.write(`owed: no ${REACH_LIST}, so each pull request ran every end-to-end test\n`);
    process.stdout.write('end-to-end-tests=none\n');
    return 0;
  }
  const paragraph = owedParagraph(owed);
  process.stderr.write(`owed: ${paragraph}\n`);
  for (const { commit, state, every, tests } of owed.commits) {
    const ran = { failed: 'its end-to-end run failed', unfinished: 'its run has not finished' }[state] ?? 'its run ran none of them';
    process.stderr.write(`owed: ${commit.slice(0, 7)} adds ${every ? 'every test' : tests.length}; ${ran}\n`);
  }
  if (owed.permission) process.stderr.write(`owed: GitHub was asked with the job's token, which needs \`${owed.permission}\`\n`);
  if (opts['--summary'] !== undefined) appendFileSync(opts['--summary'], `${paragraph}\n\n`);
  const some = owed.tests.length > 0 ? JSON.stringify(owed.tests) : 'none';
  process.stdout.write(`end-to-end-tests=${owed.all ? 'all' : some}\n`);
  return 0;
}

function writePlan(outcome, { summary } = {}) {
  if (outcome.error) {
    process.stderr.write(`${outcome.error}\n`);
    process.exitCode = 1;
    return;
  }
  if (outcome.reason) process.stderr.write(`${outcome.reason}\n`);
  if (outcome.note) process.stderr.write(`${outcome.note}\n`);
  const lines = STAGES.map((stage) => `${stage}=${outcome.stages[stage]}`);
  if (outcome.endToEndOn) lines.push(`end-to-end-on=${outcome.endToEndOn}`);
  if (outcome.reached) {
    const { all, tests } = outcome.reached;
    if (all || tests.length > 0) lines.push(`end-to-end-tests=${all ? 'all' : JSON.stringify(tests)}`);
    const paragraph = reachParagraph(outcome.reached);
    process.stderr.write(`plan: ${paragraph}\n`);
    if (summary !== undefined) appendFileSync(summary, `${paragraph}\n\n`);
  }
  if (outcome.owed) {
    lines.push('end-to-end-owed=yes');
    // Not on the summary: the job that runs them writes what is owed when it starts.
    if (outcome.owed !== true) process.stderr.write(`plan: ${owedParagraph(outcome.owed)}\n`);
  }
  if (outcome.prose !== undefined) lines.push(`prose=${outcome.prose ? 'yes' : 'no'}`);
  if (outcome.create) lines.push(`create=${outcome.create}`);
  if (outcome.prose === true && outcome.branch === 'filled') {
    process.stderr.write('plan: only prose and framework files in this pull request, so no environment is created or removed\n');
  }
  if (outcome.passed) lines.push(`passed=${outcome.passed}`);
  if (outcome.branch) lines.push(`branch=${outcome.branch}`);
  process.stdout.write(`${lines.join('\n')}\n`);
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

// An async function, not top-level await: review-records.js imports this file, and
// `run framework` imports review-records.js while this module would still be evaluating,
// so with top-level await the two would wait on each other and Node exits 13.
if (ranDirectly) (async () => {
  const [command, ...args] = process.argv.slice(2);
  // In GitHub Actions, what this script writes to stderr itself is kept, and a failing
  // command ends with one annotation carrying it: a session that may not read a job's
  // log still reads the run's annotations. A stage script's own output goes to the
  // log through its filter and is not kept. Annotations go to stderr because the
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
    process.stdout.write(`${STAGES.join('\n')}\n`);
  } else if (command === 'plan') {
    if (args[0] === '--closed') {
      const withRevisions = args.length === 5 && args[1] === '--base' && args[3] === '--head'
        && args[2] !== '' && args[4] !== '';
      if (args.length !== 1 && !withRevisions) {
        process.stderr.write('plan: --closed takes --base and --head together, and nothing else\n');
        process.exitCode = 2;
      } else {
        const root = projectRoot();
        if (!root) {
          process.stderr.write('pipeline: not a git repository\n');
          process.exitCode = 1;
        } else {
          process.exitCode = closedPlan(root, withRevisions ? { base: args[2], head: args[4] } : undefined);
        }
      }
    } else {
      const parsed = parsePlanArgs(args);
      if (parsed.error) {
        process.stderr.write(`${parsed.error}\n`);
        process.exitCode = 2;
      } else {
        const root = projectRoot();
        if (!root) {
          process.stderr.write('pipeline: not a git repository\n');
          process.exitCode = 1;
        } else {
          const slot = branchSlot(root);
          if (slot.error) {
            process.stderr.write(`${slot.error}\n`);
            process.exitCode = 1;
          } else {
            const { action, before, summary, 'cancelled-create': cancelledCreate = false, 'other-base': otherBase = false, ...planOpts } = parsed.opts;
            const { event } = planOpts;
            const outcome = planStages(root, { ...planOpts, otherBase });
            outcome.branch = slot.slot;
            if (event !== undefined && outcome.stages) {
              outcome.endToEndOn = endToEndOn({
                stages: outcome.stages, branch: slot.slot, event, reach: existsSync(join(root, REACH_LIST)),
              });
            }
            if (action !== undefined && outcome.stages) {
              const revisions = { base: planOpts.base, head: planOpts.head ?? 'HEAD' };
              const prose = pullRequestProse(root, revisions);
              const headBefore = action === 'ready_for_review' ? planOpts.passed : before;
              const proseBefore = headBefore === undefined ? null
                : pullRequestProse(root, { base: revisions.base, head: headBefore });
              outcome.prose = prose === true;
              outcome.create = createDecision({
                branch: slot.slot, action, prose, proseBefore, cancelledCreate,
              });
            }
            writePlan(outcome, { summary });
          }
        }
      }
    }
    // Here once for the whole run, so no stage repeats it. A plan that failed runs no script.
    if (!process.exitCode) warnNoList(projectRoot());
  } else if (command === 'run') {
    const found = projectRoot();
    if (!found) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      process.exitCode = await runCommand(found, args[0], args.slice(1));
    }
  } else if (command === 'run-own') {
    const root = projectRoot();
    if (!root) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      const { runOwn } = await import('./own-tests.mjs');
      process.exitCode = await runOwn(root, args);
    }
  } else if (command === 'install') {
    const root = projectRoot();
    if (!root) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      process.exitCode = installCommand(root, args);
    }
  } else if (command === 'gate') {
    const parsed = parseGateArgs(args);
    if (parsed.error) {
      process.stderr.write(`${parsed.error}\n`);
      process.exitCode = 2;
    } else {
      process.exitCode = gateCommand(parsed);
    }
  } else if (command === 'branch') {
    const root = projectRoot();
    if (!root) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      process.exitCode = await branchCommand(root, args[0], args[1], args.slice(2));
    }
  } else if (command === 'environment') {
    const root = projectRoot();
    if (!root) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      process.exitCode = environmentCommand(root, args);
    }
  } else if (command === 'host') {
    const parsed = parseHostArgs(args);
    if (parsed.error) {
      process.stderr.write(`${parsed.error}\n`);
      process.exitCode = 2;
    } else if (process.env.GITHUB_ACTIONS !== 'true') {
      process.stdout.write(`${HOST_OUTSIDE_ACTIONS}\n`);
    } else {
      const root = projectRoot();
      if (!root) {
        process.stderr.write('pipeline: not a git repository\n');
        process.exitCode = 1;
      } else {
        process.exitCode = hostCommand(root, parsed);
      }
    }
  } else if (command === 'passed') {
    process.exitCode = passedCommand(args);
  } else if (command === 'cancelled-create') {
    process.exitCode = cancelledCreateCommand(args);
  } else if (command === 'permissions') {
    const root = args.length > 0 ? '' : projectRoot();
    if (root === null) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      process.exitCode = await permissionsCommand(root, args);
    }
  } else if (command === 'reach') {
    const root = projectRoot();
    if (!root) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      process.exitCode = reachCommand(root, args);
    }
  } else if (command === 'owed') {
    const root = projectRoot();
    if (!root) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      process.exitCode = owedCommand(root, args);
    }
  } else if (command === 'keep') {
    const root = projectRoot();
    if (!root) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      process.exitCode = keepCommand(root);
    }
  } else if (command === 'clean') {
    const { cleanCommand, ELSEWHERE } = await import('./clean-job.mjs');
    // It deletes, so it must find the project's own repository, whatever a job has set.
    for (const name of ELSEWHERE) delete process.env[name];
    const root = projectRoot();
    if (!root) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      process.exitCode = cleanCommand(root, args);
    }
  } else if (command === 'commands') {
    process.stdout.write(commandList());
  } else if (command === 'staging') {
    const root = projectRoot();
    if (!root) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      process.exitCode = await stagingCommand(root, args[0], args.slice(1));
    }
  } else if (command === 'promote') {
    const root = projectRoot();
    if (!root) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      const { promoteCommand } = await import('./release-candidate.mjs');
      process.exitCode = promoteCommand(root, args);
    }
  } else if (command === 'release-hold') {
    const root = projectRoot();
    if (!root) {
      process.stderr.write('pipeline: not a git repository\n');
      process.exitCode = 1;
    } else {
      const { releaseHoldCommand } = await import('./release-candidate.mjs');
      process.exitCode = releaseHoldCommand(root, args);
    }
  } else if (command === 'to-main') {
    if (args.length > 0) {
      process.stderr.write('usage: pipeline.mjs to-main, with paths on standard input, one per line\n');
      process.exitCode = 2;
    } else {
      const root = projectRoot();
      if (!root) {
        process.stderr.write('pipeline: not a git repository\n');
        process.exitCode = 1;
      } else {
        process.exitCode = toMainCommand(root, readFileSync(0, 'utf8'));
      }
    }
  } else {
    process.stderr.write('pipeline: unknown command\n');
    process.exitCode = 2;
  }
  const status = Number(process.exitCode ?? 0);
  if (annotate && status !== 0) process.stderr.write(failureAnnotation(command, args, status, said.join('')));
})();
