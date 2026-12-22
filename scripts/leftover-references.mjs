// Shared machinery: no part of this file is project-owned.
/**
 * Finds the lines of a project's own documents that still name what a take removed.
 *
 * `stateOf(project)` is read before the take writes anything. After it,
 * `leftoverReferences(project, before)` compares the project with that state and returns
 * each line naming a file or folder that is gone, a slash command, an npm script of
 * `.tropis/package.json`, or an option or subcommand of a script in `.tropis/scripts/`.
 * It writes nothing (framework/DECISIONS.md, FW-142).
 *
 * Read: the entry files, the README, the operator guide, and the text files git tracks
 * under `docs/`, except those that record the past or are generated.
 *
 * Used by take-version.mjs, and not installed into projects.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

const DOCUMENTS = ['CLAUDE.md', 'AGENTS.md', 'README.md', '.tropis/README.md'];
const RECORDS = ['docs/superpowers/', 'docs/verification/', 'docs/backlog-board/'];
// The marks guards/doc-currency.test.js reads.
const GENERATED = /Generated from|Do not edit by hand/;
const HISTORICAL = /^>\s*\*\*Historical record\.\*\*/m;

const SCRIPTS = '.tropis/scripts/';
const PACKAGE = '.tropis/package.json';
const COMMAND = /^\.claude\/commands\/([^/]+)\.md$/;

const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The text of a file, or null for anything that is not a file. */
function textOf(project, rel) {
  const path = join(project, rel);
  return existsSync(path) && statSync(path).isFile() ? readFileSync(path, 'utf8') : null;
}

/** The project's files by git's listing with `flags`, those that exist on disk. */
function filesOf(project, ...flags) {
  const listed = spawnSync('git', ['-C', project, 'ls-files', '-z', ...flags], {
    encoding: 'utf8', maxBuffer: 1 << 28,
  });
  if (listed.status !== 0) {
    throw new Error(`cannot list the files of ${project}: ${listed.stderr || listed.error?.message}`);
  }
  return listed.stdout.split('\0').filter((rel) => rel !== '' && existsSync(join(project, rel)));
}

/** The npm scripts of the project's framework package; none when it cannot be read. */
function npmScripts(project) {
  try {
    return JSON.parse(textOf(project, PACKAGE) ?? '{}').scripts ?? {};
  } catch {
    return {};
  }
}

/**
 * The options a script's text names and the words it quotes, comment lines left out: a
 * script may go on naming in a comment an option it no longer takes.
 */
function wordsOf(text) {
  const code = text.split('\n').filter((line) => !/^\s*(\/\/|\/?\*|#)/.test(line)).join('\n');
  const found = (pattern) => new Set([...code.matchAll(pattern)].map((m) => m[1]));
  return {
    options: found(/(?<![\w-])(--[a-z][a-z0-9-]*)/g),
    quoted: found(/["']([a-z][a-z0-9-]{2,})["']/g),
  };
}

/** What `leftoverReferences` compares the project with after the take. */
export function stateOf(project) {
  // Files git ignores too, in the folders where the take deletes by what is on disk.
  const files = [...new Set([
    ...filesOf(project), ...filesOf(project, '--others', '--', 'docs', '.cursor', '.claude'),
  ])];
  const scripts = {};
  for (const rel of files) if (rel.startsWith(SCRIPTS)) scripts[rel] = textOf(project, rel);
  return { files, scripts, npm: npmScripts(project) };
}

/** A pattern for a call of the npm script `name` of the framework's package. */
const npmCall = (name) => {
  const called = `${literal(name)}(?![\\w:-])`;
  const run = 'run(?:-script)?\\s+';
  const folder = '[\\w./]*\\.tropis/?';
  const prefix = `(?:--prefix[= ]|-C\\s+)${folder}`;
  return `(?:${prefix}\\s+(?:${run})?${called}`
    + `|cd\\s+${folder}\\s*&&\\s*npm\\s+(?:${run})?${called}`
    + `|npm\\s+(?:${run})?${called}(?:(?!npm)[^\`;&|])*?\\s${prefix}(?![\\w/-]))`;
};

/** A pattern for a framework script's name, or a call of an npm script that runs it. */
const scriptCall = (name, aliases) => `(?:${[`(?<![\\w-])${literal(name)}(?!\\w)`, ...aliases.map(npmCall)].join('|')})`;

/** What is gone from the project since `before`. */
function removedSince(project, before) {
  const files = new Set(before.files.filter((rel) => !existsSync(join(project, rel))));
  const folders = new Set();
  for (const rel of files) {
    for (let dir = posix.dirname(rel); dir !== '.'; dir = posix.dirname(dir)) {
      if (!existsSync(join(project, dir))) folders.add(dir);
    }
  }
  const commands = [...files].map((rel) => COMMAND.exec(rel)?.[1])
    .filter((name) => name && !existsSync(join(project, '.claude/skills', name)));
  const npmNow = npmScripts(project);
  const npm = Object.keys(before.npm).filter((name) => !(name in npmNow));
  const scripts = [];
  for (const [rel, old] of Object.entries(before.scripts)) {
    const now = textOf(project, rel);
    if (now === null || now === old) continue;
    const [was, is] = [wordsOf(old), wordsOf(now)];
    const options = [...was.options].filter((word) => !is.options.has(word));
    const subcommands = [...was.quoted].filter((word) => !is.quoted.has(word));
    if (options.length === 0 && subcommands.length === 0) continue;
    const name = posix.basename(rel);
    const aliases = Object.entries(before.npm)
      .filter(([, command]) => new RegExp(`(^|[\\s/])${literal(name)}(\\s|$)`).test(command))
      .map(([alias]) => alias);
    scripts.push({
      name, call: scriptCall(name, aliases), options, subcommands, words: was.quoted,
    });
  }
  return { files, folders, commands, npm, scripts };
}

/**
 * The removed file or folder a path-like word of the document `from` names, or null. A
 * word that names a file the project still has, from the root, from the document's own
 * folder or as the end of a path, names nothing removed.
 */
function removedPath(project, word, from, removed, remaining) {
  const raw = word.replace(/^[*_]+|[*_.]+$/g, '');
  if (raw.startsWith('~') || !/[./]/.test(raw)) return null;
  const beside = posix.normalize(posix.join(posix.dirname(from), raw));
  if (removed.files.has(beside)) return beside;
  const path = raw.replace(/^(\.{1,2}\/)+/, '').replace(/\/$/, '');
  if (path === '') return null;
  if (removed.files.has(path)) return path;
  if (remaining.has(beside) || remaining.has(path)) return null;
  for (const file of removed.files) {
    if (file.includes('/') && path.endsWith(`/${file}`)) return file;
  }
  const ended = [...removed.files].find((file) => file.endsWith(`/${path}`));
  if (ended !== undefined) {
    return [...remaining].some((file) => file.endsWith(`/${path}`)) ? null : ended;
  }
  // The innermost folder first, so `.cursor/rules/` is named rather than `.cursor/`.
  const folder = [...removed.folders].sort((a, b) => b.length - a.length)
    .find((dir) => (/^\.|\//.test(dir) || raw.includes('/')) && `/${path}/`.includes(`/${dir}/`));
  if (folder === undefined) return null;
  // Another folder of that name, such as a package's own, is still there.
  const upTo = (p) => p.slice(0, Math.max(0, `/${p}/`.indexOf(`/${folder}/`)) + folder.length);
  const kept = [path, beside].filter((p) => `/${p}/`.includes(`/${folder}/`) && !p.startsWith('..'))
    .some((p) => existsSync(join(project, upTo(p))));
  return kept ? null : `${folder}/`;
}

// A script that runs one of these quotes its name, so the word is not the script's own.
const PROGRAMS = new Set(['git', 'gh', 'npm', 'npx', 'node', 'bash', 'sh', 'tar', 'diff']);

/**
 * Whether the option at `at` of `text` may belong to a script, given where `text` calls it
 * (`calls`, each `[start, end]`) and the `words` its code quotes. It does not when another
 * script is named nearer before it, when `&&` stands between the two, or when it sits in a
 * code span that starts with another command. `open` says `text` starts inside a span.
 * What stands before `floor`, on the line above, counts only when it holds the call.
 */
function mayBelong(text, at, calls, words, open, floor) {
  const last = calls.filter(([, end]) => end <= at).pop();
  const other = [...text.slice(0, at).matchAll(/[\w-]+\.(?:mjs|js|sh|py)\b/g)]
    .filter((m) => m.index >= floor && !calls.some(([start, end]) => m.index >= start && m.index < end)).pop();
  if (other !== undefined && (last === undefined || other.index > last[0])) return false;
  const next = calls.find(([start]) => start > at);
  const between = last !== undefined ? text.slice(last[1], at) : text.slice(at, next?.[0]);
  if (between.includes('&&')) return false;
  const ticks = [...text.slice(0, at).matchAll(/`/g)].map((m) => m.index);
  const inSpan = (ticks.length + (open ? 1 : 0)) % 2 === 1;
  // Outside a span, or in one that began above this text: nothing says whose it is.
  if (!inSpan || ticks.length === 0) return true;
  const start = ticks[ticks.length - 1] + 1;
  if (last !== undefined && last[0] >= start) return true;
  const first = text.slice(start, at).trim().split(/\s+/)[0];
  return first === '' || first.startsWith('-') || (words.has(first) && !PROGRAMS.has(first));
}

/**
 * The removed subcommands called in `text`, which starts right after a script's name, each
 * with where it ends. Words the script knows, options, placeholders and `|` may come
 * first, as in `branch slot` or `status|launch`.
 */
function removedSubcommands(text, subcommands, words) {
  const found = [];
  for (const match of text.matchAll(/[^\s|\\]+/g)) {
    const word = match[0].replace(/[`.,;:)*]+$/, '');
    const whole = word === match[0];
    if (subcommands.includes(word)) {
      found.push({ word, end: match.index + word.length });
      if (whole && /^\\?\|/.test(text.slice(match.index + word.length))) continue;
      break;
    }
    if (!whole || !(words.has(word) || /^(--|<.*>$)/.test(word))) break;
  }
  return found;
}

/**
 * What `line` of the document `from` names that is gone; `previous` is the line above, and
 * `open` whether the line above starts inside a code span.
 */
function namedIn(project, line, previous, open, from, removed, remaining) {
  const names = new Set();
  for (const [word] of line.matchAll(/[\w@.~*/-]+/g)) {
    const path = removedPath(project, word, from, removed, remaining);
    if (path !== null) names.add(path);
  }
  for (const name of removed.commands) {
    if (new RegExp(`(?<![\\w./~<-])/${literal(name)}(?![\\w/-]|\\.\\w)`).test(line)) names.add(`/${name}`);
  }
  for (const name of removed.npm) {
    if (new RegExp(npmCall(name)).test(line)) names.add(`npm --prefix .tropis run ${name}`);
  }
  // A call may wrap, so the line above is read with this one, and only what ends on this
  // line is reported for it. An option counts beside a script named on its own line, before
  // or after it, or on the line above when its own line does not name that script.
  const above = /^\s*```/.test(previous) ? ' ' : `${previous} `;
  const both = above + line.replace(/^[\s>]+/, '');
  for (const { name, call, options, subcommands, words } of removed.scripts) {
    const calls = [...both.matchAll(new RegExp(call, 'g'))].map((m) => [m.index, m.index + m[0].length]);
    const beside = calls.filter(([, end]) => end > above.length);
    const near = beside.length > 0 ? beside : calls;
    const floor = beside.length > 0 ? above.length : 0;
    for (const option of near.length > 0 ? options : []) {
      for (const found of both.matchAll(new RegExp(`(?<![\\w-])${option}(?![\\w-])`, 'g'))) {
        if (found.index >= above.length && mayBelong(both, found.index, near, words, open, floor)) {
          names.add(`${name} ${option}`);
        }
      }
    }
    for (const [, end] of calls) {
      for (const sub of removedSubcommands(both.slice(end), subcommands, words)) {
        if (end + sub.end > above.length) names.add(`${name} ${sub.word}`);
      }
    }
  }
  return [...names];
}

/**
 * @param {string} project
 * @param {ReturnType<typeof stateOf>} before The state read before the take.
 * @returns {{ file: string, line: number, names: string[], text: string }[]} One entry per
 *   line, in the order the documents are read.
 */
export function leftoverReferences(project, before) {
  const removed = removedSince(project, before);
  if (removed.files.size + removed.npm.length + removed.scripts.length === 0) return [];
  const remaining = new Set(filesOf(project, '--cached', '--others', '--exclude-standard'));
  const documents = [
    ...DOCUMENTS,
    ...filesOf(project, '--', 'docs').filter((rel) => !RECORDS.some((dir) => rel.startsWith(dir))).sort(),
  ];
  const found = [];
  for (const file of documents) {
    const text = textOf(project, file);
    if (text === null || text.includes('\0')) continue;
    if (file.startsWith('docs/') && (GENERATED.test(text) || HISTORICAL.test(text))) continue;
    const lines = text.split('\n');
    // Whether each line starts inside a code span, which ends with its paragraph.
    const open = [false];
    lines.forEach((line, i) => {
      const odd = (line.match(/`/g) ?? []).length % 2 === 1;
      open.push(/^\s*(```.*)?$/.test(line) ? false : open[i] !== odd);
      const names = namedIn(project, line, lines[i - 1] ?? '', open[i - 1] ?? false, file, removed, remaining);
      if (names.length > 0) found.push({ file, line: i + 1, names, text: line.trim() });
    });
  }
  return found;
}
