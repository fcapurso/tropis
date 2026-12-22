// Shared machinery: no part of this file is project-owned.
/**
 * The rules a dispatchable plan must satisfy, and the thin prompt that hands it over.
 *
 * One copy, read by three things: the dispatch command, the isolation helper, and the
 * guard that checks every claimed plan and every plan claiming to be dispatchable. Before
 * this module the guard carried its own copy of the rules, so the guard and the command
 * could disagree about the same plan without either being wrong on its own.
 *
 * Pure: strings in, values out. No file or process access, so a guard can import it.
 */

import { projectionOf, AREAS_FILE } from './projections.js';

/**
 * The body under `## <heading>` up to the next `## ` or the end. Missing → null.
 * @param {string} markdown
 * @param {string} heading
 * @returns {string|null}
 */
export function extractSection(markdown, heading) {
  const re = new RegExp(`^## ${heading}\\s*$`, 'm');
  const m = re.exec(markdown);
  if (!m) return null;
  const rest = markdown.slice(m.index + m[0].length);
  const next = /^## /m.exec(rest);
  return (next ? rest.slice(0, next.index) : rest).trim();
}

/**
 * The table rows of a plan's File Structure section whose first cell holds a backticked
 * span: `paths` is every such span (a row may list several files), `change` the second
 * cell trimmed, '' when the row has none. Prose and bullets there are not claims — a plan
 * may name a file it deliberately leaves alone.
 * @param {string} markdown
 * @returns {Array<{paths: string[], change: string}>}
 */
export function fileStructureRows(markdown) {
  const section = extractSection(markdown, 'File Structure');
  if (section == null) return [];
  return section.split('\n')
    .filter((line) => /^\|\s*`/.test(line))
    .map((line) => {
      const cells = line.split('|');
      return {
        paths: [...cells[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]),
        change: (cells[2] ?? '').trim(),
      };
    });
}

/**
 * Every path a plan's File Structure section claims it will touch: each backticked span
 * in the first cell of each table row under that heading, so a row may list several
 * files. Nothing after the first cell is read.
 * @param {string} markdown
 * @returns {string[]}
 */
export function fileStructurePaths(markdown) {
  return fileStructureRows(markdown).flatMap((row) => row.paths);
}

/** What counts as a test path unless the project adds its own globs (`testPatterns`). */
export const TEST_PATTERNS = [
  '**/__tests__/**', '**/test/**', '**/tests/**', '**/*.test.*', '**/*.spec.*',
  '**/*_test.*', '**/test_*.py',
];

/**
 * Whether `path` matches the glob. `*` stays within a path segment, `**` crosses
 * segments, a leading `**\/` matches any number of directories including none; every
 * other character is literal. Same semantics as `globToRegExp` in pipeline.mjs, which this
 * module does not import so that it stays small.
 * @param {string} pattern
 * @param {string} path
 * @returns {boolean}
 */
export function globMatches(pattern, path) {
  let source = '';
  let i = 0;
  while (i < pattern.length) {
    if (pattern.startsWith('**/', i)) {
      source += '(?:.*/)?';
      i += 3;
    } else if (pattern.startsWith('**', i)) {
      source += '.*';
      i += 2;
    } else if (pattern[i] === '*') {
      source += '[^/]*';
      i += 1;
    } else {
      source += '\\^$+?()[]{}|.'.includes(pattern[i]) ? `\\${pattern[i]}` : pattern[i];
      i += 1;
    }
  }
  return new RegExp(`^${source}$`).test(path);
}

/**
 * Whether a path looks like a test: it matches a default pattern or one of `extra`.
 * @param {string} path
 * @param {string[]} [extra] The project's own globs.
 * @returns {boolean}
 */
export function looksLikeTest(path, extra = []) {
  return [...TEST_PATTERNS, ...extra].some((pattern) => globMatches(pattern, path));
}

/**
 * The project's own test globs: the string entries of `testPatterns` in the parsed
 * `.tropis/project.json`. Anything else, including null, adds nothing.
 * @param {unknown} settings
 * @returns {string[]}
 */
export function testPatternsFrom(settings) {
  const list = settings && typeof settings === 'object' ? settings.testPatterns : null;
  return Array.isArray(list) ? list.filter((p) => typeof p === 'string') : [];
}

/**
 * The mark a File Structure Change cell starts with, in bold: adapts, changes or deletes.
 * Bold because older plans start a cell with the plain word "changes" in prose.
 * @param {string} change
 * @returns {'adapts'|'changes'|'deletes'|null}
 */
export function testMark(change) {
  const m = /^\*\*(adapts|changes|deletes)\*\*/i.exec(change.trim());
  return m ? m[1].toLowerCase() : null;
}

/**
 * Each path in a marked File Structure row that looks like a test, with its mark.
 * @param {string} markdown
 * @param {string[]} [extra] The project's own test globs.
 * @returns {Array<{path: string, mark: 'adapts'|'changes'|'deletes'}>}
 */
export function markedTests(markdown, extra = []) {
  return fileStructureRows(markdown).flatMap(({ paths, change }) => {
    const mark = testMark(change);
    return mark ? paths.filter((p) => looksLikeTest(p, extra)).map((path) => ({ path, mark })) : [];
  });
}

/**
 * Every refusal a plan's test marks earn, in row order. An unmarked row naming a test that
 * exists on the main branch is refused; a changes or deletes row must say what stops
 * holding and what allows it, by criterion, decision number or decision id.
 * @param {string} markdown
 * @param {{onMain: Set<string>|null, extra?: string[]}} where `onMain` is the paths on the
 *   main branch, or null where that cannot be read, which skips the unmarked check only.
 * @returns {string[]}
 */
export function testMarkErrors(markdown, { onMain, extra = [] }) {
  const errors = [];
  for (const { paths, change } of fileStructureRows(markdown)) {
    const mark = testMark(change);
    if (!mark) {
      if (!(onMain instanceof Set)) continue;
      for (const path of paths) {
        if (looksLikeTest(path, extra) && onMain.has(path)) {
          errors.push(`File Structure: \`${path}\` is a test on the main branch; start its Change cell with **adapts**, **changes** or **deletes**`);
        }
      }
      continue;
    }
    if (mark === 'adapts' || !paths.some((p) => looksLikeTest(p, extra))) continue;
    const first = paths.find((p) => looksLikeTest(p, extra));
    const old = /stops holding:\s*(.*?)\s*(?:;|allowed by:|$)/i.exec(change);
    if (!old || !old[1]) {
      errors.push(`File Structure: \`${first}\` is marked ${mark} but does not say what stops holding (write "stops holding: <the old expectation>")`);
    }
    if (!/allowed by:\s*(?:(?:[Cc]riterion|[Dd]ecision) \d+|[A-Z][A-Z0-9]*-\d+)/.test(change)) {
      errors.push(`File Structure: \`${first}\` is marked ${mark} but names no criterion or decision that allows it (write "allowed by: criterion <n>", "decision <n>" or a decision id)`);
    }
  }
  return errors;
}

/**
 * Source files the File Structure table lists without what the rule generator writes from
 * them, each paired with the missing file — "missing rule file" is not actionable,
 * ".tropis/rules/tests.md is projected to .claude/rules/tests.md, which is not listed" is.
 * Listing the areas file asks for the generated file of every shipped rule, so `shipped`
 * names them; without it that case asks for nothing.
 * @param {string} markdown
 * @param {string[]} [shipped] Names of the shipped rules.
 * @returns {Array<{source: string, projection: string}>}
 */
export function missingProjections(markdown, shipped = []) {
  const listed = fileStructurePaths(markdown);
  const have = new Set(listed);
  const missing = [];
  for (const source of listed) {
    const written = source === AREAS_FILE
      ? shipped.map((n) => `.claude/rules/${n}.md`)
      : projectionOf(source);
    for (const projection of written) {
      if (!have.has(projection)) missing.push({ source, projection });
    }
  }
  return missing;
}

/**
 * The rows of a Repositories table: checkout, role, isolation command ('' for none).
 * @param {string|null} section
 * @returns {Array<{checkout: string, role: string, isolation: string}>}
 */
export function parseRepositories(section) {
  if (!section) return [];
  const rows = [];
  for (const line of section.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cells = trimmed.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length < 3) continue;
    const [checkout, role, isolationRaw] = cells;
    if (/^checkout$/i.test(checkout)) continue;
    if (cells.every((c) => /^:?-+:?$/.test(c.replace(/\s/g, '')))) continue;
    let isolation = isolationRaw ?? '';
    isolation = ['', '—', '-'].includes(isolation) ? '' : isolation.replace(/^`+|`+$/g, '');
    rows.push({ checkout, role, isolation });
  }
  return rows;
}

/**
 * A sibling worktree — `git worktree add ../…` — and never one nested inside the
 * repository, where a second install puts a second copy of every tool in the path.
 * @param {string} isolation
 * @returns {boolean}
 */
export function isSiblingWorktree(isolation) {
  if (!isolation) return false;
  if (isolation.includes('.claude/worktrees')) return false;
  return isolation.includes('git worktree add ../');
}

/**
 * The commit a `git worktree add` isolation command branches from: its start point, or
 * HEAD when it gives none. Flags that take a value (`-b`, `-B`, `--reason`) are skipped
 * with that value; the first remaining word is the path, the second the start point.
 * @param {string} isolation
 * @returns {string}
 */
export function isolationBase(isolation) {
  const words = isolation.trim().split(/\s+/).slice(3);
  const rest = [];
  for (let i = 0; i < words.length; i++) {
    if (['-b', '-B', '--reason'].includes(words[i])) i++;
    else if (!words[i].startsWith('-')) rest.push(words[i]);
  }
  return rest[1] ?? 'HEAD';
}

/**
 * The directory a Repositories row names: the first backticked span of its checkout
 * cell — "app (`my-app`)" → "my-app" — or the cell itself when it has none.
 * @param {string} cell
 * @returns {string}
 */
export function checkoutName(cell) {
  const m = cell.match(/`([^`]+)`/);
  return (m ? m[1] : cell).trim();
}

/**
 * Whether a plan can be dispatched, and every reason it cannot.
 * @param {string} markdown
 * @returns {{ok: boolean, errors: string[], repos: Array<{checkout: string, role: string, isolation: string}>}}
 */
export function validateDispatchable(markdown) {
  const errors = [];
  const reposSection = extractSection(markdown, 'Repositories');
  for (const heading of ['Repositories', 'Global Constraints', 'Traps', 'Delivers']) {
    if (extractSection(markdown, heading) == null) errors.push(`Missing heading: ${heading}`);
  }

  const repos = parseRepositories(reposSection);
  if (reposSection != null && !repos.some((r) => /execute here/i.test(r.role))) {
    errors.push('Repositories must include an execute here row');
  }

  for (const row of repos) {
    if (/do not edit/i.test(row.role)) continue;
    if (!isSiblingWorktree(row.isolation)) {
      errors.push(
        `Isolation for "${row.checkout}" must be a sibling worktree (git worktree add ../…), not nested`,
      );
    }
  }

  // The isolation cell is a command field, not a prose field: a cell carrying a note
  // after the command will not match, and a plan that merely quotes a worktree command
  // it is not declaring fails the same way. Both are deliberate — the alternative is a
  // scan that reads a declaration into any example.
  const cells = new Set(repos.map((r) => r.isolation).filter(Boolean));
  const cmds = markdown.match(/`git worktree add [^`]+`|git worktree add \S+(?:\s+-b\s+\S+)?/g) || [];
  for (const raw of cmds) {
    const cmd = raw.replace(/^`+|`+$/g, '');
    if (!cells.has(cmd)) errors.push(`Worktree command not in Repositories isolation: ${cmd}`);
  }

  // A field that is there and reads nothing is a mistake the reader would otherwise pass
  // on silently: the executor starts without what the field was meant to tell it.
  const fields = headerFields(markdown);
  for (const { key, name } of HEADER_FIELDS) {
    const { value, line } = fields[key];
    if (line !== null && value === '') {
      errors.push(`Header field "${name}" on line ${line} reads empty: write it as **${name}:** followed by its value`);
    }
  }

  return { ok: errors.length === 0, errors, repos };
}

/**
 * Every problem handing the plan over would refuse it for, whoever builds it: its headings
 * and checkouts, its test marks, then each rule source listed without its generated file.
 * @param {string} markdown
 * @param {{onMain: Set<string>|null, extra?: string[], shipped?: string[]}} where `onMain`
 *   and `extra` as `testMarkErrors` takes them, `shipped` as `missingProjections` does.
 * @returns {string[]}
 */
export function planProblems(markdown, { onMain, extra = [], shipped = [] }) {
  return [
    ...validateDispatchable(markdown).errors,
    ...testMarkErrors(markdown, { onMain, extra }),
    ...missingProjections(markdown, shipped).map(({ source, projection }) => (
      `${source} is projected to ${projection}, which is not in the File Structure table`)),
  ];
}

const HEADER_FIELDS = [
  { key: 'merge', name: 'Merge authority', cut: true },
  { key: 'requires', name: 'Requires', cut: false },
  { key: 'mergesAfter', name: 'Merges after', cut: false },
];

/**
 * The plan's header fields, each read from the line it starts on to the end of its
 * paragraph (a blank line, or a line starting with bold, ends it). A field is written
 * `**Name:** value` or with the bold spanning the colon, `**Name: value.**`. Merge
 * authority keeps the text before the first full stop; Requires and Merges after keep
 * all of it.
 * `line` is the 1-based line the field starts on, null when the plan has no such field.
 * @param {string} markdown
 * @returns {Record<'merge'|'requires'|'mergesAfter', {value: string, line: number|null}>}
 */
export function headerFields(markdown) {
  const text = markdown.split('\n');
  const result = {};
  for (const { key, name, cut } of HEADER_FIELDS) {
    result[key] = { value: '', line: null };
    const start = text.findIndex((l) => new RegExp(`^ *\\*\\*${name}(:\\*\\*|\\*\\*:|:)`).test(l));
    if (start === -1) continue;
    const para = [text[start]];
    for (let i = start + 1; i < text.length; i++) {
      if (text[i].trim() === '' || /^ *\*\*/.test(text[i])) break;
      para.push(text[i]);
    }
    const joined = para.map((l) => l.trim()).join(' ').trim();
    let rest = joined.slice(joined.indexOf(name) + name.length);
    if (rest.startsWith(':**')) rest = rest.slice(3);
    else if (rest.startsWith('**:')) rest = rest.slice(3);
    else {
      rest = rest.slice(1);
      const close = rest.indexOf('**');
      if (close !== -1) rest = rest.slice(0, close);
    }
    rest = rest.trim();
    if (cut) {
      const stop = rest.indexOf('. ');
      if (stop !== -1) rest = rest.slice(0, stop);
      rest = rest.replace(/\.$/, '');
    }
    result[key] = { value: rest.trim(), line: start + 1 };
  }
  return result;
}

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The token with one pair of enclosing backticks removed: `` `an-id` `` reads `an-id`. */
function unquoted(token) {
  const m = /^`([^`]*)`$/.exec(token);
  return m ? m[1] : token;
}

/**
 * The entry ids in the plan's `Merges after` field, in order, without duplicates. An id
 * may be written in backticks.
 * @param {string} markdown
 * @returns {string[]}
 */
export function mergesAfterIds(markdown) {
  const { value } = headerFields(markdown).mergesAfter;
  return [...new Set(value.split(/[\s,]+/).map(unquoted).filter((t) => ID.test(t)))];
}

/**
 * The catalog ids under `## Delivers`: one per line or comma separated, an optional
 * leading `-` or `*`, each bare or in backticks, comments ignored, `None.` for no ids.
 * Any other token throws, naming `plan` and the token: a token left out would make the
 * overlap check take the plan's own entry for another plan's.
 * @param {string} markdown
 * @param {string} [plan] the plan's path, for the message
 * @returns {string[]}
 */
export function deliversIds(markdown, plan = 'the plan') {
  const section = extractSection(markdown.replace(/<!--[\s\S]*?-->/g, ''), 'Delivers');
  if (section == null || section === 'None.') return [];
  const ids = [];
  for (const line of section.split('\n')) {
    for (const part of line.split(',')) {
      const raw = part.trim().replace(/^[-*]\s*/, '');
      if (raw === '') continue;
      const token = unquoted(raw);
      if (!ID.test(token)) {
        throw new Error(`${plan}: "${raw}" under Delivers is not a backlog id; write one id per line or comma separated, or None.`);
      }
      ids.push(token);
    }
  }
  return ids;
}

/** Index one past the last line of the header paragraph starting at `start`. */
function paragraphEnd(lines, start) {
  let i = start + 1;
  while (i < lines.length && lines[i].trim() !== '' && !/^ *\*\*/.test(lines[i])) i++;
  return i;
}

/**
 * The plan with its header saying it merges after the ids it already names plus `ids`:
 * existing ids first, then new ones in the order given; never removes one. An existing
 * field is replaced whole by one line; otherwise the line is a paragraph of its own after
 * the last of Requires, Merge authority and Model tier, or before the first `## ` heading.
 * Byte for byte the input when nothing is new.
 * @param {string} markdown
 * @param {string[]} ids
 * @returns {string}
 */
export function withMergesAfter(markdown, ids) {
  const have = mergesAfterIds(markdown);
  const all = [...new Set([...have, ...ids])];
  if (all.length === have.length) return markdown;
  const line = `**Merges after:** ${all.join(', ')}`;
  const lines = markdown.split('\n');
  const startOf = (name) => lines.findIndex((l) => new RegExp(`^ *\\*\\*${name}(:\\*\\*|\\*\\*:|:)`).test(l));
  const existing = startOf('Merges after');
  if (existing !== -1) {
    lines.splice(existing, paragraphEnd(lines, existing) - existing, line);
    return lines.join('\n');
  }
  const anchors = ['Requires', 'Merge authority', 'Model tier'].map(startOf).filter((i) => i !== -1);
  let at;
  if (anchors.length) {
    at = paragraphEnd(lines, Math.max(...anchors));
  } else {
    at = lines.findIndex((l) => l.startsWith('## '));
    if (at === -1) at = lines.length;
  }
  lines.splice(at, 0, ...(at > 0 && lines[at - 1].trim() !== '' ? [''] : []), line,
    ...(at >= lines.length || lines[at]?.trim() !== '' ? [''] : []));
  return lines.join('\n');
}

/**
 * Merge authority and requirements as the plan states them. A plan written while plans
 * named a model tier may still carry one; nothing reads it.
 * @param {string} markdown
 * @returns {{merge: string, requires: string}}
 */
export function parseExecutionProtocol(markdown) {
  const f = headerFields(markdown);
  return { merge: f.merge.value, requires: f.requires.value };
}

/** A name with any parenthesised note and the spaces around it removed, lower-cased. */
function bareName(text) {
  return text.replace(/\([^)]*\)/g, '').trim().toLowerCase();
}

/**
 * The subscriptions the developer holds, from the local record: one `<tool>: <value>`
 * line per tool, `none` for a tool with no subscription. Blank lines, `#` lines and
 * lines of any other shape are ignored.
 * @param {string} text
 * @returns {Map<string, Set<string>>} lower-cased tool → lower-cased subscriptions
 */
export function parseSubscriptions(text) {
  const held = new Map();
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const m = line.match(/^([^:]+):\s*(.+)$/);
    if (!m) continue;
    const value = bareName(m[2]);
    held.set(m[1].trim().toLowerCase(), value === 'none' || value === '' ? new Set() : new Set([value]));
  }
  return held;
}

/** A checkout's own worktree setup, read by the dispatch command. */
export const WORKTREE_SETUP = '.tropis/worktree-setup.txt';
// A checkout on a release before this one keeps its setup here.
export const OLD_WORKTREE_SETUP = '.claude/worktree-setup.txt';

/**
 * The steps in a worktree setup file: one command per line, in order. Blank lines and
 * lines starting with `#` are not steps. No steps → null, and the prompt falls back to
 * the framework's install.
 * @param {string} text
 * @returns {string[]|null}
 */
export function parseWorktreeSetup(text) {
  const steps = text.split('\n').map((line) => line.trim()).filter((line) => line !== '' && !line.startsWith('#'));
  return steps.length > 0 ? steps : null;
}

/**
 * The thin kick-off prompt. It points at the plan rather than restating it: the plan is
 * self-contained, and a second copy of its constraints in the prompt is a copy that can
 * disagree with it.
 * @param {{
 *   planPath: string,
 *   protocol: {merge: string, requires: string},
 *   repos: Array<{checkout: string, role: string, isolation: string}>,
 *   model: string,
 *   setups?: Array<{checkout: string, steps: string[]|null}>,
 *   here?: string,
 * }} opts `model` is the text of the Model line, after its label
 * @returns {string}
 */
export function renderThinPrompt(opts) {
  const { planPath, protocol, repos, model, setups = [], here = '' } = opts;
  const lines = [
    `**Requires:** ${protocol.requires} · **Merge:** ${protocol.merge}`,
    `**Model:** ${model}`,
  ];
  lines.push('');
  const executeCheckouts = repos.filter((r) => /execute here/i.test(r.role)).map((r) => r.checkout);
  lines.push(`Execute ${planPath} in ${executeCheckouts.join(' and ')}.`);
  lines.push(
    'Read the whole plan before starting. Its Global Constraints and Traps bind you, '
    + 'and it says what to report and who merges.',
  );
  lines.push('');
  // A session may start with only this checkout, as a cloud session does; the helper
  // looks for the others beside it and refuses when one is missing.
  const commands = repos.filter((r) => r.isolation);
  const others = commands.map((r) => checkoutName(r.checkout)).filter((name) => name !== here);
  if (commands.length > 1 && others.length > 0) {
    lines.push(
      'Before isolating: this session may have started with only this checkout, as a cloud session does. '
      + 'For each checkout below that is not already beside this one, attach it with your tool for adding '
      + 'a repository to the session, where you have one, and clone it beside this one under exactly this directory name:',
    );
    for (const name of others) lines.push(`  - ${name}`);
    lines.push('');
  }
  lines.push(
    "Isolate (from the Repositories table), then work in the execute-here worktree — not the specifying session's directory:",
  );
  lines.push(`  bash .tropis/scripts/isolate-for-plan.sh ${planPath}`);
  lines.push('');
  // A checkout may need more than the framework's install before its suite can run — a
  // submodule, its own dependencies — and lists it in its own worktree setup file.
  if (setups.every((s) => s.steps === null)) {
    lines.push('In each worktree it creates that has a .tropis/ folder, before running anything else:');
    lines.push('  npm --prefix .tropis ci');
  } else {
    lines.push('Before running anything else, set up each worktree it creates:');
    for (const { checkout, steps } of setups) {
      if (steps === null) {
        lines.push(`  In ${checkout}, if it has a .tropis/ folder:`);
        lines.push('    npm --prefix .tropis ci');
      } else {
        lines.push(`  In ${checkout}:`);
        for (const step of steps) lines.push(`    ${step}`);
      }
    }
  }
  // Listed to show what isolation will do, NOT as commands to run. Unlabelled under the
  // isolate line they read as a command list — and running them by hand from one
  // checkout is the defect the helper exists to prevent: every worktree lands in
  // whichever repository you are standing in.
  if (commands.length) {
    lines.push('');
    lines.push(
      'That helper runs the following, each in the checkout its row names. Do not run '
      + 'them yourself — from one checkout they all land in that one:',
    );
    for (const row of commands) lines.push(`  - ${row.checkout}: ${row.isolation}`);
  }
  // A plan that edits two checkouts must be verified in both, and plans have named the
  // second in their tasks and listed checks for only the first.
  if (executeCheckouts.length > 1) {
    lines.push('');
    lines.push(
      `Verify in EACH execute-here checkout (${executeCheckouts.join(', ')}), not just the first — `
      + 'a suite you did not run is not a suite that passed.',
    );
  }
  return lines.join('\n');
}
