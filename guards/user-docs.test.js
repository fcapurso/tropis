// Level: unit
/**
 * The product's user documentation: the skeleton setup writes into docs/user/, and what
 * scripts/user-docs.mjs decides before VitePress runs — the settings, the published
 * versions, the release notes as published, the sidebar, how `publish` hands a built
 * folder to the project's upload script, and the shipped workflow that runs the two. The
 * build itself needs the generator installed, so it is not run here; the plan that added
 * it records a build and a browser check of the picker, the newer-version line and the
 * search.
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import {
  PARTS, SKELETON, adoptionFindings, escapeDescription, main, metaOf, previewOf, previewWarning, publishedNotes, publishedVersions, rootOf, rootPage, settingsOf, shownAsWritten, sidebarOf, sitePaths, stage, themeEntry, titleOf,
} from '../scripts/user-docs.mjs';

const blueprint = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skeleton = join(blueprint, 'templates/user-docs');

const pagesUnder = (dir, rel = '') => readdirSync(join(dir, rel), { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? pagesUnder(dir, join(rel, e.name)) : [join(rel, e.name)]))
  .sort();

describe('the skeleton', () => {
  // covers unit: product-docs-are-published-per-release#1
  it('holds every section, each page saying in a line what it carries', () => {
    const pages = pagesUnder(skeleton);
    for (const { path } of SKELETON) {
      expect({ path, present: existsSync(join(skeleton, path)) }).toEqual({ path, present: true });
    }
    expect(pages).toContain('guides/index.md');
    for (const page of pages) {
      const text = readFileSync(join(skeleton, page), 'utf8');
      expect({ page, heading: /^# \S/.test(text) }).toEqual({ page, heading: true });
      expect({ page, carries: /<!-- Carries: [^\n]+ -->/.test(text) }).toEqual({ page, carries: true });
    }
  });

  // covers unit: product-docs-are-published-per-release#1
  it('names no platform', () => {
    const platforms = /\b(jira|confluence|atlassian|forge|salesforce|shopify|wordpress|slack|github|gitlab|aws|azure|google|apple|microsoft|windows|macos|ios|android|linux|vercel|netlify|cloudflare)\b/i;
    for (const page of pagesUnder(skeleton)) {
      const hit = platforms.exec(readFileSync(join(skeleton, page), 'utf8'));
      expect({ page, platform: hit?.[0] ?? null }).toEqual({ page, platform: null });
    }
  });

  // covers integration: product-docs-are-published-per-release#1
  it('is written by setup into docs/user/, and an existing docs/user/ is left as it is', () => {
    const setUp = (seed) => {
      const dir = join(mkdtempSync(join(tmpdir(), 'user-docs-')), 'example');
      mkdirSync(dir);
      const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir });
      git('init', '-q', '-b', 'main');
      writeFileSync(join(dir, 'a.txt'), 'a\n');
      if (seed) {
        mkdirSync(join(dir, 'docs/user'), { recursive: true });
        writeFileSync(join(dir, 'docs/user/index.md'), '# Ours\n');
      }
      git('add', '-A');
      git('commit', '-qm', 'init');
      const r = spawnSync('bash', [join(blueprint, 'scripts/set-up-project.sh'), dir], { encoding: 'utf8' });
      expect(r.stderr).not.toMatch(/nothing changed/);
      expect(r.status).toBe(0);
      return dir;
    };
    const fresh = setUp(false);
    expect(pagesUnder(join(fresh, 'docs/user'))).toEqual(pagesUnder(skeleton));
    expect(existsSync(join(fresh, '.tropis/docs-site/package-lock.json'))).toBe(true);
    expect(existsSync(join(fresh, '.tropis/docs-site/theme/index.mjs'))).toBe(true);
    expect(readFileSync(join(fresh, '.gitignore'), 'utf8')).toContain('.tropis/docs-site/node_modules/\n');
    expect(JSON.parse(readFileSync(join(fresh, '.tropis/package.json'), 'utf8')).scripts.docs)
      .toBe('node ./scripts/user-docs.mjs preview');
    const kept = setUp(true);
    expect(pagesUnder(join(kept, 'docs/user'))).toEqual(['index.md']);
    expect(readFileSync(join(kept, 'docs/user/index.md'), 'utf8')).toBe('# Ours\n');
  });
});

describe('the settings', () => {
  // covers unit: product-docs-are-published-per-release#8
  it('turn nothing off without the file or the key', () => {
    expect(settingsOf(null)).toEqual({ off: [] });
    expect(settingsOf('{"name":"x"}')).toEqual({ off: [] });
  });

  // covers unit: product-docs-are-published-per-release#8
  it('turn off any part or skeleton page, and refuse a name that is neither', () => {
    const all = [...PARTS, ...SKELETON.map((p) => p.name)];
    expect(settingsOf(JSON.stringify({ userDocs: { off: all } }))).toEqual({ off: all });
    expect(settingsOf('{"userDocs":{"off":["publish"]}}').error).toMatch(/"publish".*none of: all, publishing/);
    expect(settingsOf('{"userDocs":{"off":"all"}}').error).toMatch(/list of names/);
    expect(settingsOf('{"userDocs":true}').error).toMatch(/list of names/);
    expect(settingsOf('{').error).toMatch(/not valid JSON/);
  });

  it('refuse a version that is not major.minor in plain numbers', () => {
    const root = mkdtempSync(join(tmpdir(), 'user-docs-version-'));
    mkdirSync(join(root, 'docs/user'), { recursive: true });
    writeFileSync(join(root, 'docs/user/index.md'), '# Overview\n');
    for (const version of ['01.0', '1.0.0', 'next']) {
      expect(() => main(['build', '--out', join(root, 'site'), '--version', version], root))
        .toThrow(`--version ${version} is not a version like 1.4`);
    }
  });

  // covers unit: tropis-releases-publish-its-user-docs#1
  it('read the site root, "/" unless userDocs.root names another path', () => {
    expect(rootOf(null)).toEqual({ root: '/' });
    expect(rootOf('{}')).toEqual({ root: '/' });
    expect(rootOf('{"userDocs":{"off":["migration"]}}')).toEqual({ root: '/' });
    expect(rootOf('{"userDocs":{"root":"/tropis/"}}')).toEqual({ root: '/tropis/' });
    expect(rootOf('{"userDocs":{"root":"/a/b-c.d_e~f/"}}')).toEqual({ root: '/a/b-c.d_e~f/' });
    for (const bad of ['"tropis/"', '"/tropis"', '"/a/../b/"', '"/a/./b/"', '"/a b/"', '7']) {
      expect({ bad, error: rootOf(`{"userDocs":{"root":${bad}}}`).error })
        .toEqual({ bad, error: expect.stringMatching(/"userDocs.root" in .tropis\/project.json must be a path such as "\/" or "\/docs\/"/) });
    }
  });

  // covers unit: tropis-releases-publish-its-user-docs#1
  it('put every version, latest/ and the index redirect under the site root', () => {
    expect(sitePaths('/tropis/', '0.16', true)).toEqual({
      builds: [['/tropis/0.16/', '0.16'], ['/tropis/latest/', 'latest']],
      redirect: '/tropis/latest/',
    });
    expect(sitePaths('/', '0.16', false)).toEqual({ builds: [['/0.16/', '0.16']], redirect: '/latest/' });
  });

  // covers unit: tropis-releases-publish-its-user-docs#1
  it('reach the theme, whose every site-root path starts from the root', () => {
    for (const file of ['versions.mjs', 'VersionPicker.vue', 'NewerVersion.vue']) {
      const text = readFileSync(join(blueprint, 'templates/docs-site/theme', file), 'utf8');
      const literals = ["'/versions.json'", '`/${', "'/latest/", '`/latest/']
        .filter((literal) => text.includes(literal));
      expect({ file, literals }).toEqual({ file, literals: [] });
    }
    expect(readFileSync(join(blueprint, 'templates/docs-site/theme/versions.mjs'), 'utf8'))
      .toContain('tropisRoot');
    expect(readFileSync(join(blueprint, 'scripts/user-docs.mjs'), 'utf8')).toMatch(/tropisRoot: siteRoot\b/);
  });

  // covers unit: product-docs-are-published-per-release#8
  it('with all off, build nothing and say so', () => {
    const root = mkdtempSync(join(tmpdir(), 'user-docs-off-'));
    mkdirSync(join(root, '.tropis'));
    writeFileSync(join(root, '.tropis/project.json'), '{"userDocs":{"off":["all"]}}\n');
    const out = [];
    const write = process.stdout.write;
    process.stdout.write = (s) => { out.push(String(s)); return true; };
    try {
      expect(main(['build', '--out', join(root, 'site')], root)).toBe(0);
    } finally {
      process.stdout.write = write;
    }
    expect(out.join('')).toMatch(/user documentation is off .*nothing was built/);
    expect(existsSync(join(root, 'site'))).toBe(false);
  });
});

describe('the published versions', () => {
  // covers unit: product-docs-are-published-per-release#3, product-docs-are-published-per-release#4
  it('are each major.minor released with documentation, newest first, with the newest as latest', () => {
    const tags = ['v1.0.0', 'v1.1.0', 'v1.1.1', 'v1.2.0-rc.1', 'v1.9.0', 'v1.10.0', 'v2.0.0', 'release-1'];
    const from = (tag) => tag !== 'v1.0.0';
    expect(publishedVersions(tags, from, '2.1')).toEqual({
      latest: '2.1', versions: ['2.1', '2.0', '1.10', '1.9', '1.1'],
    });
  });

  // covers unit: product-docs-are-published-per-release#3
  it('keep latest on the newest when an older version is rebuilt', () => {
    expect(publishedVersions(['v1.1.0', 'v1.2.0', 'v1.1.4'], () => true, '1.1'))
      .toEqual({ latest: '1.2', versions: ['1.2', '1.1'] });
  });
});

describe('the release notes as published', () => {
  // covers unit: product-docs-are-published-per-release#5
  it('leave out what is unreleased and the lines for the maintainer', () => {
    const text = [
      '# Release notes', '', '## [Unreleased]', '', '- Not yet.', '',
      '## [1.1.0] — 2026-12-10', '', '- Export.', '', 'Checked on staging: yes', '',
      '## [1.0.0] — 2026-11-01', '', '- First.', '', 'Checked on the release candidate: yes', '',
    ].join('\n');
    expect(publishedNotes(text)).toBe(
      '# Release notes\n\n## [1.1.0] — 2026-12-10\n\n- Export.\n\n## [1.0.0] — 2026-11-01\n\n- First.\n',
    );
  });

  // covers unit: staging-checks-a-tagged-release-candidate#4
  it('keep the line saying the release was checked on staging', () => {
    // The line /release writes: guards/release.test.js holds its wording.
    const line = 'Checked on staging before release; the tag v1.5.0 holds the result.';
    const text = `# Release notes\n\n## [1.5.0] — 2026-12-22\n\n- New.\n\n${line}\n`;
    expect(publishedNotes(text)).toBe(text);
  });

  // covers unit: product-docs-are-published-per-release#5
  it('leave out an Unreleased heading with words after it, and keep headings inside a code block', () => {
    const text = '# Notes\n\n## [Unreleased] — next\n\n- Not yet.\n\n```\n## 9.9.9\n```\n\n- Still not.\n\n## 1.0.0\n\n```\n## not a heading\nChecked on staging: shown\n```\n';
    expect(publishedNotes(text)).toBe('# Notes\n\n## 1.0.0\n\n```\n## not a heading\nChecked on staging: shown\n```\n');
  });

  // covers unit: product-docs-are-published-per-release#5
  it('get a heading when the file has none', () => {
    expect(publishedNotes('## 1.0.0\n\n- First.\n')).toBe('# Release notes\n\n## 1.0.0\n\n- First.\n');
  });

  // covers unit: published-notes-drop-the-maintainer-intro#1
  // covers unit: published-notes-drop-the-maintainer-intro#3
  it('keep the title and start at the first release, dropping the introduction between them', () => {
    const text = [
      '# Release notes', '', 'These notes are for the maintainer.', '', '---', '',
      '## [Unreleased]', '', '- Not yet.', '',
      '## [1.1.0] — 2026-12-10', '', '- Export.', '',
      '## [1.0.0] — 2026-11-01', '', '- First.', '',
    ].join('\n');
    expect(publishedNotes(text)).toBe(
      '# Release notes\n\n## [1.1.0] — 2026-12-10\n\n- Export.\n\n## [1.0.0] — 2026-11-01\n\n- First.\n',
    );
  });

  // covers unit: published-notes-drop-the-maintainer-intro#1
  // covers unit: published-notes-drop-the-maintainer-intro#3
  it('add the title when the introduction has none, and publish as written when no release is left', () => {
    expect(publishedNotes('Intro.\n\n---\n\n## 1.0.0\n\n- First.\n')).toBe('# Release notes\n\n## 1.0.0\n\n- First.\n');
    expect(publishedNotes('# Notes\n\nIntro.\n\n## [Unreleased]\n\n- Not yet.\n')).toBe('# Notes\n\nIntro.\n');
  });

  // covers unit: published-notes-drop-the-maintainer-intro#2
  it('publish a file without an introduction as before', () => {
    expect(publishedNotes('# Notes\n\n## 1.0.0\n\n- First.\n')).toBe('# Notes\n\n## 1.0.0\n\n- First.\n');
  });
});

describe('the release notes page as built', () => {
  it('keeps its title outside, and everything under it shown as written, never read as Vue', () => {
    const page = '# Release notes\n\n## 1.0.0\n\n- Names `${{ github.sha }}`.\n';
    expect(shownAsWritten(page)).toBe(
      '# Release notes\n\n::: v-pre\n## 1.0.0\n\n- Names `${{ github.sha }}`.\n:::\n',
    );
  });
});

describe('the sidebar', () => {
  // covers unit: user-docs-list-install-before-getting-started#2
  it('lists Install before Getting started, as the skeleton orders them', () => {
    expect(SKELETON.map((p) => p.name).slice(0, 4)).toEqual(['overview', 'install', 'getting-started', 'guides']);
    const dir = mkdtempSync(join(tmpdir(), 'user-docs-order-'));
    mkdirSync(join(dir, 'guides'));
    for (const { path } of SKELETON) {
      const file = path === 'guides' ? 'guides/index.md' : path;
      writeFileSync(join(dir, file), `# ${path}\n`);
    }
    expect(sidebarOf(dir).map((e) => e.link)).toEqual([
      '/', '/install', '/getting-started', '/guides/', '/reference', '/troubleshooting', '/data-and-security', '/release-notes',
    ]);
  });

  // covers unit: product-docs-are-published-per-release#1
  it('lists the skeleton in its order, then the project\'s own pages, a folder as a group', () => {
    const dir = mkdtempSync(join(tmpdir(), 'user-docs-sidebar-'));
    const page = (rel, text) => {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), text);
    };
    page('release-notes.md', '# Release notes\n');
    page('index.md', '# Overview\n');
    page('guides/index.md', '# Guides\n');
    page('guides/administrators.md', '# Administrators\n');
    page('faq.md', 'No heading.\n');
    page('install.md', '---\ntitle: x\n---\n# Install and licence\n');
    page('guides/admin-tasks/backups.md', '# Backups\n');
    page('images/shot.png', 'png');
    page('public/logo.svg', '<svg/>');
    page('public/stray.md', '# Stray\n');
    expect(sidebarOf(dir)).toEqual([
      { text: 'Overview', link: '/' },
      { text: 'Install and licence', link: '/install' },
      {
        text: 'Guides',
        link: '/guides/',
        items: [
          { text: 'Admin tasks', items: [{ text: 'Backups', link: '/guides/admin-tasks/backups' }] },
          { text: 'Administrators', link: '/guides/administrators' },
        ],
      },
      { text: 'Release notes', link: '/release-notes' },
      { text: 'Faq', link: '/faq' },
    ]);
  });

  it('titles a page by its first heading, or its file name', () => {
    expect(titleOf('Intro\n\n# Data and security\n', 'x.md')).toBe('Data and security');
    expect(titleOf('', 'data-and-security.md')).toBe('Data and security');
  });
});

describe('publish', () => {
  const project = ({ script, settings } = {}) => {
    const root = mkdtempSync(join(tmpdir(), 'user-docs-publish-'));
    mkdirSync(join(root, 'docs/user'), { recursive: true });
    writeFileSync(join(root, 'docs/user/index.md'), '# Overview\n');
    const built = join(root, 'built');
    mkdirSync(join(built, '1.0'), { recursive: true });
    writeFileSync(join(built, 'versions.json'), '{"latest":"1.0","versions":["1.0"]}\n');
    writeFileSync(join(built, '1.0/index.html'), '<p>1.0</p>\n');
    if (settings) {
      mkdirSync(join(root, '.tropis'));
      writeFileSync(join(root, '.tropis/project.json'), `${JSON.stringify(settings)}\n`);
    }
    if (script) {
      mkdirSync(join(root, 'pipeline/docs'), { recursive: true });
      writeFileSync(join(root, 'pipeline/docs/publish.sh'), script);
    }
    return { root, built, record: join(root, 'record.txt') };
  };
  const recorder = (record) => `printf '%s|%s|%s\\n' "$*" "\${HOST_TOKEN-unset}" "\${TROPIS_SECRETS-unset}" >> '${record}'\n`;

  const saved = {};
  const keys = ['TROPIS_SECRETS', 'HOST_TOKEN', 'GITHUB_STEP_SUMMARY'];
  let out;
  let write;
  beforeEach(() => {
    for (const k of keys) { saved[k] = process.env[k]; delete process.env[k]; }
    out = [];
    write = process.stdout.write;
    process.stdout.write = (s) => { out.push(String(s)); return true; };
  });
  afterEach(() => {
    process.stdout.write = write;
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  // covers unit: product-docs-are-published-per-release#3, product-docs-are-published-per-release#9
  it('runs pipeline/docs/publish.sh once with the folder and the secrets, never the payload', () => {
    const p = project();
    mkdirSync(join(p.root, 'pipeline/docs'), { recursive: true });
    writeFileSync(join(p.root, 'pipeline/docs/publish.sh'), recorder(p.record));
    process.env.TROPIS_SECRETS = '{"HOST_TOKEN":"t"}';
    expect(main(['publish', '--out', 'built'], p.root)).toBe(0);
    expect(readFileSync(p.record, 'utf8')).toBe(`${p.built}|t|unset\n`);
    expect(out.join('')).toBe('user-docs: published 1.0/ through pipeline/docs/publish.sh.\n');
  });

  // covers unit: product-docs-are-published-per-release#9
  it('without pipeline/docs/publish.sh, says the documentation was built but not published', () => {
    const p = project();
    expect(main(['publish', '--out', p.built], p.root)).toBe(0);
    expect(out.join('')).toMatch(/^user-docs: the documentation was built but not published: this project has no pipeline\/docs\/publish\.sh\. Add one/);
    expect(existsSync(p.record)).toBe(false);
    expect(readdirSync(p.root).sort()).toEqual(['built', 'docs']);
  });

  // covers unit: product-docs-are-published-per-release#9
  it('with publishing off, runs nothing and says so', () => {
    const p = project({ settings: { userDocs: { off: ['publishing'] } } });
    mkdirSync(join(p.root, 'pipeline/docs'), { recursive: true });
    writeFileSync(join(p.root, 'pipeline/docs/publish.sh'), recorder(p.record));
    expect(main(['publish', '--out', p.built], p.root)).toBe(0);
    expect(existsSync(p.record)).toBe(false);
    expect(out.join('')).toMatch(/publishing is off .*built but not published\./);
  });

  // covers unit: product-docs-are-published-per-release#9
  it('refuses, naming its status, when the script fails', () => {
    const p = project({ script: 'exit 3\n' });
    expect(() => main(['publish', '--out', p.built], p.root)).toThrow(/publish\.sh exited 3/);
  });

  // covers unit: product-docs-are-published-per-release#9
  it('refuses a folder nothing was built into', () => {
    const p = project({ script: 'exit 0\n' });
    const empty = join(p.root, 'empty');
    mkdirSync(empty);
    expect(() => main(['publish', '--out', empty], p.root)).toThrow(/no versions\.json/);
  });

  // covers unit: documentation-is-built-without-write-access#3
  it('refuses a folder built before a newer version was released, and no other', () => {
    const p = project({ script: 'exit 0\n' });
    const git = (...a) => expect(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: p.root }).status).toBe(0);
    const publish = () => main(['publish', '--out', p.built], p.root);
    const names = (latest) => writeFileSync(join(p.built, 'versions.json'), JSON.stringify({ latest, versions: [latest] }));
    git('init', '-q');
    git('commit', '-qm', 'nothing yet', '--allow-empty');
    git('tag', 'v3.0.0');
    git('add', 'docs');
    git('commit', '-qm', 'docs');
    git('tag', 'v1.0.0');
    git('tag', 'v2.0.0-rc.1');
    // v3.0.0 has no documentation and v2.0.0-rc.1 is no release.
    expect(publish()).toBe(0);
    git('tag', 'v1.1.0');
    expect(publish).toThrow(/built while 1\.0 was the newest version, and 1\.1 has been released since.*re-run the job build/);
    // 1.0's own folder, without latest/, built with 1.1 known: right until 1.2 is released.
    names('1.1');
    expect(publish()).toBe(0);
    git('tag', 'v1.2.0');
    expect(publish).toThrow(/built while 1\.1 was the newest version, and 1\.2 has been released since/);
    names('1.3');
    expect(publish()).toBe(0);
  });

  it.each(['{', 'null', '{}', '{"latest":null}', '{"latest":1.5}'])('refuses a versions.json of %s', (text) => {
    const p = project({ script: 'exit 0\n' });
    writeFileSync(join(p.built, 'versions.json'), text);
    expect(() => main(['publish', '--out', p.built], p.root)).toThrow(/^user-docs: .*versions\.json names no newest version/);
  });

  // covers unit: product-docs-are-published-per-release#9
  it('writes what it says into the job summary', () => {
    const p = project();
    process.env.GITHUB_STEP_SUMMARY = join(p.root, 'summary.md');
    expect(main(['publish', '--out', p.built], p.root)).toBe(0);
    expect(readFileSync(process.env.GITHUB_STEP_SUMMARY, 'utf8'))
      .toMatch(/^user-docs: the documentation was built but not published: .*\n\n$/);
  });

  // covers unit: product-docs-are-published-per-release#3
  it('cannot run on a shallow clone: build refuses one and says how to fetch the tags', () => {
    const repo = mkdtempSync(join(tmpdir(), 'user-docs-shallow-'));
    const git = (cwd, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' });
    git(repo, 'init', '-q', '-b', 'main');
    mkdirSync(join(repo, 'docs/user'), { recursive: true });
    writeFileSync(join(repo, 'docs/user/index.md'), '# Overview\n');
    git(repo, 'add', '-A');
    git(repo, 'commit', '-qm', 'one');
    writeFileSync(join(repo, 'docs/user/index.md'), '# Overview, again\n');
    git(repo, 'commit', '-qam', 'two');
    const clone = join(mkdtempSync(join(tmpdir(), 'user-docs-clone-')), 'clone');
    expect(git(repo, 'clone', '-q', '--depth', '1', `file://${repo}`, clone).status).toBe(0);
    expect(() => main(['build', '--out', join(clone, 'site'), '--version', '1.0'], clone))
      .toThrow('fetch-depth: 0');
  });
});

describe('the shipped workflow', () => {
  const workflows = join(blueprint, 'templates/github');

  // covers unit: product-docs-are-published-per-release#3
  it('runs only when a promote pipeline calls it, with the tags, building then publishing one folder', () => {
    const doc = YAML.parse(readFileSync(join(workflows, 'tropis-docs.yml'), 'utf8'));
    expect(Object.keys(doc.on)).toEqual(['workflow_call']);
    const steps = Object.values(doc.jobs).flatMap((j) => j.steps);
    const checkout = steps.find((s) => String(s.uses ?? '').startsWith('actions/checkout@'));
    expect(checkout.with['fetch-depth']).toBe(0);
    const runs = steps.map((s) => s.run ?? '');
    const build = runs.findIndex((r) => /user-docs\.mjs build\b/.test(r));
    const pub = runs.findIndex((r) => /user-docs\.mjs publish\b/.test(r));
    expect(build).toBeGreaterThanOrEqual(0);
    expect(pub).toBeGreaterThan(build);
    const outOf = (r) => /--out\s+(\S+)/.exec(r)?.[1];
    expect(outOf(runs[pub])).toBe(outOf(runs[build]));
    expect(outOf(runs[build])).toBeTruthy();
  });

  const DOCS = readFileSync(join(workflows, 'tropis-docs.yml'), 'utf8');

  /** All the publishing job may run and use: anything else could install or build. */
  const PUBLISHING = {
    runs: [/^node \.tropis\/scripts\/user-docs\.mjs publish --out "\$RUNNER_TEMP\/tropis-docs"$/, /^node \.tropis\/scripts\/pipeline\.mjs clean$/],
    uses: /^actions\/(?:checkout|setup-node|download-artifact)@/,
  };
  /** A secret or the run's token, in any expression: `${{ secrets.X }}`, `${{ github['token'] }}`, all of `github`. */
  const SECRET = /\bsecrets\b|\bgithub\s*(?:\.\s*token\b|\[|\))/i;
  const expressions = (value) => (JSON.stringify(value ?? null).match(/\$\{\{.*?\}\}/g) ?? []).join('\n');

  /** What breaks the split between the job that builds and the one that publishes; [] when it holds. */
  function splitProblems(text) {
    const flow = YAML.parse(text);
    const { jobs, on, ...whole } = flow;
    const found = [];
    if ('permissions' in whole) found.push('the workflow states permissions of its own');
    if (SECRET.test(expressions(whole))) found.push('the whole workflow is given a secret');
    for (const [id, job] of Object.entries(jobs)) {
      const steps = job.steps ?? [];
      const publishes = steps.some((step) => /user-docs\.mjs publish\b/.test(step.run ?? ''));
      if (publishes) {
        if ('permissions' in job) found.push(`${id} publishes, and states permissions in place of its caller's`);
        for (const step of steps) {
          const line = step.run?.trim();
          if (line !== undefined && step.name !== 'unpack' && !PUBLISHING.runs.some((known) => known.test(line))) found.push(`${id} publishes, and also runs: ${line}`);
          if (step.uses !== undefined && !PUBLISHING.uses.test(step.uses)) found.push(`${id} publishes, and also uses: ${step.uses}`);
          if (step.with?.cache !== undefined || (/^actions\/setup-node@/.test(step.uses ?? '') && step.with?.['package-manager-cache'] !== false)) {
            found.push(`${id} publishes, and restores a cache a build can write`);
          }
        }
        continue;
      }
      if (JSON.stringify(job.permissions) !== '{"contents":"read"}') found.push(`${id} may do more than read the repository`);
      const { uses, secrets, ...rest } = job;
      if (uses !== undefined || secrets !== undefined || SECRET.test(expressions(rest))) found.push(`${id} is given a secret`);
      for (const step of steps) {
        if (/^actions\/checkout@/.test(step.uses ?? '') && step.with?.['persist-credentials'] !== false) {
          found.push(`${id} leaves its token in the checkout`);
        }
      }
    }
    return found;
  }

  // covers unit: documentation-is-built-without-write-access#1, documentation-is-built-without-write-access#2, documentation-is-built-without-write-access#4
  it('builds in a job that only reads and has no secret, and publishes in a second with the caller\'s rights', () => {
    expect(splitProblems(DOCS)).toEqual([]);
    const { jobs } = YAML.parse(DOCS);
    expect(Object.keys(jobs)).toEqual(['build', 'publish']);
    const steps = (id) => jobs[id].steps.map((step) => step.uses?.replace(/@.*/, '') ?? step.name ?? step.run.replace(/^node \S+\/(\S+ \w+) .*$/, '$1'));
    expect(steps('build')).toEqual(['actions/checkout', 'actions/setup-node', 'user-docs.mjs build', 'pack', 'actions/upload-artifact', 'clean']);
    expect(steps('publish')).toEqual(['actions/checkout', 'actions/setup-node', 'actions/download-artifact', 'unpack', 'user-docs.mjs publish', 'clean']);
    // The unpacking installs nothing: these are all the programs it starts.
    expect(jobs.publish.steps.find((step) => step.name === 'unpack').run.match(/^ *(?:other=\$\()?[a-z]+/gm).map((w) => w.replace(/.*\(/, '').trim()))
      .toEqual(['mkdir', 'tar', 'find', 'if', 'echo', 'printf', 'exit', 'fi']);
    expect(jobs.publish.needs).toBe('build');
    // A failed upload can be run again within the week, and the build again in the same run.
    const upload = jobs.build.steps.find((step) => /^actions\/upload-artifact@/.test(step.uses ?? ''));
    expect(upload.with).toMatchObject({ overwrite: true, 'retention-days': 7, 'if-no-files-found': 'error' });
    // publish.sh finds the checkout it always had: the history, the tags and the token.
    const checkout = jobs.publish.steps.find((step) => /^actions\/checkout@/.test(step.uses ?? ''));
    expect(checkout.with).toEqual({ ref: '${{ inputs.commit }}', 'fetch-depth': 0 });
  });

  it('runs one release at a time, its build included, and never stops one half way', () => {
    const { concurrency, jobs } = YAML.parse(DOCS);
    expect(concurrency).toEqual({ group: 'tropis-docs-${{ github.repository }}', 'cancel-in-progress': false });
    expect(Object.values(jobs).filter((job) => 'concurrency' in job)).toEqual([]);
  });

  // covers unit: documentation-is-built-without-write-access#5
  it.each([
    ['the build may write', '      contents: read\n', '      contents: write\n', 'build may do more than read the repository'],
    ['the build may do something else too', '      contents: read\n', '      contents: read\n      id-token: write\n', 'build may do more than read the repository'],
    ['the build has its caller\'s permissions', '    permissions:\n      contents: read\n', '', 'build may do more than read the repository'],
    ['a step of the build gets every secret', '          NOTES: ${{ inputs.notes }}\n', '          NOTES: ${{ inputs.notes }}\n          ALL: ${{ toJSON(secrets) }}\n', 'build is given a secret'],
    ['the build gets the run\'s token', '          NOTES: ${{ inputs.notes }}\n', '          GH_TOKEN: ${{ github.token }}\n', 'build is given a secret'],
    ['the build gets the token inside all of github', '          NOTES: ${{ inputs.notes }}\n', '          ALL: ${{ toJSON(github) }}\n', 'build is given a secret'],
    ['the whole workflow gets a secret', 'jobs:\n', 'env:\n  KEY: ${{ secrets.KEY }}\njobs:\n', 'the whole workflow is given a secret'],
    ['the build keeps its token', '          persist-credentials: false\n', '', 'build leaves its token in the checkout'],
    ['the publishing job installs', '      - name: unpack\n', '      - run: npm ci\n      - name: unpack\n', 'publish publishes, and also runs: npm ci'],
    ['the publishing job uses an action that installs', '      - name: unpack\n', '      - uses: some/setup@v1\n      - name: unpack\n', 'publish publishes, and also uses: some/setup@v1'],
    ['the publishing job builds', '      - name: unpack\n', '      - run: node .tropis/scripts/user-docs.mjs build --out x\n      - name: unpack\n', 'publish publishes, and also runs: node .tropis/scripts/user-docs.mjs build --out x'],
    ['the publishing job restores a cache', '          package-manager-cache: false\n', '', 'publish publishes, and restores a cache a build can write'],
  ])('fails when %s', (_, from, to, problem) => {
    expect(DOCS.split(from)).toHaveLength(2);
    expect(splitProblems(DOCS.replace(from, () => to))).toEqual([problem]);
  });

  // covers unit: documentation-is-built-without-write-access#5
  it('fails on one job that does both', () => {
    const both = 'jobs:\n  docs:\n    steps:\n      - run: node .tropis/scripts/user-docs.mjs build --out x\n      - run: node .tropis/scripts/user-docs.mjs publish --out x\n';
    expect(splitProblems(both)).toEqual(['docs publishes, and also runs: node .tropis/scripts/user-docs.mjs build --out x', 'docs publishes, and also runs: node .tropis/scripts/user-docs.mjs publish --out x']);
  });

  describe('hands the folder from one job to the other', () => {
    const { jobs } = YAML.parse(DOCS);
    const step = (job, name) => jobs[job].steps.find((s) => s.name === name).run;
    const inJob = (temp, run) => spawnSync('bash', ['-e', '-o', 'pipefail', '-c', run], { env: { PATH: process.env.PATH, RUNNER_TEMP: temp }, encoding: 'utf8' });
    const listing = (dir) => readdirSync(dir, { recursive: true }).map(String).sort().map((rel) => {
      const at = lstatSync(join(dir, rel));
      return [rel, (at.mode & 0o777).toString(8), at.isFile() ? readFileSync(join(dir, rel), 'utf8') : 'folder'];
    });
    /** Packs what `fill` leaves in a build's folder, and unpacks it in a second job's. */
    const handOver = (fill) => {
      const [first, second] = ['build', 'publish'].map((name) => mkdtempSync(join(tmpdir(), `user-docs-${name}-`)));
      const built = join(first, 'tropis-docs');
      fill(built);
      expect(inJob(first, step('build', 'pack'))).toMatchObject({ status: 0, stderr: '' });
      // What the artifact does: the one file, in the folder the download names.
      const upload = jobs.build.steps.find((s) => /^actions\/upload-artifact@/.test(s.uses ?? ''));
      const download = jobs.publish.steps.find((s) => /^actions\/download-artifact@/.test(s.uses ?? ''));
      expect(download.with.name).toBe(upload.with.name);
      const at = (path, temp) => path.replace('${{ runner.temp }}', temp);
      mkdirSync(at(download.with.path, second));
      writeFileSync(join(at(download.with.path, second), 'tropis-docs.tar'), readFileSync(at(upload.with.path, first)));
      return { built, arrived: join(second, 'tropis-docs'), result: inJob(second, step('publish', 'unpack')) };
    };

    // covers unit: documentation-is-built-without-write-access#3
    it('as it was built: each version, hidden files, odd names and which files can be run', () => {
      const { built, arrived, result } = handOver((dir) => {
        for (const folder of ['1.0', 'latest', 'latest/.well-known', 'latest/empty']) mkdirSync(join(dir, folder), { recursive: true });
        for (const file of ['index.html', 'versions.json', '1.0/index.html', 'latest/index.html', 'latest/.hidden', 'latest/.well-known/security.txt', 'latest/a: b?.txt', 'latest/run.sh']) {
          writeFileSync(join(dir, file), `${file}\n`);
        }
        chmodSync(join(dir, 'latest/run.sh'), 0o755);
      });
      expect(result).toMatchObject({ status: 0, stdout: '', stderr: '' });
      expect(listing(built)).toHaveLength(12);
      expect(listing(arrived)).toEqual(listing(built));
    });

    // covers unit: documentation-is-built-without-write-access#4
    it('as an empty one when the documentation is off, so publishing still says so', () => {
      const { arrived, result } = handOver(() => {});
      expect(result.status).toBe(0);
      expect(readdirSync(arrived)).toEqual([]);
    });

    // covers unit: documentation-is-built-without-write-access#2
    // The links stay inside the folder: some tars already unpack one that leads out as a file.
    it.each([
      ['a link', (dir) => symlinkSync('index.html', join(dir, 'page.html'))],
      ['a link to a folder', (dir) => symlinkSync('.', join(dir, 'again'))],
      ['a second name of one file', (dir) => linkSync(join(dir, 'index.html'), join(dir, 'again.html'))],
    ])('and stops on %s', (_, plant) => {
      const { result } = handOver((dir) => {
        mkdirSync(dir);
        writeFileSync(join(dir, 'index.html'), 'x\n');
        plant(dir);
      });
      expect(result.status).toBe(1);
      expect(result.stdout).toContain('::error::The built documentation holds something that is neither a file nor a folder');
    });
  });

  // covers unit: documentation-is-built-without-write-access#6
  it('is described in the operator guide: which job has which rights, and what publish.sh installs', () => {
    const guide = readFileSync(join(blueprint, 'templates/README.md'), 'utf8').replace(/\s+/g, ' ');
    expect(guide).toContain('The first, `build`, installs the site generator\'s packages and builds the pages. Its token can only read the repository, and it gets none of your secrets.');
    expect(guide).toContain('The second, `publish`, has the permissions your job grants and the secrets `pipeline/secrets.txt` lists for `docs`');
    expect(guide).toContain('A package your script installs itself still runs with those rights');
  });

  // covers unit: product-docs-are-published-per-release#3
  it('is the only workflow that builds the documentation, so a pull request or push builds none', () => {
    const others = readdirSync(workflows)
      .filter((f) => f !== 'tropis-docs.yml')
      .filter((f) => readFileSync(join(workflows, f), 'utf8').includes('user-docs.mjs'));
    expect(others).toEqual([]);
  });
});

describe('adoptionFindings', () => {
  const repo = (files, untracked = {}) => {
    const dir = mkdtempSync(join(tmpdir(), 'user-docs-adopt-'));
    const put = (rel, text) => {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), text);
    };
    const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir });
    git('init', '-q', '-b', 'main');
    for (const [rel, text] of Object.entries(files)) put(rel, text);
    git('add', '-A');
    git('commit', '-qm', 'files');
    for (const [rel, text] of Object.entries(untracked)) put(rel, text);
    return dir;
  };

  // covers unit: product-docs-are-published-per-release#7
  it('finds the pages written for users, by path or first heading, and leaves out the rest', () => {
    const dir = repo({
      'docs/user-guide.md': '# Using the widget\n',
      'docs/privacy.md': '# Your data\n',
      'docs/notes.md': 'Intro.\n\n# Getting started\n',
      'docs/architecture.md': '# Architecture\n',
      'README.md': '# Example helper\n',
      'RELEASES.md': '# Release notes\n',
      'docs/user/index.md': '# Overview\n',
      'docs/superpowers/plans/x.md': '# A user guide plan\n',
    }, { 'docs/help.md': '# Help\n' });
    expect(adoptionFindings(dir).docs).toEqual(['docs/notes.md', 'docs/privacy.md', 'docs/user-guide.md']);
  });

  // covers unit: product-docs-are-published-per-release#7
  it('finds the other places that build or publish documentation, and leaves out the rest', () => {
    const dir = repo({
      'mkdocs.yml': 'site_name: Example\n',
      'docs/conf.py': 'project = "example"\n',
      '.github/workflows/site.yml': 'jobs:\n  deploy:\n    steps:\n      - uses: actions/deploy-pages@v4\n',
      '.github/workflows/tropis-docs.yml': 'jobs:\n  deploy:\n    steps:\n      - uses: actions/deploy-pages@v4\n',
      '.github/workflows/ci.yml': 'jobs:\n  test:\n    steps:\n      - run: npm test\n',
    });
    const found = adoptionFindings(dir);
    expect(found.paths).toEqual(['.github/workflows/site.yml', 'docs/conf.py', 'mkdocs.yml']);
    expect(found.docs).toEqual([]);
  });
});

describe('the project stylesheet', () => {
  const shared = '/site/theme/index.mjs';

  // covers unit: user-docs-take-a-project-stylesheet#1
  it('leaves the theme entry exactly as it was without a stylesheet', () => {
    expect(themeEntry(shared, null)).toBe('export { default } from "/site/theme/index.mjs";\n');
  });

  // covers unit: user-docs-take-a-project-stylesheet#1
  it('imports the stylesheet before re-exporting the shipped theme', () => {
    expect(themeEntry(shared, '/work/src/theme.css')).toBe(
      'import "/work/src/theme.css";\nexport { default } from "/site/theme/index.mjs";\n',
    );
  });

  // covers unit: user-docs-take-a-project-stylesheet#1
  // covers unit: user-docs-take-a-project-stylesheet#3
  it('stages the copy under src/ when docs/user/theme.css exists, and the plain entry when it does not', () => {
    const scratch = mkdtempSync(join(tmpdir(), 'user-docs-theme-'));
    const root = join(scratch, 'project');
    const site = join(scratch, 'site');
    mkdirSync(join(root, 'docs/user'), { recursive: true });
    mkdirSync(site);
    writeFileSync(join(root, 'docs/user/index.md'), '# Overview\n');
    const args = (work) => ({
      root, site, work, version: 'next', base: '/', siteRoot: '/', title: 'Example', notes: join(root, 'none.md'), off: [],
    });
    const entry = (work) => readFileSync(join(work, '.vitepress/theme/index.mjs'), 'utf8');

    const plain = join(scratch, 'plain');
    stage(args(plain));
    expect(entry(plain)).toBe(themeEntry(join(site, 'theme/index.mjs'), null));

    writeFileSync(join(root, 'docs/user/theme.css'), '.vp-doc img { border: 1px solid red; }\n');
    const styled = join(scratch, 'styled');
    stage(args(styled));
    expect(entry(styled)).toBe(themeEntry(join(site, 'theme/index.mjs'), join(styled, 'src/theme.css')));
    expect(readFileSync(join(styled, 'src/theme.css'), 'utf8')).toContain('1px solid red');
    expect(sidebarOf(join(styled, 'src')).map((e) => e.link)).toEqual(['/']);
  });
});

describe('the link preview', () => {
  const none = { description: null, image: null, address: null };
  const settings = (docs) => JSON.stringify({ userDocs: docs });
  const ALL = { description: 'Tracks orders.', image: 'preview.png', address: 'https://example.org/tropis/' };

  // covers unit: user-docs-have-a-description-and-link-preview#1
  it('reads the description, picture and address, null where unset, and nothing from an older settings file', () => {
    expect(previewOf(null)).toEqual(none);
    expect(previewOf('{}')).toEqual(none);
    expect(previewOf(settings({ off: ['migration'], root: '/docs/' }))).toEqual(none);
    expect(previewOf('{not json')).toEqual(none);
    expect(previewOf(settings({ ...ALL, root: '/tropis/' }))).toEqual(ALL);
    expect(previewOf(settings({ image: 'https://cdn.example.org/a/b.png', description: 'D.', address: 'http://localhost:8080/' })))
      .toEqual({ description: 'D.', image: 'https://cdn.example.org/a/b.png', address: 'http://localhost:8080/' });
    expect(previewOf(settings({ image: 'img/a_b-c~d.1.png' })).image).toBe('img/a_b-c~d.1.png');
  });

  // covers unit: user-docs-have-a-description-and-link-preview#1
  it('refuses a value of the wrong form with one sentence naming the key', () => {
    const error = (docs) => previewOf(settings(docs)).error;
    for (const bad of ['', '  ', 7, ['x']]) {
      expect(error({ description: bad })).toBe('"userDocs.description" in .tropis/project.json must be a non-empty string: one sentence saying what the product does.');
    }
    const image = '"userDocs.image" in .tropis/project.json must be an http:// or https:// address, or a path under docs/user/public/ such as "preview.png".';
    for (const bad of ['', '/preview.png', '../a.png', 'a/./b.png', 'a b.png', 'a//b.png', 'ftp://x/y.png', 'dir/', 7]) {
      expect({ bad, error: error({ image: bad }) }).toEqual({ bad, error: image });
    }
    const address = '"userDocs.address" in .tropis/project.json must be an http:// or https:// address with a host and a path ending in "/", such as "https://docs.example.com/".';
    for (const bad of ['', 'docs.example.com/', 'ftp://example.org/', 'https:///x/', 'https://example.org/docs', 'https://example.org/?q=1', 7]) {
      expect({ bad, error: error({ address: bad }) }).toEqual({ bad, error: address });
    }
  });

  // covers unit: user-docs-have-a-description-and-link-preview#1
  it('refuses an address whose path is not the site root', () => {
    expect(previewOf(settings({ address: 'https://example.org/docs/' })).error).toBe(
      '"userDocs.address" in .tropis/project.json ends in /docs/, but the site is served under / ("userDocs.root"): the two must name the same path.',
    );
    expect(previewOf(settings({ root: '/tropis/', address: 'https://example.org/' })).error).toContain('the site is served under /tropis/');
    expect(previewOf(settings({ root: '/tropis/', address: 'https://example.org/tropis/' })).error).toBeUndefined();
  });

  // covers unit: user-docs-have-a-description-and-link-preview#2
  // covers unit: user-docs-have-a-description-and-link-preview#3
  // covers unit: user-docs-have-a-description-and-link-preview#6
  it('writes the description and the tags on a page, the picture as an absolute address under the version', () => {
    const meta = metaOf({ title: 'Tropis', preview: ALL, base: '/tropis/0.16/' });
    expect(meta).toEqual({
      description: 'Tracks orders.',
      head: [
        ['meta', { property: 'og:type', content: 'website' }],
        ['meta', { property: 'og:site_name', content: 'Tropis' }],
        ['meta', { property: 'og:title', content: 'Tropis' }],
        ['meta', { property: 'og:description', content: 'Tracks orders.' }],
        ['meta', { property: 'og:image', content: 'https://example.org/tropis/0.16/preview.png' }],
        ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
        ['meta', { name: 'twitter:title', content: 'Tropis' }],
        ['meta', { name: 'twitter:description', content: 'Tracks orders.' }],
        ['meta', { name: 'twitter:image', content: 'https://example.org/tropis/0.16/preview.png' }],
      ],
    });
    expect(metaOf({ title: 'Tropis', preview: ALL, base: '/tropis/latest/' }).head[4][1].content)
      .toBe('https://example.org/tropis/latest/preview.png');
  });

  // covers unit: user-docs-have-a-description-and-link-preview#3
  it('uses a picture given as an address as it is, and writes none for a path without an address', () => {
    const given = metaOf({ title: 'T', preview: { ...ALL, image: 'https://cdn.example.org/p.png', address: null }, base: '/x/' });
    expect(given.head.find((t) => t[1].property === 'og:image')[1].content).toBe('https://cdn.example.org/p.png');
    expect(given.head.find((t) => t[1].name === 'twitter:card')[1].content).toBe('summary_large_image');
    const noAddress = metaOf({ title: 'T', preview: { ...ALL, address: null }, base: '/' });
    expect(noAddress.head.map((t) => t[1].property ?? t[1].name)).toEqual([
      'og:type', 'og:site_name', 'og:title', 'og:description', 'twitter:card', 'twitter:title', 'twitter:description',
    ]);
    expect(noAddress.head.find((t) => t[1].name === 'twitter:card')[1].content).toBe('summary');
  });

  // covers unit: user-docs-have-a-description-and-link-preview#6
  it('writes only the title tags, and no description, when nothing is set', () => {
    const meta = metaOf({ title: 'T', preview: none, base: '/' });
    expect(meta).not.toHaveProperty('description');
    expect(meta.head.map((t) => t[1].property ?? t[1].name)).toEqual(['og:type', 'og:site_name', 'og:title', 'twitter:card', 'twitter:title']);
    expect(meta.head.find((t) => t[1].name === 'twitter:card')[1].content).toBe('summary');
  });

  // covers unit: user-docs-have-a-description-and-link-preview#5
  // covers unit: user-docs-have-a-description-and-link-preview#6
  it('warns, saying how to set them, while the description, picture or address is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'user-docs-warn-'));
    const how = 'Set it in .tropis/project.json: "userDocs": { "description": "<one sentence on what the product does>", "image": "<a picture in docs/user/public/, such as preview.png>", "address": "<where the site is published, such as https://docs.example.com/>" }.';
    expect(previewWarning(none, root)).toBe(
      `user-docs: warning: userDocs.description is not set, userDocs.image is not set and userDocs.address is not set, so a link to the documentation previews without a description and a picture. ${how}`,
    );
    expect(previewWarning({ ...ALL, image: null }, root)).toBe(
      `user-docs: warning: userDocs.image is not set, so a link to the documentation previews without a picture. ${how}`,
    );
    expect(previewWarning(ALL, root)).toBe(
      `user-docs: warning: docs/user/public/preview.png does not exist, so a link to the documentation previews without a picture. ${how}`,
    );
    mkdirSync(join(root, 'docs/user/public'), { recursive: true });
    writeFileSync(join(root, 'docs/user/public/preview.png'), 'png');
    expect(previewWarning(ALL, root)).toBeNull();
    // A picture given as an address needs neither a file nor an address of the site.
    expect(previewWarning({ description: 'D.', image: 'https://cdn.example.org/p.png', address: null }, root)).toBeNull();
  });

  // covers unit: user-docs-have-a-description-and-link-preview#1
  it('makes build refuse a wrong value before building', () => {
    const root = mkdtempSync(join(tmpdir(), 'user-docs-bad-preview-'));
    mkdirSync(join(root, '.tropis'), { recursive: true });
    writeFileSync(join(root, '.tropis/project.json'), settings({ description: '' }));
    expect(() => main(['build', '--out', join(root, 'out'), '--version', '1.0'], root)).toThrow(/"userDocs.description"/);
  });
});

describe('a description holding quotes', () => {
  const page = (content) => `<head>\n    <meta name="description" content="${content}">\n    <meta name="generator" content="VitePress v1.6.4">\n    <meta name="twitter:title" content="T">\n</head>`;

  // covers unit: user-docs-description-is-escaped#1
  it('is escaped as the title is, also where it holds what would end the tag', () => {
    expect(escapeDescription(page('The "best" <tool> for a &amp; b & c">\n'))).toBe(
      page('The &quot;best&quot; &lt;tool&gt; for a &amp; b &amp; c&quot;&gt;\n'),
    );
  });

  // covers unit: user-docs-description-is-escaped#3
  it('leaves a page with a plain description, or none VitePress wrote, as it is', () => {
    expect(escapeDescription(page('Every tide, written down.'))).toBe(page('Every tide, written down.'));
    const own = '<meta name="generator" content="VitePress v1.6.4">\n<meta name="description" content="A &quot;b&quot;">';
    expect(escapeDescription(own)).toBe(own);
  });
});

describe('the page at the site\'s root', () => {
  // Stands in for VitePress: each build writes a home page from the configuration it was given.
  const GENERATOR = `const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const config = JSON.parse(/^const settings = ([^]*?\\n\\});$/m.exec(readFileSync('.vitepress/config.mjs', 'utf8'))[1]);
const out = process.argv[process.argv.indexOf('--outDir') + 1];
const attrs = (a) => Object.entries(a).map(([k, v]) => \` \${k}="\${v}"\`).join('');
mkdirSync(out, { recursive: true });
writeFileSync(out + '/index.html', [
  '<!DOCTYPE html>', '<html>', '<head>',
  \`<title>Overview | \${config.title}</title>\`,
  \`<meta name="description" content="\${config.description ?? 'A VitePress site'}">\`,
  '<meta name="generator" content="VitePress">',
  ...config.head.map(([tag, a]) => \`<\${tag}\${attrs(a)}>\`),
  '</head>', '<body><meta property="og:title" content="not in the head"></body>', '</html>',
].join('\\n'));
// A page in a folder, with its own front-matter description.
mkdirSync(out + '/guides', { recursive: true });
writeFileSync(out + '/guides/index.html', [
  '<meta name="description" content="A "guide" of its own">',
  '<meta name="generator" content="VitePress">',
].join('\\n'));
`;

  const built = (userDocs) => {
    const root = mkdtempSync(join(tmpdir(), 'user-docs-root-'));
    const put = (path, text) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    };
    put('docs/user/index.md', '# Overview\n');
    put('.tropis/project.json', `${JSON.stringify({ name: 'Harbour Log', userDocs })}\n`);
    put('.tropis/docs-site/package.json', '{}\n');
    put('.tropis/docs-site/node_modules/vitepress/package.json', '{}\n');
    put('.tropis/docs-site/node_modules/vitepress/bin/vitepress.js', GENERATOR);
    const saved = [process.stdout.write, process.stderr.write, process.env.GITHUB_ACTIONS];
    process.stdout.write = () => true;
    process.stderr.write = () => true;
    delete process.env.GITHUB_ACTIONS;
    try {
      expect(main(['build', '--out', join(root, 'site'), '--version', '1.4'], root)).toBe(0);
    } finally {
      [process.stdout.write, process.stderr.write] = saved;
      if (saved[2] !== undefined) process.env.GITHUB_ACTIONS = saved[2];
    }
    const read = (path) => readFileSync(join(root, 'site', path), 'utf8');
    return { root, index: read('index.html'), latest: read('latest/index.html') };
  };
  const tags = (html) => html.split('</head>')[0].split('\n')
    .filter((line) => /^<title>|^<meta (name="description"|property="og:|name="twitter:)/.test(line));

  // covers integration: user-docs-root-page-carries-the-link-preview#1
  // covers integration: user-docs-root-page-carries-the-link-preview#3
  it('carries the home page\'s title and preview tags, the picture absolute, and opens latest/ at once', () => {
    const { index, latest } = built({
      root: '/log/', description: 'Every tide, written down.', image: 'preview.png', address: 'https://docs.example.org/log/',
    });
    expect(tags(index)).toEqual(tags(latest));
    expect(tags(index)).toContain('<meta property="og:image" content="https://docs.example.org/log/latest/preview.png">');
    expect(index).toContain('<title>Overview | Harbour Log</title>');
    expect(index).not.toContain('not in the head');
    expect(index).not.toContain('name="generator"');
    expect(index).toContain('<link rel="canonical" href="https://docs.example.org/log/latest/">');
    expect(index).toContain('<meta http-equiv="refresh" content="0; url=/log/latest/">');
  });

  // covers integration: user-docs-root-page-carries-the-link-preview#1
  // covers integration: user-docs-description-is-escaped#1
  // covers integration: user-docs-description-is-escaped#2
  it('writes a quoted description whole on the version pages and the root page', () => {
    const { root, index, latest } = built({ description: 'The "smart" tide log.' });
    expect(tags(index)).toEqual(tags(latest));
    expect(index).toContain('<meta name="description" content="The &quot;smart&quot; tide log.">');
    expect(readFileSync(join(root, 'site/latest/guides/index.html'), 'utf8')).toContain('content="A &quot;guide&quot; of its own"');
  });

  // covers integration: user-docs-root-page-carries-the-link-preview#1
  it('copies a tag whose value runs over lines whole', () => {
    const { index } = built({ description: 'Every tide,\nwritten down.\n.' });
    expect(index).toContain('<meta name="description" content="Every tide,\nwritten down.\n.">\n<meta property="og:type" content="website">\n');
  });

  // covers unit: user-docs-root-page-carries-the-link-preview#1
  it('copies a tag whatever the order of its attributes', () => {
    const home = '<head>\n    <meta content="Reversed" property="og:description">\n    <meta name="viewport" content="x">\n</head>';
    const page = rootPage({ home, redirect: '/latest/', address: null });
    expect(page).toContain('\n<meta content="Reversed" property="og:description">\n');
    expect(page).not.toContain('viewport');
  });

  // covers integration: user-docs-root-page-carries-the-link-preview#2
  // covers integration: user-docs-root-page-carries-the-link-preview#3
  it('without the address, carries the title and description and no picture tag', () => {
    const { index } = built({ description: 'Every tide, written down.', image: 'preview.png' });
    expect(index).toContain('<title>Overview | Harbour Log</title>');
    expect(index).toContain('<meta name="description" content="Every tide, written down.">');
    expect(index).toContain('<meta property="og:description" content="Every tide, written down.">');
    expect(index).not.toMatch(/og:image|twitter:image/);
    expect(index).toContain('<link rel="canonical" href="/latest/">');
    expect(index).toContain('<meta http-equiv="refresh" content="0; url=/latest/">');
  });
});

describe('a temporary folder reached through a link', () => {
  // Stands in for VitePress, which resolves each page's real path and reports every link
  // between pages as dead when the srcDir it was given reaches them through a link.
  const GENERATOR = `const { readFileSync, readdirSync, realpathSync, mkdirSync, writeFileSync } = require('node:fs');
const config = JSON.parse(/^const settings = ([^]*?\\n\\});$/m.exec(readFileSync('.vitepress/config.mjs', 'utf8'))[1]);
if (process.env.DOCS_SEEN) writeFileSync(process.env.DOCS_SEEN, config.srcDir);
if (realpathSync(config.srcDir) !== config.srcDir) {
  process.stderr.write('dead link(s) found\\n');
  process.exit(1);
}
if (process.argv[2] === 'build') {
  const out = process.argv[process.argv.indexOf('--outDir') + 1];
  mkdirSync(out, { recursive: true });
  for (const name of readdirSync(config.srcDir).filter((f) => f.endsWith('.md'))) {
    writeFileSync(out + '/' + name.replace(/md$/, 'html'), readFileSync(config.srcDir + '/' + name));
  }
}
`;

  const project = () => {
    // By its real path: started through a link, the script sees it was imported and does nothing.
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'user-docs-linked-')));
    const put = (path, text) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    };
    put('docs/user/index.md', '# Overview\n\n[Install](./install.md)\n');
    put('docs/user/install.md', '# Install\n\n[Overview](./index.md)\n');
    for (const script of ['user-docs.mjs', 'user-docs-languages.mjs', 'user-docs-search.mjs', 'user-docs-words.mjs', 'stage-secrets.mjs']) {
      put(`.tropis/scripts/${script}`, readFileSync(join(blueprint, 'scripts', script), 'utf8'));
    }
    put('.tropis/docs-site/package.json', '{}\n');
    put('.tropis/docs-site/node_modules/vitepress/package.json', '{}\n');
    put('.tropis/docs-site/node_modules/vitepress/bin/vitepress.js', GENERATOR);
    return root;
  };

  const written = (dir) => readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.html')).sort()
    .map((f) => [f, readFileSync(join(dir, f), 'utf8')]);

  /**
   * The command run with TMPDIR set, to a link to a folder when `linked`: in a process of
   * its own, because Jest's copy of the environment is not the one os.tmpdir() reads.
   */
  const run = (root, linked, args) => {
    const scratch = mkdtempSync(join(tmpdir(), 'user-docs-tmp-'));
    mkdirSync(join(scratch, 'real'));
    symlinkSync(join(scratch, 'real'), join(scratch, 'link'));
    const env = { ...process.env, TMPDIR: join(scratch, linked ? 'link' : 'real'), DOCS_SEEN: join(scratch, 'seen') };
    delete env.GITHUB_ACTIONS;
    const r = spawnSync(process.execPath, [join(root, '.tropis/scripts/user-docs.mjs'), ...args], { env, encoding: 'utf8', timeout: 30000 });
    const seen = existsSync(env.DOCS_SEEN) ? readFileSync(env.DOCS_SEEN, 'utf8') : null;
    return { status: r.status, stderr: r.stderr, seen, real: join(realpathSync(scratch), 'real') };
  };

  // covers integration: user-docs-build-behind-a-linked-folder#1
  // covers integration: user-docs-build-behind-a-linked-folder#3
  it('builds the same pages as without the link', () => {
    const root = project();
    const build = (linked) => {
      const out = join(root, linked ? 'linked' : 'plain');
      const r = run(root, linked, ['build', '--out', out, '--version', '1.0']);
      expect({ status: r.status, stderr: r.stderr }).toMatchObject({ status: 0 });
      return written(out);
    };
    const plain = build(false);
    expect(plain.map(([f]) => f)).toContain('latest/install.html');
    expect(build(true)).toEqual(plain);
  });

  // covers integration: user-docs-build-behind-a-linked-folder#2
  it('previews from the resolved folder', () => {
    const r = run(project(), true, ['preview']);
    expect({ status: r.status, stderr: r.stderr }).toMatchObject({ status: 0 });
    expect(r.seen.startsWith(r.real)).toBe(true);
  });
});
