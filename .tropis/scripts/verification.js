// Shared machinery: no part of this file is project-owned.
/**
 * Checks done by hand are recorded one entry to a file under docs/verification/, so plans
 * built at the same time never write the same lines (framework/DECISIONS.md, FW-122).
 * This names an entry's file, splits an old newest-first log into its entries for the
 * update's one-time move, and gives the board the text of every entry, an unmoved log's
 * included.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const VERIFICATION_DIR = 'docs/verification';
export const LEGACY_LOG = 'docs/verification-log.md';

const DATE = /^(\d{4}-\d{2}-\d{2})\s*(?:—\s*)?(.*)$/;

/**
 * The file name for an entry: `<date>-<slug>.md`, from its `### ` heading. The slug is
 * the subject (the heading after `— `, without a trailing ` (<kinds>)`), lower case,
 * each run of characters other than `a-z0-9` one `-`, trimmed of `-`, cut to 60
 * characters and trimmed again; `entry` when empty. A heading with no leading date
 * uses `undated`. A name in `taken` gets `-2`, `-3`, …; `taken` is not changed.
 * @param {string} heading
 * @param {Set<string>} taken
 */
export function entryFileName(heading, taken) {
  const line = String(heading).replace(/^#+\s*/, '').trim();
  const dated = DATE.exec(line);
  const date = dated ? dated[1] : 'undated';
  const subject = (dated ? dated[2] : line).replace(/\s*\([^()]*\)\s*$/, '');
  const trim = (s) => s.replace(/^-+|-+$/g, '');
  const slug = trim(trim(subject.toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 60)) || 'entry';
  const base = `${date}-${slug}`;
  let name = `${base}.md`;
  for (let n = 2; taken.has(name); n += 1) name = `${base}-${n}.md`;
  return name;
}

/**
 * The entries of a log: each `### ` heading outside fenced blocks, after the
 * `## Entries` heading when there is one, with everything up to the next, in the log's
 * order. Each `text` ends in exactly one newline.
 * @param {string} logText
 * @returns {{ heading: string, text: string }[]}
 */
export function splitLog(logText) {
  const lines = String(logText ?? '').split(/\r?\n/);
  let start = 0;
  let fenced = false;
  lines.forEach((line, i) => {
    if (line.startsWith('```')) fenced = !fenced;
    else if (!fenced && line.trim() === '## Entries') start = i + 1;
  });
  const entries = [];
  fenced = false;
  let current = null;
  for (const line of lines.slice(start)) {
    if (line.startsWith('```')) fenced = !fenced;
    if (!fenced && line.startsWith('### ')) {
      current = { heading: line, lines: [] };
      entries.push(current);
    }
    if (current) current.lines.push(line);
  }
  return entries.map((e) => ({ heading: e.heading, text: `${e.lines.join('\n').trimEnd()}\n` }));
}

/**
 * Every verification entry under `root`, as one text: the old log when present, then each
 * `*.md` in docs/verification/ but README.md, by name descending, joined by a blank line.
 * `''` when there are none.
 * @param {string} root
 */
export function verificationText(root) {
  const parts = [];
  const log = join(root, LEGACY_LOG);
  if (existsSync(log)) parts.push(readFileSync(log, 'utf8'));
  const dir = join(root, VERIFICATION_DIR);
  if (existsSync(dir)) {
    const names = readdirSync(dir)
      .filter((n) => n.endsWith('.md') && n !== 'README.md')
      .sort()
      .reverse();
    for (const name of names) parts.push(readFileSync(join(dir, name), 'utf8'));
  }
  return parts.map((p) => (p.endsWith('\n') ? p : `${p}\n`)).join('\n');
}
