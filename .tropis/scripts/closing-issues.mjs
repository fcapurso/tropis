#!/usr/bin/env node
// Shared machinery: no part of this file is project-owned.
/**
 * The issues a pull request that ships backlog items must close (FW-114). A backlog item
 * may name `issues`, the numbers of issues on the project's own repository host that it
 * answers. A pull request ships an item when it moves it to `shipped` in
 * feature-catalog.yaml, and its description must then say `Closes #<n>` for each, which
 * GitHub reads to close them when the pull request merges into the default branch.
 *
 * usage: closing-issues.mjs lines [<id>...]
 *        closing-issues.mjs check --base <commit> --head <commit> (--pull-request <n> | --body-file <file>)
 *
 * `lines` prints the closing lines: for the named backlog items whatever their status, or,
 * with no ids, for the items HEAD moves to shipped against origin/main. `check` reads the
 * catalog at both commits and, only when an item moved to shipped names an issue, reads
 * the pull request's description — through `gh api`, never an event payload, since a
 * re-run replays the original event and would see the description as it was then — and
 * fails naming each issue the description does not close. Exits 0 when nothing is
 * missing, 1 when something is, 2 on a command line it does not understand or anything it
 * could not read.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from './load-yaml.mjs';

const CATALOG = 'feature-catalog.yaml';
const USAGE = 'usage: closing-issues.mjs lines [<id>...]\n'
  + '       closing-issues.mjs check --base <commit> --head <commit> (--pull-request <n> | --body-file <file>)\n';
// GitHub's closing keywords (docs.github.com, Linking a pull request to an issue).
const KEYWORDS = ['close', 'closes', 'closed', 'fix', 'fixes', 'fixed', 'resolve', 'resolves', 'resolved'];

const entriesOf = (text) => {
  if (text === null || text === undefined || text.trim() === '') return [];
  const parsed = YAML.parse(text);
  return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e === 'object') : [];
};

const issueList = (entry) => (Array.isArray(entry?.issues)
  ? entry.issues.filter((n) => Number.isInteger(n) && n > 0)
  : []);

/**
 * The backlog items the head catalog moves to shipped that name issues, in head order.
 * A catalog absent or empty at either side counts as empty.
 * @returns {{ id: string, issues: number[] }[]}
 */
export function shippedIssues(baseText, headText) {
  const before = new Map(entriesOf(baseText).map((e) => [e.id, e]));
  return entriesOf(headText)
    .filter((e) => e.status === 'shipped' && before.get(e.id)?.status !== 'shipped')
    .map((e) => ({ id: e.id, issues: issueList(e) }))
    .filter((e) => e.issues.length > 0);
}

/** The numbers, in order, that `body` does not close with a keyword of its own. */
export function missingClosures(body, numbers) {
  const text = body ?? '';
  return numbers.filter((n) => {
    const closing = new RegExp(`(?<![A-Za-z0-9_])(?:${KEYWORDS.join('|')}):?\\s+#${n}(?!\\d)`, 'i');
    return !closing.test(text);
  });
}

/** `Closes #<n>` per issue, one per line, in order, without duplicates. */
export function closingLines(entries) {
  const seen = new Set();
  const lines = [];
  for (const { issues } of entries) {
    for (const n of issues) {
      if (seen.has(n)) continue;
      seen.add(n);
      lines.push(`Closes #${n}`);
    }
  }
  return lines.join('\n');
}

/** The options the command line asks for, or null when it is not understood. */
export function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (command === 'lines') {
    if (rest.some((a) => a.startsWith('-'))) return null;
    return { command, ids: rest };
  }
  if (command !== 'check') return null;
  const opts = { command };
  const flags = { '--base': 'base', '--head': 'head', '--pull-request': 'pullRequest', '--body-file': 'bodyFile' };
  for (let i = 0; i < rest.length; i += 2) {
    const key = flags[rest[i]];
    const value = rest[i + 1];
    if (!key || value === undefined || value === '' || opts[key] !== undefined) return null;
    opts[key] = value;
  }
  if (!opts.base || !opts.head) return null;
  if ((opts.pullRequest === undefined) === (opts.bodyFile === undefined)) return null;
  if (opts.pullRequest !== undefined && !/^[1-9]\d*$/.test(opts.pullRequest)) return null;
  return opts;
}

/** The catalog's text at a commit: '' when the file is absent there, an error otherwise. */
function catalogAt(root, commit) {
  const shown = spawnSync('git', ['show', `${commit}:${CATALOG}`], { cwd: root, encoding: 'utf8' });
  if (shown.status === 0) return { text: shown.stdout };
  const why = (shown.stderr || shown.error?.message || `git exited ${shown.status}`).trim();
  if (/does not exist|exists on disk, but not in/.test(why)) return { text: '' };
  return { error: why };
}

/**
 * A pull request's description: `opts.bodyFile`'s text, or that of `opts.pullRequest`
 * through `gh api`. backlog-item-named.mjs reads it through this too.
 * @returns {{ body?: string, error?: string }}
 */
export function readBody(root, opts, env) {
  if (opts.bodyFile !== undefined) {
    try {
      return { body: readFileSync(opts.bodyFile, 'utf8') };
    } catch (e) {
      return { error: e.message };
    }
  }
  const repo = env.GITHUB_REPOSITORY || '{owner}/{repo}';
  const read = spawnSync('gh', ['api', `repos/${repo}/pulls/${opts.pullRequest}`, '--jq', '.body'], {
    cwd: root, env, encoding: 'utf8',
  });
  if (read.error?.code === 'ENOENT') return { error: 'gh is not installed' };
  if (read.error) return { error: read.error.message };
  if (read.status !== 0) return { error: (read.stderr || `gh exited ${read.status}`).trim().split('\n')[0] };
  return { body: read.stdout };
}

/** @returns {{ lines: string[], exit: number }} */
export function check(root, opts, { env = process.env } = {}) {
  const base = catalogAt(root, opts.base);
  if (base.error) return { lines: [`closing-issues: ${base.error}`], exit: 2 };
  const head = catalogAt(root, opts.head);
  if (head.error) return { lines: [`closing-issues: ${head.error}`], exit: 2 };
  const shipped = shippedIssues(base.text, head.text);
  if (shipped.length === 0) {
    return { lines: ['closing-issues: no backlog item this pull request ships names an issue'], exit: 0 };
  }
  const read = readBody(root, opts, env);
  if (read.error) {
    return { lines: [`closing-issues: the pull request's description could not be read: ${read.error}`], exit: 2 };
  }
  const lines = [];
  for (const { id, issues } of shipped) {
    for (const n of missingClosures(read.body, issues)) {
      lines.push(`::error::closing-issues: this pull request ships ${id} but its description does not close #${n}. `
        + `Add "Closes #${n}" to the pull request's description, then re-run this run.`);
    }
  }
  if (lines.length > 0) return { lines, exit: 1 };
  const all = [...new Set(shipped.flatMap((e) => e.issues))].map((n) => `#${n}`).join(', ');
  return { lines: [`closing-issues: the description closes every issue this pull request ships (${all})`], exit: 0 };
}

/** @returns {{ out: string, err: string, exit: number }} */
export function lines(root, ids) {
  if (ids.length > 0) {
    let entries;
    try {
      entries = entriesOf(readFileSync(join(root, CATALOG), 'utf8'));
    } catch (e) {
      return { out: '', err: `closing-issues: ${e.message}\n`, exit: 2 };
    }
    const picked = [];
    for (const id of ids) {
      const entry = entries.find((e) => e.id === id);
      if (!entry) return { out: '', err: `closing-issues: no backlog item ${id}\n`, exit: 2 };
      picked.push({ id, issues: issueList(entry) });
    }
    const text = closingLines(picked);
    return { out: text ? `${text}\n` : '', err: '', exit: 0 };
  }
  const base = catalogAt(root, 'origin/main');
  if (base.error) return { out: '', err: `closing-issues: ${base.error}\n`, exit: 2 };
  const head = catalogAt(root, 'HEAD');
  if (head.error) return { out: '', err: `closing-issues: ${head.error}\n`, exit: 2 };
  const text = closingLines(shippedIssues(base.text, head.text));
  return { out: text ? `${text}\n` : '', err: '', exit: 0 };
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
    if (opts.command === 'lines') {
      const result = lines(root, opts.ids);
      process.stdout.write(result.out);
      process.stderr.write(result.err);
      process.exitCode = result.exit;
    } else {
      const result = check(root, opts);
      process.stdout.write(result.lines.map((l) => `${l}\n`).join(''));
      process.exitCode = result.exit;
    }
  }
}
