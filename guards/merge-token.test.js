// Level: unit
/**
 * The merge token: pull requests open one at a time, under a ref on origin that a session
 * takes, waits for, and releases (framework/workflow.md, *The merge token*).
 *
 * The pure functions are imported. The command-line cases run a copy of the script
 * installed at .tropis/scripts/ in a clone of a local bare repository, as a session
 * would, so the lease on a push is tested for real, including two sessions at once.
 * The cases for an origin on GitHub fake it: the clone's origin URL is a github.com URL,
 * a git shim placed first on PATH sends ls-remote, fetch and push to the local bare
 * repository, and a stub gh answers the only reads the token makes of GitHub, the
 * pull requests and branches that judge a holder stale. Nothing here reaches the network.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  readFileSync, mkdtempSync, mkdirSync, copyFileSync, writeFileSync, chmodSync, rmSync, existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as token from '../scripts/merge-token.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const shipped = resolve(here, '../scripts');
const REF = 'refs/heads/tropis/merge-token';

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = (prefix) => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  roots.push(dir);
  return dir;
};

const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const git = (cwd, args, env = ENV) => {
  const r = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

/** A bare origin with main pushed. */
function makeOrigin() {
  const dir = scratch('merge-token-');
  const bare = join(dir, 'origin.git');
  git(dir, ['init', '-q', '--bare', '-b', 'main', bare]);
  const seed = join(dir, 'seed');
  git(dir, ['init', '-q', '-b', 'main', seed]);
  git(seed, ['config', 'user.name', 'Seed']);
  git(seed, ['config', 'user.email', 'seed@example.com']);
  writeFileSync(join(seed, 'README.md'), 'seed\n');
  git(seed, ['add', '.']);
  git(seed, ['commit', '-q', '-m', 'seed']);
  git(seed, ['push', '-q', bare, 'main']);
  return { dir, bare };
}

/** A clone of the origin on `branch`, with the script installed as a project has it. */
function makeClone({ dir, bare }, name, { branch, identity = true } = {}) {
  const clone = join(dir, name);
  git(dir, ['clone', '-q', bare, clone]);
  if (identity) {
    git(clone, ['config', 'user.name', `Session ${name}`]);
    git(clone, ['config', 'user.email', `${name}@example.com`]);
  }
  if (branch) git(clone, ['checkout', '-q', '-b', branch]);
  mkdirSync(join(clone, '.tropis/scripts'), { recursive: true });
  for (const f of ['merge-token.mjs', 'main-status.mjs']) {
    copyFileSync(join(shipped, f), join(clone, '.tropis/scripts', f));
  }
  writeFileSync(join(clone, '.tropis/package.json'), '{"type":"module"}\n');
  return clone;
}

const scriptOf = (clone) => join(clone, '.tropis/scripts/merge-token.mjs');
const run = (clone, args, env = ENV) => spawnSync('node', [scriptOf(clone), ...args], {
  cwd: clone, env, encoding: 'utf8',
});
const runAsync = (clone, args) => new Promise((done) => {
  const child = spawn('node', [scriptOf(clone), ...args], { cwd: clone, env: ENV });
  let stdout = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.on('close', (status) => { done({ status, stdout }); });
});
const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });
const marker = (bare) => git(bare, ['log', '-1', '--format=%B', REF]);
const dropMarker = (bare) => git(bare, ['update-ref', '-d', REF]);

describe('markerMessage and parseMarker', () => {
  it('round-trip the holder, kind and time', () => {
    const parsed = token.parseMarker(token.markerMessage({
      holder: 'plan/a-b', kind: 'hold', taken: '2026-11-02T06:30:00Z',
    }));
    expect(parsed).toEqual({ holder: 'plan/a-b', kind: 'hold', taken: '2026-11-02T06:30:00Z' });
  });

  it('says branch when the kind is absent, and null for a time that is not one', () => {
    expect(token.parseMarker('merge token\n\nholder: x\ntaken: yesterday\n'))
      .toEqual({ holder: 'x', kind: 'branch', taken: null });
  });

  it('round-trip two waiters in order, and skip a waiting line whose time is not one', () => {
    const waiting = [
      { name: 'plan/first one', asked: '2026-11-02T06:31:00Z' },
      { name: 'plan/second', asked: '2026-11-02T06:32:00Z' },
    ];
    const text = token.markerMessage({ holder: 'plan/a', kind: 'branch', taken: '2026-11-02T06:30:00Z', waiting });
    expect(token.parseMarker(text).waiting).toEqual(waiting);
    expect(token.parseMarker(token.freeMessage(waiting))).toEqual({
      holder: 'none', kind: 'branch', taken: null, waiting,
    });
    const bad = `${text}waiting: yesterday plan/late\n`;
    expect(token.parseMarker(bad).waiting).toEqual(waiting);
  });

  it('returns null without a holder line', () => {
    expect(token.parseMarker('merge token\n\nkind: branch\n')).toBeNull();
    expect(token.parseMarker('')).toBeNull();
  });
});

describe('isStale', () => {
  const base = { kind: 'branch', minutes: 30, openPull: false, tipMinutes: null };
  it.each([
    ['a branch at 30 minutes with no pull request and no branch', base],
    ['a branch whose tip is 30 minutes old', { ...base, tipMinutes: 30 }],
  ])('is stale for %s', (_, input) => expect(token.isStale(input)).toBe(true));

  // covers unit: token-holder-waiting-for-main-is-not-stale#1
  it.each([
    ['29 minutes', { ...base, minutes: 29 }],
    ['an open pull request', { ...base, openPull: true }],
    ['a tip 5 minutes old', { ...base, tipMinutes: 5 }],
    ['a hold at any age', { ...base, kind: 'hold', minutes: 5000 }],
    ['a main-branch run still going for its merged pull request', { ...base, mainRunPending: true }],
  ])('is not stale for %s', (_, input) => expect(token.isStale(input)).toBe(false));
});

describe('against a local origin', () => {
  it('takes the token for the branch, shows it held, and keeps it on a second take', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a', { branch: 'plan/a' });

    expect(run(a, []).stdout).toBe('Merge token: free.\n');
    const taken = run(a, ['take']);
    expect(taken.stdout).toBe('Merge token: taken by plan/a.\n');
    expect(taken.status).toBe(0);
    expect(marker(origin.bare)).toContain('holder: plan/a');
    expect(marker(origin.bare)).toContain('kind: branch');
    expect(run(a, ['status']).stdout).toBe('Merge token: held by plan/a for 0 min.\n');
    const again = run(a, ['take']);
    expect(again.status).toBe(0);
    expect(again.stdout).toContain('already held by plan/a');
  });

  it('lets exactly one of two simultaneous takes through, five rounds running', async () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    // Without a delay on the server, one session finishes before the other has read,
    // and the loser never reaches the push. Holding every push for half a second lets
    // both read "free" and both push, so the refusal of the second is what is tested.
    const hook = join(origin.bare, 'hooks/pre-receive');
    writeFileSync(hook, '#!/bin/sh\nsleep 0.5\n');
    chmodSync(hook, 0o755);
    for (let round = 0; round < 5; round += 1) {
      const [ra, rb] = await Promise.all([
        runAsync(a, ['take', '--holder', 'a', '--interval', '0', '--timeout', '0.02']),
        runAsync(b, ['take', '--holder', 'b', '--interval', '0', '--timeout', '0.02']),
      ]);
      const [winner, loser, winnerName] = ra.status === 0 ? [ra, rb, 'a'] : [rb, ra, 'b'];
      expect([ra.status, rb.status].sort()).toEqual([0, 3]);
      expect(winner.stdout).toContain(`taken by ${winnerName}`);
      expect(loser.stdout).toBe(`STOPPED: waiting for the token, held by ${winnerName}\n`);
      expect(marker(origin.bare)).toContain(`holder: ${winnerName}`);
      dropMarker(origin.bare);
    }
  }, 60000);

  // covers integration: merge-token-reads-a-raced-lease-as-lost#1
  // covers integration: merge-token-reads-a-raced-lease-as-lost#2
  it('reads a ref update the remote refused mid-race as a lost lease, and waits its turn', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    expect(run(a, ['release', '--holder', 'a']).status).toBe(0);
    const identity = {
      ...ENV,
      GIT_AUTHOR_NAME: 'Seed', GIT_AUTHOR_EMAIL: 'seed@example.com',
      GIT_COMMITTER_NAME: 'Seed', GIT_COMMITTER_EMAIL: 'seed@example.com',
    };
    const taken = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const text = token.markerMessage({ holder: 'other', kind: 'branch', taken, waiting: [] });
    const tree = git(origin.bare, ['rev-parse', 'main^{tree}']);
    const other = git(origin.bare, ['commit-tree', tree, '-m', text], identity);
    // The hook moves the token branch while the push is in flight, so the push passes
    // the client's lease check and the remote refuses it at the ref update. Git refuses
    // ref updates inside the push's quarantine, hence the unset variable.
    const hook = join(origin.bare, 'hooks/pre-receive');
    writeFileSync(hook, `#!/bin/sh\nrm -f "$0"\nenv -u GIT_QUARANTINE_PATH git update-ref ${REF} ${other}\n`);
    chmodSync(hook, 0o755);

    // A refusal counted as an error would make the take sleep its 30 s interval before it
    // read again; a lost lease reads again at once.
    const began = Date.now();
    const result = run(b, ['take', '--holder', 'b', '--once']);
    expect(Date.now() - began).toBeLessThan(15000);
    expect(result.status).toBe(5);
    expect(result.stdout).toMatch(/^Still waiting:/);
    expect(result.stdout).not.toContain('could not take');
    expect(marker(origin.bare)).toContain('holder: other');
  });

  // covers integration: merge-token-reads-a-raced-lease-as-lost#1
  // covers integration: merge-token-reads-a-raced-lease-as-lost#2
  it('reads a release refused mid-race as a lost lease, and reports who holds the token', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    const identity = {
      ...ENV,
      GIT_AUTHOR_NAME: 'Seed', GIT_AUTHOR_EMAIL: 'seed@example.com',
      GIT_COMMITTER_NAME: 'Seed', GIT_COMMITTER_EMAIL: 'seed@example.com',
    };
    const taken = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const text = token.markerMessage({ holder: 'other', kind: 'branch', taken, waiting: [] });
    const tree = git(origin.bare, ['rev-parse', 'main^{tree}']);
    const other = git(origin.bare, ['commit-tree', tree, '-m', text], identity);
    const hook = join(origin.bare, 'hooks/pre-receive');
    writeFileSync(hook, `#!/bin/sh\nrm -f "$0"\nenv -u GIT_QUARANTINE_PATH git update-ref ${REF} ${other}\n`);
    chmodSync(hook, 0o755);

    const result = run(a, ['release', '--holder', 'a']);
    expect(result.stdout).toBe('Merge token: held by other, not a; left as it is.\n');
    expect(result.status).toBe(1);
    expect(marker(origin.bare)).toContain('holder: other');
  });

  /**
   * Puts a git first on PATH that, after the first ls-remote only, points the token at a
   * new marker commit made in the bare origin with `text`, as another session's push
   * would. Marker commits have no parent, so the clone never fetches the listed one.
   */
  function moveAfterListing(origin, text) {
    const empty = git(origin.bare, ['hash-object', '-t', 'tree', '-w', '--stdin']);
    const identity = {
      ...ENV,
      GIT_AUTHOR_NAME: 'Seed', GIT_AUTHOR_EMAIL: 'seed@example.com',
      GIT_COMMITTER_NAME: 'Seed', GIT_COMMITTER_EMAIL: 'seed@example.com',
    };
    const next = git(origin.bare, ['commit-tree', empty, '-m', text], identity);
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
    return { once, env: { ...ENV, PATH: `${shim}:${process.env.PATH}` } };
  }

  // covers integration: merge-token-survives-a-racing-read#1
  // covers integration: merge-token-survives-a-racing-read#2
  it('reads the token again when another session moves it between the listing and the fetch, in a take --once', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    // Made after b was cloned, so b has neither marker commit.
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    const taken = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const { once, env } = moveAfterListing(origin, token.markerMessage({ holder: 'other', kind: 'branch', taken }));

    // A read error would make the take sleep its 30 s interval before it read again.
    const began = Date.now();
    const result = run(b, ['take', '--holder', 'b', '--once'], env);

    expect(Date.now() - began).toBeLessThan(15000);
    expect(existsSync(once)).toBe(false);
    expect(result.stdout).toBe('Still waiting: the merge token is held by other.\n');
    expect(result.status).toBe(5);
  });

  // covers integration: merge-token-survives-a-racing-read#1
  // covers integration: merge-token-survives-a-racing-read#2
  it('reads the token again when another session moves it between the listing and the fetch, in a release', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    const taken = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const { once, env } = moveAfterListing(origin, token.markerMessage({ holder: 'b', kind: 'branch', taken }));

    const result = run(b, ['release', '--holder', 'b'], env);

    expect(existsSync(once)).toBe(false);
    expect(result.stdout).toBe('Merge token: released by b.\n');
    expect(result.status).toBe(0);
    expect(marker(origin.bare)).toContain('holder: none');
  });

  it('gets the token when the holder releases while it waits', async () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);

    const waiting = runAsync(b, ['take', '--holder', 'b', '--interval', '0.1', '--timeout', '0.5']);
    await sleep(1000);
    expect(run(a, ['release', '--holder', 'a']).status).toBe(0);
    const result = await waiting;

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('taken by b');
    expect(marker(origin.bare)).toContain('holder: b');
  }, 30000);

  it('† take --once exits 5 naming the holder while another holds it, and joins the line without touching the holder', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    const takenLine = marker(origin.bare).split('\n').find((l) => l.startsWith('taken: '));
    const r = run(b, ['take', '--holder', 'b', '--once']);
    expect(r.status).toBe(5);
    expect(r.stdout).toBe('Still waiting: the merge token is held by a.\n');
    const after = marker(origin.bare).split('\n');
    expect(after).toContain('holder: a');
    expect(after).toContain(takenLine);
    expect(after.some((l) => l.startsWith('waiting: ') && l.endsWith(' b'))).toBe(true);
  });

  it('† take --once takes a free token and exits 0', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const r = run(a, ['take', '--holder', 'a', '--once']);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('Merge token: taken by a.\n');
    expect(marker(origin.bare)).toContain('holder: a');
  });

  it('releases only for its holder', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    const before = git(origin.bare, ['rev-parse', REF]);

    const refused = run(a, ['release', '--holder', 'b']);
    expect(refused.status).toBe(1);
    expect(refused.stdout).toContain('held by a, not b');
    expect(git(origin.bare, ['rev-parse', REF])).toBe(before);

    const released = run(a, ['release', '--holder', 'a']);
    expect(released.status).toBe(0);
    expect(released.stdout).toBe('Merge token: released by a.\n');
    expect(marker(origin.bare)).toContain('holder: none');

    const nothing = run(a, ['release', '--holder', 'a']);
    expect(nothing.status).toBe(0);
    expect(nothing.stdout).toContain('nothing to release');
  });

  it('breaks the token for whoever is named, and only that holder', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    const other = run(a, ['break', '--holder', 'b']);
    expect(other.status).toBe(1);
    expect(other.stdout).toContain('held by a, not b; not broken');
    expect(git(origin.bare, ['rev-parse', '--verify', REF])).toMatch(/^[0-9a-f]{40}$/);

    const broken = run(a, ['break', '--holder', 'a']);
    expect(broken.status).toBe(0);
    expect(broken.stdout).toBe('Merge token: broken — it was held by a.\n');
    expect(run(a, []).stdout).toBe('Merge token: free.\n');
    expect(run(a, ['break', '--holder', 'a']).stdout).toContain('nothing to break');
  });

  it('holds the token in git user.name for a hold, and says so', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a', { identity: false });
    const config = join(origin.dir, 'global.gitconfig');
    writeFileSync(config, '[user]\n\tname = Hold Person\n\temail = hold@example.com\n');
    const env = { ...ENV, GIT_CONFIG_GLOBAL: config };

    const taken = run(a, ['take', '--hold'], env);
    expect(taken.stdout).toBe('Merge token: taken by Hold Person.\n');
    expect(marker(origin.bare)).toContain('kind: hold');
    expect(run(a, [], env).stdout).toBe('Merge token: held by Hold Person (a hold) for 0 min.\n');
    expect(run(a, ['release', '--hold'], env).stdout).toBe('Merge token: released by Hold Person.\n');
  });

  it('exits 2 with no remote named origin', () => {
    const dir = scratch('merge-token-bare-');
    git(dir, ['init', '-q', '-b', 'main']);
    mkdirSync(join(dir, '.tropis/scripts'), { recursive: true });
    for (const f of ['merge-token.mjs', 'main-status.mjs']) {
      copyFileSync(join(shipped, f), join(dir, '.tropis/scripts', f));
    }
    writeFileSync(join(dir, '.tropis/package.json'), '{"type":"module"}\n');
    const r = run(dir, ['take', '--holder', 'a']);
    expect(r.status).toBe(2);
    expect(r.stdout).toBe('Merge token: could not take — no remote named origin.\n');
    expect(run(dir, []).stdout).toBe('Merge token: could not tell — no remote named origin.\n');
  });

  it('refuses a ref that is not a plain branch, and none as a holder', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    expect(run(a, ['take', '--holder', 'a', '--ref', 'refs/tags/x']).status).toBe(2);
    expect(run(a, ['take', '--holder', 'none']).stdout)
      .toBe('Merge token: could not take — --holder must not be none, which marks a free token.\n');
    expect(run(a, ['take', '--holder', 'a', '--ref', 'x']).status).toBe(2);
    expect(run(a, ['break']).status).toBe(2);
    expect(run(a, ['take', '--holder', 'a\nb']).status).toBe(2);
    expect(spawnSync('git', ['for-each-ref', 'refs/tags/x'], { cwd: origin.bare, encoding: 'utf8' }).stdout).toBe('');
  });

  it('refuses the default branch and refs outside branches as the token, and accepts another branch', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    expect(run(a, ['take', '--holder', 'a', '--ref', 'refs/heads/main']).status).toBe(2);
    expect(run(a, ['take', '--holder', 'a', '--ref', 'refs/tropis/x']).status).toBe(2);
    expect(run(a, ['status', '--ref', 'refs/heads/main']).status).toBe(2);
    expect(spawnSync('git', ['rev-parse', 'main'], { cwd: origin.bare, encoding: 'utf8' }).stdout.trim())
      .toBe(git(a, ['rev-parse', 'origin/main']));
    const ok = run(a, ['take', '--holder', 'a', '--ref', 'refs/heads/probe/x']);
    expect(ok.status).toBe(0);
    expect(git(origin.bare, ['log', '-1', '--format=%B', 'refs/heads/probe/x'])).toContain('holder: a');
    expect(spawnSync('git', ['rev-parse', '--verify', '--quiet', REF], { cwd: origin.bare }).status).not.toBe(0);
  });

  it('a free marker is read as free, and the next take leases on it', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    expect(run(a, ['release', '--holder', 'a']).status).toBe(0);
    expect(run(b, []).stdout).toBe('Merge token: free.\n');
    expect(marker(origin.bare)).toContain('holder: none');
    // The free marker sits on the empty tree, so the branch never looks like the code.
    expect(git(origin.bare, ['rev-parse', `${REF}^{tree}`])).toBe('4b825dc642cb6eb9a060e54bf8d69288fbee4904');
    const second = run(b, ['take', '--holder', 'b']);
    expect(second.stdout).toBe('Merge token: taken by b.\n');
    expect(marker(origin.bare)).toContain('holder: b');
    expect(run(b, ['release', '--holder', 'b']).status).toBe(0);
  });
  describe('with no time limit', () => {
    const GIT_IDENTITY = {
      ...ENV,
      GIT_AUTHOR_NAME: 'Seed', GIT_AUTHOR_EMAIL: 'seed@example.com',
      GIT_COMMITTER_NAME: 'Seed', GIT_COMMITTER_EMAIL: 'seed@example.com',
    };
    const stamp = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

    /** Writes a marker straight into the bare origin, taken `minutesAgo` minutes ago. */
    function plantMarker({ bare }, holder, minutesAgo, kind = 'branch') {
      const tree = git(bare, ['rev-parse', 'main^{tree}']);
      const text = token.markerMessage({ holder, kind, taken: stamp(Date.now() - minutesAgo * 60000) });
      const sha = git(bare, ['commit-tree', tree, '-m', text], GIT_IDENTITY);
      git(bare, ['update-ref', REF, sha]);
    }

    /** take through the command line, with no --timeout, killed if it never stops. */
    const takeUnlimited = (clone, holder) => spawnSync('node', [
      scriptOf(clone), 'take', '--holder', holder, '--interval', '0',
    ], { cwd: clone, env: ENV, encoding: 'utf8', timeout: 15000 });

    /** A clock that moves 20 minutes on each pause; `onPause(n)` runs the n-th one. */
    function simulatedTime(onPause) {
      const clock = { ms: Date.now(), pauses: 0 };
      return {
        clock,
        now: () => clock.ms,
        sleep: async () => {
          clock.pauses += 1;
          clock.ms += 20 * 60000;
          await onPause(clock.pauses, clock.ms);
        },
      };
    }

    it('takes the token after two hours of waiting on a holder that keeps pushing', async () => {
      const origin = makeOrigin();
      const a = makeClone(origin, 'a');
      const b = makeClone(origin, 'b', { branch: 'plan/b' });
      expect(run(b, ['take']).status).toBe(0);
      git(b, ['push', '-q', 'origin', 'plan/b']);
      const { now, sleep: pause, clock } = simulatedTime((n, ms) => {
        git(b, ['commit', '-q', '--allow-empty', '-m', `work ${n}`], { ...ENV, GIT_COMMITTER_DATE: stamp(ms) });
        git(b, ['push', '-q', 'origin', 'plan/b']);
        if (n === 6) expect(run(b, ['release']).status).toBe(0);
      });

      const result = await token.take(a, {
        env: ENV, holder: 'plan/a', intervalMs: 0, now, sleep: pause,
      });

      expect(result.exit).toBe(0);
      expect(result.line).toContain('taken by plan/a');
      expect(clock.pauses).toBeGreaterThanOrEqual(6);
    }, 60000);

    it('stops, naming a holder with no branch and no push for half an hour', () => {
      const origin = makeOrigin();
      const a = makeClone(origin, 'a');
      plantMarker(origin, 'plan/gone', 45);
      const r = takeUnlimited(a, 'plan/a');
      expect(r.stdout).toBe('STOPPED: waiting for the token, held by plan/gone, which is stale — '
        + 'no push for 30 min. Break it only on the developer\'s word: '
        + 'node .tropis/scripts/merge-token.mjs break --holder plan/gone\n');
      expect(r.status).toBe(3);
    }, 20000);

    it('† take --once exits 3 for a stale holder, as take does', () => {
      const origin = makeOrigin();
      const a = makeClone(origin, 'a');
      plantMarker(origin, 'plan/gone', 45);
      const r = run(a, ['take', '--holder', 'plan/a', '--once']);
      expect(r.status).toBe(3);
      expect(r.stdout).toContain('STOPPED: waiting for the token, held by plan/gone, which is stale');
    });

    // covers unit: token-holder-waiting-for-main-is-not-stale#4
    it('shows that holder as stale in the status line, and not once its branch has a push', () => {
      const origin = makeOrigin();
      const a = makeClone(origin, 'a', { branch: 'plan/a' });
      plantMarker(origin, 'plan/gone', 45);
      const line = run(a, []).stdout;
      expect(line).toContain('held by plan/gone for 45 min — stale: no push for 30 min.');
      expect(line).toContain('break --holder plan/gone');

      git(a, ['push', '-q', 'origin', 'HEAD:refs/heads/plan/gone']);
      expect(run(a, []).stdout).not.toContain('stale');
    });

    it('keeps waiting on a hold, however old, until it is released', async () => {
      const origin = makeOrigin();
      const a = makeClone(origin, 'a');
      const b = makeClone(origin, 'b');
      plantMarker(origin, 'Some Person', 500, 'hold');
      const { now, sleep: pause, clock } = simulatedTime((n) => {
        if (n === 6) expect(run(b, ['release', '--holder', 'Some Person']).status).toBe(0);
      });

      const result = await token.take(a, {
        env: ENV, holder: 'plan/a', intervalMs: 0, now, sleep: pause,
      });

      expect(clock.pauses).toBe(6);
      expect(result.exit).toBe(0);
      expect(result.line).toContain('taken by plan/a');
    }, 60000);
  });
});

describe('the waiting line', () => {
  const IDENTITY = {
    ...ENV,
    GIT_AUTHOR_NAME: 'Seed', GIT_AUTHOR_EMAIL: 'seed@example.com',
    GIT_COMMITTER_NAME: 'Seed', GIT_COMMITTER_EMAIL: 'seed@example.com',
  };
  const stamp = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
  /** Writes a marker message straight into the bare origin, as plantMarker does. */
  function plant({ bare }, text) {
    const tree = git(bare, ['rev-parse', 'main^{tree}']);
    git(bare, ['update-ref', REF, git(bare, ['commit-tree', tree, '-m', text], IDENTITY)]);
  }
  const waiters = (bare) => marker(bare).split('\n').filter((l) => l.startsWith('waiting: '));

  it('gives a released token to the first to wait before a later one', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    const c = makeClone(origin, 'c');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    expect(run(b, ['take', '--holder', 'b', '--once']).status).toBe(5);
    expect(run(c, ['take', '--holder', 'c', '--once']).status).toBe(5);
    expect(run(a, ['release', '--holder', 'a']).status).toBe(0);

    const later = run(c, ['take', '--holder', 'c', '--once']);
    expect(later.status).toBe(5);
    expect(later.stdout).toBe('Still waiting: the merge token is free and goes first to b.\n');
    const first = run(b, ['take', '--holder', 'b', '--once']);
    expect(first.status).toBe(0);
    expect(first.stdout).toBe('Merge token: taken by b.\n');
    const line = waiters(origin.bare);
    expect(line).toHaveLength(1);
    expect(line[0]).toMatch(/ c$/);
  });

  it('does not let a session asking every few seconds overtake one that waits with --once', async () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    const c = makeClone(origin, 'c');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    expect(run(b, ['take', '--holder', 'b', '--once']).status).toBe(5);

    const eager = runAsync(c, ['take', '--holder', 'c', '--interval', '0.1', '--timeout', '0.05']);
    await sleep(1000);
    expect(run(a, ['release', '--holder', 'a']).status).toBe(0);
    const result = await eager;

    expect(result.status).toBe(3);
    expect(result.stdout).toBe('STOPPED: waiting for the token, which goes first to b\n');
    expect(run(b, ['take', '--holder', 'b', '--once']).status).toBe(0);
    expect(marker(origin.bare)).toContain('holder: b');
  }, 30000);

  it('passes over and drops a name that has not asked for 45 minutes', () => {
    const origin = makeOrigin();
    const c = makeClone(origin, 'c');
    plant(origin, token.freeMessage([{ name: 'b', asked: stamp(Date.now() - 50 * 60000) }]));
    const r = run(c, ['take', '--holder', 'c', '--once']);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('Merge token: taken by c.\n');
    expect(waiters(origin.bare).filter((l) => l.endsWith(' b'))).toEqual([]);
  });

  it('writes nothing when a waiter asks again within 10 minutes, and release keeps the line', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    expect(run(b, ['take', '--holder', 'b', '--once']).status).toBe(5);
    const joined = git(origin.bare, ['rev-parse', REF]);
    expect(run(b, ['take', '--holder', 'b', '--once']).status).toBe(5);
    expect(git(origin.bare, ['rev-parse', REF])).toBe(joined);

    expect(run(a, ['release', '--holder', 'a']).status).toBe(0);
    expect(marker(origin.bare)).toContain('holder: none');
    expect(waiters(origin.bare)).toHaveLength(1);
    expect(waiters(origin.bare)[0]).toMatch(/ b$/);
  });

  it('names the line in the status line', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    expect(run(b, ['take', '--holder', 'b', '--once']).status).toBe(5);
    expect(run(a, ['status']).stdout).toBe('Merge token: held by a for 0 min; waiting: b.\n');
    expect(run(a, ['release', '--holder', 'a']).status).toBe(0);
    expect(run(a, ['status']).stdout).toBe('Merge token: free; waiting: b.\n');
  });

  it('lets a hold skip the line, and keeps the line in its marker', () => {
    const origin = makeOrigin();
    const a = makeClone(origin, 'a');
    const b = makeClone(origin, 'b');
    const h = makeClone(origin, 'h');
    expect(run(a, ['take', '--holder', 'a']).status).toBe(0);
    expect(run(b, ['take', '--holder', 'b', '--once']).status).toBe(5);
    expect(run(a, ['release', '--holder', 'a']).status).toBe(0);

    const held = run(h, ['take', '--hold', '--once']);
    expect(held.status).toBe(0);
    expect(held.stdout).toBe('Merge token: taken by Session h.\n');
    expect(marker(origin.bare)).toContain('kind: hold');
    expect(waiters(origin.bare).some((l) => l.endsWith(' b'))).toBe(true);
  });
});

describe('against an origin on GitHub, faked', () => {
  // The clone's origin is a github.com URL, so the script judges staleness through gh.
  // `git remote get-url` expands url.insteadOf rules, so those cannot redirect the
  // clone; a git shim first on PATH swaps the remote name for the bare repository's path
  // in ls-remote, fetch and push instead. The stub gh serves the reads in
  // $STUB_DIR/state.json: pulls (open pull requests), closed (closed ones), branch (a date,
  // or null for no such branch), runs (the pipeline's runs on a merge commit) and
  // runsError (the runs read refused). It logs each call to gh.log, and answers any write
  // as a Claude Code cloud session does.
  const STUB_GH = `#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const dir = process.env.STUB_DIR;
const state = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
const args = process.argv.slice(2);
fs.appendFileSync(path.join(dir, 'gh.log'), JSON.stringify(args) + '\\n');
const fail = (status, message, body) => {
  if (body) process.stdout.write(JSON.stringify({ message, status: String(status) }));
  process.stderr.write('gh: ' + message + ' (HTTP ' + status + ')\\n');
  process.exit(1);
};
const url = args.find((a) => a.startsWith('repos/'));
const method = args.includes('-X') ? args[args.indexOf('-X') + 1] : 'GET';
if (args[0] !== 'api' || !url) { process.stderr.write('stub gh: unexpected call: ' + args.join(' ') + '\\n'); process.exit(99); }
if (method !== 'GET') fail(403, 'Write access to this GitHub API path is not permitted through this proxy.', false);
if (url.startsWith('repos/{owner}/{repo}/pulls')) {
  process.stdout.write(JSON.stringify(url.includes('state=closed') ? (state.closed || []) : (state.pulls || [])));
} else if (url.includes('/branches/')) {
  if (!state.branch) fail(404, 'Branch not found', true);
  process.stdout.write(JSON.stringify({ commit: { commit: { committer: { date: state.branch } } } }));
} else if (url.includes('/actions/workflows/')) {
  if (state.runsError) fail(403, 'Resource not accessible by integration', true);
  process.stdout.write(JSON.stringify({ workflow_runs: state.runs || [] }));
} else { process.stderr.write('stub gh: unexpected call: ' + args.join(' ') + '\\n'); process.exit(99); }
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

  const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const message = (holder, taken, kind = 'branch') => token.markerMessage({ holder, kind, taken });
  const IDENTITY = {
    ...ENV,
    GIT_AUTHOR_NAME: 'Seed', GIT_AUTHOR_EMAIL: 'seed@example.com',
    GIT_COMMITTER_NAME: 'Seed', GIT_COMMITTER_EMAIL: 'seed@example.com',
  };

  /** A clone whose origin is on GitHub as far as the script can tell; `planted` is a marker message. */
  function stage({ planted, ...initial } = {}) {
    const origin = makeOrigin();
    const clone = makeClone(origin, 'a', { branch: 'plan/a' });
    git(clone, ['remote', 'set-url', 'origin', 'https://github.com/acme/kiln.git']);
    if (planted) {
      const empty = git(origin.bare, ['hash-object', '-t', 'tree', '-w', '--stdin']);
      git(origin.bare, ['update-ref', REF, git(origin.bare, ['commit-tree', empty, '-m', planted], IDENTITY)]);
    }
    const stub = join(origin.dir, 'stub');
    mkdirSync(join(stub, 'bin'), { recursive: true });
    writeFileSync(join(stub, 'bin/gh'), STUB_GH);
    writeFileSync(join(stub, 'bin/git'), SHIM_GIT);
    chmodSync(join(stub, 'bin/gh'), 0o755);
    chmodSync(join(stub, 'bin/git'), 0o755);
    writeFileSync(join(stub, 'gh.log'), '');
    writeFileSync(join(stub, 'state.json'), JSON.stringify(initial));
    const realGit = spawnSync('which', ['git'], { encoding: 'utf8' }).stdout.trim();
    const env = {
      ...ENV, STUB_DIR: stub, BARE: origin.bare, REAL_GIT: realGit, PATH: `${join(stub, 'bin')}:${process.env.PATH}`,
    };
    const calls = () => readFileSync(join(stub, 'gh.log'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    return { origin, clone, env, calls };
  }

  it('retries a push that failed for another reason, and takes the token', () => {
    const { origin, clone, env } = stage();
    // The first push is refused by the server for a reason that is not a rival taking it.
    const hook = join(origin.bare, 'hooks/pre-receive');
    const counter = join(origin.dir, 'pushes');
    writeFileSync(hook, `#!/bin/sh\nif [ ! -e ${counter} ]; then : > ${counter}; echo busy >&2; exit 1; fi\n`);
    chmodSync(hook, 0o755);
    const r = run(clone, ['take', '--holder', 'plan/a', '--interval', '0', '--timeout', '0.01'], env);
    expect(r.stdout).toBe('Merge token: taken by plan/a.\n');
    expect(r.status).toBe(0);
    expect(marker(origin.bare)).toContain('holder: plan/a');
  });

  it('waits and stops, naming the holder, when another session holds the branch', () => {
    const { clone, env } = stage({ planted: message('other', ago(1)) });
    const r = run(clone, ['take', '--holder', 'plan/a', '--interval', '0', '--timeout', '0.01'], env);
    expect(r.status).toBe(3);
    expect(r.stdout).toBe('STOPPED: waiting for the token, held by other\n');
  });

  it('gives up after three failed reads', () => {
    const { clone, env } = stage();
    const r = run(clone, ['take', '--holder', 'plan/a', '--interval', '0'], { ...env, BARE: '/no/such/origin' });
    expect(r.status).toBe(2);
    expect(r.stdout).toMatch(/^Merge token: could not take — /);
  });

  it('releases with a free marker, but only its own marker, and never deletes the branch', () => {
    const mine = stage({ planted: message('plan/x', ago(1)) });
    const before = git(mine.origin.bare, ['rev-parse', REF]);
    const done = run(mine.clone, ['release', '--holder', 'plan/x'], mine.env);
    expect(done.stdout).toBe('Merge token: released by plan/x.\n');
    expect(done.status).toBe(0);
    expect(marker(mine.origin.bare)).toContain('holder: none');
    expect(git(mine.origin.bare, ['rev-parse', REF])).not.toBe(before);
    expect(mine.calls().filter((c) => c.includes('-X'))).toHaveLength(0);

    const theirs = stage({ planted: message('other', ago(1)) });
    const kept = git(theirs.origin.bare, ['rev-parse', REF]);
    const refused = run(theirs.clone, ['release', '--holder', 'plan/x'], theirs.env);
    expect(refused.status).toBe(1);
    expect(git(theirs.origin.bare, ['rev-parse', REF])).toBe(kept);
  });

  it('takes and releases where gh refuses every write and the origin refuses pushes outside branches', () => {
    const { origin, clone, env, calls } = stage();
    const hook = join(origin.bare, 'hooks/pre-receive');
    writeFileSync(hook, '#!/bin/sh\nwhile read old new ref; do\n  case "$ref" in refs/heads/*) ;; *) echo "HTTP 403" >&2; exit 1;; esac\ndone\n');
    chmodSync(hook, 0o755);
    const args = (c) => [c, '--holder', 'plan/a', '--interval', '0', '--timeout', '0.01'];
    expect(run(clone, args('take'), env).status).toBe(0);
    expect(marker(origin.bare)).toContain('holder: plan/a');
    expect(run(clone, args('release'), env).status).toBe(0);
    expect(run(clone, args('take'), env).status).toBe(0);
    expect(marker(origin.bare)).toContain('holder: plan/a');
    expect(calls().filter((c) => c.includes('-X'))).toHaveLength(0);
  });

  it('stops naming a holder GitHub shows stale: no pull request and no push for half an hour', () => {
    const { clone, env } = stage({ planted: message('plan/x', ago(45)), pulls: [], branch: null });
    const r = spawnSync('node', [scriptOf(clone), 'take', '--holder', 'plan/a', '--interval', '0'], {
      cwd: clone, env, encoding: 'utf8', timeout: 15000,
    });
    expect(r.stdout).toBe('STOPPED: waiting for the token, held by plan/x, which is stale — '
      + 'no open pull request and no push for 30 min. Break it only on the developer\'s word: '
      + 'node .tropis/scripts/merge-token.mjs break --holder plan/x\n');
    expect(r.status).toBe(3);
  }, 20000);

  it('does not call a holder with an open pull request stale: only the limit stops the wait', () => {
    const { clone, env } = stage({
      planted: message('plan/x', ago(45)), pulls: [{ head: { ref: 'plan/x' } }], branch: null,
    });
    const r = run(clone, ['take', '--holder', 'plan/a', '--interval', '0', '--timeout', '0.01'], env);
    expect(r.status).toBe(3);
    expect(r.stdout).toBe('STOPPED: waiting for the token, held by plan/x\n');
  });

  it('shows a token held 45 minutes by a branch with no pull request and no push as stale', () => {
    const held = { planted: message('plan/x', ago(45)) };
    const stale = stage({ ...held, pulls: [], branch: null });
    const line = run(stale.clone, [], stale.env).stdout;
    expect(line).toContain('held by plan/x for 45 min');
    expect(line).toContain('stale');
    expect(line).toContain('break --holder plan/x');

    const open = stage({ ...held, pulls: [{ head: { ref: 'plan/x' } }], branch: null });
    expect(run(open.clone, [], open.env).stdout).not.toContain('stale');

    const pushed = stage({ ...held, pulls: [], branch: ago(5) });
    expect(run(pushed.clone, [], pushed.env).stdout).not.toContain('stale');

    const hold = stage({ planted: message('Some Person', ago(500), 'hold'), pulls: [], branch: null });
    const holdLine = run(hold.clone, [], hold.env).stdout;
    expect(holdLine).toContain('(a hold)');
    expect(holdLine).not.toContain('stale');
  });

  describe('a holder whose pull request has merged', () => {
    const merged = (minutes, ref = 'plan/x') => ({ head: { ref }, merged_at: ago(minutes), merge_commit_sha: 'abc123' });
    const held = (taken, extra) => stage({
      planted: message('plan/x', ago(taken)), pulls: [], branch: null, ...extra,
    });
    const status = (s) => run(s.clone, [], s.env).stdout;
    const once = (s) => run(s.clone, ['take', '--holder', 'plan/a', '--once'], s.env);

    // covers unit: token-holder-waiting-for-main-is-not-stale#1
    it('is not stale while the main branch\'s run on its merge commit has not finished', () => {
      const going = held(300, { closed: [merged(280)], runs: [{ status: 'in_progress' }] });
      const line = status(going);
      expect(line).toContain('held by plan/x for 300 min');
      expect(line).not.toContain('stale');
      const r = once(going);
      expect(r.status).toBe(5);
      expect(r.stdout).toBe('Still waiting: the merge token is held by plan/x.\n');
      expect(going.calls().some((c) => c.some((a) => a.includes(
        'actions/workflows/pipeline.yml/runs?head_sha=abc123&event=push',
      )))).toBe(true);

      const queued = held(300, { closed: [merged(280)], runs: [{ status: 'queued' }] });
      const queuedLine = status(queued);
      expect(queuedLine).toContain('held by plan/x for 300 min');
      expect(queuedLine).not.toContain('stale');
    });

    // covers unit: token-holder-waiting-for-main-is-not-stale#1
    it('is not stale when it merged a few minutes ago and its run is not listed yet', () => {
      expect(status(held(45, { closed: [merged(5)], runs: [] }))).not.toContain('stale');
    });

    // covers unit: token-holder-waiting-for-main-is-not-stale#2
    it('is stale once that run has finished, or when no run was listed within the stale time', () => {
      const done = held(45, { closed: [merged(40)], runs: [{ status: 'completed', conclusion: 'success' }] });
      const line = status(done);
      expect(line).toContain('stale');
      expect(line).toContain('break --holder plan/x');
      const r = once(done);
      expect(r.status).toBe(3);
      expect(r.stdout.startsWith('STOPPED: waiting for the token, held by plan/x, which is stale')).toBe(true);

      expect(status(held(45, { closed: [merged(40)], runs: [{ status: 'completed', conclusion: 'failure' }] })))
        .toContain('stale');
      expect(status(held(45, { closed: [merged(40)], runs: [] }))).toContain('stale');
    });

    // covers unit: token-holder-waiting-for-main-is-not-stale#3
    it('is stale when no pull request of the holder merged since the take', () => {
      expect(status(held(45, { closed: [] }))).toContain('stale');
      expect(status(held(45, { closed: [{ ...merged(5), merged_at: null }] }))).toContain('stale');
      expect(status(held(45, { closed: [merged(50)], runs: [{ status: 'in_progress' }] }))).toContain('stale');
      expect(status(held(45, { closed: [merged(5, 'plan/other')], runs: [{ status: 'in_progress' }] })))
        .toContain('stale');
    });

    // covers unit: token-holder-waiting-for-main-is-not-stale#4
    it('is judged as before when the runs cannot be read', () => {
      expect(status(held(45, { closed: [merged(40)], runsError: true }))).toContain('stale');
    });
  });
});

describe('the documents', () => {
  const read = (path) => readFileSync(resolve(here, '..', path), 'utf8');

  it('workflow.md takes the token after the wait for overlapping plans and releases it after', () => {
    const workflow = read('framework/workflow.md');
    const merging = workflow.slice(workflow.indexOf('\n## Merging'));
    const wait = merging.indexOf('plan-overlap.mjs --wait');
    const take = merging.indexOf('merge-token.mjs take');
    const rebase = merging.indexOf('git rebase origin/main');
    const release = merging.indexOf('merge-token.mjs release');
    expect(wait).toBeGreaterThan(-1);
    expect(take).toBeGreaterThan(wait);
    expect(rebase).toBeGreaterThan(take);
    expect(release).toBeGreaterThan(rebase);
    expect(existsSync(resolve(here, '../scripts/merge-token.mjs'))).toBe(true);
  });

  it('release.md takes and gives back a hold', () => {
    const release = read('commands/release.md');
    expect(release).toContain('merge-token.mjs take --hold');
    expect(release).toContain('merge-token.mjs release --hold');
  });

  it('next.md mentions the merge token', () => {
    expect(read('commands/next.md')).toContain('merge token');
  });
});
