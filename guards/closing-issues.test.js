// Level: unit
/**
 * Shipping a backlog item closes the issues it names (FW-114): closing-issues.mjs finds
 * the items a pull request moves to shipped, prints the "Closes #<n>" lines for them, and
 * refuses a description that leaves one out.
 *
 * The pure functions are imported. The command-line cases run the script in a temporary
 * git repository holding a catalog, with origin a local bare repository; a stub gh placed
 * first on PATH records every call, so nothing here reaches GitHub.
 */
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, writeFileSync, chmodSync, existsSync, rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shippedIssues, missingClosures, closingLines } from '../scripts/closing-issues.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const script = resolve(here, '../scripts/closing-issues.mjs');
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), 'closing-issues-test-'));
  roots.push(dir);
  return dir;
};

const git = (cwd, args) => {
  const r = spawnSync('git', args, { cwd, env: ENV, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

const catalog = (status, { issues = '[12, 13]' } = {}) => [
  '- id: other',
  '  title: Other',
  '  status: idea',
  '- id: answers-two',
  '  title: Answers two issues',
  `  status: ${status}`,
  ...(issues === null ? [] : [`  issues: ${issues}`]),
  '',
].join('\n');

function commit(cwd, text, subject) {
  writeFileSync(join(cwd, 'feature-catalog.yaml'), text);
  git(cwd, ['add', '.']);
  git(cwd, ['commit', '-q', '-m', subject]);
  return git(cwd, ['rev-parse', 'HEAD']);
}

/** A clone whose origin/main holds the item in `building`, and whose HEAD moves it to shipped. */
function repo({ issues } = {}) {
  const dir = scratch();
  const bare = join(dir, 'origin.git');
  git(dir, ['init', '-q', '--bare', '-b', 'main', bare]);
  const work = join(dir, 'work');
  git(dir, ['clone', '-q', bare, work]);
  git(work, ['checkout', '-q', '-b', 'main']);
  git(work, ['config', 'user.name', 'Test']);
  git(work, ['config', 'user.email', 'test@example.com']);
  const base = commit(work, catalog('building', { issues }), 'claim');
  git(work, ['push', '-q', 'origin', 'main']);
  const head = commit(work, catalog('shipped', { issues }), 'ship');
  // A stub gh that records each call and fails, so a case can tell whether it ran.
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  const log = join(dir, 'gh.log');
  writeFileSync(join(bin, 'gh'), `#!/bin/sh\necho "$@" >> "${log}"\nexit 1\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  return { dir, work, base, head, bin, log };
}

const run = (r, args) => spawnSync(process.execPath, [script, ...args], {
  cwd: r.work, encoding: 'utf8', env: { ...ENV, PATH: `${r.bin}:${process.env.PATH}` },
});

describe('shippedIssues', () => {
  // covers unit: shipping-an-item-closes-its-issues#3
  it('returns an item moved from building to shipped with its issues', () => {
    expect(shippedIssues(catalog('building'), catalog('shipped'))).toEqual([{ id: 'answers-two', issues: [12, 13] }]);
  });

  // covers unit: shipping-an-item-closes-its-issues#3
  it('leaves out an item already shipped at the base', () => {
    expect(shippedIssues(catalog('shipped'), catalog('shipped'))).toEqual([]);
  });

  // covers unit: shipping-an-item-closes-its-issues#3
  it('returns an item absent at the base and shipped at the head, and takes a null base', () => {
    const head = catalog('shipped');
    expect(shippedIssues('- id: other\n  status: idea\n', head)).toEqual([{ id: 'answers-two', issues: [12, 13] }]);
    expect(shippedIssues(null, head)).toEqual([{ id: 'answers-two', issues: [12, 13] }]);
    expect(shippedIssues('', head)).toEqual([{ id: 'answers-two', issues: [12, 13] }]);
  });

  // covers unit: shipping-an-item-closes-its-issues#5
  it('leaves out an item moved to shipped that names no issue', () => {
    expect(shippedIssues(catalog('building', { issues: null }), catalog('shipped', { issues: null }))).toEqual([]);
  });
});

describe('closingLines', () => {
  // covers unit: shipping-an-item-closes-its-issues#3
  it('writes one closing line per issue, each once', () => {
    expect(closingLines([{ id: 'a', issues: [12, 13] }])).toBe('Closes #12\nCloses #13');
    expect(closingLines([{ id: 'a', issues: [12, 13] }, { id: 'b', issues: [13, 40] }]))
      .toBe('Closes #12\nCloses #13\nCloses #40');
    expect(closingLines([])).toBe('');
  });
});

describe('missingClosures', () => {
  // covers unit: shipping-an-item-closes-its-issues#4
  it('counts a closing keyword followed by the issue number', () => {
    expect(missingClosures('Closes #12', [12])).toEqual([]);
    expect(missingClosures('fixes: #12', [12])).toEqual([]);
    expect(missingClosures('Some text.\n\nRESOLVED #12\n', [12])).toEqual([]);
  });

  // covers unit: shipping-an-item-closes-its-issues#4
  it('does not count another number, a mention without a keyword, or a second number after one keyword', () => {
    expect(missingClosures('Closes #123', [12])).toEqual([12]);
    expect(missingClosures('See #12', [12])).toEqual([12]);
    expect(missingClosures('prefixes #12', [12])).toEqual([12]);
    expect(missingClosures('Closes #12, #13', [12, 13])).toEqual([13]);
    expect(missingClosures(null, [12, 13])).toEqual([12, 13]);
  });
});

describe('closing-issues.mjs lines', () => {
  // covers unit: shipping-an-item-closes-its-issues#3
  it('prints the closing lines of a named backlog item', () => {
    const r = repo();
    const out = run(r, ['lines', 'answers-two']);
    expect(out.stderr).toBe('');
    expect(out.status).toBe(0);
    expect(out.stdout).toBe('Closes #12\nCloses #13\n');
  });

  // covers unit: shipping-an-item-closes-its-issues#3
  it('prints the closing lines of what HEAD moves to shipped against origin/main', () => {
    const r = repo();
    const out = run(r, ['lines']);
    expect(out.status).toBe(0);
    expect(out.stdout).toBe('Closes #12\nCloses #13\n');
  });

  it('refuses a backlog item the catalog does not hold', () => {
    const r = repo();
    const out = run(r, ['lines', 'no-such-item']);
    expect(out.status).toBe(2);
    expect(out.stderr).toContain('closing-issues: no backlog item no-such-item');
  });
});

describe('closing-issues.mjs check', () => {
  // covers unit: shipping-an-item-closes-its-issues#4
  it('refuses a description that leaves out an issue, naming the item and the issue', () => {
    const r = repo();
    const body = join(r.dir, 'body.md');
    writeFileSync(body, 'What this does, after #13.\n\nCloses #12\n');
    const out = run(r, ['check', '--base', r.base, '--head', r.head, '--body-file', body]);
    expect(out.status).toBe(1);
    expect(out.stdout).toContain('answers-two');
    expect(out.stdout).toContain('#13');
    expect(out.stdout).toContain('does not close #13');
    expect(out.stdout).not.toContain('#12');
  });

  // covers unit: shipping-an-item-closes-its-issues#4
  it('passes a description that closes every issue', () => {
    const r = repo();
    const body = join(r.dir, 'body.md');
    writeFileSync(body, 'Closes #12\nCloses #13\n');
    const out = run(r, ['check', '--base', r.base, '--head', r.head, '--body-file', body]);
    expect(out.status).toBe(0);
    expect(out.stdout).toContain('closing-issues: the description closes every issue this pull request ships (#12, #13)');
  });

  // covers unit: shipping-an-item-closes-its-issues#4
  it('reads the description through gh and fails when it cannot', () => {
    const r = repo();
    const out = run(r, ['check', '--base', r.base, '--head', r.head, '--pull-request', '7']);
    expect(out.status).toBe(2);
    expect(out.stdout).toContain("closing-issues: the pull request's description could not be read");
    expect(existsSync(r.log)).toBe(true);
  });

  // covers unit: shipping-an-item-closes-its-issues#5
  it('reads no description when the item it ships names no issue', () => {
    const r = repo({ issues: null });
    const out = run(r, ['check', '--base', r.base, '--head', r.head, '--pull-request', '1']);
    expect(out.status).toBe(0);
    expect(out.stdout).toContain('closing-issues: no backlog item this pull request ships names an issue');
    expect(existsSync(r.log)).toBe(false);
  });

  it('takes a base commit without a catalog as an empty one', () => {
    const r = repo();
    const empty = git(r.work, ['commit-tree', '-m', 'empty', git(r.work, ['hash-object', '-t', 'tree', '/dev/null'])]);
    const body = join(r.dir, 'body.md');
    writeFileSync(body, 'Closes #12\nCloses #13\n');
    const out = run(r, ['check', '--base', empty, '--head', r.head, '--body-file', body]);
    expect(out.status).toBe(0);
  });

  it('refuses a command line it does not understand', () => {
    const r = repo();
    expect(run(r, ['check', '--base', r.base]).status).toBe(2);
    expect(run(r, ['nothing']).status).toBe(2);
  });
});
