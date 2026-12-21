// Level: unit
/**
 * Tests scripts/test-coverage.mjs case by case on invented projects: the path patterns,
 * the coverage file's shape and marks, the comparison with what the readers find, the
 * readers named in .tropis/project.json, the source paths read from git, the command
 * line, the coverage template, the operator guide's guidance and setup's copies. Not
 * installed: the installed guard, test-coverage-file.test.js, runs the check on a
 * project; this one runs it on invented projects. Reads files beside it, never
 * FRAMEWORK_ROOT.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import YAML from 'yaml';
import {
  COVERAGE_FILE, pathPattern, coverageFindings, projectCoverage,
} from '../scripts/test-coverage.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const read = (p) => readFileSync(resolve(repo, p), 'utf8');
const SCRIPT = resolve(repo, 'scripts/test-coverage.mjs');

const F = 'docs/playbooks/test-coverage.yaml';
const NO_FILE = 'No docs/playbooks/test-coverage.yaml: test coverage is not checked. To start, copy .tropis/templates/test-coverage.yaml there (.tropis/README.md, Your test strategy).';
const NO_ENDPOINTS = 'Endpoints are not checked against the code: .tropis/project.json names no testCoverage.endpoints reader.';
const NO_SCREENS = 'Screens are not checked against the code: .tropis/project.json names no testCoverage.screens reader.';
const NO_GIT = 'Source paths are not checked: the repository root is not a git checkout.';
const ALL_MATCH = 'Test coverage: every listed entry matches what the readers find.';

const NOTHING = { endpoints: null, screens: null, paths: null };
const check = (text, over = {}) => coverageFindings({
  text,
  found: over.found ?? NOTHING,
  exists: over.exists ?? (() => true),
  backlog: over.backlog ?? new Map(),
});

// Git run only in the invented project, never against this repository.
const GIT_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], { cwd, encoding: 'utf8', env: GIT_ENV });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
};

let made = [];
const project = (files, { gitInit = true, inside } = {}) => {
  const dir = inside ? join(inside, 'nested') : mkdtempSync(join(tmpdir(), 'test-coverage-'));
  if (!inside) made.push(dir);
  mkdirSync(dir, { recursive: true });
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), text);
  }
  if (gitInit) {
    git(dir, 'init', '-q');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'x');
  }
  return dir;
};
afterEach(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
  made = [];
});

const config = (testCoverage) => JSON.stringify({ testCoverage });

describe('a paths pattern', () => {
  // covers unit: new-work-stays-on-the-test-strategy#3
  it('matches as decision 3 says', () => {
    const m = (p, f) => pathPattern(p).test(f);
    expect([m('src/', 'src/a.js'), m('src/', 'src/x/b.js'), m('src/', 'srcx/a.js'), m('src/', 'src')]).toEqual([true, true, false, false]);
    expect([m('**/*.test.js', 'a.test.js'), m('**/*.test.js', 'x/y/a.test.js'), m('**/*.test.js', 'a.test.jsx')]).toEqual([true, true, false]);
    expect([m('*.md', 'README.md'), m('*.md', 'docs/a.md')]).toEqual([true, false]);
    expect(m('docs/**', 'docs/a/b.md')).toBe(true);
    expect([m('package.json', 'package.json'), m('package.json', 'x/package.json'), m('package.json', 'package.jsonx'), m('package.json', 'packageXjson')]).toEqual([true, false, false, false]);
    expect([m('a?c', 'abc'), m('a?c', 'a/c')]).toEqual([true, false]);
    expect([m('a+b.js', 'a+b.js'), m('a+b.js', 'aab.js'), m('a.js', 'aXjs')]).toEqual([true, false, false]);
  });
});

describe('the coverage file\'s shape', () => {
  // covers unit: new-work-stays-on-the-test-strategy#1
  it('names a file that does not parse, or is not a map, and checks nothing else', () => {
    const bad = check('endpoints: [\n');
    expect(bad).toHaveLength(1);
    expect(bad[0]).toMatch(new RegExp(`^${F}: not valid YAML: \\S`));
    expect(check('- a\n- b\n')).toEqual([`${F}: must be a map with endpoints, screens and paths lists`]);
  });

  // covers unit: new-work-stays-on-the-test-strategy#1
  it('names a key that is not a list', () => {
    expect(check('endpoints: 3\n')).toEqual([`${F}: endpoints must be a list`]);
  });

  // covers unit: new-work-stays-on-the-test-strategy#1
  it('names an endpoint with no id, one listed twice, and each not marked with exactly one mark', () => {
    expect(check('endpoints:\n  - automated: t/\n')).toEqual([`${F}: endpoints entry 1 has no id`]);
    expect(check('endpoints:\n  - id: GET /a\n    automated: t/\n  - id: GET /a\n    manual: why\n')).toEqual([`${F}: endpoint GET /a is listed twice`]);
    const mark = (id) => `${F}: endpoint ${id} must be marked with exactly one of automated, manual or planned`;
    expect(check([
      'endpoints:',
      '  - id: GET /none',
      '  - id: GET /two',
      '    automated: t/',
      '    manual: why',
      '  - id: GET /nonemark',
      '    none: prose',
    ].join('\n'))).toEqual([mark('GET /none'), mark('GET /two'), mark('GET /nonemark')]);
  });

  // covers unit: new-work-stays-on-the-test-strategy#1
  it('names a screen with no journeys, an empty list, a journey with no name and one with no mark', () => {
    expect(check([
      'screens:',
      '  - id: a',
      '  - id: b',
      '    journeys: []',
      '  - id: c',
      '    journeys:',
      '      - automated: t/',
      '  - id: d',
      '    journeys:',
      '      - journey: open it',
    ].join('\n'))).toEqual([
      `${F}: screen a names no journey`,
      `${F}: screen b names no journey`,
      `${F}: screen c has a journey with no name`,
      `${F}: screen d, journey open it must be marked with exactly one of automated, manual or planned`,
    ]);
  });

  // covers unit: new-work-stays-on-the-test-strategy#1
  it('names a paths entry with no path, one listed twice, and one with no mark', () => {
    expect(check([
      'paths:',
      '  - none: why',
      '  - path: src/',
      '    automated: t/',
      '  - path: src/',
      '    none: why',
      '  - path: lib/',
    ].join('\n'))).toEqual([
      `${F}: paths entry 1 has no path`,
      `${F}: paths entry src/ is listed twice`,
      `${F}: paths entry lib/ must be marked with exactly one of automated, manual, planned or none`,
    ]);
  });
});

describe('a screen\'s sources', () => {
  const screen = (sources) => [
    'screens:',
    '  - id: settings',
    ...(sources === undefined ? [] : [`    sources: ${sources}`]),
    '    journeys: [{ journey: read it, manual: by eye }]',
  ].join('\n');

  // covers unit: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('names sources that are not a list of path patterns', () => {
    const bad = `${F}: screen settings: sources must be a list of path patterns`;
    expect([check(screen('src/')), check(screen('[src/, 3]')), check(screen("[src/, '']")), check(screen('[src/, [a]]'))])
      .toEqual([[bad], [bad], [bad], [bad]]);
  });

  // covers unit: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('names a pattern that matches no tracked file, where the tracked files were read', () => {
    const paths = ['src/settings/a.ts', 'src/shared/form.ts', 'README.md'];
    expect(check(screen('[src/settings/, src/gone/, src/shared/form.ts]'), { found: { endpoints: null, screens: null, paths } })
      .filter((f) => f.includes('sources'))).toEqual([
      `${F}: screen settings: sources pattern src/gone/ matches no tracked file`,
    ]);
    expect(check(screen('[src/gone/]'))).toEqual([]);
  });

  // covers unit: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('passes a good list and an absent one', () => {
    const found = { endpoints: null, screens: null, paths: ['src/settings/a.ts'] };
    const tail = '\npaths:\n  - path: src/\n    manual: by eye\n';
    expect(check(screen('[src/settings/, "src/**/*.ts"]') + tail, { found })).toEqual([]);
    expect(check(screen() + tail, { found })).toEqual([]);
  });
});

describe('the marks\' values', () => {
  // covers unit: new-work-stays-on-the-test-strategy#1
  it('name a test that does not exist, a backlog item that is unknown, shipped or dropped, and an empty reason', () => {
    const backlog = new Map([['done', 'shipped'], ['gone', 'dropped'], ['doing', 'building']]);
    const exists = (p) => p !== 'test/missing.test.js';
    expect(check([
      'endpoints:',
      '  - id: GET /a',
      '    automated: test/missing.test.js',
      '  - id: GET /b',
      '    planned: nobody',
      '  - id: GET /c',
      '    planned: done',
      '  - id: GET /d',
      '    planned: gone',
      '  - id: GET /e',
      '    planned: doing',
      '  - id: GET /f',
      "    manual: ''",
      'paths:',
      '  - path: docs/',
      "    none: ''",
    ].join('\n'), { backlog, exists })).toEqual([
      `${F}: endpoint GET /a is automated by test/missing.test.js, which does not exist`,
      `${F}: endpoint GET /b is planned in nobody, which is not a backlog item`,
      `${F}: endpoint GET /c is planned in done, which has shipped: mark it automated or manual`,
      `${F}: endpoint GET /d is planned in gone, which was dropped: mark it automated or manual`,
      `${F}: endpoint GET /f: manual must say why it is not automated`,
      `${F}: paths entry docs/: none must say why it cannot affect the product's output`,
    ]);
  });
});

describe('the comparison with what the readers find', () => {
  // covers unit: new-work-stays-on-the-test-strategy#2
  it('names the endpoint and the screen to add and to remove', () => {
    const text = [
      'endpoints:',
      '  - id: GET /b',
      '    automated: t/',
      '  - id: GET /c',
      '    automated: t/',
      'screens:',
      '  - id: b',
      '    journeys: [{ journey: open, manual: by eye }]',
      '  - id: c',
      '    journeys: [{ journey: open, manual: by eye }]',
    ].join('\n');
    expect(check(text, { found: { endpoints: ['GET /a', 'GET /b'], screens: null, paths: null } })).toEqual([
      `${F}: endpoint GET /a is found by the endpoint reader and not listed: add an entry for it`,
      `${F}: endpoint GET /c is listed and the endpoint reader does not find it: remove its entry`,
    ]);
    expect(check(text, { found: { endpoints: null, screens: ['a', 'b'], paths: null } })).toEqual([
      `${F}: screen a is found by the screen reader and not listed: add an entry for it`,
      `${F}: screen c is listed and the screen reader does not find it: remove its entry`,
    ]);
  });

  // covers unit: new-work-stays-on-the-test-strategy#2
  it('compares nothing for a list that was not read, and still checks its marks', () => {
    expect(check('endpoints:\n  - id: GET /z\n    planned: nobody\n')).toEqual([
      `${F}: endpoint GET /z is planned in nobody, which is not a backlog item`,
    ]);
  });

  // covers unit: new-work-stays-on-the-test-strategy#3
  it('gives each tracked file to the first entry that matches it', () => {
    const text = [
      'paths:',
      '  - path: src/',
      '    automated: t/',
      '  - path: src/b.js',
      '    manual: by eye',
      '  - path: docs/',
      '    none: prose',
      '  - path: lib/',
      '    none: nothing',
    ].join('\n');
    expect(check(text, { found: { endpoints: null, screens: null, paths: ['src/a.js', 'src/b.js', 'docs/x.md', 'README.md'] } })).toEqual([
      `${F}: README.md is tracked and no paths entry matches it: add an entry that does`,
      `${F}: paths entry src/b.js matches no tracked file an earlier entry does not: remove it`,
      `${F}: paths entry lib/ matches no tracked file an earlier entry does not: remove it`,
    ]);
  });
});

describe('a project\'s coverage', () => {
  // covers unit: new-work-stays-on-the-test-strategy#4
  it('is not checked, and says so once, where the project keeps no coverage file', () => {
    const dir = project({ '.tropis/project.json': config({ endpoints: 'exit 7' }), 'a.js': '' });
    expect(projectCoverage(dir)).toEqual({ findings: [], skipped: [NO_FILE] });
  });

  // covers unit: new-work-stays-on-the-test-strategy#4
  it('says once that the endpoints and screens are not checked where no reader is named, and compares the paths', () => {
    const dir = project({
      [COVERAGE_FILE]: 'paths:\n  - path: docs/\n    none: prose\n',
      'src/a.js': '',
    });
    expect(projectCoverage(dir)).toEqual({
      findings: [`${F}: src/a.js is tracked and no paths entry matches it: add an entry that does`],
      skipped: [NO_ENDPOINTS, NO_SCREENS],
    });
  });

  // covers unit: new-work-stays-on-the-test-strategy#4
  it('runs a named reader, one id per line, and names a reader that fails', () => {
    const files = (endpoints) => ({
      '.tropis/project.json': config({ endpoints }),
      [COVERAGE_FILE]: 'endpoints:\n  - id: GET /a\n    automated: test/\npaths:\n  - path: "**"\n    automated: test/\n',
      'test/a.test.js': '',
    });
    const ok = projectCoverage(project(files("printf 'GET /a\\nGET /a\\n\\n  GET /b  \\n'")));
    expect(ok).toEqual({
      findings: [`${F}: endpoint GET /b is found by the endpoint reader and not listed: add an entry for it`],
      skipped: [NO_SCREENS],
    });
    const failed = projectCoverage(project(files('echo nope >&2; exit 3')));
    expect(failed).toEqual({
      findings: [`${F}: the endpoint reader \`echo nope >&2; exit 3\` failed: exit 3, nope`],
      skipped: [NO_SCREENS],
    });
  });

  // covers unit: new-work-stays-on-the-test-strategy#3
  // covers unit: new-work-stays-on-the-test-strategy#4
  it('does not read source paths where the root is not a git checkout, also inside another checkout', () => {
    const plain = project({ [COVERAGE_FILE]: 'paths: []\n', 'a.js': '' }, { gitInit: false });
    expect(projectCoverage(plain)).toEqual({ findings: [], skipped: [NO_ENDPOINTS, NO_SCREENS, NO_GIT] });
    const outer = project({ 'outer.js': '' });
    const nested = project({ [COVERAGE_FILE]: 'paths: []\n', 'a.js': '' }, { gitInit: false, inside: outer });
    expect(projectCoverage(nested).skipped).toContain(NO_GIT);
    expect(projectCoverage(nested).findings).toEqual([]);
  });

  // covers unit: new-work-stays-on-the-test-strategy#1
  it('reads planned backlog items from the project\'s feature-catalog.yaml', () => {
    const dir = project({
      'feature-catalog.yaml': '- id: old\n  status: shipped\n- id: new\n  status: shaped\n',
      [COVERAGE_FILE]: 'paths:\n  - path: a.js\n    planned: old\n  - path: "*.yaml"\n    planned: new\n  - path: docs/\n    none: prose\n',
    });
    expect(projectCoverage(dir).findings).toEqual([
      `${F}: paths entry a.js is planned in old, which has shipped: mark it automated or manual`,
      `${F}: paths entry a.js matches no tracked file an earlier entry does not: remove it`,
    ]);
  });
});

describe('the command line', () => {
  const run = (cwd) => spawnSync(process.execPath, [SCRIPT], { cwd, encoding: 'utf8', env: GIT_ENV });

  // covers unit: new-work-stays-on-the-test-strategy#2
  it('prints the findings and exits 1, prints the all-match line and exits 0, or says there is no file', () => {
    const bad = run(project({ [COVERAGE_FILE]: 'paths:\n  - path: "**"\n    manual: by eye\n', '.tropis/project.json': config({ endpoints: "printf 'GET /x\\n'", screens: 'true' }) }));
    expect([bad.stdout, bad.status]).toEqual([`${F}: endpoint GET /x is found by the endpoint reader and not listed: add an entry for it\n`, 1]);
    const clean = run(project({ [COVERAGE_FILE]: 'paths:\n  - path: "**"\n    manual: by eye\n', '.tropis/project.json': config({ endpoints: 'true', screens: 'true' }) }));
    expect([clean.stdout, clean.status]).toEqual([`${ALL_MATCH}\n`, 0]);
    const none = run(project({ 'a.js': '' }));
    expect([none.stdout, none.status]).toEqual([`${NO_FILE}\n`, 0]);
  });
});

describe('the coverage template', () => {
  // covers unit: new-work-stays-on-the-test-strategy#1
  it('parses to the three lists and passes the check as it stands', () => {
    const text = read('templates/test-coverage.yaml');
    const data = YAML.parse(text);
    expect([Array.isArray(data.endpoints), Array.isArray(data.screens), Array.isArray(data.paths)]).toEqual([true, true, true]);
    const planned = [...text.matchAll(/planned:\s*(\S+)/g)].map((m) => [m[1], 'shaped']);
    expect(coverageFindings({ text, found: NOTHING, exists: () => true, backlog: new Map(planned) })).toEqual([]);
  });
});

describe('the guidance', () => {
  // covers unit: new-work-stays-on-the-test-strategy#5
  it('says in the operator guide and the template how to add an entry and write a reader', () => {
    const guide = read('templates/README.md');
    for (const s of ['docs/playbooks/test-coverage.yaml', '.tropis/templates/test-coverage.yaml', '"testCoverage"', 'one id per line', 'node .tropis/scripts/test-coverage.mjs', '`automated`', '`manual`', '`planned`', '`none`']) {
      expect([s, guide.includes(s)]).toEqual([s, true]);
    }
    const header = read('templates/test-coverage.yaml').split('\n').filter((l) => l.startsWith('#')).join('\n');
    expect([header.includes('testCoverage'), header.includes('one id per line')]).toEqual([true, true]);
  });
});

describe('setup', () => {
  // covers unit: new-work-stays-on-the-test-strategy#2
  it('copies the installed guard and the template', () => {
    const setup = read('scripts/set-up-project.sh');
    expect(setup).toContain('"$BP"/guards/test-coverage-file.test.js');
    expect(setup).toContain('"$BP"/templates/test-coverage.yaml');
  });
});
