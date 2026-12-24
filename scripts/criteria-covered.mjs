#!/usr/bin/env node
// Shared machinery: no part of this file is project-owned.
/**
 * Whether a change may ship its backlog items (framework/DECISIONS.md, FW-136): every
 * acceptance criterion of an item it moves to `shipped` in feature-catalog.yaml has a
 * covers tag at some level, a passed check by hand in docs/verification/, or a reason
 * under the item's `untested`. Legacy items (FW-135, `legacyItems`) are not checked.
 * Everything is read at the head commit, so the pipeline and a developer's machine
 * answer alike.
 *
 * usage: criteria-covered.mjs check [--base <commit>] [--head <commit>]
 *
 * `--base` defaults to origin/main and `--head` to HEAD, so run bare it says what the
 * pipeline will say of the current branch. Exits 0 when nothing is missing, 1 naming
 * each criterion that is, 2 on a command line it does not understand or anything it
 * could not read.
 */
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from './load-yaml.mjs';
import { manualCovers, untestedReason } from './coverage.js';
import { hiddenTagsAt, legacyItems, tagsAt, verificationAt } from './criteria-history.mjs';

const CATALOG = 'feature-catalog.yaml';
const USAGE = 'usage: criteria-covered.mjs check [--base <commit>] [--head <commit>]\n';

const entriesOf = (text) => {
  if (text === null || text === undefined || text.trim() === '') return [];
  const parsed = YAML.parse(text);
  return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e === 'object') : [];
};
const criteriaOf = (item) => (Array.isArray(item?.acceptanceCriteria) ? item.acceptanceCriteria : []);
const squash = (text) => String(text).replace(/\s+/g, ' ').trim();

/** The options the command line asks for, or null when it is not understood. */
export function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (command !== 'check') return null;
  const opts = { command, base: 'origin/main', head: 'HEAD' };
  const seen = new Set();
  const flags = { '--base': 'base', '--head': 'head' };
  for (let i = 0; i < rest.length; i += 2) {
    const key = flags[rest[i]];
    const value = rest[i + 1];
    if (!key || value === undefined || value === '' || value.startsWith('-') || seen.has(key)) return null;
    seen.add(key);
    opts[key] = value;
  }
  return opts;
}

/** The catalog's text at a commit: '' when the file is absent there, an error otherwise. */
function catalogAt(root, commit) {
  const shown = spawnSync('git', ['show', `${commit}:${CATALOG}`], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (shown.status === 0) return { text: shown.stdout };
  const why = (shown.stderr || shown.error?.message || `git exited ${shown.status}`).trim().split('\n')[0];
  if (/does not exist|exists on disk, but not in/.test(why)) return { text: '' };
  return { error: why };
}

/**
 * The items `headText` holds as shipped that `baseText` does not, in head order.
 * @returns {object[]}
 */
export function newlyShipped(baseText, headText) {
  const before = new Map(entriesOf(baseText).map((e) => [e.id, e]));
  return entriesOf(headText).filter((e) => e.status === 'shipped' && before.get(e.id)?.status !== 'shipped');
}

/**
 * The criteria of `item` nothing covers and no reason explains, each `{ n, text }`.
 * @param {object} item
 * @param {Set<string>} tagged `<id>#<n>` for every covers tag, whatever its level
 * @param {Set<string>} manual `<id>#<n>` for every passed check by hand
 */
export function uncovered(item, tagged, manual) {
  return criteriaOf(item)
    .map((text, i) => ({ n: i + 1, text }))
    .filter(({ n }) => !tagged.has(`${item.id}#${n}`) && !manual.has(`${item.id}#${n}`) && untestedReason(item, n) === null);
}

/** What the refusal of a criterion adds about the tags for it that were passed over. */
function passedOver(tags) {
  return tags.map(({ file, line, folder }) => (folder === null
    ? ` ${file}:${line} has a tag for it, but tags in .tropis/ never count: move that test to a folder of the project's own.`
    : ` ${file}:${line} has a tag for it, which does not count because ${folder} is a hidden folder: `
      + `add ${JSON.stringify(folder)} to the list "tagFolders" in .tropis/project.json and it does.`)).join('');
}

/** @returns {{ lines: string[], exit: number }} */
export function check(root, opts) {
  const base = catalogAt(root, opts.base);
  if (base.error) return { lines: [`criteria-covered: the catalog at ${opts.base} could not be read: ${base.error}`], exit: 2 };
  const head = catalogAt(root, opts.head);
  if (head.error) return { lines: [`criteria-covered: the catalog at ${opts.head} could not be read: ${head.error}`], exit: 2 };
  let shipped;
  let headCatalog;
  try {
    shipped = newlyShipped(base.text, head.text);
    headCatalog = entriesOf(head.text);
  } catch (e) {
    return { lines: [`criteria-covered: the catalog does not parse: ${e.message.split('\n')[0]}`], exit: 2 };
  }
  if (shipped.length === 0) return { lines: ['criteria-covered: this change ships no backlog item'], exit: 0 };

  const legacy = legacyItems(root, opts.head);
  if (legacy.state !== 'known') {
    return { lines: [`criteria-covered: which items are legacy cannot be told: ${legacy.why}`], exit: 2 };
  }
  const tagged = new Set(tagsAt(root, opts.head).map((t) => `${t.id}#${t.n}`));
  const manual = manualCovers(verificationAt(root, opts.head), headCatalog);

  const lines = [];
  const checked = [];
  let missing = 0;
  let hidden = null;
  for (const item of shipped) {
    if (legacy.ids.has(item.id)) {
      lines.push(`criteria-covered: ${item.id} is legacy, shipped before covers tags began, and is not checked`);
      continue;
    }
    checked.push(item.id);
    for (const { n, text } of uncovered(item, tagged, manual)) {
      missing += 1;
      hidden ??= hiddenTagsAt(root, opts.head);
      lines.push(`::error::criteria-covered: this change ships ${item.id}, but its criterion ${n} ("${squash(text)}") `
        + 'has no covers tag, no passed check by hand in docs/verification/ and no reason under untested. '
        + `Tag a test that proves it, record a check with /manual-check, or write why it is not tested under untested: ${n}: in the item.`
        + passedOver(hidden.filter((t) => t.id === item.id && t.n === n)));
    }
  }
  if (missing > 0) return { lines, exit: 1 };
  if (checked.length > 0) {
    lines.push(`criteria-covered: every criterion of the items this change ships is covered or says why not (${checked.join(', ')})`);
  }
  return { lines, exit: 0 };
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
  const opts = parseArgs(process.argv.slice(2));
  if (!opts) {
    process.stderr.write(USAGE);
    process.exitCode = 2;
  } else {
    const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' });
    const root = top.status === 0 ? top.stdout.trim() : resolve(dirname(fileURLToPath(import.meta.url)), '../..');
    const result = check(root, opts);
    process.stdout.write(result.lines.map((l) => `${l}\n`).join(''));
    process.exitCode = result.exit;
  }
}
