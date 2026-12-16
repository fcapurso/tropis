// Shared machinery: no part of this file is project-owned.
/**
 * Builds the product's user documentation, `docs/user/`, into a versioned site, or opens
 * it on the developer's own machine.
 *
 *   node .tropis/scripts/user-docs.mjs preview [--port <n>]
 *   node .tropis/scripts/user-docs.mjs build --out <dir> [--version <major.minor>] [--notes <file>]
 *   node .tropis/scripts/user-docs.mjs publish --out <dir>
 *
 * `preview` serves the pages as the next version, reloading as they change. `build`
 * writes the version's pages to `<dir>/<major.minor>/`. Where that version is the newest
 * published, it writes them again under `<dir>/latest/`, and writes `<dir>/index.html`,
 * which opens `latest/`. It always writes `<dir>/versions.json`, the published versions
 * that every page reads when it opens, so an older version's pages, never rebuilt, still
 * show each newer one in the picker. The version defaults to the release tag on HEAD,
 * `vX.Y.Z`, as `X.Y`. A version is published when its newest release tag's tree holds
 * `docs/user/index.md`. The release notes page is built from the notes file, `RELEASES.md`
 * unless `--notes` names another, without its `## [Unreleased]` section or the
 * `Checked on staging` lines. `build` refuses a shallow clone: the picker lists every
 * published version from the release tags, so it needs the whole history and its tags.
 *
 * `publish` hands a built `<dir>` to the project's own upload script,
 * `pipeline/docs/publish.sh`, run from the project root with the folder's absolute path
 * and the environment a pipeline stage gets. Uploading is the project's: nothing here
 * names a host. Without the script, or with `publishing` turned off, it says the
 * documentation was built but not published. What it says is also appended to
 * `GITHUB_STEP_SUMMARY` when that is set.
 *
 * The generator, VitePress, is installed into `.tropis/docs-site/node_modules/` the first
 * time it is needed, from that folder's lock file. `.tropis/project.json` may turn the
 * documentation off: `"userDocs": { "off": ["all"] }` builds nothing, and naming
 * `release-notes` leaves the notes page as the project wrote it. `"userDocs": { "root": … }`
 * names the path the site is served under, such as `/tropis/` for a GitHub Pages project
 * site; the default is `/`.
 *
 * Exit 0 when built, served or published (or when off, or with nothing to publish
 * through, saying so), 1 with one `user-docs:` line on stderr otherwise.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync,
  watch, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** What a project may turn off in `.tropis/project.json`, under `userDocs.off`. */
export const PARTS = ['all', 'publishing', 'migration', 'closeout'];

/**
 * The skeleton's pages, in the order the sidebar lists them. A folder is a group of
 * pages; its `index.md` is the group's own page.
 */
export const SKELETON = [
  { name: 'overview', path: 'index.md' },
  { name: 'getting-started', path: 'getting-started.md' },
  { name: 'install', path: 'install.md' },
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
 * the maintainer (and `Checked on the release candidate:`, from earlier releases). A file
 * with no first-level heading gets `# Release notes`.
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
  const body = `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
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
 */
export function sidebarOf(dir) {
  const read = (rel) => readFileSync(join(dir, rel), 'utf8');
  const listed = (rel) => readdirSync(join(dir, rel), { withFileTypes: true })
    .filter((e) => !e.name.startsWith('.') && (e.isDirectory()
      ? !(rel === '' && e.name === 'public') && holdsPages(join(dir, rel, e.name))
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
      if (inside.includes(index)) group.link = link(index);
      return group;
    }
    return { text: titleOf(read(rel), rel), link: link(rel) };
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

const NOT_USER_DOCS_UNDER = /^(docs\/(user|superpowers|verification|backlog-board|history|readme)\/|\.claude\/|\.cursor\/|\.tropis\/|\.github\/)|(^|\/)node_modules\//;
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
function stage({ root, site, work, version, base, siteRoot, title, notes, off }) {
  const src = join(work, 'src');
  const made = !off.includes('release-notes') && existsSync(notes)
    ? shownAsWritten(publishedNotes(readFileSync(notes, 'utf8'))) : null;
  mirror(join(root, SOURCE), src, made === null ? {} : { 'release-notes.md': made });
  const modules = join(site, 'node_modules');
  const config = {
    title,
    base,
    srcDir: src,
    cleanUrls: false,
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
      search: { provider: 'local' },
      sidebar: sidebarOf(src),
      outline: 'deep',
    },
  };
  mkdirSync(join(work, '.vitepress/theme'), { recursive: true });
  writeIfChanged(join(work, '.vitepress/config.mjs'), `export default ${JSON.stringify(config, null, 2)};\n`);
  writeIfChanged(join(work, '.vitepress/theme/index.mjs'), `export { default } from ${JSON.stringify(join(site, 'theme/index.mjs'))};\n`);
}

function writeIfChanged(path, text) {
  if (existsSync(path) && readFileSync(path, 'utf8') === text) return;
  writeFileSync(path, text);
}

/**
 * Makes `to` hold what `from` holds, with `made` (relative path to text) written over it:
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
    const bytes = text === null ? readFileSync(join(from, path)) : Buffer.from(text);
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

/**
 * The environment for `pipeline/docs/publish.sh`: the JSON object in `TROPIS_SECRETS`
 * supplies the variables not already set, and the payload itself is not passed on.
 * The twin of `stageEnv` in pipeline.mjs, which cannot be imported: it runs its CLI on
 * import. Change the two together.
 */
function publishEnv() {
  const env = { ...process.env };
  const raw = env.TROPIS_SECRETS;
  delete env.TROPIS_SECRETS;
  if (raw === undefined) return env;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    refuse('TROPIS_SECRETS is not a JSON object.');
  }
  for (const [key, value] of Object.entries(parsed)) {
    if (key === 'TROPIS_SECRETS' || env[key] !== undefined || value == null) continue;
    env[key] = String(value);
  }
  return env;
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
  const env = publishEnv();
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

/**
 * Runs the command. Returns the exit status, or for `preview` a promise of it: the
 * server runs as a child while this process watches the pages, which a blocking wait
 * would stop.
 */
export function main(argv, root) {
  const [command, ...args] = argv;
  if (!['build', 'preview', 'publish'].includes(command)) {
    refuse('usage: user-docs.mjs preview [--port <n>] | build --out <dir> [--version <major.minor>] [--notes <file>] | publish --out <dir>');
  }
  const settingsPath = join(root, '.tropis/project.json');
  const settingsText = existsSync(settingsPath) ? readFileSync(settingsPath, 'utf8') : null;
  const settings = settingsOf(settingsText);
  if (settings.error) refuse(settings.error);
  const siteRoot = rootOf(settingsText);
  if (siteRoot.error) refuse(siteRoot.error);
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

  if (command === 'preview') {
    const port = option(args, '--port') ?? '5173';
    install(site);
    const work = mkdtempSync(join(tmpdir(), 'tropis-docs-'));
    const again = () => stage({ root, site, work, version: 'next', base: '/', siteRoot: '/', title, notes, off: settings.off });
    again();
    // The copy follows the pages: each change is copied again, and VitePress reloads it.
    // A page that vanishes mid-copy, as an editor's temporary file does, is copied on
    // the next change rather than ending the preview.
    let timer = null;
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try { again(); } catch (e) { process.stderr.write(`user-docs: ${e.message}\n`); }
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
  install(site);
  const tags = (git(root, 'tag', '--list', 'v*').stdout ?? '').split('\n').filter(Boolean);
  const hasDocs = (tag) => git(root, 'cat-file', '-e', `${tag}^{tree}:${SOURCE}/index.md`).status === 0;
  const published = publishedVersions(tags, hasDocs, version);
  const dest = resolve(out);
  const work = mkdtempSync(join(tmpdir(), 'tropis-docs-'));
  const { builds, redirect } = sitePaths(siteRoot.root, version, published.latest === version);
  try {
    for (const [base, dir] of builds) {
      stage({ root, site, work, version, base, siteRoot: siteRoot.root, title, notes, off: settings.off });
      rmSync(join(dest, dir), { recursive: true, force: true });
      const r = vitepress(site, work, ['build', '.', '--outDir', join(dest, dir)], ['ignore', 'ignore', 'inherit']);
      if (r.status !== 0) refuse(`VitePress could not build ${dir}: see above.`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  writeFileSync(join(dest, 'versions.json'), `${JSON.stringify(published, null, 2)}\n`);
  if (published.latest === version) {
    writeFileSync(join(dest, 'index.html'), `<!doctype html>\n<meta charset="utf-8">\n<title>Documentation</title>\n<meta http-equiv="refresh" content="0; url=${redirect}">\n<a href="${redirect}">The documentation for the newest version</a>\n`);
  }
  const where = published.latest === version
    ? `${version}/ and latest/`
    : `${version}/ only: ${published.latest} is newer, so latest/ stays on it`;
  process.stdout.write(`user-docs: built version ${version} into ${dest}: ${where}, and versions.json (${published.versions.join(', ')}). Upload the folder without removing other versions.\n`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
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
