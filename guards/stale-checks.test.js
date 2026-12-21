// Level: integration
/**
 * Tests scripts/stale-checks.mjs on throwaway repositories with commits: which passed
 * checks by hand go stale when a file behind their screen changes, which come back, the
 * steps that ask more than a look, and the command line `/release` runs. Also reads the
 * source files that tell an agent about it: the test strategy template, `/release`,
 * `/manual-check` and the verification entry template. Reads files beside it, never
 * FRAMEWORK_ROOT.
 */
import {
  copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { asksMore, staleChecks } from '../scripts/stale-checks.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..');
const read = (p) => readFileSync(resolve(repo, p), 'utf8');

// Git run only in the invented project, never against this repository, with its own
// identity and none of the caller's configuration.
const GIT_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], { cwd, encoding: 'utf8', env: GIT_ENV });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
};

const COVERAGE = [
  'screens:',
  '  - id: settings',
  '    sources:',
  '      - src/settings/',
  '      - src/shared/form.ts',
  '    journeys: [{ journey: read the help panel, manual: by eye }]',
  '  - id: billing',
  '    journeys: [{ journey: pay, manual: by eye }]',
  'paths:',
  '  - path: "**"',
  '    manual: by eye',
  '',
].join('\n');

const entry = ({
  date = '2026-12-01', subject = 'The settings page reads well', screens = ['settings'], result = 'pass',
  steps = [['1', 'Open the settings page', 'The help panel reads clearly']], rounds = [],
}) => [
  `### ${date} — ${subject} (look)`,
  '',
  '- **Change:** `plan/x` at `abc1234`, local',
  '- **Pre-conditions:** none',
  ...(screens === null ? [] : [`- **Screens:** ${screens.map((s) => `\`${s}\``).join(', ')}`]),
  '',
  '| # | Step | Expected |',
  '|---|---|---|',
  ...steps.map((s) => `| ${s.join(' | ')} |`),
  '',
  `- **Result:** ${result}`,
  '- **Notes:** observed by the developer',
  '- **Closes:** none',
  ...rounds.flatMap((r) => ['', `#### Round 2 — 2026-12-02 — again`, '', ...(r.screens ? [`- **Screens:** ${r.screens.map((s) => `\`${s}\``).join(', ')}`] : []), `- **Result:** ${r.result}`]),
  '',
].join('\n');

let made = [];
afterEach(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
  made = [];
});

const write = (dir, files) => {
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), text);
  }
};
const commit = (dir, files, message = 'x') => {
  write(dir, files);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', message);
};
const project = (files = {}, { gitInit = true } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'stale-checks-'));
  made.push(dir);
  write(dir, { '.gitignore': '.tropis/\n', 'src/settings/page.ts': 'one\n', 'src/shared/form.ts': 'one\n', 'src/other.ts': 'one\n', ...files });
  if (gitInit) {
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'start');
  }
  return dir;
};
const since = (dir, file) => git(dir, 'log', '-1', '--format=%H', '--', file).trim().slice(0, 7);

const SETTINGS = 'docs/verification/2026-12-01-the-settings-page-reads-well.md';
const HEADING = '### 2026-12-01 — The settings page reads well (look)';

describe('a passed check of a screen with sources', () => {
  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('goes stale once a file behind its screen changes, naming the files that changed', () => {
    const dir = project({ 'docs/playbooks/test-coverage.yaml': COVERAGE, [SETTINGS]: entry({}) });
    const at = since(dir, SETTINGS);
    commit(dir, { 'src/settings/page.ts': 'two\n', 'src/shared/form.ts': 'two\n', 'src/settings/new.ts': 'new\n' });
    expect(staleChecks(dir)).toEqual({
      state: 'known',
      checks: [{
        file: SETTINGS, heading: HEADING, screens: ['settings'], since: at,
        changed: ['src/settings/new.ts', 'src/settings/page.ts', 'src/shared/form.ts'], asksMore: [],
      }],
      unknown: [],
    });
  });

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('stays current when only a file outside its sources changes', () => {
    const dir = project({ 'docs/playbooks/test-coverage.yaml': COVERAGE, [SETTINGS]: entry({}) });
    commit(dir, { 'src/other.ts': 'two\n' });
    expect(staleChecks(dir)).toEqual({ state: 'known', checks: [], unknown: [] });
  });

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#1
  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#2
  it('is current again once a later passed check names the screen, which --all shows', () => {
    const dir = project({ 'docs/playbooks/test-coverage.yaml': COVERAGE, [SETTINGS]: entry({}) });
    const first = since(dir, SETTINGS);
    commit(dir, { 'src/settings/page.ts': 'two\n' });
    const later = 'docs/verification/2026-12-10-the-release-check-on-staging.md';
    commit(dir, { [later]: entry({ date: '2026-12-10', subject: 'The release check on staging', screens: ['settings', 'billing'] }) });
    expect(staleChecks(dir)).toEqual({ state: 'known', checks: [], unknown: [{ file: later, screen: 'billing' }] });
    expect(staleChecks(dir, { all: true })).toEqual({
      state: 'known',
      checks: [
        { file: SETTINGS, heading: HEADING, screens: ['settings'], since: first, changed: [], asksMore: [], stale: false },
        {
          file: later, heading: '### 2026-12-10 — The release check on staging (look)', screens: ['settings', 'billing'],
          since: since(dir, later), changed: [], asksMore: [], stale: false,
        },
      ],
      unknown: [{ file: later, screen: 'billing' }],
    });
  });

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('is current while its file is not committed as it stands', () => {
    const dir = project({ 'docs/playbooks/test-coverage.yaml': COVERAGE });
    commit(dir, { 'src/settings/page.ts': 'two\n' });
    write(dir, { [SETTINGS]: entry({}) });
    expect(staleChecks(dir, { all: true })).toEqual({
      state: 'known',
      checks: [{ file: SETTINGS, heading: HEADING, screens: ['settings'], since: null, changed: [], asksMore: [], stale: false }],
      unknown: [],
    });
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'entry');
    commit(dir, { 'src/settings/page.ts': 'three\n' });
    expect(staleChecks(dir).checks.map((c) => c.file)).toEqual([SETTINGS]);
    write(dir, { [SETTINGS]: `${entry({})}\n` });
    expect(staleChecks(dir)).toEqual({ state: 'known', checks: [], unknown: [] });
  });

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('names a screen the coverage file does not list with sources as unknown, which alone makes nothing stale', () => {
    const file = 'docs/verification/2026-12-01-billing.md';
    const dir = project({
      'docs/playbooks/test-coverage.yaml': COVERAGE,
      [file]: entry({ subject: 'Billing', screens: ['billing', 'nowhere'] }),
    });
    commit(dir, { 'src/settings/page.ts': 'two\n', 'src/other.ts': 'two\n' });
    expect(staleChecks(dir)).toEqual({
      state: 'known', checks: [], unknown: [{ file, screen: 'billing' }, { file, screen: 'nowhere' }],
    });
  });

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('counts only an entry whose last result, rounds included, is a pass, and one that names a screen', () => {
    const dir = project({
      'docs/playbooks/test-coverage.yaml': COVERAGE,
      'docs/verification/2026-12-01-a.md': entry({ subject: 'A', result: 'fail — step 1: blank' }),
      'docs/verification/2026-12-01-b.md': entry({ subject: 'B', result: 'pending' }),
      'docs/verification/2026-12-01-c.md': entry({ subject: 'C', rounds: [{ result: 'fail — step 1: blank' }] }),
      'docs/verification/2026-12-01-d.md': entry({ subject: 'D', screens: null }),
      'docs/verification/2026-12-01-e.md': entry({ subject: 'E', screens: null, result: 'fail — step 1', rounds: [{ result: 'pass', screens: ['settings'] }] }),
      'docs/verification/README.md': entry({ subject: 'Template' }),
    });
    commit(dir, { 'src/settings/page.ts': 'two\n' });
    expect(staleChecks(dir).checks.map((c) => c.heading)).toEqual(['### 2026-12-01 — E (look)']);
  });

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#3
  it('names each step of a stale check that asks more than how a screen looks', () => {
    const dir = project({
      'docs/playbooks/test-coverage.yaml': COVERAGE,
      [SETTINGS]: entry({
        steps: [
          ['1', 'Open the settings page', 'The help panel reads clearly'],
          ['2', 'Sign in as another account and open settings', 'The panel is hidden'],
          ['3', 'Save the form', 'An email arrives'],
        ],
        rounds: [{ result: 'pass' }],
      }),
    });
    commit(dir, { 'src/settings/page.ts': 'two\n' });
    expect(staleChecks(dir).checks[0].asksMore).toEqual([
      { n: 2, step: 'Sign in as another account and open settings' },
      { n: 3, step: 'Save the form' },
    ]);
  });
});

describe('a project it cannot read', () => {
  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('is unknown outside a checkout, known and empty with no coverage file, unknown with one that does not parse', () => {
    expect(staleChecks(project({}, { gitInit: false }))).toEqual({ state: 'unknown', why: 'the project is not a git checkout' });
    expect(staleChecks(project({ [SETTINGS]: entry({}) }))).toEqual({
      state: 'known', checks: [], unknown: [], why: 'no docs/playbooks/test-coverage.yaml',
    });
    expect(staleChecks(project({ 'docs/playbooks/test-coverage.yaml': 'screens: [\n' }))).toEqual({
      state: 'unknown', why: 'docs/playbooks/test-coverage.yaml does not parse',
    });
  });

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('is unknown in a folder inside another checkout', () => {
    const dir = project({ 'docs/playbooks/test-coverage.yaml': COVERAGE });
    const inner = join(dir, 'inner');
    mkdirSync(inner);
    expect(staleChecks(inner)).toEqual({ state: 'unknown', why: 'the project is not a git checkout' });
  });
});

describe('a step that asks more than how a screen looks', () => {
  // covers unit: checks-by-hand-are-repeated-when-their-screen-changes#3
  it('names another account, signing in as someone, a log, developer tools, an email or a timer', () => {
    const asks = [
      'Use another account', 'Signed in as the admin', 'Sign in as a guest', 'Log in as the owner',
      'Read the log', 'Check the server logs', 'Open developer tools', 'Open DevTools', 'Read the console',
      'An email arrives', 'An e-mail arrives', 'The timer runs out', 'Wait for the job', 'Wait until midnight',
    ];
    expect(asks.filter((s) => !asksMore(s))).toEqual([]);
  });

  // covers unit: checks-by-hand-are-repeated-when-their-screen-changes#3
  it('leaves a step about how the screen looks, logging in, or a blog', () => {
    const looks = ['Log in and open settings', 'Read the blog post', 'The panel reads clearly', 'The catalog lists it', 'Logs in quickly'];
    expect(looks.filter((s) => asksMore(s))).toEqual([]);
  });
});

describe('the command line', () => {
  // Installs the script and what it imports as .tropis/scripts/ of the project, from where
  // it finds the project's root.
  const install = (dir) => {
    const scripts = join(dir, '.tropis/scripts');
    mkdirSync(scripts, { recursive: true });
    for (const f of ['stale-checks.mjs', 'test-coverage.mjs', 'verification.js', 'load-yaml.mjs']) {
      copyFileSync(join(repo, 'scripts', f), join(scripts, f));
    }
    writeFileSync(join(dir, '.tropis/package.json'), '{"type":"module"}\n');
    symlinkSync(resolve(repo, 'node_modules'), join(dir, '.tropis/node_modules'));
    return dir;
  };
  const run = (dir, args = []) => {
    const r = spawnSync(process.execPath, [join(dir, '.tropis/scripts/stale-checks.mjs'), ...args], { cwd: tmpdir(), encoding: 'utf8', env: GIT_ENV });
    return [r.stdout, r.stderr, r.status];
  };

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#2
  it('says when nothing is stale, and when there is no coverage file', () => {
    expect(run(install(project({ 'docs/playbooks/test-coverage.yaml': COVERAGE, [SETTINGS]: entry({}) }))))
      .toEqual(['No check by hand has gone stale.\n', '', 0]);
    expect(run(install(project({ [SETTINGS]: entry({}) }))))
      .toEqual(['No docs/playbooks/test-coverage.yaml: no check by hand can go stale.\n', '', 0]);
  });

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#2
  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#3
  it('lists a stale check, each step that asks more, and an unknown screen', () => {
    const dir = install(project({
      'docs/playbooks/test-coverage.yaml': COVERAGE,
      [SETTINGS]: entry({
        screens: ['settings', 'billing'],
        steps: [['1', 'Open the settings page', 'It reads well'], ['2', 'Read the log', 'No error']],
      }),
    }));
    const at = since(dir, SETTINGS);
    commit(dir, { 'src/settings/page.ts': 'two\n', 'src/shared/form.ts': 'two\n' });
    expect(run(dir)).toEqual([[
      `stale: ${SETTINGS} — The settings page reads well (look) — screens settings, billing — changed since ${at}: src/settings/page.ts, src/shared/form.ts`,
      '  step 2 asks more than how a screen looks ("Read the log"): turn it into an end-to-end test',
      `unknown screen: ${SETTINGS} names billing, which docs/playbooks/test-coverage.yaml does not list with sources`,
      '',
    ].join('\n'), '', 0]);
  });

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#2
  it('with --all, lists every passed check that names a screen, stale or current', () => {
    const dir = install(project({ 'docs/playbooks/test-coverage.yaml': COVERAGE, [SETTINGS]: entry({}) }));
    const at = since(dir, SETTINGS);
    const other = 'docs/verification/2026-12-02-the-help-panel.md';
    commit(dir, { [other]: entry({ date: '2026-12-02', subject: 'The help panel', screens: ['settings'] }), 'src/other.ts': 'two\n' });
    expect(run(dir, ['--all'])).toEqual([[
      `current: ${SETTINGS} — The settings page reads well (look) — screens settings`,
      `current: ${other} — The help panel (look) — screens settings`,
      'No check by hand has gone stale.',
      '',
    ].join('\n'), '', 0]);
    commit(dir, { 'src/settings/page.ts': 'two\n' });
    expect(run(dir, ['--all'])[0]).toBe([
      `stale: ${SETTINGS} — The settings page reads well (look) — screens settings — changed since ${at}: src/settings/page.ts`,
      `stale: ${other} — The help panel (look) — screens settings — changed since ${since(dir, other)}: src/settings/page.ts`,
      '',
    ].join('\n'));
  });

  // covers integration: checks-by-hand-are-repeated-when-their-screen-changes#2
  it('says it cannot tell outside a checkout, and refuses any other argument with exit 2', () => {
    const outside = install(project({ 'docs/playbooks/test-coverage.yaml': COVERAGE }, { gitInit: false }));
    expect(run(outside)).toEqual(['Cannot tell which checks by hand are stale: the project is not a git checkout.\n', '', 0]);
    expect(run(outside, ['--every'])).toEqual(['', 'usage: stale-checks.mjs [--all]\n', 2]);
  });
});

describe('what an agent is told', () => {
  const section = (text, heading) => {
    const lines = text.split('\n');
    const at = lines.findIndex((l) => l.startsWith(heading));
    const end = lines.findIndex((l, i) => i > at && /^## /.test(l));
    return at < 0 ? '' : lines.slice(at, end < 0 ? undefined : end).join('\n');
  };
  const flat = (s) => s.replace(/\s+/g, ' ');

  // covers unit: checks-by-hand-are-repeated-when-their-screen-changes#4
  it('the test strategy template says by hand passes go stale and are repeated at release, and where a project tunes it', () => {
    const principles = flat(section(read('templates/test-strategy.md'), '## Principles'));
    for (const s of [
      '**A check by hand goes stale when its screen changes, and the release repeats it.**',
      "the screen's `sources` in `docs/playbooks/test-coverage.yaml`",
      '`/release` puts its steps into the check on staging',
      'every screen re-checked at each release',
      'screenshots compared in the end-to-end stage instead of by hand',
      '`/release` reads this line.',
    ]) expect([s, principles.includes(s)]).toEqual([s, true]);
    expect(read('templates/test-strategy.md')).toContain('a recorded pass | `docs/verification/` |');
  });

  // covers unit: checks-by-hand-are-repeated-when-their-screen-changes#2
  // covers unit: checks-by-hand-are-repeated-when-their-screen-changes#3
  it('/release runs the script before the check on staging, repeats the stale steps there and names the ones to automate', () => {
    const release = read('commands/release.md');
    const stage6 = flat(section(release, '## Stage 6 — The check on staging'));
    for (const s of [
      'node .tropis/scripts/stale-checks.mjs',
      'with `--all` where the project\'s test strategy page',
      "**Each stale check's steps go into the check on staging**, after the *By hand* list",
      "The staging entry's `- **Screens:**` line names every screen they named, so its pass makes them current again.",
      'reported to the developer as one to turn into an end-to-end test',
      '`/idea`',
      'screenshots are compared in the end-to-end stage',
      'On `fail`, the entry records it; stop as for a failed run. On `pass`, go to Stage 7.',
    ]) expect([s, stage6.includes(s)]).toEqual([s, true]);
    const emptySlot = flat(section(release, '## Stage 5 — Commit the notes'));
    expect(emptySlot).toContain('the stale checks stay stale, and say so');
  });

  // covers unit: checks-by-hand-are-repeated-when-their-screen-changes#1
  it('/manual-check and the entry template carry the Screens line', () => {
    const manual = flat(read('commands/manual-check.md'));
    expect(manual).toContain("Fill its `- **Screens:**` line, after *Pre-conditions*");
    expect(manual).toContain('`docs/playbooks/test-coverage.yaml` where the project keeps that file, and `none` otherwise');
    const template = read('templates/verification/README.md');
    expect(template).toContain('- **Pre-conditions:** <what must exist before step 1>\n- **Screens:** `<screen id>`, … · or none\n');
  });
});
