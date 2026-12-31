#!/usr/bin/env node
// Shared machinery: no part of this file is project-owned.
/**
 * Whether new commits add a recognisable key or token (framework/DECISIONS.md, FW-157).
 * `pipeline.mjs run framework` asks it in GitHub Actions, for the commits the event brings.
 *
 * usage: known-keys.mjs check [--base <commit>] [--head <commit>]
 *
 * By hand it searches the commits of `--head` (HEAD) that `--base` (origin/main) does not
 * hold. Exits 0 when they add none, or only allowed ones, 1 when they add one or the
 * allowed list is wrong, 2 on a command line it does not understand or commits it could
 * not read.
 *
 * Each commit's added lines and its message are searched, so a key a later commit removed
 * still counts: it is in what was pushed. A project allows one exact finding with an entry
 * of `allowedKeys` in .tropis/project.json, read at the searched head:
 * `{ "file", "kind", "sha256", "reason" }`. Nothing here ever prints what it found.
 * Uses Node.js alone, so it runs before any package is installed.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LINE = 'known-keys:';
const SETTINGS = '.tropis/project.json';
const USAGE = 'usage: known-keys.mjs check [--base <commit>] [--head <commit>]\n';

/** What a finding in a commit's message gives as its file. */
export const MESSAGE = 'commit message';

const PRIVATE_KEY = 'private key';

/** Where a key may start: not inside a word, unless that is an escape before it, `\n`, `\x22`, `\u0022` or `%3D`. */
const START = '(?:(?<![A-Za-z0-9])|(?<=\\\\(?:[nrt]|x[0-9A-Fa-f]{2}|u[0-9A-Fa-f]{4})|%[0-9A-Fa-f]{2}))';

/**
 * The kinds of key searched for. Each has a prefix or shape its issuer fixed, and a
 * pattern needs that and a value of full length: a kind that can only be told by a
 * variable's name, or by how random a text looks, does not belong here, because it would
 * stop ordinary files. `fixed` is how many characters of a match every key of the kind
 * shares, which say nothing of whether the rest is a real value. A name is what an allowed
 * entry carries, so renaming one breaks the entries projects hold.
 */
export const KINDS = Object.freeze([
  { name: 'AWS access key', fixed: 4, pattern: /(?:AKIA|ASIA)[A-Z2-7]{16}(?![A-Za-z0-9])/ },
  // ghs_ is also `ghs_<app>_<JWT>` since 2026. Its parts are bounded: unbounded, a long line of
  // `ghs_` with no dot would be read again from each one.
  { name: 'GitHub token', fixed: 4, pattern: /g(?:h[pour]_[A-Za-z0-9]{36,}|hs_(?:[A-Za-z0-9]{36,}|[A-Za-z0-9]{1,20}_[A-Za-z0-9_-]{20,200}\.[A-Za-z0-9_-]{20,4000}\.[A-Za-z0-9_-]{20,1000})|ithub_pat_[A-Za-z0-9_]{82})/ },
  { name: 'GitLab token', fixed: 6, pattern: /glpat-[A-Za-z0-9_-]{20,}/ },
  { name: 'Atlassian token', fixed: 6, pattern: /AT[AC]TT3[A-Za-z0-9_=-]{150,}/ },
  { name: 'Slack token', fixed: 5, pattern: /xox[abeoprs]-[0-9]{8,}-[A-Za-z0-9-]{18,}|xapp-[0-9]-[A-Z0-9]{8,}-[0-9]{8,}-[A-Za-z0-9]{32,}/ },
  { name: 'Slack webhook', fixed: 33, pattern: /https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]{7,}\/B[A-Z0-9]{7,}\/[A-Za-z0-9]{20,}/ },
  { name: 'Anthropic key', fixed: 13, pattern: /sk-ant-[a-z]{3,8}[0-9]{2}-[A-Za-z0-9_-]{80,}/ },
  { name: 'OpenAI key', fixed: 3, pattern: /sk-[A-Za-z0-9_-]{20,200}T3BlbkFJ[A-Za-z0-9_-]{20,}/ },
  { name: 'Google API key', fixed: 4, pattern: /AIza[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])/ },
  { name: 'Google client secret', fixed: 7, pattern: /GOCSPX-[A-Za-z0-9_-]{28}(?![A-Za-z0-9_-])/ },
  { name: 'Stripe live key', fixed: 8, pattern: /[sr]k_live_[A-Za-z0-9]{24,}/ },
  { name: 'npm token', fixed: 4, pattern: /npm_[A-Za-z0-9]{36}(?![A-Za-z0-9])/ },
  { name: 'PyPI token', fixed: 20, pattern: /pypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,}/ },
  { name: 'SendGrid key', fixed: 3, pattern: /SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/ },
  { name: 'Docker Hub token', fixed: 9, pattern: /dckr_(?:pat|oat)_[A-Za-z0-9_-]{27,}/ },
  { name: 'DigitalOcean token', fixed: 7, pattern: /do[opr]_v1_[a-f0-9]{64}(?![A-Za-z0-9])/ },
  { name: 'Shopify token', fixed: 6, pattern: /shp(?:at|ca|pa|ss)_[a-fA-F0-9]{32}(?![A-Za-z0-9])/ },
  { name: 'Hugging Face token', fixed: 3, pattern: /hf_[A-Za-z]{34}(?![A-Za-z0-9])/ },
  { name: 'Databricks token', fixed: 4, pattern: /dapi[a-f0-9]{32}(?![A-Za-z0-9])/ },
  { name: 'Linear key', fixed: 8, pattern: /lin_api_[A-Za-z0-9]{40}(?![A-Za-z0-9])/ },
  { name: 'age secret key', fixed: 16, pattern: /AGE-SECRET-KEY-1[QPZRY9X8GF2TVDW0S3JN54KHCE6MUA7L]{58}/ },
].map((kind) => Object.freeze({ ...kind, pattern: new RegExp(`${START}(?:${kind.pattern.source})`, 'g') })));

/** What the commit hook alone finds (commit-secrets.mjs). An entry may name them; nothing here looks for them. */
export const ENV_VALUE = 'value from an .env file';
export const NAMED_TEXT = 'text named as a secret';

const KIND_NAMES = new Set([...KINDS.map((kind) => kind.name), PRIVATE_KEY, ENV_VALUE, NAMED_TEXT]);

const sha256 = (text) => createHash('sha256').update(text, 'latin1').digest('hex');

/** Whether a match is a placeholder, such as `ghp_xxxx…` or `glpat-your-access-token-here`, or AWS's own documentation key. */
function isPlaceholder(kind, value) {
  if (kind.name === 'AWS access key' && value.endsWith('EXAMPLE')) return true;
  const rest = value.slice(kind.fixed);
  return new Set(rest).size < 8 || /^[a-z_.-]+$/.test(rest) || /(?:^|[_-])your[_-]/i.test(rest);
}

/** The line a private key starts with. A key follows only where key material does. */
export const KEY_HEADER = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/g;
// What stands around a line of a key in a source file: quotes, a plus, a comma, a comment mark.
const LEAD = /^(?:\/\/\s|[\s"'`,#*>|+])+/;
const TRAIL = /["'`,;)|\\\s+]+$/;

/** The key material that follows a header, and how far into `text` it reaches. */
function keyMaterial(text) {
  let material = '';
  let at = 0;
  let read = 0;
  for (const raw of text.split('-----END ', 1)[0].split(/(?<=\n|\\n|\\r)/)) {
    const bare = raw.replace(/(?:\\+[nr]|\n)$/, '').replace(LEAD, '').replace(TRAIL, '');
    // A key squeezed onto one line, as in an .env file, may have spaces for its line breaks.
    const line = /^(?:[A-Za-z0-9+/=]{16,}[ \t]+)+[A-Za-z0-9+/=]+$/.test(bare) ? bare.replace(/[ \t]+/g, '') : bare;
    const isMaterial = /^[A-Za-z0-9+/=]+$/.test(line) && (material !== '' || line.length >= 16);
    // Headers such as `Proc-Type: 4,ENCRYPTED` may stand between the first line and the key.
    if (!isMaterial && line !== '' && !(material === '' && /^[A-Za-z][A-Za-z0-9-]*: /.test(line))) break;
    at += raw.length;
    if (isMaterial) {
      material += line;
      read = at;
    }
  }
  return { material, read };
}

/**
 * The private keys in consecutive lines: a header with at least 40 characters of key
 * material behind it, on the lines after it or on the same line, with its line breaks
 * written `\n` as in a JSON file, turned into spaces or left out. A header alone, as documentation and a parser hold it, is none.
 */
function findPrivateKeys(lines) {
  const found = [];
  const text = lines.map((line) => line.text).join('\n');
  const starts = [];
  let at = 0;
  for (const line of lines) {
    starts.push(at);
    at += line.text.length + 1;
  }
  const indexAt = (offset) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (starts[middle] <= offset) low = middle;
      else high = middle - 1;
    }
    return low;
  };
  for (const header of text.matchAll(KEY_HEADER)) {
    const from = header.index + header[0].length;
    // 16 KB holds the longest key in use.
    const rest = text.slice(from, from + 16384);
    const { material, read } = keyMaterial(rest);
    if (material.length < 40 || new Set(material).size < 8) continue;
    const first = indexAt(header.index);
    const last = indexAt(from + Math.max(read - 1, 0));
    if (!lines.slice(first, last + 1).some((line) => line.added !== false)) continue;
    found.push({ line: lines[first].line, kind: PRIVATE_KEY, sha256: sha256(material) });
  }
  return found;
}

/**
 * The known keys of one text with a prefix of their own, each with its value: for a caller that
 * takes the value out, never for one that prints it. Private keys are not among them.
 * @param {string} text
 * @returns {Generator<{ kind: string, value: string, sha256: string }>}
 */
export function* keysIn(text) {
  for (const kind of KINDS) {
    for (const [value] of text.matchAll(kind.pattern)) {
      if (!isPlaceholder(kind, value)) yield { kind: kind.name, value, sha256: sha256(value) };
    }
  }
}

/**
 * The known keys in consecutive lines of one file. A line with `added: false` is read as
 * the surroundings of a private key and is itself no finding.
 * @param {{ line: number, text: string, added?: boolean }[]} lines
 * @returns {{ line: number, kind: string, sha256: string }[]} never the value
 */
export function findKeys(lines) {
  // A file in UTF-16 has a NUL beside each plain character.
  const plain = lines.map((entry) => (entry.text.includes('\0') ? { ...entry, text: entry.text.replace(/\0/g, '') } : entry));
  const found = [];
  for (const { line, text, added } of plain) {
    if (added === false) continue;
    for (const { kind, sha256: hash } of keysIn(text)) found.push({ line, kind, sha256: hash });
  }
  return [...found, ...findPrivateKeys(plain)];
}

const ESCAPES = { a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r', '"': '"', '\\': '\\' };

/** The path a `+++` line names, or null for a removed file. */
function pathOf(header) {
  let name = header.slice(4).replace(/\t$/, '');
  if (name === '/dev/null') return null;
  if (name.startsWith('"')) {
    name = name.slice(1, -1).replace(/\\([0-7]{3}|.)/g, (_, code) => (code.length === 3
      ? String.fromCharCode(Number.parseInt(code, 8)) : ESCAPES[code] ?? code));
  }
  return Buffer.from(name.replace(/^b\//, ''), 'latin1').toString('utf8');
}

/**
 * Reads what `git log --cc -U3 --format=<mark><hash>` prints, one line at a time, and
 * gives `take` each hunk as `{ commit, file, lines }`. A hunk's own header says how many
 * lines it has, and they are counted: a line of a file can look like any header. In a merge
 * commit's hunk only a line none of its parents has is added.
 */
export function hunkReader(mark, take) {
  let commit = null;
  let file = null;
  let hunk = null;
  const finish = () => {
    if (hunk && file !== null && hunk.lines.some((line) => line.added)) take({ commit, file, lines: hunk.lines });
    hunk = null;
  };
  const read = (text) => {
    if (hunk) {
      if (text.startsWith('\\')) return;
      const marks = text.slice(0, hunk.before.length);
      const removed = marks.includes('-');
      for (let i = 0; i < hunk.before.length; i += 1) {
        if (removed ? marks[i] === '-' : marks[i] !== '+') hunk.before[i] -= 1;
      }
      if (!removed) {
        hunk.lines.push({ line: hunk.next, text: text.slice(marks.length), added: /^\++$/.test(marks) });
        hunk.next += 1;
        hunk.after -= 1;
      }
      if (hunk.after <= 0 && hunk.before.every((left) => left <= 0)) finish();
      return;
    }
    if (text.startsWith(mark)) {
      commit = text.slice(mark.length);
      file = null;
    } else if (text.startsWith('diff --')) {
      file = null;
    } else if (text.startsWith('+++ ')) {
      file = pathOf(text);
    } else {
      const header = /^(@@+)((?: -\d+(?:,\d+)?)+) \+(\d+)(?:,(\d+))? @@/.exec(text);
      if (!header) return;
      const count = (range) => Number(range.split(',')[1] ?? 1);
      hunk = {
        before: header[2].trim().split(' ').map(count), after: Number(header[4] ?? 1), next: Number(header[3]), lines: [],
      };
      if (hunk.after === 0 && hunk.before.every((left) => left === 0)) hunk = null;
    }
  };
  return { read, end: finish };
}

function git(root, args) {
  return spawnSync('git', args, { cwd: root, encoding: 'latin1', maxBuffer: 256 * 1024 * 1024 });
}

/** Runs git and gives `read` each line of its output, however long the output is. */
export function eachLine(root, args, read) {
  return new Promise((resolve, reject) => {
    const child = spawn('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });
    let parts = [];
    child.stdout.on('data', (chunk) => {
      let from = 0;
      for (let at = chunk.indexOf(10); at !== -1; at = chunk.indexOf(10, from)) {
        parts.push(chunk.subarray(from, at));
        const line = Buffer.concat(parts).toString('latin1');
        parts = [];
        from = at + 1;
        try {
          read(line);
        } catch (error) {
          child.kill();
          reject(error);
          return;
        }
      }
      if (from < chunk.length) parts.push(chunk.subarray(from));
    });
    child.on('error', reject);
    child.on('close', (status) => {
      if (status !== 0) {
        reject(new Unread(`git ${args.find((arg) => !arg.startsWith('-') && !arg.includes('='))} exited ${status}`));
        return;
      }
      if (parts.length > 0) read(Buffer.concat(parts).toString('latin1'));
      resolve();
    });
  });
}

/** What could not be read, in words that are safe to print. */
export class Unread extends Error {}

/**
 * Reads what each commit adds, the newest first, and gives `take` one `{ commit, file, lines }`
 * at a time: each hunk, and each commit's message with MESSAGE as its file. Runs no program a
 * repository or its attributes name: git's own reading of the text only.
 * @param {string} root
 * @param {string[]} revisions as `git log` takes them
 * @param {(added: { commit: string, file: string, lines: { line: number, text: string, added?: boolean }[] }) => void} take
 *   each line's `text` holds one character for each byte. `added: false` is a line around an added one.
 */
export async function readAdded(root, revisions, take) {
  const mark = 'commit \0';
  const reader = hunkReader(mark, take);
  // Every option that a project's or a machine's git settings could turn another way is
  // given. --text: a file marked binary, by its content or in .gitattributes, is searched too.
  const log = ['-c', 'core.quotePath=false', '-c', 'log.showSignature=false', 'log', '--no-color'];
  await eachLine(root, [
    ...log, '--format=commit %x00%H', '--cc', '-U3', '--inter-hunk-context=0', '-M', '--root', '--text',
    '--no-ext-diff', '--no-textconv', '--no-relative', '--submodule=short', '--src-prefix=a/', '--dst-prefix=b/',
    ...revisions, '--',
  ], reader.read);
  reader.end();

  const messages = git(root, [...log, '--no-patch', '--encoding=UTF-8', '--format=%x00%H%n%B', ...revisions, '--']);
  if (messages.status !== 0) throw new Unread(`git log exited ${messages.status}`);
  for (const entry of messages.stdout.split('\0').slice(1)) {
    const [commit, ...lines] = entry.split('\n');
    take({ commit, file: MESSAGE, lines: lines.map((text, i) => ({ line: i + 1, text })) });
  }
}

/**
 * Every known key the commits `revisions` selects add, the newest commit first, each
 * file, kind and value once.
 * @param {string} root
 * @param {string[]} revisions as `git log` takes them
 */
export async function searchCommits(root, revisions) {
  const found = new Map();
  await readAdded(root, revisions, ({ commit, file, lines }) => {
    for (const key of findKeys(lines)) {
      const id = `${file}\0${key.kind}\0${key.sha256}`;
      if (!found.has(id)) found.set(id, { file, commit, ...key });
    }
  });
  return [...found.values()];
}

/**
 * The findings a project allows, from the text of its settings, and what is wrong with the
 * list. Each entry names one file, one kind and one value by its SHA-256: an entry that
 * could cover more than one finding is a fault, not a wider permission.
 * @param {string | null} text
 * @returns {{ allowed: { file: string, kind: string, sha256: string, reason: string }[], faults: string[] }}
 */
export function allowedKeys(text) {
  const where = `"allowedKeys" in ${SETTINGS}`;
  if (text === null) return { allowed: [], faults: [] };
  let listed;
  try {
    listed = JSON.parse(text)?.allowedKeys;
  } catch {
    return { allowed: [], faults: text.includes('allowedKeys') ? [`${where} cannot be read: the file is not valid JSON`] : [] };
  }
  if (listed === undefined) return { allowed: [], faults: [] };
  if (!Array.isArray(listed)) return { allowed: [], faults: [`${where} must be a list`] };
  const allowed = [];
  const faults = [];
  const wanted = ['file', 'kind', 'sha256', 'reason'];
  listed.forEach((entry, i) => {
    const fault = (() => {
      if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return 'is not an object';
      const missing = wanted.filter((key) => typeof entry[key] !== 'string' || entry[key].trim() === '');
      if (missing.length > 0) return `has no ${missing.join(', no ')}`;
      if (Object.keys(entry).some((key) => !wanted.includes(key))) return `may hold only ${wanted.join(', ')}`;
      if (!KIND_NAMES.has(entry.kind)) return 'names no known kind of key';
      if (!/^[0-9a-f]{64}$/.test(entry.sha256)) return 'needs the whole SHA-256 of one key, as the finding gives it';
      if (!/[\p{L}\p{N}]/u.test(entry.reason)) return 'gives no reason in words';
      return null;
    })();
    if (fault === null) allowed.push(entry);
    else faults.push(`${where}: entry ${i + 1} ${fault}`);
  });
  return { allowed, faults };
}

/** A path as one safe line. */
export const shown = (path) => path.replace(/[\p{Cc}\u2028\u2029]/gu, '?');

/**
 * What the commits add, against what the project allows at `head`.
 * @returns {Promise<{ lines: string[], exit: number }>}
 */
export async function check(root, { revisions, head, what }) {
  try {
    const settings = git(root, ['ls-tree', '--name-only', head, '--', SETTINGS]);
    if (settings.status !== 0) throw new Unread(`${SETTINGS} at ${head} could not be read`);
    const { allowed, faults } = allowedKeys(settings.stdout.trim() === '' ? null
      : Buffer.from(git(root, ['show', `${head}:${SETTINGS}`]).stdout, 'latin1').toString('utf8'));
    const found = await searchCommits(root, revisions);
    const passes = (key) => allowed.some((entry) => entry.file === key.file && entry.kind === key.kind && entry.sha256 === key.sha256);
    const held = found.filter((key) => !passes(key));
    const lines = faults.map((fault) => `${LINE} ${fault}`);
    if (held.length > 0) {
      lines.push(`${LINE} ${what} add ${held.length === 1 ? 'a recognisable key' : `${held.length} recognisable keys`}:`);
      for (const key of held) lines.push(`  ${shown(key.file)}:${key.line}: ${key.kind} (commit ${key.commit.slice(0, 7)})`);
      lines.push(
        'If it is real, replace it where it was issued first: once pushed it stays in the history, and removing it in a later commit does not take it out. '
          + 'Then take it out of the commits, or allow it. '
          + `If it is made up, or already replaced, allow that one finding: add its entry to the list "allowedKeys" in ${SETTINGS}, with the reason, and commit it.`,
      );
      for (const { file, kind, sha256: hash } of held) lines.push(`  ${JSON.stringify({ file, kind, sha256: hash, reason: '' })}`);
    } else if (faults.length === 0) {
      const spared = found.length === 0 ? '' : `, apart from ${found.length} the project allows`;
      lines.push(`${LINE} ${what} add no recognisable key${spared}`);
    }
    return { lines, exit: held.length > 0 || faults.length > 0 ? 1 : 0 };
  } catch (error) {
    // Only its own words: another error's message can quote what was being read.
    const why = error instanceof Unread ? error.message : `${error?.name ?? 'an error'} while searching`;
    return { lines: [`${LINE} ${what} could not be searched: ${why}`], exit: 2 };
  }
}

const COMMIT = /^[0-9a-f]{40,64}$/;
const isZero = (commit) => /^0+$/.test(commit);

/** Whether the checkout holds a commit, fetching it from origin when it does not. */
function holds(root, commit) {
  const has = () => git(root, ['cat-file', '-e', `${commit}^{commit}`]).status === 0;
  if (has()) return true;
  git(root, ['fetch', '--quiet', '--no-tags', 'origin', commit]);
  return has();
}

/**
 * The commits a GitHub event brings, or `{ skip }` with why there are none to search.
 * A pull request's are those neither its base nor the default branch holds, so what it
 * merged in from the main branch, and an old key there, is not its own.
 */
export function eventCommits(root, name, event) {
  const shallow = git(root, ['rev-parse', '--is-shallow-repository']).stdout.trim() === 'true';
  const need = (commit, whose) => {
    if (!COMMIT.test(commit ?? '')) throw new Unread(`the event names no ${whose}`);
    if (!holds(root, commit)) throw new Unread(`the checkout has no ${whose} and origin did not give it`);
    return commit;
  };
  const deepen = () => {
    // Without the whole history git counts a cut-off commit's every file as added.
    if (shallow && git(root, ['fetch', '--quiet', '--no-tags', '--unshallow', 'origin']).status !== 0) {
      throw new Unread('the checkout is shallow and could not be deepened: check out with fetch-depth 0');
    }
  };
  const between = (base, head, what) => {
    deepen();
    const not = [need(base, 'base commit')];
    const main = event.repository?.default_branch;
    const ref = `refs/remotes/origin/${main}`;
    if (what !== PUSHED && main && git(root, ['rev-parse', '--verify', '--quiet', ref]).status === 0) not.push(ref);
    need(head, 'head commit');
    return { revisions: [head, ...not.map((commit) => `^${commit}`)], head, what };
  };
  if (event.pull_request) return between(event.pull_request.base?.sha, event.pull_request.head?.sha, "this pull request's commits");
  if (name === 'merge_group') return between(event.merge_group?.base_sha, event.merge_group?.head_sha, "this merge group's commits");
  if (name !== 'push') return { skip: `a ${name} event brings no new commits, so none are searched` };
  if (isZero(event.after ?? '')) return { skip: 'the branch was deleted, so there is nothing to search' };
  if (COMMIT.test(event.before ?? '') && !isZero(event.before) && holds(root, event.before)) {
    return between(event.before, event.after, PUSHED);
  }
  deepen();
  need(event.after, 'pushed commit');
  return { revisions: ['--max-count=1', event.after], head: event.after, what: PUSHED_ALONE };
}

const PUSHED = 'the pushed commits';
const PUSHED_ALONE = 'the pushed commits (only the last was searched: what was there before the push is not known)';

/**
 * Searches the commits of the GitHub event that started this run; outside GitHub Actions
 * there is none, and nothing is said.
 * @returns {Promise<{ lines: string[], exit: number }>}
 */
export async function checkEvent(root, env = process.env) {
  if (env.GITHUB_ACTIONS !== 'true') return { lines: [], exit: 0 };
  let commits;
  try {
    let event;
    try {
      event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH ?? '', 'utf8'));
    } catch {
      throw new Unread('the event file, GITHUB_EVENT_PATH, could not be read');
    }
    commits = eventCommits(root, env.GITHUB_EVENT_NAME ?? 'nameless', event);
  } catch (error) {
    const why = error instanceof Unread ? error.message : `${error?.name ?? 'an error'} while reading the event`;
    return { lines: [`${LINE} the new commits could not be searched: ${why}`], exit: 2 };
  }
  if (commits.skip) return { lines: [`${LINE} ${commits.skip}`], exit: 0 };
  return check(root, commits);
}

/** The options the command line asks for, or null when it is not understood. */
export function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (command !== 'check') return null;
  const given = {};
  for (let i = 0; i < rest.length; i += 2) {
    const key = { '--base': 'base', '--head': 'head' }[rest[i]];
    const value = rest[i + 1];
    if (!key || !value || value.startsWith('-') || given[key] !== undefined) return null;
    given[key] = value;
  }
  return { base: 'origin/main', head: 'HEAD', ...given };
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

// An async function, as in pipeline.mjs, so that importing this file never waits.
if (ranDirectly) (async () => {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts) {
    process.stderr.write(USAGE);
    process.exitCode = 2;
    return;
  }
  const top = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  if (top.status !== 0) {
    process.stderr.write(`${LINE} not a git repository\n`);
    process.exitCode = 2;
    return;
  }
  const result = await check(top.stdout.trim(), {
    revisions: [opts.head, `^${opts.base}`], head: opts.head, what: `the commits of ${opts.head} that ${opts.base} does not hold`,
  });
  (result.exit === 0 ? process.stdout : process.stderr).write(`${result.lines.join('\n')}\n`);
  process.exitCode = result.exit;
})();
