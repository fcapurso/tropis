// Level: integration
/**
 * The board publisher builds the backlog board from the commit checked out and pushes it,
 * with a Markdown landing page and a line of history, to the branch tropis/board on
 * origin, with git alone (framework/DECISIONS.md, FW-081), and with it the test coverage
 * at each level read from a folder of LCOV reports, the tags in tests and the verification
 * log (FW-082).
 *
 * Each case runs a copy of the script installed at .tropis/scripts/ in a clone of a local
 * bare repository shaped as a project, as CI would run it, so the build, the plumbing and
 * the lease on the push are all real. The clone has no git identity and HOME is an empty
 * folder, as on a CI runner. Where a case needs to step into a command, a shim first on
 * PATH does it. Nothing here reaches the network.
 */
import { spawnSync } from 'node:child_process';
import {
  readFileSync, mkdtempSync, mkdirSync, copyFileSync, writeFileSync, chmodSync, rmSync, existsSync, symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
const shipped = resolve(here, '../scripts');
const BOARD = 'refs/heads/tropis/board';
const NOW = '2026-12-02T09:15:30Z';
const SCRIPTS = [
  'publish-board.mjs', 'build-backlog-board.mjs', 'load-yaml.mjs', 'next-work.js', 'board-bands.js',
  'readme-freshness.js', 'coverage.js', 'pipeline.mjs',
];

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = (prefix) => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  roots.push(dir);
  return dir;
};

const SEED_IDENTITY = {
  GIT_AUTHOR_NAME: 'Seed', GIT_AUTHOR_EMAIL: 'seed@example.com',
  GIT_COMMITTER_NAME: 'Seed', GIT_COMMITTER_EMAIL: 'seed@example.com',
};
const git = (cwd, args, env) => {
  const r = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

const entry = (id, title, status, extra = '') => `- id: ${id}
  title: ${title}
  status: ${status}
  type: feature
  layer: product
  value: Something worth having.
  acceptanceCriteria:
    - It works.
  modules: []
  refs: []
${extra}`;

const CATALOG = [
  entry('firing-schedule', 'Firing schedule', 'building'),
  entry('glaze-library', 'Glaze library', 'shaped'),
  entry('clay-stock', 'Clay stock', 'shipped'),
].join('');

const QUIET_CATALOG = [
  entry('kiln-log', 'Kiln log', 'idea'),
  entry('clay-stock', 'Clay stock', 'shipped'),
].join('');

const BANDS = `firing-schedule:
  band: A
  verdict: Under way.
  value: 4
  effort: 2
glaze-library:
  band: A
  verdict: Do it next.
  value: 4
  effort: 2
`;

/**
 * A bare origin and a clone of it shaped as a project, with the publisher and the build
 * installed at .tropis/scripts/. The clone has no user.name; `env` runs commands in it as
 * CI would, with HOME an empty folder and no global or system git configuration.
 */
function stage({ catalog = CATALOG, name = 'Kiln & Co', files = {} } = {}) {
  const dir = scratch('publish-board-');
  const home = join(dir, 'home');
  mkdirSync(home);
  const base = {
    ...process.env, HOME: home, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', TROPIS_NOW: NOW,
  };
  const env = { ...base };
  for (const k of Object.keys(SEED_IDENTITY)) delete env[k];
  const seedEnv = { ...base, ...SEED_IDENTITY };

  const bare = join(dir, 'origin.git');
  git(dir, ['init', '-q', '--bare', '-b', 'main', bare], seedEnv);
  const seed = join(dir, 'seed');
  git(dir, ['init', '-q', '-b', 'main', seed], seedEnv);
  writeFileSync(join(seed, '.gitignore'), '.tropis/\ndocs/backlog-board/index.html\n');
  writeFileSync(join(seed, 'feature-catalog.yaml'), catalog);
  mkdirSync(join(seed, 'docs/backlog-board'), { recursive: true });
  writeFileSync(join(seed, 'docs/backlog-board/bands.yaml'), BANDS);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(seed, file)), { recursive: true });
    writeFileSync(join(seed, file), text);
  }
  git(seed, ['add', '.'], seedEnv);
  git(seed, ['commit', '-q', '-m', 'seed'], seedEnv);
  git(seed, ['push', '-q', bare, 'main'], seedEnv);

  const clone = join(dir, 'clone');
  git(dir, ['clone', '-q', bare, clone], env);
  const fw = join(clone, '.tropis');
  mkdirSync(join(fw, 'scripts'), { recursive: true });
  mkdirSync(join(fw, 'templates'), { recursive: true });
  for (const f of SCRIPTS) copyFileSync(join(shipped, f), join(fw, 'scripts', f));
  copyFileSync(join(shipped, '../templates/backlog-board.html'), join(fw, 'templates/backlog-board.html'));
  writeFileSync(join(fw, 'package.json'), '{"type":"module"}\n');
  writeFileSync(join(fw, 'project.json'), `${JSON.stringify({ name })}\n`);
  symlinkSync(resolve(here, '../node_modules'), join(fw, 'node_modules'));

  const stub = join(dir, 'stub');
  mkdirSync(join(stub, 'bin'), { recursive: true });
  return { dir, bare, clone, env, seedEnv, stub };
}

const publish = (clone, env, args = []) => spawnSync('node', [join(clone, '.tropis/scripts/publish-board.mjs'), ...args], {
  cwd: clone, env, encoding: 'utf8',
});
/** A file on origin's board branch, byte for byte. */
const onBoard = (bare, file) => {
  const r = spawnSync('git', ['show', `${BOARD}:${file}`], { cwd: bare, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git show ${file}: ${r.stderr}`);
  return r.stdout;
};
/** The history file's lines; it must end in a newline. */
const historyLines = (bare) => {
  const text = onBoard(bare, 'history.jsonl');
  expect(text.endsWith('\n')).toBe(true);
  return text.slice(0, -1).split('\n');
};

describe('the board publisher, against a local origin', () => {
  it('publishes the board, a landing page and a history line to tropis/board, leaving main alone', () => {
    const { bare, clone, env } = stage();
    expect(spawnSync('git', ['config', 'user.name'], { cwd: clone, env, encoding: 'utf8' }).stdout).toBe('');
    const mainBefore = git(bare, ['rev-parse', 'refs/heads/main']);
    const head = git(clone, ['rev-parse', 'HEAD'], env);

    const r = publish(clone, env);

    expect(r.stderr).toBe('');
    expect(r.stdout).toBe(`Board published to tropis/board from ${head.slice(0, 7)}.\n`);
    expect(r.status).toBe(0);
    expect(git(bare, ['ls-tree', '--name-only', BOARD]).split('\n')).toEqual(['README.md', 'coverage.md', 'history.jsonl', 'index.html']);
    expect(onBoard(bare, 'index.html')).toBe(readFileSync(join(clone, 'docs/backlog-board/index.html'), 'utf8'));
    expect(git(bare, ['rev-parse', 'refs/heads/main'])).toBe(mainBefore);
    expect(git(clone, ['status', '--porcelain'], env)).toBe('');
    expect(git(bare, ['log', '-1', '--format=%an <%ae>%n%B', BOARD]))
      .toBe(`Tropis board <noreply@tropis.invalid>\nboard: ${head.slice(0, 7)}\n\nBuilt from ${head}.`);
  }, 30000);

  it('the landing page names the commit, the time, the totals, what is in flight and what is next', () => {
    const { bare, clone, env } = stage();
    const head = git(clone, ['rev-parse', 'HEAD'], env);
    expect(publish(clone, env).status).toBe(0);
    const readme = onBoard(bare, 'README.md');

    expect(readme.split('\n')[0]).toBe('# Kiln & Co backlog');
    expect(readme).toContain(`Built from commit \`${head.slice(0, 7)}\` at 2026-12-02 09:15 UTC.`);
    expect(readme).toContain('\n2 open, 1 shipped.\n');
    expect(readme).toContain('## In flight\n\n- Firing schedule (`firing-schedule`)\n');
    expect(readme).toContain('## Next\n\nGlaze library (`glaze-library`)\n');
    expect(readme).toContain('[index.html](index.html)');
    expect(readme).toContain('Download it and open it in');
    expect(readme).not.toContain('Nothing is');

    const quiet = stage({ catalog: QUIET_CATALOG });
    expect(publish(quiet.clone, quiet.env).status).toBe(0);
    const quietReadme = onBoard(quiet.bare, 'README.md');
    expect(quietReadme).toContain('\n1 open, 1 shipped.\n');
    expect(quietReadme).toContain('## In flight\n\nNothing is being built.\n');
    expect(quietReadme).toContain('## Next\n\nNothing is ready.\n');
  }, 30000);

  it('each publish appends one history line and keeps the earlier ones', () => {
    const { bare, clone, env } = stage();
    const first = git(clone, ['rev-parse', 'HEAD'], env);
    expect(publish(clone, env).status).toBe(0);
    expect(historyLines(bare)).toHaveLength(1);
    const [firstLine] = historyLines(bare);
    const firstBoard = git(bare, ['rev-parse', BOARD]);
    expect(JSON.parse(firstLine)).toEqual({
      commit: first,
      builtAt: '2026-12-02T09:15:30.000Z',
      open: 2,
      shipped: 1,
      statuses: { building: 1, shaped: 1, shipped: 1 },
      coverage: {
        levels: {
          sanity: { lines: null, criteria: 0 },
          unit: { lines: null, criteria: 0 },
          integration: { lines: null, criteria: 0 },
          'end-to-end': { lines: null, criteria: 0 },
          'by-hand': { criteria: 0 },
        },
        criteria: 2,
        covered: 0,
        gaps: 2,
      },
    });
    expect(Object.keys(JSON.parse(firstLine))).toEqual(['commit', 'builtAt', 'open', 'shipped', 'statuses', 'coverage']);

    writeFileSync(join(clone, 'feature-catalog.yaml'), CATALOG.replace('status: building', 'status: shipped'));
    git(clone, ['-c', 'user.name=Dev', '-c', 'user.email=dev@example.com', 'commit', '-q', '-am', 'ship'], env);
    git(clone, ['push', '-q', 'origin', 'main'], env);
    const second = git(clone, ['rev-parse', 'HEAD'], env);
    expect(publish(clone, env).status).toBe(0);

    const lines = historyLines(bare);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(firstLine);
    expect(JSON.parse(lines[1])).toMatchObject({ commit: second, open: 1, shipped: 2 });
    expect(git(bare, ['rev-parse', `${BOARD}^`])).toBe(firstBoard);
  }, 30000);

  it('a publish that loses the race publishes on top of the winner', () => {
    const { bare, clone, env, stub } = stage();
    // On the first push to the board branch only, another publish lands first: the
    // shim writes a board commit straight into the bare origin, then runs the real push.
    const realGit = spawnSync('which', ['git'], { encoding: 'utf8' }).stdout.trim();
    writeFileSync(join(stub, 'bin/git'), `#!/bin/sh
if [ "$1" = push ] && [ ! -e "$STUB_DIR/raced" ]; then
  case "$*" in
    *refs/heads/tropis/board*)
      : > "$STUB_DIR/raced"
      blob=$(printf '{"commit":"other"}\\n' | "$REAL_GIT" --git-dir="$BARE" hash-object -w --stdin)
      tree=$(printf '100644 blob %s\\thistory.jsonl\\n' "$blob" | "$REAL_GIT" --git-dir="$BARE" mktree)
      commit=$(GIT_AUTHOR_NAME=Other GIT_AUTHOR_EMAIL=other@example.com GIT_COMMITTER_NAME=Other \\
        GIT_COMMITTER_EMAIL=other@example.com "$REAL_GIT" --git-dir="$BARE" commit-tree "$tree" -m other)
      "$REAL_GIT" --git-dir="$BARE" update-ref refs/heads/tropis/board "$commit"
      ;;
  esac
fi
exec "$REAL_GIT" "$@"
`);
    chmodSync(join(stub, 'bin/git'), 0o755);
    const shimmed = {
      ...env, STUB_DIR: stub, BARE: bare, REAL_GIT: realGit, PATH: `${join(stub, 'bin')}:${process.env.PATH}`,
    };

    const r = publish(clone, shimmed);

    expect(existsSync(join(stub, 'raced'))).toBe(true);
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const lines = historyLines(bare);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe('{"commit":"other"}');
    expect(JSON.parse(lines[1]).commit).toBe(git(clone, ['rev-parse', 'HEAD'], env));
  }, 30000);

  it('publishes with git alone', () => {
    const { clone, env, stub } = stage();
    const record = join(stub, 'gh-called');
    writeFileSync(join(stub, 'bin/gh'), `#!/bin/sh\n: > "${record}"\nexit 1\n`);
    chmodSync(join(stub, 'bin/gh'), 0o755);

    const r = publish(clone, { ...env, PATH: `${join(stub, 'bin')}:${process.env.PATH}` });

    expect(r.status).toBe(0);
    expect(existsSync(record)).toBe(false);
  }, 30000);

  it('publishes nothing when the board does not build, and says why', () => {
    const { bare, clone, env } = stage();
    rmSync(join(clone, 'feature-catalog.yaml'));

    const r = publish(clone, env);

    expect(r.status).toBe(1);
    expect(r.stdout).toBe('');
    expect(r.stderr).toMatch(/^publish-board: the board did not build — Error: ENOENT: .*feature-catalog\.yaml'\n$/);
    expect(spawnSync('git', ['rev-parse', '--verify', '--quiet', BOARD], { cwd: bare }).status).not.toBe(0);
  }, 30000);
});

// Every concrete tag is built from parts: once a release carrying the catalog guard is
// installed in this repository, that guard scans this file.
const tag = (level, refs) => `cov${'ers'} ${level}: ${refs}`;

const COVERED_CATALOG = [
  entry('firing-schedule', 'Firing schedule', 'building').replace('    - It works.\n',
    '    - It fires the kiln.\n    - It warns before a firing.\n'),
  entry('glaze-library', 'Glaze library', 'shaped'),
  entry('clay-stock', 'Clay stock', 'shipped').replace('It works.', 'It counts the clay.'),
].join('');

const VERIFICATION_LOG = `# Verification log

## Entries

### 2026-12-01 — Clay stock counts (Screen)

- **Closes:** \`clay-stock\` — "It   counts the clay."
- **Result:** pass
`;

/** An LCOV report of four lines, `hit` of them run. */
const lcov = (hit) => `TN:\nSF:src/kiln.js\n${[1, 2, 3, 4].map((n) => `DA:${n},${n <= hit ? 1 : 0}`).join('\n')}\nend_of_record\n`;

function coverageFolder(dir, reports) {
  const folder = join(dir, `reports-${Object.keys(reports).join('-')}-${Math.random().toString(36).slice(2)}`);
  for (const [level, text] of Object.entries(reports)) {
    mkdirSync(join(folder, level), { recursive: true });
    writeFileSync(join(folder, level, 'lcov.info'), text);
  }
  return folder;
}

describe('test coverage on the board', () => {
  const covered = () => stage({
    catalog: COVERED_CATALOG,
    files: {
      'src/kiln.test.js': `import { heat } from './kiln.js';\n// ${tag('unit', 'firing-schedule#1, glaze-library#1')}\n`,
      'docs/verification-log.md': VERIFICATION_LOG,
    },
  });

  it('the landing page shows each level\'s lines and criteria, and coverage.md lists every criterion', () => {
    const { dir, bare, clone, env } = covered();
    const head = git(clone, ['rev-parse', 'HEAD'], env);

    const r = publish(clone, env, ['--coverage', coverageFolder(dir, { unit: lcov(3) })]);

    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const readme = onBoard(bare, 'README.md');
    expect(readme).toContain(`## Next

Glaze library (\`glaze-library\`)

## Test coverage

| Level | Lines run | Criteria covered |
|---|---|---|
| sanity | not measured | 0 |
| unit | 75.0% of 4 lines | 1 |
| integration | not measured | 0 |
| end-to-end | not measured | 0 |
| by hand | — | 1 |

2 of 3 acceptance criteria of shipped and building backlog items are covered at some level; 1 is a gap, listed in [coverage.md](coverage.md).

## The whole board
`);
    expect(onBoard(bare, 'coverage.md')).toBe(`# Kiln & Co backlog — test coverage by criterion

Built from commit \`${head.slice(0, 7)}\` at 2026-12-02 09:15 UTC. A criterion nothing covers is a **gap**.

## Firing schedule (\`firing-schedule\`), building

1. It fires the kiln. — unit
2. It warns before a firing. — **gap**

## Clay stock (\`clay-stock\`), shipped

1. It counts the clay. — by hand
`);
    const [line] = historyLines(bare);
    expect(JSON.parse(line).coverage).toEqual({
      levels: {
        sanity: { lines: null, criteria: 0 },
        unit: { lines: { hit: 3, found: 4 }, criteria: 1 },
        integration: { lines: null, criteria: 0 },
        'end-to-end': { lines: null, criteria: 0 },
        'by-hand': { criteria: 1 },
      },
      criteria: 3,
      covered: 2,
      gaps: 1,
    });
  }, 30000);

  it('a later publish shows what each figure was when it changed', () => {
    const { dir, bare, clone, env } = covered();
    expect(publish(clone, env, ['--coverage', coverageFolder(dir, { unit: lcov(3) })]).status).toBe(0);

    writeFileSync(join(clone, 'src/warn.test.js'), `// ${tag('unit', 'firing-schedule#2')}\n`);
    git(clone, ['add', 'src/warn.test.js'], env);
    git(clone, ['-c', 'user.name=Dev', '-c', 'user.email=dev@example.com', 'commit', '-q', '-m', 'warn'], env);
    git(clone, ['push', '-q', 'origin', 'main'], env);
    expect(publish(clone, env, ['--coverage', coverageFolder(dir, { unit: lcov(2) })]).status).toBe(0);

    const readme = onBoard(bare, 'README.md');
    expect(readme).toContain('| sanity | not measured | 0 |\n');
    expect(readme).toContain('| unit | 50.0% of 4 lines (was 75.0%) | 2 (was 1) |\n');
    expect(readme).toContain('| by hand | — | 1 |\n');
    expect(readme).toContain('\n3 of 3 acceptance criteria of shipped and building backlog items are covered at some level; 0 are gaps,');
    expect(onBoard(bare, 'coverage.md')).toContain('2. It warns before a firing. — unit\n');
    expect(historyLines(bare)).toHaveLength(2);
  }, 30000);

  it('a level with no report, or a report with no lines, reads not measured', () => {
    const { dir, bare, clone, env } = covered();
    const folder = coverageFolder(dir, { integration: 'TN:\nSF:src/kiln.js\nend_of_record\n' });

    expect(publish(clone, env, ['--coverage', folder]).status).toBe(0);

    const readme = onBoard(bare, 'README.md');
    expect(readme).toContain('| unit | not measured | 1 |\n');
    expect(readme).toContain('| integration | not measured | 0 |\n');
    expect(readme).not.toContain('(was');
    const { levels } = JSON.parse(historyLines(bare)[0]).coverage;
    expect(levels.unit.lines).toBeNull();
    expect(levels.integration.lines).toBeNull();
  }, 30000);
});

describe('the shipped board workflow', () => {
  it('the shipped workflow fetches the coverage reports and runs the publisher on the default branch, with contents write and actions read', () => {
    const workflow = YAML.parse(readFileSync(resolve(here, '../templates/github/tropis-board.yml'), 'utf8'));
    expect(Object.keys(workflow.on)).toContain('push');
    const jobs = Object.values(workflow.jobs);
    expect(jobs).toHaveLength(1);
    const [job] = jobs;
    expect(job.if).toMatch(/github\.ref\b/);
    expect(job.if).toMatch(/github\.event\.repository\.default_branch/);
    expect(workflow.permissions).toEqual({ contents: 'write', actions: 'read' });
    expect(job.permissions).toEqual({ contents: 'write', actions: 'read' });
    expect(workflow.concurrency['cancel-in-progress']).toBe(false);
    expect(workflow.concurrency.group).toContain('${{ github.ref }}');
    const runs = job.steps.map((s) => s.run);
    const fetch = runs.indexOf('node .tropis/scripts/coverage-reports.mjs --into "$RUNNER_TEMP/tropis-coverage"');
    expect(fetch).toBeGreaterThanOrEqual(0);
    expect(runs.indexOf('node .tropis/scripts/publish-board.mjs --coverage "$RUNNER_TEMP/tropis-coverage"')).toBeGreaterThan(fetch);
  });
});
