#!/usr/bin/env node
// Shared machinery: no part of this file is project-owned.
/**
 * Whether a commit about to be made adds a secret (framework/DECISIONS.md, FW-160).
 *
 * usage: commit-secrets.mjs hook      a hook's payload on standard input; for
 *                                     secrets-at-commit.sh
 *        commit-secrets.mjs entries [--project <folder>]
 *                                     the `allowedKeys` entries for what every change in
 *                                     this checkout adds, compared with that project's
 *                                     .env files too
 *
 * `hook` searches what the `git commit` in the payload's command would hold, read before
 * the command runs. It exits 0 and prints nothing when there is nothing to say, 1 when the
 * search could not run, with why, 2 with the message of a refusal, and 3 with a question
 * for a person. It refuses for a value of an ignored .env file and for a known kind of key
 * (known-keys.mjs), and asks about a text given to a name that ends in password, secret or
 * token. An entry of `allowedKeys` in .tropis/project.json silences one exact finding.
 *
 * No message holds a value, a line of a file or a SHA-256: that of a short password can be
 * guessed from. `entries` prints the SHA-256, because an entry needs it, so it is for a
 * finding that is no secret. Uses Node.js, git and python3 alone.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  allowedKeys, eachLine, ENV_VALUE, findKeys, hunkReader, MESSAGE, NAMED_TEXT, shown, Unread,
} from './known-keys.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const USAGE = 'usage: commit-secrets.mjs hook|entries [--project <folder>]\n';
const SETTINGS = '.tropis/project.json';
/** A new file larger than this is not read; the pull request's check reads it. */
const LARGEST = 50 * 1024 * 1024;

const sha256 = (text) => createHash('sha256').update(text, 'latin1').digest('hex');

function git(cwd, args, input) {
  return spawnSync('git', args, { cwd, encoding: 'latin1', input, maxBuffer: 256 * 1024 * 1024 });
}

const topOf = (dir) => {
  const top = git(dir, ['rev-parse', '--show-toplevel']);
  return top.status === 0 ? utf8(top.stdout.replace(/\n$/, '')) : null;
};
const utf8 = (text) => Buffer.from(text, 'latin1').toString('utf8');

// ---- which texts could be a secret

/** Says of itself that it is no real value, or stands for one. */
const MADE_UP = /(?:^|[^a-z])(?:tests?|testing|examples?|samples?|fake|dummy|mock|placeholder|redacted|change-?_?me|your|todo|xxx+)(?![a-z])|^<.*>$|\.\.\.|\*\*\*/i;
/** One plain word, as `postgres` or `Required`. */
const isWord = (value) => value.length < 12 && /^(?:\p{L}?\p{Ll}+|\p{Lu}+)$/u.test(utf8(value));
const isMadeUp = (value) => MADE_UP.test(value) || new Set(value).size < 4;
/** A stretch of at least `length` letters and digits with some of both. */
const hasRun = (value, length) => (value.match(/[A-Za-z0-9]+/g) ?? [])
  .some((run) => run.length >= length && /[A-Za-z]/.test(run) && /[0-9]/.test(run));

/** Names whose value is a secret whatever it looks like, and those whose value is one when it holds a digit. */
const PASSWORD_NAME = /pass(?:word|wd|phrase)|(?:^|[_-])pass(?:[_-]|$)|pwd|secret/i;
const KEY_NAME = /token|credential|key$/i;
/** Ends a name that says something about a secret. */
const ABOUT = /[_-](?:ur[il]|id|name|user|username|host|port|ttl|path|file|dir|expiry|expires?(?:_in|_at)?|enabled|hash|alg|algorithm|header|issuer|audience|scope|type|length|prefix|provider|policy|rounds|region)$/i;
const ADDRESS = /^[a-z][a-z0-9+.-]*:\/\//i;
const isPath = (value) => /^(?:~|\.{0,2})\/[\w.@-]+(?:\/[\w.@-]*)*$/.test(value) && !hasRun(value, 16);

/** The texts to look for on account of one `.env` value: none when it is hardly a secret. */
export function secretTexts(name, value) {
  if (ADDRESS.test(value)) {
    const password = /^[^/]*\/\/[^/@\s]*?:([^/\s]+)@/.exec(value)?.[1];
    if (password) {
      let plain = password;
      try {
        plain = decodeURIComponent(password);
      } catch { /* not encoded */ }
      return [...new Set([password, plain])].flatMap((text) => secretTexts('PASSWORD', text));
    }
    return hasRun(value, 16) && !isMadeUp(value) ? [value] : [];
  }
  // A reference to another variable, a line around a key, a path.
  if (/\$\{\w|^\$\w+$/.test(value) || value.startsWith('-----') || isPath(value) || isMadeUp(value)) return [];
  if (!ABOUT.test(name) && (PASSWORD_NAME.test(name) || (KEY_NAME.test(name) && /[0-9]/.test(value)))) {
    return value.length >= 8 && !isWord(value) ? [value] : [];
  }
  return hasRun(value, 12) && !/_ID$/i.test(name) ? [value] : [];
}

/** The names and values of an `.env` file, one for each line of a value that has several. */
export function envValues(text) {
  const found = [];
  const pattern = /^[ \t]*(?:export[ \t]+)?([\w.-]+)[ \t]*[=:][ \t]*(?:"((?:\\[^]|[^"\\])*)"|'([^']*)'|`([^`]*)`|([^\n]*))/gm;
  for (const [, name, double, single, back, bare] of text.replace(/\r\n?/g, '\n').matchAll(pattern)) {
    const value = double ?? single ?? back ?? bare.replace(/(?:^|\s+)#.*$/, '');
    const whole = double === undefined ? value : value.replace(/\\(["$`\\])/g, '$1');
    const parts = whole.split(/\n|\\n/).map((part) => part.trim()).filter(Boolean);
    for (const part of parts) if (parts.length === 1 || part.length >= 20) found.push({ name, value: part });
  }
  return found;
}

// A file in one of these is code: only a quoted text in it is a text.
const CODE = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|py|rb|php|java|kt|kts|scala|groovy|gradle|go|rs|c|cc|cpp|h|hpp|cs|fs|swift|m|dart|ex|exs|clj|lua|pl|r|jl|sql|css|scss|less|html?)$/i;
const NAMED = /(password|passwd|passphrase|pwd|secret(?:[_-]?(?:access[_-]?)?key)?|token)(?:[_-]?(?:\d+|prod|production|dev|development|test|testing|staging|live|local|new|old|value))?(?:["'`]?\]?["'`]?\s*(?::\s*[A-Za-z][\w<>| ]{0,40}=(?![=>])|:=|=>|=(?![=~>])|:(?!:))\s*|>)(?:[bru]?(["'`])((?:\\.|(?!\2)[^\\])*)\2|([^\s"'`&,;<]+))/gi;

// What stands for a value rather than being one: ${x}, {{ x }}, %X%, #{x}, $X, <x>.
const REFERENCE = /\$\{|\{\{|^%\w+%$|#\{|^\$\w+$|^<|process\.env/;

/**
 * The texts a line gives to a name that ends in password, secret or token, such as
 * `dbPassword`, `PASSWORD_PROD` or `AWS_SECRET_ACCESS_KEY`.
 */
export function namedTexts(file, line) {
  const found = [];
  for (const [, name, quote, quoted, bare] of line.slice(0, 5000).matchAll(NAMED)) {
    const value = quote ? quoted : bare;
    // Outside quotes a $ or a call is code.
    if (!quote && (CODE.test(file) || /\$|\w\(/.test(value) || !/[0-9]/.test(value))) continue;
    if (REFERENCE.test(value) || /\s/.test(value)) continue;
    if (ADDRESS.test(value) || isPath(value) || /^arn:|^vault:/.test(value)) continue;
    if (isMadeUp(value) || isWord(value)) continue;
    // A name, a label or a message key, as `reset-password` or `errors.token.missing`.
    if (!/[0-9]/.test(value) && /pass|pwd|secret|token/i.test(value)) continue;
    if (/^p/i.test(name) ? value.length < 6 : value.length < 8 || !hasRun(value, 6)) continue;
    found.push(value);
  }
  return found;
}

// ---- where the values are

const ENV_FILE = /(?:^|\/)[^/]*\.env(?:\.[^/]*)?$/;

/** The files in an ignored folder, to `depth` folders down, without installed packages. */
function filesIn(top, folder, depth) {
  if (/(?:^|\/)(?:node_modules|\.git)\/$/.test(folder)) return [];
  let held;
  try {
    held = readdirSync(join(top, folder), { withFileTypes: true });
  } catch {
    return [];
  }
  return held.flatMap((each) => {
    if (!each.isDirectory()) return [folder + each.name];
    return depth > 1 ? filesIn(top, `${folder}${each.name}/`, depth - 1) : [];
  });
}

/** The `.env` files git ignores in the checkout at `top`, and that its last commit does not hold. */
function ignoredEnvFiles(top) {
  const lists = [
    ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory'],
    // One added by force is no longer listed there, and its commit is the one to stop.
    ['ls-files', '-z', '--cached', '--ignored', '--exclude-standard'],
  ].map((args) => git(top, args));
  if (lists.some((list) => list.status !== 0)) throw new Unread('git did not list the ignored files');
  const [others, cached] = lists.map((list) => utf8(list.stdout).split('\0').filter(Boolean));
  const files = [...others, ...cached].flatMap((path) => {
    if (!path.endsWith('/')) return [path];
    return filesIn(top, path, 3);
  }).filter((path) => ENV_FILE.test(path));
  return [...new Set(files)].filter((path) => git(top, ['cat-file', '-e', `HEAD:${path}`]).status !== 0);
}

/**
 * What to look for: the values of the ignored `.env` files of each checkout in `tops`.
 * @returns {{ value: string, source: string }[]} the longest value first
 */
function knownValues(tops) {
  const values = new Map();
  for (const top of tops) {
    for (const path of ignoredEnvFiles(top)) {
      let text;
      try {
        if (!statSync(join(top, path)).isFile()) continue;
        text = readFileSync(join(top, path), 'latin1');
      } catch {
        continue;
      }
      for (const { name, value } of envValues(text)) {
        for (const wanted of secretTexts(name, value)) if (!values.has(wanted)) values.set(wanted, { value: wanted, source: path });
      }
    }
  }
  return [...values.values()].sort((a, b) => b.value.length - a.value.length);
}

/** Whether `text` holds `value` by itself, not inside a longer word. */
export function holdsValue(text, value) {
  const wordy = /[A-Za-z0-9]/;
  for (let at = text.indexOf(value); at !== -1; at = text.indexOf(value, at + 1)) {
    const before = text[at - 1] ?? '';
    const after = text[at + value.length] ?? '';
    const cutsBefore = wordy.test(value[0]) && wordy.test(before) && !/\\[nrt]$/.test(text.slice(0, at));
    if (!cutsBefore && !(wordy.test(value.at(-1)) && wordy.test(after))) return true;
  }
  return false;
}

// ---- what the commit would hold

const TAKES_VALUE = {
  short: 'mFCct',
  long: ['--message', '--file', '--reuse-message', '--reedit-message', '--author', '--date', '--template', '--fixup', '--squash', '--trailer', '--cleanup'],
};

/** What the words of `git commit` say it takes beside what is staged. */
export function commitTakes(words) {
  const takes = { all: false, unsure: false, include: false, messageFile: null, paths: [] };
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    if (word === '--') {
      takes.paths.push(...words.slice(i + 1));
      break;
    }
    if (word.startsWith('--')) {
      if (word === '--all') takes.all = true;
      else if (word === '--include') takes.include = true;
      else if (/^--(?:patch|interactive|pathspec-from-file)/.test(word)) takes.unsure = true;
      else if (word.startsWith('--file=')) takes.messageFile = word.slice(7);
      else if (TAKES_VALUE.long.includes(word)) {
        if (word === '--file') takes.messageFile = words[i + 1] ?? null;
        i += 1;
      }
    } else if (/^-./.test(word)) {
      for (let at = 1; at < word.length; at += 1) {
        const letter = word[at];
        if (letter === 'a') takes.all = true;
        else if (letter === 'i') takes.include = true;
        else if (letter === 'p') takes.unsure = true;
        else if ('Su'.includes(letter)) break;
        else if (TAKES_VALUE.short.includes(letter)) {
          const attached = at < word.length - 1;
          if (letter === 'F') takes.messageFile = attached ? word.slice(at + 1) : words[i + 1] ?? null;
          if (!attached) i += 1;
          break;
        }
      }
    } else takes.paths.push(word);
  }
  return takes;
}

/** What the words of `git add` say it stages, or null when it stages nothing. */
export function addTakes(words) {
  const takes = { unsure: false, force: false, all: false, tracked: false, paths: [] };
  const end = words.indexOf('--');
  const options = (end === -1 ? words : words.slice(0, end)).filter((word) => word.startsWith('-'));
  takes.paths = [...(end === -1 ? words : words.slice(0, end)).filter((word) => !word.startsWith('-')), ...(end === -1 ? [] : words.slice(end + 1))];
  for (const option of options) {
    if (/^(?:--dry-run|-n)$/.test(option)) return null;
    if (/^--(?:patch|interactive|edit|pathspec-from-file)|^-[A-Za-z]*[pie]/.test(option)) takes.unsure = true;
    if (option === '--force' || /^-[A-Za-z]*f/.test(option)) takes.force = true;
    if (/^--(?:all|no-ignore-removal)$|^-[A-Za-z]*A/.test(option)) takes.all = true;
    if (option === '--update' || /^-[A-Za-z]*u/.test(option)) takes.tracked = true;
  }
  return takes;
}

/** Whether the shell makes other words of this one than git would read. */
const isDynamic = (path) => /[$`{\x02]|^~/.test(path);

/**
 * What one commit would hold: what is staged (`index`), and as they stand the changed
 * tracked files (`tracked`), every change (`everything`), or the files `specs` name, each
 * `{ dir, paths, force }`. Where the command does not say plainly (`unsure`) that is every
 * change and what is staged. `adds` are the `git add` calls before the commit, and `unread`
 * says that the command runs one that is not among its calls.
 */
export function scopeOf(commit, adds, unread) {
  const takes = commitTakes(commit.words);
  const scope = { index: true, everything: false, unsure: unread, tracked: takes.all, specs: [] };
  if (takes.unsure || takes.paths.some(isDynamic) || commit.dir === null) scope.unsure = true;
  if (takes.paths.length > 0) {
    scope.specs.push({ dir: commit.dir, paths: takes.paths, force: false });
    scope.index = takes.include;
  }
  for (const add of adds) {
    const staged = addTakes(add.words);
    if (!staged) continue;
    if (staged.unsure || add.dir === null || staged.paths.some(isDynamic)) scope.unsure = true;
    if (staged.paths.length > 0) {
      scope.specs.push({ dir: add.dir ?? commit.dir, paths: staged.paths.filter((path) => !isDynamic(path)), force: staged.force });
    } else if (staged.all) {
      scope.everything = true;
      if (staged.force) scope.specs.push({ dir: add.dir ?? commit.dir, paths: [':/'], force: true });
    }
    else if (staged.tracked) scope.tracked = true;
    else scope.unsure = true;
  }
  if (scope.unsure) {
    scope.everything = true;
    scope.index = true;
  }
  return scope;
}

const DIFF = [
  '-c', 'core.quotePath=false', 'diff', '--no-color', '-U3', '--inter-hunk-context=0', '-M', '--text', '--no-ext-diff',
  '--no-textconv', '--no-relative', '--submodule=short', '--ignore-submodules=dirty', '--src-prefix=a/', '--dst-prefix=b/',
];

/** Gives `take` each `{ file, lines }` the scope adds to `base`, and returns what was too large to read. */
async function addedLines(top, base, scope, take) {
  const reader = () => hunkReader('commit \0', take);
  const diff = async (dir, args) => {
    const hunks = reader();
    await eachLine(dir, [...DIFF, ...args], hunks.read);
    hunks.end();
  };
  const unread = [];
  const files = new Set();
  const list = (dir, args) => {
    const listed = git(dir, ['ls-files', '-z', '--full-name', '--others', ...args]);
    if (listed.status !== 0) throw new Unread('git did not list the new files');
    for (const path of utf8(listed.stdout).split('\0').filter(Boolean)) files.add(path);
  };

  const whole = scope.everything || scope.tracked;
  if (whole) await diff(top, [base, '--']);
  // What is staged is replaced by the files the command stages itself, once it is sure to.
  if (scope.unsure || (scope.index && !whole && scope.specs.length === 0)) await diff(top, ['--cached', base, '--']);
  else if (scope.index && !whole) {
    const except = scope.specs.flatMap(({ dir, paths }) => paths
      .filter((path) => !path.startsWith(':'))
      .map((path) => `:(top,glob,exclude)${isAbsolute(path) ? relative(top, path) : relative(top, resolve(dir, path))}`));
    // An exclusion of the whole checkout would be an empty path, which git refuses.
    if (!except.some((path) => path.endsWith(')'))) await diff(top, ['--cached', base, '--', ':(top)', ...except]);
  }
  if (scope.everything) list(top, ['--exclude-standard']);
  for (const { dir, paths, force } of scope.specs) {
    if (paths.length === 0 || dir === null || !existsSync(dir)) continue;
    if (!scope.everything) {
      await diff(dir, [base, '--', ...paths]);
      list(dir, ['--exclude-standard', '--', ...paths]);
    }
    if (force) list(dir, ['--', ...paths]);
  }

  for (const file of files) {
    const path = join(top, file);
    let stat;
    try {
      stat = lstatSync(path);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    if (stat.size > LARGEST) {
      unread.push(file);
      continue;
    }
    const lines = readFileSync(path, 'latin1').split('\n');
    take({ file, lines: lines.map((text, i) => ({ line: i + 1, text, added: true })) });
  }
  return unread;
}

/** The findings in one file's added lines: `{ line, kind, sha256, source? }`, with the value under a key no output reads. */
function search(file, lines, values) {
  const found = findKeys(lines);
  for (const { line, text: raw, added } of lines) {
    if (added === false) continue;
    const text = raw.includes('\0') ? raw.replace(/\0/g, '') : raw;
    const hits = values.filter(({ value }) => holdsValue(text, value));
    for (const { value, source } of hits) found.push({ line, kind: ENV_VALUE, sha256: sha256(value), source, value });
    if (file === MESSAGE) continue;
    for (const value of namedTexts(file, text)) {
      if (hits.some((hit) => value.includes(hit.value)) || findKeys([{ line, text: value }]).length > 0) continue;
      found.push({ line, kind: NAMED_TEXT, sha256: sha256(value), value });
    }
  }
  return found;
}

const keyOf = (finding) => `${finding.file}\0${finding.kind}\0${finding.sha256}`;

/**
 * What a commit in the checkout at `top` would add and the project does not allow.
 * @param {string} top
 * @param {object} scope what it holds, from `scopeOf`
 * @param {string[]} messages the texts to search as its message
 * @param {string[]} tops the checkouts whose `.env` files count
 */
async function findingsOf(top, scope, messages, tops) {
  const values = knownValues(tops);
  const head = git(top, ['rev-parse', '--verify', '--quiet', 'HEAD']).status === 0;
  const base = head ? 'HEAD' : git(top, ['hash-object', '-t', 'tree', '--stdin'], '').stdout.trim();
  const against = async (commit) => {
    const found = new Map();
    const unread = await addedLines(top, commit, scope, ({ file, lines }) => {
      for (const finding of search(file, lines, values)) {
        const whole = { file, ...finding };
        if (!found.has(keyOf(whole))) found.set(keyOf(whole), whole);
      }
    });
    return { found, unread };
  };
  const { found, unread } = await against(base);
  // What a merge brings from its other side is in the history already.
  if (found.size > 0 && git(top, ['rev-parse', '--verify', '--quiet', 'MERGE_HEAD']).status === 0) {
    const other = await against('MERGE_HEAD');
    for (const key of found.keys()) if (!other.found.has(key)) found.delete(key);
  }
  for (const text of messages) {
    for (const finding of search(MESSAGE, text.split('\n').map((each, i) => ({ line: i + 1, text: each })), values)) {
      found.set(keyOf({ file: MESSAGE, ...finding }), { file: MESSAGE, ...finding });
    }
  }
  let settings = null;
  try {
    settings = readFileSync(join(top, SETTINGS), 'utf8');
  } catch { /* a project without settings allows nothing */ }
  const { allowed } = allowedKeys(settings);
  // One the last commit holds is not added by this one. Where two values overlap git prints
  // one of them, so it is asked again about the rest.
  const fresh = new Set(head ? [...found.values()].map(({ value }) => value).filter((value) => value !== undefined) : []);
  for (let before = -1; fresh.size > 0 && fresh.size !== before;) {
    before = fresh.size;
    const held = git(top, ['grep', '-oh', '--text', '--word-regexp', '--fixed-strings', '-f', '-', 'HEAD'], `${[...fresh].join('\n')}\n`);
    for (const value of (held.stdout ?? '').split('\n')) fresh.delete(value);
  }
  const findings = [...found.values()].filter((finding) => (
    !allowed.some((entry) => entry.file === finding.file && entry.kind === finding.kind && entry.sha256 === finding.sha256)
    && !(head && finding.value !== undefined && !fresh.has(finding.value))));
  return { findings, unread };
}

// ---- the two commands

const describe = ({ file, line, kind, source }) => `  ${shown(file)}:${line}: ${kind === ENV_VALUE ? `a value from ${shown(source)}` : kind}`;

/** A line for each finding, up to 20 of them. */
const listed = (findings) => [
  ...findings.slice(0, 20).map(describe),
  ...(findings.length > 20 ? [`  and ${findings.length - 20} more`] : []),
];

/** The checkouts whose `.env` files count for a commit at `top`: it, its main checkout, and the session's. */
function checkoutsFor(top, session) {
  const tops = new Set([top]);
  for (const start of [top, session]) {
    if (!start) continue;
    const main = git(start, ['worktree', 'list', '--porcelain', '-z']);
    const first = utf8(main.stdout ?? '').split('\0')[0].replace(/^worktree /, '');
    for (const each of [start, first]) if (each && existsSync(join(each, '.git'))) tops.add(each);
  }
  return [...tops];
}

/** What git-calls.py reads in the command, or null where it cannot be parsed. */
function readCommand(command, cwd) {
  const reader = [join(here, '../hooks/git-calls.py'), join(here, 'git-calls.py')].find((path) => existsSync(path));
  const run = spawnSync('python3', [reader ?? 'git-calls.py', 'add', 'stage', 'commit'], { cwd, input: command, encoding: 'utf8' });
  if (run.status !== 0) throw new Unread('the command could not be read');
  return JSON.parse(run.stdout);
}

/** The text of the file `git commit -F` names, or none. */
function messageIn(dir, file) {
  if (!file || file === '-' || dir === null) return [];
  try {
    // A pipe would be waited on.
    return statSync(resolve(dir, file)).isFile() ? [readFileSync(resolve(dir, file), 'latin1')] : [];
  } catch {
    return [];
  }
}

const quoted = (path) => (/^[\w./@+-]+$/.test(path) ? path : `'${path.replace(/'/g, "'\\''")}'`);

/** The command that prints the entries for the findings in the checkout at `top`, run from `cwd`. */
function entriesCommand(top, session, cwd) {
  if (top === cwd && top === session) return 'node .tropis/scripts/commit-secrets.mjs entries';
  const main = (dir) => git(dir, ['rev-parse', '--path-format=absolute', '--git-common-dir']).stdout;
  const project = session && main(top) !== main(session) ? ` --project ${quoted(shown(session))}` : '';
  return `cd ${quoted(shown(top))} && node ${quoted(shown(join(here, 'commit-secrets.mjs')))} entries${project}`;
}

/** What the hook says to one command: `{ exit, text }`. */
export async function hook(command, cwd) {
  const COMMIT = /\bgit\b[^\n;&|]{0,300}?\scommit\b/;
  let parsed = readCommand(command, cwd);
  if (parsed === null) {
    if (!COMMIT.test(command)) return { exit: 0, text: '' };
    parsed = { calls: [{ sub: 'commit', words: [], dir: null }], said: [command.slice(command.search(COMMIT))], adds: 1 };
  }
  const { calls } = parsed;
  const said = parsed.said.map((text) => Buffer.from(text, 'utf8').toString('latin1'));
  const isAdd = (call) => call.sub !== 'commit';
  const isUnread = parsed.adds > calls.filter(isAdd).length;
  const session = topOf(cwd);
  const held = new Map();
  const unread = new Set();
  let allow = '';
  for (const [i, call] of calls.entries()) {
    if (isAdd(call)) continue;
    // Where the folder is not known, the session's own is searched, and the agent is told.
    if (call.dir === null) unread.add('the folder the commit runs in is not plain from the command');
    const dir = call.dir ?? cwd;
    const top = existsSync(dir) ? topOf(dir) : null;
    if (!top) {
      unread.add('the folder the commit runs in is no repository yet');
      continue;
    }
    const before = calls.slice(0, i).filter(isAdd);
    // One in a folder the command has yet to make can stage anything.
    const unmade = before.some((other) => other.dir !== null && !existsSync(other.dir));
    const adds = before.filter((other) => (other.dir === null || (existsSync(other.dir) && topOf(other.dir) === top)));
    const scope = scopeOf(call, adds, isUnread || unmade);
    const messages = [...said, ...messageIn(call.dir, commitTakes(call.words).messageFile)];
    const result = await findingsOf(top, scope, messages, checkoutsFor(top, session));
    for (const finding of result.findings) held.set(`${top}\0${keyOf(finding)}`, finding);
    if (result.findings.some((finding) => finding.file !== MESSAGE)) allow = entriesCommand(top, session, realpathSync(cwd));
    for (const file of result.unread) unread.add(`too large to read: ${shown(file)}`);
  }
  const findings = [...held.values()];
  const rest = unread.size > 0 ? [`Not all of this commit was searched (${[...unread].join('; ')}): read the diff yourself too.`] : [];
  const secrets = findings.filter((finding) => finding.kind !== NAMED_TEXT);
  if (secrets.length > 0) {
    const lines = [
      `This commit adds ${secrets.length === 1 ? 'a secret' : `${secrets.length} secrets`}, so it was not made:`,
      ...listed(secrets),
      'Nothing has left this computer. Take each one out of its file, or out of the message, and read it from the environment instead. '
        + 'Stage the file again, or take it off the stage, in a command of its own, then commit: the files are read before the command runs. '
        + 'Never repeat the value in a reply, a file or a command.',
    ];
    if (allow) {
      lines.push(`If one in a file is no secret, such as a made-up key in a test, \`${allow}\` prints the entry that allows it: `
        + `add it to the list "allowedKeys" in that repository's ${SETTINGS} with the reason, and say in your reply that you did.`);
    }
    return { exit: 2, text: [...lines, ...rest].join('\n') };
  }
  if (findings.length > 0) {
    return {
      exit: 3,
      text: [
        'This commit gives a text to something named password, secret or token:',
        ...listed(findings),
        'Commit it only if none of them is a real secret. '
          + 'If nobody could be asked, the commit was not made: read those lines, take out what could be real, '
          + `and for one that is made up add the entry \`${allow}\` prints to "allowedKeys" in ${SETTINGS}, with the reason.`,
        ...rest,
      ].join('\n'),
    };
  }
  if (unread.size > 0) return { exit: 1, text: [...unread].join('; ') };
  return { exit: 0, text: '' };
}

async function entries(cwd, project) {
  const top = topOf(cwd);
  const session = project === undefined ? null : existsSync(project) && topOf(project);
  if (!top || session === false) throw new Unread('not a git repository');
  const { findings } = await findingsOf(top, { everything: true, unsure: true, specs: [] }, [], checkoutsFor(top, session));
  if (findings.length === 0) return 'commit-secrets: nothing to allow: no change here adds a secret or a text named as one\n';
  return findings.map(({ file, line, kind, sha256: hash }) => (
    `${shown(file)}:${line}\n  ${JSON.stringify({ file, kind, sha256: hash, reason: '' })}\n`)).join('');
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) (async () => {
  const [command, ...rest] = process.argv.slice(2);
  const project = command === 'entries' && rest.length === 2 && rest[0] === '--project' ? rest[1] : undefined;
  if ((rest.length > 0 && project === undefined) || !['hook', 'entries'].includes(command)) {
    process.stderr.write(USAGE);
    process.exitCode = 64;
    return;
  }
  try {
    if (command === 'entries') {
      process.stdout.write(await entries(process.cwd(), project));
      return;
    }
    const payload = JSON.parse(readFileSync(0, 'utf8'));
    const { exit, text } = await hook(payload.tool_input?.command ?? '', process.cwd());
    process.stdout.write(text);
    process.exitCode = exit;
  } catch (error) {
    // Only its own words: another error's message can quote what was being read.
    process.stdout.write(error instanceof Unread ? error.message : `${error?.name ?? 'an error'} while searching`);
    process.exitCode = 1;
  }
})();
