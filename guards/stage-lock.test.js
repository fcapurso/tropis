// Level: unit
/**
 * The stage lock: a stage runs the commands that use a shared resource under a branch on
 * origin, so two pipeline runs take turns (decision FW-098).
 *
 * The pure functions are imported. The command-line cases run the shipped script in a
 * clone of a local bare repository, as a stage would, so every lease push is real,
 * including two runs at once. A stub gh first on PATH logs every call and answers the
 * re-runs from a per-case file. The environment is built explicitly: the self-check may
 * itself run in GitHub Actions, whose variables would otherwise name the holder and the
 * repository. Nothing here reaches the network.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  readFileSync, mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync, existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as lock from '../scripts/stage-lock.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(here, '../scripts/stage-lock.mjs');
const NAME = 'test-account';
const REF = `refs/heads/tropis/stage-lock/${NAME}`;
const FAST = ['--interval', '0.2', '--heartbeat', '1'];

// A case waits on real child processes and pushes; its timeout stops a hang only.
const TIMEOUT = 30000;

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = (prefix) => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  roots.push(dir);
  return dir;
};

const BASE_ENV = (() => {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  for (const k of [
    'GITHUB_RUN_ID', 'GITHUB_RUN_ATTEMPT', 'GITHUB_JOB', 'GITHUB_REPOSITORY', 'GITHUB_TOKEN', 'GH_TOKEN',
    'GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL',
  ]) delete env[k];
  return env;
})();
const IDENTITY = {
  ...BASE_ENV,
  GIT_AUTHOR_NAME: 'Seed', GIT_AUTHOR_EMAIL: 'seed@example.com',
  GIT_COMMITTER_NAME: 'Seed', GIT_COMMITTER_EMAIL: 'seed@example.com',
};
const git = (cwd, args, env = IDENTITY) => {
  const r = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

// The stub gh: logs each call as a JSON line, and answers a re-run from answers.json,
// which maps a run id to "ok" or an HTTP status.
const STUB_GH = `#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const dir = process.env.STUB_DIR;
const args = process.argv.slice(2);
fs.appendFileSync(path.join(dir, 'gh.log'), JSON.stringify(args) + '\\n');
const answers = JSON.parse(fs.readFileSync(path.join(dir, 'answers.json'), 'utf8'));
const url = args.find((a) => a.startsWith('repos/')) || '';
const id = (url.match(/actions\\/runs\\/(\\d+)\\/rerun-failed-jobs$/) || [])[1];
const answer = id ? answers[id] : undefined;
if (answer === 'ok') { process.stdout.write('{}'); process.exit(0); }
const text = { 404: 'Not Found', 403: 'Resource not accessible by integration' }[answer] || 'Unexpected call';
process.stderr.write('gh: ' + text + ' (HTTP ' + (answer || 400) + ')\\n');
process.exit(1);
`;

/** A bare origin with main pushed, a clone of it, and the stub gh. */
function makeOrigin() {
  const dir = scratch('stage-lock-');
  const bare = join(dir, 'origin.git');
  git(dir, ['init', '-q', '--bare', '-b', 'main', bare]);
  const seed = join(dir, 'seed');
  git(dir, ['init', '-q', '-b', 'main', seed]);
  writeFileSync(join(seed, 'README.md'), 'seed\n');
  git(seed, ['add', '.']);
  git(seed, ['commit', '-q', '-m', 'seed']);
  git(seed, ['push', '-q', bare, 'main']);
  const stub = join(dir, 'stub');
  mkdirSync(join(stub, 'bin'), { recursive: true });
  writeFileSync(join(stub, 'bin/gh'), STUB_GH);
  chmodSync(join(stub, 'bin/gh'), 0o755);
  writeFileSync(join(stub, 'gh.log'), '');
  writeFileSync(join(stub, 'answers.json'), '{}');
  return { dir, bare, stub };
}

/** A clone with no git identity, as a runner has. */
function makeClone(origin, name) {
  const clone = join(origin.dir, name);
  git(origin.dir, ['clone', '-q', origin.bare, clone]);
  return clone;
}

const envFor = (origin, extra = {}) => ({
  ...BASE_ENV, STUB_DIR: origin.stub, PATH: `${join(origin.stub, 'bin')}:${process.env.PATH}`, ...extra,
});
const ghCalls = (origin) => readFileSync(join(origin.stub, 'gh.log'), 'utf8')
  .split('\n').filter(Boolean).map((l) => JSON.parse(l));

const run = (clone, args, env) => spawnSync('node', [SCRIPT, ...args], { cwd: clone, env, encoding: 'utf8' });
const runAsync = (clone, args, env) => new Promise((done) => {
  const child = spawn('node', [SCRIPT, ...args], { cwd: clone, env });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  child.on('close', (status) => { done({ status, stdout, stderr }); });
});
const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });

const exists = (bare) => spawnSync('git', ['rev-parse', '--verify', '--quiet', REF], { cwd: bare }).status === 0;
const message = (bare) => git(bare, ['log', '-1', '--format=%B', REF]);
const current = (bare) => lock.parseLock(message(bare));
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const ago = (minutes) => iso(Date.now() - minutes * 60000);

/** Writes a marker straight into the bare origin, as another run would have. */
function plant(bare, fields) {
  const empty = git(bare, ['hash-object', '-t', 'tree', '-w', '--stdin']);
  const sha = git(bare, ['commit-tree', empty, '-m', lock.lockMessage({ name: NAME, ...fields })]);
  git(bare, ['update-ref', REF, sha]);
  return sha;
}

/** A command that writes `start <tag>`, sleeps `ms`, then writes `end <tag>` to `file`. */
const timed = (file, tag, ms) => [
  'node', '-e',
  `const fs=require('fs');fs.appendFileSync(${JSON.stringify(file)},'start ${tag}\\n');`
  + `setTimeout(()=>fs.appendFileSync(${JSON.stringify(file)},'end ${tag}\\n'),${ms});`,
];

describe('lockMessage and parseLock', () => {
  it('round-trip a held lock and its list', () => {
    const fields = {
      holder: 'run 1 attempt 1 job e2e', taken: '2026-12-10T10:00:00Z', heartbeat: '2026-12-10T10:01:00Z', gaveUp: ['7', '8'],
    };
    const text = lock.lockMessage({ name: NAME, ...fields });
    expect(text).toBe(`stage lock ${NAME}\n\nholder: run 1 attempt 1 job e2e\ntaken: 2026-12-10T10:00:00Z\n`
      + 'heartbeat: 2026-12-10T10:01:00Z\ngave-up: 7\ngave-up: 8\n');
    expect(lock.parseLock(text)).toMatchObject(fields);
  });

  it('write a free lock with only its list', () => {
    const text = lock.lockMessage({ name: NAME, holder: 'none', gaveUp: ['9'] });
    expect(text).toBe(`stage lock ${NAME}\n\nholder: none\ngave-up: 9\n`);
    expect(lock.parseLock(text)).toMatchObject({ holder: 'none', gaveUp: ['9'] });
  });

  it('read a message with no holder as held by (unknown) with no heartbeat', () => {
    expect(lock.parseLock('something else\n')).toMatchObject({ holder: '(unknown)', heartbeat: null, gaveUp: [] });
  });

  it('name the branch and the fixed times', () => {
    expect(lock.lockRef(NAME)).toBe(REF);
    expect(lock.STALE_MINUTES).toBe(5);
    expect(lock.HEARTBEAT_SECONDS).toBe(60);
  });
});

describe('stage-lock.mjs run', () => {
  it('1. runs the command on a free lock, exits with its status, and leaves the lock free', () => {
    const origin = makeOrigin();
    const clone = makeClone(origin, 'a');
    const env = envFor(origin);
    const file = join(origin.dir, 'ran');
    const ok = run(clone, ['run', NAME, ...FAST, '--', 'node', '-e', `require('fs').writeFileSync(${JSON.stringify(file)},'yes')`], env);
    expect(ok.stderr).toBe('');
    expect(ok.status).toBe(0);
    expect(readFileSync(file, 'utf8')).toBe('yes');
    expect(current(origin.bare)).toMatchObject({ holder: 'none', gaveUp: [] });

    const failed = run(clone, ['run', NAME, ...FAST, '--', 'node', '-e', 'process.exit(7)'], env);
    expect(failed.status).toBe(7);
    expect(current(origin.bare).holder).toBe('none');
  }, TIMEOUT);

  // covers unit: stage-lock-for-shared-resources#1
  it('2. two runs started together never overlap their commands, and both succeed', async () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    const env = envFor(origin);
    for (let round = 0; round < 3; round += 1) {
      const file = join(origin.dir, `log-${round}`);
      const results = await Promise.all([
        runAsync(a, ['run', NAME, ...FAST, '--wait', '1', '--', ...timed(file, `a${round}`, 600)], env),
        runAsync(b, ['run', NAME, ...FAST, '--wait', '1', '--', ...timed(file, `b${round}`, 600)], env),
      ]);
      expect(results.map((r) => ({ status: r.status, stderr: r.stderr }))).toEqual([
        { status: 0, stderr: '' }, { status: 0, stderr: '' },
      ]);
      const lines = readFileSync(file, 'utf8').trim().split('\n');
      expect(lines).toHaveLength(4);
      let open = 0;
      for (const line of lines) {
        open += line.startsWith('start') ? 1 : -1;
        expect(open).toBeGreaterThanOrEqual(0);
        expect(open).toBeLessThanOrEqual(1);
      }
      expect(current(origin.bare).holder).toBe('none');
    }
  }, TIMEOUT);

  // covers unit: stage-lock-for-shared-resources#1
  it('3. moves the heartbeat while the command runs, in this run\'s name', async () => {
    const origin = makeOrigin();
    const clone = makeClone(origin, 'a');
    const env = envFor(origin);
    const pending = runAsync(clone, ['run', NAME, ...FAST, '--holder', 'holder-a', '--', 'node', '-e', 'setTimeout(()=>{},4500)'], env);
    await sleep(800);
    const first = current(origin.bare);
    expect(first.holder).toBe('holder-a');
    await sleep(2500);
    const later = current(origin.bare);
    expect(later.holder).toBe('holder-a');
    expect(later.taken).toBe(first.taken);
    expect(Date.parse(later.heartbeat)).toBeGreaterThan(Date.parse(first.heartbeat));
    expect((await pending).status).toBe(0);
    expect(current(origin.bare).holder).toBe('none');
  }, TIMEOUT);

  // covers unit: stage-lock-for-shared-resources#1
  it('4. breaks a lock whose heartbeat is stale, and never a fresh one', () => {
    const origin = makeOrigin();
    const clone = makeClone(origin, 'a');
    const env = envFor(origin);
    const file = join(origin.dir, 'ran');
    const command = ['node', '-e', `require('fs').appendFileSync(${JSON.stringify(file)},'ran\\n')`];

    plant(origin.bare, { holder: 'gone', taken: ago(20), heartbeat: ago(10), gaveUp: [] });
    const broke = run(clone, ['run', NAME, ...FAST, '--', ...command], env);
    expect(broke.status).toBe(0);
    expect(broke.stderr).toContain(`Stage lock ${NAME}: broke the lock held by gone, whose heartbeat is 10 minutes old.`);
    expect(readFileSync(file, 'utf8')).toBe('ran\n');

    rmSync(file);
    plant(origin.bare, { holder: 'busy', taken: ago(20), heartbeat: ago(1), gaveUp: [] });
    const waited = run(clone, ['run', NAME, ...FAST, '--wait', '0', '--', ...command], env);
    expect(waited.status).toBe(3);
    expect(waited.stderr).not.toContain('broke');
    expect(existsSync(file)).toBe(false);
    expect(current(origin.bare).holder).toBe('busy');
  }, TIMEOUT);

  it('4b. breaks a lock whose marker names no holder', () => {
    const origin = makeOrigin();
    const clone = makeClone(origin, 'a');
    const empty = git(origin.bare, ['hash-object', '-t', 'tree', '-w', '--stdin']);
    git(origin.bare, ['update-ref', REF, git(origin.bare, ['commit-tree', empty, '-m', 'garbage'])]);
    const r = run(clone, ['run', NAME, ...FAST, '--', 'true'], envFor(origin));
    expect(r.status).toBe(0);
    expect(r.stderr).toContain('broke the lock held by (unknown)');
  }, TIMEOUT);

  // covers unit: stage-lock-for-shared-resources#2
  it('5. gives up after --wait, lists its run once, and leaves the holder\'s fields alone', () => {
    const origin = makeOrigin();
    const clone = makeClone(origin, 'a');
    const env = envFor(origin, { GITHUB_RUN_ID: '111', GITHUB_RUN_ATTEMPT: '1', GITHUB_JOB: 'e2e' });
    const held = { holder: 'busy', taken: ago(20), heartbeat: ago(1), gaveUp: [] };
    plant(origin.bare, held);
    const r = run(clone, ['run', NAME, ...FAST, '--wait', '0', '--', 'true'], env);
    expect(r.status).toBe(3);
    expect(r.stderr).toContain(`Stage lock ${NAME}: gave up after 0 minutes; held by busy. Run 111 is listed on the lock, `
      + 'and whoever releases it re-runs this run\'s failed jobs.');
    expect(current(origin.bare)).toMatchObject({ ...held, gaveUp: ['111'] });

    const again = run(clone, ['run', NAME, ...FAST, '--wait', '0', '--', 'true'], env);
    expect(again.status).toBe(3);
    expect(current(origin.bare)).toMatchObject({ ...held, gaveUp: ['111'] });

    const unlisted = run(clone, ['run', NAME, ...FAST, '--wait', '0', '--', 'true'], envFor(origin));
    expect(unlisted.status).toBe(3);
    expect(unlisted.stderr).toContain('held by busy. Nothing is listed: no GITHUB_RUN_ID.');
  }, TIMEOUT);

  // covers unit: stage-lock-for-shared-resources#2
  it('6. re-runs the listed runs on release, dropping the re-run and the missing, keeping the refused', () => {
    const origin = makeOrigin();
    const clone = makeClone(origin, 'a');
    writeFileSync(join(origin.stub, 'answers.json'), JSON.stringify({ 111: 'ok', 112: 404, 113: 403 }));
    plant(origin.bare, { holder: 'none', gaveUp: ['111', '112', '113'] });
    const r = run(clone, ['run', NAME, ...FAST, '--', 'true'], envFor(origin, { GITHUB_REPOSITORY: 'owner/repo' }));
    expect(r.status).toBe(0);
    expect(ghCalls(origin)).toEqual(['111', '112', '113'].map((id) => [
      'api', '-X', 'POST', `repos/owner/repo/actions/runs/${id}/rerun-failed-jobs`,
    ]));
    expect(current(origin.bare)).toMatchObject({ holder: 'none', gaveUp: ['113'] });
    expect(r.stderr).toContain(`Stage lock ${NAME}: could not re-run run 113: gh: Resource not accessible by integration (HTTP 403). `
      + 'It stays listed; re-running it needs actions: write.');
    expect(r.stderr).not.toContain('run 112');

    writeFileSync(join(origin.stub, 'gh.log'), '');
    plant(origin.bare, { holder: 'none', gaveUp: ['111', '112', '113'] });
    const without = run(clone, ['run', NAME, ...FAST, '--', 'true'], envFor(origin));
    expect(without.status).toBe(0);
    expect(ghCalls(origin)).toEqual([]);
    expect(current(origin.bare)).toMatchObject({ holder: 'none', gaveUp: ['111', '112', '113'] });
    expect(without.stderr).toContain('GITHUB_REPOSITORY');
  }, TIMEOUT);

  // covers unit: stage-lock-for-shared-resources#2
  it('7. a waiter that lists itself does not stop the holder, whose release re-runs it', async () => {
    const origin = makeOrigin();
    const holder = makeClone(origin, 'h');
    const waiter = makeClone(origin, 'w');
    writeFileSync(join(origin.stub, 'answers.json'), JSON.stringify({ 222: 'ok' }));
    const pending = runAsync(holder, ['run', NAME, ...FAST, '--holder', 'holder-h', '--', 'node', '-e', 'setTimeout(()=>{},4500)'],
      envFor(origin, { GITHUB_REPOSITORY: 'owner/repo' }));
    await sleep(800);
    const gaveUp = run(waiter, ['run', NAME, ...FAST, '--wait', '0', '--', 'true'], envFor(origin, { GITHUB_RUN_ID: '222' }));
    expect(gaveUp.status).toBe(3);
    const listed = current(origin.bare);
    expect(listed).toMatchObject({ holder: 'holder-h', gaveUp: ['222'] });
    await sleep(1800);
    const beat = current(origin.bare);
    expect(beat).toMatchObject({ holder: 'holder-h', gaveUp: ['222'] });
    expect(Date.parse(beat.heartbeat)).toBeGreaterThan(Date.parse(listed.heartbeat));
    const done = await pending;
    expect(done.status).toBe(0);
    expect(ghCalls(origin)).toEqual([['api', '-X', 'POST', 'repos/owner/repo/actions/runs/222/rerun-failed-jobs']]);
    expect(current(origin.bare)).toMatchObject({ holder: 'none', gaveUp: [] });
  }, TIMEOUT);

  // covers unit: stage-lock-for-shared-resources#1
  it('8. stops its command and exits 4 when the lock is broken under it', async () => {
    const origin = makeOrigin();
    const clone = makeClone(origin, 'a');
    const file = join(origin.dir, 'log');
    const pending = runAsync(clone, ['run', NAME, ...FAST, '--holder', 'holder-a', '--', ...timed(file, 'a', 8000)], envFor(origin));
    await sleep(800);
    const seen = git(origin.bare, ['rev-parse', REF]);
    expect(current(origin.bare).holder).toBe('holder-a');
    // Another run breaks it, with a lease on what it read, as a waiter would.
    const other = makeClone(origin, 'o');
    const empty = git(other, ['hash-object', '-t', 'tree', '-w', '--stdin']);
    const sha = git(other, ['commit-tree', empty, '-m', lock.lockMessage({
      name: NAME, holder: 'breaker', taken: iso(Date.now()), heartbeat: iso(Date.now()), gaveUp: [],
    })]);
    let pushed = false;
    for (let i = 0; i < 20 && !pushed; i += 1) {
      const at = git(origin.bare, ['rev-parse', REF]);
      pushed = spawnSync('git', ['push', '-q', `--force-with-lease=${REF}:${at}`, 'origin', `${sha}:${REF}`],
        { cwd: other, env: IDENTITY }).status === 0;
    }
    expect(pushed).toBe(true);
    expect(seen).toBeTruthy();
    const r = await pending;
    expect(r.status).toBe(4);
    expect(r.stderr).toContain(`Stage lock ${NAME}: the lock was broken by breaker while the command ran; stopped it.`);
    expect(readFileSync(file, 'utf8')).toBe('start a\n');
    expect(current(origin.bare).holder).toBe('breaker');
  }, TIMEOUT);

  it('9. refuses a bad name, holder or command line with exit 2 and no write', () => {
    const origin = makeOrigin();
    const clone = makeClone(origin, 'a');
    const env = envFor(origin);
    const file = join(origin.dir, 'ran');
    const command = ['node', '-e', `require('fs').writeFileSync(${JSON.stringify(file)},'yes')`];
    const refused = [
      ['run', 'Bad_Name', '--', ...command],
      ['run', `a${'b'.repeat(40)}`, '--', ...command],
      ['run', NAME, '--holder', 'none', '--', ...command],
      ['run', NAME, ...command],
      ['run', NAME, '--bogus', '1', '--', ...command],
      ['run', NAME, '--'],
    ];
    for (const args of refused) {
      const r = run(clone, args, env);
      expect({ args, status: r.status }).toEqual({ args, status: 2 });
      expect(r.stderr).not.toBe('');
    }
    expect(exists(origin.bare)).toBe(false);
    expect(existsSync(file)).toBe(false);

    git(clone, ['remote', 'set-url', '--push', 'origin', join(origin.dir, 'missing.git')]);
    const r = run(clone, ['run', NAME, ...FAST, '--', ...command], env);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain(`Stage lock ${NAME}: could not reach the lock: `);
    expect(r.stderr).toContain('A stage that takes a lock needs contents: write from the workflow that calls the pipeline.');
    expect(existsSync(file)).toBe(false);
    expect(exists(origin.bare)).toBe(false);
  }, TIMEOUT);

  it('9b. refuses outside a repository and without origin', () => {
    const outside = scratch('stage-lock-outside-');
    const env = envFor(makeOrigin());
    const r = run(outside, ['run', NAME, '--', 'true'], { ...env, GIT_CEILING_DIRECTORIES: dirname(outside) });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('not inside a git repository');

    const alone = join(outside, 'alone');
    git(outside, ['init', '-q', alone]);
    const n = run(alone, ['run', NAME, '--', 'true'], env);
    expect(n.status).toBe(2);
    expect(n.stderr).toContain('no remote named origin');
  }, TIMEOUT);

  // covers unit: stage-lock-survives-a-racing-run#1
  // covers unit: stage-lock-survives-a-racing-run#2
  it('11. reads the lock again when another run moves it between the listing and the fetch', () => {
    const origin = makeOrigin();
    const clone = makeClone(origin, 'a');
    // Made after the clone, so the clone has neither lock commit.
    plant(origin.bare, { holder: 'none', gaveUp: ['99'] });
    const empty = git(origin.bare, ['hash-object', '-t', 'tree', '-w', '--stdin']);
    const next = git(origin.bare, ['commit-tree', empty, '-m', lock.lockMessage({ name: NAME, holder: 'none' })]);
    // A git first on PATH that, after the first ls-remote only, moves the lock as a racing
    // run's push would.
    const realGit = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
    const shim = join(origin.dir, 'shim');
    const once = join(origin.dir, 'move-once');
    mkdirSync(shim);
    writeFileSync(once, '');
    writeFileSync(join(shim, 'git'), [
      '#!/bin/sh',
      `"${realGit}" "$@"; status=$?`,
      `if [ "$1" = ls-remote ] && [ -e "${once}" ]; then`,
      `  rm -f "${once}"`,
      `  "${realGit}" --git-dir="${origin.bare}" update-ref ${REF} ${next}`,
      'fi',
      'exit $status',
      '',
    ].join('\n'));
    chmodSync(join(shim, 'git'), 0o755);
    const env = envFor(origin);
    env.PATH = `${shim}:${env.PATH}`;

    const result = run(clone, ['run', NAME, ...FAST, '--', 'node', '-e', 'process.exit(0)'], env);

    expect(existsSync(once)).toBe(false);
    expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: '' });
    expect(current(origin.bare)).toMatchObject({ holder: 'none', gaveUp: [] });
  }, TIMEOUT);
});

describe('stage-lock.mjs status', () => {
  it('10. says free, held with the heartbeat\'s age, stale, and the re-run list', () => {
    const origin = makeOrigin();
    const clone = makeClone(origin, 'a');
    const env = envFor(origin);
    const status = () => run(clone, ['status', NAME], env);

    expect(status()).toMatchObject({ status: 0, stdout: `Stage lock ${NAME}: free.\n` });

    plant(origin.bare, { holder: 'none', gaveUp: ['5', '6'] });
    expect(status().stdout).toBe(`Stage lock ${NAME}: free. Listed to re-run: 5, 6.\n`);

    const taken = ago(20);
    plant(origin.bare, { holder: 'busy', taken, heartbeat: ago(2), gaveUp: [] });
    expect(status().stdout).toBe(`Stage lock ${NAME}: held by busy since ${taken}, heartbeat 2 minutes ago.\n`);

    plant(origin.bare, { holder: 'gone', taken, heartbeat: ago(9), gaveUp: ['7'] });
    expect(status()).toMatchObject({
      status: 0,
      stdout: `Stage lock ${NAME}: held by gone since ${taken}, heartbeat 9 minutes ago, stale. Listed to re-run: 7.\n`,
    });

    git(clone, ['remote', 'set-url', 'origin', join(origin.dir, 'missing.git')]);
    expect(status().status).toBe(2);
  }, TIMEOUT);
});
