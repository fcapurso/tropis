// Shared machinery: no part of this file is project-owned.
/**
 * Builds the product's user documentation, `docs/user/`, into a versioned site, or opens
 * it on the developer's own machine.
 *
 *   node .tropis/scripts/user-docs.mjs preview [--port <n>]
 *   node .tropis/scripts/user-docs.mjs check
 *   node .tropis/scripts/user-docs.mjs build --out <dir> [--version <major.minor>] [--notes <file>]
 *   node .tropis/scripts/user-docs.mjs publish --out <dir>
 *
 * `preview` serves the pages as the next version, reloading as they change. `build`
 * writes the version's pages to `<dir>/<major.minor>/`. Where that version is the newest
 * published, it writes them again under `<dir>/latest/`, and writes `<dir>/index.html`,
 * which opens `latest/` and previews, when linked, as that home page does. It always
 * writes `<dir>/versions.json`, the published versions, with the languages of each that
 * has several, that every page reads when it opens, so an older version's pages, never rebuilt, still
 * show each newer one in the picker. The version defaults to the release tag on HEAD,
 * `vX.Y.Z`, as `X.Y`. A version is published when its newest release tag's tree holds
 * `docs/user/index.md`. The release notes page is built from the notes file, `RELEASES.md`
 * unless `--notes` names another, without its `## [Unreleased]` section or the
 * `Checked on staging:` lines. `build` refuses a shallow clone: the picker lists every
 * published version from the release tags, so it needs the whole history and its tags.
 *
 * `publish` hands a built `<dir>` to the project's own upload script,
 * `pipeline/docs/publish.sh`, run from the project root with the folder's absolute path
 * and the environment a pipeline stage gets. Uploading is the project's: nothing here
 * names a host. Without the script, or with `publishing` turned off, it says the
 * documentation was built but not published. It refuses a folder
 * built before a newer major.minor was tagged, as when a failed upload is run again later: its
 * version list, and its `latest/` where it has one, are out of date. What it says is also appended to
 * `GITHUB_STEP_SUMMARY` when that is set.
 *
 * The generator, VitePress, is installed into `.tropis/docs-site/node_modules/` the first
 * time it is needed, from that folder's lock file. `.tropis/project.json` may turn the
 * documentation off: `"userDocs": { "off": ["all"] }` builds nothing, and naming
 * `release-notes` leaves the notes page as the project wrote it. `"userDocs": { "root": … }`
 * names the path the site is served under, such as `/tropis/` for a GitHub Pages project
 * site; the default is `/`. `"userDocs": { "description", "image", "address" }` set what a
 * link to the site previews with: the description (also each page's meta description), a
 * picture, as an address or a path under `docs/user/public/`, and the full address of the
 * site's root, ending in `root`, which makes a picture's path absolute. Every page carries
 * Open Graph and Twitter card tags from them, and `build` and `preview` warn on stderr
 * while one is missing. A project's own stylesheet, `docs/user/theme.css`, is loaded
 * after the shipped theme's when it exists.
 *
 * A folder of `docs/user/` named for a language code, such as `nl-NL`, is a language of
 * the site: user-docs-languages.mjs says how. `build` refuses a page that one language
 * has and another lacks, and `preview` warns of it. All three commands that read the pages
 * warn of a translation that git says is older than its page in the default language.
 *
 * For search engines, user-docs-search.mjs gives every page a canonical link to itself in
 * the newest version and links to its other languages, and `latest/` a sitemap. `build` and
 * `preview` warn of a page without a title or a description of its own, a picture without
 * alt text and a link whose text says nothing. `check` prints every warning without
 * building or installing anything, and exits 1 where `build` would refuse the pages.
 *
 * Exit 0 when built, served or published (or when off, or with nothing to publish
 * through, saying so), 1 with one `user-docs:` line on stderr otherwise.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync,
  rmSync, statSync, watch, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  behindTranslations, behindWarnings, copiedStyles, isLanguage, languageWarnings, languageProblems, languagesOf, localesOf, markdownLabels, notesIn,
  notesTitled, pagesUnder, publishedLanguages, readLanguages, sharedFiles,
} from './user-docs-languages.mjs';
import { SecretsError, scriptEnv, warnNoList } from './stage-secrets.mjs';
import { frontMatterOf, searchWarnings, sitemapOf } from './user-docs-search.mjs';

/** What a project may turn off in `.tropis/project.json`, under `userDocs.off`. */
export const PARTS = ['all', 'publishing', 'migration', 'closeout'];

/**
 * The skeleton's pages, in the order the sidebar lists them. A folder is a group of
 * pages; its `index.md` is the group's own page.
 */
export const SKELETON = [
  { name: 'overview', path: 'index.md' },
  { name: 'install', path: 'install.md' },
  { name: 'getting-started', path: 'getting-started.md' },
  { name: 'guides', path: 'guides' },
  { name: 'reference', path: 'reference.md' },
  { name: 'troubleshooting', path: 'troubleshooting.md' },
  { name: 'data-and-security', path: 'data-and-security.md' },
  { name: 'release-notes', path: 'release-notes.md' },
];

const SOURCE = 'docs/user';
const RELEASE_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

class Refusal extends Error {}
const refuse = (message) => { throw new Refusal(`user-docs: ${message}`); };

/**
 * The parts `.tropis/project.json` turns off, from `userDocs.off`: each of `PARTS` or a
 * skeleton page's name. A missing file or key turns nothing off.
 * @param {string|null} text The file's text, or null when it is absent.
 * @returns {{ off: string[] } | { error: string }}
 */
export function settingsOf(text) {
  if (text === null) return { off: [] };
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    return { error: '.tropis/project.json is not valid JSON.' };
  }
  const docs = doc?.userDocs;
  if (docs === undefined) return { off: [] };
  const off = docs?.off;
  if (docs === null || typeof docs !== 'object' || Array.isArray(docs)
    || (off !== undefined && !(Array.isArray(off) && off.every((p) => typeof p === 'string')))) {
    return { error: '"userDocs" in .tropis/project.json must be an object whose "off" is a list of names.' };
  }
  const known = [...PARTS, ...SKELETON.map((p) => p.name)];
  const unknown = (off ?? []).filter((p) => !known.includes(p));
  if (unknown.length) {
    return { error: `"userDocs.off" in .tropis/project.json names ${unknown.map((p) => `"${p}"`).join(', ')}, which is none of: ${known.join(', ')}.` };
  }
  return { off: off ?? [] };
}

const ROOT = /^\/(?:[A-Za-z0-9._~-]+\/)*$/;

/**
 * The path the site is served under, from `userDocs.root`: `/` unless set. It starts and
 * ends with `/`, holds only letters, digits, `.`, `_`, `~`, `-` and `/`, and has no `.`
 * or `..` segment. Text that is not JSON gives `/`: `settingsOf` refuses it.
 * @param {string|null} text The file's text, or null when it is absent.
 * @returns {{ root: string } | { error: string }}
 */
export function rootOf(text) {
  if (text === null) return { root: '/' };
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    return { root: '/' };
  }
  const root = doc?.userDocs?.root;
  if (root === undefined) return { root: '/' };
  if (typeof root !== 'string' || !ROOT.test(root)
    || root.split('/').some((segment) => segment === '.' || segment === '..')) {
    return { error: '"userDocs.root" in .tropis/project.json must be a path such as "/" or "/docs/": it starts and ends with "/".' };
  }
  return { root };
}

const IMAGE_ADDRESS = /^https?:\/\/[^/?#\s]+\S*$/;
const IMAGE_PATH = /^(?:[A-Za-z0-9._~-]+\/)*[A-Za-z0-9._~-]+$/;
const SITE_ADDRESS = /^https?:\/\/[^/?#\s]+\/(?:[^?#\s]*\/)?$/;

/**
 * The link preview's settings, from `userDocs.description`, `userDocs.image` and
 * `userDocs.address`; each is null when unset, and a missing file, missing keys or text
 * that is not JSON (`settingsOf` refuses that) read as all null. The image is an `http://`
 * or `https://` address, or a path under `docs/user/public/` with no leading `/` and no
 * `.` or `..` segment. The address is where the site's root is published, ending in the
 * path `userDocs.root` names.
 * @param {string|null} text The file's text, or null when it is absent.
 * @returns {{ description: string|null, image: string|null, address: string|null } | { error: string }}
 */
export function previewOf(text) {
  const unset = { description: null, image: null, address: null };
  if (text === null) return unset;
  let docs;
  try {
    docs = JSON.parse(text)?.userDocs;
  } catch {
    return unset;
  }
  if (docs === null || typeof docs !== 'object' || Array.isArray(docs)) return unset;
  const where = (key) => `"userDocs.${key}" in .tropis/project.json`;
  const { description, image, address } = docs;
  if (description !== undefined && !(typeof description === 'string' && description.trim())) {
    return { error: `${where('description')} must be a non-empty string: one sentence saying what the product does.` };
  }
  if (image !== undefined && !(typeof image === 'string' && (IMAGE_ADDRESS.test(image)
    || (IMAGE_PATH.test(image) && !image.split('/').some((segment) => segment === '.' || segment === '..'))))) {
    return { error: `${where('image')} must be an http:// or https:// address, or a path under docs/user/public/ such as "preview.png".` };
  }
  if (address !== undefined && !(typeof address === 'string' && SITE_ADDRESS.test(address))) {
    return { error: `${where('address')} must be an http:// or https:// address with a host and a path ending in "/", such as "https://docs.example.com/".` };
  }
  if (address !== undefined) {
    const root = rootOf(text).root ?? '/';
    const path = new URL(address).pathname;
    if (path !== root) {
      return { error: `${where('address')} ends in ${path}, but the site is served under ${root} ("userDocs.root"): the two must name the same path.` };
    }
  }
  return {
    description: description === undefined ? null : description.trim(),
    image: image ?? null,
    address: address ?? null,
  };
}

/** Whether the picture is given as an address rather than as a file under `docs/user/public/`. */
const imageIsAddress = (image) => IMAGE_ADDRESS.test(image);

/**
 * What the build adds to VitePress's configuration for a link preview: the description,
 * which VitePress writes as `<meta name="description">` on every page, and the Open Graph
 * and Twitter card tags, each left out where its value is not set. A picture given as a
 * path is made absolute from the published address and the build's `base`, the version's
 * own folder, where VitePress copies `docs/user/public/`; without the address it has no tag.
 * @param {{ title: string, preview: { description: string|null, image: string|null, address: string|null }, base: string }} site
 * @returns {{ description?: string, head: [string, Record<string, string>][] }}
 */
export function metaOf({ title, preview, base }) {
  const { description, image, address } = preview;
  let picture = null;
  if (image !== null) {
    if (imageIsAddress(image)) picture = image;
    else if (address !== null) picture = new URL(base + image, address).href;
  }
  const og = (property, content) => (content === null ? [] : [['meta', { property, content }]]);
  const twitter = (name, content) => (content === null ? [] : [['meta', { name, content }]]);
  const head = [
    ...og('og:type', 'website'),
    ...og('og:site_name', title),
    ...og('og:title', title),
    ...og('og:description', description),
    ...og('og:image', picture),
    ...twitter('twitter:card', picture === null ? 'summary' : 'summary_large_image'),
    ...twitter('twitter:title', title),
    ...twitter('twitter:description', description),
    ...twitter('twitter:image', picture),
  ];
  return description === null ? { head } : { description, head };
}

/**
 * The line `build` and `preview` print while a link to the documentation would preview
 * without its description or picture, or null when nothing is missing. A picture given
 * as a path must exist under `docs/user/public/`; the address is not needed for one
 * given as an address.
 * @param {{ description: string|null, image: string|null, address: string|null }} preview
 * @param {string} root The project root.
 * @returns {string|null}
 */
export function previewWarning(preview, root) {
  const { description, image, address } = preview;
  const gaps = [];
  if (description === null) gaps.push(['userDocs.description is not set', 'a description']);
  if (image === null) gaps.push(['userDocs.image is not set', 'a picture']);
  if (address === null && (image === null || !imageIsAddress(image))) gaps.push(['userDocs.address is not set', 'a picture']);
  if (image !== null && !imageIsAddress(image) && !existsSync(join(root, SOURCE, 'public', image))) {
    gaps.push([`${SOURCE}/public/${image} does not exist`, 'a picture']);
  }
  if (gaps.length === 0) return null;
  const joined = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
  const lacks = [...new Set(gaps.map(([, lack]) => lack))];
  return `user-docs: warning: ${joined(gaps.map(([gap]) => gap))}, so a link to the documentation previews without ${joined(lacks)}. Set it in .tropis/project.json: "userDocs": { "description": "<one sentence on what the product does>", "image": "<a picture in ${SOURCE}/public/, such as preview.png>", "address": "<where the site is published, such as https://docs.example.com/>" }.`;
}

/**
 * Where a version is built and where `index.html` sends a reader, under the site root:
 * the version's own folder, and `latest/` too when it is the newest.
 * @param {string} root The site root, from `rootOf`.
 * @param {string} version
 * @param {boolean} isLatest
 * @returns {{ builds: [string, string][], redirect: string }} Each build is [VitePress base, folder].
 */
export function sitePaths(root, version, isLatest) {
  const builds = [[`${root}${version}/`, version]];
  if (isLatest) builds.push([`${root}latest/`, 'latest']);
  return { builds, redirect: `${root}latest/` };
}

/**
 * A `<meta>` tag of a built head, from its own line to the first `>` that ends a line:
 * VitePress writes a value's newlines as they are, as a folded front-matter description
 * ends in one, so a tag may run over several.
 */
const META_TAG = /^[ \t]*<meta\s[\s\S]*?>$/gm;

// VitePress 1.6.4, the version templates/docs-site/package.json pins, writes a page's meta
// description unescaped, whether it comes from the settings or the page's front matter, and
// the generator tag right after it: that neighbour ends the value, which may itself hold
// `">`. An upgrade that reorders that head would leave the pattern matching nothing.
const META_DESCRIPTION = /(<meta name="description" content=")([\s\S]*?)(">\s*<meta name="generator" content="VitePress)/;

/**
 * A built page with its meta description escaped as VitePress escapes the title.
 * @param {string} html
 * @returns {string}
 */
export function escapeDescription(html) {
  return html.replace(META_DESCRIPTION, (_, open, value, close) => open + value
    .replace(/&(?![\w#]+;)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;') + close);
}

function escapeDescriptions(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (e.isDirectory()) escapeDescriptions(path);
    else if (e.name.endsWith('.html')) writeIfChanged(path, escapeDescription(readFileSync(path, 'utf8')));
  }
}

/** Whether a link preview reads a tag, whatever the order of its attributes. */
const isPreviewTag = (tag) => /\s(?:name|property)="(?:description"|og:|twitter:)/.test(tag);

/**
 * The page at the site's root: it opens `redirect` at once. Crawlers read it without
 * following that, so it carries the title and preview tags of `home`, the newest
 * version's built home page, copied as written, and names it as canonical.
 * @param {{ home: string, redirect: string, address: string|null }} site
 * @returns {string}
 */
export function rootPage({ home, redirect, address }) {
  const head = home.split('</head>')[0];
  const canonical = address === null ? redirect : new URL('latest/', address).href;
  return [
    '<!doctype html>',
    '<meta charset="utf-8">',
    /<title>[^<]*<\/title>/.exec(head)?.[0] ?? '<title>Documentation</title>',
    ...(head.match(META_TAG) ?? []).filter(isPreviewTag).map((tag) => tag.trim()),
    `<link rel="canonical" href="${canonical}">`,
    `<meta http-equiv="refresh" content="0; url=${redirect}">`,
    `<a href="${redirect}">The documentation for the newest version</a>`,
    '',
  ].join('\n');
}

/**
 * The published versions, newest first, and the newest: each `major.minor` with a
 * release tag whose tree holds the documentation, and the version being built.
 * @param {string[]} tags Every tag name.
 * @param {(tag: string) => boolean} hasDocs Whether that tag's tree holds `docs/user/index.md`.
 * @param {string} version The version being built.
 */
export function publishedVersions(tags, hasDocs, version) {
  const found = new Set([version]);
  for (const tag of tags) {
    const m = RELEASE_TAG.exec(tag);
    if (m && hasDocs(tag)) found.add(`${m[1]}.${m[2]}`);
  }
  const versions = [...found].sort((a, b) => {
    const [x, y] = [a, b].map((v) => v.split('.').map(Number));
    return y[0] - x[0] || y[1] - x[1];
  });
  return { latest: versions[0], versions };
}

/**
 * The release notes as published: without the `## [Unreleased]` section, which holds what
 * no release has shipped, and without the `Checked on staging:` lines /release writes for
 * the maintainer (and `Checked on the release candidate:`, from earlier releases). The line
 * `Checked on staging before release; …` is for the reader too, and stays. The page
 * starts at the first release: of what sits between the title and the first `## ` heading
 * only the first-level title is kept. A file with no first-level heading gets
 * `# Release notes`; one with no `## ` heading left is published whole, there being no
 * release to start at.
 * @param {string} text
 */
export function publishedNotes(text) {
  const out = [];
  let skipping = false;
  let fenced = false;
  for (const line of text.split('\n')) {
    if (!fenced && /^## /.test(line)) skipping = /^## \[?Unreleased\]?(\s|$)/i.test(line);
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    if (skipping) continue;
    if (!fenced && /^Checked on (staging|the release candidate):/.test(line)) continue;
    out.push(line);
  }
  let body = `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
  const lines = body.split('\n');
  let inCode = false;
  let title = null;
  let first = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (!inCode && /^## /.test(lines[i])) { first = i; break; }
    if (/^\s*(```|~~~)/.test(lines[i])) inCode = !inCode;
    else if (!inCode && title === null && /^# /.test(lines[i])) title = lines[i];
  }
  if (first >= 0) body = `${title === null ? '' : `${title}\n\n`}${lines.slice(first).join('\n')}`;
  return /^# /m.test(body) ? body : `# Release notes\n\n${body}`;
}

/**
 * A page shown as written, never read as Vue: everything after its title goes in VitePress's
 * `v-pre` container. VitePress compiles each page as a Vue template and escapes only fenced
 * code, so a `{{ … }}` in inline code or prose — a workflow expression quoted in the release
 * notes, say — is evaluated, and the page fails to render.
 * @param {string} page
 * @returns {string}
 */
export function shownAsWritten(page) {
  const m = /^# .*\n/m.exec(page);
  const head = m ? page.slice(0, m.index + m[0].length) : '';
  const body = page.slice(head.length).trim();
  return `${head}\n::: v-pre\n${body}\n:::\n`;
}

/** A page's title: its first `# ` heading, or its file name. */
export function titleOf(text, file) {
  const m = /^# +(.+?)\s*#*\s*$/m.exec(text.replace(/^---\n[\s\S]*?\n---\n/, ''));
  if (m) return m[1];
  const stem = basename(file, '.md');
  return stem.charAt(0).toUpperCase() + stem.slice(1).replace(/-/g, ' ');
}

const link = (path) => `/${path.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')}`;

/** Whether a folder holds a page at any depth. VitePress's `public/` holds none it lists. */
function holdsPages(dir) {
  return readdirSync(dir, { withFileTypes: true }).some((e) => (e.isDirectory()
    ? !e.name.startsWith('.') && holdsPages(join(dir, e.name))
    : e.name.endsWith('.md')));
}

/**
 * The sidebar, from the pages under `dir`: the skeleton's pages first, in its order,
 * then any other page or folder, by name. A folder holding pages is a group: its
 * `index.md` is the group's link, and its other pages and folders its items, in name
 * order. A folder with no page, such as one of images, and `public/` are left out.
 * @param {string} dir
 * @param {{ prefix?: string, leave?: string[] }} [language] For one language of several:
 *   what every link starts with, such as `/nl-NL`, and the folders at the top of `dir`
 *   that are other languages.
 */
export function sidebarOf(dir, { prefix = '', leave = [] } = {}) {
  const read = (rel) => readFileSync(join(dir, rel), 'utf8');
  const listed = (rel) => readdirSync(join(dir, rel), { withFileTypes: true })
    .filter((e) => !e.name.startsWith('.') && (e.isDirectory()
      ? !(rel === '' && ['public', ...leave].includes(e.name)) && holdsPages(join(dir, rel, e.name))
      : e.name.endsWith('.md')))
    .map((e) => (rel ? `${rel}/${e.name}` : e.name));
  const entry = (rel) => {
    if (statSync(join(dir, rel)).isDirectory()) {
      const inside = listed(rel).sort();
      const index = `${rel}/index.md`;
      const group = {
        text: titleOf(inside.includes(index) ? read(index) : '', rel.split('/').pop()),
        items: inside.filter((p) => p !== index).map(entry),
      };
      if (inside.includes(index)) group.link = prefix + link(index);
      return group;
    }
    return { text: titleOf(read(rel), rel), link: prefix + link(rel) };
  };
  const known = SKELETON.map((p) => p.path);
  const present = listed('');
  const ordered = [
    ...known.filter((p) => present.includes(p)),
    ...present.filter((p) => !known.includes(p)).sort(),
  ];
  return ordered.map(entry);
}

function git(root, ...args) {
  return spawnSync('git', args, { cwd: root, encoding: 'utf8' });
}

const NOT_USER_DOCS_UNDER = /^(docs\/(user|superpowers|verification|backlog-board|history|readme)\/|\.claude\/|\.tropis\/|\.github\/)|(^|\/)node_modules\//;
const NOT_USER_DOCS_FILE = /^(docs\/verification-log\.md|docs\/model-picks\.md|README[^/]*|AGENTS\.md|CLAUDE\.md|RELEASES\.md|CHANGELOG[^/]*|CONTRIBUTING[^/]*|CODE_OF_CONDUCT[^/]*|SECURITY[^/]*|LICENSE[^/]*)$/;
const USER_DOCS_WORDS = /(user|guide|manual|handbook|help|faq|getting[-_ ]?started|tutorial|how[-_]?to|privacy|terms|licen[cs]e|install|troubleshoot|support)/;
const SITE_CONFIG = /(^|\/)(mkdocs\.ya?ml|book\.toml|antora\.yml|antora-playbook\.yml|hugo\.toml|_config\.yml|\.readthedocs\.ya?ml|docusaurus\.config\.[^/]+)$/;
const PUBLISHING_WORKFLOW = /actions\/deploy-pages|actions-gh-pages|gh-pages|mkdocs gh-deploy|docusaurus deploy|readthedocs/i;

/**
 * What a project already has that `docs/user/` is to replace, from its tracked files:
 * `docs`, the pages that look written for the product's users (by path or first heading),
 * and `paths`, the other files that build or publish documentation — a site generator's
 * configuration, or a workflow that deploys pages. Both sorted, relative to `root`.
 * `take-version.mjs` files a backlog item for each, once.
 * @param {string} root
 * @returns {{ docs: string[], paths: string[] }}
 */
export const adoptionFindings = (root) => {
  const r = git(root, 'ls-files', '-z');
  if (r.status !== 0) return { docs: [], paths: [] };
  const files = r.stdout.split('\0').filter(Boolean);
  const textOf = (rel) => {
    try {
      return readFileSync(join(root, rel), 'utf8');
    } catch {
      return '';
    }
  };
  const docs = files.filter((rel) => {
    if (!/\.mdx?$/.test(rel) || NOT_USER_DOCS_UNDER.test(rel) || NOT_USER_DOCS_FILE.test(rel)) return false;
    if (USER_DOCS_WORDS.test(rel.toLowerCase())) return true;
    const heading = /^# +(.+)$/m.exec(textOf(rel));
    return heading !== null && USER_DOCS_WORDS.test(heading[1].toLowerCase());
  });
  const paths = files.filter((rel) => {
    if (rel.startsWith('.tropis/')) return false;
    if (SITE_CONFIG.test(rel)) return true;
    if (/(^|\/)docs\/conf\.py$/.test(rel)) return true;
    if (/(^|\/)\.vitepress\/config\.[^/]+$/.test(rel)) return true;
    const workflow = /^\.github\/workflows\/([^/]+)$/.exec(rel);
    return workflow !== null && !workflow[1].startsWith('tropis-') && PUBLISHING_WORKFLOW.test(textOf(rel));
  });
  return { docs: docs.sort(), paths: paths.sort() };
};

/** `X.Y` from the release tag on HEAD, or null. */
function versionAtHead(root) {
  const r = git(root, 'tag', '--points-at', 'HEAD');
  const tag = (r.stdout ?? '').split('\n').find((t) => RELEASE_TAG.test(t));
  if (!tag) return null;
  const m = RELEASE_TAG.exec(tag);
  return `${m[1]}.${m[2]}`;
}

function siteTitle(root, settingsText) {
  try {
    const name = JSON.parse(settingsText ?? 'null')?.name;
    if (typeof name === 'string' && name.trim()) return name.trim();
  } catch { /* the name falls back to the folder's */ }
  return basename(root);
}

/** Installs the generator from `.tropis/docs-site/package-lock.json` when it is missing. */
function install(site) {
  if (!existsSync(join(site, 'package.json'))) refuse(`${site} is missing. Update Tropis to get the documentation site.`);
  if (existsSync(join(site, 'node_modules/vitepress/package.json'))) return;
  process.stderr.write('user-docs: installing the site generator into .tropis/docs-site/node_modules (once)\n');
  const r = spawnSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: site, stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) refuse('npm ci in .tropis/docs-site failed: see above.');
}

/**
 * A scratch folder VitePress builds from: `src/`, a copy of the pages with the release
 * notes page made from the notes file, and `.vitepress/`, the configuration and the
 * shipped theme. Each call brings it up to date, writing only what changed, so a running
 * preview reloads a page rather than restarting for every save.
 */
export function stage({ root, site, work, version, base, siteRoot, title, notes, off, preview = { description: null, image: null, address: null }, languages = { code: 'en-US', set: false, labels: {}, others: [] } }) {
  const src = join(work, 'src');
  const docs = join(root, SOURCE);
  const codes = languages.others.map((l) => l.code);
  const made = !off.includes('release-notes') && existsSync(notes)
    ? shownAsWritten(publishedNotes(readFileSync(notes, 'utf8'))) : null;
  const added = {};
  for (const [path, from] of Object.entries(sharedFiles(docs, codes))) added[path] = { copy: join(docs, from) };
  if (made !== null) added['release-notes.md'] = notesTitled(made, languages.labels.releaseNotes);
  for (const { code, labels } of languages.others) {
    const page = `${code}/release-notes.md`;
    if (made !== null) added[page] = notesIn(made, labels.releaseNotes, languages.code);
    // Before there is a notes file, a language without the page shows the default's.
    else if (!off.includes('release-notes') && !existsSync(join(docs, page)) && existsSync(join(docs, 'release-notes.md'))) {
      added[page] = { copy: join(docs, 'release-notes.md') };
    }
  }
  // The page is made from the notes file; its front matter stays the project's own.
  for (const page of made === null ? [] : ['release-notes.md', ...codes.map((code) => `${code}/release-notes.md`)]) {
    const own = existsSync(join(docs, page)) ? frontMatterOf(readFileSync(join(docs, page), 'utf8')) : null;
    if (own) added[page] = `---\n${own[1]}---\n\n${added[page]}`;
  }
  mirror(docs, src, added);
  const locales = localesOf(languages, (code) => {
    const { description } = languages.others.find((l) => l.code === code);
    const image = preview.image !== null && existsSync(join(docs, code, 'public', preview.image))
      ? `${code}/${preview.image}` : preview.image;
    return {
      ...metaOf({ title, preview: { ...preview, image, description: description ?? preview.description }, base }),
      sidebar: sidebarOf(join(src, code), { prefix: `/${code}` }),
    };
  });
  const markdown = markdownLabels(languages.labels);
  const modules = join(site, 'node_modules');
  const config = {
    title,
    ...metaOf({ title, preview, base }),
    ...locales.site,
    base,
    srcDir: src,
    cleanUrls: false,
    ...sitemapOf(preview.address, base.slice(siteRoot.length, -1)),
    ...(markdown === null ? {} : { markdown }),
    // The pages are outside the generator's folder, so Vue is named where it is installed.
    vite: {
      resolve: {
        alias: {
          'vue/server-renderer': join(modules, 'vue/server-renderer'),
          vue: join(modules, 'vue'),
        },
      },
    },
    themeConfig: {
      tropisVersion: version,
      // The theme prefixes every path from the site's root with it: versions.json, the picker, latest/.
      tropisRoot: siteRoot,
      search: { provider: 'local', ...locales.search },
      sidebar: sidebarOf(src, { leave: codes }),
      outline: 'deep',
      ...locales.theme,
    },
  };
  mkdirSync(join(work, '.vitepress/theme'), { recursive: true });
  const search = { siteRoot, address: preview.address, language: languages.code, others: codes };
  writeIfChanged(join(work, '.vitepress/config.mjs'), configText(config, search));
  const copied = copiedStyles(languages);
  if (copied !== null) writeIfChanged(join(work, '.vitepress/theme/words.css'), copied);
  const stylesheet = existsSync(join(src, THEME_CSS)) ? join(src, THEME_CSS) : null;
  writeIfChanged(join(work, '.vitepress/theme/index.mjs'), themeEntry(join(site, 'theme/index.mjs'), stylesheet, copied === null ? null : './words.css'));
}

/**
 * VitePress's configuration file: the settings, and its `transformPageData` hook from
 * user-docs-search.mjs, imported by address because the file is in a scratch folder.
 */
const configText = (settings, search) => [
  `import { pageHook } from ${JSON.stringify(new URL('./user-docs-search.mjs', import.meta.url).href)};`,
  `const settings = ${JSON.stringify(settings, null, 2)};`,
  `export default { ...settings, transformPageData: pageHook(${JSON.stringify(search)}) };`,
  '',
].join('\n');

/** The project's own stylesheet, beside its pages. */
const THEME_CSS = 'theme.css';

/**
 * The theme entry the build writes: the shipped theme re-exported, and the project's
 * stylesheet imported first when there is one. The stylesheet is imported from the copy
 * of `docs/user/` under the scratch folder, which a preview re-mirrors and Vite reloads.
 * @param {string} sharedTheme Absolute path of the shipped theme's entry.
 * @param {string|null} stylesheet Absolute path of the staged `theme.css`, or null.
 * @param {string|null} words The stylesheet of `copiedStyles`, after the shipped theme's, or null.
 */
export function themeEntry(sharedTheme, stylesheet, words = null) {
  const reexport = `export { default } from ${JSON.stringify(sharedTheme)};\n${words === null ? '' : `import ${JSON.stringify(words)};\n`}`;
  return stylesheet === null ? reexport : `import ${JSON.stringify(stylesheet)};\n${reexport}`;
}

/**
 * A new folder under the temporary one, by its real path. On a Mac the temporary folder
 * is reached through a link, and VitePress resolves each page's real path: given the
 * link's path as `srcDir`, it finds every page outside it and reports their links dead.
 */
const scratchFolder = () => realpathSync(mkdtempSync(join(tmpdir(), 'tropis-docs-')));

function writeIfChanged(path, text) {
  if (existsSync(path) && readFileSync(path, 'utf8') === text) return;
  writeFileSync(path, text);
}

/**
 * Makes `to` hold what `from` holds, with `made` written over it, each relative path's
 * text or, as `{ copy }`, the absolute path of the file it is a copy of:
 * changed files are written, removed ones deleted, unchanged ones left alone.
 */
function mirror(from, to, made) {
  const want = new Map();
  const walk = (rel) => {
    for (const e of readdirSync(join(from, rel), { withFileTypes: true })) {
      const path = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path);
      else want.set(path, null);
    }
  };
  walk('');
  for (const path of Object.keys(made)) want.set(path, made[path]);
  const have = [];
  const seen = (rel) => {
    if (!existsSync(join(to, rel))) return;
    for (const e of readdirSync(join(to, rel), { withFileTypes: true })) {
      const path = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) seen(path);
      else have.push(path);
    }
  };
  seen('');
  for (const path of have) if (!want.has(path)) rmSync(join(to, path));
  for (const [path, text] of want) {
    const target = join(to, path);
    mkdirSync(dirname(target), { recursive: true });
    const bytes = typeof text === 'string' ? Buffer.from(text) : readFileSync(text?.copy ?? join(from, path));
    if (existsSync(target) && readFileSync(target).equals(bytes)) continue;
    writeFileSync(target, bytes);
  }
}

const generator = (site) => join(site, 'node_modules/vitepress/bin/vitepress.js');

function vitepress(site, work, args, stdio = 'inherit') {
  return spawnSync(process.execPath, [generator(site), ...args], { cwd: work, stdio });
}

function option(args, name) {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  if (i + 1 >= args.length || args[i + 1].startsWith('--')) refuse(`${name} needs a value.`);
  return args[i + 1];
}

const releaseTags = (root) => (git(root, 'tag', '--list', 'v*').stdout ?? '').split('\n').filter(Boolean);
const docsAt = (root, tag) => git(root, 'cat-file', '-e', `${tag}^{tree}:${SOURCE}/index.md`).status === 0;

/** The newest version a built folder's versions.json names. */
function newestIn(path) {
  let latest;
  try {
    latest = JSON.parse(readFileSync(path, 'utf8'))?.latest;
  } catch { /* refused below */ }
  if (typeof latest !== 'string' || !VERSION.test(latest)) refuse(`${path} names no newest version: build the documentation again.`);
  return latest;
}

/** The environment for `pipeline/docs/publish.sh`: the secrets the project lists for `docs`. */
function publishEnv(root) {
  try {
    return scriptEnv(root, 'docs');
  } catch (e) {
    if (e instanceof SecretsError) refuse(`${e.message}.`);
    throw e;
  }
}

/** Prints a line saying what happened, and appends it to the job summary where there is one. */
function report(line) {
  process.stdout.write(`${line}\n`);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) appendFileSync(summary, `${line}\n\n`);
}

const OFF_LINE = 'user-docs: the user documentation is off ("userDocs": { "off": ["all"] } in .tropis/project.json), so nothing was built.';
const PUBLISH_SCRIPT = 'pipeline/docs/publish.sh';

/** `publish --out <dir>`: hands the built folder to the project's upload script. */
function publish(root, args, off) {
  if (off.includes('publishing')) {
    report('user-docs: publishing is off ("userDocs": { "off": ["publishing"] } in .tropis/project.json): the documentation was built but not published.');
    return 0;
  }
  const out = option(args, '--out');
  if (!out) refuse('publish needs --out <dir>.');
  const dest = resolve(root, out);
  if (!existsSync(join(dest, 'versions.json'))) refuse(`${dest} holds no versions.json: build the documentation into it first.`);
  if (!existsSync(join(root, PUBLISH_SCRIPT))) {
    report(`user-docs: the documentation was built but not published: this project has no ${PUBLISH_SCRIPT}. Add one that uploads the folder it is given to your host, keeping every earlier version's folder there.`);
    return 0;
  }
  const built = newestIn(join(dest, 'versions.json'));
  const { latest } = publishedVersions(releaseTags(root), (tag) => docsAt(root, tag), built);
  if (latest !== built) {
    refuse(`this documentation was built while ${built} was the newest version, and ${latest} has been released since: publishing it would name ${built} as the newest again. Build it again; on GitHub, re-run the job build, and publishing follows it.`);
  }
  warnNoList(root);
  const env = publishEnv(root);
  const r = spawnSync('bash', [PUBLISH_SCRIPT, dest], { cwd: root, env, stdio: 'inherit' });
  if (r.status !== 0) {
    const line = `user-docs: ${PUBLISH_SCRIPT} exited ${r.status ?? r.signal}, so the documentation was not published.`;
    const summary = process.env.GITHUB_STEP_SUMMARY;
    if (summary) appendFileSync(summary, `${line}\n\n`);
    throw new Refusal(line);
  }
  const dirs = readdirSync(dest, { withFileTypes: true })
    .filter((e) => e.isDirectory() && (VERSION.test(e.name) || e.name === 'latest'))
    .map((e) => `${e.name}/`)
    .sort();
  report(`user-docs: published ${dirs.join(', ')} through ${PUBLISH_SCRIPT}.`);
  return 0;
}

/** The pages no language has to hold: the release notes, unless the project writes them itself. */
const exemptPages = (off) => (off.includes('release-notes') ? [] : ['release-notes.md']);

/**
 * What a build would refuse about the languages of the project's documentation, for the
 * installed guard that says so on a pull request. Empty where the documentation is off, or
 * is no site of ours: no page directly in the folder, as where every language has a folder
 * of its own, or no home page in any language. Settings that are wrong for another reason
 * are left to the build.
 * @param {string} root The project root.
 * @returns {string[]}
 */
export function languageRefusals(root) {
  const docs = join(root, SOURCE);
  const path = join(root, '.tropis/project.json');
  const text = existsSync(path) ? readFileSync(path, 'utf8') : null;
  const { off = [] } = settingsOf(text);
  if (off.includes('all') || !existsSync(docs)) return [];
  const codes = languagesOf(docs);
  if (pagesUnder(docs, codes).length === 0) return [];
  if (!['', ...codes].some((code) => existsSync(join(docs, code, 'index.md')))) return [];
  const languages = readLanguages(docs, text);
  if (languages.error) return [languages.error];
  return languageProblems(docs, languages.others.map((l) => l.code), exemptPages(off));
}

/**
 * Runs the command. Returns the exit status, or for `preview` a promise of it: the
 * server runs as a child while this process watches the pages, which a blocking wait
 * would stop.
 */
export function main(argv, root) {
  const [command, ...args] = argv;
  if (!['build', 'preview', 'check', 'publish'].includes(command)) {
    refuse('usage: user-docs.mjs preview [--port <n>] | check | build --out <dir> [--version <major.minor>] [--notes <file>] | publish --out <dir>');
  }
  const settingsPath = join(root, '.tropis/project.json');
  const settingsText = existsSync(settingsPath) ? readFileSync(settingsPath, 'utf8') : null;
  const settings = settingsOf(settingsText);
  if (settings.error) refuse(settings.error);
  const siteRoot = rootOf(settingsText);
  if (siteRoot.error) refuse(siteRoot.error);
  const preview = previewOf(settingsText);
  if (preview.error) refuse(preview.error);
  if (settings.off.includes('all')) {
    if (command === 'publish') report(OFF_LINE);
    else process.stdout.write(`${OFF_LINE}\n`);
    return 0;
  }
  if (command === 'publish') return publish(root, args, settings.off);
  if (!existsSync(join(root, SOURCE, 'index.md'))) refuse(`${SOURCE}/index.md is missing: the documentation starts there.`);
  const site = join(root, '.tropis/docs-site');
  const notes = resolve(root, option(args, '--notes') ?? 'RELEASES.md');
  const title = siteTitle(root, settingsText);
  const docs = join(root, SOURCE);
  const languages = readLanguages(docs, settingsText);
  if (languages.error) refuse(languages.error);
  const made = settings.off.includes('release-notes') || !existsSync(notes) ? []
    : ['', ...languages.others.map((l) => `${l.code}/`)].map((folder) => `${folder}release-notes.md`);
  const codes = languages.others.map((l) => l.code);
  const exempt = exemptPages(settings.off);
  const warnings = [
    previewWarning(preview, root),
    ...languageWarnings(docs, languages),
    ...behindWarnings(behindTranslations(root, codes, made.length ? ['release-notes.md'] : [])),
    ...searchWarnings(docs, pagesUnder(docs), { address: preview.address, languages: languages.others.length > 0, made }),
  ].filter(Boolean);
  const problems = languageProblems(docs, codes, exempt);
  if (command === 'check') {
    for (const warning of warnings) process.stdout.write(`${warning}\n`);
    if (problems.length) refuse(problems.join(' And '));
    if (warnings.length === 0) process.stdout.write('user-docs: nothing to warn of.\n');
    return 0;
  }
  if (problems.length && command === 'build') refuse(problems.join(' And '));
  warnings.push(...problems.map((line) => `user-docs: warning: ${line} A build refuses this.`));
  for (const warning of warnings) process.stderr.write(`${warning}\n`);

  if (command === 'preview') {
    const port = option(args, '--port') ?? '5173';
    install(site);
    const work = scratchFolder();
    // Read again each time: a language's folder or labels may be what changed.
    const again = () => {
      const now = readLanguages(docs, settingsText);
      if (now.error) refuse(now.error);
      stage({ root, site, work, version: 'next', base: '/', siteRoot: '/', title, notes, off: settings.off, preview: { ...preview, address: null }, languages: now });
    };
    again();
    // The copy follows the pages: each change is copied again, and VitePress reloads it.
    // A page that vanishes mid-copy, as an editor's temporary file does, is copied on
    // the next change rather than ending the preview.
    let timer = null;
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try { again(); } catch (e) { process.stderr.write(`user-docs: ${e.message.replace(/^user-docs: /, '')}\n`); }
      }, 100);
    };
    const watchers = [watch(join(root, SOURCE), { recursive: true }, later)];
    if (existsSync(notes)) watchers.push(watch(notes, later));
    process.stdout.write('user-docs: the next version, from docs/user/. Stop with Ctrl-C.\n');
    const child = spawn(process.execPath, [generator(site), 'dev', '.', '--port', port], { cwd: work, stdio: 'inherit' });
    // Stopped by a signal sent to this process alone, the server stops too; once it has,
    // nothing holds this process open.
    const forward = (signal) => child.kill(signal);
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, forward);
    return new Promise((done) => {
      child.on('exit', (code) => {
        clearTimeout(timer);
        for (const w of watchers) w.close();
        for (const signal of ['SIGINT', 'SIGTERM']) process.off(signal, forward);
        rmSync(work, { recursive: true, force: true });
        done(code ?? 0);
      });
    });
  }

  const out = option(args, '--out');
  if (!out) refuse('build needs --out <dir>.');
  const version = option(args, '--version') ?? versionAtHead(root);
  if (!version) refuse('build needs --version <major.minor>, or a release tag vX.Y.Z on HEAD.');
  if (!VERSION.test(version)) refuse(`--version ${version} is not a version like 1.4: one is major.minor.`);
  if ((git(root, 'rev-parse', '--is-shallow-repository').stdout ?? '').trim() === 'true') {
    refuse('this is a shallow clone, and the build needs the repository\'s whole history and tags: the version picker lists every published version from the release tags. In GitHub Actions, give actions/checkout fetch-depth: 0.');
  }
  // Under GitHub Actions each warning is also an annotation, so the release run shows it.
  if (process.env.GITHUB_ACTIONS === 'true') for (const warning of warnings) process.stdout.write(`::warning::${warning}\n`);
  install(site);
  const tags = releaseTags(root);
  const hasDocs = (tag) => docsAt(root, tag);
  const published = publishedVersions(tags, hasDocs, version);
  const languagesAt = (tag) => (!hasDocs(tag) ? null
    : (git(root, 'ls-tree', '-d', '--name-only', `${tag}:${SOURCE}`).stdout ?? '').split('\n').filter((name) => isLanguage(name)
      && git(root, 'cat-file', '-e', `${tag}^{tree}:${SOURCE}/${name}/index.md`).status === 0));
  const spoken = publishedLanguages(published.versions.filter((v) => v !== version), tags, languagesAt);
  if (languages.others.length) spoken[version] = languages.others.map((l) => l.code);
  if (Object.keys(spoken).length) published.languages = spoken;
  const dest = resolve(out);
  const work = scratchFolder();
  const { builds, redirect } = sitePaths(siteRoot.root, version, published.latest === version);
  try {
    for (const [base, dir] of builds) {
      stage({ root, site, work, version, base, siteRoot: siteRoot.root, title, notes, off: settings.off, preview, languages });
      rmSync(join(dest, dir), { recursive: true, force: true });
      const r = vitepress(site, work, ['build', '.', '--outDir', join(dest, dir)], ['ignore', 'ignore', 'inherit']);
      if (r.status !== 0) refuse(`VitePress could not build ${dir}: see above.`);
      escapeDescriptions(join(dest, dir));
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  writeFileSync(join(dest, 'versions.json'), `${JSON.stringify(published, null, 2)}\n`);
  if (published.latest === version) {
    const home = join(dest, 'latest/index.html');
    writeFileSync(join(dest, 'index.html'), rootPage({
      home: existsSync(home) ? readFileSync(home, 'utf8') : '', redirect, address: preview.address,
    }));
  }
  const where = published.latest === version
    ? `${version}/ and latest/`
    : `${version}/ only: ${published.latest} is newer, so latest/ stays on it`;
  if (published.latest === version && preview.address !== null) {
    process.stdout.write(`user-docs: the sitemap for search engines will be at ${preview.address}latest/sitemap.xml. Give them that address once, in their webmaster tools or in the robots.txt at the root of your domain.\n`);
  }
  process.stdout.write(`user-docs: built version ${version} into ${dest}: ${where}, and versions.json (${published.versions.join(', ')}). Upload the folder without removing other versions.\n`);
  return 0;
}

const ranDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (ranDirectly) {
  // .tropis/scripts/, two levels below the project root.
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  try {
    process.exitCode = await main(process.argv.slice(2), root);
  } catch (e) {
    if (!(e instanceof Refusal)) throw e;
    process.stderr.write(`${e.message}\n`);
    process.exitCode = 1;
  }
}
