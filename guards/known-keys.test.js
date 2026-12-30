// Level: integration
/**
 * known-keys.mjs (framework/DECISIONS.md, FW-157): new commits that add a recognisable key or
 * token hold the merge, unless the project allows that one finding with a reason, and no
 * output ever holds the value. The event cases run on throwaway repositories with a bare
 * origin.
 *
 * Every key here is made up, and built when the test runs: none stands whole in this file,
 * because a host that scans pushes would refuse it, and so would the check itself.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowedKeys, check, checkEvent, findKeys, KINDS, parseArgs } from '../scripts/known-keys.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(here, '../scripts/known-keys.mjs');

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), 'known-keys-'));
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
const commit = (dir, files, message = 'step') => {
  for (const [file, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), body);
  }
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', '--allow-empty', '-m', message]);
  return git(dir, ['rev-parse', 'HEAD']);
};

/** `count` characters of `alphabet`, always the same for one `seed`, and never a repeated one. */
function made(alphabet, count, seed = 'a') {
  let out = '';
  for (let i = 0; out.length < count; i += 1) {
    for (const byte of createHash('sha256').update(`${seed}${i}`).digest()) out += alphabet[byte % alphabet.length];
  }
  return out.slice(0, count);
}
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';
const HEX = `${DIGITS}abcdef`;
const LETTERS = `${UPPER}${UPPER.toLowerCase()}`;
const WORD = `${LETTERS}${DIGITS}`;
const BASE64 = `${WORD}+/`;
const join2 = (...parts) => parts.join('');
const sha = (value) => createHash('sha256').update(value).digest('hex');

const aws = (seed) => join2('AK', 'IA', made(`${UPPER}234567`, 16, seed));
const pat = (seed) => join2('gh', 'p_', made(WORD, 36, seed));

/** One made-up value of each kind, or several where a kind has several shapes. */
const SAMPLES = {
  'AWS access key': [aws(), join2('AS', 'IA', made(`${UPPER}234567`, 16))],
  'GitHub token': [
    pat(), ...['o', 'u', 'r', 's'].map((letter) => join2('gh', letter, '_', made(WORD, 36))),
    join2('gh', 's_', '123456_', made(WORD, 40), '.', made(WORD, 200), '.', made(WORD, 86)),
    join2('github', '_pat_', made(WORD, 22), '_', made(WORD, 59)),
  ],
  'GitLab token': [join2('gl', 'pat-', made(WORD, 20))],
  'Atlassian token': [join2('ATA', 'TT3', made(WORD, 186)), join2('ATC', 'TT3', made(WORD, 186))],
  'Slack token': [
    join2('xo', 'xb-', made(DIGITS, 12), '-', made(DIGITS, 12, 'b'), '-', made(WORD, 24)),
    join2('xa', 'pp-1-', made(UPPER, 11), '-', made(DIGITS, 13), '-', made(HEX, 64)),
  ],
  'Slack webhook': [join2('https://hooks.', 'slack.com/services/T', made(UPPER, 10), '/B', made(UPPER, 10, 'b'), '/', made(WORD, 24))],
  'Anthropic key': [join2('sk-', 'ant-api03-', made(WORD, 93), 'AA')],
  'OpenAI key': [
    join2('sk-', 'proj-', made(WORD, 74), 'T3Blbk', 'FJ', made(WORD, 74, 'b')),
    join2('sk-', made(WORD, 20), 'T3Blbk', 'FJ', made(WORD, 20, 'b')),
  ],
  'Google API key': [join2('AI', 'za', made(WORD, 35))],
  'Google client secret': [join2('GOC', 'SPX-', made(WORD, 28))],
  'Stripe live key': [join2('sk', '_live_', made(WORD, 24)), join2('rk', '_live_', made(WORD, 99))],
  'npm token': [join2('np', 'm_', made(WORD, 36))],
  'PyPI token': [join2('py', 'pi-AgEIcHlwaS5vcmc', made(WORD, 120))],
  'SendGrid key': [join2('S', 'G.', made(WORD, 22), '.', made(WORD, 43))],
  'Docker Hub token': [join2('dc', 'kr_pat_', made(WORD, 27))],
  'DigitalOcean token': [join2('do', 'p_v1_', made(HEX, 64))],
  'Shopify token': [join2('sh', 'pat_', made(HEX, 32))],
  'Hugging Face token': [join2('h', 'f_', made(LETTERS, 34))],
  'Databricks token': [join2('da', 'pi', made(HEX, 32))],
  'Linear key': [join2('lin', '_api_', made(WORD, 40))],
  'age secret key': [join2('AGE-SECRET-', 'KEY-1', made('QPZRY9X8GF2TVDW0S3JN54KHCE6MUA7L', 58))],
};

const HEADER = (type = '') => join2('-----BEGIN ', type, 'PRIVATE', ' KEY-----');
const FOOTER = (type = '') => join2('-----END ', type, 'PRIVATE', ' KEY-----');
const body = (seed) => made(BASE64, 640, seed).match(/.{1,64}/g);
const privateKey = (seed, type) => [HEADER(type), ...body(seed), FOOTER(type)].join('\n');

const text = (value) => value.split('\n').map((line, i) => ({ line: i + 1, text: line }));
const kindsIn = (value) => findKeys(text(value)).map((key) => key.kind);

describe('the kinds of key', () => {
  it('has a sample here for each', () => {
    expect(Object.keys(SAMPLES).sort()).toEqual(KINDS.map((kind) => kind.name).sort());
  });

  // covers unit: a-known-key-in-a-pull-request-holds-the-merge#1
  it.each(Object.entries(SAMPLES))('finds a %s, as an assignment, in quotes, in an address and after an escape', (name, values) => {
    for (const value of values) {
      for (const line of [`TOKEN=${value}`, `  "token": "${value}",`, `https://x:${value}@example.com/`, `a\\n${value}\\nb`, `\\u0022${value}\\u0022`, `\\x22${value}`, `key%3D${value}`, value]) {
        expect(findKeys(text(line))).toEqual([{ line: 1, kind: name, sha256: sha(value) }]);
      }
    }
  });

  it('takes one written out with a repeated letter for a placeholder', () => {
    for (const { name, fixed } of KINDS) {
      for (const value of SAMPLES[name]) {
        for (const filler of ['X', 'A', '0']) {
          expect(kindsIn(value.slice(0, fixed) + value.slice(fixed).replace(/[A-Za-z0-9]/g, filler))).toEqual([]);
        }
      }
    }
  });

  // covers unit: a-known-key-in-a-pull-request-holds-the-merge#1
  it('finds a private key in a file, indented, quoted line by line, and on one line of JSON', () => {
    for (const type of ['', 'RSA ', 'EC ', 'OPENSSH ', 'ENCRYPTED ']) {
      expect(kindsIn(privateKey('a', type))).toEqual(['private key']);
    }
    const lines = privateKey('a').split('\n');
    expect(kindsIn(lines.map((line) => `    ${line}`).join('\n'))).toEqual(['private key']);
    expect(kindsIn(lines.map((line) => `  '${line}\\n' +`).join('\n'))).toEqual(['private key']);
    expect(kindsIn(`{ "private_key": "${lines.join('\\n')}\\n" }`)).toEqual(['private key']);
    expect(kindsIn(`KEY="${HEADER()}${body('a').join('')}${FOOTER()}"`)).toEqual(['private key']);
    expect(kindsIn(`KEY=${lines.join(' ')}`)).toEqual(['private key']);
    expect(kindsIn(`KEY=${lines.join('\t')}`)).toEqual(['private key']);
    expect(kindsIn([HEADER('RSA '), 'Proc-Type: 4,ENCRYPTED', 'DEK-Info: AES-128-CBC,00', '', ...body('a')].join('\n'))).toEqual(['private key']);
    expect(kindsIn(lines.map((line) => `${line}\r`).join('\n'))).toEqual(['private key']);
  });

  it('gives a private key one SHA-256 however the file writes it, and another key another', () => {
    const [plain] = findKeys(text(privateKey('a')));
    const [json] = findKeys(text(JSON.stringify(privateKey('a'))));
    const [env] = findKeys(text(privateKey('a').replaceAll('\n', ' ')));
    const [other] = findKeys(text(privateKey('b')));
    expect(env.sha256).toBe(plain.sha256);
    expect(json.sha256).toBe(plain.sha256);
    expect(other.sha256).not.toBe(plain.sha256);
  });

  // covers unit: a-known-key-in-a-pull-request-holds-the-merge#1
  it('leaves ordinary text alone', () => {
    const ordinary = [
      'password = "correct horse battery staple"',
      `"integrity": "sha512-${made(BASE64, 86)}=="`,
      `commit ${made(HEX, 40)}`,
      `secret: ${made(WORD, 40)}`,
      join2('123e4567', '-e89b-12d3-a456-', '426614174000'),
      join2('AK', 'IAIOSFODNN7EXAMPLE'),
      join2('gh', 'p_', 'x'.repeat(36)),
      join2('gh', 'p_', '<your token>'),
      join2('gl', 'pat-', 'your-personal-access-token'),
      join2('gl', 'pat-', 'YOUR_PERSONAL_ACCESS_TOKEN'),
      join2('gl', 'pat-', 'your-personal-access-token-1'),
      join2('gh', 's_', 'token_for_the_deployment_of_version_2_in_production'),
      `${HEADER()} followed by somethingveryverylong and anotherveryverylongword of prose`,
      join2('https://hooks.', 'slack.com/services/T00000000/B00000000/', 'X'.repeat(24)),
      join2('sk', '_test_', made(WORD, 24)),
      `my${aws()}`,
      `${aws()}more`,
      'npm_config_registry=https://registry.npmjs.org/',
      `${HEADER()}\n...\n${FOOTER()}`,
      `if (text.startsWith('${HEADER()}')) return parsePrivateKeyFromPemFile(text);\nconst somethingElseEntirely = readTheWholeFile(path);`,
      HEADER(),
      join2('-----BEGIN ', 'PUBLIC KEY-----\n', body('a').join('\n')),
      join2('-----BEGIN ', 'CERTIFICATE-----\n', body('a').join('\n')),
    ];
    for (const value of ordinary) expect([value, kindsIn(value)]).toEqual([value, []]);
  });

  it('reads a long line in no time', () => {
    const long = `${'ghs_a_'.repeat(200000)} ${'sk-'.repeat(300000)}${HEADER()}${'a-_'.repeat(700000)}`;
    const before = Date.now();
    expect(kindsIn(long)).toEqual([]);
    expect(Date.now() - before).toBeLessThan(5000);
  });

  it('finds a key in a file written in UTF-16', () => {
    const wide = Buffer.from(`TOKEN=${pat()}\n`, 'utf16le').toString('latin1');
    expect(kindsIn(wide)).toEqual(['GitHub token']);
  });
});

/** A clone of a bare origin with one commit on main, and a branch checked out. */
function clone(files = { 'src/app.js': 'one\n' }) {
  const origin = scratch();
  git(origin, ['init', '-q', '--bare', '-b', 'main']);
  const dir = scratch();
  git(dir, ['clone', '-q', origin, '.']);
  git(dir, ['checkout', '-q', '-b', 'main']);
  commit(dir, files);
  git(dir, ['push', '-q', '-u', 'origin', 'main']);
  git(dir, ['checkout', '-q', '-b', 'work']);
  return { dir, origin };
}
const rev = (dir, name = 'HEAD') => git(dir, ['rev-parse', name]);

const run = (dir, name, event) => {
  const path = join(scratch(), 'event.json');
  writeFileSync(path, JSON.stringify({ repository: { default_branch: 'main' }, ...event }));
  return checkEvent(dir, { GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: name, GITHUB_EVENT_PATH: path });
};
const pullRequest = (dir, { base = rev(dir, 'origin/main'), head = rev(dir) } = {}) => (
  run(dir, 'pull_request', { pull_request: { base: { sha: base }, head: { sha: head } } }));
const said = ({ lines }) => lines.join('\n');

describe('a pull request', () => {
  // covers integration: a-known-key-in-a-pull-request-holds-the-merge#1
  // covers integration: a-known-key-in-a-pull-request-holds-the-merge#6
  it('is held for a key it adds, naming the file, the line, the commit and the kind and never the value', async () => {
    const { dir } = clone();
    const key = pat();
    const at = commit(dir, { 'src/config.js': `one\ntwo\nconst t = '${key}';\n` });
    const result = await pullRequest(dir);
    expect(result.exit).toBe(1);
    expect(said(result)).toContain("this pull request's commits add a recognisable key:");
    expect(result.lines).toContain(`  src/config.js:3: GitHub token (commit ${at.slice(0, 7)})`);
    expect(said(result)).not.toContain(key.slice(4));
    expect(said(result)).not.toContain('const t');
  });

  it('passes without one, and says so', async () => {
    const { dir } = clone();
    commit(dir, { 'src/app.js': 'two\n' });
    expect(await pullRequest(dir)).toEqual({ lines: ["known-keys: this pull request's commits add no recognisable key"], exit: 0 });
  });

  it('is held for a key that a later commit took out again', async () => {
    const { dir } = clone();
    commit(dir, { 'a.txt': `${aws()}\n` });
    commit(dir, { 'a.txt': 'gone\n' });
    const result = await pullRequest(dir);
    expect(result.exit).toBe(1);
    expect(said(result)).toContain('a.txt:1: AWS access key');
  });

  it('is held for a key in a commit message', async () => {
    const { dir } = clone();
    commit(dir, { 'a.txt': 'x\n' }, `Fix sign-in\n\nIt works with ${pat()}`);
    const result = await pullRequest(dir);
    expect(result.exit).toBe(1);
    expect(said(result)).toContain('commit message:3: GitHub token');
  });

  // covers integration: a-known-key-in-a-pull-request-holds-the-merge#2
  it('is not held for a key already on the main branch, also when it edits, renames or merges beside it', async () => {
    const lines = Array.from({ length: 12 }, (_, i) => `line ${i}`);
    const old = [...lines, aws(), privateKey('a'), ...lines].join('\n');
    const { dir } = clone({ 'src/app.js': 'one\n', 'old.txt': old });
    commit(dir, { 'old.txt': old.replace('line 11', 'line eleven') });
    git(dir, ['mv', 'old.txt', 'moved.txt']);
    commit(dir, {});
    const branch = rev(dir);
    git(dir, ['checkout', '-q', 'main']);
    const base = rev(dir);
    commit(dir, { 'late.txt': `${pat('late')}\n` });
    git(dir, ['push', '-q', 'origin', 'main']);
    git(dir, ['checkout', '-q', 'work']);
    git(dir, ['merge', '-q', '--no-edit', 'main']);
    expect(rev(dir)).not.toBe(branch);
    // The event still names the older base: the main branch's own commits are not this pull request's.
    expect((await pullRequest(dir, { base })).lines).toEqual(["known-keys: this pull request's commits add no recognisable key"]);
  });

  it('is held for a key written while resolving a merge, and not for one that came in with it', async () => {
    const { dir } = clone({ 'a.txt': 'one\n' });
    commit(dir, { 'a.txt': 'work\n' });
    git(dir, ['checkout', '-q', 'main']);
    commit(dir, { 'a.txt': `${aws('main')}\nmain\n` });
    git(dir, ['push', '-q', 'origin', 'main']);
    git(dir, ['checkout', '-q', 'work']);
    spawnSync('git', ['merge', '-q', 'main'], { cwd: dir, env: ENV });
    const at = commit(dir, { 'a.txt': `${aws('main')}\nboth\n${aws('mine')}\n` });
    const result = await pullRequest(dir);
    expect(result.lines.filter((line) => line.includes('(commit'))).toEqual([`  a.txt:3: AWS access key (commit ${at.slice(0, 7)})`]);
  });

  it('is held for a private key put in place of an older one', async () => {
    const { dir } = clone({ 'key.pem': privateKey('old') });
    commit(dir, { 'key.pem': privateKey('new') });
    expect(said(await pullRequest(dir))).toContain('key.pem:1: private key');
  });

  // covers integration: a-known-key-in-a-pull-request-holds-the-merge#2
  it('is not held for an old private key when only the line after its key material changes', async () => {
    const file = (end) => [`const key = '${HEADER()}\\n' +`, `  '${body('a')[0]}\\n' +`, `  '${FOOTER()}\\n'${end}`, ''].join('\n');
    const { dir } = clone({ 'k.js': file(';') });
    commit(dir, { 'k.js': file('.trim();') });
    expect((await pullRequest(dir)).exit).toBe(0);
  });

  it('reads a file whose lines look like a diff, one marked binary, and one with an odd name', async () => {
    const { dir } = clone({ 'a.sql': '-- a/x\n-- b\nkeep\n' });
    commit(dir, {
      '.gitattributes': '*.lock -diff\n*.bin binary\n',
      'a.sql': `++ b/other\n@@ -1 +1 @@\nkeep\n${aws('sql')}\n`,
      'deps.lock': `${aws('lock')}\n`,
      'x.bin': Buffer.concat([Buffer.from([0, 1, 2, 10]), Buffer.from(aws('bin')), Buffer.from([0])]),
      'dir é/a "b".txt': `${aws('name')}\n`,
    });
    const result = await pullRequest(dir);
    expect(result.lines.filter((line) => line.includes('(commit')).map((line) => line.replace(/ \(commit.*/, '')).sort()).toEqual([
      '  a.sql:4: AWS access key',
      '  deps.lock:1: AWS access key',
      '  dir é/a "b".txt:1: AWS access key',
      '  x.bin:2: AWS access key',
    ]);
  });

  it('ignores the git settings of the machine', async () => {
    const { dir } = clone();
    for (const [name, value] of [['diff.noprefix', 'true'], ['diff.external', 'false'], ['color.ui', 'always'], ['diff.context', '0'], ['log.showSignature', 'true']]) {
      git(dir, ['config', name, value]);
    }
    commit(dir, { 'b/a.txt': `${aws()}\n` });
    expect(said(await pullRequest(dir))).toContain('  b/a.txt:1: AWS access key');
  });

  it('deepens a shallow checkout, and fails when the commits cannot be read', async () => {
    const { dir, origin } = clone();
    const base = rev(dir);
    commit(dir, { 'a.txt': `${aws()}\n` });
    commit(dir, { 'a.txt': 'gone\n' });
    git(dir, ['push', '-q', 'origin', 'work']);
    const head = rev(dir);
    const shallow = scratch();
    git(shallow, ['clone', '-q', '--depth', '1', '--branch', 'work', `file://${origin}`, '.']);
    const event = { base, head };
    git(shallow, ['remote', 'set-url', 'origin', join(origin, 'gone')]);
    const unread = await pullRequest(shallow, event);
    expect(unread).toEqual({ lines: ['known-keys: the new commits could not be searched: the checkout is shallow and could not be deepened: check out with fetch-depth 0'], exit: 2 });
    git(shallow, ['remote', 'set-url', 'origin', `file://${origin}`]);
    const read = await pullRequest(shallow, event);
    expect(read.exit).toBe(1);
    expect(said(read)).toContain('a.txt:1: AWS access key');
    const unknown = await pullRequest(dir, { base: 'f'.repeat(40), head });
    expect(unknown).toEqual({ lines: ['known-keys: the new commits could not be searched: the checkout has no base commit and origin did not give it'], exit: 2 });
  });
});

describe('other events', () => {
  // covers integration: a-known-key-in-a-pull-request-holds-the-merge#4
  it('searches the commits a push brings, and no older one', async () => {
    const { dir } = clone();
    git(dir, ['checkout', '-q', 'main']);
    const before = commit(dir, { 'old.txt': `${aws('old')}\n` });
    commit(dir, { 'a.txt': `${aws('new')}\n` });
    const after = commit(dir, { 'b.txt': 'b\n' });
    git(dir, ['push', '-q', 'origin', 'main']);
    const held = await run(dir, 'push', { before, after });
    expect(held.exit).toBe(1);
    expect(said(held)).toContain('the pushed commits add a recognisable key:\n  a.txt:1:');
    expect(said(held)).not.toContain('old.txt');
    const next = commit(dir, { 'c.txt': 'c\n' });
    expect((await run(dir, 'push', { before: after, after: next })).exit).toBe(0);
  });

  it('searches the last commit of a push that does not say what was there before', async () => {
    const { dir } = clone();
    const after = commit(dir, { 'a.txt': `${aws()}\n` });
    for (const before of ['0'.repeat(40), 'e'.repeat(40)]) {
      const result = await run(dir, 'push', { before, after });
      expect(result.exit).toBe(1);
      expect(said(result)).toContain('only the last was searched');
    }
  });

  it('searches a merge group, and nothing on a deleted branch or an event with no commits', async () => {
    const { dir } = clone();
    const base = rev(dir);
    const head = commit(dir, { 'a.txt': `${aws()}\n` });
    expect((await run(dir, 'merge_group', { merge_group: { base_sha: base, head_sha: head } })).exit).toBe(1);
    expect(await run(dir, 'push', { before: base, after: '0'.repeat(40) })).toMatchObject({ exit: 0 });
    expect(await run(dir, 'workflow_dispatch', {})).toEqual({ lines: ['known-keys: a workflow_dispatch event brings no new commits, so none are searched'], exit: 0 });
  });

  it('says nothing outside GitHub Actions, and fails in it without an event file', async () => {
    const { dir } = clone();
    expect(await checkEvent(dir, {})).toEqual({ lines: [], exit: 0 });
    expect((await checkEvent(dir, { GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'pull_request' })).exit).toBe(2);
  });
});

describe('an allowed finding', () => {
  const settings = (entries) => `${JSON.stringify({ name: 'X', allowedKeys: entries })}\n`;
  const entry = (more = {}) => ({ file: 'a.txt', kind: 'AWS access key', sha256: sha(aws()), reason: 'made up, for a test', ...more });

  // covers integration: a-known-key-in-a-pull-request-holds-the-merge#5
  it('passes once the pull request carries the entry the message gave, with a reason', async () => {
    const { dir } = clone({ '.tropis/project.json': '{"name":"X"}\n' });
    commit(dir, { 'a.txt': `${aws()}\n` });
    const held = await pullRequest(dir);
    const given = JSON.parse(held.lines.at(-1));
    expect(given).toEqual(entry({ reason: '' }));
    commit(dir, { '.tropis/project.json': settings([{ ...given, reason: 'made up, for a test' }]) });
    expect(await pullRequest(dir)).toEqual({ lines: ["known-keys: this pull request's commits add no recognisable key, apart from 1 the project allows"], exit: 0 });
    // Read from the commit, not from the files lying in the checkout.
    writeFileSync(join(dir, '.tropis/project.json'), '{}');
    expect((await pullRequest(dir)).exit).toBe(0);
  });

  // covers integration: a-known-key-in-a-pull-request-holds-the-merge#5
  it('covers neither another value, nor another file, nor another kind', async () => {
    const { dir } = clone({ '.tropis/project.json': settings([entry()]) });
    commit(dir, { 'a.txt': `x\n${aws()} ${aws('other')} ${pat()}\n`, 'b.txt': `${aws()}\n` });
    const result = await pullRequest(dir);
    expect(result.lines.filter((line) => line.includes('(commit')).map((line) => line.replace(/ \(commit.*/, '')).sort()).toEqual([
      '  a.txt:2: AWS access key', '  a.txt:2: GitHub token', '  b.txt:1: AWS access key',
    ]);
  });

  // covers unit: a-known-key-in-a-pull-request-holds-the-merge#5
  it('is refused when it could cover more than one finding or gives no reason', () => {
    const faults = (entries) => allowedKeys(settings(entries)).faults.map((fault) => fault.replace(/^.*entry 1 /, ''));
    expect(faults([entry()])).toEqual([]);
    // What the commit hook alone finds is allowed in the same list (FW-160).
    expect(faults([entry({ kind: 'value from an .env file' })])).toEqual([]);
    expect(faults([entry({ kind: 'text named as a secret' })])).toEqual([]);
    expect(faults([{ file: 'a.txt', kind: 'AWS access key', reason: 'x' }])).toEqual(['has no sha256']);
    expect(faults([{ kind: 'AWS access key', sha256: sha('x') }])).toEqual(['has no file, no reason']);
    expect(faults([entry({ sha256: '*' })])).toEqual(['needs the whole SHA-256 of one key, as the finding gives it']);
    expect(faults([entry({ kind: '*' })])).toEqual(['names no known kind of key']);
    expect(faults([entry({ reason: '  ' })])).toEqual(['has no reason']);
    expect(faults([entry({ reason: '...' })])).toEqual(['gives no reason in words']);
    expect(faults([entry({ folder: 'tests/' })])).toEqual(['may hold only file, kind, sha256, reason']);
    expect(faults(['a.txt'])).toEqual(['is not an object']);
    expect(allowedKeys(settings({ 'tests/': true })).faults).toEqual(['"allowedKeys" in .tropis/project.json must be a list']);
    expect(allowedKeys('{ "allowedKeys": [').faults).toHaveLength(1);
    expect(allowedKeys(null)).toEqual({ allowed: [], faults: [] });
    expect(allowedKeys('{"name":"X"}')).toEqual({ allowed: [], faults: [] });
  });

  it('does not match a file by pattern, and a wrong list fails a clean pull request', async () => {
    const { dir } = clone({ '.tropis/project.json': settings([entry({ file: '*.txt' })]) });
    commit(dir, { 'a.txt': `${aws()}\n` });
    expect((await pullRequest(dir)).exit).toBe(1);
    const { dir: clean } = clone();
    commit(clean, { '.tropis/project.json': settings([entry({ sha256: '' })]) });
    expect(await pullRequest(clean)).toEqual({ lines: ['known-keys: "allowedKeys" in .tropis/project.json: entry 1 has no sha256'], exit: 1 });
  });
});

describe('the command', () => {
  it('reads its options', () => {
    expect(parseArgs(['check'])).toEqual({ base: 'origin/main', head: 'HEAD' });
    expect(parseArgs(['check', '--base', 'a', '--head', 'b'])).toEqual({ base: 'a', head: 'b' });
    for (const wrong of [[], ['look'], ['check', '--base'], ['check', '--all', 'x'], ['check', '--base', '--head']]) expect(parseArgs(wrong)).toBeNull();
  });

  // covers integration: a-known-key-in-a-pull-request-holds-the-merge#6
  it('says before a push what the pipeline will say, and never the value on either stream', () => {
    const { dir } = clone();
    const command = () => spawnSync(process.execPath, [SCRIPT, 'check'], { cwd: dir, env: ENV, encoding: 'utf8' });
    commit(dir, { 'a.txt': 'a\n' });
    expect(command()).toMatchObject({ status: 0, stderr: '', stdout: 'known-keys: the commits of HEAD that origin/main does not hold add no recognisable key\n' });
    commit(dir, { 'k.pem': privateKey('a'), 'a.txt': `${aws()}\n` });
    const held = command();
    expect(held.status).toBe(1);
    expect(held.stderr).toContain('add 2 recognisable keys:');
    for (const part of [aws().slice(4), ...body('a')]) expect(held.stdout + held.stderr).not.toContain(part);
  });

  it('names no text when git cannot read the commits', async () => {
    const { dir } = clone();
    const result = await check(dir, { revisions: ['HEAD', '^nowhere'], head: 'HEAD', what: 'the commits' });
    expect(result).toEqual({ lines: ['known-keys: the commits could not be searched: git log exited 128'], exit: 2 });
  });
});
