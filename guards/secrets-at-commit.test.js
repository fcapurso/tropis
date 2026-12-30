// Level: integration
/**
 * secrets-at-commit.sh with commit-secrets.mjs and git-calls.py (framework/DECISIONS.md,
 * FW-160): a commit that adds a value of an ignored .env file or a known kind of key is
 * refused, one that gives a text to something named password, secret or token is asked
 * about, and nothing said holds the value. Each case runs the hook on a throwaway
 * repository, with the payload Claude Code sends, before the command would run.
 *
 * Every secret here is made up, and built when the test runs: none stands whole in this
 * file, because the check itself would ask about it.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addTakes, commitTakes, envValues, holdsValue, namedTexts, secretTexts,
} from '../scripts/commit-secrets.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = resolve(here, '../scripts');
const HOOK = join(SCRIPTS, 'secrets-at-commit.sh');

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'secrets-at-commit-')));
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
const git = (dir, ...args) => {
  const r = spawnSync('git', args, { cwd: dir, env: ENV, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};
const put = (dir, files) => {
  for (const [file, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), body);
  }
};

const PASSWORD = ['correct', 'Horse', '42'].join('-');
const OTHER = ['blue', 'Kettle', '77'].join('-');
const KEY = ['AK', 'IA', 'Q3EGRT5YXWUK7NZB'].join('');
const sha = (value) => createHash('sha256').update(value).digest('hex');

/** A repository with one commit and an ignored .env file. */
function project(env = `DB_PASSWORD=${PASSWORD}\n`) {
  const dir = scratch();
  git(dir, 'init', '-q', '-b', 'main');
  put(dir, { '.gitignore': '.env\n.env.*\n!.env.example\nnode_modules/\n', 'a.txt': 'a\n', 'src/b.txt': 'b\n' });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'first');
  if (env !== null) put(dir, { '.env': env });
  return dir;
}

/** What the hook answers: `refused`, `asked` or `told` with its text, or `silent`. No answer may hold a secret. */
function run(dir, command, { hook = HOOK, env = ENV } = {}) {
  const r = spawnSync('bash', [hook], {
    cwd: dir, env, encoding: 'utf8', input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }),
  });
  if (r.error) throw r.error;
  for (const secret of [PASSWORD, OTHER, KEY]) {
    expect(r.stdout + r.stderr).not.toContain(secret);
    expect(r.stdout + r.stderr).not.toContain(sha(secret));
  }
  if (r.status === 2) {
    expect(r.stdout).toBe('');
    return { answer: 'refused', text: r.stderr };
  }
  expect(r.status).toBe(0);
  if (r.stdout === '') return { answer: 'silent', text: '' };
  const { hookEventName, permissionDecision, permissionDecisionReason, additionalContext } = JSON.parse(r.stdout).hookSpecificOutput;
  expect(hookEventName).toBe('PreToolUse');
  if (permissionDecision === undefined) return { answer: 'told', text: additionalContext };
  expect(permissionDecision).toBe('ask');
  return { answer: 'asked', text: permissionDecisionReason };
}
const answer = (...args) => run(...args).answer;

describe('a commit that adds a secret', () => {
  // covers integration: a-commit-that-adds-a-password-is-refused#1
  // covers integration: a-commit-that-adds-a-password-is-refused#3
  it('is refused for a value of the ignored .env file, naming the file and the line', () => {
    const dir = project();
    put(dir, { 'src/config.js': `// settings\nconnect('${PASSWORD}');\n` });
    git(dir, 'add', '-A');
    const { answer: said, text } = run(dir, 'git commit -m x');
    expect(said).toBe('refused');
    expect(text).toContain('This commit adds a secret, so it was not made:\n  src/config.js:2: a value from .env\n');
  });

  // covers integration: a-commit-that-adds-a-password-is-refused#1
  it('is refused for a known kind of key, with no .env file at all', () => {
    const dir = project(null);
    put(dir, { 'a.txt': `a\n${KEY}\n` });
    git(dir, 'add', '-A');
    expect(run(dir, 'git commit -m x').text).toContain('  a.txt:2: AWS access key\n');
  });

  it('names every one, and the plain commit beside it is silent', () => {
    const dir = project(`A_TOKEN=${PASSWORD}\nB_SECRET=${OTHER}\n`);
    put(dir, { 'a.txt': `${PASSWORD}\n${OTHER}\n` });
    expect(run(dir, 'git commit -am x').text).toContain('adds 2 secrets, so it was not made:\n  a.txt:1: a value from .env\n  a.txt:2: a value from .env\n');
    put(dir, { 'a.txt': 'ordinary\n' });
    expect(answer(dir, 'git commit -am x')).toBe('silent');
  });

  // covers integration: a-commit-that-adds-a-password-is-refused#1
  it.each([
    ['git add -A && git commit -m x'],
    ['git add new.txt && git commit -m x'],
    ['git add . ; git commit -m "$(cat <<\'EOF\'\nwords\n\nmore\nEOF\n)"'],
    ['git add src/../new.txt\ngit commit -qm x'],
    ['git add "$FILE" && git commit -m x'],
    ['git add $(ls) && git commit -m x'],
    ['git add n*.txt && git commit -m x'],
    ['cd src && git add ../new.txt && git commit -m x'],
    ['git -C src add .. && git -C src commit -m x'],
    ['cd "$HERE" && git add new.txt && git commit -m x'],
    ['bash <<EOF\ngit add -A\ngit commit -m x\nEOF'],
    ['if true; then git add -A; git commit -m x; fi'],
    ['git add {new,a}.txt && git commit -m x'],
    ['ls *.txt | xargs git add && git commit -m x'],
    ['find . -name "*.txt" -exec git add {} + ; git commit -m x'],
    ['git stage -A && git commit -m x'],
    ['git add -A && git commit -m "oops'],
    ["bash -c 'git add new.txt' && git commit -m x"],
    ["ls n*.txt | xargs -I{} sh -c 'git add {}' && git commit -m x"],
    ["# don't stage the rest\nls n*.txt | xargs git add\ngit commit -m 'x'"],
    ['bash <<EOF\ngit add a.txt; ls n*.txt | xargs git add\ngit commit -m x\nEOF'],
    ['git log -1 --format="last commit %h"; ls n*.txt | xargs git add; git commit -m "x"'],
    ['git -c user.name="A B" add a.txt; ls n*.txt | xargs git add; git commit -m x'],
    ['git \\\n  add a.txt; ls n*.txt | xargs git add; git commit -m x'],
    ['eval "git add new.txt"; git commit -m x'],
    ['/usr/bin/git add new.txt; git commit -m x'],
    ['git add new.txt\n\ngit commit -m x'],
    ['(cd src && ls); git add new.txt;\ngit commit -m x'],
    ['(cd src && git add ../new.txt)\n\ngit commit -m x 2>&1 | tail -3'],
    ['mkdir -p made; git -C made add ../new.txt; git commit -m x'],
    ['git add -A && git -c user.name=A -c user.email=a@example.com commit -m x'],
  ])('sees a new file staged by the same command: %s', (command) => {
    const dir = project();
    put(dir, { 'new.txt': `${PASSWORD}\n` });
    expect(run(dir, command).text).toContain('  new.txt:1: a value from .env\n');
  });

  it('sees a file whose name holds marks a shell leaves alone', () => {
    const dir = project();
    put(dir, { 'src/@a+b,c:d%e/é.txt': `${PASSWORD}\n` });
    expect(run(dir, 'git add src/@a+b,c:d%e/é.txt && git commit -m x').text).toContain('  src/@a+b,c:d%e/é.txt:1: a value from .env\n');
  });

  it.each([
    ['git commit -a -m x'], ['git commit -am x'], ['git commit --all -m x'], ['git commit a.txt -m x'],
    ['git commit -m x -- a.txt'], ['git commit -i a.txt -m x'], ['git add -u && git commit -m x'], ['git commit -p'],
    ['git commit -a --amend --no-edit'], ['git commit -qam "a -m b" --author "A B <a@example.com>"'],
  ])('sees a changed file the command takes: %s', (command) => {
    const dir = project();
    put(dir, { 'a.txt': `a\n${PASSWORD}\n` });
    expect(run(dir, command).text).toContain('  a.txt:2: a value from .env\n');
  });

  it('is not refused for a file the commit leaves out', () => {
    const dir = project();
    put(dir, { 'a.txt': `${PASSWORD}\n`, 'notes.txt': `${PASSWORD}\n`, 'src/b.txt': 'c\n' });
    git(dir, 'add', 'src/b.txt');
    expect(answer(dir, 'git commit -m x')).toBe('silent');
    expect(answer(dir, 'git add src && git commit -m x')).toBe('silent');
    for (const words of ['feat: add login', 'git add a.txt', 'docs: stage names']) {
      expect([words, answer(dir, `git commit -m "${words}"`)]).toEqual([words, 'silent']);
      expect([words, answer(dir, `git add src/b.txt && git commit -m "$(cat <<'EOF'\n${words}\nEOF\n)"`)]).toEqual([words, 'silent']);
    }
    for (const command of [
      'git remote add x y; git commit -m x',
      'echo "I ran git add already"; git commit -m x',
      "grep -rn 'git add' . ; git commit -m x",
      'MSG="explain git add"; git commit -m "$MSG"',
      'git commit -m x && echo --body "run git add first"',
    ]) expect([command, answer(dir, command)]).toEqual([command, 'silent']);
    expect(answer(dir, 'git add src/b.txt && git commit -m "$(cat <<\'EOF\'\na.txt\nEOF\n)"')).toBe('silent');
    expect(answer(dir, 'git commit -a -n -m x')).toBe('refused');
    put(dir, { 'a.txt': 'a\n' });
    expect(answer(dir, 'git add -u && git commit -m x')).toBe('silent');
    put(dir, { 'a.txt': `${PASSWORD}\n` });
    git(dir, 'add', 'a.txt');
    expect(answer(dir, 'git commit src/b.txt -m x')).toBe('silent');
    expect(answer(dir, 'git add src/b.txt && git commit -m x')).toBe('refused');
  });

  it('is not refused once the secret is taken out and the file staged again', () => {
    const dir = project();
    put(dir, { 'a.txt': `${PASSWORD}\n` });
    git(dir, 'add', '-A');
    put(dir, { 'a.txt': 'process.env.DB_PASSWORD\n' });
    expect(answer(dir, 'git commit -m x')).toBe('refused');
    for (const command of ['git commit -m "feat: add login"', 'for f in src/b.txt; do git add "$f"; done; git commit -m x', 'git commit -m "oops', 'cd "$(pwd)" && git commit -m x']) {
      expect([command, answer(dir, command)]).toEqual([command, 'refused']);
    }
    const entries = spawnSync(process.execPath, [join(SCRIPTS, 'commit-secrets.mjs'), 'entries'], { cwd: dir, env: ENV, encoding: 'utf8' });
    expect(entries.stdout).toContain('a.txt:1\n');
    expect(answer(dir, 'git add a.txt && git commit -m x')).toBe('silent');
    expect(answer(dir, 'git add -A && git commit -m x')).toBe('silent');
  });

  it('is refused for the ignored .env file itself, added by force', () => {
    const dir = project();
    expect(run(dir, 'git add -f .env && git commit -m x').text).toContain('  .env:1: a value from .env\n');
    git(dir, 'add', '-f', '.env');
    expect(answer(dir, 'git commit -m x')).toBe('refused');
  });

  it('is refused for the .env file when everything is added by force', () => {
    const dir = project();
    expect(run(dir, 'git add -fA && git commit -m x').text).toContain('  .env:1: a value from .env\n');
  });

  it('is refused for a staged file in a folder that a pattern of the shell does not reach', () => {
    const dir = project();
    put(dir, { 'src/c.txt': `${PASSWORD}\n` });
    git(dir, 'add', 'src/c.txt');
    put(dir, { 'src/c.txt': 'c\n' });
    expect(answer(dir, 'git add *.txt && git commit -m x')).toBe('refused');
  });

  it('names 20 of many, and says how many more', () => {
    const values = Array.from({ length: 25 }, (_, i) => ['blue', 'Kettle', 100 + i].join('-'));
    const dir = project(values.map((value, i) => `P${i}_PASSWORD=${value}\n`).join(''));
    put(dir, { 'a.txt': values.join('\n') });
    const { text } = run(dir, 'git commit -am x');
    expect(text).toContain('adds 25 secrets');
    expect(text).toContain('  a.txt:20: a value from .env\n  and 5 more\n');
  });

  it('is refused for a secret in its message', () => {
    const dir = project();
    expect(run(dir, `git commit --allow-empty -m "use ${PASSWORD}"`).text).toContain('  commit message:1: a value from .env\n');
    expect(run(dir, `git commit --allow-empty -m "$(cat <<'EOF'\nwords\n\n${KEY}\nEOF\n)"`).text).toContain('commit message:4: AWS access key');
    expect(answer(dir, `DB_PASSWORD=${PASSWORD} npm test && git commit --allow-empty -m x`)).toBe('silent');
    expect(answer(dir, `git commit --allow-empty -m "$(cat <<'EOF'\nit's "said" (so\nEOF\n)" && DB_PASSWORD=${PASSWORD} npm test`)).toBe('silent');
    for (const command of [
      `git commit --allow-empty -F - <<'EOF'\nwords\n${PASSWORD}\nEOF`, `cat <<'EOF' | git commit --allow-empty -F -\nwords\n${PASSWORD}\nEOF`,
      `bash <<'EOF'\ngit commit --allow-empty -m 'words\n${PASSWORD}'\nEOF`,
    ]) expect([command, run(dir, command).text]).toEqual([command, expect.stringContaining('commit message:2: a value from .env')]);
    spawnSync('mkfifo', [join(dir, 'src/pipe')]);
    expect(answer(dir, 'git commit --allow-empty -F src/pipe')).toBe('silent');
    put(dir, { 'src/message': `words\n${PASSWORD}\n` });
    const { text } = run(dir, 'git commit --allow-empty -F src/message');
    expect(text).toContain('  commit message:2: a value from .env\n');
    expect(text).not.toContain('entries');
  });

  it('is refused in a first commit, from a subfolder, and in a file read as binary', () => {
    const dir = scratch();
    git(dir, 'init', '-q', '-b', 'main');
    put(dir, { '.gitignore': '.env\n', '.env': `X_SECRET="${PASSWORD}"\n`, 'src/é.bin': `\0\n${PASSWORD}\n` });
    git(dir, 'add', '-A');
    expect(run(join(dir, 'src'), 'git commit -m x').text).toContain('  src/é.bin:2: a value from .env\n');
  });

  it('knows the .env files of the main checkout from a worktree, and of a subfolder', () => {
    const dir = project();
    put(dir, { 'src/.env.dev': `API_TOKEN=${OTHER}\n` });
    const tree = join(scratch(), 'tree');
    git(dir, 'worktree', 'add', '-q', tree, '-b', 'side');
    put(tree, { 'a.txt': `${PASSWORD}\n${OTHER}\n` });
    const { text } = run(dir, `cd ${tree} && git commit -am x`);
    expect(text).toContain('  a.txt:1: a value from .env\n  a.txt:2: a value from src/.env.dev\n');
    expect(answer(tree, 'git commit -am x')).toBe('refused');
    put(dir, { 'a.txt': `${KEY}x9\n`, '.gitignore': '.env\npriv/\n', 'priv/z/.env': `X_TOKEN=${KEY}x9\n` });
    expect(run(dir, 'git commit -am x').text).toContain('  a.txt:1: a value from priv/z/.env\n');
  });

  it('finds the folder the commit runs in, and says so when it cannot', () => {
    const dir = project(null);
    const other = project();
    put(other, { 'a.txt': `${PASSWORD}\n` });
    for (const command of [
      `cd ${other} || exit 1; git commit -am x`, `cd ${other} 2>/dev/null && git commit -am x`, `W=${other}\ncd "$W" && git commit -am x`,
      `W=${dirname(other)} && T=$W/${other.split('/').at(-1)}; git -C "\${T}" commit -am x`,
    ]) expect([command, answer(dir, command)]).toEqual([command, 'refused']);
    for (const command of [
      'cd "$(cat where)" && git commit -am x', `cd ${dirname(other)}/$(echo p) && git commit -m x`, `D=${dirname(other)}/\`echo p\`; cd $D && git commit -m x`,
      `git -C ${other}/$(echo) commit -am x`, 'cd "$NOWHERE" && git commit -m x',
    ]) expect([command, run(dir, command).text]).toEqual([command, expect.stringContaining('(the folder the commit runs in is not plain from the command)')]);
    expect(run(dir, 'cd nope; git commit -m x').text).toContain('no repository yet');
    put(dir, { 'a.js': `token = '${OTHER}9x9x9x'\n` });
    expect(run(dir, 'cd "$(pwd)" && git add -A && git commit -m x')).toEqual({ answer: 'asked', text: expect.stringContaining('Not all of this commit was searched') });
  });

  it('knows the session project\'s values in a commit to another repository', () => {
    const dir = project();
    const other = project(null);
    put(other, { 'a.txt': `${PASSWORD}\n` });
    expect(answer(dir, `git -C ${other} commit -am x`)).toBe('refused');
    expect(answer(other, 'git commit -am x')).toBe('silent');
    // The command the message gives prints the entry.
    const tree = join(scratch(), 'tree');
    git(dir, 'worktree', 'add', '-q', tree, '-b', 'side');
    put(tree, { 'a.txt': `${PASSWORD}\n` });
    put(dir, { 'src/b.txt': `${PASSWORD}\n` });
    for (const [cwd, commit] of [[dir, `git -C ${other} commit -am x`], [dir, `git -C ${tree} commit -am x`], [join(dir, 'src'), 'git commit -am x']]) {
      const [, command] = run(cwd, commit).text.match(/`([^`]+)` prints/);
      const r = spawnSync('bash', ['-c', command], { cwd, env: ENV, encoding: 'utf8' });
      expect([commit, r.stdout]).toEqual([commit, expect.stringContaining(sha(PASSWORD))]);
    }
  });

  it('counts what a merge adds itself, not what its other side holds', () => {
    const dir = project(null);
    git(dir, 'checkout', '-q', '-b', 'side');
    put(dir, { 'side.txt': `${PASSWORD}\n` });
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'side');
    git(dir, 'checkout', '-q', 'main');
    git(dir, 'merge', '-q', '--no-ff', '--no-commit', 'side');
    put(dir, { '.env': `DB_PASSWORD=${PASSWORD}\n` });
    expect(answer(dir, 'git commit -m merge')).toBe('silent');
    put(dir, { 'a.txt': `${PASSWORD}\n` });
    expect(run(dir, 'git add -A && git commit -m merge').text).toContain('adds a secret, so it was not made:\n  a.txt:1:');
  });
});

describe('an ordinary commit', () => {
  it.each([
    ['git status'], ['echo "git commit"'], ['git log --grep "git commit"'], ['git add -A'], ['git commit-tree x'],
  ])('is all the hook looks at: %s', (command) => {
    const dir = project();
    put(dir, { 'a.txt': `${PASSWORD}\n` });
    git(dir, 'add', '-A');
    expect(answer(dir, command)).toBe('silent');
  });

  it('is silent on an old secret nobody adds, and says when there is no repository to read', () => {
    expect(run(scratch(), 'git init && git add -A && git commit -m x').text).toContain('is no repository yet');
    const dir = project(null);
    put(dir, { 'a.txt': `one\n${PASSWORD}\nthree\n` });
    git(dir, 'commit', '-qam', 'old');
    put(dir, { '.env': `DB_PASSWORD=${PASSWORD}\n`, 'a.txt': `one\n${PASSWORD}\nfour\n` });
    expect(answer(dir, 'git commit -am x')).toBe('silent');
  });

  it('goes on, with the agent told, when the search cannot run', () => {
    const dir = project();
    put(dir, { 'a.txt': `${PASSWORD}\n` });
    const copy = scratch();
    for (const file of ['secrets-at-commit.sh', 'hook-reply.sh', 'command-at-position.py']) copyFileSync(join(SCRIPTS, file), join(copy, file));
    const { answer: said, text } = run(dir, 'git commit -am x', { hook: join(copy, 'secrets-at-commit.sh') });
    expect(said).toBe('told');
    expect(text).toContain('was not all searched for secrets (the search could not start)');
    for (const file of ['commit-secrets.mjs', 'known-keys.mjs']) copyFileSync(join(SCRIPTS, file), join(copy, file));
    expect(run(dir, 'git commit -am x', { hook: join(copy, 'secrets-at-commit.sh') }).text).toContain('(the command could not be read)');
  });
});

describe('a text named as a secret', () => {
  // covers integration: a-commit-that-adds-a-password-is-refused#2
  // covers integration: a-commit-that-adds-a-password-is-refused#3
  it('is asked about, naming the file and the line', () => {
    const dir = project(null);
    put(dir, { 'src/db.js': `const a = 1;\nconst dbPassword = '${PASSWORD}';\n` });
    const { answer: said, text } = run(dir, 'git add -A && git commit -m x');
    expect(said).toBe('asked');
    expect(text).toContain('something named password, secret or token:\n  src/db.js:2: text named as a secret\n');
  });

  it('is refused, not asked about, beside a real secret, and asked about once', () => {
    const dir = project();
    put(dir, { 'a.js': `const password = '${PASSWORD}';\nconst token = '${OTHER}9x9x9x';\n` });
    const { answer: said, text } = run(dir, 'git add -A && git commit -m x');
    expect(said).toBe('refused');
    expect(text).not.toContain('named as a secret');
    put(dir, { 'a.js': `const password = '${OTHER}';\n` });
    expect(answer(dir, 'git add -A && git commit -m x')).toBe('asked');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', 'the person said yes');
    put(dir, { 'a.js': `const password = '${OTHER}'; // local\n` });
    expect(answer(dir, 'git commit -am x')).toBe('silent');
  });

  // covers unit: a-commit-that-adds-a-password-is-refused#2
  it('is one under each such name, in code and in settings', () => {
    const digits = ['a8f3k2', 'm9q1'].join('');
    for (const [file, line, value] of [
      ['a.js', `const dbPassword = '${PASSWORD}';`, PASSWORD],
      ['a.ts', `password: string = "${PASSWORD}"`, PASSWORD],
      ['a.json', `  "client_secret": "${digits}",`, digits],
      ['a.js', `headers['x-api-token'] = \`${digits}\``, digits],
      ['a.py', `PASSWORD = "${['hunter', 'hunterhunter'].join('-')}"`, 'hunter-hunterhunter'],
      ['a.go', `passwd := "${PASSWORD}"`, PASSWORD],
      ['a.yml', `  password: ${PASSWORD}`, PASSWORD],
      ['a.properties', `db.pwd=${PASSWORD}`, PASSWORD],
      ['a.sh', `run --token=${digits} now`, digits],
      ['a.sh', `export AWS_SECRET_ACCESS_KEY=${digits}`, digits],
      ['a.js', `const secretKey = '${digits}';`, digits],
      ['a.js', `passwordProd: '${PASSWORD}'`, PASSWORD],
      ['a.js', `password1 = 'S3cr(e$x)99'`, 'S3cr(e$x)99'],
      ['a.xml', `<password>${PASSWORD}</password>`, PASSWORD],
    ]) expect([file, line, namedTexts(file, line)]).toEqual([file, line, [value]]);
  });

  it('is none for a reference, a label, a placeholder or a made-up value', () => {
    for (const [file, line] of [
      ['a.js', 'const password = process.env.DB_PASSWORD_2;'], ['a.js', 'password: `${secret1}`'],
      ['a.yml', 'token: ${{ secrets.DEPLOY_1 }}'], ['a.yml', 'password: $DB_PASS1'], ['a.yml', 'id-token: write'],
      ['a.yml', 'password: required'], ['a.js', "password: 'Enter your password 2'"], ['a.js', "password: 'Passwort'"],
      ['a.js', "token: 'keyword.operator'"], ['a.js', "token: 'space.200'"], ['a.js', "password: '#reset-password'"],
      ['a.js', "password: 'test-pass-1234'"], ['a.js', "secret: 'example-1234abcd'"], ['a.env.example', 'API_TOKEN=xxxxxxxx1'],
      ['a.env.example', 'DB_PASSWORD='], ['a.yml', 'secret: arn:aws:x:1:secret:db-1a2b3c'], ['a.yml', 'password_file: /run/secrets/db1'],
      ['a.js', "if (password === 'abc-1234-x') {"], ['a.js', 'const token = next(a1b2c3d4);'], ['a.ts', 'token: Token1234;'],
      ['a.js', "tokenCount = '12345678ab'"],
    ]) expect([line, namedTexts(file, line)]).toEqual([line, []]);
  });
});

describe('an allowed finding', () => {
  const allow = (dir, ...entries) => put(dir, { '.tropis/project.json': JSON.stringify({ allowedKeys: entries }) });

  // covers integration: a-commit-that-adds-a-password-is-refused#4
  it.each([
    ['AWS access key', KEY, `x ${KEY}\n`],
    ['value from an .env file', PASSWORD, `x ${PASSWORD}\n`],
    ['text named as a secret', OTHER, `password: ${OTHER}\n`],
  ])('is one value of one kind in one file: %s', (kind, value, body) => {
    const dir = project();
    put(dir, { 'a.txt': body });
    const command = 'git commit -am x';
    const entry = { file: 'a.txt', kind, sha256: sha(value), reason: 'made up' };
    expect(answer(dir, command)).not.toBe('silent');
    allow(dir, entry);
    expect(answer(dir, command)).toBe('silent');
    for (const wrong of [{ file: 'b.txt' }, { sha256: sha('x') }, { reason: '' }, { kind: 'GitHub token' }]) {
      allow(dir, { ...entry, ...wrong });
      expect(answer(dir, command)).not.toBe('silent');
    }
  });

  it('comes from the entries command, which the message names', () => {
    const dir = project();
    put(dir, { 'a.txt': `x ${PASSWORD}\n` });
    expect(run(dir, 'git commit -am x').text).toContain('node .tropis/scripts/commit-secrets.mjs entries');
    const said = () => spawnSync(process.execPath, [join(SCRIPTS, 'commit-secrets.mjs'), 'entries'], { cwd: dir, env: ENV, encoding: 'utf8' }).stdout;
    expect(said()).not.toContain(PASSWORD);
    const entry = JSON.parse(said().split('\n')[1]);
    expect(entry).toEqual({ file: 'a.txt', kind: 'value from an .env file', sha256: sha(PASSWORD), reason: '' });
    allow(dir, { ...entry, reason: 'made up' });
    expect(answer(dir, 'git commit -am x')).toBe('silent');
    expect(said()).toMatch(/^commit-secrets: nothing to allow/);
  });
});

describe('the values of an .env file', () => {
  it('are read as such files are written', () => {
    expect(envValues([
      '# A=1', 'A=one # said', 'export B="two words"', "C='#three'", 'D: four', 'E=', 'F="a\\"b\\$c"', 'G=x#y', 'H=five\r',
    ].join('\n'))).toEqual([
      { name: 'A', value: 'one' }, { name: 'B', value: 'two words' }, { name: 'C', value: '#three' }, { name: 'D', value: 'four' },
      { name: 'F', value: 'a"b$c' }, { name: 'G', value: 'x#y' }, { name: 'H', value: 'five' },
    ]);
    const line = 'q1w2e3r4t5y6u7i8o9p0';
    expect(envValues(`K="head\n${line}\ntail"\nL="${line}\\n${line}"\n`).map(({ value }) => value)).toEqual([line, line, line]);
  });

  it('count by their name and their form', () => {
    const texts = secretTexts;
    for (const name of ['DB_PASSWORD', 'db_pass', 'SESSION_SECRET', 'API_TOKEN', 'AWS_SECRET_ACCESS_KEY', 'PASSWORD_PROD', 'TOKEN2', 'PASSWORD_ROOT', 'TOKEN_GITHUB', 'SECRETS']) {
      expect([name, texts(name, PASSWORD)]).toEqual([name, [PASSWORD]]);
    }
    expect(texts('STRIPE_KEY', '12345678')).toEqual(['12345678']);
    for (const value of ['postgres', 'password', 'short1', 'changeme', 'your-key-here-1', '${DB_PASSWORD}', '-----BEGIN PRIVATE KEY-----']) {
      expect([value, texts('DB_PASSWORD', value)]).toEqual([value, []]);
    }
    for (const [name, value] of [
      ['SORT_KEY', 'created_at'], ['TOKEN_HEADER', 'Authorization'], ['PASSWORD_HASH', 'argon2id'], ['SSH_KEY', '~/.ssh/id_ed25519'],
      ['S3_KEY', 'uploads/images'], ['TOKEN_ISSUER', 'my-service'], ['API_TOKEN', '${VAULT_API_TOKEN}'],
    ]) expect([name, texts(name, value)]).toEqual([name, []]);
    const run12 = ['a1b2c3', 'd4e5f6'].join('');
    expect(texts('ANYTHING', run12)).toEqual([run12]);
    for (const value of ['eu-central-1', 'http://localhost:3000/api/v2', '/var/lib/data12345678', 'production', '3000', 'me@example.com']) {
      expect([value, texts('ANYTHING', value)]).toEqual([value, []]);
    }
    expect(texts('DATABASE_URL', `postgres://app:${PASSWORD}@db.example.com/x`)).toEqual([PASSWORD]);
    expect(texts('DATABASE_URL', 'postgres://postgres:postgres@localhost/x')).toEqual([]);
    expect(texts('DATABASE_URL', 'postgres://app:${DB_PASSWORD}@db/x')).toEqual([]);
    expect(texts('DATABASE_URL', `postgres://app:${PASSWORD}%2F@db/x`)).toEqual([`${PASSWORD}%2F`, `${PASSWORD}/`]);
    const hook = `https://chat.example.com/hook/${run12}${run12}`;
    expect(texts('CHAT_URL', hook)).toEqual([]);
    expect(texts('TOKEN_TTL', '86400000')).toEqual([]);
  });

  it('are found by themselves, not inside a longer word', () => {
    expect(holdsValue(`x="${PASSWORD}"`, PASSWORD)).toBe(true);
    expect(holdsValue(`"a\\n${PASSWORD}"`, PASSWORD)).toBe(true);
    expect(holdsValue(`x${PASSWORD}`, PASSWORD)).toBe(false);
    expect(holdsValue(`${PASSWORD}7 ${PASSWORD}`, PASSWORD)).toBe(true);
  });

  it('let be one that the last commit already holds, by itself', () => {
    const value = ['bucket', '2024region1'].join('');
    const dir = project(`BUCKET=${value}\n`);
    put(dir, { 'a.txt': `${value}\n` });
    expect(answer(dir, 'git commit -am x')).toBe('refused');
    git(dir, 'commit', '-qam', 'in');
    put(dir, { 'src/b.txt': `${value}\n` });
    expect(answer(dir, 'git commit -am x')).toBe('silent');
    put(dir, { 'a.txt': `x${value}\n` });
    git(dir, 'commit', '-qm', 'inside a longer word', 'a.txt');
    expect(answer(dir, 'git commit -am x')).toBe('refused');
  });

  it('let be one the last commit holds, whatever the person has git grep print', () => {
    const dir = project();
    put(dir, { 'a.txt': `${PASSWORD}\n` });
    git(dir, 'commit', '-qam', 'in');
    for (const name of ['grep.lineNumber', 'grep.column', 'grep.fullName']) git(dir, 'config', name, 'true');
    git(dir, 'config', 'color.ui', 'always');
    put(dir, { 'src/b.txt': `${PASSWORD}\n` });
    expect(answer(dir, 'git commit -am x')).toBe('silent');
  });

  it('let be one that is part of another the last commit holds', () => {
    const dir = project(`A_PASSWORD=${OTHER}\nB_PASSWORD=${OTHER}-more-9\n`);
    put(dir, { 'a.txt': `${OTHER}-more-9\n${OTHER}\n` });
    git(dir, 'commit', '-qam', 'in');
    put(dir, { 'src/b.txt': `${OTHER}-more-9\n${OTHER}\n` });
    expect(answer(dir, 'git commit -am x')).toBe('silent');
  });

  it('are not read from an .env file that is tracked', () => {
    const dir = project(null);
    put(dir, { '.env.example': `DB_PASSWORD=${PASSWORD}\n` });
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', 'x');
    put(dir, { 'a.txt': `${PASSWORD}\n` });
    expect(answer(dir, 'git commit -am x')).toBe('silent');
  });
});

describe('the words of a command', () => {
  it('say what git commit takes', () => {
    const takes = (...words) => commitTakes(words);
    expect(takes('-m', 'a.txt')).toMatchObject({ all: false, paths: [] });
    expect(takes('-ma', 'b.txt')).toMatchObject({ all: false, paths: ['b.txt'] });
    expect(takes('-Sabc', '-uall', '--message', 'x', '--author=A')).toMatchObject({ all: false, include: false, unsure: false, paths: [] });
    expect(takes('-m', 'x', '--', '-a')).toMatchObject({ all: false, paths: ['-a'] });
  });

  it('say what git add stages', () => {
    expect(addTakes(['-n', '.'])).toBeNull();
    expect(addTakes(['-fA', '--', '-x'])).toEqual({ unsure: false, force: true, all: true, tracked: false, paths: ['-x'] });
    expect(addTakes(['-p'])).toMatchObject({ unsure: true });
  });
});

describe('installed', () => {
  const template = JSON.parse(readFileSync(resolve(here, '../templates/settings.json'), 'utf8'));

  it('the hook is wired once, on Bash, with no if, and every part is on its list', () => {
    const wired = template.hooks.PreToolUse.flatMap((group) => group.hooks
      .filter((h) => h.command.includes('secrets-at-commit')).map((h) => ({ matcher: group.matcher, ...h })));
    expect(wired).toEqual([{ matcher: 'Bash', type: 'command', command: 'bash .tropis/hooks/secrets-at-commit.sh' }]);
    const list = (name) => readFileSync(join(SCRIPTS, name), 'utf8').split('\n');
    expect(list('installed-hooks.txt')).toEqual(expect.arrayContaining(['secrets-at-commit.sh', 'git-calls.py', 'command-at-position.py', 'hook-reply.sh']));
    expect(list('installed-scripts.txt')).toEqual(expect.arrayContaining(['commit-secrets.mjs', 'known-keys.mjs']));
  });

  it('it finds its script and its reader where an install puts them, and leaves no cache', () => {
    const dir = project();
    for (const [folder, listed] of [['hooks', 'installed-hooks.txt'], ['scripts', 'installed-scripts.txt']]) {
      mkdirSync(join(dir, '.tropis', folder), { recursive: true });
      for (const file of readFileSync(join(SCRIPTS, listed), 'utf8').split('\n').filter((name) => /^[\w-]+\.\w+$/.test(name))) {
        copyFileSync(join(SCRIPTS, file), join(dir, '.tropis', folder, file));
      }
    }
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', 'install');
    appendFileSync(join(dir, 'a.txt'), `${PASSWORD}\n`);
    const env = { ...ENV };
    delete env.PYTHONDONTWRITEBYTECODE;
    delete env.PYTHONPYCACHEPREFIX;
    expect(answer(dir, 'git commit -am x', { hook: join(dir, '.tropis/hooks/secrets-at-commit.sh'), env })).toBe('refused');
    expect(git(dir, 'status', '--porcelain', '-uall')).toBe('M a.txt');
  });
});
