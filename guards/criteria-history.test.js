// Level: integration
/**
 * Criteria coverage read from git history (framework/DECISIONS.md, FW-135): the legacy
 * rule and the trend, each on a throwaway repository whose commits are written here.
 *
 * Every concrete tag here is built from parts, as in guards/coverage.test.js: the catalog
 * guard scans this file once a release carrying it is installed, and a whole tag naming
 * an invented backlog item would fail it.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const load = () => import('../scripts/criteria-history.mjs');
const loadCoverage = () => import('../scripts/coverage.js');

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), 'criteria-history-'));
  roots.push(dir);
  return dir;
};

const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
};
const run = (dir, args, extra = {}) => {
  const r = spawnSync('git', args, { cwd: dir, env: { ...ENV, ...extra }, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};
const put = (root, file, text) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};

const COV = `cov${'ers'}`;
const tag = (level, refs) => `// ${COV} ${level}: ${refs}\n`;

const item = (id, status, n = 2) => [
  `- id: ${id}`,
  `  title: Item ${id}`,
  `  status: ${status}`,
  '  acceptanceCriteria:',
  ...Array.from({ length: n }, (_, i) => `    - Criterion ${i + 1} of ${id}.`),
].join('\n');
const catalog = (...items) => `${items.join('\n')}\n`;

/** A repository; each step writes files and commits them on the given day. */
function history(steps) {
  const dir = scratch();
  run(dir, ['init', '-q', '-b', 'main']);
  for (const [day, files] of steps) {
    for (const [file, text] of Object.entries(files)) put(dir, file, text);
    run(dir, ['add', '-A']);
    const when = `${day}T12:00:00Z`;
    run(dir, ['commit', '-q', '-m', `step ${day}`], { GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when });
  }
  return dir;
}

describe('which items are legacy', () => {
  // covers integration: criteria-gaps-split-new-from-legacy#1
  it('is every item shipped at the parent of the first commit that added a tag, and no other', async () => {
    const { legacyItems } = await load();
    const dir = history([
      ['2026-11-01', { 'feature-catalog.yaml': catalog(item('old', 'shipped'), item('busy', 'building')) }],
      ['2026-11-02', { 'feature-catalog.yaml': catalog(item('old', 'shipped'), item('busy', 'shipped')) }],
      ['2026-11-03', { 'test/a.test.js': tag('unit', 'busy#1') }],
      ['2026-11-04', { 'feature-catalog.yaml': catalog(item('old', 'shipped'), item('busy', 'shipped'), item('late', 'shipped')) }],
    ]);
    const legacy = legacyItems(dir);
    expect(legacy.state).toBe('known');
    expect([...legacy.ids].sort()).toEqual(['busy', 'old']);
    expect(legacy.since.date.slice(0, 10)).toBe('2026-11-03');
  });

  // covers integration: criteria-gaps-split-new-from-legacy#1
  it('does not count a tag under docs/ or in a folder starting with a dot', async () => {
    const { legacyItems } = await load();
    const dir = history([
      ['2026-11-01', { 'feature-catalog.yaml': catalog(item('old', 'shipped')) }],
      ['2026-11-02', { 'docs/how.md': tag('unit', 'old#1'), '.hidden/x.js': tag('unit', 'old#1') }],
      ['2026-11-03', { 'feature-catalog.yaml': catalog(item('old', 'shipped'), item('mid', 'shipped')) }],
      ['2026-11-04', { 'test/a.test.js': tag('unit', 'old#1') }],
    ]);
    expect([...legacyItems(dir).ids].sort()).toEqual(['mid', 'old']);
  });

  // covers integration: criteria-gaps-split-new-from-legacy#1
  it('is every shipped item when no commit has added a tag, and nothing when the history starts with one', async () => {
    const { legacyItems } = await load();
    const none = history([['2026-11-01', { 'feature-catalog.yaml': catalog(item('old', 'shipped'), item('next', 'building')) }]]);
    expect([...legacyItems(none).ids]).toEqual(['old']);
    expect(legacyItems(none).since).toBeNull();
    const fromStart = history([['2026-11-01', {
      'feature-catalog.yaml': catalog(item('old', 'shipped')),
      'test/a.test.js': tag('unit', 'old#1'),
    }]]);
    expect([...legacyItems(fromStart).ids]).toEqual([]);
  });

  // covers integration: criteria-gaps-split-new-from-legacy#1
  it('cannot be told in a shallow clone whose history stops at the first tag, nor outside git', async () => {
    const { legacyItems } = await load();
    const dir = history([
      ['2026-11-01', { 'feature-catalog.yaml': catalog(item('old', 'shipped')) }],
      ['2026-11-02', { 'test/a.test.js': tag('unit', 'old#1') }],
    ]);
    const clone = scratch();
    run(clone, ['clone', '-q', '--depth', '1', `file://${dir}`, '.']);
    expect(legacyItems(clone)).toEqual({ state: 'unknown', why: "this clone's history is shallow. Run git fetch --unshallow" });
    expect(legacyItems(scratch())).toEqual({ state: 'unknown', why: 'not a git checkout' });
  });
});

describe('the tags a commit holds', () => {
  // covers integration: testing-page-shows-all-of-testing#2
  it('are those scanTags finds in a checkout of it', async () => {
    const { tagsAt } = await load();
    const { scanTags } = await loadCoverage();
    const dir = history([['2026-11-01', {
      'feature-catalog.yaml': catalog(item('old', 'shipped')),
      'test/a.test.js': `${tag('unit', 'old#1')}x\n${tag('integration', 'old#1, old#2')}`,
      'lib/b.js': tag('end-to-end', 'old#2'),
      'docs/c.md': tag('unit', 'old#2'),
      'coverage/d.js': tag('unit', 'old#2'),
      'node_modules/m/e.js': tag('unit', 'old#2'),
      'nested/feature-catalog.yaml': catalog(item('other', 'shipped')),
      'nested/f.js': tag('unit', 'other#1'),
    }]]);
    const head = run(dir, ['rev-parse', 'HEAD']);
    expect(tagsAt(dir, head)).toEqual(scanTags(dir));
    expect(tagsAt(dir, head).length).toBe(4);
  });
});

describe('covered criteria over time', () => {
  // covers integration: testing-page-shows-all-of-testing#2
  it('gives one point per day from the first tag, new work and legacy apart', async () => {
    const { legacyItems, coverageTrend } = await load();
    const dir = history([
      ['2026-11-01', { 'feature-catalog.yaml': catalog(item('old', 'shipped')) }],
      ['2026-11-02', { 'feature-catalog.yaml': catalog(item('old', 'shipped'), item('new', 'building')), 'test/a.test.js': tag('unit', 'new#1') }],
      ['2026-11-03', { 'test/b.test.js': tag('unit', 'old#1') }],
      ['2026-11-03', { 'docs/verification/2026-11-03-new.md': '### 2026-11-03 — New\n\n- **Closes:** `new` — "Criterion 2 of new."\n- **Result:** pass\n' }],
    ]);
    const trend = coverageTrend(dir, legacyItems(dir));
    expect(trend.points.map((p) => p.day)).toEqual(['2026-11-02', '2026-11-03']);
    expect(trend.points[0]).toMatchObject({ newWork: { criteria: 2, covered: 1 }, legacy: { criteria: 2, covered: 0 } });
    expect(trend.points[1]).toMatchObject({ newWork: { criteria: 2, covered: 2 }, legacy: { criteria: 2, covered: 1 } });
    expect(trend.points[1].commit).toBe(run(dir, ['rev-parse', 'HEAD']));
  });

  // covers integration: testing-page-shows-all-of-testing#2
  it('says why there is no trend', async () => {
    const { legacyItems, coverageTrend } = await load();
    const none = history([['2026-11-01', { 'feature-catalog.yaml': catalog(item('old', 'shipped')) }]]);
    expect(coverageTrend(none, legacyItems(none))).toEqual({ why: 'no commit has added a covers tag yet' });
    expect(coverageTrend(none, { state: 'unknown', why: 'not a git checkout' })).toEqual({ why: 'legacy cannot be told: not a git checkout' });
  });
});
