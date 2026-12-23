// Shared machinery: no part of this file is project-owned.
/**
 * The languages of a project's user documentation, for `user-docs.mjs`.
 *
 * A folder directly under `docs/user/` named for a language code, such as `nl-NL`, is a
 * language of the site, holding the same pages at the same relative paths as the default
 * language, whose pages are those outside such folders. The folders are the only list of
 * languages. The default language's code is `userDocs.language` in
 * `.tropis/project.json`, `en-US` when unset.
 *
 * What a language says for itself is in its folder, in the optional `language.json`:
 *
 *   { "description": "<one sentence, for link previews>", "labels": { "search": "Zoeken" } }
 *
 * `labels` replaces some of the site's own words, each a key of `LABELS` in
 * `user-docs-words.mjs`, which has them in several languages; in another one a missing
 * word stays English, or for `releaseNotes` the notes file's own title.
 * `docs/user/language.json` may give the default language's labels.
 *
 * Every function here is pure or only reads files: a wrong value comes back as
 * `{ error }`, and `user-docs.mjs` refuses it.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { COPIED_BY_VITEPRESS, LABELS, SITE_WIDE, wordsFor } from './user-docs-words.mjs';

export { LABELS } from './user-docs-words.mjs';

export const DEFAULT_LANGUAGE = 'en-US';

/** The file of a language's own description and labels, in its folder. */
export const LANGUAGE_FILE = 'language.json';

const known = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' });
const isKnown = (code) => {
  try {
    return known.of(code) !== undefined;
  } catch {
    return false;
  }
};
const canonical = (code) => {
  try {
    return Intl.getCanonicalLocales(code)[0];
  } catch {
    return null;
  }
};

const FOLDER = /^(?:[a-z]{2}|[a-z]{2,3}(?:-[A-Z][a-z]{3})?-(?:[A-Z]{2}|\d{3})|[a-z]{2,3}-[A-Z][a-z]{3})$/;

/**
 * Whether a folder's name is a language code: two letters, or two or three with a script
 * or a region, naming a language Node knows. Three letters alone never are, because
 * ordinary folder names such as `src`, `bin` and `new` are also language codes.
 */
export const isLanguage = (name) => FOLDER.test(name) && isKnown(name);

/**
 * The default language's code, from `userDocs.language`. Text that is not JSON gives the
 * default: `settingsOf` in user-docs.mjs refuses it.
 * @param {string|null} text `.tropis/project.json`, or null when it is absent.
 * @returns {{ code: string, set: boolean } | { error: string }}
 */
export function defaultLanguageOf(text) {
  let code;
  try {
    code = JSON.parse(text ?? 'null')?.userDocs?.language;
  } catch { /* refused elsewhere */ }
  if (code === undefined) return { code: DEFAULT_LANGUAGE, set: false };
  if (typeof code !== 'string' || canonical(code) !== code || !isKnown(code)) {
    return { error: '"userDocs.language" in .tropis/project.json must be the code of the language the pages directly in docs/user/ are written in, such as "en-US" or "nl".' };
  }
  return { code, set: true };
}

const folders = (dir) => readdirSync(dir, { withFileTypes: true })
  .filter((e) => e.isDirectory()).map((e) => e.name).sort();

/** The language folders directly under `docs`, in name order. */
export const languagesOf = (docs) => folders(docs).filter(isLanguage);

/**
 * Every file under `dir`, by path relative to it, in name order; names starting with a
 * dot, and the top-level folders in `leave`, are left out.
 */
function filesUnder(dir, leave = []) {
  const walk = (rel) => readdirSync(join(dir, rel), { withFileTypes: true })
    .filter((e) => !e.name.startsWith('.') && !(rel === '' && leave.includes(e.name)))
    .flatMap((e) => {
      const path = rel ? `${rel}/${e.name}` : e.name;
      return e.isDirectory() ? walk(path) : [path];
    });
  return existsSync(dir) ? walk('').sort() : [];
}

/** The page files under a folder of the documentation, without `public/` and `leave`. */
export const pagesUnder = (dir, leave = []) => filesUnder(dir, ['public', ...leave]).filter((p) => p.endsWith('.md'));

/**
 * The page files one language has and another lacks, as paths relative to `docs`.
 * @param {string} docs
 * @param {string[]} languages
 * @param {string[]} exempt Pages no language has to hold.
 * @returns {{ page: string, has: string }[]} The missing file, and one that is there.
 */
export function missingPages(docs, languages, exempt = []) {
  const trees = [
    { prefix: '', pages: pagesUnder(docs, languages) },
    ...languages.map((code) => ({ prefix: `${code}/`, pages: pagesUnder(join(docs, code)) })),
  ];
  const all = [...new Set(trees.flatMap((t) => t.pages))].filter((p) => !exempt.includes(p)).sort();
  return all.flatMap((page) => {
    const holder = trees.find((t) => t.pages.includes(page));
    return trees.filter((t) => !t.pages.includes(page))
      .map((t) => ({ page: `${t.prefix}${page}`, has: `${holder.prefix}${page}` }));
  });
}

/**
 * The translations whose page in the default language was changed by a newer commit than
 * the last one that changed the translation. A change not committed yet is newer than
 * every commit. Newer means nearer the top of `git log`, which is exact on a history of
 * squashed or rebased changes; two branches joined by a merge commit are put in one order.
 * @param {string} root The project root.
 * @param {string[]} languages
 * @param {string[]} exempt Pages that are not compared.
 * @returns {{ behind: { page: string, of: string, since: string }[], untold: boolean }}
 *   Paths relative to `docs/user/`; `since` is the translation's last commit, and `untold`
 *   says the history is cut off, so nothing was compared. Outside a git repository, or
 *   before its first commit, both are empty.
 */
export function behindTranslations(root, languages, exempt = []) {
  const source = 'docs/user';
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'core.quotePath=false', '-c', 'log.showSignature=false', '-c', 'log.showRoot=true', ...args], {
      cwd: root, encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024,
    });
    return r.status === 0 ? r.stdout : null;
  };
  const none = { behind: [], untold: false };
  if (languages.length === 0) return none;
  const shallow = git('rev-parse', '--is-shallow-repository');
  if (shallow === null) return none;
  if (shallow.trim() === 'true') return { behind: [], untold: true };
  const log = git('log', '--format=%x00%h', '--name-only', '--no-renames', '--relative', '--', source);
  const edited = git('diff', '--name-only', '--no-renames', '--relative', 'HEAD', '--', source);
  const added = git('ls-files', '--others', '--exclude-standard', '--', source);
  if (log === null || edited === null || added === null) return none;
  // Each path's newest change: its place from the top of the history, and its commit.
  const last = new Map();
  const note = (path, at, commit) => { if (path && !last.has(path)) last.set(path, { at, commit }); };
  for (const path of `${edited}\n${added}`.split('\n')) note(path, -1, null);
  log.split('\0').slice(1).forEach((entry, at) => {
    const [commit, ...paths] = entry.split('\n');
    for (const path of paths) note(path, at, commit);
  });
  const docs = join(root, source);
  const pages = pagesUnder(docs, languages).filter((p) => !exempt.includes(p));
  const behind = languages.flatMap((code) => pages.flatMap((of) => {
    const page = `${code}/${of}`;
    const [mine, its] = [last.get(`${source}/${page}`), last.get(`${source}/${of}`)];
    return existsSync(join(docs, page)) && mine && its && its.at < mine.at ? [{ page, of, since: mine.commit }] : [];
  }));
  return { behind, untold: false };
}

/** The line a check, a build and a preview print for what `behindTranslations` found, if any. */
export function behindWarnings({ behind, untold }) {
  if (untold) return ['user-docs: warning: this is a shallow clone, so nothing can tell which translations are older than their page. Run git fetch --unshallow.'];
  if (behind.length === 0) return [];
  const each = behind.map(({ page, of, since }) => `docs/user/${page} (git diff ${since} -- docs/user/${of})`);
  return [`user-docs: warning: translations older than their page in the default language: ${each.join(', ')}. The command shows what changed in the page since. Translate it, or, where the translation needs no change, say so in its front matter, such as \`translationChecked: "<today's date>, spelling only"\`, and commit.`];
}

/**
 * Folders inside another folder that carry the name of one of the site's languages, such
 * as `guides/fr` where `fr` is a language. VitePress looks for a language's name anywhere
 * in a page's path, and would show such a page as French.
 * @returns {string[]} Each folder, relative to `docs`.
 */
export function nestedLanguages(docs, languages) {
  const found = pagesUnder(docs).flatMap((page) => {
    const parts = page.split('/').slice(0, -1);
    return parts.map((_, i) => parts.slice(0, i + 1).join('/'))
      .filter((path, i) => i > 0 && languages.includes(parts[i]));
  });
  return [...new Set(found)].sort();
}

/**
 * What stops a build of the site in its languages, one line each; a preview warns of it.
 * @param {string} docs
 * @param {string[]} languages
 * @param {string[]} exempt Pages no language has to hold.
 */
export function languageProblems(docs, languages, exempt = []) {
  const missing = missingPages(docs, languages, exempt);
  const nested = nestedLanguages(docs, languages);
  return [
    ...(missing.length === 0 ? [] : [`every page must exist in every language. Missing: ${missing
      .map(({ page, has }) => `docs/user/${page} (docs/user/${has} exists)`).join(', ')}. The languages are the folders of docs/user/ named for a language code: ${languages.join(', ')}. Rename one that is not a language.`]),
    ...(nested.length === 0 ? [] : [`a folder inside another may not have the name of one of the site's languages, whose pages its own would be shown as. Rename: ${nested.map((path) => `docs/user/${path}/`).join(', ')}.`]),
  ];
}

/**
 * Folders that look like a language's under a name that is not its code, such as `nl_NL`:
 * they hold a page the default language has too, other than `index.md`.
 * @returns {{ name: string, code: string }[]} The folder, and the name that would make it a language.
 */
export function misnamedLanguages(docs, languages) {
  const pages = pagesUnder(docs, languages).filter((p) => p !== 'index.md');
  return folders(docs).filter((name) => !languages.includes(name))
    .map((name) => ({ name, code: canonical(name.replaceAll('_', '-')) }))
    .filter(({ name, code }) => code !== null && code !== name && isLanguage(code)
      && pagesUnder(join(docs, name)).some((p) => pages.includes(p)));
}

/**
 * A language's own description and labels, from its folder's `language.json`.
 * @param {string} docs
 * @param {string|null} code The language's folder, or null for the default language.
 * @returns {{ description: string|null, labels: Record<string, string> } | { error: string }}
 */
export function languageFile(docs, code) {
  const rel = code === null ? LANGUAGE_FILE : `${code}/${LANGUAGE_FILE}`;
  const at = `docs/user/${rel}`;
  if (!existsSync(join(docs, rel))) return { description: null, labels: {} };
  let doc;
  try {
    doc = JSON.parse(readFileSync(join(docs, rel), 'utf8'));
  } catch {
    return { error: `${at} is not valid JSON.` };
  }
  const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const text = (value) => typeof value === 'string' && value.trim() !== '';
  const extra = isMap(doc) ? Object.keys(doc).filter((k) => !['description', 'labels'].includes(k)) : [];
  if (!isMap(doc) || extra.length || (doc.labels !== undefined && !isMap(doc.labels))) {
    return { error: `${at} must be an object with only "description" and "labels", an object.` };
  }
  const { description, labels = {} } = doc;
  if (code === null && description !== undefined) {
    return { error: `${at} holds "description", but the default language's is "userDocs.description" in .tropis/project.json.` };
  }
  if (description !== undefined && !text(description)) {
    return { error: `"description" in ${at} must be a non-empty string: one sentence saying what the product does.` };
  }
  const unknown = Object.keys(labels).filter((k) => !Object.hasOwn(LABELS, k));
  if (unknown.length) {
    return { error: `"labels" in ${at} names ${unknown.map((k) => `"${k}"`).join(', ')}, which is none of: ${Object.keys(LABELS).join(', ')}.` };
  }
  const siteWide = code === null ? [] : Object.keys(labels).filter((k) => SITE_WIDE.includes(k));
  if (siteWide.length) {
    return { error: `"labels" in ${at} names ${siteWide.map((k) => `"${k}"`).join(', ')}, which VitePress has one setting for on the whole site: give it in docs/user/${LANGUAGE_FILE}, in the default language.` };
  }
  const empty = Object.keys(labels).filter((k) => !text(labels[k]));
  if (empty.length) return { error: `"labels" in ${at} must give text for ${empty.map((k) => `"${k}"`).join(', ')}.` };
  return { description: description === undefined ? null : description.trim(), labels };
}

/**
 * Everything the build needs to know about the languages, or the first thing wrong. A
 * language's labels are Tropis's words for it with the project's own over them.
 * @param {string} docs The absolute path of `docs/user/`.
 * @param {string|null} settingsText `.tropis/project.json`, or null when it is absent.
 * @returns {{ code: string, set: boolean, labels: Record<string, string>, others: { code: string, description: string|null, labels: Record<string, string> }[] } | { error: string }}
 */
export function readLanguages(docs, settingsText) {
  const own = defaultLanguageOf(settingsText);
  if (own.error) return own;
  const codes = languagesOf(docs);
  if (codes.includes(own.code)) {
    return { error: `docs/user/${own.code}/ is named for the default language (${own.set ? '"userDocs.language" in .tropis/project.json' : `${DEFAULT_LANGUAGE} unless "userDocs.language" in .tropis/project.json names another`}), whose pages are the ones directly in docs/user/.` };
  }
  const file = languageFile(docs, null);
  if (file.error) return file;
  const others = [];
  for (const code of codes) {
    const read = languageFile(docs, code);
    if (read.error) return read;
    others.push({ code, ...read, labels: { ...wordsFor(code), ...read.labels } });
  }
  return { ...own, labels: { ...wordsFor(own.code), ...file.labels }, others };
}

const isEnglish = (code) => /^en(-|$)/.test(code);

/** One line for each language whose site words are partly English, and each misnamed folder. */
export function languageWarnings(docs, languages) {
  const all = [{ code: languages.code, labels: languages.labels, at: '' },
    ...languages.others.map((l) => ({ ...l, at: `${l.code}/` }))];
  const lines = all.filter((l) => !isEnglish(l.code)).flatMap(({ code, labels, at }) => {
    const missing = Object.keys(LABELS).filter((k) => labels[k] === undefined && (at === '' || !SITE_WIDE.includes(k))
      && !(k === 'copied' && COPIED_BY_VITEPRESS.includes(new Intl.Locale(code).language)));
    return missing.length === 0 ? [] : [`the site's own words are in English on the ${code} pages, for: ${missing.join(', ')}. Translate them under "labels" in docs/user/${at}${LANGUAGE_FILE}.`];
  });
  for (const { name, code } of misnamedLanguages(docs, languages.others.map((l) => l.code))) {
    lines.push(`docs/user/${name}/ is an ordinary folder. To make it a language of the site, name it ${code}.`);
  }
  return lines.map((line) => `user-docs: warning: ${line}`);
}

/**
 * Each language's name in that language, as the switcher shows it: `Nederlands`, with the
 * region or script only where two languages of the site would read the same.
 * @param {string[]} codes
 * @returns {string[]}
 */
export function namesOf(codes) {
  const named = (code, what) => {
    const name = new Intl.DisplayNames([code], { type: 'language' }).of(what);
    return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
  };
  const short = codes.map((code) => named(code, new Intl.Locale(code).language));
  return codes.map((code, i) => (short.filter((name) => name === short[i]).length > 1 ? named(code, code) : short[i]));
}

/** `rtl` for a language written from right to left. */
export function directionOf(code) {
  const locale = new Intl.Locale(code);
  return (locale.getTextInfo?.() ?? locale.textInfo)?.direction === 'rtl' ? 'rtl' : 'ltr';
}

const kept = (map) => Object.fromEntries(Object.entries(map).filter(([, value]) => value !== undefined));

/** The labels as VitePress's default theme and Tropis's components take them. */
export function themeLabels(labels) {
  const { previousPage: prev, nextPage: next } = labels;
  const own = ['version', 'latest', 'olderVersion', 'readNewest'];
  const tropisLabels = kept(Object.fromEntries(own.map((k) => [k, labels[k]])));
  return kept({
    outline: labels.onThisPage && { level: 'deep', label: labels.onThisPage },
    docFooter: (prev || next) && kept({ prev, next }),
    sidebarMenuLabel: labels.menu,
    returnToTopLabel: labels.returnToTop,
    skipToContentLabel: labels.skipToContent,
    langMenuLabel: labels.changeLanguage,
    darkModeSwitchLabel: labels.appearance,
    lightModeSwitchTitle: labels.lightTheme,
    darkModeSwitchTitle: labels.darkTheme,
    notFound: (labels.notFound || labels.notFoundText || labels.notFoundLink) && kept({
      title: labels.notFound,
      quote: labels.notFoundText,
      linkText: labels.notFoundLink,
      linkLabel: labels.notFoundLink,
    }),
    tropisLabels: Object.keys(tropisLabels).length ? tropisLabels : undefined,
  });
}

/** The labels of the search box, as VitePress's local search takes a language's. */
export function searchLabels(labels) {
  return {
    translations: {
      button: kept({ buttonText: labels.search, buttonAriaLabel: labels.search }),
      modal: {
        ...kept({
          noResultsText: labels.searchNoResults,
          resetButtonTitle: labels.searchReset,
          backButtonTitle: labels.searchClose,
          displayDetails: labels.searchDetails,
        }),
        footer: kept({
          selectText: labels.searchSelect,
          navigateText: labels.searchNavigate,
          closeText: labels.searchDismiss,
          selectKeyAriaLabel: labels.searchSelectKey,
          navigateUpKeyAriaLabel: labels.searchUpKey,
          navigateDownKeyAriaLabel: labels.searchDownKey,
          closeKeyAriaLabel: labels.searchDismissKey,
        }),
      },
    },
  };
}

/**
 * VitePress's Markdown settings for the words it has one setting for on the whole site,
 * in the default language, or null where that says nothing about them.
 */
export function markdownLabels(labels) {
  const container = kept(Object.fromEntries(SITE_WIDE.filter((k) => k !== 'copyCode').map((k) => [`${k}Label`, labels[k]])));
  const settings = kept({
    codeCopyButtonTitle: labels.copyCode,
    container: Object.keys(container).length ? container : undefined,
  });
  return Object.keys(settings).length ? settings : null;
}

/**
 * The word that shows a code block was copied, which VitePress keeps in a CSS variable, for
 * each of the site's languages that has it; another keeps VitePress's own. `:lang(zh)` also
 * matches a `zh-TW` page, so the shorter codes come first.
 * @returns {string|null} A stylesheet, or null when no language has the word.
 */
export function copiedStyles({ code, labels, others }) {
  const rules = [{ code, labels }, ...others].filter((l) => l.labels.copied !== undefined)
    .sort((a, b) => a.code.length - b.code.length)
    .map((l) => `:lang(${l.code}) { --vp-code-copy-copied-text-content: ${JSON.stringify(l.labels.copied)}; }\n`);
  return rules.length ? rules.join('') : null;
}

/**
 * What a site's languages add to VitePress's configuration: nothing for a site in the
 * default language alone that says nothing about it, whose configuration stays as it was.
 * VitePress lays a locale's `themeConfig` over the site's, key by key.
 * @param {{ code: string, set: boolean, labels: Record<string, string>, others: { code: string, labels: Record<string, string> }[] }} languages
 * @param {(code: string) => { sidebar: object[], description?: string, head: object[] }} own What
 *   the caller works out for each language other than the default.
 * @returns {{ site: object, theme: object, search: object }} For the configuration, its
 *   `themeConfig`, and that one's `search`.
 */
export function localesOf(languages, own) {
  const { code, set, labels, others } = languages;
  const translated = Object.keys(labels).length > 0;
  const site = set || others.length ? { lang: code } : {};
  if (directionOf(code) === 'rtl') site.dir = 'rtl';
  const theme = themeLabels(labels);
  if (others.length === 0) {
    return { site, theme, search: translated ? { options: searchLabels(labels) } : {} };
  }
  const names = namesOf([code, ...others.map((l) => l.code)]);
  site.locales = { root: { label: names[0], lang: code, dir: directionOf(code) } };
  const locales = { root: searchLabels(labels) };
  others.forEach((language, i) => {
    const { sidebar, ...rest } = own(language.code);
    site.locales[language.code] = {
      label: names[i + 1],
      lang: language.code,
      dir: directionOf(language.code),
      ...rest,
      // The default language's labels lie under every locale, so a language's missing
      // one is given in English rather than in the default language.
      themeConfig: { ...themeLabels({ ...LABELS, ...language.labels }), sidebar },
    };
    locales[language.code] = searchLabels(language.labels);
  });
  return { site, theme, search: { options: { locales } } };
}

/**
 * The files a language's staged folder takes beside its own: each of the default
 * language's files that is not a page and that the language does not replace. And its
 * replacements of files in `public/`, which VitePress publishes only from the site's own
 * `public/`: they go under the language's name there.
 * @param {string} docs
 * @param {string[]} codes
 * @returns {Record<string, string>} Path in the staged pages to path under `docs`.
 */
export function sharedFiles(docs, codes) {
  const shared = filesUnder(docs, codes)
    .filter((p) => !p.endsWith('.md') && p !== 'theme.css' && p !== LANGUAGE_FILE);
  const copies = {};
  for (const code of codes) {
    for (const path of shared) if (!existsSync(join(docs, code, path))) copies[`${code}/${path}`] = path;
    for (const path of filesUnder(join(docs, code, 'public'))) copies[`public/${code}/${path}`] = `${code}/public/${path}`;
  }
  return copies;
}

/**
 * The release notes page of a language other than the default: the same page, whose text
 * is marked as being in the default language and in its direction, under the language's
 * own title.
 * @param {string} page The default language's page.
 * @param {string|undefined} title The label `releaseNotes`.
 * @param {string} code The default language's code.
 */
export function notesIn(page, title, code) {
  const [head, body] = titled(page, title);
  return `${head}\n<div lang="${code}" dir="${directionOf(code)}">\n\n${body.trim()}\n\n</div>\n`;
}

/** A page's title line, replaced where `title` is given, and what follows it. */
function titled(page, title) {
  const m = /^# .*\n/m.exec(page);
  const head = title === undefined ? (m?.[0] ?? '') : `# ${title}\n`;
  return [head, m ? page.slice(m.index + m[0].length) : page];
}

/** The default language's release notes page under its own title, where it gives one. */
export const notesTitled = (page, title) => (title === undefined ? page : titled(page, title).join(''));

/**
 * The languages each published version has beside its default one, for the version
 * picker, from the version's newest release tag that holds documentation.
 * @param {string[]} versions Each `major.minor`.
 * @param {string[]} tags Every tag name.
 * @param {(tag: string) => string[] | null} languagesAt The languages in that tag's tree, or null without documentation.
 * @returns {Record<string, string[]>} Only the versions that have any.
 */
export function publishedLanguages(versions, tags, languagesAt) {
  const found = {};
  for (const version of versions) {
    const patches = tags.filter((t) => t.startsWith(`v${version}.`) && /^\d+$/.test(t.slice(version.length + 2)))
      .sort((a, b) => Number(b.slice(version.length + 2)) - Number(a.slice(version.length + 2)));
    for (const tag of patches) {
      const languages = languagesAt(tag);
      if (languages === null) continue;
      if (languages.length) found[version] = languages;
      break;
    }
  }
  return found;
}
