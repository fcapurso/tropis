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
  existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  LABELS, behindTranslations, copiedStyles, defaultLanguageOf, directionOf, isLanguage, languageFile, languageProblems, languageWarnings, languagesOf, localesOf, markdownLabels,
  misnamedLanguages, missingPages, namesOf, nestedLanguages, notesIn, notesTitled, publishedLanguages, readLanguages, sharedFiles,
} from '../scripts/user-docs-languages.mjs';
import { languageRefusals, main } from '../scripts/user-docs.mjs';
import { SITE_WIDE, TRANSLATED, wordsFor } from '../scripts/user-docs-words.mjs';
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

describe('what a pull request is refused for', () => {
  const PAGES = { 'docs/user/index.md': '', 'docs/user/install.md': '', 'docs/user/release-notes.md': '', 'docs/user/nl/index.md': '' };

  // covers unit: missing-translation-is-seen-before-a-release#1
  it('is each page a language lacks, and whatever else a build refuses about languages', () => {
    expect(languageRefusals(folder(PAGES))).toEqual([expect.stringContaining('Missing: docs/user/nl/install.md (docs/user/install.md exists).')]);
    expect(languageRefusals(folder({ ...PAGES, 'docs/user/nl/install.md': '' }))).toEqual([]);
    expect(languageRefusals(folder({ ...PAGES, 'docs/user/nl/install.md': '', 'docs/user/nl/language.json': '{' }))).toEqual(['docs/user/nl/language.json is not valid JSON.']);
    // The home page of the default language is a page like any other.
    expect(languageRefusals(folder({ 'docs/user/a.md': '', 'docs/user/nl/a.md': '', 'docs/user/nl/index.md': '' }))).toEqual([expect.stringContaining('Missing: docs/user/index.md (docs/user/nl/index.md exists).')]);
    const own = { ...PAGES, 'docs/user/nl/install.md': '', '.tropis/project.json': '{"userDocs":{"off":["release-notes"]}}' };
    expect(languageRefusals(folder(own))).toEqual([expect.stringContaining('Missing: docs/user/nl/release-notes.md')]);
  });

  // covers unit: missing-translation-is-seen-before-a-release#1
  it('is nothing where there is no documentation, it is off, or it is in one language', () => {
    expect(languageRefusals(folder({ 'README.md': '' }))).toEqual([]);
    expect(languageRefusals(folder({ 'docs/user/nl/install.md': '' }))).toEqual([]);
    // Another tool's layout: every language in a folder, the first one included.
    expect(languageRefusals(folder({ 'docs/user/en/index.md': '', 'docs/user/fr/index.md': '', 'docs/user/fr/a.md': '' }))).toEqual([]);
    expect(languageRefusals(folder({ ...PAGES, '.tropis/project.json': '{"userDocs":{"off":["all"]}}' }))).toEqual([]);
    expect(languageRefusals(folder({ 'docs/user/index.md': '', 'docs/user/guides/a.md': '' }))).toEqual([]);
  });
});

describe('a translation older than its page', () => {
  const git = (root, ...a) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false', ...a], { cwd: root, encoding: 'utf8' });
    expect({ a, status: r.status, stderr: r.status === 0 ? '' : r.stderr }).toEqual({ a, status: 0, stderr: '' });
    return r.stdout.trim();
  };
  const write = (root, files) => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
  };
  const commit = (root, files) => {
    write(root, files);
    git(root, 'add', '-A');
    git(root, 'commit', '-qm', 'change');
    return git(root, 'rev-parse', '--short', 'HEAD');
  };
  const both = (page, text) => Object.fromEntries(['', 'nl/', 'fr/'].map((l) => [`docs/user/${l}${page}`, text]));
  const repository = () => {
    const root = folder({});
    git(root, 'init', '-q');
    const first = commit(root, { ...both('index.md', '# A\n'), ...both('guides/caf\u00e9.md', '# B\n') });
    return { root, first };
  };
  const pages = (root) => behindTranslations(root, ['fr', 'nl']).behind.map((b) => b.page);
  const check = (root) => {
    const lines = [];
    const saved = process.stdout.write;
    process.stdout.write = (line) => lines.push(line);
    try {
      expect(main(['check'], root)).toBe(0);
    } finally {
      process.stdout.write = saved;
    }
    return lines.filter((line) => /translat/i.test(line));
  };

  // covers integration: missing-translation-is-seen-before-a-release#2
  it('is found with the commit it last followed, and not once it changed in the same commit or later', () => {
    const { root, first } = repository();
    expect(behindTranslations(root, ['fr', 'nl'])).toEqual({ behind: [], untold: false });
    commit(root, { 'docs/user/guides/caf\u00e9.md': '# B 2\n', 'docs/user/nl/guides/caf\u00e9.md': '# B 2\n' });
    expect(behindTranslations(root, ['fr', 'nl']).behind).toEqual([{ page: 'fr/guides/caf\u00e9.md', of: 'guides/caf\u00e9.md', since: first }]);
    commit(root, { 'docs/user/fr/guides/caf\u00e9.md': '# B 2\n' });
    expect(pages(root)).toEqual([]);
    // A setting of the person's own that hides the first commit's files changes nothing.
    git(root, 'config', 'log.showRoot', 'false');
    write(root, { 'docs/user/index.md': '# A 2\n' });
    expect(pages(root)).toEqual(['fr/index.md', 'nl/index.md']);
    git(root, 'checkout', '-q', '--', 'docs');
    // A correction to a translation alone asks nothing of any page.
    commit(root, { 'docs/user/nl/index.md': '# A, beter\n' });
    expect(pages(root)).toEqual([]);
  });

  // covers integration: missing-translation-is-seen-before-a-release#2
  it('is found before the change is committed, and in a project below the repository\'s root', () => {
    const { root } = repository();
    write(root, { 'docs/user/index.md': '# A 2\n' });
    expect(pages(root)).toEqual(['fr/index.md', 'nl/index.md']);
    write(root, { 'docs/user/nl/index.md': '# A 2\n', 'docs/user/new.md': '', 'docs/user/nl/new.md': '' });
    expect(pages(root)).toEqual(['fr/index.md']);
    const outer = folder({});
    git(outer, 'init', '-q');
    commit(outer, { 'app/docs/user/index.md': '1', 'app/docs/user/nl/index.md': '1' });
    commit(outer, { 'app/docs/user/index.md': '2' });
    expect(behindTranslations(join(outer, 'app'), ['nl']).behind).toHaveLength(1);
  });

  // covers integration: missing-translation-is-seen-before-a-release#2
  // covers integration: missing-translation-is-seen-before-a-release#3
  it('is named by check with a command that shows the change, until one line clears it', () => {
    const { root, first } = repository();
    commit(root, { 'docs/user/index.md': '# A, spelled right\n', 'docs/user/fr/index.md': '# A 2\n' });
    const [line, ...rest] = check(root);
    expect(rest).toEqual([]);
    expect(line).toContain(`in the default language: docs/user/nl/index.md (git diff ${first} -- docs/user/index.md). `);
    expect(git(root, 'diff', first, '--', 'docs/user/index.md')).toContain('+# A, spelled right');
    commit(root, { 'docs/user/nl/index.md': '---\ntranslationChecked: "2026-12-23, spelling only"\n---\n# A\n' });
    expect(check(root)).toEqual([]);
    commit(root, { 'docs/user/index.md': '# A 3\n' });
    expect(pages(root)).toEqual(['fr/index.md', 'nl/index.md']);
  });

  // covers integration: missing-translation-is-seen-before-a-release#2
  it('leaves out the release notes page only while the build makes it', () => {
    const { root } = repository();
    commit(root, both('release-notes.md', '# Release notes\n'));
    commit(root, { 'docs/user/release-notes.md': '# Release notes 2\n' });
    expect(check(root)).toHaveLength(1);
    commit(root, { 'RELEASES.md': '# Release notes\n' });
    expect(check(root)).toEqual([]);
  });

  // covers integration: missing-translation-is-seen-before-a-release#2
  it('cannot be told in a shallow clone, which is said, and is not looked for without a history', () => {
    const { root } = repository();
    commit(root, { 'docs/user/index.md': '# A 2\n' });
    const clone = join(folder({}), 'clone');
    git(root, 'clone', '-q', '--depth', '1', pathToFileURL(root).href, clone);
    expect(behindTranslations(clone, ['nl'])).toEqual({ behind: [], untold: true });
    expect(check(clone)).toEqual([expect.stringContaining('this is a shallow clone')]);
    expect(behindTranslations(clone, [])).toEqual({ behind: [], untold: false });
    expect(behindTranslations(folder({ 'docs/user/index.md': '' }), ['nl'])).toEqual({ behind: [], untold: false });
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
    expect(at('{"labels":{"tip":"TIP"}}').error).toMatch(/names "tip", which VitePress has one setting for on the whole site: give it in docs\/user\/language\.json/);
    expect(at('{"labels":{"tip":"TIP"}}', null)).toEqual({ description: null, labels: { tip: 'TIP' } });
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
    // The words VitePress has one setting for are not asked of a further language.
    const { tip: _tip, ...others } = full;
    const { copied: _copied, ...uncopied } = full;
    expect(warn('en-US', {}, [{ code: 'ko', labels: uncopied }])).toEqual([]);
    expect(warn('en-US', {}, [{ code: 'ja', labels: uncopied }])).toHaveLength(1);
    expect(warn('en-US', {}, [{ code: 'ja', labels: others }])).toEqual([]);
    expect(warn('ja', others)[0]).toMatch(/on the ja pages, for: tip\./);
    expect(warn('fr', most)[0]).toMatch(/on the fr pages, for: search\. .* in docs\/user\/language\.json\.$/);
  });

  // covers unit: user-docs-in-several-languages#3
  it('have the same English in the theme', () => {
    const theme = readFileSync(join(blueprint, 'templates/docs-site/theme/versions.mjs'), 'utf8');
    for (const key of ['version', 'latest', 'olderVersion', 'readNewest']) {
      expect(theme).toContain(`    ${key}: '${LABELS[key]}',\n`);
    }
  });
});

describe('Tropis\'s own translations of the site\'s words', () => {
  // covers unit: user-docs-in-several-languages#3
  it('are whole in each language, and keep the places for the version numbers', () => {
    expect(TRANSLATED).toEqual(['de', 'es', 'fr', 'it', 'nl', 'pt']);
    for (const code of TRANSLATED) {
      const words = wordsFor(code);
      expect({ code, keys: Object.keys(words) }).toEqual({ code, keys: Object.keys(LABELS) });
      for (const [key, english] of Object.entries(LABELS)) {
        const places = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
        expect({ code, key, places: places(words[key]) }).toEqual({ code, key, places: places(english) });
        expect({ code, key, text: words[key].trim() }).toEqual({ code, key, text: words[key] });
        expect(words[key]).not.toBe('');
      }
    }
    expect(SITE_WIDE.filter((k) => !(k in LABELS))).toEqual([]);
  });

  // covers unit: user-docs-in-several-languages#3
  it('serve every region of a language, under the words the project gives itself', () => {
    const docs = folder({
      'index.md': '', 'nl-BE/index.md': '', 'nl-BE/language.json': '{"labels":{"search":"Opzoeken"}}', 'ja/index.md': '', 'en-GB/index.md': '',
    });
    const { labels, others } = readLanguages(docs, '{"userDocs":{"language":"fr"}}');
    expect(labels.search).toBe('Rechercher');
    const of = Object.fromEntries(others.map((l) => [l.code, l.labels]));
    expect(of['nl-BE']).toMatchObject({ search: 'Opzoeken', menu: 'Menu', nextPage: 'Volgende pagina' });
    expect([of.ja, of['en-GB']]).toEqual([{}, {}]);
    expect(languageWarnings(docs, readLanguages(docs, null))).toEqual([expect.stringContaining('in English on the ja pages, for: releaseNotes, search,')]);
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
  it('gives the page for a wrong address and "Copied" in each language, and the rest of the site-wide words once', () => {
    const others = [{ code: 'nl', labels: { notFound: 'Weg', notFoundLink: 'Terug', copied: 'Gekopieerd' } }];
    const { site, theme } = localesOf(only({ others }), () => ({ sidebar: [], head: [] }));
    expect(theme.notFound).toBeUndefined();
    expect(site.locales.nl.themeConfig.notFound).toEqual({ title: 'Weg', quote: LABELS.notFoundText, linkText: 'Terug', linkLabel: 'Terug' });
    expect(copiedStyles(only({ others }))).toBe(':lang(nl) { --vp-code-copy-copied-text-content: "Gekopieerd"; }\n');
    expect(copiedStyles(only())).toBeNull();
    // Chinese keeps VitePress's own word, and a region's word wins over its language's.
    const regions = [{ code: 'zh-Hans', labels: {} }, { code: 'pt-BR', labels: { copied: 'A' } }, { code: 'pt', labels: { copied: 'B' } }];
    expect(copiedStyles(only({ others: regions })).match(/:lang\([^)]*\)/g)).toEqual([':lang(pt)', ':lang(pt-BR)']);
    expect(markdownLabels({})).toBeNull();
    // Every word reaches a setting, but the title of the release notes page.
    const all = Object.fromEntries(Object.keys(LABELS).map((k) => [k, `<${k}>`]));
    const one = { code: 'nl', set: true, labels: all, others: [] };
    const given = JSON.stringify([localesOf(one, () => ({})), markdownLabels(all)]) + copiedStyles(one);
    expect(Object.keys(LABELS).filter((k) => !given.includes(`<${k}>`))).toEqual(['releaseNotes']);
    expect(localesOf(one, () => ({})).theme).toMatchObject({ langMenuLabel: '<changeLanguage>', skipToContentLabel: '<skipToContent>' });
    expect(markdownLabels({ search: 'Zoeken', copyCode: 'Kopieer', tip: 'TIP' })).toEqual({ codeCopyButtonTitle: 'Kopieer', container: { tipLabel: 'TIP' } });
  });

  // covers unit: user-docs-in-several-languages#3
  it('names two regions of one language apart', () => {
    expect(namesOf(['en-US', 'nl-NL'])).toEqual(['English', 'Nederlands']);
    expect(namesOf(['pt-BR', 'pt-PT', 'fr'])).toEqual(['Português (Brasil)', 'Português europeu', 'Français']);
    expect(directionOf('he')).toBe('rtl');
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
  /** The settings the configuration file holds, which must be all but the page hook. */
  const settingsOf = (root) => {
    const text = read(root, '1.4/given/.vitepress/config.mjs');
    const [, settings] = /^import \{ pageHook \} from "file:[^"\n]*\/user-docs-search\.mjs";\nconst settings = (\{\n[\s\S]*\n\});\nexport default \{ \.\.\.settings, transformPageData: pageHook\(\{[^\n]*\}\) \};\n$/.exec(text);
    return JSON.parse(settings);
  };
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
    expect(dutch.themeConfig).toMatchObject({ outline: { label: 'Op deze pagina' }, notFound: { title: 'Pagina niet gevonden' } });
    expect(read(root, '1.4/given/.vitepress/theme/words.css')).toContain(':lang(nl-NL) { --vp-code-copy-copied-text-content: "Gekopieerd"; }\n');
    // After the shipped theme's, so it wins over what VitePress says for some languages.
    expect(read(root, '1.4/given/.vitepress/theme/index.mjs')).toMatch(/^export \{ default \} from .*\nimport "\.\/words\.css";\n$/);
  });

  // covers integration: user-docs-in-several-languages#3
  it('bends VitePress nowhere: its configuration holds settings, and VitePress\'s own page hook alone', () => {
    const root = project({ ...PAGES, ...DUTCH }, { ...SETTINGS, language: 'fr' });
    build(root);
    const config = settingsOf(root);
    expect(config.markdown).toMatchObject({ codeCopyButtonTitle: 'Copier le code', container: { tipLabel: 'ASTUCE', detailsLabel: 'Détails' } });
    expect(config.themeConfig.docFooter).toEqual({ prev: 'Page précédente', next: 'Page suivante' });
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

  // covers integration: missing-translation-is-seen-before-a-release#2
  it('and a preview warn of a translation older than its page, and go on', () => {
    const root = project({ ...PAGES, ...DUTCH });
    const git = (...a) => expect(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...a], { cwd: root }).status).toBe(0);
    git('init', '-q');
    git('add', 'docs');
    git('commit', '-qm', 'one');
    writeFileSync(join(root, 'docs/user/index.md'), '# Overview, longer\n');
    git('commit', '-qam', 'two');
    for (const args of [['build', '--out', join(root, 'site'), '--version', '1.4'], ['preview']]) {
      // Its server ends at once, so the preview does too.
      if (args[0] === 'preview') writeFileSync(join(root, '.tropis/docs-site/node_modules/vitepress/bin/vitepress.js'), '');
      const r = spawnSync('node', ['--input-type=module', '-e', `import { main } from ${JSON.stringify(pathToFileURL(join(blueprint, 'scripts/user-docs.mjs')).href)}; process.exitCode = await main(${JSON.stringify(args)}, ${JSON.stringify(root)});`], { encoding: 'utf8', timeout: 20000 });
      expect({ args, status: r.status }).toEqual({ args, status: 0 });
      expect(r.stderr).toMatch(/warning: translations older than their page in the default language: docs\/user\/nl-NL\/index\.md \(git diff /);
    }
  });

  // covers integration: user-docs-in-several-languages#2
  it('of a site in one language is configured as before there were languages', () => {
    const root = project(PAGES);
    build(root);
    const config = settingsOf(root);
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

  // covers unit: user-docs-in-several-languages#3
  it('changes VitePress\'s look through its own variables and slots, never its classes', () => {
    for (const file of ['NewerVersion.vue', 'VersionPicker.vue']) expect(theme(file)).not.toMatch(/\.VP|!important|:deep/);
  });

  // covers unit: user-docs-in-several-languages#8
  it('says a version is older above the bars, and above the text of each kind of page', () => {
    const entry = theme('index.mjs');
    for (const slot of ['layout-top', 'doc-before', 'page-top', 'home-hero-before']) expect(entry).toContain(`'${slot}': () => h(NewerVersion`);
  });

  // Without a target, VitePress's router takes the click and looks for the page in this
  // version, so the link does nothing.
  it('leaves the site\'s version with a link the router does not take', () => {
    expect(theme('NewerVersion.vue')).toContain('<a :href="homeOf(latest)" target="_self">');
  });
});
