// Level: unit
/**
 * Tests `pipeline.mjs run-own`, through scripts/own-tests.mjs: a command of a project's own
 * workflow, in a throwaway git repository that has the scripts and no installed package. The
 * example job of the operator guide is read from the guide and its step run as it is written.
 * Not installed. Every secret here is made up. What a secret looks like is the business of
 * evidence-check.test.js and log-filter.test.js.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { secretsProblems } from '../scripts/stage-secrets.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const scripts = resolve(here, '../scripts');
const guide = readFileSync(resolve(here, '../templates/README.md'), 'utf8');
const made = [];
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const PASSWORD = 'made-Up&Pass9';
const EMAIL = 'robin@example.com';
const STEP = { APP_PASSWORD: PASSWORD, APP_EMAIL: EMAIL };
const INSTALLED = ['pipeline.mjs', 'stage-secrets.mjs', 'evidence-check.mjs', 'find-secrets.mjs', 'read-archive.mjs', 'known-keys.mjs', 'picture-lists.mjs', 'log-filter.mjs', 'own-tests.mjs'];
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 7)]);

/** Runs `run-own` in a new repository, or `shell`, a step's own text. `tests` is the script tests.sh. */
function runOwn(args, {
  tests = '', files = {}, settings, env = STEP, ci = true, shell, bin = {},
} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'own-tests-'));
  made.push(root);
  spawnSync('git', ['init', '-q', root]);
  const put = (path, content, mode) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content, { mode });
  };
  mkdirSync(join(root, '.tropis/scripts'), { recursive: true });
  for (const name of INSTALLED) copyFileSync(join(scripts, name), join(root, '.tropis/scripts', name));
  if (settings) put('.tropis/project.json', JSON.stringify({ evidence: settings }));
  put('tests.sh', tests);
  for (const [path, content] of Object.entries(files)) put(path, content);
  for (const [name, text] of Object.entries(bin)) put(`bin/${name}`, text, 0o755);
  const clean = { ...process.env };
  for (const name of ['CI', 'GITHUB_ACTIONS', 'GITHUB_ENV', 'TROPIS_SECRETS', 'TROPIS_SECRET_NAMES', 'NODE_PATH', 'NODE_OPTIONS']) delete clean[name];
  const [command, words] = shell === undefined
    ? [process.execPath, ['.tropis/scripts/pipeline.mjs', 'run-own', ...args]] : ['bash', ['-e', '-c', shell]];
  const said = spawnSync(command, words, {
    cwd: root,
    encoding: 'utf8',
    timeout: 60000,
    env: {
      ...clean,
      ...(ci ? { CI: 'true' } : {}),
      PATH: `${join(root, 'bin')}:${process.env.PATH}`,
      GITHUB_OUTPUT: join(root, 'output.txt'),
      GITHUB_STEP_SUMMARY: join(root, 'summary.md'),
      ...env,
    },
  });
  const read = (path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : '');
  return {
    status: said.status,
    said: `${said.stdout}${said.stderr}${read('summary.md')}`,
    checked: /^evidence=checked$/m.test(read('output.txt')),
    ran: existsSync(join(root, 'ran.txt')),
    read,
    left: (folder = 'results') => (existsSync(join(root, folder)) ? readdirSync(join(root, folder), { recursive: true }).map(String).sort() : null),
  };
}
const NAMED = ['--secrets', 'APP_PASSWORD,APP_EMAIL', '--upload', 'results'];
const SCRIPT = ['--', 'bash', 'tests.sh'];
const outcome = ({ status, checked, left }) => ({ status, checked, left: left() });

describe('one command for the log and what is uploaded', () => {
  // covers unit: own-workflows-can-run-the-same-secret-checks#1
  // covers unit: own-workflows-can-run-the-same-secret-checks#4
  it('cleans what the tests print, on both outputs and the summary, and keeps clean results', () => {
    const result = runOwn([...NAMED, ...SCRIPT], {
      tests: 'echo "signed in with $APP_PASSWORD"; echo "cookie: sid=Zq8madeUpSession" >&2; echo "with $APP_PASSWORD" >> "$GITHUB_STEP_SUMMARY"; mkdir results; echo "3 passed" > results/list.txt',
    });
    expect(outcome(result)).toEqual({ status: 0, checked: true, left: ['list.txt'] });
    expect(result.said).toContain('signed in with [removed]');
    expect(result.read('summary.md')).toContain('with [removed]');
    for (const value of [PASSWORD, 'Zq8madeUpSession']) expect(result.said).not.toContain(value);
  });

  // covers unit: own-workflows-can-run-the-same-secret-checks#1
  // covers unit: own-workflows-can-run-the-same-secret-checks#2
  it('stops the upload of every named folder when one holds a secret, and fails without its value', () => {
    const result = runOwn(['--secrets', 'APP_PASSWORD', '--upload', 'results', '--upload', './more/', ...SCRIPT], {
      tests: 'mkdir results more; printf %s "$APP_PASSWORD" | base64 > results/a.txt; echo ok > more/b.txt',
    });
    expect(outcome(result)).toEqual({ status: 1, checked: false, left: null });
    expect(result.left('more')).toBeNull();
    expect(result.said).toContain('results/a.txt holds');
    expect(result.said).toContain('nothing the command left is uploaded, and the step fails');
    expect(result.said).not.toContain(PASSWORD);
  });

  // covers unit: own-workflows-can-run-the-same-secret-checks#1
  it('follows the settings of a stage: names that are no password, recordings and listed pictures', () => {
    const listed = JSON.stringify({ version: 1, helper: 'x', pictures: [{ path: 'results/a.png', sha256: createHash('sha256').update(PNG).digest('hex') }] });
    const files = {
      'results/who.txt': `user ${EMAIL}\n`,
      'results/a.png': PNG,
      'results/b.png': Buffer.concat([PNG, Buffer.from([1])]),
      'results/safe-pictures-1.json': listed,
      'results/net.har': JSON.stringify({ log: { version: '1.2', creator: { name: 'x' }, entries: [] } }),
    };
    const result = runOwn([...NAMED, '--', 'true'], { files, settings: { notPasswords: ['*_EMAIL'], onlyListedPictures: true } });
    expect(outcome(result)).toEqual({ status: 0, checked: true, left: ['a.png', 'safe-pictures-1.json', 'who.txt'] });
    expect(runOwn([...NAMED, '--', 'true'], { files }).status).toBe(1);
  });

  it('reads a folder named coverage, or one inside it, as a coverage report', () => {
    const files = { 'coverage/page.html': '<script>const cookie = "Cookie: sid=Zq8madeUpSession"</script>', 'coverage/icon.gif': 'GIF89a..' };
    const given = { files, settings: { onlyListedPictures: true } };
    expect(runOwn(['--secrets', 'none', '--upload', 'coverage', '--', 'true'], given).left('coverage')).toEqual(['icon.gif', 'page.html']);
  });
});

describe('the exit status and what an upload waits for', () => {
  // covers unit: own-workflows-can-run-the-same-secret-checks#2
  it('are the command\'s own status and checked, for failed tests with clean results', () => {
    const result = runOwn([...NAMED, ...SCRIPT], { tests: 'mkdir results; echo "1 failed" > results/list.txt; exit 7' });
    expect(outcome(result)).toEqual({ status: 7, checked: true, left: ['list.txt'] });
  });

  // covers unit: own-workflows-can-run-the-same-secret-checks#2
  it('are the command\'s status and not checked, for failed tests that left a secret', () => {
    expect(outcome(runOwn([...NAMED, ...SCRIPT], { tests: 'mkdir results; echo "$APP_PASSWORD" > results/a.txt; exit 7' })))
      .toEqual({ status: 7, checked: false, left: null });
  });

  // covers unit: own-workflows-can-run-the-same-secret-checks#2
  it('are 0 and not checked when a named folder is not there, saying so, or when none was named', () => {
    const slip = runOwn(['--secrets', 'APP_PASSWORD', '--upload', 'result', ...SCRIPT], { tests: 'mkdir results; echo "$APP_PASSWORD" > results/a.txt' });
    expect(outcome(slip)).toEqual({ status: 0, checked: false, left: ['a.txt'] });
    expect(slip.said).toContain('the command left no result/');
    const one = runOwn([...NAMED, '--upload', 'coverage', ...SCRIPT], { tests: 'mkdir results; echo ok > results/a.txt' });
    expect(outcome(one)).toEqual({ status: 0, checked: true, left: ['a.txt'] });
    expect(one.said).toContain('the command left no coverage/');
    expect(outcome(runOwn(['--secrets', 'none', ...SCRIPT], { tests: 'mkdir results; echo x > results/a.txt' })))
      .toEqual({ status: 0, checked: false, left: ['a.txt'] });
  });

  it('are 1 and not checked for a file where a folder was named, and for a command that does not exist', () => {
    const result = runOwn([...NAMED, ...SCRIPT], { tests: 'echo x > results' });
    expect([result.status, result.checked]).toEqual([1, false]);
    expect(result.said).toContain('results is a file');
    expect(runOwn([...NAMED, '--', 'no-such-command']).status).toBe(1);
  });

  it('are 1 and not checked for a folder that a link leads out of the project, which stays as it is', () => {
    const elsewhere = mkdtempSync(join(tmpdir(), 'own-tests-elsewhere-'));
    made.push(elsewhere);
    mkdirSync(join(elsewhere, 'results'));
    writeFileSync(join(elsewhere, 'results/a.txt'), PASSWORD);
    const result = runOwn(['--secrets', 'APP_PASSWORD', '--upload', 'out/results', '--', 'ln', '-s', elsewhere, 'out']);
    expect([result.status, result.checked]).toEqual([1, false]);
    expect(readFileSync(join(elsewhere, 'results/a.txt'), 'utf8')).toBe(PASSWORD);
    // A folder that is itself a link is searched, and only the link goes.
    const link = runOwn([...NAMED, '--', 'ln', '-s', join(elsewhere, 'results'), 'results']);
    expect(outcome(link)).toEqual({ status: 1, checked: false, left: null });
    expect(readFileSync(join(elsewhere, 'results/a.txt'), 'utf8')).toBe(PASSWORD);
  });

  it.each([
    ['the project itself', '.', 'link'],
    ['its history', '.', 'link/.git'],
    ['the installed scripts', '.tropis', 'link/scripts'],
  ])('are 1 and not checked for a link to %s, which stays as it is', (_, to, folder) => {
    const result = runOwn(['--secrets', 'none', '--upload', folder, '--', 'ln', '-s', to, 'link']);
    expect([result.status, result.checked]).toEqual([1, false]);
    expect(result.said).toContain('leads through a link');
    expect(result.left('.git')).toContain('HEAD');
    expect(result.left('.tropis/scripts')).toEqual([...INSTALLED].sort());
  });

  it('outside CI nothing is moved or removed, and a name without a variable stops nothing', () => {
    const result = runOwn([...NAMED, ...SCRIPT], { ci: false, env: { APP_PASSWORD: PASSWORD }, tests: 'mkdir results; echo "$APP_PASSWORD" > results/a.txt' });
    expect(outcome(result)).toEqual({ status: 1, checked: false, left: ['a.txt'] });
  });
});

describe('the names of the secrets', () => {
  const tests = 'echo "names=$TROPIS_SECRET_NAMES"';
  // covers unit: own-workflows-can-run-the-same-secret-checks#3
  it('reach the command in TROPIS_SECRET_NAMES, without one marked as no password or one with no value', () => {
    const names = (given) => /^names=(.*)$/m.exec(runOwn(['--secrets', 'APP_PASSWORD, APP_EMAIL,APP_TOKEN', ...SCRIPT], { tests, ...given }).said)[1];
    const env = { ...STEP, APP_TOKEN: '', TROPIS_SECRET_NAMES: 'FROM_BEFORE' };
    expect(names({ env })).toBe('APP_PASSWORD,APP_EMAIL');
    expect(names({ env, settings: { notPasswords: ['*_EMAIL'] } })).toBe('APP_PASSWORD');
    expect(names({ env: { APP_PASSWORD: '', APP_EMAIL: '', APP_TOKEN: '' } })).toBe('');
  });

  it('say that no picture is kept when a value is too short to be covered in one', () => {
    const given = { env: { PIN: '1234' }, settings: { onlyListedPictures: true } };
    expect(runOwn(['--secrets', 'PIN', '--upload', 'results', '--', 'true'], given).said).toContain('the value of PIN is too short');
    expect(runOwn(['--secrets', 'PIN', '--upload', 'coverage', '--', 'true'], given).said).not.toContain('No picture');
  });

  // covers unit: own-workflows-can-run-the-same-secret-checks#3
  it.each([
    ['no --secrets', ['--upload', 'results'], '--secrets is missing'],
    ['a name the step does not have', ['--secrets', 'APP_PASSWORD,APP_PASWORD'], 'has no APP_PASWORD.'],
    ['a value in place of a name', ['--secrets', PASSWORD], 'never a value'],
    ['--secrets twice', ['--secrets', 'none', '--secrets', 'none'], 'given twice'],
    ['an empty value', ['--secrets', ''], '--secrets needs a value'],
    ['another option', ['--secrets', 'none', '--folder', 'x'], 'unknown argument --folder'],
    ['the project itself', ['--secrets', 'none', '--upload', './'], 'inside the project'],
    ['the project itself as a slash', ['--secrets', 'none', '--upload', '/'], 'inside the project'],
    ['a pattern', ['--secrets', 'none', '--upload', 'results/*'], 'not a pattern'],
    ['a folder outside', ['--secrets', 'none', '--upload', 'a/../../b'], 'inside the project'],
    ['an absolute folder', ['--secrets', 'none', '--upload', '/tmp/x'], 'inside the project'],
    ['the history', ['--secrets', 'none', '--upload', '.git/x'], 'holds no test results'],
    ['one folder in another', ['--secrets', 'none', '--upload', 'a/b', '--upload', 'a'], 'lies in another one named'],
  ])('refuses %s, before anything runs', (_, args, why) => {
    const result = runOwn([...args, '--', 'touch', 'ran.txt']);
    expect([result.status, result.ran, result.checked]).toEqual([2, false, false]);
    expect(result.said).toContain(why);
    expect(result.said).not.toContain(PASSWORD);
  });

  it('prints no value that was given in the place of a name or an option', () => {
    for (const args of [['--secrets', 'hunter2made9up'], ['--secrets=hunter2made9up'], ['--secrets', 'none', 'hunter2made9up', 'x']]) {
      const result = runOwn([...args, '--', 'touch', 'ran.txt']);
      expect([result.status, result.ran]).toEqual([2, false]);
      expect(result.said).not.toContain('hunter2');
    }
  });

  it('refuses a missing command, and a step that has TROPIS_SECRETS', () => {
    expect(runOwn(['--secrets', 'none']).status).toBe(2);
    expect(runOwn(['--secrets', 'none', '--']).status).toBe(2);
    const result = runOwn(['--secrets', 'none', '--', 'touch', 'ran.txt'], { env: { TROPIS_SECRETS: '{}' } });
    expect([result.status, result.ran]).toEqual([2, false]);
  });
});

describe('a project that lists its secrets', () => {
  it('is told to name them for run-own when a job takes them all, and has nothing wrong when it does', async () => {
    const root = mkdtempSync(join(tmpdir(), 'own-tests-'));
    made.push(root);
    mkdirSync(join(root, '.github/workflows'), { recursive: true });
    mkdirSync(join(root, 'pipeline'));
    writeFileSync(join(root, 'pipeline/secrets.txt'), 'unit: APP_PASSWORD\n');
    const problems = (env, before = '', tests = 'npm test') => {
      const step = { env, run: `${before}node .tropis/scripts/pipeline.mjs run-own --secrets APP_PASSWORD -- ${tests}` };
      writeFileSync(join(root, '.github/workflows/mine.yml'), YAML.stringify({ on: 'push', jobs: { tests: { steps: [step] } } }));
      return secretsProblems(root);
    };
    const [problem, ...others] = await problems({ ALL: '${{ toJSON(secrets) }}' });
    expect(others).toEqual([]);
    expect(problem).toContain('in the --secrets of run-own');
    expect(problem).not.toContain('Copy the block');
    expect((await problems({ ALL: '${{ toJSON(secrets) }}' }, '', 'bash pipeline/after-merge.sh'))[0]).toContain('in the --secrets of run-own');
    expect((await problems({ ALL: '${{ toJSON(secrets) }}' }, 'node .tropis/scripts/pipeline.mjs run unit\n'))[0]).toContain('Copy the block');
    expect(await problems({ APP_PASSWORD: '${{ secrets.APP_PASSWORD }}' })).toEqual([]);
  });
});

describe('the operator guide', () => {
  const section = guide.slice(guide.indexOf('**Tests in a workflow of your own'), guide.indexOf("A failure can be read without the job's log"));
  const workflow = YAML.parse(/```yaml\n([\s\S]*?)```/.exec(section)[1]);
  const { steps } = workflow.jobs.tests;
  const own = steps.find(({ run = '' }) => run.includes('run-own'));

  // covers unit: own-workflows-can-run-the-same-secret-checks#2
  it('shows a whole job, whose step works as written and whose upload waits for it', () => {
    expect(Object.keys(own.env)).toEqual(/--secrets (\S+)/.exec(own.run)[1].split(','));
    const upload = steps.find(({ uses = '' }) => uses.startsWith('actions/upload-artifact@'));
    expect(steps.indexOf(upload)).toBeGreaterThan(steps.indexOf(own));
    expect(upload.if).toContain(`steps.${own.id}.outputs.evidence == 'checked'`);
    expect(upload.with.path).toBe(`${/--upload (\S+)/.exec(own.run)[1]}/`);
    const npx = (text) => ({ npx: `#!/bin/sh\n[ "$*" = "playwright test" ] || exit 9\nmkdir end-to-end-evidence\n${text}\n` });
    const clean = runOwn([], { shell: own.run, bin: npx('echo "3 passed" > end-to-end-evidence/list.txt') });
    expect([clean.status, clean.checked, clean.left('end-to-end-evidence')]).toEqual([0, true, ['list.txt']]);
    const secret = runOwn([], { shell: own.run, bin: npx('echo "$APP_PASSWORD" > end-to-end-evidence/list.txt') });
    expect([secret.status, secret.checked, secret.left('end-to-end-evidence')]).toEqual([1, false, null]);
  });

  // covers unit: own-workflows-can-run-the-same-secret-checks#3
  // covers unit: own-workflows-can-run-the-same-secret-checks#5
  it('says what stays the project\'s own, and what a workflow without the command does', () => {
    const text = section.replace(/\s+/g, ' ');
    expect(text).toContain('What stays yours: - **Name every secret of the workflow.**');
    expect(text).toContain('**Delete what the job leaves**');
    expect(text).toContain('A workflow that does not use the command names its secrets to the picture helper itself');
  });
});
