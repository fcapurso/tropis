// Shared machinery: no part of this file is project-owned.
/**
 * Which passed checks by hand have gone stale (framework/DECISIONS.md, FW-137). A check
 * names the screens it looked at on its `- **Screens:**` lines; a screen in the project's
 * docs/playbooks/test-coverage.yaml names the files behind it in `sources`. A passed
 * check goes stale once a file behind one of its screens changes after the newest passed
 * check of that screen: the board and the testing page then stop counting it, and
 * `/release` repeats its steps in the check on staging.
 *
 *   node .tropis/scripts/stale-checks.mjs [--all]
 *
 * Prints the stale checks, each step of theirs that asks more than how a screen looks,
 * and each screen a check names that the coverage file does not list with sources;
 * `--all` prints every passed check that names a screen, stale or current. Exit 0
 * whatever it could not read, 2 for any other argument.
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import YAML from './load-yaml.mjs';
import { COVERAGE_FILE, pathPattern } from './test-coverage.mjs';
import { VERIFICATION_DIR, splitLog } from './verification.js';

const USAGE = 'usage: stale-checks.mjs [--all]\n';

// What a step names beyond how a screen looks and reads, in /manual-check's own words:
// another account, signing in as someone, a log (not "log in"), developer tools, an
// email, a timer.
const ASKS_MORE = /\b(?:another account|sign(?:ed)? in as|log in as|logs?(?!\s+in\b)|developer tools|devtools|console|e-?mails?|timers?|wait (?:for|until))\b/i;

/** Whether a step's text asks for more than how a screen looks and reads. */
export function asksMore(text) {
  return ASKS_MORE.test(String(text ?? ''));
}

// git run in the project only: variables a calling git hook sets would point it elsewhere.
const GIT_LOCATION = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX'];
function gitIn(root, args) {
  const env = { ...process.env };
  for (const k of GIT_LOCATION) delete env[k];
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', env });
  if (r.error || r.status !== 0) {
    const first = (r.stderr ?? '').split('\n').map((l) => l.trim()).find((l) => l !== '');
    throw new GitFailure(`git ${args[0]} failed: ${first ?? r.error?.message ?? `exit ${r.status}`}`);
  }
  return r.stdout;
}
class GitFailure extends Error {}

function isTopLevel(root) {
  try {
    const top = gitIn(root, ['rev-parse', '--show-toplevel']).trim();
    if (realpathSync(top) !== realpathSync(root)) return false;
    gitIn(root, ['rev-parse', '--verify', '-q', 'HEAD']);
    return true;
  } catch {
    return false;
  }
}

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Screen id → the RegExps of its sources, for each screen with a non-empty, well-formed list.
function screenSources(data) {
  const out = new Map();
  const screens = isMap(data) && Array.isArray(data.screens) ? data.screens : [];
  for (const s of screens) {
    if (!isMap(s) || s.id === undefined || s.id === null) continue;
    const list = s.sources;
    if (!Array.isArray(list) || list.length === 0) continue;
    if (!list.every((p) => typeof p === 'string' && p.trim() !== '')) continue;
    out.set(String(s.id).trim(), list.map((p) => pathPattern(p.trim())));
  }
  return out;
}

// The lines of an entry outside fenced blocks.
function unfenced(text) {
  const lines = [];
  let fenced = false;
  for (const line of text.split('\n')) {
    if (line.startsWith('```')) {
      fenced = !fenced;
      continue;
    }
    if (!fenced) lines.push(line);
  }
  return lines;
}

// The numbered steps of an entry's tables, all rounds, that ask for more than a look.
function stepsAskingMore(lines) {
  const out = [];
  for (const line of lines) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    if (!/^\d+$/.test(cells[0] ?? '')) continue;
    const step = cells[1] ?? '';
    if (cells.slice(1, 3).some(asksMore)) out.push({ n: Number(cells[0]), step });
  }
  return out;
}

// The passed entries of one file that name a screen.
function countedEntries(text) {
  const out = [];
  for (const { heading, text: body } of splitLog(text)) {
    const lines = unfenced(body);
    const results = lines.filter((l) => l.startsWith('- **Result:**'));
    const last = results[results.length - 1];
    if (!last || !last.slice('- **Result:**'.length).trim().startsWith('pass')) continue;
    const screens = [];
    for (const line of lines.filter((l) => l.startsWith('- **Screens:**'))) {
      for (const m of line.matchAll(/`([^`]+)`/g)) {
        const id = m[1].trim();
        if (id !== '' && !screens.includes(id)) screens.push(id);
      }
    }
    if (screens.length === 0) continue;
    out.push({ heading, screens, lines });
  }
  return out;
}

const byFileThenHeading = (a, b) => (a.file === b.file
  ? (a.heading < b.heading ? -1 : a.heading > b.heading ? 1 : 0)
  : (a.file < b.file ? -1 : 1));

/**
 * The passed checks by hand that have gone stale in the project at `root`.
 * @param {string} root a git checkout's top level
 * @param {{ all?: boolean }} [options] `all`: every passed check that names a screen,
 *   each with `stale`, the current ones with `changed: []`.
 * @returns {{ state: 'known', checks: { file: string, heading: string, screens: string[],
 *   since: string | null, changed: string[], asksMore: { n: number, step: string }[],
 *   stale?: boolean }[], unknown: { file: string, screen: string }[], why?: string }
 *   | { state: 'unknown', why: string }} `heading` is the entry's `### ` line as written;
 *   `since` the short hash of the commit that last changed its file, null for a file
 *   not committed as it stands. Never throws: a git failure is `unknown`.
 */
export function staleChecks(root, { all = false } = {}) {
  try {
    return reading(root, all);
  } catch (e) {
    return { state: 'unknown', why: e instanceof GitFailure ? e.message : String(e?.message ?? e) };
  }
}

function reading(root, all) {
  if (!isTopLevel(root)) return { state: 'unknown', why: 'the project is not a git checkout' };
  const coverage = join(root, COVERAGE_FILE);
  if (!existsSync(coverage)) return { state: 'known', checks: [], unknown: [], why: `no ${COVERAGE_FILE}` };
  let data;
  try {
    data = YAML.parse(readFileSync(coverage, 'utf8'));
  } catch {
    return { state: 'unknown', why: `${COVERAGE_FILE} does not parse` };
  }
  const sources = screenSources(data);

  const dir = join(root, VERIFICATION_DIR);
  const names = existsSync(dir)
    ? readdirSync(dir).filter((n) => n.endsWith('.md') && n !== 'README.md').sort()
    : [];
  const entries = [];
  const unknownSeen = new Set();
  const unknown = [];
  const diffs = new Map();
  for (const name of names) {
    const file = `${VERIFICATION_DIR}/${name}`;
    const counted = countedEntries(readFileSync(join(root, file), 'utf8'));
    if (counted.length === 0) continue;
    const dirty = gitIn(root, ['status', '--porcelain', '--', file]).trim() !== '';
    const at = dirty ? '' : gitIn(root, ['log', '-1', '--format=%H', '--', file]).trim();
    let touched = [];
    if (at !== '') {
      if (!diffs.has(at)) diffs.set(at, gitIn(root, ['diff', '--name-only', at, 'HEAD']).split('\n').filter((f) => f !== ''));
      touched = diffs.get(at);
    }
    for (const entry of counted) {
      const perScreen = new Map();
      for (const screen of entry.screens) {
        const regexps = sources.get(screen);
        if (!regexps) {
          const key = `${file}\0${screen}`;
          if (!unknownSeen.has(key)) {
            unknownSeen.add(key);
            unknown.push({ file, screen });
          }
          continue;
        }
        perScreen.set(screen, touched.filter((f) => regexps.some((r) => r.test(f))));
      }
      entries.push({
        file, heading: entry.heading, screens: entry.screens, lines: entry.lines,
        since: at === '' ? null : at.slice(0, 7), perScreen,
      });
    }
  }

  const current = new Set();
  for (const e of entries) {
    for (const [screen, changed] of e.perScreen) if (changed.length === 0) current.add(screen);
  }
  const checks = [];
  for (const e of entries) {
    const stale = [...e.perScreen.keys()].some((s) => !current.has(s));
    if (!stale && !all) continue;
    const changed = stale ? [...new Set([...e.perScreen.values()].flat())].sort() : [];
    checks.push({
      file: e.file,
      heading: e.heading,
      screens: e.screens,
      since: e.since,
      changed,
      asksMore: stepsAskingMore(e.lines),
      ...(all ? { stale } : {}),
    });
  }
  checks.sort(byFileThenHeading);
  unknown.sort((a, b) => (a.file === b.file ? (a.screen < b.screen ? -1 : 1) : (a.file < b.file ? -1 : 1)));
  return { state: 'known', checks, unknown };
}

/** An entry heading's subject: the `### ` line without its leading date. */
export function subjectOf(heading) {
  const title = String(heading).replace(/^###\s*/, '');
  const dated = /^(\d{4}-\d{2}-\d{2})\s*(?:—\s*)?(.*)$/.exec(title);
  return dated ? dated[2] : title;
}

/** The lines the command prints for a reading. */
export function staleLines(result, { all = false } = {}) {
  if (result.state === 'unknown') return [`Cannot tell which checks by hand are stale: ${result.why}.`];
  if (result.why === `no ${COVERAGE_FILE}`) return [`No ${COVERAGE_FILE}: no check by hand can go stale.`];
  const lines = [];
  for (const c of result.checks) {
    const stale = all ? c.stale : true;
    const head = `${stale ? 'stale' : 'current'}: ${c.file} — ${subjectOf(c.heading)} — screens ${c.screens.join(', ')}`;
    lines.push(stale ? `${head} — changed since ${c.since}: ${c.changed.join(', ')}` : head);
    for (const s of c.asksMore) {
      lines.push(`  step ${s.n} asks more than how a screen looks ("${s.step}"): turn it into an end-to-end test`);
    }
  }
  if (!result.checks.some((c) => (all ? c.stale : true))) lines.push('No check by hand has gone stale.');
  for (const u of result.unknown) {
    lines.push(`unknown screen: ${u.file} names ${u.screen}, which ${COVERAGE_FILE} does not list with sources`);
  }
  return lines;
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
  const args = process.argv.slice(2);
  if (args.some((a) => a !== '--all')) {
    process.stderr.write(USAGE);
    process.exitCode = 2;
  } else {
    const all = args.includes('--all');
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
    process.stdout.write(staleLines(staleChecks(root, { all }), { all }).map((l) => `${l}\n`).join(''));
  }
}
