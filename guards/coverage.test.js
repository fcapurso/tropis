// Level: unit
/**
 * The coverage machinery behind the board (framework/DECISIONS.md, FW-082): reading an
 * LCOV report, finding the tags in which tests name the criteria they cover, reading the
 * verification log's passed entries, the figures the publisher writes, the script that
 * fetches each stage's report on GitHub, and the workflow steps that keep and fetch them.
 *
 * Every concrete tag here is built from parts: once a release carrying the catalog guard is
 * installed in this repository, that guard scans this file, and a whole tag naming an
 * invented backlog item would fail it.
 */
import { spawnSync } from 'node:child_process';
import {
  chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
const shipped = resolve(here, '../scripts');
const load = () => import('../scripts/coverage.js');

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

/** A tag, assembled so this file holds none whole. */
const COV = `cov${'ers'}`;
const tag = (level, refs) => `${COV} ${level}: ${refs}`;

const CATALOG = [
  { id: 'alpha', title: 'Alpha', status: 'shipped', acceptanceCriteria: ['First of alpha.', 'Second   of\nalpha.'] },
  { id: 'beta', title: 'Beta', status: 'building', acceptanceCriteria: ['Only of beta.'] },
  { id: 'gamma', title: 'Gamma', status: 'shaped', acceptanceCriteria: ['Only of gamma.'] },
  { id: 'delta', title: 'Delta', status: 'idea', acceptanceCriteria: [] },
  { id: 'epsilon', title: 'Epsilon', status: 'shipped', acceptanceCriteria: [] },
];

describe('reading an LCOV report', () => {
  it('sums LF and LH over records, counts DA lines where a record has no LF, and is null with no lines', async () => {
    const { readLcov } = await load();
    expect(readLcov('TN:\nSF:a.js\nDA:1,1\nLF:10\nLH:7\nend_of_record\nSF:b.js\nLF:5\nLH:5\nend_of_record\n'))
      .toEqual({ hit: 12, found: 15 });
    expect(readLcov('SF:a.js\nDA:1,3\nDA:2,0\nDA:3,1\nend_of_record\n')).toEqual({ hit: 2, found: 3 });
    expect(readLcov('SF:a.js\nDA:1,1\nDA:2,0\nend_of_record\nSF:b.js\nLF:4\nLH:1\nend_of_record\n'))
      .toEqual({ hit: 2, found: 6 });
    expect(readLcov('')).toBeNull();
    expect(readLcov('TN:\nSF:a.js\nend_of_record\n')).toBeNull();
  });
});

describe('finding the tags in tests', () => {
  it('reads tags in any comment, lists and pairs, and skips what is not the project\'s own tests', async () => {
    const { scanTags } = await load();
    const root = scratch('coverage-scan-');
    put(root, 'src/a.test.js', [
      `// ${tag('unit', 'alpha#1')}`,
      `const x = 1; /* ${tag('integration', 'alpha#2')} */ // ${tag('sanity', 'beta#1')}`,
      `// ${tag('unit', 'alpha#1, beta#1 ,alpha#2')}`,
      `// ${COV} unit: see above`,
      `// ${COV} unit: <backlog id>#<criterion number>`,
      `// ${COV} <level>: <backlog id>#<criterion number>`,
      `// dis${COV} unit: alpha#1`,
    ].join('\n'));
    put(root, 'tests/b.py', `x = 1\n\n# ${tag('end-to-end', 'beta#1')}\n`);
    put(root, 'sub/docs/c.js', `// ${tag('unit', 'gamma#1')}\n`);
    put(root, 'sub/coverage/d.js', `// ${tag('unit', 'gamma#1')}\n`);
    // None of these is read.
    put(root, '.hidden/x.test.js', `// ${tag('unit', 'alpha#1')}\n`);
    put(root, 'node_modules/pkg/x.test.js', `// ${tag('unit', 'alpha#1')}\n`);
    put(root, 'src/node_modules/x.test.js', `// ${tag('unit', 'alpha#1')}\n`);
    put(root, 'docs/x.md', `${tag('unit', 'alpha#1')}\n`);
    put(root, 'coverage/unit/x.js', `// ${tag('unit', 'alpha#1')}\n`);
    put(root, 'feature-catalog.yaml', `# ${tag('unit', 'alpha#1')}\n`);
    put(root, 'nested/other/feature-catalog.yaml', '[]\n');
    put(root, 'nested/other/src/x.test.js', `// ${tag('unit', 'alpha#1')}\n`);
    writeFileSync(join(root, 'src/binary.dat'), Buffer.concat([
      Buffer.from(`// ${tag('unit', 'alpha#1')}\n`), Buffer.from([0]), Buffer.from('more\n'),
    ]));
    put(root, 'src/huge.txt', `// ${tag('unit', 'alpha#1')}\n${'x'.repeat(1024 * 1024)}\n`);
    symlinkSync(join(root, 'src'), join(root, 'linked'));

    expect(scanTags(root)).toEqual([
      { file: 'src/a.test.js', line: 1, level: 'unit', id: 'alpha', n: 1 },
      { file: 'src/a.test.js', line: 2, level: 'integration', id: 'alpha', n: 2 },
      { file: 'src/a.test.js', line: 2, level: 'sanity', id: 'beta', n: 1 },
      { file: 'src/a.test.js', line: 3, level: 'unit', id: 'alpha', n: 1 },
      { file: 'src/a.test.js', line: 3, level: 'unit', id: 'beta', n: 1 },
      { file: 'src/a.test.js', line: 3, level: 'unit', id: 'alpha', n: 2 },
      { file: 'sub/coverage/d.js', line: 1, level: 'unit', id: 'gamma', n: 1 },
      { file: 'sub/docs/c.js', line: 1, level: 'unit', id: 'gamma', n: 1 },
      { file: 'tests/b.py', line: 3, level: 'end-to-end', id: 'beta', n: 1 },
    ]);
  });
});

describe('tags that name nothing', () => {
  it('names an unknown id and a number past the end, and passes a valid tag', async () => {
    const { tagProblems } = await load();
    const tags = [
      { file: 'src/a.test.js', line: 4, level: 'unit', id: 'alpha', n: 2 },
      { file: 'src/a.test.js', line: 5, level: 'unit', id: 'omega', n: 1 },
      { file: 'src/b.test.js', line: 9, level: 'sanity', id: 'beta', n: 2 },
      { file: 'src/b.test.js', line: 10, level: 'sanity', id: 'alpha', n: 0 },
      { file: 'src/b.test.js', line: 11, level: 'sanity', id: 'delta', n: 1 },
    ];
    expect(tagProblems(tags, CATALOG)).toEqual([
      'src/a.test.js:5: covers names omega, which is not a backlog item',
      'src/b.test.js:9: covers names beta#2, but beta has 1 acceptance criteria',
      'src/b.test.js:10: covers names alpha#0, but alpha has 2 acceptance criteria',
      'src/b.test.js:11: covers names delta#1, but delta has 0 acceptance criteria',
    ]);
    expect(tagProblems(tags.slice(0, 1), CATALOG)).toEqual([]);
  });
});

describe('the verification log', () => {
  const LOG = `# Verification log

## Entry template

\`\`\`markdown
### YYYY-MM-DD — <what was checked> (<kind>)

- **Closes:** \`alpha\` — "First of alpha."
- **Result:** pass
\`\`\`

## Entries

### 2026-11-30 — Passed

- **Closes:** \`alpha\` — "Second of alpha." (the page half); "Not a criterion of alpha."
- **Result:** pass

### 2026-11-29 — Pending

- **Closes:** \`beta\` — "Only of beta."
- **Result:** pending

### 2026-11-28 — Failed

- **Closes:** \`gamma\` — "Only of gamma."
- **Result:** fail — step 2: nothing happened

### 2026-11-27 — Passed in a later round

- **Closes:** \`epsilon\` and \`beta\` — "Only of beta."
- **Result:** fail — step 1: blank

#### Round 2 — 2026-11-28 — fixed

- **Result:**   pass

### 2026-11-26 — Failed in a later round

- **Closes:** \`alpha\` — "First of alpha."
- **Result:** pass

#### Round 2 — 2026-11-27 — broke again

- **Result:** fail — step 1: gone

### 2026-11-25 — Two items on one line

- **Closes:** \`gamma\` — "Only of gamma." and \`not-an-item\` — "Only   of gamma."
- **Result:** pass
`;

  it('counts the criteria a passed entry closes, by its last result, outside the template', async () => {
    const { manualCovers } = await load();
    expect([...manualCovers(LOG, CATALOG)].sort()).toEqual(['alpha#2', 'beta#1', 'gamma#1']);
  });

  it('attributes a quote to the id before it when a line names two', async () => {
    const { manualCovers } = await load();
    const log = `## Entries

### One

- **Closes:** \`beta\` — "Only of beta." and \`alpha\` — "First of alpha." and "Only of beta."
- **Result:** pass
`;
    expect([...manualCovers(log, CATALOG)].sort()).toEqual(['alpha#1', 'beta#1']);
  });
});

describe('the figures', () => {
  it('counts building and shipped items with criteria, building first, by level', async () => {
    const { coverageFacts } = await load();
    const tags = [
      { file: 'a', line: 1, level: 'unit', id: 'alpha', n: 1 },
      { file: 'a', line: 2, level: 'unit', id: 'alpha', n: 1 },
      { file: 'a', line: 3, level: 'integration', id: 'alpha', n: 1 },
      { file: 'a', line: 4, level: 'end-to-end', id: 'beta', n: 1 },
      { file: 'a', line: 5, level: 'unit', id: 'gamma', n: 1 },
    ];
    const facts = coverageFacts({
      catalog: CATALOG,
      tags,
      manual: new Set(['alpha#1', 'gamma#1']),
      reports: { unit: { hit: 3, found: 4 }, integration: null },
    });
    expect(facts).toEqual({
      levels: {
        sanity: { lines: null, criteria: 0 },
        unit: { lines: { hit: 3, found: 4 }, criteria: 1 },
        integration: { lines: null, criteria: 1 },
        'end-to-end': { lines: null, criteria: 1 },
        'by-hand': { criteria: 1 },
      },
      criteria: 3,
      covered: 2,
      gaps: 1,
      items: [
        { id: 'beta', title: 'Beta', status: 'building', criteria: [{ text: 'Only of beta.', levels: ['end-to-end'] }] },
        {
          id: 'alpha',
          title: 'Alpha',
          status: 'shipped',
          criteria: [
            { text: 'First of alpha.', levels: ['unit', 'integration', 'by-hand'] },
            { text: 'Second   of\nalpha.', levels: [] },
          ],
        },
      ],
    });
    expect(Object.keys(facts.levels)).toEqual(['sanity', 'unit', 'integration', 'end-to-end', 'by-hand']);
  });

  it('names the levels', async () => {
    const { LEVELS, CODE_LEVELS, levelName } = await load();
    expect(LEVELS).toEqual(['sanity', 'unit', 'integration', 'end-to-end', 'by-hand']);
    expect(CODE_LEVELS).toEqual(['sanity', 'unit', 'integration', 'end-to-end']);
    expect(LEVELS.map(levelName)).toEqual(['sanity', 'unit', 'integration', 'end-to-end', 'by hand']);
  });
});

describe('fetching the reports on GitHub, as installed', () => {
  const IDENTITY = {
    GIT_AUTHOR_NAME: 'Seed', GIT_AUTHOR_EMAIL: 'seed@example.com',
    GIT_COMMITTER_NAME: 'Seed', GIT_COMMITTER_EMAIL: 'seed@example.com',
  };
  const git = (cwd, args, env) => {
    const r = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  // Answers `gh api` for each level from a JSON file, writes a report for `gh run download`,
  // and logs every invocation, one JSON array per line.
  const GH = `#!/usr/bin/env node
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const args = process.argv.slice(2);
appendFileSync(process.env.GH_LOG, JSON.stringify(args) + '\\n');
const answers = JSON.parse(readFileSync(process.env.GH_ANSWERS, 'utf8'));
if (args[0] === 'api') {
  const level = args[1].match(/name=tropis-coverage-([a-z-]+)&/)[1];
  const answer = answers[level];
  if (answer === 'fail') {
    process.stderr.write('HTTP 502: Bad Gateway\\n');
    process.exit(1);
  }
  process.stdout.write(JSON.stringify(answer ?? { total_count: 0, artifacts: [] }));
  process.exit(0);
}
if (args[0] === 'run' && args[1] === 'download') {
  const dir = args[args.indexOf('--dir') + 1];
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'lcov.info'), 'SF:run-' + args[2] + '\\nend_of_record\\n');
  process.exit(0);
}
process.stderr.write('gh shim: unexpected ' + args.join(' ') + '\\n');
process.exit(9);
`;

  const artifact = (run, sha, createdAt, extra = {}) => ({
    id: run * 10,
    name: 'tropis-coverage-x',
    expired: false,
    created_at: createdAt,
    workflow_run: { id: run, head_sha: sha },
    ...extra,
  });

  it('takes the newest report of the same code, passes over others, and says why for each level', () => {
    const dir = scratch('coverage-reports-');
    const env = { ...process.env, HOME: join(dir, 'home'), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
    mkdirSync(env.HOME);
    const seedEnv = { ...env, ...IDENTITY };
    const bare = join(dir, 'origin.git');
    git(dir, ['init', '-q', '--bare', '-b', 'main', bare], seedEnv);
    const seed = join(dir, 'seed');
    git(dir, ['init', '-q', '-b', 'main', seed], seedEnv);
    put(seed, '.gitignore', '.tropis/\n');
    put(seed, 'pipeline/prose.txt', 'docs/\n');
    put(seed, 'src/kiln.js', 'export const heat = 1;\n');
    git(seed, ['add', '.'], seedEnv);
    git(seed, ['commit', '-q', '-m', 'one'], seedEnv);
    const first = git(seed, ['rev-parse', 'HEAD'], seedEnv);
    put(seed, 'src/kiln.js', 'export const heat = 2;\n');
    git(seed, ['commit', '-q', '-am', 'code'], seedEnv);
    const second = git(seed, ['rev-parse', 'HEAD'], seedEnv);
    put(seed, 'docs/notes.md', 'Notes.\n');
    git(seed, ['add', '.'], seedEnv);
    git(seed, ['commit', '-q', '-m', 'prose'], seedEnv);
    const third = git(seed, ['rev-parse', 'HEAD'], seedEnv);
    git(seed, ['push', '-q', bare, 'main'], seedEnv);

    const clone = join(dir, 'clone');
    git(dir, ['clone', '-q', bare, clone], env);
    const fw = join(clone, '.tropis');
    mkdirSync(join(fw, 'scripts'), { recursive: true });
    for (const f of ['coverage-reports.mjs', 'coverage.js', 'pipeline.mjs']) {
      copyFileSync(join(shipped, f), join(fw, 'scripts', f));
    }
    writeFileSync(join(fw, 'package.json'), '{"type":"module"}\n');

    const bin = join(dir, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'gh'), GH);
    chmodSync(join(bin, 'gh'), 0o755);
    const log = join(dir, 'gh.log');
    writeFileSync(log, '');
    const answers = join(dir, 'answers.json');
    const unknown = 'f'.repeat(40);
    writeFileSync(answers, JSON.stringify({
      // Only a report of other code, and one from a commit origin does not have.
      sanity: { artifacts: [artifact(11, first, '2026-12-01T10:00:00Z'), artifact(12, unknown, '2026-12-01T11:00:00Z')] },
      // The newest is of other code, an expired one is newer still; the older one differs in prose.
      unit: {
        artifacts: [
          artifact(21, second, '2026-12-01T09:00:00Z'),
          artifact(22, first, '2026-12-01T12:00:00Z'),
          artifact(23, third, '2026-12-01T13:00:00Z', { expired: true }),
        ],
      },
      integration: { artifacts: [artifact(31, first, '2026-12-01T08:00:00Z'), artifact(32, third, '2026-12-01T07:00:00Z')] },
      'end-to-end': 'fail',
    }));
    const into = join(dir, 'reports');

    const r = spawnSync('node', [join(fw, 'scripts/coverage-reports.mjs'), '--into', into], {
      cwd: clone,
      encoding: 'utf8',
      env: { ...env, PATH: `${bin}:${process.env.PATH}`, GH_LOG: log, GH_ANSWERS: answers },
    });

    expect(r.stderr).toBe('');
    expect(r.stdout).toBe([
      'coverage-reports: sanity has no report for this code',
      `coverage-reports: unit from run 21 at ${second.slice(0, 7)}`,
      `coverage-reports: integration from run 32 at ${third.slice(0, 7)}`,
      'coverage-reports: end-to-end could not be fetched — HTTP 502: Bad Gateway',
      '',
    ].join('\n'));
    expect(r.status).toBe(0);
    expect(readFileSync(join(into, 'unit/lcov.info'), 'utf8')).toBe('SF:run-21\nend_of_record\n');
    expect(readFileSync(join(into, 'integration/lcov.info'), 'utf8')).toBe('SF:run-32\nend_of_record\n');
    const calls = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(calls.map((c) => c.join(' '))).toEqual([
      'api repos/{owner}/{repo}/actions/artifacts?name=tropis-coverage-sanity&per_page=20',
      'api repos/{owner}/{repo}/actions/artifacts?name=tropis-coverage-unit&per_page=20',
      `run download 21 --name tropis-coverage-unit --dir ${join(into, 'unit')}`,
      'api repos/{owner}/{repo}/actions/artifacts?name=tropis-coverage-integration&per_page=20',
      `run download 32 --name tropis-coverage-integration --dir ${join(into, 'integration')}`,
      'api repos/{owner}/{repo}/actions/artifacts?name=tropis-coverage-end-to-end&per_page=20',
    ]);
    expect(calls.some((c) => c.join(' ').includes('graphql'))).toBe(false);
  }, 30000);

  it('refuses missing and unknown arguments with exit 2', () => {
    const run = (args) => spawnSync('node', [join(shipped, 'coverage-reports.mjs'), ...args], { encoding: 'utf8' });
    for (const args of [[], ['--into'], ['--bogus']]) {
      const r = run(args);
      expect(r.status).toBe(2);
      expect(r.stderr).toMatch(/Usage: .*coverage-reports\.mjs --into <folder>/);
    }
  });
});

describe('the shipped workflows', () => {
  const read = (name) => YAML.parse(readFileSync(resolve(here, `../templates/github/${name}`), 'utf8'));

  it('each stage job keeps its coverage report after running the stage', () => {
    const { jobs } = read('tropis-pipeline.yml');
    const stageOf = {
      sanity: 'sanity', unit: 'unit', integration: 'integration', 'end-to-end': 'end-to-end', 'end-to-end-deployed': 'end-to-end',
    };
    for (const [job, stage] of Object.entries(stageOf)) {
      const { steps } = jobs[job];
      const at = steps.findIndex((s) => typeof s.run === 'string' && s.run.startsWith(`node .tropis/scripts/pipeline.mjs run ${stage}`));
      expect([job, at >= 0]).toEqual([job, true]);
      expect([job, steps[at + 1]]).toEqual([job, {
        if: '${{ !cancelled() }}',
        uses: 'actions/upload-artifact@v7',
        with: { name: `tropis-coverage-${stage}`, path: `coverage/${stage}/lcov.info`, 'if-no-files-found': 'ignore' },
      }]);
    }
  });

  it('the board fetches the reports with actions read, then publishes them', () => {
    const workflow = read('tropis-board.yml');
    const { board } = workflow.jobs;
    expect(workflow.permissions).toEqual({ contents: 'write', actions: 'read' });
    expect(board.permissions).toEqual({ contents: 'write', actions: 'read' });
    const runs = board.steps.map((s) => s.run);
    const fetch = runs.indexOf('node .tropis/scripts/coverage-reports.mjs --into "$RUNNER_TEMP/tropis-coverage"');
    const publish = runs.indexOf('node .tropis/scripts/publish-board.mjs --coverage "$RUNNER_TEMP/tropis-coverage"');
    expect(fetch).toBeGreaterThanOrEqual(0);
    expect(publish).toBeGreaterThan(fetch);
    expect(board.steps[fetch].env).toEqual({ GH_TOKEN: '${{ github.token }}' });
  });
});
