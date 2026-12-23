// Shared machinery: no part of this file is project-owned.
/**
 * How a project's user documentation is found by search, for `user-docs.mjs`: what each
 * page's head tells a search engine, the sitemap, and what a check can see is missing in
 * the pages. How to write a page so that it is found is in `rules/user-docs.md`.
 *
 * Everything is VitePress's own: its `sitemap` setting, and its `transformPageData` hook,
 * which adds to a page's own `head`. The configuration the build writes imports
 * `pageHook` from here, so this module imports only what Node has.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A page's address under its version's folder, as VitePress writes it without `cleanUrls`. */
export const pageAddress = (page) => page.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '.html');

/**
 * The tags one page adds to its head: a canonical link to itself in the newest version,
 * and, on a site with several languages, a link to each language's version of it, its own
 * included, and to the default language's as `x-default`. They name pages under `latest/`
 * whatever the version, because search engines read language links between canonical
 * pages. Language links must be full addresses, so without `address` there are none, and
 * the canonical link is a path.
 * @param {string} page The page's path under the documentation, such as `nl-NL/install.md`.
 * @param {{ siteRoot: string, address: string|null, language: string, others: string[] }} site
 *   `language` is the default language's code, `others` the languages with a folder.
 * @param {(page: string) => boolean} exists Whether the site has that page.
 * @returns {[string, Record<string, string>][]}
 */
export function searchLinks(page, { siteRoot, address, language, others }, exists) {
  const at = (path) => {
    const here = encodeURI(`latest/${pageAddress(path)}`);
    return address === null ? `${siteRoot}${here}` : `${address}${here}`;
  };
  const links = [['link', { rel: 'canonical', href: at(page) }]];
  if (address === null || others.length === 0) return links;
  const folder = page.split('/')[0];
  const same = others.includes(folder) ? page.slice(folder.length + 1) : page;
  const versions = [[language, same], ...others.map((code) => [code, `${code}/${same}`])]
    .filter(([, path]) => exists(path));
  if (versions.length < 2) return links;
  if (versions[0][0] === language) versions.push(['x-default', same]);
  return [...links, ...versions.map(([hreflang, path]) => ['link', { rel: 'alternate', hreflang, href: at(path) }])];
}

/** What makes two head tags the same one: a link's `rel` and language, a meta's name. */
const identity = ([tag, a]) => [tag, a.rel ?? a.name ?? a.property, a.hreflang].join(' ');

/**
 * VitePress's `transformPageData` for a site: adds the page's `searchLinks`, and for a page
 * with a description of its own, that description as its link preview's. A tag the page
 * already gives in the `head` of its front matter is left as it is.
 * @param {Parameters<typeof searchLinks>[1]} site
 */
export const pageHook = (site) => (pageData, { siteConfig }) => {
  const { relativePath, frontmatter } = pageData;
  const description = typeof frontmatter.description === 'string' ? frontmatter.description.trim() : '';
  const tags = searchLinks(relativePath, site, (page) => siteConfig.pages.includes(page));
  if (description) {
    tags.push(['meta', { property: 'og:description', content: description }]);
    tags.push(['meta', { name: 'twitter:description', content: description }]);
  }
  const own = Array.isArray(frontmatter.head) ? frontmatter.head : [];
  const given = own.map(identity);
  frontmatter.head = [...own, ...tags.filter((tag) => !given.includes(identity(tag)))];
};

/**
 * VitePress's `sitemap` setting for a build: only for the newest version's `latest/`, the
 * pages every canonical link names, and only where the site's address is known.
 * @param {string|null} address `userDocs.address`
 * @param {string} dir The folder being built, `latest` or a version.
 */
export const sitemapOf = (address, dir) => (address === null || dir !== 'latest'
  ? {} : { sitemap: { hostname: `${address}latest/` } });

/** A page's front matter, between its `---` lines, or null. */
export const frontMatterOf = (text) => /^---[ \t]*\r?\n((?:(?!---[ \t]*\r?\n)[^\n]*\n)*)---[ \t]*(?:\r?\n|$)/.exec(text);

/** Whether front matter gives `key` some text, on its line or, folded, on the next. */
function gives(matter, key) {
  const m = new RegExp(`^["']?${key}["']?:[ \\t]*(.*)(?:\\r?\\n([ \\t]+\\S.*))?`, 'm').exec(matter);
  if (!m) return false;
  const value = m[1].replace(/(^|\s)#.*$/, '').trim();
  if (value === '' || /^[|>][-+\d]*$/.test(value)) return m[2] !== undefined;
  return !/^(""|''|null|~)$/.test(value);
}

const blank = (text) => text.replace(/[^\n]/g, ' ');

/**
 * A page's text with its front matter, comments and code blanked out, every line kept in
 * its place, so that what is left is what a reader sees.
 */
function prose(text) {
  let fence = null;
  // Four spaces after a blank line are code, but in a list they are the item's own text.
  let list = false;
  let before = 'blank';
  const indented = (line) => {
    if (line.trim() === '') {
      if (before !== 'code') before = 'blank';
      return false;
    }
    if (/^ {0,3}(?:[-*+]|\d+[.)])(?:\s|$)/.test(line)) list = true;
    else if (before === 'blank' && /^\S/.test(line)) list = false;
    before = !list && before !== 'text' && /^(?: {4}|\t)/.test(line) ? 'code' : 'text';
    return before === 'code';
  };
  // What ends the comment or raw block a line is in: inside one, nothing is a fence or code.
  let closing = null;
  const opens = (line) => {
    const said = line.replace(/`[^`]*`/g, '').replace(/<!--.*?-->|<(pre|code|script|style)\b.*?<\/\1>/gi, '');
    const m = /<(?:(!--)|(pre|script|style)\b)/i.exec(said);
    return m && (m[1] ? '-->' : `</${m[2].toLowerCase()}>`);
  };
  const body = text.replace(frontMatterOf(text)?.[0] ?? '', blank).split('\n').map((line) => {
    if (closing !== null) {
      if (line.toLowerCase().includes(closing)) closing = null;
      return line;
    }
    const mark = /^[ \t>]*(?:[-*+]|\d+[.)])?[ \t]*(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence === null) {
      if (indented(line)) return blank(line);
      if (!mark || (mark[1][0] === '`' && mark[2].includes('`'))) {
        closing = opens(line);
        return line;
      }
      [, fence] = mark;
      return blank(line);
    }
    if (mark && mark[1][0] === fence[0] && mark[1].length >= fence.length && mark[2].trim() === '') fence = null;
    return blank(line);
  }).join('\n');
  return body.replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<(pre|code|script|style)\b[\s\S]*?<\/\1>/gi, blank)
    .replace(/(?<!`)(`+)(?!`)((?:(?!\n[ \t]*\n)[\s\S])*?[^`])\1(?!`)/g, blank);
}

const ADDRESS = /^(?:https?:\/\/|www\.)\S+$/i;
// "here" in English and in each language user-docs-words.mjs has.
const HERE = /^(?:click )?here$|^(?:hier|ici|qui|aqui|aquí)$/i;
const says = (label) => label.replace(/<[^>]*>/g, '').replace(/[*_~]+/g, '').replace(/\s+/g, ' ').trim();
const isPoor = (label) => {
  const text = says(label);
  return ADDRESS.test(text) || HERE.test(text.replace(/[.,:;!]+$/, ''));
};

/**
 * What a check can see is wrong for search in one page: no title, no description of its
 * own, and the lines of pictures without alt text and of links whose text says nothing of
 * where they lead, a bare address or the word "here".
 * @param {string} text
 * @returns {{ title: boolean, description: boolean, pictures: number[], links: number[] }}
 *   `title` and `description` say whether the page has one.
 */
export function pageFindings(text) {
  const matter = frontMatterOf(text)?.[1] ?? '';
  const body = prose(text);
  const lines = (matches) => [...new Set(matches.map((m) => body.slice(0, m.index).split('\n').length))].sort((a, b) => a - b);
  const pictures = [
    ...body.matchAll(/!\[\s*\](?=[([])/g),
    ...[...body.matchAll(/<img\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi)].filter(([tag]) => !/\s:?alt(?=[\s=/>])/i.test(tag)),
  ];
  // A picture's own address, and a reference's definition, are not link text.
  const linked = body.replace(/!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])/g, (m) => 'x'.repeat(m.length))
    .replace(/^[ \t]*\[[^\]]+\]:.*$/gm, blank);
  const links = [
    ...[...linked.matchAll(/\[([^[\]]*)\](?=[([])/g)].filter(([, label]) => isPoor(label)),
    ...[...linked.matchAll(/<a\b(?:"[^"]*"|'[^']*'|[^>"'])*>([\s\S]*?)<\/a>/gi)].filter(([, label]) => isPoor(label)),
  ];
  // What is left once links with a text and tags are gone: an address VitePress links as it stands.
  const loose = linked.replace(/\[[^[\]]*\](?:\([^)]*\)|\[[^\]]*\])/g, blank)
    .replace(/<a\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/a>/gi, blank)
    .replace(/<\/?[a-z][\w-]*(?:\s(?:"[^"]*"|'[^']*'|[^>"'])*)?>/gi, blank);
  links.push(...loose.matchAll(/https?:\/\/[^\s<>]+/gi));
  return {
    // Code in a title is blank by now, which leaves spaces after its "# ".
    title: gives(matter, 'title') || /^ {0,3}#[ \t]+(?:\S|[ \t])|^ {0,3}[^\s>#|-].*\r?\n {0,3}=+[ \t]*\r?$/m.test(body),
    description: gives(matter, 'description'),
    pictures: lines(pictures),
    links: lines(links),
  };
}

/**
 * One line for each kind of thing missing for search, naming every page, and for a
 * picture or a link its line.
 * @param {string} docs The absolute path of `docs/user/`.
 * @param {string[]} pages The project's own page files, relative to it.
 * @param {{ address: string|null, languages: boolean, made?: string[] }} site `made` are the
 *   pages whose text the build writes, so that only their description is the project's.
 */
export function searchWarnings(docs, pages, { address, languages, made = [] }) {
  const found = pages.map((page) => ({
    at: `docs/user/${page}`,
    ...pageFindings(readFileSync(join(docs, page), 'utf8')),
    ...(made.includes(page) ? { title: true, pictures: [], links: [] } : {}),
  }));
  const lacking = (key) => found.filter((p) => !p[key]).map((p) => p.at);
  const places = (key) => found.flatMap((p) => p[key].map((line) => `${p.at}:${line}`));
  const lines = [
    [lacking('title'), 'pages without a title', 'Start each with a "# " heading.'],
    [lacking('description'), 'pages without a description of their own', 'Search results may show it under the title. Add "description:" to each page\'s front matter.'],
    [places('pictures'), 'pictures without alt text', 'Say what each shows, or write <img src="./…" alt=""> for one that is only decoration.'],
    [places('links'), 'links whose text is a bare address or the word "here"', 'Name what each opens, or put an address that is only an example in `code`.'],
  ].filter(([where]) => where.length > 0).map(([where, what, how]) => `${what}: ${where.join(', ')}. ${how}`);
  if (address === null) {
    lines.push(`"userDocs.address" is not set in .tropis/project.json, so search engines get no sitemap${languages ? ' and no links between the languages' : ''}.`);
  }
  return lines.map((line) => `user-docs: warning: ${line}`);
}
