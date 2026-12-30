// Level: unit
/**
 * The paperwork queue: every session's prose steps wait on one branch on origin and land
 * through one pull request merged by rebase (framework/workflow.md, *Paperwork waits in
 * one queue and lands about once a day*).
 *
 * The pure functions are imported. The command-line cases run a copy of the script, with
 * what it imports, installed at .tropis/scripts/ in a clone of a local bare repository,
 * as a session would, so the lease on a push is tested for real, two sessions at once
 * included. The cases for an origin on GitHub fake it: the clone's origin URL is a
 * github.com URL, a git shim placed first on PATH sends ls-remote, fetch and push to the
 * local bare repository, and a stub gh logs every call and answers the reads and writes
 * that land the queue. Nothing here reaches the network.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, chmodSync, rmSync, appendFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as paperwork from '../scripts/paperwork.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const shipped = resolve(here, '../scripts');
const QUEUE = 'refs/heads/tropis/paperwork';
const SCRIPTS = ['paperwork.mjs', 'auto-merge.mjs', 'main-status.mjs', 'pipeline.mjs', 'stage-secrets.mjs', 'load-yaml.mjs'];
// Limits no machine reaches: a case that ends at one is hung, not slow.
const T = 120000;

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), 'paperwork-test-'));
  roots.push(dir);
  return dir;
};

const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const git = (cwd, args, env = ENV) => {
  const r = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};
const hoursAgo = (hours) => new Date(Date.now() - hours * 3600000).toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Writes `files` and commits them as one step, with an author date when one is given. */
function commit(cwd, files, subject, date) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), text);
  }
  git(cwd, ['add', '.']);
  git(cwd, ['commit', '-q', '-m', subject], date ? { ...ENV, GIT_AUTHOR_DATE: date } : ENV);
  return git(cwd, ['rev-parse', 'HEAD']);
}

/**
 * A bare origin whose main holds a pipeline with a filled unit stage, `docs/` as prose,
 * and one document, and a seed clone that stands for whatever else lands on main.
 */
function makeOrigin() {
  const dir = scratch();
  const bare = join(dir, 'origin.git');
  git(dir, ['init', '-q', '--bare', '-b', 'main', bare]);
  const seed = join(dir, 'seed');
  git(dir, ['clone', '-q', bare, seed]);
  git(seed, ['checkout', '-q', '-b', 'main']);
  git(seed, ['config', 'user.name', 'Seed']);
  git(seed, ['config', 'user.email', 'seed@example.com']);
  commit(seed, {
    'README.md': 'seed\n',
    'pipeline/prose.txt': 'docs/\n',
    'pipeline/unit.sh': '#!/bin/sh\nexit 0\n',
    'docs/notes.md': 'first line\n',
  }, 'seed');
  git(seed, ['push', '-q', 'origin', 'main']);
  return { dir, bare, seed };
}

/** A clone on its own paperwork branch from origin/main, with the scripts installed as a project has them. */
function makeClone({ dir, bare }, name) {
  const clone = join(dir, name);
  git(dir, ['clone', '-q', bare, clone]);
  git(clone, ['config', 'user.name', `Session ${name}`]);
  git(clone, ['config', 'user.email', `${name}@example.com`]);
  git(clone, ['checkout', '-q', '-b', `paperwork/2026-12-10-${name}`, 'origin/main']);
  mkdirSync(join(clone, '.tropis/scripts'), { recursive: true });
  for (const f of SCRIPTS) copyFileSync(join(shipped, f), join(clone, '.tropis/scripts', f));
  writeFileSync(join(clone, '.tropis/package.json'), '{"type":"module"}\n');
  // A project commits .tropis/; here it is untracked, so it is kept out of the clean-tree check.
  appendFileSync(join(clone, '.git/info/exclude'), '.tropis/\n');
  return clone;
}

const run = (clone, args, { cwd = clone, env = ENV } = {}) => spawnSync(
  'node', [join(clone, '.tropis/scripts/paperwork.mjs'), ...args], { cwd, env, encoding: 'utf8' },
);
const runAsync = (clone, args) => new Promise((done) => {
  const child = spawn('node', [join(clone, '.tropis/scripts/paperwork.mjs'), ...args], { cwd: clone, env: ENV });
  let stdout = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.on('close', (status) => { done({ status, stdout }); });
});

const queueSha = (bare) => spawnSync('git', ['rev-parse', '--verify', '--quiet', QUEUE], { cwd: bare, encoding: 'utf8' })
  .stdout.trim();
/** The queue's steps on origin, oldest first, as subject and author date. */
const queued = (bare) => git(bare, ['log', '--reverse', '--format=%s|%aI', `main..${QUEUE}`])
  .split('\n').filter(Boolean).map((l) => {
    // git prints a UTC offset as +00:00 or as Z depending on its version: compare instants.
    const [subject, date] = l.split('|');
    return { subject, date: new Date(date).toISOString() };
  });
const worktrees = (clone) => git(clone, ['worktree', 'list', '--porcelain'])
  .split('\n').filter((l) => l.startsWith('worktree ')).map((l) => l.slice('worktree '.length));

describe('the pure parts', () => {
  it('parse the command line, and refuse the main branch as the queue', () => {
    expect(paperwork.parseArgs([])).toEqual({ command: 'status' });
    expect(paperwork.parseArgs(['add', '--ref', 'refs/heads/test/q'])).toEqual({ command: 'add', ref: 'refs/heads/test/q' });
    expect(paperwork.parseArgs(['land', '--ref', 'refs/heads/main'])).toBeNull();
    expect(paperwork.parseArgs(['push'])).toBeNull();
    expect(paperwork.parseArgs(['add', '--ref'])).toBeNull();
  });

  it('give a step the identity a cherry-pick keeps', () => {
    const a = { email: 'a@example.com', date: '2026-12-10T09:00:00+00:00', subject: 'docs: a' };
    expect(paperwork.stepIdentity(a)).toBe(paperwork.stepIdentity({ ...a, sha: 'other' }));
    expect(paperwork.stepIdentity(a)).not.toBe(paperwork.stepIdentity({ ...a, subject: 'docs: b' }));
  });

  it('judge a step due from DUE_HOURS, and write the line', () => {
    const now = Date.parse('2026-12-10T12:00:00Z');
    expect(paperwork.DUE_HOURS).toBe(24);
    expect(paperwork.isDue('2026-12-09T12:00:00Z', now)).toBe(true);
    expect(paperwork.isDue('2026-12-09T12:01:00Z', now)).toBe(false);
    expect(paperwork.statusLine([], now)).toBe('Paperwork: nothing queued.');
    expect(paperwork.statusLine([{ date: '2026-12-10T11:15:00Z' }], now))
      .toBe('Paperwork: 1 step queued, the oldest written 45 min ago.');
    expect(paperwork.statusLine([{ date: '2026-12-09T09:00:00Z' }, { date: '2026-12-10T11:00:00Z' }], now, 12))
      .toBe('Paperwork: 2 steps queued, the oldest written 27 h ago. Due: land it (paperwork.mjs land). Pull request #12 is open.');
  });
});

describe('against a local origin', () => {
  it('1. status with no queue says nothing is queued', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const r = run(a, []);
    expect(r.stdout).toBe('Paperwork: nothing queued.\n');
    expect(r.status).toBe(0);
  }, T);

  it('2. add from a worktree creates the queue with both steps, in order, keeping their author dates', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const wt = join(origin.dir, 'a-paperwork-two');
    git(a, ['worktree', 'add', '-q', '-b', 'paperwork/2026-12-10-two', wt, 'origin/main']);
    const first = hoursAgo(3);
    const second = hoursAgo(2);
    commit(wt, { 'docs/one.md': 'one\n' }, 'docs: one', first);
    commit(wt, { 'docs/two.md': 'two\n' }, 'docs: two', second);

    const r = run(a, ['add'], { cwd: wt });
    expect(r.stdout).toBe('Paperwork: added 2 steps.\nPaperwork: 2 steps queued, the oldest written 3 h ago.\n');
    expect(r.status).toBe(0);
    expect(queued(origin.bare)).toEqual([
      { subject: 'docs: one', date: new Date(first).toISOString() },
      { subject: 'docs: two', date: new Date(second).toISOString() },
    ]);
    expect(run(a, ['status'], { cwd: wt }).stdout).toBe('Paperwork: 2 steps queued, the oldest written 3 h ago.\n');
  }, T);

  it('3. add with nothing new pushes nothing', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    commit(a, { 'docs/one.md': 'one\n' }, 'docs: one');
    expect(run(a, ['add']).status).toBe(0);
    const before = queueSha(origin.bare);
    const r = run(a, ['add']);
    expect(r.status).toBe(0);
    expect(r.stdout.split('\n')[0]).toBe('Paperwork: nothing to add.');
    expect(r.stdout).toContain('Paperwork: 1 step queued');
    expect(queueSha(origin.bare)).toBe(before);
  }, T);

  it('4. a third step after the first two were queued adds only the third', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    commit(a, { 'docs/one.md': 'one\n' }, 'docs: one', hoursAgo(3));
    commit(a, { 'docs/two.md': 'two\n' }, 'docs: two', hoursAgo(2));
    expect(run(a, ['add']).status).toBe(0);
    commit(a, { 'docs/three.md': 'three\n' }, 'docs: three', hoursAgo(1));
    const r = run(a, ['add']);
    expect(r.stdout.split('\n')[0]).toBe('Paperwork: added 1 step.');
    expect(queued(origin.bare).map((s) => s.subject)).toEqual(['docs: one', 'docs: two', 'docs: three']);
  }, T);

  // covers unit: paperwork-lands-once-a-day-unless-work-waits#1
  it('5. two sessions adding at the same time both end on the queue, each once', async () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    commit(a, { 'docs/a.md': 'a\n' }, 'docs: from a');
    commit(b, { 'docs/b.md': 'b\n' }, 'docs: from b');
    // Holding every push for half a second lets both read "no queue" and both push, so
    // the lease refusing the second, and its retry, is what is tested.
    const hook = join(origin.bare, 'hooks/pre-receive');
    writeFileSync(hook, '#!/bin/sh\nsleep 0.5\n');
    chmodSync(hook, 0o755);
    const [ra, rb] = await Promise.all([runAsync(a, ['add']), runAsync(b, ['add'])]);
    expect([ra.status, rb.status]).toEqual([0, 0]);
    const subjects = queued(origin.bare).map((s) => s.subject).sort();
    expect(subjects).toEqual(['docs: from a', 'docs: from b']);
  }, T);

  // covers unit: paperwork-lands-once-a-day-unless-work-waits#1
  it('6. a step that is not prose is refused by name and the queue is unchanged', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    commit(a, { 'docs/one.md': 'one\n' }, 'docs: one');
    expect(run(a, ['add']).status).toBe(0);
    const before = queueSha(origin.bare);
    const code = commit(a, { 'src/app.js': 'export {};\n' }, 'feat: some code');
    const r = run(a, ['add']);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(new RegExp(`^Paperwork: ${code.slice(0, 7)} "feat: some code" is not prose: `
      + "the pipeline's plan runs [a-z, -]*unit[a-z, -]* on it. Nothing was added.\\n$"));
    expect(queueSha(origin.bare)).toBe(before);
    expect(worktrees(a)).toEqual([a]);
  }, T);

  it('7. a step that conflicts with a queued step exits 3 naming the file, and the queue is unchanged', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    commit(a, { 'docs/notes.md': 'first line, as a wrote it\n' }, 'docs: a edits the notes');
    commit(b, { 'docs/notes.md': 'first line, as b wrote it\n' }, 'docs: b edits the notes');
    expect(run(a, ['add']).status).toBe(0);
    const before = queueSha(origin.bare);
    const r = run(b, ['add']);
    expect(r.status).toBe(3);
    expect(r.stdout).toContain('"docs: b edits the notes" conflicts with the queue in docs/notes.md. Nothing was added;');
    expect(r.stdout).toContain('origin/tropis/paperwork');
    expect(queueSha(origin.bare)).toBe(before);
    expect(worktrees(b)).toEqual([b]);
  }, T);

  it('8. steps already on origin/main under new hashes are not added again', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const step = commit(a, { 'docs/notes.md': 'first line, edited\n' }, 'docs: edit the notes', hoursAgo(1));
    // On main: another commit first, so the copy gets a new hash, then the copy, as a
    // rebase merge writes it (same author, date and subject), then a later edit of the
    // same line, so a fresh cherry-pick of the step would conflict.
    commit(origin.seed, { 'docs/other.md': 'other\n' }, 'docs: other');
    git(origin.seed, ['fetch', '-q', a, 'paperwork/2026-12-10-a']);
    git(origin.seed, ['cherry-pick', step], ENV);
    expect(git(origin.seed, ['rev-parse', 'HEAD'])).not.toBe(step);
    commit(origin.seed, { 'docs/notes.md': 'first line, edited again\n' }, 'docs: edit the notes again');
    git(origin.seed, ['push', '-q', 'origin', 'main']);

    const r = run(a, ['add']);
    expect(r.stdout).toBe('Paperwork: nothing to add.\nPaperwork: nothing queued.\n');
    expect(r.status).toBe(0);
    expect(queueSha(origin.bare)).toBe('');
  }, T);

  // covers unit: paperwork-lands-once-a-day-unless-work-waits#3
  it('9. status says Due once the oldest step is 25 hours old, and not at 23', () => {
    const young = makeOrigin();
    const a = makeClone(young, 'a');
    commit(a, { 'docs/one.md': 'one\n' }, 'docs: one', hoursAgo(23));
    expect(run(a, ['add']).status).toBe(0);
    const notDue = run(a, ['status']).stdout;
    expect(notDue).toBe('Paperwork: 1 step queued, the oldest written 23 h ago.\n');

    const old = makeOrigin();
    const b = makeClone(old, 'b');
    commit(b, { 'docs/one.md': 'one\n' }, 'docs: one', hoursAgo(25));
    const added = run(b, ['add']);
    expect(added.stdout).toContain('Due: land it (paperwork.mjs land).');
    expect(run(b, ['status']).stdout)
      .toBe('Paperwork: 1 step queued, the oldest written 25 h ago. Due: land it (paperwork.mjs land).\n');
  }, T);

  it('says it cannot land where origin is not on GitHub', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    commit(a, { 'docs/one.md': 'one\n' }, 'docs: one');
    expect(run(a, ['add']).status).toBe(0);
    const r = run(a, ['land']);
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('open a pull request from tropis/paperwork to main by hand');
  }, T);

  it('exits 2 with one line where there is no origin', () => {
    const dir = scratch();
    const lone = join(dir, 'lone');
    git(dir, ['init', '-q', '-b', 'main', lone]);
    mkdirSync(join(lone, '.tropis/scripts'), { recursive: true });
    for (const f of SCRIPTS) copyFileSync(join(shipped, f), join(lone, '.tropis/scripts', f));
    writeFileSync(join(lone, '.tropis/package.json'), '{"type":"module"}\n');
    const r = run(lone, ['status']);
    expect(r.status).toBe(2);
    expect(r.stdout).toBe('Paperwork: could not read the queue — no remote named origin.\n');
  }, T);
});

describe('against an origin on GitHub, faked', () => {
  // The stub gh keeps its state in $STUB_DIR/state.json: `open`, the open pull requests
  // from the queue. It answers the owner read, the open pull request list, the opening of
  // one (number 41, which it then lists as open), the pull request read auto-merge.mjs
  // makes (its base and head read from the bare repository) and `pr merge`.
  const STUB_GH = `#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const dir = process.env.STUB_DIR;
const statePath = path.join(dir, 'state.json');
const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
const args = process.argv.slice(2);
fs.appendFileSync(path.join(dir, 'gh.log'), JSON.stringify(args) + '\\n');
const out = (v) => { process.stdout.write(typeof v === 'string' ? v : JSON.stringify(v)); process.exit(0); };
const at = (ref) => execFileSync(process.env.REAL_GIT, ['rev-parse', ref], { cwd: process.env.BARE, encoding: 'utf8' }).trim();
if (args[0] === 'pr' && args[1] === 'merge') process.exit(0);
const url = args.find((a) => a.startsWith('repos/'));
const method = args.includes('-X') ? args[args.indexOf('-X') + 1] : 'GET';
if (args[0] === 'api' && url === 'repos/{owner}/{repo}') out('acme\\n');
if (args[0] === 'api' && method === 'POST' && url === 'repos/{owner}/{repo}/pulls') {
  state.open = [{ number: 41 }];
  fs.writeFileSync(statePath, JSON.stringify(state));
  out({ number: 41 });
}
if (args[0] === 'api' && url.startsWith('repos/{owner}/{repo}/pulls?')) out(state.open || []);
const one = /^repos\\/\\{owner\\}\\/\\{repo\\}\\/pulls\\/(\\d+)$/.exec(url || '');
if (args[0] === 'api' && one) {
  out({ number: Number(one[1]), base: { ref: 'main', sha: at('refs/heads/main') }, head: { sha: at('${QUEUE}') } });
}
process.stderr.write('stub gh: unexpected call: ' + args.join(' ') + '\\n');
process.exit(99);
`;
  const SHIM_GIT = `#!/bin/sh
case "$1" in
  ls-remote|fetch|push)
    for a in "$@"; do
      shift
      if [ "$a" = origin ]; then set -- "$@" "$BARE"; else set -- "$@" "$a"; fi
    done;;
esac
exec "$REAL_GIT" "$@"
`;

  function stage(state = {}) {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    git(a, ['remote', 'set-url', 'origin', 'https://github.com/acme/kiln.git']);
    const stub = join(origin.dir, 'stub');
    mkdirSync(join(stub, 'bin'), { recursive: true });
    writeFileSync(join(stub, 'bin/gh'), STUB_GH);
    writeFileSync(join(stub, 'bin/git'), SHIM_GIT);
    chmodSync(join(stub, 'bin/gh'), 0o755);
    chmodSync(join(stub, 'bin/git'), 0o755);
    writeFileSync(join(stub, 'gh.log'), '');
    writeFileSync(join(stub, 'state.json'), JSON.stringify(state));
    const realGit = spawnSync('which', ['git'], { encoding: 'utf8' }).stdout.trim();
    const env = {
      ...ENV, STUB_DIR: stub, BARE: origin.bare, REAL_GIT: realGit, PATH: `${join(stub, 'bin')}:${process.env.PATH}`,
    };
    const calls = () => readFileSync(join(stub, 'gh.log'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const writes = () => calls().filter((c) => c[0] === 'pr' || c.includes('POST'));
    return { origin, a, env, calls, writes };
  }

  // covers unit: paperwork-lands-once-a-day-unless-work-waits#2
  it('10. land rebases a queue behind main, pushes it, opens its pull request and sets a rebase merge', () => {
    const { origin, a, env, calls } = stage();
    commit(a, { 'docs/one.md': 'one\n' }, 'docs: one');
    expect(run(a, ['add'], { env }).status).toBe(0);
    commit(origin.seed, { 'docs/other.md': 'other\n' }, 'docs: main moves on');
    git(origin.seed, ['push', '-q', 'origin', 'main']);
    const main = git(origin.bare, ['rev-parse', 'main']);

    const r = run(a, ['land'], { env });
    expect(r.stdout).toBe('Paperwork: Pull request #41: set to merge itself by rebase.\n'
      + 'Paperwork: wait with main-status.mjs --pull-request 41; when it stops because the branch is behind, '
      + 'run paperwork.mjs land again.\n');
    expect(r.status).toBe(0);
    expect(git(origin.bare, ['rev-parse', `${QUEUE}^`])).toBe(main);
    expect(queued(origin.bare).map((s) => s.subject)).toEqual(['docs: one']);
    const opened = calls().filter((c) => c.includes('POST'));
    expect(opened).toEqual([['api', '-X', 'POST', 'repos/{owner}/{repo}/pulls', '-f', 'head=tropis/paperwork',
      '-f', 'base=main', '-f', 'title=paperwork: 1 step', '-f', 'body=- docs: one']]);
    expect(calls().filter((c) => c[0] === 'pr')).toEqual([['pr', 'merge', '41', '--auto', '--rebase']]);
    expect(calls().some((c) => c[0] === 'pr' && c[1] !== 'merge')).toBe(false);
    expect(worktrees(a)).toEqual([a]);
  }, T);

  it('11. land with a pull request already open opens no second one', () => {
    const { a, env, calls } = stage({ open: [{ number: 7 }] });
    commit(a, { 'docs/one.md': 'one\n' }, 'docs: one');
    expect(run(a, ['add'], { env }).status).toBe(0);
    const r = run(a, ['land'], { env });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Pull request #7: set to merge itself by rebase.');
    expect(calls().filter((c) => c.includes('POST'))).toEqual([]);
    expect(calls().filter((c) => c[0] === 'pr')).toEqual([['pr', 'merge', '7', '--auto', '--rebase']]);
    expect(run(a, ['status'], { env }).stdout).toMatch(/^Paperwork: 1 step queued, .* Pull request #7 is open\.\n$/);
  }, T);

  it('12. land with nothing queued says so and writes nothing to GitHub', () => {
    const { a, env, writes } = stage();
    const r = run(a, ['land'], { env });
    expect(r.stdout).toBe('Paperwork: nothing to land.\n');
    expect(r.status).toBe(0);
    expect(writes()).toEqual([]);
  }, T);

  // covers unit: paperwork-lands-once-a-day-unless-work-waits#2
  it('13. land where the queue conflicts with main exits 3 naming the file, and the queue is unchanged', () => {
    const { origin, a, env, writes } = stage();
    commit(a, { 'docs/notes.md': 'first line, from the queue\n' }, 'docs: queue edits the notes');
    expect(run(a, ['add'], { env }).status).toBe(0);
    commit(origin.seed, { 'docs/notes.md': 'first line, from main\n' }, 'docs: main edits the notes');
    git(origin.seed, ['push', '-q', 'origin', 'main']);
    const before = queueSha(origin.bare);

    const r = run(a, ['land'], { env });
    expect(r.status).toBe(3);
    const lines = r.stdout.split('\n');
    expect(lines[0]).toBe('Paperwork: the queue conflicts with the main branch in docs/notes.md. Nothing was pushed.');
    expect(lines[1]).toContain(`git push --force-with-lease=tropis/paperwork:${before} origin HEAD:tropis/paperwork`);
    expect(queueSha(origin.bare)).toBe(before);
    expect(writes()).toEqual([]);
  }, T);

  it('14. leaves no temporary worktree behind, after success and failure alike', () => {
    const { origin, a, env } = stage();
    const b = makeClone(origin, 'b');
    const check = () => {
      expect(worktrees(a)).toEqual([a]);
      expect(worktrees(b)).toEqual([b]);
    };
    commit(a, { 'docs/notes.md': 'first line, from a\n' }, 'docs: a edits the notes');
    commit(b, { 'docs/notes.md': 'first line, from b\n' }, 'docs: b edits the notes');
    expect(run(a, ['add'], { env }).status).toBe(0);
    check();
    expect(run(b, ['add']).status).toBe(3);
    check();
    commit(b, { 'src/app.js': 'export {};\n' }, 'feat: code');
    expect(run(b, ['add']).status).toBe(1);
    check();
    commit(origin.seed, { 'docs/notes.md': 'first line, from main\n' }, 'docs: main edits the notes');
    git(origin.seed, ['push', '-q', 'origin', 'main']);
    expect(run(a, ['land'], { env }).status).toBe(3);
    check();
  }, T);
});
