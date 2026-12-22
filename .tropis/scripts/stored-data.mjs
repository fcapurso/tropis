// Shared machinery: no part of this file is project-owned.
/**
 * Whether each released version left a sample of the data it stored (framework/DECISIONS.md,
 * FW-141). The project's test strategy page answers in its `## Data kept between versions`
 * section: whether the product keeps data between versions, the folder its samples are in,
 * and the versions whose sample can no longer be made, with why. A test of the project's
 * own reads every sample there with the current code; this only says when one is missing.
 *
 *   node .tropis/scripts/stored-data.mjs [--version X.Y.Z]
 *
 * A released version is a `vX.Y.Z` tag this commit contains or a `## [X.Y.Z]` heading of
 * RELEASES.md, which names a version before its tag exists. `--version` counts one more,
 * the version a release is about to name. A sample is a non-empty file git tracks, in that
 * folder, named for its version (`v1.2.0.json`), or any such file in a subfolder named so.
 *
 * Prints what it found. Exit 0 with nothing missing or nothing to check, 1 with a finding,
 * 2 for any other argument.
 */
import {
  existsSync, readdirSync, readFileSync, realpathSync, statSync,
} from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

export const STRATEGY_PAGE = 'docs/playbooks/test-strategy.md';
export const SECTION = 'Data kept between versions';
const NOTES = 'RELEASES.md';
const USAGE = 'usage: stored-data.mjs [--version X.Y.Z]\n';
const TEMPLATE = '.tropis/templates/test-strategy.md';

const VERSION = /^v?(\d+\.\d+\.\d+)$/;
// `v1.2.0`, `1.2.0.json`, `v1.2.0.tar.gz`, `v1.2.0.7z`; not `v1.2.0-rc.1.json` or `v1.2.0.1`.
const SAMPLE = /^v?(\d+\.\d+\.\d+)(?:\.\d*[a-z][a-z0-9]*)*$/i;
const withoutComments = (text) => text.replace(/<!--[\s\S]*?-->/g, '');

function compare(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

// git run in the project only: variables a calling git hook sets would point it elsewhere.
const GIT_LOCATION = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX'];
function gitIn(root, args) {
  const env = { ...process.env };
  for (const k of GIT_LOCATION) delete env[k];
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', env, maxBuffer: 256 * 1024 * 1024 });
  return r.error || r.status !== 0 ? null : r.stdout;
}

function isTopLevel(root) {
  const top = gitIn(root, ['rev-parse', '--show-toplevel']);
  return top !== null && realpathSync(top.trim()) === realpathSync(root);
}

/**
 * What the page's section answers, from its labelled lines. An answer still holding the
 * template's `<placeholder>` is no answer.
 * @param {string} text the page
 * @returns {{ keeps: 'yes'|'no'|null, folder: string|null, excused: string[],
 *   before: string|null, unexplained: boolean }} `excused` and `before` are the versions
 *   named as having no sample; `unexplained` says they were named with no reason.
 */
export function answerOf(text) {
  const lines = withoutComments(text.replace(/\r\n/g, '\n')).split('\n');
  const at = lines.findIndex((l) => l.trim() === `## ${SECTION}`);
  const answer = { keeps: null, folder: null, excused: [], before: null, unexplained: false };
  if (at < 0) return answer;
  const fields = new Map();
  let label = null;
  let depth = null; // the indent of the list under the current line, once it has one
  for (const line of lines.slice(at + 1)) {
    if (/^#{1,2} /.test(line)) break;
    const start = /^[-*] \*\*(.+?):?\*\*:?\s*(.*)$/.exec(line);
    if (start) {
      label = start[1].toLowerCase();
      depth = null;
      fields.set(label, start[2]);
    } else if (label !== null && /^\s+\S/.test(line)) {
      // An item of the list under the line starts a new entry. Any other line, a list
      // inside an item included, goes on with the entry before it.
      const item = /^(\s+)(?:[-*+]|\d+\.) (.*)$/.exec(line);
      if (item && depth === null) depth = item[1].length;
      const entry = item && item[1].length <= depth;
      fields.set(label, `${fields.get(label)}${entry ? `\n${item[2]}` : ` ${line.trim()}`}`);
    } else if (line.trim() !== '') {
      label = null;
    }
  }
  const field = (name) => {
    const value = (fields.get(name) ?? '').trim();
    return value.startsWith('<') ? '' : value;
  };
  answer.keeps = /^[*_`]*(yes|no)\b/i.exec(field('keeps data between versions'))?.[1].toLowerCase() ?? null;
  answer.folder = /`([^`]+)`/.exec(field('fixtures'))?.[1].trim() ?? null;

  for (const entry of field('versions with no sample').split('\n')) {
    // The versions come before the dash, the reason after it: a version the reason mentions
    // is not excused.
    const [, named, reason] = /^(.*?)(?:\s+(?:—|–|-)\s+(.*))?$/.exec(entry);
    let names = false;
    for (const m of named.matchAll(/(\bbefore\s+(?:version\s+)?)?`([^`]+)`/gi)) {
      const version = VERSION.exec(m[2].trim())?.[1];
      if (version === undefined) continue;
      names = true;
      if (!m[1]) answer.excused.push(version);
      else if (answer.before === null || compare(version, answer.before) > 0) answer.before = version;
    }
    if (names && (reason ?? '').trim() === '') answer.unexplained = true;
  }
  return answer;
}

/** The versions released by the commit at `root`, lowest first, without their `v`. */
function releasedVersions(root, checkout) {
  const found = new Set();
  const tags = checkout ? gitIn(root, ['tag', '--list', 'v*', '--merged', 'HEAD']) : null;
  for (const tag of (tags ?? '').split('\n')) {
    const version = /^v(\d+\.\d+\.\d+)$/.exec(tag.trim())?.[1];
    if (version) found.add(version);
  }
  const notes = join(root, NOTES);
  if (existsSync(notes)) {
    for (const m of withoutComments(readFileSync(notes, 'utf8')).matchAll(/^## \[?v?(\d+\.\d+\.\d+)\]?(?:\([^)\n]*\))?(?=\s|$)/gm)) found.add(m[1]);
  }
  return [...found].sort(compare);
}

// The project's files under `folder`, relative to it: the ones git tracks, or in a tree
// that is not a checkout, the ones on disk.
function filesUnder(root, folder, checkout) {
  if (checkout) {
    const listed = gitIn(root, ['ls-files', '-z']) ?? '';
    return listed.split('\0').filter((f) => f.startsWith(`${folder}/`)).map((f) => f.slice(folder.length + 1));
  }
  const dir = join(root, folder);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true }).map((f) => f.split('\\').join('/'));
}

function sampledVersions(root, folder, checkout) {
  const found = new Set();
  for (const file of filesUnder(root, folder, checkout)) {
    const version = SAMPLE.exec(file.split('/')[0])?.[1];
    if (version === undefined || found.has(version)) continue;
    const stat = statSync(join(root, folder, file), { throwIfNoEntry: false });
    if (stat?.isFile() && stat.size > 0) found.add(version);
  }
  return found;
}

/**
 * The check for the project at `root`.
 * @param {string} root
 * @param {{ version?: string }} [options] `version`: one more version to count as released
 * @returns {{ findings: string[], skipped: string[], keeps: 'yes'|'no'|null, folder: string|null }}
 *   `skipped` says what was not checked and why.
 */
export function storedData(root, { version } = {}) {
  const file = join(root, STRATEGY_PAGE);
  if (!existsSync(file)) {
    return {
      findings: [], skipped: [`No ${STRATEGY_PAGE}: samples of stored data are not checked.`], keeps: null, folder: null,
    };
  }
  const answer = answerOf(readFileSync(file, 'utf8'));
  const { keeps } = answer;
  const checkout = isTopLevel(root);
  const released = releasedVersions(root, checkout);
  if (version !== undefined && !released.includes(version)) released.push(version);

  if (keeps === null) {
    const says = `${STRATEGY_PAGE} does not say whether the product keeps data between versions`;
    const add = `answer in its "## ${SECTION}" section, as ${TEMPLATE} words it`;
    return released.length > 0
      ? { findings: [`${says}, and ${released.length === 1 ? '1 version has' : `${released.length} versions have`} been released: ${add}.`], skipped: [], keeps, folder: null }
      : { findings: [], skipped: [`${says}. Nothing has been released, so nothing is missing yet: ${add}.`], keeps, folder: null };
  }
  if (keeps === 'no') return { findings: [], skipped: [], keeps, folder: null };

  const folder = answer.folder === null ? null : posix.normalize(answer.folder).replace(/\/+$/, '');
  if (folder === null || folder === '' || folder === '.' || folder.startsWith('/') || folder.split('/')[0] === '..') {
    return {
      findings: [`${STRATEGY_PAGE}, ${SECTION}: the Fixtures line must name, in backticks, a folder of this project.`], skipped: [], keeps, folder: null,
    };
  }
  const findings = [];
  if (answer.unexplained) {
    findings.push(`${STRATEGY_PAGE}, ${SECTION}: the Versions with no sample line names a version with no reason: add why after a dash.`);
  }
  const sampled = sampledVersions(root, folder, checkout);
  for (const v of released) {
    if (sampled.has(v) || answer.excused.includes(v)) continue;
    if (answer.before !== null && compare(v, answer.before) < 0) continue;
    findings.push(`v${v} has no sample of the data it stored: commit one named exactly v${v}, a file with its extension or a folder, in ${folder}/, or name the version in backticks under Versions with no sample in ${STRATEGY_PAGE}, with why.`);
  }
  return { findings, skipped: [], keeps, folder };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const version = args.length === 2 && args[0] === '--version' ? VERSION.exec(args[1])?.[1] : undefined;
  if (args.length > 0 && version === undefined) {
    process.stderr.write(USAGE);
    process.exitCode = 2;
  } else {
    // Installed at .tropis/scripts/, two levels below the project root.
    const root = resolve(fileURLToPath(import.meta.url), '../../..');
    const { findings, skipped, keeps, folder } = storedData(root, { version });
    const lines = [...skipped, ...findings];
    if (lines.length === 0) {
      lines.push(keeps === 'no'
        ? `Stored data: none kept between versions, as ${STRATEGY_PAGE} says.`
        : `Stored data: every released version has its sample in ${folder}/, or a reason it has none.`);
    }
    process.stdout.write(`${lines.join('\n')}\n`);
    process.exitCode = findings.length > 0 ? 1 : 0;
  }
}
