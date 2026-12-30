// Level: unit
/**
 * On a runner of the project's own, a job ends by deleting what it left: `pipeline.mjs
 * clean`, run as a program in real git repositories, and the step that calls it in every
 * job of the workflows Tropis ships. It deletes, so each case has a home, a temporary
 * folder and a working folder of its own.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { cleanList } from '../scripts/clean-job.mjs';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pipeline = join(source, 'scripts/pipeline.mjs');
const temps = [];
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const BASE = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(GIT_|GITHUB_|RUNNER_|TROPIS_)/.test(name)));
const IDENT = {
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com',
};
function write(root, rel, text = 'x\n') {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
}
function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...BASE, ...IDENT } });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}\n${r.stderr}`);
  return r.stdout;
}

/** A runner: its working folder holding a committed project, its home and its temporary folder. */
function runner({ list } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'clean-job-')));
  temps.push(dir);
  const at = { dir, root: join(dir, 'work/app/app'), home: join(dir, 'home'), tmp: join(dir, 'tmp') };
  for (const folder of [at.root, at.home, at.tmp]) mkdirSync(folder, { recursive: true });
  git(at.root, 'init', '-q', '-b', 'main');
  write(at.root, '.gitignore', 'test-results/\n.auth/\n.env\n');
  write(at.root, 'src/app.js', 'the app\n');
  write(at.root, 'e2e/state.json', '{}\n');
  if (list !== undefined) write(at.root, 'pipeline/clean.txt', list);
  git(at.root, 'add', '-A');
  git(at.root, 'commit', '-qm', 'base');
  at.clean = (env = {}, args = []) => spawnSync(process.execPath, [pipeline, 'clean', ...args], {
    cwd: at.root,
    encoding: 'utf8',
    env: {
      ...BASE, ...IDENT, HOME: at.home, USERPROFILE: at.home, TMPDIR: at.tmp, RUNNER_ENVIRONMENT: 'self-hosted', GITHUB_WORKSPACE: at.root, ...env,
    },
  });
  return at;
}

describe('pipeline.mjs clean', () => {
  // covers unit: a-job-leaves-no-test-output-on-the-runner#1
  it('deletes evidence, test results and saved sign-ins, ignored or not, and undoes what the job wrote into a committed file', () => {
    const at = runner();
    const left = [
      'end-to-end-evidence/login.png', 'integration-evidence/reply.txt', 'test-results/one/trace.zip', 'coverage/unit/lcov.info',
      'playwright/.auth/user.json', 'web/.env', 'src/extra.js',
    ];
    for (const file of left) write(at.root, file);
    write(at.root, 'e2e/state.json', '{"signed":"in"}\n');
    git(at.root, 'init', '-q', 'a-clone');
    write(at.root, 'a-clone/file');
    const r = at.clean();
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    for (const file of [...left, 'a-clone']) expect([file, existsSync(join(at.root, file))]).toEqual([file, false]);
    expect(readFileSync(join(at.root, 'e2e/state.json'), 'utf8')).toBe('{}\n');
    expect(readFileSync(join(at.root, 'src/app.js'), 'utf8')).toBe('the app\n');
    expect(git(at.root, 'status', '--porcelain', '--ignored')).toBe('');
    expect(at.clean().status).toBe(0);
  });

  // covers unit: a-job-leaves-no-test-output-on-the-runner#1
  it('cleans a submodule a stage fetched, at any depth', () => {
    const at = runner();
    const library = (name, inner) => {
      const dir = join(at.dir, name);
      mkdirSync(dir);
      git(dir, 'init', '-q', '-b', 'main');
      write(dir, 'code.js', 'committed\n');
      if (inner) git(dir, '-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'add', inner, 'inner');
      git(dir, 'add', '-A');
      git(dir, 'commit', '-qm', name);
      return dir;
    };
    const outer = library('outer-library', library('inner-library'));
    git(at.root, '-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'add', outer, 'lib');
    git(at.root, 'commit', '-qm', 'a library');
    git(at.root, '-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'update', '--init', '--recursive');
    for (const folder of ['lib', 'lib/inner']) {
      write(at.root, `${folder}/test-results/trace.zip`);
      write(at.root, `${folder}/code.js`, 'changed\n');
    }
    const r = at.clean();
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    for (const folder of ['lib', 'lib/inner']) {
      expect([folder, existsSync(join(at.root, folder, 'test-results'))]).toEqual([folder, false]);
      expect([folder, readFileSync(join(at.root, folder, 'code.js'), 'utf8')]).toEqual([folder, 'committed\n']);
    }
  });

  // covers unit: a-job-leaves-no-test-output-on-the-runner#1
  it.each([
    ['was not fetched', () => {}],
    ['has an empty .git folder', (lib) => mkdirSync(join(lib, '.git'), { recursive: true })],
    ['has a .git file that leads nowhere', (lib) => write(lib, '.git', 'gitdir: ../nowhere\n')],
  ])('empties the folder of a submodule that %s, listed in .gitmodules or not', (_, prepare) => {
    const at = runner();
    git(at.root, 'update-index', '--add', '--cacheinfo', `160000,${git(at.root, 'rev-parse', 'HEAD').trim()},lib`);
    git(at.root, 'commit', '-qm', 'a library');
    mkdirSync(join(at.root, 'lib'));
    prepare(join(at.root, 'lib'));
    write(at.root, 'lib/test-results/trace.zip');
    const r = at.clean();
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(readdirSync(join(at.root, 'lib'))).toEqual([]);
    expect(existsSync(join(at.root, 'src/app.js'))).toBe(true);
  });

  // covers unit: a-job-leaves-no-test-output-on-the-runner#1
  it('goes on to the next submodule when one cannot be cleaned, and fails', () => {
    const at = runner();
    for (const name of ['one', 'two']) {
      git(at.root, 'init', '-q', '-b', 'main', name);
      write(at.root, `${name}/code.js`);
      git(join(at.root, name), 'add', '-A');
      git(join(at.root, name), 'commit', '-qm', name);
      git(at.root, '-c', 'advice.addEmbeddedRepo=false', 'add', name);
    }
    git(at.root, 'commit', '-qm', 'two libraries');
    write(at.root, 'one/.git/index.lock', '');
    write(at.root, 'two/test-results/trace.zip');
    const r = at.clean();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`files of this job are left in ${join(at.root, 'one')}`);
    expect(r.stdout).not.toContain('every other file in it is deleted');
    expect(existsSync(join(at.root, 'two/test-results'))).toBe(false);
  });

  // covers unit: a-job-leaves-no-test-output-on-the-runner#2
  it('counts a path below a file as already gone', () => {
    const at = runner({ list: '~/.acme/sign-in.json\n~/.acme/report-*\n' });
    write(at.home, '.acme', 'a file\n');
    const r = at.clean();
    expect([r.status, r.stderr]).toEqual([0, '']);
    expect(existsSync(join(at.home, '.acme'))).toBe(true);
  });

  // covers unit: a-job-leaves-no-test-output-on-the-runner#2
  it('stays inside the working folder: a file beside it stays, and a link is deleted but not what it leads to', () => {
    const at = runner();
    write(at.dir, 'work/other/keep.txt');
    write(at.home, 'keep.txt');
    write(at.tmp, 'keep.txt');
    symlinkSync(at.home, join(at.root, 'to-home'));
    const r = at.clean();
    expect(r.status).toBe(0);
    expect(existsSync(join(at.root, 'to-home'))).toBe(false);
    for (const file of [join(at.dir, 'work/other/keep.txt'), join(at.home, 'keep.txt'), join(at.tmp, 'keep.txt')]) {
      expect([file, existsSync(file)]).toEqual([file, true]);
    }
  });

  it('deletes nothing off a self-hosted runner, or in a project outside the job\'s working folder', () => {
    const at = runner({ list: '$TMPDIR/report.html\n' });
    write(at.root, 'work-in-progress.js');
    write(at.tmp, 'report.html');
    for (const [env, status, said] of [
      [{ RUNNER_ENVIRONMENT: 'github-hosted' }, 0, 'not a job on a self-hosted runner'],
      [{ RUNNER_ENVIRONMENT: '' }, 0, 'not a job on a self-hosted runner'],
      [{ GITHUB_WORKSPACE: '' }, 1, 'nothing deleted'],
      [{ GITHUB_WORKSPACE: at.home }, 1, 'nothing deleted'],
      [{ GITHUB_WORKSPACE: join(at.root, 'src') }, 1, 'nothing deleted'],
    ]) {
      const r = at.clean(env);
      expect([env, r.status]).toEqual([env, status]);
      expect(r.stdout + r.stderr).toContain(said);
    }
    expect(at.clean({}, ['now']).status).toBe(2);
    expect(existsSync(join(at.root, 'work-in-progress.js'))).toBe(true);
    expect(existsSync(join(at.tmp, 'report.html'))).toBe(true);
  });

  // covers unit: a-job-leaves-no-test-output-on-the-runner#2
  it('deletes the files pipeline/clean.txt names outside the working folder, and does not fail when they are gone', () => {
    const at = runner({ list: '# Reports.\n\n$TMPDIR/report-*\n~/.app/sign-in.json\n' });
    write(at.dir, 'elsewhere/kept');
    write(at.tmp, 'report-1/index.html');
    write(at.tmp, 'report-2.html');
    symlinkSync(join(at.dir, 'elsewhere'), join(at.tmp, 'report-link'));
    write(at.tmp, 'my-report-3');
    write(at.home, '.app/sign-in.json');
    write(at.home, '.app/settings.json');
    // The committed list counts, not one the job wrote.
    write(at.root, 'pipeline/clean.txt', '~/.app/settings.json\n');
    const r = at.clean();
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(readdirSync(at.tmp)).toEqual(['my-report-3']);
    expect(readdirSync(join(at.home, '.app'))).toEqual(['settings.json']);
    expect(existsSync(join(at.dir, 'elsewhere/kept'))).toBe(true);
    expect(r.stdout).toContain(`clean: deleted ${join(at.home, '.app/sign-in.json')}`);
    const again = at.clean();
    expect(again.status).toBe(0);
    expect(again.stdout).toContain('clean: ~/.app/sign-in.json: already gone');
    expect(again.stdout).toContain('clean: $TMPDIR/report-*: already gone');
  });

  // covers unit: a-job-leaves-no-test-output-on-the-runner#2
  it('refuses a line that would delete more than a file of the job, names it, and still deletes the others', () => {
    const at = runner();
    write(at.home, 'keep.txt');
    write(at.tmp, 'left.txt');
    symlinkSync(at.dir, join(at.tmp, 'up'));
    const refused = [
      '~/', '$TMPDIR/', '~/*', '$TMPDIR/**', '~/.*', '$TMPDIR/*.*', at.dir, `${at.dir}/ho*`, at.root, dirname(at.root), `${at.tmp}/up/home`, '/',
      'coverage/', '~/../home', '$HOME/x', '~/a*/b',
    ];
    write(at.root, 'pipeline/clean.txt', `${refused.join('\n')}\n$TMPDIR/left.txt\n`);
    git(at.root, 'add', '-A');
    git(at.root, 'commit', '-qm', 'list');
    const r = at.clean();
    expect(r.status).toBe(1);
    refused.forEach((line, i) => expect(r.stderr).toContain(`clean: pipeline/clean.txt line ${i + 1}, ${line}: `));
    expect(existsSync(join(at.home, 'keep.txt'))).toBe(true);
    expect(lstatSync(join(at.tmp, 'up')).isSymbolicLink()).toBe(true);
    expect(existsSync(join(at.root, 'src/app.js'))).toBe(true);
    expect(existsSync(join(at.tmp, 'left.txt'))).toBe(false);
  });

  it('says which files are left when git cannot clean, and fails', () => {
    const at = runner({ list: '$TMPDIR/report.html\n' });
    write(at.tmp, 'report.html');
    write(at.root, '.git/index.lock', '');
    const r = at.clean();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`git reset --quiet --hard HEAD failed, so files of this job are left in ${at.root}: `);
    expect(r.stdout).not.toContain('back to its commit');
    expect(existsSync(join(at.tmp, 'report.html'))).toBe(false);
  });

  it('reads a path with a space, and a Windows line end', () => {
    expect(cleanList('~/a report.html\r\n', { home: '/home/someone', tmp: '/tmp' }))
      .toEqual([{ number: 1, line: '~/a report.html', path: '/home/someone/a report.html' }]);
  });
});

describe('the shipped workflows', () => {
  const folder = join(source, 'templates/github');
  const jobs = readdirSync(folder).filter((name) => name.endsWith('.yml')).flatMap((name) =>
    Object.entries(YAML.parse(readFileSync(join(folder, name), 'utf8')).jobs)
      .filter(([, job]) => job.steps)
      .map(([job, { steps }]) => ({ where: `${name} ${job}`, steps })));

  // covers unit: a-job-leaves-no-test-output-on-the-runner#1
  it('end every job by cleaning a self-hosted runner, also after a failure, and after every upload', () => {
    expect(new Set(jobs.map(({ where }) => where.split(' ')[0])).size).toBe(5);
    for (const { where, steps } of jobs) {
      expect({ where, last: steps.at(-1) }).toEqual({
        where,
        last: {
          name: 'clean',
          if: "${{ always() && runner.environment == 'self-hosted' && hashFiles('.tropis/scripts/clean-job.mjs') != '' }}",
          run: 'node .tropis/scripts/pipeline.mjs clean',
        },
      });
      expect([where, steps.filter((step) => String(step.run).includes('pipeline.mjs clean')).length]).toEqual([where, 1]);
    }
  });

  // covers unit: a-job-leaves-no-test-output-on-the-runner#3
  it('keep evidence for 7 days, and a coverage report as long as the repository keeps any', () => {
    const uploads = jobs.flatMap(({ where, steps }) =>
      steps.filter((step) => /^actions\/upload-artifact@/.test(step.uses ?? '')).map((step) => ({ where, with: step.with })));
    const evidence = uploads.filter((upload) => upload.with.name.endsWith('-evidence'));
    const coverage = uploads.filter((upload) => upload.with.name.startsWith('tropis-coverage-'));
    expect(evidence.length).toBeGreaterThan(0);
    expect(coverage.length).toBeGreaterThan(0);
    expect(evidence.length + coverage.length).toBe(uploads.length);
    for (const upload of evidence) expect([upload.where, upload.with['retention-days']]).toEqual([upload.where, 7]);
    for (const upload of coverage) expect([upload.where, 'retention-days' in upload.with]).toEqual([upload.where, false]);
  });
});
