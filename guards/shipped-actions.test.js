// Level: unit
/**
 * Every outside action in the workflows Tropis ships is named by its full commit, with its
 * whole version in a comment beside it, so what runs in a project changes only when the
 * project takes a release. One action stands at one commit everywhere.
 *
 * This repository's own workflows are held to the same, at the same commits, apart from the
 * installed copies of the shipped ones.
 *
 * Also: this repository's script that looks for newer releases of those actions, against
 * git repositories made here. It asks GitHub nothing.
 *
 * Checks the source in this repository, not a project: it is not installed.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { outsideActions, ownWorkflows, standing, versionsOf, yamlFiles } from '../.github/scripts/shipped-actions.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES = join(ROOT, 'templates');
const SCRIPT = join(ROOT, '.github/scripts/shipped-actions.mjs');
const HOW = 'CONTRIBUTING.md, "The shipped workflows\' actions", says how';

/** Every `uses` a YAML text holds, however it is written. */
function usesIn(value) {
  if (Array.isArray(value)) return value.flatMap(usesIn);
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) =>
    (key === 'uses' && typeof inner === 'string' ? [inner] : usesIn(inner)));
}

/** @returns {string[]} what is wrong in one file, each with its line; empty when sound */
function problems(name, text) {
  const found = outsideActions(text);
  const out = found.filter((one) => one.problem).map((one) => `${name}:${one.line}: ${one.uses} ${one.problem}`);
  const read = usesIn(YAML.parse(text)).filter((uses) => !uses.startsWith('./')).sort();
  const seen = found.map((one) => one.uses).sort();
  if (JSON.stringify(read) !== JSON.stringify(seen)) {
    out.push(`${name}: a "uses" is not on a line of its own, so its version cannot be checked`);
  }
  return out;
}

/** @returns {string[]} the actions that stand at more than one commit or version */
function split(texts) {
  const at = new Map();
  for (const one of texts.flatMap(outsideActions).filter((o) => !o.problem)) {
    at.set(one.action, (at.get(one.action) ?? new Set()).add(`${one.commit} ${one.version}`));
  }
  return [...at].filter(([, pins]) => pins.size > 1).map(([action]) => action);
}

const COMMIT = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const workflow = (step) => `name: w\non: push\njobs:\n  one:\n    runs-on: ubuntu-latest\n    steps:\n      ${step}\n`;

describe('the outside actions in the shipped workflows', () => {
  const files = yamlFiles(TEMPLATES);
  const text = (file) => readFileSync(file, 'utf8');

  // covers unit: shipped-workflows-name-actions-by-exact-commit#1
  it('are each named by a full commit, with the version in a comment', () => {
    const found = files.flatMap((file) => problems(relative(ROOT, file), text(file)));
    expect({ found, how: HOW }).toEqual({ found: [], how: HOW });
  });

  // covers unit: shipped-workflows-name-actions-by-exact-commit#1
  it('are found: every workflow Tropis ships is read, and the actions they use', () => {
    const names = files.map((file) => relative(TEMPLATES, file));
    for (const name of ['github/tropis-pipeline.yml', 'github/tropis-docs.yml', 'pipeline-caller.yml']) {
      expect(names).toContain(name);
    }
    const actions = new Set(files.flatMap((file) => outsideActions(text(file)).map((one) => one.action)));
    expect(actions).toContain('actions/checkout');
  });

  // covers unit: shipped-workflows-name-actions-by-exact-commit#1
  it('stand at one commit each, wherever they are used', () => {
    expect(split(files.map(text))).toEqual([]);
  });

  // covers unit: shipped-workflows-name-actions-by-exact-commit#1
  it.each([
    ['a version tag', '- uses: actions/checkout@v7'],
    ['a whole version as a tag', '- uses: actions/checkout@v7.0.1 # v7.0.1'],
    ['a branch', '- uses: actions/checkout@main'],
    ['a shortened commit', '- uses: actions/checkout@3d3c42e # v7.0.1'],
    ['no reference', '- uses: actions/checkout'],
    ['a container image', '- uses: docker://alpine:3.20'],
    ['a commit without its version', `- uses: actions/checkout@${COMMIT}`],
    ['a commit with only the major version', `- uses: actions/checkout@${COMMIT} # v7`],
    ['a tag in quotes', '- uses: "actions/checkout@v7"'],
    ['a tag on a step with a name', '- name: get it\n        uses: actions/checkout@v7'],
    ['a tag in braces', '- { uses: actions/checkout@v7 }'],
    ['a tag under a quoted key', '- "uses": actions/checkout@v7'],
  ])('fail the check with %s', (_, step) => {
    expect(problems('w.yml', workflow(step))).toHaveLength(1);
  });

  it.each([
    ['a commit with its version', `- uses: actions/checkout@${COMMIT} # v7.0.1`],
    ['a part of an action', `- uses: actions/cache/restore@${COMMIT} # v6.1.0`],
    ["a file of the project's own", '- uses: ./.github/workflows/tropis-docs.yml'],
    ['a comment that names a tag', '# uses: actions/checkout@v7\n      - run: ls'],
  ])('pass it with %s', (_, step) => {
    expect(problems('w.yml', workflow(step))).toEqual([]);
  });

  // covers unit: shipped-workflows-name-actions-by-exact-commit#1
  it('fail it when an action and a part of it stand at two commits', () => {
    expect(split([
      workflow(`- uses: actions/cache@${COMMIT} # v6.1.0`),
      workflow(`- uses: actions/cache/restore@${OTHER} # v6.1.0`),
    ])).toEqual(['actions/cache']);
  });
});

describe("the outside actions in this repository's own workflows", () => {
  const own = ownWorkflows(ROOT);
  const text = (file) => readFileSync(file, 'utf8');

  // The self-check's export holds .github/; a composed project never runs this guard.
  // covers unit: tropis-own-workflows-name-actions-by-exact-commit#1
  it('are each named by a full commit, with the version in a comment', () => {
    expect(own.map((file) => basename(file))).toEqual(expect.arrayContaining(['ci.yml', 'try-candidate.yml']));
    const found = own.flatMap((file) => problems(relative(ROOT, file), text(file)));
    expect({ found, how: HOW }).toEqual({ found: [], how: HOW });
  });

  // covers unit: tropis-own-workflows-name-actions-by-exact-commit#1
  it('stand at the same commit as in the shipped workflows', () => {
    expect(split([...yamlFiles(TEMPLATES), ...own].map(text))).toEqual([]);
  });
});

describe('how a pinned action stands against its releases', () => {
  const versions = new Map([['v7.0.9', COMMIT], ['v7.0.10', OTHER], ['v6.9.9', 'c'.repeat(40)]]);

  it('reads an annotated tag as the commit it names, and leaves out what is no whole version', () => {
    const listing = [
      `${COMMIT}\trefs/tags/v7`, `${OTHER}\trefs/tags/v7.0.0`, `${COMMIT}\trefs/tags/v7.0.0^{}`,
      `${OTHER}\trefs/tags/v7.1.0-beta.1`, `${OTHER}\trefs/tags/v7.0.1`, '',
    ].join('\n');
    expect([...versionsOf(listing)]).toEqual([['v7.0.0', COMMIT], ['v7.0.1', OTHER]]);
  });

  it('compares versions as numbers', () => {
    expect(standing({ commit: COMMIT, version: 'v7.0.9' }, versions)).toEqual({ state: 'behind', newest: 'v7.0.10' });
    expect(standing({ commit: OTHER, version: 'v7.0.10' }, versions)).toEqual({ state: 'current', newest: 'v7.0.10' });
  });

  it('names a newer major version apart', () => {
    expect(standing({ commit: 'c'.repeat(40), version: 'v6.9.9' }, versions))
      .toEqual({ state: 'current', newest: 'v6.9.9', major: 'v7.0.10' });
  });

  it('says when a tag is gone or names another commit', () => {
    expect(standing({ commit: OTHER, version: 'v7.0.9' }, versions)).toEqual({ state: 'moved' });
    expect(standing({ commit: OTHER, version: 'v5.0.0' }, versions)).toEqual({ state: 'moved' });
  });
});

describe('looking for newer releases', () => {
  let dir;
  let remote;
  let work;
  const env = () => ({
    ...process.env, HOME: dir, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.com',
  });
  const git = (cwd, ...args) => {
    const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: env() });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const commitOf = (name, tag) => git(join(remote, name), 'rev-parse', `${tag}^{commit}`);
  const publish = (name, tag, ...options) => {
    const at = join(remote, name);
    git(at, 'commit', '-q', '--allow-empty', '-m', tag);
    git(at, 'tag', ...options, tag);
    return commitOf(name, tag);
  };
  const FILE = 'templates/github/w.yml';
  const write = (body) => writeFileSync(join(work, FILE), body);
  const read = () => readFileSync(join(work, FILE), 'utf8');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: work, encoding: 'utf8', env: env() });
    return { status: r.status, stdout: r.stdout, stderr: r.stderr };
  };
  const ask = (command) => run(command, '--from', remote);
  let first;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'shipped-actions-'));
    remote = join(dir, 'remote');
    work = join(dir, 'work');
    mkdirSync(join(work, 'templates/github'), { recursive: true });
    for (const name of ['actions/checkout', 'actions/cache']) {
      mkdirSync(join(remote, name), { recursive: true });
      git(join(remote, name), 'init', '-q');
    }
    first = { checkout: publish('actions/checkout', 'v7.0.1'), cache: publish('actions/cache', 'v6.1.0') };
    write([
      `      - uses: actions/checkout@${first.checkout} # v7.0.1`,
      '        with:',
      '          fetch-depth: 0',
      `        uses: actions/cache@${first.cache} # v6.1.0`,
      `        uses: actions/cache/restore@${first.cache} # v6.1.0`,
      '    uses: ./.github/workflows/tropis-docs.yml',
      '',
    ].join('\n'));
  });
  afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

  it('says so when every commit is the newest', () => {
    const r = ask('report');
    expect(r).toEqual({
      status: 0, stderr: '',
      stdout: 'actions/checkout v7.0.1: the newest release of its major version\n'
        + 'actions/cache v6.1.0: the newest release of its major version\n',
    });
    const before = read();
    expect(ask('update')).toMatchObject({ status: 0, stdout: expect.stringContaining('Nothing to update.\n') });
    expect(read()).toBe(before);
  });

  // covers unit: shipped-workflows-name-actions-by-exact-commit#2
  it('names a newer release, and update writes it everywhere and nothing else', () => {
    const newer = publish('actions/cache', 'v6.1.1', '-a', '-m', 'signed');
    const r = ask('report');
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('actions/cache v6.1.0: v6.1.1 is out. https://github.com/actions/cache/compare/v6.1.0...v6.1.1\n');
    const before = read();
    expect(ask('update')).toMatchObject({ status: 0, stdout: expect.stringContaining(`updated ${FILE}\n`) });
    expect(read()).toBe(before.replaceAll(`${first.cache} # v6.1.0`, `${newer} # v6.1.1`));
    expect(ask('report').status).toBe(0);
  });

  // covers unit: shipped-workflows-name-actions-by-exact-commit#2
  it('names a new major version, which update leaves alone', () => {
    publish('actions/checkout', 'v8.0.0');
    const before = read();
    const r = ask('report');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('actions/checkout v7.0.1: v8.0.0 is a new major version, which update does not take.');
    ask('update');
    expect(read()).toBe(before);
  });

  // covers unit: tropis-own-workflows-name-actions-by-exact-commit#2
  it("reads this repository's own workflows too, and leaves the installed copies alone", () => {
    const folder = join(work, '.github/workflows');
    mkdirSync(folder, { recursive: true });
    const line = `      - uses: actions/checkout@${first.checkout} # v7.0.1\n`;
    writeFileSync(join(folder, 'ci.yml'), line);
    writeFileSync(join(folder, 'tropis-pipeline.yml'), line);
    writeFileSync(join(folder, 'tropis-mine.yml'), line);
    write('on: push\n');
    writeFileSync(join(work, 'templates/github/tropis-pipeline.yml'), line);
    const newer = publish('actions/checkout', 'v7.0.2');
    expect(ask('report').status).toBe(1);
    expect(ask('update')).toMatchObject({ status: 0, stdout: expect.stringContaining('updated .github/workflows/ci.yml\n') });
    expect(readFileSync(join(folder, 'ci.yml'), 'utf8')).toBe(`      - uses: actions/checkout@${newer} # v7.0.2\n`);
    expect(readFileSync(join(folder, 'tropis-pipeline.yml'), 'utf8')).toBe(line);
    // No shipped workflow has this name, so it is the repository's own.
    expect(readFileSync(join(folder, 'tropis-mine.yml'), 'utf8')).toContain(newer);
    // The installed copy now lags the shipped one, which is no fault.
    expect(ask('report').status).toBe(0);
  });

  it('refuses a version tag in one of its own workflows', () => {
    mkdirSync(join(work, '.github/workflows'), { recursive: true });
    writeFileSync(join(work, '.github/workflows/ci.yml'), '      - uses: actions/checkout@v7\n');
    expect(ask('report')).toMatchObject({
      status: 2, stderr: expect.stringContaining('.github/workflows/ci.yml:1: actions/checkout@v7 is not named by a full commit'),
    });
  });

  it('never follows a tag that names another commit than the one pinned', () => {
    publish('actions/checkout', 'v7.0.2');
    git(join(remote, 'actions/cache'), 'tag', '-d', 'v6.1.0');
    const now = publish('actions/cache', 'v6.1.0');
    publish('actions/cache', 'v6.1.1');
    const before = read();
    const r = ask('report');
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(`actions/cache v6.1.0: the tag now names ${now}, and the workflows use ${first.cache}.`);
    expect(ask('update')).toMatchObject({ status: 1, stdout: expect.stringContaining('Nothing was updated.\n') });
    expect(read()).toBe(before);
  });

  it('stops with 2 when it cannot tell: no such repository, a tag in a workflow, two commits, no action', () => {
    rmSync(join(remote, 'actions/cache'), { recursive: true });
    expect(ask('report')).toMatchObject({ status: 2, stderr: expect.stringContaining('could not read the tags of actions/cache') });
    write('      - uses: actions/checkout@v7\n');
    expect(ask('report')).toMatchObject({ status: 2, stderr: expect.stringContaining(`${FILE}:1: actions/checkout@v7 is not named by a full commit`) });
    write(`      - uses: actions/checkout@${COMMIT} # v7.0.1\n      - uses: actions/checkout@${OTHER} # v7.0.1\n`);
    expect(ask('update')).toMatchObject({ status: 2, stderr: expect.stringContaining(`${FILE}:2: actions/checkout is at another commit`) });
    write('on: push\n');
    expect(ask('report')).toMatchObject({ status: 2, stderr: expect.stringContaining('no outside action found') });
    expect(run('look')).toMatchObject({ status: 2, stderr: expect.stringContaining('usage:') });
    expect(run('report', '--from')).toMatchObject({ status: 2, stderr: expect.stringContaining('usage:') });
  });

  it("writes this repository's own workflows in the form the check asks for", () => {
    cpSync(TEMPLATES, join(work, 'templates'), { recursive: true });
    rmSync(join(work, FILE));
    // Each action the workflows use, published here at the version they name, then a newer one.
    const pins = new Map(yamlFiles(TEMPLATES).flatMap((file) => outsideActions(readFileSync(file, 'utf8')))
      .map((one) => [one.action, one]));
    let copies = yamlFiles(join(work, 'templates'));
    for (const [action, pin] of pins) {
      rmSync(join(remote, action), { recursive: true, force: true });
      mkdirSync(join(remote, action), { recursive: true });
      git(join(remote, action), 'init', '-q');
      const here = publish(action, pin.version);
      for (const file of copies) writeFileSync(file, readFileSync(file, 'utf8').replaceAll(pin.commit, here));
      publish(action, pin.version.replace(/\d+$/, '999'));
    }
    expect(ask('update').status).toBe(0);
    copies = yamlFiles(join(work, 'templates'));
    expect(copies.flatMap((file) => problems(file, readFileSync(file, 'utf8')))).toEqual([]);
    const versions = new Set(copies.flatMap((file) => outsideActions(readFileSync(file, 'utf8'))).map((one) => one.version));
    expect([...versions].every((version) => version.endsWith('.999'))).toBe(true);
    expect(ask('report').status).toBe(0);
  });
});

describe('how the commits are brought up to date', () => {
  // covers unit: shipped-workflows-name-actions-by-exact-commit#2
  it('is in CONTRIBUTING.md: before each release, with the script', () => {
    const page = readFileSync(join(ROOT, 'CONTRIBUTING.md'), 'utf8');
    const section = /^## The shipped workflows' actions\n([\s\S]*?)(?=^## )/m.exec(page)?.[1].replace(/\s+/g, ' ');
    expect(section).toBeDefined();
    expect(section).toContain('Before each release');
    expect(section).toContain('node .github/scripts/shipped-actions.mjs report');
    expect(section).toContain('node .github/scripts/shipped-actions.mjs update');
  });
});
