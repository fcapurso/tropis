// Level: unit
/**
 * The two shipped jobs that deploy what is on the main branch run in the GitHub environment
 * the project names, in none when it names none, and never in a pull request's run. The
 * operator guide moves a secret there in an order that leaves no deploy without it.
 *
 * What GitHub does with an empty name was probed there (plan
 * 2026-12-31-shipped-deploys-can-use-a-github-environment).
 * Checks the templates in this repository, not a project: it is not installed.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import YAML from 'yaml';

const blueprint = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(resolve(blueprint, path), 'utf8');
const FOLDER = 'templates/github';
const NAMED = [
  ['tropis-pipeline.yml', 'deploy-environment', 'push'],
  ['tropis-staging.yml', 'staging-environment', 'workflow_dispatch'],
];

/** What GitHub makes of an expression of ours: its !, &&, || and startsWith are JavaScript's. */
const evaluate = (expression, eventName, inputs) => {
  const js = expression.replace(/^\$\{\{|\}\}$/g, '').replace(/inputs\.([\w-]+)/g, "inputs['$1']");
  return new Function('github', 'inputs', 'startsWith', `return ${js}`)(
    { event_name: eventName }, inputs, (text, start) => text.toLowerCase().startsWith(start.toLowerCase()));
};

describe('the GitHub environment of a shipped deploy', () => {
  // covers unit: shipped-deploys-can-use-a-github-environment#1
  it.each(NAMED)('%s takes a name as %s, and has none by default', (file, input, event) => {
    const { on, jobs } = YAML.parse(read(`${FOLDER}/${file}`));
    expect(on.workflow_call.inputs[input]).toEqual({ description: expect.any(String), type: 'string', default: '' });
    expect(evaluate(jobs.deploy.environment, event, { [input]: 'main-deploy' })).toBe('main-deploy');
    expect(evaluate(jobs.deploy.environment, event, { [input]: '' })).toBe('');
  });

  // covers unit: shipped-deploys-can-use-a-github-environment#1, shipped-deploys-can-use-a-github-environment#2
  it('is on those two jobs and no other', () => {
    const found = readdirSync(resolve(blueprint, FOLDER)).filter((name) => name.endsWith('.yml')).flatMap((name) =>
      Object.entries(YAML.parse(read(`${FOLDER}/${name}`)).jobs).filter(([, job]) => 'environment' in job).map(([id]) => `${name} ${id}`));
    expect(found.sort()).toEqual(NAMED.map(([file]) => `${file} deploy`));
  });

  // covers unit: shipped-deploys-can-use-a-github-environment#2
  it.each(NAMED)('%s ignores the name in a run a pull request started', (file, input) => {
    const { environment } = YAML.parse(read(`${FOLDER}/${file}`)).jobs.deploy;
    for (const event of ['pull_request', 'pull_request_target', 'pull_request_review']) {
      expect([event, evaluate(environment, event, { [input]: 'main-deploy' })]).toEqual([event, '']);
    }
  });

  // covers unit: shipped-deploys-can-use-a-github-environment#3
  it('is set up in the operator guide by a limit first and a deletion last', () => {
    const guide = read('templates/README.md');
    const start = guide.indexOf("**Keep the deploy's secrets where only the main branch reaches them.**");
    expect(start).toBeGreaterThan(-1);
    const part = guide.slice(start, guide.indexOf('To give each open pull request an environment', start));
    const steps = part.split(/^\d\. /m).slice(1).map((step) => step.replace(/\s+/g, ' '));
    expect(steps.map((step) => step.match(/^\*\*(.+?)\*\*/)[1])).toEqual([
      'Create the environment and limit it.',
      'Add the secret to the environment',
      'Name the environment',
      'Wait for a run on the main branch that deploys and works.',
      "Only then delete the repository's copy",
    ]);
    expect(steps[0]).toContain('*Selected branches and tags* and add your main branch');
    expect(steps[0]).toContain("Don't choose *Protected branches only*");
    for (const [, input] of NAMED) expect(steps[2]).toContain(`${input}: `);
    expect(steps[3]).toContain('A run that passes is not enough by itself');
    expect(steps.slice(0, 4).join(' ')).not.toContain('gh secret delete');
    expect(steps[4]).toContain('gh secret delete');
  });
});
