#!/usr/bin/env node
// Shared machinery: no part of this file is project-owned.
/**
 * Whether a pull request says which backlog item it is for (framework/DECISIONS.md,
 * FW-147). One whose files the pipeline counts as prose is not asked. Any other must name
 * an item, under `## Delivers` of a plan it adds or changes or on an `Implements: <id>`
 * line of its description, and the catalog at its head must hold that item with acceptance
 * criteria; or say why it has none, on a `No backlog item: <why>` line of its description.
 * Taking a framework release and releasing the product give their reason from the files
 * they change, so the `/update` of a release older than this check passes it.
 *
 * usage: backlog-item-named.mjs check [--base <commit>] [--head <commit>]
 *                                     (--pull-request <n> | --body-file <file>) [--summary <file>]
 *
 * `--base` defaults to origin/main and `--head` to HEAD, so with `--body-file` it says
 * before a pull request is opened what the pipeline will say. `--summary` appends the
 * reason, where there is one, to that file. Exits 0 when the pull request may go on, 1
 * when it names no item and no reason, 2 on a command line it does not understand or
 * anything it could not read.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from './load-yaml.mjs';
import { readBody } from './closing-issues.mjs';
import { planStages } from './pipeline.mjs';
import { deliversIds, extractSection } from './plan-binding.js';
import { compareVersions, newestVersion, notesFile } from './release-candidate.mjs';
import { stripFences } from './review-records.js';

const LINE = 'backlog-item-named:';
const CATALOG = 'feature-catalog.yaml';
const PLANS = 'docs/superpowers/plans/';
const INSTALLED = '.tropis/installed.json';
const USAGE = 'usage: backlog-item-named.mjs check [--base <commit>] [--head <commit>]\n'
  + '                                    (--pull-request <n> | --body-file <file>) [--summary <file>]\n';

/** The options the command line asks for, or null when it is not understood. */
export function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (command !== 'check') return null;
  const given = {};
  const flags = {
    '--base': 'base', '--head': 'head', '--pull-request': 'pullRequest', '--body-file': 'bodyFile', '--summary': 'summary',
  };
  for (let i = 0; i < rest.length; i += 2) {
    const key = flags[rest[i]];
    const value = rest[i + 1];
    if (!key || value === undefined || value === '' || value.startsWith('-') || given[key] !== undefined) return null;
    given[key] = value;
  }
  if ((given.pullRequest === undefined) === (given.bodyFile === undefined)) return null;
  if (given.pullRequest !== undefined && !/^[1-9]\d*$/.test(given.pullRequest)) return null;
  return { base: 'origin/main', head: 'HEAD', ...given };
}

/** A description without its HTML comments and backtick-fenced blocks. */
const visible = (body) => stripFences((body ?? '').replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->/g, ''));

/** The ids on a description's `Implements:` lines, comma separated, each bare or in backticks; a full stop after one is left out. */
export function implementsIds(body) {
  return [...visible(body).matchAll(/^[ \t]*\**Implements:\**[ \t]*(.+)$/gim)]
    .flatMap((m) => m[1].split(','))
    .map((part) => part.replace(/`/g, '').trim().replace(/\.$/, ''))
    .filter((part) => part !== '');
}

/** The first `No backlog item: <why>` a description gives, or null; an unfilled `<why>` is none. */
export function reasonIn(body) {
  for (const [, said] of visible(body).matchAll(/^[ \t]*\**No backlog item:\**[ \t]*(.+)$/gim)) {
    const reason = said.trim();
    if (/[\p{L}\p{N}]/u.test(reason) && !/^<[^>]*>\W*$/.test(reason)) return reason;
  }
  return null;
}

/** git's output for `args`; throws, saying what was read and why it could not be. */
function git(root, args, what) {
  const run = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (run.status === 0) return run.stdout;
  const why = (run.stderr || run.error?.message || `git exited ${run.status}`).trim().split('\n')[0];
  throw new Error(`${what} could not be read: ${why}`);
}

/** A file's text at a commit, or null when the commit does not hold it. */
function fileAt(root, commit, path) {
  if (git(root, ['ls-tree', '--name-only', commit, '--', path], `${path} at ${commit}`).trim() === '') return null;
  return git(root, ['show', `${commit}:${path}`], `${path} at ${commit}`);
}

/** Whether the pipeline counts the files of `base...head` as prose. */
function isProse(root, { base, head }) {
  const plan = planStages(root, { base, head });
  if (plan.error) throw new Error(plan.error);
  return plan.reason === null
    && Object.entries(plan.stages).every(([stage, value]) => stage === 'framework' || value === 'skipped');
}

/**
 * The ids under Delivers of the plans changed since `from`. A plan already reviewed at
 * `from` is finished work, so a later edit to it says nothing about this change.
 */
function deliveredIds(root, from, head) {
  const changed = git(root, ['diff', '--name-only', '--no-renames', '--diff-filter=AM', '-z', from, head, '--', PLANS], 'the changed plans');
  return changed.split('\0').filter((path) => path.endsWith('.md')).flatMap((path) => {
    const before = fileAt(root, from, path);
    if (before !== null && extractSection(before, 'Review record') !== null) return [];
    return deliversIds(fileAt(root, head, path), path);
  });
}

const installedVersion = (text) => (text === null ? null : JSON.parse(text)?.version ?? null);

/** The reason a change carries in its own files, or null: a framework release, or the product's. */
function ownReason(root, from, head) {
  const taken = installedVersion(fileAt(root, head, INSTALLED));
  if (taken !== null && taken !== installedVersion(fileAt(root, from, INSTALLED))) {
    return `it takes the framework's release ${taken}`;
  }
  const notes = notesFile(root);
  if (notes === null) return null;
  const released = newestVersion(fileAt(root, head, notes) ?? '');
  const before = newestVersion(fileAt(root, from, notes) ?? '');
  if (released !== null && (before === null || compareVersions(released, before) > 0)) {
    return `it releases version ${released}`;
  }
  return null;
}

/** Why an id does not count in this catalog, or null when it does. */
function refusal(id, catalog) {
  const item = catalog.find((entry) => entry?.id === id);
  if (!item) return `${id} is not in ${CATALOG} at this pull request's head`;
  const criteria = Array.isArray(item.acceptanceCriteria) ? item.acceptanceCriteria : [];
  return criteria.length === 0 ? `${id} has no acceptance criteria` : null;
}

/** @returns {{ lines: string[], exit: number, reason?: string }} */
export function check(root, opts, { env = process.env } = {}) {
  try {
    if (isProse(root, opts)) return { lines: [`${LINE} this pull request is prose, which needs no backlog item`], exit: 0 };

    const from = git(root, ['merge-base', opts.base, opts.head], `where ${opts.head} left ${opts.base}`).trim();
    const parsed = YAML.parse(fileAt(root, opts.head, CATALOG) ?? '');
    const catalog = Array.isArray(parsed) ? parsed : [];
    const counted = (ids) => ids.filter((id) => refusal(id, catalog) === null);
    const named = (ids) => ({ lines: [`${LINE} this pull request is for ${[...new Set(ids)].join(', ')}`], exit: 0 });
    const excused = (reason) => ({ lines: [`${LINE} no backlog item: ${reason}`], exit: 0, reason });

    const delivered = deliveredIds(root, from, opts.head);
    if (counted(delivered).length > 0) return named(counted(delivered));
    const own = ownReason(root, from, opts.head);
    if (own !== null) return excused(own);

    const read = readBody(root, opts, env);
    if (read.error) throw new Error(`the pull request's description could not be read: ${read.error}`);
    const implemented = implementsIds(read.body);
    if (counted(implemented).length > 0) return named(counted(implemented));
    const reason = reasonIn(read.body);
    if (reason !== null) return excused(reason);

    const refused = [...new Set([...delivered, ...implemented])].map((id) => refusal(id, catalog));
    return {
      lines: [
        `::error::${LINE} this pull request changes more than prose and names no backlog item`
          + `${refused.length > 0 ? ` that counts: ${refused.join('; ')}` : ''}. `
          + 'Add a line "Implements: <id>" to its description, for an item the backlog holds with acceptance criteria '
          + '(this pull request may add the item), or a line "No backlog item: <why>", then re-run this run.',
      ],
      exit: 1,
    };
  } catch (e) {
    return { lines: [`${LINE} ${e.message.split('\n')[0]}`], exit: 2 };
  }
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
    if (result.reason !== undefined && opts.summary !== undefined) {
      appendFileSync(opts.summary, `**No backlog item:** ${result.reason}\n\n`);
    }
    process.stdout.write(result.lines.map((l) => `${l}\n`).join(''));
    process.exitCode = result.exit;
  }
}
