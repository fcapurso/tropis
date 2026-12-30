// Level: unit
/**
 * How the product's user documentation is found by search: what each page's head tells a
 * search engine, the sitemap setting, and what a check finds missing in the pages. The
 * build cases run `user-docs.mjs` in a real folder against a stand-in generator that keeps
 * what it was given. VitePress is not installed here: the plan that added this records a
 * real site in three languages and two versions, whose pages and sitemap were read.
 */
import { spawnSync } from 'node:child_process';
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  frontMatterOf, pageAddress, pageFindings, pageHook, searchLinks, searchWarnings, sitemapOf,
} from '../scripts/user-docs-search.mjs';

const blueprint = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ADDRESS = 'https://docs.example.org/log/';
const site = (more = {}) => ({ siteRoot: '/log/', address: ADDRESS, language: 'en-US', others: [], ...more });
const all = () => true;
const hrefs = (tags, rel) => tags.filter(([, a]) => a.rel === rel).map(([, a]) => (a.hreflang ? `${a.hreflang} ${a.href}` : a.href));

/** A folder holding `files`, each a path to its text. */
const folder = (files) => {
  const dir = mkdtempSync(join(tmpdir(), 'user-docs-search-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
};

describe('a page\'s links for search engines', () => {
  // covers unit: user-docs-are-found-by-search#3
  it('name the page at the same path in the newest version as canonical', () => {
    expect(['index.md', 'install.md', 'guides/index.md', 'guides/export.md', 'guides/my-index.md'].map(pageAddress))
      .toEqual(['', 'install.html', 'guides/', 'guides/export.html', 'guides/my-index.html']);
    expect(searchLinks('guides/export.md', site(), all)).toEqual([['link', { rel: 'canonical', href: `${ADDRESS}latest/guides/export.html` }]]);
    expect(searchLinks('index.md', site({ address: null }), all)).toEqual([['link', { rel: 'canonical', href: '/log/latest/' }]]);
    expect(hrefs(searchLinks('été.md', site(), all), 'canonical')).toEqual([`${ADDRESS}latest/%C3%A9t%C3%A9.html`]);
  });

  // covers unit: user-docs-are-found-by-search#4
  it('name the page in every language, its own included, and the default as the one for the rest', () => {
    const languages = site({ others: ['fr', 'nl-NL'] });
    const every = [
      `en-US ${ADDRESS}latest/install.html`, `fr ${ADDRESS}latest/fr/install.html`,
      `nl-NL ${ADDRESS}latest/nl-NL/install.html`, `x-default ${ADDRESS}latest/install.html`,
    ];
    expect(hrefs(searchLinks('install.md', languages, all), 'alternate')).toEqual(every);
    const dutch = searchLinks('nl-NL/install.md', languages, all);
    expect(hrefs(dutch, 'alternate')).toEqual(every);
    expect(hrefs(dutch, 'canonical')).toEqual([`${ADDRESS}latest/nl-NL/install.html`]);
    expect(hrefs(searchLinks('fr/index.md', languages, all), 'alternate')[1]).toBe(`fr ${ADDRESS}latest/fr/`);
  });

  // covers unit: user-docs-are-found-by-search#4
  it('name only pages that exist, and none in one language or without the site\'s address', () => {
    const languages = site({ others: ['fr', 'nl'] });
    const has = (...pages) => (page) => pages.includes(page);
    expect(hrefs(searchLinks('notes.md', languages, has('notes.md', 'nl/notes.md')), 'alternate')).toHaveLength(3);
    expect(hrefs(searchLinks('notes.md', languages, has('notes.md')), 'alternate')).toEqual([]);
    expect(hrefs(searchLinks('fr/notes.md', languages, has('fr/notes.md', 'nl/notes.md')), 'alternate').map((h) => h.split(' ')[0])).toEqual(['fr', 'nl']);
    expect(hrefs(searchLinks('install.md', site(), all), 'alternate')).toEqual([]);
    expect(hrefs(searchLinks('install.md', site({ others: ['fr'], address: null }), all), 'alternate')).toEqual([]);
  });
});

describe('the page hook', () => {
  const run = (frontmatter, relativePath = 'install.md') => {
    const page = { relativePath, frontmatter };
    expect(pageHook(site())(page, { siteConfig: { pages: ['install.md'] } })).toBeUndefined();
    return page.frontmatter.head;
  };
  const canonical = ['link', { rel: 'canonical', href: `${ADDRESS}latest/install.html` }];

  // covers unit: user-docs-are-found-by-search#2
  it('previews a page with its own description, and leaves the project\'s where it has none', () => {
    expect(run({})).toEqual([canonical]);
    expect(run({ description: ' ' })).toEqual([canonical]);
    expect(run({ description: 'Log a tide.\n' })).toEqual([
      canonical,
      ['meta', { property: 'og:description', content: 'Log a tide.' }],
      ['meta', { name: 'twitter:description', content: 'Log a tide.' }],
    ]);
  });

  it('keeps the tags a page gives itself, and adds none of them twice', () => {
    const own = [
      ['link', { rel: 'canonical', href: 'https://elsewhere.example.org/' }],
      ['meta', { property: 'og:description', content: 'Mine.' }],
      ['link', { rel: 'icon', href: '/a.png' }],
    ];
    expect(run({ description: 'Log a tide.', head: own })).toEqual([...own, ['meta', { name: 'twitter:description', content: 'Log a tide.' }]]);
  });
});

// covers unit: user-docs-are-found-by-search#3
it('the sitemap is the newest version\'s, and needs the site\'s address', () => {
  expect(sitemapOf(ADDRESS, 'latest')).toEqual({ sitemap: { hostname: `${ADDRESS}latest/` } });
  expect([sitemapOf(ADDRESS, '1.4'), sitemapOf(null, 'latest')]).toEqual([{}, {}]);
});

describe('what a check finds in a page', () => {
  const clean = { title: true, description: true, pictures: [], links: [] };
  const page = (body, matter = 'description: Log a tide.') => pageFindings(`---\n${matter}\n---\n# Log a tide\n\n${body}\n`);

  // covers unit: user-docs-are-found-by-search#5
  it('says whether it has a title and a description of its own', () => {
    expect(page('Text.')).toEqual(clean);
    expect(pageFindings('Text.\n\n## A section\n')).toEqual({ ...clean, title: false, description: false });
    expect(pageFindings('---\ntitle: Tides\n---\nText.\n').title).toBe(true);
    expect(pageFindings('Log a tide\n===\n').title).toBe(true);
    expect(pageFindings('---\n---\n# Log\n\n[here](a.md)\n\n---\n')).toEqual({ ...clean, description: false, links: [5] });
    expect(pageFindings('# `tide`\n').title).toBe(true);
    expect(pageFindings('```bash\n# not a title\n```\n').title).toBe(false);
    for (const matter of ['description:', 'description: ""', "description: ''", 'description: >-', 'description: # later', 'head: []\ndescriptions: No.']) {
      expect({ matter, has: page('', matter).description }).toEqual({ matter, has: false });
    }
    for (const matter of ['description: >-\n  Log a tide.', 'description:\n  Log a tide.', 'description: "#1 in tides"', 'layout: page\ndescription: Log.', '"description": Log.']) {
      expect({ matter, has: page('', matter).description }).toEqual({ matter, has: true });
    }
    expect(pageFindings('---\r\ndescription: Log.\r\n---\r\n# Log\r\n')).toEqual(clean);
  });

  // covers unit: user-docs-are-found-by-search#5
  it('names the line of each picture without alt text, and takes an empty alt as decoration', () => {
    expect(page('![](a.png)\n\n![ ][a]\n\n<img src="a.png">\n\n<img\n  src="a.png"\n  title="alt text"\n/>').pictures).toEqual([6, 8, 10, 12]);
    expect(page('![The menu](a.png) <img src="a.png" alt=""> <img alt src="a.png"> <img src="a.png" :alt="$t">')).toEqual(clean);
  });

  // covers unit: user-docs-are-found-by-search#5
  it('names the line of each link whose text is an address or the word "here"', () => {
    const poor = ['[here](a.md)', 'Click [here][a].', '[**Here**.](a.md)', '[click here](a.md)', '[hier](a.md)', '[aquí](a.md)',
      '[https://example.org/a](https://example.org/a)', '[www.example.org](https://www.example.org)', '<https://example.org/a>',
      'See https://example.org/a.', '<a href="a.html">here</a>',  '[`x`](a.md), [here](a.md)'];
    for (const text of poor) expect({ text, links: page(text).links }).toEqual({ text, links: [6] });
    expect(page('- a\n\n    https://example.org/a\n\nText\n    [here](a.md)').links).toEqual([8, 11]);
    // An item's text may go on at the margin, and a comment may end on an indented line.
    expect(page('1. Open the menu and\nchoose it.\n\n    [here](a.md)').links).toEqual([9]);
    expect(page('-\n  a\n\n    [here](a.md)').links).toEqual([9]);
    expect(page('<!-- a\n\n    b -->\n\n[here](a.md)\n\n<!-- c -->').links).toEqual([10]);
    expect(page('<!--\n```\n-->\n[here](a.md)').links).toEqual([9]);
    const good = ['[Where it is here](a.md)', '[set up single sign-on](https://example.org/a)', '`https://example.org/a`',
      '``a ` https://example.org/a``', '[a guide][a]\n\n[a]: https://example.org/a', '[![The menu](https://example.org/a.png)](https://example.org/a)',
      '<a href="https://example.org/a">the guide</a>', '<video src="https://example.org/a.mp4"></video>',
      '![The menu](https://example.org/a.png)', 'It is here (see below).', '<!-- [here](a.md) -->',
      '```\n[here](a.md) https://example.org/a\n```', '~~~md\n```\n![](a.png)\n~~~', '- a\n\n  ```\n  https://example.org/a\n  ```',
      '    https://example.org/a\n\n    [here](a.md)', 'a\n\n\t![](a.png)'];
    for (const text of good) expect({ text, ...page(text) }).toEqual({ text, ...clean });
  });
});

describe('the warnings', () => {
  // covers unit: user-docs-are-found-by-search#5
  it('are one line for each kind, naming every page and line, and none for good pages', () => {
    const docs = folder({
      'index.md': '---\ndescription: What it does.\n---\n# Overview\n',
      'fr/index.md': '# Aperçu\n\n![](a.png)\n\n[ici](install.md)\n',
      'install.md': 'Text.\n',
    });
    expect(searchWarnings(docs, ['index.md'], { address: ADDRESS, languages: false })).toEqual([]);
    const lines = searchWarnings(docs, ['fr/index.md', 'index.md', 'install.md'], { address: null, languages: true });
    expect(lines).toHaveLength(5);
    expect(lines[0]).toMatch(/^user-docs: warning: pages without a title: docs\/user\/install\.md\. /);
    expect(lines[1]).toMatch(/^user-docs: warning: pages without a description of their own: docs\/user\/fr\/index\.md, docs\/user\/install\.md\. /);
    expect(lines[2]).toMatch(/^user-docs: warning: pictures without alt text: docs\/user\/fr\/index\.md:3\. /);
    expect(lines[3]).toMatch(/^user-docs: warning: links whose text .*: docs\/user\/fr\/index\.md:5\. /);
    expect(lines[4]).toMatch(/"userDocs\.address" is not set .* no sitemap and no links between the languages\.$/);
    const made = searchWarnings(docs, ['fr/index.md'], { address: ADDRESS, languages: true, made: ['fr/index.md'] });
    expect(made).toEqual([expect.stringContaining('description of their own: docs/user/fr/index.md.')]);
    expect(searchWarnings(docs, ['index.md'], { address: null, languages: false })[0]).toMatch(/no sitemap\.$/);
  });
});

describe('user-docs.mjs', () => {
  // Stands in for VitePress: it keeps the folder it was given to build.
  const GENERATOR = `const { cpSync } = require('node:fs');
cpSync('.', process.argv[process.argv.indexOf('--outDir') + 1] + '/given', { recursive: true });
`;
  const PAGES = {
    'docs/user/index.md': '---\ndescription: What it does.\n---\n# Overview\n',
    'docs/user/release-notes.md': '---\ndescription: What changed.\n---\n# Release notes\n',
    'RELEASES.md': '# Release notes\n\n## [1.0.0]\n\n- First.\n',
  };
  const DUTCH = { 'docs/user/nl/index.md': '---\ndescription: Wat het doet.\n---\n# Overzicht\n' };
  const SETTINGS = { root: '/log/', description: 'Every tide.', image: 'https://docs.example.org/a.png', address: ADDRESS };

  const project = (files, userDocs = SETTINGS, generator = true) => {
    const root = folder({
      ...files,
      '.tropis/project.json': JSON.stringify({ name: 'Harbour Log', userDocs }),
      '.tropis/docs-site/package.json': '{"type":"module"}\n',
      ...(generator ? {
        '.tropis/docs-site/node_modules/vitepress/package.json': '{"type":"commonjs"}\n',
        '.tropis/docs-site/node_modules/vitepress/bin/vitepress.js': GENERATOR,
      } : {}),
    });
    mkdirSync(join(root, '.tropis/scripts'), { recursive: true });
    for (const file of ['user-docs.mjs', 'user-docs-languages.mjs', 'user-docs-words.mjs', 'user-docs-search.mjs', 'stage-secrets.mjs']) {
      cpSync(join(blueprint, 'scripts', file), join(root, '.tropis/scripts', file));
    }
    return root;
  };
  const run = (root, ...args) => {
    const env = { ...process.env };
    delete env.GITHUB_ACTIONS;
    return spawnSync('node', ['.tropis/scripts/user-docs.mjs', ...args], { cwd: root, encoding: 'utf8', env });
  };
  const configOf = async (root, dir) => (await import(pathToFileURL(join(root, 'site', dir, 'given/.vitepress/config.mjs')).href)).default;

  // covers integration: user-docs-are-found-by-search#3
  // covers integration: user-docs-are-found-by-search#4
  it('build hands every version the hook, and latest/ alone the sitemap, whose address it says', async () => {
    const root = project({ ...PAGES, ...DUTCH });
    const r = run(root, 'build', '--out', 'site', '--version', '1.4');
    expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 0, stderr: '' });
    expect(r.stdout).toContain(`${ADDRESS}latest/sitemap.xml`);
    const [version, latest] = [await configOf(root, '1.4'), await configOf(root, 'latest')];
    expect([version.sitemap, latest.sitemap]).toEqual([undefined, { hostname: `${ADDRESS}latest/` }]);
    for (const config of [version, latest]) {
      const page = { relativePath: 'nl/index.md', frontmatter: {} };
      config.transformPageData(page, { siteConfig: { pages: ['index.md', 'nl/index.md'] } });
      expect(hrefs(page.frontmatter.head, 'canonical')).toEqual([`${ADDRESS}latest/nl/`]);
      expect(hrefs(page.frontmatter.head, 'alternate')).toEqual([`en-US ${ADDRESS}latest/`, `nl ${ADDRESS}latest/nl/`, `x-default ${ADDRESS}latest/`]);
    }
  });

  // covers integration: user-docs-are-found-by-search#2
  it('build keeps the front matter of the release notes page over the notes it makes', () => {
    const root = project({ ...PAGES, ...DUTCH });
    expect(run(root, 'build', '--out', 'site', '--version', '1.4').status).toBe(0);
    const built = (path) => readFileSync(join(root, 'site/1.4/given/src', path), 'utf8');
    expect(built('release-notes.md')).toMatch(/^---\ndescription: What changed\.\n---\n\n# Release notes\n[\s\S]*- First\./);
    expect(frontMatterOf(built('nl/release-notes.md'))).toBeNull();
  });

  // covers integration: user-docs-are-found-by-search#5
  it('build warns of what the pages lack, and builds', () => {
    const root = project({ ...PAGES, 'docs/user/install.md': '![](a.png)\n' });
    const r = run(root, 'build', '--out', 'site', '--version', '1.4');
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/without a title: docs\/user\/install\.md\.[\s\S]*description of their own: docs\/user\/install\.md\.[\s\S]*alt text: docs\/user\/install\.md:1\./);
  });

  // covers integration: user-docs-are-found-by-search#5
  it('check says the same without a generator, and fails only where a build would refuse', () => {
    const root = project({
      ...PAGES,
      'docs/user/install.md': '# Install\n',
      'docs/user/release-notes.md': `${PAGES['docs/user/release-notes.md']}\n[here](a.md)\n`,
    }, SETTINGS, false);
    const r = run(root, 'check');
    expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 0, stderr: '' });
    expect(r.stdout).toMatch(/^user-docs: warning: pages without a description of their own: docs\/user\/install\.md\. .*\n$/);
    expect(existsSync(join(root, '.tropis/docs-site/node_modules'))).toBe(false);
    expect(run(project(PAGES, SETTINGS, false), 'check').stdout).toBe('user-docs: nothing to warn of.\n');
    const missing = run(project({ ...PAGES, ...DUTCH, 'docs/user/install.md': '# Install\n' }, SETTINGS, false), 'check');
    expect(missing.status).toBe(1);
    expect(missing.stdout).toContain('docs/user/install.md');
    expect(missing.stderr).toMatch(/^user-docs: .*Missing: docs\/user\/nl\/install\.md/);
  });
});
