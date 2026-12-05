// Level: unit
/**
 * The framework checks job a project gets can read origin/main.
 *
 * review-record and catalog-drift ask origin/main whether a plan's handover was already
 * merged, and fail closed when they cannot read it. A shallow checkout cannot, so every
 * executing branch would be red from its handover until its review record. Full history
 * is what lets catalog-drift's exemption for the executing branch apply on a pull
 * request; review-record drops its own there.
 *
 * Also: every job in the four shipped workflows that sets up Node and installs, or runs
 * the project's commands, turns the npm cache on keyed on its lock files, only when one
 * exists. The pipeline's plan job installs the framework's packages for the framework
 * checks it runs, so it keys its cache on .tropis/package-lock.json as the framework
 * checks workflow does; only the gate leaves it off.
 *
 * Also: every job in the three shipped workflows that runs a project script restores the
 * installed packages right after setting up Node, and sets TROPIS_PACKAGES_READY only on
 * an exact hit; plan and gate do not.
 *
 * Checks the template in this repository, not a project: it is not installed.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import YAML from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
const template = resolve(here, '../templates/github/tropis-framework-checks.yml');

describe('the framework checks workflow', () => {
  it('checks out full history at the requested ref', () => {
    const workflow = YAML.parse(readFileSync(template, 'utf8'));
    const checkout = workflow.jobs.checks.steps.find((s) => /^actions\/checkout@/.test(s.uses ?? ''));
    expect(checkout).toBeDefined();
    expect(checkout.with['fetch-depth']).toBe(0);
    expect(checkout.with.ref).toBe('${{ inputs.ref }}');
  });
});

const workflows = ['tropis-pipeline.yml', 'tropis-staging.yml', 'tropis-framework-checks.yml'];
// The workflows whose jobs install the framework's packages only.
const FRAMEWORK_ONLY = ['tropis-framework-checks.yml'];
const parse = (name) => YAML.parse(readFileSync(resolve(here, '../templates/github', name), 'utf8'));
const NO_INSTALL = ['gate'];
const PROJECT_LOCKS = ['**/package-lock.json', '**/npm-shrinkwrap.json', '!.tropis/**', '!**/node_modules/**'];
const FRAMEWORK_LOCKS = ['.tropis/package-lock.json'];
const cacheOf = (patterns) =>
  `\${{ hashFiles(${patterns.map((p) => `'${p}'`).join(', ')}) != '' && 'npm' || '' }}`;
const setupNodeSteps = () =>
  workflows.flatMap((name) =>
    Object.entries(parse(name).jobs).flatMap(([job, body]) =>
      (body.steps ?? [])
        .filter((s) => /^actions\/setup-node@/.test(s.uses ?? ''))
        .map((step) => ({ name, job, step })),
    ),
  );

describe('the npm cache in the shipped workflows', () => {
  it('finds a setup-node step in every workflow', () => {
    const seen = new Set(setupNodeSteps().map((s) => s.name));
    expect([...seen].sort()).toEqual([...workflows].sort());
  });

  it('is on in every job that installs or runs the project, keyed on its lock files', () => {
    for (const { name, job, step } of setupNodeSteps()) {
      if (NO_INSTALL.includes(job) && name === 'tropis-pipeline.yml') continue;
      const frameworkOnly = FRAMEWORK_ONLY.includes(name) || (name === 'tropis-pipeline.yml' && job === 'plan');
      const locks = frameworkOnly ? FRAMEWORK_LOCKS : PROJECT_LOCKS;
      const where = `${name} ${job}`;
      expect({ where, cache: step.with?.cache }).toEqual({ where, cache: cacheOf(locks) });
      const paths = String(step.with?.['cache-dependency-path'] ?? '').split('\n').filter(Boolean);
      expect({ where, paths }).toEqual({ where, paths: locks });
    }
  });

  // covers unit: deciding-and-framework-checks-share-one-job#1
  it('is keyed in the pipeline\'s plan job on the framework\'s lock file, as in the framework checks workflow', () => {
    const plan = parse('tropis-pipeline.yml').jobs.plan.steps.find((s) => /^actions\/setup-node@/.test(s.uses ?? ''));
    const checks = parse('tropis-framework-checks.yml').jobs.checks.steps.find((s) => /^actions\/setup-node@/.test(s.uses ?? ''));
    expect(plan.with.cache).toBe(cacheOf(FRAMEWORK_LOCKS));
    expect(plan.with['cache-dependency-path']).toBe('.tropis/package-lock.json');
    expect(plan.with.cache).toBe(checks.with.cache);
    expect(plan.with['cache-dependency-path']).toBe(checks.with['cache-dependency-path']);
  });

  it('is off in the gate, which installs nothing', () => {
    const jobs = parse('tropis-pipeline.yml').jobs;
    for (const job of NO_INSTALL) {
      const step = jobs[job].steps.find((s) => /^actions\/setup-node@/.test(s.uses ?? ''));
      expect({ job, cache: step.with.cache }).toEqual({ job, cache: undefined });
      expect({ job, path: step.with['cache-dependency-path'] }).toEqual({ job, path: undefined });
    }
  });
});

const PROJECT_SCRIPT = /pipeline\.mjs (run|branch|staging)\b/;
const KEEP_STEPS = [
  { id: 'keep', run: 'node .tropis/scripts/pipeline.mjs keep >> "$GITHUB_OUTPUT"' },
  {
    id: 'kept',
    if: "${{ steps.keep.outputs.key != '' }}",
    uses: 'actions/cache@v6',
    with: { path: '${{ steps.keep.outputs.paths }}', key: '${{ steps.keep.outputs.key }}' },
  },
  {
    if: "${{ steps.kept.outputs.cache-hit == 'true' }}",
    run: 'echo "TROPIS_PACKAGES_READY=true" >> "$GITHUB_ENV"',
  },
];
const allJobs = () =>
  workflows.flatMap((name) =>
    Object.entries(parse(name).jobs).map(([job, body]) => ({ name, job, steps: body.steps ?? [] })),
  );

describe('the installed packages in the shipped workflows', () => {
  it('are restored right after setup-node in every job that runs a project script', () => {
    const runners = allJobs().filter(({ steps }) => steps.some((s) => PROJECT_SCRIPT.test(String(s.run ?? ''))));
    expect([...new Set(runners.map((r) => r.name))].sort()).toEqual([...workflows].sort());
    for (const { name, job, steps } of runners) {
      const where = `${name} ${job}`;
      const at = steps.findIndex((s) => /^actions\/setup-node@/.test(s.uses ?? ''));
      expect({ where, steps: steps.slice(at + 1, at + 4) }).toEqual({ where, steps: KEEP_STEPS });
    }
  });

  it('are not restored in a job that runs no project script', () => {
    for (const { name, job, steps } of allJobs()) {
      if (steps.some((s) => PROJECT_SCRIPT.test(String(s.run ?? '')))) continue;
      const where = `${name} ${job}`;
      expect({ where, keep: steps.some((s) => s.id === 'keep' || /^actions\/cache@/.test(s.uses ?? '')) })
        .toEqual({ where, keep: false });
    }
  });

  it('never restores from a partial key', () => {
    for (const { name, job, steps } of allJobs()) {
      for (const step of steps) {
        expect({ where: `${name} ${job}`, restoreKeys: step.with?.['restore-keys'] })
          .toEqual({ where: `${name} ${job}`, restoreKeys: undefined });
      }
    }
  });
});
