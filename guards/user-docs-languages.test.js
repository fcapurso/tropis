// Level: unit
/**
 * The languages of the product's user documentation: which folders are one, what the
 * build refuses, and what it hands VitePress and the theme. The build cases run
 * `user-docs.mjs build` in a real folder against a stand-in generator that keeps what it
 * was given. VitePress is not installed here: the plan that added this records a real
 * site in three languages opened in a browser.
 */
import { spawnSync } from 'node:child_process';
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  LABELS, defaultLanguageOf, directionOf, isLanguage, languageFile, languageProblems, languageWarnings, languagesOf, localesOf,
  misnamedLanguages, missingPages, namesOf, nestedLanguages, notesIn, notesTitled, publishedLanguages, readLanguages, sharedFiles,
} from '../scripts/user-docs-languages.mjs';
import { main } from '../scripts/user-docs.mjs';
import { addressIn, languageFrontMatter, languagePaths } from '../templates/docs-site/language-paths.mjs';
import { versionHome } from '../templates/docs-site/theme/home.mjs';

const blueprint = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** A folder holding `files`, each a path to its text. */
const folder = (files) => {
  const dir = mkdtempSync(join(tmpdir(), 'user-docs-languages-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
};

describe('a language folder', () => {
  // covers unit: user-docs-in-several-languages#1
  it('is named for a language code, and an ordinary name is not one', () => {
    for (const name of ['nl', 'nl-NL', 'pt-BR', 'zh-Hans', 'zh-Hant-TW', 'es-419', 'fil-PH']) {
      expect({ name, is: isLanguage(name) }).toEqual({ name, is: true });
    }
    // Three letters alone may be both: src is Sardinian, bin Bini, new Newari.
    for (const name of ['guides', 'src', 'bin', 'new', 'api', 'ui', 'qa', 'how-to', 'to-do', 'nl-nl', 'nl_NL', 'NL', 'xx-XX', 'public']) {
      expect({ name, is: isLanguage(name) }).toEqual({ name, is: false });
    }
  });

  // covers unit: user-docs-in-several-languages#1
  it('is found directly under the documentation only, and is the only list of languages', () => {
    const docs = folder({ 'index.md': '', 'guides/fr/index.md': '', 'nl-NL/index.md': '', 'de/index.md': '', 'it.md': '' });
    expect(languagesOf(docs)).toEqual(['de', 'nl-NL']);
  });

  // covers unit: user-docs-in-several-languages#1
  it('under a code written wrong is warned about when it holds the same pages, and otherwise left alone', () => {
    const docs = folder({ 'index.md': '', 'install.md': '', 'nl_NL/install.md': '', 'to-do/index.md': '', 'pt-br/index.md': '', 'guides/install.md': '' });
    expect(misnamedLanguages(docs, [])).toEqual([{ name: 'nl_NL', code: 'nl-NL' }]);
  });
});

describe('the default language', () => {
  // covers unit: user-docs-in-several-languages#2
  it('is en-US unless userDocs.language names another, and a wrong value is refused', () => {
    expect(defaultLanguageOf(null)).toEqual({ code: 'en-US', set: false });
    expect(defaultLanguageOf('{"userDocs":{"off":[]}}')).toEqual({ code: 'en-US', set: false });
    expect(defaultLanguageOf('{"userDocs":{"language":"nl"}}')).toEqual({ code: 'nl', set: true });
    for (const bad of ['"nl_NL"', '"nl-nl"', '"Dutch"', '""', '7', 'null', '["nl"]']) {
      expect({ bad, error: defaultLanguageOf(`{"userDocs":{"language":${bad}}}`).error })
        .toEqual({ bad, error: expect.stringMatching(/^"userDocs.language" in .tropis\/project.json must be the code/) });
    }
  });

  // covers unit: user-docs-in-several-languages#2
  it('has no folder of its own', () => {
    const docs = folder({ 'index.md': '', 'nl/index.md': '' });
    expect(readLanguages(docs, '{"userDocs":{"language":"nl"}}').error).toMatch(/^docs\/user\/nl\/ is named for the default language/);
    expect(readLanguages(docs, null)).toMatchObject({ code: 'en-US', others: [{ code: 'nl' }] });
  });
});

describe('pages missing in a language', () => {
  // covers unit: user-docs-in-several-languages#4
  it('are each named, whichever language lacks them, with one that has them', () => {
    const docs = folder({
      'index.md': '', 'guides/a.md': '', 'images/x.png': '', 'public/stray.md': '',
      'nl/index.md': '', 'nl/faq.md': '',
      'fr/index.md': '', 'fr/guides/a.md': '',
    });
    expect(missingPages(docs, ['fr', 'nl'])).toEqual([
      { page: 'faq.md', has: 'nl/faq.md' },
      { page: 'fr/faq.md', has: 'nl/faq.md' },
      { page: 'nl/guides/a.md', has: 'guides/a.md' },
    ]);
    expect(missingPages(docs, ['fr', 'nl'], ['faq.md', 'guides/a.md'])).toEqual([]);
    expect(missingPages(docs, [])).toEqual([]);
  });
});

describe('a folder inside another named for one of the languages', () => {
  // covers unit: user-docs-in-several-languages#1
  it('is found at any depth, and refused, since VitePress would show it as that language', () => {
    const docs = folder({
      'index.md': '', 'guides/fr/kade.md': '', 'guides/de/kade.md': '', 'guides/FR/a.md': '', 'images/fr/x.png': '',
      'fr/index.md': '', 'fr/guides/fr/deep/kade.md': '',
    });
    expect(nestedLanguages(docs, ['fr'])).toEqual(['fr/guides/fr', 'guides/fr']);
    expect(nestedLanguages(docs, [])).toEqual([]);
    const alone = folder({ 'guides/fr/a.md': '', 'fr/guides/fr/a.md': '' });
    expect(languageProblems(alone, ['fr'])).toEqual([
      'a folder inside another may not have the name of one of the site\'s languages, whose pages its own would be shown as. Rename: docs/user/fr/guides/fr/, docs/user/guides/fr/.',
    ]);
  });
});

describe('a language\'s own words', () => {
  const at = (text, code = 'nl') => languageFile(folder({ [code === null ? 'language.json' : `${code}/language.json`]: text }), code);

  // covers unit: user-docs-in-several-languages#7
  it('are a description and labels, both optional', () => {
    expect(languageFile(folder({ 'nl/index.md': '' }), 'nl')).toEqual({ description: null, labels: {} });
    expect(at('{"description":" Elk getij. ","labels":{"search":"Zoeken"}}')).toEqual({ description: 'Elk getij.', labels: { search: 'Zoeken' } });
    expect(at('{"labels":{"search":"Zoeken"}}', null)).toEqual({ description: null, labels: { search: 'Zoeken' } });
  });

  // covers unit: user-docs-in-several-languages#7
  it('are refused, naming the file, when wrong', () => {
    expect(at('{').error).toBe('docs/user/nl/language.json is not valid JSON.');
    for (const bad of ['[]', 'null', '{"label":{}}', '{"labels":[]}']) expect(at(bad).error).toMatch(/must be an object with only "description" and "labels"/);
    expect(at('{"description":""}').error).toMatch(/must be a non-empty string/);
    expect(at('{"labels":{"serach":"x"}}').error).toMatch(/names "serach", which is none of: releaseNotes, search,/);
    expect(at('{"labels":{"search":" "}}').error).toMatch(/must give text for "search"/);
    expect(at('{"description":"D."}', null).error).toMatch(/is "userDocs.description" in/);
  });

  // covers unit: user-docs-in-several-languages#3
  it('are warned about while a language other than English lacks some', () => {
    const full = Object.fromEntries(Object.keys(LABELS).map((k) => [k, 'x']));
    const { search: _, ...most } = full;
    const docs = folder({ 'index.md': '' });
    const warn = (code, labels, others = []) => languageWarnings(docs, { code, set: true, labels, others });
    expect(warn('en-US', {}, [{ code: 'en-GB', labels: {} }, { code: 'nl', labels: full }])).toEqual([]);
    expect(warn('en-US', {}, [{ code: 'nl', labels: most }])).toEqual([
      'user-docs: warning: the site\'s own words are in English on the nl pages, for: search. Translate them under "labels" in docs/user/nl/language.json.',
    ]);
    expect(warn('fr', most)[0]).toMatch(/on the fr pages, for: search\. .* in docs\/user\/language\.json\.$/);
  });

  // covers unit: user-docs-in-several-languages#3
  it('have the same English in the theme', () => {
    const theme = readFileSync(join(blueprint, 'templates/docs-site/theme/versions.mjs'), 'utf8');
    for (const key of ['version', 'latest', 'olderVersion', 'readNewest', 'olderVersionShort', 'readNewestShort']) {
      expect(theme).toContain(`    ${key}: '${LABELS[key]}',\n`);
    }
  });
});

describe('the configuration', () => {
  const only = (more) => ({ code: 'en-US', set: false, labels: {}, others: [], ...more });

  // covers unit: user-docs-in-several-languages#2
  it('gains nothing for a site in one language that says nothing about it', () => {
    expect(localesOf(only(), () => ({}))).toEqual({ site: {}, theme: {}, search: {} });
    expect(localesOf(only({ code: 'nl', set: true, labels: { onThisPage: 'Op deze pagina' } }), () => ({})))
      .toMatchObject({ site: { lang: 'nl' }, theme: { outline: { level: 'deep', label: 'Op deze pagina' } } });
  });

  // covers unit: user-docs-in-several-languages#3
  it('gives each language its name for the switcher, page language, direction, sidebar and words', () => {
    const { site, theme, search } = localesOf(only({
      others: [{ code: 'ar', labels: {} }, { code: 'nl-NL', labels: { search: 'Zoeken', nextPage: 'Volgende', latest: 'nieuwste' } }],
    }), (code) => ({ sidebar: [{ text: code }], head: [], description: `D ${code}` }));
    expect(site.lang).toBe('en-US');
    expect(site.locales.root).toEqual({ label: 'English', lang: 'en-US', dir: 'ltr' });
    expect(site.locales.ar).toMatchObject({ label: 'العربية', lang: 'ar', dir: 'rtl', description: 'D ar', themeConfig: { sidebar: [{ text: 'ar' }] } });
    expect(site.locales['nl-NL']).toMatchObject({
      label: 'Nederlands',
      lang: 'nl-NL',
      themeConfig: { sidebar: [{ text: 'nl-NL' }], docFooter: { prev: 'Previous page', next: 'Volgende' }, tropisLabels: { latest: 'nieuwste' } },
    });
    expect(theme).toEqual({});
    expect(search.options.locales['nl-NL'].translations.button).toEqual({ buttonText: 'Zoeken', buttonAriaLabel: 'Zoeken' });
  });

  // covers unit: user-docs-in-several-languages#3
  it('names two regions of one language apart', () => {
    expect(namesOf(['en-US', 'nl-NL'])).toEqual(['English', 'Nederlands']);
    expect(namesOf(['pt-BR', 'pt-PT', 'fr'])).toEqual(['Português (Brasil)', 'Português europeu', 'Français']);
    expect(directionOf('he')).toBe('rtl');
  });
});

describe('an address in a language\'s page', () => {
  const src = folder({
    'index.md': '', 'install.md': '', 'faq.md': '', 'images/a.png': '', 'public/logo.png': '', 'public/other.png': '',
    'nl/index.md': '', 'nl/install.md': '', 'nl/guides/index.md': '', 'nl/images/a.png': '', 'public/nl/logo.png': '',
  });
  const to = (address, page = 'nl/guides/index.md') => addressIn(address, page, { src, languages: ['nl', 'fr'] });

  // covers unit: user-docs-in-several-languages#5
  it('opens the language\'s own file or page where there is one, else the shared one', () => {
    expect(to('/logo.png')).toBe('/nl/logo.png');
    expect(to('/other.png')).toBe('/other.png');
    expect(to('/install')).toBe('/nl/install');
    expect(to('/install.html#x')).toBe('/nl/install.html#x');
    expect(to('/install.md')).toBe('/nl/install.md');
    expect(to('/')).toBe('/nl/');
    expect(to('/guides/')).toBe('/nl/guides/');
    expect(to('/faq')).toBe('/faq');
    expect(to('../../images/a.png')).toBe('../images/a.png');
    expect(to('../images/a.png')).toBe('../images/a.png');
  });

  // covers unit: user-docs-in-several-languages#5
  it('is left alone when it leads out on purpose, and on the default language\'s pages', () => {
    for (const address of ['https://example.org/logo.png', '//example.org/logo.png', 'mailto:x', '#top', '', '/fr/install', '/nl/install', '../../install.md', '../../../../x.png', '/%zz']) {
      expect(to(address)).toBe(address);
    }
    expect(to('/logo.png', 'index.md')).toBe('/logo.png');
    expect(to('/logo.png', 'guides/index.md')).toBe('/logo.png');
  });

  // covers unit: user-docs-in-several-languages#5
  it('is changed in links, pictures and HTML tags, and not in text or code', () => {
    let step;
    languagePaths({ core: { ruler: { push: (_, fn) => { step = fn; } } } }, { src, languages: ['nl'] });
    const token = (type, attrs, more) => ({
      type, attrs, attrGet: (n) => attrs[n] ?? null, attrSet: (n, v) => { attrs[n] = v; }, ...more,
    });
    const picture = token('image', { src: '/logo.png' });
    const link = token('link_open', { href: '/install' });
    const html = token('html_block', {}, { content: '<video poster="/logo.png" :src="/logo.png">\n<source src=\'/logo.png\'></video>' });
    const code = token('code_inline', {}, { content: 'src="/logo.png"' });
    step({ env: { relativePath: 'nl/index.md' }, tokens: [token('inline', {}, { children: [picture, link, code] }), html] });
    expect(picture.attrs.src).toBe('/nl/logo.png');
    expect(link.attrs.href).toBe('/nl/install');
    expect(html.content).toBe('<video poster="/nl/logo.png" :src="/logo.png">\n<source src=\'/nl/logo.png\'></video>');
    const more = token('html_block', {}, { content: '<source srcset="/logo.png 2x, /other.png">\n<pre>x src="/logo.png"</pre><img alt="a > b" src="/logo.png">' });
    step({ env: { relativePath: 'nl/index.md' }, tokens: [more] });
    expect(more.content).toBe('<source srcset="/nl/logo.png 2x, /other.png">\n<pre>x src="/logo.png"</pre><img alt="a > b" src="/nl/logo.png">');
    expect(code.content).toBe('src="/logo.png"');
  });
});

describe('an address in the front matter of a language\'s page', () => {
  // covers unit: user-docs-in-several-languages#5
  it('opens the language\'s own file or page, and every other value stays', () => {
    const src = folder({ 'public/nl/logo.png': '', 'nl/install.md': '' });
    const date = new Date(0);
    const frontmatter = {
      layout: 'home', date, sidebar: false, hero: { text: '/install', image: { src: '/logo.png' }, actions: [{ link: '/install' }, { link: '/none' }] },
    };
    const site = { src, languages: ['nl'] };
    expect(languageFrontMatter({ relativePath: 'nl/index.md', frontmatter }, site)).toEqual({
      frontmatter: { ...frontmatter, hero: { text: '/install', image: { src: '/nl/logo.png' }, actions: [{ link: '/nl/install' }, { link: '/none' }] } },
    });
    expect(languageFrontMatter({ relativePath: 'index.md', frontmatter }, site)).toEqual({ frontmatter });
  });
});

describe('the files a language shares', () => {
  // covers unit: user-docs-in-several-languages#5
  it('are every file that is not a page and that it does not replace', () => {
    const docs = folder({
      'index.md': '', 'theme.css': '', 'language.json': '', 'images/a.png': '', 'images/b.png': '', 'public/logo.png': '',
      'nl/index.md': '', 'nl/images/a.png': '', 'nl/public/logo.png': '', 'nl/language.json': '',
    });
    expect(sharedFiles(docs, ['nl'])).toEqual({ 'nl/images/b.png': 'images/b.png', 'public/nl/logo.png': 'nl/public/logo.png' });
    expect(sharedFiles(docs, [])).toEqual({});
  });
});

describe('the release notes in a language', () => {
  // covers unit: user-docs-in-several-languages#6
  it('are the same notes, marked as in the default language, under the language\'s title', () => {
    const page = '# Release notes\n\n::: v-pre\n## 1.0\n:::\n';
    expect(notesIn(page, 'Versies', 'en-US')).toBe('# Versies\n\n<div lang="en-US" dir="ltr">\n\n::: v-pre\n## 1.0\n:::\n\n</div>\n');
    expect(notesIn(page, undefined, 'he')).toMatch(/^# Release notes\n\n<div lang="he" dir="rtl">/);
    expect(notesTitled(page, undefined)).toBe(page);
    expect(notesTitled(page, 'Versies')).toBe('# Versies\n\n::: v-pre\n## 1.0\n:::\n');
  });
});

describe('the languages of each published version', () => {
  // covers unit: user-docs-in-several-languages#8
  it('are those of its newest release tag that holds documentation', () => {
    const at = {
      'v1.0.0': [], 'v1.1.2': ['nl'], 'v1.1.9': ['nl', 'fr'], 'v1.1.10': null, 'v1.10.0': ['de'], 'v1.1.11-rc.1': ['es'],
    };
    expect(publishedLanguages(['1.10', '1.1', '1.0'], Object.keys(at), (tag) => at[tag]))
      .toEqual({ '1.10': ['de'], 1.1: ['nl', 'fr'] });
  });
});

describe('a build', () => {
  // Stands in for VitePress: it keeps the folder it was given to build.
  const GENERATOR = `const { cpSync } = require('node:fs');
cpSync('.', process.argv[process.argv.indexOf('--outDir') + 1] + '/given', { recursive: true });
`;
  const SETTINGS = { root: '/log/', description: 'Every tide.', image: 'preview.png', address: 'https://docs.example.org/log/' };
  const PAGES = {
    'docs/user/index.md': '# Overview\n',
    'docs/user/images/a.png': 'red',
    'docs/user/public/preview.png': 'picture',
    'docs/user/release-notes.md': '# Release notes\n',
    'RELEASES.md': '# Release notes\n\n## [1.0.0]\n\n- First.\n',
  };
  const DUTCH = {
    'docs/user/nl-NL/index.md': '# Overzicht\n',
    'docs/user/nl-NL/language.json': '{"description":"Elk getij.","labels":{"releaseNotes":"Versies"}}',
  };

  const project = (files, userDocs = SETTINGS) => {
    const root = folder({
      ...files,
      '.tropis/project.json': JSON.stringify({ name: 'Harbour Log', userDocs }),
      '.tropis/docs-site/package.json': '{"type":"module"}\n',
      '.tropis/docs-site/node_modules/vitepress/package.json': '{"type":"commonjs"}\n',
      '.tropis/docs-site/node_modules/vitepress/bin/vitepress.js': GENERATOR,
    });
    copyFileSync(join(blueprint, 'templates/docs-site/language-paths.mjs'), join(root, '.tropis/docs-site/language-paths.mjs'));
    return root;
  };
  const build = (root, version = '1.4') => {
    const saved = [process.stdout.write, process.stderr.write, process.env.GITHUB_ACTIONS];
    process.stdout.write = () => true;
    process.stderr.write = () => true;
    delete process.env.GITHUB_ACTIONS;
    try {
      expect(main(['build', '--out', join(root, 'site'), '--version', version], root)).toBe(0);
    } finally {
      [process.stdout.write, process.stderr.write] = saved;
      if (saved[2] !== undefined) process.env.GITHUB_ACTIONS = saved[2];
    }
  };
  const read = (root, path) => readFileSync(join(root, 'site', path), 'utf8');
  const configOf = async (root) => (await import(pathToFileURL(join(root, 'site/1.4/given/.vitepress/config.mjs')).href)).default;
  const content = (head, name) => head.filter(([, a]) => (a.property ?? a.name) === name).map(([, a]) => a.content);

  // covers integration: user-docs-in-several-languages#4
  it('is refused, naming each page, when a language lacks one, and writes nothing', () => {
    const root = project({ ...PAGES, ...DUTCH, 'docs/user/install.md': '', 'docs/user/nl-NL/faq.md': '' });
    expect(() => build(root)).toThrow('every page must exist in every language. Missing: docs/user/faq.md (docs/user/nl-NL/faq.md exists), docs/user/nl-NL/install.md (docs/user/install.md exists). The languages are the folders of docs/user/ named for a language code: nl-NL. Rename one that is not a language.');
    expect(existsSync(join(root, 'site'))).toBe(false);
  });

  // covers integration: user-docs-in-several-languages#3
  // covers integration: user-docs-in-several-languages#7
  it('gives each language its own sidebar, labels and description, on one site', async () => {
    const root = project({ ...PAGES, ...DUTCH });
    build(root);
    const config = await configOf(root);
    expect(config.themeConfig.sidebar).toEqual([{ text: 'Overview', link: '/' }, { text: 'Release notes', link: '/release-notes' }]);
    const dutch = config.locales['nl-NL'];
    expect(dutch.themeConfig.sidebar).toEqual([{ text: 'Overzicht', link: '/nl-NL/' }, { text: 'Versies', link: '/nl-NL/release-notes' }]);
    expect([config.description, dutch.description]).toEqual(['Every tide.', 'Elk getij.']);
    expect(content(dutch.head, 'og:description')).toEqual(['Elk getij.']);
    expect(content(dutch.head, 'og:image')).toEqual(['https://docs.example.org/log/1.4/preview.png']);
    expect(typeof config.markdown.config).toBe('function');
    expect(config.transformPageData({ relativePath: 'index.md', frontmatter: { link: '/' } })).toEqual({ frontmatter: { link: '/' } });
  });

  // covers integration: user-docs-in-several-languages#7
  it('falls back to the project\'s description, and uses a language\'s own preview picture', async () => {
    const root = project({ ...PAGES, 'docs/user/nl/index.md': '# Overzicht\n', 'docs/user/nl/public/preview.png': 'other' });
    build(root);
    const { head } = (await configOf(root)).locales.nl;
    expect(content(head, 'og:description')).toEqual(['Every tide.']);
    expect(content(head, 'twitter:image')).toEqual(['https://docs.example.org/log/1.4/nl/preview.png']);
  });

  // covers integration: user-docs-in-several-languages#5
  // covers integration: user-docs-in-several-languages#6
  it('shares the pictures and the release notes with every language', () => {
    const root = project({ ...PAGES, ...DUTCH });
    build(root);
    expect(read(root, '1.4/given/src/nl-NL/images/a.png')).toBe('red');
    expect(read(root, '1.4/given/src/nl-NL/release-notes.md')).toMatch(/^# Versies\n\n<div lang="en-US" dir="ltr">[\s\S]*- First\./);
    const own = project({ ...PAGES, ...DUTCH, 'docs/user/nl-NL/images/a.png': 'green' });
    build(own);
    expect(read(own, '1.4/given/src/nl-NL/images/a.png')).toBe('green');
    expect(read(own, '1.4/given/src/images/a.png')).toBe('red');
    const titled = project({ ...PAGES, ...DUTCH, 'docs/user/language.json': '{"labels":{"releaseNotes":"What changed"}}' });
    build(titled);
    expect(read(titled, '1.4/given/src/release-notes.md')).toMatch(/^# What changed\n/);
    const { 'RELEASES.md': _, ...unreleased } = PAGES;
    const before = project({ ...unreleased, ...DUTCH });
    build(before);
    expect(read(before, '1.4/given/src/nl-NL/release-notes.md')).toBe('# Release notes\n');
  });

  // covers integration: user-docs-in-several-languages#8
  it('lists each version\'s languages in versions.json, only where a version has several', () => {
    const root = project(PAGES);
    const git = (...a) => expect(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...a], { cwd: root }).status).toBe(0);
    git('init', '-q');
    git('add', '-A');
    git('commit', '-qm', 'one');
    git('tag', 'v1.0.0');
    build(root, '1.0');
    expect(JSON.parse(read(root, 'versions.json'))).toEqual({ latest: '1.0', versions: ['1.0'] });
    for (const [path, text] of Object.entries({ ...DUTCH, 'docs/user/fr/notes.txt': '' })) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    git('add', 'docs');
    git('commit', '-qm', 'two');
    git('tag', 'v1.1.0');
    git('rm', '-rq', 'docs/user/fr', 'docs/user/nl-NL');
    build(root, '1.2');
    expect(JSON.parse(read(root, 'versions.json'))).toEqual({
      latest: '1.2', versions: ['1.2', '1.1', '1.0'], languages: { 1.1: ['nl-NL'] },
    });
  });

  // covers integration: user-docs-in-several-languages#2
  it('of a site in one language is configured as before there were languages', () => {
    const root = project(PAGES);
    build(root);
    const text = read(root, '1.4/given/.vitepress/config.mjs');
    expect(text).toMatch(/^export default \{/);
    const config = JSON.parse(text.replace(/^export default /, '').replace(/;\n$/, ''));
    expect(Object.keys(config)).toEqual(['title', 'description', 'head', 'base', 'srcDir', 'cleanUrls', 'vite', 'themeConfig']);
    expect(config.themeConfig).toMatchObject({ search: { provider: 'local' }, outline: 'deep' });
    expect(Object.keys(config.themeConfig)).toEqual(['tropisVersion', 'tropisRoot', 'search', 'sidebar', 'outline']);
    expect(Object.keys(config.themeConfig.search)).toEqual(['provider']);
  });
});

describe('the theme', () => {
  const theme = (file) => readFileSync(join(blueprint, 'templates/docs-site/theme', file), 'utf8');

  // covers unit: user-docs-in-several-languages#8
  it('opens another version in the reader\'s language where that version has it', () => {
    const to = (version, language, folder) => versionHome({
      root: '/log/', version, folder, language, languages: { 1.1: ['nl-NL'] },
    });
    expect(to('1.1', 'nl-NL')).toBe('/log/1.1/nl-NL/');
    expect(to('1.1', 'nl-NL', 'latest')).toBe('/log/latest/nl-NL/');
    expect(to('1.1', 'fr')).toBe('/log/1.1/');
    expect(to('1.0', 'nl-NL')).toBe('/log/1.0/');
    expect(to('1.1', 'root')).toBe('/log/1.1/');
    expect(theme('versions.mjs')).toMatch(/homeOf = \(version, folder\) => versionHome\(\{\s+root, version, folder, language: localeIndex\.value, languages: languages\.value,\s+\}\)/);
    expect(theme('VersionPicker.vue')).toContain('window.location.href = homeOf(event.target.value);');
    expect(theme('NewerVersion.vue')).toContain("`${homeOf(latest.value, 'latest')}release-notes.html`");
  });

  // Without a target, VitePress's router takes the click and looks for the page in this
  // version, so the link does nothing.
  it('leaves the site\'s version with a link the router does not take', () => {
    expect(theme('NewerVersion.vue')).toContain('<a :href="homeOf(latest)" target="_self">');
  });
});
