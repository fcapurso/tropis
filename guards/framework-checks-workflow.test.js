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
 * an exact hit; the gate does not, and plan and the framework checks restore them only
 * when the framework stage will run pipeline/framework.sh.
 *
 * Also: on a self-hosted runner every setup-node step in the four shipped workflows
 * leaves the npm cache off, its automatic cache included, and every restore of the
 * installed packages waits on the key pipeline.mjs keep prints, which is empty there
 * (FW-107). On a GitHub-hosted runner the inputs evaluate as before.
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
const ON_GITHUB = "runner.environment != 'self-hosted'";
const cacheOf = (patterns) =>
  `\${{ ${ON_GITHUB} && hashFiles(${patterns.map((p) => `'${p}'`).join(', ')}) != '' && 'npm' || '' }}`;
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

  // covers unit: self-hosted-runners-install-packages-fresh#4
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
    uses: expect.stringMatching(/^actions\/cache@/),
    with: { path: '${{ steps.keep.outputs.paths }}', key: '${{ steps.keep.outputs.key }}' },
  },
  {
    if: "${{ steps.kept.outputs.cache-hit == 'true' }}",
    run: 'echo "TROPIS_PACKAGES_READY=true" >> "$GITHUB_ENV"',
  },
];
// A job whose only project script is the framework stage restores the packages just
// before that stage, and only when it will run pipeline/framework.sh, the one project
// script run framework runs.
const FRAMEWORK_STAGE = /pipeline\.mjs run framework\b/;
const FRAMEWORK_KEEP = {
  'tropis-pipeline.yml plan':
    "${{ steps.plan.outputs.framework == 'run' && hashFiles('pipeline/framework.sh') != '' }}",
  'tropis-framework-checks.yml checks': "${{ hashFiles('pipeline/framework.sh') != '' }}",
};
const onlyFrameworkStage = (steps) =>
  steps.filter((s) => PROJECT_SCRIPT.test(String(s.run ?? ''))).every((s) => FRAMEWORK_STAGE.test(String(s.run)));
const allJobs = () =>
  workflows.flatMap((name) =>
    Object.entries(parse(name).jobs).map(([job, body]) => ({ name, job, steps: body.steps ?? [] })),
  );

describe('the installed packages in the shipped workflows', () => {
  it('are restored right after setup-node in every job that runs a project script', () => {
    const runners = allJobs().filter(({ steps }) => steps.some((s) => PROJECT_SCRIPT.test(String(s.run ?? ''))));
    expect([...new Set(runners.map((r) => r.name))].sort()).toEqual([...workflows].sort());
    const frameworkOnly = runners.filter(({ steps }) => onlyFrameworkStage(steps)).map(({ name, job }) => `${name} ${job}`);
    expect(frameworkOnly.sort()).toEqual(Object.keys(FRAMEWORK_KEEP).sort());
    for (const { name, job, steps } of runners) {
      const where = `${name} ${job}`;
      if (FRAMEWORK_KEEP[where]) continue;
      const at = steps.findIndex((s) => /^actions\/setup-node@/.test(s.uses ?? ''));
      expect({ where, steps: steps.slice(at + 1, at + 4) }).toEqual({ where, steps: KEEP_STEPS });
    }
  });

  // covers unit: plan-job-restores-packages-only-for-the-framework-stage#1, plan-job-restores-packages-only-for-the-framework-stage#2, plan-job-restores-packages-only-for-the-framework-stage#3
  it('are restored only when the framework stage will run pipeline/framework.sh, in a job that runs only that stage', () => {
    for (const [where, condition] of Object.entries(FRAMEWORK_KEEP)) {
      const [name, job] = where.split(' ');
      const steps = parse(name).jobs[job].steps;
      const stage = steps.findIndex((s) => FRAMEWORK_STAGE.test(String(s.run ?? '')));
      const at = steps.findIndex((s) => s.id === 'keep');
      const [keep, ...rest] = KEEP_STEPS;
      expect({ where, steps: steps.slice(at, at + 3) })
        .toEqual({ where, steps: [{ ...keep, if: condition }, ...rest] });
      expect({ where, before: at < stage }).toEqual({ where, before: true });
      expect({ where, once: steps.filter((s) => s.id === 'keep').length }).toEqual({ where, once: 1 });
      if (job === 'plan') {
        const plan = steps.findIndex((s) => s.id === 'plan');
        expect({ where, afterPlan: at > plan }).toEqual({ where, afterPlan: true });
      }
    }
  });

  // covers unit: self-hosted-runners-install-packages-fresh#4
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

const SHIPPED = [...workflows, 'tropis-one-test.yml', 'tropis-docs.yml'];
const stepsOf = (name) =>
  Object.entries(parse(name).jobs).flatMap(([job, body]) => (body.steps ?? []).map((step) => ({ name, job, step })));

describe('the caches on a self-hosted runner', () => {
  // covers unit: self-hosted-runners-install-packages-fresh#1, self-hosted-runners-install-packages-fresh#3
  it('are off in every setup-node step, its automatic cache included, and as before on GitHub\'s machines', () => {
    const setups = SHIPPED.flatMap(stepsOf).filter(({ step }) => /^actions\/setup-node@/.test(step.uses ?? ''));
    expect([...new Set(setups.map((s) => s.name))].sort()).toEqual([...SHIPPED].sort());
    for (const { name, job, step } of setups) {
      const where = `${name} ${job}`;
      // The job that publishes the documentation uses no cache anywhere: the build before it can write one.
      if (where === 'tropis-docs.yml publish') {
        expect(step.with).toEqual({ 'node-version': expect.any(String), 'package-manager-cache': false });
        continue;
      }
      expect({ where, auto: step.with?.['package-manager-cache'] }).toEqual({ where, auto: `\${{ ${ON_GITHUB} }}` });
      if (step.with?.cache !== undefined) {
        expect({ where, cache: step.with.cache.startsWith(`\${{ ${ON_GITHUB} && hashFiles(`) }).toEqual({ where, cache: true });
      }
    }
  });

  // covers unit: self-hosted-runners-install-packages-fresh#1
  it('restore the installed packages only under the key keep prints, which is empty there', () => {
    const caches = SHIPPED.flatMap(stepsOf).filter(({ step }) => /^actions\/cache(\/restore)?@/.test(step.uses ?? ''));
    expect(caches.length).toBeGreaterThan(0);
    for (const { name, job, step } of caches) {
      const where = `${name} ${job}`;
      expect({ where, if: step.if, key: step.with?.key })
        .toEqual({ where, if: "${{ steps.keep.outputs.key != '' }}", key: '${{ steps.keep.outputs.key }}' });
    }
  });
});
