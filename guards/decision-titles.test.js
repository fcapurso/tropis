// Level: unit
/**
 * Holds the shape that lets a framework decision be found without reading the whole record:
 * every heading of framework/DECISIONS.md is `## FW-NNN: <title>`, the title is long enough
 * and does not open with a word that names a kind of change, and the first line under it is
 * a one-line `**Covers:**` list of three to eight topics that add words the title lacks. Also
 * holds the template entry file's load-table row, which gives the command that lists titles
 * and Covers lines.
 *
 * It checks shape only: whether a title is telling or a topic right is read at review.
 *
 * Skips when the tree under test is not the framework repository (adopting projects and
 * conformance fixtures have no such record).
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '..');

function isBlueprintTree(dir) {
  return (
    existsSync(join(dir, 'bootstrap.md')) &&
    existsSync(join(dir, 'framework/workflow.md')) &&
    existsSync(join(dir, 'commands')) &&
    existsSync(join(dir, 'README.md'))
  );
}

const GENERIC_OPENINGS = new Set([
  'update', 'updates', 'change', 'changes', 'fix', 'fixes', 'improve', 'improvement',
  'improvements', 'misc', 'miscellaneous', 'decision', 'decisions', 'note', 'notes', 'about',
  'regarding', 'various', 'new', 'more', 'rework', 'refactor', 'cleanup',
]);

const COVERS = '**Covers:** ';

/** Lower-cased words of letters and digits, one trailing `s` removed. */
function words(text) {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).map((w) => (w.length > 1 && w.endsWith('s') ? w.slice(0, -1) : w));
}

function topicProblems(id, title, line) {
  const found = [];
  const topics = line.slice(COVERS.length).split(',').map((t) => t.trim());
  if (topics.length < 3 || topics.length > 8) found.push(`${id}: Covers names ${topics.length} topics; 3 to 8`);
  const seen = new Set();
  for (const topic of topics) {
    const n = topic === '' ? 0 : topic.split(/\s+/).length;
    if (n < 1 || n > 4) found.push(`${id}: topic "${topic}" is not 1 to 4 words`);
    const key = topic.toLowerCase();
    if (topic !== '' && seen.has(key)) found.push(`${id}: topic "${topic}" is repeated`);
    seen.add(key);
  }
  if (line.includes('`')) found.push(`${id}: Covers line carries a backtick`);
  if (line.length > 160) found.push(`${id}: Covers line is ${line.length} characters; at most 160`);
  const titleWords = new Set(words(title));
  const adding = topics.filter((t) => words(t).some((w) => /[a-z]/.test(w) && w.replace(/[0-9]/g, '').length >= 3 && !titleWords.has(w)));
  if (adding.length < 2) found.push(`${id}: Covers repeats the title; at least two topics must add a word it lacks`);
  return found;
}

/** Every problem with the decision record's headings and Covers lines; [] when clean. */
function decisionProblems(text) {
  const lines = text.split('\n');
  const found = [];
  let fenced = false;
  let decisions = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced || !line.startsWith('## ')) continue;
    const m = /^## (FW-\d{3,}): (\S.*)$/.exec(line);
    if (!m) { found.push(`heading "${line}" is not "## FW-NNN: <title>"`); continue; }
    decisions++;
    const [, id, title] = m;
    const titleWords = title.trim().split(/\s+/);
    if (titleWords.length < 5 || title.trim().length < 30) {
      found.push(`${id}: title is too short to say what was decided (${titleWords.length} words, ${title.trim().length} characters; at least 5 and 30)`);
    }
    const first = titleWords[0].toLowerCase().replace(/[^a-z0-9]/g, '');
    if (GENERIC_OPENINGS.has(first)) {
      found.push(`${id}: title opens with "${first}", which names a kind of change, not what was decided`);
    }
    let j = i + 1;
    while (j < lines.length && lines[j].trim() === '') j++;
    const next = j < lines.length ? lines[j] : '';
    if (!next.startsWith(COVERS)) { found.push(`${id}: no Covers line directly under the heading`); continue; }
    found.push(...topicProblems(id, title, next));
  }
  if (decisions === 0) found.push('no decision found');
  return found;
}

const ROW_CELL = '`.claude/framework/DECISIONS.md`';

/** [] when the entry-file template's row for the framework record gives the listing command. */
function rowProblems(text) {
  const row = text.split('\n').find((l) => {
    const cells = l.split('|');
    return l.trim().startsWith('|') && cells.length > 2 && cells[1].trim() === ROW_CELL;
  });
  if (!row) return ['the load table has no row for .claude/framework/DECISIONS.md'];
  if (row.includes("'^## FW-'") && row.includes("'^\\*\\*Covers:'")) return [];
  return ['the load table\'s row for .claude/framework/DECISIONS.md does not give the command that lists titles and Covers lines'];
}

const TITLE = 'Every agent Tropis starts is paid for by a plan the developer already has';
const GOOD_COVERS = '**Covers:** model tiers, picks, subscriptions, per-use billing';
function record(...entries) {
  return `# Decisions\n\nIntro.\n\n${entries.join('\n\n')}\n`;
}
function entry(heading, covers = GOOD_COVERS) {
  return `${heading}\n\n${covers === null ? '' : `${covers}\n\n`}**Date:** 2026-11-02 · **Status:** Accepted.\n\nBody.`;
}

describe('decision titles and Covers lines', () => {
  if (!isBlueprintTree(root)) {
    it('skips outside the framework repository', () => {
      // The self-check sets this where it runs the guard on the framework repository.
      expect(process.env.TROPIS_EXPECT_FRAMEWORK ?? '').toBe('');
    });
    return;
  }

  describe('in the framework repository', () => {
    // covers unit: decisions-are-found-by-title#2
    it('every decision in framework/DECISIONS.md has a telling title and a Covers line', () => {
      const path = join(root, 'framework/DECISIONS.md');
      if (!existsSync(path)) throw new Error('framework/DECISIONS.md is missing');
      expect(decisionProblems(readFileSync(path, 'utf8'))).toEqual([]);
    });

    // covers unit: decisions-are-found-by-title#1
    it("templates/AGENTS.md's row for the framework record gives the listing command", () => {
      expect(rowProblems(readFileSync(join(root, 'templates/AGENTS.md'), 'utf8'))).toEqual([]);
    });
  });

  describe('decisionProblems', () => {
    // covers unit: decisions-are-found-by-title#3
    it('passes a clean record, ignoring a heading inside a fence', () => {
      const fenced = entry('## FW-002: A guard holds each decision title and its topics line', '**Covers:** decision record, finding a decision, guards') +
        '\n\n```markdown\n## not a decision\n```';
      expect(decisionProblems(record(entry(`## FW-001: ${TITLE}`), fenced))).toEqual([]);
    });

    // covers unit: decisions-are-found-by-title#3
    it('refuses a heading of another form', () => {
      expect(decisionProblems(record(entry(`## FW-001: ${TITLE}`), '## Appendix'))).toEqual([
        'heading "## Appendix" is not "## FW-NNN: <title>"',
      ]);
    });

    // covers unit: decisions-are-found-by-title#3
    it('refuses a record with no decision', () => {
      expect(decisionProblems('# Decisions\n\nNothing yet.\n')).toEqual(['no decision found']);
    });

    // covers unit: decisions-are-found-by-title#3
    it('refuses a short title', () => {
      expect(decisionProblems(record(entry('## FW-001: Rule files load by path')))).toEqual([
        'FW-001: title is too short to say what was decided (5 words, 23 characters; at least 5 and 30)',
      ]);
    });

    // covers unit: decisions-are-found-by-title#3
    it('refuses a title opening with a generic word', () => {
      expect(decisionProblems(record(entry('## FW-001: Update how every agent Tropis starts is paid for')))).toEqual([
        'FW-001: title opens with "update", which names a kind of change, not what was decided',
      ]);
    });

    // covers unit: decisions-are-found-by-title#3
    it('refuses an entry with no Covers line directly under the heading', () => {
      expect(decisionProblems(record(entry(`## FW-001: ${TITLE}`, null)))).toEqual([
        'FW-001: no Covers line directly under the heading',
      ]);
    });

    // covers unit: decisions-are-found-by-title#3
    it('refuses too few or too many topics', () => {
      expect(decisionProblems(record(entry(`## FW-001: ${TITLE}`, '**Covers:** model tiers, picks')))).toEqual([
        'FW-001: Covers names 2 topics; 3 to 8',
      ]);
      expect(decisionProblems(record(entry(`## FW-001: ${TITLE}`, '**Covers:** a1, b2, c3, d4, e5, f6, g7, model tiers, picks')))).toEqual([
        'FW-001: Covers names 9 topics; 3 to 8',
      ]);
    });

    // covers unit: decisions-are-found-by-title#3
    it('refuses an empty topic or one of more than four words', () => {
      expect(decisionProblems(record(entry(`## FW-001: ${TITLE}`, '**Covers:** model tiers, , picks')))).toEqual([
        'FW-001: topic "" is not 1 to 4 words',
      ]);
      expect(decisionProblems(record(entry(`## FW-001: ${TITLE}`, '**Covers:** model tiers, picks, one two three four five')))).toEqual([
        'FW-001: topic "one two three four five" is not 1 to 4 words',
      ]);
    });

    // covers unit: decisions-are-found-by-title#3
    it('refuses a repeated topic', () => {
      expect(decisionProblems(record(entry(`## FW-001: ${TITLE}`, '**Covers:** model tiers, picks, Model Tiers')))).toEqual([
        'FW-001: topic "Model Tiers" is repeated',
      ]);
    });

    // covers unit: decisions-are-found-by-title#3
    it('refuses a backtick', () => {
      expect(decisionProblems(record(entry(`## FW-001: ${TITLE}`, '**Covers:** model tiers, picks, `dispatch.mjs`')))).toEqual([
        'FW-001: Covers line carries a backtick',
      ]);
    });

    // covers unit: decisions-are-found-by-title#3
    it('refuses a line over 160 characters', () => {
      const long = `**Covers:** model tiers, picks, ${'x'.repeat(130)}`;
      expect(decisionProblems(record(entry(`## FW-001: ${TITLE}`, long)))).toEqual([
        `FW-001: Covers line is ${long.length} characters; at most 160`,
      ]);
    });

    // covers unit: decisions-are-found-by-title#3
    it('refuses topics that only repeat the title', () => {
      expect(decisionProblems(record(entry(`## FW-001: ${TITLE}`, '**Covers:** agents, plans, developer, model tiers')))).toEqual([
        'FW-001: Covers repeats the title; at least two topics must add a word it lacks',
      ]);
    });
  });

  describe('rowProblems', () => {
    // covers unit: decisions-are-found-by-title#1
    it('passes a row that gives the command', () => {
      const row = "| `.claude/framework/DECISIONS.md` | Run `grep -n -e '^## FW-' -e '^\\*\\*Covers:' .claude/framework/DECISIONS.md` first. |";
      expect(rowProblems(`| File | When |\n|---|---|\n${row}\n`)).toEqual([]);
    });

    // covers unit: decisions-are-found-by-title#1
    it('refuses a row without the command', () => {
      const row = '| `.claude/framework/DECISIONS.md` | The same, for the framework itself. Before changing how it works. |';
      expect(rowProblems(`| File | When |\n|---|---|\n${row}\n`)).toEqual([
        "the load table's row for .claude/framework/DECISIONS.md does not give the command that lists titles and Covers lines",
      ]);
    });

    // covers unit: decisions-are-found-by-title#1
    it('refuses a text with no row', () => {
      expect(rowProblems('| File | When |\n|---|---|\n| `README.md` | Always. |\n')).toEqual([
        'the load table has no row for .claude/framework/DECISIONS.md',
      ]);
    });
  });
});
