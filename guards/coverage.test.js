// Level: unit
/**
 * The coverage machinery (framework/DECISIONS.md, FW-082, amended by FW-084): finding the
 * tags in which tests name the criteria they cover, reading the verification log's passed
 * entries, the figures the publisher writes, the per-file summary of a stage's own test
 * tool report, and the workflow steps that summarise and keep that report.
 *
 * Every concrete tag here is built from parts: once a release carrying the catalog guard is
 * installed in this repository, that guard scans this file, and a whole tag naming an
 * invented backlog item would fail it. The tags naming this file's own tests are whole:
 * they name a real backlog item.
 */
import { spawnSync } from 'node:child_process';
import {
  copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync,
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

describe('hidden folders the project names', () => {
  const settings = (tagFolders) => `${JSON.stringify({ name: 'Harbour', tagFolders })}\n`;
  const FILES = [
    'src/a.js', '.checks/b.js', '.checks/lib/c.js', '.checks/.cache/d.js', '.checks/node_modules/e.js',
    '.other/f.js', 'packages/app/.tooling/g.js', '.nest/deep/.er/h.js', '.nest/i.js', '.checksum/j.js',
    '.tropis/guards/k.js', 'docs/.site/l.js',
  ];
  const project = (tagFolders) => {
    const root = scratch('coverage-folders-');
    for (const file of FILES) put(root, file, `// ${tag('unit', 'alpha#1')}\n`);
    put(root, '.checks/theirs/feature-catalog.yaml', '[]\n');
    put(root, '.checks/theirs/m.js', `// ${tag('unit', 'alpha#1')}\n`);
    if (tagFolders !== undefined) put(root, '.tropis/project.json', settings(tagFolders));
    return root;
  };
  const found = async (tagFolders) => (await load()).scanTags(project(tagFolders)).map((t) => t.file);

  // covers unit: covers-tags-count-in-a-projects-own-tooling-folder#5
  it('are not read where none is named', async () => {
    expect(await found(undefined)).toEqual(['src/a.js']);
    expect(await found([])).toEqual(['src/a.js']);
  });

  // covers unit: covers-tags-count-in-a-projects-own-tooling-folder#1
  it('are read when named, down to the next hidden folder, and no other is', async () => {
    expect(await found(['.checks'])).toEqual(['.checks/b.js', '.checks/lib/c.js', 'src/a.js']);
    expect(await found(['./.checks/', '.checks/.cache'])).toEqual(['.checks/.cache/d.js', '.checks/b.js', '.checks/lib/c.js', 'src/a.js']);
    expect(await found(['packages/app/.tooling', '.nest/deep/.er'])).toEqual(['.nest/deep/.er/h.js', 'packages/app/.tooling/g.js', 'src/a.js']);
  });

  // covers unit: covers-tags-count-in-a-projects-own-tooling-folder#2
  it('are never read in .tropis, node_modules, docs or another project, though named', async () => {
    expect(await found(['.tropis', '.tropis/guards', '.checks/node_modules', '.checks/theirs', 'docs/.site'])).toEqual(['src/a.js']);
  });

  // covers unit: covers-tags-count-in-a-projects-own-tooling-folder#4
  it('fail the check when they are not there', async () => {
    const { tagFolderProblems } = await load();
    const says = (tagFolders) => tagFolderProblems(project(tagFolders));
    expect(says(undefined)).toEqual([]);
    expect(says(['.checks', './packages/app/.tooling/', 'src'])).toEqual([]);
    const gone = (name) => `"tagFolders" in .tropis/project.json names ${name}, which is not a folder here`;
    // A capital the disk does not have, and a file, are no folder either.
    expect(says(['.gone', '.checks/gone', '.Checks', '.checks/b.js'])).toEqual(['.gone', '.checks/gone', '.Checks', '.checks/b.js'].map(gone));
    const root = project(['.linked']);
    symlinkSync(join(root, '.checks'), join(root, '.linked'));
    expect(tagFolderProblems(root)).toEqual([gone('.linked')]);
  });

  // covers unit: covers-tags-count-in-a-projects-own-tooling-folder#2
  it('fail the check when naming them does nothing, or they are no path', async () => {
    const { tagFolderProblems, scanTags } = await load();
    const says = (tagFolders) => tagFolderProblems(project(tagFolders));
    const never = (name, why) => `"tagFolders" in .tropis/project.json names ${name}, whose tags never count: ${why}`;
    const list = '.tropis, .git and node_modules are never read, nor docs and coverage at the root';
    expect(says(['.tropis', '.checks/node_modules', 'docs/.site', '.checks/theirs'])).toEqual([
      never('.tropis', list), never('.checks/node_modules', list), never('docs/.site', list),
      never('.checks/theirs', 'it is in a folder with a feature-catalog.yaml of its own, another project'),
    ]);
    expect(says('.checks')).toEqual(['"tagFolders" in .tropis/project.json must be a list of folders, such as [".checks"]']);
    for (const bad of ['', '.', '/', '../x', '/tmp', '.checks/../src', 'a\\b', 7, null]) {
      expect(says([bad])).toEqual([`"tagFolders" in .tropis/project.json names ${JSON.stringify(bad)}, which is not a folder's path from the repository root`]);
    }
    const broken = project();
    for (const text of ['{ "tagFolders": [".checks"], }', "{ 'tagFolders': ['.checks'] }", '{ tagFolders: [".checks"] }']) {
      put(broken, '.tropis/project.json', text);
      expect(tagFolderProblems(broken)).toEqual(['"tagFolders" in .tropis/project.json names no folder: the file is not valid JSON']);
    }
    put(broken, '.tropis/project.json', '{ "name": "Harbour", }');
    expect(tagFolderProblems(broken)).toEqual([]);
    // Settings no one can read name no folder, and stop nothing.
    for (const text of ['{', 'null', '[]', '{ "tagFolders": ".checks" }', '{ "tagFolders": [7] }']) {
      const root = project();
      put(root, '.tropis/project.json', text);
      expect(scanTags(root).map((t) => t.file)).toEqual(['src/a.js']);
    }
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

  // covers unit: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('leaves out an entry whose heading line is in skip, and only that one', async () => {
    const { manualCovers } = await load();
    expect([...manualCovers(LOG, CATALOG, new Set(['### 2026-11-30 — Passed']))].sort()).toEqual(['beta#1', 'gamma#1']);
    expect([...manualCovers(LOG, CATALOG, new Set(['### 2026-11-30 — Passed in a later round', '2026-11-25 — Two items on one line']))].sort())
      .toEqual(['alpha#2', 'beta#1', 'gamma#1']);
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
    });
    expect(facts).toEqual({
      levels: {
        sanity: { criteria: 0 },
        unit: { criteria: 1 },
        integration: { criteria: 1 },
        'end-to-end': { criteria: 1 },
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

describe('new work apart from legacy', () => {
  const FACTS = {
    items: [
      { id: 'beta', criteria: [{ levels: [] }] },
      { id: 'alpha', criteria: [{ levels: ['unit'] }, { levels: [] }] },
      { id: 'gamma', criteria: [{ levels: ['by-hand'] }, { levels: [] }, { levels: [] }] },
    ],
  };

  // covers unit: criteria-gaps-split-new-from-legacy#1
  it('counts a legacy item\'s uncovered criteria apart, never as gaps owed', async () => {
    const { coverageSplit } = await load();
    expect(coverageSplit(FACTS, new Set(['gamma']))).toEqual({
      newWork: { criteria: 3, covered: 1, gaps: 2 },
      legacy: { criteria: 3, covered: 1 },
    });
  });

  // covers unit: criteria-gaps-split-new-from-legacy#1
  it('counts everything as new work when nothing is legacy', async () => {
    const { coverageSplit } = await load();
    expect(coverageSplit(FACTS, new Set())).toEqual({
      newWork: { criteria: 6, covered: 2, gaps: 4 },
      legacy: { criteria: 0, covered: 0 },
    });
  });

  // covers unit: criteria-gaps-split-new-from-legacy#3
  it('counts a legacy criterion as covered as soon as something covers it', async () => {
    const { coverageSplit } = await load();
    const before = coverageSplit(FACTS, new Set(['alpha', 'gamma']));
    const tagged = { items: FACTS.items.map((i) => (i.id === 'alpha' ? { ...i, criteria: [{ levels: ['unit'] }, { levels: ['unit'] }] } : i)) };
    const after = coverageSplit(tagged, new Set(['alpha', 'gamma']));
    expect(after.legacy.covered).toBe(before.legacy.covered + 1);
    expect(after.newWork).toEqual(before.newWork);
  });
});

describe('criteria that say why they are not tested', () => {
  const ITEM = {
    id: 'delta',
    title: 'Delta',
    status: 'shipped',
    acceptanceCriteria: ['First of delta.', 'Second of delta.', 'Third of delta.'],
    untested: { 2: '  Only the notes say it.  ', 3: 'Nothing can check it.' },
  };

  // covers unit: item-ships-only-with-every-criterion-covered#2
  it('reads a reason per criterion number, trimmed', async () => {
    const { untestedReason } = await load();
    expect(untestedReason(ITEM, 2)).toBe('Only the notes say it.');
    expect(untestedReason(ITEM, 1)).toBeNull();
    expect(untestedReason({ id: 'x', untested: ['a'] }, 1)).toBeNull();
    expect(untestedReason({ id: 'x', untested: { 1: '  ' } }, 1)).toBeNull();
    expect(untestedReason({ id: 'x' }, 1)).toBeNull();
  });

  // covers unit: item-ships-only-with-every-criterion-covered#2
  it('refuses a reason for a criterion the item does not have, or no reason', async () => {
    const { untestedProblems } = await load();
    const two = ['One.', 'Two.'];
    expect(untestedProblems([ITEM, { id: 'plain', acceptanceCriteria: two }])).toEqual([]);
    expect(untestedProblems([
      { id: 'a', acceptanceCriteria: two, untested: ['why'] },
      { id: 'b', acceptanceCriteria: two, untested: {} },
      { id: 'c', acceptanceCriteria: two, untested: 'why' },
      { id: 'd', acceptanceCriteria: two, untested: { 0: 'why', 3: 'why', x: 'why', '01': 'why' } },
      { id: 'e', acceptanceCriteria: two, untested: { 1: '', 2: 7 } },
    ])).toEqual([
      'a: untested must map criterion numbers to reasons',
      'b: untested must map criterion numbers to reasons',
      'c: untested must map criterion numbers to reasons',
      'd: untested names criterion 0, but d has 2 acceptance criteria',
      'd: untested names criterion 3, but d has 2 acceptance criteria',
      'd: untested names criterion x, but d has 2 acceptance criteria',
      'd: untested names criterion 01, but d has 2 acceptance criteria',
      'e: untested gives criterion 1 no reason',
      'e: untested gives criterion 2 no reason',
    ]);
  });

  // covers unit: item-ships-only-with-every-criterion-covered#2
  it('marks an uncovered criterion with a reason as untested, never as a gap', async () => {
    const { coverageFacts, coverageSplit } = await load();
    const tags = [{ file: 'a', line: 1, level: 'unit', id: 'delta', n: 3 }];
    const facts = coverageFacts({ catalog: [ITEM], tags, manual: new Set() });
    expect(facts.items[0].criteria).toEqual([
      { text: 'First of delta.', levels: [] },
      { text: 'Second of delta.', levels: [], untested: 'Only the notes say it.' },
      { text: 'Third of delta.', levels: ['unit'] },
    ]);
    expect([facts.criteria, facts.covered, facts.gaps]).toEqual([3, 1, 1]);
    expect(coverageSplit(facts, new Set())).toEqual({
      newWork: { criteria: 3, covered: 1, gaps: 1 },
      legacy: { criteria: 0, covered: 0 },
    });
    expect(coverageSplit(facts, new Set(['delta']))).toEqual({
      newWork: { criteria: 0, covered: 0, gaps: 0 },
      legacy: { criteria: 3, covered: 1 },
    });
  });
});

describe('reading a test tool\'s lcov report', () => {
  // covers unit: testing-page-shows-all-of-testing#3
  it('gives each record\'s own figures, least covered first, with no total', async () => {
    const { lcovRows } = await load();
    const rows = lcovRows([
      'SF:/w/p/src/a.js', 'DA:1,1', 'DA:2,0', 'LF:4', 'LH:3', 'BRF:2', 'BRH:1', 'end_of_record',
      'SF:/w/p/src/lib/b.js', 'LF:10', 'LH:1', 'end_of_record',
      'SF:/w/p/src/c.js', 'end_of_record',
    ].join('\n'));
    expect(rows.map((r) => r.path)).toEqual(['lib/b.js', 'a.js', 'c.js']);
    expect(rows[1]).toMatchObject({ LF: 4, LH: 3, BRF: 2, BRH: 1, lines: 0.75, branches: 0.5 });
    expect(rows[0].branches).toBeNull();
    expect(rows[2].lines).toBeNull();
  });
});

describe('the shipped workflows', () => {
  const read = (name) => YAML.parse(readFileSync(resolve(here, `../templates/github/${name}`), 'utf8'));

  // covers unit: coverage-report-comes-from-the-test-tool#1, coverage-report-comes-from-the-test-tool#2
  // covers unit: evidence-is-searched-before-it-is-uploaded#10, evidence-is-searched-before-it-is-uploaded#11
  it('each stage job writes the summary, then keeps the whole report folder, after running the stage', () => {
    const { jobs } = read('tropis-pipeline.yml');
    const stageOf = {
      sanity: 'sanity', unit: 'unit', integration: 'integration', 'end-to-end': 'end-to-end', 'end-to-end-deployed': 'end-to-end',
    };
    for (const [job, stage] of Object.entries(stageOf)) {
      const { steps } = jobs[job];
      const at = steps.findIndex((s) => typeof s.run === 'string' && s.run.startsWith(`node .tropis/scripts/pipeline.mjs run ${stage}`));
      expect([job, at >= 0, steps[at]?.id]).toEqual([job, true, 'stage']);
      expect([job, steps.slice(at + 1, at + 3)]).toEqual([job, [
        {
          if: '${{ !cancelled() }}',
          run: `node .tropis/scripts/coverage-summary.mjs ${stage} >> "$GITHUB_STEP_SUMMARY"`,
        },
        {
          if: "${{ !cancelled() && steps.stage.outputs.evidence == 'checked' }}",
          uses: expect.stringMatching(/^actions\/upload-artifact@/),
          with: { name: `tropis-coverage-${stage}`, path: `coverage/${stage}/`, 'if-no-files-found': 'ignore' },
        },
      ]]);
    }
  });
});

describe('the per-file summary, as installed', () => {
  const SUMMARY_SCRIPTS = ['coverage-summary.mjs', 'coverage.js', 'pipeline.mjs', 'stage-secrets.mjs'];
  const install = () => {
    const dir = scratch('coverage-summary-');
    const r = spawnSync('git', ['init', '-q', dir], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(r.stderr);
    mkdirSync(join(dir, '.tropis/scripts'), { recursive: true });
    for (const f of SUMMARY_SCRIPTS) copyFileSync(join(shipped, f), join(dir, '.tropis/scripts', f));
    writeFileSync(join(dir, '.tropis/package.json'), '{"type":"module"}\n');
    return dir;
  };
  const summarise = (dir, args) => spawnSync('node', [join(dir, '.tropis/scripts/coverage-summary.mjs'), ...args], {
    cwd: dir, encoding: 'utf8',
  });
  const HEAD = (stage) => [
    `### Coverage — ${stage}`,
    '',
    `The test tool's own report, per file, as it wrote it. The full report, with the tool's HTML pages where it wrote them, is this run's artifact \`tropis-coverage-${stage}\`; after a local run it is in \`coverage/${stage}/\`.`,
    '',
  ];

  // covers unit: coverage-report-comes-from-the-test-tool#2, coverage-report-comes-from-the-test-tool#3
  it('transcribes each record\'s own figures, least covered first, paths relative to the shared folder', () => {
    const dir = install();
    put(dir, 'coverage/unit/lcov.info', [
      'TN:',
      'SF:/work/project/src/first.js',
      // DA lines that disagree with LH: a counter would show 3 of 4 here.
      'DA:1,1', 'DA:2,1', 'DA:3,1', 'DA:4,0',
      'LF:4', 'LH:1', 'BRDA:1,0,0,1', 'BRF:2', 'BRH:2',
      'end_of_record',
      'SF:/work/project/src/lib/second.js',
      'DA:1,0',
      'LF:10', 'LH:10',
      'end_of_record',
      'SF:/work/project/src/third.js',
      'DA:1,1', 'DA:2,1',
      'LF:4', 'LH:1', 'BRF:4', 'BRH:1',
      'end_of_record',
      '',
    ].join('\n'));
    const r = summarise(dir, ['unit']);
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(`${[
      ...HEAD('unit'),
      '| File | Lines | Branches |',
      '|---|---|---|',
      '| third.js | 1 of 4 (25.0%) | 1 of 4 (25.0%) |',
      '| first.js | 1 of 4 (25.0%) | 2 of 2 (100.0%) |',
      '| lib/second.js | 10 of 10 (100.0%) | — |',
    ].join('\n')}\n`);
  });

  // covers unit: coverage-report-comes-from-the-test-tool#2, coverage-report-comes-from-the-test-tool#3
  it('prints nothing when the stage left no report', () => {
    const dir = install();
    put(dir, 'coverage/integration/lcov.info', 'SF:/a.js\nLF:1\nLH:1\nend_of_record\n');
    const r = summarise(dir, ['unit']);
    expect([r.status, r.stdout, r.stderr]).toEqual([0, '', '']);
  });

  // covers unit: coverage-report-comes-from-the-test-tool#2, coverage-report-comes-from-the-test-tool#3
  it('refuses anything but one stage with exit 2 and the usage line', () => {
    const dir = install();
    for (const args of [[], ['unit', 'sanity'], ['deploy']]) {
      const r = summarise(dir, args);
      expect([args, r.status, r.stdout, r.stderr]).toEqual([args, 2, '',
        'coverage-summary: usage: node .tropis/scripts/coverage-summary.mjs <stage>, a stage of sanity, unit, integration, end-to-end\n']);
    }
  });

  // covers unit: coverage-report-comes-from-the-test-tool#2, coverage-report-comes-from-the-test-tool#3
  it('shows at most 100 files and says how many more the full report has', () => {
    const dir = install();
    const records = Array.from({ length: 101 }, (_, i) => `SF:src/f${String(i).padStart(3, '0')}.js\nLF:10\nLH:${i % 10}\nend_of_record`);
    put(dir, 'coverage/end-to-end/lcov.info', `${records.join('\n')}\n`);
    const r = summarise(dir, ['end-to-end']);
    expect(r.status).toBe(0);
    const lines = r.stdout.trimEnd().split('\n');
    expect(lines.slice(0, 6)).toEqual([...HEAD('end-to-end'), '| File | Lines | Branches |', '|---|---|---|']);
    expect(lines.filter((l) => l.startsWith('| src/'))).toHaveLength(100);
    expect(lines[lines.length - 1]).toBe('…and 1 more files, in the full report.');
    // Relative paths are shown as written; the least covered come first.
    expect(lines[6]).toBe('| src/f000.js | 0 of 10 (0.0%) | — |');
  });
});
