// Shared machinery: no part of this file is project-owned.
/**
 * Criteria coverage read from git history: which items are legacy, and how covered
 * criteria moved over time (framework/DECISIONS.md, FW-135).
 *
 * The legacy rule, stated once for every reader: an item is legacy when it was already
 * `shipped` in feature-catalog.yaml at the parent of the oldest commit, on HEAD's
 * first-parent history, that added a covers tag where `scanTags` reads tags. Such an item
 * shipped before tests could name its criteria: its uncovered criteria are not gaps owed,
 * and its covered ones count as covered. When no commit ever added a tag, every shipped
 * item is legacy; when the history starts with tags, nothing is. The folders the project
 * names in `tagFolders` at the commit asked about count for the whole history, the time
 * before they were named included (FW-152).
 *
 * Every function answers rather than throws: the board's commit hook builds the board,
 * and a git failure there must not fail a commit. A history that cannot say is
 * `{ state: 'unknown', why }`.
 */
import { spawnSync } from 'node:child_process';
import YAML from './load-yaml.mjs';
import {
  coverageFacts, coverageSplit, folderCounts, manualCovers, tagFolders, tagsInLine,
} from './coverage.js';
import { LEGACY_LOG, VERIFICATION_DIR } from './verification.js';

const TAG_PATTERN = 'covers (sanity|unit|integration|end-to-end): [a-z0-9][a-z0-9-]*#[0-9]';
/**
 * Where no setting makes `scanTags` look, `.tropis` apart, as git pathspecs. A folder
 * holding its own catalog is left out after the search.
 */
const ANY_FOLDER = [
  '.',
  ':(exclude)docs',
  ':(exclude)coverage',
  ':(exclude)feature-catalog.yaml',
  ':(exclude,glob)**/node_modules/**',
];
/**
 * Where to search with these folders named. Git cannot take one folder back out of an
 * exclusion, so once a folder is named every hidden one is searched, and `folderCounts`
 * says which finds count.
 */
const pathspecs = (named) => [...ANY_FOLDER, `:(exclude,glob)**/${named.length === 0 ? '.*' : '.tropis'}/**`];
const MAX_POINTS = 60;
const BUFFER = 256 * 1024 * 1024;

const git = (root, args, input) => spawnSync('git', args, {
  cwd: root, encoding: input === undefined ? 'utf8' : 'buffer', maxBuffer: BUFFER, input,
});
const lines = (text) => String(text ?? '').split('\n').filter((l) => l !== '');
const unknown = (why) => ({ state: 'unknown', why });

/** Whether `root` is inside a git checkout in which `at` names a commit. */
function hasHistory(root, at) {
  return git(root, ['rev-parse', '--verify', '--quiet', `${at}^{commit}`]).status === 0;
}

/**
 * The text of each path at `commit`, read in one `git cat-file --batch`; a path the
 * commit lacks is absent from the map.
 * @returns {Map<string, string>}
 */
export function filesAt(root, commit, paths) {
  const out = new Map();
  if (paths.length === 0) return out;
  const r = git(root, ['cat-file', '--batch'], Buffer.from(paths.map((p) => `${commit}:${p}\n`).join('')));
  if (r.status !== 0) return out;
  const buf = r.stdout;
  let at = 0;
  for (const path of paths) {
    const eol = buf.indexOf(10, at);
    if (eol === -1) break;
    const header = buf.subarray(at, eol).toString('utf8');
    at = eol + 1;
    const m = /^[0-9a-f]+ (\w+) (\d+)$/.exec(header);
    if (!m) continue;
    const size = Number(m[2]);
    if (m[1] === 'blob') out.set(path, buf.subarray(at, at + size).toString('utf8'));
    at += size + 1;
  }
  return out;
}

/** Every tracked path at `commit`. */
function pathsAt(root, commit) {
  const r = git(root, ['ls-tree', '-r', '--name-only', '-z', commit]);
  return r.status === 0 ? r.stdout.split('\0').filter(Boolean) : [];
}

/** The folders the project names in `tagFolders` at `commit`. */
const tagFoldersAt = (root, commit) => tagFolders(filesAt(root, commit, ['.tropis/project.json']).get('.tropis/project.json'));

const folderOf = (file) => file.slice(0, Math.max(0, file.lastIndexOf('/')));

/** The covers tags of tracked text files `specs` reach at `commit`, another project's left out. Sorted by file then line. */
function grepTags(root, commit, specs) {
  // -z: git otherwise quotes a path holding a letter outside ASCII.
  const r = git(root, ['grep', '-I', '-n', '-z', '-E', '-e', TAG_PATTERN, commit, '--', ...specs]);
  if (r.status !== 0) return [];
  const nested = pathsAt(root, commit)
    .filter((p) => p !== 'feature-catalog.yaml' && p.endsWith('/feature-catalog.yaml'))
    .map((p) => p.slice(0, -'feature-catalog.yaml'.length));
  const tags = [];
  for (const raw of lines(r.stdout)) {
    const rest = raw.startsWith(`${commit}:`) ? raw.slice(commit.length + 1) : raw;
    const m = /^([^\0]*)\0(\d+)[\0:](.*)$/.exec(rest);
    if (!m || nested.some((dir) => m[1].startsWith(dir))) continue;
    tags.push(...tagsInLine(m[1], Number(m[2]), m[3]));
  }
  return tags.sort((a, b) => (a.file === b.file ? a.line - b.line : (a.file < b.file ? -1 : 1)));
}

/**
 * The covers tags `commit` holds, as `scanTags` would find them in a checkout of it,
 * from tracked text files. Sorted by file then line.
 * @param {string} root
 * @param {string} commit
 * @param {string[]} [named] the folders to count as named; the commit's own unless given
 * @returns {{ file: string, line: number, level: string, id: string, n: number }[]}
 */
export function tagsAt(root, commit, named = tagFoldersAt(root, commit)) {
  return grepTags(root, commit, pathspecs(named)).filter((t) => folderCounts(folderOf(t.file), named));
}

/**
 * The covers tags `commit` holds that `tagsAt` passes over because a name on their path
 * starts with a dot, each with the folder that would make it count if `tagFolders` named
 * it: the path down to the last such name. `folder` is null in `.tropis`, which nothing
 * makes count.
 * @returns {{ file: string, line: number, level: string, id: string, n: number, folder: string | null }[]}
 */
export function hiddenTagsAt(root, commit) {
  const named = tagFoldersAt(root, commit);
  return grepTags(root, commit, ANY_FOLDER)
    .filter((t) => !folderCounts(folderOf(t.file), named))
    .map((t) => {
      const parts = folderOf(t.file).split('/');
      const folder = parts.slice(0, parts.findLastIndex((part) => part.startsWith('.')) + 1).join('/');
      return { ...t, folder: folderCounts(folder, [folder]) ? folder : null };
    });
}

/** Every verification entry at `commit` as one text, joined as `verificationText` joins a checkout's. */
export function verificationAt(root, commit) {
  const all = pathsAt(root, commit);
  const names = all
    .filter((p) => p.startsWith(`${VERIFICATION_DIR}/`) && !p.slice(VERIFICATION_DIR.length + 1).includes('/'))
    .filter((p) => p.endsWith('.md') && !p.endsWith('/README.md'))
    .sort()
    .reverse();
  const wanted = [...(all.includes(LEGACY_LOG) ? [LEGACY_LOG] : []), ...names];
  const texts = filesAt(root, commit, wanted);
  return wanted.filter((p) => texts.has(p))
    .map((p) => texts.get(p))
    .map((t) => (t.endsWith('\n') ? t : `${t}\n`))
    .join('\n');
}

/** The catalog at `commit`, parsed; null when absent or not a list. */
function catalogAt(root, commit) {
  const text = filesAt(root, commit, ['feature-catalog.yaml']).get('feature-catalog.yaml');
  if (text === undefined) return null;
  try {
    const parsed = YAML.parse(text);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * The oldest first-parent commit of `at` that added a covers tag, or null when none did.
 * `git log -G` alone also matches a tag added inside another project's folder, so the
 * commit must hold a tag `tagsAt` counts. With a folder named, hidden folders are
 * searched too, so renames are read as a deletion and an addition: -G skips a pure rename,
 * which may move a tag from a folder that does not count to one that does.
 */
function firstTagCommit(root, at, named) {
  const r = git(root, ['log', '--first-parent', '--diff-merges=first-parent', '--no-patch', '--format=%H',
    ...(named.length === 0 ? [] : ['--no-renames']), '-G', TAG_PATTERN, at, '--', ...pathspecs(named)]);
  if (r.status !== 0) return { error: (lines(r.stderr)[0] ?? `git log exited ${r.status}`) };
  const found = lines(r.stdout).reverse().find((c) => tagsAt(root, c, named).length > 0);
  return { commit: found ?? null };
}

/**
 * Which items are legacy, by the rule above, in the history of `at` (HEAD unless named).
 * @param {string} root
 * @param {string} [at]
 * @returns {{ state: 'known', ids: Set<string>, since: { commit: string, date: string } | null } | { state: 'unknown', why: string }}
 */
export function legacyItems(root, at = 'HEAD') {
  if (!hasHistory(root, at)) return unknown(at === 'HEAD' ? 'not a git checkout' : `git cannot find ${at}`);
  const first = firstTagCommit(root, at, tagFoldersAt(root, at));
  if (first.error) return unknown(`git could not read the history: ${first.error}`);
  if (first.commit === null) {
    const catalog = catalogAt(root, at) ?? [];
    return { state: 'known', ids: new Set(catalog.filter((e) => e?.status === 'shipped').map((e) => e.id)), since: null };
  }
  const date = lines(git(root, ['show', '-s', '--format=%cI', first.commit]).stdout)[0] ?? '';
  const since = { commit: first.commit, date };
  const parent = git(root, ['rev-parse', '--verify', '--quiet', `${first.commit}^`]);
  if (parent.status !== 0) {
    const shallow = lines(git(root, ['rev-parse', '--is-shallow-repository']).stdout)[0] === 'true';
    if (shallow) return unknown("this clone's history is shallow. Run git fetch --unshallow");
    return { state: 'known', ids: new Set(), since };
  }
  const catalog = catalogAt(root, `${first.commit}^`) ?? [];
  return { state: 'known', ids: new Set(catalog.filter((e) => e?.status === 'shipped').map((e) => e.id)), since };
}

/**
 * Covered criteria over time: one point per UTC day, the day's last first-parent commit
 * of HEAD, from the day tags began to HEAD's, the newest 60 days at most, oldest first.
 * A commit whose catalog cannot be read is left out.
 * @param {string} root
 * @param {ReturnType<typeof legacyItems>} legacy
 * @returns {{ points: { day: string, commit: string, newWork: { criteria: number, covered: number }, legacy: { criteria: number, covered: number } }[] } | { why: string }}
 */
export function coverageTrend(root, legacy) {
  if (legacy.state !== 'known') return { why: `legacy cannot be told: ${legacy.why}` };
  if (legacy.since === null) return { why: 'no commit has added a covers tag yet' };
  const range = git(root, ['log', '--first-parent', '--format=%H %cI', 'HEAD']);
  if (range.status !== 0) return { why: 'git could not read the history' };
  const byDay = new Map();
  for (const line of lines(range.stdout)) {
    const [commit, when] = line.split(' ');
    const day = new Date(when).toISOString().slice(0, 10);
    if (!byDay.has(day)) byDay.set(day, commit);
    if (commit === legacy.since.commit) break;
  }
  const days = [...byDay.keys()].slice(0, MAX_POINTS).reverse();
  const named = tagFoldersAt(root, 'HEAD');
  const points = [];
  for (const day of days) {
    const commit = byDay.get(day);
    const catalog = catalogAt(root, commit);
    if (catalog === null) continue;
    const facts = coverageFacts({ catalog, tags: tagsAt(root, commit, named), manual: manualCovers(verificationAt(root, commit), catalog) });
    const split = coverageSplit(facts, legacy.ids);
    points.push({
      day,
      commit,
      newWork: { criteria: split.newWork.criteria, covered: split.newWork.covered },
      legacy: split.legacy,
    });
  }
  return { points };
}
