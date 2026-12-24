// Level: integration
/**
 * The testing page (framework/DECISIONS.md, FW-135): built from a throwaway project with
 * history, offline and against a fake `gh` and a bare origin, and read back from the
 * JSON the builder writes into the page.
 *
 * Every concrete tag here is built from parts, as in guards/coverage.test.js.
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const shipped = resolve(here, '../scripts');
const TIMEOUT = 120000;

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = (prefix) => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  roots.push(dir);
  return dir;
};
const put = (root, file, text) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};

const GIT_ENV = {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
};
const git = (dir, args, extra = {}) => {
  const r = spawnSync('git', args, { cwd: dir, env: { ...process.env, ...GIT_ENV, ...extra }, encoding: 'utf8', timeout: TIMEOUT });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};
const commit = (dir, day, message) => {
  git(dir, ['add', '-A']);
  const when = `${day}T12:00:00Z`;
  git(dir, ['commit', '-q', '--no-verify', '-m', message], { GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when });
  return git(dir, ['rev-parse', 'HEAD']);
};

const COV = `cov${'ers'}`;
const tagLine = (level, refs) => `// ${COV} ${level}: ${refs}\n`;

const CATALOG = `- id: old
  title: Old & shipped
  status: shipped
  acceptanceCriteria:
    - Old one.
    - Old two.
- id: fresh
  title: Fresh </script><b>work</b>
  status: building
  acceptanceCriteria:
    - Fresh one.
    - Fresh two.
- id: later
  title: Later
  status: idea
  acceptanceCriteria:
    - Not owed yet.
`;

/** A project with the framework's scripts installed and two days of history. */
function project() {
  const dir = scratch('testing-page-');
  mkdirSync(join(dir, '.tropis/templates'), { recursive: true });
  cpSync(shipped, join(dir, '.tropis/scripts'), { recursive: true });
  cpSync(resolve(here, '../templates/testing-page.html'), join(dir, '.tropis/templates/testing-page.html'));
  writeFileSync(join(dir, '.tropis/package.json'), '{"type":"module"}\n');
  symlinkSync(resolve(here, '../node_modules'), join(dir, '.tropis/node_modules'));
  writeFileSync(join(dir, '.gitignore'), '.tropis/node_modules\ndocs/testing/\n');
  git(dir, ['init', '-q', '-b', 'main']);
  put(dir, 'feature-catalog.yaml', CATALOG);
  commit(dir, '2026-11-01', 'start');
  put(dir, 'test/fresh.test.js', tagLine('unit', 'fresh#1'));
  commit(dir, '2026-11-02', 'first tag');
  return dir;
}

const build = (dir, args = [], env = {}) => spawnSync('node', [join(dir, '.tropis/scripts/build-testing-page.mjs'), ...args], {
  cwd: dir, env: { ...process.env, ...GIT_ENV, ...env }, encoding: 'utf8', timeout: TIMEOUT,
});
const pagePath = (dir) => join(dir, 'docs/testing/index.html');
const dataOf = (dir) => JSON.parse(readFileSync(pagePath(dir), 'utf8').match(/const DATA = (.*);\n/)[1]);

describe('the page, built offline', () => {
  let dir;
  let run;
  let data;
  beforeAll(() => {
    dir = project();
    run = build(dir, ['--offline']);
    data = dataOf(dir);
  });

  // covers integration: testing-page-shows-all-of-testing#1
  it('is written to docs/testing/index.html, which git ignores, and its path printed as the board does', () => {
    expect(run.status).toBe(0);
    expect(run.stdout).toBe(`${pagePath(dir)}\nOpen it in a browser.\n`);
    expect(existsSync(pagePath(dir))).toBe(true);
    expect(git(dir, ['status', '--porcelain', '-uall'])).toBe('');
  });

  // covers integration: testing-page-shows-all-of-testing#2, criteria-gaps-split-new-from-legacy#2
  it('shows each criterion of building and shipped items with its levels and legacy, the split, and the trend', () => {
    expect(data.items.map((i) => i.id)).toEqual(['fresh', 'old']);
    const fresh = data.items[0];
    expect(fresh).toMatchObject({ s: 'building', lg: false });
    expect(fresh.c[0]).toEqual({ text: 'Fresh one.', lv: ['unit'], at: ['test/fresh.test.js:1 (unit)'] });
    expect(fresh.c[1].lv).toEqual([]);
    expect(data.items[1].lg).toBe(true);
    expect(data.split).toEqual({ newWork: { criteria: 2, covered: 1, gaps: 1 }, legacy: { criteria: 2, covered: 0 } });
    expect(data.trend.points.map((p) => p.day)).toEqual(['2026-11-02']);
    const template = readFileSync(resolve(here, '../templates/testing-page.html'), 'utf8');
    for (const label of ['Gaps owed', 'Building', 'Shipped', 'Legacy']) expect(template).toContain(`"${label}"]`);
    expect(template).toContain('<polyline');
  });

  // covers integration: testing-page-shows-all-of-testing#3
  it('reads every code stage as not measured, saying why, with no total', () => {
    expect(data.reports.map((r) => [r.stage, r.state, r.why])).toEqual(
      ['sanity', 'unit', 'integration', 'end-to-end'].map((s) => [s, 'not measured', 'not asked: built with --offline']),
    );
  });

  // covers integration: testing-page-shows-all-of-testing#4, testing-page-shows-all-of-testing#5
  it('says what is not set up yet, and that no check by hand is recorded', () => {
    expect(data.coverageFile).toBeNull();
    expect(data.coverageFileName).toBe('docs/playbooks/test-coverage.yaml');
    expect(data.strategy).toEqual({ why: 'Not set up yet: docs/playbooks/test-strategy.md does not exist.' });
    expect(data.checks).toEqual([]);
  });

  // covers unit: testing-page-shows-all-of-testing#1
  it('keeps backlog text from ending the script or the title', () => {
    const html = readFileSync(pagePath(dir), 'utf8');
    expect(html).not.toContain('</script><b>');
    expect(data.items[0].t).toBe('Fresh </script><b>work</b>');
  });

  // covers unit: testing-page-shows-all-of-testing#6
  it('links to the backlog board', () => {
    expect(readFileSync(pagePath(dir), 'utf8')).toContain('<a href="../backlog-board/index.html">Backlog board</a>');
  });
});

describe('the page in a project set up from this release', () => {
  // covers integration: testing-page-shows-all-of-testing#1
  it('builds, its template installed beside the board\'s', () => {
    const dir = scratch('testing-page-setup-');
    git(dir, ['init', '-q', '-b', 'main']);
    const setup = spawnSync('bash', [resolve(here, '../scripts/set-up-project.sh'), dir], { encoding: 'utf8', timeout: TIMEOUT });
    expect(setup.status).toBe(0);
    expect(existsSync(join(dir, '.tropis/templates/testing-page.html'))).toBe(true);
    symlinkSync(resolve(here, '../node_modules'), join(dir, '.tropis/node_modules'));
    const run = build(dir, ['--offline']);
    expect(run.stderr).toBe('');
    expect(run.status).toBe(0);
    expect(existsSync(pagePath(dir))).toBe(true);
  });
});

describe('the criteria list on the page', () => {
  /** The page's own filter and chip code, run here as the browser runs it. */
  const page = () => {
    const html = readFileSync(resolve(here, '../templates/testing-page.html'), 'utf8');
    const cls = html.match(/^const cls = .*$/m)[0];
    const from = html.indexOf('const FILTERS');
    const to = html.indexOf('return out.map(', from);
    const code = `${cls}\n${html.slice(from, html.indexOf('\n}\n', to) + 3)}\nreturn { on, shown, runs };`;
    return new Function(code)();
  };
  const items = [
    { id: 'owes', s: 'building', lg: false, c: [{ lv: ['unit'] }, { lv: [] }, { lv: [] }] },
    { id: 'done', s: 'shipped', lg: false, c: [{ lv: ['unit'] }] },
    { id: 'old', s: 'shipped', lg: true, c: [{ lv: [] }, { lv: [] }] },
  ];

  // covers unit: testing-page-shows-all-of-testing#2
  it('opens on gaps owed, and any combination of filters narrows it', () => {
    const { on, shown } = page();
    const ids = () => items.filter(shown).map((i) => i.id);
    expect(ids()).toEqual(['owes']);
    on.clear();
    expect(ids()).toEqual(['owes', 'done', 'old']);
    on.add('shipped');
    expect(ids()).toEqual(['done', 'old']);
    on.clear();
    on.add('legacy');
    expect(ids()).toEqual(['old']);
    on.add('building');
    expect(ids()).toEqual(['owes', 'old']);
    on.add('gaps');
    expect(ids()).toEqual(['owes']);
  });

  // covers unit: testing-page-shows-all-of-testing#2, criteria-gaps-split-new-from-legacy#2
  it('marks each criterion with its levels, a gap, or legacy, consecutive ones sharing a chip', () => {
    const { runs } = page();
    expect(runs(items[0]).map((r) => [r.label, r.mark, r.cls])).toEqual([['1', 'unit', 'unit'], ['2\u20133', 'gap', 'gap']]);
    expect(runs(items[2]).map((r) => [r.label, r.mark, r.cls])).toEqual([['1\u20132', 'legacy', '']]);
  });
});

describe('a tag in a hidden folder the project names', () => {
  // covers integration: covers-tags-count-in-a-projects-own-tooling-folder#1
  it('counts on the page and in its trend, with where it is', () => {
    const dir = project();
    put(dir, '.checks/more.test.js', tagLine('unit', 'fresh#2'));
    commit(dir, '2026-11-03', 'a tag nobody reads');
    expect(build(dir, ['--offline']).status).toBe(0);
    expect(dataOf(dir).split.newWork).toEqual({ criteria: 2, covered: 1, gaps: 1 });
    put(dir, '.tropis/project.json', '{ "tagFolders": [".checks"] }\n');
    commit(dir, '2026-11-04', 'the folder is named');
    expect(build(dir, ['--offline']).status).toBe(0);
    const data = dataOf(dir);
    expect(data.items[0].c[1]).toEqual({ text: 'Fresh two.', lv: ['unit'], at: ['.checks/more.test.js:1 (unit)'] });
    expect(data.split.newWork).toEqual({ criteria: 2, covered: 2, gaps: 0 });
    expect(data.trend.points.map((p) => [p.day, p.newWork.covered])).toEqual([['2026-11-02', 1], ['2026-11-03', 2], ['2026-11-04', 2]]);
  });
});

describe('a criterion that says why it is not tested', () => {
  const page = () => {
    const html = readFileSync(resolve(here, '../templates/testing-page.html'), 'utf8');
    const cls = html.match(/^const cls = .*$/m)[0];
    const from = html.indexOf('const FILTERS');
    const to = html.indexOf('return out.map(', from);
    const code = `${cls}\n${html.slice(from, html.indexOf('\n}\n', to) + 3)}\nreturn { on, shown, runs };`;
    return new Function(code)();
  };

  // covers unit: item-ships-only-with-every-criterion-covered#2
  it('is marked untested, owes no gap, and shows its reason', () => {
    const { shown, runs } = page();
    const item = { id: 'said', s: 'shipped', lg: false, c: [{ lv: ['unit'] }, { lv: [], ut: 'Only the notes say it.' }, { lv: [], ut: 'Nor this.' }] };
    expect(shown(item)).toBe(false);
    expect(runs(item).map((r) => [r.label, r.mark, r.cls])).toEqual([['1', 'unit', 'unit'], ['2\u20133', 'untested', '']]);
    const owes = { ...item, c: [...item.c, { lv: [] }] };
    expect(shown(owes)).toBe(true);
    expect(runs(owes).at(-1)).toMatchObject({ label: '4', mark: 'gap', cls: 'gap' });
    const template = readFileSync(resolve(here, '../templates/testing-page.html'), 'utf8');
    expect(template).toContain(`c.ut ? chip("untested") + '<span class="why">' + esc(c.ut) + '</span>'`);
    expect(template).toContain('+ untestedFig(S.newWork)');
  });

  // covers integration: item-ships-only-with-every-criterion-covered#2
  it('carries its reason into the page and out of the gaps owed', () => {
    const dir = project();
    put(dir, 'feature-catalog.yaml', CATALOG.replace('    - Fresh two.\n', '    - Fresh two.\n  untested:\n    2: Only the release notes say it.\n'));
    commit(dir, '2026-11-03', 'reason');
    expect(build(dir, ['--offline']).status).toBe(0);
    const data = dataOf(dir);
    expect(data.items[0].c[1]).toEqual({ text: 'Fresh two.', lv: [], ut: 'Only the release notes say it.', at: [] });
    expect(data.split.newWork).toEqual({ criteria: 2, covered: 1, gaps: 0 });
  });
});

describe('the page shows the coverage file, the strategy and the checks by hand', () => {
  // covers integration: testing-page-shows-all-of-testing#4, testing-page-shows-all-of-testing#5
  it('as the project keeps them', () => {
    const dir = project();
    put(dir, 'docs/playbooks/test-coverage.yaml', [
      'paths:',
      '  - path: test/',
      '    automated: test/',
      '  - path: feature-catalog.yaml',
      '    none: the backlog, not the product',
      'screens:',
      '  - id: home',
      '    journeys:',
      '      - journey: read it',
      '        manual: judged by hand',
      '',
    ].join('\n'));
    put(dir, 'docs/playbooks/test-strategy.md', [
      '# Strategy', '', '## Test levels', '',
      '| Level | What it proves |', '|---|---|', '| `unit` | Each rule. |', '| `by hand` | How it looks. |',
      '', '## Other', '| a | b |', '|---|---|', '| c | d |', '',
    ].join('\n'));
    put(dir, 'docs/verification/2026-11-01-older.md', '### 2026-11-01 — Older (page look)\n\n- **Result:** pass\n');
    put(dir, 'docs/verification/2026-11-03-newer.md', '### 2026-11-03 — Newer (page look)\n\n- **Result:** fail — step 2\n');
    put(dir, 'docs/verification/2026-11-02-waiting.md', '### 2026-11-02 — Waiting (page look)\n\n- **Result:** pending\n');
    expect(build(dir, ['--offline']).status).toBe(0);
    const data = dataOf(dir);
    expect(data.coverageFile.kinds.paths).toEqual([
      { id: 'test/', mark: 'automated', says: 'test/' },
      { id: 'feature-catalog.yaml', mark: 'none', says: 'the backlog, not the product' },
    ]);
    expect(data.coverageFile.kinds.screens).toEqual([{ id: 'home — read it', mark: 'manual', says: 'judged by hand' }]);
    expect(Array.isArray(data.coverageFile.findings)).toBe(true);
    expect(data.strategy).toEqual({ header: ['Level', 'What it proves'], rows: [['`unit`', 'Each rule.'], ['`by hand`', 'How it looks.']] });
    expect(data.checks).toEqual([
      { date: '2026-11-03', subject: 'Newer (page look)', result: 'fail — step 2' },
      { date: '2026-11-02', subject: 'Waiting (page look)', result: 'pending' },
      { date: '2026-11-01', subject: 'Older (page look)', result: 'pass' },
    ]);
  });

  // covers integration: testing-page-shows-all-of-testing#4, testing-page-shows-all-of-testing#5
  it('says when the strategy has no Test levels table, and shows the newest 15 checks', () => {
    const dir = project();
    put(dir, 'docs/playbooks/test-strategy.md', '# Strategy\n\nNo table yet.\n');
    for (let d = 1; d <= 17; d += 1) {
      const day = `2026-10-${String(d).padStart(2, '0')}`;
      put(dir, `docs/verification/${day}-c.md`, `### ${day} — Check ${d} (page look)\n\n- **Result:** pass\n`);
    }
    expect(build(dir, ['--offline']).status).toBe(0);
    const data = dataOf(dir);
    expect(data.strategy).toEqual({ why: 'Not set up yet: docs/playbooks/test-strategy.md has no Test levels table.' });
    expect(data.checks).toHaveLength(15);
    expect(data.checks[0].date).toBe('2026-10-17');
    expect(data.checks[14].date).toBe('2026-10-03');
  });
});

describe('a check by hand whose screen changed since', () => {
  const SCREENS = [
    'screens:',
    '  - id: home',
    '    sources: [src/start/]',
    '    journeys: [{ journey: read it, manual: by eye }]',
    '',
  ].join('\n');
  const ENTRY = 'docs/verification/2026-11-02-home-reads-well.md';
  const staged = () => {
    const dir = project();
    put(dir, 'docs/playbooks/test-coverage.yaml', SCREENS);
    put(dir, 'src/start/page.ts', 'one\n');
    put(dir, ENTRY, [
      '### 2026-11-02 — Home reads well (page look)', '',
      '- **Screens:** `home`', '- **Result:** pass', '- **Closes:** `fresh` — "Fresh two."', '',
    ].join('\n'));
    put(dir, 'docs/verification/2026-11-01-unrelated.md', '### 2026-11-01 — Unrelated (page look)\n\n- **Result:** pass\n');
    commit(dir, '2026-11-03', 'check');
    return dir;
  };
  const fresh2 = (data) => data.items.find((i) => i.id === 'fresh').c[1].lv;

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('counts the check while its screen is unchanged, and marks nothing stale', () => {
    const dir = staged();
    put(dir, 'src/other.ts', 'one\n');
    commit(dir, '2026-11-04', 'elsewhere');
    expect(build(dir, ['--offline']).status).toBe(0);
    const data = dataOf(dir);
    expect(fresh2(data)).toEqual(['by hand']);
    expect(data.checks.map((c) => c.stale)).toEqual([undefined, undefined]);
    expect(data.staleUnknown).toBe(null);
  });

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('stops counting it once a file behind its screen changes, and marks it stale with the files', () => {
    const dir = staged();
    const at = git(dir, ['rev-parse', '--short=7', 'HEAD']);
    for (const f of ['a', 'b', 'c', 'd', 'e']) put(dir, `src/start/${f}.ts`, 'new\n');
    put(dir, 'src/start/page.ts', 'two\n');
    commit(dir, '2026-11-04', 'home changed');
    expect(build(dir, ['--offline']).status).toBe(0);
    const data = dataOf(dir);
    expect(fresh2(data)).toEqual([]);
    expect(data.checks).toEqual([
      {
        date: '2026-11-02', subject: 'Home reads well (page look)', result: 'pass',
        stale: { since: at, changed: ['src/start/a.ts', 'src/start/b.ts', 'src/start/c.ts', 'src/start/d.ts', 'src/start/e.ts', 'src/start/page.ts'] },
      },
      { date: '2026-11-01', subject: 'Unrelated (page look)', result: 'pass' },
    ]);
  });

  // covers unit: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('draws the mark after the result in the gap colour, at most three files, and says what stale means', () => {
    const template = readFileSync(resolve(here, '../templates/testing-page.html'), 'utf8');
    const line = template.split('\n').find((l) => l.startsWith('const staleMark = '));
    // eslint-disable-next-line no-new-func
    const staleMark = new Function(`${line}\nreturn staleMark;`)();
    expect(staleMark({ since: 'abc1234', changed: ['a', 'b'] })).toBe('stale: a, b changed since abc1234');
    expect(staleMark({ since: 'abc1234', changed: ['a', 'b', 'c', 'd', 'e'] })).toBe('stale: a, b, c and 2 more changed since abc1234');
    expect(template).toContain('.stale{display:block;font-size:12px;color:var(--red);font-weight:500}');
    expect(template).toContain("md(c.result) + (c.stale ? '<span class=\"stale\">' + esc(staleMark(c.stale)) + '</span>' : \"\")");
    expect(template).toContain('A passed check whose screen has changed since is stale, and no longer counts as covering its criteria.');
  });

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('says when it cannot tell which checks are stale, and leaves every passed check counted', () => {
    const dir = staged();
    put(dir, 'docs/playbooks/test-coverage.yaml', 'screens: [\n');
    put(dir, 'src/start/page.ts', 'two\n');
    commit(dir, '2026-11-04', 'broken coverage file');
    expect(build(dir, ['--offline']).status).toBe(0);
    const data = dataOf(dir);
    expect(data.staleUnknown).toBe('Cannot tell which checks are stale: docs/playbooks/test-coverage.yaml does not parse.');
    expect(fresh2(data)).toEqual(['by hand']);
    const template = readFileSync(resolve(here, '../templates/testing-page.html'), 'utf8');
    expect(template).toContain("(DATA.staleUnknown ? '<p class=\"note\" style=\"margin:0 0 8px\">' + esc(DATA.staleUnknown) + '</p>' : \"\")");
  });
});

describe('the newest report for the code on the main branch', () => {
  const LCOV = (file, lf, lh) => `SF:/w/${file}\nLF:${lf}\nLH:${lh}\nend_of_record\n`;

  /**
   * A project whose origin is a bare repository reported as a GitHub one by a git shim,
   * a fake gh answering from `artifacts`, and main at C3: C1 code, C2 a code change, C3
   * prose alone (pipeline/prose.txt lists notes/).
   */
  function hosted(artifacts, downloads) {
    const dir = project();
    put(dir, 'pipeline/prose.txt', 'notes/\n');
    put(dir, 'src/x.js', 'one\n');
    const c1 = commit(dir, '2026-11-03', 'C1');
    put(dir, 'src/x.js', 'two\n');
    const c2 = commit(dir, '2026-11-03', 'C2');
    put(dir, 'notes/n.md', 'prose\n');
    const c3 = commit(dir, '2026-11-03', 'C3');
    const bare = scratch('testing-page-origin-');
    git(bare, ['init', '-q', '--bare']);
    git(dir, ['remote', 'add', 'origin', bare]);
    git(dir, ['push', '-q', 'origin', 'main']);
    const bin = scratch('testing-page-bin-');
    const realGit = spawnSync('which', ['git'], { encoding: 'utf8' }).stdout.trim();
    writeFileSync(join(bin, 'git'), `#!/bin/sh\nif [ "$1 $2 $3" = "remote get-url origin" ]; then echo https://github.com/acme/widgets.git; exit 0; fi\nexec ${realGit} "$@"\n`);
    const fixtures = scratch('testing-page-gh-');
    const shas = { c1, c2, c3 };
    writeFileSync(join(fixtures, 'artifacts.json'), JSON.stringify({
      artifacts: artifacts.map((a) => ({ ...a, workflow_run: { id: a.run, head_sha: shas[a.on] } })),
    }));
    for (const [run, lcov] of Object.entries(downloads)) writeFileSync(join(fixtures, `run-${run}.lcov`), lcov);
    writeFileSync(join(bin, 'gh'), `#!/usr/bin/env node
const { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const args = process.argv.slice(2);
const F = ${JSON.stringify(fixtures)};
appendFileSync(join(F, 'log'), JSON.stringify(args) + '\\n');
if (args[0] === 'api' && args[1] === 'repos/{owner}/{repo}') { process.stdout.write('{"default_branch":"main"}'); process.exit(0); }
if (args[0] === 'api' && args[1].startsWith('repos/{owner}/{repo}/actions/artifacts')) { process.stdout.write(readFileSync(join(F, 'artifacts.json'), 'utf8')); process.exit(0); }
if (args[0] === 'run' && args[1] === 'download') {
  const lcov = join(F, 'run-' + args[2] + '.lcov');
  if (!existsSync(lcov)) { process.stderr.write('HTTP 403: nope\\n'); process.exit(1); }
  const out = args[args.indexOf('-D') + 1];
  mkdirSync(out, { recursive: true });
  copyFileSync(lcov, join(out, 'lcov.info'));
  process.exit(0);
}
process.stderr.write('unexpected gh ' + args.join(' ') + '\\n'); process.exit(1);
`);
    chmodSync(join(bin, 'git'), 0o755);
    chmodSync(join(bin, 'gh'), 0o755);
    const env = { PATH: `${bin}:${process.env.PATH}` };
    const asked = () => (existsSync(join(fixtures, 'log'))
      ? readFileSync(join(fixtures, 'log'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
      : []);
    const downloadsOf = (run) => asked().filter((a) => a[0] === 'run' && a[2] === String(run)).length;
    return { dir, env, shas, asked, downloadsOf };
  }

  // covers integration: testing-page-shows-all-of-testing#3
  it('takes the newest report whose code is main\'s, passes over a code change and an expired one, and adds nothing up', () => {
    const { dir, env, shas, downloadsOf } = hosted([
      { id: 4, name: 'tropis-coverage-unit', expired: true, created_at: '2026-11-03T15:00:00Z', run: 40, on: 'c3' },
      { id: 3, name: 'tropis-coverage-unit', expired: false, created_at: '2026-11-03T14:00:00Z', run: 30, on: 'c1' },
      { id: 2, name: 'tropis-coverage-unit', expired: false, created_at: '2026-11-03T13:00:00Z', run: 20, on: 'c2' },
      { id: 5, name: 'tropis-coverage-integration', expired: false, created_at: '2026-11-03T13:00:00Z', run: 50, on: 'c2' },
    ], { 20: LCOV('a.js', 10, 9) + LCOV('b.js', 4, 1), 30: LCOV('a.js', 10, 1) });
    const r = build(dir, [], env);
    expect(r.status).toBe(0);
    const [sanity, unit, integration, e2e] = dataOf(dir).reports;
    expect(unit).toMatchObject({ state: 'measured', run: 20, sha: shas.c2, main: shas.c3 });
    expect(unit.rows).toEqual([
      { path: 'b.js', LF: 4, LH: 1 },
      { path: 'a.js', LF: 10, LH: 9 },
    ]);
    expect(integration).toEqual({ stage: 'integration', state: 'not measured', why: "could not download run 50's report: gh failed: HTTP 403: nope" });
    expect(sanity.why).toBe('no tropis-coverage-sanity report among the newest 100 artifacts');
    expect(e2e.state).toBe('not measured');
    expect(readFileSync(pagePath(dir), 'utf8')).not.toMatch(/total/i);
    expect(downloadsOf(20)).toBe(1);
    expect(downloadsOf(30)).toBe(0);
    expect(build(dir, [], env).status).toBe(0);
    expect(downloadsOf(20)).toBe(1);
    expect(dataOf(dir).reports[1].state).toBe('measured');
  });

  // covers integration: testing-page-shows-all-of-testing#3
  it('reads not measured when no report is for the code on main', () => {
    const { dir, env } = hosted([
      { id: 3, name: 'tropis-coverage-unit', expired: false, created_at: '2026-11-03T14:00:00Z', run: 30, on: 'c1' },
    ], { 30: LCOV('a.js', 10, 1) });
    expect(build(dir, [], env).status).toBe(0);
    expect(dataOf(dir).reports[1]).toEqual({
      stage: 'unit', state: 'not measured', why: 'none of the newest 1 tropis-coverage-unit reports is for the code on main',
    });
  });

  // covers integration: testing-page-shows-all-of-testing#3
  it('counts code moved onto a prose path as a code change, as the pipeline does', () => {
    const { dir, env } = hosted([
      { id: 3, name: 'tropis-coverage-unit', expired: false, created_at: '2026-11-03T14:00:00Z', run: 30, on: 'c3' },
    ], { 30: LCOV('a.js', 10, 1) });
    git(dir, ['mv', 'src/x.js', 'notes/x.js']);
    commit(dir, '2026-11-04', 'C4');
    git(dir, ['push', '-q', 'origin', 'main']);
    expect(build(dir, [], env).status).toBe(0);
    expect(dataOf(dir).reports[1].state).toBe('not measured');
  });

  // covers integration: testing-page-shows-all-of-testing#3
  it('asks GitHub nothing with --offline', () => {
    const { dir, env, asked } = hosted([], {});
    expect(build(dir, ['--offline'], env).status).toBe(0);
    expect(asked()).toEqual([]);
    expect(build(dir, [], env).status).toBe(0);
    expect(asked().length).toBeGreaterThan(0);
  });
});

describe('the command and its files', () => {
  // covers unit: testing-page-shows-all-of-testing#1
  it('is npm run testing, installed with its scripts, its page and reports kept out of commits', () => {
    const pkg = JSON.parse(readFileSync(resolve(here, '../templates/package.json'), 'utf8'));
    expect(pkg.scripts.testing).toBe('node ./scripts/build-testing-page.mjs');
    const installed = readFileSync(join(shipped, 'installed-scripts.txt'), 'utf8').split('\n');
    for (const f of ['build-testing-page.mjs', 'criteria-history.mjs', 'coverage-reports.mjs']) expect(installed).toContain(f);
    expect(readFileSync(join(shipped, 'set-up-project.sh'), 'utf8')).toContain("append_once .gitignore 'docs/testing/'");
  });
});
