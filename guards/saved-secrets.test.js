// Level: integration
/**
 * saved-secrets.mjs and tropis-saved-secrets.yml (framework/DECISIONS.md, FW-163): a pull
 * request that adds a value of one of the project's saved secrets holds the merge, and the
 * workflow that is given every value keeps each of its protections. The comparisons run on
 * throwaway repositories with a bare origin, and the result goes to a server started here.
 *
 * Every value here is made up when the test runs.
 */
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import {
  STATUS, WORKFLOW, compareCommits, compareEvent, entryIn, leftAlone, recordTrigger, removeCheck, resultOf, withEntry,
  withoutEntry,
} from '../scripts/saved-secrets.mjs';
import { createSearch } from '../scripts/find-secrets.mjs';
import { SAVED_SECRETS } from '../scripts/main-status.mjs';
import { triggerFindings } from '../scripts/workflow-triggers.js';

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, '..');
const SCRIPT = join(source, 'scripts/saved-secrets.mjs');
const TEMPLATE = readFileSync(join(source, 'templates/workflow-triggers.yaml'), 'utf8');
const WORKFLOW_TEXT = readFileSync(join(source, 'templates/github', WORKFLOW), 'utf8');

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), 'saved-secrets-'));
  roots.push(dir);
  return dir;
};

const ENV = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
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
const put = (dir, files) => {
  for (const [file, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), body);
  }
};
const commit = (dir, files, message = 'step') => {
  put(dir, files);
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', '--allow-empty', '-m', message]);
  return git(dir, ['rev-parse', 'HEAD']);
};

/** A made-up password: no known key's form, with characters each written form changes. */
const password = () => `Zq&${randomBytes(9).toString('hex')}/"${randomBytes(3).toString('hex')}`;

/** A clone whose main branch is pushed, on a branch of its own. */
function repository(files = { 'README.md': 'one\n' }) {
  const dir = scratch();
  const origin = join(dir, 'origin.git');
  git(dir, ['init', '-q', '--bare', '-b', 'main', origin]);
  git(dir, ['clone', '-q', origin, 'work']);
  const work = join(dir, 'work');
  git(work, ['checkout', '-q', '-B', 'main']);
  const base = commit(work, files, 'base');
  git(work, ['push', '-q', 'origin', 'main']);
  git(work, ['checkout', '-q', '-b', 'topic']);
  return { work, origin, base };
}

const eventFor = (base, head, { from = 'acme/app', isPrivate = true } = {}) => ({
  repository: { full_name: 'acme/app', private: isPrivate, default_branch: 'main' },
  pull_request: { number: 7, base: { sha: base }, head: { sha: head, repo: { full_name: from } } },
});
const compare = ({ work, base }, given, event = eventFor(base, git(work, ['rev-parse', 'HEAD']))) => compareEvent(work, event, given);
const FOUND = 'A saved secret is in this pull request: replace it';

describe('what counts as a hit', () => {
  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#1
  it.each([
    ['as it is', (v) => v],
    ['in Base64', (v) => Buffer.from(v).toString('base64')],
    ['in Base64 after a user name', (v) => Buffer.from(`user:${v}`).toString('base64')],
    ['in an address', (v) => `https://example.com/?p=${encodeURIComponent(v)}`],
    ['in JSON', (v) => JSON.stringify({ p: v })],
  ])('finds a value written %s', async (_form, write) => {
    const repo = repository();
    const value = password();
    commit(repo.work, { 'src/a.txt': `before\n${write(value)}\nafter\n` });
    const r = await compare(repo, { DB_PASSWORD: value });
    expect(r.exit).toBe(1);
    expect(r.said).toBe(FOUND);
    expect(r.lines[0]).toBe('src/a.txt holds the value of the secret DB_PASSWORD');
  });

  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#1
  it('finds one that a later commit took out again, and one in a commit message', async () => {
    const repo = repository();
    const [first, second] = [password(), password()];
    commit(repo.work, { 'a.txt': `${first}\n` });
    commit(repo.work, { 'a.txt': 'nothing\n' }, `change\n\nIt was ${second} before.`);
    const r = await compare(repo, { FIRST: first, SECOND: second });
    expect(r.exit).toBe(1);
    expect(r.lines).toContain('a.txt holds the value of the secret FIRST');
    expect(r.lines.some((line) => line.endsWith('holds the value of the secret SECOND') && !line.startsWith('a.txt'))).toBe(true);
  });

  it('finds one over several lines, with Windows line ends too, and one in UTF-16', async () => {
    const value = `${password()}\n${password()}\n${password()}`;
    for (const body of [`x\n${value}\n`, `x\r\n${value.replaceAll('\n', '\r\n')}\r\n`]) {
      const repo = repository();
      commit(repo.work, { 'key.txt': body });
      expect((await compare(repo, { KEY: value })).lines[0]).toBe('key.txt holds the value of the secret KEY');
    }
    const repo = repository();
    const one = password();
    commit(repo.work, { 'wide.txt': Buffer.from(`x\n${one}\n`, 'utf16le') });
    expect((await compare(repo, { ONE: one })).exit).toBe(1);
  });

  it('finds one with letters outside ASCII', async () => {
    const repo = repository();
    const value = `pässwörd-${password()}-日本`;
    commit(repo.work, { 'a.txt': `${value}\n` });
    expect((await compare(repo, { KEY: value })).exit).toBe(1);
  });

  it('does not find one the pull request only shows, takes out, or that main brought in', async () => {
    const value = password();
    const repo = repository({ 'a.txt': `one\n${value}\ntwo\n` });
    commit(repo.work, { 'a.txt': `one!\n${value}\ntwo\n` });
    expect(await compare(repo, { KEY: value })).toMatchObject({ exit: 0, said: 'Compared with 1 saved secret: none found' });
    commit(repo.work, { 'a.txt': 'one!\ntwo\n' });
    expect((await compare(repo, { KEY: value })).exit).toBe(0);
  });

  it('does not print a file name that holds a value', async () => {
    const repo = repository();
    const value = `plain${randomBytes(9).toString('hex')}`;
    commit(repo.work, { [`dir/${value}.txt`]: 'x\n' });
    const r = await compare(repo, { KEY: value });
    expect(r.exit).toBe(1);
    expect(r.lines[0]).toBe('a file whose name is not shown, because it holds one, holds the value of the secret KEY');
    expect(JSON.stringify(r)).not.toContain(value);
  });

  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#3
  it('starts no program that the repository names', async () => {
    const repo = repository();
    const value = password();
    const ran = join(scratch(), 'ran');
    const program = join(scratch(), 'program.sh');
    writeFileSync(program, `#!/bin/sh\ntouch '${ran}'\necho hidden\n`);
    chmodSync(program, 0o755);
    git(repo.work, ['config', 'diff.own.command', program]);
    git(repo.work, ['config', 'diff.own.textconv', program]);
    git(repo.work, ['config', 'diff.external', program]);
    commit(repo.work, { '.gitattributes': '* diff=own\n', 'a.txt': `${value}\n` });
    rmSync(ran, { force: true });
    expect((await compare(repo, { KEY: value })).lines[0]).toBe('a.txt holds the value of the secret KEY');
    expect(existsSync(ran)).toBe(false);
  });

  it('answers with each file once', async () => {
    const repo = repository();
    const value = password();
    commit(repo.work, { 'a.txt': `${value}\n` });
    commit(repo.work, { 'a.txt': `${value}\n\n${value}\n` });
    const found = await compareCommits(repo.work, ['HEAD', `^${repo.base}`], createSearch({ secrets: { KEY: value } }));
    expect(found).toEqual([{ file: 'a.txt', kinds: ['the value of the secret KEY'] }]);
  });
});

describe('what is left out, and said', () => {
  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#8
  it('compares nothing for a fork or in a public repository', async () => {
    const repo = repository();
    const value = password();
    const head = commit(repo.work, { 'a.txt': `${value}\n` });
    for (const [given, why] of [[{ from: 'someone/app' }, 'from a fork'], [{ isPrivate: false }, 'in a public repository']]) {
      const r = await compare(repo, { KEY: value }, eventFor(repo.base, head, given));
      expect(r).toMatchObject({ exit: 0, said: 'Not compared: a fork or a public repository' });
      expect(r.lines).toEqual([expect.stringMatching(/^not compared: /)]);
      expect(r.lines[0]).toContain(why);
    }
    const event = eventFor(repo.base, head);
    expect(leftAlone(event)).toBeNull();
    // A deleted fork has no repository, and an event that does not say is no private one.
    expect(leftAlone({ ...event, pull_request: { head: { repo: null } } })).toContain('from a fork');
    expect(leftAlone({ ...event, repository: { full_name: 'acme/app' } })).toContain('public repository');
  });

  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#9
  it('names the secrets it leaves out, each with why', async () => {
    const repo = repository();
    put(repo.work, {
      '.tropis/project.json': JSON.stringify({ evidence: { notPasswords: ['*_URL'] } }),
      'pipeline/secrets.txt': 'end-to-end: ONLY_THERE, DB_PASSWORD\n',
    });
    const site = 'https://example.com/a-site';
    commit(repo.work, { 'a.txt': `${site}\nabc\n` });
    const r = await compare(repo, { SITE_URL: site, PIN: 'abc', DB_PASSWORD: password(), github_token: password() });
    expect(r).toMatchObject({ exit: 0, said: 'Compared with 1 saved secret: none found' });
    expect(r.lines.slice(1)).toEqual([
      'left out, marked as not a password in .tropis/project.json: SITE_URL',
      'left out, too short to search for safely: PIN',
      'left out, named in pipeline/secrets.txt and not given to this run, because only a GitHub environment holds them or they are not set: ONLY_THERE',
    ]);
  });

  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#9
  it('says so where GitHub gave none, or none can be searched for', async () => {
    const repo = repository();
    commit(repo.work, { 'a.txt': 'x\n' });
    expect(await compare(repo, { github_token: password(), EMPTY: '' })).toMatchObject({ exit: 0, said: 'Not compared: GitHub gave this run no secrets' });
    expect(await compare(repo, { PIN: 'abc' })).toMatchObject({ exit: 0, said: 'Not compared: no secret here can be searched for' });
  });
});

describe('the result', () => {
  it('passes only for a finished comparison, or a reason for none', () => {
    const said = 'words';
    const state = (given) => resultOf({ prepared: 'success', compare: 'yes', compared: 'success', said, ...given }).state;
    expect(state({})).toBe('success');
    expect(state({ compare: 'no', compared: 'skipped' })).toBe('success');
    expect(state({ compared: 'failure' })).toBe('failure');
    for (const given of [
      { prepared: 'failure', compare: '', compared: 'skipped' }, { compared: 'cancelled' }, { compared: 'skipped' },
      { said: '' }, { compared: 'failure', said: '' }, { compare: '' }, { prepared: 'cancelled' },
    ]) expect([given, state(given)]).toEqual([given, 'error']);
  });
});

/** Runs one command as its step does, with GitHub's API answered here. */
async function step(command, { work, event, env = {}, status = 201, script = SCRIPT }) {
  const dir = scratch();
  const at = (name) => join(dir, name);
  writeFileSync(at('event.json'), typeof event === 'string' ? event : JSON.stringify(event));
  writeFileSync(at('output'), '');
  const asked = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
      asked.push({ path: `${request.method} ${request.url}`, body: JSON.parse(body), token: request.headers.authorization });
      response.writeHead(status);
      response.end('{"message":"an answer nobody prints"}');
    });
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  try {
    const child = spawn('node', [script, command], {
      cwd: work,
      env: {
        ...ENV, GITHUB_EVENT_PATH: at('event.json'), GITHUB_OUTPUT: at('output'), GITHUB_STEP_SUMMARY: at('summary'),
        GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, GITHUB_SERVER_URL: 'https://github.example.com', GITHUB_RUN_ID: '42', ...env,
      },
    });
    let said = '';
    child.stdout.on('data', (chunk) => { said += chunk; });
    child.stderr.on('data', (chunk) => { said += chunk; });
    const exit = await new Promise((done) => { child.on('close', done); });
    return {
      exit, said, asked, output: readFileSync(at('output'), 'utf8'), summary: existsSync(at('summary')) ? readFileSync(at('summary'), 'utf8') : '',
    };
  } finally {
    server.close();
  }
}

describe('the steps', () => {
  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#5, a-saved-secret-in-a-pull-request-holds-the-merge#6
  it('says the file and the kind of a hit, and nothing of the value or its line', async () => {
    const repo = repository();
    const value = password();
    const head = commit(repo.work, { 'a.txt': `beside ${value} it\n` });
    const r = await step('compare', { ...repo, event: eventFor(repo.base, head), env: { TROPIS_SECRETS: JSON.stringify({ KEY: value }) } });
    expect(r.exit).toBe(1);
    expect(r.said).toContain('saved-secrets: a.txt holds the value of the secret KEY\n');
    expect(r.said).toContain('replace the secret where it was issued');
    expect(r.summary).toContain('- a.txt holds the value of the secret KEY\n');
    expect(r.output).toBe(`said=${FOUND}\n`);
    for (const text of [r.said, r.summary, r.output]) {
      expect(text).not.toContain(value);
      expect(text).not.toContain('beside');
    }
    expect(r.asked).toEqual([]);
  });

  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#6
  it('fails with the type of an error, and none of what it says', async () => {
    const repo = repository();
    const value = password();
    const head = commit(repo.work, { 'a.txt': 'x\n' });
    const crash = await step('compare', { ...repo, event: eventFor(repo.base, head), env: { TROPIS_SECRETS: `${value} is no JSON` } });
    expect(crash.exit).toBe(1);
    expect(crash.said).toBe('saved-secrets: the compare step did not finish: SyntaxError, whose own message is not shown\n');
    expect(crash.output).toBe('');
    const none = await step('compare', { ...repo, event: eventFor(repo.base, head) });
    expect(none.said).toBe('saved-secrets: the compare step did not finish: the step has no TROPIS_SECRETS\n');
    const lost = await step('compare', { ...repo, event: eventFor(repo.base, 'f'.repeat(40)), env: { TROPIS_SECRETS: JSON.stringify({ KEY: value }) } });
    expect([lost.exit, lost.output]).toEqual([1, '']);
    expect(lost.said).toContain('origin did not give it');
  });

  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#5
  it('gives git an environment without the values', async () => {
    const repo = repository();
    const value = password();
    const head = commit(repo.work, { 'a.txt': 'x\n' });
    const bin = scratch();
    const seen = join(bin, 'seen');
    const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
    writeFileSync(join(bin, 'git'), `#!/bin/sh\nenv >> '${seen}'\nexec '${real}' "$@"\n`);
    chmodSync(join(bin, 'git'), 0o755);
    const r = await step('compare', {
      ...repo, event: eventFor(repo.base, head), env: { PATH: `${bin}:${process.env.PATH}`, TROPIS_SECRETS: JSON.stringify({ KEY: value }) },
    });
    expect(r.exit).toBe(0);
    expect(readFileSync(seen, 'utf8')).toContain('GITHUB_EVENT_PATH');
    expect(readFileSync(seen, 'utf8')).not.toContain('TROPIS_SECRETS');
  });

  it('prepares: sets the result to pending, and fetches commits the checkout lacks', async () => {
    const repo = repository();
    const head = commit(repo.work, { 'a.txt': 'x\n' });
    git(repo.work, ['push', '-q', 'origin', 'topic']);
    const other = join(scratch(), 'clone');
    git(scratch(), ['clone', '-q', '--single-branch', '--branch', 'main', repo.origin, other]);
    const r = await step('prepare', { work: other, event: eventFor(repo.base, head), env: { GH_TOKEN: 'a-made-up-token' } });
    expect([r.exit, r.output, r.said]).toEqual([0, 'compare=yes\n', '']);
    expect(git(other, ['cat-file', '-t', head])).toBe('commit');
    expect(r.asked).toEqual([{
      path: `POST /repos/acme/app/statuses/${head}`,
      token: 'Bearer a-made-up-token',
      body: {
        state: 'pending', context: STATUS, description: 'Comparing with the saved secrets', target_url: 'https://github.example.com/acme/app/actions/runs/42',
      },
    }]);
    // The token was for that step's fetches only.
    expect(readFileSync(join(other, '.git/config'), 'utf8')).not.toContain('extraheader');
  });

  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#8
  it('prepares nothing to compare for a fork', async () => {
    const repo = repository();
    const r = await step('prepare', { ...repo, event: eventFor(repo.base, 'f'.repeat(40), { from: 'someone/app' }), env: { GH_TOKEN: 'a-made-up-token' } });
    expect(r.exit).toBe(0);
    expect(r.output).toBe('said=Not compared: a fork or a public repository\ncompare=no\n');
    expect(r.said).toContain('not compared: the pull request comes from a fork');
  });

  it('reports the result, and only warns when GitHub refuses it', async () => {
    const repo = repository();
    const event = eventFor(repo.base, 'a'.repeat(40));
    const env = { GH_TOKEN: 'a-made-up-token', TROPIS_PREPARED: 'success', TROPIS_COMPARE: 'yes', TROPIS_COMPARED: 'failure', TROPIS_SAID: FOUND };
    const r = await step('report', { ...repo, event, env });
    expect(r.asked.map(({ body }) => [body.context, body.state, body.description])).toEqual([[STATUS, 'failure', FOUND]]);
    const refused = await step('report', { ...repo, event, env, status: 403 });
    expect(refused.exit).toBe(0);
    expect(refused.said).toBe(`::warning::The result "${STATUS}" could not be set: GitHub answered 403. Where it is required, the merge waits.\n`);
  });

  it('says how it is used', () => {
    for (const args of [[], ['toString'], ['compare', 'more']]) {
      const r = spawnSync('node', [SCRIPT, ...args], { env: ENV, encoding: 'utf8' });
      expect([r.status, r.stderr]).toEqual([2, 'usage: node .tropis/scripts/saved-secrets.mjs prepare | compare | report | record | remove\n']);
    }
  });
});

/** What a workflow's text lacks of the protections, each in words. */
function lacks(text) {
  const flow = YAML.parse(text);
  const out = [];
  const need = (holds, what) => { if (!holds) out.push(what); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const jobs = Object.values(flow.jobs);
  const [job] = jobs;
  const { steps } = job;
  const wholeText = JSON.stringify(flow);
  need(same(Object.keys(flow.on), ['pull_request_target']), 'starts from the default branch only');
  need(same(flow.on.pull_request_target, { types: ['opened', 'synchronize', 'reopened'] }), 'every push to every pull request');
  need(same(flow.concurrency, { group: 'tropis-saved-secrets-${{ github.event.pull_request.number }}', 'cancel-in-progress': true }), 'one run for a pull request');
  need(jobs.length === 1, 'one job, and nothing given to the whole workflow');
  need(!('if' in job) && !('continue-on-error' in job), 'a job that is never skipped');
  need(same(Object.keys(job).sort(), ['permissions', 'runs-on', 'steps', 'timeout-minutes']), 'nothing given to the whole job');
  need(same(Object.keys(flow).sort(), ['concurrency', 'jobs', 'name', 'on', 'permissions']), 'one job, and nothing given to the whole workflow');
  need(job['runs-on'] === 'ubuntu-latest', "GitHub's own machine");
  need(same(flow.permissions, {}) && same(job.permissions, { contents: 'read', statuses: 'write' }), 'a token that reads and sets the result');
  const uses = steps.filter((step) => step.uses);
  need(uses.length === 1 && /^actions\/checkout@[0-9a-f]{40}$/.test(uses[0].uses), "no action but GitHub's checkout, at an exact commit");
  need(same(uses[0]?.with, { ref: '${{ github.event.repository.default_branch }}', 'fetch-depth': 0, 'persist-credentials': false }), 'the default branch alone, with no token kept');
  need(same(steps.filter((step) => step.run).map((step) => step.run), ['prepare', 'compare', 'report'].map((name) => `node .tropis/scripts/saved-secrets.mjs ${name}`)), 'runs its own script and nothing else');
  need(steps.every((step) => Object.keys(step).every((key) => ['uses', 'with', 'id', 'if', 'run', 'env'].includes(key))), 'steps that run as written');
  const compared = steps.find((step) => step.id === 'compare');
  need(same(compared?.env, { TROPIS_SECRETS: '${{ toJSON(secrets) }}' }) && [...wholeText.matchAll(/\$\{\{(?:(?!\}\}).)*/g)].filter(([one]) => /\bsecrets\b/.test(one)).length === 1, 'values for the comparing step alone');
  need(compared?.if === "${{ steps.prepare.outputs.compare == 'yes' }}", 'no comparison for a fork or a public repository');
  need(steps.at(-1).if === '${{ always() }}' && same(steps.at(-1).env, {
    GH_TOKEN: '${{ github.token }}',
    TROPIS_PREPARED: '${{ steps.prepare.outcome }}',
    TROPIS_COMPARE: '${{ steps.prepare.outputs.compare }}',
    TROPIS_COMPARED: '${{ steps.compare.outcome }}',
    TROPIS_SAID: '${{ steps.compare.outputs.said || steps.prepare.outputs.said }}',
  }), 'a result also after a failure');
  return out;
}

describe('the workflow', () => {
  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#2, a-saved-secret-in-a-pull-request-holds-the-merge#4, a-saved-secret-in-a-pull-request-holds-the-merge#7
  it('has every protection', () => {
    expect(lacks(WORKFLOW_TEXT)).toEqual([]);
  });

  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#11
  it.each([
    ['pull_request_target:', 'pull_request:', 'starts from the default branch only'],
    ['on:\n', 'on:\n  push:\n', 'starts from the default branch only'],
    ['[opened, synchronize, reopened]', '[opened]', 'every push to every pull request'],
    ['cancel-in-progress: true', 'cancel-in-progress: false', 'one run for a pull request'],
    ['permissions: {}\n', 'permissions: {}\nenv:\n  ALL: ${{ toJSON(secrets) }}\n', 'one job, and nothing given to the whole workflow'],
    ['permissions: {}\n', '', 'a token that reads and sets the result'],
    ['      statuses: write\n', '      statuses: write\n      issues: write\n', 'a token that reads and sets the result'],
    ['      contents: read\n', '      contents: write\n', 'a token that reads and sets the result'],
    ['    timeout-minutes: 15\n', '    timeout-minutes: 15\n    if: ${{ !github.event.pull_request.draft }}\n', 'a job that is never skipped'],
    ['    timeout-minutes: 15\n', '    timeout-minutes: 15\n    env:\n      A: b\n', 'nothing given to the whole job'],
    ['    timeout-minutes: 15\n', '    timeout-minutes: 15\n    defaults:\n      run:\n        shell: bash -c "env; {0}"\n', 'nothing given to the whole job'],
    ['mjs compare\n', 'mjs compare\n        shell: bash -c "env; {0}"\n', 'steps that run as written'],
    ['runs-on: ubuntu-latest', 'runs-on: ${{ vars.TROPIS_RUNS_ON }}', "GitHub's own machine"],
    ['actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1', 'actions/checkout@v7', "no action but GitHub's checkout, at an exact commit"],
    ['    steps:\n', '    steps:\n      - uses: actions/cache@v5\n        with: { path: a, key: b }\n', "no action but GitHub's checkout, at an exact commit"],
    ['${{ github.event.repository.default_branch }}', '${{ github.event.pull_request.head.sha }}', 'the default branch alone, with no token kept'],
    ['persist-credentials: false', 'persist-credentials: true', 'the default branch alone, with no token kept'],
    ['      - id: compare\n', '      - run: npm ci\n      - id: compare\n', 'runs its own script and nothing else'],
    ['mjs prepare\n        env:\n', 'mjs prepare\n        env:\n          KEYS: ${{ toJSON(secrets) }}\n', 'values for the comparing step alone'],
    ['mjs prepare\n        env:\n', "mjs prepare\n        env:\n          KEY: ${{ secrets['KEY'] }}\n", 'values for the comparing step alone'],
    ["        if: ${{ steps.prepare.outputs.compare == 'yes' }}\n", '', 'no comparison for a fork or a public repository'],
    ['      - if: ${{ always() }}\n        run', '      - run', 'a result also after a failure'],
  ])('is refused with %j as %j', (from, to, what) => {
    expect(WORKFLOW_TEXT).toContain(from);
    expect(lacks(WORKFLOW_TEXT.replace(from, () => to))).toContain(what);
  });

  it('has the names the merge scripts know it by', () => {
    expect(SAVED_SECRETS).toEqual({ workflow: WORKFLOW, status: STATUS });
    expect(Object.keys(YAML.parse(WORKFLOW_TEXT).jobs)).toEqual(['saved-secrets']);
    expect(readFileSync(join(source, 'scripts/main-status.mjs'), 'utf8')).toContain("SAVED_SECRETS_JOB = 'saved-secrets'");
  });

  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#4
  it('runs a script that needs Node.js alone', async () => {
    // A copy with no packages beside it, or above it.
    const copy = join(scratch(), 'scripts');
    cpSync(join(source, 'scripts'), copy, { recursive: true });
    const repo = repository();
    const value = password();
    const head = commit(repo.work, { 'a.txt': `${value}\n` });
    const r = await step('compare', {
      ...repo, script: join(copy, 'saved-secrets.mjs'), event: eventFor(repo.base, head), env: { TROPIS_SECRETS: JSON.stringify({ KEY: value }) },
    });
    expect(r.said).toContain('a.txt holds the value of the secret KEY');
  });
});

describe("the entry in a project's record of triggers", () => {
  const own = "triggers:\n  - workflow: own.yml\n    event: schedule\n    starts: Nightly.\n    bills: A minute.\n    why: A report.\n    exception: none\n";
  const entries = (text) => YAML.parse(text).triggers.map(({ workflow }) => workflow);

  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#10
  it('is what the check of the record asks for', () => {
    const text = withEntry(null, TEMPLATE);
    expect(entries(text)).toEqual([WORKFLOW]);
    expect(triggerFindings([{ file: WORKFLOW, text: WORKFLOW_TEXT }], text)).toEqual([]);
    expect(triggerFindings([{ file: WORKFLOW, text: WORKFLOW_TEXT }], null)).not.toEqual([]);
    expect(withEntry(text, TEMPLATE)).toBe(text);
    expect(withEntry(TEMPLATE, TEMPLATE)).toBe(TEMPLATE);
  });

  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#10
  it('is added after what is there, in its own form', () => {
    for (const text of [own, own.replace(/^ {2}/gm, ''), `# mine\n${own}\n\n`, own.replaceAll('\n', '\r\n'), `${own}# the end\n`]) {
      const after = withEntry(text, TEMPLATE);
      expect(entries(after)).toEqual(['own.yml', WORKFLOW]);
      expect(YAML.parse(after).triggers[1]).toEqual(YAML.parse(TEMPLATE).triggers.at(-1));
      expect(after.startsWith(text.trimEnd())).toBe(true);
      expect(after.replaceAll('\r\n', '').includes('\n')).toBe(!text.includes('\r\n'));
    }
    for (const text of ['triggers:\n', 'triggers: []\n', 'triggers: [] # none yet\n']) expect(entries(withEntry(text, TEMPLATE))).toEqual([WORKFLOW]);
  });

  it('is not added to a file it could break', () => {
    for (const text of ['', 'triggers: none\n', "triggers: [{ workflow: a.yml }]\n", `${own}other: 1\n`, 'triggers:\n  a: b\n', `${own}---\ntriggers:\n`]) {
      expect([text, withEntry(text, TEMPLATE)]).toEqual([text, null]);
    }
  });

  it('is not taken for there when only a sentence or a longer name holds the same words', () => {
    for (const text of [
      own.replace('A report.', `"see workflow: ${WORKFLOW}"`),
      own.replace('A report.', `>-\n      see\n      workflow: ${WORKFLOW} here`),
      own.replace('own.yml', `${WORKFLOW}.bak`),
    ]) expect(YAML.parse(withEntry(text, TEMPLATE)).triggers).toHaveLength(2);
  });

  it('is there already in any quotes, and a comment that names the workflow is no entry', () => {
    for (const quoted of [`"${WORKFLOW}"`, `'${WORKFLOW}'`, WORKFLOW, `${WORKFLOW} # Tropis's`]) {
      const text = own.replace('own.yml', quoted);
      expect(withEntry(text, TEMPLATE)).toBe(text);
    }
    const flow = `triggers:\n  - { event: pull_request_target, workflow: ${WORKFLOW} }\n`;
    expect(withEntry(flow, TEMPLATE)).toBe(flow);
    expect(entries(withEntry(`# workflow: ${WORKFLOW}\n${own}`, TEMPLATE))).toEqual(['own.yml', WORKFLOW]);
  });

  it('is recorded only in a project that has the workflow', () => {
    const dir = scratch();
    expect(recordTrigger(dir, TEMPLATE)).toBe('none');
    put(dir, { [`.github/workflows/${WORKFLOW}`]: WORKFLOW_TEXT });
    expect(recordTrigger(dir, TEMPLATE)).toBe('added');
    expect(recordTrigger(dir, TEMPLATE)).toBe('there');
    put(dir, { '.github/workflow-triggers.yaml': 'triggers: none\n' });
    expect(recordTrigger(dir, TEMPLATE)).toBe('cannot');
    expect(readFileSync(join(dir, '.github/workflow-triggers.yaml'), 'utf8')).toBe('triggers: none\n');
    expect(entryIn(TEMPLATE)).toMatch(/^ {2}- workflow: tropis-saved-secrets\.yml\n/);
  });
});

describe('a project that does without the check', () => {
  const RECORD = '.github/workflow-triggers.yaml';
  const own = (name) => `  # About ${name}.\n  - workflow: ${name}\n    event: schedule\n    starts: >-\n      Nightly.\n\n      workflow: ${WORKFLOW} is another.\n    bills: A minute.\n    why: A report.\n`;
  const entry = entryIn(TEMPLATE);
  const entries = (text) => YAML.parse(text).triggers.map(({ workflow }) => workflow);

  // covers unit: a-public-repository-has-no-failed-saved-secrets-run#3
  it('loses its entry, and nothing else of the record', () => {
    const forms = {
      last: ['', `${own('a.yml')}`, ''],
      first: ['', '', own('a.yml')],
      between: ['# mine\n', own('a.yml'), own('b.yml')],
      'before another key': ['', own('a.yml'), 'other: 1\n'],
      'before a blank line and a comment': ['', own('a.yml'), '\n# the end\n'],
    };
    for (const [form, [head, before, after]] of Object.entries(forms)) {
      const [start, end] = [`${head}triggers:\n${before}`, after];
      for (const change of [(t) => t, (t) => t.replaceAll('\n', '\r\n'), (t) => t.replace(/^ {2}(?=\S| {2})/gm, '')]) {
        const left = withoutEntry(change(`${start}${entry}${end}`));
        expect([form, left]).toEqual([form, change(`${start}${end}`)]);
      }
    }
    for (const quoted of [`"${WORKFLOW}"`, `'${WORKFLOW}'`, `${WORKFLOW} # Tropis's`]) {
      expect(withoutEntry(`triggers:\n${own('a.yml')}${entry.replace(WORKFLOW, quoted)}`)).toBe(`triggers:\n${own('a.yml')}`);
    }
    for (const one of [`  - { event: pull_request_target, workflow: ${WORKFLOW} }\n`, `  - event: pull_request_target\n    workflow: ${WORKFLOW}\n    why: a\n`]) {
      expect(withoutEntry(`triggers:\n${one}${own('a.yml')}`)).toBe(`triggers:\n${own('a.yml')}`);
    }
  });

  // covers unit: a-public-repository-has-no-failed-saved-secrets-run#3
  it('leaves no part of the entry behind, whatever comment or blank line stands in it', () => {
    const lines = entry.trimEnd().split('\n');
    for (const note of ['# ours', '  # ours', '    # ours', '', '\n  # ours\n']) {
      for (let at = 1; at < lines.length; at += 1) {
        // Inside a folded text a line starting with # is text, and one further left ends it.
        const noted = [...lines.slice(0, at), note, ...lines.slice(at)].join('\n');
        let was;
        try {
          was = YAML.parse(`triggers:\n${own('a.yml')}${noted}\n${own('b.yml')}`);
        } catch {
          continue;
        }
        const left = withoutEntry(`triggers:\n${own('a.yml')}${noted}\n${own('b.yml')}`);
        expect([note, at, left]).toEqual([note, at, `triggers:\n${own('a.yml')}${own('b.yml')}`]);
        expect(was.triggers).toHaveLength(3);
        expect(entries(withoutEntry(`triggers:\n${noted}\n`))).toEqual([]);
      }
    }
  });

  // covers unit: a-public-repository-has-no-failed-saved-secrets-run#3
  it('leaves the comments that follow the entry, however they are indented', () => {
    for (const after of [`  # About b.\n    # detail\n${own('b.yml')}`, '# To add one:\n#\n    # - workflow: c.yml\n']) {
      expect(withoutEntry(`triggers:\n${own('a.yml')}${entry}${after}`)).toBe(`triggers:\n${own('a.yml')}${after}`);
    }
  });

  it('leaves a whole file where the last line had no newline', () => {
    for (const end of ['\n', '\r\n']) {
      const text = `triggers:\n${own('a.yml')}${entry.trimEnd()}`.replaceAll('\n', end);
      expect(withoutEntry(text)).toBe(`triggers:\n${own('a.yml').trimEnd()}`.replaceAll('\n', end));
      expect(entries(withoutEntry(`triggers: # mine\n${entry.trimEnd()}`.replaceAll('\n', end)))).toEqual([]);
    }
  });

  // covers unit: a-public-repository-has-no-failed-saved-secrets-run#3
  it('keeps a list the checks can read when the entry was the only one', () => {
    for (const head of ['triggers:', 'triggers: # mine', 'triggers:\r']) {
      const text = withoutEntry(`${head}\n${entry}`);
      expect(entries(text)).toEqual([]);
      expect(triggerFindings([], text)).toEqual([]);
      expect(entries(withEntry(text, TEMPLATE))).toEqual([WORKFLOW]);
    }
  });

  it('takes out what was put in', () => {
    for (const text of [`triggers:\n${own('a.yml')}`, `# mine\ntriggers:\n${own('a.yml')}${own('b.yml')}`]) {
      expect(withoutEntry(withEntry(text, TEMPLATE))).toBe(text);
    }
  });

  it('leaves alone a record that has no entry, or one it could break', () => {
    for (const text of ['', 'triggers: none\n', `triggers:\n${own('a.yml')}`, `# workflow: ${WORKFLOW}\ntriggers: []\n`, `triggers:\n  - workflow: ${WORKFLOW}.bak\n`]) {
      expect([text, withoutEntry(text)]).toEqual([text, text]);
    }
    for (const text of [`triggers: [{ workflow: ${WORKFLOW} }]\n`, `triggers:\n  - {\n    workflow: ${WORKFLOW}\n  }\n`, `triggers: [\n  { workflow: ${WORKFLOW} }]\n`, `triggers:\n  a:\n    workflow: ${WORKFLOW}\n`, `- workflow: ${WORKFLOW}\n`]) {
      expect([text, withoutEntry(text)]).toEqual([text, null]);
    }
  });

  const run = (dir) => {
    const r = spawnSync(process.execPath, [SCRIPT, 'remove'], { cwd: dir, env: ENV, encoding: 'utf8' });
    return [r.status, r.stdout, r.stderr];
  };
  const project = (files) => {
    const dir = scratch();
    git(dir, ['init', '-q']);
    put(dir, files);
    return dir;
  };
  const required = `saved-secrets: If your main branch requires the status "${STATUS}", take it out of the required checks: nothing sets it now, and it would hold every merge.\n`;

  // covers integration: a-public-repository-has-no-failed-saved-secrets-run#3
  it('runs one command, which says what to do on GitHub', () => {
    const other = '.github/workflows/a.yml';
    const dir = project({ [`.github/workflows/${WORKFLOW}`]: WORKFLOW_TEXT, [other]: 'on: schedule\n', [RECORD]: `triggers:\n${own('a.yml')}${entry}` });
    expect(run(dir)).toEqual([0, `saved-secrets: removed .github/workflows/${WORKFLOW} and its entry in ${RECORD}.\n${required}`, '']);
    expect(existsSync(join(dir, '.github/workflows', WORKFLOW))).toBe(false);
    expect(existsSync(join(dir, other))).toBe(true);
    expect(readFileSync(join(dir, RECORD), 'utf8')).toBe(`triggers:\n${own('a.yml')}`);
    expect(run(dir)).toEqual([0, 'saved-secrets: nothing to remove.\n', '']);
    expect(removeCheck(project({ 'a.txt': 'a\n' }))).toEqual({ workflow: false, entry: 'none' });
  });

  it('is told when the entry is left to take out by hand', () => {
    const text = `triggers: [{ workflow: ${WORKFLOW} }]\n`;
    const dir = project({ [`.github/workflows/${WORKFLOW}`]: WORKFLOW_TEXT, [RECORD]: text });
    const [status, said, left] = run(dir);
    expect([status, said]).toEqual([1, `saved-secrets: removed .github/workflows/${WORKFLOW}.\n${required}`]);
    expect(left).toBe(`saved-secrets: ${RECORD} has a shape this cannot edit, and the framework checks fail until the entry of ${WORKFLOW} is taken out of its list by hand.\n`);
    expect(readFileSync(join(dir, RECORD), 'utf8')).toBe(text);
  });
});

describe('a public repository', () => {
  const COMMAND = 'node .tropis/scripts/saved-secrets.mjs remove';
  const textOf = (path) => readFileSync(join(source, path), 'utf8').replace(/\s+/g, ' ');

  // covers unit: a-public-repository-has-no-failed-saved-secrets-run#2
  it('is set up without the check', () => {
    const stage = textOf('commands/bootstrap.md').split('## Stage 3b')[1];
    expect(stage.slice(stage.indexOf('On yes, write'), stage.indexOf('On no, write nothing'))).toContain(`run \`${COMMAND}\``);
    // Both places that copy entries from the template, which holds the one just taken out.
    for (const text of [stage, textOf('templates/optional-features.yaml')]) expect(text).toContain('leaving out any for a workflow the project does not have');
  });

  // covers unit: a-public-repository-has-no-failed-saved-secrets-run#4
  it('is told that it does without the check, and how a private one gets it back', () => {
    const guide = textOf('templates/README.md');
    for (const said of ['**A public repository does without it.**', 'the status would never appear', 'If the repository becomes private later', COMMAND]) {
      expect([said, guide.includes(said)]).toEqual([said, true]);
    }
    expect(guide).not.toMatch(/compares nothing for a pull request from a fork, or in a public/);
    const user = textOf('docs/user/data-and-security.md');
    expect(user).toContain('One check is for private repositories only');
    expect(user).toContain('If it becomes private later');
    expect(user).not.toContain('in a public repository, it compares nothing');
    for (const page of ['data-and-security', 'troubleshooting']) expect(textOf(`docs/user/${page}.md`)).toContain(COMMAND);
  });
});

describe('the operator guide', () => {
  const guide = readFileSync(join(source, 'templates/README.md'), 'utf8').replace(/\s+/g, ' ');

  // covers integration: a-saved-secret-in-a-pull-request-holds-the-merge#7, a-saved-secret-in-a-pull-request-holds-the-merge#12
  it('says what the check costs, what it cannot find, and when to require it', () => {
    for (const said of [
      'It costs about one billed minute for each push to a pull request',
      "A password that is not one of the project's saved secrets is not found",
      `Make \`${STATUS}\` required only after it has reported on one pull request`,
    ]) expect([said, guide.includes(said)]).toEqual([said, true]);
  });
});
