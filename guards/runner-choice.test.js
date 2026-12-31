// Level: unit
/**
 * Every job in the shipped workflows, but for the one that is given every secret, runs
 * where the repository variable TROPIS_RUNS_ON says, and on ubuntu-latest when it is unset or empty or the
 * repository is public; the plan job warns when it is set and ignored; the operator
 * guide says how to choose.
 *
 * The expression's evaluation was probed on GitHub (plan
 * 2026-12-10-project-chooses-where-its-jobs-run); this holds every job to that text.
 * Checks the templates in this repository, not a project: it is not installed.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import YAML from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
const blueprint = resolve(here, '..');
const WORKFLOWS = ['tropis-pipeline', 'tropis-framework-checks', 'tropis-staging', 'tropis-one-test', 'tropis-docs'];
const RUNS_ON = "${{ vars.TROPIS_RUNS_ON && github.event.repository.visibility != 'public' && ((startsWith(vars.TROPIS_RUNS_ON, '[') || startsWith(vars.TROPIS_RUNS_ON, '{')) && fromJSON(vars.TROPIS_RUNS_ON) || vars.TROPIS_RUNS_ON) || 'ubuntu-latest' }}";

const jobsOf = (name) =>
  Object.entries(YAML.parse(readFileSync(resolve(blueprint, `templates/github/${name}.yml`), 'utf8')).jobs);

describe('where the shipped jobs run', () => {
  // covers unit: project-chooses-where-its-jobs-run#1, project-chooses-where-its-jobs-run#2
  it.each(WORKFLOWS)('every job of %s that starts a runner reads TROPIS_RUNS_ON', (name) => {
    const runners = jobsOf(name).filter(([, job]) => !job.uses);
    expect(runners.length).toBeGreaterThan(0);
    for (const [id, job] of runners) {
      expect([id, job['runs-on']]).toEqual([id, RUNS_ON]);
    }
  });

  // covers unit: a-saved-secret-in-a-pull-request-holds-the-merge#7
  it('leaves out one workflow, whose job says why it stays on GitHub', () => {
    const shipped = readdirSync(resolve(blueprint, 'templates/github')).filter((name) => name.endsWith('.yml')).map((name) => name.slice(0, -4));
    expect(shipped.filter((name) => !WORKFLOWS.includes(name))).toEqual(['tropis-saved-secrets']);
    expect(jobsOf('tropis-saved-secrets').map(([, job]) => job['runs-on'])).toEqual(['ubuntu-latest']);
    expect(readFileSync(resolve(blueprint, 'templates/github/tropis-saved-secrets.yml'), 'utf8')).toMatch(/# Stays on GitHub's runners: \S.*\n\s*runs-on: ubuntu-latest\n/);
  });

  // covers unit: project-chooses-where-its-jobs-run#3
  it('ignores the variable in a public repository, and the plan job says so', () => {
    expect(RUNS_ON).toContain("github.event.repository.visibility != 'public'");
    const plan = Object.fromEntries(jobsOf('tropis-pipeline')).plan;
    const runner = plan.steps.find((step) => step.name === 'runner');
    expect(runner.if).toBe("${{ !cancelled() && vars.TROPIS_RUNS_ON && github.event.repository.visibility == 'public' }}");
    expect(runner.run).toContain('::warning::TROPIS_RUNS_ON is set');
  });

  // covers unit: project-chooses-where-its-jobs-run#1, own-workflows-follow-the-chosen-runner#1, own-workflows-follow-the-chosen-runner#2
  it('is explained in the operator guide', () => {
    const guide = readFileSync(resolve(blueprint, 'templates/README.md'), 'utf8');
    expect(guide).toContain('`TROPIS_RUNS_ON`');
    expect(guide).toContain('moves only the workflows Tropis ships');
    expect(guide).toContain("`# Stays on GitHub's runners: <why>`");
    expect(guide).toContain('package-manager-cache');
    expect(guide).toContain('node .tropis/scripts/workflow-runners.mjs');
  });
});
