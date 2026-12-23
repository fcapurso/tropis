// Level: integration
/**
 * backlog-item-named.mjs (framework/DECISIONS.md, FW-147): a pull request that changes more
 * than prose names a backlog item the catalog at its head holds with acceptance criteria,
 * or gives a one-line reason, which the run's summary repeats. Taking a framework release
 * and the product's own release give their reason themselves. Each case runs the script on
 * a throwaway repository whose commits are written here.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { implementsIds, reasonIn } from '../scripts/backlog-item-named.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(here, '../scripts/backlog-item-named.mjs');

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), 'backlog-item-named-'));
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
const git = (dir, args) => {
  const r = spawnSync('git', args, { cwd: dir, env: ENV, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};
const commit = (dir, files) => {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', '-m', 'step']);
  return git(dir, ['rev-parse', 'HEAD']);
};

const item = (id, criteria) => [
  `- id: ${id}`,
  '  status: building',
  ...(criteria ? ['  acceptanceCriteria:', '    - It works.'] : ['  acceptanceCriteria: []']),
  '',
].join('\n');
const CATALOG = item('ready', true) + item('vague', false);
const plan = (delivers, more = '') => `# A plan\n\n## Delivers\n\n${delivers}\n${more}`;
const installed = (version) => `${JSON.stringify({ version, files: {} })}\n`;
const PLAN = 'docs/superpowers/plans/2026-12-22-a.md';

/** A repository with every stage filled, one commit on main and a branch checked out. */
function repo(files = {}) {
  const dir = scratch();
  git(dir, ['init', '-q', '-b', 'main']);
  commit(dir, {
    'feature-catalog.yaml': CATALOG,
    'pipeline/unit.sh': 'true\n',
    'pipeline/prose.txt': 'notes/\n',
    'src/app.js': 'one\n',
    ...files,
  });
  git(dir, ['checkout', '-q', '-b', 'work']);
  return dir;
}

/** Runs the check for the branch, with `body` as the pull request's description. */
function check(dir, body = '') {
  const out = scratch();
  writeFileSync(join(out, 'body.md'), body);
  const summary = join(out, 'summary.md');
  const r = spawnSync(process.execPath, [
    SCRIPT, 'check', '--base', 'main', '--body-file', join(out, 'body.md'), '--summary', summary,
  ], { cwd: dir, env: ENV, encoding: 'utf8', timeout: 30000 });
  return { out: r.stdout, err: r.stderr, exit: r.status, summary: existsSync(summary) ? readFileSync(summary, 'utf8') : '' };
}
const passed = (said, summary = '') => ({ out: `backlog-item-named: ${said}\n`, err: '', exit: 0, summary });
const excused = (reason) => passed(`no backlog item: ${reason}`, `**No backlog item:** ${reason}\n\n`);

const FIX = { 'src/app.js': 'two\n' };

describe('a pull request that changes code', () => {
  // covers integration: requested-work-has-a-backlog-item#4
  it('is refused when neither its plan nor its description names an item or a reason', () => {
    const dir = repo();
    commit(dir, FIX);
    const said = check(dir, 'Fixes the thing. It is about ready.\n');
    expect(said.exit).toBe(1);
    expect(said.out).toMatch(/^::error::backlog-item-named: this pull request changes more than prose and names no backlog item\. Add a line "Implements: <id>"/);
    expect(said.summary).toBe('');
  });

  // covers integration: requested-work-has-a-backlog-item#4
  it('passes on an item its plan delivers, or its description implements', () => {
    const planned = repo();
    commit(planned, { ...FIX, [PLAN]: plan('ready') });
    expect(check(planned)).toEqual(passed('this pull request is for ready'));
    const described = repo();
    commit(described, FIX);
    expect(check(described, 'What it does.\r\n\r\nImplements: `ready`\r\n')).toEqual(passed('this pull request is for ready'));
  });

  // covers integration: requested-work-has-a-backlog-item#4
  it('does not count an id the catalog lacks, or holds without acceptance criteria', () => {
    const dir = repo();
    commit(dir, { ...FIX, [PLAN]: plan('vague') });
    const said = check(dir, 'Implements: nowhere\n');
    expect(said.exit).toBe(1);
    expect(said.out).toContain("that counts: vague has no acceptance criteria; nowhere is not in feature-catalog.yaml at this pull request's head.");
    expect(check(dir, 'Implements: nowhere, ready\n').exit).toBe(0);
  });

  // covers integration: requested-work-has-a-backlog-item#4
  it('reads no item from a plan already reviewed on the main branch, nor from one it leaves alone', () => {
    const reviewed = plan('ready', '\n## Review record\n\nDone.\n');
    const dir = repo({ [PLAN]: reviewed, 'docs/superpowers/plans/2026-12-22-b.md': plan('ready') });
    commit(dir, { ...FIX, [PLAN]: `${reviewed}A typo.\n` });
    expect(check(dir).exit).toBe(1);
  });

  // covers integration: requested-work-has-a-backlog-item#4
  it('passes on a one-line reason, which the summary repeats', () => {
    const dir = repo();
    commit(dir, FIX);
    expect(check(dir, 'Reverts #7.\n\nNo backlog item: undoes #7, which nobody asked for\n'))
      .toEqual(excused('undoes #7, which nobody asked for'));
  });

  // covers integration: requested-work-has-a-backlog-item#6
  it('passes when it adds its own item, so the repair of a red main branch waits for nothing', () => {
    const dir = repo();
    commit(dir, { ...FIX, 'feature-catalog.yaml': CATALOG + item('main-is-green', true) });
    expect(check(dir, 'Implements: main-is-green\n')).toEqual(passed('this pull request is for main-is-green'));
  });
});

describe('a pull request nothing is asked of', () => {
  // covers integration: requested-work-has-a-backlog-item#4
  it('is one of prose and framework files alone', () => {
    const dir = repo();
    commit(dir, { 'notes/a.md': 'x\n', 'feature-catalog.yaml': `${CATALOG}# more\n` });
    expect(check(dir)).toEqual(passed('this pull request is prose, which needs no backlog item'));
  });

  // covers integration: requested-work-has-a-backlog-item#5
  it('is one that takes a framework release, or sets the framework up', () => {
    const dir = repo({ '.tropis/installed.json': installed('v0.19.0') });
    commit(dir, { '.tropis/installed.json': installed('v0.20.0'), '.github/workflows/tropis-pipeline.yml': 'x\n' });
    expect(check(dir)).toEqual(excused("it takes the framework's release v0.20.0"));
    const fresh = repo();
    commit(fresh, { '.tropis/installed.json': installed('v0.20.0'), 'package.json': '{}\n' });
    expect(check(fresh)).toEqual(excused("it takes the framework's release v0.20.0"));
  });

  // covers integration: requested-work-has-a-backlog-item#5
  it('is one that releases the product, and no other change to its notes', () => {
    const notes = (...versions) => `# Releases\n\n## [Unreleased]\n\n${versions.map((v) => `## [${v}] — 2026-12-22\n\nText.\n`).join('\n')}`;
    const files = { '.claude/commands/release.md': 'Release.\n', 'RELEASES.md': notes('1.0.0') };
    const dir = repo(files);
    commit(dir, { 'RELEASES.md': notes('1.1.0', '1.0.0'), 'package.json': '{"version":"1.1.0"}\n' });
    expect(check(dir)).toEqual(excused('it releases version 1.1.0'));
    const reworded = repo(files);
    commit(reworded, { ...FIX, 'RELEASES.md': notes('1.0.0').replace('Text.', 'Better text.') });
    expect(check(reworded).exit).toBe(1);
    const undone = repo({ ...files, 'RELEASES.md': notes('1.1.0', '1.0.0') });
    commit(undone, { ...FIX, 'RELEASES.md': notes('1.0.0') });
    expect(check(undone).exit).toBe(1);
  });
});

describe('what a description says', () => {
  it('leaves out comments, fenced blocks and an unfilled reason', () => {
    const quiet = '<!-- Implements: ready\nNo backlog item: why -->\n```\nImplements: ready\nNo backlog item: why\n```\nNo backlog item: <why>\nNo backlog item: -\n';
    expect(implementsIds(quiet)).toEqual([]);
    expect(reasonIn(quiet)).toBeNull();
    expect(reasonIn(null)).toBeNull();
    expect(reasonIn('No backlog item: <why>.')).toBeNull();
    expect(implementsIds('Strips `<!--` markers.\n\n**Implements:** `ready`, other.\n')).toEqual(['ready', 'other']);
    expect(reasonIn('**No backlog item:** a revert')).toBe('a revert');
    expect(reasonIn(`${quiet}no backlog item: a bot's update \n`)).toBe("a bot's update");
  });
});

describe('the command line', () => {
  /** `gh` answering the way `gh api … --jq .body` does, or failing when `answer` is null. */
  const withGh = (dir, answer) => {
    const bin = scratch();
    const script = answer === null ? 'echo "gh: Not Found (HTTP 404)" >&2; exit 1' : `[ "$2" = "repos/example/thing/pulls/7" ] && printf '%s\\n' '${answer}'`;
    writeFileSync(join(bin, 'gh'), `#!/bin/sh\n${script}\n`);
    chmodSync(join(bin, 'gh'), 0o755);
    const env = { ...ENV, PATH: `${bin}${delimiter}${process.env.PATH}`, GITHUB_REPOSITORY: 'example/thing' };
    return spawnSync(process.execPath, [SCRIPT, 'check', '--base', 'main', '--pull-request', '7'], { cwd: dir, env, encoding: 'utf8', timeout: 30000 });
  };

  // covers integration: requested-work-has-a-backlog-item#4
  it('reads the description of the pull request it is given, and fails when it cannot', () => {
    const dir = repo();
    commit(dir, FIX);
    expect(withGh(dir, 'Implements: ready').stdout).toBe('backlog-item-named: this pull request is for ready\n');
    const failed = withGh(dir, null);
    expect(failed.status).toBe(2);
    expect(failed.stdout).toBe("backlog-item-named: the pull request's description could not be read: gh: Not Found (HTTP 404)\n");
  });

  it('refuses what it does not understand, and says what it could not read', () => {
    const dir = repo();
    const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, env: ENV, encoding: 'utf8', timeout: 30000 });
    for (const args of [[], ['check'], ['check', '--pull-request', 'x'], ['check', '--pull-request', '1', '--body-file', 'b']]) {
      expect([args, run(...args).status, run(...args).stderr.startsWith('usage: ')]).toEqual([args, 2, true]);
    }
    const lost = run('check', '--base', 'nowhere', '--body-file', 'b');
    expect(lost.status).toBe(2);
    expect(lost.stdout).toMatch(/^backlog-item-named: .*nowhere.* could not be read: /);
  });
});
