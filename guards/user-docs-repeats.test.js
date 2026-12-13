// Level: unit
/**
 * Tropis's own user documentation, docs/user/, says each thing once: no page there
 * repeats a paragraph of README.md or of the operator guide, templates/README.md, and no
 * page keeps the skeleton's placeholder comment. Pages link to those files instead.
 *
 * Runs on the framework repository only: a composed project has its own README and its
 * own docs/user/, and the operator guide is installed there under another path.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '..');

function isBlueprintTree(dir) {
  return ['bootstrap.md', 'framework/workflow.md', 'commands', 'README.md'].every((p) => existsSync(join(dir, p)));
}
const framework = isBlueprintTree(root);

/** The pages the approved topic map gives docs/user, besides the release notes. */
const PAGES = [
  'index.md', 'getting-started.md', 'install.md', 'reference.md', 'troubleshooting.md',
  'data-and-security.md', 'guides/index.md', 'guides/developer.md', 'guides/maintainer.md',
  'guides/contributor.md',
];

/** Shorter blocks are headings, captions and short lines that may fairly recur. */
const MIN_WORDS = 12;

/**
 * The paragraphs of a Markdown text, normalised for comparison: blocks between blank
 * lines, each list item on its own; headings, tables, code, comments and blocks under
 * MIN_WORDS words left out; emphasis, backticks and link targets removed and
 * whitespace collapsed.
 * @param {string} text
 * @returns {string[]}
 */
export function paragraphsOf(text) {
  const out = [];
  const lines = text.replace(/<!--[\s\S]*?-->/g, '').split('\n');
  let block = [];
  let fenced = false;
  const flush = () => {
    if (block.length > 0) out.push(block.join(' '));
    block = [];
  };
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) {
      flush();
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    if (/^\s*$/.test(line) || /^#/.test(line) || /^\s*\|/.test(line) || /^ {4}/.test(line)) {
      flush();
      continue;
    }
    if (/^\s*([-*+]|\d+\.)\s/.test(line)) flush();
    block.push(line);
  }
  flush();
  return out
    .map((p) => p
      .replace(/^\s*([-*+]|\d+\.)\s+/, '')
      .replace(/\]\([^)]*\)/g, ']')
      .replace(/[*_`[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim())
    .filter((p) => p.split(' ').length >= MIN_WORDS);
}

function pagesUnder(dir, rel = '') {
  const found = [];
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const path = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) found.push(...pagesUnder(dir, path));
    else if (e.name.endsWith('.md')) found.push(path);
  }
  return found.sort();
}

describe('paragraphsOf', () => {
  it('splits blocks and list items, skips short ones, headings, tables and code', () => {
    const long = 'one two three four five six seven eight nine ten eleven twelve';
    const text = [
      '# A heading that is long enough to count as twelve words in all of it',
      '',
      `A **first** paragraph: ${long}`,
      'that wraps onto a second line.',
      '',
      `- an item: ${long}`,
      `- [another](https://example.com) item: \`${long}\``,
      '- short item',
      '',
      `| ${long} |`,
      '',
      '```',
      long,
      '```',
      '',
      `    ${long}`,
      '',
      `<!-- Carries: ${long} -->`,
    ].join('\n');
    expect(paragraphsOf(text)).toEqual([
      `A first paragraph: ${long} that wraps onto a second line.`,
      `an item: ${long}`,
      `another item: ${long}`,
    ]);
  });
});

describe('docs/user says each thing once', () => {
  if (!framework) {
    it('skips outside the framework repository', () => {
      // The self-check sets this where it runs this guard on the framework repository.
      expect(process.env.TROPIS_EXPECT_FRAMEWORK ?? '').toBe('');
    });
    return;
  }

  const source = join(root, 'docs/user');
  const pages = existsSync(source) ? pagesUnder(source) : [];

  it('holds every page the topic map names', () => {
    expect(PAGES.filter((page) => !pages.includes(page))).toEqual([]);
  });

  const elsewhere = new Map();
  for (const file of ['README.md', 'templates/README.md']) {
    for (const p of paragraphsOf(readFileSync(join(root, file), 'utf8'))) {
      if (!elsewhere.has(p)) elsewhere.set(p, file);
    }
  }

  it('no page repeats a paragraph of README.md or the operator guide', () => {
    const repeats = [];
    for (const page of pages) {
      for (const p of paragraphsOf(readFileSync(join(source, page), 'utf8'))) {
        if (elsewhere.has(p)) repeats.push({ page: `docs/user/${page}`, also: elsewhere.get(p), paragraph: p });
      }
    }
    expect(repeats).toEqual([]);
  });

  // The release notes page is made from RELEASES.md at each build; its comment tells a
  // writer to write there instead, and is never shown.
  it('no page keeps the skeleton placeholder', () => {
    const left = pages.filter((page) => page !== 'release-notes.md').filter((page) => readFileSync(join(source, page), 'utf8').includes('<!-- Carries:'));
    expect(left).toEqual([]);
  });
});
