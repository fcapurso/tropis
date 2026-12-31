// Level: unit
/**
 * Holds what the token of each job in this repository's own workflows may do. A job that runs
 * the checks runs whatever the commit it checks carries, so it may only read; a job that
 * writes runs none of them and says beside each permission why it needs it.
 *
 * It reads every workflow in .github/workflows/ that something besides another workflow
 * starts. One that starts only through workflow_call gets at most what its caller's job
 * grants, and that job is read here. What starts the checks is the list CHECKS: a new command
 * that starts them is added to it. An action or workflow of this repository is not read, so a
 * job that writes may use none but the one that publishes the documentation. The tropis-*.yml files are the installed release's: they
 * state their permissions too, and their reasons are held where the release is made.
 *
 * Skips when the tree under test is not the framework repository: a project's own workflows
 * are its own.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import YAML from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.FRAMEWORK_ROOT ?? resolve(here, '..');

function isBlueprintTree(dir) {
  return (
    existsSync(join(dir, 'bootstrap.md')) &&
    existsSync(join(dir, 'framework/workflow.md')) &&
    existsSync(join(dir, 'commands')) &&
    existsSync(join(dir, 'README.md'))
  );
}

/** What starts the checks: each runs the guards, or code of the commit under check. */
const CHECKS = [
  /check-blueprint\.sh/,
  /check-conformance\.sh/,
  /check-version\.mjs/,
  /rule-budget\.mjs/,
  /try-candidate\.mjs(?!["']?\s+tag\b)/,
  /pipeline\.mjs\s+run/,
  /\bjest\b/,
  /\bnode\b.*\s--test\b/,
  /\bnpm\b.*\b(test|t|ci|i|install)\b/,
  /\bpipeline\/[\w-]+\.sh/,
];
/** The one workflow of this repository a job that writes may call: it checks nothing. */
const CALLED_TO_WRITE = './.github/workflows/tropis-docs.yml';

const eventsOf = (on) => {
  if (typeof on === 'string') return [on];
  return Array.isArray(on) ? on : Object.keys(on ?? {});
};

/** Every problem with the permissions of the jobs in one workflow file; [] when clean. */
function permissionProblems(file, text) {
  const document = YAML.parseDocument(text);
  if (document.errors.length > 0) return [`${file} is not valid YAML`];
  const flow = document.toJS();
  if (eventsOf(flow?.on).every((event) => event === 'workflow_call')) return [];
  const found = [];
  for (const [id, job] of Object.entries(flow.jobs ?? {})) {
    const where = `${file}, job ${id}`;
    const node = document.getIn(['jobs', id, 'permissions'], true);
    if (!YAML.isMap(node)) {
      const said = job?.permissions;
      found.push(typeof said === 'string'
        ? `${where}: "permissions: ${said}" names no permission; list each one the job needs`
        : `${where}: states no permissions; a job that only reads says "contents: read"`);
      if (said !== 'write-all') continue;
    }
    // The level is read from the job, where an alias is already its value.
    const writes = YAML.isMap(node) ? node.items.filter((pair) => job.permissions[pair.key.value] === 'write') : [];
    if (!file.startsWith('tropis-')) {
      for (const pair of writes) {
        if (!(pair.value.comment ?? '').trim()) {
          found.push(`${where}: "${pair.key.value}: write" gives no reason; say why in a comment on its line`);
        }
      }
    }
    if (writes.length === 0 && job.permissions !== 'write-all') continue;
    const runs = (job.steps ?? []).map((step) => step.run ?? '').join('\n').replace(/\\\n\s*/g, ' ');
    if (CHECKS.some((check) => check.test(runs))) {
      found.push(`${where}: runs the checks with a token that can write; run them in a job that only reads`);
    }
    for (const used of [job.uses, ...(job.steps ?? []).map((step) => step.uses)]) {
      if (String(used ?? '').startsWith('./') && used !== CALLED_TO_WRITE) {
        found.push(`${where}: uses ${used} with a token that can write, and what that runs is not read here; use it in a job that only reads`);
      }
    }
  }
  return found;
}

describe('the permissions of this repository\'s own workflows', () => {
  if (!isBlueprintTree(root)) {
    it('skips outside the framework repository', () => {
      // The self-check sets this where it runs the guard on the framework repository.
      expect(process.env.TROPIS_EXPECT_FRAMEWORK ?? '').toBe('');
    });
    return;
  }

  const folder = join(root, '.github/workflows');

  // covers unit: this-repositorys-checks-cannot-write#1, this-repositorys-checks-cannot-write#2
  it('each job states them, one that runs the checks only reads, and each write has its reason', () => {
    const files = readdirSync(folder).filter((name) => /\.ya?ml$/.test(name));
    expect(files).toEqual(expect.arrayContaining(['ci.yml', 'pipeline.yml', 'try-candidate.yml']));
    expect(files.flatMap((name) => permissionProblems(name, readFileSync(join(folder, name), 'utf8')))).toEqual([]);
  });

  const flow = (job, on = 'push') => `on: ${on}\njobs:\n  one:\n    runs-on: ubuntu-latest\n${job}`;
  const steps = (run) => `    steps:\n      - run: ${run}\n`;
  const READS = '    permissions:\n      contents: read\n';
  const WRITES = '    permissions:\n      contents: write # it pushes a tag\n';
  const NO_PERMISSIONS = 'own.yml, job one: states no permissions; a job that only reads says "contents: read"';
  const CHECKS_AND_WRITES = 'own.yml, job one: runs the checks with a token that can write; run them in a job that only reads';

  // covers unit: this-repositorys-checks-cannot-write#2
  it.each([
    ['none at all', flow(steps('echo'))],
    ['an empty value', flow(`    permissions:\n${steps('echo')}`)],
    ['only the whole workflow\'s', `permissions:\n  contents: read\n${flow(steps('echo'))}`],
    ['none, in a workflow another one can call too', flow(steps('echo'), '[workflow_call, workflow_dispatch]')],
  ])('fails on a job that states %s', (_, text) => {
    expect(permissionProblems('own.yml', text)).toEqual([NO_PERMISSIONS]);
    expect(permissionProblems('tropis-own.yml', text)).toHaveLength(1);
  });

  it('fails on permissions that name none', () => {
    const said = (value) => permissionProblems('own.yml', flow(`    permissions: ${value}\n${steps('npm test')}`));
    expect(said('read-all')).toEqual(['own.yml, job one: "permissions: read-all" names no permission; list each one the job needs']);
    expect(said('write-all')).toHaveLength(2);
    expect(said('write-all')).toContain(CHECKS_AND_WRITES);
  });

  // covers unit: this-repositorys-checks-cannot-write#1
  it('fails on a write with no reason beside it', () => {
    const problem = 'own.yml, job one: "contents: write" gives no reason; say why in a comment on its line';
    for (const written of ['\n      contents: write', ' { contents: write }', '\n      # a line above\n      contents: write #']) {
      expect(permissionProblems('own.yml', flow(`    permissions:${written}\n${steps('git push origin v1')}`))).toEqual([problem]);
    }
  });

  // covers unit: this-repositorys-checks-cannot-write#1
  it.each([
    'bash scripts/check-blueprint.sh',
    'node scripts/check-version.mjs .',
    'node .github/scripts/rule-budget.mjs check',
    'node .github/scripts/try-candidate.mjs try "$TAG"',
    'node .github/scripts/try-candidate.mjs "$VERSION"',
    'node .tropis/scripts/pipeline.mjs run unit',
    'npm --prefix .tropis test',
    'npx jest',
    'node --test',
    'npm --prefix .tropis ci',
    'bash pipeline/unit.sh',
  ])('fails on a job that can write and runs %s, and lets one that reads run it', (command) => {
    expect(permissionProblems('own.yml', flow(`${WRITES}${steps(command)}`))).toEqual([CHECKS_AND_WRITES]);
    expect(permissionProblems('own.yml', flow(`${READS}${steps(command)}`))).toEqual([]);
  });

  // covers unit: this-repositorys-checks-cannot-write#1
  it('fails on a job that can write and uses a workflow or action of this repository, but for the documentation', () => {
    const call = (permissions, name) => `on: push\njobs:\n  one:\n${permissions}    uses: ./.github/workflows/${name}.yml\n`;
    const problem = (used) => `own.yml, job one: uses ${used} with a token that can write, and what that runs is not read here; use it in a job that only reads`;
    expect(permissionProblems('own.yml', call(WRITES, 'tropis-pipeline'))).toEqual([problem('./.github/workflows/tropis-pipeline.yml')]);
    expect(permissionProblems('own.yml', call(READS, 'tropis-pipeline'))).toEqual([]);
    expect(permissionProblems('own.yml', call(WRITES, 'tropis-docs'))).toEqual([]);
    const action = '    steps:\n      - uses: ./.github/actions/check\n';
    expect(permissionProblems('own.yml', flow(`${WRITES}${action}`))).toEqual([problem('./.github/actions/check')]);
    expect(permissionProblems('own.yml', flow(`${READS}${action}`))).toEqual([]);
  });

  // covers unit: this-repositorys-checks-cannot-write#1
  it('fails on a write given through an alias', () => {
    const text = `on: push\nenv:\n  LEVEL: &w write\njobs:\n  one:\n    permissions:\n      contents: *w\n${steps('npm test')}`;
    expect(permissionProblems('own.yml', text)).toHaveLength(2);
  });

  it('passes a job that writes with a reason and checks nothing, one with no permission, and a workflow only called', () => {
    expect(permissionProblems('own.yml', flow(`${WRITES}${steps('node .github/scripts/try-candidate.mjs tag "$VERSION"')}`))).toEqual([]);
    expect(permissionProblems('own.yml', flow(`    permissions: {}\n${steps('echo')}`))).toEqual([]);
    expect(permissionProblems('own.yml', flow(steps('echo'), 'workflow_call'))).toEqual([]);
  });

  it('fails on a file that is not YAML', () => {
    expect(permissionProblems('own.yml', 'on: push\njobs: {')).toEqual(['own.yml is not valid YAML']);
  });
});
