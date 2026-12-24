// Level: integration
/**
 * criteria-covered.mjs (framework/DECISIONS.md, FW-136): a change that moves an item to
 * shipped is refused while one of its criteria has no covers tag, no passed check by hand
 * and no reason under untested; legacy items are not checked. Each case runs the script
 * on a throwaway repository whose commits are written here.
 *
 * Every concrete tag here is built from parts, as in guards/criteria-history.test.js: the
 * catalog guard scans this file once a release carrying it is installed, and a whole tag
 * naming an invented backlog item would fail it.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(here, '../scripts/criteria-covered.mjs');

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), 'criteria-covered-'));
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
const put = (root, file, text) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};
const commit = (dir, files) => {
  for (const [file, text] of Object.entries(files)) put(dir, file, text);
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', '-m', 'step']);
  return git(dir, ['rev-parse', 'HEAD']);
};
const checkCovered = (dir, args = []) => {
  const r = spawnSync(process.execPath, [SCRIPT, 'check', ...args], { cwd: dir, env: ENV, encoding: 'utf8', timeout: 30000 });
  return { out: r.stdout, err: r.stderr, exit: r.status };
};

const COV = `cov${'ers'}`;
const tag = (level, refs) => `// ${COV} ${level}: ${refs}\n`;

/** One catalog item; `untested` maps criterion numbers to reasons. */
const item = (id, status, { n = 3, untested } = {}) => [
  `- id: ${id}`,
  `  title: Item ${id}`,
  `  status: ${status}`,
  '  acceptanceCriteria:',
  ...Array.from({ length: n }, (_, i) => `    - Criterion ${i + 1} of ${id}.`),
  ...(untested ? ['  untested:', ...Object.entries(untested).map(([k, v]) => `    ${k}: ${v}`)] : []),
].join('\n');
const catalog = (...items) => `${items.join('\n')}\n`;
const check = (id, n) => [
  `### 2026-11-05 — ${id}`,
  '',
  `- **Closes:** \`${id}\` "Criterion ${n} of ${id}."`,
  '- **Result:** pass',
  '',
].join('\n');

/** A repository whose history already has a tag, so only items shipped before it are legacy. */
function repo() {
  const dir = scratch();
  git(dir, ['init', '-q', '-b', 'main']);
  commit(dir, { 'feature-catalog.yaml': catalog(item('old', 'shipped'), item('fresh', 'building')) });
  commit(dir, { 'test/old.test.js': tag('unit', 'old#1') });
  return dir;
}

const MISSING = (id, n) => `::error::criteria-covered: this change ships ${id}, but its criterion ${n} ("Criterion ${n} of ${id}.") `
  + 'has no covers tag, no passed check by hand in docs/verification/ and no reason under untested. '
  + `Tag a test that proves it, record a check with /manual-check, or write why it is not tested under untested: ${n}: in the item.\n`;

describe('a change that ships an item', () => {
  // covers integration: item-ships-only-with-every-criterion-covered#1, item-ships-only-with-every-criterion-covered#2
  it('passes when each criterion has a tag, a passed check or a reason', () => {
    const dir = repo();
    const base = git(dir, ['rev-parse', 'HEAD']);
    const head = commit(dir, {
      'feature-catalog.yaml': catalog(item('old', 'shipped'), item('fresh', 'shipped', { untested: { 3: 'Only the notes say it.' } })),
      'test/fresh.test.js': tag('integration', 'fresh#1'),
      'docs/verification/2026-11-05-fresh.md': check('fresh', 2),
    });
    expect(checkCovered(dir, ['--base', base, '--head', head])).toEqual({
      out: 'criteria-covered: every criterion of the items this change ships is covered or says why not (fresh)\n',
      err: '',
      exit: 0,
    });
  });

  // covers integration: item-ships-only-with-every-criterion-covered#1
  it('is refused naming each criterion nothing covers or explains', () => {
    const dir = repo();
    const base = git(dir, ['rev-parse', 'HEAD']);
    const head = commit(dir, {
      'feature-catalog.yaml': catalog(item('old', 'shipped'), item('fresh', 'shipped')),
      'test/fresh.test.js': tag('unit', 'fresh#2'),
      'docs/how.md': tag('unit', 'fresh#1'),
    });
    expect(checkCovered(dir, ['--base', base, '--head', head])).toEqual({
      out: MISSING('fresh', 1) + MISSING('fresh', 3),
      err: '',
      exit: 1,
    });
  });

  // covers integration: item-ships-only-with-every-criterion-covered#1
  it('does not count a failed check by hand, and reads only items this change moves to shipped', () => {
    const dir = repo();
    const base = git(dir, ['rev-parse', 'HEAD']);
    const failed = check('fresh', 1).replace('- **Result:** pass', '- **Result:** fail — step 2');
    const head = commit(dir, {
      'feature-catalog.yaml': catalog(item('old', 'shipped'), item('fresh', 'shipped', { n: 1 }), item('other', 'building')),
      'docs/verification/2026-11-05-fresh.md': failed,
    });
    expect(checkCovered(dir, ['--base', base, '--head', head]).out).toBe(MISSING('fresh', 1));
    const busy = commit(dir, { 'feature-catalog.yaml': catalog(item('old', 'shipped'), item('fresh', 'building'), item('other', 'building')) });
    expect(checkCovered(dir, ['--base', base, '--head', busy])).toEqual({
      out: 'criteria-covered: this change ships no backlog item\n',
      err: '',
      exit: 0,
    });
  });

  // covers integration: item-ships-only-with-every-criterion-covered#1
  it('compares the current branch with origin/main when run bare', () => {
    const origin = repo();
    const dir = scratch();
    git(dir, ['clone', '-q', `file://${origin}`, '.']);
    git(dir, ['checkout', '-q', '-b', 'plan/fresh']);
    commit(dir, { 'feature-catalog.yaml': catalog(item('old', 'shipped'), item('fresh', 'shipped', { n: 1 })) });
    expect(checkCovered(dir)).toEqual({ out: MISSING('fresh', 1), err: '', exit: 1 });
  });
});

describe('a tag in a hidden folder', () => {
  const shipping = (files) => {
    const dir = repo();
    const base = git(dir, ['rev-parse', 'HEAD']);
    const head = commit(dir, { 'feature-catalog.yaml': catalog(item('old', 'shipped'), item('fresh', 'shipped', { n: 2 })), ...files });
    return checkCovered(dir, ['--base', base, '--head', head]);
  };
  const ADD = (at, folder) => ` ${at} has a tag for it, which does not count because ${folder} is a hidden folder: `
    + `add "${folder}" to the list "tagFolders" in .tropis/project.json and it does.`;
  const plus = (line, ...more) => line.replace(/\n$/, `${more.join('')}\n`);

  // covers integration: covers-tags-count-in-a-projects-own-tooling-folder#3
  it('is named in the refusal, with the setting that would count it', () => {
    const r = shipping({
      '.checks/lib/fresh.test.js': `\n\n${tag('unit', 'fresh#1')}`,
      'app/.tooling/.deep/more.test.js': tag('unit', 'fresh#1'),
    });
    expect(r).toEqual({
      out: plus(MISSING('fresh', 1), ADD('.checks/lib/fresh.test.js:3', '.checks'), ADD('app/.tooling/.deep/more.test.js:1', 'app/.tooling/.deep'))
        + MISSING('fresh', 2),
      err: '',
      exit: 1,
    });
  });

  // covers integration: covers-tags-count-in-a-projects-own-tooling-folder#1, covers-tags-count-in-a-projects-own-tooling-folder#3
  it('counts once the folder the refusal names is named', () => {
    const files = { '.checks/a.test.js': tag('unit', 'fresh#1'), 'app/.tooling/.deep/b.test.js': tag('unit', 'fresh#2') };
    expect(shipping({ ...files, '.tropis/project.json': '{ "tagFolders": [".checks"] }\n' }).out)
      .toBe(plus(MISSING('fresh', 2), ADD('app/.tooling/.deep/b.test.js:1', 'app/.tooling/.deep')));
    expect(shipping({ ...files, '.tropis/project.json': '{ "tagFolders": [".checks", "app/.tooling/.deep"] }\n' })).toEqual({
      out: 'criteria-covered: every criterion of the items this change ships is covered or says why not (fresh)\n', err: '', exit: 0,
    });
  });

  // covers integration: covers-tags-count-in-a-projects-own-tooling-folder#2, covers-tags-count-in-a-projects-own-tooling-folder#3
  it('is never counted in .tropis, though named, and the refusal says so', () => {
    const r = shipping({
      '.tropis/guards/own.test.js': tag('unit', 'fresh#1, fresh#2'),
      '.tropis/project.json': '{ "tagFolders": [".tropis", ".tropis/guards"] }\n',
    });
    const never = " .tropis/guards/own.test.js:1 has a tag for it, but tags in .tropis/ never count: move that test to a folder of the project's own.";
    expect(r).toEqual({ out: plus(MISSING('fresh', 1), never) + plus(MISSING('fresh', 2), never), err: '', exit: 1 });
  });
});

describe('legacy items', () => {
  // covers integration: item-ships-only-with-every-criterion-covered#3
  it('are not refused where no commit has added a tag yet', () => {
    const dir = scratch();
    git(dir, ['init', '-q', '-b', 'main']);
    const base = commit(dir, { 'feature-catalog.yaml': catalog(item('fresh', 'building')) });
    const head = commit(dir, { 'feature-catalog.yaml': catalog(item('fresh', 'shipped')) });
    expect(checkCovered(dir, ['--base', base, '--head', head])).toEqual({
      out: 'criteria-covered: fresh is legacy, shipped before covers tags began, and is not checked\n',
      err: '',
      exit: 0,
    });
  });

  // covers integration: item-ships-only-with-every-criterion-covered#3
  it('are not refused when shipped again in a history with tags, while new work is', () => {
    const dir = repo();
    const base = commit(dir, { 'feature-catalog.yaml': catalog(item('old', 'building'), item('fresh', 'building')) });
    const head = commit(dir, { 'feature-catalog.yaml': catalog(item('old', 'shipped'), item('fresh', 'shipped', { n: 1 })) });
    expect(checkCovered(dir, ['--base', base, '--head', head])).toEqual({
      out: 'criteria-covered: old is legacy, shipped before covers tags began, and is not checked\n' + MISSING('fresh', 1),
      err: '',
      exit: 1,
    });
  });

  // covers integration: item-ships-only-with-every-criterion-covered#3
  it('cannot be told in a shallow clone, which fails rather than passes', () => {
    const origin = repo();
    commit(origin, { 'feature-catalog.yaml': catalog(item('old', 'shipped'), item('fresh', 'shipped')) });
    const dir = scratch();
    git(dir, ['clone', '-q', '--depth', '1', `file://${origin}`, '.']);
    put(dir, 'feature-catalog.yaml', catalog(item('old', 'shipped'), item('fresh', 'building')));
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-q', '-m', 'back']);
    expect(checkCovered(dir, ['--base', 'HEAD', '--head', 'HEAD~1'])).toEqual({
      out: "criteria-covered: which items are legacy cannot be told: this clone's history is shallow. Run git fetch --unshallow\n",
      err: '',
      exit: 2,
    });
  });
});

describe('the command line', () => {
  // covers integration: item-ships-only-with-every-criterion-covered#1
  it('refuses what it does not understand, and a commit git cannot find', () => {
    const dir = repo();
    for (const args of [['--bogus', 'x'], ['--base'], ['--base', 'a', '--base', 'b']]) {
      const r = checkCovered(dir, args);
      expect([r.exit, r.err]).toEqual([2, 'usage: criteria-covered.mjs check [--base <commit>] [--head <commit>]\n']);
    }
    const r = checkCovered(dir, ['--base', 'nowhere', '--head', 'HEAD']);
    expect(r.exit).toBe(2);
    expect(r.out).toMatch(/^criteria-covered: the catalog at nowhere could not be read: /);
  });

  // covers integration: item-ships-only-with-every-criterion-covered#1
  it('reads a catalog absent at the base as empty, and fails on one that does not parse', () => {
    const dir = scratch();
    git(dir, ['init', '-q', '-b', 'main']);
    const base = commit(dir, { 'test/a.test.js': tag('unit', 'fresh#1') });
    const head = commit(dir, { 'feature-catalog.yaml': catalog(item('fresh', 'shipped', { n: 1 })) });
    expect(checkCovered(dir, ['--base', base, '--head', head]).out)
      .toBe('criteria-covered: every criterion of the items this change ships is covered or says why not (fresh)\n');
    const broken = commit(dir, { 'feature-catalog.yaml': '- id: [unclosed\n' });
    const r = checkCovered(dir, ['--base', base, '--head', broken]);
    expect(r.exit).toBe(2);
    expect(r.out).toMatch(/^criteria-covered: the catalog does not parse: /);
  });
});
