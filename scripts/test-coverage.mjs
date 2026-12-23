// Shared machinery: no part of this file is project-owned.
/**
 * A project's tests listed against what its code exposes. Where the project keeps
 * docs/playbooks/test-coverage.yaml, every outside endpoint, every screen with its
 * journeys, and every tracked source path is listed there, each marked automated (the
 * test that watches it, which must exist), manual (why), planned (a backlog item in
 * feature-catalog.yaml that has neither shipped nor been dropped) or, for a source path
 * only, none (why it cannot affect the product's output). The check names each entry to
 * add, remove or correct.
 *
 * A reader lists what the code has. The source paths reader is this module's: the files
 * `git ls-files` tracks, where the project root is itself a checkout's top level. The
 * endpoint and screen readers are the project's: shell commands named in
 * .tropis/project.json as "testCoverage": { "endpoints": ..., "screens": ... }, run from
 * the project root, each printing one id per line. A reader not named is skipped, and
 * the check says so once.
 *
 * A screen entry may carry `sources`, the path patterns of the tracked files behind the
 * screen, which stale-checks.mjs reads to tell when a check by hand of it goes stale;
 * each must match a tracked file.
 *
 * A paths entry is a pattern over tracked files: `**` any number of whole segments,
 * `*` any characters but `/`, `?` one character but `/`, a trailing `/` everything under
 * that folder. Each file belongs to the first entry, in file order, that matches it.
 *
 * Installed at .tropis/scripts/ and read by .tropis/guards/test-coverage-file.test.js.
 * Run from the project root, it prints what it skipped and each finding, and exits 1
 * when there is a finding.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import YAML from './load-yaml.mjs';

export const COVERAGE_FILE = 'docs/playbooks/test-coverage.yaml';

const F = COVERAGE_FILE;
const KINDS = ['endpoints', 'screens'];
const NOUN = { endpoints: 'endpoint', screens: 'screen' };
const MARKS = ['automated', 'manual', 'planned', 'none'];
const SAYS = {
  automated: 'which test watches it',
  manual: 'why it is not automated',
  planned: 'which backlog item',
  none: "why it cannot affect the product's output",
};
const ENDED = { shipped: 'has shipped', dropped: 'was dropped' };
const READER_TIMEOUT = 120000;

const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
const escape = (s) => s.replace(/[.+^${}()|[\]\\]/g, '\\$&');

function segment(seg) {
  let out = '';
  for (const c of seg) {
    if (c === '*') out += '[^/]*';
    else if (c === '?') out += '[^/]';
    else out += escape(c);
  }
  return out;
}

/** The RegExp a paths entry's pattern stands for, anchored at both ends. */
export function pathPattern(pattern) {
  const segs = String(pattern).split('/');
  if (segs.length > 1 && segs[segs.length - 1] === '') segs[segs.length - 1] = '**';
  const last = segs.length - 1;
  let out = '';
  segs.forEach((seg, i) => {
    if (seg === '**') out += i === last ? '(?:[^/]+/)*[^/]+' : '(?:[^/]+/)*';
    else out += segment(seg) + (i === last ? '' : '/');
  });
  return new RegExp(`^${out}$`);
}

// The marks an entry carries, among those it may carry.
function markOf(entry, allowed) {
  const present = MARKS.filter((m) => Object.hasOwn(entry, m));
  return present.length === 1 && allowed.includes(present[0]) ? present[0] : null;
}

/**
 * The findings for one coverage file, except those of a reader that failed.
 * @param {{ text: string,
 *   found: { endpoints: string[] | null, screens: string[] | null, paths: string[] | null },
 *   exists: (path: string) => boolean, backlog: Map<string, string> }} input
 *   `found` holds what each reader listed, or null where it was not read; `paths` is
 *   the tracked files, in `git ls-files` order.
 * @returns {string[]}
 */
export function coverageFindings(input) {
  const { checked, compared } = findingParts(input);
  return [...checked, ...compared];
}

// The shape and mark findings, and apart from them the comparison ones, so a reader's
// failure can be put between the two.
function findingParts({ text: source, found, exists, backlog }) {
  const doc = YAML.parseDocument(source);
  if (doc.errors.length > 0) return { checked: [`${F}: not valid YAML: ${doc.errors[0].message}`], compared: [] };
  const data = doc.toJS();
  if (!isMap(data)) return { checked: [`${F}: must be a map with endpoints, screens and paths lists`], compared: [] };

  const shape = [];
  const values = [];
  const lists = {};
  for (const key of [...KINDS, 'paths']) {
    if (data[key] === undefined || data[key] === null) lists[key] = [];
    else if (Array.isArray(data[key])) lists[key] = data[key];
    else {
      shape.push(`${F}: ${key} must be a list`);
      lists[key] = [];
    }
  }

  const checkValue = (what, entry, mark) => {
    const value = text(entry[mark]);
    if (value === '') {
      values.push(`${F}: ${what}: ${mark} must say ${SAYS[mark]}`);
    } else if (mark === 'automated') {
      if (!exists(value)) values.push(`${F}: ${what} is automated by ${value}, which does not exist`);
    } else if (mark === 'planned') {
      const status = backlog.get(value);
      if (status === undefined) values.push(`${F}: ${what} is planned in ${value}, which is not a backlog item`);
      else if (ENDED[status]) values.push(`${F}: ${what} is planned in ${value}, which ${ENDED[status]}: mark it automated or manual`);
    }
  };

  const listed = {};
  const sources = [];
  for (const kind of KINDS) {
    const noun = NOUN[kind];
    const ids = [];
    lists[kind].forEach((entry, i) => {
      const id = isMap(entry) ? text(entry.id) : '';
      if (id === '') {
        shape.push(`${F}: ${kind} entry ${i + 1} has no id`);
        return;
      }
      if (ids.includes(id)) {
        shape.push(`${F}: ${noun} ${id} is listed twice`);
        return;
      }
      ids.push(id);
      if (kind === 'endpoints') {
        const mark = markOf(entry, ['automated', 'manual', 'planned']);
        if (mark === null) shape.push(`${F}: ${noun} ${id} must be marked with exactly one of automated, manual or planned`);
        else checkValue(`${noun} ${id}`, entry, mark);
        return;
      }
      const journeys = Array.isArray(entry.journeys) ? entry.journeys : [];
      if (journeys.length === 0) shape.push(`${F}: screen ${id} names no journey`);
      for (const j of journeys) {
        const name = isMap(j) ? text(j.journey) : '';
        if (name === '') {
          shape.push(`${F}: screen ${id} has a journey with no name`);
          continue;
        }
        const mark = markOf(j, ['automated', 'manual', 'planned']);
        if (mark === null) shape.push(`${F}: screen ${id}, journey ${name} must be marked with exactly one of automated, manual or planned`);
        else checkValue(`screen ${id}, journey ${name}`, j, mark);
      }
      if (Object.hasOwn(entry, 'sources')) {
        const ok = Array.isArray(entry.sources) && entry.sources.every((p) => typeof p === 'string' && p.trim() !== '');
        if (ok) sources.push({ id, patterns: entry.sources.map((p) => p.trim()) });
        else shape.push(`${F}: screen ${id}: sources must be a list of path patterns`);
      }
    });
    listed[kind] = ids;
  }

  const patterns = [];
  lists.paths.forEach((entry, i) => {
    const path = isMap(entry) ? text(entry.path) : '';
    if (path === '') {
      shape.push(`${F}: paths entry ${i + 1} has no path`);
      return;
    }
    if (patterns.includes(path)) {
      shape.push(`${F}: paths entry ${path} is listed twice`);
      return;
    }
    patterns.push(path);
    const mark = markOf(entry, MARKS);
    if (mark === null) shape.push(`${F}: paths entry ${path} must be marked with exactly one of automated, manual, planned or none`);
    else checkValue(`paths entry ${path}`, entry, mark);
  });

  const compared = [];
  for (const kind of KINDS) {
    const read = found[kind];
    if (!read) continue;
    const noun = NOUN[kind];
    for (const id of read) {
      if (!listed[kind].includes(id)) compared.push(`${F}: ${noun} ${id} is found by the ${noun} reader and not listed: add an entry for it`);
    }
    for (const id of listed[kind]) {
      if (!read.includes(id)) compared.push(`${F}: ${noun} ${id} is listed and the ${noun} reader does not find it: remove its entry`);
    }
  }
  if (found.paths) {
    const regexps = patterns.map(pathPattern);
    const taken = new Set();
    for (const file of found.paths) {
      const i = regexps.findIndex((r) => r.test(file));
      if (i === -1) compared.push(`${F}: ${file} is tracked and no paths entry matches it: add an entry that does`);
      else taken.add(i);
    }
    patterns.forEach((p, i) => {
      if (!taken.has(i)) compared.push(`${F}: paths entry ${p} matches no tracked file an earlier entry does not: remove it`);
    });
  }
  if (found.paths) {
    for (const { id, patterns: own } of sources) {
      for (const p of own) {
        const r = pathPattern(p);
        if (!found.paths.some((file) => r.test(file))) compared.push(`${F}: screen ${id}: sources pattern ${p} matches no tracked file`);
      }
    }
  }

  return { checked: [...shape, ...values], compared };
}

// git run in the project only: variables a calling git hook sets would point it elsewhere.
const GIT_LOCATION = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX'];
function gitIn(root, args) {
  const env = { ...process.env };
  for (const k of GIT_LOCATION) delete env[k];
  return spawnSync('git', args, { cwd: root, encoding: 'utf8', env });
}

// The tracked files, or null where the root is not itself a checkout's top level.
function trackedFiles(root) {
  const top = gitIn(root, ['rev-parse', '--show-toplevel']);
  if (top.status !== 0 || top.error) return null;
  let same;
  try {
    same = realpathSync(top.stdout.trim()) === realpathSync(root);
  } catch {
    same = false;
  }
  if (!same) return null;
  const ls = gitIn(root, ['ls-files', '-z']);
  if (ls.status !== 0 || ls.error) return null;
  return ls.stdout.split('\0').filter((f) => f !== '');
}

function failure(r) {
  if (r.error) return r.error.code === 'ETIMEDOUT' ? `timed out after ${READER_TIMEOUT / 1000} seconds` : r.error.message;
  if (r.signal) return `signal ${r.signal}`;
  return `exit ${r.status}`;
}

function runReader(root, command) {
  const r = spawnSync(command, { shell: true, cwd: root, encoding: 'utf8', timeout: READER_TIMEOUT });
  if (r.error || r.status !== 0) {
    const first = (r.stderr ?? '').split('\n').map((l) => l.trim()).find((l) => l !== '');
    return { failed: `${failure(r)}, ${first ?? 'no output'}` };
  }
  const ids = [];
  for (const line of r.stdout.split('\n')) {
    const id = line.trim();
    if (id !== '' && !ids.includes(id)) ids.push(id);
  }
  return { ids };
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return {};
  }
}

function readBacklog(root) {
  const backlog = new Map();
  const path = join(root, 'feature-catalog.yaml');
  if (!existsSync(path)) return backlog;
  let items;
  try {
    items = YAML.parse(readFileSync(path, 'utf8'));
  } catch {
    return backlog;
  }
  if (!Array.isArray(items)) return backlog;
  for (const item of items) {
    if (isMap(item) && item.id !== undefined) backlog.set(String(item.id), String(item.status));
  }
  return backlog;
}

/**
 * The coverage check for the project at `root`.
 * @returns {{ findings: string[], skipped: string[] }} `skipped` says, once each, what
 *   was not checked and why.
 */
export function projectCoverage(root) {
  const file = join(root, COVERAGE_FILE);
  if (!existsSync(file)) {
    return {
      findings: [],
      skipped: [`No ${COVERAGE_FILE}: test coverage is not checked. To start, copy .tropis/templates/test-coverage.yaml there (.tropis/README.md, Your test strategy).`],
    };
  }
  const settings = readJson(join(root, '.tropis/project.json'));
  const readers = isMap(settings.testCoverage) ? settings.testCoverage : {};
  const skipped = [];
  const readerFindings = [];
  const found = { endpoints: null, screens: null, paths: null };
  for (const kind of KINDS) {
    const command = typeof readers[kind] === 'string' ? readers[kind].trim() : '';
    if (command === '') {
      const Label = kind === 'endpoints' ? 'Endpoints' : 'Screens';
      skipped.push(`${Label} are not checked against the code: .tropis/project.json names no testCoverage.${kind} reader.`);
      continue;
    }
    const r = runReader(root, command);
    if (r.failed) readerFindings.push(`${F}: the ${NOUN[kind]} reader \`${command}\` failed: ${r.failed}`);
    else found[kind] = r.ids;
  }
  found.paths = trackedFiles(root);
  if (found.paths === null) skipped.push('Source paths are not checked: the repository root is not a git checkout.');

  const exists = (p) => {
    if (isAbsolute(p) || p.split(/[\\/]/).includes('..')) return false;
    return existsSync(resolve(root, p));
  };
  const { checked, compared } = findingParts({
    text: readFileSync(file, 'utf8'), found, exists, backlog: readBacklog(root),
  });
  return { findings: [...checked, ...readerFindings, ...compared], skipped };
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
  const root = process.cwd();
  const { findings, skipped } = projectCoverage(root);
  const lines = [...skipped, ...findings];
  if (findings.length === 0 && existsSync(join(root, COVERAGE_FILE))) {
    lines.push('Test coverage: every listed entry matches what the readers find.');
  }
  if (lines.length > 0) process.stdout.write(`${lines.join('\n')}\n`);
  process.exitCode = findings.length > 0 ? 1 : 0;
}
