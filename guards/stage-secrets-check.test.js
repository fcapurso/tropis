// Level: unit, integration
/**
 * Tests scripts/stage-secrets.mjs, what pipeline.mjs and user-docs.mjs give each of a project's
 * scripts, and the shipped workflows' blocks of secrets, on scratch projects with made-up
 * names and values. Not installed: the installed guard, stage-secrets.test.js, runs the check
 * on a project. Reads files beside it, never FRAMEWORK_ROOT.
 */
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import YAML from 'yaml';
import {
  JOBS, draftSecrets, fillBlocks, installsPackages, listText, parseSecrets, secretsProblems, sharedSecrets, writeBlocks,
} from '../scripts/stage-secrets.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(repo, path), 'utf8');
const script = (name) => resolve(repo, 'scripts', name);
const WORKFLOWS = ['tropis-pipeline.yml', 'tropis-staging.yml', 'tropis-one-test.yml', 'tropis-docs.yml'];
const template = (file) => read(`templates/github/${file}`);
const EVERY = '${{ toJSON(secrets) }}';

const made = [];
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

function project(files) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'stage-secrets-')));
  made.push(root);
  const write = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  for (const [path, text] of Object.entries(files)) write(path, text);
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', ...args], { cwd: root, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-qm', 'x', '--allow-empty');
  return { root, write, git };
}

const installed = (list) => ({
  ...Object.fromEntries(WORKFLOWS.map((file) => [`.github/workflows/${file}`, template(file)])),
  ...(list === undefined ? {} : { 'pipeline/secrets.txt': list }),
});

/** Every step of the shipped workflows with a TROPIS_SECRETS line: its job, its run line and the jobs its block serves. */
function blocksOf(file) {
  const { jobs } = YAML.parse(template(file));
  const served = [...template(file).matchAll(/# project-owned: begin — the secrets pipeline\/secrets\.txt lists for (.+)\n +TROPIS_SECRETS: (.+)\n +# project-owned: end\n/g)];
  const steps = Object.entries(jobs).flatMap(([job, { steps = [] }]) => steps
    .filter((step) => step.env?.TROPIS_SECRETS !== undefined).map((step) => ({ job, run: step.run, if: step.if })));
  expect([file, served.length]).toEqual([file, steps.length]);
  return steps.map((step, i) => ({ ...step, serves: served[i][1], value: served[i][2] }));
}

describe('the list', () => {
  // covers unit: a-stage-gets-only-the-secrets-it-names#1
  it('gives each job its names, and one with no line or an empty line none', () => {
    const list = parseSecrets('# a comment\n\ninstall: REG_KEY\nunit: ONE_KEY, two_key # why\nsanity:\nproduction-only: LIVE_KEY\n');
    expect(list.jobs.install).toEqual(['REG_KEY']);
    expect(list.jobs.unit).toEqual(['ONE_KEY', 'two_key']);
    expect(list.jobs.sanity).toEqual([]);
    expect(list.jobs.docs).toEqual([]);
    expect(list.productionOnly).toEqual(['LIVE_KEY']);
    expect(Object.keys(list.jobs)).toEqual(Object.keys(JOBS));
  });

  it.each([
    ['units: A', 'line 1: no job units'],
    ['unit A', 'line 1: expected <job>: NAME, NAME'],
    ['unit: A\nunit: B', 'line 2: a second line for unit'],
    ['unit: A B', 'line 1: "A B" is not the name of a secret'],
    ['unit: A,', 'line 1: "" is not the name of a secret'],
    ['unit: GITHUB_TOKEN', 'write GITHUB_TOKEN as github_token'],
    ['unit: TROPIS_X', 'TROPIS_X cannot be a secret'],
    ['unit: github_x', 'github_x cannot be a secret'],
    ['toString: A', 'no job toString'],
  ])('refuses %j, naming the line', (text, message) => {
    expect(() => parseSecrets(text)).toThrow(message);
  });

  it('ships a template that is every job with none, as the draft writes it', () => {
    const none = Object.fromEntries(Object.keys(JOBS).map((job) => [job, []]));
    expect(read('templates/stage-secrets.txt')).toBe(listText(none));
    expect(parseSecrets(read('templates/stage-secrets.txt')).jobs).toEqual(none);
  });
});

describe('the shipped workflows', () => {
  // covers unit: a-stage-gets-only-the-secrets-it-names#1
  it('name, at each step that runs a script of the project, the jobs of the list it serves', () => {
    const seen = {};
    for (const file of WORKFLOWS) {
      seen[file] = blocksOf(file).filter((b) => b.serves !== 'install')
        .map((b) => `${b.job}: ${String(b.run).trim().split('\n').at(-1).replace(/^.*\.mjs /, '').replace(/ ["-].*$/, '')} = ${b.serves}`);
    }
    expect(seen).toEqual({
      'tropis-pipeline.yml': [
        'sanity: run sanity = sanity',
        'unit: run unit = unit',
        'integration: run integration = integration',
        'end-to-end: run end-to-end = end-to-end',
        'branch-create: branch create = branch-create',
        'end-to-end-deployed: branch deploy = branch-deploy',
        'end-to-end-deployed: run end-to-end = end-to-end',
        'end-to-end-main: branch create end-to-end-main = branch-create',
        'end-to-end-main: branch deploy end-to-end-main = branch-deploy',
        'end-to-end-main: run end-to-end = end-to-end-main',
        'deploy: branch deploy = branch-deploy',
        'deploy: run deploy = deploy',
        'branch-remove: branch remove = branch-remove',
        'branch-sweep: branch sweep = branch-list, branch-remove',
      ],
      'tropis-staging.yml': [
        'stages: run sanity = sanity',
        'stages: run unit = unit',
        'stages: run integration = integration',
        'stages: run end-to-end = end-to-end',
        'deploy: staging deploy = staging',
      ],
      'tropis-one-test.yml': [
        'one-test: branch ready = one-test, branch-create, branch-deploy',
        'one-test: run end-to-end = one-test',
      ],
      'tropis-docs.yml': ['publish: publish = docs'],
    });
  });

  it('have no step that runs a script of the project without a block', () => {
    for (const file of WORKFLOWS) {
      for (const [id, { steps = [] }] of Object.entries(YAML.parse(template(file)).jobs)) {
        for (const step of steps) {
          if (!/pipeline\.mjs (run (?!framework)|install|staging deploy|branch )|user-docs\.mjs publish/.test(String(step.run))) continue;
          expect([file, id, step.run, step.env?.TROPIS_SECRETS]).toEqual([file, id, step.run, EVERY]);
        }
      }
    }
  });

  // covers unit: a-stage-gets-only-the-secrets-it-names#6
  it('install packages in a step before the first with a script\'s secrets, with the install list, and give no job secrets', () => {
    for (const file of WORKFLOWS) {
      for (const [id, job] of Object.entries(YAML.parse(template(file)).jobs)) {
        expect([file, id, JSON.stringify(job.env ?? {}).includes('secrets')]).toEqual([file, id, false]);
        const own = blocksOf(file).filter((b) => b.job === id);
        if (own.length === 0 || file === 'tropis-docs.yml') continue;
        expect([file, id, own.map((b) => b.serves === 'install')]).toEqual([file, id, own.map((_, i) => i === 0)]);
        expect(own[0].run).toMatch(/^node \.tropis\/scripts\/pipeline\.mjs install /);
        const named = own[0].run.replace(/^.* install /, '');
        if (id === 'stages') expect(named).toBe('${{ matrix.stage }}');
        else if (id === 'deploy' && file === 'tropis-pipeline.yml') expect(named).toBe("${{ github.event_name == 'pull_request' && 'branch-deploy' || 'deploy' }}");
        else if (id === 'branch-sweep') expect(named).toBe('branch-list');
        else expect(named.split(' ').sort()).toEqual([...new Set(own.slice(1).flatMap((b) => b.serves.split(', ')))].sort());
        // The step runs whenever the first script's step does, but that staging runs on a chosen
        // commit, which may be older than the command.
        if (file === 'tropis-staging.yml') expect(own[0].if).toBe("${{ hashFiles('.tropis/scripts/stage-secrets.mjs') != '' }}");
        else if (own[0].if !== undefined) expect(own[0].if).toBe(own[1].if);
      }
    }
  });

  // covers unit: a-stage-gets-only-the-secrets-it-names#2
  it('filled from a list name only its secrets, and nothing takes them all', () => {
    const list = parseSecrets('install: REG_KEY\nunit: ONE_KEY, github_token\nbranch-list: LIST_KEY\nbranch-remove: REMOVE_KEY, LIST_KEY\n');
    for (const file of WORKFLOWS) {
      const filled = fillBlocks(template(file), list);
      const values = Object.values(YAML.parse(filled).jobs)
        .flatMap(({ steps = [] }) => steps.map((step) => step.env?.TROPIS_SECRETS)).filter((v) => v !== undefined);
      const named = (jobs) => `{${jobs.map((n) => `"${n}": \${{ toJSON(secrets.${n}) }}`).join(', ')}}`;
      const wants = { install: ['REG_KEY'], unit: ['ONE_KEY', 'github_token'], 'branch-list, branch-remove': ['LIST_KEY', 'REMOVE_KEY'], 'branch-remove': ['REMOVE_KEY', 'LIST_KEY'] };
      expect(values).toEqual(blocksOf(file).map((b) => named(wants[b.serves] ?? [])));
      expect(JSON.stringify(YAML.parse(filled))).not.toContain('toJSON(secrets)');
      expect(fillBlocks(filled, list)).toBe(filled);
      expect(fillBlocks(filled, null)).toBe(template(file));
    }
  });

  it('refuse a block with no end line or of no known job', () => {
    const begin = '# project-owned: begin — the secrets pipeline/secrets.txt lists for';
    expect(() => fillBlocks(`${begin} unit\nTROPIS_SECRETS: x\n`, null)).toThrow('has no end line');
    expect(() => fillBlocks(`${begin} units\n# project-owned: end\n`, null)).toThrow('no job units');
  });
});

const SECRETS = {
  REG_KEY: 'reg', ONE_KEY: 'one', MAIN_KEY: 'main', TEST_KEY: 'test', PULL_KEY: 'pull', MAKE_KEY: 'make', SHIP_KEY: 'ship', LIST_KEY: 'list',
  GONE_KEY: 'gone', STAGE_KEY: 'stage', DOCS_KEY: 'docs', LIVE_KEY: 'live', github_token: 'run-token',
};
const LIST = [
  'install: REG_KEY', 'unit: ONE_KEY', 'end-to-end: PULL_KEY', 'end-to-end-main: MAIN_KEY', 'one-test: TEST_KEY',
  'branch-create: MAKE_KEY, github_token', 'branch-deploy: SHIP_KEY', 'branch-list: LIST_KEY', 'branch-remove: GONE_KEY',
  'deploy: LIVE_KEY', 'staging: STAGE_KEY', 'docs: DOCS_KEY', '',
].join('\n');
// Appends to seen.txt its own name and the made-up secrets it has, the token under both its names.
const spy = (label) => `for n in ${[...Object.keys(SECRETS), 'GH_TOKEN', 'TROPIS_SECRETS'].join(' ')}; do if [ -n "\${!n+x}" ]; then have="$have $n"; fi; done; printf '%s:%s\\n' '${label}' "$have" >> "$SEEN"\n`;
const SCRIPTS = {
  'pipeline/install.sh': spy('install'),
  'pipeline/unit.sh': spy('unit'),
  'pipeline/sanity.sh': spy('sanity'),
  'pipeline/end-to-end.sh': spy('end-to-end'),
  'pipeline/end-to-end-list.sh': `${spy('list-tests')}echo a test\n`,
  'pipeline/deploy.sh': spy('deploy'),
  'pipeline/branch/create.sh': spy('create'),
  'pipeline/branch/deploy.sh': spy('branch-deploy'),
  'pipeline/branch/deployed.sh': spy('deployed'),
  'pipeline/branch/remove.sh': spy('remove'),
  'pipeline/branch/list.sh': `${spy('list')}echo plan-old\n`,
  'pipeline/staging/reset.sh': spy('reset'),
  'pipeline/staging/deploy.sh': spy('staging'),
  'e2e/a.spec.js': 'x\n',
  'app.js': 'x\n',
};

/** Runs a script of Tropis in the project as a step of a run would, and gives what each script of the project had. */
function step(p, args, { env = {}, file = 'pipeline.mjs', secrets = SECRETS } = {}) {
  const seen = join(p.root, '..', `${p.root.split('/').pop()}-seen.txt`);
  made.push(seen);
  rmSync(seen, { force: true });
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GH_|GITHUB_|TROPIS_|RUNNER_)/i.test(k)));
  const r = spawnSync(process.execPath, [script(file), ...args], {
    cwd: p.root,
    encoding: 'utf8',
    env: {
      ...inherited, SEEN: seen, GITHUB_ACTIONS: 'true', TROPIS_REMOVE_RETRY_SECONDS: '0', TROPIS_SECRETS: JSON.stringify(secrets), ...env,
    },
  });
  const lines = existsSync(seen) ? readFileSync(seen, 'utf8').trim().split('\n') : [];
  return { ...r, had: lines.map((line) => line.replace(/: +/, ': ')) };
}

/** A `gh` that says the one pull request is open on `head`, and lists a closed one of plan/old. */
function withGh(p, { closed = false } = {}) {
  const bin = join(p.root, '.git', 'stub');
  mkdirSync(bin, { recursive: true });
  const [base, head] = [p.git('rev-parse', 'HEAD~1'), p.git('rev-parse', 'HEAD')];
  const open = JSON.stringify([{ number: 7, state: 'open', base: { sha: base }, head: { ref: 'plan/new', sha: head } }]);
  const old = JSON.stringify([{ number: 3, closed_at: '2026-01-01T00:00:00Z', head: { ref: 'plan/old' } }]);
  writeFileSync(join(bin, 'gh'), `#!/usr/bin/env bash\ncase "$*" in\n*state=closed*) echo '${closed ? old : '[]'}' ;;\n*state=open*) echo '${closed ? '[]' : open}' ;;\n*pulls/7*) echo '{"state":"open"}' ;;\n*) echo '{}' ;;\nesac\n`);
  chmodSync(join(bin, 'gh'), 0o755);
  return { PATH: `${bin}${delimiter}${process.env.PATH}`, GITHUB_REPOSITORY: 'o/r', GH_TOKEN: 'run-token' };
}

function filled(list) {
  const p = project({ ...SCRIPTS, ...(list === undefined ? {} : { 'pipeline/secrets.txt': list }) });
  p.write('app.js', 'y\n');
  p.git('commit', '-qam', 'change');
  return p;
}

const READY = { TROPIS_PACKAGES_READY: 'true' };

describe('what a script receives once the project has a list', () => {
  const p = filled(LIST);

  // covers integration: a-stage-gets-only-the-secrets-it-names#2
  it.each([
    [['run', 'unit'], ['unit: ONE_KEY']],
    [['run', 'sanity'], ['sanity:']],
    [['run', 'end-to-end'], ['end-to-end: PULL_KEY']],
    [['run', 'end-to-end', '--branch', 'plan/new'], ['end-to-end: PULL_KEY']],
    [['run', 'end-to-end', '--branch', 'end-to-end-main'], ['end-to-end: MAIN_KEY']],
    [['run', 'end-to-end', '--branch', 'plan/new', '--file', 'e2e/a.spec.js'], ['end-to-end: TEST_KEY']],
    [['run', 'deploy'], ['deploy: LIVE_KEY']],
    [['branch', 'deploy', 'plan/new'], ['branch-deploy: SHIP_KEY']],
    [['branch', 'remove', 'plan/new'], ['remove: GONE_KEY']],
  ])('%j gives only its own', (args, had) => {
    const r = step(p, args, { env: { ...READY, GH_TOKEN: 'run-token' } });
    expect([r.stderr, r.status]).toEqual(['', 0]);
    expect(r.had).toEqual(had);
  });

  // covers integration: a-stage-gets-only-the-secrets-it-names#2, a-stage-gets-only-the-secrets-it-names#5
  it('gives each script of one step its own, and the run\'s token only where github_token is listed', () => {
    const gh = withGh(p);
    const ready = step(p, ['branch', 'ready', 'plan/new', '--file', 'e2e/a.spec.js'], { env: { ...gh, ...READY } });
    expect([ready.stderr, ready.status]).toEqual(['', 0]);
    expect(ready.had).toEqual(['list-tests: TEST_KEY', 'deployed: SHIP_KEY', 'create: MAKE_KEY github_token GH_TOKEN', 'branch-deploy: SHIP_KEY']);
    const create = step(p, ['branch', 'create', 'plan/new', '--if-open', '7'], { env: { ...gh, ...READY } });
    expect(create.had).toEqual(['create: MAKE_KEY github_token GH_TOKEN']);
    const sweep = step(p, ['branch', 'sweep'], { env: { ...withGh(p, { closed: true }), ...READY } });
    expect([sweep.stderr, sweep.status]).toEqual(['', 0]);
    expect(sweep.had).toEqual(['list: LIST_KEY', 'remove: GONE_KEY']);
  });

  // covers integration: a-stage-gets-only-the-secrets-it-names#2
  it('gives staging and the documentation theirs', () => {
    const q = filled(LIST);
    q.git('tag', '-a', 'v1.0.0-rc.1', '-m', 'x');
    const staging = step(q, ['staging', 'deploy'], { env: READY });
    expect([staging.stderr, staging.status]).toEqual(['', 0]);
    expect(staging.had).toEqual(['staging: STAGE_KEY']);
    q.write('site/versions.json', '{"latest":"1.0","versions":["1.0"]}\n');
    q.write('pipeline/docs/publish.sh', spy('docs'));
    q.write('.tropis/scripts/x', '');
    for (const f of readdirSync(join(repo, 'scripts'))) if (/^(user-docs.*|stage-secrets)\.mjs$/.test(f)) q.write(`.tropis/scripts/${f}`, read(`scripts/${f}`));
    q.write('.tropis/package.json', '{"type":"module"}\n');
    const docs = step(q, ['publish', '--out', 'site'], { file: join(q.root, '.tropis/scripts/user-docs.mjs') });
    expect([docs.stderr, docs.had]).toEqual(['', ['docs: DOCS_KEY']]);
  });

  // covers integration: a-stage-gets-only-the-secrets-it-names#6
  it('installs with the install list alone, in its own step or in a step without one', () => {
    const own = step(p, ['install', 'unit'], { env: { GH_TOKEN: 'run-token' } });
    expect([own.stderr, own.status, own.had]).toEqual(['', 0, ['install: REG_KEY']]);
    expect(step(p, ['run', 'unit']).had).toEqual(['install: REG_KEY', 'unit: ONE_KEY']);
    const cached = step(p, ['install', 'unit'], { env: READY });
    expect([cached.status, cached.had]).toEqual([0, []]);
    const lacking = step(p, ['run', 'unit'], { secrets: { ONE_KEY: 'one' } });
    expect(lacking.stderr).toMatch(/lists REG_KEY for install, .* needs a step that runs pipeline\.mjs install/);
    const none = step(p, ['install', 'integration']);
    expect([none.stdout, none.had]).toEqual(['install: no script for integration, so nothing is installed\n', []]);
    expect(step(p, ['install', 'units']).status).toBe(2);
    expect(step(p, ['install']).status).toBe(2);
  });

  it('names a listed secret the run was not given, never a value, and passes', () => {
    const r = step(p, ['run', 'unit'], { env: READY, secrets: { ONE_KEY: null, MAIN_KEY: 'v-main' } });
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/^::warning::pipeline\/secrets\.txt lists ONE_KEY for unit, and this step was given no such secret\..* or to the GitHub environment where this job runs in one\./);
    expect(r.stderr).not.toContain('v-main');
    expect(r.had).toEqual(['unit:']);
  });

  it('stops on a list with an error, naming the line', () => {
    const r = step(filled('unit ONE_KEY\n'), ['run', 'unit'], { env: READY });
    expect([r.status, r.had]).toEqual([1, []]);
    expect(r.stderr).toContain('pipeline/secrets.txt line 1');
  });

  it('takes nothing away on a developer\'s own computer, where there is no payload', () => {
    const r = step(p, ['run', 'unit'], { env: { ...READY, TROPIS_SECRETS: undefined, MAIN_KEY: 'x', GH_TOKEN: 'y' } });
    expect(r.had).toEqual(['unit: MAIN_KEY GH_TOKEN']);
  });
});

describe('a project without a list', () => {
  const p = filled();
  const EVERYTHING = Object.keys(SECRETS).join(' ');
  const warnings = (r) => r.stderr.split('\n').filter((line) => line.startsWith('::warning::This project has no pipeline/secrets.txt'));

  // covers integration: a-stage-gets-only-the-secrets-it-names#3
  it('gives every script every secret, as before, the install included', () => {
    expect(step(p, ['install', 'unit']).had).toEqual([`install: ${EVERYTHING}`]);
    expect(step(p, ['run', 'unit'], { env: READY }).had).toEqual([`unit: ${EVERYTHING}`]);
    expect(step(p, ['branch', 'deploy', 'plan/new'], { env: { ...READY, GH_TOKEN: 't' } }).had).toEqual([`branch-deploy: ${EVERYTHING} GH_TOKEN`]);
  });

  // covers integration: a-stage-gets-only-the-secrets-it-names#3
  it('warns once in each run: at the plan, and in the runs that have none', () => {
    const plan = step(p, ['plan', '--base', 'HEAD~1', '--head', 'HEAD', '--event', 'push']);
    expect([plan.status, warnings(plan).length]).toEqual([0, 1]);
    expect(plan.stdout).not.toContain('::warning::');
    expect(warnings(step(p, ['plan', '--closed']))).toHaveLength(1);
    const gh = withGh(p, { closed: true });
    expect(warnings(step(p, ['branch', 'sweep'], { env: { ...gh, ...READY, GITHUB_EVENT_NAME: 'schedule' } }))).toHaveLength(1);
    expect(warnings(step(p, ['branch', 'sweep'], { env: { ...gh, ...READY, GITHUB_EVENT_NAME: 'push' } }))).toHaveLength(0);
    expect(warnings(step(p, ['branch', 'ready', 'plan/new'], { env: { ...withGh(p), ...READY } }))).toHaveLength(1);
    expect(warnings(step(p, ['run', 'unit'], { env: READY }))).toHaveLength(0);
    const local = step(p, ['plan', '--base', 'HEAD~1', '--head', 'HEAD'], { env: { GITHUB_ACTIONS: '' } });
    expect(local.stderr).toBe('');
    expect(warnings(step(filled(LIST), ['plan', '--base', 'HEAD~1', '--head', 'HEAD']))).toHaveLength(0);
  });
});

describe('a stage that installs packages itself', () => {
  // covers integration: a-stage-gets-only-the-secrets-it-names#7
  it('passes, with a warning that names pipeline/install.sh', () => {
    const p = project({ 'pipeline/unit.sh': 'npm() { :; }\nnpm ci\n' });
    const r = step(p, ['run', 'unit']);
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/^::warning::pipeline\/unit\.sh installs packages itself.*pipeline\/install\.sh/);
  });

  it('is told from one that does not', () => {
    for (const yes of ['npm ci', 'npm --prefix web ci', 'cd a && npm install', 'pnpm install --frozen-lockfile', 'yarn install', 'pip install -r x', 'npm --prefix=web i', 'bundle install', 'yarn', 'yarn --frozen-lockfile', 'cd a && yarn && yarn test', 'npm clean-install', 'npm install-clean', 'npm add x', 'pnpm add x', 'poetry install', 'uv sync --frozen']) {
      expect([yes, installsPackages(`set -e\n${yes}\n`)]).toEqual([yes, true]);
    }
    for (const no of ['npm test', 'npm run ci', 'npm run install-check', '# npm ci', 'npx playwright test', 'npm --prefix web test', 'echo pipeline/install.sh', 'yarn test', 'yarn --cwd web build', 'uv run pytest', 'echo yarn', 'yarn --version', 'yarn)', `npm ${'--a-b '.repeat(60)}test`]) {
      expect([no, installsPackages(`${no}\n`)]).toEqual([no, false]);
    }
  });
});

describe('the check', () => {
  it('passes a project whose workflows hold what its list says, and one with no list', async () => {
    expect(await secretsProblems(project(installed()).root)).toEqual([]);
    const p = project(installed(LIST));
    const problems = await secretsProblems(p.root);
    expect(problems.map((line) => line.split(' ')[0])).toEqual([...WORKFLOWS].sort().map((file) => `.github/workflows/${file}`));
    expect(problems[0]).toContain('stage-secrets.mjs write');
    expect(writeBlocks(p.root)).toHaveLength(4);
    expect(await secretsProblems(p.root)).toEqual([]);
    expect(writeBlocks(p.root)).toEqual([]);
    rmSync(join(p.root, 'pipeline/secrets.txt'));
    expect(await secretsProblems(p.root)).toHaveLength(4);
  });

  // covers unit: a-stage-gets-only-the-secrets-it-names#2
  it('fails on a job of any workflow that runs a script of the project with every secret', async () => {
    const own = (run, env) => `jobs:\n  mine:\n    steps:\n      - run: ${run}\n        env:\n          X: ${env}\n`;
    const p = project({ 'pipeline/secrets.txt': LIST });
    const problems = async (text) => {
      p.write('.github/workflows/project-pipeline.yml', text);
      return secretsProblems(p.root);
    };
    const run = 'node .tropis/scripts/pipeline.mjs run unit';
    for (const env of ['${{ toJSON(secrets) }}', '${{ toJson( secrets ) }}', '${{ secrets[inputs.name] }}']) {
      expect([env, await problems(own(run, env))]).toEqual([env, [expect.stringContaining('project-pipeline.yml: job mine runs a script of the project and takes every secret')]]);
    }
    expect(await problems(own('bash pipeline/unit.sh', EVERY))).toHaveLength(1);
    for (const env of ['${{ secrets.ONE_KEY }}', "${{ secrets['ONE_KEY'] }}", '${{ toJSON(secrets.ONE_KEY) }}']) {
      expect([env, await problems(own(run, env))]).toEqual([env, []]);
    }
    expect(await problems(own('echo hello', EVERY))).toEqual([]);
  });

  // covers unit: a-stage-gets-only-the-secrets-it-names#8
  it('takes a name in any case for the same secret, as GitHub does', async () => {
    const at = async (text) => secretsProblems(project({ 'pipeline/secrets.txt': text }).root);
    expect(await at('unit: live_key\ndeploy: LIVE_KEY\nproduction-only: LIVE_KEY\n')).toHaveLength(1);
    expect(sharedSecrets(parseSecrets('unit: ship_key\ndeploy: SHIP_KEY\n'))).toHaveLength(1);
    expect(sharedSecrets(parseSecrets('unit: ship_key\ndeploy: SHIP_KEY\nproduction-only: Ship_Key\n'))).toEqual([]);
  });

  // covers unit: a-stage-gets-only-the-secrets-it-names#8
  it('fails on a production-only secret a pull request would reach, and only reports one both use', async () => {
    const listed = async (text) => secretsProblems(project({ 'pipeline/secrets.txt': text }).root);
    for (const job of Object.keys(JOBS)) {
      const reaches = !['end-to-end-main', 'branch-list', 'deploy', 'staging', 'docs'].includes(job);
      expect([job, (await listed(`${job}: LIVE_KEY\nproduction-only: LIVE_KEY\n`)).length]).toEqual([job, reaches ? 1 : 0]);
    }
    expect((await listed('unit: LIVE_KEY\nproduction-only: LIVE_KEY\n'))[0]).toMatch(/LIVE_KEY is marked production-only .* listed for unit/);
    const both = 'branch-deploy: SHIP_KEY, github_token\ndeploy: SHIP_KEY, github_token\ndocs: DOCS_KEY\n';
    expect(await listed(both)).toEqual([]);
    expect(sharedSecrets(parseSecrets(both))).toEqual([expect.stringMatching(/^SHIP_KEY reaches a pull request's build \(branch-deploy\) and deploy\./)]);
    const p = project({ 'pipeline/secrets.txt': both, '.tropis/package.json': '{"scripts":{"test":"exit 0"}}' });
    // The stage also searches the commits the event brings (known-keys.mjs), so the run needs one.
    const event = join(p.root, '.git', 'event.json');
    writeFileSync(event, JSON.stringify({ pull_request: { base: { sha: p.git('rev-parse', 'HEAD') }, head: { sha: p.git('rev-parse', 'HEAD') } } }));
    const r = step(p, ['run', 'framework'], { env: { GITHUB_EVENT_NAME: 'pull_request', GITHUB_EVENT_PATH: event } });
    expect([r.status, r.stdout.match(/::notice::SHIP_KEY/g)?.length]).toEqual([0, 1]);
  });

  it('exits 1 with each problem, and 2 on a wrong argument', () => {
    const p = project({ 'pipeline/secrets.txt': 'units: A\n' });
    const run = (...args) => spawnSync(process.execPath, [script('stage-secrets.mjs'), ...args], { cwd: p.root, encoding: 'utf8' });
    expect([run('check').status, run('check').stderr]).toEqual([1, expect.stringContaining('stage-secrets: pipeline/secrets.txt line 1: no job units')]);
    expect(run('write').status).toBe(1);
    for (const args of [[], ['x'], ['check', 'x'], ['propose', '--secrets', 'a-b']]) expect([args, run(...args).status]).toEqual([args, 2]);
  });
});

describe('the first list', () => {
  const FILES = {
    'pipeline/install.sh': 'echo "//r/:_authToken=${REG_KEY}" > ~/.npmrc\nnpm ci\n',
    'pipeline/unit.sh': '# OLD_KEY went away\nnpm test\n',
    'package.json': '{"scripts":{"test":"node tools/run.mjs","other":"node tools/other.mjs"}}\n',
    'tools/run.mjs': "import './deep.mjs';\n",
    'tools/deep.mjs': 'const key = process.env.UNIT_KEY;\n',
    'tools/other.mjs': 'process.env.OTHER_KEY;\n',
    'pipeline/end-to-end.sh': 'npm ci\nnpx playwright test\n',
    'e2e/login.spec.js': 'process.env.LOGIN_KEY;\n',
    'pipeline/deploy.sh': 'ship --token "$PROD_KEY" --region "$REGION"\nexport GH_TOKEN="$github_token"\n',
    'pipeline/branch/create.sh': 'gh api repos/x\n',
    'pipeline/branch/deploy.sh': 'ship --token "$PROD_KEY"\n',
  };

  // covers integration: a-stage-gets-only-the-secrets-it-names#4, a-stage-gets-only-the-secrets-it-names#5
  it('is drafted from what the scripts, and the files and npm scripts they run, use', () => {
    const p = project(FILES);
    const { jobs, ask } = draftSecrets(p.root, ['REG_KEY', 'UNIT_KEY', 'OTHER_KEY', 'LOGIN_KEY', 'PROD_KEY', 'OLD_KEY', 'NOWHERE_KEY']);
    expect(Object.fromEntries(Object.entries(jobs).filter(([, given]) => given.length > 0))).toEqual({
      install: ['REG_KEY'], unit: ['UNIT_KEY'], deploy: ['PROD_KEY', 'github_token'], 'branch-create': ['github_token'], 'branch-deploy': ['PROD_KEY'],
    });
    const about = (text) => ask.filter((line) => line.includes(text));
    expect(about('LOGIN_KEY')).toEqual([expect.stringContaining('e2e/login.spec.js')]);
    expect(about('OTHER_KEY')).toEqual([expect.stringContaining('tools/other.mjs')]);
    expect(about('NOWHERE_KEY')).toEqual([expect.stringContaining('no file of the project names it')]);
    expect(about('PROD_KEY')).toEqual([expect.stringContaining('branch-deploy use it')]);
    // covers integration: a-stage-gets-only-the-secrets-it-names#7
    expect(about('pipeline/install.sh')).toEqual([expect.stringContaining('pipeline/end-to-end.sh installs packages itself')]);
    expect(parseSecrets(listText(jobs)).jobs).toEqual(jobs);
  });

  // covers integration: a-stage-gets-only-the-secrets-it-names#4
  it('asks about a secret one script uses and a file no script was seen to run names too', () => {
    const p = project({
      'pipeline/unit.sh': 'check "$TEST_KEY"\n',
      'pipeline/end-to-end.sh': 'npx playwright test\n',
      'playwright.config.ts': 'process.env.TEST_KEY;\n',
      'pipeline/deploy.sh': 'bash tools/ship\n./tools/send.pl\n',
      'tools/ship': 'send "$TEST_KEY"\n',
      'tools/send.pl': '$ENV{TEST_KEY}\n',
      'docs/keys.md': 'TEST_KEY is for tests.\n',
      '.env.example': 'TEST_KEY=\n',
      '.github/workflows/mine.yml': '# TEST_KEY\n',
    });
    const { jobs, ask } = draftSecrets(p.root, ['TEST_KEY']);
    expect([jobs.unit, jobs['end-to-end'], jobs.deploy]).toEqual([['TEST_KEY'], [], ['TEST_KEY']]);
    // Named by a script but in a language the draft does not read, or named by none.
    expect(ask).toEqual([expect.stringMatching(/^TEST_KEY: .* to run them: playwright\.config\.ts, tools\/send\.pl\. /)]);
  });

  // covers integration: a-stage-gets-only-the-secrets-it-names#5
  it('lists the token for a script that calls gh, which then finds it', () => {
    const p = project({ 'pipeline/deploy.sh': `# ships\ngh release view || true\n${spy('deploy')}`, 'pipeline/unit.sh': 'echo through the night\n' });
    const { jobs, ask } = draftSecrets(p.root, []);
    expect([jobs.deploy, jobs.unit, ask]).toEqual([['github_token'], [], []]);
    p.write('pipeline/secrets.txt', listText(jobs));
    expect(step(p, ['run', 'deploy']).had).toEqual(['deploy: github_token GH_TOKEN']);
  });

  it('is drafted from the variables the scripts read when the names are not known, saying so', () => {
    const { jobs, ask } = draftSecrets(project(FILES).root, null);
    expect(jobs.deploy).toEqual(['PROD_KEY', 'REGION', 'github_token']);
    expect(jobs.unit).toEqual(['UNIT_KEY']);
    expect(ask[0]).toMatch(/only variables the scripts read.*REGION/);
  });

  it('is printed with what to ask and how to finish, and not again once the file exists', () => {
    const p = project(FILES);
    const run = () => spawnSync(process.execPath, [script('stage-secrets.mjs'), 'propose', '--secrets', 'REG_KEY,LOGIN_KEY'], { cwd: p.root, encoding: 'utf8' });
    expect(run().stdout).toContain('\ninstall: REG_KEY\n');
    expect(run().stdout).toContain('- LOGIN_KEY: ');
    expect(run().stdout).toContain('stage-secrets.mjs write');
    expect(existsSync(join(p.root, 'pipeline/secrets.txt'))).toBe(false);
    p.write('pipeline/secrets.txt', LIST);
    expect(run().stdout).toContain('already has pipeline/secrets.txt');
  });
});
