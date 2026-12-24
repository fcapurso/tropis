// Shared machinery: no part of this file is project-owned.
/**
 * Test coverage at each test level, as the published board shows it
 * (framework/DECISIONS.md, FW-082, amended by FW-084). Tropis measures nothing: the code
 * levels are the pipeline's stages that run tests, and count the criteria their tests'
 * tags name; the by-hand level is the verification log's passed entries. Line and branch
 * coverage is each stage's own test tool report, which the pipeline keeps and
 * coverage-summary.mjs summarises.
 *
 * A test names the acceptance criterion it covers with a comment of the form
 * `covers <level>: <backlog id>#<criterion number>`, several references separated by
 * commas, criterion numbers counting from 1 in the item's acceptanceCriteria. Text of that
 * form not followed by a reference is not a tag, so prose can show the form with
 * placeholders. The project's catalog guard refuses a tag that names nothing
 * (`tagProblems`).
 *
 * An item may say why a criterion is not tested: `untested`, a mapping from a criterion's
 * number to one line of reason (framework/DECISIONS.md, FW-136). Such a criterion, when
 * nothing covers it, is deliberately untested: not covered, and not a gap owed.
 *
 * Pure functions, but for `scanTags` and `tagFolderProblems`, which read the tree without
 * git: the self-check's exports have no `.git`.
 */
import { lstatSync, openSync, readSync, closeSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { STAGES } from './pipeline.mjs';

/** The stages whose scripts run tests: every stage but framework and deploy. */
export const CODE_LEVELS = Object.freeze(STAGES.filter((s) => s !== 'framework' && s !== 'deploy'));
export const LEVELS = Object.freeze([...CODE_LEVELS, 'by-hand']);

export const levelName = (level) => (level === 'by-hand' ? 'by hand' : level);

const COUNTED = new Set(['building', 'shipped']);
const MAX_BYTES = 1024 * 1024;
const SNIFF_BYTES = 8000;

const criteriaOf = (item) => (Array.isArray(item?.acceptanceCriteria) ? item.acceptanceCriteria : []);
const itemsOf = (catalog) => (Array.isArray(catalog) ? catalog : []).filter((e) => e && typeof e === 'object');
const squash = (text) => String(text).replace(/\s+/g, ' ').trim();

const TAG = /\bcovers (sanity|unit|integration|end-to-end): /g;
const FIRST_REF = /^\s*([a-z0-9][a-z0-9-]*)#(\d+)/;
const NEXT_REF = /^\s*,\s*([a-z0-9][a-z0-9-]*)#(\d+)/;

/** Whether a file's first bytes hold a NUL, the mark of a file that is not text. */
function isBinary(path) {
  const fd = openSync(path, 'r');
  try {
    const buffer = Buffer.alloc(SNIFF_BYTES);
    const read = readSync(fd, buffer, 0, SNIFF_BYTES, 0);
    return buffer.subarray(0, read).includes(0);
  } finally {
    closeSync(fd);
  }
}

/**
 * The tags one line of a file holds, each `{ file, line, level, id, n }`.
 * @param {string} file
 * @param {number} line
 * @param {string} text
 */
export function tagsInLine(file, line, text) {
  const tags = [];
  for (const match of String(text).matchAll(TAG)) {
    let rest = text.slice(match.index + match[0].length);
    let ref = rest.match(FIRST_REF);
    while (ref) {
      tags.push({ file, line, level: match[1], id: ref[1], n: Number(ref[2]) });
      rest = rest.slice(ref[0].length);
      ref = rest.match(NEXT_REF);
    }
  }
  return tags;
}

const SETTINGS = '.tropis/project.json';
/** Never read for tags, though the project names them: at any depth, and at the root. */
const NEVER = new Set(['.tropis', '.git', 'node_modules']);
const NEVER_AT_ROOT = new Set(['docs', 'coverage']);
const NEVER_READ = '.tropis, .git and node_modules are never read, nor docs and coverage at the root';

/** A named folder as its path from the root, or null when it is not such a path. */
function folderPath(name) {
  if (typeof name !== 'string') return null;
  const path = name.replace(/^(\.\/)+/, '').replace(/\/+$/, '');
  return path.split('/').some((part) => ['', '.', '..'].includes(part)) || path.includes('\\') ? null : path;
}

/**
 * The folders `.tropis/project.json` names under `tagFolders`, whose tags count although a
 * name on their path starts with a dot (framework/DECISIONS.md, FW-152). What is not such
 * a list, or not JSON, names none; `tagFolderProblems` reports it.
 * @param {string | null | undefined} text the settings file's text, or nothing when absent
 * @returns {string[]}
 */
export function tagFolders(text) {
  let named;
  try {
    named = JSON.parse(text)?.tagFolders;
  } catch {
    return [];
  }
  return Array.isArray(named) ? named.map(folderPath).filter((path) => path !== null) : [];
}

/**
 * Whether tags count in the files directly in `folder`, a path from the root or `''` for
 * the root itself. A name starting with a dot stops them, there and below, until a named
 * folder starts them again; some folders are never read. The one rule for every reader. A
 * folder holding its own `feature-catalog.yaml` is each reader's to leave out.
 * @param {string} folder
 * @param {string[]} [named]
 */
export function folderCounts(folder, named = []) {
  if (folder === '') return true;
  const parts = folder.split('/');
  if (NEVER_AT_ROOT.has(parts[0]) || parts.some((part) => NEVER.has(part))) return false;
  return parts.reduce((counts, part, i) => (
    named.includes(parts.slice(0, i + 1).join('/')) || (counts && !part.startsWith('.'))
  ), true);
}

const settingsText = (root) => {
  try {
    return readFileSync(join(root, SETTINGS), 'utf8');
  } catch {
    return null;
  }
};

/**
 * One line per fault in the project's `tagFolders`: a file that is not JSON, a value that
 * is not a list of paths, a folder that is not there, or one whose tags would still not
 * count. A name must match the disk's spelling, capitals included, and a link is not a
 * folder.
 * @param {string} root
 * @returns {string[]}
 */
export function tagFolderProblems(root) {
  const text = settingsText(root);
  const where = `"tagFolders" in ${SETTINGS}`;
  let named;
  try {
    named = JSON.parse(text)?.tagFolders;
  } catch {
    return text?.includes('tagFolders') ? [`${where} names no folder: the file is not valid JSON`] : [];
  }
  if (named === undefined) return [];
  if (!Array.isArray(named)) return [`${where} must be a list of folders, such as [".checks"]`];
  const problems = [];
  for (const name of named) {
    const path = folderPath(name);
    if (path === null) {
      problems.push(`${where} names ${JSON.stringify(name)}, which is not a folder's path from the repository root`);
      continue;
    }
    let at = root;
    let there = true;
    let another = false;
    for (const part of path.split('/')) {
      there = readdirSync(at, { withFileTypes: true }).some((e) => e.name === part && e.isDirectory());
      if (!there) break;
      at = join(at, part);
      another = another || existsSync(join(at, 'feature-catalog.yaml'));
    }
    if (!there) problems.push(`${where} names ${path}, which is not a folder here`);
    else if (another) problems.push(`${where} names ${path}, whose tags never count: it is in a folder with a feature-catalog.yaml of its own, another project`);
    else if (!folderCounts(path, [path])) problems.push(`${where} names ${path}, whose tags never count: ${NEVER_READ}`);
  }
  return problems;
}

/**
 * Every tag under `root`, sorted by file then line, in the folders `folderCounts` accepts
 * with the ones the project names. Skips any folder below the root holding a
 * `feature-catalog.yaml` (another project), the root's own catalog, files over 1 MiB, and
 * files that are not text. Symbolic links are not followed.
 * @param {string} root
 * @returns {{ file: string, line: number, level: string, id: string, n: number }[]}
 */
export function scanTags(root) {
  const tags = [];
  const named = tagFolders(settingsText(root));
  const walk = (dir, rel) => {
    const counts = folderCounts(rel, named);
    for (const dirent of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const name = dirent.name;
      const path = join(dir, name);
      const file = rel ? `${rel}/${name}` : name;
      if (dirent.isSymbolicLink()) continue;
      if (dirent.isDirectory()) {
        if (!folderCounts(file, named) && !named.some((folder) => folder.startsWith(`${file}/`))) continue;
        if (existsSync(join(path, 'feature-catalog.yaml'))) continue;
        walk(path, file);
        continue;
      }
      if (!counts || !dirent.isFile()) continue;
      if (!rel && name === 'feature-catalog.yaml') continue;
      if (lstatSync(path).size > MAX_BYTES || isBinary(path)) continue;
      readFileSync(path, 'utf8').split('\n').forEach((text, i) => {
        tags.push(...tagsInLine(file, i + 1, text));
      });
    }
  };
  walk(root, '');
  return tags.sort((a, b) => (a.file === b.file ? a.line - b.line : (a.file < b.file ? -1 : 1)));
}

/**
 * One line per tag that names an id no catalog item has, or a criterion number outside
 * the item's criteria.
 * @returns {string[]}
 */
export function tagProblems(tags, catalog) {
  const byId = new Map(itemsOf(catalog).map((e) => [e.id, e]));
  const problems = [];
  for (const t of tags) {
    const item = byId.get(t.id);
    if (!item) {
      problems.push(`${t.file}:${t.line}: covers names ${t.id}, which is not a backlog item`);
      continue;
    }
    const k = criteriaOf(item).length;
    if (t.n < 1 || t.n > k) {
      problems.push(`${t.file}:${t.line}: covers names ${t.id}#${t.n}, but ${t.id} has ${k} acceptance criteria`);
    }
  }
  return problems;
}

const isMapping = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Why criterion `n` (from 1) of `item` is not tested, trimmed, or null when the item
 * gives no reason for it.
 * @returns {string | null}
 */
export function untestedReason(item, n) {
  if (!isMapping(item?.untested)) return null;
  const reason = item.untested[String(n)];
  return typeof reason === 'string' && reason.trim() !== '' ? reason.trim() : null;
}

/**
 * One line per entry whose `untested` is not a mapping from its criteria's numbers to
 * reasons: not a mapping or empty, a key that is not one of its criteria, or a reason
 * that is not a line of text.
 * @returns {string[]}
 */
export function untestedProblems(catalog) {
  const problems = [];
  for (const e of itemsOf(catalog).filter((x) => 'untested' in x)) {
    if (!isMapping(e.untested) || Object.keys(e.untested).length === 0) {
      problems.push(`${e.id}: untested must map criterion numbers to reasons`);
      continue;
    }
    const k = criteriaOf(e).length;
    for (const [key, reason] of Object.entries(e.untested)) {
      if (!/^[1-9]\d*$/.test(key) || Number(key) > k) {
        problems.push(`${e.id}: untested names criterion ${key}, but ${e.id} has ${k} acceptance criteria`);
      } else if (typeof reason !== 'string' || reason.trim() === '') {
        problems.push(`${e.id}: untested gives criterion ${key} no reason`);
      }
    }
  }
  return problems;
}

/**
 * The criteria the verification log's passed entries close, as `<id>#<n>`. An entry is a
 * `### ` heading and the lines up to the next; it counts when its last Result line reads
 * pass. On its Closes lines a quoted criterion belongs to the nearest backticked catalog
 * id before it, and matches a criterion whose text is the same once whitespace is
 * collapsed. Fenced blocks, the log's template among them, are ignored. An entry whose
 * `### ` heading line, exactly as in the text, is in `skip` does not count: the stale
 * checks (stale-checks.mjs). The match is by heading alone, so an entry in another file
 * with the same heading as a stale one does not count either.
 * @param {string} logText
 * @param {object[]} catalog
 * @param {Set<string>} [skip]
 * @returns {Set<string>}
 */
export function manualCovers(logText, catalog, skip = new Set()) {
  const byId = new Map(itemsOf(catalog).map((e) => [e.id, e]));
  const entries = [];
  let fenced = false;
  let entry = null;
  for (const line of String(logText ?? '').split(/\r?\n/)) {
    if (line.startsWith('```')) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    if (line.startsWith('### ')) {
      entry = [];
      if (!skip.has(line)) entries.push(entry);
    } else if (entry) {
      entry.push(line);
    }
  }
  const covers = new Set();
  for (const lines of entries) {
    const results = lines.filter((l) => l.startsWith('- **Result:**'));
    const last = results[results.length - 1];
    if (!last || !last.slice('- **Result:**'.length).trim().startsWith('pass')) continue;
    for (const line of lines.filter((l) => l.startsWith('- **Closes:**'))) {
      let id = null;
      for (const token of line.matchAll(/`([^`]*)`|"([^"]*)"/g)) {
        if (token[1] !== undefined) {
          if (byId.has(token[1])) id = token[1];
          continue;
        }
        if (id === null) continue;
        const quote = squash(token[2]);
        const at = criteriaOf(byId.get(id)).findIndex((c) => squash(c) === quote);
        if (at >= 0) covers.add(`${id}#${at + 1}`);
      }
    }
  }
  return covers;
}

/**
 * The figures the publisher writes. Counted items are building and shipped ones with at
 * least one criterion, building first, each group in catalog order. Each level, code or
 * by hand, is the number of those criteria it covers. A criterion nothing covers whose
 * item says why carries `untested: <reason>` and is not a gap.
 * @param {{ catalog: object[], tags: object[], manual: Set<string> }} input
 */
export function coverageFacts({ catalog, tags, manual }) {
  const counted = itemsOf(catalog).filter((e) => COUNTED.has(e.status) && criteriaOf(e).length > 0);
  const ordered = [...counted.filter((e) => e.status === 'building'), ...counted.filter((e) => e.status === 'shipped')];
  const tagged = new Set(tags.map((t) => `${t.level} ${t.id}#${t.n}`));
  const coversAt = (level, ref) => (level === 'by-hand' ? manual.has(ref) : tagged.has(`${level} ${ref}`));
  const items = ordered.map((e) => ({
    id: e.id,
    title: e.title,
    status: e.status,
    criteria: criteriaOf(e).map((text, i) => {
      const levels = LEVELS.filter((level) => coversAt(level, `${e.id}#${i + 1}`));
      const reason = levels.length === 0 ? untestedReason(e, i + 1) : null;
      return { text, levels, ...(reason === null ? {} : { untested: reason }) };
    }),
  }));
  const all = items.flatMap((item) => item.criteria);
  const levels = {};
  for (const level of LEVELS) {
    levels[level] = { criteria: all.filter((c) => c.levels.includes(level)).length };
  }
  const covered = all.filter((c) => c.levels.length > 0).length;
  const untested = all.filter((c) => c.untested !== undefined).length;
  return { levels, criteria: all.length, covered, gaps: all.length - covered - untested, items };
}

/**
 * The figures of `coverageFacts` split between new work and legacy items
 * (framework/DECISIONS.md, FW-135): a legacy item's uncovered criteria are not gaps owed,
 * and its covered ones count as covered. A criterion carrying `untested` is not a gap
 * either (FW-136), so new work's deliberately untested criteria are criteria − covered −
 * gaps. `legacy` is a Set of item ids.
 * @param {{ items: { id: string, criteria: { levels: string[], untested?: string }[] }[] }} facts
 * @param {Set<string>} legacy
 * @returns {{ newWork: { criteria: number, covered: number, gaps: number }, legacy: { criteria: number, covered: number } }}
 */
export function coverageSplit(facts, legacy) {
  const split = { newWork: { criteria: 0, covered: 0, gaps: 0 }, legacy: { criteria: 0, covered: 0 } };
  for (const item of facts?.items ?? []) {
    const isLegacy = legacy.has(item.id);
    const side = isLegacy ? split.legacy : split.newWork;
    for (const c of item.criteria) {
      side.criteria += 1;
      if (c.levels.length > 0) side.covered += 1;
      else if (!isLegacy && c.untested === undefined) split.newWork.gaps += 1;
    }
  }
  return split;
}

const lcovNumber = (line, key) => {
  const value = Number(line.slice(key.length + 1));
  return Number.isFinite(value) ? value : 0;
};

/** When every path is absolute, strips the longest run of whole directories they share. */
function shownPaths(paths) {
  const slashed = paths.map((p) => p.replace(/\\/g, '/'));
  const absolute = (p) => p.startsWith('/') || /^[A-Za-z]:\//.test(p);
  if (slashed.length === 0 || !slashed.every(absolute)) return slashed;
  const dirs = slashed.map((p) => p.split('/').slice(0, -1));
  let shared = dirs[0].length;
  for (const d of dirs) {
    let i = 0;
    while (i < shared && i < d.length && d[i] === dirs[0][i]) i += 1;
    shared = i;
  }
  return slashed.map((p) => p.split('/').slice(shared).join('/'));
}

/** hit/found as a share, or null when nothing was found. */
const share = (hit, found) => (found !== undefined && found > 0 ? (hit ?? 0) / found : null);
const byShare = (a, b) => (a === null ? (b === null ? 0 : 1) : (b === null ? -1 : a - b));

/**
 * One row per record of an lcov report, from `SF:` to `end_of_record`, with only the
 * figures the record states (`LF`, `LH`, `BRF`, `BRH`, each undefined when absent):
 * nothing is counted from `DA` or `BRDA` lines and nothing is summed. Absolute paths
 * lose the directories they all share. Least covered first, by lines, then branches,
 * then path; a file with nothing found sorts last.
 * @param {string} text
 * @returns {{ path: string, LF?: number, LH?: number, BRF?: number, BRH?: number, lines: number | null, branches: number | null }[]}
 */
export function lcovRows(text) {
  const records = [];
  let record = null;
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('SF:')) {
      record = { path: line.slice(3) };
      records.push(record);
    } else if (line === 'end_of_record') {
      record = null;
    } else if (record) {
      for (const key of ['LF', 'LH', 'BRF', 'BRH']) {
        if (line.startsWith(`${key}:`)) record[key] = lcovNumber(line, key);
      }
    }
  }
  const shown = shownPaths(records.map((r) => r.path));
  const rows = records.map((r, i) => ({ ...r, path: shown[i], lines: share(r.LH, r.LF), branches: share(r.BRH, r.BRF) }));
  rows.sort((a, b) => byShare(a.lines, b.lines) || byShare(a.branches, b.branches) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return rows;
}
