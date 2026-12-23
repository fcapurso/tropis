// Tropis's file, replaced on update. Used by the build only for a site in several
// languages.
import { existsSync, statSync } from 'node:fs';
import { posix } from 'node:path';

const isFile = (path) => existsSync(path) && statSync(path).isFile();
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\?|$)/i;

/**
 * Where an address in a page leads for the page's language. One starting with `/` opens
 * the language's own file or page where there is one, so a translated page keeps the
 * addresses of the page it translates. A relative one that leaves the language's folder
 * for a shared picture opens the language's replacement of it; a relative one to a page
 * is left alone, as the way to link another language on purpose.
 * @param {string} address
 * @param {string} page The page's path under `src`, such as `nl-NL/guides/index.md`.
 * @param {{ src: string, languages: string[] }} site The folder the pages are built from,
 *   and the languages with a folder there.
 * @returns {string}
 */
export function addressIn(address, page, { src, languages }) {
  const language = page.split('/')[0];
  if (!languages.includes(language) || EXTERNAL.test(address)) return address;
  const [, path, rest] = /^([^?#]*)(.*)$/s.exec(address);
  let plain;
  try {
    plain = decodeURI(path);
  } catch {
    return address;
  }
  if (path.startsWith('/')) {
    if (languages.includes(plain.split('/')[1])) return address;
    const own = `${src}/${language}${plain}`;
    const there = isFile(`${src}/public/${language}${plain}`) || isFile(own)
      || (plain.endsWith('/') ? isFile(`${own}index.md`) : isFile(`${own.replace(/\.html$/, '')}.md`));
    return there ? `/${language}${path}${rest}` : address;
  }
  const from = posix.dirname(page);
  const target = posix.join(from, plain);
  if (target.startsWith('../') || target.endsWith('.md') || [language, ...languages].includes(target.split('/')[0])) return address;
  if (!isFile(`${src}/${language}/${target}`)) return address;
  const own = posix.relative(from, `${language}/${target}`);
  return `${encodeURI(own.startsWith('.') ? own : `./${own}`)}${rest}`;
}

// A quoted value may hold a > or a <.
const TAG = /<[a-z](?:"[^"]*"|'[^']*'|[^<>"'])*>/gi;
const ATTRIBUTE = /(\s(src|srcset|poster|href)=)(["'])(.*?)\3/gs;

const attributeIn = (name, value, page, site) => (name === 'srcset'
  ? value.split(',').map((one) => one.replace(/^(\s*)(\S+)/, (_, space, address) => space + addressIn(address, page, site))).join(',')
  : addressIn(value, page, site));
const htmlIn = (html, page, site) => html.replace(TAG, (tag) => tag.replace(ATTRIBUTE,
  (_, start, name, quote, value) => `${start}${quote}${attributeIn(name, value, page, site)}${quote}`));

const ADDRESS_KEYS = ['link', 'href', 'src', 'light', 'dark', 'image', 'icon'];

/**
 * Applies `addressIn` to the addresses in a page's front matter, such as a home page's
 * `hero.image` and the links of its buttons. A text that starts with `/` stays.
 * @param {{ relativePath: string, frontmatter: object }} page As VitePress's `transformPageData` gets it.
 */
export function languageFrontMatter(page, site) {
  const visit = (value, key) => {
    if (typeof value === 'string') return ADDRESS_KEYS.includes(key) && value.startsWith('/') ? addressIn(value, page.relativePath, site) : value;
    if (Array.isArray(value)) return value.map((one) => visit(one));
    if (value === null || typeof value !== 'object' || value instanceof Date) return value;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, visit(v, k)]));
  };
  return { frontmatter: visit(page.frontmatter) };
}

/** The markdown-it plugin that applies `addressIn` to links, pictures and HTML tags. */
export function languagePaths(md, site) {
  md.core.ruler.push('tropis-language-paths', (state) => {
    const page = state.env?.relativePath;
    if (!page) return;
    const visit = (tokens) => {
      for (const token of tokens) {
        for (const name of ['src', 'href']) {
          const value = token.attrGet(name);
          if (value !== null) token.attrSet(name, addressIn(value, page, site));
        }
        if (token.type === 'html_block' || token.type === 'html_inline') {
          token.content = htmlIn(token.content, page, site);
        }
        if (token.children) visit(token.children);
      }
    };
    visit(state.tokens);
  });
}
