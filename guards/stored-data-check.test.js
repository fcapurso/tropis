// Level: integration
/**
 * Tests scripts/stored-data.mjs on throwaway repositories: which versions count as
 * released, which files count as a sample, what the test strategy page's section answers,
 * and what the command line prints. Also what the template, the setup texts and /release
 * tell an agent about it. Not installed: the installed check is stored-data-file.test.js.
 */
import {
  copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { answerOf, storedData } from '../scripts/stored-data.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(repo, p), 'utf8');
const PAGE = 'docs/playbooks/test-strategy.md';

const GIT_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], { cwd, encoding: 'utf8', env: GIT_ENV });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
};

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

/** A project with `files` committed and `tags` on that commit; `checkout: false` leaves out git. */
const project = (files, { tags = [], checkout = true } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'stored-data-'));
  made.push(dir);
  write(dir, { '.gitignore': '.tropis/\n', ...files });
  if (checkout) {
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'start');
    for (const t of tags) git(dir, 'tag', t);
  }
  return dir;
};

const page = (...lines) => ['# Test strategy', '', '## Principles', '', '- One.', '', '## Data kept between versions', '', ...lines, '', '## What is deliberately not covered', '', '- **Fixtures:** `elsewhere/`', ''].join('\n');
const YES = [
  '- **Keeps data between versions:** yes: the settings.',
  '- **Fixtures:** `tests/stored/`, one file per version.',
  '- **How a sample is made:** `npm run sample`',
];
const NONE = '- **Versions with no sample:** none';
const notes = (...versions) => ['# Releases', '', '## [Unreleased]', '', ...versions.flatMap((v) => [`## [${v}] — 2026-01-02`, '', 'Words.', '']), ''].join('\n');
const missing = (dir, options) => storedData(dir, options).findings.map((f) => /^v(\S+) has no sample/.exec(f)?.[1] ?? f);

describe('a released version with no sample', () => {
  // covers integration: every-released-version-s-data-still-reads#4
  it('is a finding, whether a merged tag or the notes name it, lowest version first', () => {
    const dir = project({ [PAGE]: page(...YES, NONE), 'RELEASES.md': notes('1.10.0', '1.2.0') }, { tags: ['v1.2.0', 'v1.9.0', 'v1.9.1-rc.1', 'other'] });
    expect(storedData(dir)).toEqual({
      findings: ['1.2.0', '1.9.0', '1.10.0'].map((v) => `v${v} has no sample of the data it stored: commit one named exactly v${v}, a file with its extension or a folder, in tests/stored/, or name the version in backticks under Versions with no sample in ${PAGE}, with why.`),
      skipped: [],
      keeps: 'yes',
      folder: 'tests/stored',
    });
  });

  // covers integration: every-released-version-s-data-still-reads#4
  it('is not one where the tag is on a commit this branch does not contain', () => {
    const dir = project({ [PAGE]: page(...YES, NONE) }, { tags: ['v1.0.0'] });
    git(dir, 'checkout', '-q', '-b', 'later');
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'later');
    git(dir, 'tag', 'v2.0.0');
    expect(missing(dir)).toEqual(['1.0.0', '2.0.0']);
    git(dir, 'checkout', '-q', 'main');
    expect(missing(dir)).toEqual(['1.0.0']);
  });

  // covers integration: every-released-version-s-data-still-reads#3
  it('counts the version a release is about to name', () => {
    const dir = project({ [PAGE]: page(...YES, NONE), 'tests/stored/v1.0.0.json': '{}', 'RELEASES.md': '## [1.0.0](https://example.com/v1.0.0) — 2026-01-02\n' });
    expect(missing(dir)).toEqual([]);
    rmSync(join(dir, 'tests/stored/v1.0.0.json'));
    expect(missing(dir)).toEqual(['1.0.0']);
    write(dir, { 'tests/stored/v1.0.0.json': '{}' });
    expect(missing(dir, { version: '1.1.0' })).toEqual(['1.1.0']);
  });
});

describe('what counts as a sample', () => {
  // covers integration: every-released-version-s-data-still-reads#4
  it('is a tracked, non-empty file named for the version, or in a folder named for it', () => {
    const dir = project({
      [PAGE]: page(...YES, NONE),
      'RELEASES.md': notes('1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0', '1.7.0', '1.8.0'),
      'tests/stored/v1.0.0.json': '{}',
      'tests/stored/1.1.0.tar.gz': 'x',
      'tests/stored/v1.2.0/db/rows.csv': 'a',
      'tests/stored/v1.3.0/.gitkeep': '',
      'tests/stored/v1.4.0-rc.1.json': '{}',
      'tests/stored/v1.4.0.1': '{}',
      'tests/stored/v1.8.0.7z': 'x',
      'tests/stored/notes-v1.5.0.json': '{}',
      'tests/other/v1.6.0.json': '{}',
    });
    write(dir, { 'tests/stored/v1.7.0.json': '{}' });
    expect(missing(dir)).toEqual(['1.3.0', '1.4.0', '1.5.0', '1.6.0', '1.7.0']);
    git(dir, 'add', 'tests/stored/v1.7.0.json');
    expect(missing(dir)).toEqual(['1.3.0', '1.4.0', '1.5.0', '1.6.0']);
  });

  // covers integration: every-released-version-s-data-still-reads#4
  it('is read from the disk where the project is not a checkout', () => {
    const dir = project({ [PAGE]: page(...YES, NONE), 'RELEASES.md': notes('1.0.0', '1.1.0'), 'tests/stored/v1.0.0/a.json': '{}' }, { checkout: false });
    expect(missing(dir)).toEqual(['1.1.0']);
  });

  // covers integration: every-released-version-s-data-still-reads#4
  it('and the tags are the project\'s own, not a surrounding checkout\'s or a calling hook\'s', () => {
    const outer = project({ 'readme.txt': 'x' }, { tags: ['v9.0.0'] });
    const inner = join(outer, 'inner');
    write(inner, { [PAGE]: page(...YES, NONE), 'RELEASES.md': notes('1.0.0'), 'tests/stored/v1.0.0.json': '{}' });
    expect(missing(inner)).toEqual([]);

    const dir = project({ [PAGE]: page(...YES, NONE), 'tests/stored/v1.0.0.json': '{}' }, { tags: ['v1.0.0'] });
    const before = process.env.GIT_DIR;
    process.env.GIT_DIR = join(outer, '.git');
    try {
      expect(missing(dir)).toEqual([]);
    } finally {
      if (before === undefined) delete process.env.GIT_DIR;
      else process.env.GIT_DIR = before;
    }
  });
});

describe('what the page answers', () => {
  // covers integration: every-released-version-s-data-still-reads#4
  it('no: nothing is asked of any version', () => {
    const dir = project({ [PAGE]: page('- **Keeps data between versions:** No. Each run starts empty.') }, { tags: ['v1.0.0'] });
    expect(storedData(dir)).toEqual({ findings: [], skipped: [], keeps: 'no', folder: null });
  });

  // covers integration: every-released-version-s-data-still-reads#4
  it('nothing, or the template as shipped: a finding once a version is released, a note before', () => {
    const add = `answer in its "## Data kept between versions" section, as .tropis/templates/test-strategy.md words it.`;
    for (const text of ['# Test strategy\n\n## Principles\n', read('templates/test-strategy.md')]) {
      expect(storedData(project({ [PAGE]: text }, { tags: ['v1.0.0', 'v1.1.0'] })).findings)
        .toEqual([`${PAGE} does not say whether the product keeps data between versions, and 2 versions have been released: ${add}`]);
      expect(storedData(project({ [PAGE]: text }, { tags: ['v1.0.0-rc.1'] })))
        .toEqual({ findings: [], skipped: [`${PAGE} does not say whether the product keeps data between versions. Nothing has been released, so nothing is missing yet: ${add}`], keeps: null, folder: null });
    }
  });

  // covers integration: every-released-version-s-data-still-reads#4
  it('no page at all: passes, saying so', () => {
    expect(storedData(project({}, { tags: ['v1.0.0'] }))).toEqual({
      findings: [], skipped: [`No ${PAGE}: samples of stored data are not checked.`], keeps: null, folder: null,
    });
  });

  // covers integration: every-released-version-s-data-still-reads#4
  it('yes, with no folder of the project named: a finding', () => {
    for (const fixtures of ['', '- **Fixtures:** in the tests folder', '- **Fixtures:** `../shared/`', '- **Fixtures:** `/tmp/x`', '- **Fixtures:** `./`']) {
      expect(storedData(project({ [PAGE]: page(YES[0], fixtures) })).findings)
        .toEqual([`${PAGE}, Data kept between versions: the Fixtures line must name, in backticks, a folder of this project.`]);
    }
  });

  // covers integration: every-released-version-s-data-still-reads#4
  it('versions with no sample, each alone or every one before another, only with why', () => {
    const tags = ['v1.0.0', 'v1.1.0', 'v1.2.0', 'v1.3.0', 'v1.4.0'];
    const excused = (line) => missing(project({ [PAGE]: page(...YES, line) }, { tags }));
    expect(excused('- **Versions with no sample:** before `v1.2.0` and `v1.3.0` — they no longer build;\n  `v1.4.0` does.')).toEqual(['1.2.0', '1.4.0']);
    expect(excused('- **Versions with no sample:** before version `v1.4.0` — lost')).toEqual(['1.4.0']);
    expect(excused('- **Versions with no sample:** v1.0.0 — it no longer builds.')).toEqual(['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0']);
    expect(excused('- **Versions with no sample:** before `v1.4.0`')).toEqual([
      `${PAGE}, Data kept between versions: the Versions with no sample line names a version with no reason: add why after a dash.`,
      '1.4.0',
    ]);
    expect(excused(['- **Versions with no sample:**', '  - `v1.0.0` — lost', '  - `v1.1.0`, `v1.2.0` — they', '    no longer build'].join('\n'))).toEqual(['1.3.0', '1.4.0']);
    expect(excused(['- **Versions with no sample:**', '', '  1. `v1.0.0` — lost because:', '     - it needed the tool of `v1.2.0` — gone', '  2. `v1.1.0` — lost'].join('\n'))).toEqual(['1.2.0', '1.3.0', '1.4.0']);
    expect(excused(['- **Versions with no sample:**', '  - before `v1.3.0` — lost', '  - `v1.3.0`'].join('\n'))).toEqual([
      `${PAGE}, Data kept between versions: the Versions with no sample line names a version with no reason: add why after a dash.`,
      '1.4.0',
    ]);
  });

  // covers integration: every-released-version-s-data-still-reads#4
  it('nothing where the words are a placeholder or in a comment', () => {
    expect(answerOf(page(YES[0], '- **Fixtures:** <`tests/stored/`: the folder>', '- **Versions with no sample:** <before `v1.2.0` — why>')))
      .toEqual({ keeps: 'yes', folder: null, excused: [], before: null, unexplained: false });
    expect(answerOf(page('<!--', '- **Keeps data between versions:** no', '-->')).keeps).toBeNull();
    const dir = project({ [PAGE]: page(...YES, NONE), 'RELEASES.md': `<!--\n${notes('1.0.0')}\n-->\n` });
    expect(missing(dir)).toEqual([]);
  });

  // covers unit: every-released-version-s-data-still-reads#4
  it('reads its own section only, with the colon inside or outside the bold, across wrapped lines', () => {
    expect(answerOf(page('- **Keeps data between versions**: Yes, the settings', '- **Fixtures:** one file per version, in', '  `tests/stored/`'))).toEqual({
      keeps: 'yes', folder: 'tests/stored/', excused: [], before: null, unexplained: false,
    });
    expect(answerOf(page('- **Keeps data between versions:** **yes**'))).toMatchObject({ keeps: 'yes', folder: null });
  });
});

describe('the command line', () => {
  const run = (dir, args = []) => {
    mkdirSync(join(dir, '.tropis/scripts'), { recursive: true });
    copyFileSync(join(repo, 'scripts/stored-data.mjs'), join(dir, '.tropis/scripts/stored-data.mjs'));
    const r = spawnSync(process.execPath, [join(dir, '.tropis/scripts/stored-data.mjs'), ...args], { cwd: tmpdir(), encoding: 'utf8', env: GIT_ENV });
    return [r.stdout, r.stderr, r.status];
  };

  // covers integration: every-released-version-s-data-still-reads#3
  it('exits 1 on a finding, 0 when nothing is missing, 2 on another argument', () => {
    const dir = project({ [PAGE]: page(...YES, NONE), 'tests/stored/v1.0.0.json': '{}' }, { tags: ['v1.0.0'] });
    const good = ['Stored data: every released version has its sample in tests/stored/, or a reason it has none.\n', '', 0];
    expect(run(dir)).toEqual(good);
    expect(run(dir, ['--version', 'v1.0.0'])).toEqual(good);
    const [out, err, status] = run(dir, ['--version', '1.1.0']);
    expect([out.startsWith('v1.1.0 has no sample of the data it stored: '), err, status]).toEqual([true, '', 1]);
    for (const args of [['--version'], ['--version', '1.1'], ['--all'], ['--version', '1.1.0', 'x']]) {
      expect(run(dir, args)).toEqual(['', 'usage: stored-data.mjs [--version X.Y.Z]\n', 2]);
    }
    const none = project({ [PAGE]: page('- **Keeps data between versions:** no.') });
    expect(run(none)).toEqual([`Stored data: none kept between versions, as ${PAGE} says.\n`, '', 0]);
  });
});

describe('what an agent is told', () => {
  const flat = (s) => s.replace(/\s+/g, ' ');
  const section = (text, heading) => {
    const lines = text.split('\n');
    const at = lines.findIndex((l) => l.startsWith(heading));
    expect([heading, at]).not.toEqual([heading, -1]);
    const end = lines.findIndex((l, i) => i > at && /^## /.test(l));
    return flat(lines.slice(at, end < 0 ? undefined : end).join('\n'));
  };

  // covers unit: every-released-version-s-data-still-reads#1
  it('the template carries the principle as the adopter approved it, and the row', () => {
    const template = read('templates/test-strategy.md');
    expect(section(template, '## Principles')).toContain('- **A new version reads what every released version stored.** '
      + 'Data the product keeps between versions (its stored records, settings, saved files, a database\'s rows) is upgraded when it is read, or by a migration, never assumed to be in the newest shape. '
      + 'Each release saves a sample of what it stores as a fixture in the repository, and a test reads every past fixture with the current code, so an installation that skipped versions is covered, not only the last one. '
      + 'The staging check stays, as the one upgrade a person sees, but it is never the only proof. A project with nothing stored between versions says so on its test strategy page.');
    expect(section(template, '## Which levels a change needs')).toMatch(/\| A change to what the product stores[^|]*\| `unit` tests that read every past release's fixture/);
  });

  // covers unit: every-released-version-s-data-still-reads#2
  it('both setup texts ask whether the product keeps data, and write the answer on the page', () => {
    for (const [path, heading] of [['commands/bootstrap.md', '## Stage 3c'], ['bootstrap.md', '## Step 3b']]) {
      const step = section(read(path), heading);
      expect(step).toContain('Ask whether the product keeps data between versions');
      expect(step).toContain("Write the answer in the page's *Data kept between versions* section.");
    }
    const labels = [...section(read('templates/test-strategy.md'), '## Data kept between versions').matchAll(/- \*\*(.+?):\*\*/g)].map((m) => m[1]);
    expect(labels).toEqual(['Keeps data between versions', 'Fixtures', 'How a sample is made', 'Versions with no sample']);
  });

  // covers unit: every-released-version-s-data-still-reads#3
  it('/release checks past samples first, and commits the new one with the notes, before staging and the tag', () => {
    const release = read('commands/release.md');
    expect(section(release, '## Stage 1 — Pre-flight')).toContain('node .tropis/scripts/stored-data.mjs');
    const stage5 = section(release, '## Stage 5 — Commit the notes');
    expect(stage5).toContain("**Where it keeps data, save this version's sample first**");
    expect(stage5).toContain('`git rm` any sample an earlier draft of this release committed');
    expect(stage5).toContain('node .tropis/scripts/stored-data.mjs --version <version>');
    expect(stage5).toContain("any file other than the notes file, the version files and this version's sample");
    // Until the new section replaces the old one, the old version's heading counts as
    // released and its sample is gone: the check runs after the section, before the commit.
    const order = ['`git rm` any sample', 'replace that section', 'stored-data.mjs --version <version>', 'Commit with `chore(release): <version>`'];
    expect(order.map((s) => stage5.indexOf(s)).every((at, i, all) => at > (all[i - 1] ?? -1))).toBe(true);
    expect(section(release, '## Back to staging for a newer commit')).toContain("this version's sample is made again");
    expect(stage5).toContain('the one named for the version whose section this commit replaces, whether or not the version stays the same');
    expect(section(release, '## Resume at staging')).toContain('node .tropis/scripts/stored-data.mjs');
  });
});
