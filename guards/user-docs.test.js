// Level: unit
/**
 * The product's user documentation: the skeleton setup writes into docs/user/, and what
 * scripts/user-docs.mjs decides before VitePress runs — the settings, the published
 * versions, the release notes as published, the sidebar. The build itself needs the
 * generator installed, so it is not run here; the plan that added it records a build
 * and a browser check of the picker, the newer-version line and the search.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PARTS, SKELETON, main, publishedNotes, publishedVersions, settingsOf, sidebarOf, titleOf,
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

  // covers unit: product-docs-are-published-per-release#5
  it('leave out an Unreleased heading with words after it, and keep headings inside a code block', () => {
    const text = '# Notes\n\n## [Unreleased] — next\n\n- Not yet.\n\n```\n## 9.9.9\n```\n\n- Still not.\n\n## 1.0.0\n\n```\n## not a heading\nChecked on staging: shown\n```\n';
    expect(publishedNotes(text)).toBe('# Notes\n\n## 1.0.0\n\n```\n## not a heading\nChecked on staging: shown\n```\n');
  });

  // covers unit: product-docs-are-published-per-release#5
  it('get a heading when the file has none', () => {
    expect(publishedNotes('## 1.0.0\n\n- First.\n')).toBe('# Release notes\n\n## 1.0.0\n\n- First.\n');
  });
});

describe('the sidebar', () => {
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
